"""The bell's alerts, pushed to the browsers of the accounts that enabled them."""
import logging
from urllib.parse import quote

from ..extensions import db
from ..models import AccountPushSubscription, Organization, Restaurant, User
from ..utils.time import paris_now
from .access import accessible_restaurant_ids
from .alerts import live_alerts
from .notification_service import send_push_notification
from .redis_client import acquire_job_lock, get_redis

logger = logging.getLogger(__name__)

# Paris hours: an alert raised outside them waits in the bell, then goes out at 8.
SENDING_HOURS = range(8, 21)
# Longer than any push key stays live: it holds a day, or a week.
SENT_SECONDS = 8 * 24 * 3600


# Where a notification opens on the site it names; anything else opens the dashboard.
MENU_RULES = {'menu_unpublished', 'service_active', 'menu_tomorrow'}
STATS_RULES = {'traffic_drop', 'low_satisfaction', 'vote_anomaly'}


def _site_page(alert: dict, orgs: dict[str, str]) -> str:
    rule, _, day = alert['key'].partition(':')
    if len(alert['sites']) != 1:
        return '/admin'
    site = alert['sites'][0]['slug']
    base = f'/admin/{orgs[site]}/{site}'
    if rule in MENU_RULES:
        return f'{base}/calendar?date={day}'
    return f'{base}/stats' if rule in STATS_RULES else base


def _payload(alert: dict, orgs: dict[str, str]) -> dict:
    page = _site_page(alert, orgs)
    separator = '&' if '?' in page else '?'
    return {
        'title': alert['title'],
        'body': alert['body'],
        'url': f'{page}{separator}alert={quote(alert["key"], safe="")}',
        'tag': alert['key'].replace(':', '_'),
    }


def _org_slugs(site_ids: list[int]) -> dict[str, str]:
    rows = (
        db.session.query(Restaurant.slug, Organization.slug)
        .join(Organization, Organization.id == Restaurant.organization_id)
        .filter(Restaurant.id.in_(site_ids))
        .all()
    )
    return dict(rows)


def send_alerts() -> int:
    """Each alert once per account, to all its browsers. Without Redis nothing
    remembers what went out, so nothing does.
    """
    redis = get_redis()
    if redis is None:
        logger.warning('Redis unavailable, account alerts not pushed')
        return 0

    sent = 0
    users = (
        User.query.filter(User.is_active.is_(True))
        .filter(User.id.in_(db.session.query(AccountPushSubscription.user_id)))
        .all()
    )
    for user in users:
        site_ids = sorted(accessible_restaurant_ids(user))
        alerts = live_alerts(user, site_ids, push=True)
        fresh = [
            alert for alert in alerts
            if redis.set(f'mariam:account_push:{user.id}:{alert["push_key"]}', '1',
                         nx=True, ex=SENT_SECONDS)
        ]
        if not fresh:
            continue
        orgs = _org_slugs(site_ids)
        for alert in fresh:
            payload = _payload(alert, orgs)
            for device in list(user.push_devices):
                if send_push_notification(device.subscription_info(), payload):
                    device.last_notified_at = paris_now()
                    sent += 1
        db.session.commit()
    return sent


def run_job(app) -> None:
    with app.app_context():
        now = paris_now()
        if now.hour not in SENDING_HOURS:
            return
        if not acquire_job_lock(f'mariam:account_push_lock:{now:%Y%m%d%H%M}', 600):
            return
        try:
            sent = send_alerts()
        except Exception:
            logger.exception('Account alerts not pushed')
            db.session.rollback()
            return
        if sent:
            logger.info('%d account alert(s) pushed', sent)
