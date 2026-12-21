"""Signed-in browsers: opening, finding, sliding and ending them."""
import hashlib
import math
import secrets
from datetime import UTC, datetime, timedelta

from sqlalchemy import or_, select

from ..extensions import db
from ..models import User, UserSession
from ..utils.time import PARIS_TZ, utc_now_naive

IDLE = timedelta(days=30)
PERSISTENT_MAX = timedelta(days=365)
BROWSER_MAX = timedelta(hours=12)
SLIDE_EVERY = timedelta(hours=1)
MAX_PER_ACCOUNT = 10
CONFIRMATION_WINDOW = timedelta(minutes=10)


def _hash(token: str) -> bytes:
    return hashlib.sha256(token.encode()).digest()


def _record_activity(user_id: int, now: datetime) -> None:
    today = now.astimezone(PARIS_TZ).date()
    User.query.filter(
        User.id == user_id, or_(User.last_active_on.is_(None), User.last_active_on != today)
    ).update({User.last_active_on: today}, synchronize_session=False)


def _expired(now: datetime):
    return or_(UserSession.expires_at <= now, UserSession.last_used_at <= now - IDLE)


def create(
    user: User,
    *,
    method: str,
    persistent: bool,
    device_label: str,
    confirmed_until: datetime | None = None,
) -> tuple[UserSession, str]:
    """The new session and the token it answers to; the caller commits."""
    now = datetime.now(UTC)
    # Concurrent sign-ins of one account queue here, so the cap below holds exactly.
    db.session.execute(select(User.id).where(User.id == user.id).with_for_update())
    UserSession.query.filter(UserSession.user_id == user.id, _expired(now)).delete(
        synchronize_session=False
    )
    _record_activity(user.id, now)
    token = secrets.token_urlsafe(32)
    session = UserSession(
        user_id=user.id,
        token_hash=_hash(token),
        persistent=persistent,
        method=method,
        device_label=device_label,
        created_at=now,
        last_used_at=now,
        expires_at=now + (PERSISTENT_MAX if persistent else BROWSER_MAX),
        confirmed_until=confirmed_until,
    )
    db.session.add(session)
    db.session.flush()
    beyond_cap = (
        select(UserSession.id)
        .where(UserSession.user_id == user.id)
        .order_by(UserSession.last_used_at.desc(), UserSession.created_at.desc())
        .offset(MAX_PER_ACCOUNT)
    )
    UserSession.query.filter(UserSession.id.in_(beyond_cap)).delete(synchronize_session=False)
    return session, token


def live_of(user_id: int) -> list[UserSession]:
    return (
        UserSession.query.filter(UserSession.user_id == user_id, ~_expired(datetime.now(UTC)))
        .order_by(UserSession.last_used_at.desc())
        .all()
    )


def find(token: str) -> UserSession | None:
    return UserSession.query.filter_by(token_hash=_hash(token)).one_or_none()


def is_live(session: UserSession, now: datetime) -> bool:
    return session.expires_at > now and session.last_used_at > now - IDLE


def touch(session: UserSession, now: datetime) -> bool:
    if now - session.last_used_at < SLIDE_EVERY:
        return False
    session.last_used_at = now
    _record_activity(session.user_id, now)
    # Saved on its own: a read commits nothing else.
    db.session.commit()
    return True


def is_confirmed(session: UserSession, now: datetime) -> bool:
    return session.confirmed_until is not None and session.confirmed_until > now


def confirmed_for(session: UserSession, now: datetime) -> int:
    if session.confirmed_until is None:
        return 0
    return max(0, math.ceil((session.confirmed_until - now).total_seconds()))


def confirm(session: UserSession) -> None:
    session.confirmed_until = datetime.now(UTC) + CONFIRMATION_WINDOW


def end_others(user: User, keep: UserSession) -> int:
    return UserSession.query.filter(
        UserSession.user_id == user.id, UserSession.id != keep.id
    ).delete(synchronize_session=False)


def end_all(user: User) -> int:
    user.tokens_valid_after = utc_now_naive()
    return UserSession.query.filter_by(user_id=user.id).delete(synchronize_session=False)


def end_everyone() -> int:
    User.query.update({User.tokens_valid_after: utc_now_naive()}, synchronize_session=False)
    return UserSession.query.delete(synchronize_session=False)


def purge_expired() -> int:
    return UserSession.query.filter(_expired(datetime.now(UTC))).delete(
        synchronize_session=False
    )
