import { useState, useEffect, useCallback, useRef } from 'react';
import { api } from '../services/api';

const DEFAULT_POLL_INTERVAL_MS = 30000; // 30 seconds
const DEFAULT_STALE_AFTER_MS = 300000;   // 5 minutes

function getNumericConfig(val, fallback) {
  const parsed = Number(val);
  return !isNaN(parsed) && parsed > 0 ? parsed : fallback;
}

const POLL_INTERVAL_MS = getNumericConfig(
  import.meta.env.VITE_MONITORING_POLL_INTERVAL_MS,
  DEFAULT_POLL_INTERVAL_MS
);

const STALE_AFTER_MS = getNumericConfig(
  import.meta.env.VITE_MONITORING_STALE_AFTER_MS,
  DEFAULT_STALE_AFTER_MS
);

/**
 * useLiveMonitoring: latest authenticated telemetry with controlled polling.
 * The browser never invents readings — on failure it surfaces a retryable error.
 */
export default function useLiveMonitoring(options = {}) {
  const pollInterval = getNumericConfig(options.pollInterval, POLL_INTERVAL_MS);
  const staleThreshold = getNumericConfig(options.staleThreshold, STALE_AFTER_MS);
  const enabled = options.enabled !== undefined ? Boolean(options.enabled) : true;

  const [reading, setReading] = useState(null);
  const [activeAlerts, setActiveAlerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [isStale, setIsStale] = useState(false);
  const [dataAgeMs, setDataAgeMs] = useState(null);

  const isFetchingRef = useRef(false);
  const isMountedRef = useRef(true);
  const readingRef = useRef(reading);

  useEffect(() => {
    readingRef.current = reading;
  }, [reading]);

  const evaluateFreshness = useCallback(
    (currentReading) => {
      const targetReading = currentReading || readingRef.current;
      if (!targetReading || !targetReading.timestamp) {
        setIsStale(false);
        setDataAgeMs(null);
        return false;
      }
      const readingTime = new Date(targetReading.timestamp).getTime();
      if (isNaN(readingTime)) {
        setIsStale(false);
        setDataAgeMs(null);
        return false;
      }
      const age = Math.max(0, Date.now() - readingTime);
      setDataAgeMs(age);
      const stale = age > staleThreshold;
      setIsStale(stale);
      return stale;
    },
    [staleThreshold]
  );

  const executeFetch = useCallback(
    async (isManualRefresh = false) => {
      if (isFetchingRef.current) return;
      isFetchingRef.current = true;
      if (isManualRefresh) setRefreshing(true);

      try {
        const [readingRes, alertsRes] = await Promise.allSettled([
          api.citizen.getLatestReading(),
          api.citizen.getActiveAlerts()
        ]);

        if (!isMountedRef.current) return;

        if (readingRes.status === 'fulfilled' && readingRes.value?.success && readingRes.value.data) {
          setReading(readingRes.value.data);
          setLastUpdated(new Date());
          setError(null);
          evaluateFreshness(readingRes.value.data);
        } else {
          setReading(null);
          setError("Couldn't load readings. Retry.");
        }

        if (alertsRes.status === 'fulfilled' && alertsRes.value?.success && Array.isArray(alertsRes.value.data)) {
          setActiveAlerts(alertsRes.value.data);
        } else {
          setActiveAlerts([]);
        }
      } catch {
        if (!isMountedRef.current) return;
        setReading(null);
        setError("Couldn't load readings. Retry.");
      } finally {
        if (isMountedRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
        isFetchingRef.current = false;
      }
    },
    [evaluateFreshness]
  );

  const refresh = useCallback(() => executeFetch(true), [executeFetch]);

  useEffect(() => {
    isMountedRef.current = true;
    executeFetch(false);

    if (!enabled) {
      return () => { isMountedRef.current = false; };
    }

    const pollTimerId = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      executeFetch(false);
    }, pollInterval);

    const freshnessTimerId = setInterval(() => {
      if (isMountedRef.current) evaluateFreshness();
    }, 10000);

    return () => {
      isMountedRef.current = false;
      clearInterval(pollTimerId);
      clearInterval(freshnessTimerId);
    };
  }, [executeFetch, evaluateFreshness, enabled, pollInterval]);

  return {
    reading,
    activeAlerts,
    loading,
    refreshing,
    error,
    lastUpdated,
    isStale,
    dataAgeMs,
    refresh,
    pollingEnabled: enabled,
    pollInterval,
    staleThreshold
  };
}
