"""Signed tokens that carry one step of a sign-in or enrolment between two requests."""
import secrets
from datetime import UTC, datetime, timedelta
from enum import StrEnum

import jwt
from flask import current_app

_ALGORITHM = 'HS256'
_REQUIRED = ['aud', 'exp', 'iat', 'jti', 'sub']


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


def read_step_token(token: str, purpose: str) -> dict:
    try:
        return jwt.decode(
            token,
            current_app.config['JWT_SECRET_KEY'],
            algorithms=[_ALGORITHM],
            audience=audience(purpose),
            options={'require': _REQUIRED},
        )
    except jwt.PyJWTError as exc:
        raise InvalidStepToken from exc
