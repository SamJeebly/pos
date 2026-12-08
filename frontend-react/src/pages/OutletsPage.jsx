import { useCallback, useEffect, useState } from 'react';
import { outletsApi, usersApi } from '../api/endpoints';
import { extractApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useUi } from '../context/UiContext';
import {
  sanitizePhoneInput,
  validateCode,
  validatePhone,
  validateText,
} from '../utils/validators';
import CommonTable from '../components/CommonTable';
import Drawer from '../components/Drawer';
import StatusBadge from '../components/StatusBadge';
import FieldError from '../components/FieldError';

const EMPTY_FORM = { name: '', code: '', city: '', phone: '', address: '' };

export default function OutletsPage() {
  const { hasPermission } = useAuth();
  const { toast, confirm } = useUi();

  const [outlets, setOutlets] = useState([]);
  const [companyUsers, setCompanyUsers] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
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

  const [managersOutlet, setManagersOutlet] = useState(null);
  const [selectedManagerIds, setSelectedManagerIds] = useState([]);
  const [savingManagers, setSavingManagers] = useState(false);

  useEffect(() => {
    if (hasPermission('outlet.assign_manager')) {
      usersApi
        .list({ per_page: 100, status: 'active' })
        .then((res) => setCompanyUsers(res.items || []))
        .catch(() => {});
    }
  }, [hasPermission]);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const loadOutlets = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await outletsApi.list({
        search: debouncedSearch,
        status: statusFilter,
        page,
        per_page: perPage,
        sort_by: sortBy,
        sort_dir: sortDir,
      });
      setOutlets(res.items);
      setPagination(res.pagination);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load outlets.'));
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, statusFilter, page, perPage, sortBy, sortDir]);

  useEffect(() => {
    loadOutlets();
  }, [loadOutlets]);

  const openCreate = () => {
    setViewing(null);
    setManagersOutlet(null);
    setEditing(null);
    setForm(EMPTY_FORM);
    setErrors({});
    setFormError('');
    setFormDrawerOpen(true);
  };

  const openEdit = (o) => {
    setViewing(null);
    setManagersOutlet(null);
    setEditing(o);
    setForm({
      name: o.name || '',
      code: o.code || '',
      city: o.city || '',
      phone: o.phone || '',
      address: o.address || '',
    });
    setErrors({});
    setFormError('');
    setFormDrawerOpen(true);
  };

  const openManagers = (o) => {
    setFormDrawerOpen(false);
    setViewing(null);
    setManagersOutlet(o);
    setSelectedManagerIds([...(o.manager_ids || [])]);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const nextErrors = {
      name: validateText(form.name, 'Outlet name', { required: true, min: 2, max: 150 }),
      code: validateCode(form.code, 'Code'),
      city: validateText(form.city, 'City', { min: 2, max: 100 }),
      phone: validatePhone(form.phone),
      address: validateText(form.address, 'Address', { max: 300 }),
    };
    setErrors(nextErrors);
    if (Object.values(nextErrors).some(Boolean)) return;

    setSaving(true);
    setFormError('');
    const payload = {
      name: form.name.trim(),
      code: form.code.trim(),
      city: form.city.trim(),
      phone: form.phone.trim(),
      address: form.address.trim(),
    };
    try {
      if (editing) {
        await outletsApi.update(editing.id, payload);
        toast.success('Outlet updated.');
      } else {
        await outletsApi.create(payload);
        toast.success('Outlet created.');
      }
      setFormDrawerOpen(false);
      loadOutlets();
    } catch (err) {
      setFormError(extractApiError(err, 'Failed to save outlet.'));
    } finally {
      setSaving(false);
    }
  };

  const handleSaveManagers = async () => {
    if (!managersOutlet) return;
    setSavingManagers(true);
    try {
      await outletsApi.assignManagers(managersOutlet.id, selectedManagerIds);
      toast.success('Outlet managers updated.');
      setManagersOutlet(null);
      loadOutlets();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to update outlet managers.'));
    } finally {
      setSavingManagers(false);
    }
  };

  const handleToggleStatus = async (o) => {
    const nextState = !o.is_active;
    const ok = await confirm({
      title: nextState ? 'Activate Outlet?' : 'Deactivate Outlet?',
      message: `${nextState ? 'Activate' : 'Deactivate'} outlet "${o.name}"?`,
      confirmText: nextState ? 'Activate' : 'Deactivate',
      variant: nextState ? 'success' : 'danger',
      icon: nextState ? 'bi-check-circle-fill' : 'bi-slash-circle-fill',
    });
    if (!ok) return;
    try {
      const updated = await outletsApi.toggleStatus(o.id, nextState);
      toast.success(`Outlet ${updated.is_active ? 'activated' : 'deactivated'}.`);
      loadOutlets();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to update status.'));
    }
  };

  const columns = [
    {
      key: 'name',
      label: 'Outlet',
      sortable: true,
      render: (o) => (
        <>
          <div className="fw-semibold">{o.name}</div>
          <div className="text-muted" style={{ fontSize: '0.74rem' }}>
            {o.address || '—'}
          </div>
        </>
      ),
    },
    {
      key: 'code',
      label: 'Code',
      sortable: true,
      render: (o) => <span className="odms-pill odms-pill-neutral">{o.code || '—'}</span>,
    },
    {
      key: 'city',
      label: 'City & Phone',
      sortable: true,
      render: (o) => (
        <>
          <div>{o.city || '—'}</div>
          <div className="text-muted" style={{ fontSize: '0.74rem' }}>
            {o.phone || ''}
          </div>
        </>
      ),
    },
    {
      key: 'managers',
      label: 'Managers',
      render: (o) =>
        o.managers?.length > 0 ? (
          <div className="d-flex flex-wrap gap-1">
            {o.managers.map((m) => (
              <span key={m.id} className="odms-pill odms-pill-primary">
                {m.name}
              </span>
            ))}
          </div>
        ) : (
          <span className="text-muted">Unassigned</span>
        ),
    },
    {
      key: 'rider_count',
      label: 'Riders',
      align: 'center',
      render: (o) => <span className="odms-pill odms-pill-neutral">{o.rider_count}</span>,
    },
    {
      key: 'status',
      label: 'Status',
      sortable: true,
      render: (o) =>
        hasPermission('outlet.toggle_status') ? (
          <div className="form-check form-switch d-inline-flex align-items-center gap-2 mb-0">
            <input
              className="form-check-input odms-switch-lg"
              type="checkbox"
              role="switch"
              checked={o.is_active}
              onChange={() => handleToggleStatus(o)}
            />
            <span className={`small fw-medium ${o.is_active ? 'text-success' : 'text-secondary'}`}>
              {o.is_active ? 'Active' : 'Inactive'}
            </span>
          </div>
        ) : (
          <StatusBadge isActive={o.is_active} />
        ),
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (o) => (
        <div className="d-inline-flex gap-1">
          <button
            type="button"
            className="odms-icon-btn"
            onClick={() => {
              setFormDrawerOpen(false);
              setManagersOutlet(null);
              setViewing(o);
            }}
            title="View"
          >
            <i className="bi bi-eye" />
          </button>
          {hasPermission('outlet.assign_manager') && (
            <button
              type="button"
              className="odms-icon-btn odms-icon-btn-info"
              onClick={() => openManagers(o)}
              title="Assign managers"
            >
              <i className="bi bi-person-gear" />
            </button>
          )}
          {hasPermission('outlet.update') && (
            <button
              type="button"
              className="odms-icon-btn"
              onClick={() => openEdit(o)}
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
          <h1 className="odms-page-title">Outlets</h1>
          <p className="odms-page-subtitle">Manage company branches and assign Outlet Managers.</p>
        </div>
        {hasPermission('outlet.create') && (
          <button
            type="button"
            className="btn btn-primary d-inline-flex align-items-center gap-1"
            onClick={openCreate}
          >
            <i className="bi bi-plus-lg" />
            <span>New Outlet</span>
          </button>
        )}
      </div>

      <CommonTable
        columns={columns}
        data={outlets}
        loading={loading}
        loadingText="Loading outlets..."
        error={error}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search by name, code, city, or address..."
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
        emptyIcon="bi-shop-window"
        emptyTitle="No outlets found"
        emptySubtitle="Create a new outlet or check your assigned outlet scope."
      />

      {/* Create / Edit Outlet Drawer */}
      <Drawer
        open={formDrawerOpen}
        title={editing ? 'Edit Outlet' : 'New Outlet'}
        subtitle="Configure branch identity, contact number, and location"
        icon="bi-shop-window"
        size="sm"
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
            <button type="submit" form="outletForm" className="btn btn-primary" disabled={saving}>
              {saving && <span className="spinner-border spinner-border-sm me-1" />}
              {editing ? 'Save Changes' : 'Create Outlet'}
            </button>
          </>
        }
      >
        <form id="outletForm" onSubmit={handleSave} noValidate>
          {formError && <div className="alert alert-danger small py-2 mb-3">{formError}</div>}

          <div className="row g-3">
            <div className="col-md-8">
              <label className="form-label">
                Outlet Name<span className="odms-required">*</span>
              </label>
              <input
                type="text"
                className={`form-control ${errors.name ? 'is-invalid' : ''}`}
                maxLength={150}
                placeholder="Dubai Marina Hub"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
              <FieldError message={errors.name} />
            </div>
            <div className="col-md-4">
              <label className="form-label">Code</label>
              <input
                type="text"
                className={`form-control ${errors.code ? 'is-invalid' : ''}`}
                maxLength={30}
                placeholder="DXB-MRN"
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value })}
              />
              <FieldError message={errors.code} />
            </div>
            <div className="col-md-6">
              <label className="form-label">City</label>
              <input
                type="text"
                className={`form-control ${errors.city ? 'is-invalid' : ''}`}
                maxLength={100}
                placeholder="Dubai"
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
              />
              <FieldError message={errors.city} />
            </div>
            <div className="col-md-6">
              <label className="form-label">Phone Number</label>
              <input
                type="tel"
                inputMode="tel"
                className={`form-control ${errors.phone ? 'is-invalid' : ''}`}
                maxLength={20}
                placeholder="+971 4 555 0101"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: sanitizePhoneInput(e.target.value) })}
              />
              <FieldError message={errors.phone} />
            </div>
            <div className="col-12">
              <label className="form-label">Address</label>
              <input
                type="text"
                className={`form-control ${errors.address ? 'is-invalid' : ''}`}
                maxLength={300}
                placeholder="Marina Walk Tower 4"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
              />
              <FieldError message={errors.address} />
            </div>
          </div>
        </form>
      </Drawer>

      {/* Assign Outlet Managers Drawer */}
      <Drawer
        open={!!managersOutlet}
        title="Assign Outlet Managers"
        subtitle={managersOutlet?.name || ''}
        icon="bi-person-gear"
        size="sm"
        onClose={() => setManagersOutlet(null)}
        footer={
          <>
            <button type="button" className="btn btn-soft" onClick={() => setManagersOutlet(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={savingManagers}
              onClick={handleSaveManagers}
            >
              {savingManagers && <span className="spinner-border spinner-border-sm me-1" />}
              Save Managers
            </button>
          </>
        }
      >
        <p className="small text-muted mb-3">
          Select active company users authorized to manage this branch:
        </p>
        <div className="border rounded-3 overflow-hidden bg-white">
          {companyUsers.length === 0 ? (
            <div className="text-muted small text-center py-4">No active company users available.</div>
          ) : (
            companyUsers.map((u) => (
              <label
                key={u.id}
                className="d-flex align-items-start gap-2 px-3 py-2 border-bottom mb-0 cursor-pointer"
              >
                <input
                  className="form-check-input mt-1 flex-shrink-0"
                  type="checkbox"
                  checked={selectedManagerIds.includes(u.id)}
                  onChange={() =>
                    setSelectedManagerIds((prev) =>
                      prev.includes(u.id) ? prev.filter((id) => id !== u.id) : [...prev, u.id]
                    )
                  }
                />
                <span className="lh-sm">
                  <span className="fw-medium small">{u.name}</span>
                  <span className="odms-pill odms-pill-neutral ms-1">{u.role_name}</span>
                  <span className="d-block text-muted" style={{ fontSize: '0.72rem' }}>
                    {u.email}
                  </span>
                </span>
              </label>
            ))
          )}
        </div>
      </Drawer>

      {/* View Outlet Drawer */}
      <Drawer
        open={!!viewing}
        title={viewing?.name || 'Outlet Details'}
        subtitle="Branch profile and manager assignments"
        icon="bi-shop-window"
        badgeText={viewing?.code || ''}
        badgeClass="odms-pill-neutral"
        size="sm"
        onClose={() => setViewing(null)}
        footer={
          <>
            <button type="button" className="btn btn-soft" onClick={() => setViewing(null)}>
              Close
            </button>
            {viewing && hasPermission('outlet.update') && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => openEdit(viewing)}
              >
                <i className="bi bi-pencil me-1" />
                Edit Outlet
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
                  <div className="odms-detail-label">Code</div>
                  <div className="odms-detail-value">{viewing.code || '—'}</div>
                </div>
                <div className="col-6">
                  <div className="odms-detail-label">Status</div>
                  <StatusBadge isActive={viewing.is_active} />
                </div>
                <div className="col-6">
                  <div className="odms-detail-label">City</div>
                  <div className="odms-detail-value">{viewing.city || '—'}</div>
                </div>
                <div className="col-6">
                  <div className="odms-detail-label">Phone</div>
                  <div className="odms-detail-value">{viewing.phone || '—'}</div>
                </div>
                <div className="col-12">
                  <div className="odms-detail-label">Address</div>
                  <div className="odms-detail-value">{viewing.address || '—'}</div>
                </div>
                <div className="col-6">
                  <div className="odms-detail-label">Linked Riders</div>
                  <div className="odms-detail-value">{viewing.rider_count}</div>
                </div>
              </div>
            </div>

            <div className="odms-detail-section">
              <div className="odms-detail-label mb-2">Assigned Managers</div>
              {viewing.managers?.length > 0 ? (
                <div className="d-flex flex-wrap gap-1">
                  {viewing.managers.map((m) => (
                    <span key={m.id} className="odms-pill odms-pill-primary">
                      {m.name}
                    </span>
                  ))}
                </div>
              ) : (
                <span className="text-muted small">None assigned</span>
              )}
            </div>
          </>
        )}
      </Drawer>
    </>
  );
}
