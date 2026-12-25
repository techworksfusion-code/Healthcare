from __future__ import annotations

from datetime import date, datetime

from app.timeutils import clinic_day_start_utc, utc_naive_to_clinic_date


def test_clinic_local_day_boundaries():
    # 15 Dec 2026 00:00 IST is 14 Dec 2026 18:30 UTC.
    assert clinic_day_start_utc(date(2026, 12, 15)) == datetime(2026, 12, 14, 18, 30)
    assert utc_naive_to_clinic_date(datetime(2026, 12, 14, 19, 0)) == date(2026, 12, 15)
    assert utc_naive_to_clinic_date(datetime(2026, 12, 14, 17, 59)) == date(2026, 12, 14)
