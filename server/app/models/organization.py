from ..extensions import db
from ..utils.time import utc_now_naive
from .search import NAME_TEXT, trigram_index

# Names the service keeps for its own hosts and pages.
RESERVED_ORG_SLUGS = frozenset({
    'www', 'app', 'api', 'admin', 'demo', 'staging', 'mail', 'blog',
    'status', 'docs', 'cdn', 'assets', 'static', 'help', 'support',
})


class Organization(db.Model):
    __tablename__ = 'organizations'
    __table_args__ = (trigram_index('ix_organizations_search_text', NAME_TEXT),)

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(150), nullable=False)
    slug = db.Column(db.String(63), unique=True, nullable=False, index=True)
    is_active = db.Column(db.Boolean, default=True, nullable=False, server_default='true')
    created_at = db.Column(db.DateTime, default=utc_now_naive)

    restaurants = db.relationship(
        'Restaurant',
        backref='organization',
        lazy='dynamic',
        foreign_keys='Restaurant.organization_id',
    )

    def __repr__(self):
        return f'<Organization {self.slug}: {self.name}>'
