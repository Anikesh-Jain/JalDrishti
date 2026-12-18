import React from 'react';

/**
 * JalDrishti Simulated Telemetry Indicator Component
 *
 * Clearly labels software-simulated water-quality readings and preview telemetry
 * across all dashboards, charts, and station cards.
 */
export default function DemoBadge({
  text = 'Simulated Data',
  label, // alias for text
  message, // optional custom banner description
  variant = 'badge', // 'badge' | 'banner' | 'pill'
  size = 'sm', // 'xs' | 'sm' | 'md'
  className = ''
}) {
  const displayText = label || text;

  if (variant === 'banner') {
    return (
      <div
        role="status"
        aria-label="Simulated Telemetry Active"
        className={`p-3 rounded-xl bg-amber-50/95 border border-amber-200 text-amber-900 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shadow-2xs ${className}`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" aria-hidden="true" />
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="font-semibold text-amber-950">Simulated Water Monitoring Active:</span>
            <span className="text-amber-800 text-[11px] sm:text-xs">
              {message || 'Displaying software-simulated water quality readings (pH, Turbidity, TDS, Temperature) benchmarked to BIS IS 10500:2012 across 4 virtual Indore monitoring stations.'}
            </span>
          </div>
        </div>
        <span className="self-start sm:self-auto px-2 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider bg-amber-200/80 text-amber-900 border border-amber-300 shrink-0">
          Simulated
        </span>
      </div>
    );
  }

  if (variant === 'pill') {
    return (
      <span
        title="Simulated telemetry benchmarked to BIS IS 10500:2012"
        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 border border-amber-200 text-amber-800 shadow-2xs ${className}`}
      >
        <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" aria-hidden="true" />
        <span>{displayText}</span>
      </span>
    );
  }

  const sizeClasses = size === 'xs'
    ? 'px-1.5 py-0.5 text-[9px]'
    : size === 'md'
    ? 'px-2.5 py-1 text-xs'
    : 'px-2 py-0.5 text-[10px]';

  return (
    <span
      title="This metric represents simulated demo data benchmarked to BIS IS 10500 reference standards"
      className={`inline-flex items-center gap-1.5 rounded font-medium uppercase tracking-wider bg-amber-100/90 text-amber-900 border border-amber-300/80 ${sizeClasses} ${className}`}
    >
      <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" aria-hidden="true" />
      <span>{displayText}</span>
    </span>
  );
}
