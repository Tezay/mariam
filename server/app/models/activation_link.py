import hashlib
import secrets
from datetime import timedelta
from typing import Self

from sqlalchemy.orm import validates

from ..extensions import db
from ..utils.email_address import canonical_email
from ..utils.time import utc_now_naive


class ActivationLink(db.Model):
    __tablename__ = 'activation_links'
    
    id = db.Column(db.Integer, primary_key=True)
    # The column keeps the name it had when it held the token itself.
    token_hash = db.Column('token', db.String(128), unique=True, nullable=False, index=True)
    # An invitation's address is a suggestion; a reset link's names the account.
    email = db.Column(db.String(120), nullable=True)
    link_type = db.Column(db.String(20), nullable=False)  # first_admin, invite, password_reset
    role = db.Column(db.String(20), default='editor')
    expires_at = db.Column(db.DateTime, nullable=False)
    used_at = db.Column(db.DateTime, nullable=True)
    # Naive UTC like its neighbours, which is_valid() compares it with.
    revoked_at = db.Column(db.DateTime, nullable=True)
    emailed = db.Column(db.Boolean, nullable=False, default=False, server_default='false')
    created_at = db.Column(db.DateTime, default=utc_now_naive)
    created_by_id = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=True)

    restaurant_id = db.Column(db.Integer, db.ForeignKey('restaurants.id', ondelete='CASCADE'), nullable=True)
    organization_id = db.Column(db.Integer, db.ForeignKey('organizations.id'), nullable=True)
    
    created_by = db.relationship('User', backref='created_activation_links', foreign_keys=[created_by_id])
    
    ACCOUNT_CREATION_TYPES = ('first_admin', 'invite')

    @validates('email')
    def _canonical_email(self, _key, value):
        return canonical_email(value) if value else None

    @classmethod
    def pending_filter(cls):
        return db.and_(
            cls.used_at.is_(None),
            cls.revoked_at.is_(None),
            cls.expires_at > utc_now_naive(),
        )

    @staticmethod
    def hash_token(token: str) -> str:
        return hashlib.sha256(token.encode()).hexdigest()

    @classmethod
    def by_token(cls, token: str):
        return cls.query.filter(cls.token_hash == cls.hash_token(token))

    @classmethod
    def create_invite_link(
        cls, email=None, role='editor', created_by_id=None,
        expires_hours=72, restaurant_id=None, organization_id=None,
    ) -> tuple[Self, str]:
        """The link and its token, which nothing can read back later."""
        link = cls(
            email=email,
            link_type='invite',
            role=role,
            expires_at=utc_now_naive() + timedelta(hours=expires_hours),
            created_by_id=created_by_id,
            restaurant_id=restaurant_id,
            organization_id=organization_id,
        )
        return link, link._new_token()

    @classmethod
    def create_password_reset_link(
        cls, email, created_by_id=None, expires_hours=72
    ) -> tuple[Self, str]:
        """The link and its token; also spends the unused reset links of the same address."""
        old_links = cls.query.filter_by(
            email=email,
            link_type='password_reset',
            used_at=None
        ).all()
        for old in old_links:
            old.mark_as_used()

        link = cls(
            email=email,
            link_type='password_reset',
            role=None,
            expires_at=utc_now_naive() + timedelta(hours=expires_hours),
            created_by_id=created_by_id
        )
        return link, link._new_token()

    def _new_token(self) -> str:
        token = secrets.token_urlsafe(64)
        self.token_hash = self.hash_token(token)
        return token

    def renew(self, expires_hours=72) -> str:
        self.expires_at = utc_now_naive() + timedelta(hours=expires_hours)
        self.emailed = False
        return self._new_token()

    def is_valid(self):
        return (
            self.used_at is None
            and self.revoked_at is None
            and utc_now_naive() < self.expires_at
        )

    def mark_as_used(self):
        self.used_at = utc_now_naive()

    def revoke(self):
        self.revoked_at = utc_now_naive()

    def __repr__(self):
        status = 'used' if self.used_at else ('expired' if not self.is_valid() else 'active')
        return f'<ActivationLink {self.link_type} - {status}>'
