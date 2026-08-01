import { useEffect, useMemo, useState } from 'react';
import { Download, Loader2 } from 'lucide-react';
import { getReportSummary, PDF_URL } from '../utils/api.js';
import { SEVERITY_ORDER, SEVERITY_TEXT, SEVERITY_DOT } from '../utils/colors.js';

function Card({ title, children, className = '' }) {
  return (
    <div className={`rounded-xl border border-card-border bg-card p-5 ${className}`}>
      {title && (
        <h2 className="mb-4 text-sm font-semibold uppercase tracking-wider text-slate-400">
          {title}
        </h2>
      )}
      {children}
    </div>
  );
}

function Reports() {
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const data = await getReportSummary();
        if (active) setSummary(data);
      } catch (err) {
        if (active) setError(err.response?.data?.error || err.message);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const classificationEntries = useMemo(
    () => Object.entries(summary?.byClassification || {}),
    [summary]
  );

  const severityEntries = useMemo(() => {
    const map = summary?.bySeverity || {};
    const ordered = SEVERITY_ORDER.filter((s) => s in map).map((s) => [s, map[s]]);
    const extras = Object.entries(map).filter(([k]) => !SEVERITY_ORDER.includes(k));
    return [...ordered, ...extras];
  }, [summary]);

  const topSources = useMemo(
    () => (summary?.topSources || []).slice(0, 8),
    [summary]
  );

  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold text-slate-100">Reports</h1>
        <a
          href={PDF_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-slate-900 transition-colors hover:bg-accent-dim"
        >
          <Download className="h-4 w-4" />
          Download PDF Report
        </a>
      </div>

      {loading && (
        <div className="flex min-h-[50vh] flex-col items-center justify-center gap-2 text-slate-400">
          <Loader2 className="h-6 w-6 animate-spin" />
          <span>Loading...</span>
        </div>
      )}

      {error && !loading && <p className="mt-6 text-red-400">{error}</p>}

      {!loading && !error && summary && (
        <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* Total alerts */}
          <Card title="Total Alerts">
            <p className="text-5xl font-semibold text-slate-100">
              {summary.total ?? 0}
            </p>
            <p className="mt-2 text-sm text-slate-500">Alerts triaged to date</p>
          </Card>

          {/* By Classification */}
          <Card title="By Classification">
            {classificationEntries.length > 0 ? (
              <ul className="space-y-2">
                {classificationEntries.map(([name, count]) => (
                  <li
                    key={name}
                    className="flex items-center justify-between text-sm"
                  >
                    <span className="text-slate-300">{name}</span>
                    <span className="font-semibold text-slate-100">{count}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-slate-500">No data available.</p>
            )}
          </Card>

          {/* By Severity */}
          <Card title="By Severity">
            {severityEntries.length > 0 ? (
              <ul className="space-y-2">
                {severityEntries.map(([name, count]) => (
                  <li
                    key={name}
                    className="flex items-center justify-between text-sm"
                  >
                    <span className="flex items-center gap-2">
                      <span
                        className={`h-2 w-2 rounded-full ${
                          SEVERITY_DOT[name] || 'bg-slate-500'
                        }`}
                      />
                      <span className={SEVERITY_TEXT[name] || 'text-slate-300'}>
                        {name}
                      </span>
                    </span>
                    <span className="font-semibold text-slate-100">{count}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-slate-500">No data available.</p>
            )}
          </Card>

          {/* Top 8 Source IPs */}
          <Card title="Top 8 Source IPs">
            {topSources.length > 0 ? (
              <ul className="space-y-2">
                {topSources.map((s) => (
                  <li
                    key={s.source_ip}
                    className="flex items-center justify-between text-sm"
                  >
                    <span className="font-mono text-slate-300">{s.source_ip}</span>
                    <span className="font-semibold text-slate-100">{s.count}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-slate-500">No data available.</p>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}

export default Reports;
