import json
import logging
from collections.abc import Callable
from datetime import UTC, date, datetime, timedelta

import requests

from ..utils.time import PARIS_TZ
from .redis_client import get_redis

logger = logging.getLogger(__name__)

CACHE_TTL_SECONDS = 86400
FAILURE_TTL_SECONDS = 600
SCHOOL_ZONES = ('A', 'B', 'C')


def _cached(key: str, fetch: Callable[[], list[dict]]) -> list[dict] | None:
    """What `fetch` returns, kept a day; None when its API is unreachable.

    The failure is kept too: the alerts read these on each request, and would
    otherwise hold a worker for the whole timeout every time.
    """
    client = get_redis()
    if client:
        try:
            cached = client.get(key)
            if cached:
                return json.loads(cached)
        except Exception:
            logger.warning('Redis unavailable, cannot read %s', key)

    try:
        result = fetch()
    except Exception:
        logger.warning('Holidays API unreachable for %s', key)
        result = None

    if client:
        try:
            ttl = CACHE_TTL_SECONDS if result else FAILURE_TTL_SECONDS
            client.set(key, json.dumps(result), ex=ttl)
        except Exception:
            logger.warning('Redis unavailable, cannot write %s', key)
    return result


def get_jours_feries(year: int) -> list[dict] | None:
    """Sorted by date; None when the API is unreachable and nothing is cached."""
    def fetch() -> list[dict]:
        resp = requests.get(
            f'https://calendrier.api.gouv.fr/jours-feries/metropole/{year}.json',
            timeout=5,
        )
        resp.raise_for_status()
        # {"2026-01-01": "Jour de l'An", ...}
        return [{'date': d, 'description': desc} for d, desc in sorted(resp.json().items())]

    return _cached(f'jours_feries:{year}', fetch)


def _paris_date(value: str) -> date:
    moment = datetime.fromisoformat(value)
    if moment.tzinfo is None:
        moment = moment.replace(tzinfo=UTC)
    return moment.astimezone(PARIS_TZ).date()


def get_school_holidays(year: int, zone: str) -> list[dict] | None:
    """The school holidays of a zone over the two school years touching `year`,
    sorted by start; None when the API is unreachable and nothing is cached.
    """
    def fetch() -> list[dict]:
        params: dict[str, str | int] = {
            'where': (
                f'(zones="Zone {zone}" AND annee_scolaire="{year - 1}-{year}") OR '
                f'(zones="Zone {zone}" AND annee_scolaire="{year}-{year + 1}")'
            ),
            'limit': 100,
            'order_by': 'start_date',
        }
        resp = requests.get(
            'https://data.education.gouv.fr/api/explore/v2.1/catalog/datasets/'
            'fr-en-calendrier-scolaire/records',
            params=params,
            timeout=8,
        )
        resp.raise_for_status()
        return _school_holidays(resp.json().get('results', []))

    return _cached(f'school_holidays:{year}:{zone}', fetch)


def _school_holidays(records: list[dict]) -> list[dict]:
    # One record per académie: the same holidays come back several times.
    unique: dict[tuple[str, str, str], dict] = {}
    for record in records:
        if not record.get('start_date') or not record.get('end_date'):
            continue
        if record.get('population') == 'Enseignants':
            continue
        start, resumption = _paris_date(record['start_date']), _paris_date(record['end_date'])
        holiday = {
            'start_date': start.isoformat(),
            # The API ends on the day classes resume, and a single day off on itself.
            'end_date': max(start, resumption - timedelta(days=1)).isoformat(),
            'description': record.get('description', ''),
        }
        unique[(holiday['description'], holiday['start_date'], holiday['end_date'])] = holiday
    return sorted(unique.values(), key=lambda holiday: holiday['start_date'])
