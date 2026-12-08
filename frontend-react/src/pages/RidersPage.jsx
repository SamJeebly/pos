import { useCallback, useEffect, useState } from 'react';
import { outletsApi, ridersApi } from '../api/endpoints';
import { extractApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useUi } from '../context/UiContext';
import {
  formatRiderCategory,
  sanitizePhoneInput,
  validateEmail,
  validatePhone,
  validateText,
  validateVehicleNumber,
} from '../utils/validators';
import CommonTable from '../components/CommonTable';
import Drawer from '../components/Drawer';
import StatusBadge from '../components/StatusBadge';
import OutletSelector from '../components/OutletSelector';
import FieldError from '../components/FieldError';

const EMPTY_FORM = {
  name: '',
  phone: '',
  email: '',
  vehicle_type: 'Motorbike',
  vehicle_number: '',
  category: 'OPEN',
  outlet_ids: [],
};

export default function RidersPage() {
  const { hasPermission } = useAuth();
  const { toast, confirm } = useUi();

  const [riders, setRiders] = useState([]);
  const [outlets, setOutlets] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [outletFilter, setOutletFilter] = useState('');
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

  useEffect(() => {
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

  const loadRiders = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await ridersApi.list({
        search: debouncedSearch,
        category: categoryFilter,
        outlet_id: outletFilter,
        status: statusFilter,
        page,
        per_page: perPage,
        sort_by: sortBy,
        sort_dir: sortDir,
      });
      setRiders(res.items);
      setPagination(res.pagination);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load riders.'));
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, categoryFilter, outletFilter, statusFilter, page, perPage, sortBy, sortDir]);

  useEffect(() => {
    loadRiders();
  }, [loadRiders]);

  const openCreate = () => {
    setViewing(null);
    setEditing(null);
    setForm(EMPTY_FORM);
    setErrors({});
    setFormError('');
    setFormDrawerOpen(true);
  };

  const openEdit = (r) => {
    setViewing(null);
    setEditing(r);
    setForm({
      name: r.name || '',
      phone: r.phone || '',
      email: r.email || '',
      vehicle_type: r.vehicle_type || 'Motorbike',
      vehicle_number: r.vehicle_number || '',
      category: r.category || 'OPEN',
      outlet_ids: [...(r.outlet_ids || [])],
    });
    setErrors({});
    setFormError('');
    setFormDrawerOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const nextErrors = {
      name: validateText(form.name, 'Rider name', { required: true, min: 2, max: 150 }),
      phone: validatePhone(form.phone, { required: true }),
      email: validateEmail(form.email),
      vehicle_number: validateVehicleNumber(form.vehicle_number),
      outlet_ids:
        form.category === 'OUTLET_LINKED' && form.outlet_ids.length === 0
          ? 'Select at least one outlet for an OUTLET_LINKED rider.'
          : '',
    };
    setErrors(nextErrors);
    if (Object.values(nextErrors).some(Boolean)) return;

    setSaving(true);
    setFormError('');
    const payload = {
      name: form.name.trim(),
      phone: form.phone.trim(),
      email: form.email.trim(),
      vehicle_type: form.vehicle_type,
      vehicle_number: form.vehicle_number.trim(),
      category: form.category,
      outlet_ids: form.category === 'OUTLET_LINKED' ? form.outlet_ids : [],
    };
    try {
      if (editing) {
        await ridersApi.update(editing.id, payload);
        toast.success('Rider updated.');
      } else {
        await ridersApi.create(payload);
        toast.success('Rider registered.');
      }
      setFormDrawerOpen(false);
      loadRiders();
    } catch (err) {
      setFormError(extractApiError(err, 'Failed to save rider.'));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (r) => {
    const nextState = !r.is_active;
    const ok = await confirm({
      title: nextState ? 'Activate Rider?' : 'Deactivate Rider?',
      message: `${nextState ? 'Activate' : 'Deactivate'} rider "${r.name}"?`,
      confirmText: nextState ? 'Activate' : 'Deactivate',
      variant: nextState ? 'success' : 'danger',
      icon: nextState ? 'bi-check-circle-fill' : 'bi-slash-circle-fill',
    });
    if (!ok) return;
    try {
      const updated = await ridersApi.toggleStatus(r.id, nextState);
      toast.success(`Rider ${updated.is_active ? 'activated' : 'deactivated'}.`);
      loadRiders();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to update rider status.'));
    }
  };

  const activeFilterCount =
    (categoryFilter ? 1 : 0) + (outletFilter ? 1 : 0) + (statusFilter ? 1 : 0);
  const selectedOutletName = outlets.find((o) => String(o.id) === String(outletFilter))?.name || '';

  const columns = [
    {
      key: 'name',
      label: 'Rider',
      sortable: true,
      render: (r) => (
        <>
          <div className="fw-semibold">{r.name}</div>
          <div className="text-muted" style={{ fontSize: '0.74rem' }}>
            {r.phone}
            {r.email ? ` · ${r.email}` : ''}
          </div>
        </>
      ),
    },
    {
      key: 'vehicle_type',
      label: 'Vehicle',
      sortable: true,
      render: (r) => (
        <>
          <div>{r.vehicle_type || '—'}</div>
          <div className="text-muted" style={{ fontSize: '0.74rem' }}>
            {r.vehicle_number || ''}
          </div>
        </>
      ),
    },
    {
      key: 'category',
      label: 'Category',
      sortable: true,
      render: (r) => (
        <span
          className={`odms-pill ${
            r.category === 'OPEN' ? 'odms-pill-success' : 'odms-pill-warning'
          }`}
        >
          {formatRiderCategory(r.category)}
        </span>
      ),
    },
    {
      key: 'outlets',
      label: 'Mapped Outlets',
      render: (r) =>
        r.category === 'OPEN' ? (
          <span className="text-muted">Company-Wide</span>
        ) : (
          <div className="d-flex flex-wrap gap-1">
            {(r.outlets || []).map((o) => (
              <span key={o.id} className="odms-pill odms-pill-info">
                {o.name}
              </span>
            ))}
          </div>
        ),
    },
    {
      key: 'status',
      label: 'Status',
      sortable: true,
      render: (r) =>
        hasPermission('rider.toggle_status') ? (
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
          <button
            type="button"
            className="odms-icon-btn"
            onClick={() => {
              setFormDrawerOpen(false);
              setViewing(r);
            }}
            title="View"
          >
            <i className="bi bi-eye" />
          </button>
          {hasPermission('rider.update') && (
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
          <h1 className="odms-page-title">Riders</h1>
          <p className="odms-page-subtitle">
            Manage company-wide OPEN riders and branch-mapped OUTLET_LINKED riders.
          </p>
        </div>
        {hasPermission('rider.create') && (
          <button
            type="button"
            className="btn btn-primary d-inline-flex align-items-center gap-1"
            onClick={openCreate}
          >
            <i className="bi bi-plus-lg" />
            <span>New Rider</span>
          </button>
        )}
      </div>

      <CommonTable
        columns={columns}
        data={riders}
        loading={loading}
        loadingText="Loading riders..."
        error={error}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search by name, phone, or vehicle..."
        activeFilterCount={activeFilterCount}
        onResetFilters={() => {
          setCategoryFilter('');
          setOutletFilter('');
          setStatusFilter('');
          setPage(1);
        }}
        activeChips={
          <>
            {categoryFilter && (
              <span className="odms-filter-chip">
                Category: {formatRiderCategory(categoryFilter)}
                <button
                  type="button"
                  onClick={() => {
                    setCategoryFilter('');
                    setPage(1);
                  }}
                >
                  &times;
                </button>
              </span>
            )}
            {outletFilter && (
              <span className="odms-filter-chip">
                Outlet: {selectedOutletName}
                <button
                  type="button"
                  onClick={() => {
                    setOutletFilter('');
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
              <label className="form-label">Category</label>
              <select
                className="form-select form-select-sm"
                value={categoryFilter}
                onChange={(e) => {
                  setCategoryFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All Categories</option>
                <option value="OPEN">OPEN (Company-Wide)</option>
                <option value="OUTLET_LINKED">OUTLET_LINKED</option>
              </select>
            </div>
            <div>
              <label className="form-label">Outlet</label>
              <select
                className="form-select form-select-sm"
                value={outletFilter}
                onChange={(e) => {
                  setOutletFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All Outlets</option>
                {outlets.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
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
        emptyIcon="bi-bicycle"
        emptyTitle="No riders found"
        emptySubtitle="Register an OPEN rider or map an OUTLET_LINKED rider to branches."
      />

      {/* Create / Edit Rider Drawer */}
      <Drawer
        open={formDrawerOpen}
        title={editing ? 'Edit Rider' : 'Register Rider'}
        subtitle="Configure rider contact details, vehicle, and outlet assignment"
        icon="bi-bicycle"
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
            <button type="submit" form="riderForm" className="btn btn-primary" disabled={saving}>
              {saving && <span className="spinner-border spinner-border-sm me-1" />}
              {editing ? 'Save Changes' : 'Register Rider'}
            </button>
          </>
        }
      >
        <form id="riderForm" onSubmit={handleSave} noValidate>
          {formError && <div className="alert alert-danger small py-2 mb-3">{formError}</div>}

          <div className="row g-3">
            <div className="col-md-6">
              <label className="form-label">
                Rider Name<span className="odms-required">*</span>
              </label>
              <input
                type="text"
                className={`form-control ${errors.name ? 'is-invalid' : ''}`}
                maxLength={150}
                placeholder="Rashid Khan"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
              <FieldError message={errors.name} />
            </div>
            <div className="col-md-6">
              <label className="form-label">
                Phone Number<span className="odms-required">*</span>
              </label>
              <input
                type="tel"
                inputMode="tel"
                className={`form-control ${errors.phone ? 'is-invalid' : ''}`}
                maxLength={20}
                placeholder="+971 55 900 1001"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: sanitizePhoneInput(e.target.value) })}
              />
              <FieldError message={errors.phone} />
            </div>
            <div className="col-md-6">
              <label className="form-label">Email Address</label>
              <input
                type="email"
                className={`form-control ${errors.email ? 'is-invalid' : ''}`}
                maxLength={150}
                placeholder="rider@company.com"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
              <FieldError message={errors.email} />
            </div>
            <div className="col-md-6">
              <label className="form-label">Vehicle Type</label>
              <select
                className="form-select"
                value={form.vehicle_type}
                onChange={(e) => setForm({ ...form, vehicle_type: e.target.value })}
              >
                <option value="Motorbike">Motorbike</option>
                <option value="Scooter">Scooter</option>
                <option value="Car">Car</option>
                <option value="Van">Van</option>
                <option value="Bicycle">Bicycle</option>
              </select>
            </div>
            <div className="col-12">
              <label className="form-label">Vehicle Number</label>
              <input
                type="text"
                className={`form-control ${errors.vehicle_number ? 'is-invalid' : ''}`}
                maxLength={25}
                placeholder="DXB-A-4821"
                value={form.vehicle_number}
                onChange={(e) => setForm({ ...form, vehicle_number: e.target.value })}
              />
              <FieldError message={errors.vehicle_number} />
            </div>

            <div className="col-12">
              <label className="form-label">
                Rider Category<span className="odms-required">*</span>
              </label>
              <div className="row g-2">
                <div className="col-sm-6">
                  <label
                    className={`border rounded-3 p-2 px-3 d-block cursor-pointer h-100 ${
                      form.category === 'OPEN' ? 'border-primary' : ''
                    }`}
                  >
                    <div className="form-check mb-0">
                      <input
                        className="form-check-input"
                        type="radio"
                        name="category"
                        checked={form.category === 'OPEN'}
                        onChange={() => setForm({ ...form, category: 'OPEN', outlet_ids: [] })}
                      />
                      <span className="form-check-label fw-semibold small">OPEN</span>
                      <div className="text-muted" style={{ fontSize: '0.72rem' }}>
                        Company-wide, no outlet link needed.
                      </div>
                    </div>
                  </label>
                </div>
                <div className="col-sm-6">
                  <label
                    className={`border rounded-3 p-2 px-3 d-block cursor-pointer h-100 ${
                      form.category === 'OUTLET_LINKED' ? 'border-primary' : ''
                    }`}
                  >
                    <div className="form-check mb-0">
                      <input
                        className="form-check-input"
                        type="radio"
                        name="category"
                        checked={form.category === 'OUTLET_LINKED'}
                        onChange={() => setForm({ ...form, category: 'OUTLET_LINKED' })}
                      />
                      <span className="form-check-label fw-semibold small">OUTLET_LINKED</span>
                      <div className="text-muted" style={{ fontSize: '0.72rem' }}>
                        Requires at least one mapped outlet.
                      </div>
                    </div>
                  </label>
                </div>
              </div>
            </div>

            {form.category === 'OUTLET_LINKED' && (
              <div className="col-12">
                <label className="form-label">
                  Mapped Outlets<span className="odms-required">*</span>
                </label>
                <OutletSelector
                  outlets={outlets}
                  selectedIds={form.outlet_ids}
                  onChange={(ids) => {
                    setForm({ ...form, outlet_ids: ids });
                    if (ids.length > 0 && errors.outlet_ids) {
                      setErrors((prev) => ({ ...prev, outlet_ids: '' }));
                    }
                  }}
                />
                <FieldError message={errors.outlet_ids} />
              </div>
            )}
          </div>
        </form>
      </Drawer>

      {/* View Rider Drawer */}
      <Drawer
        open={!!viewing}
        title={viewing?.name || 'Rider Details'}
        subtitle="Fleet member profile and branch assignments"
        icon="bi-bicycle"
        badgeText={viewing ? formatRiderCategory(viewing.category) : ''}
        badgeClass={viewing?.category === 'OPEN' ? 'odms-pill-success' : 'odms-pill-warning'}
        size="sm"
        onClose={() => setViewing(null)}
        footer={
          <>
            <button type="button" className="btn btn-soft" onClick={() => setViewing(null)}>
              Close
            </button>
            {viewing && hasPermission('rider.update') && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => openEdit(viewing)}
              >
                <i className="bi bi-pencil me-1" />
                Edit Rider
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
                  <div className="odms-detail-value">{viewing.phone}</div>
                </div>
                <div className="col-6">
                  <div className="odms-detail-label">Status</div>
                  <StatusBadge isActive={viewing.is_active} />
                </div>
                <div className="col-6">
                  <div className="odms-detail-label">Email</div>
                  <div className="odms-detail-value">{viewing.email || '—'}</div>
                </div>
                <div className="col-6">
                  <div className="odms-detail-label">Vehicle</div>
                  <div className="odms-detail-value">
                    {viewing.vehicle_type || '—'}{' '}
                    {viewing.vehicle_number ? `(${viewing.vehicle_number})` : ''}
                  </div>
                </div>
              </div>
            </div>

            <div className="odms-detail-section">
              <div className="odms-detail-label mb-2">Outlet Assignment</div>
              {viewing.category === 'OPEN' ? (
                <span className="odms-pill odms-pill-success">Company-Wide (OPEN)</span>
              ) : (
                <div className="d-flex flex-wrap gap-1">
                  {(viewing.outlets || []).map((o) => (
                    <span key={o.id} className="odms-pill odms-pill-info">
                      {o.name}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </Drawer>
    </>
  );
}
