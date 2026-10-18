import { getSupabaseAdminClient } from '../config/supabase.js';

export interface DatabaseAlert {
  id: string;
  title: string;
  team_id: string;
  employee_id?: string;
  risk_result_id?: string;
  indicator: string;
  severity: 'LOW' | 'MODERATE' | 'HIGH';
  status: 'active' | 'in_review' | 'resolved' | 'dismissed';
  explanation: string;
  baseline_comparison?: string;
  recommended_action?: string;
  sustained_weeks?: number;
  contributing_factors?: string[];
  date: string;
  created_at?: string;
  updated_at?: string;
}

export class AlertRepository {
  private getClient() {
    const client = getSupabaseAdminClient();
    if (!client) {
      throw new Error('Supabase client is not configured. Live mode cannot connect to database.');
    }
    return client;
  }

  async getAlerts(filters?: { severity?: string; teamId?: string; status?: string }): Promise<DatabaseAlert[]> {
    const client = this.getClient();
    let query = client.from('alerts').select('*').order('created_at', { ascending: false });

    if (filters?.severity && filters.severity.toUpperCase() !== 'ALL') {
      query = query.eq('severity', filters.severity.toUpperCase());
    }

    if (filters?.teamId && filters.teamId.toLowerCase() !== 'all') {
      query = query.eq('team_id', filters.teamId);
    }

    if (filters?.status && filters.status.toUpperCase() !== 'ALL') {
      query = query.eq('status', filters.status.toLowerCase());
    }

    const { data, error } = await query;
    if (error) throw new Error(`AlertRepository.getAlerts failed: ${error.message}`);
    return data || [];
  }

  async getAlertById(id: string): Promise<DatabaseAlert | null> {
    const client = this.getClient();
    const { data, error } = await client.from('alerts').select('*').eq('id', id).single();
    if (error) {
      if (error.code === 'PGRST116') return null;
      throw new Error(`AlertRepository.getAlertById failed: ${error.message}`);
    }
    return data;
  }

  async updateAlertStatus(id: string, status: string): Promise<DatabaseAlert> {
    const client = this.getClient();
    const { data, error } = await client
      .from('alerts')
      .update({ status: status.toLowerCase(), updated_at: new Date().toISOString() })
      .eq('id', id)
      .select()
      .single();

    if (error) throw new Error(`AlertRepository.updateAlertStatus failed: ${error.message}`);
    return data;
  }

  async createAlert(alert: DatabaseAlert): Promise<DatabaseAlert> {
    const client = this.getClient();
    const { data, error } = await client.from('alerts').upsert(alert).select().single();
    if (error) throw new Error(`AlertRepository.createAlert failed: ${error.message}`);
    return data;
  }
}

export const alertRepository = new AlertRepository();
