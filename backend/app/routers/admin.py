from __future__ import annotations

import csv
import logging
from collections import Counter
from datetime import date, timedelta
from io import StringIO
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from fastapi.responses import StreamingResponse
from sqlalchemy import delete, func, or_, select
from sqlalchemy.orm import Session

from .. import whatsapp as whatsapp_service
from ..database import get_db
from ..deps import get_current_admin
from ..models import Appointment, AppointmentStatus, WhatsAppReceipt, utcnow
from ..schemas import (
    AdminStats,
    AnalyticsOut,
    AnalyticsTotals,
    AppointmentConfirmOut,
    AppointmentList,
    AppointmentOut,
    AppointmentUpdate,
    DailyPoint,
    ServiceCount,
    StatusCount,
    WhatsAppReceiptOut,
    WhatsAppStatusOut,
)
from ..timeutils import (
    clinic_day_start_utc,
    clinic_today,
    utc_naive_to_clinic_date,
)

router = APIRouter(
    prefix="/admin",
    tags=["admin"],
    dependencies=[Depends(get_current_admin)],
)

logger = logging.getLogger(__name__)

SortOption = Literal["created_desc", "created_asc", "name_asc", "status"]


def get_appointment_or_404(appointment_id: int, db: Session) -> Appointment:
    appointment = db.get(Appointment, appointment_id)
    if appointment is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Appointment not found"
        )
    return appointment


def get_latest_receipt(
    appointment_id: int, db: Session
) -> WhatsAppReceipt | None:
    return db.scalar(
        select(WhatsAppReceipt)
        .where(WhatsAppReceipt.appointment_id == appointment_id)
        .order_by(WhatsAppReceipt.id.desc())
        .limit(1)
    )


def apply_appointment_filters(
    statement,
    status_filter: AppointmentStatus | None,
    q: str | None,
    date_from: date | None,
    date_to: date | None,
):
    if date_from is not None and date_to is not None and date_from > date_to:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="The start date cannot be after the end date.",
        )

    if status_filter is not None:
        statement = statement.where(Appointment.status == status_filter)

    if q and q.strip():
        term = f"%{q.strip()}%"
        statement = statement.where(
            or_(
                Appointment.name.ilike(term),
                Appointment.phone.ilike(term),
                Appointment.email.ilike(term),
                Appointment.service_title.ilike(term),
                Appointment.service_slug.ilike(term),
            )
        )

    if date_from is not None:
        statement = statement.where(
            Appointment.created_at >= clinic_day_start_utc(date_from)
        )
    if date_to is not None:
        statement = statement.where(
            Appointment.created_at
            < clinic_day_start_utc(date_to + timedelta(days=1))
        )

    return statement


def apply_sort(statement, sort: SortOption):
    if sort == "created_asc":
        return statement.order_by(Appointment.created_at.asc(), Appointment.id.asc())
    if sort == "name_asc":
        return statement.order_by(
            func.lower(Appointment.name).asc(), Appointment.created_at.desc()
        )
    if sort == "status":
        return statement.order_by(
            Appointment.status.asc(), Appointment.created_at.desc()
        )
    return statement.order_by(Appointment.created_at.desc(), Appointment.id.desc())


def csv_safe(value: object) -> str:
    """Neutralize spreadsheet formula prefixes in exported CSV cells."""
    if value is None:
        return ""
    text = str(value)
    if text.startswith(("=", "+", "-", "@", "\t", "\r")):
        return "'" + text
    return text


@router.get("/appointments", response_model=AppointmentList)
def list_appointments(
    db: Annotated[Session, Depends(get_db)],
    status_filter: Annotated[
        AppointmentStatus | None, Query(alias="status")
    ] = None,
    q: Annotated[str | None, Query(max_length=120)] = None,
    date_from: Annotated[date | None, Query()] = None,
    date_to: Annotated[date | None, Query()] = None,
    sort: Annotated[SortOption, Query()] = "created_desc",
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> AppointmentList:
    statement = apply_appointment_filters(
        select(Appointment), status_filter, q, date_from, date_to
    )

    total = db.scalar(select(func.count()).select_from(statement.subquery())) or 0
    items = db.scalars(
        apply_sort(statement, sort).limit(limit).offset(offset)
    ).all()

    return AppointmentList(items=items, total=total, limit=limit, offset=offset)


@router.get("/appointments/export.csv")
def export_appointments(
    db: Annotated[Session, Depends(get_db)],
    status_filter: Annotated[
        AppointmentStatus | None, Query(alias="status")
    ] = None,
    q: Annotated[str | None, Query(max_length=120)] = None,
    date_from: Annotated[date | None, Query()] = None,
    date_to: Annotated[date | None, Query()] = None,
) -> StreamingResponse:
    statement = apply_appointment_filters(
        select(Appointment), status_filter, q, date_from, date_to
    ).order_by(Appointment.created_at.desc(), Appointment.id.desc())
    appointments = db.scalars(statement).all()

    buffer = StringIO()
    buffer.write("\ufeff")  # UTF-8 BOM so Excel opens the file correctly.
    writer = csv.writer(buffer)
    writer.writerow(
        [
            "Reference",
            "Submitted (UTC)",
            "Name",
            "Phone",
            "WhatsApp",
            "Email",
            "Area of care",
            "Preferred date",
            "Status",
            "Patient note",
            "Internal note",
        ]
    )
    for appointment in appointments:
        writer.writerow(
            [
                appointment.id,
                appointment.created_at.isoformat(timespec="seconds"),
                csv_safe(appointment.name),
                csv_safe(appointment.phone),
                csv_safe(appointment.whatsapp),
                csv_safe(appointment.email),
                csv_safe(appointment.service_title or appointment.service_slug),
                appointment.preferred_date.isoformat()
                if appointment.preferred_date
                else "",
                appointment.status.value,
                csv_safe(appointment.message),
                csv_safe(appointment.internal_note),
            ]
        )

    filename = f"appointments-{utcnow().date().isoformat()}.csv"
    return StreamingResponse(
        iter([buffer.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/appointments/{appointment_id}", response_model=AppointmentOut)
def get_appointment(
    appointment_id: int,
    db: Annotated[Session, Depends(get_db)],
) -> Appointment:
    return get_appointment_or_404(appointment_id, db)


@router.get(
    "/appointments/{appointment_id}/receipt",
    response_model=WhatsAppReceiptOut | None,
)
def get_appointment_receipt(
    appointment_id: int,
    db: Annotated[Session, Depends(get_db)],
) -> WhatsAppReceipt | None:
    get_appointment_or_404(appointment_id, db)
    return get_latest_receipt(appointment_id, db)


@router.post(
    "/appointments/{appointment_id}/confirm",
    response_model=AppointmentConfirmOut,
)
async def confirm_appointment(
    appointment_id: int,
    db: Annotated[Session, Depends(get_db)],
) -> AppointmentConfirmOut:
    appointment = get_appointment_or_404(appointment_id, db)
    if appointment.status == AppointmentStatus.cancelled:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cancelled requests cannot be confirmed.",
        )

    try:
        recipient = whatsapp_service.normalize_whatsapp_number(appointment.whatsapp)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)
        ) from exc

    try:
        receipt_text = whatsapp_service.build_booking_receipt(appointment)
        result = await whatsapp_service.send_text(recipient, receipt_text)
    except whatsapp_service.WhatsAppServiceError as exc:
        logger.warning(
            "WhatsApp receipt failed for appointment %s: %s",
            appointment.id,
            exc,
        )
        failed_receipt = WhatsAppReceipt(
            appointment_id=appointment.id,
            recipient=recipient,
            status="failed",
            error=str(exc)[:500],
            sent_at=None,
        )
        db.add(failed_receipt)
        db.commit()
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc

    sent_at = utcnow()
    newly_confirmed = appointment.status in (
        AppointmentStatus.new,
        AppointmentStatus.contacted,
    )
    receipt = WhatsAppReceipt(
        appointment_id=appointment.id,
        recipient=recipient,
        status="sent",
        message_id=(
            str(result["message_id"])[:160]
            if isinstance(result.get("message_id"), str)
            else None
        ),
        error=None,
        sent_at=sent_at,
    )
    if newly_confirmed:
        appointment.status = AppointmentStatus.scheduled

    db.add(receipt)
    db.commit()
    db.refresh(appointment)
    db.refresh(receipt)
    logger.info("WhatsApp receipt sent for appointment %s", appointment.id)

    return AppointmentConfirmOut(
        appointment=AppointmentOut.model_validate(appointment),
        receipt=WhatsAppReceiptOut.model_validate(receipt),
        message=(
            "Booking confirmed. WhatsApp receipt sent."
            if newly_confirmed
            else "WhatsApp receipt sent."
        ),
    )


@router.patch("/appointments/{appointment_id}", response_model=AppointmentOut)
def update_appointment(
    appointment_id: int,
    payload: AppointmentUpdate,
    db: Annotated[Session, Depends(get_db)],
) -> Appointment:
    appointment = get_appointment_or_404(appointment_id, db)
    changes = payload.model_dump(exclude_unset=True)

    if changes.get("status") is not None:
        appointment.status = changes["status"]
    if "internal_note" in changes:
        appointment.internal_note = changes["internal_note"]

    db.commit()
    db.refresh(appointment)
    return appointment


@router.delete(
    "/appointments/{appointment_id}", status_code=status.HTTP_204_NO_CONTENT
)
def delete_appointment(
    appointment_id: int,
    db: Annotated[Session, Depends(get_db)],
) -> Response:
    appointment = get_appointment_or_404(appointment_id, db)
    db.execute(
        delete(WhatsAppReceipt).where(
            WhatsAppReceipt.appointment_id == appointment_id
        )
    )
    db.delete(appointment)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/whatsapp/status", response_model=WhatsAppStatusOut)
async def whatsapp_status() -> WhatsAppStatusOut:
    return WhatsAppStatusOut(**await whatsapp_service.get_status())


@router.post("/whatsapp/pair", response_model=WhatsAppStatusOut)
async def whatsapp_start_pairing() -> WhatsAppStatusOut:
    try:
        return WhatsAppStatusOut(**await whatsapp_service.start_pairing())
    except whatsapp_service.WhatsAppServiceError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc


@router.get("/stats", response_model=AdminStats)
def stats(db: Annotated[Session, Depends(get_db)]) -> AdminStats:
    counts = {appointment_status.value: 0 for appointment_status in AppointmentStatus}
    rows = db.execute(
        select(Appointment.status, func.count()).group_by(Appointment.status)
    ).all()

    for status_value, count in rows:
        key = (
            status_value.value
            if isinstance(status_value, AppointmentStatus)
            else str(status_value)
        )
        counts[key] = count

    cutoff = clinic_day_start_utc(clinic_today() - timedelta(days=6))
    recent = (
        db.scalar(
            select(func.count())
            .select_from(Appointment)
            .where(Appointment.created_at >= cutoff)
        )
        or 0
    )

    return AdminStats(
        total=sum(counts.values()),
        created_last_7_days=recent,
        **counts,
    )


@router.get("/analytics", response_model=AnalyticsOut)
def analytics(
    db: Annotated[Session, Depends(get_db)],
    days: Annotated[int, Query(ge=7, le=90)] = 14,
) -> AnalyticsOut:
    today = clinic_today()
    start_date = today - timedelta(days=days - 1)
    start_dt = clinic_day_start_utc(start_date)
    end_dt = clinic_day_start_utc(today + timedelta(days=1))

    rows = db.execute(
        select(
            Appointment.created_at,
            Appointment.status,
            Appointment.service_slug,
            Appointment.service_title,
        ).where(
            Appointment.created_at >= start_dt,
            Appointment.created_at < end_dt,
        )
    ).all()

    daily_map = {
        start_date + timedelta(days=offset): {"total": 0, "new": 0}
        for offset in range(days)
    }
    status_counts = {item.value: 0 for item in AppointmentStatus}
    service_counts: Counter[str] = Counter()

    for created_at, appointment_status, slug, title in rows:
        day = utc_naive_to_clinic_date(created_at)
        if day in daily_map:
            daily_map[day]["total"] += 1
            if appointment_status == AppointmentStatus.new:
                daily_map[day]["new"] += 1

        key = (
            appointment_status.value
            if isinstance(appointment_status, AppointmentStatus)
            else str(appointment_status)
        )
        status_counts[key] = status_counts.get(key, 0) + 1

        label = (title or slug or "Unspecified").strip()
        service_counts[label] += 1

    previous_start = clinic_day_start_utc(start_date - timedelta(days=days))
    previous_total = (
        db.scalar(
            select(func.count())
            .select_from(Appointment)
            .where(
                Appointment.created_at >= previous_start,
                Appointment.created_at < start_dt,
            )
        )
        or 0
    )

    period_total = len(rows)
    if previous_total:
        change_percent = round(
            ((period_total - previous_total) / previous_total) * 100, 1
        )
    else:
        change_percent = 100.0 if period_total else 0.0

    scheduled_count = status_counts.get("scheduled", 0) + status_counts.get(
        "completed", 0
    )
    conversion_rate = (
        round((scheduled_count / period_total) * 100, 1) if period_total else 0.0
    )

    return AnalyticsOut(
        days=days,
        period_start=start_date,
        period_end=today,
        totals=AnalyticsTotals(
            total=period_total,
            new=status_counts.get("new", 0),
            previous_total=previous_total,
            change_percent=change_percent,
            conversion_rate=conversion_rate,
            pending=status_counts.get("new", 0) + status_counts.get("contacted", 0),
            today=daily_map.get(today, {}).get("total", 0),
        ),
        daily=[
            DailyPoint(date=day, total=values["total"], new=values["new"])
            for day, values in daily_map.items()
        ],
        statuses=[
            StatusCount(status=item, count=status_counts[item.value])
            for item in AppointmentStatus
        ],
        services=[
            ServiceCount(label=label, count=count)
            for label, count in service_counts.most_common(6)
        ],
    )
