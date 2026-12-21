"""Signed tokens that carry one step of a sign-in or enrolment between two requests."""
import base64
import hashlib
import hmac
import secrets
from datetime import UTC, datetime, timedelta
from enum import StrEnum

import jwt
from flask import current_app

_ALGORITHM = 'HS256'
_REQUIRED = ['aud', 'exp', 'iat', 'jti', 'sub']
_PASSWORD = 'pwd'


class Purpose(StrEnum):
    MFA = 'mfa'
    SETUP = 'setup'
    TRANSFER = 'transfer'
    TOTP_ENROLMENT = 'totp_enrolment'


class InvalidStepToken(Exception):
    pass


def audience(purpose: str) -> str:
    return f'mariam:{purpose}'


def sign_step_token(purpose: str, subject: int, ttl: timedelta, **claims) -> str:
    now = datetime.now(UTC)
    return jwt.encode(
        # Spread first: no caller can overwrite the claims that bind the token to its step.
        {
            **claims,
            'aud': audience(purpose),
            'sub': str(subject),
            'iat': now,
            'exp': now + ttl,
            'jti': secrets.token_urlsafe(16),
        },
        current_app.config['JWT_SECRET_KEY'],
        algorithm=_ALGORITHM,
    )


def _decode(token: str, purpose: str | None) -> dict:
    try:
        return jwt.decode(
            token,
            current_app.config['JWT_SECRET_KEY'],
            algorithms=[_ALGORITHM],
            audience=audience(purpose) if purpose is not None else None,
            options={'require': _REQUIRED, 'verify_aud': purpose is not None},
        )
    except jwt.PyJWTError as exc:
        raise InvalidStepToken from exc


def read_step_token(token: str, purpose: str) -> dict:
    return _decode(token, purpose)


def purpose_of(token: str) -> str | None:
    """The step a genuine step token was issued for, to name it when shown as a session."""
    try:
        return str(_decode(token, None)['aud']).removeprefix('mariam:')
    except InvalidStepToken:
        return None


def _password_mark(password_hash: str) -> str:
    digest = hmac.new(
        current_app.config['JWT_SECRET_KEY'].encode(), password_hash.encode(), hashlib.sha256
    ).digest()
    return base64.urlsafe_b64encode(digest).decode()


def password_claim(password_hash: str) -> dict[str, str]:
    """Binds a step taken with the password to it: a change of password ends the step."""
    return {_PASSWORD: _password_mark(password_hash)}


def password_unchanged(claims: dict, password_hash: str) -> bool:
    return hmac.compare_digest(str(claims.get(_PASSWORD, '')), _password_mark(password_hash))
