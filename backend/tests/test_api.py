from __future__ import annotations

from datetime import date, timedelta

from app import whatsapp as whatsapp_service
from app.database import SessionLocal
from app.models import Appointment, AppointmentStatus
from app.routers import admin as admin_router
from app.seed import seed_admin_from_settings
from app.timeutils import clinic_day_start_utc, clinic_today


def appointment_payload(**overrides):
    payload = {
        "name": "Test Patient",
        "phone": "+91 98765 43210",
        "whatsapp": "+919876543210",
        "email": "patient@example.com",
        "service_slug": "head-neck-oncology",
        "service_title": "Head & neck oncology",
        "preferred_date": (date.today() + timedelta(days=3)).isoformat(),
        "message": "Please call in the afternoon.",
        "contact_consent": True,
        "website": "",
    }
    payload.update(overrides)
    return payload


def expense_payload(**overrides):
    payload = {
        "title": "Clinic rent",
        "amount": 12000.50,
        "expense_date": clinic_today().isoformat(),
        "category": "rent",
        "payment_method": "bank_transfer",
        "vendor": "Sharma Properties",
        "reference": "RENT-2026-01",
        "notes": "Monthly clinic rent.",
    }
    payload.update(overrides)
    return payload


def test_health(client):
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_admin_dashboard_is_served(client):
    response = client.get("/admin/")
    assert response.status_code == 200
    assert "Clinic Admin" in response.text
    assert 'data-view="profile"' in response.text
    assert 'id="profile-form"' in response.text


def test_login_and_me(client):
    response = client.post(
        "/api/auth/login",
        data={"username": "ADMIN@clinic.local", "password": "test-password-123"},
    )
    assert response.status_code == 200, response.text
    token = response.json()["access_token"]

    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    assert me.json()["email"] == "admin@clinic.local"


def test_login_rejects_bad_password(client):
    response = client.post(
        "/api/auth/login",
        data={"username": "admin@clinic.local", "password": "wrong-password"},
    )
    assert response.status_code == 401


def test_appointments_require_auth(client):
    assert client.get("/api/admin/appointments").status_code == 401
    assert client.get("/api/admin/stats").status_code == 401


def test_create_appointment(client):
    response = client.post("/api/appointments", json=appointment_payload())
    assert response.status_code == 201, response.text
    body = response.json()
    assert body["id"] > 0
    assert body["status"] == "new"


def test_create_appointment_requires_consent(client):
    response = client.post(
        "/api/appointments", json=appointment_payload(contact_consent=False)
    )
    assert response.status_code == 422


def test_create_appointment_rejects_past_date(client):
    response = client.post(
        "/api/appointments",
        json=appointment_payload(
            preferred_date=(date.today() - timedelta(days=1)).isoformat()
        ),
    )
    assert response.status_code == 422


def test_create_appointment_rejects_invalid_phone(client):
    response = client.post(
        "/api/appointments", json=appointment_payload(phone="call me maybe")
    )
    assert response.status_code == 422


def test_honeypot_is_silently_discarded(client, auth_headers):
    before = client.get(
        "/api/admin/appointments", headers=auth_headers
    ).json()["total"]

    response = client.post(
        "/api/appointments",
        json=appointment_payload(name="Spam Bot", website="https://spam.example"),
    )
    assert response.status_code == 201
    assert response.json()["id"] == 0

    after = client.get("/api/admin/appointments", headers=auth_headers).json()["total"]
    assert after == before


def test_list_search_update_and_stats(client, auth_headers):
    created = client.post(
        "/api/appointments", json=appointment_payload(name="Unique Search Name")
    ).json()

    listing = client.get(
        "/api/admin/appointments",
        params={"q": "Unique Search Name"},
        headers=auth_headers,
    )
    assert listing.status_code == 200
    data = listing.json()
    assert data["total"] == 1
    assert data["items"][0]["id"] == created["id"]

    updated = client.patch(
        f"/api/admin/appointments/{created['id']}",
        json={"status": "contacted", "internal_note": "Called patient."},
        headers=auth_headers,
    )
    assert updated.status_code == 200
    assert updated.json()["status"] == "contacted"
    assert updated.json()["internal_note"] == "Called patient."

    stats = client.get("/api/admin/stats", headers=auth_headers)
    assert stats.status_code == 200
    assert stats.json()["contacted"] >= 1
    assert stats.json()["total"] >= 1


def test_filter_by_status(client, auth_headers):
    response = client.get(
        "/api/admin/appointments",
        params={"status": "new"},
        headers=auth_headers,
    )
    assert response.status_code == 200
    assert all(item["status"] == "new" for item in response.json()["items"])


def test_delete_appointment(client, auth_headers):
    created = client.post(
        "/api/appointments", json=appointment_payload(name="Delete Me")
    ).json()

    deleted = client.delete(
        f"/api/admin/appointments/{created['id']}", headers=auth_headers
    )
    assert deleted.status_code == 204

    missing = client.get(
        f"/api/admin/appointments/{created['id']}", headers=auth_headers
    )
    assert missing.status_code == 404


def test_sort_by_name(client, auth_headers):
    response = client.get(
        "/api/admin/appointments",
        params={"sort": "name_asc", "limit": 100},
        headers=auth_headers,
    )
    assert response.status_code == 200
    names = [item["name"].lower() for item in response.json()["items"]]
    assert names == sorted(names)


def test_analytics(client, auth_headers):
    response = client.get(
        "/api/admin/analytics", params={"days": 30}, headers=auth_headers
    )
    assert response.status_code == 200, response.text
    data = response.json()
    assert data["days"] == 30
    assert len(data["daily"]) == 30
    assert sum(item["count"] for item in data["statuses"]) == data["totals"]["total"]
    assert 0 <= data["totals"]["conversion_rate"] <= 100
    assert data["period_start"] <= data["period_end"]


def test_export_csv(client, auth_headers):
    client.post(
        "/api/appointments",
        json=appointment_payload(name="=CSV Injection", email="csv@example.com"),
    )

    response = client.get("/api/admin/appointments/export.csv", headers=auth_headers)
    assert response.status_code == 200, response.text
    assert response.headers["content-type"].startswith("text/csv")
    assert "Reference" in response.text
    assert "'=CSV Injection" in response.text
    assert "Internal note" in response.text


def test_confirm_booking_sends_receipt(client, auth_headers, monkeypatch):
    created = client.post(
        "/api/appointments",
        json=appointment_payload(
            name="Receipt Patient",
            whatsapp="+91 98765 43210",
        ),
    ).json()

    sent: dict[str, str] = {}

    async def fake_send_text(recipient: str, text: str):
        sent["recipient"] = recipient
        sent["text"] = text
        return {"message_id": "wamid.test-receipt", "to": f"{recipient}@s.whatsapp.net"}

    monkeypatch.setattr(admin_router.whatsapp_service, "send_text", fake_send_text)

    response = client.post(
        f"/api/admin/appointments/{created['id']}/confirm",
        headers=auth_headers,
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["appointment"]["status"] == "scheduled"
    assert body["appointment"]["internal_note"] is None
    assert body["receipt"]["status"] == "sent"
    assert body["receipt"]["message_id"] == "wamid.test-receipt"
    assert body["receipt"]["recipient"] == "919876543210"
    assert sent["recipient"] == "919876543210"
    assert "Booking confirmed" in sent["text"]
    assert "Receipt Patient" in sent["text"]

    receipt = client.get(
        f"/api/admin/appointments/{created['id']}/receipt",
        headers=auth_headers,
    )
    assert receipt.status_code == 200
    assert receipt.json()["status"] == "sent"
    assert receipt.json()["message_id"] == "wamid.test-receipt"


def test_resending_receipt_does_not_downgrade_completed_booking(
    client, auth_headers, monkeypatch
):
    created = client.post(
        "/api/appointments",
        json=appointment_payload(name="Completed Receipt Patient"),
    ).json()
    client.patch(
        f"/api/admin/appointments/{created['id']}",
        json={"status": "completed"},
        headers=auth_headers,
    ).raise_for_status()

    async def fake_send_text(recipient: str, _text: str):
        return {"message_id": "wamid.completed-receipt", "to": recipient}

    monkeypatch.setattr(admin_router.whatsapp_service, "send_text", fake_send_text)

    response = client.post(
        f"/api/admin/appointments/{created['id']}/confirm",
        headers=auth_headers,
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["appointment"]["status"] == "completed"
    assert body["receipt"]["status"] == "sent"
    assert body["receipt"]["message_id"] == "wamid.completed-receipt"


def test_confirm_booking_failure_records_failed_receipt(
    client, auth_headers, monkeypatch
):
    created = client.post(
        "/api/appointments",
        json=appointment_payload(name="Failed Receipt Patient"),
    ).json()

    async def failing_send_text(_recipient: str, _text: str):
        raise whatsapp_service.WhatsAppServiceError(
            "WhatsApp is not connected. Pair the clinic phone first.", 503
        )

    monkeypatch.setattr(admin_router.whatsapp_service, "send_text", failing_send_text)

    response = client.post(
        f"/api/admin/appointments/{created['id']}/confirm",
        headers=auth_headers,
    )
    assert response.status_code == 503
    assert "not connected" in response.json()["detail"]

    appointment = client.get(
        f"/api/admin/appointments/{created['id']}", headers=auth_headers
    )
    assert appointment.status_code == 200
    assert appointment.json()["status"] == "new"

    receipt = client.get(
        f"/api/admin/appointments/{created['id']}/receipt",
        headers=auth_headers,
    )
    assert receipt.status_code == 200
    assert receipt.json()["status"] == "failed"
    assert "not connected" in receipt.json()["error"]


def test_cancelled_booking_cannot_be_confirmed(client, auth_headers):
    created = client.post(
        "/api/appointments",
        json=appointment_payload(name="Cancelled Receipt Patient"),
    ).json()
    client.patch(
        f"/api/admin/appointments/{created['id']}",
        json={"status": "cancelled"},
        headers=auth_headers,
    ).raise_for_status()

    response = client.post(
        f"/api/admin/appointments/{created['id']}/confirm",
        headers=auth_headers,
    )
    assert response.status_code == 409
    assert "Cancelled" in response.json()["detail"]


def test_whatsapp_status_reports_offline_worker(client, auth_headers):
    response = client.get("/api/admin/whatsapp/status", headers=auth_headers)
    assert response.status_code == 200, response.text
    data = response.json()
    assert data["enabled"] is True
    assert data["configured"] is True
    assert data["reachable"] is False
    assert data["connected"] is False
    assert data["status"] == "unreachable"
    assert data["message"]
    assert "WhatsApp worker" in data["message"]


def test_expenses_require_auth(client):
    assert client.get("/api/admin/expenses").status_code == 401
    assert client.get("/api/admin/expenses/analytics").status_code == 401
    assert client.post("/api/admin/expenses", json=expense_payload()).status_code == 401


def test_expense_crud_filters_and_analytics(client, auth_headers):
    today = clinic_today()
    previous_month_date = today.replace(day=1) - timedelta(days=1)
    before = client.get(
        "/api/admin/expenses/analytics",
        params={"days": 365},
        headers=auth_headers,
    ).json()
    before_categories = {
        item["category"]: item["total"] for item in before["categories"]
    }

    first = client.post(
        "/api/admin/expenses", json=expense_payload(), headers=auth_headers
    )
    assert first.status_code == 201, first.text
    first_body = first.json()
    assert first_body["amount"] == 12000.5
    assert first_body["category"] == "rent"

    second = client.post(
        "/api/admin/expenses",
        json=expense_payload(
            title="Surgical supplies",
            amount=3450,
            expense_date=today.isoformat(),
            category="supplies",
            payment_method="card",
            vendor="MedSupply Co.",
            reference="INV-2048",
            notes=None,
        ),
        headers=auth_headers,
    )
    assert second.status_code == 201, second.text

    previous = client.post(
        "/api/admin/expenses",
        json=expense_payload(
            title="Previous month utilities",
            amount=5000,
            expense_date=previous_month_date.isoformat(),
            category="utilities",
            payment_method="upi",
            vendor="State Electricity Board",
            reference=None,
            notes=None,
        ),
        headers=auth_headers,
    )
    assert previous.status_code == 201, previous.text

    listed = client.get(
        "/api/admin/expenses",
        params={"q": "Clinic rent"},
        headers=auth_headers,
    )
    assert listed.status_code == 200, listed.text
    listing = listed.json()
    assert listing["total"] == 1
    assert listing["items"][0]["id"] == first_body["id"]
    assert listing["total_amount"] == 12000.5

    by_category = client.get(
        "/api/admin/expenses",
        params={"category": "supplies", "payment_method": "card"},
        headers=auth_headers,
    )
    assert by_category.status_code == 200
    assert by_category.json()["total"] == 1
    assert by_category.json()["items"][0]["title"] == "Surgical supplies"

    by_date = client.get(
        "/api/admin/expenses",
        params={"date_from": today.isoformat(), "date_to": today.isoformat()},
        headers=auth_headers,
    )
    assert by_date.status_code == 200
    assert by_date.json()["total"] == 2

    sorted_by_amount = client.get(
        "/api/admin/expenses",
        params={"sort": "amount_asc"},
        headers=auth_headers,
    )
    assert sorted_by_amount.status_code == 200
    amounts = [item["amount"] for item in sorted_by_amount.json()["items"]]
    assert amounts == sorted(amounts)

    updated = client.patch(
        f"/api/admin/expenses/{first_body['id']}",
        json={"amount": 12500.75, "notes": "Revised rent invoice."},
        headers=auth_headers,
    )
    assert updated.status_code == 200, updated.text
    assert updated.json()["amount"] == 12500.75
    assert updated.json()["notes"] == "Revised rent invoice."

    analytics = client.get(
        "/api/admin/expenses/analytics",
        params={"days": 365},
        headers=auth_headers,
    )
    assert analytics.status_code == 200, analytics.text
    data = analytics.json()
    assert data["days"] == 365
    assert data["current_month_total"] == round(
        before["current_month_total"] + 15950.75, 2
    )
    assert data["current_month_count"] == before["current_month_count"] + 2
    assert data["previous_month_total"] == round(
        before["previous_month_total"] + 5000.0, 2
    )
    assert data["previous_month_count"] == before["previous_month_count"] + 1
    assert data["period_total"] == round(before["period_total"] + 20950.75, 2)
    assert data["all_time_total"] == round(before["all_time_total"] + 20950.75, 2)
    assert data["all_time_count"] == before["all_time_count"] + 3
    assert len(data["monthly"]) == 6
    assert data["monthly"][-1]["total"] == data["current_month_total"]
    categories = {item["category"]: item["total"] for item in data["categories"]}
    assert categories["rent"] == round(before_categories.get("rent", 0) + 12500.75, 2)
    assert categories["supplies"] == round(
        before_categories.get("supplies", 0) + 3450.0, 2
    )
    assert categories["utilities"] == round(
        before_categories.get("utilities", 0) + 5000.0, 2
    )
    assert data["top_category"] in categories
    assert {"bank_transfer", "card", "upi"}.issubset(
        {item["payment_method"] for item in data["payment_methods"]}
    )

    deleted = client.delete(
        f"/api/admin/expenses/{first_body['id']}", headers=auth_headers
    )
    assert deleted.status_code == 204
    missing = client.get(
        f"/api/admin/expenses/{first_body['id']}", headers=auth_headers
    )
    assert missing.status_code == 404


def test_expense_export_quotes_formulas(client, auth_headers):
    created = client.post(
        "/api/admin/expenses",
        json=expense_payload(
            title="=CSV Expense",
            amount=999.99,
            category="other",
            payment_method="cash",
            vendor="@Vendor",
            reference="+REF-1",
            notes="-formula",
        ),
        headers=auth_headers,
    )
    assert created.status_code == 201, created.text

    response = client.get(
        "/api/admin/expenses/export.csv",
        params={"q": "CSV Expense"},
        headers=auth_headers,
    )
    assert response.status_code == 200, response.text
    assert response.headers["content-type"].startswith("text/csv")
    assert "Expense ID" in response.text
    assert "Amount (INR)" in response.text
    assert "'=CSV Expense" in response.text
    assert "'@Vendor" in response.text
    assert "'+REF-1" in response.text
    assert "'-formula" in response.text
    assert "999.99" in response.text


def test_expense_validation(client, auth_headers):
    tomorrow = (clinic_today() + timedelta(days=1)).isoformat()

    future = client.post(
        "/api/admin/expenses",
        json=expense_payload(expense_date=tomorrow),
        headers=auth_headers,
    )
    assert future.status_code == 422

    zero = client.post(
        "/api/admin/expenses",
        json=expense_payload(amount=0),
        headers=auth_headers,
    )
    assert zero.status_code == 422

    bad_category = client.post(
        "/api/admin/expenses",
        json=expense_payload(category="not-a-category"),
        headers=auth_headers,
    )
    assert bad_category.status_code == 422

    bad_range = client.get(
        "/api/admin/expenses",
        params={
            "date_from": clinic_today().isoformat(),
            "date_to": (clinic_today() - timedelta(days=1)).isoformat(),
        },
        headers=auth_headers,
    )
    assert bad_range.status_code == 422

    created = client.post(
        "/api/admin/expenses", json=expense_payload(), headers=auth_headers
    ).json()
    null_title = client.patch(
        f"/api/admin/expenses/{created['id']}",
        json={"title": None},
        headers=auth_headers,
    )
    assert null_title.status_code == 422


def test_appointment_date_filters_pagination_and_filtered_export(
    client, auth_headers
):
    today = clinic_today()
    names = [
        "Boundary before",
        "Boundary start",
        "Boundary end",
        "Boundary after",
    ]
    created = [
        client.post(
            "/api/appointments",
            json=appointment_payload(name=name),
        ).json()
        for name in names
    ]

    start = clinic_day_start_utc(today)
    timestamps = [
        start - timedelta(seconds=1),
        start,
        start + timedelta(days=1, seconds=-1),
        start + timedelta(days=1),
    ]
    with SessionLocal() as db:
        for index, (item, timestamp) in enumerate(zip(created, timestamps)):
            appointment = db.get(Appointment, item["id"])
            assert appointment is not None
            appointment.created_at = timestamp
            appointment.updated_at = timestamp
            if index in (0, 2):
                appointment.status = AppointmentStatus.contacted
        db.commit()

    today_only = client.get(
        "/api/admin/appointments",
        params={
            "q": "Boundary",
            "date_from": today.isoformat(),
            "date_to": today.isoformat(),
        },
        headers=auth_headers,
    )
    assert today_only.status_code == 200, today_only.text
    assert today_only.json()["total"] == 2
    assert {item["name"] for item in today_only.json()["items"]} == {
        "Boundary start",
        "Boundary end",
    }

    combined = client.get(
        "/api/admin/appointments",
        params={
            "status": "contacted",
            "q": "Boundary",
            "date_from": today.isoformat(),
            "date_to": today.isoformat(),
        },
        headers=auth_headers,
    )
    assert combined.status_code == 200, combined.text
    assert [item["name"] for item in combined.json()["items"]] == ["Boundary end"]

    page = client.get(
        "/api/admin/appointments",
        params={"q": "Boundary", "sort": "created_asc", "limit": 2, "offset": 1},
        headers=auth_headers,
    )
    assert page.status_code == 200, page.text
    assert page.json()["total"] == 4
    assert [item["name"] for item in page.json()["items"]] == [
        "Boundary start",
        "Boundary end",
    ]

    exported = client.get(
        "/api/admin/appointments/export.csv",
        params={
            "status": "contacted",
            "q": "Boundary",
            "date_from": today.isoformat(),
            "date_to": today.isoformat(),
        },
        headers=auth_headers,
    )
    assert exported.status_code == 200, exported.text
    assert "Boundary end" in exported.text
    assert "Boundary before" not in exported.text
    assert "Boundary start" not in exported.text

    invalid_range = {
        "q": "Boundary",
        "date_from": today.isoformat(),
        "date_to": (today - timedelta(days=1)).isoformat(),
    }
    assert (
        client.get(
            "/api/admin/appointments",
            params=invalid_range,
            headers=auth_headers,
        ).status_code
        == 422
    )
    assert (
        client.get(
            "/api/admin/appointments/export.csv",
            params=invalid_range,
            headers=auth_headers,
        ).status_code
        == 422
    )


def test_expense_filters_sort_pagination_and_filtered_export(client, auth_headers):
    today = clinic_today()
    records = [
        {
            "title": "FILTER-ONLY rent record",
            "amount": 100,
            "expense_date": (today - timedelta(days=2)).isoformat(),
            "category": "rent",
            "payment_method": "cash",
            "vendor": "Filter Vendor A",
        },
        {
            "title": "FILTER-ONLY supplies record",
            "amount": 300,
            "expense_date": (today - timedelta(days=1)).isoformat(),
            "category": "supplies",
            "payment_method": "card",
            "vendor": "Filter Vendor B",
        },
        {
            "title": "FILTER-ONLY utilities record",
            "amount": 200,
            "expense_date": today.isoformat(),
            "category": "utilities",
            "payment_method": "upi",
            "vendor": "Filter Vendor C",
        },
    ]
    created = [
        client.post(
            "/api/admin/expenses",
            json=expense_payload(**record),
            headers=auth_headers,
        ).json()
        for record in records
    ]

    category_and_payment = client.get(
        "/api/admin/expenses",
        params={
            "q": "FILTER-ONLY",
            "category": "supplies",
            "payment_method": "card",
        },
        headers=auth_headers,
    )
    assert category_and_payment.status_code == 200, category_and_payment.text
    assert category_and_payment.json()["total"] == 1
    assert category_and_payment.json()["items"][0]["id"] == created[1]["id"]

    date_range = client.get(
        "/api/admin/expenses",
        params={
            "q": "FILTER-ONLY",
            "date_from": (today - timedelta(days=1)).isoformat(),
            "date_to": today.isoformat(),
        },
        headers=auth_headers,
    )
    assert date_range.status_code == 200, date_range.text
    assert {item["id"] for item in date_range.json()["items"]} == {
        created[1]["id"],
        created[2]["id"],
    }

    for sort, expected_ids in (
        ("date_asc", [created[0]["id"], created[1]["id"], created[2]["id"]]),
        ("date_desc", [created[2]["id"], created[1]["id"], created[0]["id"]]),
        ("amount_asc", [created[0]["id"], created[2]["id"], created[1]["id"]]),
        ("amount_desc", [created[1]["id"], created[2]["id"], created[0]["id"]]),
        ("created_desc", [created[2]["id"], created[1]["id"], created[0]["id"]]),
    ):
        response = client.get(
            "/api/admin/expenses",
            params={"q": "FILTER-ONLY", "sort": sort},
            headers=auth_headers,
        )
        assert response.status_code == 200, response.text
        assert [item["id"] for item in response.json()["items"]] == expected_ids

    page = client.get(
        "/api/admin/expenses",
        params={"q": "FILTER-ONLY", "sort": "date_asc", "limit": 1, "offset": 1},
        headers=auth_headers,
    )
    assert page.status_code == 200, page.text
    assert page.json()["total"] == 3
    assert [item["id"] for item in page.json()["items"]] == [created[1]["id"]]

    exported = client.get(
        "/api/admin/expenses/export.csv",
        params={
            "q": "FILTER-ONLY",
            "category": "supplies",
            "payment_method": "card",
        },
        headers=auth_headers,
    )
    assert exported.status_code == 200, exported.text
    assert "FILTER-ONLY supplies record" in exported.text
    assert "FILTER-ONLY rent record" not in exported.text
    assert "FILTER-ONLY utilities record" not in exported.text


def test_admin_can_update_own_profile_and_password(client, auth_headers):
    invalid_password = client.patch(
        "/api/auth/me",
        json={
            "full_name": "Changed Admin",
            "current_password": "wrong-password",
        },
        headers=auth_headers,
    )
    assert invalid_password.status_code == 403

    mismatch = client.patch(
        "/api/auth/me",
        json={
            "full_name": "Changed Admin",
            "current_password": "test-password-123",
            "new_password": "new-profile-password-123",
            "confirm_password": "different-password-123",
        },
        headers=auth_headers,
    )
    assert mismatch.status_code == 422

    updated = client.patch(
        "/api/auth/me",
        json={
            "full_name": "Profile Test Admin",
            "email": "PROFILE.CHANGED@example.com",
            "current_password": "test-password-123",
        },
        headers=auth_headers,
    )
    assert updated.status_code == 200, updated.text
    data = updated.json()
    assert data["admin"]["full_name"] == "Profile Test Admin"
    assert data["admin"]["email"] == "profile.changed@example.com"
    assert data["admin"]["is_active"] is True

    new_headers = {
        "Authorization": f"Bearer {data['session']['access_token']}"
    }
    assert client.get("/api/auth/me", headers=new_headers).status_code == 200
    assert client.get("/api/auth/me", headers=auth_headers).status_code == 401

    seed_admin_from_settings()
    old_config_login = client.post(
        "/api/auth/login",
        data={
            "username": "admin@clinic.local",
            "password": "test-password-123",
        },
    )
    assert old_config_login.status_code == 401

    password_updated = client.patch(
        "/api/auth/me",
        json={
            "full_name": "Profile Test Admin",
            "email": "profile.changed@example.com",
            "current_password": "test-password-123",
            "new_password": "new-profile-password-123",
            "confirm_password": "new-profile-password-123",
        },
        headers=new_headers,
    )
    assert password_updated.status_code == 200, password_updated.text

    old_password_login = client.post(
        "/api/auth/login",
        data={
            "username": "profile.changed@example.com",
            "password": "test-password-123",
        },
    )
    assert old_password_login.status_code == 401
    new_password_login = client.post(
        "/api/auth/login",
        data={
            "username": "profile.changed@example.com",
            "password": "new-profile-password-123",
        },
    )
    assert new_password_login.status_code == 200

