import React, { useEffect, useState } from 'react';
import {
  CheckSquare,
  AlertCircle,
  Clock,
  Layers,
  Flame,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { StatCard } from '../components/common/StatCard.js';
import { api } from '../services/api.js';
import { WorkloadAnalytics } from '../types/index.js';
import { useFilters } from '../context/FilterContext.js';

export const WorkloadPage: React.FC = () => {
  const { selectedTeamId } = useFilters();
  const [data, setData] = useState<WorkloadAnalytics | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api.getWorkload(selectedTeamId)
      .then((res) => {
        setData(res);
        setLoading(false);
      })
      .catch((err) => {
        console.error('Workload load error:', err);
        setLoading(false);
      });
  }, [selectedTeamId]);

  if (loading && !data) {
    return <div className="p-8 text-center text-slate-500 animate-pulse">Loading workload telemetry...</div>;
  }

  const summary = data?.summary || {
    openTasks: 0,
    completedTasks: 0,
    overdueTasks: 0,
    tasksAssigned: 0,
    avgCycleTimeDays: 0,
    deadlinePressureScore: 0,
  };

  const byProject = Array.isArray(data?.byProject) ? data.byProject : [];
  const byCategory = Array.isArray(data?.byCategory) ? data.byCategory : [];
  const byPriority = Array.isArray(data?.byPriority) ? data.byPriority : [];

  const deadlinePressure = data?.deadlinePressure || {
    dueThisWeek: 0,
    overdue: summary.overdueTasks || 0,
    highPriorityDue: 0,
    deadlineConcentrationRatio: 0,
  };

  const hourlyHeatmap = Array.isArray(data?.hourlyHeatmap) ? data.hourlyHeatmap : [];
  const workHourBreakdown = data?.workHourBreakdown || {
    normalHoursPercent: 100,
    afterHoursPercent: 0,
    weekendPercent: 0,
  };

  const daysOfWeek = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const hoursOfDay = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22];

  const getHeatmapColor = (day: string, hour: number) => {
    const item = hourlyHeatmap.find((h) => h.day === day && h.hour === hour);
    if (!item) return 'bg-slate-50 text-slate-300';
    const index = item.activityIndex;
    if (index >= 80) return 'bg-rose-500 text-white font-bold';
    if (index >= 60) return 'bg-amber-400 text-slate-900 font-semibold';
    if (index >= 40) return 'bg-blue-300 text-slate-900';
    if (index >= 20) return 'bg-blue-100 text-slate-700';
    return 'bg-slate-100 text-slate-400';
  };

  const getHeatmapIndex = (day: string, hour: number) => {
    const item = hourlyHeatmap.find((h) => h.day === day && h.hour === hour);
    return item ? `${item.activityIndex}%` : '0%';
  };

  const concentrationRatioPct = Math.round(Number(deadlinePressure.deadlineConcentrationRatio || 0) * 100);

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Workload & Task Analytics</h1>
            <span className="text-xs bg-slate-100 border border-slate-200 text-slate-600 px-2.5 py-0.5 rounded-md font-medium">
              Team: {data?.teamName || 'All Teams'}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Real sprint task tracking, ticket cycle time, deadline concentration, and work-hour distributions.
          </p>
        </div>
      </div>

      {/* Task Metrics KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        <StatCard
          title="Open Tasks"
          value={summary.openTasks}
          subtitle="Sprint backlog active"
          icon={<CheckSquare className="w-4 h-4 text-blue-600" />}
          tooltip="Deliverables currently in progress or awaiting verification"
        />

        <StatCard
          title="Completed Tasks"
          value={summary.completedTasks}
          subtitle="Closed in sprint"
          icon={<Clock className="w-4 h-4 text-emerald-600" />}
        />

        <StatCard
          title="Overdue Tasks"
          value={summary.overdueTasks}
          subtitle="Past scheduled deadline"
          icon={<AlertCircle className="w-4 h-4 text-rose-600" />}
        />

        <StatCard
          title="Tasks Assigned"
          value={summary.tasksAssigned}
          subtitle="Sprint allocation"
          icon={<Layers className="w-4 h-4 text-indigo-600" />}
        />

        <StatCard
          title="Avg Cycle Time"
          value={`${Number(summary.avgCycleTimeDays || 0).toFixed(1)} days`}
          subtitle="In-progress to resolution"
          icon={<Clock className="w-4 h-4 text-amber-600" />}
        />

        <StatCard
          title="Deadline Pressure"
          value={`${summary.deadlinePressureScore}/100`}
          badge={summary.deadlinePressureScore > 70 ? 'High Focus' : summary.deadlinePressureScore > 40 ? 'Moderate' : 'Low'}
          icon={<Flame className="w-4 h-4 text-orange-600" />}
          tooltip="Weighted index of overdue and near-term deliverables"
        />
      </div>

      {/* Deadline Pressure Strip */}
      <div className="bg-gradient-to-r from-orange-50/70 via-amber-50/50 to-slate-50 border border-orange-200/80 rounded-xl p-5 shadow-xs">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Flame className="w-4 h-4 text-orange-600" />
            <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
              Sprint Deadline Pressure Concentration
            </h3>
          </div>
          <span className="text-xs font-semibold text-orange-800 bg-orange-100 px-2.5 py-0.5 rounded-full">
            Concentration Ratio: {isNaN(concentrationRatioPct) ? 0 : concentrationRatioPct}%
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-2">
          <div className="bg-white/90 p-3.5 rounded-lg border border-orange-100">
            <span className="text-[11px] text-slate-500 font-medium">Due Within 7 Days:</span>
            <div className="text-xl font-bold text-slate-900 mt-1">{deadlinePressure.dueThisWeek} deliverables</div>
            <span className="text-[10px] text-slate-400">Scheduled for imminent release</span>
          </div>

          <div className="bg-white/90 p-3.5 rounded-lg border border-orange-100">
            <span className="text-[11px] text-slate-500 font-medium">Critical / High Priority:</span>
            <div className="text-xl font-bold text-rose-600 mt-1">{deadlinePressure.highPriorityDue} tickets</div>
            <span className="text-[10px] text-slate-400">High impact on sprint outcome</span>
          </div>

          <div className="bg-white/90 p-3.5 rounded-lg border border-orange-100">
            <span className="text-[11px] text-slate-500 font-medium">Past Due Tasks:</span>
            <div className="text-xl font-bold text-amber-600 mt-1">{deadlinePressure.overdue} tasks</div>
            <span className="text-[10px] text-slate-400">Requires capacity adjustment</span>
          </div>
        </div>
      </div>

      {/* Task Distribution Charts */}
      {byProject.length > 0 || byCategory.length > 0 || byPriority.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* By Project */}
          <div className="bg-white p-5 rounded-xl border border-slate-200/90 shadow-xs">
            <h3 className="text-sm font-bold text-slate-900 mb-1">Workload by Project Epic</h3>
            <p className="text-xs text-slate-500 mb-4">Task distribution across ongoing initiatives.</p>
            {byProject.length > 0 ? (
              <>
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={byProject}
                        cx="50%"
                        cy="50%"
                        innerRadius={50}
                        outerRadius={75}
                        paddingAngle={3}
                        dataKey="value"
                      >
                        {byProject.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.color || '#3b82f6'} />
                        ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="space-y-1.5 mt-2">
                  {byProject.map((p) => (
                    <div key={p.name} className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-1.5 truncate">
                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: p.color }} />
                        <span className="text-slate-700 truncate">{p.name}</span>
                      </div>
                      <span className="font-semibold text-slate-900">{p.value} tasks</span>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <div className="p-8 text-center text-xs text-slate-400">No epic data recorded.</div>
            )}
          </div>

          {/* By Category */}
          <div className="bg-white p-5 rounded-xl border border-slate-200/90 shadow-xs">
            <h3 className="text-sm font-bold text-slate-900 mb-1">Workload by Deliverable Category</h3>
            <p className="text-xs text-slate-500 mb-4">Functional split of sprint activity.</p>
            {byCategory.length > 0 ? (
              <>
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={byCategory}
                        cx="50%"
                        cy="50%"
                        innerRadius={50}
                        outerRadius={75}
                        paddingAngle={3}
                        dataKey="value"
                      >
                        {byCategory.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.color || '#10b981'} />
                        ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="space-y-1.5 mt-2">
                  {byCategory.map((c) => (
                    <div key={c.name} className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-1.5 truncate">
                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: c.color }} />
                        <span className="text-slate-700 truncate">{c.name}</span>
                      </div>
                      <span className="font-semibold text-slate-900">{c.value} tasks</span>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <div className="p-8 text-center text-xs text-slate-400">No category breakdown available.</div>
            )}
          </div>

          {/* By Priority */}
          <div className="bg-white p-5 rounded-xl border border-slate-200/90 shadow-xs">
            <h3 className="text-sm font-bold text-slate-900 mb-1">Workload by Issue Priority</h3>
            <p className="text-xs text-slate-500 mb-4">Severity breakdown of active tasks.</p>
            {byPriority.length > 0 ? (
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={byPriority} layout="vertical" margin={{ top: 10, right: 20, left: 20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f1f5f9" />
                    <XAxis type="number" stroke="#94a3b8" fontSize={11} />
                    <YAxis dataKey="name" type="category" stroke="#94a3b8" fontSize={10} width={75} />
                    <Tooltip />
                    <Bar dataKey="value" name="Task Count" fill="#3b82f6" radius={[0, 4, 4, 0]}>
                      {byPriority.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color || '#3b82f6'} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="p-8 text-center text-xs text-slate-400">No priority data available.</div>
            )}
          </div>
        </div>
      ) : null}

      {/* Work-Hour Patterns & Activity Heatmap */}
      {hourlyHeatmap.length > 0 && (
        <div className="bg-white p-6 rounded-xl border border-slate-200/90 shadow-xs space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">Work-Hour Temporal Activity Heatmap</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Aggregated task dispatch and activity index by hour of the day and day of week.
              </p>
            </div>

            <div className="flex items-center gap-3 text-xs bg-slate-50 p-1.5 rounded-lg border border-slate-200">
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-blue-500" />
                <span className="text-slate-600">Core Hours (08-18): <strong>{workHourBreakdown.normalHoursPercent}%</strong></span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-purple-500" />
                <span className="text-slate-600">After-Hours: <strong>{workHourBreakdown.afterHoursPercent}%</strong></span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                <span className="text-slate-600">Weekends: <strong>{workHourBreakdown.weekendPercent}%</strong></span>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto pb-2">
            <div className="min-w-[680px]">
              <div className="grid grid-cols-16 gap-1 text-[11px] text-slate-400 font-mono mb-2 text-center">
                <div className="text-left font-bold text-slate-600">Day</div>
                {hoursOfDay.map((h) => (
                  <div key={h}>{h}:00</div>
                ))}
              </div>

              {daysOfWeek.map((day) => (
                <div key={day} className="grid grid-cols-16 gap-1 items-center mb-1.5 text-xs">
                  <div className="font-semibold text-slate-700 text-xs">{day}</div>
                  {hoursOfDay.map((hour) => {
                    const isLate = hour >= 20 || hour < 8;
                    const isWeekend = day === 'Sat' || day === 'Sun';
                    const title = `${day} at ${hour}:00 — Activity: ${getHeatmapIndex(day, hour)}`;
                    return (
                      <div
                        key={hour}
                        title={title}
                        className={`h-8 rounded flex items-center justify-center text-[10px] transition-transform hover:scale-105 cursor-help ${getHeatmapColor(
                          day,
                          hour
                        )} ${isLate || isWeekend ? 'ring-1 ring-purple-300/40' : ''}`}
                      >
                        {getHeatmapIndex(day, hour)}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
