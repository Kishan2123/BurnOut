import { Router } from 'express';
import { generateHistoricalTrend, SEED_TEAMS } from '../data/seedData.js';
import { teamRepository, workActivityRepository } from '../repositories/index.js';
import { envConfig, isSupabaseConfigured } from '../config/supabase.js';

export const teamRouter = Router();

teamRouter.get('/', async (req, res) => {
  const { department } = req.query as { department?: string };

  // Live Mode with Supabase
  if (!envConfig.isDemoMode && isSupabaseConfigured()) {
    try {
      const dbTeams = await teamRepository.getAllTeams(department);
      if (dbTeams.length > 0) {
        const mappedTeams = dbTeams.map((t) => ({
          id: t.id,
          name: t.name,
          department: t.department,
          leadName: t.department === 'Human Resources' ? 'Company HR' : 'Team Leader',
          memberCount: t.member_count,
          openTasks: t.open_tasks,
          completedTasks: t.completed_tasks,
          activeWorkloadPercent: Number(t.active_workload_percent),
          afterHoursPercent: Number(t.after_hours_percent),
          weeklyMeetingHours: Number(t.weekly_meeting_hours),
          sentimentScore: Number(t.sentiment_score),
          riskLevel: t.risk_level,
          compositeRiskScore: Number(t.composite_risk_score),
          anomalyScore: Number(t.anomaly_score),
          activeAlertsCount: t.active_alerts_count,
        }));

        const departments = ['All', ...new Set(dbTeams.map((t) => t.department))];

        return res.json({
          teams: mappedTeams,
          totalTeams: mappedTeams.length,
          departments,
          isLiveMode: true,
          dataSource: 'Supabase PostgreSQL (Live Mode)',
        });
      } else {
        return res.json({
          teams: [],
          totalTeams: 0,
          departments: ['All'],
          isLiveMode: true,
          dataSource: 'Supabase PostgreSQL (Live Mode - No teams found)',
        });
      }
    } catch (err: any) {
      console.error('[TeamRoutes] Live database query failed:', err.message);
      return res.status(500).json({
        error: 'Failed to retrieve teams from Supabase database',
        details: err.message,
        isLiveMode: true,
      });
    }
  }

  // Demo Mode
  let teams = [...SEED_TEAMS];
  if (department && department !== 'All') {
    teams = teams.filter((t) => t.department.toLowerCase() === department.toLowerCase());
  }
  res.json({
    teams,
    totalTeams: teams.length,
    departments: ['All', 'Engineering', 'Product', 'Design', 'Data & AI', 'Infrastructure', 'Marketing', 'Commercial', 'Support', 'Human Resources'],
    isLiveMode: false,
    dataSource: 'Synthetic Prototype Dataset (Demo Mode: workplaceData.csv)',
  });
});

teamRouter.get('/:id', async (req, res) => {
  const teamId = req.params.id;

  // Live Mode
  if (!envConfig.isDemoMode && isSupabaseConfigured()) {
    try {
      const dbTeam = await teamRepository.getTeamById(teamId);
      if (dbTeam) {
        const teamObj = {
          id: dbTeam.id,
          name: dbTeam.name,
          department: dbTeam.department,
          leadName: dbTeam.department === 'Human Resources' ? 'Company HR' : 'Team Leader',
          memberCount: dbTeam.member_count,
          openTasks: dbTeam.open_tasks,
          completedTasks: dbTeam.completed_tasks,
          activeWorkloadPercent: Number(dbTeam.active_workload_percent),
          afterHoursPercent: Number(dbTeam.after_hours_percent),
          weeklyMeetingHours: Number(dbTeam.weekly_meeting_hours),
          sentimentScore: Number(dbTeam.sentiment_score),
          riskLevel: dbTeam.risk_level,
          compositeRiskScore: Number(dbTeam.composite_risk_score),
          anomalyScore: Number(dbTeam.anomaly_score),
          activeAlertsCount: dbTeam.active_alerts_count,
        };

        // Fetch historical weekly records from Supabase
        const dbActivities = await workActivityRepository.getWorkActivity(teamId);
        const history: any[] = dbActivities.map((act) => ({
          week: act.week,
          dateLabel: act.week,
          compositeRisk: Math.min(100, Math.round(Number(act.work_hours) * 1.5 + Number(act.after_hours_activity))),
          benchmark: 40,
        }));

        // Compute baseline from historical records if available
        const avgWorkHours = dbActivities.length > 0
          ? dbActivities.reduce((acc, a) => acc + Number(a.work_hours || 40), 0) / dbActivities.length
          : 40;
        const avgAfterHours = dbActivities.length > 0
          ? dbActivities.reduce((acc, a) => acc + Number(a.after_hours_activity || 0), 0) / dbActivities.length
          : 0;

        const baselineWorkload = Math.round((avgWorkHours / 45) * 100);
        const baselineAfterHours = Math.round(avgAfterHours);

        return res.json({
          team: teamObj,
          history,
          weeklyVsMonthly: {
            weekly: {
              workloadPercent: teamObj.activeWorkloadPercent,
              afterHoursPercent: teamObj.afterHoursPercent,
              weeklyMeetingHours: teamObj.weeklyMeetingHours,
              taskCompletionRate: Math.round((teamObj.completedTasks / Math.max(teamObj.openTasks + teamObj.completedTasks, 1)) * 100),
            },
            monthlyBaseline: {
              workloadPercent: Math.min(100, Math.max(20, baselineWorkload)),
              afterHoursPercent: Math.min(100, Math.max(0, baselineAfterHours)),
              weeklyMeetingHours: Math.max(10, Number((teamObj.weeklyMeetingHours * 0.85).toFixed(1))),
              taskCompletionRate: Math.round((teamObj.completedTasks / Math.max(teamObj.openTasks + teamObj.completedTasks, 1)) * 95),
            },
          },
          isLiveMode: true,
          dataSource: 'Supabase PostgreSQL (Live Mode)',
        });
      } else {
        return res.status(404).json({
          error: `Team with ID '${teamId}' not found in Supabase database`,
          isLiveMode: true,
        });
      }
    } catch (err: any) {
      console.error('[TeamRoutes] Live team detail error:', err.message);
      return res.status(500).json({
        error: `Failed to fetch team '${teamId}' from Supabase`,
        details: err.message,
        isLiveMode: true,
      });
    }
  }

  // Demo Mode
  const team = SEED_TEAMS.find((t) => t.id === teamId) || SEED_TEAMS[0];
  const history = generateHistoricalTrend(team.id);

  res.json({
    team,
    history,
    weeklyVsMonthly: {
      weekly: {
        workloadPercent: team.activeWorkloadPercent,
        afterHoursPercent: team.afterHoursPercent,
        meetingHours: team.weeklyMeetingHours,
        taskCompletionRate: Math.round((team.completedTasks / Math.max(team.openTasks + team.completedTasks, 1)) * 100),
      },
      monthlyBaseline: {
        workloadPercent: Math.max(40, team.activeWorkloadPercent - 12),
        afterHoursPercent: Math.max(10, team.afterHoursPercent - 8),
        meetingHours: Math.max(12, Number((team.weeklyMeetingHours - 3.2).toFixed(1))),
        taskCompletionRate: 72,
      },
    },
    isLiveMode: false,
  });
});
