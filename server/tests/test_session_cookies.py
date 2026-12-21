"""The browser's session: one HttpOnly cookie, and a CSRF token for every write."""
import hashlib

import pyotp
import pytest

from app.extensions import db
from app.models import UserSession
from app.routes.session_guard import SIGNED_IN_HINT
from app.security import CSRF_COOKIE, SESSION_COOKIE
from conftest import TEST_PASSWORD, auth_headers, make_restaurant, make_user, site_path
from tests.auth_support import enable_totp, issue_session

KEPT = 30 * 24 * 3600


def _set_cookies(res) -> dict[str, str]:
    return {
        header.split('=', 1)[0]: header for header in res.headers.getlist('Set-Cookie')
    }


def _attributes(header: str) -> set[str]:
    return {attribute.strip() for attribute in header.split(';')}


def _sign_in(client):
    return client.post('/v1/auth/login', json={
        'email': 'admin@mariam.app', 'password': TEST_PASSWORD,
    })


def _sign_in_with_code(client, secret, *, persistent=True):
    mfa_token = _sign_in(client).get_json()['mfa_token']
    return client.post('/v1/auth/mfa/verify', json={
        'mfa_token': mfa_token, 'code': pyotp.TOTP(secret).now(), 'persistent': persistent,
    })


def _cookie(client, name):
    return client.get_cookie(name).value


def _logout(client):
    return client.post('/v1/auth/logout', headers={'X-CSRF-TOKEN': _cookie(client, CSRF_COOKIE)})


class TestSignIn:
    def test_a_kept_session_comes_in_a_cookie_no_script_reads(self, app, client, single_use):
        secret = enable_totp(make_user(app))

        res = _sign_in_with_code(client, secret)

        assert res.get_json().keys() == {'user', 'confirmed_for'}
        cookies = _set_cookies(res)
        assert {
            'HttpOnly', 'Secure', 'SameSite=Strict', 'Path=/', f'Max-Age={KEPT}'
        } <= _attributes(cookies[SESSION_COOKIE])
        assert 'Domain=' not in cookies[SESSION_COOKIE]
        csrf = _attributes(cookies[CSRF_COOKIE])
        assert {'Secure', 'SameSite=Strict', f'Max-Age={KEPT}'} <= csrf and 'HttpOnly' not in csrf

    def test_a_browser_session_ends_with_the_browser(self, app, client, single_use):
        secret = enable_totp(make_user(app))

        cookies = _set_cookies(_sign_in_with_code(client, secret, persistent=False))

        for name in (SESSION_COOKIE, CSRF_COOKIE):
            assert not any(a.startswith(('Max-Age=', 'Expires=')) for a in _attributes(cookies[name]))

    def test_a_password_alone_never_keeps_the_session(self, app, client):
        make_user(app)

        cookie = _set_cookies(_sign_in(client))[SESSION_COOKIE]

        assert not any(a.startswith(('Max-Age=', 'Expires=')) for a in _attributes(cookie))
        assert UserSession.query.one().persistent is False

    def test_a_second_factor_confirms_the_session_for_ten_minutes(self, app, client, single_use):
        secret = enable_totp(make_user(app))

        assert _sign_in_with_code(client, secret).get_json()['confirmed_for'] == 600

    def test_a_password_alone_confirms_nothing(self, app, client):
        make_user(app)

        assert _sign_in(client).get_json()['confirmed_for'] == 0

    def test_the_database_holds_only_the_tokens_hash(self, app, client):
        make_user(app)
        _sign_in(client)
        token = _cookie(client, SESSION_COOKIE)

        session = UserSession.query.one()

        stored = {getattr(session, column.key) for column in UserSession.__table__.columns}
        assert len(token) == 43
        assert session.token_hash == hashlib.sha256(token.encode()).digest()
        assert not any(token in str(value) for value in stored)

    def test_signing_in_again_replaces_this_browsers_session(self, app, client):
        make_user(app)
        _sign_in(client)
        first = _cookie(client, SESSION_COOKIE)

        _sign_in(client)

        assert UserSession.query.count() == 1
        assert client.get('/v1/user', headers=auth_headers(first)).status_code == 401


class TestCsrf:
    def test_a_cookie_session_reads_without_its_token(self, app, client):
        make_user(app)
        _sign_in(client)

        assert client.get('/v1/user').status_code == 200

    def test_a_write_carries_the_token_of_its_session(self, app, client):
        make_user(app)
        _sign_in(client)

        def write(headers):
            return client.patch(
                '/v1/user/ui-preferences', json={'tour_done': True}, headers=headers
            )

        assert write({}).get_json()['code'] == 'csrf_invalid'
        assert write({'X-CSRF-TOKEN': 'forged'}).get_json()['code'] == 'csrf_invalid'
        assert write({'X-CSRF-TOKEN': _cookie(client, CSRF_COOKIE)}).status_code == 200

    def test_another_sessions_token_is_refused(self, app, client):
        uid = make_user(app)
        _sign_in(client)
        mine = _cookie(client, CSRF_COOKIE)
        client.set_cookie(SESSION_COOKIE, issue_session(uid))

        res = client.patch(
            '/v1/user/ui-preferences', json={'tour_done': True}, headers={'X-CSRF-TOKEN': mine}
        )

        assert res.get_json()['code'] == 'csrf_invalid'

    def test_the_header_needs_no_token(self, app, client):
        make_user(app)
        _sign_in(client)
        token = _cookie(client, SESSION_COOKIE)
        client.delete_cookie(SESSION_COOKIE)

        res = client.patch(
            '/v1/user/ui-preferences', json={'tour_done': True}, headers=auth_headers(token)
        )

        assert res.status_code == 200


class TestRefusedSession:
    @pytest.mark.parametrize(('value', 'code'), [
        ('A' * 43, 'token_revoked'),
        ('not-a-token', 'token_invalid'),
    ])
    def test_a_dead_cookie_is_cleared(self, app, client, value, code):
        client.set_cookie(SESSION_COOKIE, value)
        client.set_cookie(CSRF_COOKIE, 'any')

        res = client.get('/v1/user')

        assert res.status_code == 401
        assert res.get_json()['code'] == code
        assert client.get_cookie(SESSION_COOKIE) is None
        assert client.get_cookie(CSRF_COOKIE) is None

    def test_the_refresh_route_is_gone(self, app, client):
        make_user(app)
        _sign_in(client)

        res = client.post('/v1/auth/refresh', headers={'X-CSRF-TOKEN': _cookie(client, CSRF_COOKIE)})

        assert res.status_code in (404, 405)


class TestLogout:
    def test_signing_out_ends_the_session_and_its_cookies(self, app, client):
        make_user(app)
        _sign_in(client)
        token = _cookie(client, SESSION_COOKIE)

        res = _logout(client)

        assert res.status_code == 204
        assert client.get_cookie(SESSION_COOKIE) is None
        assert client.get_cookie(CSRF_COOKIE) is None
        assert UserSession.query.count() == 0
        assert client.get('/v1/user', headers=auth_headers(token)).status_code == 401

    def test_signing_out_needs_the_csrf_token(self, app, client):
        make_user(app)
        _sign_in(client)

        assert client.post('/v1/auth/logout').get_json()['code'] == 'csrf_invalid'
        db.session.rollback()
        assert UserSession.query.count() == 1


class TestSignedInHint:
    @pytest.fixture(autouse=True)
    def _parent_domain(self, app, monkeypatch):
        monkeypatch.setitem(app.config, 'SIGNED_IN_HINT_DOMAIN', 'example.test')

    def test_a_kept_session_leaves_a_hint_as_long_as_itself(self, app, client, single_use):
        secret = enable_totp(make_user(app))

        hint = _set_cookies(_sign_in_with_code(client, secret))[SIGNED_IN_HINT]

        assert hint.startswith(f'{SIGNED_IN_HINT}=1;')
        assert {
            'Domain=example.test', 'Path=/', 'Secure', 'SameSite=Lax', f'Max-Age={KEPT}'
        } <= _attributes(hint)
        assert 'HttpOnly' not in hint

    def test_signing_out_clears_the_hint(self, app, client):
        make_user(app)
        _sign_in(client)

        assert {'Domain=example.test', 'Max-Age=0'} <= _attributes(
            _set_cookies(_logout(client))[SIGNED_IN_HINT]
        )

    def test_a_refused_session_clears_the_hint(self, app, client):
        client.set_cookie(SESSION_COOKIE, 'A' * 43)

        res = client.get('/v1/user')

        assert 'Max-Age=0' in _attributes(_set_cookies(res)[SIGNED_IN_HINT])

    def test_no_domain_no_hint(self, app, client, monkeypatch):
        monkeypatch.setitem(app.config, 'SIGNED_IN_HINT_DOMAIN', '')
        make_user(app)

        responses = [_sign_in(client)]
        responses.append(_logout(client))

        for res in responses:
            assert res.status_code < 400
            assert SIGNED_IN_HINT not in _set_cookies(res)


class TestPublicReads:
    def test_a_read_that_carries_the_session_cookie_is_not_shared(self, app, client):
        path = site_path(make_restaurant(app))
        make_user(app)
        foreign = {'Origin': 'https://intranet.example.edu'}

        anonymous = client.get(path, headers=foreign)
        _sign_in(client)
        signed_in = client.get(path, headers=foreign)

        assert anonymous.headers['Access-Control-Allow-Origin'] == '*'
        assert signed_in.headers.get('Access-Control-Allow-Origin') != '*'
        assert signed_in.headers['Cache-Control'] == 'no-store'
