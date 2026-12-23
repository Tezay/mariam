"""The printed poster that brings students to a site's public page."""
import io
import re
from pathlib import Path

import pytest

from app.extensions import db
from app.models import Restaurant
from conftest import auth_headers, get_token, make_restaurant, make_user, own_site


def _poster(client, layout, vote_enabled=True):
    token = get_token(client)
    rid, path = own_site(client, token)
    db.session.get(Restaurant, rid).vote_enabled = vote_enabled
    db.session.commit()
    return client.get(f'{path}/vote-poster?layout={layout}', headers=auth_headers(token))


@pytest.mark.parametrize('layout, name', [('a4', 'affiche'), ('tent', 'chevalet')])
def test_each_layout_downloads_as_a_pdf(app, client, layout, name):
    make_restaurant(app)
    make_user(app)

    res = _poster(client, layout)

    assert res.status_code == 200
    assert res.data.startswith(b'%PDF')
    assert f'filename={name}-ru-test.pdf' in res.headers['Content-Disposition']


def test_a_site_without_the_vote_has_no_poster(app, client):
    make_restaurant(app)
    make_user(app)

    res = _poster(client, 'a4', vote_enabled=False)

    assert (res.status_code, res.get_json()['code']) == (409, 'voting_disabled')


def test_the_link_opens_the_page_on_the_public_host(app, monkeypatch):
    from app.services.vote_poster import poster_link

    site = db.session.get(Restaurant, make_restaurant(app))
    monkeypatch.setenv('PUBLIC_URL', 'https://menus.example/')

    assert poster_link(site) == (
        f'https://menus.example/{site.organization.slug}/{site.slug}'
        '?utm_source=poster&utm_medium=qr'
    )


def test_a_site_logo_is_printed_in_its_name_pill(app, monkeypatch):
    from PIL import Image

    from app.services import vote_poster

    site = db.session.get(Restaurant, make_restaurant(app))
    site.logo_storage_key = 'logos/ru.png'
    image = io.BytesIO()
    Image.new('RGB', (64, 64), '#093EAA').save(image, 'PNG')
    monkeypatch.setattr(vote_poster.storage, 'read_file', lambda key: image.getvalue())

    assert b'/Subtype /Image' in vote_poster.render(site, 'a4')


ASSETS = Path(__file__).resolve().parents[1] / 'app/data/poster'
CLIENT = Path(__file__).resolve().parents[2] / 'client'


@pytest.mark.skipif(not CLIENT.exists(), reason='the client sources are not mounted here')
def test_the_logo_matches_the_client_one():
    logo = re.search(r'<path d="([^"]+)"', (CLIENT / 'src/components/Logo.tsx').read_text())
    assert logo and logo.group(1) in (ASSETS / 'mariam-logo.svg').read_text()
