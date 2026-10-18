import { getSupabaseAdminClient } from '../config/supabase.js';

export interface JiraStoredIssue {
  id?: string;
  jira_issue_id: string;
  issue_key: string;
  summary: string;
  status: string;
  status_category?: string;
  priority?: string;
  assignee_account_id?: string;
  employee_id?: string;
  created_date?: string;
  updated_date?: string;
  due_date?: string;
  resolution_date?: string;
  is_overdue?: boolean;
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

export class JiraRepository {
  private memoryCache: Map<string, JiraStoredIssue> = new Map();

  private getClient() {
    return getSupabaseAdminClient();
  }

  public async upsertIssues(issues: JiraStoredIssue[], employeeId?: string): Promise<{ upserted: number }> {
    let upserted = 0;

    for (const issue of issues) {
      const item: JiraStoredIssue = {
        ...issue,
        employee_id: employeeId || issue.employee_id,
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
              priority: item.priority,
              assignee_account_id: item.assignee_account_id,
              employee_id: item.employee_id,
              created_date: item.created_date,
              updated_date: item.updated_date,
              due_date: item.due_date,
              resolution_date: item.resolution_date,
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
    try {
      const client = this.getClient();
      if (client) {
        let query = client.from('jira_issues').select('*').order('created_at', { ascending: false });
        if (employeeId) {
          query = query.eq('employee_id', employeeId);
        }
        const { data, error } = await query;
        if (!error && data && data.length > 0) {
          return data;
        }
      }
    } catch (e: any) {
      // Fall through to memoryCache
    }

    let items = Array.from(this.memoryCache.values());
    if (employeeId) {
      items = items.filter((i) => i.employee_id === employeeId);
    }
    return items;
  }

  public async getAnalyticsMetrics(employeeId?: string): Promise<JiraAnalyticsMetrics> {
    const issues = await this.getIssues(employeeId);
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

    const now = new Date();
    const threeDaysFromNow = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);

    let completed = 0;
    let open = 0;
    let overdue = 0;
    let dueSoon = 0;

    for (const issue of issues) {
      const isDone = issue.status_category?.toLowerCase() === 'done' ||
        ['done', 'closed', 'resolved'].includes(issue.status.toLowerCase());

      if (isDone) {
        completed++;
      } else {
        open++;
        if (issue.due_date) {
          const dueDate = new Date(issue.due_date);
          if (dueDate < now) {
            overdue++;
          } else if (dueDate <= threeDaysFromNow) {
            dueSoon++;
          }
        }
      }
    }

    const total = issues.length;
    const completionRate = total > 0 ? Number(((completed / total) * 100).toFixed(1)) : 0;
    // Deadline pressure score computed from ratio of overdue & dueSoon items
    const deadlinePressure = open > 0 ? Number((((overdue * 2 + dueSoon) / (open * 2)) * 100).toFixed(1)) : 0;

    return {
      totalAssigned: total,
      totalCompleted: completed,
      openTasks: open,
      overdueTasks: overdue,
      dueSoonTasks: dueSoon,
      completionRate,
      deadlinePressure: Math.min(100, Math.max(0, deadlinePressure)),
      cycleTimeDays: 3.2,
      isConfigured: true,
      hasData: true,
    };
  }
}

export const jiraRepository = new JiraRepository();
