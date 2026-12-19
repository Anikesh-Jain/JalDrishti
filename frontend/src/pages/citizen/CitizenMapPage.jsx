import React, { useState, useEffect, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { MapContainer, TileLayer } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import CitizenLayout from '../../layouts/CitizenLayout';
import SensorNodeMarker from '../../components/map/SensorNodeMarker';
import Button from '../../components/common/Button';
import Badge from '../../components/common/Badge';
import DemoBadge from '../../components/common/DemoBadge';
import LoadingState from '../../components/feedback/LoadingState';
import api from '../../services/api';
import {
  DEMO_STATIONS,
  DEMO_LATEST_READINGS_BY_NODE,
  DEMO_ALERTS
} from '../../utils/demoData';

/**
 * JalDrishti Live GIS Map Page
 *
 * Displays all virtual monitoring stations on OpenStreetMap with true per-station
 * latest readings (pH, turbidity, TDS, temperature) and active breach status.
 */
export default function CitizenMapPage() {
  const [searchParams] = useSearchParams();
  const searchQuery = (searchParams.get('q') || '').trim().toLowerCase();

  const [nodes, setNodes] = useState(DEMO_STATIONS);
  const [readingsByNode, setReadingsByNode] = useState(DEMO_LATEST_READINGS_BY_NODE);
  const [activeAlerts, setActiveAlerts] = useState(() => DEMO_ALERTS.filter((a) => a.status === 'Active'));
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [isDemo, setIsDemo] = useState(true);
  const [isShowcaseMode, setIsShowcaseMode] = useState(false);

  const loadMapData = async () => {
    try {
      const [nodesRes, alertsRes] = await Promise.all([
        api.sensor.getNodes({ includeLatest: true }).catch(() => null),
        api.alerts.getActive().catch(() => null)
      ]);

      const hasRealNodes = nodesRes?.data && Array.isArray(nodesRes.data) && nodesRes.data.length > 0;
      const effectiveNodes = hasRealNodes ? nodesRes.data : DEMO_STATIONS;

      if (hasRealNodes) {
        const perNodeMap = {};
        const missingLatest = [];
        effectiveNodes.forEach((n) => {
          if (n.latestReading && n.latestReading.nodeId === n.nodeId) {
            perNodeMap[n.nodeId] = n.latestReading;
          } else {
            missingLatest.push(n.nodeId);
          }
        });
        // Fallback only if server response omitted batched latestReading
        if (missingLatest.length > 0 && effectiveNodes.every((n) => n.latestReading === undefined)) {
          const latestResponses = await Promise.all(
            effectiveNodes.map((n) => api.sensor.getLatestReading(n.nodeId).catch(() => null))
          );
          effectiveNodes.forEach((n, idx) => {
            const item = latestResponses[idx]?.data;
            if (item && item.nodeId === n.nodeId) perNodeMap[n.nodeId] = item;
          });
        }
        setReadingsByNode(perNodeMap);
        setActiveAlerts(Array.isArray(alertsRes?.data) ? alertsRes.data : []);
        setIsDemo(false);
        setIsShowcaseMode(Boolean(nodesRes.demoMode));
      } else {
        setReadingsByNode(DEMO_LATEST_READINGS_BY_NODE);
        setActiveAlerts(
          Array.isArray(alertsRes?.data)
            ? alertsRes.data
            : DEMO_ALERTS.filter((a) => a.status === 'Active')
        );
        setIsDemo(true);
        setIsShowcaseMode(false);
      }

      setNodes(effectiveNodes);
    } catch {
      setNodes(DEMO_STATIONS);
      setReadingsByNode(DEMO_LATEST_READINGS_BY_NODE);
      setActiveAlerts(DEMO_ALERTS.filter((a) => a.status === 'Active'));
      setIsDemo(true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadMapData();
    const timer = setInterval(loadMapData, 30000);
    return () => clearInterval(timer);
  }, []);

  const handleRefresh = () => {
    setRefreshing(true);
    loadMapData();
  };

  const filteredNodes = useMemo(() => {
    if (!searchQuery) return nodes;
    return nodes.filter(
      (n) =>
        n.name?.toLowerCase().includes(searchQuery) ||
        n.nodeId?.toLowerCase().includes(searchQuery) ||
        n.location?.address?.toLowerCase().includes(searchQuery)
    );
  }, [nodes, searchQuery]);

  // Indore central reference coordinate [22.7196, 75.8577]
  const indoreCenter = [22.7196, 75.8577];

  return (
    <CitizenLayout>
      <div className="space-y-6">
        <DemoBadge
          variant="banner"
          message={
            isDemo
              ? 'Simulated Station Map Preview: Displaying calibrated baseline readings across the 4 virtual Indore stations.'
              : isShowcaseMode
              ? 'Live Software-Simulated Station Map (Isolated Demo Showcase): Showing 3 Safe (Green) stations and 1 Active Threshold Breach (Red) at NODE-03-KHAN-RIVER-DIV.'
              : 'Live Software-Simulated Station Map: Showing latest backend-simulated readings (pH, turbidity, TDS, temperature) for each virtual Indore station.'
          }
        />

        {/* Header with Title and Legend */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Live GIS Station Map</h1>
              <DemoBadge text="Simulated Fleet" />
            </div>
            <p className="text-xs text-slate-500 font-medium mt-0.5">
              Geospatial distribution and real-time simulated status of virtual water quality stations in Indore
            </p>
          </div>

          {/* Top Status Legend matching reference UI */}
          <div className="flex flex-wrap items-center gap-4 text-xs font-semibold">
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
              <span className="text-slate-700">Safe</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
              <span className="text-slate-700">Caution</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
              <span className="text-slate-700">Unsafe</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-slate-400" />
              <span className="text-slate-500">Offline</span>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={handleRefresh}
              loading={refreshing}
              className="text-xs ml-2 border-slate-200"
            >
              ↻ Refresh Map
            </Button>
          </div>
        </div>

        {/* Map Container */}
        {loading ? (
          <div className="h-[520px] flex items-center justify-center bg-white rounded-2xl border border-slate-200">
            <LoadingState message="Loading virtual station coordinates and map layer..." />
          </div>
        ) : (
          <div className="relative w-full h-[540px] rounded-2xl overflow-hidden border border-slate-200 shadow-card bg-slate-100 z-0">
            <MapContainer
              center={indoreCenter}
              zoom={12}
              scrollWheelZoom={false}
              className="w-full h-full z-0"
              style={{ height: '100%', width: '100%' }}
            >
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />

              {filteredNodes.map((node) => {
                const nodeAlertsCount = activeAlerts.filter((a) => a.nodeId === node.nodeId).length;
                const nodeReading = readingsByNode[node.nodeId] || null;

                return (
                  <SensorNodeMarker
                    key={node.nodeId || node.id}
                    node={node}
                    latestReading={nodeReading}
                    activeAlertsCount={nodeAlertsCount}
                  />
                );
              })}
            </MapContainer>
          </div>
        )}

        {/* Stations Overview List */}
        <div className="p-6 rounded-2xl bg-white border border-slate-200 shadow-card">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">Active Virtual Station Directory</h3>
              <p className="text-xs text-slate-500">
                Station-specific latest simulated readings (pH, turbidity, TDS, temperature)
              </p>
            </div>
            <DemoBadge text={`${filteredNodes.length} Stations`} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {filteredNodes.map((n) => {
              const nodeReading = readingsByNode[n.nodeId] || null;
              const nodeAlertsCount = activeAlerts.filter((a) => a.nodeId === n.nodeId).length;
              const isUnsafe = nodeAlertsCount > 0 || nodeReading?.overallStatus === 'Unsafe';
              const isCaution = !isUnsafe && (n.overallStatus === 'Caution' || nodeReading?.overallStatus === 'Caution');

              return (
                <div key={n.nodeId} className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2 flex flex-col justify-between">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-bold text-slate-900 truncate" title={n.name}>{n.name}</span>
                      <Badge variant={isUnsafe ? 'unsafe' : isCaution ? 'caution' : (n.status === 'Online' ? 'safe' : 'neutral')} size="sm">
                        {isUnsafe ? 'Unsafe' : isCaution ? 'Caution' : n.status}
                      </Badge>
                    </div>
                    <p className="text-[11px] text-slate-500 leading-tight">{n.location?.address || 'Indore Station'}</p>
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      <span className="text-[10px] font-mono text-slate-500">{n.nodeId}</span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-sky-50 text-sky-800 border border-sky-200 font-medium">
                        {String(n.activeScenario || 'normal').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
                      </span>
                      {nodeAlertsCount > 0 && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 font-semibold">
                          {nodeAlertsCount} Alert{nodeAlertsCount > 1 ? 's' : ''}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="pt-2 border-t border-slate-200/60 space-y-1">
                    <div className="text-[10px] text-slate-500">
                      Coords: <span className="font-mono">{n.location?.latitude?.toFixed(4)}, {n.location?.longitude?.toFixed(4)}</span>
                    </div>
                    <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-[11px] pt-1">
                      <div>
                        <span className="text-slate-500">pH: </span>
                        <span className="font-mono font-bold text-slate-900">
                          {typeof nodeReading?.pH === 'number' ? nodeReading.pH.toFixed(2) : '—'}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500">Turbidity: </span>
                        <span className={`font-mono font-bold ${nodeReading?.turbidity > 5.0 ? 'text-rose-600' : 'text-slate-900'}`}>
                          {typeof nodeReading?.turbidity === 'number' ? `${nodeReading.turbidity.toFixed(2)} NTU` : '—'}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500">TDS: </span>
                        <span className={`font-mono font-bold ${nodeReading?.tds > 500 ? 'text-amber-700' : 'text-slate-900'}`}>
                          {typeof nodeReading?.tds === 'number' ? `${Math.round(nodeReading.tds)} ppm` : '—'}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500">Temp: </span>
                        <span className="font-mono font-bold text-slate-900">
                          {typeof nodeReading?.temperature === 'number' ? `${nodeReading.temperature.toFixed(1)} °C` : '—'}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-2">
                      <Link
                        to={`/citizen?nodeId=${encodeURIComponent(n.nodeId)}`}
                        className="text-xs font-bold text-slate-700 hover:text-[#0284C7] hover:underline"
                      >
                        Dashboard →
                      </Link>
                      <Link
                        to={`/citizen/trends?nodeId=${encodeURIComponent(n.nodeId)}`}
                        className="text-xs font-bold text-[#0284C7] hover:underline"
                      >
                        View Trends →
                      </Link>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </CitizenLayout>
  );
}
