import { useState, useEffect, useCallback } from 'react';
import api from '../services/api';

/**
 * useSensorNodes: registered station metadata for the map view.
 * No fabricated fallback — errors surface as a retryable state.
 */
export default function useSensorNodes() {
  const [nodes, setNodes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const fetchMapData = useCallback(async (isManualRefresh = false) => {
    if (isManualRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);

    try {
      const nodesRes = await api.nodes.getAll();
      const rawNodes = Array.isArray(nodesRes?.data) ? nodesRes.data : [];

      const validatedNodes = rawNodes.map((n) => {
        const lat = n.location?.latitude;
        const lng = n.location?.longitude;
        const validCoords =
          typeof lat === 'number' && !isNaN(lat) && lat >= -90 && lat <= 90 &&
          typeof lng === 'number' && !isNaN(lng) && lng >= -180 && lng <= 180;
        return { ...n, hasValidLocation: validCoords };
      });

      setNodes(validatedNodes);
    } catch {
      setNodes([]);
      setError("Couldn't load stations. Retry.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchMapData(false);
  }, [fetchMapData]);

  return {
    nodes,
    loading,
    refreshing,
    error,
    refetch: () => fetchMapData(true)
  };
}
