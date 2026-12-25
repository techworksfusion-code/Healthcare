from __future__ import annotations

from datetime import date, datetime, time, timezone
from functools import lru_cache
from zoneinfo import ZoneInfo

from .config import settings


@lru_cache
def clinic_zone() -> ZoneInfo:
    return ZoneInfo(settings.clinic_timezone)


def clinic_now() -> datetime:
    return datetime.now(clinic_zone())


def clinic_today() -> date:
    return clinic_now().date()


def clinic_day_start_utc(day: date) -> datetime:
    """Return clinic-local midnight for ``day`` as a naive UTC datetime."""
    local_midnight = datetime.combine(day, time.min, tzinfo=clinic_zone())
    return local_midnight.astimezone(timezone.utc).replace(tzinfo=None)


def utc_naive_to_clinic_date(value: datetime) -> date:
    """Convert a naive UTC timestamp (as stored) into the clinic-local date."""
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.astimezone(clinic_zone()).date()
