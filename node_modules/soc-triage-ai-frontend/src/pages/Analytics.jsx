import { useEffect, useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { Loader2 } from 'lucide-react';
import { getStats } from '../utils/api.js';
import {
  SEVERITY_HEX,
  CLASSIFICATION_HEX,
  STATUS_HEX,
  ACCENT_HEX as ACCENT,
  GRID_HEX as GRID,
  AXIS_HEX as AXIS,
  NEUTRAL_HEX,
} from '../utils/colors.js';

function DarkTooltip({ active, payload, label }) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-lg border border-card-border bg-background px-3 py-2 text-xs shadow-lg">
      {label !== undefined && (
        <p className="mb-1 font-medium text-slate-300">{label}</p>
      )}
      {payload.map((entry, i) => (
        <p key={i} className="text-slate-200">
          <span style={{ color: entry.color || entry.payload?.fill }}>
            {entry.name}
          </span>
          : <span className="font-semibold">{entry.value}</span>
        </p>
      ))}
    </div>
  );
}

function ChartCard({ title, children, empty }) {
  return (
    <div className="rounded-xl border border-card-border bg-card p-5">
      <h2 className="mb-4 text-sm font-semibold uppercase tracking-wider text-slate-400">
        {title}
      </h2>
      <div className="h-72">
        {empty ? (
          <div className="flex h-full items-center justify-center text-sm text-slate-500">
            No data available.
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            {children}
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}

function mapToData(map, colors) {
  if (!map) return [];
  return Object.entries(map)
    .filter(([, value]) => value > 0)
    .map(([name, value]) => ({ name, value, fill: colors[name] || NEUTRAL_HEX }));
}

function Analytics() {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const data = await getStats();
        if (active) setStats(data);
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

  const severityData = useMemo(
    () => mapToData(stats?.bySeverity, SEVERITY_HEX),
    [stats]
  );
  const classificationData = useMemo(
    () => mapToData(stats?.byClassification, CLASSIFICATION_HEX),
    [stats]
  );
  const statusData = useMemo(
    () => mapToData(stats?.byStatus, STATUS_HEX),
    [stats]
  );
  const trendData = useMemo(() => stats?.trend || [], [stats]);

  if (loading) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-2 text-slate-400">
        <Loader2 className="h-6 w-6 animate-spin" />
        <span>Loading...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div>
        <h1 className="text-2xl font-semibold text-slate-100">Analytics</h1>
        <p className="mt-4 text-red-400">{error}</p>
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-2xl font-semibold text-slate-100">Analytics</h1>

      <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* 1. Severity Distribution */}
        <ChartCard title="Severity Distribution" empty={severityData.length === 0}>
          <PieChart>
            <Pie
              data={severityData}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy="50%"
              outerRadius={90}
              innerRadius={50}
              paddingAngle={2}
              stroke="none"
            >
              {severityData.map((entry) => (
                <Cell key={entry.name} fill={entry.fill} />
              ))}
            </Pie>
            <Tooltip content={<DarkTooltip />} />
            <Legend
              wrapperStyle={{ fontSize: 12, color: '#94a3b8' }}
              iconType="circle"
            />
          </PieChart>
        </ChartCard>

        {/* 2. AI Classification */}
        <ChartCard title="AI Classification" empty={classificationData.length === 0}>
          <PieChart>
            <Pie
              data={classificationData}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy="50%"
              outerRadius={90}
              innerRadius={50}
              paddingAngle={2}
              stroke="none"
            >
              {classificationData.map((entry) => (
                <Cell key={entry.name} fill={entry.fill} />
              ))}
            </Pie>
            <Tooltip content={<DarkTooltip />} />
            <Legend
              wrapperStyle={{ fontSize: 12, color: '#94a3b8' }}
              iconType="circle"
            />
          </PieChart>
        </ChartCard>

        {/* 3. Alert Trend Last 7 Days */}
        <ChartCard title="Alert Trend — Last 7 Days" empty={trendData.length === 0}>
          <LineChart data={trendData} margin={{ top: 10, right: 20, bottom: 0, left: -10 }}>
            <CartesianGrid strokeDasharray="3 3" stroke={GRID} />
            <XAxis dataKey="date" stroke={AXIS} tick={{ fontSize: 12 }} />
            <YAxis stroke={AXIS} allowDecimals={false} tick={{ fontSize: 12 }} />
            <Tooltip content={<DarkTooltip />} cursor={{ stroke: GRID }} />
            <Line
              type="monotone"
              dataKey="count"
              name="Alerts"
              stroke={ACCENT}
              strokeWidth={2}
              dot={{ fill: ACCENT, r: 3 }}
              activeDot={{ r: 5 }}
            />
          </LineChart>
        </ChartCard>

        {/* 4. Alert Status Breakdown */}
        <ChartCard title="Alert Status Breakdown" empty={statusData.length === 0}>
          <BarChart data={statusData} margin={{ top: 10, right: 20, bottom: 0, left: -10 }}>
            <CartesianGrid strokeDasharray="3 3" stroke={GRID} vertical={false} />
            <XAxis dataKey="name" stroke={AXIS} tick={{ fontSize: 12 }} />
            <YAxis stroke={AXIS} allowDecimals={false} tick={{ fontSize: 12 }} />
            <Tooltip content={<DarkTooltip />} cursor={{ fill: 'rgba(30,42,69,0.4)' }} />
            <Bar dataKey="value" name="Alerts" radius={[4, 4, 0, 0]}>
              {statusData.map((entry) => (
                <Cell key={entry.name} fill={entry.fill} />
              ))}
            </Bar>
          </BarChart>
        </ChartCard>
      </div>
    </div>
  );
}

export default Analytics;
