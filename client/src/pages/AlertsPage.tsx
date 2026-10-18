import React, { useEffect, useState } from 'react';
import {
  Bell,
  AlertTriangle,
  CheckCircle2,
  Clock,
  ExternalLink,
  ShieldCheck,
} from 'lucide-react';
import { RiskBadge } from '../components/common/RiskBadge.js';
import { api } from '../services/api.js';
import { Alert } from '../types/index.js';
import { useFilters } from '../context/FilterContext.js';
import { useSupabaseRealtime } from '../hooks/useSupabaseRealtime.js';

interface AlertsPageProps {
  onNavigate: (path: string) => void;
}

export const AlertsPage: React.FC<AlertsPageProps> = ({ onNavigate }) => {
  const { selectedTeamId } = useFilters();
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [severityFilter, setSeverityFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);

  // Realtime subscription for alerts table
  useSupabaseRealtime<Alert>({
    table: 'alerts',
    onInsert: (newAlert) => {
      setAlerts((prev) => [newAlert, ...prev.filter((a) => a.id !== newAlert.id)]);
    },
    onUpdate: (updatedAlert) => {
      setAlerts((prev) => prev.map((a) => (a.id === updatedAlert.id ? updatedAlert : a)));
    },
  });

  const loadAlerts = async () => {
    setLoading(true);
    try {
      const res = await api.getAlerts({
        severity: severityFilter,
        status: statusFilter,
        teamId: selectedTeamId,
      });
      setAlerts(Array.isArray(res?.alerts) ? res.alerts : []);
    } catch (e) {
      console.warn('Failed loading alerts:', e);
      setAlerts([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAlerts();
  }, [severityFilter, statusFilter, selectedTeamId]);

  const handleUpdateStatus = async (id: string, newStatus: string) => {
    await api.updateAlertStatus(id, newStatus);
    loadAlerts();
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'active':
        return <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">Active</span>;
      case 'acknowledged':
        return <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">Acknowledged</span>;
      case 'in_review':
        return <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">In Review</span>;
      case 'resolved':
        return <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">Resolved</span>;
      default:
        return null;
    }
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Work-Pattern Alerts</h1>
            <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
              {alerts.length} Active
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Notifications triggered by unusual workload, deadline pressure, or after-hours work patterns.
          </p>
        </div>

        <div className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 border border-blue-200 rounded-lg text-xs text-blue-800">
          <ShieldCheck className="w-3.5 h-3.5 text-blue-600 shrink-0" />
          <span>Non-punitive: Guidance focuses on capacity rebalancing and workload support.</span>
        </div>
      </div>

      {/* Filters Bar (Local team filter removed - using global filter) */}
      <div className="bg-white p-4 rounded-xl border border-slate-200/90 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-1.5 text-xs">
            <span className="font-semibold text-slate-500">Severity:</span>
            <select
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value)}
              className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1 text-xs text-slate-700 focus:outline-none"
            >
              <option value="ALL">All Severities</option>
              <option value="HIGH">High Risk</option>
              <option value="MODERATE">Moderate Risk</option>
              <option value="LOW">Low Risk</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5 text-xs">
            <span className="font-semibold text-slate-500">Status:</span>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1 text-xs text-slate-700 focus:outline-none"
            >
              <option value="ALL">All Statuses</option>
              <option value="active">Active</option>
              <option value="acknowledged">Acknowledged</option>
              <option value="in_review">In Review</option>
              <option value="resolved">Resolved</option>
            </select>
          </div>
        </div>

        <button
          onClick={() => {
            setSeverityFilter('ALL');
            setStatusFilter('ALL');
          }}
          className="text-xs font-semibold text-slate-500 hover:text-slate-800 transition-colors"
        >
          Reset Filters
        </button>
      </div>

      {/* Alerts Cards List */}
      <div className="space-y-4">
        {loading ? (
          <div className="p-8 text-center text-slate-400">Loading alerts...</div>
        ) : alerts.length === 0 ? (
          <div className="bg-white p-12 text-center rounded-xl border border-slate-200/90 text-slate-500 space-y-2">
            <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
            <h3 className="font-bold text-slate-800">No active alerts</h3>
            <p className="text-xs text-slate-500">
              No unusual work-pattern anomalies require review under the current filter criteria.
            </p>
          </div>
        ) : (
          alerts.map((alert) => (
            <div
              key={alert.id}
              className="bg-white border border-slate-200/90 rounded-xl p-6 shadow-xs hover:shadow-md transition-shadow space-y-4"
            >
              <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <RiskBadge level={alert.severity} size="sm" />
                    {getStatusBadge(alert.status)}
                    <span className="text-sm font-bold text-slate-900">{alert.title}</span>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span className="font-semibold text-slate-700">{alert.teamName}</span>
                    <span>•</span>
                    <span className="text-slate-400">{alert.date}</span>
                    {alert.sustainedWeeks && alert.sustainedWeeks > 1 ? (
                      <>
                        <span>•</span>
                        <span className="bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded text-[10px]">
                          Observed across {alert.sustainedWeeks} weeks
                        </span>
                      </>
                    ) : null}
                  </div>
                </div>

                <div className="flex items-center gap-2 self-start">
                  <button
                    onClick={() => onNavigate('/risk-analysis')}
                    className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg transition-colors flex items-center gap-1"
                  >
                    <span>View AI Risk Analysis</span>
                    <ExternalLink className="w-3 h-3 text-slate-400" />
                  </button>
                </div>
              </div>

              {/* What Happened & Why */}
              <div className="p-3.5 bg-slate-50 rounded-lg border border-slate-100 space-y-2 text-xs text-slate-700">
                <div>
                  <span className="font-bold text-slate-800 block text-[11px] uppercase tracking-wider mb-0.5">
                    What Happened & Why
                  </span>
                  <p className="leading-relaxed">{alert.explanation}</p>
                </div>
                {alert.baselineComparison && (
                  <div className="text-[11px] text-slate-500 pt-1 border-t border-slate-200/60">
                    <span className="font-semibold">Baseline Comparison:</span> {alert.baselineComparison}
                  </div>
                )}
              </div>

              {/* What Should Be Reviewed (Recommendation) */}
              <div className="p-3.5 bg-amber-50/70 rounded-lg border border-amber-200/80 text-xs text-amber-900 flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold block text-[11px] uppercase tracking-wider text-amber-800 mb-0.5">
                    What to Review
                  </span>
                  <p className="leading-relaxed">{alert.recommendedAction}</p>
                </div>
              </div>

              {/* Actions & Contributing Signals */}
              <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs flex-wrap gap-2">
                <div className="flex items-center gap-1.5 text-slate-500 text-[11px]">
                  <span>Signals:</span>
                  {(alert.contributingFactors || []).map((f, i) => (
                    <span key={i} className="bg-slate-100 text-slate-700 px-2 py-0.5 rounded text-[10px]">
                      {f}
                    </span>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  {alert.status === 'active' && (
                    <button
                      onClick={() => handleUpdateStatus(alert.id, 'acknowledged')}
                      className="px-3 py-1 bg-blue-50 text-blue-700 hover:bg-blue-100 font-semibold rounded text-xs transition-colors"
                    >
                      Acknowledge
                    </button>
                  )}
                  {alert.status !== 'in_review' && alert.status !== 'resolved' && (
                    <button
                      onClick={() => handleUpdateStatus(alert.id, 'in_review')}
                      className="px-3 py-1 bg-amber-50 text-amber-700 hover:bg-amber-100 font-semibold rounded text-xs transition-colors"
                    >
                      Mark In Review
                    </button>
                  )}
                  {alert.status !== 'resolved' && (
                    <button
                      onClick={() => handleUpdateStatus(alert.id, 'resolved')}
                      className="px-3 py-1 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 font-semibold rounded text-xs transition-colors"
                    >
                      Mark Resolved
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
