from __future__ import annotations

import argparse
import logging

from sqlalchemy import func, select

from .config import settings
from .database import Base, SessionLocal, engine
from .models import AdminUser
from .security import hash_password

logger = logging.getLogger(__name__)


def seed_admin(
    email: str,
    password: str,
    full_name: str = "Clinic Admin",
    update_password: bool = False,
) -> AdminUser | None:
    email = email.strip().lower()
    if not email or not password:
        logger.warning(
            "ADMIN_EMAIL and ADMIN_PASSWORD must both be set; skipping admin seed."
        )
        return None

    with SessionLocal() as db:
        user = db.scalar(select(AdminUser).where(func.lower(AdminUser.email) == email))

        if user is None:
            user = AdminUser(
                email=email,
                full_name=full_name,
                hashed_password=hash_password(password),
            )
            db.add(user)
            db.commit()
            db.refresh(user)
            logger.info("Created admin user %s", email)
            return user

        if update_password:
            user.hashed_password = hash_password(password)
            user.full_name = full_name or user.full_name
            user.is_active = True
            db.commit()
            db.refresh(user)
            logger.info("Updated admin user %s", email)
        else:
            logger.info("Admin user %s already exists; leaving it unchanged.", email)
        return user


def seed_admin_from_settings() -> None:
    if not settings.admin_email or not settings.admin_password:
        return

    with SessionLocal() as db:
        existing_admin = db.scalar(select(AdminUser.id).limit(1))
    if existing_admin is None:
        seed_admin(settings.admin_email, settings.admin_password, settings.admin_name)


def main() -> None:
    parser = argparse.ArgumentParser(description="Create or update a clinic admin user.")
    parser.add_argument("--email", default=settings.admin_email)
    parser.add_argument("--password", default=settings.admin_password)
    parser.add_argument("--name", default=settings.admin_name)
    parser.add_argument(
        "--update",
        action="store_true",
        help="Reset the password if the user already exists.",
    )
    args = parser.parse_args()

    if not args.email or not args.password:
        parser.error(
            "Provide --email and --password (or set ADMIN_EMAIL and ADMIN_PASSWORD in .env)."
        )

    Base.metadata.create_all(bind=engine)
    seed_admin(args.email, args.password, args.name, update_password=args.update)


if __name__ == "__main__":
    main()
