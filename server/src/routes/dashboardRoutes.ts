import { Router } from 'express';
import { workplaceAnalytics } from '../analytics/workplaceAnalytics.js';
import { liveEventService } from '../services/liveEventService.js';
import { emailMetadataRepository } from '../repositories/emailMetadataRepository.js';
import { gmailPoller } from '../services/gmailPoller.js';
import { gmailProvider } from '../integrations/gmailProvider.js';
import { jiraProvider } from '../integrations/jiraProvider.js';
import { jiraRepository } from '../repositories/jiraRepository.js';
import { envConfig } from '../config/supabase.js';

export const dashboardRouter = Router();

dashboardRouter.get('/', async (req, res) => {
  try {
    const { teamId, department, range } = req.query as {
      teamId?: string;
      department?: string;
      range?: string;
    };

    // Ensure Jira live data is synced in LIVE MODE when configured
    if (!envConfig.isDemoMode && jiraProvider.isConfigured() && !jiraProvider.isConnected()) {
      try {
        await jiraProvider.syncLiveIssues();
      } catch (jiraErr: any) {
        console.warn('[DashboardRoutes] Jira sync notice:', jiraErr.message);
      }
    }

    const jiraStatus = jiraProvider.getStatus();
    const jiraAccount = jiraProvider.getAuthenticatedAccount();
    const jiraProject = jiraProvider.getProjectInfo();
    const jiraProjectMetrics = await jiraProvider.getWorkloadMetrics();
    const jiraEmpMetrics = await jiraProvider.getWorkloadMetrics('EMP001');
    const jiraIssues = await jiraRepository.getIssues();

    let analytics: any = null;
    let databaseError: string | null = null;
    try {
      analytics = await workplaceAnalytics.getDashboardAnalytics(teamId, department, range);
    } catch (dbErr: any) {
      databaseError = dbErr.message;
      console.error('[DashboardRoutes] Supabase analytics error:', dbErr.message);
      // Do NOT fall back to synthetic CSV; return empty Supabase sections + real Jira metrics + explicit error
      analytics = {
        kpis: {
          teamMembers: 0,
          activeWorkloadPercent: 0,
          afterHoursPercent: 0,
          meetingLoadHours: 0,
          openTasks: jiraProjectMetrics.dataSufficiency === 'SUFFICIENT_DATA' ? jiraProjectMetrics.openIssues : 0,
          emergingRiskPatterns: 0,
        },
        charts: {
          riskTrend: [],
          workloadTrend: [],
          afterHoursTrend: [],
          meetingTrend: [],
          sentimentTrend: [],
        },
        recentAlerts: [],
        selectedTeam: teamId && teamId !== 'all' ? { id: teamId, name: teamId } : null,
        meta: {
          range: range || 'Live Telemetry',
          privacyDisclaimer: 'Privacy Engine online. Individual communications are never collected or monitored.',
          dataSource: jiraProjectMetrics.dataSufficiency === 'SUFFICIENT_DATA'
            ? `Jira Cloud (${jiraProject?.key || jiraProvider.getProjectKey()}) — Live Mode (Supabase unavailable)`
            : 'Live Mode (Supabase unavailable)',
          isLiveMode: !envConfig.isDemoMode,
          dataSufficiency: 'INSUFFICIENT_DATA',
          sentimentAvailable: false,
          databaseError,
        },
      };
    }

    // In LIVE MODE, reflect real Jira open issues on the Open Tasks KPI when Jira has live data
    if (!envConfig.isDemoMode && jiraProjectMetrics.dataSufficiency === 'SUFFICIENT_DATA') {
      analytics.kpis.openTasks = jiraProjectMetrics.openIssues;
    }

    const recentEmailReports = liveEventService.getAllReports();
    const recentEmails = await emailMetadataRepository.getRecentMetadata(10);
    const pollerStatus = gmailPoller.getStatus();
    const isGmailConnected = gmailProvider.isConnected();
    const gmailStatus = gmailProvider.getStatus();
    let authUrl: string | null = null;
    try {
      if (gmailProvider.isConfigured()) {
        authUrl = gmailProvider.generateAuthUrl();
      }
    } catch (e) {
      // Ignore URL generation error if config invalid
    }

    res.json({
      kpis: analytics.kpis,
      charts: analytics.charts,
      recentAlerts: analytics.recentAlerts,
      selectedTeam: analytics.selectedTeam,
      recentEmailReports,
      recentEmails,
      jira: {
        configured: jiraStatus.configured,
        connected: jiraStatus.connected,
        status: jiraStatus.status,
        statusNote: jiraStatus.statusNote,
        lastSyncAt: jiraStatus.lastSyncAt || null,
        projectKey: jiraProject?.key || jiraProvider.getProjectKey(),
        projectName: jiraProject?.name || null,
        mappedEmployee: jiraAccount
          ? {
              employeeCode: jiraAccount.mappedEmployeeCode || 'EMP001',
              jiraAccountId: jiraAccount.accountId,
              displayName: jiraAccount.displayName,
              email: jiraAccount.emailAddress,
            }
          : null,
        projectMetrics: jiraProjectMetrics,
        employeeMetrics: jiraEmpMetrics,
        issues: jiraIssues.map((i) => ({
          issueKey: i.issue_key,
          summary: i.summary,
          status: i.status,
          priority: i.priority,
          assigneeAccountId: i.assignee_account_id || null,
          employeeCode: i.employee_id || null,
          createdDate: i.created_date || null,
          dueDate: i.due_date || null,
          isOverdue: Boolean(i.is_overdue),
        })),
      },
      poller: {
        isRunning: pollerStatus.isRunning,
        intervalSeconds: pollerStatus.intervalMs / 1000,
        isGmailConnected,
        lastPollStatus: pollerStatus.lastPollStatus,
        statusNote: gmailStatus.statusNote,
        status: gmailStatus.status,
        authUrl,
        monitoredMailbox: pollerStatus.monitoredMailbox,
        monitoredEmployeeEmail: pollerStatus.monitoredEmployeeEmail,
        details: gmailStatus.details,
      },
      meta: {
        ...analytics.meta,
        range: range || analytics.meta.range,
        isGmailConnected,
        isJiraConnected: jiraStatus.connected,
        pollerRunning: pollerStatus.isRunning,
        databaseError,
      },
    });
  } catch (err: any) {
    console.error('[DashboardRoutes] Error:', err.message);
    res.status(500).json({
      error: 'Failed to retrieve dashboard analytics',
      details: err.message,
      isLiveMode: true,
    });
  }
});
