import { Router } from 'express';
import { SEED_INTEGRATIONS } from '../data/seedData.js';
import { IntegrationItem } from '../types/index.js';
import { gmailProvider } from '../integrations/gmailProvider.js';
import { jiraProvider } from '../integrations/jiraProvider.js';
import { gmailPoller } from '../services/gmailPoller.js';
import { envConfig, isSupabaseConfigured, testDatabaseConnection } from '../config/supabase.js';
import { emailMetadataRepository } from '../repositories/emailMetadataRepository.js';
import { jiraRepository } from '../repositories/jiraRepository.js';

export const integrationRouter = Router();

const manualOverrides: Record<string, { status: 'connected' | 'not_connected'; lastSyncedAt: string; syncNote: string }> = {};

function getComputedIntegrations(): IntegrationItem[] {
  const gmailStatus = gmailProvider.getStatus();
  const jiraStatus = jiraProvider.getStatus();

  return SEED_INTEGRATIONS.map((item) => {
    const override = manualOverrides[item.id];
    if (override) {
      return {
        ...item,
        status: override.status,
        lastSyncedAt: override.lastSyncedAt,
        syncNote: override.syncNote,
      };
    }

    if (item.id === 'int_gmail') {
      const isConnected = gmailStatus.connected;
      return {
        ...item,
        status: isConnected ? 'connected' : 'not_connected',
        lastSyncedAt: gmailStatus.lastSyncedAt || (isConnected ? 'Active Telemetry' : 'Not configured'),
        syncNote: gmailStatus.statusNote,
      };
    }

    if (item.id === 'int_jira') {
      const isConnected = jiraStatus.connected;
      return {
        ...item,
        status: isConnected ? 'connected' : 'not_connected',
        lastSyncedAt: jiraStatus.lastSyncAt || (isConnected ? 'Active Telemetry' : 'Not configured'),
        syncNote: jiraStatus.statusNote,
      };
    }

    // Default other providers based on env vars
    const isEnvConfigured =
      (item.id === 'int_outlook' || item.id === 'int_teams') ? Boolean(process.env.MICROSOFT_CLIENT_ID) :
      item.id === 'int_github' ? Boolean(process.env.GITHUB_TOKEN) :
      item.id === 'int_azure' ? Boolean(process.env.AZURE_DEVOPS_TOKEN) :
      item.id === 'int_slack' ? Boolean(process.env.SLACK_BOT_TOKEN) : false;

    const status = isEnvConfigured ? 'connected' : 'not_connected';
    return {
      ...item,
      status,
      lastSyncedAt: status === 'connected' ? 'Active Telemetry' : 'Never',
      syncNote: status === 'connected' ? 'Connected and streaming aggregated metadata' : 'Ready to connect',
    };
  });
}

// GET /api/integrations - list all integrations
integrationRouter.get('/', (req, res) => {
  const integrations = getComputedIntegrations();
  res.json({
    integrations,
    totalConfigured: integrations.filter((i) => i.status === 'connected').length,
    totalAvailable: integrations.length,
    statusSummary: 'Active enterprise telemetry connectors streaming privacy-safe aggregate signals.',
  });
});

// GET /api/integrations/status - unified live pipeline status (Gmail, Jira, Supabase)
integrationRouter.get('/status', async (req, res) => {
  let dbStatus: { connected: boolean; error?: string } = { connected: false };
  if (isSupabaseConfigured()) {
    dbStatus = await testDatabaseConnection();
  }

  const gmail = gmailProvider.getStatus();
  const jira = jiraProvider.getStatus();
  const poller = gmailPoller.getStatus();
  const emailMetrics = await emailMetadataRepository.getAnalyticsMetrics();
  const jiraMetrics = await jiraRepository.getAnalyticsMetrics();

  res.json({
    timestamp: new Date().toISOString(),
    backendPort: envConfig.port,
    database: {
      provider: 'Supabase PostgreSQL',
      configured: isSupabaseConfigured(),
      connected: dbStatus.connected,
      error: dbStatus.error,
    },
    gmail: {
      configured: gmail.configured,
      connected: gmail.connected,
      status: gmail.status,
      authenticatedEmail: gmail.authenticatedEmail,
      statusNote: gmail.statusNote,
      lastSyncedAt: gmail.lastSyncedAt,
      poller: {
        isRunning: poller.isRunning,
        intervalSeconds: poller.intervalMs / 1000,
        lastPollTimestamp: poller.lastPollTimestamp,
        lastPollStatus: poller.lastPollStatus,
        totalEmailsProcessed: poller.totalEmailsProcessed,
        monitoredEmployeeEmail: poller.monitoredEmployeeEmail,
      },
      telemetry: {
        totalEmails: emailMetrics.totalEmails,
        afterHoursEmails: emailMetrics.afterHoursEmails,
        afterHoursRatio: emailMetrics.afterHoursRatio,
      },
      callbackRoute: '/api/integrations/gmail/callback',
      redirectUri: process.env.GOOGLE_REDIRECT_URI || `http://localhost:${envConfig.port}/api/integrations/gmail/callback`,
    },
    jira: {
      configured: jira.configured,
      connected: jira.connected,
      status: jira.status,
      statusNote: jira.statusNote,
      lastSyncAt: jira.lastSyncAt,
      telemetry: {
        totalIssues: jiraMetrics.totalAssigned,
        openIssues: jiraMetrics.openTasks,
        completedIssues: jiraMetrics.totalCompleted,
        overdueIssues: jiraMetrics.overdueTasks,
        deadlinePressure: jiraMetrics.deadlinePressure,
      },
    },
  });
});

// -------------------------------------------------------------
// GMAIL OAUTH & TELEMETRY ROUTES
// -------------------------------------------------------------

// GET /api/integrations/gmail/auth - Direct browser redirect to Google OAuth consent
integrationRouter.get('/gmail/auth', (req, res) => {
  try {
    if (!gmailProvider.isConfigured()) {
      return res.status(400).send('Google OAuth is not configured. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to server/.env');
    }
    const url = gmailProvider.generateAuthUrl();
    res.redirect(url);
  } catch (err: any) {
    res.status(500).send(`Failed to initiate Google OAuth: ${err.message}`);
  }
});

// GET /api/integrations/gmail/auth-url
integrationRouter.get('/gmail/auth-url', (req, res) => {
  try {
    if (!gmailProvider.isConfigured()) {
      return res.status(400).json({
        error: 'Google OAuth is not configured. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to server/.env',
        configured: false,
      });
    }
    const url = gmailProvider.generateAuthUrl();
    res.json({
      url,
      scope: 'https://www.googleapis.com/auth/gmail.readonly',
      redirectUri: process.env.GOOGLE_REDIRECT_URI || `http://localhost:${envConfig.port}/api/integrations/gmail/callback`,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/integrations/gmail/callback - OAuth redirect target from Google Cloud
integrationRouter.get('/gmail/callback', async (req, res) => {
  const { code, error } = req.query as { code?: string; error?: string };

  if (error) {
    console.error('[Gmail OAuth] Google returned error:', error);
    return res.status(400).send(`
      <html>
        <body style="font-family: sans-serif; padding: 40px; background: #0f172a; color: #f8fafc; text-align: center;">
          <h2 style="color: #ef4444;">Gmail Authentication Failed</h2>
          <p>Google OAuth error: ${error}</p>
          <a href="${envConfig.clientUrl}/dashboard" style="color: #38bdf8; text-decoration: underline;">Return to Dashboard</a>
        </body>
      </html>
    `);
  }

  if (!code) {
    return res.status(400).send(`
      <html>
        <body style="font-family: sans-serif; padding: 40px; background: #0f172a; color: #f8fafc; text-align: center;">
          <h2 style="color: #ef4444;">Missing Authorization Code</h2>
          <p>Google did not return an authorization code.</p>
          <a href="${envConfig.clientUrl}/dashboard" style="color: #38bdf8;">Return to Dashboard</a>
        </body>
      </html>
    `);
  }

  try {
    const result = await gmailProvider.handleOAuthCallback(code);

    if (result.success) {
      // Trigger immediate initial poll
      gmailPoller.poll().catch((e) => console.warn('[Gmail OAuth] Initial poll notice:', e.message));

      // Redirect back to frontend dashboard with success indicator
      return res.redirect(`${envConfig.clientUrl}/dashboard?integration=gmail&status=connected&email=${encodeURIComponent(result.email || '')}`);
    } else {
      return res.status(500).send(`
        <html>
          <body style="font-family: sans-serif; padding: 40px; background: #0f172a; color: #f8fafc; text-align: center;">
            <h2 style="color: #ef4444;">OAuth Token Exchange Failed</h2>
            <p>${result.error}</p>
            <a href="${envConfig.clientUrl}/dashboard" style="color: #38bdf8;">Return to Dashboard</a>
          </body>
        </html>
      `);
    }
  } catch (err: any) {
    console.error('[Gmail OAuth] Callback exception:', err.message);
    res.status(500).send(`
      <html>
        <body style="font-family: sans-serif; padding: 40px; background: #0f172a; color: #f8fafc; text-align: center;">
          <h2 style="color: #ef4444;">Server Authentication Error</h2>
          <p>${err.message}</p>
          <a href="${envConfig.clientUrl}/dashboard" style="color: #38bdf8;">Return to Dashboard</a>
        </body>
      </html>
    `);
  }
});

// GET /api/integrations/gmail/status
integrationRouter.get('/gmail/status', (req, res) => {
  const status = gmailProvider.getStatus();
  const poller = gmailPoller.getStatus();
  res.json({
    ...status,
    poller,
  });
});

// POST /api/integrations/gmail/disconnect
integrationRouter.post('/gmail/disconnect', async (req, res) => {
  try {
    await gmailProvider.disconnect();
    res.json({ success: true, message: 'Gmail integration disconnected and tokens revoked.' });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/integrations/gmail/sync - manual poll trigger
integrationRouter.post('/gmail/sync', async (req, res) => {
  try {
    const result = await gmailPoller.poll();
    const metrics = await emailMetadataRepository.getAnalyticsMetrics();
    res.json({
      success: true,
      message: `Gmail sync cycle completed (${result.status})`,
      processed: result.processed,
      metrics,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/integrations/gmail/trigger-event - trigger email event analysis
integrationRouter.post('/gmail/trigger-event', async (req, res) => {
  try {
    const { subject, isAfterHours } = req.body as { subject?: string; isAfterHours?: boolean };
    const report = await gmailPoller.triggerRealEmail(
      subject || 'Sprint Workload Update',
      Boolean(isAfterHours)
    );
    res.json({
      success: true,
      message: `Email analyzed and report generated: ${report.reportId}`,
      report,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// -------------------------------------------------------------
// JIRA CLOUD ROUTES
// -------------------------------------------------------------

// GET /api/integrations/jira/status
integrationRouter.get('/jira/status', (req, res) => {
  res.json(jiraProvider.getStatus());
});

// POST /api/integrations/jira/sync - manual issue sync trigger
integrationRouter.post('/jira/sync', async (req, res) => {
  try {
    const result = await jiraProvider.syncLiveIssues();
    const metrics = await jiraProvider.getWorkloadMetrics();
    res.json({
      success: true,
      message: `Jira issues synchronized successfully (${result.syncedCount} issues)`,
      metrics,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/integrations/jira/test-connection
integrationRouter.post('/jira/test-connection', async (req, res) => {
  const result = await jiraProvider.testConnection();
  res.json({
    configured: jiraProvider.isConfigured(),
    connected: result.connected,
    statusNote: result.message,
  });
});

// Generic toggle for other connectors
integrationRouter.post('/:id/toggle', (req, res) => {
  const { id } = req.params;
  const integrations = getComputedIntegrations();
  const target = integrations.find((item) => item.id === id);

  if (!target) {
    return res.status(404).json({ error: 'Integration provider not recognized' });
  }

  const willConnect = target.status !== 'connected';
  const nowStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  manualOverrides[id] = {
    status: willConnect ? 'connected' : 'not_connected',
    lastSyncedAt: willConnect ? `Just now (${nowStr})` : 'Never',
    syncNote: willConnect ? `Active Telemetry Stream Connected (${nowStr})` : 'Disconnected by administrator',
  };

  const updatedIntegrations = getComputedIntegrations();
  const updated = updatedIntegrations.find((item) => item.id === id);

  res.json({
    success: true,
    integration: updated,
    message: `${target.name} is now ${willConnect ? 'Connected' : 'Disconnected'}.`,
  });
});
