from __future__ import annotations

import logging
import re
from datetime import date
from typing import Any

import httpx

from .config import settings
from .models import Appointment
from .timeutils import clinic_now

logger = logging.getLogger(__name__)

WORKER_TOKEN_HEADER = "X-Worker-Token"
MAX_RECEIPT_MESSAGE_CHARS = 4096


class WhatsAppServiceError(Exception):
    """A user-facing WhatsApp worker failure with an HTTP status hint."""

    def __init__(self, message: str, status_code: int = 503) -> None:
        super().__init__(message)
        self.status_code = status_code


def _worker_configured() -> bool:
    return settings.whatsapp_enabled and bool(settings.whatsapp_worker_token.strip())


def normalize_whatsapp_number(value: str) -> str:
    """Return a WhatsApp-safe international number without punctuation.

    Ten-digit numbers and numbers beginning with a trunk ``0`` are prefixed with
    ``WHATSAPP_DEFAULT_COUNTRY_CODE``. Numbers that already include a country
    code are kept as entered.
    """
    digits = re.sub(r"\D", "", value or "")
    if not digits:
        raise ValueError("The patient does not have a usable WhatsApp number.")

    country_code = re.sub(r"\D", "", settings.whatsapp_default_country_code) or "91"
    if len(digits) == 10:
        digits = f"{country_code}{digits}"
    elif len(digits) == 11 and digits.startswith("0"):
        digits = f"{country_code}{digits[1:]}"

    if not 8 <= len(digits) <= 15:
        raise ValueError(
            "The patient's WhatsApp number is not a valid international number."
        )
    return digits


def _format_date(value: date | None) -> str:
    return value.strftime("%d %b %Y") if value else "Not provided"


def build_booking_receipt(appointment: Appointment) -> str:
    """Compose the patient-facing WhatsApp receipt.

    Staff-only notes are intentionally excluded. The receipt only confirms that
    the clinic has accepted the booking request and avoids implying an exact
    appointment time that is not stored in the system.
    """
    service = (appointment.service_title or appointment.service_slug).strip()
    lines = [
        f"*{settings.clinic_name.strip() or 'Clinic'}*",
        "Booking confirmed ✅",
        "",
        f"Reference: #{appointment.id}",
        f"Patient: {appointment.name}",
        f"Area of care: {service}",
    ]

    if appointment.preferred_date:
        lines.append(f"Preferred date: {_format_date(appointment.preferred_date)}")

    lines.extend(
        [
            "",
            (
                "Your consultation booking has been confirmed. The clinic will "
                "contact you to confirm the exact time and any further details."
            ),
            "",
            f"Confirmed on: {clinic_now().strftime('%d %b %Y, %I:%M %p')}",
            "",
            f"For questions, call or WhatsApp {settings.clinic_phone}.",
            "",
            "Thank you.",
        ]
    )

    message = "\n".join(lines)
    if len(message) > MAX_RECEIPT_MESSAGE_CHARS:
        raise WhatsAppServiceError("The WhatsApp receipt is too long to send.", 500)
    return message


def _worker_status(message: str | None = None) -> dict[str, Any]:
    return {
        "enabled": settings.whatsapp_enabled,
        "configured": _worker_configured(),
        "reachable": False,
        "connected": False,
        "status": "unreachable",
        "has_creds": False,
        "phone": None,
        "name": None,
        "qr_data_url": None,
        "message": message,
        "updated_at": None,
    }


def _merge_worker_status(data: dict[str, Any]) -> dict[str, Any]:
    result = _worker_status()
    result.update(
        {
            "reachable": True,
            "connected": bool(data.get("connected")),
            "status": str(data.get("status") or "unknown"),
            "has_creds": bool(data.get("has_creds")),
            "phone": data.get("phone") if isinstance(data.get("phone"), str) else None,
            "name": data.get("name") if isinstance(data.get("name"), str) else None,
            "qr_data_url": (
                data.get("qr_data_url")
                if isinstance(data.get("qr_data_url"), str)
                else None
            ),
            "message": (
                data.get("message") if isinstance(data.get("message"), str) else None
            ),
            "updated_at": (
                data.get("updated_at")
                if isinstance(data.get("updated_at"), str)
                else None
            ),
        }
    )
    return result


async def _worker_request(
    method: str,
    path: str,
    *,
    payload: dict[str, Any] | None = None,
    timeout: float | None = None,
) -> dict[str, Any]:
    if not settings.whatsapp_enabled:
        raise WhatsAppServiceError(
            "WhatsApp receipts are disabled. Set WHATSAPP_ENABLED=true in backend/.env.",
            503,
        )
    token = settings.whatsapp_worker_token.strip()
    if not token:
        raise WhatsAppServiceError(
            "WHATSAPP_WORKER_TOKEN is not configured for the backend.",
            503,
        )

    url = f"{settings.whatsapp_worker_url.rstrip('/')}{path}"
    request_timeout = (
        settings.whatsapp_timeout_seconds if timeout is None else timeout
    )
    try:
        async with httpx.AsyncClient(
            timeout=request_timeout,
            trust_env=False,
        ) as client:
            response = await client.request(
                method,
                url,
                json=payload,
                headers={WORKER_TOKEN_HEADER: token},
            )
    except httpx.TimeoutException as exc:
        raise WhatsAppServiceError(
            "The WhatsApp worker did not respond in time. Please try again.", 504
        ) from exc
    except httpx.HTTPError as exc:
        logger.warning("WhatsApp worker request failed: %s", type(exc).__name__)
        raise WhatsAppServiceError(
            (
                "The WhatsApp worker is offline. Start it from "
                "backend/whatsapp-worker with `npm start`."
            ),
            503,
        ) from exc

    try:
        data = response.json()
    except ValueError:
        data = {}

    if response.status_code >= 400:
        message = "The WhatsApp worker could not complete the request."
        if isinstance(data, dict):
            error = data.get("error")
            if isinstance(error, dict) and isinstance(error.get("message"), str):
                message = error["message"]
            elif isinstance(error, str):
                message = error
        if response.status_code == 401:
            message = "The WhatsApp worker rejected the configured token."
        status_code = (
            response.status_code
            if response.status_code in {400, 401, 403, 404, 409, 422, 429, 503}
            else 502
        )
        raise WhatsAppServiceError(message, status_code)

    return data if isinstance(data, dict) else {}


async def get_status() -> dict[str, Any]:
    if not settings.whatsapp_enabled:
        return _worker_status(
            "WhatsApp receipts are disabled. Set WHATSAPP_ENABLED=true in backend/.env."
        )
    if not settings.whatsapp_worker_token.strip():
        return _worker_status(
            "WHATSAPP_WORKER_TOKEN is not configured for the backend."
        )

    try:
        data = await _worker_request(
            "GET", "/status", timeout=min(5.0, settings.whatsapp_timeout_seconds)
        )
    except WhatsAppServiceError as exc:
        return _worker_status(str(exc))
    return _merge_worker_status(data)


async def start_pairing() -> dict[str, Any]:
    data = await _worker_request(
        "POST", "/pair/start", timeout=min(20.0, settings.whatsapp_timeout_seconds)
    )
    return _merge_worker_status(data)


async def send_text(recipient: str, text: str) -> dict[str, Any]:
    if not recipient or not recipient.isdigit():
        raise WhatsAppServiceError("The WhatsApp recipient number is invalid.", 422)
    if not text.strip():
        raise WhatsAppServiceError("The WhatsApp receipt is empty.", 500)
    return await _worker_request(
        "POST",
        "/send",
        payload={"to": recipient, "text": text},
    )
