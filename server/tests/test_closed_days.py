"""A closure prevails over the menu published for its day: nothing says it is served."""
from datetime import timedelta

import pytest

from app.extensions import db
from app.models import (
    DishCatalog,
    ExceptionalClosure,
    Menu,
    MenuCategory,
    MenuItem,
    Restaurant,
    RestaurantServiceHours,
)
from app.services.analytics_stats import publication_stats, resolve_scope
from app.services.dish_stats import dish_stats
from app.services.quality import quality_view
from app.utils.time import paris_today
from conftest import make_restaurant, site_path


@pytest.fixture()
def site(app):
    """Open every day, with today's menu published and a dish to vote for."""
    restaurant = db.session.get(Restaurant, make_restaurant(app))
    restaurant.service_days = list(range(7))
    today = paris_today()
    category = MenuCategory(restaurant_id=restaurant.id, label='Plats', is_highlighted=True)
    menu = Menu(restaurant_id=restaurant.id, date=today, status='published', chef_note='Bon appétit')
    db.session.add_all([category, menu, RestaurantServiceHours(
        restaurant_id=restaurant.id, day_of_week=today.weekday(),
        open_time='00:00', close_time='23:59',
    )])
    db.session.flush()
    dish = DishCatalog(restaurant_id=restaurant.id, category_id=category.id, name='Lasagnes')
    db.session.add(dish)
    db.session.flush()
    db.session.add(MenuItem(menu_id=menu.id, category_id=category.id, dish_id=dish.id))
    db.session.commit()
    return restaurant


def _close_today(restaurant):
    today = paris_today()
    db.session.add(ExceptionalClosure(
        restaurant_id=restaurant.id, start_date=today - timedelta(days=1), end_date=today,
    ))
    db.session.commit()


def _vote(client, restaurant):
    url = f'{site_path(restaurant.id)}/menus/{paris_today().isoformat()}/vote'
    return client.get(url).get_json()['voting_open']


def _servings(client, restaurant):
    return len(client.get('/v1/servings', query_string={'q': 'lasagnes'}).get_json()['items'])


def _main_dish(client, restaurant):
    (item,) = client.get('/v1/sites').get_json()['items']
    return bool(item['menu_today'])


def _dishes_in_quality(client, restaurant):
    return quality_view(restaurant, paris_today())['menus'] is not None


def _times_served(client, restaurant):
    dish = DishCatalog.query.one()
    return dish_stats(restaurant, [dish.id])[dish.id]['month']


def _notes_written(client, restaurant):
    today = paris_today()
    scope = resolve_scope([restaurant.id], {'start': today, 'end': today})
    return publication_stats(scope)['summary']['completeness']['chef_note_rate']


@pytest.mark.parametrize('reading', [
    _vote, _servings, _main_dish, _dishes_in_quality, _times_served, _notes_written,
])
def test_a_closed_day_serves_nothing(client, site, reading):
    assert reading(client, site)

    _close_today(site)

    assert not reading(client, site)
