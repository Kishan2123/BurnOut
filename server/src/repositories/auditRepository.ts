import { getSupabaseAdminClient } from '../config/supabase.js';

export interface DatabaseAuditLog {
  id?: string;
  user_id?: string;
  user_email: string;
  user_role: string;
  action: string;
  resource: string;
  details?: string;
  ip_address?: string;
  created_at?: string;
}

export class AuditRepository {
  private getClient() {
    return getSupabaseAdminClient();
  }

  async recordLog(log: DatabaseAuditLog): Promise<void> {
    const client = this.getClient();
    if (!client) return; // Silent if no live DB in demo mode

    try {
      await client.from('audit_logs').insert(log);
    } catch (err) {
      console.error('[AuditRepository] Failed to record audit log:', err);
    }
  }

  async getRecentLogs(limit: number = 20): Promise<DatabaseAuditLog[]> {
    const client = this.getClient();
    if (!client) return [];

    const { data, error } = await client
      .from('audit_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) {
      console.error('[AuditRepository] Failed to fetch audit logs:', error);
      return [];
    }
    return data || [];
  }
}

export const auditRepository = new AuditRepository();
