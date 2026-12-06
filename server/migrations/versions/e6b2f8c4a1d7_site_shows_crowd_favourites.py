"""a site may show its students' crowd favourites

Revision ID: e6b2f8c4a1d7
Revises: d5a9e3b7c2f1
Create Date: 2026-12-06 10:00:00.000000

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'e6b2f8c4a1d7'
down_revision = 'd5a9e3b7c2f1'
branch_labels = None
depends_on = None


def upgrade():
    with op.batch_alter_table('restaurants', schema=None) as batch_op:
        batch_op.add_column(
            sa.Column('show_crowd_favourites', sa.Boolean(), server_default='false', nullable=False)
        )


def downgrade():
    with op.batch_alter_table('restaurants', schema=None) as batch_op:
        batch_op.drop_column('show_crowd_favourites')
