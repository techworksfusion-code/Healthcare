from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, BackgroundTasks, Depends, status
from sqlalchemy.orm import Session

from ..config import settings
from ..database import get_db
from ..emailer import AppointmentNotification, send_appointment_notification
from ..models import Appointment, AppointmentStatus, utcnow
from ..ratelimit import RateLimiter
from ..schemas import AppointmentCreate, AppointmentReceipt

router = APIRouter(prefix="/appointments", tags=["appointments"])

appointment_limiter = RateLimiter(
    settings.appointment_rate_limit, settings.appointment_rate_window_seconds
)


@router.post("", response_model=AppointmentReceipt, status_code=status.HTTP_201_CREATED)
def create_appointment(
    payload: AppointmentCreate,
    background_tasks: BackgroundTasks,
    db: Annotated[Session, Depends(get_db)],
    _: Annotated[None, Depends(appointment_limiter)],
) -> AppointmentReceipt:
    if payload.website:
        # Honeypot field was filled in: pretend the request succeeded without
        # storing anything, so automated spam is silently discarded.
        return AppointmentReceipt(
            id=0, status=AppointmentStatus.new, created_at=utcnow()
        )

    appointment = Appointment(
        name=payload.name,
        phone=payload.phone,
        whatsapp=payload.whatsapp,
        email=str(payload.email),
        service_slug=payload.service_slug,
        service_title=payload.service_title,
        preferred_date=payload.preferred_date,
        message=payload.message,
        source="website",
    )
    db.add(appointment)
    db.commit()
    db.refresh(appointment)

    background_tasks.add_task(
        send_appointment_notification,
        AppointmentNotification(
            id=appointment.id,
            name=appointment.name,
            phone=appointment.phone,
            whatsapp=appointment.whatsapp,
            email=appointment.email,
            service_slug=appointment.service_slug,
            service_title=appointment.service_title,
            preferred_date=appointment.preferred_date,
            message=appointment.message,
            created_at=appointment.created_at,
        ),
    )

    return AppointmentReceipt(
        id=appointment.id,
        status=appointment.status,
        created_at=appointment.created_at,
    )
