from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..config import settings
from ..database import get_db
from ..deps import get_current_admin
from ..models import AdminUser
from ..ratelimit import RateLimiter
from ..schemas import (
    AdminOut,
    AdminProfileUpdate,
    AdminProfileUpdateOut,
    Token,
)
from ..security import (
    DUMMY_PASSWORD_HASH,
    create_access_token,
    hash_password,
    verify_password,
)

router = APIRouter(prefix="/auth", tags=["auth"])

login_limiter = RateLimiter(
    settings.login_rate_limit, settings.login_rate_window_seconds
)


@router.post("/login", response_model=Token)
def login(
    form_data: Annotated[OAuth2PasswordRequestForm, Depends()],
    db: Annotated[Session, Depends(get_db)],
    _: Annotated[None, Depends(login_limiter)],
) -> Token:
    email = form_data.username.strip().lower()
    user = db.scalar(select(AdminUser).where(func.lower(AdminUser.email) == email))

    if user is None:
        # Perform a dummy hash comparison so response time does not reveal
        # whether the email exists.
        verify_password(form_data.password, DUMMY_PASSWORD_HASH)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password",
            headers={"WWW-Authenticate": "Bearer"},
        )

    if not user.is_active or not verify_password(form_data.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password",
            headers={"WWW-Authenticate": "Bearer"},
        )

    token, expires_in = create_access_token(user.email)
    return Token(access_token=token, expires_in=expires_in)


@router.get("/me", response_model=AdminOut)
def read_me(current_admin: Annotated[AdminUser, Depends(get_current_admin)]) -> AdminUser:
    return current_admin


@router.patch("/me", response_model=AdminProfileUpdateOut)
def update_me(
    payload: AdminProfileUpdate,
    current_admin: Annotated[AdminUser, Depends(get_current_admin)],
    db: Annotated[Session, Depends(get_db)],
) -> AdminProfileUpdateOut:
    if not verify_password(payload.current_password, current_admin.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Current password is incorrect.",
        )

    if payload.email is not None:
        email = str(payload.email).strip().lower()
        existing_user = db.scalar(
            select(AdminUser.id).where(
                func.lower(AdminUser.email) == email,
                AdminUser.id != current_admin.id,
            )
        )
        if existing_user is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="That email address is already in use.",
            )
        current_admin.email = email

    if payload.full_name is not None:
        current_admin.full_name = payload.full_name
    if payload.new_password is not None:
        current_admin.hashed_password = hash_password(payload.new_password)

    db.commit()
    db.refresh(current_admin)

    token, expires_in = create_access_token(current_admin.email)
    return AdminProfileUpdateOut(
        admin=AdminOut.model_validate(current_admin),
        session=Token(access_token=token, expires_in=expires_in),
    )
