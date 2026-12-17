import React, { useEffect, useState, useCallback } from 'react';
import {
  Users,
  Activity,
  Moon,
  Clock,
  CheckCircle2,
  AlertTriangle,
  ArrowUpRight,
  TrendingUp,
  Info,
  Calendar,
  Sparkles,
  ChevronRight,
  ExternalLink,
  Mail,
  X,
} from 'lucide-react';
import {
  LineChart,
  Line,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import { StatCard } from '../components/common/StatCard.js';
import { RiskBadge } from '../components/common/RiskBadge.js';
import { useFilters } from '../context/FilterContext.js';
import { useAuth } from '../context/AuthContext.js';
import { api } from '../services/api.js';
import { DashboardResponse } from '../types/index.js';
import { useSupabaseRealtime } from '../hooks/useSupabaseRealtime.js';

interface DashboardPageProps {
  onNavigate: (path: string) => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({ onNavigate }) => {
  const { role } = useAuth();
  const { dateRange, selectedTeamId, selectedDepartment } = useFilters();
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [dismissedReports, setDismissedReports] = useState<Set<string>>(new Set());

  // Subscribe to realtime alerts from Supabase
  useSupabaseRealtime({
    table: 'alerts',
    onInsert: (newAlert: any) => {
      console.log('[Realtime] New alert received on dashboard:', newAlert);
      setData((prev) => {
        if (!prev) return prev;
        const exists = prev.recentAlerts.some((a) => a.id === newAlert.id);
        if (exists) return prev;
        return {
          ...prev,
          recentAlerts: [newAlert, ...prev.recentAlerts].slice(0, 5),
          kpis: {
            ...prev.kpis,
            emergingRiskPatterns: prev.kpis.emergingRiskPatterns + 1,
          },
        };
      });
    },
  });

  // Full dashboard fetch on mount and when filters change
  useEffect(() => {
    let isMounted = true;
    setLoading(true);
    api
      .getDashboard({
        range: dateRange,
        teamId: selectedTeamId,
        department: selectedDepartment,
      })
      .then((res) => {
        if (isMounted) {
          setData(res);
          setLoading(false);
        }
      })
      .catch((err) => {
        console.error('Failed to load dashboard data:', err);
        if (isMounted) setLoading(false);
      });
    return () => { isMounted = false; };
  }, [dateRange, selectedTeamId, selectedDepartment]);

  // Lightweight 30s poller for new email reports only
  useEffect(() => {
    let isMounted = true;
    const pollReports = () => {
      api
        .getDashboard({
          range: dateRange,
          teamId: selectedTeamId,
          department: selectedDepartment,
        })
        .then((res) => {
          if (isMounted && res) {
            setData((prev) => {
              if (!prev) return res;
              return {
                ...prev,
                recentEmailReports: res.recentEmailReports,
                recentAlerts: res.recentAlerts,
                poller: res.poller,
                jira: res.jira,
              };
            });
          }
        })
        .catch(() => {});
    };
    const interval = setInterval(pollReports, 30000);
    return () => { isMounted = false; clearInterval(interval); };
  }, [dateRange, selectedTeamId, selectedDepartment]);

  if (loading || !data) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-10 bg-slate-200 rounded w-1/3" />
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="h-28 bg-slate-200 rounded-xl" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="h-80 bg-slate-200 rounded-xl" />
          <div className="h-80 bg-slate-200 rounded-xl" />
        </div>
      </div>
    );
  }

  const { kpis, charts, recentAlerts } = data;

  return (
    <div className="space-y-8">
      {/* Header section */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
              Workforce Health Overview
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-50 text-blue-700 border border-blue-200">
              {role === 'team_leader' ? 'Team Scope' : 'Organization Scope'}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Monitor work-pattern signals and emerging workload risks across multi-week baselines.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => onNavigate('/risk-analysis')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium rounded-lg shadow-xs transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5" />
            AI Risk Analysis Deep Dive
          </button>
        </div>
      </div>

      {/* Dynamic Privacy & Non-Medical Assessment Notice */}
      <div className="bg-slate-50 border border-slate-200/90 px-4 py-2.5 rounded-xl text-xs flex items-center justify-between gap-3 text-slate-700">
        <div className="flex items-center gap-2">
          <Info className="w-4 h-4 shrink-0 text-blue-600" />
          <span>
            <strong>System Notice:</strong> This system identifies work-pattern changes using non-content metadata and does not diagnose medical conditions. Email bodies and attachments are never analyzed or stored.
          </span>
        </div>
        <span className="text-[11px] font-medium px-2 py-0.5 rounded font-mono shrink-0 text-slate-600 bg-slate-200/60">
          Privacy-Preserving Telemetry
        </span>
      </div>

      {data.meta?.databaseError && (
        <div className="bg-amber-50 border border-amber-200 px-4 py-2.5 rounded-xl text-xs flex items-center gap-2 text-amber-900">
          <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600" />
          <span>
            <strong>Supabase Notice:</strong> {data.meta.databaseError} — Historical team charts are unavailable (no synthetic CSV fallback used in LIVE MODE).
          </span>
        </div>
      )}

      {/* Primary Demonstration: Employee Reports / Live Email Activity (Strictly hidden on Team Leader dashboard) */}
      {role !== 'team_leader' && (
      <div className="bg-white rounded-xl border border-slate-200/90 shadow-xs overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/60">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
              <Mail className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-slate-900">
                  Recent Employee Activity & Event Reports
                </h3>
                {data.poller?.isGmailConnected && data.poller?.isRunning ? (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200 flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    Live Poller Active ({data.poller.intervalSeconds || 30}s)
                  </span>
                ) : data.poller?.status === 'ERROR' ? (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-100 text-rose-800 border border-rose-200 flex items-center gap-1">
                    <AlertTriangle className="w-3 h-3 text-rose-600" />
                    Gmail API Error
                  </span>
                ) : data.poller?.isRunning ? (
                  <a
                    href={data.poller?.authUrl || 'http://localhost:5000/api/integrations/gmail/auth'}
                    className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 flex items-center gap-1 transition-colors cursor-pointer"
                    title={data.poller?.statusNote || 'Click to authorize Gmail OAuth'}
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-600 animate-pulse" />
                    <span>OAuth Required ({data.poller?.monitoredMailbox || 'burnout851@gmail.com'}) — Click to Connect</span>
                    <ArrowUpRight className="w-3 h-3" />
                  </a>
                ) : (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-700 border border-slate-200 flex items-center gap-1">
                    Poller Inactive
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Each incoming email from <strong>kishanmnaidu2005@gmail.com</strong> generates a new independent AI analysis and report.
              </p>
            </div>
          </div>
          <span className="text-xs text-slate-500 font-medium">
            {(() => {
              const visibleCount = (data.recentEmailReports || []).filter((r) => !dismissedReports.has(r.reportId)).length;
              return visibleCount > 0
                ? `${visibleCount} report${visibleCount > 1 ? 's' : ''} available`
                : 'Waiting for event';
            })()}
          </span>
        </div>

        {data.recentEmailReports && data.recentEmailReports.filter((r) => !dismissedReports.has(r.reportId)).length > 0 ? (
          <div className="divide-y divide-slate-100">
            {data.recentEmailReports.filter((r) => !dismissedReports.has(r.reportId)).map((rep) => (
              <div
                key={rep.reportId}
                className="p-5 hover:bg-slate-50/70 transition-colors flex flex-col md:flex-row md:items-start justify-between gap-4 relative"
              >
                {/* Dismiss / Close button */}
                <button
                  onClick={() => setDismissedReports((prev) => new Set(prev).add(rep.reportId))}
                  className="absolute top-3 right-3 p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors z-10"
                  title="Dismiss this report card"
                  aria-label="Dismiss report"
                >
                  <X className="w-4 h-4" />
                </button>

                <div className="space-y-1.5 flex-1 pr-8">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-2 py-0.5 rounded text-xs font-bold bg-slate-900 text-white font-mono">
                      {rep.employeeCode}
                    </span>
                    <span className="text-xs font-bold text-slate-900">{rep.employeeName}</span>
                    <span className="text-xs text-slate-400">•</span>
                    <span className="text-xs text-slate-600 font-medium">{rep.employeeEmail}</span>
                    <span className="text-xs text-slate-400">•</span>
                    <RiskBadge level={rep.riskLevel} score={rep.compositeScore} size="sm" />
                    <span className="text-xs text-slate-400">•</span>
                    <span className="text-[11px] text-slate-500 font-medium">
                      Received: {new Date(rep.emailEvent.receivedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                    {rep.emailEvent.isAfterHours && (
                      <span className="text-[10px] font-semibold text-purple-700 bg-purple-50 px-2 py-0.5 rounded border border-purple-200">
                        After-Hours Activity
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2 text-xs text-slate-700 font-medium">
                    <span className="text-slate-400 font-normal">Subject:</span>
                    <span>"{rep.emailEvent.subject}"</span>
                  </div>

                  <p className="text-xs text-slate-600 leading-relaxed max-w-3xl">
                    {rep.whatChanged}
                  </p>

                  <div className="flex items-center gap-3 text-[11px] text-slate-500 flex-wrap pt-1">
                    <span className="bg-slate-100 px-2 py-0.5 rounded font-mono">
                      Jira KAN: {rep.jiraSummary.openIssues} open tasks
                    </span>
                    <span className="bg-slate-100 px-2 py-0.5 rounded font-mono">
                      Isolation Forest: {rep.anomalyScore.toFixed(2)}
                    </span>
                    <span className="text-emerald-700 font-semibold flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" />
                      Status: {rep.processingStatus}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0 mt-1">
                  <button
                    onClick={() => onNavigate(`/risk-analysis?reportId=${rep.reportId}`)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg shadow-xs transition-colors"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>View Risk Analysis</span>
                    <ExternalLink className="w-3 h-3 opacity-70" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : !data.poller?.isGmailConnected ? (
          <div className="p-8 text-center space-y-3 bg-amber-50/40">
            <div className="w-10 h-10 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="text-sm font-bold text-slate-900">
              Gmail OAuth Authorization Required
            </div>
            <p className="text-xs text-slate-600 max-w-lg mx-auto">
              {data.poller?.statusNote || 'Access token is missing in backend storage. One-time Google OAuth authorization is required to access the monitored mailbox.'}
            </p>
            <div className="text-[11px] font-mono text-slate-500 bg-white border border-slate-200/80 rounded-lg p-2.5 max-w-md mx-auto text-left space-y-1">
              <div><strong>Monitored Mailbox:</strong> {data.poller?.monitoredMailbox || 'burnout851@gmail.com'}</div>
              <div><strong>Monitored Sender:</strong> {data.poller?.monitoredEmployeeEmail || 'kishanmnaidu2005@gmail.com'}</div>
              <div><strong>Status:</strong> {data.poller?.status || 'NOT_CONNECTED'}</div>
            </div>
            <div className="pt-2">
              <a
                href={data.poller?.authUrl || 'http://localhost:5000/api/integrations/gmail/auth'}
                className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold shadow-xs transition-colors"
              >
                <Mail className="w-4 h-4" />
                <span>Connect & Authorize {data.poller?.monitoredMailbox || 'burnout851@gmail.com'}</span>
                <ArrowUpRight className="w-3.5 h-3.5 opacity-80" />
              </a>
            </div>
          </div>
        ) : (
          <div className="p-8 text-center space-y-2">
            <Mail className="w-8 h-8 text-slate-300 mx-auto" />
            <div className="text-sm font-semibold text-slate-800">
              No Employee Email Reports Processed Yet
            </div>
            <p className="text-xs text-slate-500 max-w-lg mx-auto">
              Send an email from <strong>kishanmnaidu2005@gmail.com</strong> to <strong>burnout851@gmail.com</strong>. The 30-second poller will detect the new message, pull live Jira data for project KAN, execute Isolation Forest & TreeSHAP, and display the new independent report here.
            </p>
          </div>
        )}
      </div>
      )}


      {/* Live Jira Cloud Project Summary (Real Retrieved Data) */}
      {data.jira && (
        <div className="bg-white rounded-xl border border-slate-200/90 shadow-xs overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-50/60">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm font-bold text-slate-900">
                  Live Jira Cloud Workload — Project {data.jira.projectKey}
                  {data.jira.projectName ? ` (${data.jira.projectName})` : ''}
                </h3>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                    data.jira.connected
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      : 'bg-amber-50 text-amber-800 border-amber-200'
                  }`}
                >
                  {data.jira.connected ? 'Jira Live Connected' : data.jira.status}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                {data.jira.mappedEmployee
                  ? `Mapped ${data.jira.mappedEmployee.employeeCode} (${data.jira.mappedEmployee.displayName}) → Jira Account ${data.jira.mappedEmployee.jiraAccountId}`
                  : data.jira.statusNote}
              </p>
            </div>
            {data.jira.lastSyncAt && (
              <span className="text-[11px] text-slate-500 font-mono">
                Synced: {new Date(data.jira.lastSyncAt).toLocaleTimeString()}
              </span>
            )}
          </div>

          {data.jira.projectMetrics.dataSufficiency === 'SUFFICIENT_DATA' ? (
            <div className="p-5 space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                <div className="bg-slate-50 border border-slate-200/80 rounded-lg p-3">
                  <div className="text-[10px] font-semibold uppercase text-slate-500">Project Issues</div>
                  <div className="text-lg font-bold text-slate-900">{data.jira.projectMetrics.totalIssues}</div>
                  <div className="text-[10px] text-slate-500">EMP001: {data.jira.employeeMetrics.totalIssues} assigned</div>
                </div>
                <div className="bg-slate-50 border border-slate-200/80 rounded-lg p-3">
                  <div className="text-[10px] font-semibold uppercase text-slate-500">Open Tasks</div>
                  <div className="text-lg font-bold text-blue-700">{data.jira.projectMetrics.openIssues}</div>
                  <div className="text-[10px] text-slate-500">EMP001: {data.jira.employeeMetrics.openIssues} open</div>
                </div>
                <div className="bg-slate-50 border border-slate-200/80 rounded-lg p-3">
                  <div className="text-[10px] font-semibold uppercase text-slate-500">Completed</div>
                  <div className="text-lg font-bold text-emerald-700">{data.jira.projectMetrics.completedIssues}</div>
                  <div className="text-[10px] text-slate-500">{data.jira.projectMetrics.completionRate}% rate</div>
                </div>
                <div className="bg-slate-50 border border-slate-200/80 rounded-lg p-3">
                  <div className="text-[10px] font-semibold uppercase text-slate-500">Overdue Tasks</div>
                  <div className="text-lg font-bold text-rose-700">{data.jira.projectMetrics.overdueIssues}</div>
                  <div className="text-[10px] text-slate-500">EMP001: {data.jira.employeeMetrics.overdueIssues} overdue</div>
                </div>
                <div className="bg-slate-50 border border-slate-200/80 rounded-lg p-3">
                  <div className="text-[10px] font-semibold uppercase text-slate-500">Due Soon (≤3d)</div>
                  <div className="text-lg font-bold text-amber-700">{data.jira.projectMetrics.dueSoonIssues}</div>
                  <div className="text-[10px] text-slate-500">EMP001: {data.jira.employeeMetrics.dueSoonIssues} due soon</div>
                </div>
                <div className="bg-slate-50 border border-slate-200/80 rounded-lg p-3">
                  <div className="text-[10px] font-semibold uppercase text-slate-500">Deadline Pressure</div>
                  <div className="text-lg font-bold text-orange-700">{data.jira.projectMetrics.deadlinePressure}%</div>
                  <div className="text-[10px] text-slate-500">EMP001: {data.jira.employeeMetrics.deadlinePressure}%</div>
                </div>
              </div>

              {data.jira.issues.length > 0 && (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 text-[10px] uppercase text-slate-500">
                        <th className="py-2 pr-3 font-semibold">Key</th>
                        <th className="py-2 pr-3 font-semibold">Summary</th>
                        <th className="py-2 pr-3 font-semibold">Status</th>
                        <th className="py-2 pr-3 font-semibold">Mapped Employee</th>
                        <th className="py-2 font-semibold">Due Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.jira.issues.slice(0, 10).map((issue) => (
                        <tr key={issue.issueKey} className="hover:bg-slate-50/70">
                          <td className="py-2 pr-3 font-mono font-semibold text-blue-700">{issue.issueKey}</td>
                          <td className="py-2 pr-3 text-slate-800">{issue.summary}</td>
                          <td className="py-2 pr-3">
                            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[11px]">
                              {issue.status}
                            </span>
                          </td>
                          <td className="py-2 pr-3 font-mono text-[11px] text-slate-600">
                            {issue.employeeCode || (issue.assigneeAccountId ? issue.assigneeAccountId : 'Unassigned')}
                          </td>
                          <td className="py-2 font-mono text-[11px] text-slate-600">
                            {issue.dueDate || '—'}
                            {issue.isOverdue && (
                              <span className="ml-1.5 text-[10px] text-rose-700 font-semibold">(Overdue)</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : (
            <div className="p-5 text-xs text-slate-500">
              {data.jira.projectMetrics.statusNote || data.jira.statusNote}
            </div>
          )}
        </div>
      )}

      {/* 6 KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        <StatCard
          title="Team Members"
          value={kpis.teamMembers}
          subtitle="Monitored in cohort"
          icon={<Users className="w-4 h-4 text-blue-600" />}
          tooltip="Aggregated headcount across evaluated cohort"
        />

        <StatCard
          title="Active Workload"
          value={`${kpis.activeWorkloadPercent}%`}
          change={{
            value: '+12%',
            isPositiveTrend: false,
            text: 'vs 4-wk baseline',
          }}
          icon={<Activity className="w-4 h-4 text-amber-600" />}
          tooltip="Sprint task capacity utilization relative to standard baseline"
        />

        <StatCard
          title="After-Hours Activity"
          value={`${kpis.afterHoursPercent}%`}
          change={{
            value: '+19%',
            isPositiveTrend: false,
            text: 'elevated',
          }}
          icon={<Moon className="w-4 h-4 text-purple-600" />}
          tooltip="Activity logged outside 08:00–18:00 window and on weekends"
        />

        <StatCard
          title="Meeting Load"
          value={`${kpis.meetingLoadHours} hrs`}
          subtitle="weekly avg / person"
          change={{
            value: '+3.4h',
            isPositiveTrend: false,
            text: 'vs norm',
          }}
          icon={<Clock className="w-4 h-4 text-indigo-600" />}
          tooltip="Total synchronous meeting duration per team member per week"
        />

        <StatCard
          title="Open Tasks"
          value={kpis.openTasks}
          subtitle="Active sprint backlog"
          icon={<CheckCircle2 className="w-4 h-4 text-emerald-600" />}
          tooltip="Current uncompleted deliverables across active integration boards"
        />

        <StatCard
          title="Risk Indicators"
          value={`${kpis.emergingRiskPatterns} patterns`}
          subtitle="Multi-factor signals"
          badge={kpis.emergingRiskPatterns > 3 ? 'Review Needed' : 'Stable'}
          icon={<AlertTriangle className="w-4 h-4 text-rose-600" />}
          tooltip="Emerging multi-factor work-pattern risks. Not an employee burnout count or diagnosis."
        />
      </div>

      {/* Section: Main Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Chart 1: Burnout-Risk Trend */}
        <div className="bg-white p-5 rounded-xl border border-slate-200/90 shadow-xs">
          <div className="flex items-start justify-between mb-4">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-slate-900">Composite Work-Pattern Risk Trend</h3>
                <span className="text-[10px] uppercase font-mono px-1.5 py-0.5 bg-slate-100 text-slate-600 rounded">
                  JD-R Model
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Composite work-pattern risk indicator over a 6-week rolling window.
              </p>
            </div>
            <div className="relative group/chartinfo">
              <Info className="w-4 h-4 text-slate-400 cursor-help" />
              <div className="absolute right-0 top-full mt-2 hidden group-hover/chartinfo:block w-64 p-2.5 bg-slate-900 text-white text-[11px] rounded-lg shadow-xl z-50 pointer-events-none leading-relaxed">
                This indicator represents a combination of work-pattern signals (workload velocity, after-hours ratio, meeting density) and is <strong>NOT a medical diagnosis</strong>.
              </div>
            </div>
          </div>

          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={charts.riskTrend} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                <XAxis dataKey="week" stroke="#94a3b8" fontSize={11} tickLine={false} />
                <YAxis stroke="#94a3b8" fontSize={11} domain={[0, 100]} tickLine={false} />
                <Tooltip
                  content={({ active, payload }) => {
                    if (active && payload && payload.length) {
                      const val = payload[0].value as number;
                      return (
                        <div className="bg-slate-900 text-white p-2.5 rounded-lg shadow-xl text-xs space-y-1">
                          <div className="font-semibold">{payload[0].payload.week}</div>
                          <div className="text-blue-300">Composite Risk Indicator: {val} / 100</div>
                          <div className="text-[10px] text-slate-400">
                            Baseline benchmark: 40 | Pattern requires &gt;2 wks elevation
                          </div>
                        </div>
                      );
                    }
                    return null;
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Line
                  type="monotone"
                  dataKey="compositeRisk"
                  name="Composite Risk Indicator"
                  stroke="#3b82f6"
                  strokeWidth={2.5}
                  dot={{ r: 4, fill: '#3b82f6' }}
                  activeDot={{ r: 6 }}
                />
                <Line
                  type="monotone"
                  dataKey="benchmark"
                  name="Baseline Healthy Benchmark"
                  stroke="#94a3b8"
                  strokeDasharray="4 4"
                  strokeWidth={1.5}
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400">
            <span>Historical Baseline: 4-week moving average</span>
            <span>Non-medical index</span>
          </div>
        </div>

        {/* Chart 2: Workload Trend */}
        <div className="bg-white p-5 rounded-xl border border-slate-200/90 shadow-xs">
          <div className="flex items-start justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Workload & Task Velocity Trend</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Comparison of open tasks, completed tasks, and average workload capacity.
              </p>
            </div>
            <span className="text-xs font-medium text-slate-500">Jira & GitHub</span>
          </div>

          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={charts.workloadTrend} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorWorkload" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#6366f1" stopOpacity={0.2} />
                    <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                <XAxis dataKey="week" stroke="#94a3b8" fontSize={11} tickLine={false} />
                <YAxis stroke="#94a3b8" fontSize={11} tickLine={false} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Area
                  type="monotone"
                  dataKey="averageWorkload"
                  name="Avg Workload (%)"
                  stroke="#6366f1"
                  fillOpacity={1}
                  fill="url(#colorWorkload)"
                />
                <Line
                  type="monotone"
                  dataKey="openTasks"
                  name="Open Tasks"
                  stroke="#ef4444"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                />
                <Line
                  type="monotone"
                  dataKey="completedTasks"
                  name="Completed Tasks"
                  stroke="#10b981"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 pt-2 border-t border-slate-100 text-[11px] text-slate-400">
            Intake velocity is currently outpacing completion by 18% over the past 2 weeks.
          </div>
        </div>

        {/* Chart 3: After-Hours Activity */}
        <div className="bg-white p-5 rounded-xl border border-slate-200/90 shadow-xs">
          <div className="flex items-start justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Work-Hour Distribution (Normal vs After-Hours)</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Proportion of activity recorded during standard hours vs after-hours / weekends.
              </p>
            </div>
            <span className="text-[11px] font-medium text-purple-700 bg-purple-50 px-2 py-0.5 rounded-full border border-purple-200">
              Recovery Risk Signal
            </span>
          </div>

          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.afterHoursTrend} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                <XAxis dataKey="week" stroke="#94a3b8" fontSize={11} tickLine={false} />
                <YAxis stroke="#94a3b8" fontSize={11} domain={[0, 100]} tickLine={false} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="normalHours" name="Standard Operational Hours (%)" fill="#0ea5e9" stackId="a" />
                <Bar dataKey="afterHours" name="After-Hours & Weekends (%)" fill="#8b5cf6" stackId="a" />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 pt-2 border-t border-slate-100 text-[11px] text-slate-400">
            After-hours work has increased from 12% to 31% over the observed 6-week timeframe.
          </div>
        </div>

        {/* Chart 4: Meeting Workload */}
        <div className="bg-white p-5 rounded-xl border border-slate-200/90 shadow-xs">
          <div className="flex items-start justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Synchronous Meeting Workload</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Meeting volume, total meeting hours, and average meeting duration.
              </p>
            </div>
            <span className="text-xs text-slate-500">Teams / Outlook Metadata</span>
          </div>

          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.meetingTrend} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                <XAxis dataKey="week" stroke="#94a3b8" fontSize={11} tickLine={false} />
                <YAxis stroke="#94a3b8" fontSize={11} tickLine={false} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="totalMeetingHours" name="Total Meeting Hours (hrs)" fill="#3b82f6" />
                <Bar dataKey="meetingCount" name="Meeting Count (weekly)" fill="#93c5fd" />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 pt-2 border-t border-slate-100 text-[11px] text-slate-400">
            Weekly meeting hours currently occupy &gt;50% of available focus-work hours.
          </div>
        </div>
      </div>

      {/* Chart 5: Sentiment Trend & Privacy Note */}
      <div className="bg-white p-5 rounded-xl border border-slate-200/90 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-slate-900">Authorized Work Sentiment Trend</h3>
              <span className="text-[10px] bg-slate-100 text-slate-700 px-2 py-0.5 rounded font-mono font-medium">
                DistilBERT Abstraction
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Aggregated work-related sentiment polarity over time.
            </p>
          </div>
          <div className="text-[11px] bg-blue-50 text-blue-800 px-3 py-1.5 rounded-lg border border-blue-200 max-w-md">
            <strong>Privacy Note:</strong> Sentiment analysis uses only authorized work-related content. Private conversations are never displayed.
          </div>
        </div>

        <div className="h-60">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={charts.sentimentTrend} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
              <XAxis dataKey="week" stroke="#94a3b8" fontSize={11} tickLine={false} />
              <YAxis stroke="#94a3b8" fontSize={11} domain={[0, 100]} tickLine={false} />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Area
                type="monotone"
                dataKey="positive"
                name="Positive Tone (%)"
                stroke="#10b981"
                fill="#10b981"
                fillOpacity={0.2}
                stackId="1"
              />
              <Area
                type="monotone"
                dataKey="neutral"
                name="Neutral Tone (%)"
                stroke="#94a3b8"
                fill="#94a3b8"
                fillOpacity={0.2}
                stackId="1"
              />
              <Area
                type="monotone"
                dataKey="negative"
                name="Friction / Blocker (%)"
                stroke="#f43f5e"
                fill="#f43f5e"
                fillOpacity={0.2}
                stackId="1"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Section: Recent Alerts Panel */}
      <div className="bg-white rounded-xl border border-slate-200/90 shadow-xs overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600" />
            <h3 className="text-sm font-bold text-slate-900">Recent Emerging Risk Pattern Alerts</h3>
          </div>
          <button
            onClick={() => onNavigate('/alerts')}
            className="text-xs font-semibold text-blue-600 hover:text-blue-700 flex items-center gap-1"
          >
            View all alerts ({recentAlerts.length}) <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="divide-y divide-slate-100">
          {recentAlerts.map((alert) => (
            <div key={alert.id} className="p-5 hover:bg-slate-50/70 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1.5 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <RiskBadge level={alert.severity} size="sm" />
                  <span className="text-xs font-bold text-slate-900">{alert.teamName}</span>
                  <span className="text-xs text-slate-400">•</span>
                  <span className="text-xs text-slate-500 font-medium">{alert.indicator}</span>
                  <span className="text-xs text-slate-400">•</span>
                  <span className="text-[11px] text-slate-400">{alert.date}</span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">{alert.explanation}</p>
                <div className="text-[11px] text-slate-500 italic bg-slate-50 inline-block px-2 py-0.5 rounded border border-slate-100">
                  {alert.baselineComparison}
                </div>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <button
                  onClick={() => onNavigate('/risk-analysis')}
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg transition-colors flex items-center gap-1"
                >
                  <span>View analysis</span>
                  <ExternalLink className="w-3 h-3 text-slate-400" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
