from __future__ import annotations

import logging
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from .config import DEFAULT_SECRET_KEY, settings
from .database import Base, engine
from .routers import admin, appointments, auth, expenses, health
from .seed import seed_admin_from_settings

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s: %(message)s",
)
logger = logging.getLogger(__name__)

ADMIN_DASHBOARD_DIR = Path(__file__).resolve().parent.parent / "admin"


@asynccontextmanager
async def lifespan(_app: FastAPI):
    Base.metadata.create_all(bind=engine)
    seed_admin_from_settings()

    if settings.secret_key == DEFAULT_SECRET_KEY:
        logger.warning(
            "SECRET_KEY is using the development default. "
            "Set a strong SECRET_KEY in backend/.env before deploying."
        )
    if not settings.clinic_email:
        logger.info(
            "CLINIC_EMAIL is not set; appointment notification emails are disabled."
        )
    if not settings.whatsapp_enabled:
        logger.info("WhatsApp booking receipts are disabled.")
    elif not settings.whatsapp_worker_token:
        logger.warning(
            "WHATSAPP_WORKER_TOKEN is not set; WhatsApp receipts are not ready."
        )
    else:
        logger.info(
            "WhatsApp receipts use the local worker at %s.",
            settings.whatsapp_worker_url,
        )

    yield


app = FastAPI(
    title=settings.app_name,
    version="1.0.0",
    description=(
        "Appointment and admin API for the Dr. Gaurav Goyal clinic website. "
        "Interactive documentation is available at /docs."
    ),
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health.router, prefix=settings.api_prefix)
app.include_router(auth.router, prefix=settings.api_prefix)
app.include_router(appointments.router, prefix=settings.api_prefix)
app.include_router(admin.router, prefix=settings.api_prefix)
app.include_router(expenses.router, prefix=settings.api_prefix)

if ADMIN_DASHBOARD_DIR.is_dir():
    app.mount(
        "/admin",
        StaticFiles(directory=ADMIN_DASHBOARD_DIR, html=True),
        name="admin-dashboard",
    )


@app.get("/", include_in_schema=False)
def root() -> dict[str, str]:
    return {
        "name": settings.app_name,
        "docs": "/docs",
        "health": f"{settings.api_prefix}/health",
        "admin": "/admin/",
    }


@app.get("/health", include_in_schema=False)
def health_alias() -> dict[str, str]:
    """Root-level alias so simple uptime probes do not see a 404."""
    return health.health()
