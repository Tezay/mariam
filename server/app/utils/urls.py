"""Public URL helpers."""
import os
from datetime import date

DEFAULT_FRONTEND_URL = 'http://localhost:5173'


def frontend_base_url() -> str:
    """First origin of ``FRONTEND_URL``, which CORS lets carry several."""
    value = os.environ.get('FRONTEND_URL', DEFAULT_FRONTEND_URL)
    return value.split(',')[0].strip() or DEFAULT_FRONTEND_URL


def public_base_url() -> str:
    """Host of the public pages: ``PUBLIC_URL`` when they have their own."""
    return os.environ.get('PUBLIC_URL', '').strip().rstrip('/') or frontend_base_url()


def api_base_url() -> str:
    """``API_URL`` as the front end reads it: absolute, or a path on its own origin."""
    value = os.environ.get('API_URL', '').strip().rstrip('/') or '/v1'
    return value if '://' in value else f'{frontend_base_url()}{value}'


def activation_url(token: str) -> str:
    """The token follows a `#`, which a browser never sends: no access log can hold it."""
    return f'{frontend_base_url()}/activate#{token}'


def password_reset_url(token: str) -> str:
    return f'{frontend_base_url()}/reset-password#{token}'


def certification_logo_url(filename: str) -> str:
    return f'{public_base_url()}/certifications/{filename}'


def public_page_path(restaurant, day: date | None = None) -> str:
    """A site's public page, relative to the public host."""
    path = f'/{restaurant.organization.slug}/{restaurant.slug}'
    return f'{path}?date={day.isoformat()}' if day else path
