import re
import uuid
from datetime import timedelta

from flask_smorest import Blueprint

from ..extensions import db
from ..models import AuditLog, DishCatalog, ImportSession, Menu, MenuItem, Restaurant
from ..models.category import MenuCategory
from ..problems import Problem
from ..schemas.common import FileUploadSchema
from ..schemas.imports import (
    DishImportInputSchema,
    DishImportPreviewSchema,
    DishImportResultSchema,
    DishImportSchema,
    MenuImportInputSchema,
    MenuImportPreviewSchema,
    MenuImportResultSchema,
    MenuImportSchema,
)
from ..services import catalog_csv
from ..services.csv_import import clean_item_name, label_finder, normalize_label, parse_upload
from .categories import leaf_ids, move_menu_dishes
from .helpers import audit, editor_required, get_or_create_dish, normalize_dish_name
from .scope import get_current_user, member_site

imports_bp = Blueprint(
    'imports', __name__,
    description='Menus and dishes loaded from a CSV or Excel file: send it, preview, confirm',
)

MENUS, DISHES = 'menus', 'dishes'
DISH_NAME_MAX = 200


def _open_import(restaurant: Restaurant, kind: str, upload) -> tuple[ImportSession, list, list]:
    try:
        columns, rows = parse_upload(upload)
    except ValueError as err:
        raise Problem(422, 'file_invalid', str(err)) from None
    ImportSession.cleanup_expired()
    session = ImportSession(
        id=str(uuid.uuid4()),
        user_id=get_current_user().id,
        restaurant_id=restaurant.id,
        kind=kind,
        filename=upload.filename[:255],
        columns=columns,
        rows=rows,
        expires_minutes=30,
    )
    db.session.add(session)
    db.session.commit()
    return session, columns, rows


def _session(restaurant: Restaurant, kind: str, import_id: str) -> ImportSession:
    session = ImportSession.get_valid(import_id, get_current_user().id, restaurant.id, kind)
    if session is None:
        raise Problem(
            404, 'import_not_found', 'Import expiré ou introuvable : envoyez de nouveau le fichier.'
        )
    return session


def _dish_name(raw: str) -> str:
    name = normalize_dish_name(clean_item_name(raw))
    if len(name) > DISH_NAME_MAX:
        raise Problem(
            422, 'import_invalid',
            f'Nom de plat trop long ({DISH_NAME_MAX} caractères au plus) : « {name[:60]}… »',
        )
    return name


def suggest_categories(columns: list[str], restaurant: Restaurant) -> dict[str, int]:
    """Match the file's columns to the site's categories by label, ignoring case and accents."""
    leaves = leaf_ids(restaurant)
    labels = {
        normalize_label(category.label): category.id
        for category in MenuCategory.query.filter_by(restaurant_id=restaurant.id)
        if category.id in leaves
    }
    suggested = {}
    for column in columns:
        name = normalize_label(column)
        match = labels.get(name) or next(
            (id for label, id in labels.items() if name and (label in name or name in label)), None
        )
        if match:
            suggested[column] = match
    return suggested


def _menus_from(session: ImportSession, restaurant: Restaurant, body: dict) -> list[dict]:
    mapping = body['column_mapping']
    if set(mapping.values()) - leaf_ids(restaurant):
        raise Problem(
            422, 'category_invalid', 'Catégorie inconnue, ou qui porte des sous-catégories.'
        )
    find_labels = label_finder()
    menus = []
    for offset, row in enumerate(session.get_rows()):
        items = []
        for column, category_id in mapping.items():
            for raw in re.split(r'[,\n]+', row.get(column, '')):
                if name := _dish_name(raw):
                    items.append({'category_id': category_id, 'name': name, **find_labels(raw)})
        if items:
            menus.append({'date': body['start_date'] + timedelta(days=offset), 'items': items})
    return menus


_NAME_COLUMN_HINTS = ['nom', 'plat', 'name', 'intitule', 'dish', 'libelle', 'produit']


def suggest_name_column(columns: list[str]) -> str | None:
    """The column most likely to hold the dish name, else the first one."""
    for col in columns:
        col_norm = normalize_label(col)
        if any(hint in col_norm for hint in _NAME_COLUMN_HINTS):
            return col
    return columns[0] if columns else None


def existing_dish_norms(restaurant_id: int, category_id: int) -> set[str]:
    dishes = DishCatalog.query.filter_by(
        restaurant_id=restaurant_id, category_id=category_id
    ).all()
    return {normalize_label(d.name) for d in dishes}


def build_catalog_dishes(session, name_column, tag_columns, auto_detect_tags, existing_norms):
    """A dish is a duplicate when its normalised name is already in the category, or
    earlier in the file.
    """
    find_labels = label_finder()
    dishes = []
    seen: set[str] = set()
    for row in session.get_rows():
        raw = row.get(name_column, '')
        name = _dish_name(raw)
        if not name:
            continue
        norm = normalize_label(name)

        # Labels are looked for in the tag columns, and in the name when asked.
        parts = [row.get(column, '') for column in tag_columns]
        if auto_detect_tags:
            parts.append(raw)

        dishes.append({
            'name': name,
            **find_labels(' '.join(parts)),
            'is_duplicate': norm in existing_norms or norm in seen,
        })
        seen.add(norm)
    return dishes


class CategoryMappingError(Exception):
    """A path of the file cannot become a category here."""


def resolve_category_map(restaurant_id: int, mapping: dict, create: bool) -> dict[str, int]:
    """Turn each file path into a leaf category id, creating those asked for.

    Same rule as `create_category`: a category with subcategories carries no dish,
    so a parent that already holds dishes cannot receive one.
    """
    known = catalog_csv.leaf_ids_by_path(restaurant_id)
    resolved: dict[str, int] = {}
    for path, target in mapping.items():
        if target != 'create':
            if not str(target).isdigit():
                raise CategoryMappingError(f'Catégorie invalide pour « {path} »')
            category = MenuCategory.query.filter_by(
                id=int(target), restaurant_id=restaurant_id
            ).first()
            if not category or not category.is_leaf:
                raise CategoryMappingError(f'Catégorie invalide pour « {path} »')
            resolved[path] = category.id
            continue
        if path in known:
            resolved[path] = known[path]
            continue
        if not create:
            continue
        resolved[path] = _create_category_path(restaurant_id, path)
        known = catalog_csv.leaf_ids_by_path(restaurant_id)
    return resolved


def _create_category_path(restaurant_id: int, path: str) -> int:
    labels = [part.strip() for part in path.split(catalog_csv.PATH_SEPARATOR) if part.strip()]
    parent = None
    for depth, label in enumerate(labels):
        existing = MenuCategory.query.filter_by(
            restaurant_id=restaurant_id,
            parent_id=parent.id if parent else None,
            label=label,
        ).first()
        if existing is None:
            if parent is not None and DishCatalog.query.filter_by(
                category_id=parent.id
            ).count():
                raise CategoryMappingError(
                    f'« {parent.label} » porte des plats et ne peut pas recevoir '
                    'de sous-catégorie. Déplacez-les avant d\'importer.'
                )
            existing = MenuCategory(
                restaurant_id=restaurant_id,
                parent_id=parent.id if parent else None,
                label=label,
                order=MenuCategory.query.filter_by(
                    restaurant_id=restaurant_id,
                    parent_id=parent.id if parent else None,
                ).count(),
                color_key=MenuCategory.next_color_key(restaurant_id) if depth == 0 else None,
            )
            db.session.add(existing)
            db.session.flush()
            if parent is not None:
                move_menu_dishes(parent.id, existing.id)
        parent = existing
    if parent is None:
        raise CategoryMappingError('Chemin de catégorie vide')
    return parent.id


def build_export_dishes(session, restaurant_id: int, mapping: dict, create: bool) -> list[dict]:
    """Dishes of a Mariam export, each resolved to the category it lands in."""
    parsed = catalog_csv.parse(session.get_rows())
    resolved = resolve_category_map(restaurant_id, mapping, create)

    existing: dict[int, set[str]] = {}
    seen: set[tuple[int | None, str]] = set()
    dishes = []
    for row in parsed:
        name = _dish_name(row['name'])
        if not name:
            continue
        category_id = resolved.get(row['path'])
        if category_id is not None and category_id not in existing:
            existing[category_id] = existing_dish_norms(restaurant_id, category_id)
        norm = normalize_label(name)
        key = (category_id, norm)
        taken = existing[category_id] if category_id is not None else set()
        dishes.append({
            'name': name,
            'tags': row['tag_ids'],
            'certifications': row['certification_ids'],
            'category_id': category_id,
            'category_path': row['path'],
            'is_duplicate': norm in taken or key in seen,
        })
        seen.add(key)
    return dishes


@imports_bp.route('/menu-imports', methods=['POST'])
@editor_required
@imports_bp.arguments(FileUploadSchema, location='files')
@imports_bp.response(201, MenuImportSchema)
def create_menu_import(files, org: str, site: str):
    """Send a CSV or Excel file of menus: one row a day, one column a category.

    The answer suggests which category each column fills. The import stays open
    thirty minutes.
    """
    restaurant = member_site(org, site)
    session, columns, _ = _open_import(restaurant, MENUS, files['file'])
    return {
        'id': session.id,
        'columns': columns,
        'suggested_mapping': suggest_categories(columns, restaurant),
    }


@imports_bp.route('/menu-imports/<import_id>/preview', methods=['POST'])
@editor_required
@imports_bp.arguments(MenuImportInputSchema)
@imports_bp.response(200, MenuImportPreviewSchema)
def preview_menu_import(body, org: str, site: str, import_id: str):
    """The menus a mapping of the columns would give, one a day from `start_date`,
    each day that has a menu flagged.
    """
    restaurant = member_site(org, site)
    menus = _menus_from(_session(restaurant, MENUS, import_id), restaurant, body)
    taken = {
        menu.date for menu in Menu.query.filter(
            Menu.restaurant_id == restaurant.id,
            Menu.date.in_([menu['date'] for menu in menus]),
        )
    }
    for menu in menus:
        menu['has_duplicate'] = menu['date'] in taken
    return {'menus': menus}


@imports_bp.route('/menu-imports/<import_id>/confirm', methods=['POST'])
@editor_required
@imports_bp.arguments(MenuImportInputSchema)
@imports_bp.response(200, MenuImportResultSchema)
def confirm_menu_import(body, org: str, site: str, import_id: str):
    """Write the menus, a new day as a draft, in place of the dishes of a day that
    has a menu, and close the import.
    """
    restaurant = member_site(org, site)
    session = _session(restaurant, MENUS, import_id)
    imported = replaced = 0
    for menu_data in _menus_from(session, restaurant, body):
        menu = Menu.query.filter_by(restaurant_id=restaurant.id, date=menu_data['date']).first()
        if menu is None:
            menu = Menu(restaurant_id=restaurant.id, date=menu_data['date'], status='draft')
            db.session.add(menu)
            db.session.flush()
            imported += 1
        else:
            MenuItem.query.filter_by(menu_id=menu.id).delete()
            replaced += 1

        for order, item in enumerate(menu_data['items']):
            dish = get_or_create_dish(restaurant.id, {
                'name': item['name'],
                'category_id': item['category_id'],
                'tag_ids': item['tags'],
                'certification_ids': item['certifications'],
            })
            if dish:
                db.session.add(MenuItem(
                    menu_id=menu.id, category_id=item['category_id'], dish_id=dish.id, order=order
                ))

    audit(
        AuditLog.ACTION_MENU_IMPORT, restaurant,
        details={
            'filename': session.filename,
            'imported_count': imported,
            'replaced_count': replaced,
        },
    )
    db.session.delete(session)
    db.session.commit()
    return {'imported_count': imported, 'replaced_count': replaced}


@imports_bp.route('/dish-imports', methods=['POST'])
@editor_required
@imports_bp.arguments(FileUploadSchema, location='files')
@imports_bp.response(201, DishImportSchema)
def create_dish_import(files, org: str, site: str):
    """Send a CSV or Excel file of dishes, or a catalog exported from Mariam.

    The answer suggests the column of the dish name; for an export, it lists
    the file's categories and those the site already has. The import stays open
    thirty minutes.
    """
    restaurant = member_site(org, site)
    session, columns, rows = _open_import(restaurant, DISHES, files['file'])
    is_export = catalog_csv.is_export_file(columns)
    return {
        'id': session.id,
        'columns': columns,
        'suggested_name_column': suggest_name_column(columns),
        'is_catalog_export': is_export,
        'category_paths': catalog_csv.distinct_paths(catalog_csv.parse(rows)) if is_export else [],
        'known_categories': catalog_csv.leaf_ids_by_path(restaurant.id) if is_export else {},
    }


def _dishes_from(session: ImportSession, restaurant: Restaurant, body: dict, create: bool):
    if body['category_map'] is not None:
        try:
            return build_export_dishes(session, restaurant.id, body['category_map'], create)
        except CategoryMappingError as error:
            db.session.rollback()
            raise Problem(422, 'category_invalid', str(error)) from None
    if not body['name_column'] or not body['category_id']:
        raise Problem(
            422, 'import_invalid', 'Indiquez la colonne du nom et la catégorie des plats.'
        )
    if body['category_id'] not in leaf_ids(restaurant):
        raise Problem(
            422, 'category_invalid', 'Catégorie inconnue, ou qui porte des sous-catégories.'
        )
    dishes = build_catalog_dishes(
        session, body['name_column'], body['tag_columns'], body['auto_detect_tags'],
        existing_dish_norms(restaurant.id, body['category_id']),
    )
    for dish in dishes:
        dish['category_id'] = body['category_id']
    return dishes


@imports_bp.route('/dish-imports/<import_id>/preview', methods=['POST'])
@editor_required
@imports_bp.arguments(DishImportInputSchema)
@imports_bp.response(200, DishImportPreviewSchema)
def preview_dish_import(body, org: str, site: str, import_id: str):
    """The dishes the file would add, the labels found and the duplicates."""
    restaurant = member_site(org, site)
    dishes = _dishes_from(_session(restaurant, DISHES, import_id), restaurant, body, create=False)
    to_create = []
    if body['category_map'] is not None:
        known = catalog_csv.leaf_ids_by_path(restaurant.id)
        to_create = [
            path for path, target in body['category_map'].items()
            if target == 'create' and path not in known
        ]
    new_count = sum(1 for dish in dishes if not dish['is_duplicate'])
    return {
        'dishes': dishes,
        'total': len(dishes),
        'new_count': new_count,
        'duplicate_count': len(dishes) - new_count,
        'categories_to_create': to_create,
    }


@imports_bp.route('/dish-imports/<import_id>/confirm', methods=['POST'])
@editor_required
@imports_bp.arguments(DishImportInputSchema)
@imports_bp.response(200, DishImportResultSchema)
def confirm_dish_import(body, org: str, site: str, import_id: str):
    """Add the dishes to the catalog, skipping the duplicates, and close the import."""
    restaurant = member_site(org, site)
    session = _session(restaurant, DISHES, import_id)
    dishes = _dishes_from(session, restaurant, body, create=True)
    created = 0
    for dish in dishes:
        if dish['is_duplicate'] or not dish.get('category_id'):
            continue
        get_or_create_dish(restaurant.id, {
            'name': dish['name'],
            'category_id': dish['category_id'],
            'tag_ids': dish['tags'],
            'certification_ids': dish['certifications'],
        })
        created += 1
    skipped = len(dishes) - created

    audit(
        AuditLog.ACTION_DISH_IMPORT, restaurant,
        details={
            'filename': session.filename,
            'category_id': body['category_id'],
            'created_count': created,
            'skipped_count': skipped,
        },
    )
    db.session.delete(session)
    db.session.commit()
    return {'created_count': created, 'skipped_count': skipped}
