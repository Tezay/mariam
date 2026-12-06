"""new sites show their crowd favourites; existing ones keep their choice

Revision ID: f7c3a9d5b2e8
Revises: e6b2f8c4a1d7
Create Date: 2026-12-06 12:00:00.000000

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'f7c3a9d5b2e8'
down_revision = 'e6b2f8c4a1d7'
branch_labels = None
depends_on = None


def upgrade():
    with op.batch_alter_table('restaurants', schema=None) as batch_op:
        batch_op.alter_column(
            'show_crowd_favourites', existing_type=sa.Boolean(), server_default='true'
        )


def downgrade():
    with op.batch_alter_table('restaurants', schema=None) as batch_op:
        batch_op.alter_column(
            'show_crowd_favourites', existing_type=sa.Boolean(), server_default='false'
        )
