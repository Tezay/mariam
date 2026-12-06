"""dish name search: unaccented trigram index on the catalogue

Revision ID: d5a9e3b7c2f1
Revises: c4e8a1f2d9b3
Create Date: 2026-12-05 11:00:00.000000

"""
from alembic import op

# revision identifiers, used by Alembic.
revision = 'd5a9e3b7c2f1'
down_revision = 'c4e8a1f2d9b3'
branch_labels = None
depends_on = None


def upgrade():
    op.execute(
        'CREATE INDEX ix_dish_catalog_search_text ON dish_catalog '
        'USING gin (f_unaccent(lower(name)) gin_trgm_ops)'
    )


def downgrade():
    op.execute('DROP INDEX ix_dish_catalog_search_text')
