import base64
import io
from datetime import UTC, datetime, timedelta

import pyotp
import qrcode
from flask import current_app

from ..step_tokens import InvalidStepToken, Purpose, read_step_token, sign_step_token
from .crypto import decrypt_secret, encrypt_secret

_ENROLMENT_TTL = timedelta(minutes=10)
_ENROLMENT_CLAIM = 'totp_enrolment'
# One 30-second step either side absorbs a drifting phone clock.
_STEPS = (0, -1, 1)
CODE_LIFETIME = 30 * len(_STEPS)


def new_secret() -> str:
    return pyotp.random_base32()


def accepted_step(secret: str, code: str) -> int | None:
    """The time step a code was made for, or None when it matches none."""
    generator = pyotp.TOTP(secret)
    now = datetime.now(UTC)
    for offset in _STEPS:
        if pyotp.utils.strings_equal(code, generator.at(now, counter_offset=offset)):
            return generator.timecode(now) + offset
    return None


def issue_enrolment(user_id: int, secret: str) -> str:
    """Carries a secret until its first code is checked, so that none is stored before."""
    return sign_step_token(
        Purpose.TOTP_ENROLMENT, user_id, _ENROLMENT_TTL,
        # A token is signed, not sealed: encrypted like the column it ends up in.
        **{_ENROLMENT_CLAIM: encrypt_secret(secret)},
    )


def read_enrolment(token: str, user_id: int) -> str | None:
    """The secret of an enrolment started by this account, if the token still holds."""
    try:
        claims = read_step_token(token, Purpose.TOTP_ENROLMENT)
    except InvalidStepToken:
        return None
    if claims['sub'] != str(user_id) or not claims.get(_ENROLMENT_CLAIM):
        return None
    return decrypt_secret(claims[_ENROLMENT_CLAIM])


def provisioning_qr(secret: str, email: str) -> str:
    """The enrolment QR code, as a PNG data URI."""
    issuer = current_app.config.get('MFA_ISSUER_NAME', 'MARIAM')
    uri = pyotp.TOTP(secret).provisioning_uri(name=email, issuer_name=issuer)

    qr = qrcode.QRCode(version=1, box_size=5, border=2)
    qr.add_data(uri)
    qr.make(fit=True)
    buffer = io.BytesIO()
    qr.make_image(fill_color='black', back_color='white').save(buffer, format='PNG')
    return f'data:image/png;base64,{base64.b64encode(buffer.getvalue()).decode()}'
