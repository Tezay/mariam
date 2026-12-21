"""opaque server-side sessions

Revision ID: b3e9d1f7a2c4
Revises: a8d4c2e6f1b3
Create Date: 2026-12-21 10:00:00.000000

The upgrade also cuts off every JWT issued so far, so that a rollback to the
previous release cannot accept a token from before this one. That cutoff is data
and stays on downgrade: undoing it would revive sessions already ended.
"""
import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision = 'b3e9d1f7a2c4'
down_revision = 'a8d4c2e6f1b3'
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        'user_sessions',
        sa.Column('id', sa.Uuid(), nullable=False),
        sa.Column('user_id', sa.Integer(), nullable=False),
        sa.Column('token_hash', sa.LargeBinary(length=32), nullable=False),
        sa.Column('persistent', sa.Boolean(), nullable=False),
        sa.Column('method', sa.String(length=20), nullable=False),
        sa.Column('device_label', sa.String(length=100), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('last_used_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('expires_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('confirmed_until', sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('token_hash'),
    )
    op.create_index(
        'ix_user_sessions_user_id_last_used_at', 'user_sessions', ['user_id', 'last_used_at']
    )
    op.execute("UPDATE users SET tokens_valid_after = (now() AT TIME ZONE 'utc')")


def downgrade():
    op.drop_index('ix_user_sessions_user_id_last_used_at', table_name='user_sessions')
    op.drop_table('user_sessions')
