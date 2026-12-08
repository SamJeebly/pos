import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { authApi } from '../api/endpoints';
import { extractApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { THEME_PRESETS, useUi } from '../context/UiContext';
import {
  getInitials,
  sanitizePhoneInput,
  validatePassword,
  validatePhone,
  validateText,
} from '../utils/validators';
import Drawer from './Drawer';
import FieldError from './FieldError';

const BREADCRUMB_MAP = {
  '/dashboard': 'Dashboard',
  '/companies': 'Companies',
  '/roles': 'Roles & Permissions',
  '/users': 'Users',
  '/outlets': 'Outlets',
  '/riders': 'Riders',
};

export default function Layout() {
  const { user, isSuperAdmin, hasPermission, logout, updateUser, getAvatarUrl } = useAuth();
  const { toast, confirm, themeColor, setAccentColor, resetTheme } = useUi();
  const location = useLocation();
  const navigate = useNavigate();

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);

  const [profileDrawerOpen, setProfileDrawerOpen] = useState(false);
  const [profileForm, setProfileForm] = useState({ name: '', phone: '' });
  const [profileErrors, setProfileErrors] = useState({});
  const [profileApiErr, setProfileApiErr] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  const [pwdDrawerOpen, setPwdDrawerOpen] = useState(false);
  const [pwdForm, setPwdForm] = useState({
    current_password: '',
    new_password: '',
    confirm_password: '',
  });
  const [pwdErrors, setPwdErrors] = useState({});
  const [pwdApiErr, setPwdApiErr] = useState('');
  const [savingPwd, setSavingPwd] = useState(false);
  const [showPwd, setShowPwd] = useState({ cur: false, next: false, conf: false });

  const headerMenusRef = useRef(null);

  useEffect(() => {
    const closeMenus = (e) => {
      if (headerMenusRef.current && !headerMenusRef.current.contains(e.target)) {
        setProfileMenuOpen(false);
        setThemeMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', closeMenus);
    return () => document.removeEventListener('mousedown', closeMenus);
  }, []);

  if (!user) return null;

  const navItems = [
    { label: 'Dashboard', icon: 'bi-grid-1x2-fill', to: '/dashboard', visible: true },
    { label: 'Companies', icon: 'bi-buildings-fill', to: '/companies', visible: isSuperAdmin },
    {
      label: 'Roles & Permissions',
      icon: 'bi-shield-lock-fill',
      to: '/roles',
      visible: !isSuperAdmin && hasPermission('role.view'),
    },
    {
      label: 'Users',
      icon: 'bi-people-fill',
      to: '/users',
      visible: !isSuperAdmin && hasPermission('user.view'),
    },
    {
      label: 'Outlets',
      icon: 'bi-shop-window',
      to: '/outlets',
      visible: !isSuperAdmin && hasPermission('outlet.view'),
    },
    {
      label: 'Riders',
      icon: 'bi-bicycle',
      to: '/riders',
      visible: !isSuperAdmin && hasPermission('rider.view'),
    },
  ].filter((item) => item.visible);

  const currentCrumb = BREADCRUMB_MAP[location.pathname] || 'Dashboard';
  const avatarSrc = getAvatarUrl(user);

  const openProfile = () => {
    setProfileMenuOpen(false);
    setProfileForm({ name: user.name || '', phone: user.phone || '' });
    setProfileErrors({});
    setProfileApiErr('');
    setProfileDrawerOpen(true);
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    const errs = {
      name: validateText(profileForm.name, 'Full name', { required: true, min: 2, max: 150 }),
      phone: validatePhone(profileForm.phone),
    };
    setProfileErrors(errs);
    if (Object.values(errs).some(Boolean)) return;

    setSavingProfile(true);
    setProfileApiErr('');
    try {
      const updated = await authApi.updateProfile({
        name: profileForm.name.trim(),
        phone: profileForm.phone.trim(),
      });
      updateUser(updated);
      toast.success('Profile updated.');
      setProfileDrawerOpen(false);
    } catch (err) {
      setProfileApiErr(extractApiError(err, 'Failed to update profile.'));
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAvatarUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setProfileApiErr('Select a valid image file (PNG, JPG, WEBP, GIF).');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setProfileApiErr('Image size must be under 4 MB.');
      return;
    }
    setUploadingAvatar(true);
    setProfileApiErr('');
    try {
      const updated = await authApi.uploadAvatar(file);
      updateUser(updated);
      toast.success('Profile photo updated.');
      e.target.value = '';
    } catch (err) {
      setProfileApiErr(extractApiError(err, 'Failed to upload photo.'));
    } finally {
      setUploadingAvatar(false);
    }
  };

  const openPassword = () => {
    setProfileMenuOpen(false);
    setPwdForm({ current_password: '', new_password: '', confirm_password: '' });
    setPwdErrors({});
    setPwdApiErr('');
    setShowPwd({ cur: false, next: false, conf: false });
    setPwdDrawerOpen(true);
  };

  const handleSavePassword = async (e) => {
    e.preventDefault();
    const errs = {
      current_password: !pwdForm.current_password ? 'Current password is required.' : '',
      new_password:
        validatePassword(pwdForm.new_password, { required: true, label: 'New password' }) ||
        (pwdForm.current_password && pwdForm.new_password === pwdForm.current_password
          ? 'New password must differ from current password.'
          : ''),
      confirm_password: !pwdForm.confirm_password
        ? 'Confirm password is required.'
        : pwdForm.confirm_password !== pwdForm.new_password
          ? 'Passwords do not match.'
          : '',
    };
    setPwdErrors(errs);
    if (Object.values(errs).some(Boolean)) return;

    setSavingPwd(true);
    setPwdApiErr('');
    try {
      await authApi.changePassword({
        current_password: pwdForm.current_password,
        new_password: pwdForm.new_password,
      });
      toast.success('Password updated successfully.');
      setPwdDrawerOpen(false);
    } catch (err) {
      setPwdApiErr(extractApiError(err, 'Failed to change password.'));
    } finally {
      setSavingPwd(false);
    }
  };

  const handleLogout = async () => {
    setProfileMenuOpen(false);
    setMobileMenuOpen(false);
    const ok = await confirm({
      title: 'Sign Out?',
      message: 'Are you sure you want to log out of your ODMS workspace?',
      confirmText: 'Logout',
      variant: 'danger',
      icon: 'bi-box-arrow-right',
    });
    if (ok) {
      await logout();
      navigate('/login');
    }
  };

  return (
    <div className="d-flex flex-column min-vh-100">
      {/* Sticky Topbar */}
      <header className="odms-topbar navbar navbar-expand sticky-top px-3 px-lg-4">
        <div className="d-flex align-items-center gap-2">
          <button
            type="button"
            className="odms-icon-btn d-lg-none"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Open menu"
          >
            <i className="bi bi-list fs-6" />
          </button>

          <button
            type="button"
            className="odms-icon-btn d-none d-lg-inline-flex"
            onClick={() => setSidebarCollapsed((c) => !c)}
            title="Toggle sidebar"
          >
            <i className={`bi ${sidebarCollapsed ? 'bi-layout-sidebar-inset' : 'bi-layout-sidebar'}`} />
          </button>

          <Link to="/dashboard" className="d-flex align-items-center gap-2 text-dark text-decoration-none ms-1">
            <img src="/assets/logo.svg" alt="ODMS" width="32" height="32" className="rounded-2" />
            <span className="fw-bold odms-heading" style={{ fontSize: '0.95rem' }}>
              ODMS
            </span>
          </Link>

          <span className="text-muted opacity-25 d-none d-md-inline mx-1">/</span>
          <span
            className={`odms-pill d-none d-md-inline-flex ${
              isSuperAdmin ? 'odms-pill-dark' : 'odms-pill-primary'
            }`}
          >
            <i className={`bi ${isSuperAdmin ? 'bi-shield-check' : 'bi-building'}`} />
            {isSuperAdmin ? 'Global Admin' : user.company_name}
          </span>
        </div>

        <div className="ms-auto d-flex align-items-center gap-2" ref={headerMenusRef}>
          {/* Theme Picker */}
          <div className="dropdown position-relative">
            <button
              type="button"
              className="odms-icon-btn"
              title="Accent color"
              onClick={() => {
                setProfileMenuOpen(false);
                setThemeMenuOpen((o) => !o);
              }}
            >
              <span
                className="rounded-circle d-inline-block"
                style={{ width: 14, height: 14, backgroundColor: themeColor }}
              />
            </button>
            {themeMenuOpen && (
              <div
                className="dropdown-menu dropdown-menu-end show shadow-lg border rounded-3 p-3 mt-2"
                style={{ width: 236, right: 0 }}
              >
                <div className="d-flex align-items-center justify-content-between mb-2">
                  <span className="small fw-semibold">Accent Color</span>
                  <button
                    type="button"
                    className="btn btn-link btn-sm p-0 text-decoration-none"
                    style={{ fontSize: '0.75rem' }}
                    onClick={resetTheme}
                  >
                    Reset
                  </button>
                </div>
                <div className="d-flex flex-wrap gap-2 mb-2">
                  {THEME_PRESETS.map((p) => (
                    <button
                      key={p.hex}
                      type="button"
                      className="btn p-0 rounded-circle border-2 d-flex align-items-center justify-content-center"
                      style={{
                        width: 26,
                        height: 26,
                        backgroundColor: p.hex,
                        borderColor: themeColor === p.hex ? '#0f172a' : 'transparent',
                      }}
                      title={p.name}
                      onClick={() => setAccentColor(p.hex)}
                    >
                      {themeColor === p.hex && <i className="bi bi-check text-white small" />}
                    </button>
                  ))}
                </div>
                <input
                  type="color"
                  className="form-control form-control-color w-100 mt-1"
                  value={themeColor}
                  onChange={(e) => setAccentColor(e.target.value)}
                />
              </div>
            )}
          </div>

          {/* Profile Menu */}
          <div className="dropdown position-relative">
            <button
              type="button"
              className="btn btn-sm bg-white border rounded-pill d-flex align-items-center gap-2 py-1 ps-1 pe-2"
              onClick={() => {
                setThemeMenuOpen(false);
                setProfileMenuOpen((o) => !o);
              }}
            >
              {avatarSrc ? (
                <img src={avatarSrc} alt="Avatar" className="odms-avatar rounded-circle" />
              ) : (
                <div className="odms-avatar rounded-circle bg-primary text-white fw-semibold d-flex align-items-center justify-content-center">
                  {getInitials(user.name)}
                </div>
              )}
              <div className="d-none d-md-block lh-sm text-start pe-1">
                <div className="fw-semibold text-dark" style={{ fontSize: '0.78rem' }}>
                  {user.name}
                </div>
                <div className="text-muted" style={{ fontSize: '0.68rem' }}>
                  {user.role_name}
                </div>
              </div>
              <i className="bi bi-chevron-down text-muted" style={{ fontSize: '0.7rem' }} />
            </button>

            {profileMenuOpen && (
              <div
                className="dropdown-menu dropdown-menu-end show shadow-lg border rounded-3 p-2 mt-2"
                style={{ width: 240, right: 0 }}
              >
                <div className="px-2 py-2 border-bottom mb-1">
                  <div className="fw-semibold small text-dark text-truncate">{user.name}</div>
                  <div className="text-muted text-truncate" style={{ fontSize: '0.74rem' }}>
                    {user.email}
                  </div>
                  <span className="odms-pill odms-pill-primary mt-1">{user.role_name}</span>
                </div>
                <button
                  type="button"
                  className="dropdown-item rounded-2 py-2 d-flex align-items-center gap-2 small"
                  onClick={openProfile}
                >
                  <i className="bi bi-person-circle text-primary" />
                  My Profile
                </button>
                <button
                  type="button"
                  className="dropdown-item rounded-2 py-2 d-flex align-items-center gap-2 small"
                  onClick={openPassword}
                >
                  <i className="bi bi-key-fill text-primary" />
                  Change Password
                </button>
                <div className="dropdown-divider my-1" />
                <button
                  type="button"
                  className="dropdown-item rounded-2 py-2 d-flex align-items-center gap-2 small text-danger fw-medium"
                  onClick={handleLogout}
                >
                  <i className="bi bi-box-arrow-right" />
                  Logout
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Body Row */}
      <div className="d-flex flex-grow-1">
        <aside
          className={`odms-sidebar d-none d-lg-flex flex-column text-white p-2 pt-3 flex-shrink-0 ${
            sidebarCollapsed ? 'collapsed' : ''
          }`}
        >
          <ul className="nav flex-column gap-1 mb-auto">
            {navItems.map((item) => (
              <li className="nav-item" key={item.to}>
                <NavLink
                  to={item.to}
                  className={({ isActive }) =>
                    `nav-link odms-nav-link d-flex align-items-center gap-2 ${
                      sidebarCollapsed ? 'justify-content-center' : ''
                    } ${isActive ? 'active' : ''}`
                  }
                  title={sidebarCollapsed ? item.label : undefined}
                >
                  <i className={`bi ${item.icon}`} style={{ fontSize: '0.95rem' }} />
                  {!sidebarCollapsed && <span>{item.label}</span>}
                </NavLink>
              </li>
            ))}
          </ul>

          <div className="pt-2 border-top border-white border-opacity-10">
            <a
              href="http://localhost:5001/api/docs"
              target="_blank"
              rel="noreferrer"
              className={`nav-link odms-nav-link d-flex align-items-center gap-2 ${
                sidebarCollapsed ? 'justify-content-center' : ''
              }`}
              title={sidebarCollapsed ? 'API Docs' : undefined}
            >
              <i className="bi bi-code-square" style={{ fontSize: '0.9rem' }} />
              {!sidebarCollapsed && <span>API Docs</span>}
            </a>
          </div>
        </aside>

        {/* Mobile Drawer Navigation */}
        {mobileMenuOpen && (
          <>
            <div
              className="odms-drawer-backdrop d-lg-none"
              onClick={() => setMobileMenuOpen(false)}
            />
            <div
              className="offcanvas offcanvas-start show text-bg-dark d-lg-none"
              style={{ width: 260, background: '#0f172a', zIndex: 1065 }}
            >
              <div className="offcanvas-header border-bottom border-white border-opacity-10 py-3">
                <div className="d-flex align-items-center gap-2">
                  <img src="/assets/logo.svg" alt="ODMS" width="30" height="30" className="rounded-2" />
                  <span className="fw-bold">ODMS</span>
                </div>
                <button
                  type="button"
                  className="btn-close btn-close-white"
                  onClick={() => setMobileMenuOpen(false)}
                />
              </div>
              <div className="offcanvas-body d-flex flex-column p-2 pt-3">
                <ul className="nav flex-column gap-1 mb-auto">
                  {navItems.map((item) => (
                    <li className="nav-item" key={item.to}>
                      <NavLink
                        to={item.to}
                        onClick={() => setMobileMenuOpen(false)}
                        className={({ isActive }) =>
                          `nav-link odms-nav-link d-flex align-items-center gap-2 ${
                            isActive ? 'active' : ''
                          }`
                        }
                      >
                        <i className={`bi ${item.icon}`} />
                        <span>{item.label}</span>
                      </NavLink>
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  className="btn btn-outline-danger btn-sm m-2"
                  onClick={handleLogout}
                >
                  <i className="bi bi-box-arrow-right me-1" />
                  Logout
                </button>
              </div>
            </div>
          </>
        )}

        {/* Main Workspace */}
        <main className="flex-grow-1 p-3 p-lg-4 min-vw-0">
          <div className="odms-main">
            <nav className="odms-breadcrumb" aria-label="Breadcrumb">
              <Link to="/dashboard" className="d-inline-flex align-items-center gap-1">
                <i className="bi bi-house-door" />
                <span>Home</span>
              </Link>
              <i className="bi bi-chevron-right" style={{ fontSize: '0.65rem' }} />
              <span className="odms-crumb-current">{currentCrumb}</span>
            </nav>

            <Outlet />
          </div>
        </main>
      </div>

      {/* My Profile Drawer */}
      <Drawer
        open={profileDrawerOpen}
        title="My Profile"
        subtitle="Update your name, contact phone, and avatar"
        icon="bi-person-circle"
        size="sm"
        onClose={() => setProfileDrawerOpen(false)}
        footer={
          <>
            <button
              type="button"
              className="btn btn-soft"
              onClick={() => setProfileDrawerOpen(false)}
            >
              Cancel
            </button>
            <button
              type="submit"
              form="reactProfileForm"
              className="btn btn-primary"
              disabled={savingProfile}
            >
              {savingProfile && <span className="spinner-border spinner-border-sm me-1" />}
              Save Profile
            </button>
          </>
        }
      >
        <form id="reactProfileForm" onSubmit={handleSaveProfile} noValidate>
          {profileApiErr && <div className="alert alert-danger small py-2 mb-3">{profileApiErr}</div>}

          <div className="d-flex align-items-center gap-3 p-3 rounded-3 bg-light border mb-3">
            {avatarSrc ? (
              <img
                src={avatarSrc}
                alt="Avatar"
                className="rounded-circle border object-fit-cover"
                style={{ width: 58, height: 58 }}
              />
            ) : (
              <div
                className="rounded-circle bg-primary text-white fw-bold fs-5 d-flex align-items-center justify-content-center flex-shrink-0"
                style={{ width: 58, height: 58 }}
              >
                {getInitials(user.name)}
              </div>
            )}
            <div className="min-w-0">
              <div className="fw-semibold small text-truncate">{user.name}</div>
              <div className="text-muted text-truncate mb-2" style={{ fontSize: '0.74rem' }}>
                {user.email}
              </div>
              <label className={`btn btn-sm btn-soft mb-0 py-1 px-2 ${uploadingAvatar ? 'disabled' : ''}`}>
                {uploadingAvatar ? (
                  <span className="spinner-border spinner-border-sm me-1" />
                ) : (
                  <i className="bi bi-camera me-1" />
                )}
                {uploadingAvatar ? 'Uploading...' : 'Change Photo'}
                <input
                  type="file"
                  accept="image/*"
                  className="d-none"
                  disabled={uploadingAvatar}
                  onChange={handleAvatarUpload}
                />
              </label>
            </div>
          </div>

          <div className="row g-3">
            <div className="col-12">
              <label className="form-label">
                Full Name<span className="odms-required">*</span>
              </label>
              <input
                type="text"
                className={`form-control ${profileErrors.name ? 'is-invalid' : ''}`}
                maxLength={150}
                placeholder="Enter full name"
                value={profileForm.name}
                onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
              />
              <FieldError message={profileErrors.name} />
            </div>
            <div className="col-12">
              <label className="form-label">Phone Number</label>
              <input
                type="tel"
                inputMode="tel"
                className={`form-control ${profileErrors.phone ? 'is-invalid' : ''}`}
                maxLength={20}
                placeholder="+971 50 123 4567"
                value={profileForm.phone}
                onChange={(e) =>
                  setProfileForm({ ...profileForm, phone: sanitizePhoneInput(e.target.value) })
                }
              />
              <FieldError message={profileErrors.phone} />
            </div>
            <div className="col-6">
              <label className="form-label">Role</label>
              <input type="text" className="form-control bg-light" value={user.role_name || ''} readOnly />
            </div>
            <div className="col-6">
              <label className="form-label">Company</label>
              <input
                type="text"
                className="form-control bg-light"
                value={user.company_name || 'Global Admin'}
                readOnly
              />
            </div>
          </div>
        </form>
      </Drawer>

      {/* Change Password Drawer */}
      <Drawer
        open={pwdDrawerOpen}
        title="Change Password"
        subtitle="Minimum 6 characters required"
        icon="bi-key-fill"
        size="sm"
        onClose={() => setPwdDrawerOpen(false)}
        footer={
          <>
            <button type="button" className="btn btn-soft" onClick={() => setPwdDrawerOpen(false)}>
              Cancel
            </button>
            <button
              type="submit"
              form="reactPasswordForm"
              className="btn btn-primary"
              disabled={savingPwd}
            >
              {savingPwd && <span className="spinner-border spinner-border-sm me-1" />}
              Update Password
            </button>
          </>
        }
      >
        <form id="reactPasswordForm" onSubmit={handleSavePassword} noValidate>
          {pwdApiErr && <div className="alert alert-danger small py-2 mb-3">{pwdApiErr}</div>}

          <div className="mb-3">
            <label className="form-label">
              Current Password<span className="odms-required">*</span>
            </label>
            <div className="input-group">
              <input
                type={showPwd.cur ? 'text' : 'password'}
                className={`form-control ${pwdErrors.current_password ? 'is-invalid' : ''}`}
                maxLength={64}
                placeholder="Enter current password"
                value={pwdForm.current_password}
                onChange={(e) => setPwdForm({ ...pwdForm, current_password: e.target.value })}
              />
              <button
                type="button"
                className="btn btn-soft"
                onClick={() => setShowPwd((s) => ({ ...s, cur: !s.cur }))}
              >
                <i className={`bi ${showPwd.cur ? 'bi-eye-slash' : 'bi-eye'}`} />
              </button>
            </div>
            <FieldError message={pwdErrors.current_password} />
          </div>

          <div className="mb-3">
            <label className="form-label">
              New Password<span className="odms-required">*</span>
            </label>
            <div className="input-group">
              <input
                type={showPwd.next ? 'text' : 'password'}
                className={`form-control ${pwdErrors.new_password ? 'is-invalid' : ''}`}
                maxLength={64}
                placeholder="Minimum 6 characters"
                value={pwdForm.new_password}
                onChange={(e) => setPwdForm({ ...pwdForm, new_password: e.target.value })}
              />
              <button
                type="button"
                className="btn btn-soft"
                onClick={() => setShowPwd((s) => ({ ...s, next: !s.next }))}
              >
                <i className={`bi ${showPwd.next ? 'bi-eye-slash' : 'bi-eye'}`} />
              </button>
            </div>
            <FieldError message={pwdErrors.new_password} />
          </div>

          <div className="mb-2">
            <label className="form-label">
              Confirm Password<span className="odms-required">*</span>
            </label>
            <div className="input-group">
              <input
                type={showPwd.conf ? 'text' : 'password'}
                className={`form-control ${pwdErrors.confirm_password ? 'is-invalid' : ''}`}
                maxLength={64}
                placeholder="Re-enter new password"
                value={pwdForm.confirm_password}
                onChange={(e) => setPwdForm({ ...pwdForm, confirm_password: e.target.value })}
              />
              <button
                type="button"
                className="btn btn-soft"
                onClick={() => setShowPwd((s) => ({ ...s, conf: !s.conf }))}
              >
                <i className={`bi ${showPwd.conf ? 'bi-eye-slash' : 'bi-eye'}`} />
              </button>
            </div>
            <FieldError message={pwdErrors.confirm_password} />
          </div>
        </form>
      </Drawer>
    </div>
  );
}
