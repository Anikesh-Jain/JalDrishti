import { useState, useEffect, useCallback, useRef } from 'react';
import { api } from '../services/api';
import {
  formatReadingsForCsv,
  formatAlertsForCsv,
  downloadCsvFile,
  getReportFilename
} from '../utils/csvExport';

/**
 * useReports: report data retrieval and client-side CSV export.
 * All rows come from the backend reports API (which includes the Source column
 * and probable-cause insight columns). No fabricated fallback data.
 */
export default function useReports() {
  const [readingFilters, setReadingFilters] = useState({
    range: '24h',
    limit: 100,
    nodeId: 'all'
  });
  const [readingsData, setReadingsData] = useState([]);
  const [readingsLoading, setReadingsLoading] = useState(true);
  const [readingsError, setReadingsError] = useState(null);
  const [isExportingReadings, setIsExportingReadings] = useState(false);
  const [exportReadingsSuccess, setExportReadingsSuccess] = useState(null);
  const [exportReadingsError, setExportReadingsError] = useState(null);

  const [alertFilters, setAlertFilters] = useState({
    range: 'all',
    status: 'all',
    parameter: 'all',
    direction: 'all',
    limit: 100,
    nodeId: 'all'
  });
  const [alertsData, setAlertsData] = useState([]);
  const [alertsLoading, setAlertsLoading] = useState(true);
  const [alertsError, setAlertsError] = useState(null);
  const [isExportingAlerts, setIsExportingAlerts] = useState(false);
  const [exportAlertsSuccess, setExportAlertsSuccess] = useState(null);
  const [exportAlertsError, setExportAlertsError] = useState(null);

  const isMountedRef = useRef(true);

  const computeFromTime = (rangeKey) => {
    const now = Date.now();
    switch (rangeKey) {
      case '1h':
        return new Date(now - 60 * 60 * 1000).toISOString();
      case '6h':
        return new Date(now - 6 * 60 * 60 * 1000).toISOString();
      case '24h':
        return new Date(now - 24 * 60 * 60 * 1000).toISOString();
      case '7d':
        return new Date(now - 7 * 24 * 60 * 60 * 1000).toISOString();
      case '30d':
        return new Date(now - 30 * 24 * 60 * 60 * 1000).toISOString();
      case 'all':
      default:
        return null;
    }
  };

  const fetchReadings = useCallback(async (filters = readingFilters) => {
    setReadingsLoading(true);
    setReadingsError(null);
    setExportReadingsSuccess(null);
    setExportReadingsError(null);

    const queryParams = { limit: filters.limit || 100 };
    const fromDate = computeFromTime(filters.range);
    if (fromDate) queryParams.from = fromDate;
    if (filters.nodeId && filters.nodeId !== 'all') queryParams.nodeId = filters.nodeId;

    try {
      const response = await api.reports.getReadings(queryParams);
      if (!isMountedRef.current) return;
      setReadingsData(response && response.success && Array.isArray(response.data) ? response.data : []);
    } catch {
      if (!isMountedRef.current) return;
      setReadingsData([]);
      setReadingsError("Couldn't load readings. Retry.");
    } finally {
      if (isMountedRef.current) setReadingsLoading(false);
    }
  }, [readingFilters]);

  const fetchAlerts = useCallback(async (filters = alertFilters) => {
    setAlertsLoading(true);
    setAlertsError(null);
    setExportAlertsSuccess(null);
    setExportAlertsError(null);

    const queryParams = { limit: filters.limit || 100 };
    const fromDate = computeFromTime(filters.range);
    if (fromDate) queryParams.from = fromDate;
    if (filters.nodeId && filters.nodeId !== 'all') queryParams.nodeId = filters.nodeId;
    if (filters.parameter && filters.parameter !== 'all') queryParams.parameter = filters.parameter;
    if (filters.status && filters.status !== 'all') queryParams.status = filters.status;
    if (filters.direction && filters.direction !== 'all') queryParams.direction = filters.direction;

    try {
      const response = await api.reports.getAlerts(queryParams);
      if (!isMountedRef.current) return;
      setAlertsData(response && response.success && Array.isArray(response.data) ? response.data : []);
    } catch {
      if (!isMountedRef.current) return;
      setAlertsData([]);
      setAlertsError("Couldn't load alerts. Retry.");
    } finally {
      if (isMountedRef.current) setAlertsLoading(false);
    }
  }, [alertFilters]);

  useEffect(() => {
    isMountedRef.current = true;
    fetchReadings(readingFilters);
    return () => { isMountedRef.current = false; };
  }, [readingFilters, fetchReadings]);

  useEffect(() => {
    isMountedRef.current = true;
    fetchAlerts(alertFilters);
    return () => { isMountedRef.current = false; };
  }, [alertFilters, fetchAlerts]);

  const exportReadingsCsv = useCallback(async () => {
    if (readingsData.length === 0) {
      setExportReadingsError('No readings available to export for the selected period.');
      return;
    }
    setIsExportingReadings(true);
    setExportReadingsError(null);
    setExportReadingsSuccess(null);
    try {
      const { csv } = formatReadingsForCsv(readingsData);
      const filename = getReportFilename('readings');
      downloadCsvFile(csv, filename);
      setExportReadingsSuccess({
        count: readingsData.length,
        filename,
        timestamp: new Date().toISOString()
      });
    } catch (err) {
      setExportReadingsError(err.message || 'An error occurred generating the readings CSV.');
    } finally {
      setIsExportingReadings(false);
    }
  }, [readingsData]);

  const exportAlertsCsv = useCallback(async () => {
    if (alertsData.length === 0) {
      setExportAlertsError('No alerts available to export for the selected criteria.');
      return;
    }
    setIsExportingAlerts(true);
    setExportAlertsError(null);
    setExportAlertsSuccess(null);
    try {
      const { csv } = formatAlertsForCsv(alertsData);
      const filename = getReportFilename('alerts');
      downloadCsvFile(csv, filename);
      setExportAlertsSuccess({
        count: alertsData.length,
        filename,
        timestamp: new Date().toISOString()
      });
    } catch (err) {
      setExportAlertsError(err.message || 'An error occurred generating the alerts CSV.');
    } finally {
      setIsExportingAlerts(false);
    }
  }, [alertsData]);

  const updateReadingFilter = (key, value) => {
    setReadingFilters((prev) => ({ ...prev, [key]: value }));
  };

  const updateAlertFilter = (key, value) => {
    setAlertFilters((prev) => ({ ...prev, [key]: value }));
  };

  const refetchAll = () => {
    fetchReadings(readingFilters);
    fetchAlerts(alertFilters);
  };

  return {
    readingFilters,
    updateReadingFilter,
    readingsData,
    readingsLoading,
    readingsError,
    isExportingReadings,
    exportReadingsSuccess,
    exportReadingsError,
    exportReadingsCsv,
    refetchReadings: () => fetchReadings(readingFilters),

    alertFilters,
    updateAlertFilter,
    alertsData,
    alertsLoading,
    alertsError,
    isExportingAlerts,
    exportAlertsSuccess,
    exportAlertsError,
    exportAlertsCsv,
    refetchAlerts: () => fetchAlerts(alertFilters),

    refetchAll
  };
}
