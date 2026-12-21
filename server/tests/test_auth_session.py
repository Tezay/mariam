from app.extensions import db
from app.models import AuditLog, User, UserSession
from app.services import sessions
from conftest import TEST_PASSWORD, auth_headers, make_user, session_tokens
from tests.auth_support import enable_totp, issue_session, session_headers


class TestAccount:
    def test_a_disabled_account_has_no_session(self, app, client):
        uid = make_user(app)
        token = issue_session(uid)
        db.session.get(User, uid).is_active = False
        db.session.commit()

        res = client.get('/v1/user', headers=auth_headers(token))

        assert res.get_json()['code'] == 'token_revoked'

    def test_a_deleted_account_loses_its_sessions(self, app, client):
        uid = make_user(app)
        token = issue_session(uid)
        db.session.delete(db.session.get(User, uid))
        db.session.commit()

        assert client.get('/v1/user', headers=auth_headers(token)).status_code == 401
        assert UserSession.query.count() == 0


class TestLogout:
    def _logout(self, client, token):
        return client.post('/v1/auth/logout', headers=auth_headers(token))

    def test_the_session_ends(self, app, client):
        token = issue_session(make_user(app))

        assert self._logout(client, token).status_code == 204
        assert client.get('/v1/user', headers=auth_headers(token)).status_code == 401

    def test_other_sessions_stay(self, app, client):
        uid = make_user(app)
        mine, elsewhere = issue_session(uid), issue_session(uid)

        self._logout(client, mine)

        assert client.get('/v1/user', headers=auth_headers(elsewhere)).status_code == 200

    def test_the_logout_is_audited(self, app, client):
        uid = make_user(app)

        self._logout(client, issue_session(uid))

        assert AuditLog.query.filter_by(action=AuditLog.ACTION_LOGOUT, user_id=uid).count() == 1


class TestSessionTransfer:
    def _generate(self, client, headers):
        return client.post('/v1/auth/session-transfer/generate', headers=headers)

    def _transfer_token(self, client, user_id, **session):
        headers = auth_headers(issue_session(user_id, **session))
        return self._generate(client, headers).get_json()['transfer_token']

    def _validate(self, client, token):
        return client.post('/v1/auth/session-transfer/validate', json={'transfer_token': token})

    def _received(self, client) -> UserSession:
        return sessions.find(session_tokens(client)['session_token'])

    def test_a_transfer_token_opens_a_session_on_another_device(self, app, client, single_use):
        uid = make_user(app)

        res = self._validate(client, self._transfer_token(client, uid))

        assert res.status_code == 200
        assert res.get_json()['user']['id'] == uid
        assert self._received(client).method == 'transfer'

    def test_a_transfer_token_works_once(self, app, client, single_use):
        token = self._transfer_token(client, make_user(app))
        self._validate(client, token)

        assert self._validate(client, token).get_json()['code'] == 'transfer_used'

    def test_a_transfer_token_is_not_a_session(self, app, client, single_use):
        token = self._transfer_token(client, make_user(app))

        res = client.get('/v1/user', headers=auth_headers(token))

        assert res.get_json()['code'] == 'token_restricted'

    def test_a_disabled_account_receives_no_session(self, app, client, single_use):
        uid = make_user(app)
        token = self._transfer_token(client, uid)
        db.session.get(User, uid).is_active = False
        db.session.commit()

        assert self._validate(client, token).get_json()['code'] == 'account_disabled'

    def test_ending_the_sessions_ends_a_transfer_in_flight(self, app, client, single_use):
        uid = make_user(app)
        token = self._transfer_token(client, uid)
        sessions.end_all(db.session.get(User, uid))
        db.session.commit()

        assert self._validate(client, token).get_json()['code'] == 'transfer_invalid'

    def test_signing_out_ends_a_transfer_in_flight(self, app, client, single_use):
        session = issue_session(make_user(app))
        token = self._generate(client, auth_headers(session)).get_json()['transfer_token']
        client.post('/v1/auth/logout', headers=auth_headers(session))

        assert self._validate(client, token).get_json()['code'] == 'transfer_invalid'

    def test_an_account_with_a_second_factor_transfers_from_a_confirmed_session(self, app, client):
        uid = make_user(app)
        enable_totp(uid)

        refused = self._generate(client, session_headers(uid))

        assert refused.status_code == 403
        assert refused.get_json()['code'] == 'step_up_required'
        assert self._generate(client, session_headers(uid, confirmed=True)).status_code == 200

    def test_a_confirmed_origin_hands_over_a_kept_session(self, app, client, single_use):
        uid = make_user(app)
        enable_totp(uid)
        origin = issue_session(uid, confirmed=True)
        token = self._generate(client, auth_headers(origin)).get_json()['transfer_token']

        self._validate(client, token)
        received = self._received(client)

        assert received.persistent is True
        assert received.confirmed_until == sessions.find(origin).confirmed_until
        assert received.expires_at > sessions.find(origin).expires_at

    def test_an_unconfirmed_origin_hands_over_a_browser_session(self, app, client, single_use):
        uid = make_user(app)

        self._validate(client, self._transfer_token(client, uid))

        assert self._received(client).persistent is False

    def test_the_other_device_inherits_the_confirmation(self, app, client, single_use):
        uid = make_user(app)
        enable_totp(uid)

        self._validate(client, self._transfer_token(client, uid, confirmed=True))
        received = session_tokens(client)['session_token']

        assert client.post(
            '/v1/user/passkeys/options', headers=auth_headers(received)
        ).status_code == 200

    def test_an_unconfirmed_transfer_stays_so_once_the_account_gains_a_factor(
        self, app, client, single_use
    ):
        uid = make_user(app)
        token = self._transfer_token(client, uid)
        enable_totp(uid)

        self._validate(client, token)
        received = session_tokens(client)['session_token']

        assert client.post(
            '/v1/user/passkeys/options', headers=auth_headers(received)
        ).status_code == 403

    def test_a_password_alone_confirms_nothing(self, app, client):
        uid = make_user(app)
        client.post('/v1/auth/login', json={
            'email': 'admin@mariam.app', 'password': TEST_PASSWORD,
        })
        session = session_tokens(client)
        enable_totp(uid)

        assert self._generate(client, auth_headers(session['session_token'])).status_code == 403
