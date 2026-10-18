# Burnout Early Warning System — Workforce Analytics & Early Warning Platform

A privacy-first, enterprise workforce analytics and early-warning web application designed to detect early work-pattern risk indicators associated with occupational strain and burnout.

> **Core Ethical & Technical Philosophy:**  
> **Collect → Minimize → Analyze → Aggregate → Explain → Alert**  
> 
> *The system evaluates collective work-pattern risk indicators against historical baselines; it is strictly NOT an employee surveillance platform and does NOT diagnose medical conditions.*

---

## 1. Academic & Theoretical Foundation

1. **Job Demands–Resources (JD-R) Model** (*Demerouti, Bakker, et al.*)  
   - Models chronic occupational strain when sustained demands (workload surges, after-hours communication velocity, excessive meeting density) overwhelm operational resources (recovery buffers, autonomy, focus blocks).
2. **WHO ICD-11 Work-Related Burnout Concept**  
   - Burnout is conceptualized strictly as an occupational phenomenon resulting from chronic workplace stress that has not been successfully managed; it is **not** classified as a medical disease.
3. **ILO Psychosocial Workplace Risks**  
   - Evaluates systemic workplace organization, work schedules, deadline clustering, and organizational support.
4. **Isolation Forest for Anomaly Detection** (*Liu, Ting & Zhou*)  
   - Employs an unsupervised ensemble of isolation trees ($iTrees$) to detect multidimensional divergence in work patterns without pre-labeled burnout data.
5. **Differential Privacy ($\epsilon$-DP) & $k$-Anonymity** (*Dwork / Sweeney*)  
   - Injects calibrated Laplace noise ($\epsilon = 0.5$) and enforces $k \ge 5$ minimum cohort sizes to mathematically guarantee individual privacy protection.

---

## 2. Modes of Operation

The platform features a dual-mode architecture:

### A. DEMO MODE (`DEMO_MODE=true`)
- Uses the verified synthetic prototype dataset (`server/src/data/workplaceData.csv`).
- Evaluates 49 workplace records across multiple engineering and product teams over a 6-week baseline.
- Runs Isolation Forest anomaly detection, weekly trend aggregation, and mock alert triggers locally.
- Does not require database or external cloud connections.

### B. LIVE MODE (`DEMO_MODE=false`)
- Connects directly to **Supabase PostgreSQL** via the service role client and repository layer.
- **Strict Rule:** Live mode never silently falls back to synthetic data. If the database connection is absent or fails, an explicit error is returned.
- Computes workload, after-hours activity, meeting load, and task metrics dynamically from database tables.
- Persists risk evaluation results (`risk_results`, `anomaly_results`) and streams alerts in real-time through **Supabase Realtime**.

---

## 3. Environment Variables Reference

Copy `.env.example` to `.env` in the project root:

```bash
cp .env.example .env
```

| Variable Name | Required In | Description |
|---|---|---|
| `NODE_ENV` | All | Application environment (`development` / `production`). |
| `DEMO_MODE` | All | `true` for synthetic demo data; `false` for live Supabase database. |
| `PORT` | Server | Backend Express server port (default: `5000`). |
| `CLIENT_URL` | Server | Frontend client URL for CORS origin control (default: `http://localhost:3000`). |
| `SUPABASE_URL` | Live Mode | Supabase project URL (`https://<project-ref>.supabase.co`). |
| `SUPABASE_ANON_KEY` | Live Mode | Supabase public anonymous API key. |
| `SUPABASE_SERVICE_ROLE_KEY` | Live Mode (Server Only) | Supabase service-role secret key. **Never expose to frontend.** |
| `VITE_SUPABASE_URL` | Live Mode (Client) | Supabase project URL exposed to Vite for browser realtime events. |
| `VITE_SUPABASE_ANON_KEY` | Live Mode (Client) | Supabase public anon key exposed to Vite for browser subscriptions. |
| `MICROSOFT_CLIENT_ID` | Microsoft Graph | Azure AD application client ID for calendar/Teams metadata. |
| `MICROSOFT_CLIENT_SECRET` | Microsoft Graph | Azure AD application client secret. |
| `MICROSOFT_TENANT_ID` | Microsoft Graph | Azure AD tenant ID (`common` or specific directory ID). |
| `MICROSOFT_REDIRECT_URI` | Microsoft Graph | OAuth callback URL (`http://localhost:5000/api/integrations/microsoft/callback`). |
| `JIRA_BASE_URL` | Jira Cloud | Jira organization instance URL (`https://<org>.atlassian.net`). |
| `JIRA_CLIENT_ID` | Jira Cloud | Atlassian OAuth app client ID. |
| `JIRA_CLIENT_SECRET` | Jira Cloud | Atlassian OAuth app client secret. |
| `JIRA_REDIRECT_URI` | Jira Cloud | Jira OAuth callback URL (`http://localhost:5000/api/integrations/jira/callback`). |
| `JWT_SECRET` | Live Mode | Secret key for signing and verifying authorization tokens (min 32 chars). |
| `EMAIL_PROVIDER` | Optional | Email alert notification service (`mailpit` or `smtp`). |

---

## 4. Setup & Installation Guide

### Step 1: Install Dependencies
Run the installation command from the repository root:
```bash
# Install both backend and frontend packages
npm run install:all

# Or individually:
cd server && npm install
cd ../client && npm install
```

### Step 2: Configure Environment
```bash
# Copy example configuration
cp .env.example .env
```
Edit `.env` to set `DEMO_MODE=true` for local evaluation, or `DEMO_MODE=false` with your Supabase credentials for live database mode.

### Step 3: Run Supabase Migrations (Live Mode)
Apply the migration schemas in order to your Supabase PostgreSQL instance:
1. Navigate to the **SQL Editor** in your Supabase Dashboard.
2. Execute [`supabase/migrations/001_initial_schema.sql`](supabase/migrations/001_initial_schema.sql) (creates tables, RLS policies, indexes, and Realtime publications).
3. Execute [`supabase/migrations/002_seed_3_months_data.sql`](supabase/migrations/002_seed_3_months_data.sql) (populates 120 employees, 10 teams, 14 weeks of baseline metrics, and roles).
4. Execute [`supabase/migrations/003_gmail_jira_live_pipeline.sql`](supabase/migrations/003_gmail_jira_live_pipeline.sql) (adds Gmail & Jira live event telemetry columns and policies).

### Step 4: Verify Supabase Realtime
In the Supabase Dashboard:
- Go to **Database** → **Replication**.
- Verify that `supabase_realtime` is enabled for:
  - `alerts`
  - `risk_results`
  - `anomaly_results`
  - `reports`
  - `email_metadata`

---

## 5. Running the Application

### Development Mode (Concurrent Server & Client)
```bash
# Terminal 1: Backend Express Server (Port 5000)
npm run dev:server

# Terminal 2: Frontend Vite React Client (Port 3000)
npm run dev:client
```
Open **[http://localhost:3000](http://localhost:3000)** in your browser.

The Vite dev server automatically proxies `/api` calls to `http://localhost:5000`.

### Production Build & Verification
```bash
# Compile TypeScript and bundle frontend
npm run build

# Start the production server
npm run dev:server
```

---

## 6. API Endpoints

- `GET /api/health` — Reports system health, execution mode (`demo`/`live`), and database connection state.
- `GET /api/dashboard` — Aggregated KPIs, workload/after-hours/meeting trends, and recent alerts.
- `GET /api/risk-analysis` — Isolation Forest anomaly scores, feature attributions, and J-DR balance.
- `GET /api/teams` — Team rosters, member counts, and baseline workload metrics.
- `GET /api/alerts` — Severity-filtered alerts list (backed by Supabase in live mode).
- `PATCH /api/alerts/:id` — Update alert acknowledgment status (`active`, `in_review`, `resolved`).
- `POST /api/alerts` — Create a new persistent alert.
- `GET /api/reports` — Department and live email telemetry reports.
- `GET /api/integrations` — Real-time connection status for Gmail, Jira, and Slack.
- `GET /api/integrations/gmail/auth-url` — Generates Google OAuth consent URL for Gmail telemetry.
- `GET /api/integrations/gmail/callback` — Handles OAuth callback and securely exchanges auth code for refresh tokens.
- `GET /api/integrations/jira/status` — Checks live Atlassian Jira Cloud connectivity and sprint issue counts.
- `POST /api/auth/login` — Issues signed JWT tokens for verified roles.
- `GET /api/auth/me` — Returns the current authenticated session.

---

## 7. Role-Based Access Control (RBAC)

| Role | Scope | Key Capabilities |
|---|---|---|
| **TEAM_LEADER** | Single Team Aggregation | Team workload, sprint backlog, meeting density, and non-identifying anomaly signals. |
| **MANAGER** | Cross-Team / Department | Multi-team velocity, cross-department risk comparisons, and workload rebalancing. |
| **HR** | Organization-Wide | Enterprise psychosocial health posture, compliance reports, and Differential Privacy configuration. |
| **ADMIN** | System-Wide | System administration, integration settings, audit logs, and infrastructure telemetry. |

---

## 8. Anti-Surveillance & Privacy Safeguards
- **NO Private Content Inspection**: Email bodies, personal messages, and chat chatter are never scraped or stored.
- **Aggregated Cohorts**: Signals are evaluated across teams ($k \ge 5$) with Differential Privacy Laplace noise.
- **Non-Diagnostic**: The system outputs mathematical variance indicators, never clinical diagnoses.
