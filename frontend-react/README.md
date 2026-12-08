# ODMS React Frontend (Vite + React 18 + Bootstrap 5)

Clean, simple, modular React frontend for the **Order Delivery Management System (ODMS)** with full end-to-end parity with the Angular frontend and Flask backend API.

## Features

- **Authentication & Profile**: Login (with quick-fill demo accounts), Register Company (atomic company + admin setup), Logout confirmation, My Profile & Avatar upload (Drawer), Change Password (Drawer).
- **Dashboard**: Global Super Admin metrics + recent companies table, or Company / Outlet-scoped KPIs + active session permissions.
- **Full CRUD Modules**:
  - **Companies** (Super Admin): List, search, status filter, sort, paginate, create company + initial admin, edit, view details, toggle status.
  - **Roles & Permissions**: List, filter, create/edit custom roles with interactive `PermissionMatrix`, read-only view drawer with grouped permissions, system role protection, toggle status.
  - **Users**: List, role + status filters, create/edit with role, reporting manager (self-manager blocked), outlet assignment, view details, toggle status.
  - **Outlets**: List, filter, create/edit, assign outlet managers drawer, view details, toggle status.
  - **Riders**: List, category/outlet/status filters, create/edit (`OPEN` vs `OUTLET_LINKED` with required outlet mapping), view details, toggle status.
- **Reusable Architecture**:
  - Single **`CommonTable`** component managing search, filter dropdown, active filter chips, column sorting (asc/desc), loading/empty states, and pagination (rows-per-page + First/Prev/Pages/Next/Last).
  - Slide-over **`Drawer`** component for all Create, Edit, View, Assign, Profile, and Password panels.
  - Dynamic **Breadcrumbs** (`Home > Current Section`) and **Accent Theme Customizer**.
  - Strict client-side form validations (strict email, phone character sanitization + 7–15 digit validation, min/max lengths, password match).

## Folder Structure

```text
frontend-react/
├── index.html
├── package.json
├── vite.config.js
├── .env.example
└── src/
    ├── main.jsx                  # Entry point + Bootstrap 5 & common CSS imports
    ├── App.jsx                   # Routes & RBAC ProtectedRoute wiring
    ├── styles/common.css         # Shared modern Bootstrap 5 design system
    ├── api/
    │   ├── client.js             # Axios instance, JWT interceptor, error helper
    │   └── endpoints.js          # Clean API functions for every module
    ├── context/
    │   ├── AuthContext.jsx       # Auth session, user state, permission helpers
    │   └── UiContext.jsx         # Toasts, confirm dialog, theme accent color
    ├── utils/
    │   └── validators.js         # Reusable validators + phone input sanitizer
    ├── components/
    │   ├── Layout.jsx            # Topbar, Sidebar, Breadcrumbs, Profile/Password Drawers
    │   ├── CommonTable.jsx       # Single reusable table + sorting + pagination
    │   ├── Drawer.jsx            # Reusable right slide-over drawer
    │   ├── FilterDropdown.jsx    # Reusable filter popover
    │   ├── PermissionMatrix.jsx  # Role permission selector
    │   ├── OutletSelector.jsx    # Multi-outlet selector
    │   ├── ProtectedRoute.jsx    # Auth/Guest/RBAC route guards
    │   ├── StatusBadge.jsx
    │   ├── FieldError.jsx
    │   ├── ToastContainer.jsx
    │   └── ConfirmModal.jsx
    └── pages/
        ├── LoginPage.jsx
        ├── RegisterPage.jsx
        ├── DashboardPage.jsx
        ├── CompaniesPage.jsx
        ├── RolesPage.jsx
        ├── UsersPage.jsx
        ├── OutletsPage.jsx
        └── RidersPage.jsx
```

## How to Run

### 1. Start the Flask Backend (Port 5001)

```powershell
cd backend
.\.venv\Scripts\python.exe app.py
```

### 2. Install & Start the React Frontend (Port 5173)

```powershell
cd frontend-react
npm install
npm run dev
```

Open **http://localhost:5173** in your browser.

> Optional: Copy `.env.example` to `.env` if your backend runs on a different URL.

### 3. Production Build

```powershell
cd frontend-react
npm run build
npm run preview
```

## Demo Accounts

| Role | Email | Password |
| :--- | :--- | :--- |
| Super Admin | `superadmin@odms.local` | `Admin@123` |
| Company Admin (Jeebly Express) | `admin@jeebly-demo.local` | `Admin@123` |
| Outlet Manager (Dubai Marina Hub) | `manager@jeebly-demo.local` | `Manager@123` |
| Company Admin (FreshMart) | `admin@freshmart-demo.local` | `Admin@123` |
