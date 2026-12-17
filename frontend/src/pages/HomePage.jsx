import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine
} from 'recharts';
import { useAuth } from '../context/AuthContext';
import useStations from '../hooks/useStations';
import useInsights from '../hooks/useInsights';
import api from '../services/api';
import SourceChip from '../components/common/SourceChip';
import {
  DropletIcon,
  BellIcon,
  BarChartIcon,
  ShieldCheckIcon
} from '../components/common/Icons';
import {
  Stage1SensorVisual,
  Stage2WifiBlynkVisual,
  Stage3BackendVisual,
  Stage4WebAppVisual
} from '../components/home/ArchitectureVisuals';

const STATUS_TEXT = {
  Safe: 'text-emerald-700',
  Caution: 'text-amber-700',
  Unsafe: 'text-red-700'
};
const STATUS_BADGE = {
  Safe: 'bg-emerald-50 border-emerald-200 text-emerald-700',
  Caution: 'bg-amber-50 border-amber-200 text-amber-700',
  Unsafe: 'bg-rose-50 border-rose-200 text-rose-700'
};

export default function HomePage() {
  const { user, isAuthenticated } = useAuth();
  const { stations, error, loading, refresh } = useStations(60000);
  const insights = useInsights(60000);
  const [selectedNodeId, setSelectedNodeId] = useState(null);
  const [selectedParam, setSelectedParam] = useState('turbidity');

  const PARAM_CONFIGS = {
    turbidity: { label: 'Turbidity', unit: 'NTU', key: 'turbidity', color: '#0284C7', limitY: 5, limitLabel: '5 NTU limit' },
    pH: { label: 'pH', unit: '', key: 'pH', color: '#059669', limitY: null, limitLabel: '6.5–8.5' },
    tds: { label: 'TDS', unit: 'mg/L', key: 'tds', color: '#7C3AED', limitY: 500, limitLabel: '500 mg/L' },
    temperature: { label: 'Temp', unit: '°C', key: 'temperature', color: '#F59E0B', limitY: 40, limitLabel: '40 °C' }
  };
  const pCfg = PARAM_CONFIGS[selectedParam];

  const [contactForm, setContactForm] = useState({ name: '', email: '', subject: '', message: '' });
  const [contactLoading, setContactLoading] = useState(false);
  const [contactError, setContactError] = useState('');
  const [contactSuccessMsg, setContactSuccessMsg] = useState('');

  const selected = useMemo(
    () => stations.find((s) => s.nodeId === selectedNodeId) || stations[0] || null,
    [stations, selectedNodeId]
  );

  const chartData = useMemo(
    () => {
      const hist = selected?.history || [];
      // show at most 30 points so labels fit
      const step = Math.max(1, Math.ceil(hist.length / 30));
      return hist.filter((_, i) => i % step === 0 || i === hist.length - 1).map((r) => ({
        time: new Date(r.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        turbidity: typeof r.turbidity === 'number' ? r.turbidity : null,
        pH: typeof r.pH === 'number' ? r.pH : null,
        tds: typeof r.tds === 'number' ? Math.round(r.tds) : null,
        temperature: typeof r.temperature === 'number' ? r.temperature : null
      }));
    },
    [selected]
  );

  const dashboardPath = user?.role === 'Admin' ? '/admin' : '/citizen';

  const handleContactSubmit = async (e) => {
    e.preventDefault();
    setContactError('');
    if (!contactForm.name?.trim() || !contactForm.email?.trim() || !contactForm.message?.trim()) {
      setContactError('Please fill out all required fields.');
      return;
    }
    if (contactForm.message.trim().length < 10) {
      setContactError('Message must be at least 10 characters long.');
      return;
    }
    setContactLoading(true);
    try {
      const res = await api.contact.submit({
        name: contactForm.name.trim(),
        email: contactForm.email.trim(),
        subject: contactForm.subject?.trim() || 'General Water Quality Inquiry',
        message: contactForm.message.trim()
      });
      setContactSuccessMsg(res.message || 'Thank you for reaching out. Your inquiry has been recorded by the JalDrishti team.');
      setContactForm({ name: '', email: '', subject: '', message: '' });
    } catch (err) {
      setContactError(err.message || 'Failed to submit inquiry. Please check your network and try again.');
    } finally {
      setContactLoading(false);
    }
  };

  return (
    <div className="bg-[#F0FAFF] text-[#334155] font-sans">
      {/* 1. Hero */}
      <section id="hero" className="relative min-h-[calc(100vh-4rem)] flex items-center justify-center overflow-hidden scroll-mt-16 border-b border-[#BAE6FD]">
        <div
          className="absolute inset-0 bg-cover bg-center bg-no-repeat pointer-events-none"
          style={{ backgroundImage: `url('/images/hero-water.jpg')` }}
        />
        <div className="absolute inset-0 bg-gradient-to-r from-slate-950/75 via-slate-950/40 to-transparent pointer-events-none" />

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-24 w-full z-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-7 space-y-6 text-left">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-slate-900/60 border border-[#BAE6FD]/40 backdrop-blur-md text-white text-xs font-bold uppercase tracking-wider">
                <span className="w-2 h-2 rounded-full bg-[#38BDF8]" />
                <span>Water Quality Monitoring &amp; Early Warning</span>
              </div>
              <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold font-heading text-white tracking-tight leading-[1.12]">
                Cleaner Water, <br />
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#BAE6FD] via-[#E0F7FF] to-[#DDF8E8]">
                  Safer Tomorrow.
                </span>
              </h1>
              <p className="text-base sm:text-lg text-white/95 max-w-xl leading-relaxed">
                JalDrishti tracks pH, turbidity, total dissolved solids and temperature across Indore supply points,
                evaluates them against IS 10500:2012 reference limits, and raises clear advisories when a reading leaves the safe band.
              </p>
              <p className="text-sm text-white/80 max-w-xl">
                The current prototype uses a software simulator in place of physical sensors.
              </p>
              <div className="flex flex-wrap items-center gap-4 pt-2">
                <Link
                  to={isAuthenticated ? dashboardPath : '/citizen'}
                  className="px-6 py-3.5 rounded-xl font-bold text-sm text-white bg-[#0284C7] hover:bg-[#0369A1] shadow-lg transition-all"
                >
                  {isAuthenticated ? 'Open your dashboard' : 'Explore the dashboard'}
                </Link>
                <a
                  href="#how-it-works"
                  className="px-6 py-3.5 rounded-xl font-semibold text-sm text-white bg-white/20 hover:bg-white/30 border border-white/35 backdrop-blur-md transition-all"
                >
                  How it works ↓
                </a>
              </div>
            </div>

            {/* Live preview summary card */}
            <div className="lg:col-span-5 flex justify-center lg:justify-end">
              <div className="w-full max-w-sm rounded-2xl bg-white/95 backdrop-blur-md border border-[#BAE6FD] shadow-2xl p-6 space-y-3 text-[#334155]">
                <div className="flex items-center justify-between pb-3 border-b border-[#BAE6FD]">
                  <span className="text-xs uppercase tracking-wider font-bold text-[#475569]">Network overview</span>
                  <SourceChip source={selected?.latest?.source} />
                </div>
                {error ? (
                  <div className="text-xs text-rose-700">
                    Couldn't load readings. Retry.
                    <button onClick={refresh} className="ml-2 font-bold underline">Retry</button>
                  </div>
                ) : loading && stations.length === 0 ? (
                  <p className="text-xs text-slate-400">Loading readings…</p>
                ) : (
                  <ul className="space-y-2">
                    {stations.map((s) => {
                      const st = s.latest?.overallStatus || 'Safe';
                      return (
                        <li key={s.nodeId}>
                          <button
                            onClick={() => setSelectedNodeId(s.nodeId)}
                            className="w-full text-left flex items-center justify-between gap-3 p-2.5 rounded-xl border border-[#BAE6FD]/70 hover:border-[#38BDF8] bg-[#F0FAFF]"
                          >
                            <span className="text-xs font-semibold text-slate-800 truncate">{s.name || s.nodeId}</span>
                            <span className={`shrink-0 px-2 py-0.5 rounded-full text-[11px] font-bold border ${STATUS_BADGE[st]}`}>{st}</span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
                {selected?.insight?.summary && (
                  <p className="text-[11px] text-slate-500 border-t border-[#BAE6FD] pt-2">
                    {selected.insight.summary}
                  </p>
                )}
                {!selected?.insight && insights[selected?.nodeId]?.hypotheses?.length > 0 && (
                  <p className="text-[11px] text-slate-500 border-t border-[#BAE6FD] pt-2">
                    {insights[selected.nodeId].summary}
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Live preview: four station cards + one chart */}
      <section id="live-preview" className="py-14 bg-[#F0FAFF] border-b border-[#BAE6FD] scroll-mt-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-2xl font-bold font-heading text-[#1E293B]">Current network readings</h2>
              <p className="text-xs text-[#64748B] mt-1">
                Updated from the backend every minute. Statuses are computed server-side against IS 10500:2012 reference limits.
              </p>
            </div>
            <SourceChip source={selected?.latest?.source} />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {stations.map((s) => {
              const st = s.latest?.overallStatus || 'Safe';
              return (
                <button
                  key={s.nodeId}
                  onClick={() => setSelectedNodeId(s.nodeId)}
                  className={`text-left p-4 rounded-2xl bg-white border transition-colors ${
                    selected?.nodeId === s.nodeId ? 'border-sky-400 ring-1 ring-sky-100' : 'border-[#BAE6FD] hover:border-[#38BDF8]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900 leading-snug">{s.name || s.nodeId}</span>
                    <span className={`shrink-0 text-xs font-bold ${STATUS_TEXT[st]}`}>{st}</span>
                  </div>
                  <dl className="mt-3 grid grid-cols-2 gap-2 text-[11px] text-slate-600">
                    <div><dt className="text-slate-400">pH</dt><dd className="font-mono font-semibold text-slate-900">{typeof s.latest?.pH === 'number' ? s.latest.pH.toFixed(2) : '—'}</dd></div>
                    <div><dt className="text-slate-400">Turbidity</dt><dd className="font-mono font-semibold text-slate-900">{typeof s.latest?.turbidity === 'number' ? `${s.latest.turbidity.toFixed(2)} NTU` : '—'}</dd></div>
                    <div><dt className="text-slate-400">TDS</dt><dd className="font-mono font-semibold text-slate-900">{typeof s.latest?.tds === 'number' ? `${Math.round(s.latest.tds)} mg/L` : '—'}</dd></div>
                    <div><dt className="text-slate-400">Temp</dt><dd className="font-mono font-semibold text-slate-900">{typeof s.latest?.temperature === 'number' ? `${s.latest.temperature.toFixed(1)} °C` : '—'}</dd></div>
                  </dl>
                </button>
              );
            })}
          </div>

          <div className="p-6 rounded-2xl bg-white border border-[#BAE6FD]">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {pCfg.label} trend {selected ? `· ${selected.name || selected.nodeId}` : ''}
                </h3>
                <span className="text-[11px] text-slate-500">Last hour · dashed line marks the {pCfg.limitLabel}</span>
              </div>
              <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200 gap-0.5">
                {Object.entries(PARAM_CONFIGS).map(([id, cfg]) => (
                  <button
                    key={id}
                    onClick={() => setSelectedParam(id)}
                    className={`px-2.5 py-1 text-[11px] font-bold rounded-lg transition-colors ${selectedParam === id ? 'bg-white text-[#0284C7] shadow-xs' : 'text-slate-500 hover:text-slate-800'}`}
                  >
                    {cfg.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="h-56 pt-4">
              {chartData.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs text-slate-400">
                  {error ? "Couldn't load readings. Retry." : 'No readings recorded yet.'}
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData} margin={{ top: 8, right: 12, left: -10, bottom: 0 }}>
                    <defs>
                      <linearGradient id={`homeParamFill-${selectedParam}`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={pCfg.color} stopOpacity={0.25} />
                        <stop offset="95%" stopColor={pCfg.color} stopOpacity={0} />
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
                    <YAxis stroke="#94a3b8" fontSize={10} tickLine={false} domain={['auto', 'auto']} width={40} />
                    <Tooltip formatter={(v) => [`${v}${pCfg.unit ? ` ${pCfg.unit}` : ''}`, pCfg.label]} />
                    {pCfg.limitY !== null && (
                      <ReferenceLine y={pCfg.limitY} stroke="#B91C1C" strokeDasharray="4 4" />
                    )}
                    <Area
                      type="monotone"
                      dataKey={pCfg.key}
                      stroke={pCfg.color}
                      strokeWidth={2}
                      fill={`url(#homeParamFill-${selectedParam})`}
                      dot={false}
                      isAnimationActive={false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 3. How it works */}
      <section id="how-it-works" className="py-14 bg-white border-b border-[#BAE6FD] scroll-mt-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div>
            <h2 className="text-2xl font-bold font-heading text-[#1E293B]">How it works</h2>
            <p className="text-xs text-[#64748B] mt-1">
              The designed architecture pairs an inline multi-parameter probe with a cloud backend. The current prototype
              uses a software simulator in place of physical sensors, so every reading you see is generated by the backend's
              rule-based water model — not invented in the browser.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-start">
            <div className="p-4 rounded-2xl border border-[#BAE6FD] bg-[#F0FAFF] flex flex-col">
              <div className="w-full overflow-hidden rounded-xl">
                <Stage1SensorVisual className="w-full h-auto" />
              </div>
              <p className="text-xs text-[#64748B] mt-3 leading-relaxed">
                <strong className="text-[#334155]">1 ·</strong> Inline probe measures pH, turbidity, TDS and temperature.
              </p>
            </div>
            <div className="p-4 rounded-2xl border border-[#BAE6FD] bg-[#F0FAFF] flex flex-col">
              <div className="w-full overflow-hidden rounded-xl">
                <Stage2WifiBlynkVisual className="w-full h-auto" />
              </div>
              <p className="text-xs text-[#64748B] mt-3 leading-relaxed">
                <strong className="text-[#334155]">2 ·</strong> Readings travel over Wi-Fi to the ingestion API.
              </p>
            </div>
            <div className="p-4 rounded-2xl border border-[#BAE6FD] bg-[#F0FAFF] flex flex-col">
              <div className="w-full overflow-hidden rounded-xl">
                <Stage3BackendVisual className="w-full h-auto" />
              </div>
              <p className="text-xs text-[#64748B] mt-3 leading-relaxed">
                <strong className="text-[#334155]">3 ·</strong> The backend evaluates limits, raises alerts, and ranks probable causes.
              </p>
            </div>
            <div className="p-4 rounded-2xl border border-[#BAE6FD] bg-[#F0FAFF] flex flex-col">
              <div className="w-full overflow-hidden rounded-xl">
                <Stage4WebAppVisual className="w-full h-auto" />
              </div>
              <p className="text-xs text-[#64748B] mt-3 leading-relaxed">
                <strong className="text-[#334155]">4 ·</strong> Dashboards, maps and reports present the same server-computed values.
              </p>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="flex items-center gap-3 p-3.5 rounded-xl bg-white border border-[#BAE6FD]">
              <DropletIcon className="w-5 h-5 text-[#0284C7]" />
              <span className="text-xs sm:text-sm font-semibold">Four-parameter telemetry</span>
            </div>
            <div className="flex items-center gap-3 p-3.5 rounded-xl bg-white border border-[#BAE6FD]">
              <BellIcon className="w-5 h-5 text-amber-600" />
              <span className="text-xs sm:text-sm font-semibold">Debounced advisories</span>
            </div>
            <div className="flex items-center gap-3 p-3.5 rounded-xl bg-white border border-[#BAE6FD]">
              <BarChartIcon className="w-5 h-5 text-[#0284C7]" />
              <span className="text-xs sm:text-sm font-semibold">Historical trends</span>
            </div>
            <div className="flex items-center gap-3 p-3.5 rounded-xl bg-white border border-[#BAE6FD]">
              <ShieldCheckIcon className="w-5 h-5 text-emerald-600" />
              <span className="text-xs sm:text-sm font-semibold">Plain-language statuses</span>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Contact */}
      <section id="contact" className="py-14 bg-[#F0FAFF] scroll-mt-16">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
          <div>
            <h2 className="text-2xl font-bold font-heading text-[#1E293B]">Contact the team</h2>
            <p className="text-xs text-[#64748B] mt-1">
              Questions about the prototype, the simulator, or the probable-cause engine? Send us a note.
            </p>
          </div>
          {contactSuccessMsg ? (
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">
              {contactSuccessMsg}
            </div>
          ) : (
            <form onSubmit={handleContactSubmit} className="space-y-4 bg-white border border-[#BAE6FD] rounded-2xl p-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <input
                  type="text"
                  value={contactForm.name}
                  onChange={(e) => setContactForm({ ...contactForm, name: e.target.value })}
                  placeholder="Your name"
                  className="px-3 py-2.5 text-xs rounded-xl border border-slate-200"
                  required
                />
                <input
                  type="email"
                  value={contactForm.email}
                  onChange={(e) => setContactForm({ ...contactForm, email: e.target.value })}
                  placeholder="Your email"
                  className="px-3 py-2.5 text-xs rounded-xl border border-slate-200"
                  required
                />
              </div>
              <input
                type="text"
                value={contactForm.subject}
                onChange={(e) => setContactForm({ ...contactForm, subject: e.target.value })}
                placeholder="Subject (optional)"
                className="w-full px-3 py-2.5 text-xs rounded-xl border border-slate-200"
              />
              <textarea
                value={contactForm.message}
                onChange={(e) => setContactForm({ ...contactForm, message: e.target.value })}
                placeholder="Your message (at least 10 characters)"
                rows={4}
                className="w-full px-3 py-2.5 text-xs rounded-xl border border-slate-200"
                required
              />
              {contactError && <p className="text-xs text-rose-700">{contactError}</p>}
              <button
                type="submit"
                disabled={contactLoading}
                className="px-5 py-2.5 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-bold disabled:opacity-50"
              >
                {contactLoading ? 'Sending…' : 'Send inquiry'}
              </button>
            </form>
          )}
          <p className="text-[11px] text-[#64748B]">
            JalDrishti is a screening and awareness prototype. It does not certify water potability; confirm any advisory with a laboratory test.
          </p>
        </div>
      </section>
    </div>
  );
}
