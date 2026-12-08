import { useCallback, useEffect, useState } from 'react';
import { outletsApi, rolesApi, usersApi } from '../api/endpoints';
import { extractApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useUi } from '../context/UiContext';
import {
  getInitials,
  sanitizePhoneInput,
  validateEmail,
  validatePassword,
  validatePhone,
  validateText,
} from '../utils/validators';
import CommonTable from '../components/CommonTable';
import Drawer from '../components/Drawer';
import StatusBadge from '../components/StatusBadge';
import OutletSelector from '../components/OutletSelector';
import FieldError from '../components/FieldError';

const EMPTY_FORM = {
  name: '',
  email: '',
  phone: '',
  password: '',
  role_id: '',
  manager_id: '',
  outlet_ids: [],
};

export default function UsersPage() {
  const { user: currentUser, hasPermission, hasAnyPermission } = useAuth();
  const { toast, confirm } = useUi();

  const [users, setUsers] = useState([]);
  const [roles, setRoles] = useState([]);
  const [managers, setManagers] = useState([]);
  const [outlets, setOutlets] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [sortBy, setSortBy] = useState('created_at');
  const [sortDir, setSortDir] = useState('desc');

  const [formDrawerOpen, setFormDrawerOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [viewing, setViewing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [showPwd, setShowPwd] = useState(false);

  useEffect(() => {
    rolesApi
      .list({ per_page: 100, status: 'active' })
      .then((res) => setRoles(res.items || []))
      .catch(() => {});
    outletsApi
      .list({ per_page: 100 })
      .then((res) => setOutlets(res.items || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await usersApi.list({
        search: debouncedSearch,
        role_id: roleFilter,
        status: statusFilter,
        page,
        per_page: perPage,
        sort_by: sortBy,
        sort_dir: sortDir,
      });
      setUsers(res.items);
      setPagination(res.pagination);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load users.'));
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, roleFilter, statusFilter, page, perPage, sortBy, sortDir]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const loadManagers = (excludeId = null) => {
    usersApi
      .managers(excludeId)
      .then((items) => setManagers(items || []))
      .catch(() => setManagers([]));
  };

  const openCreate = () => {
    setViewing(null);
    setEditing(null);
    setForm(EMPTY_FORM);
    setErrors({});
    setFormError('');
    setShowPwd(false);
    loadManagers(null);
    setFormDrawerOpen(true);
  };

  const openEdit = (u) => {
    setViewing(null);
    setEditing(u);
    setForm({
      name: u.name || '',
      email: u.email || '',
      phone: u.phone || '',
      password: '',
      role_id: u.role_id || '',
      manager_id: u.manager_id || '',
      outlet_ids: [...(u.outlet_ids || [])],
    });
    setErrors({});
    setFormError('');
    setShowPwd(false);
    loadManagers(u.id);
    setFormDrawerOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const nextErrors = {
      name: validateText(form.name, 'Full name', { required: true, min: 2, max: 150 }),
      email: validateEmail(form.email, { required: true }),
      phone: validatePhone(form.phone),
      password: validatePassword(form.password, { required: !editing }),
      role_id: !form.role_id ? 'Role is required.' : '',
      manager_id:
        editing && form.manager_id && Number(form.manager_id) === Number(editing.id)
          ? 'A user cannot be assigned as their own reporting manager.'
          : '',
    };
    setErrors(nextErrors);
    if (Object.values(nextErrors).some(Boolean)) return;

    setSaving(true);
    setFormError('');
    const payload = {
      name: form.name.trim(),
      email: form.email.trim(),
      phone: form.phone.trim(),
      role_id: Number(form.role_id),
      manager_id: form.manager_id ? Number(form.manager_id) : null,
      outlet_ids: form.outlet_ids,
    };
    if (form.password) payload.password = form.password;

    try {
      if (editing) {
        await usersApi.update(editing.id, payload);
        toast.success('User updated successfully.');
      } else {
        await usersApi.create(payload);
        toast.success('User created successfully.');
      }
      setFormDrawerOpen(false);
      loadUsers();
    } catch (err) {
      setFormError(extractApiError(err, 'Failed to save user.'));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (u) => {
    const nextState = !u.is_active;
    const ok = await confirm({
      title: nextState ? 'Activate User?' : 'Deactivate User?',
      message: nextState
        ? `Activate "${u.name}" so they can sign in?`
        : `Deactivate "${u.name}"? They will lose workspace access.`,
      confirmText: nextState ? 'Activate' : 'Deactivate',
      variant: nextState ? 'success' : 'danger',
      icon: nextState ? 'bi-person-check-fill' : 'bi-person-slash',
    });
    if (!ok) return;
    try {
      const updated = await usersApi.toggleStatus(u.id, nextState);
      toast.success(`User ${updated.is_active ? 'activated' : 'deactivated'}.`);
      loadUsers();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to update status.'));
    }
  };

  const activeFilterCount = (roleFilter ? 1 : 0) + (statusFilter ? 1 : 0);
  const selectedRoleName = roles.find((r) => String(r.id) === String(roleFilter))?.name || '';

  const columns = [
    {
      key: 'name',
      label: 'User',
      sortable: true,
      render: (u) => (
        <div className="d-flex align-items-center gap-2">
          <div className="odms-avatar rounded-circle bg-primary bg-opacity-10 text-primary fw-semibold d-flex align-items-center justify-content-center">
            {getInitials(u.name)}
          </div>
          <div>
            <div className="fw-semibold">{u.name}</div>
            <div className="text-muted" style={{ fontSize: '0.74rem' }}>
              {u.email}
            </div>
          </div>
        </div>
      ),
    },
    {
      key: 'role',
      label: 'Role',
      sortable: true,
      render: (u) => <span className="odms-pill odms-pill-primary">{u.role_name}</span>,
    },
    {
      key: 'manager',
      label: 'Manager',
      sortable: true,
      render: (u) => <span>{u.manager_name || '—'}</span>,
    },
    {
      key: 'outlets',
      label: 'Assigned Outlets',
      render: (u) =>
        u.is_company_admin ? (
          <span className="odms-pill odms-pill-neutral">All Outlets</span>
        ) : u.assigned_outlets?.length ? (
          <div className="d-flex flex-wrap gap-1">
            {u.assigned_outlets.map((o) => (
              <span key={o.id} className="odms-pill odms-pill-info">
                {o.name}
              </span>
            ))}
          </div>
        ) : (
          <span className="text-muted">—</span>
        ),
    },
    {
      key: 'status',
      label: 'Status',
      sortable: true,
      render: (u) =>
        u.id !== currentUser?.id && hasPermission('user.toggle_status') ? (
          <div className="form-check form-switch d-inline-flex align-items-center gap-2 mb-0">
            <input
              className="form-check-input odms-switch-lg"
              type="checkbox"
              role="switch"
              checked={u.is_active}
              onChange={() => handleToggleStatus(u)}
            />
            <span className={`small fw-medium ${u.is_active ? 'text-success' : 'text-secondary'}`}>
              {u.is_active ? 'Active' : 'Inactive'}
            </span>
          </div>
        ) : (
          <StatusBadge isActive={u.is_active} />
        ),
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (u) => (
        <div className="d-inline-flex gap-1">
          <button
            type="button"
            className="odms-icon-btn"
            onClick={() => {
              setFormDrawerOpen(false);
              setViewing(u);
            }}
            title="View"
          >
            <i className="bi bi-eye" />
          </button>
          {hasAnyPermission(['user.update', 'user.assign_manager']) && (
            <button
              type="button"
              className="odms-icon-btn"
              onClick={() => openEdit(u)}
              title="Edit"
            >
              <i className="bi bi-pencil" />
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <>
      <div className="odms-page-header">
        <div>
          <h1 className="odms-page-title">Users</h1>
          <p className="odms-page-subtitle">
            Manage team members within <strong className="text-dark">{currentUser?.company_name}</strong>,
            their roles, managers, and outlet scope.
          </p>
        </div>
        {hasPermission('user.create') && (
          <button
            type="button"
            className="btn btn-primary d-inline-flex align-items-center gap-1"
            onClick={openCreate}
          >
            <i className="bi bi-plus-lg" />
            <span>New User</span>
          </button>
        )}
      </div>

      <CommonTable
        columns={columns}
        data={users}
        loading={loading}
        loadingText="Loading users..."
        error={error}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search by name, email, or phone..."
        activeFilterCount={activeFilterCount}
        onResetFilters={() => {
          setRoleFilter('');
          setStatusFilter('');
          setPage(1);
        }}
        activeChips={
          <>
            {roleFilter && (
              <span className="odms-filter-chip">
                Role: {selectedRoleName}
                <button
                  type="button"
                  onClick={() => {
                    setRoleFilter('');
                    setPage(1);
                  }}
                >
                  &times;
                </button>
              </span>
            )}
            {statusFilter && (
              <span className="odms-filter-chip">
                Status: {statusFilter}
                <button
                  type="button"
                  onClick={() => {
                    setStatusFilter('');
                    setPage(1);
                  }}
                >
                  &times;
                </button>
              </span>
            )}
          </>
        }
        filterContent={
          <>
            <div>
              <label className="form-label">Role</label>
              <select
                className="form-select form-select-sm"
                value={roleFilter}
                onChange={(e) => {
                  setRoleFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All Roles</option>
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="form-label">Status</label>
              <select
                className="form-select form-select-sm"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All Statuses</option>
                <option value="active">Active Only</option>
                <option value="inactive">Inactive Only</option>
              </select>
            </div>
          </>
        }
        sortBy={sortBy}
        sortDir={sortDir}
        onSortChange={(ev) => {
          setSortBy(ev.sortBy);
          setSortDir(ev.sortDir);
          setPage(1);
        }}
        pagination={pagination}
        onPageChange={setPage}
        onPerPageChange={(size) => {
          setPerPage(size);
          setPage(1);
        }}
        emptyIcon="bi-people"
        emptyTitle="No users found"
        emptySubtitle="Add team members and assign their role, manager, and outlets."
      />

      {/* Create / Edit User Drawer */}
      <Drawer
        open={formDrawerOpen}
        title={editing ? 'Edit User' : 'New User'}
        subtitle={
          editing
            ? 'Update user profile, role, manager, or outlets'
            : 'Add a new user to your company workspace'
        }
        icon="bi-person-plus-fill"
        size="md"
        onClose={() => setFormDrawerOpen(false)}
        footer={
          <>
            <button
              type="button"
              className="btn btn-soft"
              onClick={() => setFormDrawerOpen(false)}
            >
              Cancel
            </button>
            <button type="submit" form="userForm" className="btn btn-primary" disabled={saving}>
              {saving && <span className="spinner-border spinner-border-sm me-1" />}
              {editing ? 'Save Changes' : 'Create User'}
            </button>
          </>
        }
      >
        <form id="userForm" onSubmit={handleSave} noValidate>
          {formError && <div className="alert alert-danger small py-2 mb-3">{formError}</div>}

          <div className="row g-3">
            <div className="col-md-6">
              <label className="form-label">
                Full Name<span className="odms-required">*</span>
              </label>
              <input
                type="text"
                className={`form-control ${errors.name ? 'is-invalid' : ''}`}
                maxLength={150}
                placeholder="Neha Verma"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
              <FieldError message={errors.name} />
            </div>
            <div className="col-md-6">
              <label className="form-label">
                Email Address<span className="odms-required">*</span>
              </label>
              <input
                type="email"
                className={`form-control ${errors.email ? 'is-invalid' : ''}`}
                maxLength={150}
                placeholder="neha@company.com"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
              <FieldError message={errors.email} />
            </div>
            <div className="col-md-6">
              <label className="form-label">Phone Number</label>
              <input
                type="tel"
                inputMode="tel"
                className={`form-control ${errors.phone ? 'is-invalid' : ''}`}
                maxLength={20}
                placeholder="+971 50 123 4567"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: sanitizePhoneInput(e.target.value) })}
              />
              <FieldError message={errors.phone} />
            </div>
            <div className="col-md-6">
              <label className="form-label">
                Password{!editing && <span className="odms-required">*</span>}
                {editing && <span className="text-muted fw-normal"> (optional)</span>}
              </label>
              <div className="input-group">
                <input
                  type={showPwd ? 'text' : 'password'}
                  className={`form-control ${errors.password ? 'is-invalid' : ''}`}
                  maxLength={64}
                  placeholder={editing ? 'Leave blank to keep current' : 'Min 6 characters'}
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                />
                <button
                  type="button"
                  className="btn btn-soft"
                  onClick={() => setShowPwd((s) => !s)}
                >
                  <i className={`bi ${showPwd ? 'bi-eye-slash' : 'bi-eye'}`} />
                </button>
              </div>
              <FieldError message={errors.password} />
            </div>
            <div className="col-md-6">
              <label className="form-label">
                Role<span className="odms-required">*</span>
              </label>
              <select
                className={`form-select ${errors.role_id ? 'is-invalid' : ''}`}
                value={form.role_id}
                onChange={(e) => setForm({ ...form, role_id: e.target.value })}
              >
                <option value="">Select role...</option>
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
              <FieldError message={errors.role_id} />
            </div>
            <div className="col-md-6">
              <label className="form-label">Reporting Manager</label>
              <select
                className={`form-select ${errors.manager_id ? 'is-invalid' : ''}`}
                value={form.manager_id}
                onChange={(e) => setForm({ ...form, manager_id: e.target.value })}
              >
                <option value="">No reporting manager</option>
                {managers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.role_name})
                  </option>
                ))}
              </select>
              <FieldError message={errors.manager_id} />
            </div>
            {outlets.length > 0 && (
              <div className="col-12">
                <label className="form-label">Assigned Outlets</label>
                <OutletSelector
                  outlets={outlets}
                  selectedIds={form.outlet_ids}
                  onChange={(ids) => setForm({ ...form, outlet_ids: ids })}
                />
              </div>
            )}
          </div>
        </form>
      </Drawer>

      {/* View User Drawer */}
      <Drawer
        open={!!viewing}
        title={viewing?.name || 'User Details'}
        subtitle={viewing?.email || ''}
        icon="bi-person-badge"
        badgeText={viewing?.role_name || ''}
        badgeClass="odms-pill-primary"
        size="sm"
        onClose={() => setViewing(null)}
        footer={
          <>
            <button type="button" className="btn btn-soft" onClick={() => setViewing(null)}>
              Close
            </button>
            {viewing && hasAnyPermission(['user.update', 'user.assign_manager']) && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => openEdit(viewing)}
              >
                <i className="bi bi-pencil me-1" />
                Edit User
              </button>
            )}
          </>
        }
      >
        {viewing && (
          <>
            <div className="odms-detail-section">
              <div className="row g-3">
                <div className="col-6">
                  <div className="odms-detail-label">Phone</div>
                  <div className="odms-detail-value">{viewing.phone || '—'}</div>
                </div>
                <div className="col-6">
                  <div className="odms-detail-label">Status</div>
                  <StatusBadge isActive={viewing.is_active} />
                </div>
                <div className="col-6">
                  <div className="odms-detail-label">Role</div>
                  <div className="odms-detail-value">{viewing.role_name}</div>
                </div>
                <div className="col-6">
                  <div className="odms-detail-label">Reporting Manager</div>
                  <div className="odms-detail-value">{viewing.manager_name || 'None assigned'}</div>
                </div>
              </div>
            </div>

            <div className="odms-detail-section">
              <div className="odms-detail-label mb-2">Outlet Scope</div>
              {viewing.is_company_admin ? (
                <span className="odms-pill odms-pill-neutral">All Company Outlets</span>
              ) : viewing.assigned_outlets?.length > 0 ? (
                <div className="d-flex flex-wrap gap-1">
                  {viewing.assigned_outlets.map((o) => (
                    <span key={o.id} className="odms-pill odms-pill-info">
                      {o.name}
                    </span>
                  ))}
                </div>
              ) : (
                <span className="text-muted small">No outlets assigned</span>
              )}
            </div>
          </>
        )}
      </Drawer>
    </>
  );
}
