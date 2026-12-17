import { Router } from 'express';
import { workActivityRepository, teamRepository, DatabaseTeam, jiraRepository } from '../repositories/index.js';
import { envConfig, isSupabaseConfigured } from '../config/supabase.js';
import { SEED_TEAMS } from '../data/seedData.js';
import { workplaceDataService } from '../data/workplaceDataService.js';
import { jiraProvider } from '../integrations/jiraProvider.js';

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
  // Live / Database Mode (Supabase + Jira Cloud — NEVER falls back to synthetic CSV)
  if (!envConfig.isDemoMode) {
    try {
      if (jiraProvider.isConfigured() && !jiraProvider.isConnected()) {
        try {
          await jiraProvider.syncLiveIssues();
        } catch (jiraSyncErr: any) {
          console.warn('[WorkloadRoutes] Jira live sync notice:', jiraSyncErr.message);
        }
      }

      const jiraStatus = jiraProvider.getStatus();
      const jiraMetrics = await jiraRepository.getAnalyticsMetrics();

      let dbTasks: any[] = [];
      let dbActivities: any[] = [];
      let dbTeam: DatabaseTeam | null = null;
      let supabaseError: string | null = null;

      if (isSupabaseConfigured()) {
        try {
          dbTasks = await workActivityRepository.getTasks(targetTeamId);
          dbActivities = await workActivityRepository.getWorkActivity(targetTeamId);
          dbTeam = await teamRepository.getTeamById(targetTeamId);
        } catch (dbErr: any) {
          supabaseError = dbErr.message;
          console.warn('[WorkloadRoutes] Supabase query notice:', dbErr.message);
        }
      }

      if (jiraMetrics.hasData || dbTasks.length > 0 || dbActivities.length > 0) {
        const latestTask = dbTasks[dbTasks.length - 1] || dbTasks[0];
        const latestAct = dbActivities[dbActivities.length - 1] || dbActivities[0];
        const openTasks = jiraMetrics.hasData
          ? jiraMetrics.openTasks
          : Number(latestTask?.open_tasks ?? dbTeam?.open_tasks ?? 0);
        const completedTasks = jiraMetrics.hasData
          ? jiraMetrics.totalCompleted
          : Number(latestTask?.tasks_completed ?? dbTeam?.completed_tasks ?? 0);
        const tasksAssigned = jiraMetrics.hasData
          ? jiraMetrics.totalAssigned
          : Number(latestTask?.tasks_assigned ?? openTasks + completedTasks);
        const avgCycleTimeDays = jiraMetrics.hasData
          ? jiraMetrics.cycleTimeDays
          : Number(latestTask?.cycle_time_days ? Number(latestTask.cycle_time_days).toFixed(1) : 0);

        const deadlinePressureScore = jiraMetrics.hasData
          ? Math.round(jiraMetrics.deadlinePressure)
          : Math.round(Number(latestAct?.deadline_pressure ?? 0));
        const afterHoursPct = Math.round(Number(latestAct?.after_hours_activity ?? (dbTeam ? Number(dbTeam.after_hours_percent) : 0)));
        const workHours = Number(latestAct?.work_hours ?? 0);

        const overdueTasks = jiraMetrics.hasData
          ? jiraMetrics.overdueTasks
          : 0;
        const dueThisWeek = jiraMetrics.hasData
          ? jiraMetrics.dueSoonTasks
          : 0;
        const jiraIssues = jiraMetrics.hasData ? await jiraRepository.getIssues() : [];
        const highPriorityDue = jiraMetrics.hasData
          ? jiraIssues.filter((i) => {
              const isDone =
                i.status_category?.toLowerCase() === 'done' ||
                ['done', 'closed', 'resolved'].includes((i.status || '').toLowerCase());
              return !isDone && ['highest', 'high', 'critical'].includes((i.priority || '').toLowerCase());
            }).length
          : 0;

        const byProject = jiraMetrics.hasData
          ? [
              {
                name: `${jiraStatus.projectKey || 'KAN'}: ${jiraStatus.projectName || 'Jira Project'}`,
                value: openTasks,
                color: '#3b82f6',
              },
            ]
          : getTeamProjectSplit(dbTeam, openTasks);

        const statusCounts: Record<string, number> = {};
        if (jiraMetrics.hasData) {
          for (const issue of jiraIssues) {
            const st = issue.status || 'Open';
            statusCounts[st] = (statusCounts[st] || 0) + 1;
          }
        }
        const byCategory = jiraMetrics.hasData
          ? Object.entries(statusCounts).map(([name, value], idx) => ({
              name,
              value,
              color: ['#3b82f6', '#f59e0b', '#10b981', '#6366f1'][idx % 4],
            }))
          : [];

        const priorityCounts: Record<string, number> = {};
        if (jiraMetrics.hasData) {
          for (const issue of jiraIssues) {
            const pr = issue.priority || 'Medium';
            priorityCounts[pr] = (priorityCounts[pr] || 0) + 1;
          }
        }
        const byPriority = jiraMetrics.hasData
          ? Object.entries(priorityCounts).map(([name, value]) => ({
              name,
              value,
              color:
                name.toLowerCase() === 'highest'
                  ? '#ef4444'
                  : name.toLowerCase() === 'high'
                  ? '#f97316'
                  : '#eab308',
            }))
          : [];

        const dataSourceLabel = jiraMetrics.hasData
          ? supabaseError
            ? `Jira Cloud (${jiraStatus.projectKey || 'KAN'}) — Live Mode (Supabase unavailable)`
            : `Jira Cloud (${jiraStatus.projectKey || 'KAN'}) + Supabase PostgreSQL (Live Mode)`
          : 'Supabase PostgreSQL (Database Data)';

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
            deadlineConcentrationRatio: Number((Math.min(100, deadlinePressureScore) / 100).toFixed(2)),
          },
          workHourBreakdown: {
            normalHoursPercent: Math.max(0, 100 - afterHoursPct),
            afterHoursPercent: afterHoursPct,
            weekendPercent: Math.round(afterHoursPct * 0.2),
          },
          byProject,
          byCategory,
          byPriority,
          hourlyHeatmap: workHours > 0 ? generateDeterministicHeatmap(workHours, afterHoursPct) : [],
          integrationsActive: [
            {
              name: 'Jira Software',
              status: jiraStatus.connected ? 'Connected' : jiraStatus.status,
              lastSync: jiraStatus.lastSyncAt || null,
            },
            {
              name: 'GitHub Enterprise',
              status: process.env.GITHUB_TOKEN ? 'Connected' : 'Not Connected',
              lastSync: null,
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
          dataSource: dataSourceLabel,
        });
      }

      if (supabaseError) {
        return res.status(500).json({
          error: `Database query failed in LIVE MODE: ${supabaseError}`,
          isLiveMode: true,
        });
      }

      // If in live mode but no tasks or activities found
      return res.json({
        teamId: targetTeamId,
        teamName: dbTeam ? dbTeam.name : 'Core Engineering',
        summary: { openTasks: 0, completedTasks: 0, overdueTasks: 0, tasksAssigned: 0, avgCycleTimeDays: 0, deadlinePressureScore: 0 },
        deadlinePressure: { dueThisWeek: 0, overdue: 0, highPriorityDue: 0, deadlineConcentrationRatio: 0 },
        workHourBreakdown: { normalHoursPercent: 100, afterHoursPercent: 0, weekendPercent: 0 },
        byProject: [],
        byCategory: [],
        byPriority: [],
        hourlyHeatmap: [],
        integrationsActive: [],
        privacyNotice: 'Task analytics evaluate aggregate sprint velocity and cycle timing. Personal employee tracking and surveillance ratings are strictly excluded.',
        isLiveMode: true,
        dataSource: 'Supabase PostgreSQL (Live Mode - Insufficient Activity)',
      });
    } catch (err: any) {
      console.error('[WorkloadRoutes] Live query error:', err.message);
      return res.status(500).json({
        error: `Database query failed in LIVE MODE: ${err.message}`,
        isLiveMode: true,
      });
    }
  }

  // Demo Mode ONLY (DEMO_MODE=true)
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
