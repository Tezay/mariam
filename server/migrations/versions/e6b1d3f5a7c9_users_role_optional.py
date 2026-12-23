"""users.role becomes optional: accounts are created without it

Revision ID: e6b1d3f5a7c9
Revises: c4f2a8e1d9b6
Create Date: 2026-12-23 10:00:00.000000

Like `restaurant_id`, `organization_id`, `last_login` and `tokens_valid_after`, the column
outlives its place in the model: 0.24.0 selects them all, and a rollback must still run.
"""
import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision = 'e6b1d3f5a7c9'
down_revision = 'c4f2a8e1d9b6'
branch_labels = None
depends_on = None


def upgrade():
    op.alter_column('users', 'role', existing_type=sa.String(20), nullable=True)


def downgrade():
    op.execute("UPDATE users SET role = 'editor' WHERE role IS NULL")
    op.alter_column('users', 'role', existing_type=sa.String(20), nullable=False)
