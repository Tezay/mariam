"""A site's settings: one address with its public page, written by its admins."""
import re
from pathlib import Path
from xml.etree import ElementTree

import pytest

from app.data.site_profile import FORMULAS, LINK_KINDS, PAYMENT_METHODS, SERVICES
from app.extensions import db
from app.models import MenuCategory, Restaurant
from app.models.taxonomy import DietaryTag, DietaryTagCategory
from app.services.menu_window import REMINDER_HOURS
from conftest import auth_headers, get_token, make_category, make_restaurant, make_user, site_path

CATEGORY_COLORS = Path(__file__).resolve().parents[2] / 'client/src/lib/category-colors.ts'
SITE_PROFILE = Path(__file__).resolve().parents[2] / 'client/src/lib/site-profile.ts'
HOURS_TAB = SITE_PROFILE.parents[1] / 'pages/admin/settings/HorairesTab.tsx'
LINK_LOGOS = Path(__file__).resolve().parents[2] / 'client/public/links'
SVG = '{http://www.w3.org/2000/svg}'
LOGO_ELEMENTS = {'svg', 'g', 'path', 'circle', 'ellipse', 'rect', 'polygon', 'polyline', 'line'}
LOGO_ATTRIBUTES = {
    'viewBox', 'd', 'fill-rule', 'clip-rule', 'transform', 'points',
    'x', 'y', 'width', 'height', 'cx', 'cy', 'r', 'rx', 'ry', 'x1', 'y1', 'x2', 'y2',
}


def _site(app, client, role='admin'):
    rid = make_restaurant(app)
    make_user(app, email=f'{role}@mariam.app', role=role, restaurant_id=rid)
    return rid, site_path(rid), auth_headers(get_token(client, email=f'{role}@mariam.app'))


class TestRead:
    def test_the_vote_categories_are_for_the_sites_editors(self, app, client):
        _, path, headers = _site(app, client)

        assert 'vote_category_ids' in client.get(path, headers=headers).get_json()
        assert 'vote_category_ids' not in client.get(path).get_json()


class TestPatch:
    def test_an_admin_changes_the_details(self, app, client):
        _, path, headers = _site(app, client)

        body = {'name': 'RU Nord', 'service_capacity': 120, 'quality_commitments': 'Bio local.'}
        res = client.patch(path, json=body, headers=headers)

        assert res.get_json()['name'] == 'RU Nord'
        public = client.get(path).get_json()
        assert public['service_capacity'] == 120
        assert public['quality_commitments'] == 'Bio local.'

    def test_only_an_admin_changes_them(self, app, client):
        _, path, headers = _site(app, client, role='editor')

        res = client.patch(path, json={'name': 'Test'}, headers=headers)

        assert res.status_code == 403
        assert res.get_json()['code'] == 'admin_required'

    @pytest.mark.parametrize('body', [
        {'service_days': [7]},
        {'service_hours': {'0': {'open': '25:00', 'close': '14:00'}}},
        {'service_hours': {'0': {'open': '14:00', 'close': '11:30'}}},
        {'service_hours': {'7': {'open': '11:30', 'close': '14:00'}}},
        {'payment_methods': ['cheque']},
        {'email': 'pas-une-adresse'},
        {'service_capacity': 0},
        {'service_capacity': 10_001},
        {'quality_commitments': 'x' * 601},
    ])
    def test_a_value_out_of_its_rule_is_refused(self, app, client, body):
        _, path, headers = _site(app, client)

        assert client.patch(path, json=body, headers=headers).status_code == 422

    def test_hours_replace_the_previous_ones(self, app, client):
        _, path, headers = _site(app, client)
        both = {'0': {'open': '11:30', 'close': '14:00'}, '1': {'open': '11:00', 'close': '13:30'}}
        client.patch(path, json={'service_hours': both}, headers=headers)

        res = client.patch(path, json={'service_hours': {'1': both['1']}}, headers=headers)

        assert res.get_json()['service_hours'] == {'1': both['1']}

    def test_a_vote_category_comes_from_the_site(self, app, client):
        rid, path, headers = _site(app, client)
        own = make_category(app, rid)
        foreign = make_category(app, make_restaurant(app, name='RU B', code='RU_B'))

        refused = client.patch(path, json={'vote_category_ids': [own, foreign]}, headers=headers)
        kept = client.patch(path, json={'vote_category_ids': [own]}, headers=headers)

        assert refused.get_json()['errors'][0]['pointer'] == '/vote_category_ids/1'
        assert kept.get_json()['vote_category_ids'] == [own]

    def test_labels_name_known_tags(self, app, client):
        rid, path, headers = _site(app, client)
        db.session.add(DietaryTagCategory(id='regime', name='Régime'))
        db.session.add(DietaryTag(id='vegetarian', label='Végétarien', icon='leaf',
                                  color='#22c55e', category_id='regime'))
        db.session.commit()

        refused = client.patch(path, json={'tag_ids': ['vegetarian', 'unknown']}, headers=headers)
        kept = client.patch(path, json={'tag_ids': ['vegetarian']}, headers=headers)

        assert refused.get_json()['code'] == 'tag_invalid'
        assert [tag['id'] for tag in kept.get_json()['dietary_tags']] == ['vegetarian']
        assert db.session.get(Restaurant, rid).tags_customized is True


WEBSITE = {'kind': 'website', 'url': 'https://www.crous-demo.fr', 'label': 'Site du Crous'}
IZLY = {'kind': 'izly', 'url': 'https://mon-espace.izly.fr'}


class TestPublicPage:
    def test_the_texts_are_kept_as_typed_and_read_by_anyone(self, app, client):
        _, path, headers = _site(app, client)

        client.patch(path, headers=headers, json={
            'tagline': '  Cuisine   préparée sur place ',
            'description': 'Ouvert à tous.\r\n\r\n\r\n\r\nUne salle   lumineuse.  ',
            'access_info': 'Métro 8.',
            'address_city': 'Créteil',
            'address_postcode': '94000',
        })

        site = client.get(path).get_json()
        assert site['tagline'] == 'Cuisine préparée sur place'
        assert site['description'] == 'Ouvert à tous.\n\nUne salle lumineuse.'
        assert (site['access_info'], site['address_city'], site['address_postcode']) == (
            'Métro 8.', 'Créteil', '94000',
        )

    def test_an_empty_text_clears_it(self, app, client):
        rid, path, headers = _site(app, client)
        client.patch(path, json={'tagline': 'Une accroche'}, headers=headers)

        client.patch(path, json={'tagline': '   '}, headers=headers)

        assert db.session.get(Restaurant, rid).tagline is None

    @pytest.mark.parametrize('body, pointer', [
        ({'tagline': 'x' * 161}, '/tagline'),
        ({'description': 'x' * 801}, '/description'),
        ({'access_info': 'Métro\x07 8'}, '/access_info'),
        ({'address_postcode': '9400'}, '/address_postcode'),
        ({'services': ['spa']}, '/services/0'),
        ({'formulas': ['canteen']}, '/formulas/0'),
        ({'menu_days_ahead': 29}, '/menu_days_ahead'),
        ({'menu_days_back': 91}, '/menu_days_back'),
        ({'menu_days_back': -1}, '/menu_days_back'),
        ({'menu_reminder_hour': 11}, '/menu_reminder_hour'),
        ({'menu_reminder_hour': 21}, '/menu_reminder_hour'),
        ({'links': [{**WEBSITE, 'url': 'http://www.crous-demo.fr'}]}, '/links/0/url'),
        ({'links': [{**WEBSITE, 'url': 'https://admin:secret@www.crous-demo.fr'}]}, '/links/0/url'),
        ({'links': [{**WEBSITE, 'label': None}]}, '/links/0/label'),
        ({'links': [{**IZLY, 'label': 'Izly'}]}, '/links/0/label'),
        ({'links': [{'kind': 'instagram', 'url': 'https://evil.example/instagram.com'}]},
         '/links/0/url'),
        ({'links': [{'kind': 'instagram', 'url': 'https://instagram.com.evil.example'}]},
         '/links/0/url'),
        ({'links': [{'kind': 'blog', 'url': 'https://blog.example'}]}, '/links/0/kind'),
        ({'links': [IZLY, IZLY]}, '/links'),
        ({'links': [WEBSITE] * 7}, '/links'),
    ])
    def test_a_value_out_of_its_rule_is_refused_with_a_pointer(
        self, app, client, body, pointer
    ):
        rid, path, headers = _site(app, client)

        res = client.patch(path, json=body, headers=headers)

        assert res.status_code == 422
        assert [issue['pointer'] for issue in res.get_json()['errors']] == [pointer]
        site = db.session.get(Restaurant, rid)
        assert (site.tagline, site.links, site.menu_days_ahead) == (None, None, 7)

    def test_services_and_formulas_follow_the_list_order_once(self, app, client):
        _, path, headers = _site(app, client)

        res = client.patch(path, json={
            'services': ['takeaway', 'wifi', 'wifi'],
            'formulas': ['quick_service', 'cafeteria', 'cafeteria'],
        }, headers=headers)

        assert res.get_json()['services'] == ['wifi', 'takeaway']
        assert res.get_json()['formulas'] == ['cafeteria', 'quick_service']

    def test_links_keep_their_order_and_a_label_for_a_website_only(self, app, client):
        _, path, headers = _site(app, client)
        youtube = {'kind': 'youtube', 'url': 'https://youtu.be/abc'}

        client.patch(path, json={'links': [IZLY, WEBSITE, youtube]}, headers=headers)

        assert client.get(path).get_json()['links'] == [
            {**IZLY, 'label': None}, WEBSITE, {**youtube, 'label': None},
        ]

    def test_the_window_settings_and_photo_ids_are_for_the_sites_editors(self, app, client):
        _, path, headers = _site(app, client)

        client.patch(
            path, json={'menu_days_ahead': 14, 'menu_days_back': 0, 'menu_reminder_hour': 18},
            headers=headers,
        )

        member = client.get(path, headers=headers).get_json()
        assert (member['menu_days_ahead'], member['menu_days_back']) == (14, 0)
        assert member['menu_reminder_hour'] == 18
        assert 'menu_days_ahead' not in client.get(path).get_json()
        assert 'menu_reminder_hour' not in client.get(path).get_json()


class TestSiteName:
    def _rename(self, app, client, name):
        rid, path, headers = _site(app, client)
        res = client.patch(path, json={'name': name}, headers=headers)
        return res, db.session.get(Restaurant, rid).name

    @pytest.mark.parametrize('name', [
        "Resto U' Créteil", 'RU n°2 – bât. B', 'R.U. Nord', 'Crous & Go (Saclay)', 'x' * 50,
    ])
    def test_an_ordinary_name_is_kept(self, app, client, name):
        res, stored = self._rename(app, client, name)

        assert res.status_code == 200
        assert stored == name

    def test_stray_whitespace_is_collapsed(self, app, client):
        res, stored = self._rename(app, client, '  RU \n  Nord ')

        assert res.status_code == 200
        assert stored == 'RU Nord'

    @pytest.mark.parametrize('name', [
        '', '   ', 'x' * 51, 'RU https://exemple.com', 'exemple.com', 'www.exemple.com',
        'contact@exemple', 'RU Nord/Sud', 'RU Nord\\Sud', 'RU : Nord', 'St.Denis', 'RU\x00Nord',
    ])
    def test_a_name_empty_too_long_or_carrying_an_address_is_refused(self, app, client, name):
        res, stored = self._rename(app, client, name)

        assert res.status_code == 422
        assert stored == 'RU Test'


class TestCalendarSettings:
    def test_a_member_reads_them_and_an_admin_changes_them(self, app, client):
        rid, path, headers = _site(app, client)
        make_user(app, email='editor@mariam.app', role='editor', restaurant_id=rid)
        editor = auth_headers(get_token(client, email='editor@mariam.app'))

        assert client.get(f'{path}/calendar-settings', headers=editor).get_json() == {
            'show_public_holidays': True, 'show_school_vacations': False, 'school_vacation_zone': None,
        }
        changed = client.patch(
            f'{path}/calendar-settings',
            json={'show_school_vacations': True, 'school_vacation_zone': 'C'},
            headers=headers,
        )
        assert changed.get_json()['school_vacation_zone'] == 'C'
        assert client.patch(
            f'{path}/calendar-settings', json={'school_vacation_zone': 'D'}, headers=headers
        ).status_code == 422
        assert client.patch(
            f'{path}/calendar-settings', json={'show_public_holidays': False}, headers=editor
        ).status_code == 403


def _client_ids(name: str) -> tuple[str, ...]:
    source = SITE_PROFILE.read_text()
    block = source[source.index(f'export const {name}'):]
    return tuple(re.findall(r"\{ id: '(\w+)'", block[:block.index('];')]))


@pytest.mark.skipif(not SITE_PROFILE.exists(), reason='the client sources are not mounted here')
@pytest.mark.parametrize('name, server', [
    ('PAYMENT_OPTIONS', PAYMENT_METHODS), ('SERVICES', SERVICES), ('FORMULAS', FORMULAS),
])
def test_the_client_offers_the_same_choices(name, server):
    assert _client_ids(name) == server


@pytest.mark.skipif(not HOURS_TAB.exists(), reason='the client sources are not mounted here')
def test_the_client_offers_the_same_reminder_hours():
    length, start = re.search(
        r'REMINDER_HOURS = Array\.from\(\{ length: (\d+) \}, \(_, index\) => index \+ (\d+)\)',
        HOURS_TAB.read_text(),
    ).groups()

    assert range(int(start), int(start) + int(length)) == REMINDER_HOURS


@pytest.mark.skipif(not SITE_PROFILE.exists(), reason='the client sources are not mounted here')
def test_the_client_offers_every_link_kind():
    source = SITE_PROFILE.read_text()
    kinds = dict(re.findall(r"\{ id: '(\w+)', label: '[^']+', hosts: (null|\[[^\]]*\])", source))

    assert kinds == {
        kind: 'null' if hosts is None else str(list(hosts)) for kind, hosts in LINK_KINDS.items()
    }


@pytest.mark.skipif(not SITE_PROFILE.exists(), reason='the client sources are not mounted here')
@pytest.mark.parametrize('kind', [kind for kind, hosts in LINK_KINDS.items() if hosts])
def test_each_link_kind_has_a_square_logo_that_only_draws(kind):
    # Served from the site's own origin: anything but shapes could run there when opened.
    logo = ElementTree.parse(LINK_LOGOS / f'{kind}.svg').getroot()
    *_, width, height = logo.get('viewBox', '0 0 0 1').split()

    assert logo.tag == f'{SVG}svg'
    assert float(width) == float(height) and not {'width', 'height'} & set(logo.attrib)
    for element in logo.iter():
        assert element.tag.removeprefix(SVG) in LOGO_ELEMENTS
        assert set(element.attrib) <= LOGO_ATTRIBUTES


@pytest.mark.skipif(not CATEGORY_COLORS.exists(), reason='the client sources are not mounted here')
def test_the_client_draws_every_category_colour():
    source = CATEGORY_COLORS.read_text()
    drawn = re.findall(r'^  (\w+): \{', source.split('COLOR_KEY_MAP')[1], re.M)

    assert tuple(drawn) == MenuCategory.COLOR_KEYS
