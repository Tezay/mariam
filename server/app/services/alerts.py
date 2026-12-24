"""Live alerts, computed on demand and never stored.

One set of rules for every account: the scope is the sites the caller may
read, and each rule says whether it is for the team of a site, for the
supervisors of an organization, or for both. Beyond one site each rule folds
into a single entry naming the sites it caught, which is what keeps a
thirty-site bell readable.
"""
import os
from collections.abc import Callable
from dataclasses import dataclass
from datetime import date, timedelta
from enum import Enum
from functools import cached_property

from ..extensions import db
from ..models import AuditLog, Menu, Restaurant, User
from ..models.restaurant import RestaurantServiceHours
from ..utils.time import format_date_fr, paris_now, utc_now_naive
from . import holidays
from .access import ADMIN, member_site_ids, supervised_site_ids
from .analytics_stats import uniques_per_site, views_per_site, votes_per_site
from .anti_abuse import env_cap
from .service_calendar import closures_by_site, is_closed, is_open_on, open_days_by_site
from .subscriptions import EXPIRED, due_reminder, end_ahead, periods_by_site, standing


def _threshold(name: str, default: float) -> float:
    try:
        return float(os.environ.get(name, default))
    except ValueError:
        return default


TRAFFIC_BASELINE_WEEKS = 4
SATISFACTION_DAYS = 7
RENEWAL_WARNING_DAYS = 30


@dataclass(frozen=True)
class Finding:
    site_id: int
    site_name: str
    detail: str


class Audience(Enum):
    SITE_TEAM = 'site_team'
    SUPERVISOR = 'supervisor'


@dataclass
class Context:
    user: User
    sites: list
    site_ids: list[int]
    today: date
    hour: int
    time: str
    weekday: int
    prefs: dict
    multi: bool
    audience: Audience

    @cached_property
    def without_menu_today(self) -> list[Finding]:
        """Sites that serve today with no published menu. Two rules read it."""
        serves = _serves(self, self.today)
        published = _published_menu_ids(self.site_ids, self.today)
        label = format_date_fr(self.today, weekday=True, year=False)
        return [
            Finding(site.id, site.name, f"Le menu du {label} n'est pas encore publié.")
            for site in self.sites
            if serves.get(site.id) and site.id not in published
        ]


def _entry(key: str, severity: str, single: str, plural: str, findings: list[Finding],
           context: Context) -> list[dict]:
    """One alert per rule, worded for a single site or for several."""
    if not findings:
        return []
    names = [finding.site_name for finding in findings]
    sites = {site.id: site for site in context.sites}
    grouped = context.multi
    return [{
        'key': key,
        'severity': severity,
        'title': (
            plural.format(count=len(findings), s='s' if len(findings) > 1 else '')
            if grouped else single
        ),
        'body': ', '.join(names) if grouped else findings[0].detail,
        'sites': [
            {
                'slug': sites[finding.site_id].slug,
                'name': finding.site_name,
                'org': sites[finding.site_id].organization.slug,
            }
            for finding in findings
        ],
    }]


def _serves(context: Context, day: date) -> dict[int, bool]:
    closures = closures_by_site(context.site_ids, day, day)
    return {
        site.id: is_open_on(site, day, closures.get(site.id, []))
        for site in context.sites
    }


def _published_menu_ids(site_ids: list[int], day: date) -> set[int]:
    """Sites whose menu for that day is published and carries at least one dish."""
    rows = (
        db.session.query(Menu.restaurant_id, db.func.count(Menu.id))
        .join(Menu.items)
        .filter(Menu.restaurant_id.in_(site_ids), Menu.date == day, Menu.status == 'published')
        .group_by(Menu.restaurant_id)
        .all()
    )
    return {site_id for site_id, items in rows if items}


# ── Rules ────────────────────────────────────────────────────────────────────

def _menu_today(context: Context) -> list[dict]:
    return _entry(
        f'menu_unpublished:{context.today}', 'warning',
        'Menu non publié', '{count} site{s} sans menu aujourd’hui',
        context.without_menu_today, context,
    )


def _service_without_menu(context: Context) -> list[dict]:
    missing = context.without_menu_today
    if not missing:
        return []

    hours = {
        row.restaurant_id: row
        for row in RestaurantServiceHours.query.filter(
            RestaurantServiceHours.restaurant_id.in_([f.site_id for f in missing]),
            RestaurantServiceHours.day_of_week == context.weekday,
        ).all()
    }
    serving_now = [
        finding for finding in missing
        if (row := hours.get(finding.site_id))
        and row.open_time and row.close_time
        and row.open_time <= context.time <= row.close_time
    ]
    return _entry(
        f'service_active:{context.today}', 'error',
        'Service en cours sans menu publié',
        '{count} site{s} en service sans menu publié',
        [
            Finding(f.site_id, f.site_name,
                    "Le service est actif mais le menu n'est pas visible par vos étudiants.")
            for f in serving_now
        ],
        context,
    )


def _menu_tomorrow(context: Context) -> list[dict]:
    tomorrow = context.today + timedelta(days=1)
    serves = _serves(context, tomorrow)
    published = _published_menu_ids(context.site_ids, tomorrow)
    label = format_date_fr(tomorrow, weekday=True, year=False)
    return _entry(
        f'menu_tomorrow:{tomorrow}', 'warning',
        'Menu de demain non préparé', '{count} site{s} sans menu demain',
        [
            Finding(site.id, site.name, f"Le menu du {label} est encore vide.")
            for site in context.sites
            if context.hour >= site.menu_reminder_hour
            and serves.get(site.id) and site.id not in published
        ],
        context,
    )


def _traffic_drop(context: Context) -> list[dict]:
    yesterday = context.today - timedelta(days=1)
    floor = env_cap('ALERT_MIN_VIEWS', 50)
    ratio = _threshold('ALERT_TRAFFIC_DROP_PCT', 0.5)
    # Same weekday only: a Monday is not comparable to a Sunday on a campus.
    earlier = [yesterday - timedelta(weeks=week) for week in range(1, TRAFFIC_BASELINE_WEEKS + 1)]
    views = {day: views_per_site(context.site_ids, day, day) for day in (yesterday, *earlier)}
    closures = closures_by_site(context.site_ids, earlier[-1], yesterday)

    findings = []
    for site in context.sites:
        ranges = closures.get(site.id, [])
        if not is_open_on(site, yesterday, ranges):
            continue
        history = [views[day].get(site.id, 0) for day in earlier if not is_closed(day, ranges)]
        average = sum(history) / len(history) if history else 0
        seen = views[yesterday].get(site.id, 0)
        if average >= floor and seen < average * ratio:
            findings.append(Finding(
                site.id, site.name,
                f'{seen} consultations hier, {round(average)} en moyenne les mêmes jours.',
            ))
    return _entry(
        f'traffic_drop:{yesterday}', 'warning',
        'Fréquentation en baisse', '{count} site{s} en baisse de fréquentation',
        findings, context,
    )


def _low_satisfaction(context: Context) -> list[dict]:
    start = context.today - timedelta(days=SATISFACTION_DAYS - 1)
    floor = env_cap('ALERT_MIN_VOTES', 30)
    threshold = _threshold('ALERT_LOW_SCORE', 1.8)
    totals = votes_per_site(context.site_ids, start, context.today)

    findings = []
    for site in context.sites:
        count, average = totals.get(site.id, (0, 0.0))
        if count >= floor and average < threshold:
            findings.append(Finding(
                site.id, site.name,
                f'{average:.1f} sur 3 cette semaine, sur {count} avis.'.replace('.', ',', 1),
            ))
    return _entry(
        f'low_satisfaction:{context.today}', 'warning',
        'Satisfaction en baisse', '{count} site{s} sous le seuil de satisfaction',
        findings, context,
    )


def _vote_anomaly(context: Context) -> list[dict]:
    yesterday = context.today - timedelta(days=1)
    floor = env_cap('ALERT_MIN_VOTES', 30)
    ratio = _threshold('ALERT_VOTE_ANOMALY_RATIO', 1.5)
    totals = votes_per_site(context.site_ids, yesterday, yesterday)
    uniques = uniques_per_site(context.site_ids, yesterday, yesterday)

    findings = []
    for site in context.sites:
        count, _ = totals.get(site.id, (0, 0.0))
        seen = uniques.get(site.id, 0)
        if count >= floor and seen and count > seen * ratio:
            findings.append(Finding(
                site.id, site.name,
                f'{count} votes hier pour {seen} visiteurs uniques.',
            ))
    return _entry(
        f'vote_anomaly:{yesterday}', 'warning',
        'Votes suspects', '{count} site{s} aux votes suspects',
        findings, context,
    )


def _site_inactive(context: Context) -> list[dict]:
    """Only a director can act on this: a site admin would be the silent one."""
    days = env_cap('ALERT_INACTIVE_DAYS', 7)
    cutoff = utc_now_naive() - timedelta(days=days)
    rows = (
        db.session.query(AuditLog.restaurant_id, db.func.max(AuditLog.created_at))
        .filter(AuditLog.restaurant_id.in_(context.site_ids))
        .group_by(AuditLog.restaurant_id)
        .all()
    )
    last_seen = {site_id: seen for site_id, seen in rows}
    open_days = open_days_by_site(
        context.sites, context.today - timedelta(days=days), context.today - timedelta(days=1)
    )
    findings = [
        Finding(site.id, site.name,
                f'Aucune action enregistrée depuis plus de {days} jours.')
        for site in context.sites
        if open_days[site.id]
        and ((seen := last_seen.get(site.id)) is None or seen < cutoff)
    ]
    return _entry(
        f'site_inactive:{context.today}', 'warning',
        'Site sans activité', '{count} site{s} sans activité',
        findings, context,
    )


def _subscription(context: Context) -> list[dict]:
    """For those who buy the subscription or oversee it: never a site's editors."""
    overseen = member_site_ids(context.user, (ADMIN,)) | supervised_site_ids(context.user)
    sites = [site for site in context.sites if site.id in overseen]
    periods = periods_by_site([site.id for site in sites])
    renewal, ending = [], []
    urgent = trial = False
    for site in sites:
        position = standing(periods[site.id], context.today)
        if position.state == EXPIRED:
            label = format_date_fr(position.past[0].ends_on)
            text = (
                f"L'essai gratuit de {site.name} a pris fin le {label}."
                if position.past[0].kind == 'trial'
                else f"L'abonnement de {site.name} est arrivé à échéance le {label}."
            )
            renewal.append(Finding(site.id, site.name, text))
            urgent = True
        elif (end := end_ahead(position)) and due_reminder(end) is not None:
            label = format_date_fr(end.ends_on)
            if end.reason == 'ending':
                ending.append(Finding(
                    site.id, site.name, f'Le service de {site.name} prend fin le {label}.'
                ))
            else:
                what = "L'essai gratuit" if end.reason == 'trial' else "L'abonnement"
                renewal.append(Finding(
                    site.id, site.name, f'{what} de {site.name} se termine le {label}.'
                ))
                trial |= end.reason == 'trial'
                urgent |= end.days_left <= RENEWAL_WARNING_DAYS
    return [
        *_entry(
            f'subscription_renewal:{context.today}', 'warning' if urgent else 'info',
            "Fin de l'essai gratuit" if trial else 'Abonnement à renouveler',
            '{count} abonnement{s} à renouveler', renewal, context,
        ),
        *_entry(
            f'subscription_ending:{context.today}', 'info',
            'Fin de service annoncée', '{count} site{s} en fin de service', ending, context,
        ),
    ]


def _holidays(context: Context) -> list[dict]:
    """One entry per date, whatever the number of sites: the calendar is national."""
    days_before = int(context.prefs.get('holiday_alert_days_before', 5))
    horizon = context.today + timedelta(days=days_before)
    feries = holidays.get_jours_feries(context.today.year) or []
    if horizon.year > context.today.year:
        feries += holidays.get_jours_feries(context.today.year + 1) or []

    alerts = []
    for ferie in feries:
        try:
            day = date.fromisoformat(ferie['date'])
        except ValueError:
            continue
        if not context.today <= day <= horizon or not any(_serves(context, day).values()):
            continue
        delta = (day - context.today).days
        label = 'demain' if delta == 1 else f'dans {delta}j' if delta > 1 else "aujourd'hui"
        alerts.append({
            'key': f'holiday:{ferie["date"]}',
            'severity': 'info',
            'title': f'Jour férié {label}',
            'body': f'{ferie["description"]} — {format_date_fr(day, weekday=True, year=False)}',
            'sites': [],
        })
    return alerts


@dataclass(frozen=True)
class Rule:
    # None: a rule no switch turns off.
    preference: str | None
    check: Callable[[Context], list[dict]]
    only: Audience | None = None
    digest: bool = True
    # A state its rule restates each day: pushed again once a week at most.
    weekly: bool = False


# Kept in step with client/src/features/notifications/NotificationPreferences.tsx,
# which shows an account the switches of its own rules.
RULES = [
    Rule('notify_menu_unpublished', _menu_today, only=Audience.SITE_TEAM),
    Rule('notify_menu_during_service', _service_without_menu),
    Rule('notify_menu_tomorrow', _menu_tomorrow, only=Audience.SITE_TEAM),
    Rule('notify_traffic_drop', _traffic_drop),
    Rule('notify_low_satisfaction', _low_satisfaction, weekly=True),
    Rule('notify_vote_anomaly', _vote_anomaly),
    Rule('notify_site_inactive', _site_inactive, only=Audience.SUPERVISOR, weekly=True),
    Rule('notify_holiday_approaching', _holidays, only=Audience.SITE_TEAM),
    # Its emails go to the site's admins alone, from their own job.
    Rule(None, _subscription, digest=False),
]


def build_context(
    user, site_ids: list[int], audience: Audience, multi: bool
) -> Context | None:
    sites = (
        Restaurant.query
        .filter(Restaurant.id.in_(site_ids), Restaurant.is_active.is_(True))
        .order_by(Restaurant.name.asc())
        .all()
    )
    if not sites:
        return None
    now = paris_now()
    return Context(
        user=user,
        sites=sites,
        site_ids=[site.id for site in sites],
        today=now.date(),
        hour=now.hour,
        time=now.strftime('%H:%M'),
        weekday=now.weekday(),
        prefs=user.get_notification_preferences(),
        multi=multi,
        audience=audience,
    )


def live_alerts(
    user, site_ids: list[int], *, digest: bool = False, push: bool = False
) -> list[dict]:
    """Active alerts for these sites, worst first: the team's rules on the sites the
    account belongs to, the supervisor's on those it only supervises. `digest` keeps
    the rules the weekly summary carries. `push` keeps those the account switched on
    for its browsers, each with the `push_key` that goes out once.
    """
    team = member_site_ids(user)
    alerts = []
    for audience, ids in (
        (Audience.SITE_TEAM, [site_id for site_id in site_ids if site_id in team]),
        (Audience.SUPERVISOR, [site_id for site_id in site_ids if site_id not in team]),
    ):
        # Worded for all the account's sites: two contexts of one site each are two sites.
        context = build_context(user, ids, audience, multi=len(site_ids) > 1)
        if context is None:
            continue
        for rule in RULES:
            if rule.only not in (None, audience) or (digest and not rule.digest):
                continue
            if not push:
                alerts.extend(rule.check(context))
            elif rule.preference and context.prefs.get(rule.preference, True):
                alerts.extend(_with_push_key(alert, rule, context) for alert in rule.check(context))

    order = {'error': 0, 'warning': 1, 'info': 2}
    alerts.sort(key=lambda alert: order.get(alert['severity'], 3))
    return alerts


def _with_push_key(alert: dict, rule: Rule, context: Context) -> dict:
    if not rule.weekly:
        return {**alert, 'push_key': alert['key']}
    year, week, _ = context.today.isocalendar()
    return {**alert, 'push_key': f"{alert['key'].partition(':')[0]}:{year}-W{week:02d}"}


def with_novelty(user, alerts: list[dict]) -> list[dict]:
    seen = set(user.alerts_seen or [])
    return [{**alert, 'new': alert['key'] not in seen} for alert in alerts]


def mark_seen(user, keys: set[str], live: list[dict]) -> None:
    """Only live keys are kept: a key stops mattering once its alert is gone."""
    live_keys = {alert['key'] for alert in live}
    user.alerts_seen = sorted(live_keys & (set(user.alerts_seen or []) | keys))
