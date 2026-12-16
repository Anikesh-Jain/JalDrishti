/**
 * Quiet provenance chip: the only place (besides exports and the About line)
 * where the word "Simulator" appears in the interface.
 */
export default function SourceChip({ source = 'simulator', className = '' }) {
  const label = source === 'device' ? 'Source: Device' : 'Source: Simulator';
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-slate-200 bg-slate-50 text-[11px] font-medium text-slate-600 ${className}`}
    >
      <span className="w-1.5 h-1.5 rounded-full bg-slate-400" aria-hidden="true" />
      {label}
    </span>
  );
}
