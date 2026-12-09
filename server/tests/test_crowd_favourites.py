"""Each site's best liked dishes, marked on the public menus."""
from datetime import timedelta

import pytest

from app.extensions import db
from app.models import DishCatalog, Menu, MenuItem, MenuVote, Restaurant
from app.utils.time import paris_today
from conftest import (
    FakeRedis,
    auth_headers,
    get_token,
    make_category,
    make_restaurant,
    make_user,
    site_path,
)


@pytest.fixture
def site(app):
    """Of 10 votes each, gratin liked 10 times, tarte 9, riz 8, flan 7, purée 3; salade
    liked by all of only 9; 20 meals disliked without a dish. All on today's menu.
    """
    rid = make_restaurant(app)
    restaurant = db.session.get(Restaurant, rid)
    category = make_category(app, restaurant_id=rid)
    dishes = {
        name: DishCatalog(restaurant_id=rid, category_id=category, name=name)
        for name in ('Gratin', 'Tarte', 'Riz', 'Flan', 'Purée', 'Salade')
    }
    today = paris_today()
    menu = Menu(restaurant_id=rid, date=today, status='published')
    db.session.add_all([*dishes.values(), menu])
    db.session.flush()
    for order, dish in enumerate(dishes.values()):
        db.session.add(MenuItem(menu_id=menu.id, category_id=category, dish_id=dish.id, order=order))

    liked = {'Gratin': 10, 'Tarte': 9, 'Riz': 8, 'Flan': 7, 'Purée': 3}
    votes = [
        *[(3 if index < count else 1, name) for name, count in liked.items() for index in range(10)],
        *[(3, 'Salade')] * 9, *[(1, None)] * 20,
    ]
    for index, (rating, name) in enumerate(votes):
        db.session.add(MenuVote(
            organization_id=restaurant.organization_id, restaurant_id=rid, menu_id=menu.id,
            date=today - timedelta(days=index), rating=rating,
            dishes=[dishes[name]] if name else [],
        ))
    db.session.commit()
    return rid


def _favourites(client, rid):
    menu = client.get(f'{site_path(rid)}/menus/{paris_today().isoformat()}').get_json()
    items = menu['categories'][0]['items']
    return {item['dish']['name']: item['dish']['crowd_favourite'] for item in items}


def test_the_three_best_liked_above_their_site_with_enough_votes_are_favourites(client, site):
    assert _favourites(client, site) == {
        'Gratin': {'votes': 10, 'liked': 10}, 'Tarte': {'votes': 10, 'liked': 9},
        'Riz': {'votes': 10, 'liked': 8}, 'Flan': None, 'Purée': None, 'Salade': None,
    }


def test_a_cached_reading_marks_the_same_dishes(client, site, monkeypatch):
    monkeypatch.setattr('app.services.ratings.get_redis', lambda store=FakeRedis(): store)
    first = _favourites(client, site)

    assert _favourites(client, site) == first


def test_only_the_last_six_months_count(client, site):
    MenuVote.query.filter(
        MenuVote.date <= paris_today() - timedelta(days=5)
    ).update({'date': paris_today() - timedelta(days=200)})
    db.session.commit()

    assert set(_favourites(client, site).values()) == {None}


def test_a_site_that_turned_them_off_shows_none(client, site):
    db.session.get(Restaurant, site).show_crowd_favourites = False
    db.session.commit()

    assert set(_favourites(client, site).values()) == {None}


def test_the_dish_search_marks_them_too(client, site):
    items = client.get('/v1/servings', query_string={'q': 'gratin'}).get_json()['items']

    assert items[0]['dish']['crowd_favourite'] == {'votes': 10, 'liked': 10}


def test_a_new_site_shows_them_until_its_admin_turns_them_off(app, client):
    rid = make_restaurant(app)
    make_user(app, email='admin@mariam.app', role='admin', restaurant_id=rid)
    headers = auth_headers(get_token(client, email='admin@mariam.app'))
    assert client.get(site_path(rid), headers=headers).get_json()['show_crowd_favourites'] is True

    res = client.patch(site_path(rid), json={'show_crowd_favourites': False}, headers=headers)

    assert res.get_json()['show_crowd_favourites'] is False
    assert 'show_crowd_favourites' not in client.get(site_path(rid)).get_json()


def test_the_screen_lists_them_best_liked_first(client, site):
    items = client.get(f'{site_path(site)}/favourites').get_json()['items']

    assert [(item['name'], item['liked']) for item in items] == [
        ('Gratin', 10), ('Tarte', 9), ('Riz', 8)
    ]


def test_the_screen_lists_none_on_a_site_that_turned_them_off(client, site):
    db.session.get(Restaurant, site).show_crowd_favourites = False
    db.session.commit()

    assert client.get(f'{site_path(site)}/favourites').get_json()['items'] == []
