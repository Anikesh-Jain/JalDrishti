import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AlertProvider } from './context/AlertContext';
import AppLayout from './layouts/AppLayout';
import AuthLayout from './layouts/AuthLayout';
import LoginPage from './pages/LoginPage';
import HomePage from './pages/HomePage';
import ProtectedRoute from './components/common/ProtectedRoute';
import RoleRoute from './components/common/RoleRoute';
import ScrollRestorationHandler from './components/common/ScrollRestorationHandler';

const RegisterPage = lazy(() => import('./pages/RegisterPage'));
const ForgotPasswordPage = lazy(() => import('./pages/ForgotPasswordPage'));
const ResetPasswordPage = lazy(() => import('./pages/ResetPasswordPage'));
const AdminDashboardPage = lazy(() => import('./pages/admin/AdminDashboardPage'));
const AdminSettingsPage = lazy(() => import('./pages/admin/AdminSettingsPage'));
const AdminUsersPage = lazy(() => import('./pages/admin/AdminUsersPage'));
const CitizenDashboardPage = lazy(() => import('./pages/citizen/CitizenDashboardPage'));
const CitizenTrendsPage = lazy(() => import('./pages/citizen/CitizenTrendsPage'));
const CitizenAlertsPage = lazy(() => import('./pages/citizen/CitizenAlertsPage'));
const CitizenMapPage = lazy(() => import('./pages/citizen/CitizenMapPage'));
const ReportsPage = lazy(() => import('./pages/reports/ReportsPage'));
const CitizenImageScreeningPage = lazy(() => import('./pages/citizen/CitizenImageScreeningPage'));
const DevicesPage = lazy(() => import('./pages/DevicesPage'));
const ProfilePage = lazy(() => import('./pages/profile/ProfilePage'));

function RouteSuspenseFallback() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center p-6 text-xs font-medium text-slate-500">
      Loading view...
    </div>
  );
}

/**
 * Helper to dynamically route /dashboard based on active user role
 */
function DashboardRedirect() {
  const { user } = useAuth();
  if (user?.role === 'Admin') {
    return <Navigate to="/admin" replace />;
  }
  return <Navigate to="/citizen" replace />;
}

/**
 * JalDrishti Root Application Component
 * Composes AuthProvider, routing, layout shells, and role-protected routes.
 */
export default function App() {
  return (
    <AuthProvider>
      <AlertProvider>
        <BrowserRouter>
        <ScrollRestorationHandler />
        <Suspense fallback={<RouteSuspenseFallback />}>
        <Routes>
          {/* Public & Authentication Routes */}
          <Route path="/" element={<AppLayout><HomePage /></AppLayout>} />
          <Route path="/login" element={<AuthLayout><LoginPage /></AuthLayout>} />
          <Route path="/register" element={<AuthLayout><RegisterPage /></AuthLayout>} />
          <Route path="/forgot-password" element={<AuthLayout><ForgotPasswordPage /></AuthLayout>} />
          <Route path="/reset-password" element={<AuthLayout><ResetPasswordPage /></AuthLayout>} />
          
          {/* Dynamic Dashboard routing */}
          <Route path="/dashboard" element={<ProtectedRoute><DashboardRedirect /></ProtectedRoute>} />

          {/* Citizen Routes (accessible by Citizen and Admin) */}
          <Route path="/citizen" element={<RoleRoute allowedRoles={['Citizen', 'Admin']}><CitizenDashboardPage /></RoleRoute>} />
          <Route path="/citizen/trends" element={<RoleRoute allowedRoles={['Citizen', 'Admin']}><CitizenTrendsPage /></RoleRoute>} />
          <Route path="/citizen/alerts" element={<RoleRoute allowedRoles={['Citizen', 'Admin']}><CitizenAlertsPage /></RoleRoute>} />
          <Route path="/citizen/map" element={<RoleRoute allowedRoles={['Citizen', 'Admin']}><CitizenMapPage /></RoleRoute>} />
          <Route path="/citizen/image-screening" element={<RoleRoute allowedRoles={['Citizen', 'Admin']}><CitizenImageScreeningPage /></RoleRoute>} />
          
          {/* Aliases for clean top-level navigation matching sidebar */}
          <Route path="/water-quality" element={<Navigate to="/citizen/trends" replace />} />
          <Route path="/live-map" element={<Navigate to="/citizen/map" replace />} />
          <Route path="/map" element={<Navigate to="/citizen/map" replace />} />
          <Route path="/alerts" element={<Navigate to="/citizen/alerts" replace />} />
          <Route path="/image-screening" element={<Navigate to="/citizen/image-screening" replace />} />
          
          {/* Virtual Monitoring Stations Topology */}
          <Route path="/devices" element={<RoleRoute allowedRoles={['Citizen', 'Admin']}><DevicesPage /></RoleRoute>} />
          <Route path="/stations" element={<Navigate to="/devices" replace />} />

          {/* Legacy /hardware redirects to citizen dashboard */}
          <Route path="/hardware" element={<Navigate to="/citizen" replace />} />
          <Route path="/citizen/hardware" element={<Navigate to="/citizen" replace />} />

          {/* Reports (shared for Citizen and Admin) */}
          <Route path="/reports" element={<RoleRoute allowedRoles={['Citizen', 'Admin']}><ReportsPage /></RoleRoute>} />
          <Route path="/citizen/reports" element={<Navigate to="/reports" replace />} />
          <Route path="/admin/reports" element={<Navigate to="/reports" replace />} />

          {/* Settings & Profile */}
          <Route path="/settings" element={<RoleRoute allowedRoles={['Citizen', 'Admin']}><AdminSettingsPage /></RoleRoute>} />
          <Route path="/profile" element={<RoleRoute allowedRoles={['Citizen', 'Admin']}><ProfilePage /></RoleRoute>} />

          {/* Administrator Protected Routes */}
          <Route path="/admin" element={<RoleRoute allowedRoles={['Admin']}><AdminDashboardPage /></RoleRoute>} />
          <Route path="/admin/inquiries" element={<Navigate to="/admin#inquiries" replace />} />
          <Route path="/admin/settings" element={<RoleRoute allowedRoles={['Admin']}><AdminSettingsPage /></RoleRoute>} />
          <Route path="/admin/users" element={<RoleRoute allowedRoles={['Admin']}><AdminUsersPage /></RoleRoute>} />
          <Route path="/users" element={<RoleRoute allowedRoles={['Admin']}><AdminUsersPage /></RoleRoute>} />

          {/* Fallback */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </Suspense>
      </BrowserRouter>
      </AlertProvider>
    </AuthProvider>
  );
}
