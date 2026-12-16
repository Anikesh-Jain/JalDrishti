import React from 'react';
import AdminLayout from '../../layouts/AdminLayout';
import DashboardView from '../../components/dashboard/DashboardView';

export default function AdminDashboardPage() {
  return (
    <AdminLayout>
      <DashboardView isAdmin />
    </AdminLayout>
  );
}
