import { workplaceDataService, WorkplaceRecord } from '../data/workplaceDataService.js';
import { workActivityRepository, teamRepository } from '../repositories/index.js';
import { envConfig, isSupabaseConfigured } from '../config/supabase.js';
import { gmailProvider } from '../integrations/gmailProvider.js';
import { jiraProvider } from '../integrations/jiraProvider.js';

export interface NormalizedWorkplaceData {
  records: WorkplaceRecord[];
  isDemo: boolean;
  dataSourceName: string;
  dataSufficiency: 'SUFFICIENT_DATA' | 'INSUFFICIENT_DATA';
  sentimentAvailable: boolean;
}

export interface IWorkforceDataProvider {
  getWorkplaceData(teamId?: string, department?: string): Promise<NormalizedWorkplaceData>;
  isLive(): boolean;
}

/**
 * Demo Data Provider:
 * Uses synthetic workplace dataset (workplaceData.csv)
 */
export class DemoDataProvider implements IWorkforceDataProvider {
  isLive(): boolean {
    return false;
  }

  async getWorkplaceData(teamId?: string, department?: string): Promise<NormalizedWorkplaceData> {
    let records = workplaceDataService.getAllRecords();

    if (department && department.toLowerCase() !== 'all') {
      records = records.filter((r) => r.department.toLowerCase() === department.toLowerCase());
    }

    if (teamId && teamId.toLowerCase() !== 'all') {
      records = records.filter((r) => r.team.toLowerCase() === teamId.toLowerCase());
    }

    return {
      records,
      isDemo: true,
      dataSourceName: 'Synthetic Prototype Dataset (Demo Mode)',
      dataSufficiency: records.length >= 10 ? 'SUFFICIENT_DATA' : 'INSUFFICIENT_DATA',
      sentimentAvailable: true, // Note: Simulated demo feature only
    };
  }
}

/**
 * Database Data Provider:
 * Reads live telemetry from Supabase PostgreSQL (teams, work_activity, meetings, tasks, weekly_features).
 * Strict Rule: Live mode NEVER falls back to synthetic data. If connection or records are missing,
 * it returns empty records with INSUFFICIENT_DATA or throws an explicit database error.
 */
export class DatabaseDataProvider implements IWorkforceDataProvider {
  isLive(): boolean {
    return true;
  }

  async getWorkplaceData(teamId?: string, department?: string): Promise<NormalizedWorkplaceData> {
    if (!isSupabaseConfigured()) {
      throw new Error('Supabase database configuration missing: SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is not set. LIVE MODE cannot proceed without database credentials.');
    }

    try {
      // 1. Fetch weekly features from Supabase
      const weeklyFeatures = await workActivityRepository.getWeeklyFeatures(teamId);
      const teams = await teamRepository.getAllTeams(department);
      const validTeamIds = new Set(teams.map((t) => t.id));

      // Filter features by teams matching department
      const filteredFeatures = department && department.toLowerCase() !== 'all'
        ? weeklyFeatures.filter((f) => validTeamIds.has(f.team_id))
        : weeklyFeatures;

      if (filteredFeatures.length === 0) {
        // Look up if separate work_activity + meetings + tasks records exist to normalize
        const activities = await workActivityRepository.getWorkActivity(teamId);
        const meetings = await workActivityRepository.getMeetings(teamId);
        const tasks = await workActivityRepository.getTasks(teamId);

        if (activities.length === 0) {
          return {
            records: [],
            isDemo: false,
            dataSourceName: 'Supabase PostgreSQL (Live Mode)',
            dataSufficiency: 'INSUFFICIENT_DATA',
            sentimentAvailable: false,
          };
        }

        // Normalize activities into WorkplaceRecord format
        const synthesizedFromDb: WorkplaceRecord[] = activities.map((act) => {
          const matchingMeeting = meetings.find((m) => m.team_id === act.team_id && m.week === act.week);
          const matchingTask = tasks.find((t) => t.team_id === act.team_id && t.week === act.week);
          const team = teams.find((t) => t.id === act.team_id);

          return {
            employee_id: act.employee_id || `emp_${act.team_id}`,
            team: act.team_id,
            department: team ? team.department : 'General',
            week: act.week,
            work_hours: Number(act.work_hours || 40),
            after_hours_activity: Number(act.after_hours_activity || 0),
            meeting_count: matchingMeeting ? matchingMeeting.meeting_count : 0,
            meeting_duration_hours: matchingMeeting ? Number(matchingMeeting.meeting_duration_hours) : 0,
            tasks_assigned: matchingTask ? matchingTask.tasks_assigned : 0,
            tasks_completed: matchingTask ? matchingTask.tasks_completed : 0,
            communication_count: act.communication_count || 0,
            deadline_pressure: Number(act.deadline_pressure || 0),
            sentiment_negative: 0, // In live mode without verified NLP, sentiment is 0 / unavailable
          };
        });

        return {
          records: synthesizedFromDb,
          isDemo: false,
          dataSourceName: 'Supabase PostgreSQL (Live Mode)',
          dataSufficiency: synthesizedFromDb.length >= 10 ? 'SUFFICIENT_DATA' : 'INSUFFICIENT_DATA',
          sentimentAvailable: false, // Live NLP not configured
        };
      }

      // Convert stored weekly_features directly to WorkplaceRecords
      const dbRecords: WorkplaceRecord[] = filteredFeatures.map((f) => {
        const team = teams.find((t) => t.id === f.team_id);
        return {
          employee_id: f.employee_id || `emp_${f.team_id}`,
          team: f.team_id,
          department: team ? team.department : 'General',
          week: f.week,
          work_hours: Number(f.work_hours),
          after_hours_activity: Number(f.after_hours_activity),
          meeting_count: f.meeting_count,
          meeting_duration_hours: Number(f.meeting_duration_hours),
          tasks_assigned: f.tasks_assigned,
          tasks_completed: f.tasks_completed,
          communication_count: f.communication_count,
          deadline_pressure: Number(f.deadline_pressure),
          sentiment_negative: f.sentiment_negative ? Number(f.sentiment_negative) : 0,
        };
      });

      const sources = ['Supabase PostgreSQL'];
      if (gmailProvider.isConnected()) sources.push('Gmail (Metadata)');
      if (jiraProvider.isConnected()) sources.push('Jira Cloud');
      const liveDataSourceName = `${sources.join(' + ')} (Live Mode)`;

      return {
        records: dbRecords,
        isDemo: false,
        dataSourceName: liveDataSourceName,
        dataSufficiency: dbRecords.length >= 10 ? 'SUFFICIENT_DATA' : 'INSUFFICIENT_DATA',
        sentimentAvailable: false, // In live mode, sentiment is not fabricated
      };
    } catch (err: any) {
      console.error('[DatabaseDataProvider] Query error:', err.message);
      throw new Error(`Database error in LIVE MODE: ${err.message}`);
    }
  }
}

/**
 * Returns the active provider based on DEMO_MODE setting.
 */
export function getActiveDataProvider(): IWorkforceDataProvider {
  if (envConfig.isDemoMode) {
    return new DemoDataProvider();
  }
  return new DatabaseDataProvider();
}
