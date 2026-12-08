# ODMS — Order Delivery Management System (MVP) Architecture & ERD

## 1. Architecture Overview

The Order Delivery Management System (ODMS) is built with a clean **feature-based modular architecture** across both the Python backend and Angular 16 frontend:

- **Backend (`c:\Sam\POS\backend`)**: Python 3 + Flask + SQLAlchemy 2 + Alembic (`Flask-Migrate`) + PyJWT.
  - Organized by domain module under `app/modules/<feature>/` where every module co-locates its `models.py`, `routes.py`, and optional `service.py`:
    - `modules/auth` — Login, logout (JWT revocation blocklist), `/api/auth/me`
    - `modules/companies` — Super Admin company management + atomic Company & Company Admin provisioning
    - `modules/roles` — Fixed permission catalogue + company-scoped custom RBAC roles
    - `modules/users` — Company-scoped user CRUD, reporting manager assignment, user-outlet mapping
    - `modules/outlets` — Company-scoped outlet CRUD, outlet-manager assignment & outlet-scope access checks
    - `modules/riders` — `OPEN` & `OUTLET_LINKED` rider CRUD + rider-outlet mapping
    - `modules/dashboard` — Role-, tenant-, and outlet-scoped KPI summary
    - `modules/docs` — OpenAPI 3.0 spec (`/api/openapi.json`) & interactive Swagger UI (`/api/docs`)
  - Shared cross-cutting utilities live in `app/common/` (`auth_guard.py`, `permissions.py`, `responses.py`, `validators.py`).
- **Database**: Relational SQL database via SQLAlchemy + Alembic migrations. Defaults to SQLite (`backend/instance/odms.db` with `PRAGMA foreign_keys=ON`), and seamlessly switches to PostgreSQL or MySQL via the `DATABASE_URL` environment variable.
- **Frontend (`c:\Sam\POS\frontend`)**: Direct **Angular 16** + **Bootstrap 5.3** + **Bootstrap Icons**.
  - Feature-based lazy-loaded modules (`auth`, `dashboard`, `companies`, `roles`, `users`, `outlets`, `riders`).
  - Reactive state (`BehaviorSubject`), HTTP Bearer interceptor, Route Guards (`AuthGuard`, `GuestGuard`, `SuperAdminGuard`, `PermissionGuard`), `*appHasPermission` structural directive, Reactive Forms (`FormGroup`, `FormArray`, custom validators), `@Input`/`@Output` reusable components, Custom Pipes, and RxJS operators (`debounceTime`, `distinctUntilChanged`, `switchMap`, `catchError`, `finalize`, `takeUntil`).

## 2. Entity Relationship Diagram (ERD)

```mermaid
erDiagram
    COMPANIES ||--o{ ROLES : "owns"
    COMPANIES ||--o{ USERS : "employs"
    COMPANIES ||--o{ OUTLETS : "operates"
    COMPANIES ||--o{ RIDERS : "registers"
    ROLES ||--o{ ROLE_PERMISSIONS : "grants"
    ROLES ||--o{ USERS : "assigned_to"
    USERS ||--o{ USERS : "manages (manager_id)"
    USERS ||--o{ USER_OUTLETS : "assigned_to"
    OUTLETS ||--o{ USER_OUTLETS : "managed_by"
    RIDERS ||--o{ RIDER_OUTLETS : "linked_to"
    OUTLETS ||--o{ RIDER_OUTLETS : "serves"

    COMPANIES {
        int id PK
        string name UK
        string code UK
        string email
        string phone
        string address
        bool is_active
        int created_by
        datetime created_at
        datetime updated_at
    }

    ROLES {
        int id PK
        int company_id FK
        string name
        string code
        string description
        bool is_system
        bool is_active
        int created_by
    }

    ROLE_PERMISSIONS {
        int id PK
        int role_id FK
        string permission_code
    }

    USERS {
        int id PK
        int company_id FK
        int role_id FK
        int manager_id FK
        string name
        string email UK
        string phone
        string password_hash
        bool is_active
        int created_by
    }

    OUTLETS {
        int id PK
        int company_id FK
        string name
        string code
        string address
        string city
        string phone
        bool is_active
        int created_by
    }

    USER_OUTLETS {
        int id PK
        int user_id FK
        int outlet_id FK
        int created_by
    }

    RIDERS {
        int id PK
        int company_id FK
        string name
        string phone
        string email
        string vehicle_type
        string vehicle_number
        string category
        bool is_active
        int created_by
    }

    RIDER_OUTLETS {
        int id PK
        int rider_id FK
        int outlet_id FK
        int created_by
    }
```

## 3. Security & Isolation Rules Enforced by Backend

1. **Tenant Isolation (FR-02)**: Every company-scoped query derives `company_id` from `g.current_user.company_id`. Client-supplied mismatched `company_id` values are rejected with `403 TENANT_ISOLATION_VIOLATION`.
2. **Atomic Provisioning (FR-01)**: Creating a company seeds its `COMPANY_ADMIN` system role and creates the initial Company Admin user in the same transaction; any error rolls back the entire transaction.
3. **RBAC Enforcement (FR-04)**: Backend checks `@require_permission(...)` on every endpoint. System roles (`is_system=True`) cannot be edited or deactivated by company users.
4. **Manager Rules (FR-06)**: `manager_id` must reference an active user in the same company; self-assignment (`manager_id == user.id`) returns `400`.
5. **Outlet Scope (FR-08)**: Company Admins access all company outlets; Outlet Managers and outlet-scoped users access only mapped outlets (`403 OUTLET_SCOPE_DENIED` on unassigned outlets).
6. **Rider Category Rules (FR-09, FR-10)**: `OPEN` riders require no outlets; `OUTLET_LINKED` riders require at least one same-company outlet mapping.

## 4. Known MVP Limitations (Deferred per SRS Section 1.2)

- Multi-level user hierarchy / delegated administration
- Advanced audit-log viewer, analytics reports, notifications, wallets, GPS tracking, shift management
- Order lifecycle (creation, dispatch, route optimization, proof of delivery)
- Dynamic field-level permissions
