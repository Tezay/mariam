"""Tokens that carry one step of a sign-in or enrolment between two requests."""
from datetime import UTC, datetime, timedelta

import jwt
import pytest

from app.services.passkeys import Ceremony
from app.step_tokens import (
    InvalidStepToken,
    Purpose,
    audience,
    read_step_token,
    sign_step_token,
)
from conftest import auth_headers, make_user

PURPOSES = [*Purpose, *(f'webauthn:{ceremony}' for ceremony in Ceremony)]
TTL = timedelta(minutes=5)


def _claims() -> dict:
    now = datetime.now(UTC)
    return {'aud': audience(Purpose.MFA), 'sub': '1', 'iat': now, 'exp': now + TTL, 'jti': 'j'}


class TestPurpose:
    @pytest.mark.parametrize('issued', PURPOSES)
    def test_a_token_serves_only_its_step(self, app, issued):
        token = sign_step_token(issued, 1, TTL)

        for purpose in PURPOSES:
            if purpose == issued:
                assert read_step_token(token, purpose)['sub'] == '1'
            else:
                with pytest.raises(InvalidStepToken):
                    read_step_token(token, purpose)

    def test_a_caller_cannot_rebind_the_token(self, app):
        token = sign_step_token(Purpose.SETUP, 1, TTL, aud=audience(Purpose.MFA), sub='2')

        claims = read_step_token(token, Purpose.SETUP)

        assert claims['sub'] == '1'
        with pytest.raises(InvalidStepToken):
            read_step_token(token, Purpose.MFA)


class TestSignature:
    def test_another_key_is_refused(self, app):
        token = jwt.encode(
            _claims(), 'another-key-of-at-least-thirty-two-bytes', algorithm='HS256'
        )

        with pytest.raises(InvalidStepToken):
            read_step_token(token, Purpose.MFA)

    def test_an_unsigned_token_is_refused(self, app):
        token = jwt.encode(_claims(), None, algorithm='none')

        with pytest.raises(InvalidStepToken):
            read_step_token(token, Purpose.MFA)

    def test_an_expired_token_is_refused(self, app):
        with pytest.raises(InvalidStepToken):
            read_step_token(sign_step_token(Purpose.MFA, 1, timedelta(seconds=-1)), Purpose.MFA)

    @pytest.mark.parametrize('claim', ['exp', 'iat', 'jti', 'sub'])
    def test_a_token_missing_a_claim_is_refused(self, app, claim):
        claims = _claims()
        del claims[claim]
        stripped = jwt.encode(claims, app.config['JWT_SECRET_KEY'], algorithm='HS256')

        with pytest.raises(InvalidStepToken):
            read_step_token(stripped, Purpose.MFA)


class TestNeverASession:
    @pytest.mark.parametrize('purpose', PURPOSES)
    def test_a_step_token_opens_no_route(self, app, client, purpose):
        token = sign_step_token(purpose, make_user(app), TTL)

        res = client.get('/v1/user', headers=auth_headers(token))

        assert res.status_code == 401
        expected = 'authentication_incomplete' if purpose == Purpose.MFA else 'token_restricted'
        assert res.get_json()['code'] == expected
