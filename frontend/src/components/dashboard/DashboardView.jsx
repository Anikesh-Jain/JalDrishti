import React, { useEffect, useMemo, useRef, useState } from 'react';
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
import useStations from '../../hooks/useStations';
import useHistoricalReadings from '../../hooks/useHistoricalReadings';
import useInsights from '../../hooks/useInsights';
import { useAlertContext } from '../../context/AlertContext';
import { useAuth } from '../../context/AuthContext';
import SourceChip from '../common/SourceChip';
import InsightCard from '../insight/InsightCard';
import ProbableCause from '../insight/ProbableCause';
import api from '../../services/api';

const STATUS_TEXT = {
  Safe: 'text-emerald-700',
  Caution: 'text-amber-700',
  Unsafe: 'text-red-700',
  Offline: 'text-slate-500'
};
const STATUS_DOT = {
  Safe: 'bg-emerald-600',
  Caution: 'bg-amber-600',
  Unsafe: 'bg-red-600',
  Offline: 'bg-slate-400'
};

const PARAMS = {
  pH: { key: 'pH', label: 'pH', unit: '', limit: { min: 6.5, max: 8.5 }, band: [6.5, 8.5], domain: [5.5, 9.5] },
  turbidity: { key: 'turbidity', label: 'Turbidity', unit: 'NTU', limit: { max: 5 }, band: [0, 1], domain: [0, 'auto'] },
  tds: { key: 'tds', label: 'TDS', unit: 'mg/L', limit: { max: 2000 }, band: [0, 500], domain: [0, 'auto'] },
  temperature: { key: 'temperature', label: 'Temperature', unit: '°C', limit: { min: 10, max: 40 }, band: [10, 40], domain: [5, 45] }
};

const READINGS_LAYOUT = [
  { param: 'pH', label: 'pH', unit: '', limitText: '6.5 – 8.5' },
  { param: 'turbidity', label: 'Turbidity', unit: 'NTU', limitText: '≤ 1 desirable · ≤ 5 limit' },
  { param: 'tds', label: 'TDS', unit: 'mg/L', limitText: '≤ 500 desirable · ≤ 2000 limit' },
  { param: 'temperature', label: 'Temperature', unit: '°C', limitText: '10 – 40' }
];

function Sparkline({ values = [] }) {
  if (values.length < 2) return <div className="h-6" />;
  const w = 120;
  const h = 24;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * w},${h - ((v - min) / span) * (h - 4) - 2}`);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-6" aria-hidden="true">
      <polyline points={pts.join(' ')} fill="none" stroke="#0284C7" strokeWidth="1.5" />
    </svg>
  );
}

// Fix 1: Thin out X-axis ticks so AM/PM labels don't pile up
// (kept for reference — we now use interval="preserveStartEnd" on XAxis)

function stationStatus(station) {
  if (!station) return 'Offline';
  if (station.status === 'Offline') return 'Offline';
  return station.latest?.overallStatus || 'Safe';
}

function relativeTime(date) {
  if (!date) return null;
  const ms = Date.now() - new Date(date).getTime();
  if (isNaN(ms)) return null;
  const s = Math.max(0, Math.floor(ms / 1000));
  if (s < 60) return `${s} s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} min ago`;
  return `${Math.floor(m / 60)} h ago`;
}

function useUpdatedAgo(timestamp) {
  const [ago, setAgo] = useState(() => relativeTime(timestamp));
  useEffect(() => {
    setAgo(relativeTime(timestamp));
    const id = setInterval(() => setAgo(relativeTime(timestamp)), 10000);
    return () => clearInterval(id);
  }, [timestamp]);
  return ago;
}

function ReadingTile({ label, unit, value, limitText, status, flash }) {
  return (
    <div className={`p-4 rounded-xl border bg-white transition-colors duration-500 ${flash ? 'border-sky-300 bg-sky-50' : 'border-slate-200'}`}>
      <span className="text-xs font-semibold text-slate-500">{label}</span>
      <div className="flex items-baseline gap-1 whitespace-nowrap">
        <span className="text-2xl font-semibold font-mono text-slate-900">
          {typeof value === 'number' ? value : '—'}
        </span>
        <span className="text-xs text-slate-500">{unit}</span>
        <span className={`ml-auto text-xs font-bold ${STATUS_TEXT[status] || STATUS_TEXT.Safe}`}>{status || 'Safe'}</span>
      </div>
      <p className="mt-1 text-[11px] text-slate-400">{limitText}</p>
    </div>
  );
}

export default function DashboardView({ isAdmin = false }) {
  const { stations, error, loading, refresh } = useStations();
  const { activeAlerts } = useAlertContext();
  const { user } = useAuth();
  const insightsFromApi = useInsights(60000);

  const [selectedNodeId, setSelectedNodeId] = useState(null);
  const [param, setParam] = useState('turbidity');
  const [chartRange, setChartRange] = useState('24h');
  const [eventMsg, setEventMsg] = useState('');
  const [triggering, setTriggering] = useState(false);
  const [flashKeys, setFlashKeys] = useState({});

  const selected = useMemo(
    () => stations.find((s) => s.nodeId === selectedNodeId) || stations[0] || null,
    [stations, selectedNodeId]
  );

  const { data: trendData, loading: trendLoading, error: trendError, refetch: refetchTrend, setSelectedRange: setTrendRange } = useHistoricalReadings({
    nodeId: selected?.nodeId,
    initialRange: chartRange
  });

  // Keep the hook's range in sync when user picks a different range button
  useEffect(() => {
    if (setTrendRange) setTrendRange(chartRange);
  }, [chartRange, setTrendRange]);

  const updatedAgo = useUpdatedAgo(selected?.latest?.timestamp);

  // Fleet-level status: worst station status wins
  const fleetStatus = useMemo(() => {
    const order = { Unsafe: 3, Caution: 2, Safe: 1, Offline: 0 };
    return stations.reduce((worst, s) => {
      const st = stationStatus(s);
      return order[st] > order[worst] ? st : worst;
    }, 'Safe');
  }, [stations]);

  // 600 ms highlight when a displayed value changes
  const latestRef = useRef(null);
  useEffect(() => {
    if (!selected?.latest) return;
    const prev = latestRef.current;
    latestRef.current = selected.latest;
    if (!prev) return;
    const changed = ['pH', 'turbidity', 'tds', 'temperature'].some(
      (k) => prev[k] !== selected.latest[k]
    );
    if (changed) {
      setFlashKeys({ at: Date.now() });
      const id = setTimeout(() => setFlashKeys({}), 600);
      return () => clearTimeout(id);
    }
  }, [selected?.latest]);

  const insightByNode = useMemo(() => {
    // Prefer the richer insight embedded in the public overview; fall back to the dedicated hook
    const map = {};
    stations.forEach((s) => { map[s.nodeId] = s.insight || insightsFromApi[s.nodeId] || null; });
    // Also include any node covered only by the hook
    Object.entries(insightsFromApi).forEach(([id, ins]) => { if (!map[id]) map[id] = ins; });
    return map;
  }, [stations, insightsFromApi]);

  const alertsForView = useMemo(() => activeAlerts.slice(0, 6), [activeAlerts]);

  const paramConfig = PARAMS[param];
  const chartValues = useMemo(
    () => trendData.map((d) => ({ time: d.timeLabel, v: d[paramConfig.key] })).filter((d) => typeof d.v === 'number'),
    [trendData, paramConfig.key]
  );

  const triggerEvent = async (type) => {
    if (!selected?.nodeId) return;
    setTriggering(true);
    setEventMsg('');
    try {
      await api.simulator.event(selected.nodeId, type);
      setEventMsg(`${type === 'rain' ? 'Rain' : 'Discharge'} event queued for ${selected.nodeId}. It takes effect over the next readings.`);
      setTimeout(refresh, 5000);
      setTimeout(refetchTrend, 5000);
    } catch (err) {
      setEventMsg(err?.message || 'Could not trigger the event.');
    } finally {
      setTriggering(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. Status line */}
      <div className="flex flex-wrap items-center gap-3 pb-3 border-b border-slate-200">
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
          {isAdmin ? 'Admin Dashboard' : 'Citizen Dashboard'}
        </h1>
        <span className={`inline-flex items-center gap-2 text-sm font-bold ${STATUS_TEXT[fleetStatus]}`}>
          <span className={`w-2.5 h-2.5 rounded-full ${STATUS_DOT[fleetStatus]}`} aria-hidden="true" />
          {fleetStatus}
        </span>
        <span className="text-xs text-slate-500">
          {updatedAgo ? `Updated ${updatedAgo}` : loading ? 'Loading readings…' : 'No readings yet'}
        </span>
        <SourceChip source={selected?.latest?.source} />
        <button
          onClick={() => { refresh(); refetchTrend(); }}
          className="ml-auto px-3 py-1.5 text-xs font-semibold rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
        >
          ↻ Refresh
        </button>
        {user && <span className="text-xs text-slate-400">{user.name}</span>}
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex items-center justify-between">
          <span>Couldn't load readings. Retry.</span>
          <button onClick={refresh} className="font-bold underline">Retry</button>
        </div>
      )}

      {/* 2. Station cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {loading && stations.length === 0
          ? <p className="text-xs text-slate-400">Loading stations…</p>
          : stations.map((s) => {
            const st = stationStatus(s);
            const probeFault = s.insight && s.insight.dataQuality && s.insight.dataQuality.ok === false;
            const active = selected?.nodeId === s.nodeId;
            return (
              <button
                key={s.nodeId}
                onClick={() => setSelectedNodeId(s.nodeId)}
                className={`text-left p-4 rounded-xl border bg-white hover:border-sky-300 transition-colors ${active ? 'border-sky-400 ring-1 ring-sky-100' : 'border-slate-200'}`}
              >
                {/* Show only name + status — no sparkline label text */}
                <div className="flex items-start justify-between gap-2 min-w-0">
                  <span className="text-xs font-bold text-slate-900 leading-snug line-clamp-2 min-w-0 flex-1">{s.name || s.nodeId}</span>
                  <span className={`inline-flex items-center gap-1 text-xs font-bold shrink-0 ${STATUS_TEXT[st]}`}>
                    <span className={`w-2 h-2 rounded-full ${STATUS_DOT[st]}`} aria-hidden="true" />
                    <span className="whitespace-nowrap">{st}</span>
                  </span>
                </div>
                <p className="text-[10px] text-slate-400 mt-1 truncate">{s.location?.address || ''}</p>
                {probeFault && (
                  <p className="mt-2 px-2 py-1 rounded-lg bg-amber-50 border border-amber-200 text-[10px] text-amber-800 font-semibold">
                    ⚠ Check sensor
                  </p>
                )}
                <div className="mt-2">
                  <Sparkline values={(s.history || []).map((r) => r.turbidity)} />
                </div>
              </button>
            );
          })}
      </div>

      {/* 3. Readings for selected station */}
      {selected && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {READINGS_LAYOUT.map(({ param: p, label, unit, limitText }) => {
            const value = typeof selected.latest?.[p] === 'number' ? selected.latest[p] : null;
            const status = selected.parameters?.[p]?.status || 'Safe';
            return (
              <ReadingTile
                key={p}
                label={label}
                unit={unit}
                value={p === 'tds' && value !== null ? Math.round(value) : value !== null && p !== 'tds' ? Number(value.toFixed(p === 'temperature' ? 1 : 2)) : null}
                limitText={limitText}
                status={status}
                flash={Boolean(flashKeys.at)}
              />
            );
          })}
        </div>
      )}

      {/* Water insight for the selected station */}
      {selected && <InsightCard insight={selected.insight} />}

      {/* 4. One chart, one parameter at a time */}
      <div className="p-5 rounded-2xl bg-white border border-slate-200">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              {paramConfig.label} trend {selected ? `· ${selected.name || selected.nodeId}` : ''}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Shaded band marks the Safe range; the dashed line is the limit.
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {/* Time range selector */}
            <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200">
              {['24h', '7d', '30d'].map((r) => (
                <button
                  key={r}
                  onClick={() => setChartRange(r)}
                  className={`px-2.5 py-1 text-xs font-bold rounded-lg transition-colors ${chartRange === r ? 'bg-slate-700 text-white' : 'text-slate-500 hover:text-slate-800'}`}
                >
                  {r.toUpperCase()}
                </button>
              ))}
            </div>
            {/* Parameter selector */}
            <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200">
              {Object.entries(PARAMS).map(([id, cfg]) => (
                <button
                  key={id}
                  onClick={() => setParam(id)}
                  className={`px-3 py-1 text-xs font-bold rounded-lg transition-colors ${param === id ? 'bg-[#0284C7] text-white' : 'text-slate-600 hover:text-slate-900'}`}
                >
                  {cfg.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="h-72 sm:h-80 w-full pt-4">
          {trendLoading && chartValues.length === 0 ? (
            <div className="h-full flex items-center justify-center text-xs text-slate-400">Loading telemetry…</div>
          ) : trendError ? (
            <div className="h-full flex flex-col items-center justify-center text-xs text-rose-700 gap-2">
              Couldn't load readings. Retry.
              <button onClick={refetchTrend} className="font-bold underline">Retry</button>
            </div>
          ) : chartValues.length === 0 ? (
            <div className="h-full flex items-center justify-center text-xs text-slate-400">
              No readings recorded for this station and range yet.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartValues} margin={{ top: 12, right: 15, left: -10, bottom: 5 }}>
                <defs>
                  <linearGradient id="dashParamFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0284C7" stopOpacity={0.25} />
                    <stop offset="95%" stopColor="#0284C7" stopOpacity={0} />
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
                <YAxis stroke="#94a3b8" fontSize={11} tickLine={false} domain={paramConfig.domain} width={42} />
                <Tooltip formatter={(v) => [`${v}${paramConfig.unit ? ` ${paramConfig.unit}` : ''}`, paramConfig.label]} />
                {/* Safe band */}
                <ReferenceArea
                  y1={paramConfig.band[0]}
                  y2={paramConfig.band[1]}
                  fill="#047857"
                  fillOpacity={0.06}
                  strokeOpacity={0}
                  ifOverflow="extendDomain"
                />
                {/* Rain / discharge event shading over the affected part of the chart */}
                {(selected?.events || []).map((e, i) => {
                  const startMs = new Date(e.start).getTime();
                  if (isNaN(startMs)) return null;
                  const pts = trendData.filter((d) => new Date(d.timestamp).getTime() >= startMs);
                  if (!pts.length) return null;
                  const x1 = pts[0].timeLabel;
                  const x2 = pts[pts.length - 1].timeLabel;
                  if (!x1 || !x2 || x1 === x2) return null;
                  return (
                    <ReferenceArea
                      key={`evt-${i}`}
                      x1={x1}
                      x2={x2}
                      fill={e.type === 'rain' ? '#0284C7' : '#B91C1C'}
                      fillOpacity={0.06}
                      strokeOpacity={0}
                      ifOverflow="extendDomain"
                    />
                  );
                })}
                {paramConfig.limit.max !== undefined && (
                  <ReferenceLine
                    y={paramConfig.limit.max}
                    stroke="#B91C1C"
                    strokeDasharray="4 4"
                    label={{ value: `Limit ${paramConfig.limit.max}${paramConfig.unit ? ` ${paramConfig.unit}` : ''}`, fill: '#B91C1C', fontSize: 10, position: 'insideTopLeft' }}
                  />
                )}
                {paramConfig.limit.min !== undefined && (
                  <ReferenceLine
                    y={paramConfig.limit.min}
                    stroke="#B91C1C"
                    strokeDasharray="4 4"
                    label={{ value: `Limit ${paramConfig.limit.min}${paramConfig.unit ? ` ${paramConfig.unit}` : ''}`, fill: '#B91C1C', fontSize: 10, position: 'insideBottomLeft' }}
                  />
                )}
                <Area
                  type="monotone"
                  dataKey="v"
                  stroke="#0284C7"
                  strokeWidth={2.5}
                  fill="url(#dashParamFill)"
                  dot={false}
                  activeDot={{ r: 4 }}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* Admin-only demo event trigger */}
      {isAdmin && (
        <div className="p-4 rounded-xl bg-white border border-slate-200 flex flex-wrap items-center gap-3">
          <span className="text-xs font-bold text-slate-700">Trigger event (demo)</span>
          <select
            id="dash-event-node"
            className="px-2 py-1 text-xs border border-slate-200 rounded-lg bg-white"
            value={selected?.nodeId || ''}
            onChange={(e) => setSelectedNodeId(e.target.value)}
            aria-label="Event station"
          >
            {stations.map((s) => (
              <option key={s.nodeId} value={s.nodeId}>{s.name || s.nodeId}</option>
            ))}
          </select>
          <button
            onClick={() => triggerEvent('rain')}
            disabled={triggering || !selected}
            className="px-3 py-1.5 text-xs font-semibold rounded-xl bg-sky-600 text-white hover:bg-sky-700 disabled:opacity-50"
          >
            Rain event
          </button>
          <button
            onClick={() => triggerEvent('discharge')}
            disabled={triggering || !selected}
            className="px-3 py-1.5 text-xs font-semibold rounded-xl bg-red-700 text-white hover:bg-red-800 disabled:opacity-50"
          >
            Discharge event
          </button>
          {eventMsg && <span className="text-[11px] text-slate-500">{eventMsg}</span>}
        </div>
      )}

      {/* 5. Active alerts */}
      <div className="p-5 rounded-2xl bg-white border border-slate-200">
        <h3 className="text-base font-bold text-slate-900">Active alerts</h3>
        {alertsForView.length === 0 ? (
          <p className="mt-2 text-xs text-slate-400">No active alerts</p>
        ) : (
          <ul className="mt-3 space-y-3">
            {alertsForView.map((a) => (
              <li key={a._id || a.id} className="p-3 rounded-xl border border-slate-100">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-bold text-red-700">
                    {String(a.parameter || '').toUpperCase()} {a.direction === 'LOW' ? 'below' : 'above'} limit
                  </span>
                  <span className="text-slate-500">·</span>
                  <span className="text-slate-700">{a.nodeId}</span>
                  <span className="text-slate-400">·</span>
                  <span className="font-mono text-slate-900">
                    {typeof a.value === 'number' ? a.value : '—'}
                    {a.direction === 'LOW' ? ` (limit ≥ ${a.thresholdMin ?? '—'})` : ` (limit ≤ ${a.thresholdMax ?? a.thresholdLimit ?? '—'})`}
                  </span>
                  <span className="ml-auto text-slate-400">{relativeTime(a.lastBreachedAt || a.timestamp)}</span>
                </div>
                <ProbableCause insight={insightByNode[a.nodeId]} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
