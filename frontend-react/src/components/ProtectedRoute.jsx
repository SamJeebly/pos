import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export function GuestRoute({ children }) {
  const { isAuthenticated, isSuperAdmin } = useAuth();
  if (isAuthenticated) {
    return <Navigate to={isSuperAdmin ? '/companies' : '/dashboard'} replace />;
  }
  return children;
}

export function ProtectedRoute({
  children,
  superAdminOnly = false,
  companyUserOnly = false,
  permissions = [],
}) {
  const { isAuthenticated, isSuperAdmin, hasAnyPermission } = useAuth();

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }
  if (superAdminOnly && !isSuperAdmin) {
    return <Navigate to="/dashboard" replace />;
  }
  if (companyUserOnly && isSuperAdmin) {
    return <Navigate to="/companies" replace />;
  }
  if (permissions.length > 0 && !hasAnyPermission(permissions)) {
    return <Navigate to="/dashboard" replace />;
  }
  return children;
}
