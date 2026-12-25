from __future__ import annotations

import os
from pathlib import Path

import pytest

# Keep the SQLite test file inside the repository. Some Windows sandboxed
# environments cannot create database files under the user's system temp path.
TEST_DIR = Path(__file__).resolve().parent.parent

# Configure the app before importing it so Settings picks up the test values.
os.environ.update(
    {
        "DATABASE_URL": f"sqlite:///{(TEST_DIR / 'test.db').as_posix()}",
        "SECRET_KEY": "test-secret-key-for-pytest-only-at-least-32-bytes",
        "ADMIN_EMAIL": "admin@clinic.local",
        "ADMIN_PASSWORD": "test-password-123",
        "ADMIN_NAME": "Test Admin",
        "CLINIC_TIMEZONE": "Asia/Kolkata",
        "CLINIC_EMAIL": "",
        "SMTP_HOST": "",
        "WHATSAPP_ENABLED": "true",
        "WHATSAPP_WORKER_URL": "http://127.0.0.1:9",
        "WHATSAPP_WORKER_TOKEN": "test-worker-token",
        "WHATSAPP_TIMEOUT_SECONDS": "0.2",
        "APPOINTMENT_RATE_LIMIT": "1000",
        "APPOINTMENT_RATE_WINDOW_SECONDS": "60",
        "LOGIN_RATE_LIMIT": "1000",
        "LOGIN_RATE_WINDOW_SECONDS": "60",
    }
)

from fastapi.testclient import TestClient  # noqa: E402

from app.database import Base, engine  # noqa: E402
from app.main import app  # noqa: E402


@pytest.fixture(scope="session")
def client():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture(scope="session")
def admin_token(client):
    response = client.post(
        "/api/auth/login",
        data={"username": "admin@clinic.local", "password": "test-password-123"},
    )
    assert response.status_code == 200, response.text
    return response.json()["access_token"]


@pytest.fixture
def auth_headers(admin_token):
    return {"Authorization": f"Bearer {admin_token}"}
