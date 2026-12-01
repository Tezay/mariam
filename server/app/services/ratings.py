"""How students' ratings read, for a menu or for a dish."""
from collections.abc import Mapping
from datetime import date

from flask import current_app

from ..extensions import db
from ..models import MenuVote

LIKED_RATING = 2
# A dish's share is drawn towards its site's by this many votes' worth, so that
# one or two votes cannot rank it first or last.
PRIOR_VOTES = 5
WATCH_GAP = 0.15
RELIABILITIES = ('indicative', 'first_signal', 'solid')
THRESHOLDS = (
    ('RATINGS_WATCH_VOTES', 5),
    ('RATINGS_FIRST_SIGNAL_VOTES', 10),
    ('RATINGS_SOLID_VOTES', 20),
)


def read_thresholds(env: Mapping[str, str]) -> dict[str, int]:
    """Votes a dish needs to be watched or ranked, to give a first signal, to be solid."""
    values = {name: int(env.get(name) or default) for name, default in THRESHOLDS}
    watch, signal, solid = values.values()
    if not (watch > 0 and 0 < signal <= solid):
        raise RuntimeError(f'Vote thresholds out of order: {values}')
    return values


def threshold(name: str) -> int:
    return current_app.config['RATING_THRESHOLDS'][name]


def liked_count():
    return db.func.coalesce(
        db.func.sum(db.case((MenuVote.rating >= LIKED_RATING, 1), else_=0)), 0
    )


def share(liked: int, votes: int) -> float | None:
    return round(liked / votes, 3) if votes else None


def reliability(votes: int) -> str | None:
    if not votes:
        return None
    if votes < threshold('RATINGS_FIRST_SIGNAL_VOTES'):
        return 'indicative'
    return 'first_signal' if votes < threshold('RATINGS_SOLID_VOTES') else 'solid'


def dish_reading(votes: int, liked: int, baseline: float | None) -> dict:
    """A dish's votes, read against the share of its site over the same period."""
    if not votes:
        adjusted = None
    elif baseline is None:
        adjusted = share(liked, votes)
    else:
        adjusted = round((liked + PRIOR_VOTES * baseline) / (votes + PRIOR_VOTES), 3)
    return {
        'votes': votes,
        'liked': liked,
        'adjusted': adjusted,
        'reliability': reliability(votes),
    }


def to_watch(reading: dict, baseline: float | None) -> bool:
    return (
        reading['votes'] >= threshold('RATINGS_WATCH_VOTES')
        and baseline is not None
        and reading['adjusted'] <= baseline - WATCH_GAP
    )


def site_shares(
    site_ids, start: date | None = None, end: date | None = None
) -> dict[int, float | None]:
    if not site_ids:
        return {}
    query = db.session.query(
        MenuVote.restaurant_id, db.func.count(MenuVote.id), liked_count()
    ).filter(MenuVote.restaurant_id.in_(site_ids))
    if start:
        query = query.filter(MenuVote.date >= start)
    if end:
        query = query.filter(MenuVote.date <= end)
    return {
        site_id: share(int(liked), int(votes))
        for site_id, votes, liked in query.group_by(MenuVote.restaurant_id).all()
    }


def organization_share(organization_id: int, start: date | None = None) -> float | None:
    query = db.session.query(db.func.count(MenuVote.id), liked_count()).filter(
        MenuVote.organization_id == organization_id
    )
    if start:
        query = query.filter(MenuVote.date >= start)
    votes, liked = query.one()
    return share(int(liked), int(votes))
