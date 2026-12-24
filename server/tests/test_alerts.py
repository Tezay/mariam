"""Live alerts: each rule fires on its own threshold, and never across tenants."""
from datetime import timedelta

import pytest

from app.extensions import db
from app.models import (
    DishCatalog,
    ExceptionalClosure,
    Menu,
    MenuItem,
    Organization,
    PageViewRollup,
    Restaurant,
    User,
)
from app.models.menu_vote import MenuVote
from app.models.restaurant import RestaurantServiceHours
from app.models.telemetry import VisitorDailyUnique
from app.services.alerts import live_alerts
from app.utils.time import paris_now, paris_today
from conftest import auth_headers, get_token, join_site, make_category, make_restaurant, make_user


def _quiet(user, **overrides):
    """Switch every rule off but the ones under test: `push=True` reads only those."""
    prefs = {key: False for key in user.get_notification_preferences() if key.startswith('notify_')}
    prefs.update(overrides)
    user.notification_preferences = prefs
    db.session.commit()
    return user


def _serves_every_day(restaurant_id):
    restaurant = db.session.get(Restaurant, restaurant_id)
    restaurant.service_days = [0, 1, 2, 3, 4, 5, 6]
    db.session.commit()


def _in_service_all_day(restaurant_id):
    db.session.add(RestaurantServiceHours(
        restaurant_id=restaurant_id, day_of_week=paris_today().weekday(),
        open_time='00:00', close_time='23:59',
    ))
    db.session.commit()


def _org_with_two_sites(app):
    org = Organization(name='Org', slug='org-sites')
    db.session.add(org)
    db.session.commit()
    first = make_restaurant(app, name='Créteil', code='RU_A')
    second = make_restaurant(app, name='Villejuif', code='RU_B')
    for rid in (first, second):
        restaurant = db.session.get(Restaurant, rid)
        restaurant.organization_id = org.id
        restaurant.service_days = [0, 1, 2, 3, 4, 5, 6]
    director = db.session.get(
        User, make_user(app, email='dir@mariam.app', role='org_admin', organization_id=org.id)
    )
    return org.id, first, second, director


def _closed(restaurant_id, start, end):
    db.session.add(ExceptionalClosure(
        restaurant_id=restaurant_id, start_date=start, end_date=end, reason='Fermeture',
    ))
    db.session.commit()


def _published_menu(restaurant_id, day, category_id):
    dish = DishCatalog(restaurant_id=restaurant_id, category_id=category_id, name='Poulet')
    db.session.add(dish)
    menu = Menu(restaurant_id=restaurant_id, date=day, status='published')
    db.session.add(menu)
    db.session.flush()
    db.session.add(
        MenuItem(menu_id=menu.id, category_id=category_id, dish_id=dish.id, order=0)
    )
    db.session.commit()
    return menu


def _views(restaurant_id, day, count, page_kind='today'):
    db.session.add(PageViewRollup(
        restaurant_id=restaurant_id, date=day, hour=12, page_kind=page_kind, views=count
    ))
    db.session.commit()


def _attach_org(restaurant_id, slug='org-alerts'):
    org = Organization.query.filter_by(slug=slug).first()
    if org is None:
        org = Organization(name='Org', slug=slug)
        db.session.add(org)
        db.session.commit()
    db.session.get(Restaurant, restaurant_id).organization_id = org.id
    db.session.commit()
    return org.id


def _votes(restaurant_id, day, count, rating):
    """A vote hangs from an organization and from the menu it judges."""
    org_id = db.session.get(Restaurant, restaurant_id).organization_id or _attach_org(restaurant_id)
    menu = Menu.query.filter_by(restaurant_id=restaurant_id, date=day).first()
    if menu is None:
        menu = Menu(restaurant_id=restaurant_id, date=day, status='published')
        db.session.add(menu)
        db.session.commit()
    for index in range(count):
        db.session.add(MenuVote(
            organization_id=org_id, restaurant_id=restaurant_id, menu_id=menu.id, date=day,
            device_id=f'{day}-{index}', rating=rating,
        ))
    db.session.commit()


class TestMenuRules:
    def test_today_without_menu_alerts(self, app, client):
        rid = make_restaurant(app)
        user = db.session.get(User, make_user(app))
        _serves_every_day(rid)
        _quiet(user, notify_menu_unpublished=True)

        alerts = live_alerts(user, [rid], push=True)

        assert [alert['key'].split(':')[0] for alert in alerts] == ['menu_unpublished']

    def test_a_published_menu_silences_it(self, app, client):
        rid = make_restaurant(app)
        user = db.session.get(User, make_user(app))
        _serves_every_day(rid)
        _published_menu(rid, paris_today(), make_category(app, rid))
        _quiet(user, notify_menu_unpublished=True)

        assert live_alerts(user, [rid], push=True) == []

    def test_a_switched_off_rule_stays_in_the_bell_but_is_not_pushed(self, app, client):
        rid = make_restaurant(app)
        user = db.session.get(User, make_user(app))
        _serves_every_day(rid)
        _quiet(user)

        assert 'menu_unpublished' in [alert['key'].split(':')[0] for alert in live_alerts(user, [rid])]
        assert live_alerts(user, [rid], push=True) == []

    def test_a_state_restated_each_day_is_pushed_once_a_week(self, app, client):
        _, first, second, director = _org_with_two_sites(app)
        _quiet(director, notify_site_inactive=True)
        year, week, _ = paris_today().isocalendar()

        (alert,) = live_alerts(director, [first, second], push=True)

        assert alert['push_key'] == f'site_inactive:{year}-W{week:02d}'

    def test_the_in_service_alert_does_not_need_the_daily_one(self, app, client):
        rid = make_restaurant(app)
        user = db.session.get(User, make_user(app))
        _serves_every_day(rid)
        _in_service_all_day(rid)
        _quiet(user, notify_menu_during_service=True)

        alerts = live_alerts(user, [rid], push=True)

        assert [alert['key'].split(':')[0] for alert in alerts] == ['service_active']


class TestActivityRules:
    def test_traffic_drop_fires_under_half_the_usual(self, app, client):
        rid = make_restaurant(app)
        user = db.session.get(User, make_user(app))
        _serves_every_day(rid)
        _quiet(user, notify_traffic_drop=True)
        yesterday = paris_today() - timedelta(days=1)
        for week in range(1, 5):
            _views(rid, yesterday - timedelta(weeks=week), 200)
        _views(rid, yesterday, 20)

        alerts = live_alerts(user, [rid], push=True)

        assert len(alerts) == 1
        assert alerts[0]['key'].startswith('traffic_drop')

        _closed(rid, yesterday, yesterday)

        assert live_alerts(user, [rid], push=True) == []

    def test_the_usual_traffic_leaves_out_the_closed_days(self, app, client):
        rid = make_restaurant(app)
        user = db.session.get(User, make_user(app))
        _serves_every_day(rid)
        _quiet(user, notify_traffic_drop=True)
        yesterday = paris_today() - timedelta(days=1)
        _closed(rid, yesterday - timedelta(weeks=4), yesterday - timedelta(weeks=2))
        _views(rid, yesterday - timedelta(weeks=1), 200)
        _views(rid, yesterday, 60)

        (alert,) = live_alerts(user, [rid], push=True)

        assert alert['body'] == '60 consultations hier, 200 en moyenne les mêmes jours.'

    def test_traffic_drop_ignores_a_quiet_site(self, app, client):
        rid = make_restaurant(app)
        user = db.session.get(User, make_user(app))
        _serves_every_day(rid)
        _quiet(user, notify_traffic_drop=True)
        yesterday = paris_today() - timedelta(days=1)
        for week in range(1, 5):
            _views(rid, yesterday - timedelta(weeks=week), 10)

        assert live_alerts(user, [rid], push=True) == []

    def test_low_satisfaction_needs_enough_votes(self, app, client):
        rid = make_restaurant(app)
        user = db.session.get(User, make_user(app))
        _quiet(user, notify_low_satisfaction=True)
        _votes(rid, paris_today(), 10, rating=1)

        assert live_alerts(user, [rid], push=True) == []

        _votes(rid, paris_today() - timedelta(days=1), 25, rating=1)
        alerts = live_alerts(user, [rid], push=True)

        assert len(alerts) == 1
        assert alerts[0]['key'].startswith('low_satisfaction')

    def test_low_satisfaction_reads_the_average_of_the_ratings(self, app, client):
        rid = make_restaurant(app)
        user = db.session.get(User, make_user(app))
        _quiet(user, notify_low_satisfaction=True)
        _votes(rid, paris_today(), 20, rating=1)
        _votes(rid, paris_today() - timedelta(days=1), 15, rating=2)

        (alert,) = live_alerts(user, [rid], push=True)

        assert '1,4 sur 3' in alert['body']

    def test_vote_anomaly_compares_votes_to_visitors(self, app, client):
        rid = make_restaurant(app)
        user = db.session.get(User, make_user(app))
        _quiet(user, notify_vote_anomaly=True)
        yesterday = paris_today() - timedelta(days=1)
        _votes(rid, yesterday, 40, rating=3)
        db.session.add(VisitorDailyUnique(restaurant_id=rid, date=yesterday, unique_visitors=10))
        db.session.commit()

        alerts = live_alerts(user, [rid], push=True)

        assert len(alerts) == 1
        assert alerts[0]['key'].startswith('vote_anomaly')


class TestOrgScope:
    def test_one_entry_per_rule_naming_the_sites(self, app, client):
        _, first, second, director = _org_with_two_sites(app)
        _quiet(director, notify_site_inactive=True)

        alerts = live_alerts(director, [first, second], push=True)

        assert len(alerts) == 1
        assert alerts[0]['title'].startswith('2 sites')
        assert [site['name'] for site in alerts[0]['sites']] == ['Créteil', 'Villejuif']

    def test_a_closed_site_may_stay_silent(self, app, client):
        _, first, second, director = _org_with_two_sites(app)
        _quiet(director, notify_site_inactive=True)
        _closed(first, paris_today() - timedelta(days=7), paris_today())
        _closed(second, paris_today() - timedelta(days=3), paris_today() - timedelta(days=3))

        (alert,) = live_alerts(director, [first, second], push=True)

        assert [site['name'] for site in alert['sites']] == ['Villejuif']

    def test_another_organization_never_shows(self, app, client):
        _, _, _, director = _org_with_two_sites(app)
        elsewhere = db.session.get(Restaurant, make_restaurant(app, name='Ailleurs', code='RU_X'))
        elsewhere.service_days = [0, 1, 2, 3, 4, 5, 6]
        db.session.commit()
        headers = auth_headers(get_token(client, email='dir@mariam.app'))

        alerts = client.get('/v1/user/alerts', headers=headers).get_json()['items']

        (silent,) = [alert for alert in alerts if alert['key'].startswith('site_inactive')]
        assert [site['name'] for site in silent['sites']] == ['Créteil', 'Villejuif']


class TestAudience:
    @pytest.fixture()
    def an_afternoon_before_a_holiday(self, monkeypatch):
        now = paris_now().replace(hour=17, minute=0)
        tomorrow = (now.date() + timedelta(days=1)).isoformat()
        monkeypatch.setattr('app.services.alerts.paris_now', lambda: now)
        monkeypatch.setattr(
            'app.services.alerts.holidays.get_jours_feries',
            lambda year: [{'date': tomorrow, 'description': 'Jour férié'}],
        )

    @pytest.mark.parametrize('preference', [
        'notify_menu_unpublished', 'notify_menu_tomorrow', 'notify_holiday_approaching',
    ])
    def test_what_only_a_site_team_can_act_on_stays_with_it(
        self, app, client, an_afternoon_before_a_holiday, preference
    ):
        _, first, second, director = _org_with_two_sites(app)
        site_admin = db.session.get(
            User, make_user(app, email='admin@mariam.app', restaurant_id=first)
        )
        _quiet(director, **{preference: True})
        _quiet(site_admin, **{preference: True})

        assert live_alerts(site_admin, [first], push=True) != []
        assert live_alerts(director, [first, second], push=True) == []

    def test_a_holiday_the_site_is_closed_for_goes_unsaid(
        self, app, client, an_afternoon_before_a_holiday
    ):
        rid = make_restaurant(app)
        user = db.session.get(User, make_user(app))
        _serves_every_day(rid)
        _quiet(user, notify_holiday_approaching=True)
        tomorrow = paris_today() + timedelta(days=1)

        assert live_alerts(user, [rid], push=True) != []

        _closed(rid, tomorrow, tomorrow)

        assert live_alerts(user, [rid], push=True) == []

    def test_a_silent_site_is_a_supervisors_matter(self, app, client):
        _, first, second, director = _org_with_two_sites(app)
        site_admin = db.session.get(
            User, make_user(app, email='admin@mariam.app', restaurant_id=first)
        )
        _quiet(director, notify_site_inactive=True)
        _quiet(site_admin, notify_site_inactive=True)

        assert len(live_alerts(director, [first, second], push=True)) == 1
        assert live_alerts(site_admin, [first], push=True) == []

    def test_a_supervisor_also_on_a_sites_team_hears_that_site_as_its_team(self, app, client):
        _, first, second, director = _org_with_two_sites(app)
        join_site(director.id, first, 'editor')
        _quiet(director, notify_site_inactive=True)

        alerts = live_alerts(director, [first, second], push=True)

        assert [site['name'] for alert in alerts for site in alert['sites']] == ['Villejuif']
        assert alerts[0]['body'] == 'Villejuif'

    def test_a_supervisor_hears_of_a_service_without_menu(self, app, client):
        _, first, second, director = _org_with_two_sites(app)
        _in_service_all_day(first)
        _in_service_all_day(second)
        _quiet(director, notify_menu_during_service=True)

        alerts = live_alerts(director, [first, second], push=True)

        assert [alert['key'].split(':')[0] for alert in alerts] == ['service_active']
        assert [site['name'] for site in alerts[0]['sites']] == ['Créteil', 'Villejuif']


class TestEndpoint:
    def test_live_alerts_follow_the_caller(self, app, client):
        rid = make_restaurant(app)
        make_user(app)
        _serves_every_day(rid)
        token = get_token(client)

        res = client.get('/v1/user/alerts', headers=auth_headers(token))

        assert res.status_code == 200
        keys = [alert['key'].split(':')[0] for alert in res.get_json()['items']]
        assert 'menu_unpublished' in keys

    def test_a_supervisor_without_a_site_gets_its_alerts(self, app, client):
        _org_with_two_sites(app)

        res = client.get(
            '/v1/user/alerts',
            headers=auth_headers(get_token(client, email='dir@mariam.app')),
        )

        assert [alert['sites'] for alert in res.get_json()['items']] == [[
            {'slug': 'ru-a', 'name': 'Créteil'}, {'slug': 'ru-b', 'name': 'Villejuif'},
        ]]

    def test_live_alerts_require_a_token(self, client):
        assert client.get('/v1/user/alerts').status_code == 401


class TestNovelty:
    def test_an_alert_is_new_until_seen(self, app, client):
        rid = make_restaurant(app)
        make_user(app)
        _serves_every_day(rid)
        token = get_token(client)
        key = f'menu_unpublished:{paris_today()}'

        before = client.get('/v1/user/alerts', headers=auth_headers(token)).get_json()['items']
        seen = client.post(
            '/v1/user/alerts/seen', json={'keys': [key]}, headers=auth_headers(token)
        )
        after = client.get('/v1/user/alerts', headers=auth_headers(token)).get_json()['items']

        assert {alert['key']: alert['new'] for alert in before}[key] is True
        assert seen.status_code == 204
        assert {alert['key']: alert['new'] for alert in after}[key] is False

    def test_only_live_alerts_are_remembered(self, app, client):
        rid = make_restaurant(app)
        user_id = make_user(app)
        _serves_every_day(rid)
        user = db.session.get(User, user_id)
        user.alerts_seen = ['menu_unpublished:2020-01-01']
        db.session.commit()

        client.post(
            '/v1/user/alerts/seen',
            json={'keys': ['made-up', f'menu_unpublished:{paris_today()}']},
            headers=auth_headers(get_token(client)),
        )

        db.session.refresh(user)
        assert user.alerts_seen == [f'menu_unpublished:{paris_today()}']
