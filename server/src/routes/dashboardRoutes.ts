import { Router } from 'express';
import { workplaceAnalytics } from '../analytics/workplaceAnalytics.js';
import { liveEventService } from '../services/liveEventService.js';
import { emailMetadataRepository } from '../repositories/emailMetadataRepository.js';
import { gmailPoller } from '../services/gmailPoller.js';
import { gmailProvider } from '../integrations/gmailProvider.js';

export const dashboardRouter = Router();

dashboardRouter.get('/', async (req, res) => {
  try {
    const { teamId, department, range } = req.query as {
      teamId?: string;
      department?: string;
      range?: string;
    };

    const analytics = await workplaceAnalytics.getDashboardAnalytics(teamId, department, range);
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
        pollerRunning: pollerStatus.isRunning,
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
