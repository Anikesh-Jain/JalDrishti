import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  ReferenceArea
} from 'recharts';
import CitizenLayout from '../../layouts/CitizenLayout';
import Button from '../../components/common/Button';
import ChartEmptyState from '../../components/charts/ChartEmptyState';
import SourceChip from '../../components/common/SourceChip';
import InsightCard from '../../components/insight/InsightCard';
import useStations from '../../hooks/useStations';
import useHistoricalReadings from '../../hooks/useHistoricalReadings';
import { DownloadIcon } from '../../components/common/Icons';

const PARAMS = {
  pH: { label: 'pH', unit: '', band: [6.5, 8.5], limits: [6.5, 8.5], domain: [5.5, 9.5], color: '#0284C7' },
  turbidity: { label: 'Turbidity', unit: 'NTU', band: [0, 1], limits: [5], domain: [0, 'auto'], color: '#B45309' },
  tds: { label: 'TDS', unit: 'mg/L', band: [0, 500], limits: [2000], domain: [0, 'auto'], color: '#047857' },
  temperature: { label: 'Temperature', unit: '°C', band: [10, 40], limits: [10, 40], domain: [5, 45], color: '#B91C1C' }
};

/**
 * Trends: four independent parameter charts with safe bands and limit lines,
 * fed exclusively by the history API (server-side bucketed aggregation).
 */
export default function CitizenTrendsPage() {
  const { stations, error, refresh } = useStations(60000);
  const [selectedNodeId, setSelectedNodeId] = useState(null);

  const selected = useMemo(
    () => stations.find((s) => s.nodeId === selectedNodeId) || stations[0] || null,
    [stations, selectedNodeId]
  );

  const { data: readings, loading, error: historyError, selectedRange, setRange, refetch } = useHistoricalReadings({
    nodeId: selected?.nodeId
  });

  const chartRows = useMemo(
    () => readings.map((r) => ({
      time: r.timeLabel,
      timestamp: r.timestamp,
      pH: r.pH,
      turbidity: r.turbidity,
      tds: r.tds,
      temperature: r.temperature,
      source: r.source
    })),
    [readings]
  );

  const statsFor = (key) => {
    const vals = chartRows.map((r) => r[key]).filter((v) => typeof v === 'number' && Number.isFinite(v));
    if (!vals.length) return { min: '—', max: '—', avg: '—' };
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
    const fmt = (v) => (key === 'tds' ? Math.round(v) : Number(v.toFixed(2)));
    return { min: fmt(min), max: fmt(max), avg: fmt(avg) };
  };

  const handleDownloadCSV = () => {
    if (!chartRows.length) return;
    const header = 'Timestamp,Station_ID,pH,Turbidity_NTU,TDS_mgL,Temperature_C,Overall_Source\n';
    const rows = chartRows
      .map((r) => `"${r.timestamp || ''}","${selected?.nodeId || ''}","${r.pH ?? ''}","${r.turbidity ?? ''}","${r.tds ?? ''}","${r.temperature ?? ''}","${r.source || 'simulator'}"`)
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `water-quality-${selected?.nodeId || 'network'}-${selectedRange}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <CitizenLayout>
      <div className="space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-3 border-b border-[#BAE6FD]">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Water Quality Trends</h1>
            <p className="text-xs text-slate-500 font-medium mt-0.5">
              Four parameter charts with IS 10500:2012 safe bands and limit lines. 24h / 7d / 30d windows are averaged server-side.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={selected?.nodeId || ''}
              onChange={(e) => setSelectedNodeId(e.target.value)}
              className="px-3 py-2 text-xs font-semibold bg-white border border-[#BAE6FD] rounded-xl text-slate-800"
              aria-label="Select Monitoring Station"
            >
              {stations.map((s) => (
                <option key={s.nodeId} value={s.nodeId}>{s.name || s.nodeId}</option>
              ))}
            </select>
            <div className="inline-flex rounded-xl bg-white p-1 border border-[#BAE6FD]">
              {['24h', '7d', '30d'].map((range) => (
                <button
                  key={range}
                  onClick={() => setRange(range)}
                  className={`px-3 py-1 text-xs font-bold rounded-lg uppercase transition-all ${
                    selectedRange === range ? 'bg-[#0284C7] text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {range}
                </button>
              ))}
            </div>
            <SourceChip source={readings[readings.length - 1]?.source} />
            <Button
              variant="outline"
              size="sm"
              onClick={handleDownloadCSV}
              disabled={chartRows.length === 0}
              className="text-xs font-bold border-[#BAE6FD] flex items-center gap-1.5 disabled:opacity-50"
            >
              <DownloadIcon className="w-3.5 h-3.5 text-slate-600" />
              <span>Download CSV</span>
            </Button>
          </div>
        </div>

        {(error || historyError) && (
          <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center justify-between">
            <span>Couldn't load readings. Retry.</span>
            <button onClick={() => { refresh(); refetch(); }} className="font-bold underline">Retry</button>
          </div>
        )}

        {selected?.insight && <InsightCard insight={selected.insight} />}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {Object.entries(PARAMS).map(([key, cfg]) => {
            const stats = statsFor(key);
            const hasData = chartRows.some((r) => typeof r[key] === 'number');
            return (
              <div key={key} className="p-6 rounded-2xl bg-white border border-[#BAE6FD] shadow-card flex flex-col justify-between">
                <div className="pb-3 border-b border-slate-100">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-base font-bold text-slate-900">{cfg.label} trend</h3>
                      <p className="text-xs text-slate-500 mt-1">
                        Shaded band marks the Safe range; dashed lines mark the limits.
                      </p>
                    </div>
                    <span className="text-xs font-semibold px-2 py-0.5 rounded bg-slate-50 text-slate-600 border border-slate-200 shrink-0">
                      {cfg.unit || cfg.label}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 mt-3 p-2 rounded-xl bg-slate-50 text-center text-xs">
                    <div><span className="text-[10px] text-slate-400 block">Min</span><span className="font-mono font-bold text-slate-700">{stats.min}</span></div>
                    <div><span className="text-[10px] text-slate-400 block">Max</span><span className="font-mono font-bold text-slate-700">{stats.max}</span></div>
                    <div><span className="text-[10px] text-slate-400 block">Mean</span><span className="font-mono font-bold text-slate-700">{stats.avg}</span></div>
                  </div>
                </div>
                <div className="h-64 w-full pt-4">
                  {loading && !hasData ? (
                    <div className="h-full flex items-center justify-center text-xs text-slate-400">
                      Loading {cfg.label.toLowerCase()} telemetry…
                    </div>
                  ) : !hasData ? (
                    <ChartEmptyState parameterName={cfg.label.toLowerCase()} />
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={chartRows} margin={{ top: 15, right: 15, left: -10, bottom: 15 }}>
                        <defs>
                          <linearGradient id={`grad-${key}`} x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor={cfg.color} stopOpacity={0.2} />
                            <stop offset="95%" stopColor={cfg.color} stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                        <XAxis
                          dataKey="time"
                          stroke="#94a3b8"
                          fontSize={10}
                          tickLine={false}
                          interval="preserveStartEnd"
                          tick={{ fill: '#94a3b8' }}
                        />
                        <YAxis stroke="#94a3b8" fontSize={10} tickLine={false} domain={cfg.domain} width={42} />
                        <Tooltip formatter={(v) => [`${v}${cfg.unit ? ` ${cfg.unit}` : ''}`, cfg.label]} />
                        <ReferenceArea y1={cfg.band[0]} y2={cfg.band[1]} fill="#047857" fillOpacity={0.06} strokeOpacity={0} ifOverflow="extendDomain" />
                        {cfg.limits.map((limit) => (
                          <ReferenceLine
                            key={limit}
                            y={limit}
                            stroke="#B91C1C"
                            strokeDasharray="4 4"
                            label={{ value: `Limit ${limit}${cfg.unit ? ` ${cfg.unit}` : ''}`, fill: '#B91C1C', fontSize: 10, position: 'insideTopLeft' }}
                          />
                        ))}
                        <Area
                          type="monotone"
                          dataKey={key}
                          stroke={cfg.color}
                          strokeWidth={2.5}
                          fill={`url(#grad-${key})`}
                          dot={false}
                          activeDot={{ r: 4 }}
                          isAnimationActive={false}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </CitizenLayout>
  );
}
