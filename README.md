# Order Delivery Management System (ODMS) — Full-Stack MVP

A multi-company **Order Delivery Management System** built with **Angular 16 + Bootstrap 5** on the frontend and a **modular Python Flask + SQLAlchemy + Alembic** backend.

## Project Structure

```text
c:\Sam\POS\
├── backend/
│   ├── app.py                     # Flask entrypoint
│   ├── app/
│   │   ├── __init__.py            # App factory, CORS, SQLite FK pragma, CLI commands
│   │   ├── config.py              # Dev / Test / Prod configs (DATABASE_URL ready)
│   │   ├── extensions.py          # SQLAlchemy + Alembic Migrate
│   │   ├── seed.py                # Idempotent system roles, Super Admin & demo data
│   │   ├── common/                # Auth/RBAC guards, fixed permission catalogue, validators, responses
│   │   └── modules/               # Feature-based modular folders (models + routes per domain)
│   │       ├── auth/
│   │       ├── companies/
│   │       ├── roles/
│   │       ├── users/
│   │       ├── outlets/
│   │       ├── riders/
│   │       ├── dashboard/
│   │       └── docs/              # OpenAPI 3.0 spec + Swagger UI (/api/docs)
│   ├── migrations/                # Alembic migrations
│   └── tests/                     # Pytest acceptance test suite
├── frontend/                      # Angular 16 + Bootstrap 5.3 + Bootstrap Icons
├── frontend-react/                # React 18 + Vite + Bootstrap 5.3 + Bootstrap Icons
└── docs/
    ├── ARCHITECTURE_AND_ERD.md
    └── ODMS_API.postman_collection.json
```

## Quick Start

### 1. Backend (Python Flask)

```powershell
cd c:\Sam\POS\backend
.\.venv\Scripts\flask.exe --app app.py db upgrade
.\.venv\Scripts\flask.exe --app app.py seed
.\.venv\Scripts\python.exe app.py
```

- API Base URL: `http://localhost:5001/api`
- Swagger UI: `http://localhost:5001/api/docs`
- OpenAPI JSON: `http://localhost:5001/api/openapi.json`
- Run backend tests: `.\.venv\Scripts\pytest.exe -v`

### 2. Frontend (Angular 16 + Bootstrap 5)

```powershell
cd frontend
npx ng serve --port 4201
```

- App URL: `http://localhost:4201`
- Production build: `npm run build`

### 3. Frontend (React 18 + Vite + Bootstrap 5)

```powershell
cd frontend-react
npm install
npm run dev
```

- App URL: `http://localhost:5173`
- Production build: `npm run build`
- Full documentation: [frontend-react/README.md](frontend-react/README.md)

## Demo Login Credentials (Seeded)

| Role | Email | Password | Scope |
|---|---|---|---|
| **Super Admin** | `superadmin@odms.local` | `Admin@123` | Global — Companies management |
| **Company Admin (Jeebly Express)** | `admin@jeebly-demo.local` | `Admin@123` | Company 1 — All roles, users, outlets, riders |
| **Outlet Manager (Jeebly Express)** | `manager@jeebly-demo.local` | `Manager@123` | Company 1 — Assigned to **Dubai Marina Hub** only |
| **Company Admin (FreshMart)** | `admin@freshmart-demo.local` | `Admin@123` | Company 2 — Isolated tenant |
