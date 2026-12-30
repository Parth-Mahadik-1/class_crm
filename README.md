# ClassDesk — Coaching Institute Management (Phase 1)

Student and Staff account management, academic structure (Standards & Batches), role-based access control (`admin`, `staff`, `student`), attendance marking/register/CSV export, change history/undo, and in-app notifications.

Built with React + TypeScript + Vite + Tailwind CSS on the frontend and Python Flask + SQLAlchemy + Flask-Migrate on the backend (local SQLite now, portable standard SQLAlchemy models ready for PostgreSQL / Supabase in Stage 8).

## Local URLs

- Frontend: `http://localhost:5173`
- Backend: `http://localhost:5000`
- API base: `http://localhost:5000/api`

> Always open the app using `localhost` (not `127.0.0.1`) so `HttpOnly` JWT and CSRF cookies are shared across ports `5173` and `5000`.

## Prerequisites

- Python 3.11+
- Node.js 20+ and npm
- Git

## Project Structure

```text
.
├── backend/
│   ├── app/
│   │   ├── models/
│   │   ├── routes/
│   │   ├── services/
│   │   ├── middleware/
│   │   ├── schemas/
│   │   ├── utils/
│   │   ├── cli.py
│   │   ├── config.py
│   │   └── extensions.py
│   ├── database/
│   │   ├── schema/          # Generated table DDL via `flask export-sql`
│   │   └── queries/         # Read-only SELECT inspection queries
│   ├── migrations/
│   ├── tests/
│   ├── .env.example
│   ├── requirements.txt
│   └── run.py
└── frontend/
    ├── src/
    │   ├── components/
    │   ├── context/
    │   ├── hooks/
    │   ├── layouts/
    │   ├── pages/{admin,auth,staff,student}/
    │   ├── routes/
    │   ├── schemas/
    │   ├── services/
    │   └── utils/
    ├── .env.example
    └── package.json
```

## Setup From a Fresh Clone

### 1. Clone and create Python virtual environment

```powershell
git clone <repository-url>
cd "Class CRM"

python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r backend\requirements.txt
```

### 2. Configure Backend Environment & Database

Copy the sample environment file and set strong random keys for `SECRET_KEY` and `JWT_SECRET_KEY`:

```powershell
Copy-Item backend\.env.example backend\.env
```

Edit `backend\.env`:
- `DATABASE_URL=sqlite:///class_crm.db` (creates `backend/instance/class_crm.db` locally; replace with PostgreSQL URL in Stage 8)
- `SECRET_KEY=<long-random-string>`
- `JWT_SECRET_KEY=<different-long-random-string>`
- `FRONTEND_ORIGIN=http://localhost:5173`
- `FLASK_ENV=development`
- `JWT_COOKIE_SECURE=false` (`true` in HTTPS production)

Initialize the database schema and create the first Admin account:

```powershell
cd backend
flask db upgrade
flask create-admin
```

Optional — export inspectable SQL schema & read-only queries into `backend/database/`:

```powershell
flask export-sql
```

Start the backend API server on `http://localhost:5000`:

```powershell
python run.py
```

### 3. Configure and Start the Frontend

Open a second terminal from the repository root:

```powershell
cd frontend
npm install
Copy-Item .env.example .env
npm run dev
```

Open `http://localhost:5173` in Chrome or Edge.

### 4. Health Check

Verify backend + database readiness at:

```text
GET http://localhost:5000/api/health
```

Expected response (`200 OK`):

```json
{"database": "connected", "status": "ok"}
```

## Running Tests & Verification

All automated tests run against isolated temporary SQLite databases and do not modify `backend/instance/class_crm.db`.

### Backend Security, Role & API Suite (`pytest`)

```powershell
.\venv\Scripts\pytest.exe backend\tests -v
```

### Frontend Type Check & Production Build

```powershell
cd frontend
npm run build
```

### End-to-End Browser & Responsive Validation (Playwright)

```powershell
.\venv\Scripts\python.exe backend\tests\run_playwright_e2e.py
```

## Database Backup & Restore (SQLite & PostgreSQL)

For per-class Supabase PostgreSQL setup, row-level security, migrations across classes, backup/restore, and Admin recovery (`flask reset-admin`), see [docs/NEW_CLIENT.md](docs/NEW_CLIENT.md).

See [backend/database/README.md](backend/database/README.md) for SQLite inspection details.

```powershell
# Backup
$ts = Get-Date -Format "yyyyMMdd_HHmmss"
Copy-Item "backend\instance\class_crm.db" "backend\instance\class_crm.db.bak_$ts"

# Restore
Copy-Item "backend\instance\class_crm.db.bak_<TIMESTAMP>" "backend\instance\class_crm.db" -Force
```
