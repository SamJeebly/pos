import { useCallback, useEffect, useState } from 'react';
import { rolesApi } from '../api/endpoints';
import { extractApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useUi } from '../context/UiContext';
import { validateText } from '../utils/validators';
import CommonTable from '../components/CommonTable';
import Drawer from '../components/Drawer';
import StatusBadge from '../components/StatusBadge';
import PermissionMatrix from '../components/PermissionMatrix';
import FieldError from '../components/FieldError';

export default function RolesPage() {
  const { hasPermission } = useAuth();
  const { toast, confirm } = useUi();

  const [roles, setRoles] = useState([]);
  const [modules, setModules] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [sortBy, setSortBy] = useState('is_system');
  const [sortDir, setSortDir] = useState('desc');

  const [formDrawerOpen, setFormDrawerOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [viewing, setViewing] = useState(null);
  const [form, setForm] = useState({ name: '', description: '', permissions: [] });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const loadCatalogue = useCallback(async () => {
    try {
      const mods = await rolesApi.catalogue();
      setModules(mods || []);
    } catch {
      setModules([]);
    }
  }, []);

  useEffect(() => {
    loadCatalogue();
  }, [loadCatalogue]);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const loadRoles = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await rolesApi.list({
        search: debouncedSearch,
        status: statusFilter,
        page,
        per_page: perPage,
        sort_by: sortBy,
        sort_dir: sortDir,
      });
      setRoles(res.items);
      setPagination(res.pagination);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load roles.'));
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, statusFilter, page, perPage, sortBy, sortDir]);

  useEffect(() => {
    loadRoles();
  }, [loadRoles]);

  const openCreate = () => {
    if (modules.length === 0) loadCatalogue();
    setViewing(null);
    setEditing(null);
    setForm({ name: '', description: '', permissions: [] });
    setErrors({});
    setFormError('');
    setFormDrawerOpen(true);
  };

  const openEdit = (role) => {
    if (role.is_system) {
      openView(role);
      return;
    }
    if (modules.length === 0) loadCatalogue();
    setViewing(null);
    setEditing(role);
    setForm({
      name: role.name || '',
      description: role.description || '',
      permissions: [...(role.permissions || [])],
    });
    setErrors({});
    setFormError('');
    setFormDrawerOpen(true);
  };

  const openView = (role) => {
    if (modules.length === 0) loadCatalogue();
    setFormDrawerOpen(false);
    setViewing(role);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const nextErrors = {
      name: validateText(form.name, 'Role name', { required: true, min: 2, max: 100 }),
      description: validateText(form.description, 'Description', { max: 300 }),
      permissions:
        form.permissions.length === 0 ? 'Select at least one permission for this role.' : '',
    };
    setErrors(nextErrors);
    if (Object.values(nextErrors).some(Boolean)) return;

    setSaving(true);
    setFormError('');
    const payload = {
      name: form.name.trim(),
      description: form.description.trim(),
      permissions: form.permissions,
    };
    try {
      if (editing) {
        await rolesApi.update(editing.id, payload);
        toast.success('Custom role updated.');
      } else {
        await rolesApi.create(payload);
        toast.success('Custom role created.');
      }
      setFormDrawerOpen(false);
      loadRoles();
    } catch (err) {
      setFormError(extractApiError(err, 'Failed to save role.'));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (role) => {
    if (role.is_system) return;
    const nextState = !role.is_active;
    const ok = await confirm({
      title: nextState ? 'Activate Role?' : 'Deactivate Role?',
      message: nextState
        ? `Activate custom role "${role.name}"?`
        : `Deactivate "${role.name}"? Users with this role will lose access until reactivated.`,
      confirmText: nextState ? 'Activate' : 'Deactivate',
      variant: nextState ? 'success' : 'danger',
      icon: nextState ? 'bi-check-circle-fill' : 'bi-slash-circle-fill',
    });
    if (!ok) return;
    try {
      const updated = await rolesApi.toggleStatus(role.id, nextState);
      toast.success(`Role ${updated.is_active ? 'activated' : 'deactivated'}.`);
      loadRoles();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to update role status.'));
    }
  };

  const getGroupedPermissions = (role) => {
    const granted = new Set(role.permissions || []);
    const groups = modules
      .map((m) => ({
        label: m.label,
        items: m.permissions.filter((p) => granted.has(p.code)),
      }))
      .filter((g) => g.items.length > 0);
    if (groups.length === 0 && role.permissions?.length > 0) {
      return [
        {
          label: 'Granted Permissions',
          items: role.permissions.map((code) => ({ code, label: code })),
        },
      ];
    }
    return groups;
  };

  const columns = [
    {
      key: 'name',
      label: 'Role',
      sortable: true,
      render: (r) => (
        <>
          <div className="fw-semibold">{r.name}</div>
          <div className="text-muted" style={{ fontSize: '0.74rem' }}>
            {r.description || '—'}
          </div>
        </>
      ),
    },
    {
      key: 'type',
      label: 'Type',
      sortable: true,
      sortKey: 'is_system',
      render: (r) => (
        <span className={`odms-pill ${r.is_system ? 'odms-pill-dark' : 'odms-pill-primary'}`}>
          {r.is_system ? 'System' : 'Custom'}
        </span>
      ),
    },
    {
      key: 'permissions',
      label: 'Permissions',
      render: (r) => (
        <div className="d-flex flex-wrap gap-1">
          {(r.permissions || []).slice(0, 3).map((p) => (
            <span key={p} className="odms-pill odms-pill-neutral">
              {p}
            </span>
          ))}
          {r.permissions?.length > 3 && (
            <span className="odms-pill odms-pill-info">+{r.permissions.length - 3} more</span>
          )}
        </div>
      ),
    },
    { key: 'user_count', label: 'Users', align: 'center' },
    {
      key: 'status',
      label: 'Status',
      sortable: true,
      render: (r) =>
        !r.is_system && hasPermission('role.toggle_status') ? (
          <div className="form-check form-switch d-inline-flex align-items-center gap-2 mb-0">
            <input
              className="form-check-input odms-switch-lg"
              type="checkbox"
              role="switch"
              checked={r.is_active}
              onChange={() => handleToggleStatus(r)}
            />
            <span className={`small fw-medium ${r.is_active ? 'text-success' : 'text-secondary'}`}>
              {r.is_active ? 'Active' : 'Inactive'}
            </span>
          </div>
        ) : (
          <StatusBadge isActive={r.is_active} />
        ),
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (r) => (
        <div className="d-inline-flex gap-1">
          <button type="button" className="odms-icon-btn" onClick={() => openView(r)} title="View">
            <i className="bi bi-eye" />
          </button>
          {!r.is_system && hasPermission('role.update') && (
            <button
              type="button"
              className="odms-icon-btn"
              onClick={() => openEdit(r)}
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
          <h1 className="odms-page-title">Roles &amp; Permissions</h1>
          <p className="odms-page-subtitle">
            Define custom company roles from the fixed permission catalogue.
          </p>
        </div>
        {hasPermission('role.create') && (
          <button
            type="button"
            className="btn btn-primary d-inline-flex align-items-center gap-1"
            onClick={openCreate}
          >
            <i className="bi bi-plus-lg" />
            <span>New Role</span>
          </button>
        )}
      </div>

      <CommonTable
        columns={columns}
        data={roles}
        loading={loading}
        loadingText="Loading roles..."
        error={error}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search roles by name or description..."
        activeFilterCount={statusFilter ? 1 : 0}
        onResetFilters={() => {
          setStatusFilter('');
          setPage(1);
        }}
        activeChips={
          statusFilter && (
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
          )
        }
        filterContent={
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
        emptyIcon="bi-shield-lock"
        emptyTitle="No roles found"
        emptySubtitle="Create a custom role and assign module permissions."
      />

      {/* Create / Edit Role Drawer */}
      <Drawer
        open={formDrawerOpen}
        title={editing ? 'Edit Custom Role' : 'Create Custom Role'}
        subtitle="Configure role details and select granted module permissions"
        icon="bi-shield-lock-fill"
        size="lg"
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
            <button type="submit" form="roleForm" className="btn btn-primary" disabled={saving}>
              {saving && <span className="spinner-border spinner-border-sm me-1" />}
              {editing ? 'Save Changes' : 'Create Role'}
            </button>
          </>
        }
      >
        <form id="roleForm" onSubmit={handleSave} noValidate>
          {formError && <div className="alert alert-danger small py-2 mb-3">{formError}</div>}

          <div className="row g-3 mb-3">
            <div className="col-md-6">
              <label className="form-label">
                Role Name<span className="odms-required">*</span>
              </label>
              <input
                type="text"
                className={`form-control ${errors.name ? 'is-invalid' : ''}`}
                maxLength={100}
                placeholder="Fleet Supervisor"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
              <FieldError message={errors.name} />
            </div>
            <div className="col-md-6">
              <label className="form-label">Description</label>
              <input
                type="text"
                className={`form-control ${errors.description ? 'is-invalid' : ''}`}
                maxLength={300}
                placeholder="Manages regional riders and branch outlets"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
              <FieldError message={errors.description} />
            </div>
          </div>

          <PermissionMatrix
            modules={modules}
            selected={form.permissions}
            onChange={(perms) => {
              setForm({ ...form, permissions: perms });
              if (perms.length > 0 && errors.permissions) {
                setErrors((prev) => ({ ...prev, permissions: '' }));
              }
            }}
          />
          <FieldError message={errors.permissions} />
        </form>
      </Drawer>

      {/* View Role Drawer */}
      <Drawer
        open={!!viewing}
        title={viewing?.name || 'Role Details'}
        subtitle={viewing?.is_system ? 'System-managed immutable role' : 'Company custom role'}
        icon="bi-shield-check"
        badgeText={viewing ? (viewing.is_system ? 'System' : 'Custom') : ''}
        badgeClass={viewing?.is_system ? 'odms-pill-dark' : 'odms-pill-primary'}
        size="md"
        onClose={() => setViewing(null)}
        footer={
          <>
            <button type="button" className="btn btn-soft" onClick={() => setViewing(null)}>
              Close
            </button>
            {viewing && !viewing.is_system && hasPermission('role.update') && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => openEdit(viewing)}
              >
                <i className="bi bi-pencil me-1" />
                Edit Role
              </button>
            )}
          </>
        }
      >
        {viewing && (
          <>
            {viewing.is_system && (
              <div className="alert alert-light border small py-2 mb-3 d-flex align-items-center gap-2">
                <i className="bi bi-lock-fill text-secondary" />
                <span>System roles are read-only and cannot be edited or deactivated.</span>
              </div>
            )}

            <div className="odms-detail-section">
              <div className="row g-3">
                <div className="col-6">
                  <div className="odms-detail-label">Role Code</div>
                  <span className="odms-pill odms-pill-neutral">{viewing.code || '—'}</span>
                </div>
                <div className="col-6">
                  <div className="odms-detail-label">Status</div>
                  <StatusBadge isActive={viewing.is_active} />
                </div>
                <div className="col-6">
                  <div className="odms-detail-label">Assigned Users</div>
                  <div className="odms-detail-value">{viewing.user_count}</div>
                </div>
                <div className="col-6">
                  <div className="odms-detail-label">Total Permissions</div>
                  <div className="odms-detail-value">{viewing.permissions?.length || 0}</div>
                </div>
                <div className="col-12">
                  <div className="odms-detail-label">Description</div>
                  <div className="odms-detail-value">
                    {viewing.description || 'No description provided.'}
                  </div>
                </div>
              </div>
            </div>

            <div className="odms-form-section-title">
              <span>Granted Permissions</span>
              <span className="odms-pill odms-pill-primary">{viewing.permissions?.length || 0}</span>
            </div>

            <div className="d-flex flex-column gap-2">
              {getGroupedPermissions(viewing).map((grp) => (
                <div key={grp.label} className="border rounded-3 p-3 bg-white">
                  <div className="fw-semibold small mb-2">{grp.label}</div>
                  <div className="d-flex flex-wrap gap-1">
                    {grp.items.map((p) => (
                      <span key={p.code} className="odms-pill odms-pill-neutral" title={p.code}>
                        <i className="bi bi-check2 text-success" />
                        {p.label}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </Drawer>
    </>
  );
}
