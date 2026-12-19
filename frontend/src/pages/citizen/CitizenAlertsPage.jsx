import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useAlertContext } from '../../context/AlertContext';
import CitizenLayout from '../../layouts/CitizenLayout';
import Button from '../../components/common/Button';
import Badge from '../../components/common/Badge';
import DemoBadge from '../../components/common/DemoBadge';
import LoadingState from '../../components/feedback/LoadingState';
import api from '../../services/api';
import { DEMO_STATIONS } from '../../utils/demoData';
import { AlertTriangleIcon, CheckCircleIcon } from '../../components/common/Icons';

/**
 * JalDrishti Alerts & Early Warning Feed
 *
 * Implements:
 * - Severity filter tabs (All, Unread, Critical, Warning, Info)
 * - Station, Parameter (pH, turbidity, TDS, temperature), and Lifecycle filters
 * - Clear Simulated source attribution & honest error reporting on acknowledge
 */
export default function CitizenAlertsPage() {
  const { user } = useAuth();
  const {
    alerts,
    loading,
    readAlertIds,
    markAllAlertsAsRead,
    acknowledgeAlert,
    refreshAlerts,
    isDemo,
    backendDemoMode
  } = useAlertContext();
  const isAdmin = user?.role === 'Admin';

  const [activeTab, setActiveTab] = useState('All');
  const [selectedStation, setSelectedStation] = useState('ALL');
  const [selectedParameter, setSelectedParameter] = useState('ALL');
  const [selectedStatus, setSelectedStatus] = useState('ALL');
  const [stations, setStations] = useState(DEMO_STATIONS);
  const [ackingId, setAckingId] = useState(null);
  const [ackError, setAckError] = useState(null);
  const [ackSuccess, setAckSuccess] = useState(null);

  useEffect(() => {
    let mounted = true;
    api.sensor.getNodes()
      .then((res) => {
        if (mounted && Array.isArray(res?.data) && res.data.length > 0) {
          setStations(res.data);
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  // Format alerts from database or preview fallback
  const allFormattedAlerts = useMemo(() => {
    return (alerts || []).map((a) => {
      let severity = a.severity;
      if (severity === 'High') severity = 'Critical';
      if (!severity) {
        severity = a.status === 'Active'
          ? (a.thresholdLimit && a.value > a.thresholdLimit * 1.3 ? 'Critical' : 'Warning')
          : 'Info';
      }
      if (a.parameter === 'turbidity' && a.value > 6.0) severity = 'Critical';
      if (a.status === 'Resolved') severity = 'Info';

      const stationMatch = stations.find((s) => s.nodeId === a.nodeId);

      return {
        id: a._id || a.id,
        title: a.title || `${(a.parameter || 'Water').toUpperCase()} Threshold Alert`,
        parameter: (a.parameter || '').toLowerCase(),
        station: a.station || stationMatch?.name || a.nodeId || 'Indore Station',
        nodeId: a.nodeId || '',
        message: a.message || `Parameter ${a.parameter} measured ${a.value} (Limit: ${a.thresholdLimit})`,
        time: a.time || formatRelativeTime(a.timestamp),
        severity,
        status: a.status || 'Active',
        isRead: (a._id && readAlertIds.has(a._id)) || (a.id && readAlertIds.has(a.id)) || a.status === 'Acknowledged',
        isDemo: Boolean(a.isDemo || isDemo)
      };
    });
  }, [alerts, readAlertIds, isDemo, stations]);

  function formatRelativeTime(date) {
    if (!date) return 'Just now';
    const diff = Math.floor((Date.now() - new Date(date).getTime()) / 1000);
    if (diff < 60) return `${diff}s ago`;
    if (diff < 3600) return `${Math.floor(diff / 60)} minutes ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)} hours ago`;
    return `${Math.floor(diff / 86400)} days ago`;
  }

  const handleMarkAllRead = () => {
    markAllAlertsAsRead();
  };

  const handleAcknowledge = async (alertId) => {
    setAckError(null);
    setAckSuccess(null);
    try {
      setAckingId(alertId);
      await acknowledgeAlert(alertId);
      setAckSuccess('Alert status updated to Acknowledged.');
    } catch (err) {
      setAckError(err?.message || 'Unable to acknowledge alert on the server. Please verify Admin permissions and retry.');
    } finally {
      setAckingId(null);
    }
  };

  // Apply secondary scope filters first so tab counts match selected station/parameter/status
  const scopedAlerts = useMemo(() => {
    return allFormattedAlerts.filter((a) => {
      if (selectedStation !== 'ALL' && a.nodeId !== selectedStation) return false;
      if (selectedParameter !== 'ALL' && a.parameter !== selectedParameter) return false;
      if (selectedStatus !== 'ALL' && a.status !== selectedStatus) return false;
      return true;
    });
  }, [allFormattedAlerts, selectedStation, selectedParameter, selectedStatus]);

  // Filter alerts by active severity tab
  const filteredAlerts = useMemo(() => {
    return scopedAlerts.filter((a) => {
      if (activeTab === 'All') return true;
      if (activeTab === 'Unread') return !a.isRead;
      if (activeTab === 'Critical') return a.severity === 'Critical';
      if (activeTab === 'Warning') return a.severity === 'Warning';
      if (activeTab === 'Info') return a.severity === 'Info';
      return true;
    });
  }, [scopedAlerts, activeTab]);

  // Tab counts scoped to active filters
  const counts = {
    All: scopedAlerts.length,
    Unread: scopedAlerts.filter((a) => !a.isRead).length,
    Critical: scopedAlerts.filter((a) => a.severity === 'Critical').length,
    Warning: scopedAlerts.filter((a) => a.severity === 'Warning').length,
    Info: scopedAlerts.filter((a) => a.severity === 'Info').length
  };

  return (
    <CitizenLayout>
      <div className="space-y-6">
        <DemoBadge
          variant="banner"
          message={
            isDemo
              ? 'Simulated Alert Preview: Backend alert feed unreachable — showing sample threshold breach history across the 4 stations.'
              : backendDemoMode
              ? 'Live Software-Simulated Alert Engine (Isolated Demo Showcase): Active breach alerts reflect configured threshold crossings at NODE-03-KHAN-RIVER-DIV across pH, turbidity, TDS, and temperature without altering production alerts.'
              : 'Live Software-Simulated Alert Engine: Breach alerts reflect real backend threshold evaluations across pH, turbidity, TDS, and temperature. Outbound carrier SMS is disabled unless an external provider (Twilio) is configured.'
          }
        />

        {/* Header matching reference UI */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Alerts &amp; Threshold Breaches</h1>
              <DemoBadge text={isDemo ? 'Simulated Preview' : backendDemoMode ? 'Demo Showcase Engine' : 'Simulated Engine'} />
            </div>
            <p className="text-xs text-slate-500 font-medium mt-0.5">
              Autonomous software threshold alerts filtered by station, parameter, severity, and lifecycle status
            </p>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            <Button
              variant="outline"
              size="sm"
              onClick={refreshAlerts}
              disabled={loading}
              className="text-xs font-bold border-slate-200"
            >
              ↻ Refresh
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleMarkAllRead}
              className="text-xs font-bold border-slate-200 inline-flex items-center gap-1.5"
            >
              <CheckCircleIcon className="w-3.5 h-3.5" />
              <span>Mark All Read</span>
            </Button>
          </div>
        </div>

        {ackError && (
          <div
            role="alert"
            className="px-4 py-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium"
          >
            {ackError}
          </div>
        )}

        {ackSuccess && !ackError && (
          <div
            role="status"
            aria-live="polite"
            className="px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium"
          >
            {ackSuccess}
          </div>
        )}

        {/* Station, Parameter & Lifecycle Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 rounded-2xl bg-white border border-slate-200 shadow-2xs">
          <div>
            <label htmlFor="alerts-station-filter" className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
              Station
            </label>
            <select
              id="alerts-station-filter"
              value={selectedStation}
              onChange={(e) => setSelectedStation(e.target.value)}
              className="w-full px-3 py-1.5 text-xs font-semibold bg-white border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
            >
              <option value="ALL">All 4 Virtual Stations</option>
              {stations.map((st) => (
                <option key={st.nodeId} value={st.nodeId}>
                  {st.name || st.nodeId}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="alerts-param-filter" className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
              Parameter
            </label>
            <select
              id="alerts-param-filter"
              value={selectedParameter}
              onChange={(e) => setSelectedParameter(e.target.value)}
              className="w-full px-3 py-1.5 text-xs font-semibold bg-white border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
            >
              <option value="ALL">All 4 Parameters</option>
              <option value="ph">pH</option>
              <option value="turbidity">Turbidity</option>
              <option value="tds">TDS</option>
              <option value="temperature">Temperature</option>
            </select>
          </div>

          <div>
            <label htmlFor="alerts-status-filter" className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
              Lifecycle Status
            </label>
            <select
              id="alerts-status-filter"
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="w-full px-3 py-1.5 text-xs font-semibold bg-white border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0284C7]"
            >
              <option value="ALL">All Lifecycle States</option>
              <option value="Active">Active Breaches</option>
              <option value="Acknowledged">Acknowledged</option>
              <option value="Resolved">Resolved History</option>
            </select>
          </div>
        </div>

        {/* Filter Tabs matching reference UI exactly */}
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
          {[
            { label: 'All', color: 'text-slate-700' },
            { label: 'Unread', color: 'text-blue-600' },
            { label: 'Critical', color: 'text-rose-600' },
            { label: 'Warning', color: 'text-amber-600' },
            { label: 'Info', color: 'text-cyan-600' }
          ].map((tab) => (
            <button
              key={tab.label}
              onClick={() => setActiveTab(tab.label)}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                activeTab === tab.label
                  ? 'bg-gradient-to-r from-[#0EA5E9] to-[#0284C7] text-white shadow-sm'
                  : 'bg-white text-[#547181] hover:bg-[#F0FAFF] border border-[#BAE6FD]'
              }`}
            >
              <span>{tab.label}</span>
              <span className={`text-[11px] ${activeTab === tab.label ? 'text-white font-semibold' : tab.color}`}>
                ({counts[tab.label] || 0})
              </span>
            </button>
          ))}
        </div>

        {/* Alert Cards Feed */}
        {loading ? (
          <div className="py-20 flex justify-center">
            <LoadingState message="Fetching active alerts and incident history..." />
          </div>
        ) : (
          <div className="space-y-3">
            {filteredAlerts.length > 0 ? (
              filteredAlerts.map((item) => {
                const isCritical = item.severity === 'Critical';
                const isWarning = item.severity === 'Warning';
                const isInfo = item.severity === 'Info';

                const iconBg = isCritical
                  ? 'bg-rose-100 text-rose-600'
                  : isWarning
                  ? 'bg-amber-100 text-amber-600'
                  : 'bg-emerald-100 text-emerald-600';

                const badgeBg = isCritical
                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                  : isWarning
                  ? 'bg-amber-50 text-amber-700 border-amber-200'
                  : 'bg-cyan-50 text-cyan-700 border-cyan-200';

                return (
                  <div
                    key={item.id}
                    className={`p-4 sm:p-5 rounded-2xl bg-white border shadow-card transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                      !item.isRead ? 'border-cyan-300/80 ring-1 ring-cyan-100' : 'border-slate-200/80'
                    }`}
                  >
                    <div className="flex items-start gap-4">
                      {/* Severity Icon */}
                      <div className={`w-10 h-10 rounded-xl ${iconBg} flex items-center justify-center font-bold text-base shrink-0 mt-0.5`}>
                        {isCritical ? (
                          <AlertTriangleIcon className="w-5 h-5 text-rose-600" />
                        ) : isWarning ? (
                          <AlertTriangleIcon className="w-5 h-5 text-amber-600" />
                        ) : (
                          <CheckCircleIcon className="w-5 h-5 text-emerald-600" />
                        )}
                      </div>

                      {/* Content */}
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-bold text-slate-900">{item.title}</h3>
                          <span className="text-xs text-slate-400">•</span>
                          <span className="text-xs font-semibold text-slate-600">{item.station}</span>
                          {item.nodeId && (
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">
                              {item.nodeId}
                            </span>
                          )}
                          <Badge
                            variant={item.status === 'Active' ? 'unsafe' : item.status === 'Resolved' ? 'safe' : 'caution'}
                            size="sm"
                          >
                            {item.status}
                          </Badge>
                        </div>
                        <p className="text-xs text-slate-600 leading-relaxed">{item.message}</p>
                        <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-slate-400">
                          <span>{item.time}</span>
                          <span>· Simulated Station Alert</span>
                          {!item.isRead && (
                            <span className="px-1.5 py-0.2 rounded bg-cyan-100 text-cyan-800 font-semibold text-[10px]">
                              New
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Actions and Badge matching reference UI */}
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
                      <span className={`px-3 py-1 rounded-full text-xs font-bold border ${badgeBg}`}>
                        {item.severity}
                      </span>
                    </div>
                  </div>
                );
              })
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
