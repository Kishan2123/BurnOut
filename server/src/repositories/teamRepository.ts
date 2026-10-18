import { getSupabaseAdminClient } from '../config/supabase.js';
import { Team } from '../types/index.js';

export interface DatabaseTeam {
  id: string;
  name: string;
  department: string;
  lead_name: string | null;
  member_count: number;
  open_tasks: number;
  completed_tasks: number;
  active_workload_percent: number;
  after_hours_percent: number;
  weekly_meeting_hours: number;
  sentiment_score: number;
  risk_level: 'LOW' | 'MODERATE' | 'HIGH';
  composite_risk_score: number;
  anomaly_score: number;
  active_alerts_count: number;
  created_at?: string;
  updated_at?: string;
}

export interface DatabaseEmployee {
  id: string;
  employee_code: string;
  team_id: string;
  department: string;
  pseudonym_id: string;
  is_active: boolean;
}

export class TeamRepository {
  private getClient() {
    const client = getSupabaseAdminClient();
    if (!client) {
      throw new Error('Supabase client is not configured. Live mode cannot connect to database.');
    }
    return client;
  }

  async getAllTeams(department?: string): Promise<DatabaseTeam[]> {
    const client = this.getClient();
    let query = client.from('teams').select('*').order('name');
    
    if (department && department.toLowerCase() !== 'all') {
      query = query.ilike('department', department);
    }

    const { data, error } = await query;
    if (error) throw new Error(`TeamRepository.getAllTeams failed: ${error.message}`);
    return data || [];
  }

  async getTeamById(teamId: string): Promise<DatabaseTeam | null> {
    const client = this.getClient();
    const { data, error } = await client.from('teams').select('*').eq('id', teamId).single();
    if (error) {
      if (error.code === 'PGRST116') return null; // Not found
      throw new Error(`TeamRepository.getTeamById failed: ${error.message}`);
    }
    return data;
  }

  async upsertTeam(team: DatabaseTeam): Promise<DatabaseTeam> {
    const client = this.getClient();
    const { data, error } = await client.from('teams').upsert(team).select().single();
    if (error) throw new Error(`TeamRepository.upsertTeam failed: ${error.message}`);
    return data;
  }

  async getEmployeesByTeam(teamId: string): Promise<DatabaseEmployee[]> {
    const client = this.getClient();
    const { data, error } = await client.from('employees').select('*').eq('team_id', teamId).eq('is_active', true);
    if (error) throw new Error(`TeamRepository.getEmployeesByTeam failed: ${error.message}`);
    return data || [];
  }

  async getAllEmployees(): Promise<DatabaseEmployee[]> {
    const client = this.getClient();
    const { data, error } = await client.from('employees').select('*').eq('is_active', true);
    if (error) throw new Error(`TeamRepository.getAllEmployees failed: ${error.message}`);
    return data || [];
  }
}

export const teamRepository = new TeamRepository();
