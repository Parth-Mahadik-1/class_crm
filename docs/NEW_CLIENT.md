# Per-Class / New Client Deployment Guide

Use this guide to launch an isolated Coaching Institute Management deployment for a new class or client. Every class deployment has its own Supabase PostgreSQL database, Flask secrets, frontend URL, institute name, and initial Admin account.

> **Never share** `.env` files, `DATABASE_URL` strings, `SECRET_KEY`, `JWT_SECRET_KEY`, or Admin credentials between classes.

---

## 1. Create a Dedicated Supabase PostgreSQL Database

1. Sign in to Supabase and create a **new project** for the class.
2. Open **Project Settings -> Connect** (or the **Connect** button in the top bar).
3. Select **URI** connection string:
   - If your host/network does not support IPv6, choose the **Session Pooler** URI (`pooler.supabase.com`, port `5432`).
   - Require SSL by keeping `?sslmode=require` (append `?sslmode=require` if omitted).
4. Replace the password placeholder with the project's database password.
5. Do **not** configure or use Supabase Auth, Storage, or Supabase client SDKs—Flask owns all authentication, cookies, and data access.

---

## 2. Clone and Install Dependencies

```powershell
git clone <repository-url> "<class-folder-name>"
cd "<class-folder-name>"

python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r backend\requirements.txt

cd frontend
npm install
cd ..
```

---

## 3. Configure Per-Class Environment Files

### Backend (`backend/.env`)

Copy `backend/.env.example` to `backend/.env`:

```powershell
Copy-Item backend\.env.example backend\.env
```

Set unique values for this class in `backend/.env` (never print or commit `backend/.env`):

```env
# Supabase API (optional — used ONLY by check_db.py / Stage 8 tests to verify Public Data API refusal)
SUPABASE_URL=https://<project-ref>.supabase.co
SUPABASE_KEY=<publishable-or-anon-key>

# PostgreSQL Database (direct or Session Pooler URI; SSL auto-required for Supabase hosts)
DATABASE_URL=postgresql://postgres:<db-password>@db.<project-ref>.supabase.co:5432/postgres
# Session Pooler (use if IPv6 is unavailable):
# DATABASE_URL=postgresql://postgres.<project-ref>:<db-password>@aws-0-<region>.pooler.supabase.com:5432/postgres?sslmode=require

# Flask
FLASK_APP=run.py
FLASK_ENV=production
INSTITUTE_NAME=<Class Name Here>
SECRET_KEY=<unique-random-secret>
JWT_SECRET_KEY=<different-unique-random-jwt-secret>
FRONTEND_ORIGIN=https://<class-domain>
JWT_COOKIE_SECURE=true
JWT_ACCESS_TOKEN_EXPIRES_MINUTES=480
RATELIMIT_STORAGE_URI=memory://
```

> Note: For local HTTP testing against Supabase from `http://localhost:5173`, set `FLASK_ENV=development`, `FRONTEND_ORIGIN=http://localhost:5173`, and `JWT_COOKIE_SECURE=false`.

### Frontend (`frontend/.env`)

Copy `frontend/.env.example` to `frontend/.env`:

```powershell
Copy-Item frontend\.env.example frontend\.env
```

Set class-specific build variables:

```env
VITE_API_BASE_URL=https://<api-domain>/api
VITE_INSTITUTE_NAME=<Class Name Here>
VITE_APP_TAGLINE=Coaching Institute Management
```

For local testing:

```env
VITE_API_BASE_URL=http://localhost:5000/api
VITE_INSTITUTE_NAME=<Class Name Here>
VITE_APP_TAGLINE=Coaching Institute Management
```

---

## 4. Initialize Schema, Enable RLS, and Create the First Admin

All schema creation and Row Level Security setup are handled through Flask-Migrate (`backend/migrations/`). Never create tables manually with raw SQL.

```powershell
cd backend

# 1. Apply all migrations onto the empty database
# (On PostgreSQL, migration 9f4c2a1b7d30 automatically enables RLS with zero public policies on every table)
flask db upgrade

# 2. Create the class's initial Admin account (prompts interactively; no password CLI argument)
flask create-admin
```

The new Admin created by `flask create-admin` starts with a temporary password and **must change it on first login**.

### Verify Health & Supabase Public Data API Refusal

1. Start the backend (`python run.py` locally, or your production WSGI server) and check:
   - `GET <API_BASE>/health` returns `200 {"database": "connected", "status": "ok"}`.
2. In Supabase **Database -> Tables** (or SQL verification), confirm every table shows **RLS enabled** and **0 public policies**. Any public REST call (`/rest/v1/users`, `/rest/v1/students`, etc.) with the project's `anon` key returns empty/refused access (`0` rows / permission denied) while Flask continues reading and writing through PostgreSQL normally.

---

## 5. Build and Start the Frontend

```powershell
cd frontend
npm run build
# For local verification: npm run preview (or npm run dev)
```

Sign in as the new Admin -> complete the forced first-login password change -> begin creating Standards, Batches, Staff, and Students. Admins can later update their own Login ID or password anytime from **My Profile**.

---

## 6. Updating & Migrating an Existing Class Deployment

Always back up the database **before** applying code updates or migrations:

```powershell
# 1. Backup PostgreSQL database (run from a machine with pg_dump installed)
pg_dump "<DATABASE_URL>" --format=custom --no-owner --no-privileges -f "backup_<class>_YYYYMMDD.dump"

# 2. Pull updated application code and install dependencies
git pull
pip install -r backend\requirements.txt

# 3. Apply pending schema migrations
cd backend
flask db upgrade

# 4. Rebuild frontend and restart backend/frontend services
cd ..\frontend
npm install
npm run build
```

---

## 7. Backup & Restore

### PostgreSQL / Supabase

```powershell
# Backup
pg_dump "<DATABASE_URL>" --format=custom --no-owner --no-privileges -f "class_backup.dump"

# Restore into a target PostgreSQL database
pg_restore --clean --if-exists --no-owner --no-privileges --dbname="<TARGET_DATABASE_URL>" "class_backup.dump"
```

### Local SQLite Development

```powershell
# Backup
$ts = Get-Date -Format "yyyyMMdd_HHmmss"
Copy-Item "backend\instance\class_crm.db" "backend\instance\class_crm.db.bak_$ts"

# Restore
Copy-Item "backend\instance\class_crm.db.bak_<TIMESTAMP>" "backend\instance\class_crm.db" -Force
```

---

## 8. Admin Account Recovery (`flask reset-admin`)

If an Admin forgets their password or needs their Login ID updated from the server CLI:

```powershell
cd backend
flask reset-admin
```

- Prompts securely for the existing Admin Login ID, optional new Login ID, and hidden/confirmed temporary password (**never** pass passwords as command-line arguments).
- A reset password is marked temporary (`must_change_password = true`), forcing a password change on next login.
- Increments `token_version` immediately so all previously issued Admin sessions stop working right away.
