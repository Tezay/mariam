"""public site search: unaccented trigram indexes, site formulas

Revision ID: c4e8a1f2d9b3
Revises: 1935388bcf76
Create Date: 2026-12-04 23:30:00.000000

"""
import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision = 'c4e8a1f2d9b3'
down_revision = '1935388bcf76'
branch_labels = None
depends_on = None

SITE_TEXT = (
    "f_unaccent(lower(name || ' ' || coalesce(address_city, '') || ' '"
    " || coalesce(address_postcode, '') || ' ' || coalesce(address_label, '')))"
)


def upgrade():
    op.execute('CREATE EXTENSION IF NOT EXISTS unaccent')
    op.execute('CREATE EXTENSION IF NOT EXISTS pg_trgm')
    op.execute(
        'CREATE OR REPLACE FUNCTION f_unaccent(text) RETURNS text '
        'LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT '
        "AS $$ SELECT public.unaccent('public.unaccent'::regdictionary, $1) $$"
    )
    op.execute(
        f'CREATE INDEX ix_restaurants_search_text ON restaurants USING gin ({SITE_TEXT} gin_trgm_ops)'
    )
    op.execute(
        'CREATE INDEX ix_organizations_search_text ON organizations '
        'USING gin (f_unaccent(lower(name)) gin_trgm_ops)'
    )
    op.add_column('restaurants', sa.Column('formulas', sa.JSON(), nullable=True))


def downgrade():
    op.drop_column('restaurants', 'formulas')
    op.execute('DROP INDEX ix_organizations_search_text')
    op.execute('DROP INDEX ix_restaurants_search_text')
    op.execute('DROP FUNCTION f_unaccent(text)')
    op.execute('DROP EXTENSION pg_trgm')
    op.execute('DROP EXTENSION unaccent')
