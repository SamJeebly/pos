import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { extractApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useUi } from '../context/UiContext';
import { validateEmail, validatePassword } from '../utils/validators';
import FieldError from '../components/FieldError';

const DEMO_ACCOUNTS = [
  {
    label: 'Super Admin',
    role: 'Global Access',
    email: 'superadmin@odms.local',
    password: 'Admin@123',
    pillClass: 'odms-pill-dark',
    icon: 'bi-shield-check',
  },
  {
    label: 'Company Admin',
    role: 'Jeebly Express',
    email: 'admin@jeebly-demo.local',
    password: 'Admin@123',
    pillClass: 'odms-pill-primary',
    icon: 'bi-building-gear',
  },
  {
    label: 'Outlet Manager',
    role: 'Dubai Marina Hub',
    email: 'manager@jeebly-demo.local',
    password: 'Manager@123',
    pillClass: 'odms-pill-info',
    icon: 'bi-shop',
  },
  {
    label: 'Tenant B Admin',
    role: 'FreshMart Retail',
    email: 'admin@freshmart-demo.local',
    password: 'Admin@123',
    pillClass: 'odms-pill-success',
    icon: 'bi-diagram-3',
  },
];

export default function LoginPage() {
  const { login } = useAuth();
  const { toast } = useUi();
  const navigate = useNavigate();

  const [form, setForm] = useState({ email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [apiError, setApiError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const nextErrors = {
      email: validateEmail(form.email, { required: true }),
      password: validatePassword(form.password, { required: true }),
    };
    setErrors(nextErrors);
    if (Object.values(nextErrors).some(Boolean)) return;

    setLoading(true);
    setApiError('');
    try {
      const user = await login(form.email.trim(), form.password);
      toast.success(`Welcome back, ${user.name}!`, 'Signed In');
      navigate(user.is_super_admin ? '/companies' : '/dashboard');
    } catch (err) {
      setApiError(extractApiError(err, 'Invalid credentials.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-vh-100 d-flex bg-white">
      <div className="row g-0 flex-grow-1 min-vh-100">
        <div
          className="col-lg-6 d-none d-lg-flex flex-column justify-content-between p-4 p-xl-5 text-white"
          style={{ background: 'linear-gradient(155deg, #0f172a 0%, #1e293b 65%, #4c0d24 100%)' }}
        >
          <div className="d-flex align-items-center justify-content-between">
            <div className="d-flex align-items-center gap-2">
              <img src="/assets/logo.svg" alt="ODMS" width="38" height="38" className="rounded-3" />
              <div className="lh-sm">
                <div className="fw-bold fs-6">ODMS POS</div>
                <div className="text-white-50" style={{ fontSize: '0.72rem' }}>
                  Order Delivery Suite
                </div>
              </div>
            </div>
            <span className="badge rounded-pill bg-white bg-opacity-10 border border-white border-opacity-25 px-3 py-2 fw-normal">
              React + Bootstrap 5
            </span>
          </div>

          <div className="my-4">
            <div
              className="rounded-4 overflow-hidden shadow-lg border border-white border-opacity-10"
              style={{ maxHeight: 320 }}
            >
              <img
                src="/assets/auth-hero.jpg"
                alt="ODMS Operations"
                className="w-100 h-100 object-fit-cover d-block"
                style={{ maxHeight: 320 }}
              />
            </div>
            <h3 className="fw-bold text-white mt-4 mb-2">Unified Delivery &amp; Fleet Operations</h3>
            <p className="text-white-50 small mb-0">
              Manage multi-tenant companies, RBAC roles, reporting hierarchies, branch outlets, and
              delivery riders from one clean React workspace.
            </p>
          </div>

          <div className="d-flex justify-content-between small text-white-50 pt-3 border-top border-white border-opacity-10">
            <span>Multi-Tenant &middot; RBAC &middot; Outlet Scope</span>
            <span>ODMS Suite</span>
          </div>
        </div>

        <div
          className="col-lg-6 d-flex align-items-center justify-content-center p-3 p-md-5"
          style={{ background: '#f8fafc' }}
        >
          <div className="odms-surface w-100 p-4" style={{ maxWidth: 440 }}>
            <div className="d-flex d-lg-none align-items-center gap-2 mb-3">
              <img src="/assets/logo.svg" alt="ODMS" width="34" height="34" className="rounded-2" />
              <span className="fw-bold fs-6">ODMS POS</span>
            </div>

            <ul className="nav nav-pills nav-fill bg-light p-1 rounded-3 mb-4 border">
              <li className="nav-item">
                <Link className="nav-link active fw-semibold small py-2" to="/login">
                  Sign In
                </Link>
              </li>
              <li className="nav-item">
                <Link className="nav-link text-secondary fw-semibold small py-2" to="/register">
                  Register Company
                </Link>
              </li>
            </ul>

            <h5 className="fw-bold mb-1">Welcome back</h5>
            <p className="text-muted small mb-3">Sign in to access your operations dashboard.</p>

            {apiError && (
              <div className="alert alert-danger small py-2 mb-3 d-flex align-items-center gap-2">
                <i className="bi bi-exclamation-octagon-fill" />
                <span>{apiError}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate>
              <div className="mb-3">
                <label className="form-label">
                  Email Address<span className="odms-required">*</span>
                </label>
                <input
                  type="email"
                  className={`form-control ${errors.email ? 'is-invalid' : ''}`}
                  maxLength={150}
                  placeholder="name@company.com"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
                <FieldError message={errors.email} />
              </div>

              <div className="mb-4">
                <label className="form-label">
                  Password<span className="odms-required">*</span>
                </label>
                <div className="input-group">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    className={`form-control ${errors.password ? 'is-invalid' : ''}`}
                    maxLength={64}
                    placeholder="Enter your password"
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                  />
                  <button
                    type="button"
                    className="btn btn-soft"
                    onClick={() => setShowPassword((s) => !s)}
                  >
                    <i className={`bi ${showPassword ? 'bi-eye-slash' : 'bi-eye'}`} />
                  </button>
                </div>
                <FieldError message={errors.password} />
              </div>

              <button
                type="submit"
                className="btn btn-primary w-100 py-2 fw-semibold"
                disabled={loading}
              >
                {loading && <span className="spinner-border spinner-border-sm me-2" />}
                {loading ? 'Signing in...' : 'Sign In'}
              </button>
            </form>

            <div className="mt-4 pt-3 border-top">
              <div className="text-muted fw-semibold mb-2" style={{ fontSize: '0.74rem' }}>
                <i className="bi bi-lightning-charge-fill text-warning me-1" />
                Quick Fill Demo Accounts
              </div>
              <div className="row g-2">
                {DEMO_ACCOUNTS.map((acc) => (
                  <div className="col-6" key={acc.email}>
                    <button
                      type="button"
                      className="btn btn-light border w-100 text-start p-2 h-100"
                      onClick={() => {
                        setApiError('');
                        setErrors({});
                        setForm({ email: acc.email, password: acc.password });
                      }}
                    >
                      <span className={`odms-pill mb-1 ${acc.pillClass}`}>
                        <i className={`bi ${acc.icon}`} />
                        {acc.label}
                      </span>
                      <div className="fw-medium text-truncate text-dark" style={{ fontSize: '0.76rem' }}>
                        {acc.role}
                      </div>
                      <div className="text-muted text-truncate" style={{ fontSize: '0.68rem' }}>
                        {acc.email}
                      </div>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
