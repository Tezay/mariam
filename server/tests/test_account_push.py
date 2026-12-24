"""An account's browsers: which it may register, and the alerts pushed to them."""
from datetime import timedelta
from urllib.parse import parse_qs, urlparse

import pytest

from app.extensions import db
from app.models import AccountPushSubscription, Organization, Restaurant, SiteMembership, User
from app.models.push_subscription import endpoint_fingerprint
from app.services import account_push, notification_service
from app.utils.time import paris_now
from conftest import TEST_ORG_SLUG, FakeRedis, auth_headers, get_token, make_restaurant, make_user

FCM = 'https://fcm.googleapis.com/fcm/send/staff:APA91b'
OTHER = 'https://updates.push.services.mozilla.com/wpush/v2/gAAAAA'
KEYS = {'p256dh': 'A' * 87, 'auth': 'A' * 22}


def _add(client, token, endpoint=FCM):
    return client.post(
        '/v1/user/push-devices', json={'endpoint': endpoint, 'keys': KEYS},
        headers={**auth_headers(token), 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) Chrome/131'},
    )


class TestDevices:
    def test_an_account_adds_lists_and_removes_its_browser(self, app, client):
        make_user(app)
        token = get_token(client)

        added = _add(client, token)
        listed = client.get('/v1/user/push-devices', headers=auth_headers(token))
        removed = client.delete(
            f'/v1/user/push-devices/{endpoint_fingerprint(FCM)}', headers=auth_headers(token)
        )

        assert added.status_code == 201
        assert added.get_json()['id'] == endpoint_fingerprint(FCM)
        assert [device['id'] for device in listed.get_json()['items']] == [endpoint_fingerprint(FCM)]
        assert removed.status_code == 204
        assert AccountPushSubscription.query.count() == 0

    def test_only_a_push_service_is_accepted(self, app, client):
        make_user(app)

        res = _add(client, get_token(client), endpoint='http://127.0.0.1:6379/')

        assert res.status_code == 422
        assert AccountPushSubscription.query.count() == 0

    def test_a_browser_serves_the_last_account_that_asks(self, app, client):
        rid = make_restaurant(app)
        make_user(app, restaurant_id=rid)
        make_user(app, email='second@mariam.app', restaurant_id=rid)
        _add(client, get_token(client))

        res = _add(client, get_token(client, email='second@mariam.app'))

        assert res.status_code == 201
        (device,) = AccountPushSubscription.query.all()
        assert device.user.email == 'second@mariam.app'

    def test_another_accounts_browser_is_not_found(self, app, client):
        rid = make_restaurant(app)
        make_user(app, restaurant_id=rid)
        make_user(app, email='second@mariam.app', restaurant_id=rid)
        _add(client, get_token(client))

        res = client.delete(
            f'/v1/user/push-devices/{endpoint_fingerprint(FCM)}',
            headers=auth_headers(get_token(client, email='second@mariam.app')),
        )

        assert res.status_code == 404
        assert AccountPushSubscription.query.count() == 1

    def test_an_account_has_a_limited_number_of_browsers(self, app, client, monkeypatch):
        monkeypatch.setattr('app.routes.user.push_devices.DEVICES_MAX', 1)
        make_user(app)
        token = get_token(client)
        _add(client, token)

        res = _add(client, token, endpoint=OTHER)

        assert res.status_code == 409
        assert res.get_json()['code'] == 'device_limit'

    def test_a_gone_endpoint_is_dropped(self, app, client):
        user_id = make_user(app)
        db.session.add(AccountPushSubscription(
            user_id=user_id, endpoint='http://127.0.0.1/', endpoint_sha256='x' * 43,
            p256dh=KEYS['p256dh'], auth=KEYS['auth'], device_name='Linux',
        ))
        db.session.commit()

        sent = notification_service.send_push_notification(
            {'endpoint': 'http://127.0.0.1/', 'keys': KEYS}, {'title': 'Mariam'}
        )

        assert sent is False
        assert AccountPushSubscription.query.count() == 0


@pytest.fixture()
def pushed(monkeypatch):
    """What the job sent, to which endpoint, in place of the network."""
    sent = []
    monkeypatch.setattr(account_push, 'get_redis', FakeRedis)
    monkeypatch.setattr(
        notification_service, 'send_push_notification',
        lambda info, payload: sent.append((info['endpoint'], payload)) or True,
    )
    return sent


def _team_with_a_browser(app, client, **prefs):
    rid = make_restaurant(app)
    restaurant = db.session.get(Restaurant, rid)
    restaurant.service_days = [0, 1, 2, 3, 4, 5, 6]
    user = db.session.get(User, make_user(app, restaurant_id=rid))
    user.notification_preferences = {
        **{key: False for key in user.get_notification_preferences() if key.startswith('notify_')},
        **prefs,
    }
    db.session.commit()
    _add(client, get_token(client))
    return rid, user


class TestJob:
    def test_each_alert_goes_out_once(self, app, client, pushed, monkeypatch):
        monkeypatch.setattr(account_push, 'get_redis', lambda store=FakeRedis(): store)
        _team_with_a_browser(app, client, notify_menu_unpublished=True)

        account_push.send_alerts()
        account_push.send_alerts()

        assert len(pushed) == 1
        endpoint, payload = pushed[0]
        assert endpoint == FCM
        assert payload['title'] == 'Menu non publié'

    def test_the_notification_opens_the_day_and_names_its_alert(self, app, client, pushed):
        _team_with_a_browser(app, client, notify_menu_unpublished=True)

        account_push.send_alerts()

        url = urlparse(pushed[0][1]['url'])
        query = parse_qs(url.query)
        assert url.path.endswith('/ru-test/calendar')
        assert query['date'] == [paris_now().date().isoformat()]
        assert query['alert'] == [f'menu_unpublished:{paris_now().date()}']

    def test_the_notification_opens_its_site_in_its_own_organization(self, app, client, pushed):
        _, user = _team_with_a_browser(app, client, notify_menu_unpublished=True)
        other = Organization(name='Autre', slug='autre')
        db.session.add(other)
        db.session.flush()
        twin = Restaurant(
            name='RU Test', code='RU_TWIN', slug='ru-test', organization_id=other.id,
            is_active=True, service_days=[],
        )
        db.session.add(twin)
        db.session.flush()
        db.session.add(SiteMembership(user_id=user.id, restaurant_id=twin.id, role='editor'))
        db.session.commit()

        account_push.send_alerts()

        assert urlparse(pushed[0][1]['url']).path == f'/admin/{TEST_ORG_SLUG}/ru-test/calendar'

    @pytest.mark.parametrize('key, sites, page', [
        ('traffic_drop:2026-12-01', ['nord'], '/admin/crous/nord/stats'),
        ('holiday:2026-12-25', [], '/admin'),
        ('site_inactive:2026-12-02', ['nord', 'sud'], '/admin'),
    ])
    def test_each_notification_opens_its_page(self, key, sites, page):
        alert = {'key': key, 'sites': [{'slug': slug, 'org': 'crous'} for slug in sites]}

        assert account_push._site_page(alert) == page

    def test_a_switched_off_alert_stays_silent(self, app, client, pushed):
        _team_with_a_browser(app, client)

        account_push.send_alerts()

        assert pushed == []

    def test_a_disabled_account_receives_nothing(self, app, client, pushed):
        _, user = _team_with_a_browser(app, client, notify_menu_unpublished=True)
        user.is_active = False
        db.session.commit()

        account_push.send_alerts()

        assert pushed == []

    def test_without_redis_nothing_goes_out(self, app, client, pushed, monkeypatch):
        _team_with_a_browser(app, client, notify_menu_unpublished=True)
        monkeypatch.setattr(account_push, 'get_redis', lambda: None)

        assert account_push.send_alerts() == 0
        assert pushed == []

    def test_nothing_goes_out_at_night(self, app, client, pushed, monkeypatch):
        _team_with_a_browser(app, client, notify_menu_unpublished=True)
        night = paris_now().replace(hour=22)
        monkeypatch.setattr(account_push, 'paris_now', lambda: night)

        account_push.run_job(app)

        assert pushed == []

    def test_tomorrows_reminder_waits_for_the_sites_hour(self, app, client, pushed, monkeypatch):
        rid, _ = _team_with_a_browser(app, client, notify_menu_tomorrow=True)
        restaurant = db.session.get(Restaurant, rid)
        restaurant.menu_reminder_hour = 17
        db.session.commit()
        afternoon = paris_now().replace(hour=16, minute=0)
        monkeypatch.setattr('app.services.alerts.paris_now', lambda: afternoon)

        account_push.send_alerts()
        assert pushed == []

        evening = afternoon + timedelta(hours=1)
        monkeypatch.setattr('app.services.alerts.paris_now', lambda: evening)
        account_push.send_alerts()

        assert [payload['title'] for _, payload in pushed] == ['Menu de demain non préparé']
