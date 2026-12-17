import React from 'react';
import SimpleLayout from '../layouts/SimpleLayout';

export default function PrivacyPage() {
  return (
    <SimpleLayout>
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-4">
        <h1 className="text-3xl font-bold text-slate-900">Privacy policy</h1>
        <p className="text-xs text-slate-600 leading-relaxed">
          JalDrishti stores only the account information needed to run the service: your name, email, role and, optionally, a phone number used for advisory notifications. Passwords are stored as bcrypt hashes and are never logged or exported.
        </p>
        <p className="text-xs text-slate-600 leading-relaxed">
          Water quality readings, alerts and reports contain station identifiers and timestamps only — they are not linked to personal profiles. Images submitted for optional screening are retained with your account identifier so you can see your own history; administrators can see submissions for abuse review.
        </p>
        <p className="text-xs text-slate-600 leading-relaxed">
          Contact inquiries store the name, email and message you submit so the team can reply. We do not sell or share this data, and we do not use third-party analytics trackers.
        </p>
        <p className="text-xs text-slate-600 leading-relaxed">
          You may request deletion of your account and associated submissions at any time by contacting the team.
        </p>
      </div>
    </SimpleLayout>
  );
}
