"""Where a site's service stands at a moment, as the public list and the API say it."""
from datetime import datetime, timedelta

from ..extensions import db
from ..models import ServiceLiveStatus
from .service_calendar import closures_by_site, first_open_day, is_open_on

STATUSES = ('open', 'capacity_reached', 'opens_later', 'closed')
SERVING = ('open', 'capacity_reached')
NEXT_SERVICE_DAYS = 60


def _minutes(hhmm: str) -> int:
    hours, minutes = hhmm.split(':')
    return int(hours) * 60 + int(minutes)


def site_statuses(sites: list, now: datetime) -> dict[int, dict]:
    """Each site's status at `now`, a Paris time, by site id.

    `opens_at` and `closes_at` are today's hours when the site serves today;
    `next_service` is the next day it serves once today's service is over.
    """
    today = now.date()
    ids = [site.id for site in sites]
    closures = closures_by_site(ids, today, today + timedelta(days=NEXT_SERVICE_DAYS))
    reached = {
        site_id for site_id, in db.session.query(ServiceLiveStatus.restaurant_id).filter(
            ServiceLiveStatus.restaurant_id.in_(ids),
            ServiceLiveStatus.day == today,
            ServiceLiveStatus.capacity_reached_at.isnot(None),
        )
    }
    minute = now.hour * 60 + now.minute
    statuses = {}
    for site in sites:
        ranges = closures.get(site.id, [])
        hours = next(
            (row for row in site.service_hours if row.day_of_week == today.weekday()), None
        )
        serves_today = hours is not None and is_open_on(site, today, ranges)
        view = {
            'status': 'closed',
            'opens_at': hours.open_time if serves_today else None,
            'closes_at': hours.close_time if serves_today else None,
            'next_service': None,
        }
        if serves_today and minute < _minutes(hours.open_time):
            view['status'] = 'opens_later'
        elif serves_today and minute <= _minutes(hours.close_time):
            view['status'] = 'capacity_reached' if site.id in reached else 'open'
        else:
            view['next_service'] = first_open_day(
                site, today + timedelta(days=1), today + timedelta(days=NEXT_SERVICE_DAYS), ranges
            )
        statuses[site.id] = view
    return statuses
