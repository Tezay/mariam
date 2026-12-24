"""Public and school holidays, from the official calendars."""
import pytest

from app.services import holidays
from conftest import FakeRedis, auth_headers, get_token, make_restaurant, make_user

# The suite stands in for the function; these tests want the real one.
_get_school_holidays = holidays.get_school_holidays


@pytest.fixture()
def calendar():
    return _get_school_holidays


def test_the_public_holidays_of_a_year(client, monkeypatch):
    monkeypatch.setattr(
        holidays, 'get_jours_feries', lambda year: [{'date': f'{year}-01-01', 'description': "Jour de l'An"}]
    )

    res = client.get('/v1/holidays/2026')

    assert res.get_json() == {'items': [{'date': '2026-01-01', 'description': "Jour de l'An"}]}


def test_a_year_out_of_range_or_a_silent_calendar(client, monkeypatch):
    monkeypatch.setattr(holidays, 'get_jours_feries', lambda year: None)

    assert client.get('/v1/holidays/1999').get_json()['code'] == 'year_out_of_range'
    assert client.get('/v1/holidays/2026').get_json()['code'] == 'holidays_unavailable'


def test_the_school_holidays_of_a_zone(app, client, monkeypatch):
    make_restaurant(app)
    make_user(app)
    asked = []

    def fake(year, zone):
        asked.append(zone)
        return [{'start_date': '2026-10-17', 'end_date': '2026-11-02', 'description': 'Toussaint'}]

    monkeypatch.setattr(holidays, 'get_school_holidays', fake)
    headers = auth_headers(get_token(client))

    res = client.get('/v1/school-holidays/2026?zone=C', headers=headers)

    assert res.get_json()['items'][0]['description'] == 'Toussaint'
    assert asked == ['C']
    assert client.get('/v1/school-holidays/2026?zone=D', headers=headers).status_code == 422


class _Answer:
    def __init__(self, records):
        self.records = records

    def raise_for_status(self):
        pass

    def json(self):
        return {'results': self.records}


def _record(start, end, description, population='-'):
    return {
        'start_date': start, 'end_date': end, 'description': description, 'population': population,
    }


def test_school_holidays_end_the_day_before_classes_resume(calendar, monkeypatch):
    autumn = _record('2025-10-17T22:00:00+00:00', '2025-11-02T23:00:00+00:00', 'Toussaint')
    monkeypatch.setattr(holidays.requests, 'get', lambda *_, **__: _Answer([
        autumn, autumn,
        _record('2027-05-06T22:00:00+00:00', '2027-05-06T22:00:00+00:00', 'Ascension'),
        _record('2026-07-03T22:00:00+00:00', '2026-08-30T22:00:00+00:00', 'Été', 'Enseignants'),
    ]))

    assert calendar(2026, 'A') == [
        {'start_date': '2025-10-18', 'end_date': '2025-11-02', 'description': 'Toussaint'},
        {'start_date': '2027-05-07', 'end_date': '2027-05-07', 'description': 'Ascension'},
    ]


def test_a_calendar_that_does_not_answer_is_not_asked_again_at_once(calendar, monkeypatch):
    asked = []

    def down(*_, **__):
        asked.append(1)
        raise holidays.requests.ConnectionError

    monkeypatch.setattr(holidays.requests, 'get', down)
    monkeypatch.setattr(holidays, 'get_redis', lambda store=FakeRedis(): store)

    assert (calendar(2026, 'A'), calendar(2026, 'A')) == (None, None)
    assert len(asked) == 1
