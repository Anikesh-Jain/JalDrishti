import React from 'react';
import CitizenLayout from '../../layouts/CitizenLayout';
import DashboardView from '../../components/dashboard/DashboardView';

export default function CitizenDashboardPage() {
  return (
    <CitizenLayout>
      <DashboardView isAdmin={false} />
    </CitizenLayout>
  );
}
