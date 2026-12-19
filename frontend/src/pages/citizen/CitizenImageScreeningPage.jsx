import React, { useState, useEffect, useRef } from 'react';
import CitizenLayout from '../../layouts/CitizenLayout';
import Button from '../../components/common/Button';
import Badge from '../../components/common/Badge';
import DemoBadge from '../../components/common/DemoBadge';
import LoadingState from '../../components/feedback/LoadingState';
import api from '../../services/api';
import { ImageIcon, CheckCircleIcon, XCircleIcon } from '../../components/common/Icons';
import { DEMO_IMAGE_SCREENINGS } from '../../utils/demoData';

/**
 * JalDrishti AI Water Image Screening Page
 *
 * - Uses real Gemini Vision when backend credentials are configured
 * - Falls back to clearly labelled Simulated Screening Mode when GEMINI_API_KEY is missing
 * - Always clears previous results on new uploads, start of analysis, or failure (never shows stale Safe)
 * - Displays mandatory advisory disclaimer that visual analysis cannot prove drinking-water safety
 */
export default function CitizenImageScreeningPage() {
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [providerStatus, setProviderStatus] = useState(null);
  const [history, setHistory] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [isDemoHistory, setIsDemoHistory] = useState(false);
  const previewUrlRef = useRef(null);

  const updatePreviewUrl = (file) => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    if (file) {
      const url = URL.createObjectURL(file);
      previewUrlRef.current = url;
      setPreviewUrl(url);
    } else {
      setPreviewUrl(null);
    }
  };

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
      }
    };
  }, []);

  useEffect(() => {
    let mounted = true;

    async function loadInitialData() {
      const [statusRes, historyRes] = await Promise.allSettled([
        api.imageScreening.getStatus(),
        api.imageScreening.getHistory()
      ]);

      if (!mounted) return;

      if (statusRes.status === 'fulfilled' && statusRes.value?.data) {
        setProviderStatus(statusRes.value.data);
      }

      if (historyRes.status === 'fulfilled') {
        const items = historyRes.value?.data?.items || historyRes.value?.data?.records || [];
        if (Array.isArray(items) && items.length > 0) {
          setHistory(items);
          setIsDemoHistory(false);
        } else {
          setHistory([]);
          setIsDemoHistory(false);
        }
      } else {
        setHistory(DEMO_IMAGE_SCREENINGS);
        setIsDemoHistory(true);
      }

      setLoadingHistory(false);
    }

    loadInitialData();
    return () => {
      mounted = false;
    };
  }, []);

  const handleSelectFile = (file) => {
    if (!file) return;
    setSelectedFile(file);
    updatePreviewUrl(file);
    // Clear previous result and error immediately so stale results are never shown
    setResult(null);
    setError('');
  };

  const handleFileChange = (e) => {
    handleSelectFile(e.target.files?.[0]);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    handleSelectFile(e.dataTransfer.files?.[0]);
  };

  const handleAnalyze = async () => {
    if (!selectedFile) return;

    setAnalyzing(true);
    setError('');
    // Clear previous result before running a new screening request
    setResult(null);

    try {
      const formData = new FormData();
      formData.append('image', selectedFile);

      const res = await api.imageScreening.screen(formData);
      if (res?.data) {
        const d = res.data;
        const classification = d.result || 'Rejected';
        const isSafe = classification === 'Safe';
        const isUnsafe = classification === 'Unsafe';
        const isSimulated = Boolean(d.isSimulated || d.mode === 'simulated' || d.provider === 'mock-vision');

        setResult({
          status: classification,
          confidence: Math.round(Number(d.confidence ?? 0)),
          assessment: isSafe
            ? 'No obvious visible cloudiness or debris detected'
            : isUnsafe
            ? 'Visible turbidity, discoloration, or particulates detected'
            : 'Image rejected: no clear water sample identified',
          isWaterImage: d.isWaterImage !== false,
          isSimulated,
          provider: d.provider || (isSimulated ? 'mock-vision' : 'hosted-vision-gemini'),
          checklist: [
            {
              text: isSafe
                ? 'No visible suspended contamination'
                : isUnsafe
                ? 'Visible turbidity or particulates detected'
                : 'Water sample not detected',
              pass: isSafe
            },
            {
              text: isSafe
                ? 'Clear visual profile'
                : isUnsafe
                ? 'Murky or discolored appearance'
                : 'Upload a clear photo of water',
              pass: isSafe
            },
            {
              text: 'Laboratory or sensor testing still required',
              pass: false
            }
          ],
          advisory:
            d.advisory ||
            'Advisory only. Visual analysis cannot confirm water is safe for drinking. Laboratory or sensor testing is required.',
          preview: previewUrl
        });

        // Refresh screening history from backend
        try {
          const updated = await api.imageScreening.getHistory();
          const items = updated?.data?.items || updated?.data?.records || [];
          if (Array.isArray(items)) {
            setHistory(items);
            setIsDemoHistory(false);
          }
        } catch {
          // Keep current history list if refresh fails
        }
      } else {
        setError('Screening returned an unexpected response. Please try again.');
      }
    } catch (err) {
      setResult(null);
      setError(err?.message || 'Unable to analyze the uploaded image. Please try again.');
    } finally {
      setAnalyzing(false);
    }
  };

  const isSimulatedMode = Boolean(
    providerStatus?.isSimulated || providerStatus?.mode === 'simulated' || providerStatus?.provider === 'mock-vision'
  );

  const getStatusStyles = (status) => {
    if (status === 'Safe') {
      return {
        badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
        dot: 'bg-emerald-500'
      };
    }
    if (status === 'Unsafe') {
      return {
        badge: 'bg-rose-50 text-rose-700 border-rose-200',
        dot: 'bg-rose-500'
      };
    }
    return {
      badge: 'bg-amber-50 text-amber-700 border-amber-200',
      dot: 'bg-amber-500'
    };
  };

  const statusStyles = result ? getStatusStyles(result.status) : null;

  return (
    <CitizenLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-2 border-b border-slate-200">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Image Screening</h1>
            <p className="text-xs text-slate-500 font-medium mt-0.5">
              AI-assisted visual water sample screening (advisory only)
            </p>
          </div>
          {providerStatus && (
            <DemoBadge
              text={isSimulatedMode ? 'Simulated Screening Mode' : 'Live Gemini Vision'}
            />
          )}
        </div>

        {/* Mode Banner */}
        {isSimulatedMode && (
          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 leading-relaxed">
            <strong>Simulated Screening Mode:</strong> Gemini Vision API credentials are not configured in this environment, so screening uses a clearly labelled simulated visual classifier for demonstration. An image can never prove drinking-water safety — laboratory or sensor testing is required.
          </div>
        )}

        {/* Inline Error Banner (never shows stale result) */}
        {error && (
          <div
            role="alert"
            className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 font-medium"
          >
            <strong>Screening Error:</strong> {error}
          </div>
        )}

        {/* 2-Column Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Column: Upload Dropzone (6 cols) */}
          <div className="lg:col-span-6 p-6 rounded-2xl bg-white border border-slate-200 shadow-card flex flex-col justify-between">
            <div>
              <h3 className="text-base font-bold text-slate-900">Upload Water Sample Image</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Upload a photograph of your drinking or surface water sample for visual turbidity screening.
              </p>
            </div>

            {/* Dropzone Box */}
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={handleDrop}
              className="my-6 p-8 border-2 border-dashed border-slate-200 hover:border-cyan-400 rounded-2xl bg-slate-50 text-center transition-colors flex flex-col items-center justify-center cursor-pointer"
              onClick={() => document.getElementById('water-img-input')?.click()}
            >
              <input
                id="water-img-input"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileChange}
                className="hidden"
              />

              <div className="w-14 h-14 rounded-2xl bg-cyan-50 text-cyan-600 flex items-center justify-center mb-3 shadow-xs">
                <ImageIcon className="w-7 h-7 text-cyan-600" />
              </div>

              <p className="text-xs font-bold text-slate-800">
                {selectedFile ? selectedFile.name : 'Upload Water Sample Image'}
              </p>
              <p className="text-[11px] text-slate-400 mt-1">
                Drag and drop an image or click to select
              </p>
              <span className="text-[10px] text-slate-400 mt-2 block">
                JPG, PNG, WebP (Max 5MB)
              </span>

              {previewUrl && (
                <div className="mt-4 w-24 h-24 rounded-xl overflow-hidden border border-slate-200 shadow-xs">
                  <img src={previewUrl} alt="Selected preview" className="w-full h-full object-cover" />
                </div>
              )}
            </div>

            {/* Upload Button */}
            <div>
              <Button
                variant="primary"
                size="md"
                onClick={handleAnalyze}
                disabled={!selectedFile || analyzing}
                loading={analyzing}
                className="w-full text-xs font-bold bg-[#0284C7] hover:bg-[#0369A1] py-3 rounded-xl shadow-xs"
              >
                {analyzing
                  ? isSimulatedMode
                    ? 'Running Simulated Screening...'
                    : 'Screening with Gemini Vision...'
                  : isSimulatedMode
                  ? 'Upload Image & Run Simulated Screening'
                  : 'Upload Image & Run AI Analysis'}
              </Button>
            </div>
          </div>

          {/* Right Column: Analysis Result Card (6 cols) */}
          <div className="lg:col-span-6 p-6 rounded-2xl bg-white border border-slate-200 shadow-card flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-slate-900">Analysis Result</h3>
                  <p className="text-xs text-slate-500 mt-0.5">Automated visual screening classification</p>
                </div>
                {result?.isSimulated && (
                  <DemoBadge text="Simulated Result" />
                )}
              </div>
            </div>

            {result ? (
              <div className="my-4 space-y-4">
                <div className="flex items-start gap-4">
                  {/* Thumbnail Preview */}
                  <div className="w-24 h-24 rounded-2xl overflow-hidden border border-slate-200 shadow-xs shrink-0 bg-slate-100">
                    <img
                      src={result.preview || '/images/sample-water.jpg'}
                      alt="Analyzed sample"
                      className="w-full h-full object-cover"
                    />
                  </div>

                  {/* Status & Assessment */}
                  <div className="space-y-1.5 flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${statusStyles.badge}`}
                      >
                        <span className={`w-2 h-2 rounded-full ${statusStyles.dot}`} />
                        <span>{result.status}</span>
                      </span>
                    </div>

                    <p className="text-xs font-bold text-slate-800 leading-snug">
                      {result.assessment}
                    </p>

                    <p className="text-xs text-slate-500">
                      Confidence: <strong className="text-slate-900 font-mono">{result.confidence}%</strong>
                    </p>
                  </div>
                </div>

                {/* Checklist items */}
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100 space-y-2">
                  {result.checklist.map((item, idx) => (
                    <div key={idx} className="flex items-center gap-2.5 text-xs">
                      {item.pass ? (
                        <CheckCircleIcon className="w-4 h-4 text-emerald-600 shrink-0" />
                      ) : (
                        <XCircleIcon className="w-4 h-4 text-rose-600 shrink-0" />
                      )}
                      <span className="font-medium text-slate-700">{item.text}</span>
                    </div>
                  ))}
                </div>

                {/* Backend Advisory */}
                <div className="p-3 rounded-xl bg-sky-50 border border-sky-100 text-[11px] text-slate-700 leading-relaxed">
                  {result.advisory}
                </div>
              </div>
            ) : (
              <div className="my-10 p-6 rounded-2xl bg-slate-50 border border-dashed border-slate-200 text-center space-y-2">
                <p className="text-xs font-bold text-slate-700">
                  {analyzing ? 'Analyzing uploaded image...' : 'No screening result yet'}
                </p>
                <p className="text-[11px] text-slate-500">
                  {analyzing
                    ? 'Please wait while the image is processed.'
                    : 'Select a water sample image and run screening to view results here.'}
                </p>
              </div>
            )}

            {/* Mandatory Disclaimer */}
            <div className="pt-3 border-t border-slate-100">
              <p className="text-[11px] text-slate-500 italic leading-relaxed">
                Advisory only. A photograph cannot prove water is safe for drinking. Please verify with laboratory or calibrated sensor testing.
              </p>
            </div>
          </div>
        </div>

        {/* Screening History Table */}
        <div className="p-6 rounded-2xl bg-white border border-slate-200 shadow-card">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-base font-bold text-slate-900">Historical Screening Log</h3>
            {(isDemoHistory || isSimulatedMode) && <DemoBadge text="Simulated Log" />}
          </div>
          {loadingHistory ? (
            <div className="py-8 flex justify-center">
              <LoadingState message="Loading past screening records..." />
            </div>
          ) : history.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-400 uppercase tracking-wider text-[10px]">
                    <th className="py-2.5">Date</th>
                    <th className="py-2.5">Classification</th>
                    <th className="py-2.5">Confidence</th>
                    <th className="py-2.5">Mode</th>
                    <th className="py-2.5">Advisory</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {history.map((rec) => {
                    const recIsSimulated = Boolean(
                      rec.isDemo ||
                      isSimulatedMode ||
                      String(rec.advisory || '').includes('[Simulated Screening]')
                    );
                    return (
                      <tr key={rec.id} className="hover:bg-slate-50">
                        <td className="py-3 text-slate-600 font-mono whitespace-nowrap">
                          {new Date(rec.timestamp || rec.createdAt).toLocaleString()}
                        </td>
                        <td className="py-3">
                          <Badge
                            variant={rec.result === 'Safe' ? 'safe' : rec.result === 'Caution' ? 'caution' : 'unsafe'}
                            size="sm"
                          >
                            {rec.result}
                          </Badge>
                        </td>
                        <td className="py-3 font-mono font-bold text-slate-800 whitespace-nowrap">
                          {typeof rec.confidence === 'number' ? `${rec.confidence.toFixed(1)}%` : '—'}
                        </td>
                        <td className="py-3 text-slate-500 uppercase tracking-wider text-[10px] whitespace-nowrap">
                          {recIsSimulated ? 'Simulated' : 'Gemini Vision'}
                        </td>
                        <td className="py-3 text-slate-600 max-w-md truncate" title={rec.advisory || ''}>
                          {rec.advisory || rec.assessment || '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="py-8 text-center text-xs text-slate-400">
              No previous image screenings submitted. Upload an image above to record your first sample.
            </div>
          )}
        </div>
      </div>
    </CitizenLayout>
  );
}
