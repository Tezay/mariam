"""The migrations the backend applies at start, by the state it finds the database in."""
import psycopg2
import pytest

from app.scripts import run_migrations
from conftest import _TEST_DB_HOST, _TEST_DB_NAME, _TEST_DB_URL

SCRATCH = f'{_TEST_DB_NAME}_start'
INITIAL_REVISION = 'd8b132cab14e'


def _execute(sql, dbname):
    conn = psycopg2.connect(
        host=_TEST_DB_HOST, user='mariam', password='mariam_secret', dbname=dbname
    )
    conn.autocommit = True
    with conn.cursor() as cur:
        cur.execute(sql)
        rows = cur.fetchall() if cur.description else None
    conn.close()
    return rows


@pytest.fixture()
def scratch(app, monkeypatch):
    _execute(f'DROP DATABASE IF EXISTS "{SCRATCH}" WITH (FORCE)', _TEST_DB_NAME)
    _execute(f'CREATE DATABASE "{SCRATCH}"', _TEST_DB_NAME)
    monkeypatch.setenv('DATABASE_URL', _TEST_DB_URL.replace(_TEST_DB_NAME, SCRATCH))
    yield lambda sql: _execute(sql, SCRATCH)
    _execute(f'DROP DATABASE "{SCRATCH}" WITH (FORCE)', _TEST_DB_NAME)


@pytest.fixture()
def upgrades(monkeypatch):
    calls = []
    monkeypatch.setattr(run_migrations, 'upgrade', lambda: calls.append(True))
    return calls


def _at_revision(scratch, revision):
    scratch('CREATE TABLE alembic_version (version_num varchar(32) NOT NULL)')
    scratch(f"INSERT INTO alembic_version VALUES ('{revision}')")


def test_an_empty_database_is_migrated(scratch, upgrades):
    run_migrations.main()

    assert upgrades == [True]


def test_a_database_behind_is_migrated(scratch, upgrades):
    _at_revision(scratch, INITIAL_REVISION)

    run_migrations.main()

    assert upgrades == [True]


def test_a_release_rolled_back_starts_on_the_newer_schema(scratch, upgrades, capsys):
    _at_revision(scratch, 'from_the_next')

    run_migrations.main()

    assert upgrades == []
    assert 'from_the_next, from a newer release' in capsys.readouterr().err


def test_tables_without_a_history_stop_the_start(scratch, upgrades):
    scratch('CREATE TABLE users (id integer)')

    with pytest.raises(SystemExit):
        run_migrations.main()

    assert upgrades == []
