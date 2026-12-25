from __future__ import annotations

import re
from datetime import date, datetime
from decimal import Decimal

from pydantic import (
    BaseModel,
    ConfigDict,
    EmailStr,
    Field,
    field_validator,
    model_validator,
)

from .models import AppointmentStatus, ExpenseCategory, ExpensePaymentMethod
from .timeutils import clinic_today

PHONE_PATTERN = re.compile(r"^[+()\d\s-]{7,32}$")


class AppointmentCreate(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    phone: str = Field(min_length=7, max_length=32)
    whatsapp: str = Field(min_length=7, max_length=32)
    email: EmailStr
    service_slug: str = Field(min_length=1, max_length=120)
    service_title: str | None = Field(default=None, max_length=200)
    preferred_date: date | None = None
    message: str | None = Field(default=None, max_length=500)
    contact_consent: bool
    website: str | None = Field(
        default=None,
        max_length=200,
        description="Honeypot field. Leave empty; submissions with a value are discarded.",
    )

    @field_validator("name", "service_slug", "service_title", mode="before")
    @classmethod
    def strip_text(cls, value):
        if isinstance(value, str):
            return value.strip()
        return value

    @field_validator("phone", "whatsapp")
    @classmethod
    def validate_phone(cls, value: str) -> str:
        value = value.strip()
        if not PHONE_PATTERN.fullmatch(value):
            raise ValueError(
                "Enter a valid phone number (digits, spaces, +, -, or parentheses)."
            )
        return value

    @field_validator("message")
    @classmethod
    def normalize_message(cls, value: str | None) -> str | None:
        if value is None:
            return None
        value = value.strip()
        return value or None

    @field_validator("contact_consent")
    @classmethod
    def require_consent(cls, value: bool) -> bool:
        if not value:
            raise ValueError("Consent to share the details with the clinic is required.")
        return value

    @field_validator("preferred_date")
    @classmethod
    def no_past_dates(cls, value: date | None) -> date | None:
        if value is not None and value < clinic_today():
            raise ValueError("Preferred date cannot be in the past.")
        return value


class AppointmentUpdate(BaseModel):
    status: AppointmentStatus | None = None
    internal_note: str | None = Field(default=None, max_length=2000)

    @field_validator("internal_note")
    @classmethod
    def normalize_note(cls, value: str | None) -> str | None:
        if value is None:
            return None
        value = value.strip()
        return value or None


class AppointmentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    phone: str
    whatsapp: str
    email: str
    service_slug: str
    service_title: str | None
    preferred_date: date | None
    message: str | None
    status: AppointmentStatus
    internal_note: str | None
    source: str
    created_at: datetime
    updated_at: datetime


class AppointmentReceipt(BaseModel):
    id: int
    status: AppointmentStatus
    created_at: datetime
    message: str = (
        "Your consultation request has been received. The clinic will contact you."
    )


class WhatsAppReceiptOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    appointment_id: int
    recipient: str
    status: str
    message_id: str | None
    error: str | None
    sent_at: datetime | None
    created_at: datetime


class AppointmentConfirmOut(BaseModel):
    appointment: AppointmentOut
    receipt: WhatsAppReceiptOut
    message: str


class WhatsAppStatusOut(BaseModel):
    enabled: bool
    configured: bool
    reachable: bool
    connected: bool
    status: str
    has_creds: bool = False
    phone: str | None = None
    name: str | None = None
    qr_data_url: str | None = None
    message: str | None = None
    updated_at: str | None = None


class AppointmentList(BaseModel):
    items: list[AppointmentOut]
    total: int
    limit: int
    offset: int


class AdminStats(BaseModel):
    total: int
    new: int
    contacted: int
    scheduled: int
    completed: int
    cancelled: int
    created_last_7_days: int


class ExpenseBase(BaseModel):
    title: str = Field(min_length=2, max_length=120)
    amount: Decimal = Field(gt=0, max_digits=12, decimal_places=2)
    expense_date: date
    category: ExpenseCategory
    payment_method: ExpensePaymentMethod = ExpensePaymentMethod.other
    vendor: str | None = Field(default=None, max_length=120)
    reference: str | None = Field(default=None, max_length=80)
    notes: str | None = Field(default=None, max_length=1000)

    @field_validator("title", "vendor", "reference", "notes", mode="before")
    @classmethod
    def strip_expense_text(cls, value):
        if isinstance(value, str):
            value = value.strip()
            return value or None
        return value

    @field_validator("expense_date")
    @classmethod
    def expense_date_not_future(cls, value: date) -> date:
        if value > clinic_today():
            raise ValueError("Expense date cannot be in the future.")
        return value


class ExpenseCreate(ExpenseBase):
    pass


class ExpenseUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=2, max_length=120)
    amount: Decimal | None = Field(
        default=None, gt=0, max_digits=12, decimal_places=2
    )
    expense_date: date | None = None
    category: ExpenseCategory | None = None
    payment_method: ExpensePaymentMethod | None = None
    vendor: str | None = Field(default=None, max_length=120)
    reference: str | None = Field(default=None, max_length=80)
    notes: str | None = Field(default=None, max_length=1000)

    @field_validator("title", "vendor", "reference", "notes", mode="before")
    @classmethod
    def strip_expense_text(cls, value):
        if isinstance(value, str):
            value = value.strip()
            return value or None
        return value

    @field_validator("expense_date")
    @classmethod
    def expense_date_not_future(cls, value: date | None) -> date | None:
        if value is not None and value > clinic_today():
            raise ValueError("Expense date cannot be in the future.")
        return value


class ExpenseOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    amount: float
    expense_date: date
    category: ExpenseCategory
    payment_method: ExpensePaymentMethod
    vendor: str | None
    reference: str | None
    notes: str | None
    created_at: datetime
    updated_at: datetime


class ExpenseList(BaseModel):
    items: list[ExpenseOut]
    total: int
    total_amount: float
    limit: int
    offset: int


class ExpenseMonthPoint(BaseModel):
    month: str
    label: str
    total: float
    count: int


class ExpenseCategoryBreakdown(BaseModel):
    category: ExpenseCategory
    total: float
    count: int
    percent: float


class ExpensePaymentBreakdown(BaseModel):
    payment_method: ExpensePaymentMethod
    total: float
    count: int
    percent: float


class ExpenseAnalyticsOut(BaseModel):
    days: int
    period_start: date
    period_end: date
    current_month_total: float
    previous_month_total: float
    current_month_count: int
    previous_month_count: int
    month_change_percent: float
    period_total: float
    period_count: int
    all_time_total: float
    all_time_count: int
    average_per_day: float
    top_category: ExpenseCategory | None
    top_category_total: float
    monthly: list[ExpenseMonthPoint]
    categories: list[ExpenseCategoryBreakdown]
    payment_methods: list[ExpensePaymentBreakdown]


class AnalyticsTotals(BaseModel):
    total: int
    new: int
    previous_total: int
    change_percent: float
    conversion_rate: float
    pending: int
    today: int


class DailyPoint(BaseModel):
    date: date
    total: int
    new: int


class StatusCount(BaseModel):
    status: AppointmentStatus
    count: int


class ServiceCount(BaseModel):
    label: str
    count: int


class AnalyticsOut(BaseModel):
    days: int
    period_start: date
    period_end: date
    totals: AnalyticsTotals
    daily: list[DailyPoint]
    statuses: list[StatusCount]
    services: list[ServiceCount]


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int


class AdminOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: str
    full_name: str
    is_active: bool
    created_at: datetime


class AdminProfileUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=1, max_length=120)
    email: EmailStr | None = None
    current_password: str = Field(min_length=1, max_length=256)
    new_password: str | None = Field(default=None, min_length=12, max_length=256)
    confirm_password: str | None = Field(default=None, max_length=256)

    @field_validator("full_name", mode="before")
    @classmethod
    def strip_full_name(cls, value):
        return value.strip() if isinstance(value, str) else value

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: EmailStr | None) -> str | None:
        return str(value).strip().lower() if value is not None else None

    @model_validator(mode="after")
    def validate_changes(self) -> AdminProfileUpdate:
        if (
            self.full_name is None
            and self.email is None
            and self.new_password is None
        ):
            raise ValueError("Provide at least one profile change.")
        if self.new_password is None and self.confirm_password is not None:
            raise ValueError(
                "Confirmation is only accepted when setting a new password."
            )
        if self.new_password is not None:
            if self.confirm_password != self.new_password:
                raise ValueError("New password and confirmation do not match.")
        return self


class AdminProfileUpdateOut(BaseModel):
    admin: AdminOut
    session: Token
