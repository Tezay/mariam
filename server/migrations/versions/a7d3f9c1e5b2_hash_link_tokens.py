"""activation_links.token holds the hash of a link's token, no longer the token

Revision ID: a7d3f9c1e5b2
Revises: e6b1d3f5a7c9
Create Date: 2026-12-23 21:00:00.000000

The links already sent keep working. A hash cannot be undone: 0.24.0, which looks for the
token itself, finds none of the pending links after a rollback, and they are sent again.
"""
from alembic import op

# revision identifiers, used by Alembic.
revision = 'a7d3f9c1e5b2'
down_revision = 'e6b1d3f5a7c9'
branch_labels = None
depends_on = None


def upgrade():
    op.execute("UPDATE activation_links SET token = encode(sha256(convert_to(token, 'UTF8')), 'hex')")


def downgrade():
    # The hashes stay: hashed again by the next upgrade, their links are lost either way.
    pass
