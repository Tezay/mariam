"""The process's Redis client. What to do when Redis is missing or down is the
caller's choice: caches and telemetry carry on, single-use tokens fail closed.
"""
import logging
import os
from functools import cache

import redis

logger = logging.getLogger(__name__)


# Kept by the cache, not by a module flag: a second thread would read None, "no
# Redis", while the first still connects, and let a spent token through.
@cache
def get_redis():
    """Return a shared Redis client, or None when Redis is not configured."""
    url = os.environ.get('REDIS_URL', '')
    if not url or url.startswith('memory://'):
        return None
    return redis.from_url(url, decode_responses=True)


def acquire_job_lock(key: str, ttl_seconds: int) -> bool:
    """Claim a scheduled job slot; True when this process owns it.

    Without Redis there is nothing to coordinate through, so the job runs: a
    deployment in that state is single-process by definition.
    """
    client = get_redis()
    if client is None:
        return True
    try:
        return bool(client.set(key, '1', nx=True, ex=ttl_seconds))
    except Exception:
        logger.warning('Redis unavailable for job lock %s — running anyway', key)
        return True
