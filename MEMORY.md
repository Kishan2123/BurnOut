# Project Memory: Burnout Early Warning System

## 1. Project Purpose
The **Burnout Early Warning System** is an enterprise privacy-preserving workforce analytics and anomaly detection platform. It continuously evaluates aggregate work-pattern variance (after-hours communications, sprint deadline concentration, meeting loads, and workload deviations) to generate early psychosocial risk indicators before acute fatigue occurs. It strictly preserves employee privacy via differential privacy boundaries and zero inspection of message contents, bodies, or attachments.

---

## 2. Current Architecture
```
PERSONAL GMAIL
    ↓ (Sends real email)
DEMO EMPLOYEE GMAIL (e.g. teamleader@gmail.com)
    ↓ (Gmail API polling every 30 seconds - headers only)
GMAIL API (Read-Only Scope: https://www.googleapis.com/auth/gmail.readonly)
    ↓ (Metadata only: messageId, threadId, From, To, Subject, Date, isAfterHours)
EXPRESS + TYPESCRIPT BACKEND (Port 5000)
    ↓
SUPABASE POSTGRESQL (Tables: email_metadata, jira_issues, teams, employees, weekly_features, anomaly_results, risk_results, alerts)
    ↓
EMPLOYEE MAPPING (Monitored Gmail identity -> Supabase Employee record -> Jira Cloud account ID)
    ↓
JIRA CLOUD API (Task throughput, sprint backlog, overdue items, cycle times, deadline concentration)
    ↓
REAL WORKLOAD DATA
    ↓
FEATURE ENGINEERING (6-dimensional numerical vector: workload deviation, after-hours ratio, meeting hours, deadline ratio, velocity delta, neutral sentiment indicator)
    ↓
ISOLATION FOREST (Unsupervised ensemble of 60 iTrees, subSampleSize 64, path length scoring)
    ↓
RISK / ANOMALY ANALYSIS (Wording: "Unusual work-pattern indicator", "Elevated workload-risk indicator")
    ↓
ALERTS (Auto-generated in Supabase when anomaly score > 0.65 and sustained after-hours activity detected)
    ↓
REACT DASHBOARD (Live badge: "Data source: Supabase + Gmail + Jira" with realtime streaming)
```

---

## 3. Technology Stack
- **Frontend**: React 18, Vite, TypeScript, Tailwind CSS, Lucide React, Recharts.
- **Backend**: Node.js, Express, TypeScript, `googleapis` (official Google SDK), Supabase JS client (`@supabase/supabase-js`), tsx.
- **Database**: Supabase PostgreSQL with Row Level Security (RLS) and Realtime replication publications.

---

## 4. Component Implementation & Verification Status

### Phase 1: Gmail OAuth
- **Status**: IMPLEMENTED & VERIFIED
- **Files**:
  - `server/src/integrations/gmailProvider.ts`
  - `server/src/routes/integrationRoutes.ts`
- **OAuth Scope**: `https://www.googleapis.com/auth/gmail.readonly` (Strict least-privilege: headers only)
- **OAuth Callback Route**: `GET /api/integrations/gmail/callback`
- **Route Mounting**: `server/src/index.ts` mounts `integrationRouter` at `/api/integrations`
- **Backend Port**: `5000`
- **Exact Google Redirect URI**: `http://localhost:5000/api/integrations/gmail/callback`

### Phase 2: Gmail Polling Service
- **Status**: IMPLEMENTED & VERIFIED
- **Files**:
  - `server/src/services/gmailPoller.ts`
- **Poll Interval**: `30000ms` (30 seconds, configurable via `GMAIL_POLL_INTERVAL_MS`)
- **Execution**: Background service booted on `server/src/index.ts` startup (`gmailPoller.start()`).
- **Duplicate Prevention**: Memory cache & unique database constraint on `gmail_message_id`. Verified duplicate filtering in pipeline test.

### Phase 3: Gmail Data Privacy & Minimization
- **Status**: IMPLEMENTED & VERIFIED
- **Metadata Stored**: `gmail_message_id`, `thread_id`, `sender_email`, `recipient_emails`, `subject`, `received_at`, `gmail_label`, `is_after_hours`.
- **Email Body Stored**: NONE (STRICT ZERO-BODY GUARANTEE).
- **Attachments Stored**: NONE.

### Phase 4: Supabase Database Schema
- **Status**: IMPLEMENTED & VERIFIED
- **Migration Files**:
  - `supabase/migrations/001_initial_schema.sql` (baseline 16 tables)
  - `supabase/migrations/002_seed_3_months_data.sql` (3 months historical telemetry)
  - `supabase/migrations/003_gmail_jira_live_pipeline.sql` (email_metadata, jira_issues, integration_accounts, sync_state, employee extensions)
- **Tables**: `roles`, `users`, `teams`, `employees`, `integrations`, `integration_tokens`, `work_activity`, `meetings`, `tasks`, `weekly_features`, `anomaly_results`, `risk_results`, `alerts`, `audit_logs`, `privacy_settings`, `reports`, `email_metadata`, `jira_issues`, `integration_accounts`, `sync_state`.

### Phase 5: Employee Mapping
- **Status**: IMPLEMENTED & VERIFIED
- **Files**:
  - `server/src/routes/employeeRoutes.ts`
  - `server/src/repositories/teamRepository.ts`
- **Mapped Identity**: Monitored Gmail account (`teamleader@gmail.com` or `DEMO_EMPLOYEE_EMAIL`) maps to Core Engineering Lead (`EMP-SB-ENG-001`, `jira_eng_lead`). Manager (`manager@gmail.com`) and HR (`hremail@gmail.com`) are mapped to respective department leaders.

### Phase 6: Jira Cloud Live Integration
- **Status**: IMPLEMENTED & VERIFIED
- **Files**:
  - `server/src/integrations/jiraProvider.ts`
  - `server/src/repositories/jiraRepository.ts`
  - `server/src/routes/workloadRoutes.ts`
- **Sync Method**: REST API v3 search with Basic Auth (`JIRA_EMAIL` + `JIRA_API_TOKEN`).
- **Calculated Metrics**: Tasks assigned, completed, overdue, due-soon, completion rate, deadline concentration ratio, cycle time.
- **Insufficient Data Handling**: Returns explicit `INSUFFICIENT_DATA` when credentials or issue records are missing; never fabricates fake numbers.

### Phase 7: Feature Engineering
- **Status**: IMPLEMENTED & VERIFIED
- **Files**:
  - `server/src/analytics/liveFeatureEngineering.ts`
  - `server/src/analytics/featureEngineering.ts`
- **Features Extracted**:
  1. Workload Change vs Baseline (%)
  2. After-Hours Activity Ratio (%)
  3. Meeting Hours per Week (hrs)
  4. Deadline Concentration Ratio (%)
  5. Communication Velocity Delta (%)
  6. Authorized Sentiment Indicator (0.0 / neutral in live mode)
- **Integrity**: Zero `Math.random()` in live calculations; zero fabricated baselines.

### Phase 8: Isolation Forest Anomaly Detection
- **Status**: IMPLEMENTED & VERIFIED
- **Files**:
  - `server/src/analytics/isolationForest.ts`
  - `server/src/analytics/liveRiskEngine.ts`
- **Model Config**: 60 isolation trees, subsample size 64, height limit $\lceil\log_2(n)\rceil$, average path length adjustment $c(n) = 2(\ln(n-1) + \gamma) - 2(n-1)/n$.
- **Scoring**: $s(x, n) = 2^{-E(h(x)) / c(n)}$. Anomaly threshold: $s > 0.65$.

### Phase 9: Risk Engine & Alerts
- **Status**: IMPLEMENTED & VERIFIED
- **Files**:
  - `server/src/analytics/liveRiskEngine.ts`
  - `server/src/repositories/alertRepository.ts`
- **Wording Standard**: Strict non-clinical terminology: "Unusual work-pattern indicator", "Elevated workload-risk indicator". Medical diagnosis terms are strictly prohibited.
- **Alert Persistence**: Persistent records inserted into Supabase `alerts` table upon elevated anomaly detection.

### Phase 10: Dashboard & Frontend
- **Status**: IMPLEMENTED & VERIFIED
- **Files**:
  - `client/src/pages/DashboardPage.tsx`
  - `client/src/pages/IntegrationsPage.tsx`
  - `client/src/pages/SettingsPage.tsx`
  - `client/src/services/api.ts`
- **Live Data Display**: Dynamic badge displaying `Data source: Supabase + Gmail + Jira (Live Mode)`.
- **Integrations Page**: Connect button redirects to verified Gmail OAuth handshake URL; real-time manual sync triggers for Gmail and Jira.

### Phase 11: Testing & Build Verification
- **Status**: VERIFIED
- **Server Build**: `npm --prefix server run build` (`tsc`) passed with 0 errors.
- **Client Build**: `npm --prefix client run build` (`tsc -b && vite build`) passed with 0 errors.
- **Live Pipeline Test**: Verified in `testLivePipeline.ts` (Email parsing, duplicate rejection, Jira metric extraction, feature vector computation, Isolation Forest scoring, anomaly alert trigger).
- **Live Server Test**: Tested running dev server on `http://localhost:5000`:
  - `GET /api/health` -> HTTP 200 `healthy`, `mode: live`, `database: connected`
  - `GET /api/integrations/status` -> HTTP 200 with live pipeline diagnostics
  - `GET /api/integrations/gmail/callback` -> HTTP 400 (properly handled when missing code)

---

## 5. Environment Variables Documentation
Updated in `.env.example` and `server/.env.example`:
- `PORT=5000`
- `CLIENT_URL=http://localhost:3000`
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `GOOGLE_CLIENT_ID`
- `GOOGLE_CLIENT_SECRET`
- `GOOGLE_REDIRECT_URI=http://localhost:5000/api/integrations/gmail/callback`
- `GMAIL_POLL_INTERVAL_MS=30000`
- `DEMO_EMPLOYEE_EMAIL=teamleader@gmail.com`
- `JIRA_BASE_URL`
- `JIRA_EMAIL`
- `JIRA_API_TOKEN`
- `JIRA_PROJECT_KEY`
- `JWT_SECRET`

---

## 6. Known Limitations
- When Google OAuth or Jira Cloud environment variables are not populated, the live pipeline explicitly reports `NOT_CONFIGURED` / `INSUFFICIENT_DATA` rather than fabricating fake signals.
- DistilBERT / raw NLP is disabled for email telemetry to maintain zero-inspection privacy; sentiment features in live mode are marked as neutral / unavailable.
