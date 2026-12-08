import { useCallback, useEffect, useState } from 'react';
import { companiesApi } from '../api/endpoints';
import { extractApiError } from '../api/client';
import { useUi } from '../context/UiContext';
import {
  sanitizePhoneInput,
  validateCode,
  validateEmail,
  validatePassword,
  validatePhone,
  validateText,
} from '../utils/validators';
import CommonTable from '../components/CommonTable';
import Drawer from '../components/Drawer';
import StatusBadge from '../components/StatusBadge';
import FieldError from '../components/FieldError';

const EMPTY_FORM = {
  name: '',
  code: '',
  email: '',
  phone: '',
  address: '',
  admin_name: '',
  admin_email: '',
  admin_password: '',
  admin_phone: '',
};

export default function CompaniesPage() {
  const { toast, confirm } = useUi();

  const [companies, setCompanies] = useState([]);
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
  const [showAdminPwd, setShowAdminPwd] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const loadCompanies = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await companiesApi.list({
        search: debouncedSearch,
        status: statusFilter,
        page,
        per_page: perPage,
        sort_by: sortBy,
        sort_dir: sortDir,
      });
      setCompanies(res.items);
      setPagination(res.pagination);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load companies.'));
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, statusFilter, page, perPage, sortBy, sortDir]);

  useEffect(() => {
    loadCompanies();
  }, [loadCompanies]);

  const openCreate = () => {
    setViewing(null);
    setEditing(null);
    setForm(EMPTY_FORM);
    setErrors({});
    setFormError('');
    setShowAdminPwd(false);
    setFormDrawerOpen(true);
  };

  const openEdit = (company) => {
    setViewing(null);
    setEditing(company);
    setForm({
      ...EMPTY_FORM,
      name: company.name || '',
      code: company.code || '',
      email: company.email || '',
      phone: company.phone || '',
      address: company.address || '',
    });
    setErrors({});
    setFormError('');
    setFormDrawerOpen(true);
  };

  const openView = async (company) => {
    setFormDrawerOpen(false);
    setViewing(company);
    try {
      const full = await companiesApi.get(company.id);
      setViewing(full);
    } catch {
      // Keep basic list data if detail fetch fails
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const nextErrors = {
      name: validateText(form.name, 'Company name', { required: true, min: 2, max: 150 }),
      code: validateCode(form.code, 'Company code'),
      email: validateEmail(form.email),
      phone: validatePhone(form.phone),
      address: validateText(form.address, 'Address', { max: 300 }),
    };
    if (!editing) {
      nextErrors.admin_name = validateText(form.admin_name, 'Admin name', {
        required: true,
        min: 2,
        max: 150,
      });
      nextErrors.admin_email = validateEmail(form.admin_email, { required: true });
      nextErrors.admin_password = validatePassword(form.admin_password, { required: true });
      nextErrors.admin_phone = validatePhone(form.admin_phone);
    }
    setErrors(nextErrors);
    if (Object.values(nextErrors).some(Boolean)) return;

    setSaving(true);
    setFormError('');
    try {
      if (editing) {
        await companiesApi.update(editing.id, {
          name: form.name.trim(),
          code: form.code.trim() || undefined,
          email: form.email.trim(),
          phone: form.phone.trim(),
          address: form.address.trim(),
        });
        toast.success('Company updated successfully.');
      } else {
        await companiesApi.create({
          name: form.name.trim(),
          code: form.code.trim(),
          email: form.email.trim(),
          phone: form.phone.trim(),
          address: form.address.trim(),
          admin_name: form.admin_name.trim(),
          admin_email: form.admin_email.trim(),
          admin_password: form.admin_password,
          admin_phone: form.admin_phone.trim(),
        });
        toast.success('Company and initial Company Admin created!');
      }
      setFormDrawerOpen(false);
      loadCompanies();
    } catch (err) {
      setFormError(extractApiError(err, 'Failed to save company.'));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (company) => {
    const nextState = !company.is_active;
    const ok = await confirm({
      title: nextState ? 'Activate Company?' : 'Deactivate Company?',
      message: nextState
        ? `Activate "${company.name}" so its users can sign in?`
        : `Deactivate "${company.name}"? Users under this company will be blocked.`,
      confirmText: nextState ? 'Activate' : 'Deactivate',
      variant: nextState ? 'success' : 'danger',
      icon: nextState ? 'bi-check-circle-fill' : 'bi-slash-circle-fill',
    });
    if (!ok) return;
    try {
      const updated = await companiesApi.toggleStatus(company.id, nextState);
      toast.success(`Company ${updated.is_active ? 'activated' : 'deactivated'}.`);
      loadCompanies();
    } catch (err) {
      toast.error(extractApiError(err, 'Failed to update status.'));
    }
  };

  const columns = [
    {
      key: 'name',
      label: 'Company',
      sortable: true,
      render: (c) => (
        <>
          <div className="fw-semibold">{c.name}</div>
          <div className="text-muted" style={{ fontSize: '0.74rem' }}>
            {c.address || '—'}
          </div>
        </>
      ),
    },
    {
      key: 'code',
      label: 'Code',
      sortable: true,
      render: (c) => <span className="odms-pill odms-pill-neutral">{c.code}</span>,
    },
    {
      key: 'email',
      label: 'Contact',
      sortable: true,
      render: (c) => (
        <>
          <div>{c.email || '—'}</div>
          <div className="text-muted" style={{ fontSize: '0.74rem' }}>
            {c.phone || ''}
          </div>
        </>
      ),
    },
    {
      key: 'resources',
      label: 'Resources',
      render: (c) => (
        <div className="d-flex flex-wrap gap-1">
          <span className="odms-pill odms-pill-info">{c.user_count || 0} Users</span>
          <span className="odms-pill odms-pill-warning">{c.outlet_count || 0} Outlets</span>
          <span className="odms-pill odms-pill-success">{c.rider_count || 0} Riders</span>
        </div>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      sortable: true,
      render: (c) => (
        <div className="form-check form-switch d-inline-flex align-items-center gap-2 mb-0">
          <input
            className="form-check-input odms-switch-lg"
            type="checkbox"
            role="switch"
            checked={c.is_active}
            onChange={() => handleToggleStatus(c)}
          />
          <span className={`small fw-medium ${c.is_active ? 'text-success' : 'text-secondary'}`}>
            {c.is_active ? 'Active' : 'Inactive'}
          </span>
        </div>
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (c) => (
        <div className="d-inline-flex gap-1">
          <button type="button" className="odms-icon-btn" onClick={() => openView(c)} title="View">
            <i className="bi bi-eye" />
          </button>
          <button type="button" className="odms-icon-btn" onClick={() => openEdit(c)} title="Edit">
            <i className="bi bi-pencil" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <>
      <div className="odms-page-header">
        <div>
          <h1 className="odms-page-title">Companies</h1>
          <p className="odms-page-subtitle">
            Global multi-tenant registry with automatic Company Admin provisioning.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-primary d-inline-flex align-items-center gap-1"
          onClick={openCreate}
        >
          <i className="bi bi-plus-lg" />
          <span>New Company</span>
        </button>
      </div>

      <CommonTable
        columns={columns}
        data={companies}
        loading={loading}
        loadingText="Loading companies..."
        error={error}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search by name, code, or email..."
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
        emptyIcon="bi-buildings"
        emptyTitle="No companies found"
        emptySubtitle="Create your first company to provision its workspace."
      />

      {/* Create / Edit Drawer */}
      <Drawer
        open={formDrawerOpen}
        title={editing ? 'Edit Company' : 'New Company'}
        subtitle={
          editing
            ? 'Update company profile details'
            : 'Provision company and initial Company Admin atomically'
        }
        icon="bi-buildings-fill"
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
            <button type="submit" form="companyForm" className="btn btn-primary" disabled={saving}>
              {saving && <span className="spinner-border spinner-border-sm me-1" />}
              {editing ? 'Save Changes' : 'Create Company'}
            </button>
          </>
        }
      >
        <form id="companyForm" onSubmit={handleSave} noValidate>
          {formError && <div className="alert alert-danger small py-2 mb-3">{formError}</div>}

          <div className="odms-form-section-title">Company Information</div>
          <div className="row g-3 mb-4">
            <div className="col-md-7">
              <label className="form-label">
                Company Name<span className="odms-required">*</span>
              </label>
              <input
                type="text"
                className={`form-control ${errors.name ? 'is-invalid' : ''}`}
                maxLength={150}
                placeholder="Swift Express Logistics"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
              <FieldError message={errors.name} />
            </div>
            <div className="col-md-5">
              <label className="form-label">Company Code</label>
              <input
                type="text"
                className={`form-control ${errors.code ? 'is-invalid' : ''}`}
                maxLength={30}
                placeholder="SWIFT_EXP"
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value })}
              />
              <FieldError message={errors.code} />
            </div>
            <div className="col-md-6">
              <label className="form-label">Contact Email</label>
              <input
                type="email"
                className={`form-control ${errors.email ? 'is-invalid' : ''}`}
                maxLength={150}
                placeholder="ops@company.com"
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
                placeholder="+971 4 555 0100"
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
                placeholder="Business Bay, Dubai, UAE"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
              />
              <FieldError message={errors.address} />
            </div>
          </div>

          {!editing && (
            <>
              <div className="odms-form-section-title">
                <span>Initial Company Admin</span>
                <span className="odms-pill odms-pill-primary">Auto-Provisioned</span>
              </div>
              <div className="row g-3">
                <div className="col-md-6">
                  <label className="form-label">
                    Admin Full Name<span className="odms-required">*</span>
                  </label>
                  <input
                    type="text"
                    className={`form-control ${errors.admin_name ? 'is-invalid' : ''}`}
                    maxLength={150}
                    placeholder="Priya Sharma"
                    value={form.admin_name}
                    onChange={(e) => setForm({ ...form, admin_name: e.target.value })}
                  />
                  <FieldError message={errors.admin_name} />
                </div>
                <div className="col-md-6">
                  <label className="form-label">
                    Admin Email<span className="odms-required">*</span>
                  </label>
                  <input
                    type="email"
                    className={`form-control ${errors.admin_email ? 'is-invalid' : ''}`}
                    maxLength={150}
                    placeholder="admin@company.com"
                    value={form.admin_email}
                    onChange={(e) => setForm({ ...form, admin_email: e.target.value })}
                  />
                  <FieldError message={errors.admin_email} />
                </div>
                <div className="col-md-6">
                  <label className="form-label">
                    Temporary Password<span className="odms-required">*</span>
                  </label>
                  <div className="input-group">
                    <input
                      type={showAdminPwd ? 'text' : 'password'}
                      className={`form-control ${errors.admin_password ? 'is-invalid' : ''}`}
                      maxLength={64}
                      placeholder="Min 6 characters"
                      value={form.admin_password}
                      onChange={(e) => setForm({ ...form, admin_password: e.target.value })}
                    />
                    <button
                      type="button"
                      className="btn btn-soft"
                      onClick={() => setShowAdminPwd((s) => !s)}
                    >
                      <i className={`bi ${showAdminPwd ? 'bi-eye-slash' : 'bi-eye'}`} />
                    </button>
                  </div>
                  <FieldError message={errors.admin_password} />
                </div>
                <div className="col-md-6">
                  <label className="form-label">Admin Phone</label>
                  <input
                    type="tel"
                    inputMode="tel"
                    className={`form-control ${errors.admin_phone ? 'is-invalid' : ''}`}
                    maxLength={20}
                    placeholder="+971 50 123 4567"
                    value={form.admin_phone}
                    onChange={(e) =>
                      setForm({ ...form, admin_phone: sanitizePhoneInput(e.target.value) })
                    }
                  />
                  <FieldError message={errors.admin_phone} />
                </div>
              </div>
            </>
          )}
        </form>
      </Drawer>

      {/* View Company Drawer */}
      <Drawer
        open={!!viewing}
        title={viewing?.name || 'Company Details'}
        subtitle="Tenant overview and provisioned resources"
        icon="bi-buildings"
        badgeText={viewing?.code || ''}
        badgeClass="odms-pill-neutral"
        size="sm"
        onClose={() => setViewing(null)}
        footer={
          <>
            <button type="button" className="btn btn-soft" onClick={() => setViewing(null)}>
              Close
            </button>
            {viewing && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => openEdit(viewing)}
              >
                <i className="bi bi-pencil me-1" />
                Edit Company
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
                  <div className="odms-detail-value">{viewing.code}</div>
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
                  <div className="odms-detail-label">Phone</div>
                  <div className="odms-detail-value">{viewing.phone || '—'}</div>
                </div>
                <div className="col-12">
                  <div className="odms-detail-label">Address</div>
                  <div className="odms-detail-value">{viewing.address || '—'}</div>
                </div>
              </div>
            </div>

            <div className="odms-detail-section">
              <div className="odms-detail-label mb-2">Provisioned Counts</div>
              <div className="d-flex flex-wrap gap-2">
                <span className="odms-pill odms-pill-info">{viewing.user_count || 0} Users</span>
                <span className="odms-pill odms-pill-warning">
                  {viewing.outlet_count || 0} Outlets
                </span>
                <span className="odms-pill odms-pill-success">{viewing.rider_count || 0} Riders</span>
              </div>
            </div>

            {viewing.company_admins?.length > 0 && (
              <div className="odms-detail-section">
                <div className="odms-detail-label mb-2">Company Admins</div>
                <div className="d-flex flex-column gap-2">
                  {viewing.company_admins.map((adm) => (
                    <div key={adm.id} className="bg-white border rounded-2 p-2">
                      <div className="fw-semibold small">{adm.name}</div>
                      <div className="text-muted" style={{ fontSize: '0.74rem' }}>
                        {adm.email}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </Drawer>
    </>
  );
}
