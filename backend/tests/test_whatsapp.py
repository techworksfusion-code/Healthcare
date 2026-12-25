from __future__ import annotations

from datetime import date

import pytest

from app.models import Appointment
from app.whatsapp import build_booking_receipt, normalize_whatsapp_number


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("+91 98765 43210", "919876543210"),
        ("9876543210", "919876543210"),
        ("09876543210", "919876543210"),
        ("91-98765-43210", "919876543210"),
        ("+1 (555) 123-4567", "15551234567"),
    ],
)
def test_normalize_whatsapp_number(raw, expected):
    assert normalize_whatsapp_number(raw) == expected


@pytest.mark.parametrize("raw", ["", "call me", "123"])
def test_normalize_whatsapp_number_rejects_invalid(raw):
    with pytest.raises(ValueError):
        normalize_whatsapp_number(raw)


def test_receipt_excludes_staff_notes_and_includes_booking_details():
    appointment = Appointment(
        id=42,
        name="Asha Sharma",
        phone="+91 98765 43210",
        whatsapp="+91 98765 43210",
        email="asha@example.com",
        service_slug="head-neck-oncology",
        service_title="Head & neck oncology",
        preferred_date=date(2026, 12, 20),
        internal_note="Staff-only: call after 4 pm.",
        source="website",
    )

    receipt = build_booking_receipt(appointment)

    assert "Booking confirmed" in receipt
    assert "Reference: #42" in receipt
    assert "Asha Sharma" in receipt
    assert "Head & neck oncology" in receipt
    assert "20 Dec 2026" in receipt
    assert "+91 89685 07514" in receipt
    assert "Staff-only" not in receipt
    assert "asha@example.com" not in receipt
