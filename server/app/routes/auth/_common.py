import hashlib
from datetime import UTC, datetime

from flask import request
from limits import parse

from ...extensions import db
from ...models import ActivationLink, AuditLog, SignInMethod, User, UserSession
from ...problems import Problem
from ...security import claim_token, get_client_ip, seconds_until_reset, spend
from ...services import sessions, totp
from ...services.account import SecurityEvent, notify_security_event
from ...services.passkeys import describe_device
from ..helpers import account_view
from ..session_guard import carried_session, hand_over

# Counted by account, whatever the addresses the codes come from.
WRONG_CODES = parse('10 per hour')

# A passkey cannot be phished nor reused elsewhere, and an activation is the holder's
# own first sign-in: neither needs telling.
_TOLD_OF_SIGN_IN = frozenset({SignInMethod.PASSWORD, SignInMethod.PASSWORD_TOTP})


def open_session(
    user: User, *, method: str, persistent: bool, confirmed_until: datetime | None = None
) -> tuple[UserSession, dict[str, int]]:
    """Hands the browser a new session, in its cookies; the caller commits.

    A password alone never keeps a session past the browser's: the length of a
    session rests on its second factor.
    """
    # One browser holds one session, whichever account it signed in before.
    if (previous := carried_session()) is not None:
        db.session.delete(previous)
    session, token = sessions.create(
        user,
        method=method,
        persistent=persistent and method != SignInMethod.PASSWORD,
        device_label=describe_device(request.headers.get('User-Agent', '')),
        confirmed_until=confirmed_until,
    )
    hand_over(session, token)
    return session, {'confirmed_for': sessions.confirmed_for(session, datetime.now(UTC))}


def code_refusal(user_id: int, secret: str | None, code: str, status: int) -> Problem | None:
    """Why a TOTP code is refused, or None once it is accepted and spent.

    `status` is 401 before a session exists, 403 within one.
    """
    wait = seconds_until_reset(WRONG_CODES, 'wrong-code', str(user_id))
    if wait is not None:
        return Problem(
            429, 'too_many_attempts', 'Trop de codes erronés. Réessayez plus tard.',
            headers={'Retry-After': str(wait)},
        )
    # TOTP turned off between the two steps of a sign-in leaves the second without a secret.
    if not secret or (step := totp.accepted_step(secret, code)) is None:
        spend(WRONG_CODES, 'wrong-code', str(user_id))
        return Problem(status, 'code_invalid', 'Code invalide.')
    # Keyed by secret too: a new app's first code may share its step with the old app's last.
    fingerprint = hashlib.sha256(secret.encode()).hexdigest()[:16]
    if not claim_token(f'totp:{user_id}:{fingerprint}:{step}', totp.CODE_LIFETIME):
        return Problem(status, 'code_used', 'Ce code a déjà servi. Attendez le suivant.')
    return None


def complete_login(user: User, *, method: str, persistent: bool) -> dict:
    """Opens the session once every factor has been checked."""
    # Checked here too: an account can be disabled between two sign-in steps.
    if not user.is_active:
        raise account_disabled()

    user.update_last_login()
    # A password alone, on an account still without a second factor, confirms nothing.
    confirmed = method != SignInMethod.PASSWORD
    session, confirmation = open_session(
        user, method=method, persistent=persistent,
        confirmed_until=(
            datetime.now(UTC) + sessions.CONFIRMATION_WINDOW if confirmed else None
        ),
    )
    AuditLog.log(
        action=AuditLog.ACTION_LOGIN,
        user_id=user.id,
        details={'method': method, 'persistent': session.persistent},
        ip_address=get_client_ip(),
        user_agent=request.headers.get('User-Agent', '')[:500] or None,
    )
    db.session.commit()
    if method in _TOLD_OF_SIGN_IN:
        notify_security_event(user, SecurityEvent.NEW_SIGN_IN)
    return {'user': account_view(user), **confirmation}


def account_disabled() -> Problem:
    return Problem(403, 'account_disabled', 'Ce compte est désactivé.')


def account_not_found() -> Problem:
    return Problem(404, 'account_not_found', 'Compte introuvable.')


def challenge_refused(status: int) -> Problem:
    return Problem(status, 'challenge_invalid', 'Défi expiré ou invalide. Recommencez.')


def passkey_refused(status: int) -> Problem:
    """Never the library's reason, which would tell a caller which check failed."""
    return Problem(status, 'passkey_refused', "La passkey n'a pas pu être vérifiée.")


def credential_unreadable() -> Problem:
    return Problem(
        422, 'validation_failed', 'Certaines valeurs envoyées sont invalides.',
        errors=[{'pointer': '/credential', 'detail': 'Identifiant de passkey illisible.'}],
    )


def invitation_link(token: str, *, lock: bool = False) -> ActivationLink:
    """A pending invitation; a password-reset link shares the table and is never one.

    `lock` holds the row until commit: a second request with the same token waits,
    then finds the link spent.
    """
    query = ActivationLink.query.filter(
        ActivationLink.token == token,
        ActivationLink.link_type.in_(ActivationLink.ACCOUNT_CREATION_TYPES),
    )
    link = (query.with_for_update() if lock else query).first()
    if not link:
        raise Problem(404, 'link_unknown', "Ce lien d'activation n'existe pas.")
    if not link.is_valid():
        raise Problem(
            410, 'link_expired', "Ce lien d'activation a expiré, a été révoqué ou a déjà servi."
        )
    return link
