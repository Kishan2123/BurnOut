import cors from 'cors';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import { alertRouter } from './routes/alertRoutes.js';
import { authRouter } from './routes/authRoutes.js';
import { communicationRouter } from './routes/communicationRoutes.js';
import { dashboardRouter } from './routes/dashboardRoutes.js';
import { integrationRouter } from './routes/integrationRoutes.js';
import { privacyRouter } from './routes/privacyRoutes.js';
import { reportRouter } from './routes/reportRoutes.js';
import { riskAnalysisRouter } from './routes/riskAnalysisRoutes.js';
import { settingsRouter } from './routes/settingsRoutes.js';
import { teamRouter } from './routes/teamRoutes.js';
import { workloadRouter } from './routes/workloadRoutes.js';
import { employeeRouter } from './routes/employeeRoutes.js';
import { messageRouter } from './routes/messageRoutes.js';
import { envConfig, testDatabaseConnection, isSupabaseConfigured, hasServiceRolePrivileges, getSupabaseKeyRole } from './config/supabase.js';
import { gmailPoller } from './services/gmailPoller.js';
import { jiraProvider } from './integrations/jiraProvider.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = envConfig.port;

const allowedOrigins = [
  envConfig.clientUrl,
  'http://localhost:3000',
  'http://127.0.0.1:3000',
];

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (e.g. mobile apps, curl, or same-origin)
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(null, true); // Fallback for local development
    },
    credentials: true,
  })
);
app.use(express.json());

// API health check
app.get('/api/health', async (req, res) => {
  let dbStatus: { connected: boolean; error?: string } = { connected: false };

  if (isSupabaseConfigured()) {
    dbStatus = await testDatabaseConnection();
  }

  const databaseState = dbStatus.connected
    ? 'connected'
    : isSupabaseConfigured()
    ? 'disconnected'
    : 'not_configured';

  res.json({
    status: 'healthy',
    backend: 'healthy',
    mode: envConfig.isDemoMode ? 'demo' : 'live',
    database: databaseState,
    databaseError: dbStatus.error,
    supabaseConfigured: isSupabaseConfigured(),
    timestamp: new Date().toISOString(),
    service: 'Burnout Early Warning System - Workforce Analytics Engine',
    philosophy: 'Collect -> Minimize -> Analyze -> Aggregate -> Explain -> Alert',
  });
});

// Mount modular REST APIs
app.use('/api/auth', authRouter);
app.use('/api/dashboard', dashboardRouter);
app.use('/api/teams', teamRouter);
app.use('/api/workload', workloadRouter);
app.use('/api/communication', communicationRouter);
app.use('/api/risk-analysis', riskAnalysisRouter);
app.use('/api/alerts', alertRouter);
app.use('/api/reports', reportRouter);
app.use('/api/integrations', integrationRouter);
app.use('/api/privacy', privacyRouter);
app.use('/api/settings', settingsRouter);
app.use('/api/employees', employeeRouter);
app.use('/api/messages', messageRouter);

// Serve built frontend assets if present
const clientDistPath = path.resolve(__dirname, '../../client/dist');
if (fs.existsSync(clientDistPath)) {
  app.use(express.static(clientDistPath));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) {
      return next();
    }
    res.sendFile(path.join(clientDistPath, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`[API Server] Running on http://localhost:${PORT}`);
  console.log(`[System Mode] ${envConfig.isDemoMode ? 'DEMO MODE (Synthetic)' : 'LIVE MODE (Supabase PostgreSQL)'}`);
  if (!envConfig.isDemoMode && isSupabaseConfigured() && !hasServiceRolePrivileges()) {
    console.warn(`[Supabase] Notice: Server Supabase key role is "${getSupabaseKeyRole()}". Set server/.env SUPABASE_SERVICE_ROLE_KEY to the project's service_role key for RLS-protected backend writes (internal_messages).`);
  }
  console.log(`[Architecture] Privacy-First Workforce Analytics Engine online.`);
  gmailPoller.start();
  if (!envConfig.isDemoMode && jiraProvider.isConfigured()) {
    jiraProvider.initializeOnStartup().catch((err) => {
      console.warn('[JiraProvider] Startup init error:', err.message);
    });
  }
});
