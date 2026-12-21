import ipaddress
import os
import time

from flask_limiter import Limiter
from limits import RateLimitItem
from limits.storage import storage_from_string
from limits.strategies import FixedWindowRateLimiter

try:
    import redis as _redis_lib
    _REDIS_AVAILABLE = True
except ImportError:
    _REDIS_AVAILABLE = False

# The prefix holds a browser to Secure, Path=/ and no Domain: each organization's
# host keeps its own session.
SESSION_COOKIE = '__Host-Http-session'
# Readable by the page, which echoes it in X-CSRF-TOKEN; the server never reads it.
CSRF_COOKIE = '__Host-csrf'

_redis = None


def _get_redis():
    """Returns the Redis client, or None in local dev."""
    global _redis
    if _redis is None and _REDIS_AVAILABLE:
        url = os.environ.get('REDIS_URL', '')
        if url and not url.startswith('memory://'):
            _redis = _redis_lib.from_url(url, decode_responses=True)
    return _redis


def claim_token(key: str, ttl_seconds: int) -> bool:
    """Spends a single-use token; True for the one call that got there first.

    A single Redis command, where a lookup followed by a write would let two
    racing requests both pass. Fails closed, and lets every call through when
    Redis is not configured at all.
    """
    import logging
    r = _get_redis()
    if not r:
        return True
    try:
        return bool(r.set(f'mariam:claimed:{key}', '1', nx=True, ex=max(1, ttl_seconds)))
    except Exception:
        logging.getLogger(__name__).error(
            "Redis unavailable — refusing the single-use token as a precaution"
        )
        return False


def is_claimed(key: str) -> bool:
    """Whether a single-use token is spent; fails closed like `claim_token`."""
    import logging
    r = _get_redis()
    if not r:
        return False
    try:
        return r.exists(f'mariam:claimed:{key}') > 0
    except Exception:
        logging.getLogger(__name__).error(
            "Redis unavailable — refusing the single-use token as a precaution"
        )
        return True


# Private and loopback ranges only: is_private also takes in reserved and
# documentation ones.
_INTERNAL_NETWORKS = tuple(
    ipaddress.ip_network(network)
    for network in ('10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16', '127.0.0.0/8', 'fc00::/7', '::1/128')
)


def get_client_ip() -> str:
    """The visitor's address, and always a valid one.

    X-Real-IP, as the proxy and the frontend server set it, is believed only from
    a peer on an internal network: a client reaching the API directly is counted
    under its own address.
    """
    from flask import request
    peer = request.remote_addr or '127.0.0.1'
    try:
        if any(ipaddress.ip_address(peer) in network for network in _INTERNAL_NETWORKS):
            return str(ipaddress.ip_address(request.headers.get('X-Real-IP', '')))
    except ValueError:
        pass
    return peer


REDIS_URL = os.environ.get('REDIS_URL', 'memory://')

limiter = Limiter(
    key_func=get_client_ip,
    storage_uri=REDIS_URL,
    default_limits=["60 per minute"],
    headers_enabled=True,
    strategy="fixed-window",
)

def public_limit() -> str:
    """Rate limit shared by the anonymous pages.

    A campus reaches us through a single NAT address, so this budget covers a
    whole school at lunchtime rather than one visitor. Raise it for a very large
    site; lowering it below a few hundred starts refusing menus to students.
    """
    return os.environ.get('PUBLIC_RATE_LIMIT', '600 per minute')


# Its own counters rather than the limiter's: the tests swap them for
# in-memory ones without reaching into Flask-Limiter.
_budgets = FixedWindowRateLimiter(storage_from_string(REDIS_URL))


def spend(limit: RateLimitItem, *subject: str) -> bool:
    """Count one use against a limit the route decorators cannot express: keyed
    by account rather than by address, and decided inside the view.

    False once the limit is exhausted.
    """
    return _budgets.hit(limit, *subject)


def seconds_until_reset(limit: RateLimitItem, *subject: str) -> int | None:
    """None while the limit has uses left; else the wait, for `Retry-After`."""
    if _budgets.test(limit, *subject):
        return None
    reset_at, _ = _budgets.get_window_stats(limit, *subject)
    return max(1, int(reset_at - time.time()))
