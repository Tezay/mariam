"""daily count of a site's TV screens

Revision ID: a8d4c2e6f1b3
Revises: f7c3a9d5b2e8
Create Date: 2026-12-09 12:00:00.000000

"""
import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision = 'a8d4c2e6f1b3'
down_revision = 'f7c3a9d5b2e8'
branch_labels = None
depends_on = None


def upgrade():
    op.add_column(
        'visitor_daily_uniques',
        sa.Column('screens', sa.Integer(), server_default='0', nullable=False),
    )


def downgrade():
    op.drop_column('visitor_daily_uniques', 'screens')
