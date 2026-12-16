import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { MapContainer, TileLayer } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import CitizenLayout from '../../layouts/CitizenLayout';
import SensorNodeMarker from '../../components/map/SensorNodeMarker';
import Button from '../../components/common/Button';
import LoadingState from '../../components/feedback/LoadingState';
import SourceChip from '../../components/common/SourceChip';
import useStations from '../../hooks/useStations';
import { useAlertContext } from '../../context/AlertContext';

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

function stationStatus(station) {
  if (!station) return 'Offline';
  if (station.status === 'Offline') return 'Offline';
  return station.latest?.overallStatus || 'Safe';
}

/**
 * Station map: geospatial view of the supply points with server-computed statuses.
 */
export default function CitizenMapPage() {
  const { stations, loading, error, refresh } = useStations(60000);
  const { activeAlerts } = useAlertContext();

  const alertsByNode = useMemo(() => {
    const map = {};
    activeAlerts.forEach((a) => {
      map[a.nodeId] = (map[a.nodeId] || 0) + 1;
    });
    return map;
  }, [activeAlerts]);

  const indoreCenter = [22.7196, 75.8577];

  return (
    <CitizenLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Station Map</h1>
            <p className="text-xs text-slate-500 font-medium mt-0.5">
              Supply point locations and current server-computed statuses across Indore
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs font-semibold">
            {['Safe', 'Caution', 'Unsafe', 'Offline'].map((s) => (
              <div key={s} className="flex items-center gap-1.5">
                <span className={`w-2.5 h-2.5 rounded-full ${STATUS_DOT[s]}`} />
                <span className="text-slate-700">{s}</span>
              </div>
            ))}
            <SourceChip source={stations[0]?.latest?.source} />
            <Button variant="outline" size="sm" onClick={refresh} className="text-xs ml-2 border-slate-200">
              ↻ Refresh Map
            </Button>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center justify-between">
            <span>Couldn't load readings. Retry.</span>
            <button onClick={refresh} className="font-bold underline">Retry</button>
          </div>
        )}

        {loading && stations.length === 0 ? (
          <div className="h-[520px] flex items-center justify-center bg-white rounded-2xl border border-slate-200">
            <LoadingState message="Loading station coordinates and map layer..." />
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
              {stations.map((station) => (
                <SensorNodeMarker
                  key={station.nodeId}
                  node={{
                    nodeId: station.nodeId,
                    name: station.name,
                    location: station.location,
                    status: stationStatus(station) === 'Offline' ? 'Offline' : 'Online'
                  }}
                  latestReading={station.latest}
                  activeAlertsCount={alertsByNode[station.nodeId] || 0}
                />
              ))}
            </MapContainer>
          </div>
        )}

        <div className="p-6 rounded-2xl bg-white border border-slate-200 shadow-card">
          <h3 className="text-base font-bold text-slate-900">Station directory</h3>
          <p className="text-xs text-slate-500">Supply points currently reporting to the backend</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-4">
            {stations.map((s) => {
              const st = stationStatus(s);
              return (
                <div key={s.nodeId} className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2 flex flex-col justify-between">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-bold text-slate-900 truncate" title={s.name}>{s.name || s.nodeId}</span>
                      <span className={`inline-flex items-center gap-1.5 text-xs font-bold shrink-0 ${STATUS_TEXT[st]}`}>
                        <span className={`w-2 h-2 rounded-full ${STATUS_DOT[st]}`} aria-hidden="true" />
                        {st}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 leading-tight">{s.location?.address || 'Indore supply point'}</p>
                  </div>
                  <div className="pt-2 border-t border-slate-200/60 text-[11px]">
                    <div className="text-[10px] text-slate-500">
                      Coords: <span className="font-mono">{s.location?.latitude?.toFixed(4)}, {s.location?.longitude?.toFixed(4)}</span>
                    </div>
                    <div className="flex items-center justify-between mt-1">
                      <span className="text-slate-600 font-medium">Turbidity:</span>
                      <span className={`font-mono font-bold ${st === 'Unsafe' ? 'text-red-700' : 'text-slate-900'}`}>
                        {typeof s.latest?.turbidity === 'number' ? `${s.latest.turbidity.toFixed(2)} NTU` : '—'}
                      </span>
                    </div>
                    <Link
                      to={`/citizen/trends?nodeId=${encodeURIComponent(s.nodeId)}`}
                      className="text-xs font-bold text-[#0284C7] hover:underline block pt-2"
                    >
                      View telemetry trends →
                    </Link>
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
