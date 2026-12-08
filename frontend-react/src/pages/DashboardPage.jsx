import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { dashboardApi } from '../api/endpoints';
import { extractApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import CommonTable from '../components/CommonTable';
import StatusBadge from '../components/StatusBadge';

export default function DashboardPage() {
  const { user, hasPermission } = useAuth();
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadSummary = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await dashboardApi.summary();
      setSummary(data);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load dashboard summary.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  const recentColumns = [
    {
      key: 'name',
      label: 'Company',
      render: (c) => (
        <>
          <div className="fw-semibold">{c.name}</div>
          <div className="text-muted" style={{ fontSize: '0.74rem' }}>
            {c.email || '—'}
          </div>
        </>
      ),
    },
    {
      key: 'code',
      label: 'Code',
      render: (c) => <span className="odms-pill odms-pill-neutral">{c.code}</span>,
    },
    { key: 'user_count', label: 'Users', align: 'center' },
    { key: 'outlet_count', label: 'Outlets', align: 'center' },
    { key: 'rider_count', label: 'Riders', align: 'center' },
    {
      key: 'status',
      label: 'Status',
      align: 'right',
      render: (c) => <StatusBadge isActive={c.is_active} />,
    },
  ];

  return (
    <>
      <div className="odms-page-header">
        <div>
          <h1 className="odms-page-title">Operations Overview</h1>
          {user && (
            <p className="odms-page-subtitle">
              Signed in as <strong className="text-dark">{user.name}</strong> &middot;{' '}
              {user.role_name}
              {user.company_name ? ` · ${user.company_name}` : ''}
            </p>
          )}
        </div>
        <button
          type="button"
          className="btn btn-soft btn-sm d-inline-flex align-items-center gap-1"
          onClick={loadSummary}
          disabled={loading}
        >
          <i className="bi bi-arrow-clockwise" />
          <span>Refresh</span>
        </button>
      </div>

      {error && <div className="alert alert-danger small py-2 mb-3">{error}</div>}

      {loading && (
        <div className="odms-surface text-center py-5">
          <div className="spinner-border text-primary spinner-border-sm me-2" />
          <span className="small text-muted">Loading workspace metrics...</span>
        </div>
      )}

      {!loading && summary?.scope === 'GLOBAL' && (
        <>
          <div className="row g-3 mb-3">
            <div className="col-6 col-xl-3">
              <div className="odms-kpi-card">
                <div>
                  <div className="text-muted" style={{ fontSize: '0.75rem' }}>Companies</div>
                  <div className="fs-4 fw-bold lh-sm my-1">{summary.stats.total_companies || 0}</div>
                  <div className="text-success fw-medium" style={{ fontSize: '0.74rem' }}>
                    {summary.stats.active_companies || 0} active
                  </div>
                </div>
                <div className="odms-kpi-icon bg-primary bg-opacity-10 text-primary">
                  <i className="bi bi-buildings-fill" />
                </div>
              </div>
            </div>
            <div className="col-6 col-xl-3">
              <div className="odms-kpi-card">
                <div>
                  <div className="text-muted" style={{ fontSize: '0.75rem' }}>Company Users</div>
                  <div className="fs-4 fw-bold lh-sm my-1">{summary.stats.total_users || 0}</div>
                  <div className="text-muted" style={{ fontSize: '0.74rem' }}>Across all tenants</div>
                </div>
                <div className="odms-kpi-icon bg-info bg-opacity-10 text-info">
                  <i className="bi bi-people-fill" />
                </div>
              </div>
            </div>
            <div className="col-6 col-xl-3">
              <div className="odms-kpi-card">
                <div>
                  <div className="text-muted" style={{ fontSize: '0.75rem' }}>Outlets</div>
                  <div className="fs-4 fw-bold lh-sm my-1">{summary.stats.total_outlets || 0}</div>
                  <div className="text-muted" style={{ fontSize: '0.74rem' }}>Multi-company hubs</div>
                </div>
                <div className="odms-kpi-icon bg-warning bg-opacity-10 text-warning">
                  <i className="bi bi-shop-window" />
                </div>
              </div>
            </div>
            <div className="col-6 col-xl-3">
              <div className="odms-kpi-card">
                <div>
                  <div className="text-muted" style={{ fontSize: '0.75rem' }}>Riders</div>
                  <div className="fs-4 fw-bold lh-sm my-1">{summary.stats.total_riders || 0}</div>
                  <div className="text-muted" style={{ fontSize: '0.74rem' }}>OPEN &amp; Outlet-Linked</div>
                </div>
                <div className="odms-kpi-icon bg-success bg-opacity-10 text-success">
                  <i className="bi bi-bicycle" />
                </div>
              </div>
            </div>
          </div>

          <div className="d-flex align-items-center justify-content-between mb-2">
            <h6 className="fw-bold mb-0">Recently Provisioned Companies</h6>
            <Link to="/companies" className="btn btn-sm btn-primary">
              Manage Companies
            </Link>
          </div>

          <CommonTable
            columns={recentColumns}
            data={summary.recent_companies || []}
            showToolbar={false}
            showPagination={false}
            emptyIcon="bi-buildings"
            emptyTitle="No companies yet"
            emptySubtitle="Create your first company to populate this list."
          />
        </>
      )}

      {!loading && summary && summary.scope !== 'GLOBAL' && (
        <>
          {summary.scope === 'OUTLET_SCOPED' && (
            <div className="alert alert-info border small py-2 mb-3 d-flex align-items-center gap-2">
              <i className="bi bi-shield-lock-fill" />
              <span>
                <strong>Outlet-Scoped Access:</strong> Metrics and records are restricted to your
                assigned outlet(s).
              </span>
            </div>
          )}

          <div className="row g-3 mb-3">
            {hasPermission('role.view') && (
              <div className="col-6 col-xl-3">
                <Link to="/roles" className="odms-kpi-card text-decoration-none text-dark">
                  <div>
                    <div className="text-muted" style={{ fontSize: '0.75rem' }}>Roles</div>
                    <div className="fs-4 fw-bold lh-sm my-1">{summary.stats.total_roles || 0}</div>
                    <div className="text-primary fw-medium" style={{ fontSize: '0.74rem' }}>
                      Manage roles &rarr;
                    </div>
                  </div>
                  <div className="odms-kpi-icon bg-primary bg-opacity-10 text-primary">
                    <i className="bi bi-shield-lock-fill" />
                  </div>
                </Link>
              </div>
            )}
            {hasPermission('user.view') && (
              <div className="col-6 col-xl-3">
                <Link to="/users" className="odms-kpi-card text-decoration-none text-dark">
                  <div>
                    <div className="text-muted" style={{ fontSize: '0.75rem' }}>Users</div>
                    <div className="fs-4 fw-bold lh-sm my-1">{summary.stats.total_users || 0}</div>
                    <div className="text-success fw-medium" style={{ fontSize: '0.74rem' }}>
                      {summary.stats.active_users || 0} active
                    </div>
                  </div>
                  <div className="odms-kpi-icon bg-info bg-opacity-10 text-info">
                    <i className="bi bi-people-fill" />
                  </div>
                </Link>
              </div>
            )}
            {hasPermission('outlet.view') && (
              <div className="col-6 col-xl-3">
                <Link to="/outlets" className="odms-kpi-card text-decoration-none text-dark">
                  <div>
                    <div className="text-muted" style={{ fontSize: '0.75rem' }}>Outlets</div>
                    <div className="fs-4 fw-bold lh-sm my-1">{summary.stats.total_outlets || 0}</div>
                    <div className="text-success fw-medium" style={{ fontSize: '0.74rem' }}>
                      {summary.stats.active_outlets || 0} active
                    </div>
                  </div>
                  <div className="odms-kpi-icon bg-warning bg-opacity-10 text-warning">
                    <i className="bi bi-shop-window" />
                  </div>
                </Link>
              </div>
            )}
            {hasPermission('rider.view') && (
              <div className="col-6 col-xl-3">
                <Link to="/riders" className="odms-kpi-card text-decoration-none text-dark">
                  <div>
                    <div className="text-muted" style={{ fontSize: '0.75rem' }}>Riders</div>
                    <div className="fs-4 fw-bold lh-sm my-1">{summary.stats.total_riders || 0}</div>
                    <div className="text-muted" style={{ fontSize: '0.74rem' }}>
                      {summary.stats.open_riders || 0} Open &middot;{' '}
                      {summary.stats.outlet_linked_riders || 0} Linked
                    </div>
                  </div>
                  <div className="odms-kpi-icon bg-success bg-opacity-10 text-success">
                    <i className="bi bi-bicycle" />
                  </div>
                </Link>
              </div>
            )}
          </div>

          {user && (
            <div className="odms-surface p-3">
              <div className="odms-form-section-title mb-3">
                <span>Active Session &amp; Permissions</span>
                <span className="odms-pill odms-pill-primary">
                  {user.permissions.length} permissions
                </span>
              </div>
              <div className="row g-3 mb-3">
                <div className="col-sm-4">
                  <div className="odms-detail-label">Company</div>
                  <div className="odms-detail-value">{user.company_name}</div>
                </div>
                <div className="col-sm-4">
                  <div className="odms-detail-label">Role</div>
                  <div className="odms-detail-value">{user.role_name}</div>
                </div>
                <div className="col-sm-4">
                  <div className="odms-detail-label">Reporting Manager</div>
                  <div className="odms-detail-value">{user.manager_name || 'None assigned'}</div>
                </div>
              </div>
              {user.assigned_outlets?.length > 0 && (
                <div className="mb-3">
                  <div className="odms-detail-label mb-1">Assigned Outlets</div>
                  <div className="d-flex flex-wrap gap-1">
                    {user.assigned_outlets.map((o) => (
                      <span key={o.id} className="odms-pill odms-pill-info">
                        {o.name}
                      </span>
                    ))}
                  </div>
                </div>
              )}
              <div>
                <div className="odms-detail-label mb-1">Granted Permissions</div>
                <div className="d-flex flex-wrap gap-1">
                  {user.permissions.map((p) => (
                    <span key={p} className="odms-pill odms-pill-neutral">
                      {p}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </>
  );
}
