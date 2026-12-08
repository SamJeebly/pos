import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { extractApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useUi } from '../context/UiContext';
import {
  sanitizePhoneInput,
  validateCode,
  validateEmail,
  validatePassword,
  validatePhone,
  validateText,
} from '../utils/validators';
import FieldError from '../components/FieldError';

export default function RegisterPage() {
  const { register } = useAuth();
  const { toast } = useUi();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    company_name: '',
    company_code: '',
    name: '',
    email: '',
    phone: '',
    password: '',
    confirm_password: '',
  });
  const [errors, setErrors] = useState({});
  const [apiError, setApiError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPwd, setShowPwd] = useState(false);
  const [showConf, setShowConf] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const nextErrors = {
      company_name: validateText(form.company_name, 'Company name', { required: true, min: 2, max: 150 }),
      company_code: validateCode(form.company_code, 'Company code'),
      name: validateText(form.name, 'Full name', { required: true, min: 2, max: 150 }),
      email: validateEmail(form.email, { required: true }),
      phone: validatePhone(form.phone),
      password: validatePassword(form.password, { required: true }),
      confirm_password: !form.confirm_password
        ? 'Confirm password is required.'
        : form.confirm_password !== form.password
          ? 'Passwords do not match.'
          : '',
    };
    setErrors(nextErrors);
    if (Object.values(nextErrors).some(Boolean)) return;

    setLoading(true);
    setApiError('');
    try {
      const user = await register({
        company_name: form.company_name.trim(),
        company_code: form.company_code.trim() || undefined,
        name: form.name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim() || undefined,
        password: form.password,
      });
      toast.success(`Workspace "${user.company_name}" created!`, 'Registered');
      navigate('/dashboard');
    } catch (err) {
      setApiError(extractApiError(err, 'Registration failed.'));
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
              Instant Setup
            </span>
          </div>

          <div className="my-4">
            <div
              className="rounded-4 overflow-hidden shadow-lg border border-white border-opacity-10"
              style={{ maxHeight: 320 }}
            >
              <img
                src="/assets/auth-hero.jpg"
                alt="ODMS Onboarding"
                className="w-100 h-100 object-fit-cover d-block"
                style={{ maxHeight: 320 }}
              />
            </div>
            <h3 className="fw-bold text-white mt-4 mb-2">Launch Your Company Workspace</h3>
            <p className="text-white-50 small mb-0">
              Register your company and receive an isolated Company Admin workspace immediately.
            </p>
          </div>

          <div className="d-flex justify-content-between small text-white-50 pt-3 border-top border-white border-opacity-10">
            <span>Atomic Admin Provisioning</span>
            <span>ODMS Suite</span>
          </div>
        </div>

        <div
          className="col-lg-6 d-flex align-items-center justify-content-center p-3 p-md-5"
          style={{ background: '#f8fafc' }}
        >
          <div className="odms-surface w-100 p-4" style={{ maxWidth: 490 }}>
            <ul className="nav nav-pills nav-fill bg-light p-1 rounded-3 mb-4 border">
              <li className="nav-item">
                <Link className="nav-link text-secondary fw-semibold small py-2" to="/login">
                  Sign In
                </Link>
              </li>
              <li className="nav-item">
                <Link className="nav-link active fw-semibold small py-2" to="/register">
                  Register Company
                </Link>
              </li>
            </ul>

            <h5 className="fw-bold mb-1">Create your workspace</h5>
            <p className="text-muted small mb-3">Set up your company and initial Company Admin.</p>

            {apiError && (
              <div className="alert alert-danger small py-2 mb-3 d-flex align-items-center gap-2">
                <i className="bi bi-exclamation-octagon-fill" />
                <span>{apiError}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate>
              <div className="row g-3">
                <div className="col-md-8">
                  <label className="form-label">
                    Company Name<span className="odms-required">*</span>
                  </label>
                  <input
                    type="text"
                    className={`form-control ${errors.company_name ? 'is-invalid' : ''}`}
                    maxLength={150}
                    placeholder="Swift Logistics LLC"
                    value={form.company_name}
                    onChange={(e) => setForm({ ...form, company_name: e.target.value })}
                  />
                  <FieldError message={errors.company_name} />
                </div>

                <div className="col-md-4">
                  <label className="form-label">Company Code</label>
                  <input
                    type="text"
                    className={`form-control ${errors.company_code ? 'is-invalid' : ''}`}
                    maxLength={30}
                    placeholder="SWIFT_01"
                    value={form.company_code}
                    onChange={(e) => setForm({ ...form, company_code: e.target.value })}
                  />
                  <FieldError message={errors.company_code} />
                </div>

                <div className="col-md-6">
                  <label className="form-label">
                    Admin Full Name<span className="odms-required">*</span>
                  </label>
                  <input
                    type="text"
                    className={`form-control ${errors.name ? 'is-invalid' : ''}`}
                    maxLength={150}
                    placeholder="Rohan Mehta"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                  />
                  <FieldError message={errors.name} />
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
                    onChange={(e) =>
                      setForm({ ...form, phone: sanitizePhoneInput(e.target.value) })
                    }
                  />
                  <FieldError message={errors.phone} />
                </div>

                <div className="col-12">
                  <label className="form-label">
                    Work Email<span className="odms-required">*</span>
                  </label>
                  <input
                    type="email"
                    className={`form-control ${errors.email ? 'is-invalid' : ''}`}
                    maxLength={150}
                    placeholder="admin@company.com"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                  />
                  <FieldError message={errors.email} />
                </div>

                <div className="col-md-6">
                  <label className="form-label">
                    Password<span className="odms-required">*</span>
                  </label>
                  <div className="input-group">
                    <input
                      type={showPwd ? 'text' : 'password'}
                      className={`form-control ${errors.password ? 'is-invalid' : ''}`}
                      maxLength={64}
                      placeholder="Min 6 characters"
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
                    Confirm Password<span className="odms-required">*</span>
                  </label>
                  <div className="input-group">
                    <input
                      type={showConf ? 'text' : 'password'}
                      className={`form-control ${errors.confirm_password ? 'is-invalid' : ''}`}
                      maxLength={64}
                      placeholder="Re-enter password"
                      value={form.confirm_password}
                      onChange={(e) => setForm({ ...form, confirm_password: e.target.value })}
                    />
                    <button
                      type="button"
                      className="btn btn-soft"
                      onClick={() => setShowConf((s) => !s)}
                    >
                      <i className={`bi ${showConf ? 'bi-eye-slash' : 'bi-eye'}`} />
                    </button>
                  </div>
                  <FieldError message={errors.confirm_password} />
                </div>
              </div>

              <button
                type="submit"
                className="btn btn-primary w-100 py-2 fw-semibold mt-4"
                disabled={loading}
              >
                {loading && <span className="spinner-border spinner-border-sm me-2" />}
                {loading ? 'Creating Workspace...' : 'Create Company Workspace'}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
