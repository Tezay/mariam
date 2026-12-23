import logging
import os
import re

import sentry_sdk
from sentry_sdk.integrations.argv import ArgvIntegration
from sentry_sdk.integrations.flask import FlaskIntegration
from sentry_sdk.integrations.logging import LoggingIntegration

_EMAIL = re.compile(r'[^\s@<>"\'(]+@[^\s@<>"\')]+')


def init_error_reporting() -> None:
    dsn = os.environ.get('SENTRY_DSN')
    if not dsn:
        return
    sentry_sdk.init(
        dsn=dsn,
        environment=os.environ.get('SENTRY_ENVIRONMENT', 'production'),
        release=os.environ.get('APP_VERSION'),
        # A job that fails in the scheduler is only known by the error it logs.
        integrations=[
            FlaskIntegration(),
            LoggingIntegration(level=None, event_level=logging.ERROR),
        ],
        # The commands take an email address, and a password for the demo.
        disabled_integrations=[ArgvIntegration],
        # Every category left out is collected. Variables hold request bodies, passwords
        # included, under names the scrubber does not know.
        data_collection={
            'user_info': False,
            'cookies': {'mode': 'off'},
            'http_headers': {'request': {'mode': 'allowlist', 'terms': ['user-agent']}},
            'http_bodies': [],
            'url_query_params': {'mode': 'off'},
            'database_query_data': False,
            'queues': False,
            'stack_frame_variables': False,
        },
        before_send=_drop_personal_data,
        # They quote every logged line, addresses included, and the URL of outgoing calls.
        max_breadcrumbs=0,
        # Otherwise every outgoing call carries the release and the key of the DSN.
        trace_propagation_targets=[],
    )


def _drop_personal_data(event, _hint):
    """What the settings above let through: the address of a link, and the text of errors."""
    if '<token>' in event.get('transaction', ''):
        event.get('request', {}).pop('url', None)
    # A database error lists the values of the query, and the row, below its first line.
    for error in event.get('exception', {}).get('values', []):
        error['value'] = _EMAIL.sub('[email]', (error.get('value') or '').split('\n', 1)[0])
    if 'logentry' in event:
        event['logentry'] = {'message': event['logentry']['message']}
    return event
