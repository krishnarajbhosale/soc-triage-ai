import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Info,
  Loader2,
  DownloadCloud,
  RefreshCw,
} from 'lucide-react';
import { getWazuhStatus, pullWazuhAlerts } from '../utils/api.js';
import { severityBadge, classificationBadge } from '../utils/colors.js';

const DOCKER_COMMANDS = `# Clone the Wazuh Docker deployment
git clone https://github.com/wazuh/wazuh-docker.git -b v4.9.0
cd wazuh-docker/single-node

# Generate self-signed certificates
docker compose -f generate-indexer-certs.yml run --rm generator

# Start the Wazuh stack (manager, indexer, dashboard)
docker compose up -d

# Wazuh API is now available at https://localhost:55000
# Default credentials: wazuh / wazuh
# Dashboard: https://localhost:443  (admin / SecretPassword)`;

function Section({ title, children }) {
  return (
    <section className="rounded-xl border border-card-border bg-card p-6">
      <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
        {title}
      </h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Wazuh() {
  const [statusLoading, setStatusLoading] = useState(true);
  const [status, setStatus] = useState(null);
  const [statusError, setStatusError] = useState(null);

  const [level, setLevel] = useState(3);
  const [pulling, setPulling] = useState(false);
  const [pullResult, setPullResult] = useState(null);
  const [pullError, setPullError] = useState(null);

  const checkStatus = async () => {
    setStatusLoading(true);
    setStatusError(null);
    try {
      const data = await getWazuhStatus();
      setStatus(data);
      if (!data.connected) {
        setStatusError(data.error || 'Not connected');
      }
    } catch (err) {
      setStatus(null);
      setStatusError(err.response?.data?.error || err.message);
    } finally {
      setStatusLoading(false);
    }
  };

  useEffect(() => {
    checkStatus();
  }, []);

  const handlePull = async () => {
    setPulling(true);
    setPullError(null);
    setPullResult(null);
    try {
      const data = await pullWazuhAlerts({ level });
      setPullResult(data);
    } catch (err) {
      setPullError(err.response?.data?.error || err.message);
    } finally {
      setPulling(false);
    }
  };

  const connected = status?.connected;
  const newAlerts = pullResult?.alerts || [];
  const fetchedCount = pullResult?.fetched ?? newAlerts.length;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold text-slate-100">Wazuh</h1>

      {/* Section 1 — Connection Status */}
      <Section title="Connection Status">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            {statusLoading ? (
              <Loader2 className="mt-0.5 h-6 w-6 animate-spin text-slate-400" />
            ) : connected ? (
              <CheckCircle2 className="mt-0.5 h-6 w-6 text-green-400" />
            ) : (
              <Info className="mt-0.5 h-6 w-6 text-accent" />
            )}
            <div>
              {statusLoading ? (
                <p className="text-sm text-slate-400">Checking connection…</p>
              ) : connected ? (
                <>
                  <p className="text-base font-medium text-green-400">Connected</p>
                  <p className="mt-1 text-sm text-slate-400">
                    {status?.baseURL}
                  </p>
                </>
              ) : (
                <>
                  <p className="text-base font-medium text-slate-200">
                    Wazuh is not connected yet
                  </p>
                  <p className="mt-1 text-sm text-slate-400">
                    This is optional — the app works with seeded sample data. To
                    enable live ingestion, start Wazuh (see setup below) and
                    configure the <span className="font-mono">.env</span> variables.
                  </p>
                  {statusError && (
                    <p className="mt-1 text-xs text-slate-500">Details: {statusError}</p>
                  )}
                </>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={checkStatus}
            disabled={statusLoading}
            className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-card-border bg-background px-3 py-2 text-sm font-medium text-slate-200 transition-colors hover:border-accent/50 hover:text-accent disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${statusLoading ? 'animate-spin' : ''}`} />
            Recheck
          </button>
        </div>

        <div className="mt-4 rounded-lg border border-card-border bg-background p-4">
          <p className="text-xs uppercase tracking-wider text-slate-500">
            Required .env variables
          </p>
          <ul className="mt-2 space-y-1 font-mono text-xs text-slate-400">
            <li>WAZUH_API_URL=https://localhost:55000</li>
            <li>WAZUH_USER=wazuh</li>
            <li>WAZUH_PASSWORD=wazuh</li>
          </ul>
        </div>
      </Section>

      {/* Section 2 — Pull Alerts */}
      <Section title="Pull Alerts">
        <div className="flex flex-wrap items-end gap-4">
          <div>
            <label className="text-xs uppercase tracking-wider text-slate-500">
              Minimum Severity Level
            </label>
            <input
              type="number"
              min={0}
              max={15}
              value={level}
              onChange={(e) => {
                const v = Number(e.target.value);
                setLevel(Number.isNaN(v) ? 0 : Math.max(0, Math.min(15, v)));
              }}
              className="mt-1.5 block w-28 rounded-lg border border-card-border bg-background px-3 py-2 text-sm text-slate-200 outline-none transition-colors focus:border-accent/60"
            />
          </div>

          <button
            type="button"
            onClick={handlePull}
            disabled={pulling || !connected}
            className="inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-slate-900 transition-colors hover:bg-accent-dim disabled:cursor-not-allowed disabled:opacity-60"
          >
            {pulling ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <DownloadCloud className="h-4 w-4" />
            )}
            Pull Alerts from Wazuh
          </button>

          {!connected && !statusLoading && (
            <span className="text-xs text-slate-500">
              Connect to Wazuh first to enable pulling.
            </span>
          )}
        </div>

        {pullError && <p className="mt-4 text-sm text-red-400">{pullError}</p>}

        {pullResult && (
          <div className="mt-5">
            <div className="flex flex-wrap gap-3">
              <span className="rounded-lg border border-card-border bg-background px-3 py-2 text-sm text-slate-300">
                Fetched:{' '}
                <span className="font-semibold text-slate-100">{fetchedCount}</span>
              </span>
              <span className="rounded-lg border border-card-border bg-background px-3 py-2 text-sm text-slate-300">
                New:{' '}
                <span className="font-semibold text-accent">{newAlerts.length}</span>
              </span>
            </div>

            {newAlerts.length > 0 ? (
              <ul className="mt-4 divide-y divide-card-border overflow-hidden rounded-lg border border-card-border">
                {newAlerts.map((alert) => (
                  <li
                    key={alert._id}
                    className="flex items-center justify-between gap-4 bg-background px-4 py-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-200">
                        {alert.title || 'Untitled alert'}
                      </p>
                      <p className="truncate text-xs text-slate-500">
                        {alert.hostname || '—'} ·{' '}
                        <span className="font-mono">{alert.source_ip || '—'}</span>
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span
                        className={`inline-flex rounded-md px-2 py-0.5 text-xs font-medium ${severityBadge(
                          alert.severity
                        )}`}
                      >
                        {alert.severity || 'Low'}
                      </span>
                      {alert.triage?.classification && (
                        <span
                          className={`inline-flex rounded-md px-2 py-0.5 text-xs font-medium ${classificationBadge(
                            alert.triage.classification
                          )}`}
                        >
                          {alert.triage.classification}
                        </span>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-4 text-sm text-slate-500">
                No new alerts were returned.
              </p>
            )}
          </div>
        )}
      </Section>

      {/* Section 3 — Setup Instructions */}
      <Section title="Setup Instructions">
        <p className="text-sm text-slate-400">
          Run Wazuh locally with Docker, then point the backend at it via the{' '}
          <span className="font-mono text-slate-300">.env</span> variables above.
        </p>
        <pre className="mt-4 overflow-x-auto rounded-lg border border-card-border bg-background p-4 text-xs leading-relaxed text-slate-300">
          <code>{DOCKER_COMMANDS}</code>
        </pre>
      </Section>
    </div>
  );
}

export default Wazuh;
