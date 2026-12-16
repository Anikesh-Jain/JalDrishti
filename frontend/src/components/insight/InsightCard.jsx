const TONE = {
  'Strong indication': 'bg-red-50 text-red-800 border-red-200',
  Likely: 'bg-amber-50 text-amber-800 border-amber-200',
  Possible: 'bg-slate-50 text-slate-700 border-slate-200'
};

export default function InsightCard({ insight }) {
  if (!insight) return null;
  const { dataQuality, hypotheses, summary } = insight;

  if (!dataQuality.ok) {
    return (
      <section className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
        <h3 className="font-semibold">Check sensor</h3>
        <p className="mt-1">{dataQuality.reason}</p>
      </section>
    );
  }
  if (!hypotheses.length) return null;

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4">
      <h3 className="text-sm font-semibold text-slate-900">Water insight</h3>
      <p className="mt-1 text-sm text-slate-600">{summary}</p>
      <ul className="mt-3 space-y-3">
        {hypotheses.map((h) => (
          <li key={h.id} className="rounded-lg border border-slate-100 p-3">
            <div className="flex items-start justify-between gap-3">
              <span className="text-sm font-medium text-slate-900">{h.label}</span>
              <span className={`shrink-0 rounded-full border px-2 py-0.5 text-xs ${TONE[h.level]}`}>{h.level}</span>
            </div>
            <ul className="mt-2 list-disc pl-5 text-xs text-slate-600">
              {h.evidence.map((e) => <li key={e}>{e}</li>)}
            </ul>
            <p className="mt-2 text-xs text-slate-500">Next step: {h.test}</p>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-slate-400">Screening estimate from pH, turbidity, TDS and temperature. Confirm with a lab test.</p>
    </section>
  );
}
