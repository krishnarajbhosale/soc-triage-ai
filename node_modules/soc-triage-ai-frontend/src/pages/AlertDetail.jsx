import { useCallback, useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  ArrowLeft,
  ThumbsUp,
  ThumbsDown,
  Save,
  ShieldAlert,
  Loader2,
} from 'lucide-react';
import { getAlert, updateAlert } from '../utils/api.js';
import {
  severityBadge,
  classificationBadge,
  STATUS_BORDER,
  STATUSES,
} from '../utils/colors.js';

function confidenceStroke(value) {
  if (value >= 75) return 'stroke-green-400';
  if (value >= 50) return 'stroke-yellow-400';
  if (value >= 25) return 'stroke-orange-400';
  return 'stroke-red-400';
}

function formatTimestamp(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString();
}

function ConfidenceRing({ value = 0 }) {
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (Math.max(0, Math.min(100, value)) / 100) * circumference;

  return (
    <div className="relative h-32 w-32 shrink-0">
      <svg className="h-32 w-32 -rotate-90" viewBox="0 0 120 120">
        <circle
          cx="60"
          cy="60"
          r={radius}
          fill="none"
          strokeWidth="10"
          className="stroke-card-border"
        />
        <circle
          cx="60"
          cy="60"
          r={radius}
          fill="none"
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className={confidenceStroke(value)}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-2xl font-semibold text-slate-100">{value}%</span>
        <span className="text-[10px] uppercase tracking-wider text-slate-500">
          Confidence
        </span>
      </div>
    </div>
  );
}

function MetaItem({ label, value, mono }) {
  return (
    <div>
      <p className="text-xs uppercase tracking-wider text-slate-500">{label}</p>
      <p className={`mt-0.5 text-sm text-slate-200 ${mono ? 'font-mono' : ''}`}>
        {value || '—'}
      </p>
    </div>
  );
}

function Card({ title, children, className = '' }) {
  return (
    <div className={`rounded-xl border border-card-border bg-card p-5 ${className}`}>
      {title && (
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-slate-400">
          {title}
        </h2>
      )}
      {children}
    </div>
  );
}

function AlertDetail() {
  const { id } = useParams();

  const [alert, setAlert] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [status, setStatus] = useState('Open');
  const [notes, setNotes] = useState('');
  const [feedback, setFeedback] = useState(null);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState(null);

  const loadAlert = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getAlert(id);
      setAlert(data);
      setStatus(data.status || 'Open');
      setNotes(data.analyst_notes || '');
      setFeedback(data.analyst_feedback || null);
    } catch (err) {
      setError(err.response?.data?.error || err.message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadAlert();
  }, [loadAlert]);

  const patch = useCallback(
    async (updates) => {
      setSaving(true);
      setError(null);
      try {
        const data = await updateAlert(id, updates);
        setAlert(data);
        setStatus(data.status || 'Open');
        setNotes(data.analyst_notes || '');
        setFeedback(data.analyst_feedback || null);
        setSavedAt(new Date());
      } catch (err) {
        setError(err.response?.data?.error || err.message);
      } finally {
        setSaving(false);
      }
    },
    [id]
  );

  const handleSave = () => patch({ status, analyst_notes: notes });
  const handleFeedback = (value) => {
    const next = feedback === value ? null : value;
    setFeedback(next);
    patch({ analyst_feedback: next });
  };

  if (loading) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-2 text-slate-400">
        <Loader2 className="h-6 w-6 animate-spin" />
        <span>Loading...</span>
      </div>
    );
  }

  if (error && !alert) {
    return (
      <div>
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-sm text-accent hover:text-accent-dim"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Dashboard
        </Link>
        <p className="mt-4 text-red-400">{error}</p>
      </div>
    );
  }

  const triage = alert.triage || {};
  const mitre = triage.mitre || {};
  const recommendations = triage.recommendations || [];

  return (
    <div>
      <Link
        to="/"
        className="inline-flex items-center gap-2 text-sm text-accent hover:text-accent-dim"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Dashboard
      </Link>

      {/* Header */}
      <div className="mt-4 flex flex-col gap-5 rounded-xl border border-card-border bg-card p-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex rounded-md px-2 py-0.5 text-xs font-medium ${severityBadge(
                alert.severity
              )}`}
            >
              {alert.severity || 'Low'}
            </span>
            {triage.classification && (
              <span
                className={`inline-flex rounded-md px-2 py-0.5 text-xs font-medium ${classificationBadge(
                  triage.classification
                )}`}
              >
                {triage.classification}
              </span>
            )}
          </div>

          <h1 className="mt-3 flex items-center gap-2 text-2xl font-semibold text-slate-100">
            <ShieldAlert className="h-6 w-6 text-accent" />
            {alert.title || 'Untitled alert'}
          </h1>

          <div className="mt-4 grid grid-cols-2 gap-x-8 gap-y-3 sm:grid-cols-4">
            <MetaItem label="Source IP" value={alert.source_ip} mono />
            <MetaItem label="Hostname" value={alert.hostname} />
            <MetaItem label="Rule ID" value={alert.rule_id} mono />
            <MetaItem
              label="Timestamp"
              value={formatTimestamp(alert.timestamp || alert.createdAt)}
            />
          </div>
        </div>

        <ConfidenceRing value={triage.confidence ?? 0} />
      </div>

      {/* 2-column grid */}
      <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card title="AI Analysis">
          <p className="text-sm leading-relaxed text-slate-300">
            {triage.summary || 'No AI summary available for this alert.'}
          </p>
        </Card>

        <Card title="MITRE ATT&CK">
          {mitre.technique_id ? (
            <div>
              <p className="font-mono text-3xl font-semibold text-accent">
                {mitre.technique_id}
              </p>
              <p className="mt-2 text-base text-slate-200">
                {mitre.technique_name || '—'}
              </p>
              <p className="mt-1 text-sm text-slate-400">
                Tactic: {mitre.tactic || '—'}
              </p>
            </div>
          ) : (
            <p className="text-sm text-slate-500">No MITRE mapping available.</p>
          )}
        </Card>

        <Card title="Recommended Actions" className="lg:col-span-2">
          {recommendations.length > 0 ? (
            <ol className="space-y-2">
              {recommendations.map((rec, i) => (
                <li key={i} className="flex gap-3 text-sm text-slate-300">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent/15 text-xs font-semibold text-accent">
                    {i + 1}
                  </span>
                  <span className="pt-0.5">{rec}</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-sm text-slate-500">No recommendations available.</p>
          )}
        </Card>

        {/* Analyst Panel */}
        <div className="lg:col-span-2">
          <Card title="Analyst Panel">
            <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
              <div>
                <label className="text-xs uppercase tracking-wider text-slate-500">
                  Status
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                  className={`mt-1.5 w-full rounded-lg border border-l-4 border-card-border bg-background px-3 py-2 text-sm text-slate-200 outline-none transition-colors focus:border-accent/60 ${
                    STATUS_BORDER[status] || 'border-l-slate-500'
                  }`}
                >
                  {STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-2">
                <label className="text-xs uppercase tracking-wider text-slate-500">
                  Analyst Notes
                </label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={4}
                  placeholder="Add investigation notes…"
                  className="mt-1.5 w-full resize-y rounded-lg border border-card-border bg-background px-3 py-2 text-sm text-slate-200 placeholder-slate-500 outline-none transition-colors focus:border-accent/60"
                />
              </div>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <span className="text-xs uppercase tracking-wider text-slate-500">
                  AI verdict
                </span>
                <button
                  type="button"
                  onClick={() => handleFeedback('correct')}
                  className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium transition-colors ${
                    feedback === 'correct'
                      ? 'border-green-500/50 bg-green-500/15 text-green-400'
                      : 'border-card-border text-slate-300 hover:border-green-500/40 hover:text-green-400'
                  }`}
                >
                  <ThumbsUp className="h-4 w-4" />
                  Correct
                </button>
                <button
                  type="button"
                  onClick={() => handleFeedback('incorrect')}
                  className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium transition-colors ${
                    feedback === 'incorrect'
                      ? 'border-red-500/50 bg-red-500/15 text-red-400'
                      : 'border-card-border text-slate-300 hover:border-red-500/40 hover:text-red-400'
                  }`}
                >
                  <ThumbsDown className="h-4 w-4" />
                  Incorrect
                </button>
              </div>

              <div className="flex items-center gap-3">
                {savedAt && !saving && (
                  <span className="text-xs text-slate-500">
                    Saved {savedAt.toLocaleTimeString()}
                  </span>
                )}
                {error && <span className="text-xs text-red-400">{error}</span>}
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={saving}
                  className="inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-slate-900 transition-colors hover:bg-accent-dim disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {saving ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4" />
                  )}
                  Save
                </button>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

export default AlertDetail;
