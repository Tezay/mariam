import json
import logging
import smtplib
import sys

import pytest
import sentry_sdk
from sentry_sdk.transport import Transport
from sqlalchemy import text

from app import error_reporting
from app.extensions import db
from app.routes.auth import login, password_reset


@pytest.fixture
def reports(app, monkeypatch):
    sent = []

    class Kept(Transport):
        def capture_envelope(self, envelope):
            sent.extend(e for item in envelope.items if (e := item.get_event()))

    init = sentry_sdk.init
    monkeypatch.setattr(sentry_sdk, 'init', lambda **options: init(**options, transport=Kept))
    monkeypatch.setenv('SENTRY_DSN', 'https://key@errors.example.test/1')
    error_reporting.init_error_reporting()
    yield sent
    init(dsn='')


def _text(events) -> str:
    """The events without the lines of code they quote, this file's among them."""
    code = ('pre_context', 'context_line', 'post_context')
    return json.dumps(json.loads(
        json.dumps(events),
        object_hook=lambda entry: {k: v for k, v in entry.items() if k not in code},
    ))


def _crash(*_args, **_kwargs):
    raise RuntimeError('crash')


def test_a_crash_while_signing_in_reports_nothing_the_visitor_sent(client, reports, monkeypatch):
    monkeypatch.setattr(login, 'check_password_hash', _crash)
    client.set_cookie('theme', 'cookie-value')

    with pytest.raises(RuntimeError):
        client.post(
            '/v1/auth/login?near=query-value',
            json={'email': 'someone@example.org', 'password': 'typed-password'},
            headers={
                'Referer': 'https://app.example.org/activate/referer-token',
                'X-Real-IP': '203.0.113.7',
            },
        )

    [event] = reports
    assert event['transaction'] == '/v1/auth/login'
    for value in (
        'someone@example.org', 'typed-password', 'query-value', 'cookie-value', 'referer-token',
        '203.0.113.7',
    ):
        assert value not in _text(reports)


def test_the_token_of_a_link_stays_out(client, reports, monkeypatch):
    monkeypatch.setattr(password_reset, '_reset_link', _crash)

    with pytest.raises(RuntimeError):
        client.post('/v1/auth/check-reset', json={'token': 'link-token'})

    [event] = reports
    assert event['transaction'] == '/v1/auth/check-reset'
    assert 'link-token' not in _text(reports)


def test_an_error_a_job_logs_is_reported(reports):
    logging.getLogger('apscheduler.executors.default').error('Job raised an exception')

    [event] = reports
    assert event['logentry']['message'] == 'Job raised an exception'


def test_the_arguments_of_a_command_stay_out(reports, monkeypatch):
    monkeypatch.setattr(sys, 'argv', ['flask', 'user', 'show', 'someone@example.org'])
    logging.getLogger('app').error('Command failed')

    assert reports
    assert 'someone@example.org' not in _text(reports)


def test_the_text_of_an_error_loses_the_values_it_quotes(app, reports):
    address = 'someone@example.org'

    def insert_half_a_row():
        db.session.execute(
            text('INSERT INTO users (email, username) VALUES (:email, :name)'),
            {'email': address, 'name': 'Someone Named'},
        )

    def refuse_a_recipient():
        raise smtplib.SMTPRecipientsRefused({address: (550, b'unknown')})

    with app.app_context():
        for failure in (insert_half_a_row, refuse_a_recipient):
            try:
                failure()
            except Exception:
                logging.getLogger('app').exception('Email to %s failed', address)
        db.session.rollback()

    refused_row, refused_recipient = reports
    assert refused_row['exception']['values'][-1]['type'] == 'IntegrityError'
    assert 'violates not-null constraint' in _text(refused_row)
    assert refused_recipient['logentry']['message'] == 'Email to %s failed'
    for value in (address, 'Someone Named'):
        assert value not in _text(reports)
