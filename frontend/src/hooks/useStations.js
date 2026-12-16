import { useCallback, useEffect, useState } from 'react';
import { api } from '../services/api';

export default function useStations(intervalMs = 30000) {
  const [stations, setStations] = useState([]);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const res = await api.public.overview();
      setStations(res.stations);
      setError(null);
    } catch {
      setError("Couldn't load readings.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const id = setInterval(() => { if (!document.hidden) load(); }, intervalMs);
    return () => clearInterval(id);
  }, [load, intervalMs]);

  return { stations, error, loading, refresh: load };
}
