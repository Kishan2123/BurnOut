import { getSupabaseAdminClient } from '../config/supabase.js';

export const JIRA_DUE_SOON_DAYS = 3;

export type JiraDeadlineStatus = 'Overdue' | 'Due Soon' | 'Upcoming' | 'Completed' | 'No Due Date';

export interface JiraStoredIssue {
  id?: string;
  jira_issue_id: string;
  issue_key: string;
  summary: string;
  description?: string | null;
  status: string;
  status_category?: string;
  priority?: string | null;
  assignee_account_id?: string | null;
  assignee_display_name?: string | null;
  employee_id?: string;
  created_date?: string | null;
  updated_date?: string | null;
  due_date?: string | null;
  resolution_date?: string | null;
  is_overdue?: boolean;
}

export interface JiraTaskDetail {
  issueKey: string;
  title: string;
  description: string | null;
  status: string;
  priority: string | null;
  assignee: string | null;
  assigneeAccountId: string | null;
  employeeCode: string | null;
  createdDate: string | null;
  dueDate: string | null;
  deadlineStatus: JiraDeadlineStatus;
}

export interface JiraAnalyticsMetrics {
  totalAssigned: number;
  totalCompleted: number;
  openTasks: number;
  overdueTasks: number;
  dueSoonTasks: number;
  completionRate: number; // percentage
  deadlinePressure: number; // 0 - 100 score
  cycleTimeDays: number;
  isConfigured: boolean;
  hasData: boolean;
}

export function isJiraIssueCompleted(issue: Pick<JiraStoredIssue, 'status' | 'status_category'>): boolean {
  return (
    issue.status_category?.toLowerCase() === 'done' ||
    ['done', 'closed', 'resolved'].includes((issue.status || '').toLowerCase())
  );
}

/**
 * Normalizes a Jira due date (either YYYY-MM-DD or ISO TIMESTAMPTZ from DB) to YYYY-MM-DD.
 */
export function normalizeJiraDueDate(dueDate?: string | null): string | null {
  if (!dueDate) return null;
  const trimmed = String(dueDate).trim();
  if (!trimmed) return null;
  const dateOnlyMatch = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
  if (dateOnlyMatch) return dateOnlyMatch[1];
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  const y = parsed.getUTCFullYear();
  const m = String(parsed.getUTCMonth() + 1).padStart(2, '0');
  const d = String(parsed.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Classifies an issue's deadline status consistently across calendar dates and timezones.
 * Uses the application's existing 3-day due-soon window (JIRA_DUE_SOON_DAYS).
 * Completed tasks are never classified as Overdue.
 */
export function classifyJiraDeadlineStatus(
  issue: Pick<JiraStoredIssue, 'status' | 'status_category' | 'due_date'>,
  now: Date = new Date()
): JiraDeadlineStatus {
  if (isJiraIssueCompleted(issue)) {
    return 'Completed';
  }
  const normalizedDue = normalizeJiraDueDate(issue.due_date);
  if (!normalizedDue) {
    return 'No Due Date';
  }
  const [y, m, d] = normalizedDue.split('-').map(Number);
  const dueUtcMidnight = Date.UTC(y, m - 1, d);
  const todayUtcMidnight = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.round((dueUtcMidnight - todayUtcMidnight) / (1000 * 60 * 60 * 24));

  if (diffDays < 0) {
    return 'Overdue';
  }
  if (diffDays <= JIRA_DUE_SOON_DAYS) {
    return 'Due Soon';
  }
  return 'Upcoming';
}

export function computeMetricsFromIssues(
  issues: JiraStoredIssue[],
  now: Date = new Date()
): JiraAnalyticsMetrics {
  if (issues.length === 0) {
    return {
      totalAssigned: 0,
      totalCompleted: 0,
      openTasks: 0,
      overdueTasks: 0,
      dueSoonTasks: 0,
      completionRate: 0,
      deadlinePressure: 0,
      cycleTimeDays: 0,
      isConfigured: Boolean(process.env.JIRA_BASE_URL && (process.env.JIRA_API_TOKEN || process.env.JIRA_CLIENT_ID)),
      hasData: false,
    };
  }

  let completed = 0;
  let open = 0;
  let overdue = 0;
  let dueSoon = 0;
  let cycleTimeSumDays = 0;
  let cycleTimeCount = 0;

  for (const issue of issues) {
    const deadlineStatus = classifyJiraDeadlineStatus(issue, now);
    if (deadlineStatus === 'Completed') {
      completed++;
      if (issue.created_date && issue.resolution_date) {
        const diffDays =
          (new Date(issue.resolution_date).getTime() - new Date(issue.created_date).getTime()) /
          (1000 * 60 * 60 * 24);
        if (!Number.isNaN(diffDays) && diffDays >= 0) {
          cycleTimeSumDays += diffDays;
          cycleTimeCount++;
        }
      }
    } else {
      open++;
      if (deadlineStatus === 'Overdue') {
        overdue++;
      } else if (deadlineStatus === 'Due Soon') {
        dueSoon++;
      }
    }
  }

  const total = issues.length;
  const completionRate = total > 0 ? Number(((completed / total) * 100).toFixed(1)) : 0;
  const deadlinePressure = open > 0 ? Number((((overdue * 2 + dueSoon) / (open * 2)) * 100).toFixed(1)) : 0;
  const cycleTimeDays = cycleTimeCount > 0 ? Number((cycleTimeSumDays / cycleTimeCount).toFixed(1)) : 0;

  return {
    totalAssigned: total,
    totalCompleted: completed,
    openTasks: open,
    overdueTasks: overdue,
    dueSoonTasks: dueSoon,
    completionRate,
    deadlinePressure: Math.min(100, Math.max(0, deadlinePressure)),
    cycleTimeDays,
    isConfigured: true,
    hasData: true,
  };
}

export class JiraRepository {
  private memoryCache: Map<string, JiraStoredIssue> = new Map();
  private accountToEmployeeMap: Map<string, string> = new Map();
  private employeeToAccountMap: Map<string, string> = new Map();

  private getClient() {
    return getSupabaseAdminClient();
  }

  private isValidUuid(value?: string): boolean {
    if (!value) return false;
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
  }

  public registerAccountMapping(jiraAccountId: string, employeeCode: string): void {
    if (!jiraAccountId || !employeeCode) return;
    this.accountToEmployeeMap.set(jiraAccountId, employeeCode);
    this.employeeToAccountMap.set(employeeCode.toUpperCase(), jiraAccountId);
  }

  public getEmployeeCodeForAccount(jiraAccountId?: string | null): string | undefined {
    if (!jiraAccountId) return undefined;
    return this.accountToEmployeeMap.get(jiraAccountId);
  }

  public getAccountIdForEmployee(employeeCode?: string | null): string | undefined {
    if (!employeeCode) return undefined;
    return this.employeeToAccountMap.get(employeeCode.toUpperCase());
  }

  public async upsertIssues(issues: JiraStoredIssue[], employeeId?: string): Promise<{ upserted: number }> {
    let upserted = 0;

    for (const issue of issues) {
      const mappedEmployee =
        employeeId ||
        issue.employee_id ||
        this.getEmployeeCodeForAccount(issue.assignee_account_id);

      const item: JiraStoredIssue = {
        ...issue,
        employee_id: mappedEmployee,
      };

      this.memoryCache.set(issue.jira_issue_id, item);
      upserted++;

      try {
        const client = this.getClient();
        if (client) {
          await client.from('jira_issues').upsert(
            {
              jira_issue_id: item.jira_issue_id,
              issue_key: item.issue_key,
              summary: item.summary,
              status: item.status,
              status_category: item.status_category,
              priority: item.priority || null,
              assignee_account_id: item.assignee_account_id || null,
              employee_id: this.isValidUuid(item.employee_id) ? item.employee_id : null,
              created_date: item.created_date || null,
              updated_date: item.updated_date || null,
              due_date: item.due_date || null,
              resolution_date: item.resolution_date || null,
              is_overdue: item.is_overdue,
            },
            { onConflict: 'jira_issue_id' }
          );
        }
      } catch (err: any) {
        console.warn(`[JiraRepository] Database persistence notice: ${err.message}`);
      }
    }

    return { upserted };
  }

  public async getIssues(employeeId?: string): Promise<JiraStoredIssue[]> {
    const mappedAccountId = this.getAccountIdForEmployee(employeeId);

    // Prefer fresh in-memory cache populated by the latest Jira API sync when available,
    // because it includes non-persisted Jira Cloud fields like description & assignee_display_name.
    if (this.memoryCache.size > 0) {
      let cachedItems = Array.from(this.memoryCache.values());
      if (employeeId) {
        cachedItems = cachedItems.filter(
          (i) =>
            i.employee_id === employeeId ||
            (mappedAccountId ? i.assignee_account_id === mappedAccountId : false) ||
            i.assignee_account_id === employeeId
        );
      }
      if (cachedItems.length > 0) {
        return cachedItems;
      }
    }

    try {
      const client = this.getClient();
      if (client) {
        let query = client.from('jira_issues').select('*').order('created_at', { ascending: false });
        if (employeeId) {
          if (this.isValidUuid(employeeId)) {
            query = query.eq('employee_id', employeeId);
          } else if (mappedAccountId) {
            query = query.eq('assignee_account_id', mappedAccountId);
          } else {
            query = query.eq('assignee_account_id', employeeId);
          }
        }
        const { data, error } = await query;
        if (!error && data && data.length > 0) {
          return data.map((row: any) => {
            const cached = this.memoryCache.get(row.jira_issue_id);
            return {
              ...row,
              description: cached?.description ?? null,
              assignee_display_name: cached?.assignee_display_name ?? null,
              employee_id: row.employee_id || this.getEmployeeCodeForAccount(row.assignee_account_id),
            };
          });
        }
      }
    } catch (e: any) {
      // Fall through to empty array
    }

    return [];
  }

  public toTaskDetails(
    issues: JiraStoredIssue[],
    now: Date = new Date(),
    accountDisplayNames?: Record<string, string>
  ): JiraTaskDetail[] {
    const orderRank: Record<JiraDeadlineStatus, number> = {
      Overdue: 0,
      'Due Soon': 1,
      Upcoming: 2,
      'No Due Date': 3,
      Completed: 4,
    };

    return issues
      .map((issue): JiraTaskDetail => {
        const deadlineStatus = classifyJiraDeadlineStatus(issue, now);
        const normalizedDue = normalizeJiraDueDate(issue.due_date);
        const mappedCode =
          issue.employee_id || this.getEmployeeCodeForAccount(issue.assignee_account_id) || null;
        const assigneeName =
          issue.assignee_display_name ||
          (issue.assignee_account_id && accountDisplayNames?.[issue.assignee_account_id]) ||
          null;

        return {
          issueKey: issue.issue_key,
          title: (issue.summary || '').trim() || 'Untitled Task',
          description: issue.description ? issue.description.trim() || null : null,
          status: issue.status || 'Unknown',
          priority: issue.priority ? String(issue.priority).trim() || null : null,
          assignee: assigneeName,
          assigneeAccountId: issue.assignee_account_id || null,
          employeeCode: mappedCode,
          createdDate: issue.created_date || null,
          dueDate: normalizedDue,
          deadlineStatus,
        };
      })
      .sort((a, b) => {
        const rankDiff = orderRank[a.deadlineStatus] - orderRank[b.deadlineStatus];
        if (rankDiff !== 0) return rankDiff;
        if (a.dueDate && b.dueDate && a.dueDate !== b.dueDate) {
          return a.dueDate.localeCompare(b.dueDate);
        }
        return a.issueKey.localeCompare(b.issueKey);
      });
  }

  public async getAnalyticsMetrics(employeeId?: string): Promise<JiraAnalyticsMetrics> {
    const issues = await this.getIssues(employeeId);
    return computeMetricsFromIssues(issues);
  }
}

export const jiraRepository = new JiraRepository();
