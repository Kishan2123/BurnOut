import { getSupabaseAdminClient, isSupabaseConfigured } from '../config/supabase.js';
import { GmailEmailMetadata } from '../integrations/gmailProvider.js';

export interface EmailAnalyticsMetrics {
  totalEmails: number;
  afterHoursEmails: number;
  afterHoursRatio: number; // percentage
  weeklyVelocity: number;
  recentEmails: GmailEmailMetadata[];
  isLive: boolean;
}

export interface ReceivedEmailEvent {
  gmailMessageId: string;
  threadId?: string | null;
  senderEmail: string;
  recipientEmail: string | null;
  subject: string;
  receivedAt: string;
  employeeName: string | null;
  employeeCode: string | null;
  teamId: string | null;
  isAfterHours: boolean;
  timingClassification: 'After-hours' | 'During working hours';
  processingStatus: 'Analyzed' | 'Received' | 'Processing';
}

export class EmailMetadataRepository {
  // In-memory fallback cache to ensure zero crashes and instant state access
  private memoryCache: Map<string, GmailEmailMetadata> = new Map();

  private getClient() {
    return getSupabaseAdminClient();
  }

  private isValidUuid(value?: string): boolean {
    if (!value) return false;
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
  }

  private isSyntheticOrTestMessageId(messageId?: string | null): boolean {
    if (!messageId) return true;
    return messageId.startsWith('msg_live_') || messageId.startsWith('msg_gen_');
  }

  private mapSenderIdentity(senderEmail: string): {
    employeeName: string | null;
    employeeCode: string | null;
    teamId: string | null;
  } {
    const monitoredSender = (process.env.DEMO_EMPLOYEE_EMAIL || 'kishanmnaidu2005@gmail.com').toLowerCase();
    const senderLower = (senderEmail || '').toLowerCase();
    if (senderLower === monitoredSender || senderLower.includes(monitoredSender)) {
      return {
        employeeName: 'Kishan M Naidu',
        employeeCode: 'EMP001',
        teamId: 'team_eng',
      };
    }
    return {
      employeeName: null,
      employeeCode: null,
      teamId: null,
    };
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

      // Persist to Supabase if table is available (strictly metadata only; no body/attachments)
      try {
        const client = this.getClient();
        if (client) {
          await client.from('email_metadata').upsert(
            {
              gmail_message_id: item.gmail_message_id,
              thread_id: item.thread_id || null,
              employee_id: this.isValidUuid(item.employee_id) ? item.employee_id : null,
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
        if (employeeId && this.isValidUuid(employeeId)) {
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

  /**
   * Returns actual received Gmail communication metadata events (strictly metadata only,
   * never bodies or attachments, never synthetic/test records), unified across:
   *  1. Live Gmail poller cache (emailMetadataRepository.memoryCache)
   *  2. Supabase email_metadata table
   *  3. Verified Gmail emailEvent metadata persisted in Supabase reports table
   */
  public async getUnifiedLiveEmailEvents(options?: {
    limit?: number;
    teamId?: string;
    range?: string;
  }): Promise<ReceivedEmailEvent[]> {
    const limit = options?.limit ?? 100;
    const defaultMailbox = process.env.GMAIL_MONITORED_ADDRESS || 'burnout851@gmail.com';
    const mergedByMessageId = new Map<string, ReceivedEmailEvent>();

    // 1. Live in-memory cache from Gmail poller
    for (const item of this.memoryCache.values()) {
      if (this.isSyntheticOrTestMessageId(item.gmail_message_id)) continue;
      const mapped = this.mapSenderIdentity(item.sender_email);
      mergedByMessageId.set(item.gmail_message_id, {
        gmailMessageId: item.gmail_message_id,
        threadId: item.thread_id || null,
        senderEmail: item.sender_email,
        recipientEmail: item.recipient_emails?.[0] || defaultMailbox,
        subject: item.subject || '(No Subject)',
        receivedAt: item.received_at,
        employeeName: mapped.employeeName,
        employeeCode: item.employee_id || mapped.employeeCode,
        teamId: mapped.teamId,
        isAfterHours: Boolean(item.is_after_hours),
        timingClassification: item.is_after_hours ? 'After-hours' : 'During working hours',
        processingStatus: 'Received',
      });
    }

    // 2. Supabase email_metadata table + verified Gmail metadata in reports table
    if (isSupabaseConfigured()) {
      const client = this.getClient();
      if (client) {
        try {
          const { data: metaRows, error: metaErr } = await client
            .from('email_metadata')
            .select('gmail_message_id,thread_id,sender_email,recipient_emails,subject,received_at,is_after_hours,employee_id')
            .order('received_at', { ascending: false })
            .limit(limit);

          if (!metaErr && Array.isArray(metaRows)) {
            for (const row of metaRows) {
              if (this.isSyntheticOrTestMessageId(row.gmail_message_id)) continue;
              const mapped = this.mapSenderIdentity(row.sender_email);
              if (!mergedByMessageId.has(row.gmail_message_id)) {
                mergedByMessageId.set(row.gmail_message_id, {
                  gmailMessageId: row.gmail_message_id,
                  threadId: row.thread_id || null,
                  senderEmail: row.sender_email,
                  recipientEmail: Array.isArray(row.recipient_emails) && row.recipient_emails.length > 0
                    ? row.recipient_emails[0]
                    : defaultMailbox,
                  subject: row.subject || '(No Subject)',
                  receivedAt: row.received_at,
                  employeeName: mapped.employeeName,
                  employeeCode: mapped.employeeCode,
                  teamId: mapped.teamId,
                  isAfterHours: Boolean(row.is_after_hours),
                  timingClassification: row.is_after_hours ? 'After-hours' : 'During working hours',
                  processingStatus: 'Received',
                });
              }
            }
          }
        } catch {
          // Non-fatal; continue to reports metadata
        }

        try {
          const { data: reportRows, error: repErr } = await client
            .from('reports')
            .select('id,team_id,metrics,created_at')
            .order('created_at', { ascending: false })
            .limit(limit);

          if (!repErr && Array.isArray(reportRows)) {
            for (const row of reportRows) {
              const m = row.metrics;
              const ev = m?.emailEvent;
              if (!ev || !ev.messageId) continue;
              if (this.isSyntheticOrTestMessageId(ev.messageId)) continue;
              if (m.reportId === 'rep_1792327496006_9xa4') continue;

              const senderEmail = ev.sender || m.employeeEmail || '';
              const mapped = this.mapSenderIdentity(senderEmail);
              const existing = mergedByMessageId.get(ev.messageId);
              mergedByMessageId.set(ev.messageId, {
                gmailMessageId: ev.messageId,
                threadId: existing?.threadId || null,
                senderEmail,
                recipientEmail: existing?.recipientEmail || defaultMailbox,
                subject: ev.subject || existing?.subject || '(No Subject)',
                receivedAt: ev.receivedAt || existing?.receivedAt || row.created_at,
                employeeName: m.employeeName || mapped.employeeName,
                employeeCode: m.employeeCode || mapped.employeeCode,
                teamId: row.team_id || mapped.teamId || 'team_eng',
                isAfterHours: Boolean(ev.isAfterHours),
                timingClassification: ev.isAfterHours ? 'After-hours' : 'During working hours',
                processingStatus: (m.processingStatus === 'Analyzed' || m.processingStatus === 'Processing')
                  ? m.processingStatus
                  : 'Analyzed',
              });
            }
          }
        } catch {
          // Non-fatal
        }
      }
    }

    let events = Array.from(mergedByMessageId.values());

    // Filter by teamId when a specific team is selected
    if (options?.teamId && options.teamId.toLowerCase() !== 'all') {
      const targetTeam = options.teamId.toLowerCase();
      events = events.filter((e) => (e.teamId || '').toLowerCase() === targetTeam);
    }

    // Filter by date range if provided (e.g., "Last 7 days", "Last 30 days", "Last 90 days")
    if (options?.range) {
      const rLower = options.range.toLowerCase();
      let daysWindow: number | null = null;
      if (rLower.includes('7')) daysWindow = 7;
      else if (rLower.includes('30')) daysWindow = 30;
      else if (rLower.includes('90') || rLower.includes('quarter')) daysWindow = 90;

      if (daysWindow !== null) {
        const cutoff = Date.now() - daysWindow * 24 * 60 * 60 * 1000;
        events = events.filter((e) => {
          const ts = new Date(e.receivedAt).getTime();
          return !Number.isNaN(ts) && ts >= cutoff;
        });
      }
    }

    return events
      .sort((a, b) => new Date(b.receivedAt).getTime() - new Date(a.receivedAt).getTime())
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
