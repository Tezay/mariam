from datetime import UTC, datetime

from ..extensions import db


class AccountPushSubscription(db.Model):
    """A browser where an account receives its alerts."""

    __tablename__ = 'account_push_subscriptions'

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(
        db.Integer, db.ForeignKey('users.id', ondelete='CASCADE'), nullable=False, index=True
    )
    endpoint = db.Column(db.Text, nullable=False, unique=True)
    endpoint_sha256 = db.Column(db.String(43), nullable=False, unique=True)
    p256dh = db.Column(db.Text, nullable=False)
    auth = db.Column(db.Text, nullable=False)
    device_name = db.Column(db.String(100), nullable=False)
    created_at = db.Column(
        db.DateTime(timezone=True), nullable=False, default=lambda: datetime.now(UTC)
    )
    last_notified_at = db.Column(db.DateTime(timezone=True), nullable=True)

    user = db.relationship(
        'User', backref=db.backref('push_devices', lazy='select', cascade='all, delete-orphan',
                                   passive_deletes=True)
    )

    def subscription_info(self) -> dict:
        return {'endpoint': self.endpoint, 'keys': {'p256dh': self.p256dh, 'auth': self.auth}}
