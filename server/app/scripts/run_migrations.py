import os
import sys
import time

from alembic.script import ScriptDirectory
from alembic.util import CommandError
from flask import current_app
from flask_migrate import upgrade
from sqlalchemy import create_engine, text

from app import create_app

LOCK_ID = 93458231
LOCK_TIMEOUT_SECONDS = 60
LOCK_RETRY_SECONDS = 2


def acquire_lock(conn) -> None:
    start = time.time()
    while True:
        acquired = conn.execute(
            text("SELECT pg_try_advisory_lock(:id)"),
            {"id": LOCK_ID},
        ).scalar()
        if acquired:
            print("Migration lock acquired")
            return
        if time.time() - start > LOCK_TIMEOUT_SECONDS:
            print(
                f"Could not acquire migration lock after {LOCK_TIMEOUT_SECONDS}s", file=sys.stderr
            )
            sys.exit(1)
        time.sleep(LOCK_RETRY_SECONDS)


def release_lock(conn) -> None:
    conn.execute(text("SELECT pg_advisory_unlock(:id)"), {"id": LOCK_ID})
    print("Migration lock released")


def alembic_table_exists(conn) -> bool:
    return conn.execute(text("SELECT to_regclass('public.alembic_version')")).scalar() is not None


def alembic_revision(conn) -> str | None:
    if not alembic_table_exists(conn):
        return None
    return conn.execute(text("SELECT version_num FROM alembic_version LIMIT 1")).scalar()


def user_table_count(conn) -> int:
    return int(
        conn.execute(
            text(
                """
                SELECT COUNT(*)
                FROM information_schema.tables
                WHERE table_schema = 'public'
                  AND table_type = 'BASE TABLE'
                  AND table_name != 'alembic_version'
                """
            )
        ).scalar()
    )


def ships_revision(revision: str) -> bool:
    scripts = ScriptDirectory.from_config(current_app.extensions["migrate"].migrate.get_config())
    try:
        scripts.get_revision(revision)
    except CommandError:
        return False
    return True


def migrate(conn) -> None:
    revision = alembic_revision(conn)
    if revision is None and user_table_count(conn) > 0:
        print("Database has tables but no Alembic revision: not migrating it.", file=sys.stderr)
        sys.exit(1)
    # A rollback: each migration keeps the schema readable by the release before it.
    if revision is not None and not ships_revision(revision):
        print(
            f"Database is at {revision}, from a newer release: starting without migrating.",
            file=sys.stderr,
        )
        return
    upgrade()


def main() -> None:
    db_url = os.environ.get("DATABASE_URL")
    if not db_url:
        print("DATABASE_URL is not set", file=sys.stderr)
        sys.exit(1)

    engine = create_engine(db_url, pool_pre_ping=True)

    with engine.connect() as conn:
        conn = conn.execution_options(isolation_level="AUTOCOMMIT")
        acquire_lock(conn)

        try:
            app = create_app()
            with app.app_context():
                migrate(conn)
        finally:
            release_lock(conn)


if __name__ == "__main__":
    main()
