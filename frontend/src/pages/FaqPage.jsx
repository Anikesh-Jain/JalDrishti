import React from 'react';
import AppLayout from '../layouts/AppLayout';

const FAQS = [
  {
    q: 'What is JalDrishti and how does it work?',
    a: 'JalDrishti is a water quality monitoring platform that tracks four parameters — pH, turbidity, total dissolved solids (TDS) and temperature — at Indore supply points, compares each reading with IS 10500:2012 reference limits, and raises advisories when a value leaves the safe band. The current prototype uses a software simulator in place of physical sensors.'
  },
  {
    q: 'What do the four parameters indicate?',
    a: 'pH indicates acidity or alkalinity; turbidity indicates suspended particles; TDS indicates dissolved mineral salts; temperature influences biological and chemical activity. Four sensors cannot identify a specific chemical or organism — they support screening only.'
  },
  {
    q: 'Which reference limits are used?',
    a: 'IS 10500:2012 drinking water reference values: pH 6.5–8.5; turbidity acceptable up to 1 NTU and permissible up to 5 NTU; TDS acceptable up to 500 mg/L and permissible up to 2000 mg/L; temperature is tracked against the project operating range of 10–40 °C. Values between the acceptable and permissible limits are shown as Caution.'
  },
  {
    q: 'Where do the readings come from right now?',
    a: 'From a backend rule-based simulator that generates one reading per minute per supply point, persists it in MongoDB, and computes every status server-side. The browser never invents readings; if the API fails it shows "Couldn\'t load readings. Retry."'
  },
  {
    q: 'What is the "Water insight" card?',
    a: 'A rule-based screening aid that ranks probable cause categories (for example rain runoff, alkaline discharge, dissolved salts) from the pattern of the four parameters, with evidence and a suggested laboratory test. It is not a diagnosis and has not been validated on real water samples.'
  },
  {
    q: 'What can the AI image screening determine?',
    a: 'It performs a visual check of a submitted photograph for obvious cues such as discoloration or cloudiness. It cannot detect dissolved chemicals, metals or bacteria, and it never replaces laboratory testing.'
  },
  {
    q: 'Does JalDrishti certify that water is safe to drink?',
    a: 'No. JalDrishti provides operational screening and early awareness only. Certified potability requires microbiological and toxicological laboratory testing.'
  }
];

export default function FaqPage() {
  return (
    <AppLayout>
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-6">
        <h1 className="text-3xl font-bold text-slate-900">Frequently asked questions</h1>
        <div className="space-y-3">
          {FAQS.map((f) => (
            <details key={f.q} className="rounded-xl border border-[#BAE6FD] bg-white p-4">
              <summary className="text-sm font-bold text-slate-900 cursor-pointer">{f.q}</summary>
              <p className="mt-2 text-xs text-slate-600 leading-relaxed">{f.a}</p>
            </details>
          ))}
        </div>
      </div>
    </AppLayout>
  );
}
