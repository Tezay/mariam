"""The public search across every active site: text, filters, order and distance."""
from datetime import date, timedelta

from sqlalchemy import ColumnClause, String, case, func, literal, literal_column
from sqlalchemy.dialects.postgresql import JSONB, array
from sqlalchemy.orm import aliased, contains_eager, selectinload

from ..extensions import db
from ..models import Menu, MenuCategory, MenuItem, Organization, PageViewRollup, Restaurant
from ..models.search import NAME_TEXT, SITE_TEXT
from ..models.telemetry import VISITOR_PAGE_KINDS
from ..utils.urls import public_base_url, public_page_path
from .service_calendar import served_menus
from .site_status import SERVING, site_statuses

SORTS = ('relevance', 'distance', 'name', 'city', 'popular')
POPULAR_DAYS = 30
EARTH_RADIUS_M = 6_371_000
MENU_DISHES_MAX = 3

_SITE_TEXT: ColumnClause[str] = literal_column(SITE_TEXT.format(t='restaurants.'), String())
_ORG_TEXT: ColumnClause[str] = literal_column(NAME_TEXT.format(t='organizations.'), String())


def _normalized(value: str):
    return func.f_unaccent(func.lower(literal(value)))


def _like(text, word: str):
    escaped = word.replace('\\', '\\\\').replace('%', '\\%').replace('_', '\\_')
    return text.like(func.concat('%', _normalized(escaped), '%'))


def text_matches(text, word: str):
    """A word found in an indexed text, as written or with a typo."""
    return db.or_(_like(text, word), _normalized(word).op('<%')(text))


def _matches(word: str):
    return db.or_(text_matches(_SITE_TEXT, word), text_matches(_ORG_TEXT, word))


def _relevance(text: str):
    normalized = _normalized(text)
    name_starts = func.f_unaccent(func.lower(Restaurant.name)).like(func.concat(normalized, '%'))
    return (
        case((name_starts, 1.0), else_=0.0)
        + func.greatest(
            func.word_similarity(normalized, _SITE_TEXT),
            0.8 * func.word_similarity(normalized, _ORG_TEXT),
        )
    )


def _distance(lat: float, lon: float):
    """Haversine, in metres; null for a site without coordinates."""
    d_lat = func.radians(Restaurant.address_lat - lat)
    d_lon = func.radians(Restaurant.address_lon - lon)
    chord = func.power(func.sin(d_lat / 2), 2) + func.cos(func.radians(lat)) * func.cos(
        func.radians(Restaurant.address_lat)
    ) * func.power(func.sin(d_lon / 2), 2)
    return 2 * EARTH_RADIUS_M * func.asin(func.sqrt(chord))


def _views(today: date):
    """Each site's visitor page views over the last days; screens, which reload, left out."""
    return (
        db.session.query(
            PageViewRollup.restaurant_id.label('site_id'),
            func.sum(PageViewRollup.views).label('views'),
        )
        .filter(
            PageViewRollup.date > today - timedelta(days=POPULAR_DAYS),
            PageViewRollup.page_kind.in_(VISITOR_PAGE_KINDS),
        )
        .group_by(PageViewRollup.restaurant_id)
        .subquery()
    )


def search_query(filters: dict, today: date):
    """The matching sites, in order, each with its distance (or None) as a second column."""
    near = filters.get('near')
    distance = _distance(*near) if near else literal(None)
    query = (
        db.session.query(Restaurant, distance.label('distance'))
        .join(Organization, Organization.id == Restaurant.organization_id)
        .filter(Restaurant.is_active.is_(True), Organization.is_active.is_(True))
        .options(
            contains_eager(Restaurant.organization),
            selectinload(Restaurant.service_hours),  # type: ignore[arg-type]
        )
    )
    text = filters.get('q', '').strip()
    for word in text.split():
        query = query.filter(_matches(word))
    if 'org' in filters:
        query = query.filter(Organization.slug == filters['org'])
    if filters.get('site'):
        pairs = [tuple(key.split('/')) for key in filters['site']]
        query = query.filter(db.tuple_(Organization.slug, Restaurant.slug).in_(pairs))
    # Several choices within a facet widen the search; services narrow it.
    if filters.get('formula'):
        query = query.filter(db.cast(Restaurant.formulas, JSONB).op('?|')(array(filters['formula'])))
    if filters.get('payment'):
        query = query.filter(
            db.cast(Restaurant.payment_methods, JSONB).op('?|')(array(filters['payment']))
        )
    if filters.get('service'):
        query = query.filter(db.cast(Restaurant.services, JSONB).op('?&')(array(filters['service'])))
    if filters.get('wheelchair_access'):
        query = query.filter(Restaurant.wheelchair_access.is_(True))
    if near and 'radius' in filters:
        query = query.filter(distance <= filters['radius'] * 1000)

    sort = filters.get('sort') or ('relevance' if text else 'distance' if near else 'name')
    by_name = (Restaurant.name.asc(), Restaurant.id.asc())
    if sort == 'relevance' and text:
        return query.order_by(_relevance(text).desc(), *by_name)
    if sort == 'distance':
        return query.order_by(distance.asc().nulls_last(), *by_name)
    if sort == 'popular':
        views = _views(today)
        query = query.outerjoin(views, views.c.site_id == Restaurant.id)
        return query.order_by(func.coalesce(views.c.views, 0).desc(), *by_name)
    if sort == 'city':
        return query.order_by(Restaurant.address_city.asc().nulls_last(), *by_name)
    return query.order_by(*by_name)


def menu_dishes(site_ids: list[int], day) -> dict[int, list[str]]:
    """The main dishes of each site's published menu of the day, in menu order."""
    parent = aliased(MenuCategory)
    main = db.or_(MenuCategory.is_highlighted, func.coalesce(parent.is_highlighted, False))
    rows = (
        db.session.query(Menu.restaurant_id, MenuItem)
        .join(MenuItem, MenuItem.menu_id == Menu.id)
        .join(MenuCategory, MenuCategory.id == MenuItem.category_id)
        .outerjoin(parent, parent.id == MenuCategory.parent_id)
        .filter(
            Menu.restaurant_id.in_(site_ids),
            Menu.date == day,
            served_menus(),
            main,
        )
        .order_by(
            Menu.restaurant_id,
            func.coalesce(parent.order, MenuCategory.order),
            MenuCategory.order,
            MenuItem.order,
        )
        .all()
    )
    dishes: dict[int, list[str]] = {}
    for site_id, item in rows:
        names = dishes.setdefault(site_id, [])
        if len(names) < MENU_DISHES_MAX and item.dish.name not in names:
            names.append(item.dish.name)
    return dishes


def site_results(rows: list, now) -> list[dict]:
    """The public view of each `(site, distance)` row, with its status and menu of the day."""
    sites = [site for site, _ in rows]
    statuses = site_statuses(sites, now)
    dishes = menu_dishes([site.id for site in sites], now.date())
    base = public_base_url()
    return [{
        'slug': site.slug,
        'name': site.name,
        'org': {'slug': site.organization.slug, 'name': site.organization.name},
        'url': f'{base}{public_page_path(site)}',
        'logo_url': site.logo_url,
        'cover_url': site.cover_url,
        'address_label': site.address_label,
        'address_city': site.address_city,
        'address_postcode': site.address_postcode,
        'address_lat': site.address_lat,
        'address_lon': site.address_lon,
        'distance_m': round(distance) if distance is not None else None,
        'formulas': site.formulas or [],
        'payment_methods': site.payment_methods or [],
        'services': site.services or [],
        'wheelchair_access': site.wheelchair_access,
        **statuses[site.id],
        'menu_today': dishes.get(site.id, []),
    } for site, distance in rows]


def serving(rows: list, now) -> list:
    """The rows whose site serves at `now`: a status no SQL expression computes."""
    statuses = site_statuses([site for site, _ in rows], now)
    return [row for row in rows if statuses[row[0].id]['status'] in SERVING]
