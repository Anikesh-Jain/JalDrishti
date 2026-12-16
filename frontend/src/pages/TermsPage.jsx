import React from 'react';
import AppLayout from '../layouts/AppLayout';

export default function TermsPage() {
  return (
    <AppLayout>
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-4">
        <h1 className="text-3xl font-bold text-slate-900">Terms of service &amp; research disclaimer</h1>
        <p className="text-xs text-slate-600 leading-relaxed">
          JalDrishti is an academic engineering prototype (CS508 Minor Project, Acropolis Institute of Technology and Research, Indore). It is provided for indicative awareness and research evaluation only.
        </p>
        <p className="text-xs text-slate-600 leading-relaxed">
          The current prototype uses a software simulator in place of physical sensors. Readings, statuses, alerts and probable-cause insights are screening outputs of a rule-based engine; they are not laboratory measurements and must not be used as the sole basis for decisions about drinking water safety. Confirm any advisory with an accredited laboratory test.
        </p>
        <p className="text-xs text-slate-600 leading-relaxed">
          Accounts are provided for evaluation of role-based access. Do not upload confidential or third-party personal data. The team may moderate or remove submissions that abuse the service.
        </p>
      </div>
    </AppLayout>
  );
}
