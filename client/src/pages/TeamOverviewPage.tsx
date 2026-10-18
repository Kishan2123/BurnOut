import React, { useEffect, useState } from 'react';
import { Users, BarChart2, Calendar, Clock, Activity, AlertTriangle, ArrowUpDown, ChevronRight } from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { RiskBadge } from '../components/common/RiskBadge.js';
import { api } from '../services/api.js';
import { Team } from '../types/index.js';
import { useAuth } from '../context/AuthContext.js';
import { useFilters } from '../context/FilterContext.js';

interface TeamOverviewPageProps {
  onNavigate: (path: string) => void;
}

export const TeamOverviewPage: React.FC<TeamOverviewPageProps> = ({ onNavigate }) => {
  const { role } = useAuth();
  const { selectedTeamId } = useFilters();
  const [teams, setTeams] = useState<Team[]>([]);
  const [selectedTeam, setSelectedTeam] = useState<Team | null>(null);
  const [teamDetails, setTeamDetails] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api.getTeams('All')
      .then((res) => {
        const teamList = Array.isArray(res?.teams) ? res.teams : [];
        setTeams(teamList);

        // Sync with global filter if specific team is chosen
        let target = teamList[0] || null;
        if (selectedTeamId && selectedTeamId !== 'all') {
          const match = teamList.find((t) => t.id === selectedTeamId);
          if (match) target = match;
        } else {
          target = teamList.find((t) => t.id === 'team_eng') || teamList[0] || null;
        }

        setSelectedTeam(target);
        if (target) {
          api.getTeamDetails(target.id)
            .then((d) => setTeamDetails(d))
            .catch((e) => console.warn('Error fetching team details:', e));
        }
        setLoading(false);
      })
      .catch((err) => {
        console.error('Error fetching teams:', err);
        setLoading(false);
      });
  }, [selectedTeamId]);

  const handleSelectTeam = (t: Team) => {
    setSelectedTeam(t);
    api.getTeamDetails(t.id).then((d) => setTeamDetails(d)).catch(() => {});
  };

  if (loading || !selectedTeam) {
    return (
      <div className="p-8 text-center text-slate-500 animate-pulse">
        Loading team analytics...
      </div>
    );
  }

  // Workload comparison dataset for all teams
  const workloadComparisonData = teams.map((t) => ({
    name: t.name.replace('Management', 'Mgmt').replace('Engineering', 'Eng'),
    activeWorkload: Number(t.activeWorkloadPercent) || 0,
    afterHours: Number(t.afterHoursPercent) || 0,
    meetingHours: Number(t.weeklyMeetingHours) || 0,
    risk: t.riskLevel,
  }));

  const totalTasks = (selectedTeam.openTasks || 0) + (selectedTeam.completedTasks || 0);
  const memberCount = selectedTeam.memberCount || 1;
  const avgTasksPerPerson = memberCount > 0 ? (totalTasks / memberCount).toFixed(1) : '0.0';

  // Safe metrics calculations to guarantee NO NaN / undefined
  const weeklyAfterHours = Number(teamDetails?.weeklyVsMonthly?.weekly?.afterHoursPercent ?? selectedTeam.afterHoursPercent ?? 0);
  const baselineAfterHours = Number(teamDetails?.weeklyVsMonthly?.monthlyBaseline?.afterHoursPercent ?? weeklyAfterHours);
  const afterHoursDiff = Math.max(0, weeklyAfterHours - baselineAfterHours);

  const weeklyMeetings = Number(teamDetails?.weeklyVsMonthly?.weekly?.meetingHours ?? selectedTeam.weeklyMeetingHours ?? 0);
  const baselineMeetings = Number(teamDetails?.weeklyVsMonthly?.monthlyBaseline?.meetingHours ?? weeklyMeetings);
  const meetingDiff = Number((weeklyMeetings - baselineMeetings).toFixed(1));

  const weeklyCompletion = Number(teamDetails?.weeklyVsMonthly?.weekly?.taskCompletionRate ?? 85);
  const baselineCompletion = Number(teamDetails?.weeklyVsMonthly?.monthlyBaseline?.taskCompletionRate ?? 85);

  return (
    <div className="space-y-8">
      {/* Page Title - duplicate local department filter removed */}
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Team Overview & Comparison</h1>
        <p className="text-xs text-slate-500 mt-1">
          Aggregated work-pattern indicators across teams without exposing individual surveillance metrics.
        </p>
      </div>

      {/* Selected Team KPI Strip */}
      <div className="bg-white border border-slate-200/90 rounded-xl p-6 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between pb-5 border-b border-slate-100 gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-bold text-slate-900">{selectedTeam.name}</h2>
              <RiskBadge level={selectedTeam.riskLevel} score={selectedTeam.compositeRiskScore} />
            </div>
            <div className="text-xs text-slate-500 mt-1">
              Department: <span className="font-semibold text-slate-700">{selectedTeam.department}</span> • Lead: <span className="font-semibold text-slate-700">{selectedTeam.leadName}</span> • Cohort Size: <span className="font-semibold text-slate-700">{selectedTeam.memberCount} members</span>
            </div>
          </div>

          <button
            onClick={() => onNavigate('/risk-analysis')}
            className="px-3.5 py-2 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold rounded-lg transition-colors border border-blue-200 flex items-center gap-1.5 self-start md:self-auto"
          >
            <span>View SHAP Attribution</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Selected Team 8 Metrics Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-4 pt-5">
          <div className="p-3 bg-slate-50/70 rounded-lg border border-slate-100">
            <span className="text-[10px] uppercase font-bold text-slate-400 block">Members</span>
            <span className="text-lg font-bold text-slate-900 mt-1 block">{selectedTeam.memberCount}</span>
            <span className="text-[10px] text-slate-500">Cohort size</span>
          </div>

          <div className="p-3 bg-slate-50/70 rounded-lg border border-slate-100">
            <span className="text-[10px] uppercase font-bold text-slate-400 block">Active Workload</span>
            <span className="text-lg font-bold text-slate-900 mt-1 block">{selectedTeam.activeWorkloadPercent}%</span>
            <span className="text-[10px] text-slate-500">Of sprint capacity</span>
          </div>

          <div className="p-3 bg-slate-50/70 rounded-lg border border-slate-100">
            <span className="text-[10px] uppercase font-bold text-slate-400 block">Avg Tasks/Person</span>
            <span className="text-lg font-bold text-slate-900 mt-1 block">{avgTasksPerPerson}</span>
            <span className="text-[10px] text-slate-500">Open + done</span>
          </div>

          <div className="p-3 bg-slate-50/70 rounded-lg border border-slate-100">
            <span className="text-[10px] uppercase font-bold text-slate-400 block">Open Tasks</span>
            <span className="text-lg font-bold text-amber-600 mt-1 block">{selectedTeam.openTasks}</span>
            <span className="text-[10px] text-slate-500">In flight</span>
          </div>

          <div className="p-3 bg-slate-50/70 rounded-lg border border-slate-100">
            <span className="text-[10px] uppercase font-bold text-slate-400 block">Completed</span>
            <span className="text-lg font-bold text-emerald-600 mt-1 block">{selectedTeam.completedTasks}</span>
            <span className="text-[10px] text-slate-500">Past sprint</span>
          </div>

          <div className="p-3 bg-slate-50/70 rounded-lg border border-slate-100">
            <span className="text-[10px] uppercase font-bold text-slate-400 block">Meeting Load</span>
            <span className="text-lg font-bold text-slate-900 mt-1 block">{selectedTeam.weeklyMeetingHours} h</span>
            <span className="text-[10px] text-slate-500">Weekly average</span>
          </div>

          <div className="p-3 bg-slate-50/70 rounded-lg border border-slate-100">
            <span className="text-[10px] uppercase font-bold text-slate-400 block">After-Hours</span>
            <span className="text-lg font-bold text-purple-600 mt-1 block">{selectedTeam.afterHoursPercent}%</span>
            <span className="text-[10px] text-slate-500">Non-core hours</span>
          </div>

          <div className="p-3 bg-slate-50/70 rounded-lg border border-slate-100">
            <span className="text-[10px] uppercase font-bold text-slate-400 block">Risk Status</span>
            <div className="mt-1.5">
              <RiskBadge level={selectedTeam.riskLevel} size="sm" />
            </div>
          </div>
        </div>
      </div>

      {/* Cohort Stability & Baseline Comparison (NaN-guarded) */}
      {teamDetails?.weeklyVsMonthly && (
        <div className="bg-white border border-slate-200/90 rounded-xl p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Sprint Cadence vs Baseline</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Current active sprint observations compared against cohort rolling baseline.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 bg-slate-50 rounded-lg border border-slate-200/80">
              <div className="text-xs font-semibold text-slate-600">After-Hours Velocity</div>
              <div className="flex items-baseline gap-2 mt-2">
                <span className="text-xl font-bold text-purple-700">
                  {weeklyAfterHours}%
                </span>
                <span className="text-xs text-slate-500">
                  vs {baselineAfterHours}% baseline
                </span>
              </div>
              <div className="text-[11px] font-medium text-rose-600 mt-1">
                {afterHoursDiff > 0 ? `+${afterHoursDiff}% increase` : 'Normal cadence'}
              </div>
            </div>

            <div className="p-4 bg-slate-50 rounded-lg border border-slate-200/80">
              <div className="text-xs font-semibold text-slate-600">Meeting Hours Weekly</div>
              <div className="flex items-baseline gap-2 mt-2">
                <span className="text-xl font-bold text-slate-900">
                  {weeklyMeetings}h
                </span>
                <span className="text-xs text-slate-500">
                  vs {baselineMeetings}h baseline
                </span>
              </div>
              <div className="text-[11px] font-medium text-amber-600 mt-1">
                {meetingDiff > 0 ? `+${meetingDiff}h above baseline` : 'Within baseline bounds'}
              </div>
            </div>

            <div className="p-4 bg-slate-50 rounded-lg border border-slate-200/80">
              <div className="text-xs font-semibold text-slate-600">Sprint Delivery Rate</div>
              <div className="flex items-baseline gap-2 mt-2">
                <span className="text-xl font-bold text-emerald-600">
                  {weeklyCompletion}%
                </span>
                <span className="text-xs text-slate-500">
                  vs {baselineCompletion}% baseline
                </span>
              </div>
              <div className="text-[11px] font-medium text-slate-500 mt-1">
                Stable throughput
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Cross-Team Workload Comparison Chart */}
      <div className="bg-white border border-slate-200/90 rounded-xl p-5 shadow-xs">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Comparative Team Workload & After-Hours Load</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Cross-team comparison across active departments (Aggregated cohort data).
            </p>
          </div>
        </div>

        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={workloadComparisonData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
              <XAxis dataKey="name" stroke="#94a3b8" fontSize={11} />
              <YAxis stroke="#94a3b8" fontSize={11} />
              <Tooltip />
              <Bar dataKey="activeWorkload" name="Active Workload (%)" fill="#3b82f6" radius={[4, 4, 0, 0]} />
              <Bar dataKey="afterHours" name="After-Hours (%)" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Teams Table - 'Inspect Team' replaced with simple row selection */}
      <div className="bg-white border border-slate-200/90 rounded-xl shadow-xs overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Departmental Teams Directory</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Select a team to display detailed breakdown and historical sprint analytics.
            </p>
          </div>
          <span className="text-xs bg-slate-100 text-slate-600 px-2.5 py-1 rounded-full font-semibold">
            {teams.length} Teams
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50/80 text-slate-500 uppercase font-semibold text-[10px] border-b border-slate-100">
              <tr>
                <th className="px-5 py-3">Team Name</th>
                <th className="px-4 py-3">Department</th>
                <th className="px-4 py-3">Headcount</th>
                <th className="px-4 py-3">Workload</th>
                <th className="px-4 py-3">After-Hours</th>
                <th className="px-4 py-3">Meeting Load</th>
                <th className="px-4 py-3">Work-Pattern Risk</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {teams.map((t) => (
                <tr
                  key={t.id}
                  className={`hover:bg-slate-50/80 transition-colors cursor-pointer ${
                    selectedTeam.id === t.id ? 'bg-blue-50/40' : ''
                  }`}
                  onClick={() => handleSelectTeam(t)}
                >
                  <td className="px-5 py-3 font-semibold text-slate-900">{t.name}</td>
                  <td className="px-4 py-3 text-slate-600">{t.department}</td>
                  <td className="px-4 py-3 text-slate-600">{t.memberCount} members</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <div className="w-16 bg-slate-100 h-2 rounded-full overflow-hidden">
                        <div
                          className={`h-full ${
                            t.activeWorkloadPercent > 80
                              ? 'bg-rose-500'
                              : t.activeWorkloadPercent > 65
                              ? 'bg-amber-500'
                              : 'bg-emerald-500'
                          }`}
                          style={{ width: `${Math.min(100, t.activeWorkloadPercent)}%` }}
                        />
                      </div>
                      <span className="font-medium text-slate-700">{t.activeWorkloadPercent}%</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-purple-700 font-medium">{t.afterHoursPercent}%</td>
                  <td className="px-4 py-3 text-slate-700">{t.weeklyMeetingHours} hrs/wk</td>
                  <td className="px-4 py-3">
                    <RiskBadge level={t.riskLevel} size="sm" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
