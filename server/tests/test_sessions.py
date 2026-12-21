"""How long a session lasts, how it slides, and what ends it."""
from datetime import UTC, date, datetime, timedelta

import pytest

from app.extensions import db
from app.models import SignInMethod, User, UserSession
from app.routes.auth._common import open_session
from app.security import CSRF_COOKIE, SESSION_COOKIE
from app.services import retention, sessions
from app.utils.time import PARIS_TZ
from conftest import auth_headers, make_user, site_path
from tests.auth_support import confirmed_headers, issue_session


def _row(token: str) -> UserSession:
    return sessions.find(token)


def _age(token: str, **changes: datetime) -> None:
    row = _row(token)
    for name, value in changes.items():
        setattr(row, name, value)
    db.session.commit()


def _me(client, token):
    return client.get('/v1/user', headers=auth_headers(token))


class TestLifetimes:
    def test_a_password_alone_never_keeps_a_session_whatever_it_asks(self, app):
        user = db.session.get(User, make_user(app))

        with app.test_request_context():
            session, _ = open_session(user, method=SignInMethod.PASSWORD, persistent=True)

        assert session.persistent is False
        assert session.expires_at - session.created_at == sessions.BROWSER_MAX

    def test_a_kept_session_lasts_a_year_at_most(self, app):
        before = datetime.now(UTC)
        row = _row(issue_session(make_user(app)))

        assert before + sessions.PERSISTENT_MAX <= row.expires_at
        assert row.expires_at <= datetime.now(UTC) + sessions.PERSISTENT_MAX

    def test_a_browser_session_lasts_twelve_hours_at_most(self, app):
        row = _row(issue_session(make_user(app), persistent=False))

        assert row.expires_at - row.created_at == sessions.BROWSER_MAX

    def test_a_browser_session_ends_twelve_hours_after_sign_in(self, app, client):
        token = issue_session(make_user(app), persistent=False)
        _age(token, expires_at=datetime.now(UTC) - timedelta(seconds=1))

        assert _me(client, token).get_json()['code'] == 'token_expired'

    def test_thirty_idle_days_end_a_kept_session(self, app, client):
        token = issue_session(make_user(app))
        _age(token, last_used_at=datetime.now(UTC) - sessions.IDLE)

        assert _me(client, token).get_json()['code'] == 'token_expired'

    def test_a_year_ends_it_whatever_its_activity(self, app, client):
        token = issue_session(make_user(app))
        _age(token, expires_at=datetime.now(UTC) - timedelta(seconds=1))

        assert _me(client, token).get_json()['code'] == 'token_expired'

    def test_a_confirmation_does_not_extend_it(self, app, client, single_use):
        uid = make_user(app)
        token = issue_session(uid)
        expires_at = _row(token).expires_at

        confirmed_headers(client, uid, auth_headers(token))

        assert _row(token).confirmed_until is not None
        assert _row(token).expires_at == expires_at


class TestSliding:
    def test_two_requests_within_the_hour_write_once(self, app, client):
        token = issue_session(make_user(app))
        earlier = datetime.now(UTC) - sessions.SLIDE_EVERY
        _age(token, last_used_at=earlier)

        _me(client, token)
        slid = _row(token).last_used_at
        _me(client, token)

        assert slid > earlier
        assert _row(token).last_used_at == slid

    def test_a_cookie_slides_with_its_session(self, app, client):
        token = issue_session(make_user(app))
        _age(token, last_used_at=datetime.now(UTC) - sessions.SLIDE_EVERY)
        client.set_cookie(SESSION_COOKIE, token)

        res = client.get('/v1/user')

        cookies = '\n'.join(res.headers.getlist('Set-Cookie'))
        assert f'{SESSION_COOKIE}={token}' in cookies and 'Max-Age=2592000' in cookies
        assert CSRF_COOKIE in cookies

    def test_a_slide_never_outlives_the_year(self, app, client):
        token = issue_session(make_user(app))
        _age(
            token,
            last_used_at=datetime.now(UTC) - sessions.SLIDE_EVERY,
            expires_at=datetime.now(UTC) + timedelta(days=2),
        )
        client.set_cookie(SESSION_COOKIE, token)

        res = client.get('/v1/user')

        (cookie,) = (c for c in res.headers.getlist('Set-Cookie') if c.startswith(SESSION_COOKIE))
        max_age = next(a for a in cookie.split('; ') if a.startswith('Max-Age='))
        assert int(max_age.removeprefix('Max-Age=')) <= 2 * 24 * 3600

    def test_a_browser_session_never_gains_a_lifetime(self, app, client):
        token = issue_session(make_user(app), persistent=False)
        _age(token, last_used_at=datetime.now(UTC) - sessions.SLIDE_EVERY)
        client.set_cookie(SESSION_COOKIE, token)

        res = client.get('/v1/user')

        assert not res.headers.getlist('Set-Cookie')


class TestLastActivity:
    def _day(self, uid):
        db.session.expire_all()
        return db.session.get(User, uid).last_active_on

    def test_a_sign_in_records_the_paris_day(self, app):
        uid = make_user(app)

        issue_session(uid)

        assert self._day(uid) == datetime.now(PARIS_TZ).date()

    def test_a_slide_records_a_new_day(self, app, client):
        uid = make_user(app)
        token = issue_session(uid)
        db.session.get(User, uid).last_active_on = date(2026, 1, 5)
        _age(token, last_used_at=datetime.now(UTC) - sessions.SLIDE_EVERY)

        _me(client, token)

        assert self._day(uid) == datetime.now(PARIS_TZ).date()

    def test_the_day_is_the_one_in_paris(self, app):
        uid = make_user(app)
        token = issue_session(uid)
        _age(token, last_used_at=datetime(2026, 12, 21, 20, 0, tzinfo=UTC))

        sessions.touch(_row(token), datetime(2026, 12, 21, 23, 30, tzinfo=UTC))

        assert self._day(uid) == date(2026, 12, 22)

    def test_the_members_list_shows_the_day_only(self, app, client):
        uid = make_user(app)
        token = issue_session(uid)

        items = client.get(
            f'{site_path(db.session.get(User, uid).restaurant_id)}/members',
            headers=auth_headers(token),
        ).get_json()['items']

        assert items[0]['last_active_on'] == datetime.now(PARIS_TZ).date().isoformat()
        assert 'last_login' not in items[0]


class TestCap:
    def test_the_eleventh_session_ends_the_least_recently_used(self, app, client):
        uid = make_user(app)
        tokens = [issue_session(uid) for _ in range(sessions.MAX_PER_ACCOUNT)]
        _age(tokens[3], last_used_at=datetime.now(UTC) - timedelta(days=2))

        issue_session(uid)

        assert UserSession.query.filter_by(user_id=uid).count() == sessions.MAX_PER_ACCOUNT
        assert _row(tokens[3]) is None

    def test_another_account_is_not_counted(self, app):
        uid, other = make_user(app), make_user(app, email='other@mariam.app')
        mine = issue_session(uid)
        for _ in range(sessions.MAX_PER_ACCOUNT):
            issue_session(other)

        assert _row(mine) is not None


class TestEndingEverySession:
    @pytest.fixture()
    def signed_in(self, app):
        uid = make_user(app)
        return uid, [issue_session(uid), issue_session(uid)]

    def _gone(self, client, tokens):
        return all(_me(client, token).status_code == 401 for token in tokens)

    def test_it_cuts_off_the_previous_releases_tokens(self, app, signed_in):
        uid, _ = signed_in
        user = db.session.get(User, uid)

        sessions.end_all(user)

        assert user.tokens_valid_after is not None

    def test_the_cli(self, app, client, signed_in):
        uid, tokens = signed_in

        result = app.test_cli_runner().invoke(args=['user', 'disable', 'admin@mariam.app'])

        assert result.exit_code == 0, result.output
        assert self._gone(client, tokens)

    def test_an_account_disabled_by_its_admin(self, app, client, signed_in):
        uid, tokens = signed_in
        db.session.get(User, uid).is_active = False
        db.session.commit()

        assert self._gone(client, tokens)


class TestRedis:
    def test_sessions_outlive_redis(self, app, client, monkeypatch):
        token = issue_session(make_user(app))

        class Down:
            def __getattr__(self, _name):
                raise ConnectionError

        monkeypatch.setattr('app.security._get_redis', lambda: Down())

        assert _me(client, token).status_code == 200


class TestRetention:
    def test_expired_sessions_are_purged(self, app):
        uid = make_user(app)
        live, idle = issue_session(uid), issue_session(uid)
        _age(idle, last_used_at=datetime.now(UTC) - sessions.IDLE)

        retention.purge_expired_sessions(app)

        assert _row(live) is not None and _row(idle) is None
