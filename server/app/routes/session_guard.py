"""The session a request carries: finding it, checking it, and keeping its cookies."""
import base64
import hashlib
import hmac
import re
from datetime import UTC, datetime
from functools import wraps

from flask import after_this_request, current_app, g, request

from ..models import UserSession
from ..problems import Problem
from ..security import CSRF_COOKIE, SESSION_COOKIE
from ..services import sessions
from ..step_tokens import Purpose, purpose_of

# Read by the marketing site of the parent domain to show its sign-in link or not.
# It holds nothing and proves nothing: no code reads it.
SIGNED_IN_HINT = 'mariam_signed_in'

_TOKEN_SHAPE = re.compile(r'[A-Za-z0-9_-]{43}')
_WRITES = frozenset({'POST', 'PUT', 'PATCH', 'DELETE'})


def _refused(code: str, detail: str) -> Problem:
    return Problem(401, code, detail)


def _invalid() -> Problem:
    return _refused('token_invalid', 'Session invalide, veuillez vous reconnecter.')


def _credential() -> tuple[str | None, bool]:
    """The token presented and whether it came from the cookie: a header goes first."""
    header = request.headers.get('Authorization')
    if header is not None:
        scheme, _, value = header.partition(' ')
        if scheme.lower() != 'bearer' or not value.strip():
            raise _invalid()
        return value.strip(), False
    return request.cookies.get(SESSION_COOKIE), True


def _not_a_session(token: str) -> Problem:
    purpose = purpose_of(token)
    if purpose == Purpose.MFA:
        return _refused('authentication_incomplete', 'Veuillez compléter la vérification MFA.')
    if purpose is not None:
        return _refused('token_restricted', 'Ce jeton ne peut pas être utilisé sur cette route.')
    return _invalid()


def csrf_value(session: UserSession) -> str:
    digest = hmac.new(
        current_app.config['SECRET_KEY'].encode(), b'mariam/csrf\0' + session.id.bytes,
        hashlib.sha256,
    ).digest()
    return base64.urlsafe_b64encode(digest).rstrip(b'=').decode()


def _load() -> UserSession:
    token, from_cookie = _credential()
    if not token:
        raise _refused('token_missing', 'Connexion requise.')

    def drop(problem: Problem) -> Problem:
        # The browser drops a dead cookie with the refusal, so the page stops
        # believing it is signed in.
        if from_cookie:
            forget_session()
        return problem

    if not _TOKEN_SHAPE.fullmatch(token):
        raise drop(_not_a_session(token))
    session = sessions.find(token)
    if session is None or not session.user.is_active:
        raise drop(_refused(
            'token_revoked', 'Votre session a été invalidée, veuillez vous reconnecter.'
        ))
    now = datetime.now(UTC)
    if not sessions.is_live(session, now):
        raise drop(_refused(
            'token_expired', 'Votre session a expiré, veuillez vous reconnecter.'
        ))
    # SameSite=Strict alone falls short: the other hosts of the parent domain are the same site.
    if from_cookie and request.method in _WRITES and not hmac.compare_digest(
        request.headers.get('X-CSRF-TOKEN', ''), csrf_value(session)
    ):
        raise Problem(
            403, 'csrf_invalid', "La requête n'a pas pu être vérifiée. Rechargez la page."
        )

    if sessions.touch(session, now) and from_cookie and session.persistent:
        g.session_slide = (token, csrf_value(session), session.expires_at)
    return session


def current_session() -> UserSession:
    if 'user_session' not in g:
        g.user_session = _load()
    return g.user_session


def optional_session() -> UserSession | None:
    """None without a credential; one presented but refused still answers 401."""
    token, _ = _credential()
    return current_session() if token else None


def session_required(view):
    @wraps(view)
    def guarded(*args, **kwargs):
        current_session()
        return view(*args, **kwargs)
    return guarded


def _max_age(expires_at: datetime) -> int:
    left = expires_at - datetime.now(UTC)
    return max(1, int(min(sessions.IDLE, left).total_seconds()))


def _set_cookies(response, token: str, csrf: str, max_age: int | None) -> None:
    response.set_cookie(
        SESSION_COOKIE, token, max_age=max_age, path='/', secure=True, httponly=True,
        samesite='Strict',
    )
    response.set_cookie(
        CSRF_COOKIE, csrf, max_age=max_age, path='/', secure=True, samesite='Strict'
    )
    if domain := current_app.config['SIGNED_IN_HINT_DOMAIN']:
        response.set_cookie(
            SIGNED_IN_HINT, '1', max_age=max_age, domain=domain, path='/', secure=True,
            samesite='Lax',
        )


def hand_over(session: UserSession, token: str) -> None:
    """Gives the browser its session, on a successful response only."""
    g.session_cookies_set = True
    csrf = csrf_value(session)
    max_age = _max_age(session.expires_at) if session.persistent else None

    @after_this_request
    def set_cookies(response):
        if response.status_code < 400:
            _set_cookies(response, token, csrf, max_age)
        return response


def clear_session_cookies(response):
    # A __Host- cookie is only deleted with the attributes it was set with.
    response.delete_cookie(SESSION_COOKIE, path='/', secure=True, httponly=True, samesite='Strict')
    response.delete_cookie(CSRF_COOKIE, path='/', secure=True, samesite='Strict')
    if domain := current_app.config['SIGNED_IN_HINT_DOMAIN']:
        response.delete_cookie(SIGNED_IN_HINT, domain=domain, path='/', secure=True, samesite='Lax')
    return response


def forget_session() -> None:
    g.session_cookies_set = True
    after_this_request(clear_session_cookies)


def carried_session() -> UserSession | None:
    """The session this browser's cookie names, live or not, without refusing anything."""
    token = request.cookies.get(SESSION_COOKIE)
    return sessions.find(token) if token and _TOKEN_SHAPE.fullmatch(token) else None


def register(app) -> None:
    @app.before_request
    def start():
        # `g` belongs to the application context, which a request may share with
        # an outer one, as the tests' does.
        for name in ('user_session', 'session_slide', 'session_cookies_set'):
            g.pop(name, None)

    @app.after_request
    def slide(response):
        # Not after a view that handed over or ended a session: its cookies win.
        slid = g.get('session_slide')
        if slid and not g.get('session_cookies_set') and response.status_code < 400:
            token, csrf, expires_at = slid
            _set_cookies(response, token, csrf, _max_age(expires_at))
        return response
