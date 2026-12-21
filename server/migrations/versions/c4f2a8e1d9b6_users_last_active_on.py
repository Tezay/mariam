"""the day an account was last active

Revision ID: c4f2a8e1d9b6
Revises: b3e9d1f7a2c4
Create Date: 2026-12-21 14:00:00.000000

Filled from what is known: the last sign-in and the sessions still open.
"""
import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision = 'c4f2a8e1d9b6'
down_revision = 'b3e9d1f7a2c4'
branch_labels = None
depends_on = None


def upgrade():
    op.add_column('users', sa.Column('last_active_on', sa.Date(), nullable=True))
    op.execute("""
        UPDATE users SET last_active_on = (
            SELECT max(day) FROM (
                SELECT (users.last_login AT TIME ZONE 'UTC' AT TIME ZONE 'Europe/Paris')::date AS day
                UNION ALL
                SELECT (last_used_at AT TIME ZONE 'Europe/Paris')::date
                FROM user_sessions WHERE user_sessions.user_id = users.id
            ) AS known
        )
    """)


def downgrade():
    op.drop_column('users', 'last_active_on')
