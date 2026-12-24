"""deleting an account deletes its pending imports

Revision ID: f3b8d1a6c4e7
Revises: a7d3f9c1e5b2
Create Date: 2026-12-24 21:00:00.000000

"""
from alembic import op

# revision identifiers, used by Alembic.
revision = 'f3b8d1a6c4e7'
down_revision = 'a7d3f9c1e5b2'
branch_labels = None
depends_on = None


def upgrade():
    op.drop_constraint('import_session_user_id_fkey', 'import_session', type_='foreignkey')
    op.create_foreign_key(
        'import_session_user_id_fkey', 'import_session', 'users',
        ['user_id'], ['id'], ondelete='CASCADE',
    )


def downgrade():
    op.drop_constraint('import_session_user_id_fkey', 'import_session', type_='foreignkey')
    op.create_foreign_key(
        'import_session_user_id_fkey', 'import_session', 'users', ['user_id'], ['id'],
    )
