from flask import request

from ...extensions import db
from ...models import AccountPushSubscription
from ...models.push_subscription import endpoint_fingerprint
from ...problems import Problem
from ...schemas.user import PushDeviceInputSchema, PushDeviceListSchema, PushDeviceSchema
from ...security import limiter
from ...services.passkeys import describe_device
from ..helpers import get_current_user
from ..session_guard import session_required
from .blueprint import user_bp

DEVICES_MAX = 10


def device_view(device) -> dict:
    return {
        'id': device.endpoint_sha256,
        'device_name': device.device_name,
        'created_at': device.created_at,
        'last_notified_at': device.last_notified_at,
    }


@user_bp.route('/push-devices', methods=['GET'])
@session_required
@user_bp.response(200, PushDeviceListSchema)
def list_push_devices():
    """The browsers where the account receives its alerts."""
    devices = sorted(get_current_user().push_devices, key=lambda device: device.created_at)
    return {'items': [device_view(device) for device in devices]}


@user_bp.route('/push-devices', methods=['POST'])
@limiter.limit('10 per minute')
@session_required
@user_bp.arguments(PushDeviceInputSchema)
@user_bp.response(201, PushDeviceSchema)
@user_bp.problem(409, 'device_limit')
def add_push_device(body):
    """Receive the account's alerts in this browser, taking it from any other account."""
    user = get_current_user()
    device = AccountPushSubscription.query.filter_by(endpoint=body['endpoint']).first()
    if device is None or device.user_id != user.id:
        if len(user.push_devices) >= DEVICES_MAX:
            raise Problem(
                409, 'device_limit',
                f'{DEVICES_MAX} appareils au plus. Retirez-en un pour ajouter celui-ci.',
            )
    if device is None:
        device = AccountPushSubscription(
            endpoint=body['endpoint'], endpoint_sha256=endpoint_fingerprint(body['endpoint'])
        )
        db.session.add(device)
    device.user = user
    device.p256dh = body['keys']['p256dh']
    device.auth = body['keys']['auth']
    device.device_name = describe_device(request.user_agent.string)
    db.session.commit()
    return device_view(device)


@user_bp.route('/push-devices/<device_id>', methods=['DELETE'])
@session_required
@user_bp.response(204)
@user_bp.problem(404, 'push_device_not_found')
def remove_push_device(device_id: str):
    """Stop receiving the account's alerts in that browser."""
    device = AccountPushSubscription.query.filter_by(
        endpoint_sha256=device_id, user_id=get_current_user().id
    ).first()
    if device is None:
        raise Problem(404, 'push_device_not_found', 'Appareil introuvable.')
    db.session.delete(device)
    db.session.commit()
