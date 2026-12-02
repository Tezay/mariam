"""account push devices, reminder hour, out-of-stock time

Revision ID: 1935388bcf76
Revises: b7d41e2a9c05
Create Date: 2026-12-02 00:48:24.150098

"""
import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision = '1935388bcf76'
down_revision = 'b7d41e2a9c05'
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        'account_push_subscriptions',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('user_id', sa.Integer(), nullable=False),
        sa.Column('endpoint', sa.Text(), nullable=False),
        sa.Column('endpoint_sha256', sa.String(length=43), nullable=False),
        sa.Column('p256dh', sa.Text(), nullable=False),
        sa.Column('auth', sa.Text(), nullable=False),
        sa.Column('device_name', sa.String(length=100), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('last_notified_at', sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('endpoint'),
        sa.UniqueConstraint('endpoint_sha256'),
    )
    op.create_index(
        'ix_account_push_subscriptions_user_id', 'account_push_subscriptions', ['user_id']
    )
    op.add_column(
        'menu_items', sa.Column('out_of_stock_at', sa.DateTime(timezone=True), nullable=True)
    )
    op.add_column(
        'restaurants',
        sa.Column('menu_reminder_hour', sa.Integer(), server_default='15', nullable=False),
    )
    op.add_column('users', sa.Column('alerts_seen', sa.JSON(), nullable=True))


def downgrade():
    op.drop_column('users', 'alerts_seen')
    op.drop_column('restaurants', 'menu_reminder_hour')
    op.drop_column('menu_items', 'out_of_stock_at')
    op.drop_index('ix_account_push_subscriptions_user_id', 'account_push_subscriptions')
    op.drop_table('account_push_subscriptions')
