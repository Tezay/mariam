"""What is left to do on a site: the menus due soon, the next service day, the setup."""
from datetime import date, timedelta

from ..extensions import db
from ..models import (
    AccountPushSubscription,
    ActivationLink,
    EgalimDeclaration,
    Menu,
    MenuCategory,
    PageViewRollup,
    Restaurant,
    SiteMembership,
)
from ..models.catalog import DishCatalog
from ..models.restaurant import RestaurantServiceHours
from ..utils.time import paris_today
from .service_calendar import closures_by_site, first_open_day, is_open_on, menu_status
from .site_status import NEXT_SERVICE_DAYS
from .telemetry import live_page_kinds

CATALOGUE_STARTED = 10

# The steps of a site's setup, in the order they are taken, with whether only
# its admins can take them.
SETUP_STEPS = (
    ('service_hours', True),
    ('categories', True),
    ('catalogue', False),
    ('first_menu', False),
    ('contact', True),
    ('capacity', True),
    ('presentation', True),
    ('egalim', True),
    ('team', True),
    ('push', False),
    ('tv', True),
    ('poster', True),
)


def _ever_viewed(site_id: int, kind: str) -> bool:
    # Today's views reach Postgres at the next flush; Redis already holds them.
    if kind in live_page_kinds(site_id, paris_today()):
        return True
    return db.session.query(
        PageViewRollup.query.filter_by(restaurant_id=site_id, page_kind=kind).exists()
    ).scalar()


def _invited(site_id: int) -> bool:
    if SiteMembership.query.filter_by(restaurant_id=site_id).count() >= 2:
        return True
    return db.session.query(
        ActivationLink.query.filter_by(
            restaurant_id=site_id, link_type='invite', revoked_at=None
        ).exists()
    ).scalar()


def _setup(site: Restaurant, user) -> list[dict]:
    def exists(query) -> bool:
        return db.session.query(query.exists()).scalar()

    done = {
        'service_hours': exists(RestaurantServiceHours.query.filter_by(restaurant_id=site.id)),
        'categories': exists(MenuCategory.query.filter_by(restaurant_id=site.id)),
        'catalogue': DishCatalog.query.filter_by(restaurant_id=site.id).count() >= CATALOGUE_STARTED,
        'first_menu': exists(Menu.query.filter_by(restaurant_id=site.id, status='published')),
        'contact': bool(site.address_label and (site.email or site.phone)),
        'capacity': site.service_capacity is not None,
        'presentation': bool(site.cover_url and site.description),
        'egalim': exists(EgalimDeclaration.query.filter_by(restaurant_id=site.id)),
        'team': _invited(site.id),
        'push': exists(AccountPushSubscription.query.filter_by(user_id=user.id)),
        'tv': _ever_viewed(site.id, 'tv'),
        'poster': _ever_viewed(site.id, 'poster_qr'),
    }
    return [{'key': key, 'done': done[key], 'admin': admin} for key, admin in SETUP_STEPS]


def _menus_due(site: Restaurant) -> list[date]:
    # The rest of the week, and tomorrow even when it opens the next one.
    today = paris_today()
    last = max(today + timedelta(days=6 - today.weekday()), today + timedelta(days=1))
    days = [today + timedelta(days=offset) for offset in range((last - today).days + 1)]
    closures = closures_by_site([site.id], days[0], days[-1]).get(site.id, [])
    published = {
        day for (day,) in db.session.query(Menu.date).filter(
            Menu.restaurant_id == site.id,
            Menu.status == 'published',
            Menu.date >= days[0],
            Menu.date <= days[-1],
        )
    }
    return [day for day in days if day not in published and is_open_on(site, day, closures)]


def _next_service(site: Restaurant) -> dict | None:
    start = paris_today() + timedelta(days=1)
    end = start + timedelta(days=NEXT_SERVICE_DAYS)
    closures = closures_by_site([site.id], start, end).get(site.id, [])
    day = first_open_day(site, start, end, closures)
    if day is None:
        return None
    menu = Menu.query.filter_by(restaurant_id=site.id, date=day).first()
    return {'date': day, 'status': menu_status(site, day, menu, closures)}


def todo_view(site: Restaurant, user) -> dict:
    return {
        'menus_due': _menus_due(site),
        'next_service': _next_service(site),
        'setup': _setup(site, user),
    }
