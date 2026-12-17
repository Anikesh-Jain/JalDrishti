import { useEffect, useState } from 'react';
import { api } from '../services/api';

export default function useInsights(intervalMs = 60000) {
  const [insights, setInsights] = useState({});
  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const res = await api.insight.all();
        if (alive) setInsights(res.insights || {});
      } catch {
        /* keep the last insights; the readings UI shows its own error */
      }
    };
    load();
    const id = setInterval(() => { if (!document.hidden) load(); }, intervalMs);
    return () => { alive = false; clearInterval(id); };
  }, [intervalMs]);
  return insights;
}
