import React, { useState, useEffect, useCallback } from 'react';
import Button from '../common/Button';
import Badge from '../common/Badge';
import DemoBadge from '../common/DemoBadge';
import { useAlertContext } from '../../context/AlertContext';
import api from '../../services/api';

const SCENARIO_BADGE_MAP = {
  normal: { label: 'Normal Conditions', variant: 'safe' },
  monsoon_runoff: { label: 'Monsoon Runoff', variant: 'info' },
  industrial_effluent: { label: 'Industrial Effluent', variant: 'unsafe' },
  thermal_spike: { label: 'Temperature Spike', variant: 'caution' },
  algae_bloom: { label: 'Algal Bloom', variant: 'caution' },
  maintenance: { label: 'Maintenance', variant: 'neutral' },
  recovery: { label: 'Recovery to Normal', variant: 'safe' }
};

function formatScenarioLabel(key, scenarios = []) {
  const matched = scenarios.find((s) => s.key === key);
  if (matched?.label) return matched.label;
  if (SCENARIO_BADGE_MAP[key]?.label) return SCENARIO_BADGE_MAP[key].label;
  return (key || 'normal').replace(/_/g, ' ');
}

/**
 * JalDrishti Admin Simulation Engine Control Panel
 *
 * Admin-only interface for Phase 3 Simulation Management REST APIs:
 * - GET /api/simulation/status
 * - POST /api/simulation/stations/:nodeId/scenario
 * - POST /api/simulation/tick
 */
export default function SimulationControlPanel({ onSimulationUpdated }) {
  const alertCtx = useAlertContext();
  const [scheduler, setScheduler] = useState(null);
  const [demoShowcase, setDemoShowcase] = useState(null);
  const [stations, setStations] = useState([]);
  const [scenarios, setScenarios] = useState([]);
  const [selectedScenarios, setSelectedScenarios] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [updatingNodeId, setUpdatingNodeId] = useState(null);
  const [isTickRunning, setIsTickRunning] = useState(false);
  const [isDemoActionRunning, setIsDemoActionRunning] = useState(false);

  const loadSimulationStatus = useCallback(async (showSpinner = true) => {
    if (showSpinner) setLoading(true);
    setError('');
    try {
      const res = await api.simulation.getStatus();
      const payload = res?.data;
      if (!payload) {
        throw new Error('Unexpected simulation status response');
      }

      setScheduler(payload.scheduler || null);
      setDemoShowcase(payload.demoShowcase || null);
      const nextStations = Array.isArray(payload.stations) ? payload.stations : [];
      setStations(nextStations);
      setScenarios(Array.isArray(payload.availableScenarios) ? payload.availableScenarios : []);

      setSelectedScenarios((prev) => {
        const merged = { ...prev };
        nextStations.forEach((st) => {
          merged[st.nodeId] = st.simulationProfile?.activeScenario || 'normal';
        });
        return merged;
      });
    } catch (err) {
      setError(err.message || 'Failed to load simulation scheduler status.');
    } finally {
      if (showSpinner) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSimulationStatus(true);
  }, [loadSimulationStatus]);

  const syncAllViews = async () => {
    await loadSimulationStatus(false);
    if (typeof alertCtx?.refreshAlerts === 'function') {
      await alertCtx.refreshAlerts();
    }
    if (typeof onSimulationUpdated === 'function') {
      await onSimulationUpdated();
    }
  };

  const handleApplyScenario = async (nodeId, scenarioOverride = null) => {
    const targetScenario = scenarioOverride || selectedScenarios[nodeId] || 'normal';
    setUpdatingNodeId(nodeId);
    setError('');
    setFeedback('');

    try {
      const res = await api.simulation.setScenario(nodeId, targetScenario, true);
      setFeedback(res?.message || `Updated scenario for ${nodeId} to ${targetScenario}.`);
      await syncAllViews();
    } catch (err) {
      setError(err.message || `Failed to update scenario for ${nodeId}.`);
    } finally {
      setUpdatingNodeId(null);
    }
  };

  const handleManualTick = async () => {
    setIsTickRunning(true);
    setError('');
    setFeedback('');

    try {
      const res = await api.simulation.triggerTick();
      setFeedback(
        res?.message ||
          `Generated simulated readings for ${res?.data?.generatedCount ?? stations.length} virtual station(s).`
      );
      await syncAllViews();
    } catch (err) {
      setError(err.message || 'Failed to trigger manual simulation tick.');
    } finally {
      setIsTickRunning(false);
    }
  };

  const handleResetDemo = async () => {
    setIsDemoActionRunning(true);
    setError('');
    setFeedback('');
    try {
      const res = await api.simulation.resetDemo();
      setFeedback(res?.message || 'Demo showcase reset cleanly (3 Green Safe stations, 1 Red Breach at NODE-03-KHAN-RIVER-DIV).');
      await syncAllViews();
    } catch (err) {
      setError(err.message || 'Failed to reset demo showcase scenario.');
    } finally {
      setIsDemoActionRunning(false);
    }
  };

  const handleToggleDemo = async () => {
    const nextEnabled = !demoShowcase?.enabled;
    setIsDemoActionRunning(true);
    setError('');
    setFeedback('');
    try {
      const res = await api.simulation.toggleDemo(nextEnabled);
      setFeedback(
        res?.message ||
          (nextEnabled
            ? 'Isolated Demo Showcase Mode enabled.'
            : 'Demo Showcase Mode disabled (reading standard telemetry collections).')
      );
      await syncAllViews();
    } catch (err) {
      setError(err.message || 'Failed to toggle demo showcase mode.');
    } finally {
      setIsDemoActionRunning(false);
    }
  };

  const intervalSeconds = scheduler?.intervalMs ? Math.round(scheduler.intervalMs / 1000) : 30;

  return (
    <section
      aria-labelledby="simulation-panel-heading"
      className="p-6 rounded-2xl bg-white border border-[#BAE6FD] shadow-card space-y-5"
    >
      {/* Panel Header & Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-100">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 id="simulation-panel-heading" className="text-base font-bold text-slate-900">
              Virtual Station Simulation Engine
            </h2>
            <Badge variant={scheduler?.isRunning ? 'safe' : 'neutral'} dot size="sm">
              {scheduler?.isRunning ? 'Scheduler Running' : 'Scheduler Paused'}
            </Badge>
            <DemoBadge size="xs" label="Software-Simulated" />
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Control environmental scenarios and trigger simulated 4-parameter telemetry (pH, turbidity, TDS, temperature) across all virtual stations
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Button
            variant="outline"
            size="sm"
            onClick={() => loadSimulationStatus(true)}
            isLoading={loading}
            className="text-xs border-slate-300"
          >
            Refresh Status
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={handleManualTick}
            isLoading={isTickRunning}
            disabled={loading || Boolean(updatingNodeId)}
            className="text-xs bg-[#0284C7] hover:bg-[#0369A1] text-white"
          >
            Run Simulation Tick Now
          </Button>
        </div>
      </div>

      {/* Live Region Status Feedback */}
      {feedback && (
        <div
          role="status"
          aria-live="polite"
          className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 font-medium flex items-center justify-between gap-3"
        >
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback('')}
            className="text-emerald-700 hover:text-emerald-950 font-semibold"
            aria-label="Dismiss simulation status message"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Error Alert Banner */}
      {error && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 font-medium flex items-center justify-between gap-3"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => loadSimulationStatus(true)}
            className="font-bold underline hover:text-rose-950 shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Isolated Demo Showcase Controls */}
      <div className="p-4 rounded-xl bg-gradient-to-r from-[#F0FAFF] to-white border border-[#BAE6FD] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-slate-900">Isolated Demo Showcase Mode</span>
            <Badge variant={demoShowcase?.enabled ? 'caution' : 'neutral'} size="sm" dot>
              {demoShowcase?.enabled ? 'Active (Isolated Collections)' : 'Standard Live Mode'}
            </Badge>
            {demoShowcase?.stationSummary && (
              <span className="text-[11px] font-semibold text-slate-700">
                · {demoShowcase.stationSummary.greenStations} Green Safe · {demoShowcase.stationSummary.redStations} Red Alert
              </span>
            )}
          </div>
          <p className="text-[11px] text-slate-600">
            Uses separated <code className="bg-sky-100/70 px-1 rounded font-mono text-[10px]">demo_*</code> collections so automatic 30s ticks and showcase resets never overwrite production telemetry, alerts, or users.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            variant="primary"
            size="sm"
            onClick={handleResetDemo}
            isLoading={isDemoActionRunning}
            disabled={loading || isTickRunning || Boolean(updatingNodeId)}
            className="text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
          >
            Reset Demo (3 Green + 1 Red)
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleToggleDemo}
            disabled={loading || isTickRunning || isDemoActionRunning || Boolean(updatingNodeId)}
            className="text-xs border-slate-300"
          >
            {demoShowcase?.enabled ? 'Exit Demo Mode' : 'Enable Demo Mode'}
          </Button>
        </div>
      </div>

      {/* Scheduler Metrics Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        <div className="p-3.5 rounded-xl bg-[#F0FAFF] border border-[#BAE6FD]/80">
          <span className="text-[11px] text-slate-500 block">Scheduler Cadence</span>
          <span className="font-mono font-bold text-slate-900 text-sm mt-0.5 block">
            Every {intervalSeconds}s
          </span>
        </div>
        <div className="p-3.5 rounded-xl bg-[#F0FAFF] border border-[#BAE6FD]/80">
          <span className="text-[11px] text-slate-500 block">Completed Cycles</span>
          <span className="font-mono font-bold text-slate-900 text-sm mt-0.5 block">
            {scheduler?.tickCount ?? 0}
          </span>
        </div>
        <div className="p-3.5 rounded-xl bg-[#F0FAFF] border border-[#BAE6FD]/80">
          <span className="text-[11px] text-slate-500 block">Simulated Readings</span>
          <span className="font-mono font-bold text-slate-900 text-sm mt-0.5 block">
            {scheduler?.totalReadingsGenerated ?? 0}
          </span>
        </div>
        <div className="p-3.5 rounded-xl bg-[#F0FAFF] border border-[#BAE6FD]/80">
          <span className="text-[11px] text-slate-500 block">Last Tick</span>
          <span className="font-mono font-semibold text-slate-700 text-xs mt-1 block">
            {scheduler?.lastTickAt ? new Date(scheduler.lastTickAt).toLocaleTimeString() : 'Waiting for tick'}
          </span>
        </div>
      </div>

      {/* Virtual Stations & Scenario Controls */}
      {loading && stations.length === 0 ? (
        <div className="py-10 text-center text-xs text-slate-500">
          <div className="w-7 h-7 border-2 border-cyan-500 border-t-transparent rounded-full animate-spin mx-auto mb-2.5" />
          <span>Loading virtual station simulation state...</span>
        </div>
      ) : stations.length === 0 ? (
        <div className="py-8 text-center text-xs text-slate-500 bg-slate-50 rounded-xl border border-slate-200">
          No virtual monitoring stations found in database.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {stations.map((station) => {
            const activeScenario = station.simulationProfile?.activeScenario || 'normal';
            const scenarioMeta = SCENARIO_BADGE_MAP[activeScenario] || SCENARIO_BADGE_MAP.normal;
            const latest = station.latestReading;
            const isUpdating = updatingNodeId === station.nodeId;
            const selectId = `scenario-select-${station.nodeId}`;

            return (
              <div
                key={station.nodeId}
                className="p-4 rounded-xl bg-slate-50/70 border border-slate-200 space-y-3.5 flex flex-col justify-between"
              >
                {/* Station Header */}
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold text-slate-900 truncate">{station.name}</h3>
                    </div>
                    <p className="text-[11px] text-slate-500 font-medium mt-0.5">
                      <span className="font-mono">{station.nodeId}</span> • {station.stationType} • {station.status}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Badge variant={scenarioMeta.variant} size="sm">
                      {formatScenarioLabel(activeScenario, scenarios)}
                    </Badge>
                    {latest?.overallStatus && (
                      <Badge
                        variant={
                          latest.overallStatus === 'Unsafe'
                            ? 'unsafe'
                            : latest.overallStatus === 'Caution'
                            ? 'caution'
                            : 'safe'
                        }
                        size="sm"
                      >
                        {latest.overallStatus}
                      </Badge>
                    )}
                  </div>
                </div>

                {/* 4 Standardized Parameter Readings */}
                <div className="grid grid-cols-4 gap-2 p-2.5 rounded-xl bg-white border border-slate-200/80 text-center">
                  <div>
                    <span className="text-[10px] text-slate-500 block">pH</span>
                    <span className="font-mono text-xs font-bold text-slate-900">
                      {typeof latest?.pH === 'number' ? latest.pH.toFixed(2) : '—'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 block">Turbidity</span>
                    <span className="font-mono text-xs font-bold text-slate-900">
                      {typeof latest?.turbidity === 'number' ? `${latest.turbidity.toFixed(2)} NTU` : '—'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 block">TDS</span>
                    <span className="font-mono text-xs font-bold text-slate-900">
                      {typeof latest?.tds === 'number' ? `${Math.round(latest.tds)} ppm` : '—'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 block">Temp</span>
                    <span className="font-mono text-xs font-bold text-slate-900">
                      {typeof latest?.temperature === 'number' ? `${latest.temperature.toFixed(1)} °C` : '—'}
                    </span>
                  </div>
                </div>

                {/* Scenario Selector & Actions */}
                <div className="flex flex-col sm:flex-row sm:items-end gap-2 pt-1">
                  <div className="flex-1">
                    <label
                      htmlFor={selectId}
                      className="block text-[11px] font-semibold text-slate-600 mb-1"
                    >
                      Environmental Scenario ({station.nodeId})
                    </label>
                    <select
                      id={selectId}
                      value={selectedScenarios[station.nodeId] || activeScenario}
                      onChange={(e) =>
                        setSelectedScenarios((prev) => ({
                          ...prev,
                          [station.nodeId]: e.target.value
                        }))
                      }
                      disabled={isUpdating || isTickRunning}
                      className="w-full px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-cyan-500"
                    >
                      {scenarios.map((sc) => (
                        <option key={sc.key} value={sc.key}>
                          {sc.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => handleApplyScenario(station.nodeId)}
                      isLoading={isUpdating}
                      disabled={isTickRunning}
                      className="text-xs bg-cyan-600 hover:bg-cyan-700 text-white"
                    >
                      Apply Scenario
                    </Button>
                    {activeScenario !== 'normal' && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleApplyScenario(station.nodeId, 'recovery')}
                        disabled={isUpdating || isTickRunning}
                        className="text-xs border-emerald-300 text-emerald-700 hover:bg-emerald-50"
                      >
                        Recover
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
