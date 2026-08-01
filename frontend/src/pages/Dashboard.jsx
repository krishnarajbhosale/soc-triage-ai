import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertOctagon,
  FolderOpen,
  ShieldCheck,
  Search,
  RefreshCw,
  Bell,
} from 'lucide-react';
import { getAlerts, getStats } from '../utils/api.js';
import useSocket from '../hooks/useSocket.js';
import {
  severityBadge,
  classificationBadge,
  statusDot,
} from '../utils/colors.js';

function confidenceColor(value) {
  if (value >= 75) return 'bg-green-400';
  if (value >= 50) return 'bg-yellow-400';
  if (value >= 25) return 'bg-orange-400';
  return 'bg-red-400';
}

function formatTimestamp(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString();
}

function StatCard({ icon: Icon, label, value, accentClass }) {
  return (
    <div className="rounded-xl border border-card-border bg-card p-4">
      <div className="flex items-center justify-between">
        <span className="text-sm text-slate-400">{label}</span>
        <Icon className={`h-5 w-5 ${accentClass}`} />
      </div>
      <p className="mt-3 text-3xl font-semibold text-slate-100">{value}</p>
    </div>
  );
}

function SeverityBadge({ severity }) {
  return (
    <span
      className={`inline-flex rounded-md px-2 py-0.5 text-xs font-medium ${severityBadge(
        severity
      )}`}
    >
      {severity || 'Low'}
    </span>
  );
}

function Dashboard() {
  const navigate = useNavigate();

  const [alerts, setAlerts] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [liveCount, setLiveCount] = useState(0);

  const [search, setSearch] = useState('');
  const [severity, setSeverity] = useState('');
  const [status, setStatus] = useState('');

  const seenIds = useRef(new Set());

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = {};
      if (search) params.search = search;
      if (severity) params.severity = severity;
      if (status) params.status = status;

      const [alertsRes, statsRes] = await Promise.all([
        getAlerts(params),
        getStats(),
      ]);

      const items = alertsRes?.data || [];
      seenIds.current = new Set(items.map((a) => a._id));
      setAlerts(items);
      setStats(statsRes || null);
    } catch (err) {
      setError(err.response?.data?.error || err.message);
    } finally {
      setLoading(false);
    }
  }, [search, severity, status]);

  // Refetch when filters change (debounced for the search box).
  useEffect(() => {
    const t = setTimeout(fetchData, 300);
    return () => clearTimeout(t);
  }, [fetchData]);

  const handleNewAlert = useCallback((alert) => {
    if (!alert || !alert._id) return;
    if (seenIds.current.has(alert._id)) return;
    seenIds.current.add(alert._id);
    setAlerts((prev) => [alert, ...prev]);
    setLiveCount((c) => c + 1);
  }, []);

  useSocket(handleNewAlert);

  const handleRefresh = () => {
    setLiveCount(0);
    fetchData();
  };

  const statValues = useMemo(() => {
    if (!stats) return { total: 0, critical: 0, open: 0, truePositive: 0 };
    return {
      total: stats.total ?? 0,
      critical: stats.bySeverity?.Critical ?? 0,
      open: stats.byStatus?.Open ?? 0,
      truePositive: stats.byClassification?.['True Positive'] ?? 0,
    };
  }, [stats]);

  return (
    <div>
      {/* Top section */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-semibold text-slate-100">Dashboard</h1>
          {liveCount > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-accent/15 px-2.5 py-1 text-xs font-medium text-accent">
              <Bell className="h-3.5 w-3.5" />
              {liveCount} new
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={handleRefresh}
          className="inline-flex items-center gap-2 rounded-lg border border-card-border bg-card px-3 py-2 text-sm font-medium text-slate-200 transition-colors hover:border-accent/50 hover:text-accent"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Stat cards */}
      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          icon={Activity}
          label="Total Alerts"
          value={statValues.total}
          accentClass="text-accent"
        />
        <StatCard
          icon={AlertOctagon}
          label="Critical"
          value={statValues.critical}
          accentClass="text-red-400"
        />
        <StatCard
          icon={FolderOpen}
          label="Open"
          value={statValues.open}
          accentClass="text-sky-400"
        />
        <StatCard
          icon={ShieldCheck}
          label="True Positives"
          value={statValues.truePositive}
          accentClass="text-green-400"
        />
      </div>

      {/* Filter bar */}
      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search title, IP, hostname, rule…"
            className="w-full rounded-lg border border-card-border bg-card py-2 pl-9 pr-3 text-sm text-slate-200 placeholder-slate-500 outline-none transition-colors focus:border-accent/60"
          />
        </div>
        <select
          value={severity}
          onChange={(e) => setSeverity(e.target.value)}
          className="rounded-lg border border-card-border bg-card px-3 py-2 text-sm text-slate-200 outline-none transition-colors focus:border-accent/60"
        >
          <option value="">All Severities</option>
          <option value="Critical">Critical</option>
          <option value="High">High</option>
          <option value="Medium">Medium</option>
          <option value="Low">Low</option>
        </select>
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="rounded-lg border border-card-border bg-card px-3 py-2 text-sm text-slate-200 outline-none transition-colors focus:border-accent/60"
        >
          <option value="">All Statuses</option>
          <option value="Open">Open</option>
          <option value="In Progress">In Progress</option>
          <option value="Closed">Closed</option>
          <option value="False Positive">False Positive</option>
        </select>
      </div>

      {/* Alert table */}
      <div className="mt-6 overflow-hidden rounded-xl border border-card-border bg-card">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-card-border text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wider text-slate-500">
                <th className="px-4 py-3 font-medium">Severity</th>
                <th className="px-4 py-3 font-medium">Alert</th>
                <th className="px-4 py-3 font-medium">Source IP</th>
                <th className="px-4 py-3 font-medium">Classification</th>
                <th className="px-4 py-3 font-medium">MITRE</th>
                <th className="px-4 py-3 font-medium">Confidence</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-card-border">
              {error && (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-red-400">
                    {error}
                  </td>
                </tr>
              )}
              {!error && loading && alerts.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-slate-500">
                    Loading...
                  </td>
                </tr>
              )}
              {!error && !loading && alerts.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center">
                    <p className="text-slate-300">No alerts found</p>
                    <p className="mt-1 text-sm text-slate-500">
                      Run{' '}
                      <code className="rounded bg-background px-1.5 py-0.5 font-mono text-accent">
                        npm run seed
                      </code>{' '}
                      to populate.
                    </p>
                  </td>
                </tr>
              )}
              {alerts.map((alert) => {
                const confidence = alert.triage?.confidence ?? 0;
                const classification = alert.triage?.classification;
                const techniqueId = alert.triage?.mitre?.technique_id;
                return (
                  <tr
                    key={alert._id}
                    onClick={() => navigate(`/alert/${alert._id}`)}
                    className="cursor-pointer transition-colors hover:bg-card-border/30"
                  >
                    <td className="px-4 py-3">
                      <SeverityBadge severity={alert.severity} />
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-200">
                        {alert.title || 'Untitled alert'}
                      </div>
                      <div className="text-xs text-slate-500">
                        {alert.hostname || '—'}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-300">
                      {alert.source_ip || '—'}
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
                      {techniqueId ? (
                        <span className="inline-flex rounded-full bg-accent/15 px-2 py-0.5 font-mono text-xs font-medium text-accent">
                          {techniqueId}
                        </span>
                      ) : (
                        <span className="text-xs text-slate-600">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 w-20 overflow-hidden rounded-full bg-card-border">
                          <div
                            className={`h-full rounded-full ${confidenceColor(confidence)}`}
                            style={{ width: `${confidence}%` }}
                          />
                        </div>
                        <span className="text-xs text-slate-400">{confidence}%</span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <span
                          className={`h-2 w-2 rounded-full ${statusDot(
                            alert.status
                          )}`}
                        />
                        <span className="text-xs text-slate-300">
                          {alert.status || 'Open'}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-400">
                      {formatTimestamp(alert.timestamp || alert.createdAt)}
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

export default Dashboard;
