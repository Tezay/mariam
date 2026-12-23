"""What is left to do on a site."""
from datetime import date, timedelta

import pytest

from app.extensions import db
from app.models import AccountPushSubscription, ActivationLink, Menu, Restaurant
from app.services import telemetry, todo
from app.utils.time import paris_today
from conftest import FakeRedis, auth_headers, get_token, make_restaurant, make_user, site_path


def _site(app):
    rid = make_restaurant(app)
    db.session.get(Restaurant, rid).service_days = [0, 1, 2, 3, 4, 5, 6]
    db.session.commit()
    return rid


def _todo(client, rid, token):
    return client.get(f'{site_path(rid)}/todo', headers=auth_headers(token))


class TestTodo:
    @pytest.mark.parametrize('today, due', [
        # A Wednesday: the rest of its week.
        (date(2026, 12, 2), ['2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']),
        # A Sunday: tomorrow, nothing else of the next week.
        (date(2026, 12, 6), ['2026-12-07']),
    ])
    def test_it_lists_this_weeks_days_and_tomorrow_without_a_published_menu(
        self, app, client, monkeypatch, today, due
    ):
        monkeypatch.setattr(todo, 'paris_today', lambda: today)
        rid = _site(app)
        make_user(app, restaurant_id=rid)
        db.session.add_all([
            Menu(restaurant_id=rid, date=today, status='published'),
            Menu(restaurant_id=rid, date=today + timedelta(days=1), status='draft'),
        ])
        db.session.commit()

        assert _todo(client, rid, get_token(client)).get_json()['menus_due'] == due

    def test_it_names_the_next_service_day_and_its_menu(self, app, client):
        rid = make_restaurant(app)
        site = db.session.get(Restaurant, rid)
        today = paris_today()
        # Open only two days from now: tomorrow is skipped.
        site.service_days = [(today.weekday() + 2) % 7]
        later = today + timedelta(days=2)
        db.session.add(Menu(restaurant_id=rid, date=later, status='draft'))
        db.session.commit()
        make_user(app, restaurant_id=rid)

        nxt = _todo(client, rid, get_token(client)).get_json()['next_service']

        assert nxt == {'date': later.isoformat(), 'status': 'draft'}

    def test_it_follows_the_sites_setup(self, app, client):
        rid = _site(app)
        user_id = make_user(app, restaurant_id=rid)
        token = get_token(client)
        before = {step['key']: step for step in _todo(client, rid, token).get_json()['setup']}
        db.session.get(Restaurant, rid).service_capacity = 450
        db.session.add(AccountPushSubscription(
            user_id=user_id, endpoint='https://fcm.googleapis.com/fcm/send/x',
            endpoint_sha256='x' * 43, p256dh='A' * 87, auth='A' * 22, device_name='Chrome',
        ))
        db.session.commit()

        after = {step['key']: step['done'] for step in _todo(client, rid, token).get_json()['setup']}

        assert list(before)[:4] == ['service_hours', 'categories', 'catalogue', 'first_menu']
        assert (before['capacity']['done'], after['capacity']) == (False, True)
        assert (before['push']['done'], after['push']) == (False, True)
        assert (before['capacity']['admin'], before['push']['admin']) == (True, False)
        assert after['team'] is False

    def test_an_invitation_sent_takes_the_team_step(self, app, client):
        rid = _site(app)
        user_id = make_user(app, restaurant_id=rid)
        token = get_token(client)
        link, _ = ActivationLink.create_invite_link(created_by_id=user_id, restaurant_id=rid)
        db.session.add(link)
        db.session.commit()

        assert self._step(client, rid, token, 'team') is True
        link.revoke()
        db.session.commit()
        assert self._step(client, rid, token, 'team') is False

    def test_a_screen_shown_today_takes_its_step_before_the_flush(self, app, client, monkeypatch):
        fake = FakeRedis()
        monkeypatch.setattr(telemetry, 'get_redis', lambda: fake)
        rid = _site(app)
        make_user(app, restaurant_id=rid)
        token = get_token(client)
        assert self._step(client, rid, token, 'tv') is False

        fake.hincrby(f'mariam:pv:r{rid}:{paris_today().isoformat()}', '12:tv')

        assert self._step(client, rid, token, 'tv') is True
        assert self._step(client, rid, token, 'poster') is False

    @staticmethod
    def _step(client, rid, token, key):
        setup = _todo(client, rid, token).get_json()['setup']
        return next(step['done'] for step in setup if step['key'] == key)

    def test_it_stays_with_the_sites_team(self, app, client):
        rid = _site(app)
        other = make_restaurant(app, name='Autre', code='AUTRE')
        make_user(app, email='autre@mariam.app', restaurant_id=other)

        res = _todo(client, rid, get_token(client, email='autre@mariam.app'))

        assert res.status_code == 404
        assert client.get(f'{site_path(rid)}/todo').status_code == 401
