"""How a share of positive votes reads."""
import pytest

from app.services.ratings import dish_reading, read_thresholds, reliability, to_watch


def test_reliability_follows_the_vote_count(app):
    assert [reliability(count) for count in (0, 9, 10, 19, 20)] == [
        None, 'indicative', 'first_signal', 'first_signal', 'solid'
    ]


def test_thresholds_come_from_the_environment():
    assert read_thresholds({'RATINGS_SOLID_VOTES': '30'})['RATINGS_SOLID_VOTES'] == 30
    with pytest.raises(RuntimeError):
        read_thresholds({'RATINGS_FIRST_SIGNAL_VOTES': '25'})


def test_a_dish_without_votes_has_no_share(app):
    assert dish_reading(0, 0, 0.8)['adjusted'] is None


def test_a_dish_is_watched_well_under_its_site_with_a_signal(app):
    poor = dish_reading(10, 3, 0.8)
    assert to_watch(poor, 0.8)
    assert not to_watch(dish_reading(4, 0, 0.8), 0.8)
    assert not to_watch(dish_reading(10, 6, 0.8), 0.8)
