import uuid
from enum import StrEnum

from ..extensions import db


class SignInMethod(StrEnum):
    PASSKEY = 'passkey'
    PASSWORD_TOTP = 'password_totp'
    PASSWORD = 'password'
    TRANSFER = 'transfer'
    ACTIVATION = 'activation'


class UserSession(db.Model):
    """A signed-in browser. The token it answers to is never stored, only its SHA-256."""

    __tablename__ = 'user_sessions'
    __table_args__ = (
        db.Index('ix_user_sessions_user_id_last_used_at', 'user_id', 'last_used_at'),
    )

    id = db.Column(db.Uuid, primary_key=True, default=uuid.uuid4)
    user_id = db.Column(
        db.Integer, db.ForeignKey('users.id', ondelete='CASCADE'), nullable=False
    )
    token_hash = db.Column(db.LargeBinary(32), nullable=False, unique=True)
    persistent = db.Column(db.Boolean, nullable=False)
    method = db.Column(db.String(20), nullable=False)
    device_label = db.Column(db.String(100), nullable=False)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False)
    last_used_at = db.Column(db.DateTime(timezone=True), nullable=False)
    # Whatever the activity: a year for a kept session, twelve hours for a browser one.
    expires_at = db.Column(db.DateTime(timezone=True), nullable=False)
    confirmed_until = db.Column(db.DateTime(timezone=True), nullable=True)

    user = db.relationship('User')
