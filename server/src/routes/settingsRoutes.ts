import { Router } from 'express';
import { getRuntimeMode, setRuntimeMode, isSupabaseConfigured, testDatabaseConnection } from '../config/supabase.js';

export const settingsRouter = Router();

let userSettings = {
  notificationChannels: {
    emailDigestWeekly: true,
    inAppAlerts: true,
    slackWebhook: false,
  },
  alertThresholds: {
    workloadDeviationPercent: 20, // default 20%
    afterHoursThresholdPercent: 25, // default 25%
    meetingHoursWeeklyMax: 20, // default 20 hrs
    sustainedWeeksRequired: 3, // default 3 weeks (never trigger on single event)
  },
  anonymizationLevel: 'High (Cohort K=5)',
  theme: 'light',
};

// Mode inspection endpoint
settingsRouter.get('/mode', async (req, res) => {
  const modeInfo = getRuntimeMode();
  let dbStatus = { connected: false };
  if (isSupabaseConfigured()) {
    dbStatus = await testDatabaseConnection();
  }

  res.json({
    ...modeInfo,
    supabaseConfigured: isSupabaseConfigured(),
    databaseConnected: dbStatus.connected,
  });
});

// Mode toggle endpoint (DEMO_MODE=true <---> DEMO_MODE=false)
settingsRouter.post('/mode', async (req, res) => {
  const { isDemoMode, mode } = req.body;
  const targetMode = typeof isDemoMode === 'boolean' ? isDemoMode : mode?.toUpperCase() !== 'LIVE';

  const updatedMode = setRuntimeMode(targetMode);
  let dbTest = { connected: false };

  if (!targetMode && isSupabaseConfigured()) {
    dbTest = await testDatabaseConnection();
  }

  res.json({
    success: true,
    ...updatedMode,
    databaseConnected: dbTest.connected,
    message: targetMode
      ? 'Switched to DEMO MODE: Using synthetic workplace activity dataset (workplaceData.csv).'
      : 'Switched to LIVE MODE: Directly querying Supabase PostgreSQL database.',
  });
});

settingsRouter.get('/', (req, res) => {
  const modeInfo = getRuntimeMode();
  res.json({
    settings: {
      ...userSettings,
      isDemoMode: modeInfo.isDemoMode,
      systemMode: modeInfo.modeText,
    },
  });
});

settingsRouter.patch('/', (req, res) => {
  const updates = req.body;
  if (typeof updates.isDemoMode === 'boolean') {
    setRuntimeMode(updates.isDemoMode);
  }

  userSettings = {
    ...userSettings,
    ...updates,
    alertThresholds: {
      ...userSettings.alertThresholds,
      ...(updates.alertThresholds || {}),
    },
    notificationChannels: {
      ...userSettings.notificationChannels,
      ...(updates.notificationChannels || {}),
    },
  };

  const modeInfo = getRuntimeMode();
  res.json({
    success: true,
    settings: {
      ...userSettings,
      isDemoMode: modeInfo.isDemoMode,
      systemMode: modeInfo.modeText,
    },
  });
});
