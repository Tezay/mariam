"""The account's connected devices: listing them, and signing them out."""
import uuid
from datetime import UTC, datetime

from app.extensions import db
from app.models import AuditLog, UserSession
from app.services import sessions
from conftest import auth_headers, make_user
from tests.auth_support import confirmed_headers, is_signed_in, issue_session

PATH = '/v1/user/sessions'


def _id(token: str) -> uuid.UUID:
    return sessions.find(token).id


class TestList:
    def test_the_account_sees_its_live_sessions_this_one_first(self, app, client):
        uid = make_user(app)
        older, mine = issue_session(uid), issue_session(uid)
        expired = issue_session(uid)
        sessions.find(expired).expires_at = datetime.now(UTC)
        db.session.commit()

        items = client.get(PATH, headers=auth_headers(mine)).get_json()['items']

        assert [item['id'] for item in items] == [str(_id(mine)), str(_id(older))]
        assert [item['current'] for item in items] == [True, False]
        assert items[0].keys() == {
            'id', 'device_label', 'method', 'persistent', 'created_at', 'last_used_at', 'current',
        }

    def test_another_accounts_sessions_stay_out(self, app, client):
        mine = issue_session(make_user(app))
        issue_session(make_user(app, email='other@mariam.app'))

        assert len(client.get(PATH, headers=auth_headers(mine)).get_json()['items']) == 1


class TestEndOne:
    def test_another_device_is_signed_out_from_a_confirmed_session(self, app, client, single_use):
        uid = make_user(app)
        elsewhere, mine = issue_session(uid), issue_session(uid)

        res = client.delete(
            f'{PATH}/{_id(elsewhere)}', headers=confirmed_headers(client, uid, auth_headers(mine))
        )

        assert res.status_code == 204
        assert not is_signed_in(client, elsewhere)
        assert is_signed_in(client, mine)
        entry = AuditLog.query.filter_by(action=AuditLog.ACTION_SESSION_END).one()
        assert (entry.user_id, entry.get_details()) == (uid, {'device': 'Test device'})

    def test_it_needs_a_confirmed_session(self, app, client):
        uid = make_user(app)
        elsewhere, mine = issue_session(uid), issue_session(uid)

        res = client.delete(f'{PATH}/{_id(elsewhere)}', headers=auth_headers(mine))

        assert res.get_json()['code'] == 'step_up_required'
        assert is_signed_in(client, elsewhere)

    def test_this_device_signs_out_with_logout(self, app, client, single_use):
        uid = make_user(app)
        mine = issue_session(uid)

        res = client.delete(
            f'{PATH}/{_id(mine)}', headers=confirmed_headers(client, uid, auth_headers(mine))
        )

        assert res.get_json()['code'] == 'current_session'
        assert is_signed_in(client, mine)

    def test_another_accounts_session_reads_as_missing(self, app, client, single_use):
        uid = make_user(app)
        theirs = issue_session(make_user(app, email='other@mariam.app'))

        res = client.delete(f'{PATH}/{_id(theirs)}', headers=confirmed_headers(client, uid))

        assert res.get_json()['code'] == 'session_not_found'
        assert is_signed_in(client, theirs)


class TestEndOthers:
    def test_every_other_device_is_signed_out(self, app, client, single_use):
        uid = make_user(app)
        others = [issue_session(uid), issue_session(uid)]
        mine = issue_session(uid)
        other_account = issue_session(make_user(app, email='other@mariam.app'))

        res = client.post(
            f'{PATH}/end-others', headers=confirmed_headers(client, uid, auth_headers(mine))
        )

        assert res.get_json() == {'ended': 2}
        assert not any(is_signed_in(client, token) for token in others)
        assert is_signed_in(client, mine) and is_signed_in(client, other_account)
        entry = AuditLog.query.filter_by(action=AuditLog.ACTION_SESSIONS_END).one()
        assert entry.get_details() == {'ended': 2}

    def test_it_needs_a_confirmed_session(self, app, client):
        uid = make_user(app)
        other, mine = issue_session(uid), issue_session(uid)

        res = client.post(f'{PATH}/end-others', headers=auth_headers(mine))

        assert res.get_json()['code'] == 'step_up_required'
        assert UserSession.query.filter_by(user_id=uid).count() == 2
        assert is_signed_in(client, other)
