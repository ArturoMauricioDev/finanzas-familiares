"""Daily scheduler: month-close reminders for admins only.

Runs as its own Compose service (`python -m app.jobs.scheduler`). The job is
idempotent: notifications are unique per (family, user, type, period) and pushes
are marked with `pushed_at` once delivered.
"""

from zoneinfo import ZoneInfo

from apscheduler.schedulers.blocking import BlockingScheduler
from apscheduler.triggers.cron import CronTrigger

from app.core.config import settings
from app.core.period import previous_period, today
from app.db.session import SessionLocal
from app.services import notification_service

GRACE_LAST_DAY = 7


def run_month_close_job() -> None:
    day = today().day
    if day > GRACE_LAST_DAY:
        return

    db = SessionLocal()
    try:
        period = previous_period()
        notification_service.create_month_close_notifications_all(db, period)
        notification_service.send_pending_pushes(db)
    finally:
        db.close()


def main() -> None:
    run_month_close_job()

    scheduler = BlockingScheduler(timezone=ZoneInfo(settings.APP_TIMEZONE))
    scheduler.add_job(run_month_close_job, CronTrigger(hour=9, minute=0))
    scheduler.start()


if __name__ == "__main__":
    main()
