"""The text a public search matches, and what PostgreSQL needs to index it."""
from sqlalchemy import DDL, event

from ..extensions import db

# unaccent() is only STABLE (its dictionary could change), so an index cannot call it;
# the wrapper pins the dictionary, the documented way to index unaccented text.
SEARCH_FUNCTIONS = DDL("""
CREATE EXTENSION IF NOT EXISTS unaccent;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE OR REPLACE FUNCTION f_unaccent(text) RETURNS text
    LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT
    AS $$ SELECT public.unaccent('public.unaccent'::regdictionary, $1) $$;
""")

# Written once for the index and the query: PostgreSQL only uses an expression
# index for the very same expression. `{t}` qualifies the columns in a join.
SITE_TEXT = (
    "f_unaccent(lower({t}name || ' ' || coalesce({t}address_city, '') || ' '"
    " || coalesce({t}address_postcode, '') || ' ' || coalesce({t}address_label, '')))"
)
NAME_TEXT = 'f_unaccent(lower({t}name))'


def trigram_index(name: str, expression: str) -> db.Index:
    return db.Index(
        name, db.text(f'{expression.format(t="")} gin_trgm_ops'), postgresql_using='gin'
    )


event.listen(db.metadata, 'before_create', SEARCH_FUNCTIONS)
