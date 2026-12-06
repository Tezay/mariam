"""Where and when a dish is served, in the published menus of the coming days."""
from datetime import date, timedelta

from sqlalchemy import ColumnClause, String, literal_column
from sqlalchemy.orm import contains_eager, joinedload, selectinload

from ..extensions import db
from ..models import DishCatalog, Menu, MenuCategory, MenuItem, Organization, Restaurant
from ..models.search import NAME_TEXT
from ..utils.urls import public_base_url, public_page_path
from .ratings import crowd_favourites
from .site_search import text_matches

SERVING_DAYS = 30

_DISH_TEXT: ColumnClause[str] = literal_column(NAME_TEXT.format(t='dish_catalog.'), String())


def servings(filters: dict, today: date) -> list[dict]:
    """Each matching dish on each day and site it is served, soonest first."""
    query = (
        db.session.query(Menu.date, Restaurant, MenuCategory, DishCatalog)
        .join(MenuItem, MenuItem.menu_id == Menu.id)
        .join(DishCatalog, DishCatalog.id == MenuItem.dish_id)
        .join(MenuCategory, MenuCategory.id == MenuItem.category_id)
        .join(Restaurant, Restaurant.id == Menu.restaurant_id)
        .join(Organization, Organization.id == Restaurant.organization_id)
        .filter(
            Menu.status == 'published',
            Menu.date.between(today, today + timedelta(days=SERVING_DAYS)),
            Restaurant.is_active.is_(True),
            Organization.is_active.is_(True),
        )
        .options(
            contains_eager(Restaurant.organization),
            joinedload(MenuCategory.parent),  # type: ignore[arg-type]
            selectinload(DishCatalog.tags),  # type: ignore[arg-type]
            selectinload(DishCatalog.certifications),  # type: ignore[arg-type]
        )
        .order_by(Menu.date, Restaurant.name, Restaurant.id, MenuCategory.order, MenuItem.order)
    )
    for word in filters['q'].split():
        query = query.filter(text_matches(_DISH_TEXT, word))
    if 'org' in filters:
        query = query.filter(Organization.slug == filters['org'])

    rows = query.all()
    favourites = crowd_favourites({site for _, site, _, _ in rows})
    base = public_base_url()
    seen = set()
    results = []
    # A dish listed in two categories of one menu is served once that day.
    for day, site, category, dish in rows:
        if (day, site.id, dish.id) in seen:
            continue
        seen.add((day, site.id, dish.id))
        results.append({
            'date': day,
            'dish': {**dish.to_dict(), 'crowd_favourite': favourites.get(dish.id)},
            'category': {
                'label': category.label,
                'parent': category.parent.label if category.parent else None,
                'color_key': (category.parent or category).color_key,
            },
            'site': {'slug': site.slug, 'name': site.name},
            'org': {'slug': site.organization.slug, 'name': site.organization.name},
            'url': f'{base}{public_page_path(site, day)}',
        })
    return results
