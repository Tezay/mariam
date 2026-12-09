"""Page-view telemetry: collection, flush, day close, purge and exposure."""
import datetime

import pytest

from app.extensions import db
from app.models import Organization, PageViewRollup, Restaurant, VisitorDailyUnique
from app.services import telemetry
from app.utils.time import paris_today
from conftest import TEST_ORG_SLUG, FakeRedis, auth_headers, get_token, make_restaurant, make_user


def _track(client, page_kind, site=None, ip='198.51.100.4', user_agent='Mozilla/5.0',
           origin='http://localhost:5173', screen=None):
    """Post a beacon the way a browser does, to the test's one organization."""
    payload = {'page_kind': page_kind}
    if site:
        payload['site'] = site
    if screen:
        payload['screen'] = screen
    headers = {'X-Real-IP': ip, 'User-Agent': user_agent}
    if origin:
        headers['Origin'] = origin
    org = Organization.query.filter(Organization.slug != TEST_ORG_SLUG).one().slug
    return client.post(f'/v1/orgs/{org}/page-views', json=payload, headers=headers)


def _use_fake_redis(monkeypatch) -> FakeRedis:
    fake = FakeRedis()
    monkeypatch.setattr(telemetry, 'get_redis', lambda: fake)
    return fake


def _org_with_site(slug='tel-org', code='TEL'):
    org = Organization(name=slug, slug=slug)
    db.session.add(org)
    db.session.commit()
    rid = make_restaurant(None, name=code, code=code, organization_id=org.id)
    db.session.get(Restaurant, rid).slug = code.lower()
    db.session.commit()
    return org.id, rid


class TestCollection:
    @pytest.mark.parametrize('kind', ['today', 'day'])
    def test_site_view_counts_and_feeds_uniques(self, app, client, monkeypatch, kind):
        fake = _use_fake_redis(monkeypatch)
        _, rid = _org_with_site()

        res = _track(client, kind, 'tel')
        assert res.status_code == 204

        day = paris_today().isoformat()
        counters = fake.hashes[f'mariam:pv:r{rid}:{day}']
        assert list(counters.values()) == [1]
        assert next(iter(counters)).endswith(f':{kind}')
        assert fake.pfcount(f'mariam:uv:{rid}:{day}') == 1

    def test_screen_views_are_counted_but_never_as_visitors(self, app, client, monkeypatch):
        fake = _use_fake_redis(monkeypatch)
        _, rid = _org_with_site('tel-org-2', 'TEL2')

        _track(client, 'tv', 'tel2')

        day = paris_today().isoformat()
        assert fake.hashes[f'mariam:pv:r{rid}:{day}']
        assert fake.pfcount(f'mariam:uv:{rid}:{day}') == 0

    def test_site_list_is_counted_on_the_organization(self, app, client, monkeypatch):
        fake = _use_fake_redis(monkeypatch)
        org_id, _ = _org_with_site('demo', 'TEL3')

        _track(client, 'sites')

        day = paris_today().isoformat()
        assert fake.hashes[f'mariam:pv:o{org_id}:{day}']

    def test_unknown_kind_is_ignored(self, app, client, monkeypatch):
        fake = _use_fake_redis(monkeypatch)
        _org_with_site('tel-org-4', 'TEL4')

        assert _track(client, 'bogus').status_code == 204
        assert fake.hashes == {}

    def test_unknown_site_is_ignored(self, app, client, monkeypatch):
        fake = _use_fake_redis(monkeypatch)
        _org_with_site('tel-org-5', 'TEL5')

        res = _track(client, 'today', 'nope')
        assert res.status_code == 204
        assert fake.hashes == {}


SCREEN_A, SCREEN_B, SCREEN_C = 'a' * 32, 'b' * 32, 'c' * 32


class TestScreens:
    def _screens(self, fake, rid):
        return fake.pfcount(f'mariam:screens:{rid}:{paris_today().isoformat()}')

    def test_a_screen_that_reloads_counts_once(self, app, client, monkeypatch):
        fake = _use_fake_redis(monkeypatch)
        _, rid = _org_with_site('scr-org', 'SCR')

        for _ in range(5):
            _track(client, 'tv', 'scr', screen=SCREEN_A)

        assert self._screens(fake, rid) == 1

    def test_identical_screens_behind_one_address_count_apart(self, app, client, monkeypatch):
        monkeypatch.setenv('TELEMETRY_VISITOR_DAILY_CAP', '1')
        fake = _use_fake_redis(monkeypatch)
        _, rid = _org_with_site('scr-org', 'SCR')

        _track(client, 'tv', 'scr', screen=SCREEN_A)
        _track(client, 'tv', 'scr', screen=SCREEN_B)

        assert self._screens(fake, rid) == 2

    def test_one_address_cannot_mint_screens(self, app, client, monkeypatch):
        monkeypatch.setattr(telemetry, 'SCREENS_PER_ADDRESS', 2)
        fake = _use_fake_redis(monkeypatch)
        _, rid = _org_with_site('scr-org', 'SCR')

        for screen in (SCREEN_A, SCREEN_B, SCREEN_C):
            _track(client, 'tv', 'scr', screen=screen)

        assert self._screens(fake, rid) == 2

    @pytest.mark.parametrize('screen', ['A' * 32, 'a' * 31, 'not-a-screen-id-at-all-not-a-scr'])
    def test_a_malformed_screen_id_is_not_counted(self, app, client, monkeypatch, screen):
        fake = _use_fake_redis(monkeypatch)
        _, rid = _org_with_site('scr-org', 'SCR')

        _track(client, 'tv', 'scr', screen=screen)

        assert self._screens(fake, rid) == 0

    def test_only_the_tv_page_counts_screens(self, app, client, monkeypatch):
        fake = _use_fake_redis(monkeypatch)
        _, rid = _org_with_site('scr-org', 'SCR')

        _track(client, 'today', 'scr', screen=SCREEN_A)

        assert self._screens(fake, rid) == 0


class TestAbuseResistance:
    def test_a_beacon_without_an_origin_is_still_counted(self, app, client, monkeypatch):
        """Same-origin beacons do not carry an Origin on every engine."""
        fake = _use_fake_redis(monkeypatch)
        _, rid = _org_with_site('abuse-org', 'ABU')

        res = _track(client, 'today', 'abu', origin=None)

        assert res.status_code == 204
        assert fake.hashes[f'mariam:pv:r{rid}:{paris_today().isoformat()}']

    def test_a_foreign_origin_is_ignored(self, app, client, monkeypatch):
        fake = _use_fake_redis(monkeypatch)
        _org_with_site('abuse-org-2', 'ABU2')

        res = _track(client, 'today', 'abu2', origin='https://evil.example')

        assert res.status_code == 204
        assert fake.hashes == {}

    def test_an_origin_counts_only_when_the_deployment_lists_it(self, app, client, monkeypatch):
        fake = _use_fake_redis(monkeypatch)
        _org_with_site('abuse-org-4', 'ABU4')
        monkeypatch.setenv('FRONTEND_URL', 'https://app.example.test,https://example.test')

        _track(client, 'today', 'abu4', origin='https://crous.example.test')
        assert fake.hashes == {}
        _track(client, 'today', 'abu4', origin='https://example.test')
        assert fake.hashes

    def test_one_visitor_cannot_run_the_counter_up(self, app, client, monkeypatch):
        fake = _use_fake_redis(monkeypatch)
        _, rid = _org_with_site('abuse-org-3', 'ABU3')
        monkeypatch.setenv('TELEMETRY_VISITOR_DAILY_CAP', '3')

        for _ in range(20):
            _track(client, 'today', 'abu3')

        day = paris_today().isoformat()
        assert sum(fake.hashes[f'mariam:pv:r{rid}:{day}'].values()) == 3

    def test_a_shared_address_never_clips_a_campus(self, app, client, monkeypatch):
        """A whole school behind one NAT address must be counted in full."""
        fake = _use_fake_redis(monkeypatch)
        _, rid = _org_with_site('abuse-org-4', 'ABU4')

        for index in range(200):
            _track(client, 'today', 'abu4', ip='203.0.113.9', user_agent=f'device-{index}')

        day = paris_today().isoformat()
        assert sum(fake.hashes[f'mariam:pv:r{rid}:{day}'].values()) == 200
        assert fake.pfcount(f'mariam:uv:{rid}:{day}') == 200

    def test_rotating_the_user_agent_cannot_mint_unlimited_visitors(
        self, app, client, monkeypatch
    ):
        fake = _use_fake_redis(monkeypatch)
        _, rid = _org_with_site('abuse-org-5', 'ABU5')
        monkeypatch.setenv('TELEMETRY_IP_UNIQUE_CAP', '5')

        for index in range(50):
            _track(client, 'today', 'abu5', ip='203.0.113.10', user_agent=f'forged-{index}')

        day = paris_today().isoformat()
        assert fake.pfcount(f'mariam:uv:{rid}:{day}') == 5

    def test_no_address_is_stored_in_the_clear(self, app, client, monkeypatch):
        fake = _use_fake_redis(monkeypatch)
        _org_with_site('abuse-org-6', 'ABU6')

        _track(client, 'today', 'abu6', ip='203.0.113.11', user_agent='Mozilla/5.0 (probe)')

        stored = list(fake.hashes) + list(fake.sets) + list(fake.strings) + list(fake.hll)
        stored += [str(v) for v in fake.strings.values()]
        stored += [member for members in fake.hll.values() for member in members]
        assert not any('203.0.113.11' in entry for entry in stored)
        assert not any('probe' in entry for entry in stored)


class TestFlush:
    def test_counters_reach_postgres(self, app, client, monkeypatch):
        _use_fake_redis(monkeypatch)
        _, rid = _org_with_site('flush-org', 'FLU')

        for _ in range(3):
            _track(client, 'today', 'flu')
        telemetry.flush_view_counters(app)

        row = PageViewRollup.query.filter_by(restaurant_id=rid, page_kind='today').one()
        assert row.views == 3
        assert row.organization_id is None

    def test_replaying_a_flush_does_not_double_count(self, app, client, monkeypatch):
        _use_fake_redis(monkeypatch)
        _, rid = _org_with_site('flush-org-2', 'FLU2')

        _track(client, 'today', 'flu2')
        telemetry.flush_view_counters(app)
        telemetry.flush_view_counters(app)

        rows = PageViewRollup.query.filter_by(restaurant_id=rid).all()
        assert len(rows) == 1
        assert rows[0].views == 1

    def test_a_redis_reset_never_walks_postgres_backwards(self, app, client, monkeypatch):
        fake = _use_fake_redis(monkeypatch)
        _, rid = _org_with_site('flush-org-3', 'FLU3')

        for _ in range(5):
            _track(client, 'today', 'flu3')
        telemetry.flush_view_counters(app)

        fake.hashes.clear()
        _track(client, 'today', 'flu3')
        telemetry.flush_view_counters(app)

        assert PageViewRollup.query.filter_by(restaurant_id=rid).one().views == 5


class TestSchedulerProbe:
    def test_a_recent_flush_keeps_the_service_ready(self, app, client, monkeypatch):
        _use_fake_redis(monkeypatch)
        telemetry.run_flush_job(app)

        res = client.get('/health/ready')

        assert res.status_code == 200
        assert res.get_json()['checks']['scheduler'] is True

    def test_no_recent_flush_degrades_the_service(self, app, client, monkeypatch):
        _use_fake_redis(monkeypatch)

        res = client.get('/health/ready')

        assert res.status_code == 503
        assert res.get_json()['checks']['scheduler'] is False

    def test_a_failed_flush_leaves_no_heartbeat(self, app, monkeypatch):
        _use_fake_redis(monkeypatch)

        def unavailable(_rows):
            raise RuntimeError('database unavailable')

        monkeypatch.setattr(telemetry, '_upsert_views', unavailable)
        telemetry.flush_view_counters(app)

        assert telemetry.flush_is_recent() is False

    def test_without_redis_the_scheduler_is_not_judged(self, app, client):
        res = client.get('/health/ready')

        assert res.status_code == 200
        assert res.get_json()['checks']['scheduler'] is None


class TestDayCloseAndPurge:
    def test_day_close_freezes_the_visitor_estimate(self, app, client, monkeypatch):
        _use_fake_redis(monkeypatch)
        _, rid = _org_with_site('close-org', 'CLO')

        _track(client, 'today', 'clo')
        telemetry.close_day_uniques(app, paris_today())

        assert VisitorDailyUnique.query.filter_by(restaurant_id=rid).one().unique_visitors == 1

    def test_the_flush_writes_the_day_in_progress(self, app, client, monkeypatch):
        _use_fake_redis(monkeypatch)
        _, rid = _org_with_site('live-org', 'LIV')

        _track(client, 'today', 'liv')
        telemetry.run_flush_job(app)

        row = VisitorDailyUnique.query.filter_by(restaurant_id=rid).one()
        assert (row.date, row.unique_visitors) == (paris_today(), 1)

    def test_purge_drops_rows_past_retention(self, app, monkeypatch):
        _, rid = _org_with_site('purge-org', 'PUR')
        old = paris_today() - datetime.timedelta(days=500)
        db.session.add(PageViewRollup(
            restaurant_id=rid, date=old, hour=12, page_kind='today', views=1
        ))
        db.session.add(PageViewRollup(
            restaurant_id=rid, date=paris_today(), hour=12, page_kind='today', views=1
        ))
        db.session.commit()

        telemetry.purge_telemetry(app)

        remaining = PageViewRollup.query.filter_by(restaurant_id=rid).all()
        assert [r.date for r in remaining] == [paris_today()]


class TestTrafficEndpoint:
    def _supervisor(self, org_id, rid):
        make_user(None, email='sup@mariam.app', role='org_admin', organization_id=org_id)

    def _traffic(self, client, org_id, token, period):
        slug = db.session.get(Organization, org_id).slug
        res = client.get(f'/v1/orgs/{slug}/analytics/traffic?period={period}', headers=auth_headers(token))
        return res.get_json()

    def test_traffic_excludes_screens_from_the_totals(self, app, client, monkeypatch):
        _use_fake_redis(monkeypatch)
        org_id, rid = _org_with_site('traffic-org', 'TRA')
        self._supervisor(org_id, rid)

        _track(client, 'today', 'tra')
        _track(client, 'screen_qr', 'tra')
        for _ in range(9):
            _track(client, 'tv', 'tra')
        telemetry.flush_view_counters(app)

        token = get_token(client, email='sup@mariam.app')
        body = self._traffic(client, org_id, token, '7d')

        assert body['totals']['views'] == 2
        assert {row['page_kind']: row['views'] for row in body['by_page_kind']} == {
            'today': 1, 'screen_qr': 1, 'tv': 9
        }

    def test_screens_report_the_busiest_day(self, app, client, monkeypatch):
        _use_fake_redis(monkeypatch)
        org_id, rid = _org_with_site('screens-org', 'SCN')
        self._supervisor(org_id, rid)
        token = get_token(client, email='sup@mariam.app')
        assert self._traffic(client, org_id, token, '7d')['totals']['screens'] is None

        yesterday = paris_today() - datetime.timedelta(days=1)
        db.session.add(VisitorDailyUnique(restaurant_id=rid, date=yesterday, screens=3))
        db.session.commit()
        for screen in (SCREEN_A, SCREEN_B):
            for _ in range(4):
                _track(client, 'tv', 'scn', screen=screen)

        assert self._traffic(client, org_id, token, '7d')['totals']['screens'] == 3
        assert self._traffic(client, org_id, token, '1d')['totals']['screens'] == 2

    def test_todays_visitors_are_not_counted_twice(self, app, client, monkeypatch):
        _use_fake_redis(monkeypatch)
        org_id, rid = _org_with_site('traffic-org-2', 'TRA2')
        self._supervisor(org_id, rid)

        _track(client, 'today', 'tra2')
        telemetry.close_day_uniques(app, paris_today())

        token = get_token(client, email='sup@mariam.app')
        body = self._traffic(client, org_id, token, '7d')

        assert body['totals']['unique_visitors'] == 1

    def test_the_window_total_adds_today_to_the_days_already_closed(
        self, app, client, monkeypatch
    ):
        _use_fake_redis(monkeypatch)
        org_id, rid = _org_with_site('traffic-org-4', 'TRA4')
        self._supervisor(org_id, rid)

        today = paris_today()
        for offset, count in ((1, 12), (2, 9), (3, 7)):
            db.session.add(VisitorDailyUnique(
                restaurant_id=rid,
                date=today - datetime.timedelta(days=offset),
                unique_visitors=count,
            ))
        db.session.commit()

        for agent in ('a', 'b', 'c', 'd', 'e'):
            _track(client, 'today', 'tra4', user_agent=agent)

        token = get_token(client, email='sup@mariam.app')
        window = self._traffic(client, org_id, token, '7d')
        day = self._traffic(client, org_id, token, '1d')

        assert window['totals']['unique_visitors'] == 33
        assert day['totals']['unique_visitors'] == 5

    def test_site_list_views_stay_out_of_site_totals(self, app, client, monkeypatch):
        _use_fake_redis(monkeypatch)
        org_id, rid = _org_with_site('demo', 'TRA3')
        self._supervisor(org_id, rid)

        _track(client, 'sites')
        telemetry.flush_view_counters(app)

        token = get_token(client, email='sup@mariam.app')
        body = self._traffic(client, org_id, token, '7d')

        assert body['totals']['views'] == 0
        assert body['totals']['org_root_views'] == 1
