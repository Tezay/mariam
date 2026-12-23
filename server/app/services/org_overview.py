"""An organization at a glance: its sites now, what they offer, what they serve."""
from collections import Counter
from datetime import datetime, timedelta

from ..extensions import db
from ..models import ExceptionalClosure, Organization, Restaurant
from .quality import menu_quality
from .site_search import search_query, site_results
from .site_status import SERVING

CLOSURE_DAYS = 14


def org_overview(organization: Organization, now: datetime) -> dict:
    today = now.date()
    rows = search_query({'org': organization.slug, 'sort': 'popular'}, today).all()
    sites = site_results(rows, now)
    closures = (
        db.session.query(ExceptionalClosure, Restaurant)
        .join(Restaurant, Restaurant.id == ExceptionalClosure.restaurant_id)
        .filter(
            Restaurant.id.in_([site.id for site, _ in rows]),
            ExceptionalClosure.end_date >= today,
            ExceptionalClosure.start_date <= today + timedelta(days=CLOSURE_DAYS),
        )
        .order_by(ExceptionalClosure.start_date, Restaurant.name)
        .all()
    )
    counts: dict[str, Counter[str]] = {
        key: Counter() for key in ('formulas', 'payment_methods', 'services')
    }
    for site in sites:
        for key, counter in counts.items():
            counter.update(site[key])
    return {
        'site_count': len(sites),
        'cities': sorted({site['address_city'] for site in sites if site['address_city']}),
        'serving_count': sum(site['status'] in SERVING for site in sites),
        'capacity_reached': [
            {'slug': site['slug'], 'name': site['name']}
            for site in sites if site['status'] == 'capacity_reached'
        ],
        'closures': [{
            'site': {'slug': site.slug, 'name': site.name},
            'start_date': closure.start_date,
            'end_date': closure.end_date,
            'reason': closure.reason,
        } for closure, site in closures],
        'wheelchair_access_count': sum(site['wheelchair_access'] is True for site in sites),
        **{key: dict(counter) for key, counter in counts.items()},
        'quality': menu_quality([site.id for site, _ in rows], today),
        'sites': sites,
    }
