import { NavLink, Outlet } from 'react-router-dom';
import { Shield, LayoutDashboard, Layers, BarChart3, FileText, Radar } from 'lucide-react';

const navItems = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/incidents', label: 'Incidents', icon: Layers },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/reports', label: 'Reports', icon: FileText },
  { to: '/wazuh', label: 'Wazuh', icon: Radar },
];

function Layout() {
  return (
    <div className="flex h-full min-h-screen bg-background text-slate-200">
      <aside className="fixed inset-y-0 left-0 flex w-[220px] flex-col border-r border-card-border bg-card">
        <div className="flex items-center gap-2 px-5 py-5">
          <Shield className="h-7 w-7 text-accent" />
          <span className="text-lg font-semibold tracking-tight text-slate-100">
            SOC Triage AI
          </span>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-2">
          {navItems.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                [
                  'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-accent/10 text-accent'
                    : 'text-slate-400 hover:bg-card-border/40 hover:text-slate-200',
                ].join(' ')
              }
            >
              <Icon className="h-5 w-5" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-card-border px-5 py-4">
          <p className="text-xs text-slate-500">Wazuh &middot; Groq &middot; Free Stack</p>
        </div>
      </aside>

      <main className="ml-[220px] h-screen flex-1 overflow-y-auto">
        <div className="mx-auto max-w-7xl px-6 py-6">
          <Outlet />
        </div>
      </main>
    </div>
  );
}

export default Layout;
