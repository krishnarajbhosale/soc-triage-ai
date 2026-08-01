import { useCallback, useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { ArrowLeft, Server, BookOpen, ShieldAlert, ListChecks } from 'lucide-react';
import { getIncident } from '../utils/api.js';
import { SEVERITY_BADGE, classificationBadge, statusDot } from '../utils/colors.js';

const RISK_BADGE = {
  Critical: SEVERITY_BADGE.Critical,
  High: SEVERITY_BADGE.High,
  Medium: SEVERITY_BADGE.Medium,
  Low: SEVERITY_BADGE.Low,
  None: 'bg-slate-500/15 text-slate-400 ring-1 ring-inset ring-slate-500/30',
};
const riskBadge = (r) => RISK_BADGE[r] || RISK_BADGE.None;
const severityBadge = (s) => SEVERITY_BADGE[s] || SEVERITY_BADGE.Low;

function fmt(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString();
}

function IncidentDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [incident, setIncident] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setIncident(await getIncident(id));
    } catch (err) {
      setError(err.response?.data?.error || err.message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  if (loading) {
    return <p className="py-12 text-center text-slate-500">Loading...</p>;
  }
  if (error) {
    return <p className="py-12 text-center text-red-400">{error}</p>;
  }
  if (!incident) return null;

  const triage = incident.triage || {};
  const alerts = incident.alert_ids || [];
  const techniques = triage.mitre_techniques || [];

  return (
    <div>
      <Link
        to="/incidents"
        className="inline-flex items-center gap-2 text-sm text-slate-400 transition-colors hover:text-accent"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Incidents
      </Link>

      {/* Header */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Server className="h-6 w-6 text-accent" />
          <div>
            <h1 className="text-2xl font-semibold text-slate-100">
              {incident.hostname || incident.source_ip || 'Incident'}
            </h1>
            <p className="text-xs text-slate-500">
              {alerts.length} correlated alert{alerts.length === 1 ? '' : 's'} · {fmt(incident.first_seen)} → {fmt(incident.last_seen)}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {triage.classification && (
            <span
              className={`inline-flex rounded-md px-2.5 py-1 text-xs font-medium ${classificationBadge(
                triage.classification
              )}`}
            >
              {triage.classification}
            </span>
          )}
          <span
            className={`inline-flex rounded-md px-2.5 py-1 text-xs font-medium ${riskBadge(
              triage.risk
            )}`}
          >
            {triage.risk || 'None'} risk
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-md border border-card-border px-2.5 py-1 text-xs text-slate-300">
            <span className={`h-2 w-2 rounded-full ${statusDot(incident.status)}`} />
            {incident.status || 'Open'}
          </span>
        </div>
      </div>

      {/* Attack narrative — prominent */}
      <div className="mt-6 rounded-xl border border-accent/30 bg-accent/5 p-5">
        <div className="flex items-center gap-2 text-accent">
          <BookOpen className="h-5 w-5" />
          <h2 className="text-sm font-semibold uppercase tracking-wide">Attack Narrative</h2>
        </div>
        <p className="mt-3 text-[15px] leading-relaxed text-slate-100">
          {triage.attack_narrative || 'No narrative available.'}
        </p>
        {techniques.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-1.5">
            {techniques.map((t) => (
              <span
                key={t.technique_id}
                title={t.tactic || ''}
                className="inline-flex items-center gap-1 rounded-full bg-accent/15 px-2.5 py-0.5 font-mono text-xs font-medium text-accent"
              >
                {t.technique_id}
                {t.technique_name ? <span className="font-sans text-accent/80">· {t.technique_name}</span> : null}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Summary + recommendations */}
      <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="rounded-xl border border-card-border bg-card p-5 lg:col-span-2">
          <div className="flex items-center gap-2 text-slate-300">
            <ShieldAlert className="h-4 w-4" />
            <h3 className="text-sm font-semibold">Summary</h3>
          </div>
          <p className="mt-2 text-sm leading-relaxed text-slate-300">
            {triage.summary || '—'}
          </p>
          {typeof triage.confidence === 'number' && (
            <div className="mt-4">
              <div className="mb-1 flex items-center justify-between text-xs text-slate-400">
                <span>Confidence</span>
                <span>{triage.confidence}%</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-card-border">
                <div className="h-full rounded-full bg-accent" style={{ width: `${triage.confidence}%` }} />
              </div>
            </div>
          )}
        </div>
        <div className="rounded-xl border border-card-border bg-card p-5">
          <div className="flex items-center gap-2 text-slate-300">
            <ListChecks className="h-4 w-4" />
            <h3 className="text-sm font-semibold">Recommendations</h3>
          </div>
          {triage.recommendations?.length ? (
            <ul className="mt-2 space-y-2 text-sm text-slate-300">
              {triage.recommendations.map((r, i) => (
                <li key={i} className="flex gap-2">
                  <span className="text-accent">•</span>
                  <span>{r}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-slate-500">—</p>
          )}
        </div>
      </div>

      {/* Member alerts */}
      <h3 className="mt-8 text-sm font-semibold uppercase tracking-wide text-slate-400">
        Underlying Alerts ({alerts.length})
      </h3>
      <div className="mt-3 overflow-hidden rounded-xl border border-card-border bg-card">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-card-border text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wider text-slate-500">
                <th className="px-4 py-3 font-medium">#</th>
                <th className="px-4 py-3 font-medium">Time</th>
                <th className="px-4 py-3 font-medium">Severity</th>
                <th className="px-4 py-3 font-medium">Alert</th>
                <th className="px-4 py-3 font-medium">Rule</th>
                <th className="px-4 py-3 font-medium">Source IP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-card-border">
              {alerts.map((a, i) => (
                <tr
                  key={a._id}
                  onClick={() => navigate(`/alert/${a._id}`)}
                  className="cursor-pointer transition-colors hover:bg-card-border/30"
                >
                  <td className="px-4 py-3 text-xs text-slate-500">{i + 1}</td>
                  <td className="px-4 py-3 text-xs text-slate-400">
                    {fmt(a.timestamp || a.createdAt)}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex rounded-md px-2 py-0.5 text-xs font-medium ${severityBadge(
                        a.severity
                      )}`}
                    >
                      {a.severity || 'Low'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-200">{a.title || 'Untitled alert'}</td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-400">{a.rule_id || '—'}</td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-300">{a.source_ip || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export default IncidentDetail;
