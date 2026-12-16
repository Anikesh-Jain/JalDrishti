import React, { useCallback, useEffect, useState } from 'react';
import AdminLayout from '../../layouts/AdminLayout';
import api from '../../services/api';

export default function AdminInquiriesPage() {
  const [inquiries, setInquiries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.contact.getInquiries({ limit: 50 });
      setInquiries(Array.isArray(res?.data) ? res.data : []);
    } catch {
      setInquiries([]);
      setError("Couldn't load inquiries. Retry.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const setStatus = async (id, status) => {
    setBusyId(id);
    try {
      await api.contact.updateStatus(id, { status });
      await load();
    } catch {
      // surfaced on next load
    } finally {
      setBusyId(null);
    }
  };

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="pb-3 border-b border-slate-200">
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Contact inquiries</h1>
          <p className="text-xs text-slate-500 mt-0.5">Public inquiries submitted through the contact form</p>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center justify-between">
            <span>{error}</span>
            <button onClick={load} className="font-bold underline">Retry</button>
          </div>
        )}

        {loading && inquiries.length === 0 ? (
          <p className="text-xs text-slate-400">Loading inquiries…</p>
        ) : inquiries.length === 0 ? (
          <p className="text-xs text-slate-400">No inquiries submitted yet.</p>
        ) : (
          <ul className="space-y-3">
            {inquiries.map((inq) => (
              <li key={inq._id || inq.id} className="p-4 rounded-xl bg-white border border-slate-200">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-bold text-slate-900">{inq.name}</span>
                  <span className="text-slate-500">{inq.email}</span>
                  <span className="ml-auto px-2 py-0.5 rounded-full border border-slate-200 text-slate-600">{inq.status}</span>
                </div>
                {inq.subject && <p className="mt-1 text-xs font-semibold text-slate-700">{inq.subject}</p>}
                <p className="mt-1 text-xs text-slate-600">{inq.message}</p>
                <div className="mt-2 flex items-center gap-2">
                  <button
                    onClick={() => setStatus(inq._id || inq.id, 'In Progress')}
                    disabled={busyId === (inq._id || inq.id)}
                    className="px-2.5 py-1 text-[11px] font-semibold rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                  >
                    Mark in progress
                  </button>
                  <button
                    onClick={() => setStatus(inq._id || inq.id, 'Resolved')}
                    disabled={busyId === (inq._id || inq.id)}
                    className="px-2.5 py-1 text-[11px] font-semibold rounded-lg border border-emerald-200 text-emerald-700 hover:bg-emerald-50 disabled:opacity-50"
                  >
                    Mark resolved
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </AdminLayout>
  );
}
