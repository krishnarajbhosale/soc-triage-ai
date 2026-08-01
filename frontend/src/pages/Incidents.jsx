import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Layers, RefreshCw, Server } from 'lucide-react';
import { getIncidents } from '../utils/api.js';
import { SEVERITY_BADGE, classificationBadge, statusDot } from '../utils/colors.js';

const RISK_BADGE = {
  Critical: SEVERITY_BADGE.Critical,
  High: SEVERITY_BADGE.High,
  Medium: SEVERITY_BADGE.Medium,
  Low: SEVERITY_BADGE.Low,
  None: 'bg-slate-500/15 text-slate-400 ring-1 ring-inset ring-slate-500/30',
};
const riskBadge = (r) => RISK_BADGE[r] || RISK_BADGE.None;

function fmt(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString();
}

function timeRange(first, last) {
  if (!first && !last) return '—';
  const f = fmt(first);
  const l = fmt(last);
  return f === l ? f : `${f} → ${l}`;
}

function Incidents() {
  const navigate = useNavigate();
  const [incidents, setIncidents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getIncidents();
      setIncidents(res?.incidents || []);
    } catch (err) {
      setError(err.response?.data?.error || err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  return (
    <div>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Layers className="h-6 w-6 text-accent" />
          <h1 className="text-2xl font-semibold text-slate-100">Incidents</h1>
          <span className="rounded-full bg-card-border/50 px-2.5 py-0.5 text-xs font-medium text-slate-400">
            {incidents.length}
          </span>
        </div>
        <button
          type="button"
          onClick={fetchData}
          className="inline-flex items-center gap-2 rounded-lg border border-card-border bg-card px-3 py-2 text-sm font-medium text-slate-200 transition-colors hover:border-accent/50 hover:text-accent"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      <p className="mt-2 text-sm text-slate-500">
        Related alerts grouped by host and correlated within a 30-minute window, each with one combined AI triage.
      </p>

      <div className="mt-6 overflow-hidden rounded-xl border border-card-border bg-card">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-card-border text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wider text-slate-500">
                <th className="px-4 py-3 font-medium">Host</th>
                <th className="px-4 py-3 font-medium">Alerts</th>
                <th className="px-4 py-3 font-medium">Classification</th>
                <th className="px-4 py-3 font-medium">Risk</th>
                <th className="px-4 py-3 font-medium">MITRE</th>
                <th className="px-4 py-3 font-medium">Time Range</th>
                <th className="px-4 py-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-card-border">
              {error && (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-red-400">
                    {error}
                  </td>
                </tr>
              )}
              {!error && loading && incidents.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-slate-500">
                    Loading...
                  </td>
                </tr>
              )}
              {!error && !loading && incidents.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center">
                    <p className="text-slate-300">No incidents yet</p>
                    <p className="mt-1 text-sm text-slate-500">
                      Pull alerts from the Wazuh page to correlate them into incidents.
                    </p>
                  </td>
                </tr>
              )}
              {incidents.map((inc) => {
                const techniques = inc.triage?.mitre_techniques || [];
                const classification = inc.triage?.classification;
                return (
                  <tr
                    key={inc._id}
                    onClick={() => navigate(`/incidents/${inc._id}`)}
                    className="cursor-pointer transition-colors hover:bg-card-border/30"
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <Server className="h-4 w-4 text-slate-500" />
                        <span className="font-medium text-slate-200">
                          {inc.hostname || inc.source_ip || 'unknown'}
                        </span>
                      </div>
                      {inc.hostname && inc.source_ip && (
                        <div className="ml-6 font-mono text-xs text-slate-500">{inc.source_ip}</div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center rounded-full bg-accent/15 px-2.5 py-0.5 text-xs font-semibold text-accent">
                        {inc.alert_ids?.length ?? 0}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {classification ? (
                        <span
                          className={`inline-flex rounded-md px-2 py-0.5 text-xs font-medium ${classificationBadge(
                            classification
                          )}`}
                        >
                          {classification}
                        </span>
                      ) : (
                        <span className="text-xs text-slate-600">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-md px-2 py-0.5 text-xs font-medium ${riskBadge(
                          inc.triage?.risk
                        )}`}
                      >
                        {inc.triage?.risk || 'None'}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {techniques.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {techniques.map((t) => (
                            <span
                              key={t.technique_id}
                              title={`${t.technique_name || ''}${t.tactic ? ` · ${t.tactic}` : ''}`}
                              className="inline-flex rounded-full bg-accent/15 px-2 py-0.5 font-mono text-xs font-medium text-accent"
                            >
                              {t.technique_id}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-xs text-slate-600">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-400">
                      {timeRange(inc.first_seen, inc.last_seen)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <span className={`h-2 w-2 rounded-full ${statusDot(inc.status)}`} />
                        <span className="text-xs text-slate-300">{inc.status || 'Open'}</span>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export default Incidents;
