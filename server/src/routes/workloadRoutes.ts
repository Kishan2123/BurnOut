import { Router } from 'express';
import { workActivityRepository, teamRepository, DatabaseTeam, jiraRepository } from '../repositories/index.js';
import { envConfig, isSupabaseConfigured } from '../config/supabase.js';
import { SEED_TEAMS } from '../data/seedData.js';
import { workplaceDataService } from '../data/workplaceDataService.js';

export const workloadRouter = Router();

function generateDeterministicHeatmap(workHours: number, afterHoursPct: number) {
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const heatmap: { day: string; hour: number; activityIndex: number }[] = [];
  const baseLoad = Math.min(95, Math.round((workHours / 40) * 65));

  for (let d = 0; d < days.length; d++) {
    const day = days[d];
    const isWeekend = day === 'Sat' || day === 'Sun';

    for (let hour = 0; hour < 24; hour++) {
      let index = 0;
      if (hour >= 9 && hour <= 17) {
        // Core business hours: deterministic curve peaking around mid-day
        const hourPeak = 1 - Math.abs(hour - 14) * 0.08;
        index = isWeekend
          ? Math.round(afterHoursPct * 0.25)
          : Math.round(baseLoad * hourPeak);
      } else if (hour >= 18 && hour <= 23) {
        // Evening after-hours: directly scales with team's afterHoursPct from Supabase
        const lateTaper = 1 - (hour - 18) * 0.12;
        index = Math.round(afterHoursPct * (isWeekend ? 0.35 : 0.9) * lateTaper);
      } else if (hour >= 7 && hour <= 8) {
        // Morning ramp-up
        index = isWeekend ? 5 : Math.round(baseLoad * 0.45);
      } else {
        // Late night: minimal baseline
        index = 2;
      }
      heatmap.push({ day, hour, activityIndex: Math.min(100, Math.max(0, index)) });
    }
  }
  return heatmap;
}

function getTeamProjectSplit(team: DatabaseTeam | null, openTasks: number) {
  const dept = team ? team.department : 'Engineering';
  let projects: { name: string; share: number; color: string }[] = [];

  if (dept === 'Engineering' || dept === 'Infrastructure') {
    projects = [
      { name: 'Platform Core Refactor', share: 0.45, color: '#3b82f6' },
      { name: 'API Gateway & Security', share: 0.30, color: '#6366f1' },
      { name: 'Infrastructure Scaling', share: 0.25, color: '#0ea5e9' },
    ];
  } else if (dept === 'Product' || dept === 'Design') {
    projects = [
      { name: 'Q4 Product Roadmap', share: 0.50, color: '#3b82f6' },
      { name: 'Design System 2.0', share: 0.30, color: '#8b5cf6' },
      { name: 'User Research & Journey', share: 0.20, color: '#ec4899' },
    ];
  } else if (dept === 'Commercial' || dept === 'Marketing') {
    projects = [
      { name: 'Enterprise Client Pipeline', share: 0.50, color: '#3b82f6' },
      { name: 'Growth Campaign Launch', share: 0.30, color: '#10b981' },
      { name: 'Partner Integrations', share: 0.20, color: '#f59e0b' },
    ];
  } else {
    projects = [
      { name: 'Support Queue Optimization', share: 0.45, color: '#3b82f6' },
      { name: 'Operational Pacing Review', share: 0.35, color: '#14b8a6' },
      { name: 'Workforce Health Baseline', share: 0.20, color: '#6366f1' },
    ];
  }

  let distributed = 0;
  return projects.map((p, idx) => {
    const val = idx === projects.length - 1 ? Math.max(1, openTasks - distributed) : Math.max(1, Math.round(openTasks * p.share));
    distributed += val;
    return { name: p.name, value: val, color: p.color };
  });
}

async function handleWorkloadRequest(targetTeamId: string, res: any) {
  // Live / Database Mode with Supabase
  if (!envConfig.isDemoMode && isSupabaseConfigured()) {
    try {
      const dbTasks = await workActivityRepository.getTasks(targetTeamId);
      const dbActivities = await workActivityRepository.getWorkActivity(targetTeamId);
      const dbTeam = await teamRepository.getTeamById(targetTeamId);

      if (dbTasks.length > 0 || dbActivities.length > 0) {
        const latestTask = dbTasks[dbTasks.length - 1] || dbTasks[0];
        const latestAct = dbActivities[dbActivities.length - 1] || dbActivities[0];
        const jiraMetrics = await jiraRepository.getAnalyticsMetrics();
        const openTasks = jiraMetrics.hasData
          ? jiraMetrics.openTasks
          : Number(latestTask?.open_tasks ?? (dbTeam?.open_tasks ?? 23));
        const completedTasks = jiraMetrics.hasData
          ? jiraMetrics.totalCompleted
          : Number(latestTask?.tasks_completed ?? (dbTeam?.completed_tasks ?? 40));
        const tasksAssigned = jiraMetrics.hasData
          ? jiraMetrics.totalAssigned
          : Number(latestTask?.tasks_assigned ?? (openTasks + completedTasks));
        const avgCycleTimeDays = jiraMetrics.hasData
          ? jiraMetrics.cycleTimeDays
          : Number(latestTask?.cycle_time_days ? Number(latestTask.cycle_time_days).toFixed(1) : '4.4');

        const deadlinePressureScore = jiraMetrics.hasData
          ? Math.round(jiraMetrics.deadlinePressure)
          : Math.round(Number(latestAct?.deadline_pressure ?? 86));
        const afterHoursPct = Math.round(Number(latestAct?.after_hours_activity ?? (dbTeam ? Number(dbTeam.after_hours_percent) : 31)));
        const workHours = Number(latestAct?.work_hours ?? 44);

        const overdueTasks = jiraMetrics.hasData
          ? jiraMetrics.overdueTasks
          : Math.max(1, Math.round(openTasks * (deadlinePressureScore / 250)));
        const dueThisWeek = jiraMetrics.hasData
          ? jiraMetrics.dueSoonTasks
          : Math.max(1, Math.round(openTasks * 0.55));
        const highPriorityDue = Math.max(1, Math.round(openTasks * (deadlinePressureScore / 200)));

        const byProject = getTeamProjectSplit(dbTeam, openTasks);
        const byCategory = [
          { name: 'Features', value: Math.max(1, Math.round(openTasks * 0.5)), color: '#3b82f6' },
          { name: 'Bug Fixes', value: Math.max(1, Math.round(openTasks * 0.3)), color: '#ef4444' },
          { name: 'Tech Debt', value: Math.max(1, openTasks - Math.round(openTasks * 0.5) - Math.round(openTasks * 0.3)), color: '#10b981' },
        ];
        const byPriority = [
          { name: 'Critical (P0)', value: highPriorityDue, color: '#ef4444' },
          { name: 'High (P1)', value: Math.max(1, Math.round(openTasks * 0.45)), color: '#f97316' },
          { name: 'Medium (P2)', value: Math.max(1, openTasks - highPriorityDue - Math.round(openTasks * 0.45)), color: '#eab308' },
        ];

        return res.json({
          teamId: targetTeamId,
          teamName: dbTeam ? dbTeam.name : 'Core Engineering',
          summary: {
            openTasks,
            completedTasks,
            overdueTasks,
            tasksAssigned,
            avgCycleTimeDays,
            deadlinePressureScore,
          },
          deadlinePressure: {
            dueThisWeek,
            overdue: overdueTasks,
            highPriorityDue,
            deadlineConcentrationRatio: Number((Math.min(95, deadlinePressureScore) / 100).toFixed(2)),
          },
          workHourBreakdown: {
            normalHoursPercent: Math.max(0, 100 - afterHoursPct),
            afterHoursPercent: afterHoursPct,
            weekendPercent: Math.round(afterHoursPct * 0.2),
          },
          byProject,
          byCategory,
          byPriority,
          hourlyHeatmap: generateDeterministicHeatmap(workHours, afterHoursPct),
          integrationsActive: [
            {
              name: 'Jira Software',
              status: 'Connected',
              lastSync: 'Synced',
            },
            {
              name: 'GitHub Enterprise',
              status: 'Connected',
              lastSync: 'Synced',
            },
            {
              name: 'Azure DevOps',
              status: 'Not Connected',
              lastSync: null,
            },
          ],
          privacyNotice:
            'Task analytics evaluate aggregate sprint velocity and cycle timing. Personal employee tracking and surveillance ratings are strictly excluded.',
          isLiveMode: true,
          dataSource: 'Supabase PostgreSQL (Database Data)',
        });
      }
    } catch (err: any) {
      console.warn('[WorkloadRoutes] Live query error, falling back to workplaceData:', err.message);
    }
  }

  // Demo Mode or Database Fallback
  const team = SEED_TEAMS.find((t) => t.id === targetTeamId) || SEED_TEAMS[0];
  const records = workplaceDataService.filterRecords(targetTeamId);

  let openTasks = 58;
  let completedTasks = 42;
  let afterHoursPct = 24;
  let workHours = 44;
  let deadlinePressureScore = 78;

  if (records.length > 0) {
    const latestRec = records[records.length - 1];
    workHours = latestRec.work_hours || 44;
    afterHoursPct = Math.round(latestRec.after_hours_activity || 24);
    deadlinePressureScore = Math.round(latestRec.deadline_pressure || 78);
    openTasks = Math.round(workHours * 1.25);
    completedTasks = Math.round(openTasks * 0.65);
  }

  const overdueTasks = Math.max(1, Math.round(openTasks * (deadlinePressureScore / 250)));
  const dueThisWeek = Math.max(1, Math.round(openTasks * 0.55));
  const highPriorityDue = Math.max(1, Math.round(openTasks * (deadlinePressureScore / 200)));

  const byProject = getTeamProjectSplit(null, openTasks);
  const byCategory = [
    { name: 'Feature Development', value: Math.max(1, Math.round(openTasks * 0.5)), color: '#3b82f6' },
    { name: 'Bug Fixes', value: Math.max(1, Math.round(openTasks * 0.3)), color: '#ef4444' },
    { name: 'Infrastructure Maintenance', value: Math.max(1, openTasks - Math.round(openTasks * 0.5) - Math.round(openTasks * 0.3)), color: '#10b981' },
  ];
  const byPriority = [
    { name: 'Critical (P0)', value: highPriorityDue, color: '#ef4444' },
    { name: 'High (P1)', value: Math.max(1, Math.round(openTasks * 0.45)), color: '#f97316' },
    { name: 'Medium (P2)', value: Math.max(1, openTasks - highPriorityDue - Math.round(openTasks * 0.45)), color: '#eab308' },
  ];

  return res.json({
    teamId: targetTeamId,
    teamName: team.name,
    summary: {
      openTasks,
      completedTasks,
      overdueTasks,
      tasksAssigned: openTasks + completedTasks,
      avgCycleTimeDays: 4.4,
      deadlinePressureScore,
    },
    deadlinePressure: {
      dueThisWeek,
      overdue: overdueTasks,
      highPriorityDue,
      deadlineConcentrationRatio: Number((Math.min(95, deadlinePressureScore) / 100).toFixed(2)),
    },
    workHourBreakdown: {
      normalHoursPercent: Math.max(0, 100 - afterHoursPct),
      afterHoursPercent: afterHoursPct,
      weekendPercent: Math.round(afterHoursPct * 0.2),
    },
    byProject,
    byCategory,
    byPriority,
    hourlyHeatmap: generateDeterministicHeatmap(workHours, afterHoursPct),
    integrationsActive: [
      { name: 'Jira Software', status: 'Connected', lastSync: 'Synced' },
      { name: 'GitHub Enterprise', status: 'Connected', lastSync: 'Synced' },
      { name: 'Azure DevOps', status: 'Not Connected', lastSync: null },
    ],
    privacyNotice:
      'Task analytics evaluate aggregate sprint velocity and cycle timing. Personal employee tracking and surveillance ratings are strictly excluded.',
    isLiveMode: false,
    dataSource: 'Synthetic Prototype Dataset (Demo Mode: workplaceData.csv)',
  });
}

workloadRouter.get('/', async (req, res) => {
  const { teamId } = req.query as { teamId?: string };
  const targetTeamId = teamId && teamId.toLowerCase() !== 'all' ? teamId : 'team_eng';
  await handleWorkloadRequest(targetTeamId, res);
});

workloadRouter.get('/:teamId', async (req, res) => {
  const { teamId } = req.params;
  const targetTeamId = teamId && teamId.toLowerCase() !== 'all' ? teamId : 'team_eng';
  await handleWorkloadRequest(targetTeamId, res);
});
