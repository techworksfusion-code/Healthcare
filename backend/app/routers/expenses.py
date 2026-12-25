from __future__ import annotations

import csv
from datetime import date, timedelta
from decimal import Decimal
from io import StringIO
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from fastapi.responses import StreamingResponse
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_admin
from ..models import Expense, ExpenseCategory, ExpensePaymentMethod
from ..schemas import (
    ExpenseAnalyticsOut,
    ExpenseCategoryBreakdown,
    ExpenseCreate,
    ExpenseList,
    ExpenseMonthPoint,
    ExpenseOut,
    ExpensePaymentBreakdown,
    ExpenseUpdate,
)
from ..timeutils import clinic_today

router = APIRouter(
    prefix="/admin/expenses",
    tags=["expenses"],
    dependencies=[Depends(get_current_admin)],
)

SortOption = Literal[
    "date_desc", "date_asc", "amount_desc", "amount_asc", "created_desc"
]


def money(value: object) -> float:
    return round(float(value or 0), 2)


def month_start(value: date) -> date:
    return value.replace(day=1)


def add_months(value: date, months: int) -> date:
    index = value.year * 12 + (value.month - 1) + months
    return date(index // 12, index % 12 + 1, 1)


def get_expense_or_404(expense_id: int, db: Session) -> Expense:
    expense = db.get(Expense, expense_id)
    if expense is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Expense not found"
        )
    return expense


def validate_date_range(date_from: date | None, date_to: date | None) -> None:
    if date_from is not None and date_to is not None and date_from > date_to:
        raise HTTPException(
            status_code=422,
            detail="The start date cannot be after the end date.",
        )


def apply_expense_filters(
    statement,
    category: ExpenseCategory | None,
    payment_method: ExpensePaymentMethod | None,
    q: str | None,
    date_from: date | None,
    date_to: date | None,
):
    if category is not None:
        statement = statement.where(Expense.category == category)
    if payment_method is not None:
        statement = statement.where(Expense.payment_method == payment_method)

    if q and q.strip():
        term = f"%{q.strip()}%"
        statement = statement.where(
            or_(
                Expense.title.ilike(term),
                Expense.vendor.ilike(term),
                Expense.reference.ilike(term),
                Expense.notes.ilike(term),
            )
        )

    if date_from is not None:
        statement = statement.where(Expense.expense_date >= date_from)
    if date_to is not None:
        statement = statement.where(Expense.expense_date <= date_to)

    return statement


def apply_expense_sort(statement, sort: SortOption):
    if sort == "date_asc":
        return statement.order_by(Expense.expense_date.asc(), Expense.id.asc())
    if sort == "amount_desc":
        return statement.order_by(
            Expense.amount.desc(), Expense.expense_date.desc(), Expense.id.desc()
        )
    if sort == "amount_asc":
        return statement.order_by(
            Expense.amount.asc(), Expense.expense_date.desc(), Expense.id.desc()
        )
    if sort == "created_desc":
        return statement.order_by(Expense.created_at.desc(), Expense.id.desc())
    return statement.order_by(Expense.expense_date.desc(), Expense.id.desc())


def csv_safe(value: object) -> str:
    """Neutralize spreadsheet formula prefixes in exported CSV cells."""
    if value is None:
        return ""
    text = str(value)
    if text.startswith(("=", "+", "-", "@", "\t", "\r")):
        return "'" + text
    return text


def sum_and_count(db: Session, *conditions) -> tuple[float, int]:
    total, count = db.execute(
        select(
            func.coalesce(func.sum(Expense.amount), 0),
            func.count(),
        )
        .select_from(Expense)
        .where(*conditions)
    ).one()
    return money(total), int(count or 0)


@router.get("", response_model=ExpenseList)
def list_expenses(
    db: Annotated[Session, Depends(get_db)],
    category: ExpenseCategory | None = None,
    payment_method: ExpensePaymentMethod | None = None,
    q: Annotated[str | None, Query(max_length=120)] = None,
    date_from: Annotated[date | None, Query()] = None,
    date_to: Annotated[date | None, Query()] = None,
    sort: Annotated[SortOption, Query()] = "date_desc",
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> ExpenseList:
    validate_date_range(date_from, date_to)

    statement = apply_expense_filters(
        select(Expense), category, payment_method, q, date_from, date_to
    )
    subquery = statement.subquery()
    total = db.scalar(select(func.count()).select_from(subquery)) or 0
    total_amount = (
        db.scalar(select(func.coalesce(func.sum(subquery.c.amount), 0))) or Decimal("0")
    )
    items = db.scalars(
        apply_expense_sort(statement, sort).limit(limit).offset(offset)
    ).all()

    return ExpenseList(
        items=items,
        total=total,
        total_amount=money(total_amount),
        limit=limit,
        offset=offset,
    )


@router.get("/analytics", response_model=ExpenseAnalyticsOut)
def expense_analytics(
    db: Annotated[Session, Depends(get_db)],
    days: Annotated[int, Query(ge=7, le=365)] = 30,
) -> ExpenseAnalyticsOut:
    today = clinic_today()
    period_start = today - timedelta(days=days - 1)
    current_month_start = month_start(today)
    previous_month_start = add_months(current_month_start, -1)

    current_month_total, current_month_count = sum_and_count(
        db, Expense.expense_date >= current_month_start, Expense.expense_date <= today
    )
    previous_month_total, previous_month_count = sum_and_count(
        db,
        Expense.expense_date >= previous_month_start,
        Expense.expense_date < current_month_start,
    )
    period_total, period_count = sum_and_count(
        db, Expense.expense_date >= period_start, Expense.expense_date <= today
    )
    all_time_total, all_time_count = sum_and_count(db)

    if previous_month_total:
        month_change_percent = round(
            ((current_month_total - previous_month_total) / previous_month_total)
            * 100,
            1,
        )
    else:
        month_change_percent = 100.0 if current_month_total else 0.0

    monthly_starts = [
        add_months(current_month_start, offset) for offset in range(-5, 1)
    ]
    monthly_map = {
        start: {"total": Decimal("0"), "count": 0} for start in monthly_starts
    }
    monthly_rows = db.execute(
        select(Expense.expense_date, Expense.amount).where(
            Expense.expense_date >= monthly_starts[0],
            Expense.expense_date <= today,
        )
    ).all()
    for expense_date, amount in monthly_rows:
        key = month_start(expense_date)
        if key in monthly_map:
            monthly_map[key]["total"] += amount or Decimal("0")
            monthly_map[key]["count"] += 1

    category_rows = db.execute(
        select(
            Expense.category,
            func.coalesce(func.sum(Expense.amount), 0),
            func.count(),
        )
        .where(
            Expense.expense_date >= period_start,
            Expense.expense_date <= today,
        )
        .group_by(Expense.category)
    ).all()
    categories = sorted(
        (
            ExpenseCategoryBreakdown(
                category=(
                    row_category
                    if isinstance(row_category, ExpenseCategory)
                    else ExpenseCategory(str(row_category))
                ),
                total=money(row_total),
                count=int(row_count),
                percent=round((money(row_total) / period_total) * 100, 1)
                if period_total
                else 0.0,
            )
            for row_category, row_total, row_count in category_rows
        ),
        key=lambda item: item.total,
        reverse=True,
    )

    payment_rows = db.execute(
        select(
            Expense.payment_method,
            func.coalesce(func.sum(Expense.amount), 0),
            func.count(),
        )
        .where(
            Expense.expense_date >= period_start,
            Expense.expense_date <= today,
        )
        .group_by(Expense.payment_method)
    ).all()
    payment_methods = sorted(
        (
            ExpensePaymentBreakdown(
                payment_method=(
                    row_method
                    if isinstance(row_method, ExpensePaymentMethod)
                    else ExpensePaymentMethod(str(row_method))
                ),
                total=money(row_total),
                count=int(row_count),
                percent=round((money(row_total) / period_total) * 100, 1)
                if period_total
                else 0.0,
            )
            for row_method, row_total, row_count in payment_rows
        ),
        key=lambda item: item.total,
        reverse=True,
    )

    top_category = categories[0].category if categories else None
    top_category_total = categories[0].total if categories else 0.0

    return ExpenseAnalyticsOut(
        days=days,
        period_start=period_start,
        period_end=today,
        current_month_total=current_month_total,
        previous_month_total=previous_month_total,
        current_month_count=current_month_count,
        previous_month_count=previous_month_count,
        month_change_percent=month_change_percent,
        period_total=period_total,
        period_count=period_count,
        all_time_total=all_time_total,
        all_time_count=all_time_count,
        average_per_day=round(period_total / days, 2),
        top_category=top_category,
        top_category_total=top_category_total,
        monthly=[
            ExpenseMonthPoint(
                month=start.strftime("%Y-%m"),
                label=start.strftime("%b %Y"),
                total=money(monthly_map[start]["total"]),
                count=monthly_map[start]["count"],
            )
            for start in monthly_starts
        ],
        categories=categories,
        payment_methods=payment_methods,
    )


@router.get("/export.csv")
def export_expenses(
    db: Annotated[Session, Depends(get_db)],
    category: ExpenseCategory | None = None,
    payment_method: ExpensePaymentMethod | None = None,
    q: Annotated[str | None, Query(max_length=120)] = None,
    date_from: Annotated[date | None, Query()] = None,
    date_to: Annotated[date | None, Query()] = None,
    sort: Annotated[SortOption, Query()] = "date_desc",
) -> StreamingResponse:
    validate_date_range(date_from, date_to)

    statement = apply_expense_filters(
        select(Expense), category, payment_method, q, date_from, date_to
    )
    expenses = db.scalars(apply_expense_sort(statement, sort)).all()

    buffer = StringIO()
    buffer.write("\ufeff")
    writer = csv.writer(buffer)
    writer.writerow(
        [
            "Expense ID",
            "Expense date",
            "Title",
            "Category",
            "Payment method",
            "Vendor",
            "Bill reference",
            "Amount (INR)",
            "Notes",
            "Entered (UTC)",
        ]
    )
    for expense in expenses:
        writer.writerow(
            [
                expense.id,
                expense.expense_date.isoformat(),
                csv_safe(expense.title),
                csv_safe(
                    expense.category.value
                    if isinstance(expense.category, ExpenseCategory)
                    else expense.category
                ),
                csv_safe(
                    expense.payment_method.value
                    if isinstance(expense.payment_method, ExpensePaymentMethod)
                    else expense.payment_method
                ),
                csv_safe(expense.vendor),
                csv_safe(expense.reference),
                f"{expense.amount:.2f}",
                csv_safe(expense.notes),
                expense.created_at.isoformat(timespec="seconds"),
            ]
        )

    filename = f"expenses-{clinic_today().isoformat()}.csv"
    return StreamingResponse(
        iter([buffer.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/{expense_id}", response_model=ExpenseOut)
def get_expense(
    expense_id: int,
    db: Annotated[Session, Depends(get_db)],
) -> Expense:
    return get_expense_or_404(expense_id, db)


@router.post("", response_model=ExpenseOut, status_code=status.HTTP_201_CREATED)
def create_expense(
    payload: ExpenseCreate,
    db: Annotated[Session, Depends(get_db)],
) -> Expense:
    expense = Expense(**payload.model_dump())
    db.add(expense)
    db.commit()
    db.refresh(expense)
    return expense


@router.patch("/{expense_id}", response_model=ExpenseOut)
def update_expense(
    expense_id: int,
    payload: ExpenseUpdate,
    db: Annotated[Session, Depends(get_db)],
) -> Expense:
    expense = get_expense_or_404(expense_id, db)
    changes = payload.model_dump(exclude_unset=True)

    if "title" in changes and not changes["title"]:
        raise HTTPException(
            status_code=422,
            detail="Title cannot be empty.",
        )
    for field in ("amount", "expense_date", "category", "payment_method"):
        if field in changes and changes[field] is None:
            raise HTTPException(
                status_code=422,
                detail=f"{field.replace('_', ' ').capitalize()} cannot be empty.",
            )

    for field, value in changes.items():
        setattr(expense, field, value)

    db.commit()
    db.refresh(expense)
    return expense


@router.delete("/{expense_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_expense(
    expense_id: int,
    db: Annotated[Session, Depends(get_db)],
) -> Response:
    expense = get_expense_or_404(expense_id, db)
    db.delete(expense)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
