import { getSupabaseAdminClient } from '../config/supabase.js';

export interface DatabaseAnomalyResult {
  id?: string;
  team_id: string;
  employee_id?: string;
  period_week: string;
  anomaly_score: number;
  is_anomaly: boolean;
  anomaly_status: string;
  contributing_factors: any[];
  why_flagged: string[];
  created_at?: string;
}

export interface DatabaseRiskResult {
  id?: string;
  team_id: string;
  employee_id?: string;
  period_week: string;
  composite_score: number;
  risk_level: 'LOW' | 'MODERATE' | 'HIGH';
  persistence_weeks: number;
  jdr_demands_score: number;
  jdr_resources_score: number;
  recovery_buffer_percent?: number;
  data_sufficiency: 'SUFFICIENT_DATA' | 'INSUFFICIENT_DATA';
  recommended_action: string;
  created_at?: string;
}

export class RiskRepository {
  private getClient() {
    const client = getSupabaseAdminClient();
    if (!client) {
      throw new Error('Supabase client is not configured. Live mode cannot connect to database.');
    }
    return client;
  }

  async getLatestAnomalyForTeam(teamId: string): Promise<DatabaseAnomalyResult | null> {
    const client = this.getClient();
    const { data, error } = await client
      .from('anomaly_results')
      .select('*')
      .eq('team_id', teamId)
      .order('created_at', { ascending: false })
      .limit(1);

    if (error) throw new Error(`RiskRepository.getLatestAnomalyForTeam failed: ${error.message}`);
    return data && data.length > 0 ? data[0] : null;
  }

  async getLatestRiskForTeam(teamId: string): Promise<DatabaseRiskResult | null> {
    const client = this.getClient();
    const { data, error } = await client
      .from('risk_results')
      .select('*')
      .eq('team_id', teamId)
      .order('created_at', { ascending: false })
      .limit(1);

    if (error) throw new Error(`RiskRepository.getLatestRiskForTeam failed: ${error.message}`);
    return data && data.length > 0 ? data[0] : null;
  }

  async saveAnomalyResult(result: DatabaseAnomalyResult): Promise<DatabaseAnomalyResult> {
    const client = this.getClient();
    const { data, error } = await client.from('anomaly_results').insert(result).select().single();
    if (error) throw new Error(`RiskRepository.saveAnomalyResult failed: ${error.message}`);
    return data;
  }

  async saveRiskResult(result: DatabaseRiskResult): Promise<DatabaseRiskResult> {
    const client = this.getClient();
    const { data, error } = await client.from('risk_results').insert(result).select().single();
    if (error) throw new Error(`RiskRepository.saveRiskResult failed: ${error.message}`);
    return data;
  }

  async getRiskHistory(teamId: string, limit: number = 6): Promise<DatabaseRiskResult[]> {
    const client = this.getClient();
    const { data, error } = await client
      .from('risk_results')
      .select('*')
      .eq('team_id', teamId)
      .order('period_week', { ascending: true })
      .limit(limit);

    if (error) throw new Error(`RiskRepository.getRiskHistory failed: ${error.message}`);
    return data || [];
  }
}

export const riskRepository = new RiskRepository();
