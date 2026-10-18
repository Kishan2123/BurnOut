import React from 'react';
import {
  LayoutDashboard,
  Users,
  BarChart3,
  MessageSquare,
  Sparkles,
  Bell,
  FileText,
  Boxes,
  ShieldCheck,
  Settings,
  LogOut,
  ChevronLeft,
  ChevronRight,
  ShieldAlert,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.js';
import { Role } from '../../types/index.js';

interface SidebarProps {
  currentPath: string;
  onNavigate: (path: string) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentPath,
  onNavigate,
  collapsed,
  onToggleCollapse,
}) => {
  const { user, role, switchRole, logout } = useAuth();

  const navItems = [
    {
      path: '/dashboard',
      label: 'Dashboard',
      icon: <LayoutDashboard className="w-4 h-4" />,
      roles: ['team_leader', 'manager', 'hr'],
    },
    {
      path: '/team',
      label: 'Team Overview',
      icon: <Users className="w-4 h-4" />,
      roles: ['team_leader', 'manager', 'hr'],
    },
    {
      path: '/workload',
      label: 'Workload Analytics',
      icon: <BarChart3 className="w-4 h-4" />,
      roles: ['team_leader', 'manager', 'hr'],
    },
    {
      path: '/communication',
      label: 'Communication',
      icon: <MessageSquare className="w-4 h-4" />,
      roles: ['team_leader', 'manager', 'hr'],
    },
    {
      path: '/risk-analysis',
      label: 'AI Risk Analysis',
      icon: <Sparkles className="w-4 h-4 text-indigo-500" />,
      roles: ['manager', 'hr'],
      highlight: true,
    },
    {
      path: '/alerts',
      label: 'Alerts & Indicators',
      icon: <Bell className="w-4 h-4" />,
      roles: ['manager', 'hr'],
    },
    {
      path: '/reports',
      label: 'Reports & Exports',
      icon: <FileText className="w-4 h-4" />,
      roles: ['manager', 'hr'],
    },
    {
      path: '/privacy',
      label: 'Privacy & Security',
      icon: <ShieldCheck className="w-4 h-4 text-emerald-600" />,
      roles: ['manager', 'hr'],
    },
    {
      path: '/settings',
      label: 'Settings',
      icon: <Settings className="w-4 h-4" />,
      roles: ['team_leader', 'manager', 'hr'],
    },
  ];

  const roleLabels: Record<string, { title: string; color: string }> = {
    team_leader: { title: 'Team Leader', color: 'bg-blue-100 text-blue-800 border-blue-200' },
    team_lead: { title: 'Team Leader', color: 'bg-blue-100 text-blue-800 border-blue-200' },
    manager: { title: 'Manager', color: 'bg-purple-100 text-purple-800 border-purple-200' },
    hr: { title: 'Company HR', color: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
    company_hr: { title: 'Company HR', color: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
    admin: { title: 'Company HR', color: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  };

  const currentRoleKey = (role || 'team_leader').toLowerCase();
  const currentRoleInfo = roleLabels[currentRoleKey] || {
    title: 'Team Leader',
    color: 'bg-blue-100 text-blue-800 border-blue-200',
  };

  const userInitials =
    user?.name
      ?.split(' ')
      .map((n) => n[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() || (currentRoleKey.includes('lead') ? 'TL' : currentRoleKey === 'manager' ? 'MG' : 'HR');

  const normalizedCurrentRole: Role = currentRoleKey.includes('lead')
    ? 'team_leader'
    : currentRoleKey === 'manager'
    ? 'manager'
    : 'hr';

  return (
    <aside
      className={`h-full bg-slate-900 text-slate-300 flex flex-col justify-between transition-all duration-300 border-r border-slate-800 shrink-0 select-none ${
        collapsed ? 'w-20' : 'w-64'
      }`}
    >
      <div>
        {/* Brand Header */}
        <div className="h-16 px-4 flex items-center justify-between border-b border-slate-800">
          {!collapsed ? (
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center text-white font-bold text-sm shadow-md">
                BE
              </div>
              <div className="flex flex-col">
                <span className="font-semibold text-white text-sm tracking-tight leading-none">
                  Burnout Early Warning
                </span>
                <span className="text-[10px] text-slate-400 mt-1 uppercase tracking-wider font-medium">
                  Workforce Analytics
                </span>
              </div>
            </div>
          ) : (
            <div className="w-8 h-8 rounded-lg bg-blue-600 mx-auto flex items-center justify-center text-white font-bold text-sm shadow-md">
              BE
            </div>
          )}

          <button
            onClick={onToggleCollapse}
            className="p-1.5 rounded-md hover:bg-slate-800 text-slate-400 hover:text-white transition-colors"
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>

        {/* Current Role Badge */}
        {!collapsed && (
          <div className="px-4 py-3 bg-slate-950/60 border-b border-slate-800/80">
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-slate-400 font-medium">Current View:</span>
              <span
                className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${currentRoleInfo.color}`}
              >
                {currentRoleInfo.title}
              </span>
            </div>
          </div>
        )}

        {/* Navigation Items */}
        <nav className="p-3 space-y-1">
          {navItems.map((item) => {
            const isActive = currentPath === item.path;
            const isTeamLeader = normalizedCurrentRole === 'team_leader';
            const teamLeaderAllowed = ['/dashboard', '/team', '/workload', '/communication', '/settings'];

            // Team Leader gets only their 5 designated screens
            // Manager and Company HR get all navigation screens
            const isPermitted = isTeamLeader
              ? teamLeaderAllowed.includes(item.path)
              : true;

            if (!isPermitted) {
              return null;
            }

            return (
              <button
                key={item.path}
                onClick={() => onNavigate(item.path)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-medium transition-all group ${
                  isActive
                    ? 'bg-blue-600 text-white font-semibold shadow-xs'
                    : 'text-slate-400 hover:bg-slate-800/80 hover:text-slate-100'
                } ${collapsed ? 'justify-center px-0' : ''}`}
                title={collapsed ? item.label : undefined}
              >
                <div
                  className={`${
                    isActive ? 'text-white' : 'text-slate-400 group-hover:text-slate-200'
                  }`}
                >
                  {item.icon}
                </div>
                {!collapsed && (
                  <span className="truncate flex-1 text-left">{item.label}</span>
                )}
                {!collapsed && item.highlight && (
                  <span className="text-[9px] uppercase px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300 font-mono font-bold">
                    AI
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Footer & Demo Switcher */}
      <div className="p-3 border-t border-slate-800 space-y-3 bg-slate-950/40">
        {!collapsed && (
          <div className="space-y-1.5">
            <div className="text-[10px] text-slate-400 font-medium uppercase tracking-wider flex items-center gap-1">
              <UserCheck className="w-3 h-3 text-blue-400" />
              <span>Demo Role Switcher:</span>
            </div>
            <div className="grid grid-cols-3 gap-1">
              <button
                onClick={() => switchRole('team_leader')}
                className={`text-[10px] py-1 px-1 rounded text-center transition-all ${
                  role === 'team_leader'
                    ? 'bg-blue-600 text-white font-bold'
                    : 'bg-slate-800 text-slate-400 hover:text-white'
                }`}
                title="Switch to Team Leader View"
              >
                Team Leader
              </button>
              <button
                onClick={() => switchRole('manager')}
                className={`text-[10px] py-1 px-1 rounded text-center transition-all ${
                  role === 'manager'
                    ? 'bg-blue-600 text-white font-bold'
                    : 'bg-slate-800 text-slate-400 hover:text-white'
                }`}
                title="Switch to Manager View"
              >
                Manager
              </button>
              <button
                onClick={() => switchRole('hr')}
                className={`text-[10px] py-1 px-1 rounded text-center transition-all ${
                  role === 'hr'
                    ? 'bg-blue-600 text-white font-bold'
                    : 'bg-slate-800 text-slate-400 hover:text-white'
                }`}
                title="Switch to Company HR View"
              >
                Company HR
              </button>
            </div>
          </div>
        )}

        {/* User Card & Logout (Photo removed, clean initials avatar) */}
        <div className="flex items-center justify-between pt-2 border-t border-slate-800/80">
          {!collapsed ? (
            <div className="flex items-center gap-2.5 overflow-hidden">
              <div className="w-7 h-7 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-[11px] shrink-0 shadow-xs border border-blue-400/30">
                {userInitials}
              </div>
              <div className="truncate">
                <div className="text-xs font-medium text-white truncate">{user?.name}</div>
                <div className="text-[10px] text-slate-400 truncate">{user?.email}</div>
              </div>
            </div>
          ) : (
            <div className="w-7 h-7 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-[11px] mx-auto shadow-xs border border-blue-400/30">
              {userInitials}
            </div>
          )}

          {!collapsed && (
            <button
              onClick={logout}
              className="p-1.5 text-slate-400 hover:text-rose-400 rounded-md hover:bg-slate-800 transition-colors"
              title="Sign out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </aside>
  );
};
