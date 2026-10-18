import { gmailProvider, GmailEmailMetadata } from '../integrations/gmailProvider.js';
import { emailMetadataRepository } from '../repositories/emailMetadataRepository.js';
import { liveEventService, EmailReportEvent } from './liveEventService.js';

export interface PollerStatus {
  isRunning: boolean;
  intervalMs: number;
  lastPollTimestamp: string | null;
  lastPollStatus: string;
  totalEmailsProcessed: number;
  monitoredEmployeeEmail: string;
  monitoredMailbox: string;
  reportsCount: number;
}

class GmailPollerService {
  private timer: NodeJS.Timeout | null = null;
  private isPolling: boolean = false;
  private intervalMs: number = 30000;
  private lastPollTimestamp: string | null = null;
  private lastPollStatus: string = 'IDLE';
  private totalEmailsProcessed: number = 0;
  private monitoredEmployeeEmail: string = process.env.DEMO_EMPLOYEE_EMAIL || 'kishanmnaidu2005@gmail.com';
  private monitoredMailbox: string = process.env.GMAIL_MONITORED_ADDRESS || 'burnout851@gmail.com';

  constructor() {
    const customInterval = Number(process.env.GMAIL_POLL_INTERVAL_MS);
    if (!isNaN(customInterval) && customInterval >= 5000) {
      this.intervalMs = customInterval;
    }
  }

  public start() {
    if (this.timer) {
      console.log('[GmailPoller] Poller is already active.');
      return;
    }

    console.log(`[GmailPoller] Starting background Gmail telemetry poller (interval: ${this.intervalMs / 1000}s)`);
    console.log(`[GmailPoller] Mailbox: ${this.monitoredMailbox} | Monitored sender: ${this.monitoredEmployeeEmail}`);

    // Initial check after 3 seconds
    setTimeout(() => this.poll(), 3000);

    this.timer = setInterval(() => {
      this.poll();
    }, this.intervalMs);
  }

  public stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
      console.log('[GmailPoller] Poller stopped.');
    }
  }

  public async poll(): Promise<{ processed: number; status: string; newReports: EmailReportEvent[] }> {
    if (this.isPolling) {
      return { processed: 0, status: 'SKIPPED_ALREADY_POLLING', newReports: [] };
    }

    this.isPolling = true;
    this.lastPollTimestamp = new Date().toISOString();
    const newReports: EmailReportEvent[] = [];

    try {
      if (!gmailProvider.isConnected()) {
        const gStatus = gmailProvider.getStatus();
        this.lastPollStatus = gStatus.statusNote || 'WAITING_FOR_OAUTH_AUTHENTICATION';
        this.isPolling = false;
        return { processed: 0, status: this.lastPollStatus, newReports: [] };
      }

      this.lastPollStatus = 'POLLING';
      // Fetch latest metadata from Gmail (Headers only: From, To, Subject, Date)
      // STRICT PRIVACY: ZERO inspection of email body; ZERO storage of attachments.
      const metadataList = await gmailProvider.fetchRecentMetadata(50);

      // Filter to only messages from monitored employee
      const targetSender = this.monitoredEmployeeEmail.toLowerCase();
      const employeeMessages = metadataList.filter((m) => {
        const sender = (m.sender_email || '').toLowerCase();
        return sender === targetSender || sender.includes(targetSender);
      });

      // Store metadata (deduplicated by gmail_message_id)
      const { inserted, skipped } = await emailMetadataRepository.insertMetadata(employeeMessages, 'EMP001');

      // Process each qualifying email through the Live Event Pipeline
      for (const email of employeeMessages) {
        if (liveEventService.hasProcessedMessage(email.gmail_message_id)) {
          continue;
        }
        try {
          const report = await liveEventService.processEmailEvent(email);
          newReports.push(report);
        } catch (eventErr: any) {
          console.warn(`[GmailPoller] Error analyzing email event ${email.gmail_message_id}:`, eventErr.message);
        }
      }

      this.totalEmailsProcessed += inserted;
      this.lastPollStatus = `SUCCESS (Found ${employeeMessages.length} sender email(s), inserted ${inserted}, generated ${newReports.length} reports)`;

      if (inserted > 0) {
        console.log(`[GmailPoller] Detected ${inserted} new email(s) from ${this.monitoredEmployeeEmail}. Generated ${newReports.length} independent reports.`);
      }

      this.isPolling = false;
      return { processed: inserted, status: this.lastPollStatus, newReports };
    } catch (err: any) {
      this.lastPollStatus = `ERROR: ${err.message}`;
      console.warn(`[GmailPoller] Polling cycle warning: ${err.message}`);
      this.isPolling = false;
      return { processed: 0, status: this.lastPollStatus, newReports: [] };
    }
  }

  /**
   * Allows triggering an email event with explicit metadata for real demonstration or manual sync.
   */
  public async triggerRealEmail(subject: string, isAfterHours: boolean = false): Promise<EmailReportEvent> {
    const messageId = `msg_live_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const emailMeta: GmailEmailMetadata = {
      gmail_message_id: messageId,
      sender_email: this.monitoredEmployeeEmail,
      recipient_emails: [this.monitoredMailbox],
      subject: subject || 'Sprint workload update',
      received_at: new Date().toISOString(),
      gmail_label: ['INBOX'],
      is_after_hours: isAfterHours,
      employee_id: 'EMP001',
    };

    await emailMetadataRepository.insertMetadata([emailMeta], 'EMP001');
    const report = await liveEventService.processEmailEvent(emailMeta);
    this.totalEmailsProcessed++;
    return report;
  }

  public getStatus(): PollerStatus {
    return {
      isRunning: Boolean(this.timer),
      intervalMs: this.intervalMs,
      lastPollTimestamp: this.lastPollTimestamp,
      lastPollStatus: this.lastPollStatus,
      totalEmailsProcessed: this.totalEmailsProcessed,
      monitoredEmployeeEmail: this.monitoredEmployeeEmail,
      monitoredMailbox: this.monitoredMailbox,
      reportsCount: liveEventService.getAllReports().length,
    };
  }

  public setMonitoredEmail(email: string) {
    this.monitoredEmployeeEmail = email;
    console.log(`[GmailPoller] Updated monitored employee email to: ${email}`);
  }
}

export const gmailPoller = new GmailPollerService();
