import uuid

from ...extensions import db
from ...models import AuditLog, UserSession
from ...problems import Problem
from ...schemas.user import ConnectedDeviceListSchema, SessionsEndedSchema
from ...services import sessions
from ..helpers import audit, step_up_required
from ..session_guard import current_session, session_required
from .blueprint import user_bp


def _view(session: UserSession, current: UserSession) -> dict:
    return {
        'id': session.id,
        'device_label': session.device_label,
        'method': session.method,
        'persistent': session.persistent,
        'created_at': session.created_at,
        'last_used_at': session.last_used_at,
        'current': session.id == current.id,
    }


@user_bp.route('/sessions', methods=['GET'])
@session_required
@user_bp.response(200, ConnectedDeviceListSchema)
def list_sessions():
    """The browsers where the account is signed in, this one first."""
    current = current_session()
    live = sorted(sessions.live_of(current.user_id), key=lambda session: session.id != current.id)
    return {'items': [_view(session, current) for session in live]}


@user_bp.route('/sessions/<uuid:session_id>', methods=['DELETE'])
@session_required
@step_up_required
@user_bp.response(204)
@user_bp.problem(403, 'step_up_required')
@user_bp.problem(404, 'session_not_found')
@user_bp.problem(409, 'current_session')
def end_session(session_id: uuid.UUID):
    """Sign another browser out, from a confirmed session.

    This browser signs out with `POST /v1/auth/logout`.
    """
    current = current_session()
    if session_id == current.id:
        raise Problem(409, 'current_session', 'Pour cet appareil, utilisez « Se déconnecter ».')
    session = UserSession.query.filter_by(id=session_id, user_id=current.user_id).first()
    if session is None:
        raise Problem(404, 'session_not_found', 'Appareil introuvable.')
    audit(AuditLog.ACTION_SESSION_END, None, details={'device': session.device_label})
    db.session.delete(session)
    db.session.commit()


@user_bp.route('/sessions/end-others', methods=['POST'])
@session_required
@step_up_required
@user_bp.response(200, SessionsEndedSchema)
@user_bp.problem(403, 'step_up_required')
def end_other_sessions():
    """Sign every other browser out, from a confirmed session."""
    current = current_session()
    ended = sessions.end_others(current.user, keep=current)
    audit(AuditLog.ACTION_SESSIONS_END, None, details={'ended': ended})
    db.session.commit()
    return {'ended': ended}
