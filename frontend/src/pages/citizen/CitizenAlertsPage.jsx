import React, { useMemo, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useAlertContext } from '../../context/AlertContext';
import CitizenLayout from '../../layouts/CitizenLayout';
import Button from '../../components/common/Button';
import LoadingState from '../../components/feedback/LoadingState';
import SourceChip from '../../components/common/SourceChip';
import ProbableCause from '../../components/insight/ProbableCause';
import useStations from '../../hooks/useStations';
import useInsights from '../../hooks/useInsights';
import { AlertTriangleIcon, CheckCircleIcon } from '../../components/common/Icons';

function formatRelativeTime(date) {
  if (!date) return 'Just now';
  const diff = Math.floor((Date.now() - new Date(date).getTime()) / 1000);
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)} minutes ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} hours ago`;
  return `${Math.floor(diff / 86400)} days ago`;
}

/**
 * Alerts feed: server-authoritative alert records with per-station probable-cause lines.
 */
export default function CitizenAlertsPage() {
  const { user } = useAuth();
  const { alerts, loading, error, readAlertIds, markAllAlertsAsRead, acknowledgeAlert, refreshAlerts } = useAlertContext();
  const { stations } = useStations(60000);
  const insights = useInsights(60000);
  const isAdmin = user?.role === 'Admin';

  const [activeTab, setActiveTab] = useState('All');
  const [ackingId, setAckingId] = useState(null);

  const insightByNode = useMemo(() => {
    const map = {};
    stations.forEach((s) => { map[s.nodeId] = s.insight || insights[s.nodeId] || null; });
    Object.entries(insights).forEach(([id, ins]) => { if (!map[id]) map[id] = ins; });
    return map;
  }, [stations, insights]);

  const allFormattedAlerts = (alerts || []).map((a) => ({
    id: a._id || a.id,
    nodeId: a.nodeId,
    parameter: a.parameter,
    value: a.value,
    direction: a.direction,
    thresholdMin: a.thresholdMin,
    thresholdMax: a.thresholdMax,
    thresholdLimit: a.thresholdLimit,
    severity: a.severity || 'High',
    status: a.status || 'Active',
    time: formatRelativeTime(a.lastBreachedAt || a.timestamp),
    isRead: (a._id && readAlertIds.has(a._id)) || (a.id && readAlertIds.has(a.id)) || a.status === 'Acknowledged'
  }));

  const filteredAlerts = allFormattedAlerts.filter((a) => {
    if (activeTab === 'All') return true;
    if (activeTab === 'Unread') return !a.isRead;
    if (activeTab === 'Active') return a.status === 'Active';
    if (activeTab === 'Resolved') return a.status === 'Resolved';
    return true;
  });

  const counts = {
    All: allFormattedAlerts.length,
    Unread: allFormattedAlerts.filter((a) => !a.isRead).length,
    Active: allFormattedAlerts.filter((a) => a.status === 'Active').length,
    Resolved: allFormattedAlerts.filter((a) => a.status === 'Resolved').length
  };

  const handleAcknowledge = async (alertId) => {
    try {
      setAckingId(alertId);
      await acknowledgeAlert(alertId);
    } catch {
      // surfaced by context error state
    } finally {
      setAckingId(null);
    }
  };

  return (
    <CitizenLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Alerts</h1>
            <SourceChip source={stations[0]?.latest?.source} />
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={markAllAlertsAsRead}
            className="text-xs font-bold border-slate-200 self-start sm:self-auto inline-flex items-center gap-1.5"
          >
            <CheckCircleIcon className="w-3.5 h-3.5" />
            <span>Mark All Read</span>
          </Button>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center justify-between">
            <span>Couldn't load alerts. Retry.</span>
            <button onClick={refreshAlerts} className="font-bold underline">Retry</button>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
          {['All', 'Unread', 'Active', 'Resolved'].map((label) => (
            <button
              key={label}
              onClick={() => setActiveTab(label)}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                activeTab === label
                  ? 'bg-[#0284C7] text-white shadow-sm'
                  : 'bg-white text-slate-600 hover:bg-slate-50 border border-slate-200'
              }`}
            >
              <span>{label}</span>
              <span className={`ml-1.5 text-[11px] ${activeTab === label ? 'text-white' : 'text-slate-400'}`}>
                ({counts[label] || 0})
              </span>
            </button>
          ))}
        </div>

        {loading ? (
          <div className="py-20 flex justify-center">
            <LoadingState message="Fetching active alerts and incident history..." />
          </div>
        ) : (
          <div className="space-y-3">
            {filteredAlerts.length > 0 ? (
              filteredAlerts.map((item) => (
                <div
                  key={item.id}
                  className={`p-4 sm:p-5 rounded-2xl bg-white border shadow-card flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                    !item.isRead ? 'border-cyan-300/80 ring-1 ring-cyan-100' : 'border-slate-200/80'
                  }`}
                >
                  <div className="flex items-start gap-4">
                    <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0 mt-0.5">
                      <AlertTriangleIcon className="w-5 h-5 text-rose-600" />
                    </div>
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-bold text-slate-900">
                          {String(item.parameter || 'Water').toUpperCase()} {item.direction === 'LOW' ? 'below' : 'above'} limit
                        </h3>
                        <span className="text-xs text-slate-400">•</span>
                        <span className="text-xs font-semibold text-slate-600">{item.nodeId}</span>
                      </div>
                      <p className="text-xs text-slate-600">
                        Measured <span className="font-mono font-semibold">{item.value}</span> against limit{' '}
                        <span className="font-mono">
                          {item.direction === 'LOW' ? item.thresholdMin ?? item.thresholdLimit : item.thresholdMax ?? item.thresholdLimit}
                        </span>.
                      </p>
                      <ProbableCause insight={insightByNode[item.nodeId]} />
                      <div className="flex items-center gap-3 pt-1 text-[11px] text-slate-400">
                        <span>{item.time}</span>
                        {!item.isRead && (
                          <span className="px-1.5 py-0.5 rounded bg-cyan-100 text-cyan-800 font-semibold text-[10px]">
                            New
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 self-end sm:self-center shrink-0">
                    {isAdmin && item.status === 'Active' && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleAcknowledge(item.id)}
                        loading={ackingId === item.id}
                        className="text-xs border-amber-300 text-amber-800 hover:bg-amber-50"
                      >
                        Acknowledge
                      </Button>
                    )}
                    <span className="px-3 py-1 rounded-full text-xs font-bold border bg-slate-50 text-slate-700 border-slate-200">
                      {item.status}
                    </span>
                  </div>
                </div>
              ))
            ) : (
              <div className="p-12 text-center bg-white rounded-2xl border border-slate-200 text-xs text-slate-400">
                No alerts found in the "{activeTab}" category.
              </div>
            )}
          </div>
        )}
      </div>
    </CitizenLayout>
  );
}
