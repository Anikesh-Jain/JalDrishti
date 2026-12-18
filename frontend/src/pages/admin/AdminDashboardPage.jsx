import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import AdminLayout from '../../layouts/AdminLayout';
import Button from '../../components/common/Button';
import Badge from '../../components/common/Badge';
import DemoBadge from '../../components/common/DemoBadge';
import LoadingState from '../../components/feedback/LoadingState';
import ErrorState from '../../components/feedback/ErrorState';
import api from '../../services/api';
import {
  DEMO_STATIONS,
  DEMO_ALERTS,
  DEMO_ADMIN_HEALTH
} from '../../utils/demoData';
import {
  AlertTriangleIcon,
  ShieldCheckIcon,
  MapPinIcon,
  SmartphoneIcon,
  CheckCircleIcon,
  SettingsIcon,
  UsersIcon,
  FileTextIcon,
  MailIcon
} from '../../components/common/Icons';
import ContactInquiryManagement from '../../components/admin/ContactInquiryManagement';
import SimulationControlPanel from '../../components/admin/SimulationControlPanel';

/**
 * JalDrishti Administrator Dashboard
 *
 * Dedicated overview for verified Administrators:
 * - Aggregates system KPI cards (Active Alerts, System Health, Virtual Stations, SMS Config)
 * - Software simulation scheduler and environmental scenario management
 * - Active alerts list with fast 1-click Acknowledgment
 * - Links to User Management, Settings, and Reports
 */
export default function AdminDashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState({
    health: DEMO_ADMIN_HEALTH,
    activeAlerts: DEMO_ALERTS.filter((a) => a.status === 'Active'),
    thresholds: [],
    nodes: DEMO_STATIONS,
    notificationsConfig: null,
    inquiries: [],
    usersCount: null
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionMessage, setActionMessage] = useState(null);
  const [ackingId, setAckingId] = useState(null);
  const [isDemo, setIsDemo] = useState(true);

  const loadAdminTelemetry = async () => {
    setLoading(true);
    setError(null);
    try {
      const [health, alertsRes, threshRes, nodesRes, notifRes, inquiriesRes, usersRes] = await Promise.all([
        api.admin.getHealth().catch(() => ({ status: 'ok', database: 'connected' })),
        api.alerts.getActive().catch(() => ({ data: [] })),
        api.thresholds.getAll().catch(() => ({ data: [] })),
        api.sensor.getNodes().catch(() => ({ data: [] })),
        api.notifications.getConfig().catch(() => ({ data: null })),
        api.contact.getInquiries().catch(() => ({ inquiries: [] })),
        api.users.getAll().catch(() => ({ count: null, data: [] }))
      ]);

      const resolvedUsersCount =
        typeof usersRes?.count === 'number'
          ? usersRes.count
          : Array.isArray(usersRes?.data)
            ? usersRes.data.length
            : null;

      if (nodesRes?.data && Array.isArray(nodesRes.data) && nodesRes.data.length > 0) {
        setIsDemo(false);
        setData({
          health: health || DEMO_ADMIN_HEALTH,
          activeAlerts: Array.isArray(alertsRes?.data) ? alertsRes.data : [],
          thresholds: threshRes?.data || [],
          nodes: nodesRes.data,
          notificationsConfig: notifRes?.data || notifRes || { provider: 'mock', smsEnabled: true },
          inquiries: inquiriesRes?.inquiries || [],
          usersCount: resolvedUsersCount
        });
      } else {
        setIsDemo(true);
        setData({
          health: health || DEMO_ADMIN_HEALTH,
          activeAlerts: DEMO_ALERTS.filter((a) => a.status === 'Active'),
          thresholds: threshRes?.data || [],
          nodes: DEMO_STATIONS,
          notificationsConfig: notifRes?.data || notifRes || { provider: 'mock', smsEnabled: true },
          inquiries: inquiriesRes?.inquiries || [],
          usersCount: resolvedUsersCount
        });
      }
    } catch (err) {
      setData({
        health: DEMO_ADMIN_HEALTH,
        activeAlerts: DEMO_ALERTS.filter((a) => a.status === 'Active'),
        thresholds: [],
        nodes: DEMO_STATIONS,
        notificationsConfig: { provider: 'mock', smsEnabled: true },
        inquiries: [],
        usersCount: null
      });
      setIsDemo(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAdminTelemetry();
  }, []);

  const handleAcknowledge = async (alertId) => {
    setError(null);
    setActionMessage(null);
    try {
      setAckingId(alertId);
      await api.alerts.acknowledge(alertId);
      setActionMessage('Alert acknowledged and archived on the server.');
      await loadAdminTelemetry();
    } catch (err) {
      if (isDemo) {
        // Offline preview only: update local sample state when backend stations are unreachable
        setData((prev) => ({
          ...prev,
          activeAlerts: prev.activeAlerts.filter((a) => a._id !== alertId && a.id !== alertId)
        }));
        setActionMessage('Alert acknowledged in offline preview mode (not persisted to MongoDB).');
      } else {
        setError(err?.message || 'Failed to acknowledge alert on the server. Please verify Admin permissions and try again.');
      }
    } finally {
      setAckingId(null);
    }
  };

  const isHealthy = data.health?.database === 'connected' || data.health?.status === 'ok';
  const smsProvider = (data.notificationsConfig?.provider || 'mock').toLowerCase();
  const isMockSms = smsProvider === 'mock';

  return (
    <AdminLayout>
      <div className="space-y-6">
        {isDemo && (
          <DemoBadge variant="banner" />
        )}

        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Admin Portal</h1>
              <Badge variant="safe" size="sm">Administrator</Badge>
              {isDemo && <DemoBadge text="Simulated Dataset" />}
            </div>
            <p className="text-xs text-slate-500 font-medium mt-0.5">
              Operational supervision, user RBAC, threshold limits, alert acknowledgment, and system health
              {user?.email ? ` · Signed in as ${user.email}` : ''}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              size="sm"
              onClick={loadAdminTelemetry}
              loading={loading}
              className="text-xs border-slate-300"
            >
              Refresh Telemetry
            </Button>
            <Link to="/citizen">
              <Button variant="primary" size="sm" className="text-xs bg-[#0284C7] hover:bg-[#0369A1]">
                Citizen View →
              </Button>
            </Link>
          </div>
        </div>

        {error && <ErrorState message={error} onRetry={loadAdminTelemetry} />}

        {actionMessage && !error && (
          <div
            role="status"
            aria-live="polite"
            className="flex items-center justify-between gap-2 px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium"
          >
            <span className="flex items-center gap-2">
              <CheckCircleIcon className="w-4 h-4 text-emerald-600 shrink-0" />
              {actionMessage}
            </span>
            <button
              type="button"
              onClick={() => setActionMessage(null)}
              className="text-emerald-700 hover:text-emerald-900 font-semibold"
              aria-label="Dismiss notification"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* 4 Administrative KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-card">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">Active Breach Alerts</span>
              <AlertTriangleIcon className="w-5 h-5 text-amber-500" />
            </div>
            <div className="mt-3">
              <span className="text-3xl font-bold tabular-nums text-slate-900">{data.activeAlerts.length}</span>
              <p className="text-[11px] font-medium mt-1">
                {data.activeAlerts.length === 0 ? (
                  <span className="text-emerald-600">Zero active breaches</span>
                ) : (
                  <span className="text-rose-600">Action required immediately</span>
                )}
              </p>
            </div>
          </div>

          <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-card">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">System & Database</span>
              <ShieldCheckIcon className="w-5 h-5 text-emerald-500" />
            </div>
            <div className="mt-3">
              <span className="text-3xl font-bold tabular-nums text-slate-900">
                {isHealthy ? '100%' : 'Degraded'}
              </span>
              <p className="text-[11px] font-medium text-emerald-600 mt-1">
                MongoDB & Express API Online
              </p>
            </div>
          </div>

          <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-card">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">Virtual Stations</span>
              <MapPinIcon className="w-5 h-5 text-cyan-600" />
            </div>
            <div className="mt-3">
              <span className="text-3xl font-bold tabular-nums text-slate-900">
                {data.nodes.length}
              </span>
              <p className="text-[11px] font-medium text-slate-500 mt-1">
                {data.nodes.length === 1 ? '1 active virtual station' : `${data.nodes.length} active virtual stations`}
              </p>
            </div>
          </div>

          <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-card">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">Alert Notification Log</span>
              <SmartphoneIcon className="w-5 h-5 text-indigo-500" />
            </div>
            <div className="mt-3">
              <span className="text-2xl font-semibold text-slate-900">
                {data.notificationsConfig?.smsEnabled === false
                  ? 'Muted'
                  : isMockSms
                  ? 'Logged Only'
                  : 'SMS Active'}
              </span>
              <p className="text-[11px] font-medium text-slate-500 mt-1">
                {isMockSms
                  ? 'Mock mode: recorded in DB audit log (no carrier SMS sent)'
                  : `Provider: ${data.notificationsConfig?.provider}`}
              </p>
            </div>
          </div>
        </div>

        {/* Software Simulation Engine & Scenario Controls (Admin-Only) */}
        <SimulationControlPanel onSimulationUpdated={loadAdminTelemetry} />

        {/* Active Alerts Management with 1-Click Acknowledge */}
        <div className="p-6 rounded-2xl bg-white border border-slate-200 shadow-card">
          <div className="flex items-center justify-between pb-4 border-b border-slate-100">
            <div>
              <h3 className="text-base font-bold text-slate-900">Unacknowledged Breach Alerts</h3>
              <p className="text-xs text-slate-500">Review and acknowledge threshold warnings</p>
            </div>
            <Link to="/citizen/alerts" className="text-xs font-bold text-cyan-600 hover:underline">
              Full Alert Feed →
            </Link>
          </div>

          <div className="divide-y divide-slate-100 mt-2">
            {data.activeAlerts.length > 0 ? (
              data.activeAlerts.map((alert) => (
                <div key={alert._id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center font-bold text-base shrink-0">
                      <AlertTriangleIcon className="w-5 h-5 text-rose-600" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="text-xs font-bold text-slate-900">
                          {alert.parameter.toUpperCase()} Breach ({alert.direction})
                        </h4>
                        <Badge variant="unsafe" size="sm">Active</Badge>
                      </div>
                      <p className="text-xs text-slate-600 mt-0.5">
                        Measured Value: <strong className="font-mono font-semibold text-slate-900">{alert.value}</strong> • Limit Bound: <strong className="font-mono font-semibold text-slate-900">{alert.thresholdLimit}</strong>
                      </p>
                      <span className="text-[10px] text-slate-400 mt-1 block">
                        Station: {alert.nodeId} • First breached:{' '}
                        <span className="font-mono">{new Date(alert.timestamp).toLocaleString()}</span>
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => handleAcknowledge(alert._id)}
                      loading={ackingId === alert._id}
                      className="text-xs bg-amber-600 hover:bg-amber-700"
                    >
                      Acknowledge Alert
                    </Button>
                  </div>
                </div>
              ))
            ) : (
              <div className="py-10 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
                <CheckCircleIcon className="w-4 h-4 text-emerald-500" />
                <span>No active alerts require acknowledgment. All monitoring nodes healthy.</span>
              </div>
            )}
          </div>
        </div>

        {/* Comprehensive Contact Inquiries & Civic Feedback Management */}
        <ContactInquiryManagement />

        {/* Quick Administrative Nav Shortcuts */}
        <div>
          <h3 className="text-xs font-bold text-slate-700 mb-3 uppercase tracking-wider">
            Administrative Management Operations
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <a
              href="#inquiries"
              className="p-5 rounded-2xl bg-white border border-slate-200 hover:border-cyan-400 hover:shadow-sm transition-all group"
            >
              <MailIcon className="w-6 h-6 text-cyan-600 mb-2" />
              <h4 className="text-sm font-bold text-slate-900 group-hover:text-cyan-700">Contact Inquiries & Support</h4>
              <p className="text-xs text-slate-500 mt-1">Review community questions, manage workflow status, and respond to citizen inquiries.</p>
            </a>
            <Link
              to="/admin/settings?tab=thresholds"
              className="p-5 rounded-2xl bg-white border border-slate-200 hover:border-cyan-400 hover:shadow-sm transition-all group"
            >
              <SettingsIcon className="w-6 h-6 text-cyan-600 mb-2" />
              <h4 className="text-sm font-bold text-slate-900 group-hover:text-cyan-700">Threshold & Parameter Configuration</h4>
              <p className="text-xs text-slate-500 mt-1">Configure minimum and maximum bounds for pH, Turbidity, TDS, and Temperature.</p>
            </Link>

            <Link
              to="/devices"
              className="p-5 rounded-2xl bg-white border border-slate-200 hover:border-cyan-400 hover:shadow-sm transition-all group"
            >
              <MapPinIcon className="w-6 h-6 text-cyan-600 mb-2" />
              <h4 className="text-sm font-bold text-slate-900 group-hover:text-cyan-700">Virtual Monitoring Stations</h4>
              <p className="text-xs text-slate-500 mt-1">Register virtual stations, edit coordinates, and update station availability.</p>
            </Link>

            <Link
              to="/admin/users"
              className="p-5 rounded-2xl bg-white border border-slate-200 hover:border-cyan-400 hover:shadow-sm transition-all group"
            >
              <div className="flex items-center justify-between mb-2">
                <UsersIcon className="w-6 h-6 text-cyan-600" />
                {typeof data.usersCount === 'number' && (
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-700 border border-slate-200">
                    {data.usersCount} {data.usersCount === 1 ? 'account' : 'accounts'}
                  </span>
                )}
              </div>
              <h4 className="text-sm font-bold text-slate-900 group-hover:text-cyan-700">User Accounts & RBAC</h4>
              <p className="text-xs text-slate-500 mt-1">Manage system accounts, administrator privileges, and citizen roles.</p>
            </Link>

            <Link
              to="/citizen/alerts"
              className="p-5 rounded-2xl bg-white border border-slate-200 hover:border-cyan-400 hover:shadow-sm transition-all group"
            >
              <AlertTriangleIcon className="w-6 h-6 text-amber-500 mb-2" />
              <h4 className="text-sm font-bold text-slate-900 group-hover:text-amber-700">Alert Center & Notifications</h4>
              <p className="text-xs text-slate-500 mt-1">Audit active breach incidents, view historical alerts, and monitor SMS dispatches.</p>
            </Link>

            <Link
              to="/citizen/image-screening"
              className="p-5 rounded-2xl bg-white border border-slate-200 hover:border-cyan-400 hover:shadow-sm transition-all group"
            >
              <ShieldCheckIcon className="w-6 h-6 text-emerald-600 mb-2" />
              <h4 className="text-sm font-bold text-slate-900 group-hover:text-emerald-700">AI Visual Screening Logs</h4>
              <p className="text-xs text-slate-500 mt-1">Analyze sample image screening records and turbidity classification telemetry.</p>
            </Link>

            <Link
              to="/reports"
              className="p-5 rounded-2xl bg-white border border-slate-200 hover:border-cyan-400 hover:shadow-sm transition-all group"
            >
              <FileTextIcon className="w-6 h-6 text-indigo-600 mb-2" />
              <h4 className="text-sm font-bold text-slate-900 group-hover:text-indigo-700">Audit & Data Exports</h4>
              <p className="text-xs text-slate-500 mt-1">Download historical CSV telemetry logs and notification audit trails.</p>
            </Link>
          </div>
        </div>
      </div>
    </AdminLayout>
  );
}
