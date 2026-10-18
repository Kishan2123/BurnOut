import { getSupabaseAdminClient } from '../config/supabase.js';
import { GmailEmailMetadata } from '../integrations/gmailProvider.js';

export interface EmailAnalyticsMetrics {
  totalEmails: number;
  afterHoursEmails: number;
  afterHoursRatio: number; // percentage
  weeklyVelocity: number;
  recentEmails: GmailEmailMetadata[];
  isLive: boolean;
}

export class EmailMetadataRepository {
  // In-memory fallback cache to ensure zero crashes and instant state access
  private memoryCache: Map<string, GmailEmailMetadata> = new Map();

  private getClient() {
    return getSupabaseAdminClient();
  }

  public async insertMetadata(records: GmailEmailMetadata[], employeeId?: string): Promise<{ inserted: number; skipped: number }> {
    let inserted = 0;
    let skipped = 0;

    for (const record of records) {
      if (this.memoryCache.has(record.gmail_message_id)) {
        skipped++;
        continue;
      }

      const item: GmailEmailMetadata = {
        ...record,
        employee_id: employeeId || record.employee_id,
      };

      this.memoryCache.set(record.gmail_message_id, item);
      inserted++;

      // Persist to Supabase if table is available
      try {
        const client = this.getClient();
        if (client) {
          await client.from('email_metadata').upsert(
            {
              gmail_message_id: item.gmail_message_id,
              thread_id: item.thread_id,
              employee_id: item.employee_id,
              sender_email: item.sender_email,
              recipient_emails: item.recipient_emails,
              subject: item.subject,
              received_at: item.received_at,
              gmail_label: item.gmail_label,
              is_after_hours: item.is_after_hours,
            },
            { onConflict: 'gmail_message_id' }
          );
        }
      } catch (err: any) {
        // Log notice without halting real-time polling
        console.warn(`[EmailMetadataRepository] Database persistence notice: ${err.message}`);
      }
    }

    return { inserted, skipped };
  }

  public async getRecentMetadata(limit: number = 50, employeeId?: string): Promise<GmailEmailMetadata[]> {
    try {
      const client = this.getClient();
      if (client) {
        let query = client.from('email_metadata').select('*').order('received_at', { ascending: false }).limit(limit);
        if (employeeId) {
          query = query.eq('employee_id', employeeId);
        }
        const { data, error } = await query;
        if (!error && data && data.length > 0) {
          return data;
        }
      }
    } catch (e: any) {
      // Fall through to memory cache
    }

    let items = Array.from(this.memoryCache.values());
    if (employeeId) {
      items = items.filter((i) => i.employee_id === employeeId);
    }
    return items
      .sort((a, b) => new Date(b.received_at).getTime() - new Date(a.received_at).getTime())
      .slice(0, limit);
  }

  public async getAnalyticsMetrics(employeeId?: string): Promise<EmailAnalyticsMetrics> {
    const list = await this.getRecentMetadata(100, employeeId);
    const totalEmails = list.length;
    const afterHoursEmails = list.filter((item) => item.is_after_hours).length;
    const afterHoursRatio = totalEmails > 0 ? Number(((afterHoursEmails / totalEmails) * 100).toFixed(1)) : 0;

    return {
      totalEmails,
      afterHoursEmails,
      afterHoursRatio,
      weeklyVelocity: totalEmails,
      recentEmails: list.slice(0, 10),
      isLive: totalEmails > 0,
    };
  }

  public getCacheCount(): number {
    return this.memoryCache.size;
  }
}

export const emailMetadataRepository = new EmailMetadataRepository();
