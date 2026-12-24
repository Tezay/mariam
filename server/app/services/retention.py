"""Retention for the dashboard's own records: the audit trail and ended sessions."""
import logging
from datetime import timedelta

from ..extensions import db
from ..models import AuditLog
from ..utils.time import paris_today, utc_now_naive
from . import sessions
from .anti_abuse import env_cap
from .redis_client import acquire_job_lock

logger = logging.getLogger(__name__)

_DEFAULT_AUDIT_DAYS = 180


def purge_audit_logs(app) -> int:
    """Drop audit entries past the retention window."""
    with app.app_context():
        days = env_cap('AUDIT_RETENTION_DAYS', _DEFAULT_AUDIT_DAYS)
        cutoff = utc_now_naive() - timedelta(days=days)
        try:
            deleted = AuditLog.query.filter(AuditLog.created_at < cutoff).delete()
            db.session.commit()
        except Exception:
            db.session.rollback()
            logger.exception('Audit log purge failed')
            return 0
        return deleted


def purge_expired_sessions(app) -> int:
    with app.app_context():
        try:
            deleted = sessions.purge_expired()
            db.session.commit()
        except Exception:
            db.session.rollback()
            logger.exception('Session purge failed')
            return 0
        return deleted


def run_purge_job(app) -> None:
    year, week, _ = paris_today().isocalendar()
    if acquire_job_lock(f'mariam:retention_lock:{year}W{week}', 3600):
        purge_audit_logs(app)
        purge_expired_sessions(app)
