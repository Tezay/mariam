"""The notifications sent to visitors: which go out, when, and where they lead."""
import re
from datetime import time, timedelta

import pytest

from app.extensions import db
from app.models import Event, ExceptionalClosure, Menu, MenuItem, PushSubscription, Restaurant
from app.models.push_subscription import endpoint_fingerprint
from app.routes import push_subscriptions
from app.services import notification_service, redis_client
from app.utils.time import paris_now
from conftest import (
    FakeRedis,
    auth_headers,
    get_token,
    make_category,
    make_restaurant,
    make_user,
    site_path,
)

ENDPOINT = 'https://fcm.googleapis.com/fcm/send/a'
KEYS = {'p256dh': 'A' * 87, 'auth': 'A' * 22}
NOW = paris_now().replace(hour=12, minute=0, second=0, microsecond=0)


@pytest.fixture()
def pushed(monkeypatch):
    """The payloads sent, in place of the push services."""
    sent = []
    for module in (notification_service, push_subscriptions):
        monkeypatch.setattr(
            module, 'send_push_notification', lambda _info, payload: sent.append(payload) or True
        )
    monkeypatch.setattr(notification_service, 'paris_now', lambda: NOW)
    monkeypatch.setattr(notification_service, 'paris_today', lambda: NOW.date())
    return sent


def _site_with_menu(app, client, day):
    rid = make_restaurant(app, code='RU_A')
    make_user(app, email='a@mariam.app', restaurant_id=rid)
    headers = auth_headers(get_token(client, email='a@mariam.app'))
    item = {'category_id': make_category(app, rid), 'name': 'Poulet rôti'}
    path = f'{site_path(rid)}/menus/{day.isoformat()}'
    client.put(path, json={'items': [item], 'chef_note': None}, headers=headers)
    assert client.post(f'{path}/publish', headers=headers).status_code == 200
    return rid


def _subscriber(rid, **preferences):
    db.session.add(PushSubscription(
        restaurant_id=rid, endpoint=ENDPOINT, endpoint_sha256=endpoint_fingerprint(ENDPOINT),
        **KEYS, **preferences,
    ))
    db.session.commit()


def test_the_menu_of_the_day_opens_the_page(app, client, pushed):
    rid = _site_with_menu(app, client, NOW.date())
    _subscriber(rid, notify_today_menu_time=time(NOW.hour, NOW.minute))

    notification_service.check_and_send_notifications(app)

    assert [payload['url'] for payload in pushed] == ['/test-org/ru-a']


def test_the_menu_of_tomorrow_opens_that_day(app, client, pushed):
    tomorrow = NOW.date() + timedelta(days=1)
    rid = _site_with_menu(app, client, tomorrow)
    _subscriber(
        rid, notify_today_menu=False,
        notify_tomorrow_menu=True, notify_tomorrow_menu_time=time(NOW.hour, NOW.minute),
    )

    notification_service.check_and_send_notifications(app)

    assert [payload['url'] for payload in pushed] == [f'/test-org/ru-a?date={tomorrow.isoformat()}']


def _close(rid, day):
    db.session.add(ExceptionalClosure(restaurant_id=rid, start_date=day, end_date=day))
    db.session.commit()


def test_the_menu_of_a_closed_day_is_not_announced(app, client, pushed):
    rid = _site_with_menu(app, client, NOW.date())
    _subscriber(rid, notify_today_menu_time=time(NOW.hour, NOW.minute))
    _close(rid, NOW.date())

    notification_service.check_and_send_notifications(app)

    assert pushed == []


def test_a_site_that_hides_its_next_days_announces_none(app, client, pushed):
    rid = _site_with_menu(app, client, NOW.date() + timedelta(days=1))
    db.session.get(Restaurant, rid).menu_days_ahead = 0
    _subscriber(
        rid, notify_today_menu=False,
        notify_tomorrow_menu=True, notify_tomorrow_menu_time=time(NOW.hour, NOW.minute),
    )

    notification_service.check_and_send_notifications(app)

    assert pushed == []


def test_the_menu_names_the_first_dish_in_stock_of_each_category(app, client, pushed):
    rid = _site_with_menu(app, client, NOW.date())
    path = f'{site_path(rid)}/menus/{NOW.date().isoformat()}'
    headers = auth_headers(get_token(client, email='a@mariam.app'))
    main = MenuItem.query.one().category_id
    dessert = make_category(app, rid, label='Dessert')
    client.put(path, json={'chef_note': None, 'items': [
        {'category_id': main, 'name': 'Poulet rôti'},
        {'category_id': main, 'name': 'Riz pilaf'},
        {'category_id': main, 'name': 'Semoule'},
        {'category_id': dessert, 'name': 'Tarte aux pommes'},
    ]}, headers=headers)
    menu = Menu.query.one()
    menu.items.first().is_out_of_stock = True
    db.session.commit()

    assert notification_service.menu_payload(menu, tomorrow=False)['body'] == (
        '• Riz pilaf\n• Tarte aux pommes'
    )

    for item in menu.items:
        item.is_out_of_stock = True
    assert notification_service.menu_payload(menu, tomorrow=False) is None


def _site_with_reminders(app):
    rid = make_restaurant(app, code='RU_A')
    tomorrow = NOW.date() + timedelta(days=1)
    db.session.add(Event(restaurant_id=rid, title='Repas à thème 🎉', event_date=tomorrow,
                         status='published'))
    db.session.add(Event(restaurant_id=rid, title='Sans date', status='published'))
    _subscriber(rid)
    _close(rid, tomorrow)
    return rid


def test_events_and_closures_are_announced_once(app, pushed):
    _site_with_reminders(app)

    notification_service.check_and_send_notifications(app)
    notification_service.check_and_send_notifications(app)

    assert [payload['url'] for payload in pushed] == ['/test-org/ru-a', '/test-org/ru-a']
    # What a push service accepts as a `Topic`, whatever the title holds.
    assert all(re.fullmatch(r'[A-Za-z0-9_-]{1,32}', payload['tag']) for payload in pushed)


def test_a_reminder_that_fails_is_not_sent_again(app, pushed, monkeypatch):
    _site_with_reminders(app)

    def fail(*_):
        pushed.append('attempt')
        raise RuntimeError

    monkeypatch.setattr(notification_service, 'send_to_all', fail)

    notification_service.check_and_send_notifications(app)
    notification_service.check_and_send_notifications(app)

    assert pushed == ['attempt', 'attempt']
    assert Event.query.filter_by(notified_1d=True).count() == 1
    assert ExceptionalClosure.query.filter_by(notified_1d=True).count() == 1


@pytest.mark.parametrize('hour', [0, 7])
def test_no_reminder_goes_out_at_night(app, pushed, monkeypatch, hour):
    _site_with_reminders(app)
    monkeypatch.setattr(notification_service, 'paris_now', lambda: NOW.replace(hour=hour))

    notification_service.check_and_send_notifications(app)

    assert pushed == []


def test_a_closure_decided_in_the_evening_is_announced_before_the_day(app, pushed, monkeypatch):
    rid = make_restaurant(app, code='RU_A')
    _subscriber(rid)
    _close(rid, NOW.date() + timedelta(days=1))
    monkeypatch.setattr(notification_service, 'paris_now', lambda: NOW.replace(hour=22))

    notification_service.check_and_send_notifications(app)

    assert [payload['title'] for payload in pushed] == ['Fermeture exceptionnelle']


def test_a_second_scheduler_sends_nothing(app, client, pushed, monkeypatch):
    rid = _site_with_menu(app, client, NOW.date())
    _subscriber(rid, notify_today_menu_time=time(NOW.hour, NOW.minute))
    monkeypatch.setattr(redis_client, 'get_redis', lambda store=FakeRedis(): store)

    notification_service.check_and_send_notifications(app)
    notification_service.check_and_send_notifications(app)

    assert len(pushed) == 1


def test_the_test_notification_opens_the_page(app, client, pushed):
    rid = make_restaurant(app, code='RU_A')
    _subscriber(rid)

    res = client.post(f'{site_path(rid)}/push-subscriptions/{endpoint_fingerprint(ENDPOINT)}/test')

    assert res.status_code == 204
    assert [payload['url'] for payload in pushed] == ['/test-org/ru-a']


def test_a_disabled_site_sends_nothing(app, client, pushed):
    rid = _site_with_menu(app, client, NOW.date())
    tomorrow = NOW.date() + timedelta(days=1)
    db.session.add(Event(restaurant_id=rid, title='Repas à thème', event_date=tomorrow,
                         status='published'))
    db.session.add(ExceptionalClosure(restaurant_id=rid, start_date=tomorrow, end_date=tomorrow))
    _subscriber(rid, notify_today_menu_time=time(NOW.hour, NOW.minute))
    db.session.get(Restaurant, rid).is_active = False
    db.session.commit()

    notification_service.check_and_send_notifications(app)

    assert pushed == []
