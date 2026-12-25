from __future__ import annotations

import enum
from datetime import date, datetime, timezone
from decimal import Decimal

from sqlalchemy import Date, DateTime, Enum, ForeignKey, Numeric, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from .database import Base


def utcnow() -> datetime:
    """Current UTC time as a naive datetime (consistent across SQLite and Postgres)."""
    return datetime.now(timezone.utc).replace(tzinfo=None)


class AppointmentStatus(str, enum.Enum):
    new = "new"
    contacted = "contacted"
    scheduled = "scheduled"
    completed = "completed"
    cancelled = "cancelled"


class ExpenseCategory(str, enum.Enum):
    rent = "rent"
    utilities = "utilities"
    salaries = "salaries"
    supplies = "supplies"
    equipment = "equipment"
    maintenance = "maintenance"
    marketing = "marketing"
    travel = "travel"
    professional_fees = "professional_fees"
    insurance = "insurance"
    taxes = "taxes"
    other = "other"


class ExpensePaymentMethod(str, enum.Enum):
    cash = "cash"
    upi = "upi"
    card = "card"
    bank_transfer = "bank_transfer"
    cheque = "cheque"
    other = "other"


class AdminUser(Base):
    __tablename__ = "admin_users"

    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    full_name: Mapped[str] = mapped_column(String(120), default="")
    hashed_password: Mapped[str] = mapped_column(String(255))
    is_active: Mapped[bool] = mapped_column(default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class Appointment(Base):
    __tablename__ = "appointments"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(120), index=True)
    phone: Mapped[str] = mapped_column(String(32))
    whatsapp: Mapped[str] = mapped_column(String(32))
    email: Mapped[str] = mapped_column(String(255), index=True)
    service_slug: Mapped[str] = mapped_column(String(120), index=True)
    service_title: Mapped[str | None] = mapped_column(String(200), default=None)
    preferred_date: Mapped[date | None] = mapped_column(Date, default=None)
    message: Mapped[str | None] = mapped_column(Text, default=None)
    status: Mapped[AppointmentStatus] = mapped_column(
        Enum(AppointmentStatus, name="appointment_status"),
        default=AppointmentStatus.new,
        index=True,
    )
    internal_note: Mapped[str | None] = mapped_column(Text, default=None)
    source: Mapped[str] = mapped_column(String(32), default="website")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, index=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, onupdate=utcnow)


class WhatsAppReceipt(Base):
    __tablename__ = "whatsapp_receipts"

    id: Mapped[int] = mapped_column(primary_key=True)
    appointment_id: Mapped[int] = mapped_column(
        ForeignKey("appointments.id", ondelete="CASCADE"), index=True
    )
    recipient: Mapped[str] = mapped_column(String(32))
    status: Mapped[str] = mapped_column(String(20), default="sent", index=True)
    message_id: Mapped[str | None] = mapped_column(String(160), default=None)
    error: Mapped[str | None] = mapped_column(String(500), default=None)
    sent_at: Mapped[datetime | None] = mapped_column(DateTime, default=None)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, index=True)


class Expense(Base):
    __tablename__ = "expenses"

    id: Mapped[int] = mapped_column(primary_key=True)
    title: Mapped[str] = mapped_column(String(120))
    amount: Mapped[Decimal] = mapped_column(Numeric(12, 2))
    expense_date: Mapped[date] = mapped_column(Date, index=True)
    category: Mapped[ExpenseCategory] = mapped_column(
        Enum(ExpenseCategory, name="expense_category"),
        default=ExpenseCategory.other,
        index=True,
    )
    payment_method: Mapped[ExpensePaymentMethod] = mapped_column(
        Enum(ExpensePaymentMethod, name="expense_payment_method"),
        default=ExpensePaymentMethod.other,
        index=True,
    )
    vendor: Mapped[str | None] = mapped_column(String(120), default=None)
    reference: Mapped[str | None] = mapped_column(String(80), default=None)
    notes: Mapped[str | None] = mapped_column(Text, default=None)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, index=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, onupdate=utcnow)
