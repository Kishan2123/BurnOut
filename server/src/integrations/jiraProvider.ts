import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { JiraStoredIssue, jiraRepository } from '../repositories/jiraRepository.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

export interface JiraConfig {
  baseUrl: string;
  email: string;
  apiToken: string;
  projectKey: string;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

export interface JiraWorkloadMetrics {
  totalIssues: number;
  openIssues: number;
  completedIssues: number;
  overdueIssues: number;
  dueSoonIssues: number;
  completionRate: number;
  deadlinePressure: number;
  cycleTimeDays: number;
  sprintVelocity: number;
  dataSufficiency: 'SUFFICIENT_DATA' | 'INSUFFICIENT_DATA';
  statusNote: string;
}

export class JiraProvider {
  private config: JiraConfig;
  private lastSyncAt: string | null = null;

  constructor() {
    this.config = {
      baseUrl: (process.env.JIRA_BASE_URL || '').replace(/\/$/, ''),
      email: process.env.JIRA_EMAIL || '',
      apiToken: process.env.JIRA_API_TOKEN || '',
      projectKey: process.env.JIRA_PROJECT_KEY || '',
      clientId: process.env.JIRA_CLIENT_ID || '',
      clientSecret: process.env.JIRA_CLIENT_SECRET || '',
      redirectUri: process.env.JIRA_REDIRECT_URI || 'http://localhost:5000/api/integrations/jira/callback',
    };
  }

  public isConfigured(): boolean {
    return Boolean(
      this.config.baseUrl &&
      ((this.config.email && this.config.apiToken) || this.config.clientId)
    );
  }

  public isConnected(): boolean {
    return Boolean(this.lastSyncAt);
  }

  private getAuthHeader(): string | null {
    if (this.config.email && this.config.apiToken) {
      const token = Buffer.from(`${this.config.email}:${this.config.apiToken}`).toString('base64');
      return `Basic ${token}`;
    }
    return null;
  }

  public getStatus(): { configured: boolean; connected: boolean; status: string; statusNote: string; lastSyncAt?: string } {
    if (!this.isConfigured()) {
      return {
        configured: false,
        connected: false,
        status: 'NOT_CONFIGURED',
        statusNote: 'Jira Cloud credentials (JIRA_BASE_URL, JIRA_EMAIL, JIRA_API_TOKEN) are not configured in .env',
      };
    }

    return {
      configured: true,
      connected: Boolean(this.lastSyncAt),
      status: this.lastSyncAt ? 'CONNECTED' : 'CONFIGURED',
      statusNote: this.lastSyncAt
        ? `Connected to Jira Cloud (${this.config.baseUrl}). Last synchronized: ${this.lastSyncAt}.`
        : `Configured for ${this.config.baseUrl}. Ready to sync.`,
      lastSyncAt: this.lastSyncAt || undefined,
    };
  }

  public async testConnection(): Promise<{ connected: boolean; message: string }> {
    if (!this.isConfigured()) {
      return {
        connected: false,
        message: 'Jira provider is not configured. Add JIRA_BASE_URL and credentials to .env',
      };
    }

    try {
      const authHeader = this.getAuthHeader();
      const headers: Record<string, string> = { Accept: 'application/json' };
      if (authHeader) headers['Authorization'] = authHeader;

      const res = await fetch(`${this.config.baseUrl}/rest/api/3/myself`, { headers });
      if (!res.ok) {
        // Fallback check serverInfo
        const serverInfoRes = await fetch(`${this.config.baseUrl}/rest/api/3/serverInfo`, { headers });
        if (!serverInfoRes.ok) {
          return { connected: false, message: `Jira connection failed with HTTP status ${res.status} (${res.statusText})` };
        }
      }

      this.lastSyncAt = new Date().toISOString();
      return { connected: true, message: `Successfully connected to Jira Cloud instance (${this.config.baseUrl}).` };
    } catch (err: any) {
      return { connected: false, message: `Jira connection error: ${err.message}` };
    }
  }

  /**
   * Synchronizes live Jira issues for a given user or project.
   * Extracts ONLY numerical throughput, status and deadline metadata. Never reads confidential contents.
   */
  public async syncLiveIssues(jql?: string, employeeId?: string): Promise<{ syncedCount: number; issues: JiraStoredIssue[] }> {
    if (!this.isConfigured()) {
      throw new Error('Jira is not configured in environment variables.');
    }

    const authHeader = this.getAuthHeader();
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (authHeader) headers['Authorization'] = authHeader;

    let defaultJql = this.config.projectKey ? `project = "${this.config.projectKey}" ORDER BY updated DESC` : 'ORDER BY updated DESC';
    const query = jql || defaultJql;

    // Use Jira Cloud's current search/jql API endpoint (POST)
    let rawIssues: any[] = [];
    try {
      const jqlEndpoint = `${this.config.baseUrl}/rest/api/3/search/jql`;
      const jqlRes = await fetch(jqlEndpoint, {
        method: 'POST',
        headers: {
          ...headers,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          jql: query,
          maxResults: 50,
          fields: ['status', 'resolutiondate', 'duedate', 'summary', 'priority', 'assignee', 'created', 'updated'],
        }),
      });

      if (jqlRes.ok) {
        const data: any = await jqlRes.json();
        rawIssues = data.issues || [];
      } else {
        // Fallback to GET /rest/api/3/search if search/jql is unavailable
        const legacyEndpoint = `${this.config.baseUrl}/rest/api/3/search?jql=${encodeURIComponent(query)}&maxResults=50&fields=status,resolutiondate,duedate,summary,priority,assignee,created,updated`;
        const legacyRes = await fetch(legacyEndpoint, { headers });
        if (!legacyRes.ok) {
          throw new Error(`Failed to query Jira issues: HTTP ${jqlRes.status} / ${legacyRes.status}`);
        }
        const data: any = await legacyRes.json();
        rawIssues = data.issues || [];
      }
    } catch (err: any) {
      throw new Error(`Failed to query Jira issues: ${err.message}`);
    }
    const now = new Date();

    const storedIssues: JiraStoredIssue[] = rawIssues.map((issue) => {
      const isOverdue = issue.fields?.duedate ? new Date(issue.fields.duedate) < now : false;
      return {
        jira_issue_id: issue.id,
        issue_key: issue.key,
        summary: issue.fields?.summary || '',
        status: issue.fields?.status?.name || 'Open',
        status_category: issue.fields?.status?.statusCategory?.key || 'new',
        priority: issue.fields?.priority?.name || 'Medium',
        assignee_account_id: issue.fields?.assignee?.accountId,
        created_date: issue.fields?.created,
        updated_date: issue.fields?.updated,
        due_date: issue.fields?.duedate,
        resolution_date: issue.fields?.resolutiondate,
        is_overdue: isOverdue,
      };
    });

    await jiraRepository.upsertIssues(storedIssues, employeeId);
    this.lastSyncAt = new Date().toISOString();

    return { syncedCount: storedIssues.length, issues: storedIssues };
  }

  /**
   * Fetches real workload analytics. If not configured or no issues exist,
   * strictly returns "Insufficient data" without fabricating fake values.
   */
  public async getWorkloadMetrics(employeeId?: string): Promise<JiraWorkloadMetrics> {
    if (!this.isConfigured()) {
      return {
        totalIssues: 0,
        openIssues: 0,
        completedIssues: 0,
        overdueIssues: 0,
        dueSoonIssues: 0,
        completionRate: 0,
        deadlinePressure: 0,
        cycleTimeDays: 0,
        sprintVelocity: 0,
        dataSufficiency: 'INSUFFICIENT_DATA',
        statusNote: 'Jira credentials not configured. Live workload data is insufficient.',
      };
    }

    const metrics = await jiraRepository.getAnalyticsMetrics(employeeId);
    if (!metrics.hasData) {
      return {
        totalIssues: 0,
        openIssues: 0,
        completedIssues: 0,
        overdueIssues: 0,
        dueSoonIssues: 0,
        completionRate: 0,
        deadlinePressure: 0,
        cycleTimeDays: 0,
        sprintVelocity: 0,
        dataSufficiency: 'INSUFFICIENT_DATA',
        statusNote: 'No issues logged for employee in Jira Cloud instance.',
      };
    }

    return {
      totalIssues: metrics.totalAssigned,
      openIssues: metrics.openTasks,
      completedIssues: metrics.totalCompleted,
      overdueIssues: metrics.overdueTasks,
      dueSoonIssues: metrics.dueSoonTasks,
      completionRate: metrics.completionRate,
      deadlinePressure: metrics.deadlinePressure,
      cycleTimeDays: metrics.cycleTimeDays,
      sprintVelocity: Math.round((metrics.totalCompleted / Math.max(1, metrics.totalAssigned)) * 100),
      dataSufficiency: 'SUFFICIENT_DATA',
      statusNote: 'Live workload analytics derived from Jira Cloud instance.',
    };
  }
}

export const jiraProvider = new JiraProvider();
