import re

from flask import request
from flask_smorest import Blueprint
from sqlalchemy.orm import contains_eager, selectinload

from ..extensions import db
from ..models import PAGE_KINDS, Event, Menu, Organization, Restaurant, SiteMembership
from ..models.telemetry import ORG_PAGE_KINDS
from ..pagination import paginate
from ..schemas.orgs import OrgSiteListSchema
from ..schemas.public import (
    OrgNewsListSchema,
    OrgNewsQuerySchema,
    OrgOverviewSchema,
    PublicOrgListSchema,
    PublicOrgSchema,
)
from ..security import get_client_ip, limiter, public_limit
from ..services.org_overview import org_overview
from ..services.service_calendar import closures_by_site, menu_status
from ..services.site_status import SERVING, site_statuses
from ..services.telemetry import beacon_origin_allowed, record_page_view
from ..utils.time import as_utc, paris_now, paris_today
from .news import news_view
from .scope import SESSION_OPTIONAL, finish_public_read, public_org, readable_org

orgs_bp = Blueprint('orgs', __name__, description='Organizations and their sites')
orgs_bp.after_request(finish_public_read)


@orgs_bp.route('', methods=['GET'])
@orgs_bp.doc(security=[])
@limiter.limit(public_limit)
@orgs_bp.response(200, PublicOrgListSchema)
def list_orgs():
    """The active organizations, by name, with their active sites: how many, in which
    cities, and how many serve now.
    """
    organizations = Organization.query.filter_by(is_active=True).order_by(Organization.name).all()
    sites = (
        Restaurant.query.filter(
            Restaurant.organization_id.in_([organization.id for organization in organizations]),
            Restaurant.is_active.is_(True),
        )
        .options(selectinload(Restaurant.service_hours))
        .order_by(Restaurant.address_city)
        .all()
    )
    statuses = site_statuses(sites, paris_now())
    items = []
    for organization in organizations:
        own = [site for site in sites if site.organization_id == organization.id]
        items.append({
            'slug': organization.slug,
            'name': organization.name,
            'site_count': len(own),
            'cities': list(dict.fromkeys(site.address_city for site in own if site.address_city)),
            'serving_count': sum(statuses[site.id]['status'] in SERVING for site in own),
        })
    return {'items': items}


@orgs_bp.route('/<org>', methods=['GET'])
@orgs_bp.doc(security=[])
@limiter.limit(public_limit)
@orgs_bp.response(200, PublicOrgSchema)
def get_org(org: str):
    """An active organization."""
    return public_org(org)


@orgs_bp.route('/<org>/overview', methods=['GET'])
@orgs_bp.doc(security=[])
@limiter.limit(public_limit)
@orgs_bp.response(200, OrgOverviewSchema)
def get_org_overview(org: str):
    """The organization at a glance: its sites now, what they offer and what they serve."""
    return org_overview(public_org(org), paris_now())


@orgs_bp.route('/<org>/news', methods=['GET'])
@orgs_bp.doc(security=[])
@limiter.limit(public_limit)
@orgs_bp.arguments(OrgNewsQuerySchema, location='query')
@orgs_bp.response(200, OrgNewsListSchema)
def list_org_news(query, org: str):
    """The published news of the organization's active sites, the latest first."""
    organization = public_org(org)
    items = (
        Event.query.join(Restaurant, Restaurant.id == Event.restaurant_id)
        .filter(
            Restaurant.organization_id == organization.id,
            Restaurant.is_active.is_(True),
            Event.status == 'published',
        )
        .options(contains_eager(Event.restaurant))
        .order_by(Event.published_at.desc(), Event.id.desc())
    )
    body, headers = paginate(items, query['page'], query['per_page'])
    body['items'] = [
        news_view(item, False) | {'site': {'slug': item.restaurant.slug, 'name': item.restaurant.name}}
        for item in body['items']
    ]
    return body, headers


def supervised_sites(sites: list) -> list[dict]:
    """The sites with what a supervisor checks first: today's menu, events, accounts."""
    ids = [site.id for site in sites]
    today = paris_today()
    member_counts = dict(
        db.session.query(SiteMembership.restaurant_id, db.func.count(SiteMembership.id))
        .filter(SiteMembership.restaurant_id.in_(ids))
        .group_by(SiteMembership.restaurant_id)
    )
    menus_today = {
        menu.restaurant_id: menu
        for menu in Menu.query.filter(Menu.restaurant_id.in_(ids), Menu.date == today)
    }
    closures = closures_by_site(ids, today, today)
    upcoming_events = dict(
        db.session.query(Event.restaurant_id, db.func.count(Event.id))
        .filter(
            Event.restaurant_id.in_(ids),
            Event.status == 'published',
            Event.event_date >= today,
        )
        .group_by(Event.restaurant_id)
    )
    last_published = dict(
        db.session.query(Menu.restaurant_id, db.func.max(Menu.published_at))
        .filter(Menu.restaurant_id.in_(ids), Menu.status == 'published')
        .group_by(Menu.restaurant_id)
    )
    return [{
        'slug': site.slug,
        'name': site.name,
        'logo_url': site.logo_url,
        'is_active': site.is_active,
        'member_count': member_counts.get(site.id, 0),
        'today_menu_status': menu_status(
            site, today, menus_today.get(site.id), closures.get(site.id, [])
        ),
        'upcoming_events': upcoming_events.get(site.id, 0),
        'last_published_at': as_utc(last_published.get(site.id)),
    } for site in sites]


@orgs_bp.route('/<org>/sites', methods=['GET'])
@orgs_bp.doc(security=SESSION_OPTIONAL)
@limiter.limit(public_limit)
@orgs_bp.response(200, OrgSiteListSchema)
def list_sites(org: str):
    """The organization's sites, by name.

    Anyone reads the active ones. Its supervisors read them all, closed ones
    included, with their figures.
    """
    organization, supervisor = readable_org(org)
    sites = Restaurant.query.filter_by(organization_id=organization.id)
    if supervisor:
        return {'items': supervised_sites(sites.order_by(Restaurant.name).all())}
    # Plain values: the schema would read the supervisors' fields off the model too.
    return {'items': [
        {'slug': site.slug, 'name': site.name, 'logo_url': site.logo_url}
        for site in sites.filter_by(is_active=True).order_by(Restaurant.name)
    ]}


SCREEN_ID = re.compile(r'[0-9a-f]{32}')


@orgs_bp.route('/<org>/page-views', methods=['POST'])
@orgs_bp.doc(security=[])
@limiter.limit(public_limit)
@orgs_bp.response(204)
def record_view(org: str):
    """Count one view of a public page.

    Body: `page_kind` (`today`, `tomorrow`, `day`, `tv` or `sites`), plus `site`, the
    slug of the site a page belongs to, and for `tv` the `screen`'s random id (32
    hexadecimal characters), which counts screens. Read whatever the content type, which
    `navigator.sendBeacon` sets to text/plain to avoid a CORS preflight.

    Always answers 204, even when telemetry is off or the body is wrong: a
    visitor must never see a page degraded by a counter.
    """
    payload = request.get_json(silent=True, force=True)
    if not isinstance(payload, dict):
        payload = {}
    page_kind = payload.get('page_kind')
    if not beacon_origin_allowed(request.headers.get('Origin')) or page_kind not in PAGE_KINDS:
        return '', 204
    organization = Organization.query.filter_by(slug=org, is_active=True).first()
    if organization is None:
        return '', 204
    if page_kind in ORG_PAGE_KINDS:
        owner = {'organization_id': organization.id}
    else:
        site_slug = payload.get('site')
        site = isinstance(site_slug, str) and Restaurant.query.filter_by(
            organization_id=organization.id, slug=site_slug, is_active=True
        ).first()
        if not site:
            return '', 204
        owner = {'restaurant_id': site.id}
    screen = payload.get('screen')
    if not (isinstance(screen, str) and SCREEN_ID.fullmatch(screen)):
        screen = None
    record_page_view(
        page_kind, get_client_ip(), request.headers.get('User-Agent', ''), **owner, screen=screen
    )
    return '', 204
