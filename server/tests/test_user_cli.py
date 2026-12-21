"""`flask user` — account administration from the command line."""
from datetime import datetime

from app.extensions import db
from app.models import ActivationLink, AuditLog, Organization, Restaurant, User
from app.models.passkey import Passkey
from app.services import sessions
from app.utils.time import PARIS_TZ
from conftest import make_restaurant, make_user
from tests.auth_support import issue_session


def _run(app, *args, **kwargs):
    return app.test_cli_runner().invoke(args=['user', *args], **kwargs)


def _with_passkey(user_id, credential=b'cli-cred'):
    db.session.add(Passkey(
        user_id=user_id,
        credential_id=credential,
        public_key=b'key',
        device_name='MacBook',
    ))
    db.session.commit()


class TestRead:
    def test_show_reports_the_second_factor(self, app):
        uid = make_user(app, email='show@mariam.app')
        _with_passkey(uid)
        db.session.get(User, uid).mfa_enabled = True
        db.session.commit()

        result = _run(app, 'show', 'show@mariam.app')

        assert result.exit_code == 0
        assert 'MacBook' in result.output
        assert 'enabled' in result.output

    def test_show_tells_the_last_active_day_and_the_sessions(self, app):
        issue_session(make_user(app))

        result = _run(app, 'show', 'admin@mariam.app')

        (line,) = [row for row in result.output.splitlines() if 'Last active' in row and ':' in row]
        assert line.endswith(f': {datetime.now(PARIS_TZ).date()}')
        assert 'Test device — passkey' in result.output

    def test_an_unknown_account_exits_with_an_error(self, app):
        result = _run(app, 'show', 'nobody@mariam.app')

        assert result.exit_code != 0
        assert 'No account' in result.output

    def test_list_hides_disabled_accounts_unless_asked(self, app):
        uid = make_user(app, email='gone@mariam.app')
        db.session.get(User, uid).is_active = False
        db.session.commit()

        assert 'gone@mariam.app' not in _run(app, 'list').output
        assert 'gone@mariam.app' in _run(app, 'list', '--all').output


class TestSecondFactor:
    def test_reset_clears_both_methods_and_revokes_sessions(self, app):
        uid = make_user(app, email='reset@mariam.app')
        _with_passkey(uid, b'cli-cred-2')
        user = db.session.get(User, uid)
        user.mfa_enabled = True
        db.session.commit()

        result = _run(app, 'reset-2fa', 'reset@mariam.app')

        assert result.exit_code == 0
        user = db.session.get(User, uid)
        assert user.mfa_enabled is False
        assert user.passkeys.count() == 0
        assert user.tokens_valid_after is not None

    def test_a_targeted_reset_leaves_the_other_method_alone(self, app):
        uid = make_user(app, email='partial@mariam.app')
        _with_passkey(uid, b'cli-cred-3')
        db.session.get(User, uid).mfa_enabled = True
        db.session.commit()

        _run(app, 'reset-2fa', 'partial@mariam.app', '--passkeys')

        user = db.session.get(User, uid)
        assert user.passkeys.count() == 0
        assert user.mfa_enabled is True

    def test_the_reset_is_audited(self, app):
        uid = make_user(app, email='audit@mariam.app')

        _run(app, 'reset-2fa', 'audit@mariam.app')

        entry = AuditLog.query.filter_by(
            action=AuditLog.ACTION_MFA_DISABLED, target_id=uid
        ).one()
        assert entry.get_details()['via'] == 'cli'
        assert entry.ip_address is None
        assert entry.user_id is None

    def test_a_reset_link_needs_a_factor_to_verify_against(self, app):
        make_user(app, email='nofactor@mariam.app')

        result = _run(app, 'reset-password', 'nofactor@mariam.app')

        assert result.exit_code != 0
        assert 'no second factor' in result.output

    def test_a_passkey_alone_is_enough_for_a_reset_link(self, app):
        uid = make_user(app, email='passkeyonly@mariam.app')
        _with_passkey(uid, b'cli-cred-4')

        result = _run(app, 'reset-password', 'passkeyonly@mariam.app')

        assert result.exit_code == 0
        assert '/reset-password/' in result.output


class TestEdit:
    def test_invite_prints_an_activation_link(self, app):
        rid = make_restaurant(app, name='RU CLI', code='RU_CLI')

        result = _run(app, 'invite', 'new@mariam.app', '--role', 'editor', '--restaurant', str(rid))

        assert result.exit_code == 0
        assert '/activate/' in result.output

    def test_addresses_are_normalized(self, app):
        rid = make_restaurant(app, name='RU Case', code='RU_CASE')
        make_user(app, email='old@mariam.app')

        _run(app, 'invite', 'Invited@Mariam.App', '--role', 'editor', '--restaurant', str(rid))
        result = _run(app, 'set-email', 'OLD@mariam.app', 'New@Mariam.App')

        assert result.exit_code == 0
        assert ActivationLink.query.one().email == 'invited@mariam.app'
        assert User.query.filter_by(email='new@mariam.app').count() == 1

    def test_a_new_address_ends_the_sessions_and_spends_the_reset_links(self, app):
        uid = make_user(app, email='moving@mariam.app')
        link = ActivationLink.create_password_reset_link('moving@mariam.app')
        db.session.add(link)
        db.session.commit()

        result = _run(app, 'set-email', 'moving@mariam.app', 'moved@mariam.app')

        assert result.exit_code == 0
        assert db.session.get(User, uid).tokens_valid_after is not None
        assert db.session.get(ActivationLink, link.id).used_at is not None
        entry = AuditLog.query.filter_by(action=AuditLog.ACTION_EMAIL_CHANGE, target_id=uid).one()
        assert entry.get_details()['old'] == 'moving@mariam.app'

    def test_a_new_address_alerts_the_old_one(self, app, smtp):
        make_user(app, email='moving@mariam.app')

        result = _run(app, 'set-email', 'moving@mariam.app', 'moved@mariam.app')

        assert [message['To'] for message in smtp.sent] == ['moving@mariam.app']
        assert 'Alert sent to moving@mariam.app' in result.output

    def test_an_address_outside_ascii_is_refused(self, app):
        make_user(app, email='ascii@mariam.app')

        result = _run(app, 'set-email', 'ascii@mariam.app', 'jéan@mariam.app')

        assert result.exit_code != 0
        assert User.query.filter_by(email='ascii@mariam.app').count() == 1

    def test_an_unknown_role_is_refused(self, app):
        make_user(app, email='role@mariam.app')

        result = _run(app, 'grant', 'role@mariam.app', 'superuser')

        assert result.exit_code != 0
        assert User.query.filter_by(email='role@mariam.app').one().memberships[0].role == 'admin'

    def test_a_supervision_is_granted_beside_the_site(self, app):
        org = Organization(name='CLI Org', slug='cli-org')
        db.session.add(org)
        db.session.commit()
        uid = make_user(app, email='promote@mariam.app')

        result = _run(app, 'grant', 'promote@mariam.app', 'org_admin', '--org', 'cli-org')

        assert result.exit_code == 0
        user = db.session.get(User, uid)
        assert [s.organization_id for s in user.supervisions] == [org.id]
        assert len(user.memberships) == 1

    def test_granting_a_held_site_changes_its_role(self, app):
        rid = make_restaurant(app, code='RU_GRANT')
        uid = make_user(app, email='grant@mariam.app', role='editor', restaurant_id=rid)

        _run(app, 'grant', 'grant@mariam.app', 'admin', '--restaurant', 'ru-grant')

        assert [m.role for m in db.session.get(User, uid).memberships] == ['admin']

    def test_revoke_takes_a_site_but_never_the_last(self, app):
        first = make_restaurant(app, code='RU_FIRST')
        second = make_restaurant(app, code='RU_SECOND')
        uid = make_user(app, email='two@mariam.app', role='editor', restaurant_id=first)
        _run(app, 'grant', 'two@mariam.app', 'editor', '--restaurant', 'ru-second')

        taken = _run(app, 'revoke', 'two@mariam.app', '--restaurant', 'ru-first')
        last = _run(app, 'revoke', 'two@mariam.app', '--restaurant', 'ru-second')

        assert taken.exit_code == 0
        assert last.exit_code != 0
        assert [m.restaurant_id for m in db.session.get(User, uid).memberships] == [second]

    def test_a_deletion_stays_in_the_log_of_each_site_it_held(self, app):
        first, second = make_restaurant(app, code='RU_ONE'), make_restaurant(app, code='RU_TWO')
        make_user(app, email='gone@mariam.app', role='editor', restaurant_id=first)
        _run(app, 'grant', 'gone@mariam.app', 'editor', '--restaurant', 'ru-two')

        _run(app, 'delete', 'gone@mariam.app', '--yes')

        entries = AuditLog.query.filter_by(action=AuditLog.ACTION_USER_DELETE).all()
        assert sorted(entry.restaurant_id for entry in entries) == [first, second]

    def test_an_address_already_taken_is_refused(self, app):
        make_user(app, email='first@mariam.app')
        make_user(app, email='second@mariam.app')

        result = _run(app, 'set-email', 'first@mariam.app', 'second@mariam.app')

        assert result.exit_code != 0
        assert User.query.filter_by(email='first@mariam.app').count() == 1


class TestDelete:
    def test_delete_asks_before_removing(self, app):
        make_user(app, email='keep@mariam.app')

        result = _run(app, 'delete', 'keep@mariam.app', input='n\n')

        assert result.exit_code != 0
        assert User.query.filter_by(email='keep@mariam.app').count() == 1

    def test_delete_takes_the_passkeys_with_it(self, app):
        uid = make_user(app, email='bye@mariam.app')
        _with_passkey(uid, b'cli-cred-5')

        result = _run(app, 'delete', 'bye@mariam.app', '--yes')

        assert result.exit_code == 0
        assert User.query.filter_by(email='bye@mariam.app').count() == 0
        assert Passkey.query.filter_by(user_id=uid).count() == 0

    def test_the_audit_trail_outlives_the_account(self, app):
        uid = make_user(app, email='trace@mariam.app')

        _run(app, 'delete', 'trace@mariam.app', '--yes')

        assert AuditLog.query.filter_by(
            action=AuditLog.ACTION_USER_DELETE, target_id=uid
        ).count() == 1


class TestScope:
    def test_list_filters_by_site(self, app):
        first = make_restaurant(app, name='RU One', code='RU_ONE')
        second = make_restaurant(app, name='RU Two', code='RU_TWO')
        make_user(app, email='one@mariam.app', restaurant_id=first)
        make_user(app, email='two@mariam.app', restaurant_id=second)

        output = _run(app, 'list', '--site', str(first)).output

        assert 'one@mariam.app' in output
        assert 'two@mariam.app' not in output

    def test_a_slug_two_organizations_share_needs_the_organization(self, app):
        make_restaurant(app, name='RU Nord', code='NORD')
        other = Organization(name='Autre', slug='autre')
        db.session.add(other)
        db.session.flush()
        theirs = Restaurant(name='RU Nord', code='NORD_BIS', slug='nord', organization_id=other.id)
        db.session.add(theirs)
        db.session.commit()

        refused = _run(app, 'invite', 'a@mariam.app', '--role', 'editor', '--restaurant', 'nord')
        result = _run(
            app, 'invite', 'b@mariam.app', '--role', 'editor', '--restaurant', 'nord', '--org', 'autre'
        )

        assert refused.exit_code != 0 and 'pass --org' in refused.output
        assert result.exit_code == 0
        link = ActivationLink.query.filter_by(email='b@mariam.app').one()
        assert link.restaurant_id == theirs.id

    def test_an_unknown_site_exits_with_an_error(self, app):
        result = _run(app, 'list', '--site', 'nowhere')

        assert result.exit_code != 0
        assert 'No such site' in result.output


def test_restaurants_are_untouched_by_account_commands(app):
    rid = make_restaurant(app, name='RU Safe', code='RU_SAFE')
    uid = make_user(app, email='safe@mariam.app', restaurant_id=rid)

    _run(app, 'delete', 'safe@mariam.app', '--yes')

    assert db.session.get(Restaurant, rid) is not None
    assert db.session.get(User, uid) is None


class TestEndSessions:
    def test_one_account_is_signed_out_everywhere(self, app):
        uid = make_user(app)
        tokens = [issue_session(uid), issue_session(uid)]

        result = _run(app, 'end-sessions', 'admin@mariam.app')

        assert '2 session(s) ended' in result.output
        assert all(sessions.find(token) is None for token in tokens)
        entry = AuditLog.query.filter_by(action=AuditLog.ACTION_SESSIONS_END).one()
        assert entry.get_details()['via'] == 'cli'

    def test_everyone_is_signed_out_after_a_confirmation(self, app):
        first = issue_session(make_user(app))
        second = issue_session(make_user(app, email='other@mariam.app'))

        declined = _run(app, 'end-sessions', '--everyone', input='n\n')
        kept = sessions.find(first) is not None
        result = _run(app, 'end-sessions', '--everyone', '--yes')

        assert declined.exit_code != 0 and kept
        assert '2 session(s) ended' in result.output
        assert sessions.find(first) is None and sessions.find(second) is None
        assert User.query.filter(User.tokens_valid_after.is_(None)).count() == 0

    def test_an_account_or_everyone_not_both(self, app):
        make_user(app)

        assert _run(app, 'end-sessions').exit_code == 2
        assert _run(app, 'end-sessions', 'admin@mariam.app', '--everyone').exit_code == 2
