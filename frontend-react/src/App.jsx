import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { UiProvider } from './context/UiContext';
import { GuestRoute, ProtectedRoute } from './components/ProtectedRoute';
import Layout from './components/Layout';
import ToastContainer from './components/ToastContainer';
import ConfirmModal from './components/ConfirmModal';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import DashboardPage from './pages/DashboardPage';
import CompaniesPage from './pages/CompaniesPage';
import RolesPage from './pages/RolesPage';
import UsersPage from './pages/UsersPage';
import OutletsPage from './pages/OutletsPage';
import RidersPage from './pages/RidersPage';

export default function App() {
  return (
    <UiProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route
              path="/login"
              element={
                <GuestRoute>
                  <LoginPage />
                </GuestRoute>
              }
            />
            <Route
              path="/register"
              element={
                <GuestRoute>
                  <RegisterPage />
                </GuestRoute>
              }
            />

            <Route
              path="/"
              element={
                <ProtectedRoute>
                  <Layout />
                </ProtectedRoute>
              }
            >
              <Route index element={<Navigate to="/dashboard" replace />} />
              <Route path="dashboard" element={<DashboardPage />} />
              <Route
                path="companies"
                element={
                  <ProtectedRoute superAdminOnly>
                    <CompaniesPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="roles"
                element={
                  <ProtectedRoute companyUserOnly permissions={['role.view']}>
                    <RolesPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="users"
                element={
                  <ProtectedRoute companyUserOnly permissions={['user.view']}>
                    <UsersPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="outlets"
                element={
                  <ProtectedRoute companyUserOnly permissions={['outlet.view']}>
                    <OutletsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="riders"
                element={
                  <ProtectedRoute companyUserOnly permissions={['rider.view']}>
                    <RidersPage />
                  </ProtectedRoute>
                }
              />
            </Route>

            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
          <ToastContainer />
          <ConfirmModal />
        </BrowserRouter>
      </AuthProvider>
    </UiProvider>
  );
}
