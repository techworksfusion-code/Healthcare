# Clinic backend (FastAPI)

Backend API for the Dr. Gaurav Goyal clinic website. It stores consultation
requests and clinic expenses, sends optional email notifications and WhatsApp
booking receipts, and provides a JWT-protected admin dashboard for clinic staff.

## What it includes

- `POST /api/appointments` — public endpoint for consultation requests
- JWT admin authentication with Argon2 password hashing
- Admin endpoints to list, search, filter, sort, update, and delete requests
- Dashboard statistics plus period analytics (daily trend, status mix, top services)
- CSV export of filtered requests (spreadsheet-formula safe)
- Expense tracker with categories, payment methods, monthly/category analytics, and CSV export
- A built-in operations dashboard at `/admin/` with overview, request queue, expenses, reports, account settings, and detail workspaces
- One-click booking confirmation in the dashboard that sends a WhatsApp receipt to the patient's submitted number
- QR pairing with saved WhatsApp auth via a local Node.js/Baileys worker
- Optional SMTP email notification for each new request
- Basic in-memory rate limiting on public submissions and login
- SQLite by default; switch to PostgreSQL by changing `DATABASE_URL`

## Project layout

```text
backend/
  app/
    main.py            FastAPI app, CORS, static admin dashboard mount
    config.py          Environment settings
    database.py        SQLAlchemy engine/session
    models.py          AdminUser, Appointment, WhatsAppReceipt, and Expense models
    schemas.py         Request/response validation
    timeutils.py       Clinic-timezone day boundaries for reports/filters
    whatsapp.py        WhatsApp worker client, number normalization, receipt text
    security.py        Password hashing and JWT helpers
    deps.py            Current-admin dependency
    ratelimit.py       In-memory rate limiter
    emailer.py         Optional SMTP notification
    seed.py            Create/update the admin account
    routers/           health, auth, appointments, admin, and expenses routes
  admin/               Vanilla HTML/CSS/JS admin dashboard
  whatsapp-worker/     Local Node.js sidecar using the official Baileys package
  tests/               Pytest API tests
  requirements.txt
  requirements-dev.txt
  .env.example
```

## Quick start (Windows)

```bat
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
```

Edit `backend/.env` and set at least:

- `SECRET_KEY` — a long random string
- `ADMIN_EMAIL` — the login email for clinic staff
- `ADMIN_PASSWORD` — a strong password

Then start the API. The reliable way is the launcher script, which works from
any folder (it fixes the working directory, the Python import path, and loads
`backend/.env`):

```bat
python run.py
```

On Windows you can also just double-click `start.bat`. Use
`python run.py --no-reload` for a production-style run, or
`python run.py --port 8001` to change the port.

If you prefer raw uvicorn, run it **from the `backend/` directory** — the
`app.main` import only resolves there:

```bat
cd backend
uvicorn app.main:app --reload --port 8000
```

Do not run `uvicorn main:app` from `backend/app`: it imports `main.py` outside
the `app` package, so its relative imports fail with
`ImportError: attempted relative import with no known parent package`. From
`backend/app`, use the launcher instead:

```bat
python ..\run.py --port 8000
```

The launcher works from any directory. If running raw uvicorn from the
repository root, use the launcher there as well.

- API docs: <http://127.0.0.1:8000/docs>
- Admin dashboard: <http://127.0.0.1:8000/admin/>
- Health check: <http://127.0.0.1:8000/api/health>

The database file (`backend/clinic.db`) and tables are created automatically on
first startup. The admin account is seeded from `ADMIN_EMAIL` and
`ADMIN_PASSWORD` only when no admin account exists yet. Later profile changes
are kept in the database and are not overwritten from `.env` on restart.

To reset an existing admin password:

```bat
python -m app.seed --update
```

## Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `CLINIC_TIMEZONE` | `Asia/Kolkata` | Clinic timezone for “today”, reports, and date filters |
| `DATABASE_URL` | `sqlite:///./clinic.db` | SQLAlchemy database URL |
| `CORS_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173` | Allowed frontend origins |
| `SECRET_KEY` | dev placeholder | JWT signing key — change before deploying |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `480` | Admin session lifetime |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | empty | Admin account seeded on startup |
| `CLINIC_NAME` | `Dr. Gaurav Goyal Clinic` | Clinic name printed on WhatsApp receipts |
| `CLINIC_PHONE` | `+91 89685 07514` | Contact number printed on WhatsApp receipts |
| `CLINIC_EMAIL` | empty | Recipient for new-request notifications |
| `SMTP_HOST` / `SMTP_PORT` | empty / `587` | SMTP server |
| `SMTP_USERNAME` / `SMTP_PASSWORD` | empty | SMTP credentials |
| `SMTP_FROM` | SMTP username | Sender address |
| `SMTP_USE_TLS` | `true` | Start TLS before sending |
| `WHATSAPP_ENABLED` | `true` | Enable WhatsApp receipt endpoints and UI |
| `WHATSAPP_WORKER_URL` | `http://127.0.0.1:8765` | Local Baileys worker base URL |
| `WHATSAPP_WORKER_PORT` | `8765` | Port the Node worker listens on (read by the worker) |
| `WHATSAPP_WORKER_TOKEN` | empty | Shared secret between API and worker; required |
| `WHATSAPP_TIMEOUT_SECONDS` | `45` | Timeout for sending a receipt through the worker |
| `WHATSAPP_DEFAULT_COUNTRY_CODE` | `91` | Prefix added to 10-digit or leading-0 local numbers |
| `APPOINTMENT_RATE_LIMIT` | `10` per 60 s | Public submission limit per IP |
| `LOGIN_RATE_LIMIT` | `10` per 300 s | Login attempts per IP |

Email notifications are skipped when `SMTP_HOST` or `CLINIC_EMAIL` is empty, so
local development works without mail credentials.

## API overview

### Public

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Service health |
| `POST` | `/api/appointments` | Submit a consultation request |

Example request:

```json
{
  "name": "Asha Sharma",
  "phone": "+91 98765 43210",
  "whatsapp": "+919876543210",
  "email": "asha@example.com",
  "service_slug": "head-neck-oncology",
  "service_title": "Head & neck oncology",
  "preferred_date": "2026-12-20",
  "message": "I would like to discuss my reports.",
  "contact_consent": true
}
```

`contact_consent` must be `true`. `preferred_date` cannot be in the past.
`message` is limited to 500 characters. An optional `website` field acts as a
honeypot; leave it empty.

### Authentication

`POST /api/auth/login` accepts form-encoded `username` (email) and `password`,
matching the OAuth2 password flow used by the Swagger UI:

```bat
curl -X POST http://127.0.0.1:8000/api/auth/login ^
  -H "Content-Type: application/x-www-form-urlencoded" ^
  -d "username=admin@clinic.local&password=your-password"
```

The response contains `access_token`. Send it as
`Authorization: Bearer <token>` to admin routes.

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/auth/me` | Current admin profile |
| `PATCH` | `/api/auth/me` | Update the signed-in admin's name, email, and/or password; requires the current password |
| `GET` | `/api/admin/appointments` | List requests (`status`, `q`, `date_from`, `date_to`, `sort`, `limit`, `offset`) |
| `GET` | `/api/admin/appointments/{id}` | Request detail |
| `GET` | `/api/admin/appointments/{id}/receipt` | Latest WhatsApp receipt attempt for the request |
| `POST` | `/api/admin/appointments/{id}/confirm` | Send the WhatsApp receipt and mark the booking Scheduled |
| `PATCH` | `/api/admin/appointments/{id}` | Update `status` and/or `internal_note` |
| `DELETE` | `/api/admin/appointments/{id}` | Delete a request |
| `GET` | `/api/admin/appointments/export.csv` | Export filtered requests as CSV |
| `GET` | `/api/admin/stats` | All-time status counts and last-7-day total |
| `GET` | `/api/admin/analytics?days=30` | Daily trend, status mix, service mix, conversion and period comparison |
| `GET` | `/api/admin/whatsapp/status` | Worker reachability and WhatsApp connection status |
| `POST` | `/api/admin/whatsapp/pair` | Start a QR pairing session in the worker |
| `GET` | `/api/admin/expenses` | List expenses (`category`, `payment_method`, `q`, `date_from`, `date_to`, `sort`, `limit`, `offset`) |
| `GET` | `/api/admin/expenses/analytics?days=30` | Monthly trend, current/previous month totals, category and payment breakdowns (`days` accepts `7`–`365`) |
| `GET` | `/api/admin/expenses/export.csv` | Export filtered expenses as CSV |
| `POST` | `/api/admin/expenses` | Record an expense |
| `GET` | `/api/admin/expenses/{id}` | Expense detail |
| `PATCH` | `/api/admin/expenses/{id}` | Update an expense |
| `DELETE` | `/api/admin/expenses/{id}` | Delete an expense |

Status values: `new`, `contacted`, `scheduled`, `completed`, `cancelled`.
`sort` accepts `created_desc`, `created_asc`, `name_asc`, or `status` for
appointments, and `date_desc`, `date_asc`, `amount_desc`, `amount_asc`, or
`created_desc` for expenses. `days` for appointment analytics accepts `7`–`90`;
for expense analytics it accepts `7`–`365`. Date filters and report periods use
`CLINIC_TIMEZONE`, while timestamps are stored in UTC.

Expense categories: `rent`, `utilities`, `salaries`, `supplies`, `equipment`,
`maintenance`, `marketing`, `travel`, `professional_fees`, `insurance`, `taxes`,
`other`. Payment methods: `cash`, `upi`, `card`, `bank_transfer`, `cheque`,
`other`. Amounts are stored with two decimal places in INR and cannot be in the
future or zero/negative.

## Admin dashboard

Open <http://127.0.0.1:8000/admin/> and sign in with `ADMIN_EMAIL` and
`ADMIN_PASSWORD`. The dashboard is organised into five workspace views:

- **Overview** — KPI cards, 14-day request trend, status mix, top areas of care,
  and recent requests.
- **Requests** — status tabs, search/date filters, sorting, pagination, CSV
  export, and a slide-over workspace for status updates, staff-only notes,
  one-click booking confirmation with WhatsApp receipt, and deletion.
- **Expenses** — monthly/category/payment KPIs and charts, a searchable and
  filterable expense ledger with sorting and pagination, add/edit/delete modal,
  and spreadsheet-safe CSV export.
- **Reports** — selectable 7/14/30/90-day periods with conversion, period
  comparison, average daily volume, busiest day, trend, status, and service
  breakdowns.
- **My account** — view the signed-in admin's active status and update their
  name, email, and password after confirming the current password. Email changes
  refresh the session token automatically; self-deactivation is not available.

The dashboard is a static page; it authenticates against the API with a JWT
stored in `sessionStorage`. It is served by FastAPI, so no separate build step
is needed. Charts are inline SVG (no external chart library), and the layout is
responsive down to phone widths.

## WhatsApp booking receipts

Receipts are sent through a small local Node.js worker that uses the official
Baileys package (`baileys@7.2.2`). Node.js 20.12 or newer is required. The worker
handles QR linking and the WhatsApp connection; the FastAPI backend owns the
receipt text, number normalisation, and receipt history.

### Start the worker

1. Make sure `WHATSAPP_WORKER_TOKEN` is set to a long random value in
   `backend/.env`. The API and worker both read this file.
2. Install the worker dependencies once (from `backend/whatsapp-worker`):

```bat
cd backend\whatsapp-worker
npm install
```

3. Start the worker in its own terminal and keep it running:

```bat
npm start
```

The worker listens on `127.0.0.1:8765` by default and stores WhatsApp session
credentials under `backend/wa_auth/` (gitignored).

### Pair the clinic WhatsApp account

1. Sign in to the admin dashboard and click **WhatsApp receipts** in the
   sidebar.
2. Choose **Show QR code** if a QR code is not already visible.
3. On the clinic phone, open WhatsApp → **Linked devices** → **Link a device**
   and scan the QR code shown in the dashboard.
4. The modal and sidebar badge switch to **Connected**. You only need to pair
   once; the saved session is reused the next time the worker starts.

If the worker is offline, the dashboard shows **Offline** with the command to
start it. If the session is logged out from the phone, open the panel and
generate a new QR code.

### Confirm a booking and send the receipt

Open a request under **Requests** and use **Booking confirmation**:

- **Confirm booking & send receipt** sends the WhatsApp receipt to the
  patient's submitted WhatsApp number. On success the request moves to
  **Scheduled** and the message ID is stored.
- If sending fails, the request status is left unchanged and the failure is
  recorded so staff can retry from the same panel.
- Already scheduled or completed requests show **Resend WhatsApp receipt**;
  resending does not downgrade a completed request.
- Cancelled requests cannot be confirmed.
- The receipt includes the request reference, patient name, area of care,
  preferred date (when provided), and clinic phone. Staff-only internal notes
  and the patient's email address are never included.
- Ten-digit numbers and numbers starting with `0` are prefixed with
  `WHATSAPP_DEFAULT_COUNTRY_CODE`; numbers that already include a country code
  are kept as entered.

> **Operational note:** Baileys uses WhatsApp Web linked-device automation. Use
> a dedicated clinic WhatsApp account/number, keep `backend/wa_auth/` private
> and backed up, and review WhatsApp's terms before relying on automated
> sending. The worker binds to `127.0.0.1` and requires the shared token so it
> is not exposed to the network by default. Do not use it for bulk messaging.

## Connecting the React frontend

The current `ConsultationForm` prepares a WhatsApp message. To store requests in
the backend instead, submit JSON to the API:

```js
const response = await fetch("http://127.0.0.1:8000/api/appointments", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    name: formData.get("name"),
    phone: formData.get("phone"),
    whatsapp: formData.get("whatsapp"),
    email: formData.get("email"),
    service_slug: serviceSelect.value,
    service_title: serviceSelect.selectedOptions[0].textContent,
    preferred_date: formData.get("preferredDate") || null,
    message: formData.get("message") || null,
    contact_consent: formData.get("contactConsent") === "on",
  }),
});

if (!response.ok) {
  // Show a validation or retry message.
}
```

Keep the WhatsApp handoff as a fallback if the API is unreachable, or replace
the button with a normal form submission.

## Tests

```bat
cd backend
.venv\Scripts\activate
pip install -r requirements-dev.txt
pytest
```

The tests use a temporary SQLite database and a dedicated test admin account.
The WhatsApp worker HTTP calls are mocked in tests, so no real messages are
sent.

## Production notes

- Set a strong `SECRET_KEY` and a unique `ADMIN_PASSWORD`.
- Use PostgreSQL (or another managed database) instead of SQLite.
- Serve the API over HTTPS and restrict `CORS_ORIGINS` to the real frontend.
- The rate limiter is in-memory; use Redis or a reverse-proxy limit if running
  multiple workers.
- Back up the database regularly.
- Appointment notes may contain personal health information. Restrict access,
  avoid logging request bodies, and follow applicable privacy rules.
- Review the clinic's consent and retention policy before going live.
