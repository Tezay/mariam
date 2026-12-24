import json
import logging
import os
from collections.abc import Iterable
from datetime import date, time, timedelta

from pywebpush import WebPushException, webpush

from ..extensions import db
from ..models import (
    AccountPushSubscription,
    Event,
    ExceptionalClosure,
    Menu,
    MenuItem,
    PushSubscription,
    Restaurant,
)
from ..utils.push_endpoint import is_push_service_url
from ..utils.time import format_date_fr, paris_now, paris_today, weekday_fr
from ..utils.urls import public_page_path
from .redis_client import acquire_job_lock
from .service_calendar import served_menus

logger = logging.getLogger(__name__)

# Paris hours of what goes out at no hour its reader chose.
SENDING_HOURS = range(8, 21)
IMAGES = {'icon': '/web-app-manifest-192x192.png', 'badge': '/favicon-96x96.png'}


def get_vapid_claims():
    return {
        'private_key': os.environ.get('VAPID_PRIVATE_KEY', ''),
        'claims': {
            'sub': f"mailto:{os.environ.get('VAPID_CONTACT_EMAIL', '')}"
        }
    }


def get_vapid_public_key():
    return os.environ.get('VAPID_PUBLIC_KEY', '')


def send_push_notification(subscription_info: dict, payload: dict) -> bool:
    """False when nothing was sent. A subscription whose endpoint is not a push
    service, or one the push service no longer knows (404, 410), is deleted.
    """
    endpoint = subscription_info['endpoint']
    # Checked again where the request leaves: a row can predate the check the
    # routes make.
    if not is_push_service_url(endpoint):
        logger.warning('Subscription dropped, not on a push service: %r', endpoint[:80])
        _remove_subscription(endpoint)
        return False

    vapid = get_vapid_claims()

    if not vapid['private_key']:
        logger.warning("VAPID_PRIVATE_KEY unset, notification skipped")
        return False

    # Urgency and Topic: docs/ARCHITECTURE.md, "Push notifications".
    topic = payload.get('tag', '')
    push_headers: dict[str, str | int | float] = {'Urgency': 'high'}
    if topic:
        # RFC 8030: at most 32 characters of the base64url alphabet.
        push_headers['Topic'] = topic[:32]

    try:
        resp = webpush(
            subscription_info=subscription_info,
            data=json.dumps(payload, ensure_ascii=False),
            vapid_private_key=vapid['private_key'],
            vapid_claims=vapid['claims'],
            timeout=10,
            ttl=86400,
            headers=push_headers,
        )
        logger.debug(
            "Push sent (HTTP %s) to %s",
            resp.status_code,
            endpoint[:80],
        )
        return True

    except WebPushException as e:
        status_code = e.response.status_code if e.response is not None else None

        if status_code in (404, 410):
            # The browser dropped this endpoint.
            logger.info(f"Endpoint gone (HTTP {status_code}), removing it: {endpoint[:80]}...")
            _remove_subscription(endpoint)
            return False

        logger.error("Web Push failed (HTTP %s): %s", status_code, e)
        return False

    except Exception as e:
        logger.error("Push failed: %s", e)
        return False


def _remove_subscription(endpoint: str):
    for model in (PushSubscription, AccountPushSubscription):
        sub = model.query.filter_by(endpoint=endpoint).first()
        if sub:
            db.session.delete(sub)
            db.session.commit()
            logger.info('%s %s removed', model.__name__, sub.id)


def send_to_all(subscriptions: Iterable, payload: dict) -> int:
    # Read before the first send: dropping a dead endpoint commits, and a row
    # deleted meanwhile could no longer be read.
    infos = [subscription.subscription_info() for subscription in subscriptions]
    return sum(send_push_notification(info, payload) for info in infos)


def _menu_body(items: Iterable[MenuItem]) -> str:
    """The first dish of each category still in stock."""
    first: dict[int, str] = {}
    for item in items:
        if not item.is_out_of_stock:
            first.setdefault(item.category_id, item.dish.name)
    return '\n'.join(f'• {name}' for name in first.values())


def menu_payload(menu: Menu, tomorrow: bool) -> dict | None:
    """None when no dish is left to announce."""
    body = _menu_body(menu.items)
    if not body:
        return None
    page = public_page_path(menu.restaurant, menu.date if tomorrow else None)
    return {
        'title': (
            f'\U0001F37D\uFE0F Menu de demain ({weekday_fr(menu.date)})'
            if tomorrow else '\U0001F37D\uFE0F Menu du jour'
        ),
        'body': body,
        'url': page,
        'tag': f"menu-{'tomorrow' if tomorrow else 'today'}-{menu.date.isoformat()}",
        **IMAGES,
    }


def check_and_send_notifications(app):
    """Run every minute. A Redis lock keeps two scheduler instances from sending twice."""
    with app.app_context():
        now = paris_now()
        if not acquire_job_lock(f'mariam:notif_lock:{now:%Y%m%d%H%M}', 55):
            return
        minute = time(now.hour, now.minute)
        try:
            sent = _send_menus(
                PushSubscription.query.filter(
                    PushSubscription.notify_today_menu,
                    PushSubscription.notify_today_menu_time == minute,
                ).all(),
                tomorrow=False,
            )
            sent += _send_menus(
                PushSubscription.query.filter(
                    PushSubscription.notify_tomorrow_menu,
                    PushSubscription.notify_tomorrow_menu_time == minute,
                ).all(),
                tomorrow=True,
            )
            # Until midnight: a closure decided tonight for tomorrow cannot wait.
            if now.hour >= SENDING_HOURS.start:
                sent += _send_event_reminders()
                sent += _send_closure_reminders()
        except Exception as e:
            logger.error('check_and_send_notifications failed: %s', e)
            db.session.rollback()
            return
        if sent:
            logger.info('%d push notification(s) sent', sent)


def _send_menus(subscribers: list[PushSubscription], tomorrow: bool) -> int:
    if not subscribers:
        return 0
    by_site: dict[int, list[PushSubscription]] = {}
    for subscriber in subscribers:
        by_site.setdefault(subscriber.restaurant_id, []).append(subscriber)

    ahead = 1 if tomorrow else 0
    menus = Menu.query.join(Restaurant, Restaurant.id == Menu.restaurant_id).filter(
        Menu.restaurant_id.in_(by_site),
        Menu.date == paris_today() + timedelta(days=ahead),
        served_menus(),
        Restaurant.is_active.is_(True),
        Restaurant.menu_days_ahead >= ahead,
    )
    batches = [(by_site[menu.restaurant_id], menu_payload(menu, tomorrow)) for menu in menus]
    return sum(send_to_all(site, payload) for site, payload in batches if payload)


def _reminder_due(item: Event | ExceptionalClosure, day: date) -> str | None:
    """Which reminder the day calls for, `7d` or `1d`, marking it sent."""
    days_left = (day - paris_today()).days
    if days_left not in (1, 7):
        return None
    flag = f'notified_{days_left}d'
    if getattr(item, flag):
        return None
    setattr(item, flag, True)
    return f'{days_left}d'


def _send_reminders(reminders: list[tuple[int, dict]]) -> int:
    """Send each `(site, payload)` to the subscribers of the site's events."""
    # The marks are saved first: a failure half-way must not send the whole
    # batch again the next minute.
    db.session.commit()
    return sum(
        send_to_all(
            PushSubscription.query.filter(
                PushSubscription.restaurant_id == site_id, PushSubscription.notify_events
            ).all(),
            payload,
        )
        for site_id, payload in reminders
    )


def _reminder_days() -> list[date]:
    return [paris_today() + timedelta(days=days) for days in (1, 7)]


def _send_event_reminders() -> int:
    events = Event.query.join(Restaurant, Restaurant.id == Event.restaurant_id).filter(
        Restaurant.is_active.is_(True),
        Event.status == 'published',
        Event.event_date.in_(_reminder_days()),
    )
    reminders = []
    for event in events.all():
        due = _reminder_due(event, event.event_date)
        if due is None:
            continue
        when = 'Demain' if due == '1d' else 'Dans une semaine'
        reminders.append((event.restaurant_id, {
            'title': event.title,
            'body': f'{when} — {format_date_fr(event.event_date, weekday=True, year=False)}',
            'url': public_page_path(event.restaurant),
            'tag': f'event-{event.id}-{due}',
            **IMAGES,
        }))
    return _send_reminders(reminders)


def _send_closure_reminders() -> int:
    """Closures go to the subscribers of event reminders: they share notify_events."""
    closures = ExceptionalClosure.query.join(
        Restaurant, Restaurant.id == ExceptionalClosure.restaurant_id
    ).filter(
        Restaurant.is_active.is_(True),
        ExceptionalClosure.start_date.in_(_reminder_days()),
    )
    reminders = []
    for closure in closures.all():
        due = _reminder_due(closure, closure.start_date)
        if due is None:
            continue
        first = format_date_fr(closure.start_date, year=False)
        last = format_date_fr(closure.end_date, year=False)
        dates = first if first == last else f'du {first} au {last}'
        when = 'Demain' if due == '1d' else f'Dans une semaine — {dates}'
        reminders.append((closure.restaurant_id, {
            'title': 'Fermeture exceptionnelle',
            'body': f'{when} — {closure.reason}' if closure.reason else when,
            'url': public_page_path(db.session.get(Restaurant, closure.restaurant_id)),
            'tag': f'closure-{closure.id}-{due}',
            **IMAGES,
        }))
    return _send_reminders(reminders)
