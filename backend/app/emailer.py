from __future__ import annotations

import logging
import smtplib
from dataclasses import dataclass
from datetime import date, datetime
from email.message import EmailMessage

from .config import settings

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class AppointmentNotification:
    id: int
    name: str
    phone: str
    whatsapp: str
    email: str
    service_slug: str
    service_title: str | None
    preferred_date: date | None
    message: str | None
    created_at: datetime


def _format_date(value: date | None) -> str:
    return value.isoformat() if value else "Not provided"


def send_appointment_notification(notification: AppointmentNotification) -> None:
    """Email the clinic about a new request. Runs as a background task.

    Notifications are skipped (and logged) when SMTP_HOST or CLINIC_EMAIL is
    not configured, so local development works without mail credentials.
    """
    if not settings.smtp_host or not settings.clinic_email:
        logger.info(
            "Appointment #%s stored; email notifications are disabled "
            "(set SMTP_HOST and CLINIC_EMAIL to enable).",
            notification.id,
        )
        return

    body = "\n".join(
        [
            "A new consultation request was submitted on the clinic website.",
            "",
            f"Reference: #{notification.id}",
            f"Name: {notification.name}",
            f"Phone: {notification.phone}",
            f"WhatsApp: {notification.whatsapp}",
            f"Email: {notification.email}",
            f"Area of care: {notification.service_title or notification.service_slug}",
            f"Preferred date: {_format_date(notification.preferred_date)}",
            f"Submitted: {notification.created_at.isoformat()} UTC",
            "",
            "Note from patient:",
            notification.message or "(none)",
            "",
            "Sign in to the admin dashboard to manage this request.",
        ]
    )

    message = EmailMessage()
    message["Subject"] = f"New consultation request #{notification.id} - {notification.name}"
    message["From"] = settings.smtp_from or settings.smtp_username or "no-reply@clinic.local"
    message["To"] = settings.clinic_email
    message["Reply-To"] = notification.email
    message.set_content(body)

    try:
        with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=20) as server:
            if settings.smtp_use_tls:
                server.starttls()
            if settings.smtp_username:
                server.login(settings.smtp_username, settings.smtp_password)
            server.send_message(message)
    except Exception:
        logger.exception(
            "Failed to send appointment notification email for #%s", notification.id
        )
    else:
        logger.info("Sent appointment notification email for #%s", notification.id)
