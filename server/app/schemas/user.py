from marshmallow import Schema, ValidationError, fields, validate, validates_schema

from ..models import SignInMethod
from .common import (
    DeviceName,
    DisplayName,
    NamedRefSchema,
    NewPassword,
    NormalizedEmail,
    RequestSchema,
)
from .members import AccountFieldsSchema, MemberSiteSchema
from .notifications import PushKeysSchema, push_service


class AccountSiteSchema(MemberSiteSchema):
    organization = fields.Nested(NamedRefSchema, required=True)


class AccountSchema(AccountFieldsSchema):
    sites = fields.List(
        fields.Nested(AccountSiteSchema), required=True,
        metadata={'description': "The sites it belongs to, with its role on each"},
    )
    organizations = fields.List(
        fields.Nested(NamedRefSchema), required=True,
        metadata={'description': "The organizations it supervises"},
    )


class TotpSecretSchema(Schema):
    qr_code = fields.Str(required=True, metadata={'description': "PNG data URI"})
    secret = fields.Str(
        required=True, metadata={'description': "For typing into the app instead of scanning"}
    )


class ProfilePatchSchema(RequestSchema):
    username = DisplayName(
        metadata={'description': "Display name: 2 to 50 letters, spaces, hyphens, apostrophes"}
    )
    email = NormalizedEmail(metadata={'description': "New sign-in address"})

    @validates_schema
    def changes_something(self, data, **kwargs):
        if not data:
            raise ValidationError('Aucune modification demandée.')


class UiPreferencesSchema(RequestSchema):
    tour_done = fields.Bool()
    tour_catalog_done = fields.Bool()
    tour_stats_done = fields.Bool()


class NotificationPreferencesSchema(RequestSchema):
    notify_menu_unpublished = fields.Bool()
    notify_menu_during_service = fields.Bool()
    notify_menu_tomorrow = fields.Bool()
    notify_traffic_drop = fields.Bool()
    notify_low_satisfaction = fields.Bool()
    notify_vote_anomaly = fields.Bool()
    notify_site_inactive = fields.Bool()
    notify_holiday_approaching = fields.Bool()
    holiday_alert_days_before = fields.Int(strict=True, validate=validate.Range(min=1, max=30))
    weekly_digest = fields.Bool()
    digest_day = fields.Int(strict=True, validate=validate.Range(min=0, max=6))
    digest_hour = fields.Int(strict=True, validate=validate.Range(min=6, max=21))


class AlertSchema(Schema):
    key = fields.Str(required=True)
    title = fields.Str(required=True)
    body = fields.Str(required=True)
    severity = fields.Str(required=True, validate=validate.OneOf(['info', 'warning', 'error']))
    sites = fields.List(fields.Nested(NamedRefSchema), required=True)
    new = fields.Bool(required=True, metadata={'description': 'Not yet seen by the account'})


class AlertListSchema(Schema):
    items = fields.List(fields.Nested(AlertSchema), required=True)


class AlertsSeenInputSchema(RequestSchema):
    keys = fields.List(
        fields.Str(validate=validate.Length(max=100)),
        required=True,
        validate=validate.Length(max=50),
        metadata={'description': 'Alerts the account has now seen; keys no longer live are ignored'},
    )


class PasskeySchema(Schema):
    id = fields.Int(required=True)
    credential_id = fields.Str(required=True, metadata={'description': 'base64url'})
    device_name = fields.Str(required=True)
    provider = fields.Str(
        required=True,
        allow_none=True,
        metadata={'description': 'The password manager that holds it, when its AAGUID is known'},
    )
    transports = fields.List(fields.Str(), required=True)
    created_at = fields.DateTime(required=True, allow_none=True)
    last_used_at = fields.DateTime(required=True, allow_none=True)


class WebAuthnUserSchema(Schema):
    id = fields.Str(
        required=True,
        allow_none=True,
        metadata={'description': 'base64url; null until the account first asks for a passkey'},
    )
    name = fields.Str(required=True)
    display_name = fields.Str(required=True)


class PasskeyListSchema(Schema):
    rp_id = fields.Str(required=True)
    user = fields.Nested(WebAuthnUserSchema, required=True)
    items = fields.List(fields.Nested(PasskeySchema), required=True)


class PasskeyOptionsInputSchema(RequestSchema):
    this_device = fields.Bool(
        load_default=False,
        metadata={'description': "Create it with this device's own authenticator only"},
    )


class PasskeyPatchSchema(RequestSchema):
    device_name = DeviceName(required=True, metadata={'description': "1 to 100 characters"})


class TotpEnrolmentSchema(TotpSecretSchema):
    enrolment_token = fields.Str(
        required=True, metadata={'description': "Send back with a first code, within 10 minutes"}
    )


class TotpInputSchema(RequestSchema):
    enrolment_token = fields.Str(
        required=True, metadata={'description': "Returned by `POST /v1/user/totp/enrolment`"}
    )
    code = fields.Str(
        required=True, metadata={'description': "First code of the app that scanned the secret"}
    )


class PasswordOptionsSchema(RequestSchema):
    current_password = fields.Str(required=True)


class PasswordChangeSchema(RequestSchema):
    """The new password, and one proof: the current one with a TOTP code, or a passkey."""
    BY_PASSWORD = {'current_password', 'code'}
    BY_PASSKEY = {'challenge_token', 'credential'}

    new_password = NewPassword(required=True)
    current_password = fields.Str()
    code = fields.Str(
        metadata={'description': "Current authenticator-app code, if the account has TOTP"}
    )
    challenge_token = fields.Str(
        metadata={'description': "Returned by `POST /v1/user/password/options`"}
    )
    credential = fields.Dict(
        metadata={'description': "The PublicKeyCredential the browser returned, JSON-encoded"}
    )

    @validates_schema
    def one_proof(self, data, **kwargs):
        proof = data.keys() - {'new_password'}
        by_password = 'current_password' in proof and proof <= self.BY_PASSWORD
        if not (by_password or proof == self.BY_PASSKEY):
            raise ValidationError(
                'Envoyez le mot de passe actuel, avec un code si le compte en a un, ou bien '
                'une passkey.'
            )


class InvitationAcceptSchema(RequestSchema):
    token = fields.Str(required=True, validate=validate.Length(min=1, max=128))


class PushDeviceInputSchema(RequestSchema):
    endpoint = fields.Str(required=True, validate=push_service)
    keys = fields.Nested(PushKeysSchema, required=True)


class PushDeviceSchema(Schema):
    id = fields.Str(required=True, metadata={'description': "SHA-256 of the endpoint, in base64url"})
    device_name = fields.Str(required=True)
    created_at = fields.DateTime(required=True)
    last_notified_at = fields.DateTime(required=True, allow_none=True)


class PushDeviceListSchema(Schema):
    items = fields.List(fields.Nested(PushDeviceSchema), required=True)


class ConnectedDeviceSchema(Schema):
    id = fields.UUID(required=True)
    device_label = fields.Str(required=True)
    method = fields.Str(
        required=True, validate=validate.OneOf([method.value for method in SignInMethod]),
        metadata={'description': "How the session was signed in"},
    )
    persistent = fields.Bool(required=True, metadata={'description': "Kept beyond the browser"})
    created_at = fields.DateTime(required=True)
    last_used_at = fields.DateTime(required=True)
    current = fields.Bool(required=True, metadata={'description': "The session of this request"})


class ConnectedDeviceListSchema(Schema):
    items = fields.List(fields.Nested(ConnectedDeviceSchema), required=True)


class SessionsEndedSchema(Schema):
    ended = fields.Int(required=True)
