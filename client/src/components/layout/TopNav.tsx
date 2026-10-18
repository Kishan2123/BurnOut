import React, { useEffect, useState } from 'react';
import { Calendar, Filter, Bell, Database } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.js';
import { useFilters } from '../../context/FilterContext.js';
import { api } from '../../services/api.js';

interface TopNavProps {
  onOpenAlerts?: () => void;
  activeAlertCount?: number;
}

export const TopNav: React.FC<TopNavProps> = ({ onOpenAlerts, activeAlertCount = 4 }) => {
  const { user, role } = useAuth();
  const {
    dateRange,
    setDateRange,
    selectedTeamId,
    setSelectedTeamId,
    teams,
  } = useFilters();

  const [isDemoMode, setIsDemoMode] = useState<boolean>(false);
  const [modeLoading, setModeLoading] = useState<boolean>(false);

  useEffect(() => {
    api.getSystemMode().then((res) => {
      setIsDemoMode(res.isDemoMode);
    }).catch((err) => console.log('Mode query err:', err));
  }, []);

  const handleToggleMode = async () => {
    setModeLoading(true);
    try {
      const target = !isDemoMode;
      const res = await api.toggleSystemMode(target);
      setIsDemoMode(res.isDemoMode);
      // Reload page state cleanly
      window.location.reload();
    } catch (err: any) {
      console.error('Failed toggling mode:', err);
    } finally {
      setModeLoading(false);
    }
  };

  const dateRanges = ['Last 7 days', 'Last 30 days', 'Last 90 days', 'Quarter-to-date'];

  const userInitials =
    user?.name
      ?.split(' ')
      .map((n) => n[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() || (role === 'team_leader' ? 'TL' : role === 'manager' ? 'MG' : 'HR');

  return (
    <header className="h-16 bg-white border-b border-slate-200 px-6 flex items-center justify-between sticky top-0 z-30 shadow-2xs">
      {/* Left Brand / Section Indicator (Search bar removed per user instructions) */}
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2">
          <span className="font-bold text-slate-800 text-sm tracking-tight">Workforce Analytics</span>
          <span className="text-slate-300">/</span>
          <span className="text-xs text-slate-500 font-medium hidden sm:inline">Health & Cadence Signals</span>
        </div>
      </div>

      {/* Control Elements */}
      <div className="flex items-center gap-3">

        {/* Date Range Selector (Fully functional and synced with Dashboard and Analytics) */}
        <div className="relative">
          <select
            value={dateRange}
            onChange={(e) => setDateRange(e.target.value)}
            className="appearance-none bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 pr-8 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            title="Filter data observation window"
          >
            {dateRanges.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
          <Calendar className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        </div>

        {/* Team Selector: Available to Managers & HR; Team Leader is fixed to their team */}
        {!((role || '').toLowerCase().includes('lead')) ? (
          <div className="relative">
            <select
              value={selectedTeamId}
              onChange={(e) => setSelectedTeamId(e.target.value)}
              className="appearance-none bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 pr-8 text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            >
              <option value="all">All Teams (Org View)</option>
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
            <Filter className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>
        ) : (
          <div className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 border border-slate-200 rounded-lg text-xs font-medium text-slate-700">
            <span className="text-slate-400">Team:</span>
            <span>Core Engineering</span>
          </div>
        )}

        {/* Notification Bell */}
        {!((role || '').toLowerCase().includes('lead')) && (
          <button
            onClick={onOpenAlerts}
            className="relative p-2 text-slate-500 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
            title="View active alerts"
          >
            <Bell className="w-4 h-4" />
            {activeAlertCount > 0 && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-rose-500 rounded-full ring-2 ring-white" />
            )}
          </button>
        )}

        {/* Profile Avatar Pill (Photo removed per instructions; sleek initials avatar) */}
        <div className="flex items-center gap-2 pl-2 border-l border-slate-200">
          <div className="w-7 h-7 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-xs uppercase shadow-2xs border border-blue-400/30">
            {userInitials}
          </div>
          <div className="hidden md:block text-left">
            <div className="text-xs font-semibold text-slate-800 leading-tight">{user?.name}</div>
            <div className="text-[10px] text-slate-400 capitalize">{(role || 'team_leader').replace('_', ' ')}</div>
          </div>
        </div>
      </div>
    </header>
  );
};

