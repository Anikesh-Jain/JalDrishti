/**
 * One-line probable-cause summary for alert rows.
 * Renders nothing when the station's insight has no hypotheses.
 */
export default function ProbableCause({ insight }) {
  const top = insight?.hypotheses?.[0];
  if (!top || !top.label) return null;
  return (
    <p className="text-xs text-slate-500 pt-0.5">
      Probable cause: {top.label} ({top.level}). Confirm with a lab test.
    </p>
  );
}
