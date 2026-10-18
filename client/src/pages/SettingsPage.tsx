import React, { useEffect, useState } from 'react';
import { Settings, User, Database, Sparkles, Check, Shield } from 'lucide-react';
import { api } from '../services/api.js';
import { useAuth } from '../context/AuthContext.js';

export const SettingsPage: React.FC = () => {
  const { user, role } = useAuth();
  const [loading, setLoading] = useState(true);
  const [isDemoMode, setIsDemoMode] = useState(false);
  const [togglingMode, setTogglingMode] = useState(false);
  const [modeMessage, setModeMessage] = useState<string | null>(null);
  const [dbConnected, setDbConnected] = useState(false);

  const isHr = (role || '').toLowerCase().includes('hr');

  useEffect(() => {
    api.getSystemMode().then((res) => {
      setIsDemoMode(res.isDemoMode);
      setDbConnected(res.databaseConnected);
      setLoading(false);
    }).catch(() => setLoading(false));
  }, []);

  const handleToggleMode = async (targetDemo: boolean) => {
    if (!isHr) return;
    setTogglingMode(true);
    try {
      const res = await api.toggleSystemMode(targetDemo);
      setIsDemoMode(res.isDemoMode);
      setDbConnected(res.databaseConnected);
      setModeMessage(res.message);
      setTimeout(() => setModeMessage(null), 5000);
    } catch (err: any) {
      setModeMessage(`Failed to switch mode: ${err.message}`);
    } finally {
      setTogglingMode(false);
    }
  };

  if (loading) {
    return <div className="p-8 text-center text-slate-500 animate-pulse">Loading settings...</div>;
  }

  const roleTitle = role === 'team_leader' ? 'Team Leader' : role === 'manager' ? 'Manager' : 'Company HR';

  return (
    <div className="space-y-8 max-w-4xl">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Workspace & Account Settings</h1>
        <p className="text-xs text-slate-500 mt-1">
          View your active role profile, team assignment, and workspace configuration.
        </p>
      </div>

      {/* User Profile Card */}
      <div className="bg-white border border-slate-200/90 rounded-xl p-6 shadow-xs space-y-4">
        <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
          <User className="w-4 h-4 text-blue-600" />
          <h3 className="text-sm font-bold text-slate-900">Active User Profile</h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="block font-semibold text-slate-600 mb-1">Full Name</label>
            <input
              type="text"
              disabled
              value={user?.name || 'Kishan M Naidu'}
              className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-slate-700"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-600 mb-1">Work Email</label>
            <input
              type="text"
              disabled
              value={user?.email || 'kishanmnaidu2005@gmail.com'}
              className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-slate-700"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-600 mb-1">Assigned Role</label>
            <input
              type="text"
              disabled
              value={roleTitle}
              className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-blue-700 font-semibold"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-600 mb-1">Department</label>
            <input
              type="text"
              disabled
              value={user?.department || 'Core Engineering'}
              className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2 text-slate-700"
            />
          </div>
        </div>
      </div>

      {/* System Status / Engine (Configurable by HR only, informational for others) */}
      <div className="bg-white border border-slate-200/90 rounded-xl p-6 shadow-xs space-y-3">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-indigo-600" />
            <h3 className="text-sm font-bold text-slate-900">System Execution Mode</h3>
          </div>
          <span
            className={`px-3 py-1 rounded-full text-xs font-bold font-mono tracking-wider flex items-center gap-1.5 ${
              isDemoMode
                ? 'bg-amber-50 text-amber-800 border border-amber-200'
                : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${isDemoMode ? 'bg-amber-500' : 'bg-emerald-500'}`}
            />
            {isDemoMode ? 'DEMO MODE' : 'LIVE SYSTEM ACTIVE'}
          </span>
        </div>

        <p className="text-xs text-slate-600 leading-relaxed">
          {isDemoMode
            ? 'Operating in simulated demo mode with local benchmark datasets.'
            : 'Operating in LIVE mode. Real employee emails are ingested via Gmail API, correlated with live Jira sprint data, and analyzed via the Isolation Forest model.'}
        </p>

        {isHr && (
          <div className="pt-2 flex items-center gap-3">
            <button
              onClick={() => handleToggleMode(!isDemoMode)}
              disabled={togglingMode}
              className="px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg transition-colors border border-slate-200 disabled:opacity-50"
            >
              {isDemoMode ? 'Switch to Live Mode' : 'Switch to Demo Mode'}
            </button>
            {modeMessage && <span className="text-xs text-blue-600 font-medium">{modeMessage}</span>}
          </div>
        )}
      </div>

      {/* Non-punitive Assurance */}
      <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 flex items-start gap-3">
        <Shield className="w-5 h-5 text-slate-500 shrink-0 mt-0.5" />
        <div className="text-xs text-slate-600 space-y-1">
          <span className="font-bold text-slate-800 block">Workspace Policy Notice</span>
          <p>
            Anomaly detection thresholds and isolation models are maintained at the platform level in compliance with workplace health guidelines. Individual risk thresholds cannot be altered by managers or team leaders.
          </p>
        </div>
      </div>
    </div>
  );
};
