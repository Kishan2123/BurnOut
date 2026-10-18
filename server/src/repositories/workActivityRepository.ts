import { getSupabaseAdminClient } from '../config/supabase.js';

export interface DatabaseWorkActivity {
  id?: string;
  employee_id?: string;
  team_id: string;
  week: string;
  date: string;
  work_hours: number;
  after_hours_activity: number;
  focus_time_hours?: number;
  communication_count: number;
  deadline_pressure: number;
}

export interface DatabaseMeeting {
  id?: string;
  employee_id?: string;
  team_id: string;
  week: string;
  meeting_count: number;
  meeting_duration_hours: number;
  avg_meeting_duration_minutes: number;
  after_hours_meeting_count?: number;
}

export interface DatabaseTask {
  id?: string;
  employee_id?: string;
  team_id: string;
  week: string;
  tasks_assigned: number;
  tasks_completed: number;
  open_tasks: number;
  cycle_time_days?: number;
}

export interface DatabaseWeeklyFeature {
  id?: string;
  employee_id?: string;
  team_id: string;
  week: string;
  work_hours: number;
  after_hours_activity: number;
  meeting_count: number;
  meeting_duration_hours: number;
  tasks_assigned: number;
  tasks_completed: number;
  communication_count: number;
  deadline_pressure: number;
  sentiment_negative?: number;
  feature_vector: number[];
}

export class WorkActivityRepository {
  private getClient() {
    const client = getSupabaseAdminClient();
    if (!client) {
      throw new Error('Supabase client is not configured. Live mode cannot connect to database.');
    }
    return client;
  }

  async getWorkActivity(teamId?: string, week?: string): Promise<DatabaseWorkActivity[]> {
    const client = this.getClient();
    let query = client.from('work_activity').select('*');
    if (teamId && teamId.toLowerCase() !== 'all') {
      query = query.eq('team_id', teamId);
    }
    if (week) {
      query = query.eq('week', week);
    }
    const { data, error } = await query;
    if (error) throw new Error(`WorkActivityRepository.getWorkActivity failed: ${error.message}`);
    return data || [];
  }

  async getMeetings(teamId?: string, week?: string): Promise<DatabaseMeeting[]> {
    const client = this.getClient();
    let query = client.from('meetings').select('*');
    if (teamId && teamId.toLowerCase() !== 'all') {
      query = query.eq('team_id', teamId);
    }
    if (week) {
      query = query.eq('week', week);
    }
    const { data, error } = await query;
    if (error) throw new Error(`WorkActivityRepository.getMeetings failed: ${error.message}`);
    return data || [];
  }

  async getTasks(teamId?: string, week?: string): Promise<DatabaseTask[]> {
    const client = this.getClient();
    let query = client.from('tasks').select('*');
    if (teamId && teamId.toLowerCase() !== 'all') {
      query = query.eq('team_id', teamId);
    }
    if (week) {
      query = query.eq('week', week);
    }
    const { data, error } = await query;
    if (error) throw new Error(`WorkActivityRepository.getTasks failed: ${error.message}`);
    return data || [];
  }

  async getWeeklyFeatures(teamId?: string, week?: string): Promise<DatabaseWeeklyFeature[]> {
    const client = this.getClient();
    let query = client.from('weekly_features').select('*');
    if (teamId && teamId.toLowerCase() !== 'all') {
      query = query.eq('team_id', teamId);
    }
    if (week) {
      query = query.eq('week', week);
    }
    const { data, error } = await query;
    if (error) throw new Error(`WorkActivityRepository.getWeeklyFeatures failed: ${error.message}`);
    return data || [];
  }

  async insertWeeklyFeatures(features: DatabaseWeeklyFeature[]): Promise<void> {
    if (features.length === 0) return;
    const client = this.getClient();
    const { error } = await client.from('weekly_features').upsert(features);
    if (error) throw new Error(`WorkActivityRepository.insertWeeklyFeatures failed: ${error.message}`);
  }
}

export const workActivityRepository = new WorkActivityRepository();
