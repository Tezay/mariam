import uuid
from datetime import UTC, datetime, timedelta

from flask import request

from ...extensions import db
from ...models import AuditLog, SignInMethod, User, UserSession
from ...problems import Problem
from ...schemas.auth import (
    SessionSchema,
    SessionTransferSchema,
    SessionTransferValidateSchema,
)
from ...security import claim_token, get_client_ip, limiter
from ...services import sessions
from ...services.account import SecurityEvent, notify_security_event
from ...step_tokens import InvalidStepToken, Purpose, read_step_token, sign_step_token
from ..helpers import account_view, step_up_once_enrolled
from ..session_guard import current_session, forget_session, session_required
from ._common import account_disabled, account_not_found, open_session
from .blueprint import auth_bp

TRANSFER_TTL = timedelta(minutes=5)
_ORIGIN = 'origin'
_PERSISTENT = 'persistent'


def _transfer_refused() -> Problem:
    return Problem(401, 'transfer_invalid', 'Code de transfert expiré ou invalide.')


@auth_bp.route('/logout', methods=['POST'])
@limiter.limit('20 per minute')
@session_required
@auth_bp.response(204)
def logout():
    """Sign out, ending the session of this browser."""
    session = current_session()
    AuditLog.log(
        action=AuditLog.ACTION_LOGOUT,
        user_id=session.user_id,
        ip_address=get_client_ip(),
    )
    db.session.delete(session)
    db.session.commit()
    forget_session()


@auth_bp.route('/session-transfer/generate', methods=['POST'])
@limiter.limit('10 per minute')
@session_required
@step_up_once_enrolled
@auth_bp.response(200, SessionTransferSchema)
@auth_bp.problem(403, 'step_up_required')
def session_transfer_generate():
    """Hand the session over to another device.

    Asks an account that has a second factor for a confirmed session. Returns a
    single-use token, valid five minutes, that `/session-transfer/validate` exchanges
    for a session on the other device, confirmed until the same time as this one.
    Signing out of this session ends the token with it.
    """
    session = current_session()
    transfer_token = sign_step_token(
        Purpose.TRANSFER, session.user_id, TRANSFER_TTL,
        **{
            _ORIGIN: str(session.id),
            # An account without a second factor hands over unconfirmed, and its
            # session stays as short as a password alone makes it.
            _PERSISTENT: sessions.is_confirmed(session, datetime.now(UTC)),
        },
    )
    return {'transfer_token': transfer_token, 'expires_in': int(TRANSFER_TTL.total_seconds())}


def _origin(claims: dict, user: User) -> UserSession | None:
    try:
        origin = db.session.get(UserSession, uuid.UUID(claims[_ORIGIN]))
    except (KeyError, ValueError):
        return None
    if origin is None or origin.user_id != user.id:
        return None
    return origin if sessions.is_live(origin, datetime.now(UTC)) else None


@auth_bp.route('/session-transfer/validate', methods=['POST'])
@auth_bp.doc(security=[])
@limiter.limit('10 per minute')
@auth_bp.arguments(SessionTransferValidateSchema)
@auth_bp.response(200, SessionSchema)
@auth_bp.problem(401, 'transfer_invalid', 'transfer_used')
@auth_bp.problem(403, 'account_disabled')
@auth_bp.problem(404, 'account_not_found')
def session_transfer_validate(body):
    """Open a session from a transfer token.

    The session inherits what is left of the confirmation of the one that handed it
    over: the receiving device has no second factor of its own to confirm with yet.
    """
    try:
        claims = read_step_token(body['transfer_token'], Purpose.TRANSFER)
        user_id = int(claims['sub'])
    except (InvalidStepToken, ValueError):
        raise _transfer_refused() from None

    user = db.session.get(User, user_id)
    if not user:
        raise account_not_found()
    if not user.is_active:
        raise account_disabled()
    # Signing out of the session that handed over, or ending every session of the
    # account, ends the hand-overs in flight.
    origin = _origin(claims, user)
    if origin is None:
        raise _transfer_refused()

    if not claim_token(claims['jti'], int(TRANSFER_TTL.total_seconds())):
        raise Problem(401, 'transfer_used', 'Ce code a déjà servi. Générez-en un autre.')

    _, confirmation = open_session(
        user, method=SignInMethod.TRANSFER, persistent=bool(claims.get(_PERSISTENT)),
        confirmed_until=origin.confirmed_until,
    )
    AuditLog.log(
        action=AuditLog.ACTION_LOGIN,
        user_id=user.id,
        details={'method': SignInMethod.TRANSFER},
        ip_address=get_client_ip(),
        user_agent=request.headers.get('User-Agent', '')[:500] or None,
    )
    db.session.commit()
    notify_security_event(user, SecurityEvent.NEW_SIGN_IN)
    return {'user': account_view(user), **confirmation}
