"""GET /v1/sites: the public search across every active site."""
from datetime import datetime, timedelta

import pytest

from app.extensions import db
from app.models import (
    DishCatalog,
    Event,
    ExceptionalClosure,
    Menu,
    MenuCategory,
    MenuItem,
    Organization,
    PageViewRollup,
    Restaurant,
    RestaurantServiceHours,
    ServiceLiveStatus,
)
from app.utils.time import paris_now

# A Tuesday in Paris.
NOW = datetime(2026, 12, 8, 12, 0)


@pytest.fixture(autouse=True)
def at_noon(monkeypatch):
    monkeypatch.setattr('app.routes.site_search.paris_now', lambda: NOW)
    monkeypatch.setattr('app.routes.orgs.paris_now', lambda: NOW)
    monkeypatch.setattr('app.routes.servings.paris_now', lambda: NOW)


def _org(name='Crous Démo', slug='crous-demo', is_active=True):
    org = Organization(name=name, slug=slug, is_active=is_active)
    db.session.add(org)
    db.session.commit()
    return org


def _site(org, name, slug, **fields):
    site = Restaurant(
        name=name, code=fields.pop('code', slug.upper()), slug=slug, organization_id=org.id,
        is_active=fields.pop('is_active', True), **fields,
    )
    db.session.add(site)
    db.session.flush()
    for day in range(5):
        db.session.add(RestaurantServiceHours(
            restaurant_id=site.id, day_of_week=day, open_time='11:30', close_time='14:00'
        ))
    db.session.commit()
    return site


def _search(client, **params):
    res = client.get('/v1/sites', query_string=params)
    assert res.status_code == 200, res.get_json()
    return res.get_json()


def _slugs(body):
    return [item['slug'] for item in body['items']]


class TestText:
    def test_accents_case_and_a_typo_are_ignored(self, client):
        org = _org()
        _site(org, 'Restaurant des Sciences', 'sciences', address_city='Créteil')
        _site(org, 'Cafétéria du Port', 'port', address_city='Saint-Denis')

        assert _slugs(_search(client, q='CRETEIL')) == ['sciences']
        assert _slugs(_search(client, q='scienses')) == ['sciences']
        assert _slugs(_search(client, q='cafeteria')) == ['port']

    def test_every_word_must_be_found_in_the_site_or_its_organization(self, client):
        org = _org()
        _site(org, 'Restaurant des Sciences', 'sciences')
        _site(_org('Crous de Lille', 'crous-lille'), 'Restaurant des Sciences', 'lille-sciences')

        assert _slugs(_search(client, q='sciences lille')) == ['lille-sciences']

    def test_a_site_whose_name_starts_with_the_words_comes_first(self, client):
        org = _org()
        _site(org, 'Cafétéria Nord', 'cafet-nord')
        _site(org, 'Nord', 'nord')

        assert _slugs(_search(client, q='nord')) == ['nord', 'cafet-nord']

    def test_closed_sites_and_organizations_are_left_out(self, client):
        org = _org()
        _site(org, 'Sciences', 'sciences', is_active=False)
        _site(_org('Crous fermé', 'ferme', is_active=False), 'Sciences', 'other')

        assert _search(client, q='sciences') == {'items': [], 'total_count': 0}


class TestFilters:
    def test_choices_of_one_kind_widen_services_narrow(self, client):
        org = _org()
        _site(org, 'A', 'a', formulas=['cafeteria'], payment_methods=['izly'], services=['wifi'])
        _site(org, 'B', 'b', formulas=['quick_service'], payment_methods=['cb'],
              services=['wifi', 'microwave'])
        _site(org, 'C', 'c', formulas=['restaurant'])

        both = {'formula': ['cafeteria', 'quick_service']}
        assert _slugs(_search(client, **both)) == ['a', 'b']
        assert _slugs(_search(client, payment=['izly', 'cb'])) == ['a', 'b']
        assert _slugs(_search(client, service=['wifi', 'microwave'])) == ['b']
        assert _slugs(_search(client, formula='cafeteria', payment='cb')) == []

    def test_wheelchair_access_keeps_the_sites_declared_accessible(self, client):
        org = _org()
        _site(org, 'A', 'a', wheelchair_access=True)
        _site(org, 'B', 'b', wheelchair_access=None)

        assert _slugs(_search(client, wheelchair_access='true')) == ['a']

    def test_an_organization_keeps_its_own_sites(self, client):
        _site(_org(), 'A', 'a')
        _site(_org('Crous de Lille', 'crous-lille'), 'B', 'b')

        assert _slugs(_search(client, org='crous-lille')) == ['b']

    def test_an_unknown_value_is_refused(self, client):
        assert client.get('/v1/sites?formula=canteen').status_code == 422


class TestDistance:
    def test_near_orders_by_distance_and_a_radius_bounds_it(self, client):
        org = _org()
        _site(org, 'Paris', 'paris', address_lat=48.8462, address_lon=2.3448)
        _site(org, 'Villetaneuse', 'villetaneuse', address_lat=48.9563, address_lon=2.3412)
        _site(org, 'Sans adresse', 'nowhere')

        body = _search(client, near='48.85,2.35')
        assert _slugs(body) == ['paris', 'villetaneuse', 'nowhere']
        assert body['items'][0]['distance_m'] < 1000
        assert 11_000 < body['items'][1]['distance_m'] < 13_000
        assert body['items'][2]['distance_m'] is None
        assert _slugs(_search(client, near='48.85,2.35', radius=5)) == ['paris']

    def test_ordering_by_distance_needs_a_position(self, client):
        res = client.get('/v1/sites?sort=distance')

        assert res.status_code == 422
        assert client.get('/v1/sites?near=95,2').status_code == 422


def _views(site, views, days_ago=1, kind='today'):
    db.session.add(PageViewRollup(
        restaurant_id=site.id, date=NOW.date() - timedelta(days=days_ago), hour=12, page_kind=kind, views=views,
    ))
    db.session.commit()


def test_popular_orders_by_visits_of_the_last_30_days(client):
    org = _org()
    quiet = _site(org, 'A', 'quiet')
    busy = _site(org, 'B', 'busy')
    screen = _site(org, 'C', 'screen')
    _views(quiet, 5)
    _views(quiet, 500, days_ago=31)
    _views(busy, 20)
    # A screen reloads itself all day: it says nothing of visitors.
    _views(screen, 900, kind='tv')

    assert _slugs(_search(client, sort='popular')) == ['busy', 'quiet', 'screen']


class TestStatus:
    def test_each_site_says_where_its_service_stands(self, client):
        org = _org()
        _site(org, 'A', 'serving')
        full = _site(org, 'B', 'full')
        closed = _site(org, 'C', 'closed')
        db.session.add(ServiceLiveStatus(
            restaurant_id=full.id, day=NOW.date(), capacity_reached_at=datetime(2026, 12, 8, 11, 0)
        ))
        db.session.add(ExceptionalClosure(
            restaurant_id=closed.id, start_date=NOW.date(), end_date=NOW.date() + timedelta(days=1)
        ))
        db.session.commit()

        items = {item['slug']: item for item in _search(client)['items']}

        assert (items['serving']['status'], items['serving']['closes_at']) == ('open', '14:00')
        assert items['full']['status'] == 'capacity_reached'
        assert items['closed']['status'] == 'closed'
        # Wednesday is closed too: Thursday is the next service.
        assert items['closed']['next_service'] == '2026-12-10'

    def test_open_now_keeps_the_sites_serving(self, client, monkeypatch):
        org = _org()
        _site(org, 'A', 'a')
        weekend = _site(org, 'B', 'b')
        weekend.service_days = [5, 6]
        db.session.commit()

        assert _slugs(_search(client, open_now='true')) == ['a']
        monkeypatch.setattr('app.routes.site_search.paris_now', lambda: NOW.replace(hour=10))
        body = _search(client, open_now='true')
        assert body == {'items': [], 'total_count': 0}
        assert _search(client)['items'][0]['status'] == 'opens_later'


class TestMenuToday:
    def test_the_main_dishes_of_the_published_menu(self, client):
        site = _site(_org(), 'A', 'a')
        main = MenuCategory(restaurant_id=site.id, label='Plats', order=1, is_highlighted=True)
        dessert = MenuCategory(restaurant_id=site.id, label='Desserts', order=2)
        db.session.add_all([main, dessert])
        db.session.flush()
        menu = Menu(restaurant_id=site.id, date=NOW.date(), status='published')
        db.session.add(menu)
        db.session.flush()
        for order, (name, category) in enumerate(
            [('Tarte', dessert), ('Poulet basquaise', main), ('Curry de légumes', main)]
        ):
            dish = DishCatalog(restaurant_id=site.id, name=name, category_id=category.id)
            db.session.add(dish)
            db.session.flush()
            db.session.add(MenuItem(
                menu_id=menu.id, category_id=category.id, dish_id=dish.id, order=order
            ))
        db.session.commit()

        assert _search(client)['items'][0]['menu_today'] == ['Poulet basquaise', 'Curry de légumes']

        menu.status = 'draft'
        db.session.commit()
        assert _search(client)['items'][0]['menu_today'] == []


def test_a_page_links_to_the_next_one(client):
    org = _org()
    for index in range(3):
        _site(org, f'Site {index}', f'site-{index}')

    res = client.get('/v1/sites?per_page=2')

    assert res.get_json()['total_count'] == 3
    assert [item['slug'] for item in res.get_json()['items']] == ['site-0', 'site-1']
    assert 'rel="next"' in res.headers['Link']
    assert res.get_json()['items'][0]['url'].endswith('/crous-demo/site-0')


def test_the_organizations_count_their_sites_and_those_serving(client):
    org = _org()
    _site(org, 'A', 'a', address_city='Créteil')
    weekend = _site(org, 'B', 'b', address_city='Vitry-sur-Seine')
    weekend.service_days = [5]
    _site(org, 'C', 'c', address_city='Créteil', is_active=False)
    db.session.commit()

    assert client.get('/v1/orgs').get_json()['items'] == [{
        'slug': 'crous-demo',
        'name': 'Crous Démo',
        'site_count': 2,
        'cities': ['Créteil', 'Vitry-sur-Seine'],
        'serving_count': 1,
    }]


def test_an_organization_lists_the_published_news_of_its_sites(client):
    org = _org()
    open_site = _site(org, 'A', 'a')
    closed_site = _site(org, 'B', 'b', is_active=False)
    for site, title, status in [
        (open_site, 'Repas à thème', 'published'),
        (open_site, 'Brouillon', 'draft'),
        (closed_site, 'Site fermé', 'published'),
    ]:
        db.session.add(Event(
            restaurant_id=site.id, title=title, status=status, published_at=paris_now()
        ))
    db.session.commit()

    items = client.get('/v1/orgs/crous-demo/news').get_json()['items']

    assert [(item['title'], item['site']) for item in items] == [
        ('Repas à thème', {'slug': 'a', 'name': 'A'}),
    ]


def test_an_organization_overview_counts_what_its_sites_offer_now(client):
    org = _org()
    full = _site(
        org, 'A', 'full', address_city='Créteil', formulas=['restaurant', 'cafeteria'],
        payment_methods=['izly'], wheelchair_access=True,
    )
    closing = _site(org, 'B', 'closing', address_city='Créteil', formulas=['cafeteria'])
    _site(org, 'C', 'later', address_city='Saint-Denis', is_active=True)
    _site(_org('Autre', 'autre'), 'D', 'elsewhere')
    db.session.add(ServiceLiveStatus(
        restaurant_id=full.id, day=NOW.date(), capacity_reached_at=datetime(2026, 12, 8, 11, 0)
    ))
    db.session.add(ExceptionalClosure(
        restaurant_id=closing.id, start_date=NOW.date() + timedelta(days=3),
        end_date=NOW.date() + timedelta(days=4), reason='Travaux',
    ))
    db.session.add(ExceptionalClosure(
        restaurant_id=closing.id, start_date=NOW.date() + timedelta(days=30),
        end_date=NOW.date() + timedelta(days=31),
    ))
    db.session.commit()
    _views(full, 3)

    res = client.get('/v1/orgs/crous-demo/overview')

    assert res.status_code == 200
    body = res.get_json()
    assert body['site_count'] == 3
    assert body['cities'] == ['Créteil', 'Saint-Denis']
    assert body['serving_count'] == 3
    assert body['capacity_reached'] == [{'slug': 'full', 'name': 'A'}]
    assert body['closures'] == [{
        'site': {'slug': 'closing', 'name': 'B'},
        'start_date': '2026-12-11', 'end_date': '2026-12-12', 'reason': 'Travaux',
    }]
    assert (body['wheelchair_access_count'], body['payment_methods']) == (1, {'izly': 1})
    assert body['formulas'] == {'restaurant': 1, 'cafeteria': 2}
    assert body['quality'] == {'menus': None, 'labels': []}
    assert [site['slug'] for site in body['sites']][0] == 'full'


def test_favourites_are_named_by_organization_and_site(client):
    org = _org()
    _site(org, 'A', 'mail')
    _site(org, 'B', 'nord')
    _site(_org('Autre', 'autre'), 'C', 'mail', code='AUTRE-MAIL')

    assert _slugs(_search(client, site=['crous-demo/mail', 'autre/mail', 'crous-demo/absent'])) == [
        'mail', 'mail'
    ]
    assert client.get('/v1/sites', query_string={'site': 'mail'}).status_code == 422


def _serve(site, day, *names, status='published', label='Plats', parent=None):
    category = MenuCategory(restaurant_id=site.id, label=label, order=1)
    if parent:
        category.parent = MenuCategory(restaurant_id=site.id, label=parent, order=1, color_key='green')
    menu = Menu(restaurant_id=site.id, date=day, status=status)
    db.session.add_all([category, menu])
    db.session.flush()
    for order, name in enumerate(names):
        dish = DishCatalog(restaurant_id=site.id, name=name, category_id=category.id)
        db.session.add(dish)
        db.session.flush()
        db.session.add(MenuItem(menu_id=menu.id, category_id=category.id, dish_id=dish.id, order=order))
    db.session.commit()


def test_a_dish_is_found_where_and_when_it_is_served_soonest_first(client):
    org = _org()
    mail = _site(org, 'Le Mail', 'mail')
    nord = _site(org, 'Nord', 'nord')
    elsewhere = _site(_org('Autre', 'autre'), 'Ailleurs', 'ailleurs')
    today = NOW.date()
    _serve(nord, today + timedelta(days=2), 'Lasagnes végétariennes', label='Froides', parent='Entrées')
    _serve(mail, today, 'Lasagnes à la bolognaise', 'Salade')
    _serve(mail, today - timedelta(days=1), 'Lasagnes de la veille')
    _serve(mail, today + timedelta(days=mail.menu_days_ahead + 1), 'Lasagnes pas encore montrées')
    _serve(nord, today + timedelta(days=1), 'Lasagnes en brouillon', status='draft')
    _serve(elsewhere, today + timedelta(days=3), 'Lasagne maison')

    res = client.get('/v1/servings', query_string={'q': 'lasagnes'})

    assert res.status_code == 200
    assert [(item['dish']['name'], item['site']['slug'], item['date']) for item in res.get_json()['items']] == [
        ('Lasagnes à la bolognaise', 'mail', '2026-12-08'),
        ('Lasagnes végétariennes', 'nord', '2026-12-10'),
        ('Lasagne maison', 'ailleurs', '2026-12-11'),
    ]
    first, second = res.get_json()['items'][:2]
    assert first['category'] == {'label': 'Plats', 'parent': None, 'color_key': None}
    assert second['category'] == {'label': 'Froides', 'parent': 'Entrées', 'color_key': 'green'}
    assert (first['dish']['tags'], first['dish']['image_url']) == ([], None)
    assert first['url'].endswith('/crous-demo/mail?date=2026-12-08')

    scoped = client.get('/v1/servings', query_string={'q': 'vegetarienne', 'org': 'crous-demo'})
    assert [item['dish']['name'] for item in scoped.get_json()['items']] == ['Lasagnes végétariennes']
    assert client.get('/v1/servings', query_string={'q': 'l'}).status_code == 422
