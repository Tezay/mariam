"""Aggregates behind the analytics routes, shared by the site and org dashboards.

Every query groups by site so their number stays constant as sites are added.
"""
import hashlib
import json
import os
import statistics
from dataclasses import dataclass
from datetime import date, datetime, timedelta

from ..extensions import db
from ..models import (
    DishCatalog,
    Menu,
    MenuCategory,
    MenuItem,
    MenuVote,
    PageViewRollup,
    Restaurant,
    ServiceLiveStatus,
    VisitorDailyUnique,
    menu_vote_dishes,
)
from ..models.telemetry import ORG_PAGE_KINDS
from ..utils.time import PARIS_TZ, paris_today, utc_naive_to_paris
from .dish_stats import last_served
from .ratings import dish_reading, liked_count, share, threshold, to_watch
from .redis_client import get_redis
from .service_calendar import closures_by_site
from .telemetry import live_screens, live_uniques

PERIODS = {'1d': 1, '7d': 7, '30d': 30, '90d': 90}
DEFAULT_PERIOD = '30d'
MAX_RANGE_DAYS = 366

# The status calendar answers "did every site publish lately", a question the
# period filter does not change: it always covers the same rolling window.
MATRIX_DAYS = 30

DEFAULT_OPEN_TIME = '11:30'


@dataclass(frozen=True)
class Scope:
    site_ids: list[int]
    start: date
    end: date
    prev_start: date
    prev_end: date

    @property
    def days(self) -> int:
        return (self.end - self.start).days + 1

    def previous(self) -> 'Scope':
        span = self.days
        return Scope(
            site_ids=self.site_ids,
            start=self.prev_start,
            end=self.prev_end,
            prev_start=self.prev_start - timedelta(days=span),
            prev_end=self.prev_start - timedelta(days=1),
        )


def resolve_scope(site_ids, query: dict) -> Scope:
    """The period of a validated query (`start`, `end`, `period`) over these sites.

    An end in the future reads as today, and a start after it as that day.
    """
    today = paris_today()
    end = min(query.get('end') or today, today)
    start = query.get('start')
    if start is None:
        start = end - timedelta(days=PERIODS[query.get('period', DEFAULT_PERIOD)] - 1)
    start = min(start, end)

    span = (end - start).days + 1
    prev_end = start - timedelta(days=1)
    return Scope(
        site_ids=sorted(site_ids),
        start=start,
        end=end,
        prev_start=prev_end - timedelta(days=span - 1),
        prev_end=prev_end,
    )


def _cache_ttl() -> int:
    try:
        return max(0, int(os.environ.get('ORG_CACHE_TTL_SECONDS', '60')))
    except ValueError:
        return 60


def cached_json(org_id, name: str, scope: Scope, producer, extra: dict | None = None):
    """Memoize an aggregate for a short while, or compute it when Redis is absent.

    The resolved site ids are part of the key: a site admin and a director must
    never share an entry for the same endpoint.
    """
    ttl = _cache_ttl()
    client = get_redis()
    if client is None or ttl == 0:
        return producer()

    payload = {
        'sites': scope.site_ids,
        'start': scope.start.isoformat(),
        'end': scope.end.isoformat(),
        **(extra or {}),
    }
    digest = hashlib.sha256(json.dumps(payload, sort_keys=True).encode()).hexdigest()[:32]
    key = f'mariam:anacache:{org_id}:{name}:{digest}'

    try:
        hit = client.get(key)
        if hit:
            return json.loads(hit)
    except Exception:
        return producer()

    result = producer()
    try:
        client.setex(key, ttl, json.dumps(result, default=str))
    except Exception:
        pass
    return result


def _rate(numerator: int, denominator: int) -> float | None:
    return round(numerator / denominator, 4) if denominator else None


def _metric(value, previous) -> dict:
    delta = None
    delta_pct = None
    if value is not None and previous is not None:
        delta = round(value - previous, 4)
        if previous:
            delta_pct = round((value - previous) / abs(previous) * 100, 1)
    return {'value': value, 'previous': previous, 'delta': delta, 'delta_pct': delta_pct}


def _service_start(day: date, hhmm: str) -> datetime:
    try:
        hour, minute = (int(part) for part in hhmm.split(':'))
        return datetime(day.year, day.month, day.day, hour, minute, tzinfo=PARIS_TZ)
    except (ValueError, TypeError):
        return datetime(day.year, day.month, day.day, 11, 30, tzinfo=PARIS_TZ)


class _PublicationCounters:
    def __init__(self):
        self.open_days = 0
        self.published_on_open_days = 0
        self.published = 0
        self.punctual = 0
        self.lead_hours: list[float] = []
        self.categories_expected = 0
        self.categories_filled = 0
        self.items = 0
        self.items_with_photo = 0
        self.menus_with_note = 0

    @property
    def publication_rate(self):
        return _rate(self.published_on_open_days, self.open_days)

    @property
    def punctuality_rate(self):
        return _rate(self.punctual, self.published)

    @property
    def avg_lead_time_hours(self):
        if not self.lead_hours:
            return None
        return round(sum(self.lead_hours) / len(self.lead_hours), 1)

    def completeness(self) -> dict:
        return {
            'categories_filled_rate': _rate(self.categories_filled, self.categories_expected),
            'photo_rate': _rate(self.items_with_photo, self.items),
            'chef_note_rate': _rate(self.menus_with_note, self.published),
        }

    def as_summary(self) -> dict:
        return {
            'publication_rate': self.publication_rate,
            'punctuality_rate': self.punctuality_rate,
            'avg_lead_time_hours': self.avg_lead_time_hours,
            'completeness': self.completeness(),
        }


def _sites_in_scope(site_ids: list[int]) -> list[Restaurant]:
    if not site_ids:
        return []
    return (
        Restaurant.query.filter(Restaurant.id.in_(site_ids))
        .order_by(Restaurant.name)
        .all()
    )


def _menus_in_range(scope: Scope) -> list:
    return (
        db.session.query(
            Menu.id,
            Menu.restaurant_id,
            Menu.date,
            Menu.status,
            Menu.published_at,
            Menu.chef_note,
        )
        .filter(
            Menu.restaurant_id.in_(scope.site_ids),
            Menu.date >= scope.start,
            Menu.date <= scope.end,
        )
        .all()
    )


def _filled_categories_per_menu(scope: Scope) -> dict[int, set[int]]:
    parent_or_self = db.func.coalesce(MenuCategory.parent_id, MenuCategory.id)
    rows = (
        db.session.query(MenuItem.menu_id, parent_or_self.label('category_id'))
        .join(Menu, Menu.id == MenuItem.menu_id)
        .join(MenuCategory, MenuCategory.id == MenuItem.category_id)
        .filter(
            Menu.restaurant_id.in_(scope.site_ids),
            Menu.date >= scope.start,
            Menu.date <= scope.end,
        )
        .group_by(MenuItem.menu_id, parent_or_self)
        .all()
    )
    filled: dict[int, set[int]] = {}
    for menu_id, category_id in rows:
        filled.setdefault(menu_id, set()).add(category_id)
    return filled


def _photo_counts_per_menu(scope: Scope) -> dict[int, tuple[int, int]]:
    rows = (
        db.session.query(
            MenuItem.menu_id,
            db.func.count(MenuItem.id).label('total'),
            db.func.count(DishCatalog.image_url).label('with_photo'),
        )
        .join(Menu, Menu.id == MenuItem.menu_id)
        .join(DishCatalog, DishCatalog.id == MenuItem.dish_id)
        .filter(
            Menu.restaurant_id.in_(scope.site_ids),
            Menu.date >= scope.start,
            Menu.date <= scope.end,
        )
        .group_by(MenuItem.menu_id)
        .all()
    )
    return {row.menu_id: (row.total, row.with_photo) for row in rows}


def _top_level_category_counts(site_ids: list[int]) -> dict[int, int]:
    rows = (
        db.session.query(MenuCategory.restaurant_id, db.func.count(MenuCategory.id))
        .filter(
            MenuCategory.restaurant_id.in_(site_ids),
            MenuCategory.parent_id.is_(None),
        )
        .group_by(MenuCategory.restaurant_id)
        .all()
    )
    return {restaurant_id: count for restaurant_id, count in rows}


def _open_times(site_ids: list[int]) -> dict[tuple[int, int], str]:
    from ..models import RestaurantServiceHours

    rows = (
        db.session.query(
            RestaurantServiceHours.restaurant_id,
            RestaurantServiceHours.day_of_week,
            RestaurantServiceHours.open_time,
        )
        .filter(RestaurantServiceHours.restaurant_id.in_(site_ids))
        .all()
    )
    return {(restaurant_id, day): open_time for restaurant_id, day, open_time in rows}


def _last_published_at(site_ids: list[int]) -> dict[int, datetime]:
    rows = (
        db.session.query(Menu.restaurant_id, db.func.max(Menu.published_at))
        .filter(Menu.restaurant_id.in_(site_ids), Menu.status == 'published')
        .group_by(Menu.restaurant_id)
        .all()
    )
    return {restaurant_id: published_at for restaurant_id, published_at in rows if published_at}


def publication_stats(scope: Scope, include_matrix: bool = True) -> dict:
    """Publication compliance and content completeness per site over the period."""
    sites = _sites_in_scope(scope.site_ids)
    if not sites:
        return {'summary': _PublicationCounters().as_summary(), 'sites': [], 'matrix': []}

    menus = _menus_in_range(scope)
    filled = _filled_categories_per_menu(scope)
    photos = _photo_counts_per_menu(scope)
    expected_categories = _top_level_category_counts(scope.site_ids)
    closures = closures_by_site(scope.site_ids, scope.start, scope.end)
    open_times = _open_times(scope.site_ids)

    menus_by_site_date = {(menu.restaurant_id, menu.date): menu for menu in menus}

    overall = _PublicationCounters()
    site_rows = []

    for site in sites:
        counters = _PublicationCounters()
        service_days = set(site.get_service_days())
        site_closures = closures.get(site.id, [])
        expected = expected_categories.get(site.id, 0)

        day = scope.start
        while day <= scope.end:
            is_closed = any(start <= day <= end for start, end in site_closures)
            is_open = day.weekday() in service_days and not is_closed
            menu = menus_by_site_date.get((site.id, day))

            if is_open:
                counters.open_days += 1

            if menu is not None and menu.status == 'published':
                counters.published += 1
                if is_open:
                    counters.published_on_open_days += 1

                punctual = True
                if menu.published_at is not None:
                    service_start = _service_start(
                        day, open_times.get((site.id, day.weekday()), DEFAULT_OPEN_TIME)
                    )
                    lead = (
                        service_start - utc_naive_to_paris(menu.published_at)
                    ).total_seconds() / 3600
                    counters.lead_hours.append(round(lead, 2))
                    punctual = lead >= 0
                if punctual:
                    counters.punctual += 1

                counters.categories_expected += expected
                # A category removed after publication would push the rate above 1.
                counters.categories_filled += min(len(filled.get(menu.id, ())), expected)
                item_total, item_photos = photos.get(menu.id, (0, 0))
                counters.items += item_total
                counters.items_with_photo += item_photos
                if menu.chef_note:
                    counters.menus_with_note += 1

            day += timedelta(days=1)

        overall.open_days += counters.open_days
        overall.published_on_open_days += counters.published_on_open_days
        overall.published += counters.published
        overall.punctual += counters.punctual
        overall.lead_hours.extend(counters.lead_hours)
        overall.categories_expected += counters.categories_expected
        overall.categories_filled += counters.categories_filled
        overall.items += counters.items
        overall.items_with_photo += counters.items_with_photo
        overall.menus_with_note += counters.menus_with_note

        completeness = counters.completeness()
        site_rows.append({
            'site_id': site.id,
            'site': site.slug,
            'name': site.name,
            'publication_rate': counters.publication_rate,
            'punctuality_rate': counters.punctuality_rate,
            'avg_lead_time_hours': counters.avg_lead_time_hours,
            **completeness,
        })
    matrix = status_matrix(sites, scope.site_ids) if include_matrix else []
    return {'summary': overall.as_summary(), 'sites': site_rows, 'matrix': matrix}


def status_matrix(sites, site_ids) -> list[dict]:
    """Publication status per site over the rolling calendar window."""
    end = paris_today()
    start = end - timedelta(days=MATRIX_DAYS - 1)
    menus = {
        (menu.restaurant_id, menu.date): menu
        for menu in db.session.query(Menu.restaurant_id, Menu.date, Menu.status, Menu.published_at)
        .filter(Menu.restaurant_id.in_(site_ids), Menu.date >= start, Menu.date <= end)
        .all()
    }
    closures = closures_by_site(site_ids, start, end)
    open_times = _open_times(site_ids)

    matrix = []
    for site in sites:
        service_days = set(site.get_service_days())
        site_closures = closures.get(site.id, [])
        days = []
        day = start
        while day <= end:
            is_closed = any(from_ <= day <= to for from_, to in site_closures)
            is_open = day.weekday() in service_days and not is_closed
            menu = menus.get((site.id, day))
            status = 'closed'
            if menu is not None and menu.status == 'published':
                if not is_closed:
                    punctual = True
                    if menu.published_at is not None:
                        service_start = _service_start(
                            day, open_times.get((site.id, day.weekday()), DEFAULT_OPEN_TIME)
                        )
                        punctual = service_start >= utc_naive_to_paris(menu.published_at)
                    status = 'published_on_time' if punctual else 'published_late'
            elif is_open:
                status = 'draft' if menu is not None else 'missing'
            days.append({'date': day.isoformat(), 'status': status})
            day += timedelta(days=1)
        matrix.append({'site_id': site.id, 'site': site.slug, 'name': site.name, 'days': days})
    return matrix


def overview(scope: Scope, organization_id=None) -> dict:
    """Headline KPIs, org trend and per-site table for the dashboard home."""
    sites = _sites_in_scope(scope.site_ids)
    current = publication_stats(scope, include_matrix=False)
    previous = publication_stats(scope.previous(), include_matrix=False)

    current_summary = current['summary']
    previous_summary = previous['summary']
    rates_by_site = {row['site_id']: row for row in current['sites']}
    last_published = _last_published_at(scope.site_ids) if scope.site_ids else {}

    traffic = traffic_stats(scope, organization_id) if scope.site_ids else None
    traffic_previous = (
        traffic_stats(scope.previous(), organization_id) if scope.site_ids else None
    )
    traffic_by_date = {row['date']: row for row in (traffic['series'] if traffic else [])}
    traffic_by_site = {row['site_id']: row for row in (traffic['by_site'] if traffic else [])}

    satisfaction = satisfaction_stats(scope) if scope.site_ids else None
    satisfaction_previous = satisfaction_stats(scope.previous()) if scope.site_ids else None
    # Not read from the satisfaction series: it turns hourly over a single day,
    # weekly over a long period.
    daily_votes = (
        _votes_grouped(scope.site_ids, scope.start, scope.end, MenuVote.date)
        if scope.site_ids
        else {}
    )
    shares_by_date = {day: share(liked, votes) for day, (votes, liked) in daily_votes.items()}
    ratings_by_site = {row['site_id']: row for row in (satisfaction['by_site'] if satisfaction else [])}

    published_per_date: dict[date, int] = {}
    for menu in _menus_in_range(scope) if scope.site_ids else []:
        if menu.status == 'published':
            published_per_date[menu.date] = published_per_date.get(menu.date, 0) + 1

    trend = []
    day = scope.start
    while day <= scope.end:
        trend.append({
            'date': day.isoformat(),
            'published_sites': published_per_date.get(day, 0),
            'views': traffic_by_date.get(day.isoformat(), {}).get('views'),
            'unique_visitors': traffic_by_date.get(day.isoformat(), {}).get('unique_visitors'),
            'share': shares_by_date.get(day),
        })
        day += timedelta(days=1)

    site_rows = []
    for site in sites:
        rates = rates_by_site.get(site.id, {})
        published_at = last_published.get(site.id)
        site_rows.append({
            'site_id': site.id,
            'site': site.slug,
            'name': site.name,
            'is_active': site.is_active,
            'publication_rate': rates.get('publication_rate'),
            'punctuality_rate': rates.get('punctuality_rate'),
            'last_published_at': (
                utc_naive_to_paris(published_at).isoformat() if published_at else None
            ),
            'views': traffic_by_site.get(site.id, {}).get('views'),
            'views_sparkline': traffic_by_site.get(site.id, {}).get('sparkline'),
            'share': ratings_by_site.get(site.id, {}).get('share'),
            'votes': ratings_by_site.get(site.id, {}).get('votes'),
        })

    return {
        'period': {
            'start': scope.start.isoformat(),
            'end': scope.end.isoformat(),
            'days': scope.days,
        },
        'scope': {'site_count': len(sites)},
        'kpis': {
            'sites': {
                'total': len(sites),
                'active': sum(1 for site in sites if site.is_active),
            },
            'publication_rate': _metric(
                current_summary['publication_rate'], previous_summary['publication_rate']
            ),
            'punctuality_rate': _metric(
                current_summary['punctuality_rate'], previous_summary['punctuality_rate']
            ),
            'avg_lead_time_hours': _metric(
                current_summary['avg_lead_time_hours'], previous_summary['avg_lead_time_hours']
            ),
            'completeness': current_summary['completeness'],
            'views': _metric(
                traffic['totals']['views'] if traffic else None,
                traffic_previous['totals']['views'] if traffic_previous else None,
            ),
            'unique_visitors': _metric(
                traffic['totals']['unique_visitors'] if traffic else None,
                traffic_previous['totals']['unique_visitors'] if traffic_previous else None,
            ),
            'satisfaction': _metric(
                satisfaction['summary']['share'] if satisfaction else None,
                satisfaction_previous['summary']['share'] if satisfaction_previous else None,
            ),
            'participation_rate': _metric(
                satisfaction['summary']['participation_rate'] if satisfaction else None,
                (
                    satisfaction_previous['summary']['participation_rate']
                    if satisfaction_previous
                    else None
                ),
            ),
        },
        'trend': trend,
        'sites': site_rows,
        'top_dishes': (
            [dish for dish in satisfaction['dishes'] if not dish['to_watch']][:OVERVIEW_DISHES]
            if satisfaction else []
        ),
    }


SPARKLINE_DAYS = 14

# Signage screens refresh unattended all day; counting them as visits would make
# every other figure meaningless.
_SITE_VIEWS = db.and_(
    PageViewRollup.restaurant_id.isnot(None),
    PageViewRollup.page_kind != 'tv',
)


def _views_in_range(site_ids, start: date, end: date, *, all_kinds: bool = False):
    scope = PageViewRollup.restaurant_id.in_(site_ids)
    if not all_kinds:
        scope = db.and_(scope, _SITE_VIEWS)
    return db.session.query(PageViewRollup).filter(
        scope, PageViewRollup.date >= start, PageViewRollup.date <= end
    )


def _sum_by(site_ids, start: date, end: date, column, *, all_kinds: bool = False) -> dict:
    rows = (
        _views_in_range(site_ids, start, end, all_kinds=all_kinds)
        .with_entities(column, db.func.sum(PageViewRollup.views))
        .group_by(column)
        .all()
    )
    return {key: int(total or 0) for key, total in rows}


def views_per_site(site_ids, start: date, end: date) -> dict[int, int]:
    """Non-TV views per site over the window, as the traffic page and the alerts read them."""
    return _sum_by(site_ids, start, end, PageViewRollup.restaurant_id)


def votes_per_site(site_ids, start: date, end: date) -> dict[int, tuple[int, float]]:
    """(count, average rating) per site over the window."""
    return _votes_grouped(site_ids, start, end, MenuVote.restaurant_id)


def _daily_uniques(site_ids, start: date, end: date) -> dict[tuple[int, date], int]:
    """The estimate of each site and day of the window, summable over either axis."""
    return _daily_counts(site_ids, start, end, VisitorDailyUnique.unique_visitors, live_uniques)


def _daily_counts(site_ids, start: date, end: date, column, live) -> dict[tuple[int, date], int]:
    """A daily count of each site and day of the window.

    Today's stored row trails Redis between two flushes: comparing the two rather
    than adding them keeps the same visitors from being counted twice.
    """
    rows = (
        db.session.query(VisitorDailyUnique.restaurant_id, VisitorDailyUnique.date, column)
        .filter(
            VisitorDailyUnique.restaurant_id.in_(site_ids),
            VisitorDailyUnique.date >= start,
            VisitorDailyUnique.date <= end,
        )
        .all()
    )
    daily = {(site_id, day): int(count or 0) for site_id, day, count in rows}

    today = paris_today()
    if start <= today <= end:
        for site_id, count in live(site_ids, today).items():
            daily[(site_id, today)] = max(daily.get((site_id, today), 0), count)
    return daily


def screens_peak(site_ids, start: date, end: date) -> int | None:
    """The most screens on in one day: distinct within a day, not across days, whose
    ids are not comparable. None before any screen was counted.
    """
    by_day: dict[date, int] = {}
    for (_, day), count in _daily_counts(
        site_ids, start, end, VisitorDailyUnique.screens, live_screens
    ).items():
        by_day[day] = by_day.get(day, 0) + count
    return max(by_day.values(), default=0) or None


def uniques_per_site(site_ids, start: date, end: date) -> dict[int, int]:
    """Daily estimates summed over the window, per site."""
    totals: dict[int, int] = {}
    for (site_id, _), count in _daily_uniques(site_ids, start, end).items():
        totals[site_id] = totals.get(site_id, 0) + count
    return totals


def _uniques_by_date(site_ids, start: date, end: date) -> dict[date, int]:
    totals: dict[date, int] = {}
    for (_, day), count in _daily_uniques(site_ids, start, end).items():
        totals[day] = totals.get(day, 0) + count
    return totals


def _org_root_views(organization_id, start: date, end: date) -> int:
    if not organization_id:
        return 0
    total = (
        db.session.query(db.func.sum(PageViewRollup.views))
        .filter(
            PageViewRollup.organization_id == organization_id,
            PageViewRollup.page_kind.in_(ORG_PAGE_KINDS),
            PageViewRollup.date >= start,
            PageViewRollup.date <= end,
        )
        .scalar()
    )
    return int(total or 0)


def traffic_stats(scope: Scope, organization_id=None) -> dict:
    """Consultation of the public pages over the period, per day, site and hour."""
    sites = _sites_in_scope(scope.site_ids)
    if not sites:
        return {
            'granularity': 'day',
            'series': [], 'by_site': [], 'by_page_kind': [], 'hour_profile': [],
            'totals': {'views': 0, 'unique_visitors': 0, 'org_root_views': 0, 'screens': None},
            'capacity_reached': {'services': 0, 'sites': 0, 'usual_time': None},
        }

    site_ids = scope.site_ids
    views_by_date = _sum_by(site_ids, scope.start, scope.end, PageViewRollup.date)
    views_by_site = _sum_by(site_ids, scope.start, scope.end, PageViewRollup.restaurant_id)
    views_by_hour = _sum_by(site_ids, scope.start, scope.end, PageViewRollup.hour)
    views_by_kind = _sum_by(
        site_ids, scope.start, scope.end, PageViewRollup.page_kind, all_kinds=True
    )
    previous = scope.previous()
    previous_by_site = _sum_by(site_ids, previous.start, previous.end, PageViewRollup.restaurant_id)

    uniques_by_site = uniques_per_site(site_ids, scope.start, scope.end)
    uniques_by_date = _uniques_by_date(site_ids, scope.start, scope.end)

    sparkline_start = max(scope.start, scope.end - timedelta(days=SPARKLINE_DAYS - 1))
    sparkline_rows = (
        _views_in_range(site_ids, sparkline_start, scope.end)
        .with_entities(
            PageViewRollup.restaurant_id, PageViewRollup.date, db.func.sum(PageViewRollup.views)
        )
        .group_by(PageViewRollup.restaurant_id, PageViewRollup.date)
        .all()
    )
    sparklines: dict[int, dict[date, int]] = {}
    for site_id, day, total in sparkline_rows:
        sparklines.setdefault(site_id, {})[day] = int(total or 0)

    series = []
    day = scope.start
    while day <= scope.end:
        series.append({
            'date': day.isoformat(),
            'views': views_by_date.get(day, 0),
            'unique_visitors': uniques_by_date.get(day, 0),
        })
        day += timedelta(days=1)

    sparkline_days = []
    day = sparkline_start
    while day <= scope.end:
        sparkline_days.append(day)
        day += timedelta(days=1)

    by_site = []
    for site in sites:
        current = views_by_site.get(site.id, 0)
        before = previous_by_site.get(site.id, 0)
        by_site.append({
            'site_id': site.id,
            'site': site.slug,
            'name': site.name,
            'views': current,
            'unique_visitors': uniques_by_site.get(site.id, 0),
            'delta_pct': (
                round((current - before) / before * 100, 1) if before else None
            ),
            'sparkline': [sparklines.get(site.id, {}).get(d, 0) for d in sparkline_days],
        })

    return {
        'granularity': 'hour' if scope.days == 1 else 'day',
        'series': series,
        'by_site': by_site,
        'by_page_kind': [
            {'page_kind': kind, 'views': total} for kind, total in sorted(views_by_kind.items())
        ],
        'hour_profile': [
            {'hour': hour, 'views': views_by_hour.get(hour, 0)} for hour in range(24)
        ],
        'totals': {
            'views': sum(views_by_date.values()),
            'unique_visitors': sum(uniques_by_site.values()),
            'org_root_views': _org_root_views(organization_id, scope.start, scope.end),
            'screens': screens_peak(site_ids, scope.start, scope.end),
        },
        'capacity_reached': _capacity_reached(site_ids, scope.start, scope.end),
    }


def _capacity_reached(site_ids, start: date, end: date) -> dict:
    rows = (
        ServiceLiveStatus.query
        .with_entities(ServiceLiveStatus.restaurant_id, ServiceLiveStatus.capacity_reached_at)
        .filter(
            ServiceLiveStatus.restaurant_id.in_(site_ids),
            ServiceLiveStatus.day.between(start, end),
            ServiceLiveStatus.capacity_reached_at.isnot(None),
        )
        .all()
    )
    if not rows:
        return {'services': 0, 'sites': 0, 'usual_time': None}
    times = [reached.astimezone(PARIS_TZ) for _, reached in rows]
    minutes = [time.hour * 60 + time.minute for time in times]
    usual = 5 * round(statistics.median(minutes) / 5)
    return {
        'services': len(rows),
        'sites': len({site_id for site_id, _ in rows}),
        'usual_time': f'{usual // 60:02d}:{usual % 60:02d}',
    }


# Past a month, daily bars are mostly empty at the volumes a site collects.
WEEKLY_AFTER_DAYS = 31
OVERVIEW_DISHES = 5


def _votes_grouped(site_ids, start: date, end: date, column):
    """(votes, positive votes) per value of `column` over the period."""
    rows = (
        db.session.query(column, db.func.count(MenuVote.id), liked_count())
        .filter(
            MenuVote.restaurant_id.in_(site_ids),
            MenuVote.date >= start,
            MenuVote.date <= end,
        )
        .group_by(column)
        .all()
    )
    return {key: (int(votes), int(liked)) for key, votes, liked in rows}


def _change(current: float | None, before: float | None) -> float | None:
    return round(current - before, 3) if current is not None and before is not None else None


def _vote_settings(sites: list[Restaurant]) -> dict:
    """What the sites in scope currently offer, to read the numbers against.

    The dish question resolves a preset per site, so it is answered for a single
    site only: doing it for a whole organization would cost a query per site.
    """
    presets = {site.vote_icon_preset for site in sites}
    return {
        'site_count': len(sites),
        'sites_with_vote': sum(1 for site in sites if site.vote_enabled),
        'icon_preset': presets.pop() if len(presets) == 1 else None,
        'dish_question': bool(sites[0].get_votable_category_ids()) if len(sites) == 1 else None,
        'first_signal_votes': threshold('RATINGS_FIRST_SIGNAL_VOTES'),
        'solid_votes': threshold('RATINGS_SOLID_VOTES'),
    }


def _rated_dishes(scope: Scope, shares: dict[int, float | None]) -> list[dict]:
    """Every dish voted on over the period, best adjusted share first."""
    rows = (
        db.session.query(
            DishCatalog.id,
            DishCatalog.name,
            Restaurant.id,
            Restaurant.slug,
            Restaurant.name,
            db.func.count(MenuVote.id),
            liked_count(),
        )
        .join(menu_vote_dishes, menu_vote_dishes.c.vote_id == MenuVote.id)
        .join(DishCatalog, DishCatalog.id == menu_vote_dishes.c.dish_id)
        .join(Restaurant, Restaurant.id == MenuVote.restaurant_id)
        .filter(
            MenuVote.restaurant_id.in_(scope.site_ids),
            MenuVote.date >= scope.start,
            MenuVote.date <= scope.end,
        )
        .group_by(DishCatalog.id, DishCatalog.name, Restaurant.id, Restaurant.slug, Restaurant.name)
        .all()
    )
    served = last_served([row[0] for row in rows], paris_today())
    dishes = []
    for dish_id, name, site_id, site_slug, site_name, votes, liked in rows:
        baseline = shares.get(site_id)
        reading = dish_reading(int(votes), int(liked), baseline)
        day = served.get(dish_id)
        dishes.append({
            'dish_id': dish_id,
            'name': name,
            'site_id': site_id,
            'site': site_slug,
            'site_name': site_name,
            **reading,
            'to_watch': to_watch(reading, baseline),
            'last_served': day.isoformat() if day else None,
        })
    dishes.sort(key=lambda row: (-row['adjusted'], row['name'].lower()))
    return dishes


def _series(scope: Scope) -> tuple[str, list[dict]]:
    if scope.days == 1:
        # A single day: the daily curve would be one point, the hourly one shows
        # when the service was rated.
        paris_hour = db.func.extract(
            'hour', db.func.timezone('Europe/Paris', MenuVote.created_at)
        )
        by_hour = _votes_grouped(scope.site_ids, scope.start, scope.end, paris_hour)
        return 'hour', [
            {'hour': hour, 'votes': by_hour.get(hour, (0, 0))[0],
             'liked': by_hour.get(hour, (0, 0))[1]}
            for hour in range(24)
        ]

    by_date = _votes_grouped(scope.site_ids, scope.start, scope.end, MenuVote.date)
    weekly = scope.days > WEEKLY_AFTER_DAYS
    buckets: dict[date, list[int]] = {}
    day = scope.start
    while day <= scope.end:
        key = day - timedelta(days=day.weekday()) if weekly else day
        votes, liked = by_date.get(day, (0, 0))
        bucket = buckets.setdefault(key, [0, 0])
        bucket[0] += votes
        bucket[1] += liked
        day += timedelta(days=1)
    return ('week' if weekly else 'day'), [
        {'date': key.isoformat(), 'votes': votes, 'liked': liked}
        for key, (votes, liked) in buckets.items()
    ]


def satisfaction_stats(scope: Scope) -> dict:
    """Ratings of the published menus over the period, per day, site and dish."""
    sites = _sites_in_scope(scope.site_ids)
    if not sites:
        return {
            'summary': {
                'votes': 0, 'liked': 0, 'share': None, 'delta': None, 'with_dish': 0,
                'participation_rate': None, 'distribution': {'1': 0, '2': 0, '3': 0},
            },
            'granularity': 'day', 'series': [], 'by_site': [], 'dishes': [],
            'settings': _vote_settings(sites),
        }

    site_ids = scope.site_ids
    by_site = _votes_grouped(site_ids, scope.start, scope.end, MenuVote.restaurant_id)
    previous = scope.previous()
    previous_by_site = _votes_grouped(site_ids, previous.start, previous.end, MenuVote.restaurant_id)

    in_period = (
        MenuVote.restaurant_id.in_(site_ids),
        MenuVote.date >= scope.start,
        MenuVote.date <= scope.end,
    )
    distribution = {'1': 0, '2': 0, '3': 0}
    for rating, count in (
        db.session.query(MenuVote.rating, db.func.count(MenuVote.id))
        .filter(*in_period)
        .group_by(MenuVote.rating)
        .all()
    ):
        distribution[str(int(rating))] = int(count)
    with_dish = (
        db.session.query(db.func.count(db.distinct(menu_vote_dishes.c.vote_id)))
        .join(MenuVote, MenuVote.id == menu_vote_dishes.c.vote_id)
        .filter(*in_period)
        .scalar()
    ) or 0

    uniques_by_site = uniques_per_site(site_ids, scope.start, scope.end)
    shares = {site_id: share(liked, votes) for site_id, (votes, liked) in by_site.items()}
    site_rows = []
    for site in sites:
        votes, liked = by_site.get(site.id, (0, 0))
        before_votes, before_liked = previous_by_site.get(site.id, (0, 0))
        site_rows.append({
            'site_id': site.id,
            'site': site.slug,
            'name': site.name,
            'votes': votes,
            'liked': liked,
            'share': shares.get(site.id),
            'participation_rate': _rate(votes, uniques_by_site.get(site.id, 0)),
            'delta': _change(shares.get(site.id), share(before_liked, before_votes)),
        })

    total_votes = sum(votes for votes, _ in by_site.values())
    total_liked = sum(liked for _, liked in by_site.values())
    before_share = share(
        sum(liked for _, liked in previous_by_site.values()),
        sum(votes for votes, _ in previous_by_site.values()),
    )
    granularity, series = _series(scope)
    return {
        'summary': {
            'votes': total_votes,
            'liked': total_liked,
            'share': share(total_liked, total_votes),
            'delta': _change(share(total_liked, total_votes), before_share),
            'with_dish': int(with_dish),
            'participation_rate': _rate(total_votes, sum(uniques_by_site.values())),
            'distribution': distribution,
        },
        'granularity': granularity,
        'series': series,
        'by_site': site_rows,
        'dishes': _rated_dishes(scope, shares),
        'settings': _vote_settings(sites),
    }
