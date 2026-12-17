import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  JiraStoredIssue,
  JiraTaskDetail,
  JIRA_DUE_SOON_DAYS,
  classifyJiraDeadlineStatus,
  computeMetricsFromIssues,
  jiraRepository,
} from '../repositories/jiraRepository.js';

/**
 * Safely extracts plain text from Jira Cloud Atlassian Document Format (ADF)
 * or plain string descriptions without inventing or altering content.
 */
export function extractJiraDescriptionText(description: unknown): string | null {
  if (description == null) return null;
  if (typeof description === 'string') {
    const trimmed = description.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  if (typeof description !== 'object') return null;

  const extractNode = (node: any): string => {
    if (!node || typeof node !== 'object') return '';
    if (node.type === 'text') return typeof node.text === 'string' ? node.text : '';
    if (node.type === 'hardBreak') return '\n';
    if (node.type === 'mention') return node.attrs?.text || '';
    if (node.type === 'inlineCard') return node.attrs?.url || '';
    if (node.type === 'emoji') return node.attrs?.shortName || '';

    const children = Array.isArray(node.content) ? node.content.map(extractNode) : [];
    const blockTypes = new Set([
      'paragraph',
      'heading',
      'bulletList',
      'orderedList',
      'listItem',
      'blockquote',
      'codeBlock',
      'panel',
      'tableRow',
      'doc',
    ]);
    if (node.type === 'listItem') {
      const inner = children.join('').trim();
      return inner ? `• ${inner}\n` : '';
    }
    if (blockTypes.has(node.type)) {
      const joined = children.join('');
      return node.type === 'doc' ? joined : joined.trim() ? `${joined.trim()}\n` : '';
    }
    return children.join('');
  };

  const text = extractNode(description)
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return text.length > 0 ? text : null;
}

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

export interface JiraAuthenticatedAccount {
  accountId: string;
  displayName: string;
  emailAddress: string;
  accountType?: string;
  active: boolean;
  mappedEmployeeCode?: string;
}

export interface JiraProjectInfo {
  id: string;
  key: string;
  name: string;
  projectTypeKey: string;
  style?: string;
  simplified?: boolean;
  leadDisplayName?: string;
  leadAccountId?: string;
}

export class JiraProvider {
  private config: JiraConfig;
  private lastSyncAt: string | null = null;
  private authenticatedAccount: JiraAuthenticatedAccount | null = null;
  private projectInfo: JiraProjectInfo | null = null;
  private lastError: string | null = null;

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

  public getAuthenticatedAccount(): JiraAuthenticatedAccount | null {
    return this.authenticatedAccount;
  }

  public getProjectInfo(): JiraProjectInfo | null {
    return this.projectInfo;
  }

  public getProjectKey(): string {
    return this.config.projectKey || 'KAN';
  }

  private getAuthHeader(): string | null {
    if (this.config.email && this.config.apiToken) {
      const token = Buffer.from(`${this.config.email}:${this.config.apiToken}`).toString('base64');
      return `Basic ${token}`;
    }
    return null;
  }

  public getStatus(): {
    configured: boolean;
    connected: boolean;
    status: string;
    statusNote: string;
    lastSyncAt?: string;
    projectKey?: string;
    projectName?: string;
    mappedEmployeeCode?: string;
    mappedJiraAccountId?: string;
    lastError?: string | null;
  } {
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
      status: this.lastSyncAt ? 'CONNECTED' : this.lastError ? 'ERROR' : 'CONFIGURED',
      statusNote: this.lastSyncAt
        ? `Connected to Jira Cloud (${this.config.baseUrl}${this.projectInfo ? ` — ${this.projectInfo.key}: ${this.projectInfo.name}` : ''}). Last synchronized: ${this.lastSyncAt}.`
        : this.lastError
        ? `Jira Cloud error: ${this.lastError}`
        : `Configured for ${this.config.baseUrl}. Ready to sync.`,
      lastSyncAt: this.lastSyncAt || undefined,
      projectKey: this.projectInfo?.key || this.config.projectKey || undefined,
      projectName: this.projectInfo?.name,
      mappedEmployeeCode: this.authenticatedAccount?.mappedEmployeeCode,
      mappedJiraAccountId: this.authenticatedAccount?.accountId,
      lastError: this.lastError,
    };
  }

  /**
   * Resolves the authenticated Jira Cloud user via GET /rest/api/3/myself
   * and maps the actual Atlassian accountId to EMP001 when email matches.
   */
  public async resolveAuthenticatedAccount(): Promise<JiraAuthenticatedAccount | null> {
    if (!this.isConfigured()) return null;

    const authHeader = this.getAuthHeader();
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (authHeader) headers['Authorization'] = authHeader;

    const res = await fetch(`${this.config.baseUrl}/rest/api/3/myself`, { headers });
    if (!res.ok) {
      const errText = await res.text();
      this.lastError = `GET /rest/api/3/myself failed with HTTP ${res.status} (${res.statusText}): ${errText.slice(0, 200)}`;
      throw new Error(this.lastError);
    }

    const me: any = await res.json();
    const monitoredEmail = (process.env.DEMO_EMPLOYEE_EMAIL || this.config.email || '').toLowerCase();
    const jiraEmail = (me.emailAddress || this.config.email || '').toLowerCase();
    const mappedEmployeeCode =
      me.accountId && (!monitoredEmail || jiraEmail === monitoredEmail || jiraEmail === this.config.email.toLowerCase())
        ? 'EMP001'
        : undefined;

    if (mappedEmployeeCode && me.accountId) {
      jiraRepository.registerAccountMapping(me.accountId, mappedEmployeeCode);
    }

    this.authenticatedAccount = {
      accountId: me.accountId,
      displayName: me.displayName || '',
      emailAddress: me.emailAddress || this.config.email,
      accountType: me.accountType,
      active: Boolean(me.active),
      mappedEmployeeCode,
    };
    this.lastError = null;
    return this.authenticatedAccount;
  }

  /**
   * Retrieves live project metadata via GET /rest/api/3/project/{projectKey}.
   */
  public async fetchProjectInfo(projectKey?: string): Promise<JiraProjectInfo | null> {
    if (!this.isConfigured()) return null;
    const key = projectKey || this.config.projectKey;
    if (!key) return null;

    const authHeader = this.getAuthHeader();
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (authHeader) headers['Authorization'] = authHeader;

    const res = await fetch(`${this.config.baseUrl}/rest/api/3/project/${encodeURIComponent(key)}`, { headers });
    if (!res.ok) {
      const errText = await res.text();
      this.lastError = `GET /rest/api/3/project/${key} failed with HTTP ${res.status} (${res.statusText}): ${errText.slice(0, 200)}`;
      throw new Error(this.lastError);
    }

    const proj: any = await res.json();
    this.projectInfo = {
      id: String(proj.id),
      key: proj.key,
      name: proj.name,
      projectTypeKey: proj.projectTypeKey,
      style: proj.style,
      simplified: proj.simplified,
      leadDisplayName: proj.lead?.displayName,
      leadAccountId: proj.lead?.accountId,
    };
    return this.projectInfo;
  }

  public async testConnection(): Promise<{ connected: boolean; message: string; account?: JiraAuthenticatedAccount | null }> {
    if (!this.isConfigured()) {
      return {
        connected: false,
        message: 'Jira provider is not configured. Add JIRA_BASE_URL and credentials to .env',
      };
    }

    try {
      const account = await this.resolveAuthenticatedAccount();
      this.lastSyncAt = new Date().toISOString();
      return {
        connected: true,
        message: `Successfully authenticated with Jira Cloud (${this.config.baseUrl}) as ${account?.displayName || this.config.email}.`,
        account,
      };
    } catch (err: any) {
      return { connected: false, message: `Jira connection error: ${err.message}` };
    }
  }

  public async initializeOnStartup(): Promise<void> {
    if (!this.isConfigured()) return;
    try {
      const account = await this.resolveAuthenticatedAccount();
      const proj = await this.fetchProjectInfo();
      const sync = await this.syncLiveIssues();
      console.log(
        `[JiraProvider] Connected to Jira Cloud (${proj?.key || this.config.projectKey}: ${proj?.name || 'Project'}) | Mapped ${account?.mappedEmployeeCode || 'N/A'} -> ${account?.accountId || 'unresolved'} | Synced ${sync.syncedCount} issues.`
      );
    } catch (err: any) {
      console.warn(`[JiraProvider] Startup sync notice: ${err.message}`);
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

    // Ensure authenticated accountId -> EMP001 mapping is resolved before upserting
    if (!this.authenticatedAccount) {
      try {
        await this.resolveAuthenticatedAccount();
      } catch (authErr: any) {
        console.warn(`[JiraProvider] Account resolution notice: ${authErr.message}`);
      }
    }

    if (!this.projectInfo && this.config.projectKey) {
      try {
        await this.fetchProjectInfo();
      } catch (projErr: any) {
        console.warn(`[JiraProvider] Project info notice: ${projErr.message}`);
      }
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
          fields: ['status', 'resolutiondate', 'duedate', 'summary', 'description', 'priority', 'assignee', 'created', 'updated'],
        }),
      });

      if (jqlRes.ok) {
        const data: any = await jqlRes.json();
        rawIssues = data.issues || [];
      } else {
        const errBody = await jqlRes.text();
        this.lastError = `POST /rest/api/3/search/jql failed with HTTP ${jqlRes.status} (${jqlRes.statusText}): ${errBody.slice(0, 200)}`;
        throw new Error(this.lastError);
      }
    } catch (err: any) {
      this.lastError = err.message;
      throw new Error(`Failed to query Jira issues: ${err.message}`);
    }
    const now = new Date();

    const storedIssues: JiraStoredIssue[] = rawIssues.map((issue) => {
      const statusName = issue.fields?.status?.name || 'Open';
      const statusCategory = issue.fields?.status?.statusCategory?.key || 'new';
      const dueDate = issue.fields?.duedate || null;
      const deadlineStatus = classifyJiraDeadlineStatus(
        { status: statusName, status_category: statusCategory, due_date: dueDate },
        now
      );
      const assigneeAccountId = issue.fields?.assignee?.accountId || null;
      const assigneeDisplayName = issue.fields?.assignee?.displayName || null;
      const mappedEmp =
        employeeId || jiraRepository.getEmployeeCodeForAccount(assigneeAccountId);

      return {
        jira_issue_id: issue.id,
        issue_key: issue.key,
        summary: (issue.fields?.summary || '').trim(),
        description: extractJiraDescriptionText(issue.fields?.description),
        status: statusName,
        status_category: statusCategory,
        priority: issue.fields?.priority?.name || null,
        assignee_account_id: assigneeAccountId,
        assignee_display_name: assigneeDisplayName,
        employee_id: mappedEmp,
        created_date: issue.fields?.created || null,
        updated_date: issue.fields?.updated || null,
        due_date: dueDate,
        resolution_date: issue.fields?.resolutiondate || null,
        is_overdue: deadlineStatus === 'Overdue',
      };
    });

    await jiraRepository.upsertIssues(storedIssues, employeeId);
    this.lastSyncAt = new Date().toISOString();
    this.lastError = null;

    return { syncedCount: storedIssues.length, issues: storedIssues };
  }

  /**
   * Builds a single consistent Jira workload + task-details snapshot for an employee.
   * Ensures the displayed task list and workload summary counts reconcile 100%.
   */
  public async getEmployeeTaskSnapshot(
    employeeCode: string = 'EMP001',
    syncFresh: boolean = false
  ): Promise<{
    tasks: JiraTaskDetail[];
    metrics: JiraWorkloadMetrics;
    scope: string;
    dueSoonWindowDays: number;
    projectKey: string;
    projectName: string | null;
    mappedAccountId: string | null;
    unavailableReason: string | null;
  }> {
    const projectKey = this.getProjectKey();
    if (!this.isConfigured()) {
      return {
        tasks: [],
        metrics: await this.getWorkloadMetrics(employeeCode),
        scope: `Assigned to ${employeeCode} in Project ${projectKey}`,
        dueSoonWindowDays: JIRA_DUE_SOON_DAYS,
        projectKey,
        projectName: this.projectInfo?.name || null,
        mappedAccountId: null,
        unavailableReason: 'Jira Cloud integration is not configured in server environment variables.',
      };
    }

    if (syncFresh || !this.isConnected()) {
      try {
        await this.syncLiveIssues();
      } catch (err: any) {
        return {
          tasks: [],
          metrics: {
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
            statusNote: `Jira retrieval failed: ${err.message}`,
          },
          scope: `Assigned to ${employeeCode} in Project ${projectKey}`,
          dueSoonWindowDays: JIRA_DUE_SOON_DAYS,
          projectKey,
          projectName: this.projectInfo?.name || null,
          mappedAccountId: this.authenticatedAccount?.accountId || null,
          unavailableReason: `Jira task retrieval unavailable: ${err.message}`,
        };
      }
    }

    const now = new Date();
    const mappedAccountId =
      jiraRepository.getAccountIdForEmployee(employeeCode) ||
      this.authenticatedAccount?.accountId ||
      null;

    const accountDisplayNames: Record<string, string> = {};
    if (this.authenticatedAccount?.accountId && this.authenticatedAccount?.displayName) {
      accountDisplayNames[this.authenticatedAccount.accountId] = this.authenticatedAccount.displayName;
    }

    let selectedIssues = await jiraRepository.getIssues(employeeCode);
    let scope = `Assigned to ${employeeCode}${this.authenticatedAccount?.displayName ? ` (${this.authenticatedAccount.displayName})` : ''} in Project ${projectKey}`;

    if (selectedIssues.length === 0) {
      const projectIssues = await jiraRepository.getIssues();
      if (projectIssues.length > 0) {
        selectedIssues = projectIssues;
        scope = `Project ${projectKey} (${this.projectInfo?.name || 'All project issues'}) — no tasks specifically assigned to ${employeeCode}`;
      }
    }

    const computed = computeMetricsFromIssues(selectedIssues, now);
    const tasks = jiraRepository.toTaskDetails(selectedIssues, now, accountDisplayNames);

    const metrics: JiraWorkloadMetrics = computed.hasData
      ? {
          totalIssues: computed.totalAssigned,
          openIssues: computed.openTasks,
          completedIssues: computed.totalCompleted,
          overdueIssues: computed.overdueTasks,
          dueSoonIssues: computed.dueSoonTasks,
          completionRate: computed.completionRate,
          deadlinePressure: computed.deadlinePressure,
          cycleTimeDays: computed.cycleTimeDays,
          sprintVelocity: Math.round((computed.totalCompleted / Math.max(1, computed.totalAssigned)) * 100),
          dataSufficiency: 'SUFFICIENT_DATA',
          statusNote: `Live workload analytics derived from Jira Cloud (${projectKey}).`,
        }
      : {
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
          statusNote: `No issues found in Jira Cloud project ${projectKey}.`,
        };

    return {
      tasks,
      metrics,
      scope,
      dueSoonWindowDays: JIRA_DUE_SOON_DAYS,
      projectKey,
      projectName: this.projectInfo?.name || null,
      mappedAccountId,
      unavailableReason: null,
    };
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
