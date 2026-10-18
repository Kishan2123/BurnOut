-- =============================================================================
-- Migration 001: Initial Schema for Burnout Early Warning System
-- Database: Supabase PostgreSQL
-- Philosophy: Collect -> Minimize -> Analyze -> Aggregate -> Explain -> Alert
-- =============================================================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- -----------------------------------------------------------------------------
-- 1. ROLES & USERS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS roles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(50) UNIQUE NOT NULL,
    description TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Seed baseline roles
INSERT INTO roles (code, description) VALUES
    ('TEAM_LEADER', 'Access to direct team aggregate metrics without individual identifying signals'),
    ('MANAGER', 'Access to cross-team departmental analytics, trends, and risk summaries'),
    ('HR', 'Access to enterprise psychosocial health posture, compliance audits, and privacy settings'),
    ('ADMIN', 'Full system administration and infrastructure configuration')
ON CONFLICT (code) DO NOTHING;

CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) UNIQUE NOT NULL,
    full_name VARCHAR(255) NOT NULL,
    role VARCHAR(50) NOT NULL DEFAULT 'TEAM_LEADER' REFERENCES roles(code),
    department VARCHAR(100),
    team_id TEXT,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);

-- -----------------------------------------------------------------------------
-- 2. TEAMS & EMPLOYEES
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS teams (
    id TEXT PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    department VARCHAR(100) NOT NULL,
    lead_name VARCHAR(255),
    member_count INTEGER DEFAULT 0,
    open_tasks INTEGER DEFAULT 0,
    completed_tasks INTEGER DEFAULT 0,
    active_workload_percent NUMERIC(5,2) DEFAULT 0,
    after_hours_percent NUMERIC(5,2) DEFAULT 0,
    weekly_meeting_hours NUMERIC(5,2) DEFAULT 0,
    sentiment_score NUMERIC(5,2) DEFAULT 0,
    risk_level VARCHAR(20) DEFAULT 'LOW' CHECK (risk_level IN ('LOW', 'MODERATE', 'HIGH')),
    composite_risk_score NUMERIC(5,2) DEFAULT 0,
    anomaly_score NUMERIC(4,3) DEFAULT 0,
    active_alerts_count INTEGER DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_teams_department ON teams(department);
CREATE INDEX IF NOT EXISTS idx_teams_risk_level ON teams(risk_level);

CREATE TABLE IF NOT EXISTS employees (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_code VARCHAR(100) UNIQUE NOT NULL,
    team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    department VARCHAR(100) NOT NULL,
    pseudonym_id VARCHAR(100) NOT NULL,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_employees_team_id ON employees(team_id);
CREATE INDEX IF NOT EXISTS idx_employees_pseudonym ON employees(pseudonym_id);

-- -----------------------------------------------------------------------------
-- 3. INTEGRATIONS & TOKENS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS integrations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider VARCHAR(50) NOT NULL UNIQUE, -- 'MICROSOFT_GRAPH', 'JIRA', 'SLACK'
    name VARCHAR(100) NOT NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'NOT_CONFIGURED', -- 'ACTIVE', 'NOT_CONFIGURED', 'SYNCING', 'ERROR'
    config JSONB DEFAULT '{}'::jsonb,
    last_sync_at TIMESTAMPTZ,
    last_error TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS integration_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    integration_id UUID NOT NULL REFERENCES integrations(id) ON DELETE CASCADE,
    access_token_enc TEXT,
    refresh_token_enc TEXT,
    token_type VARCHAR(50) DEFAULT 'Bearer',
    expires_at TIMESTAMPTZ,
    scope TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 4. WORK ACTIVITY & TELEMETRY
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS work_activity (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID REFERENCES employees(id) ON DELETE CASCADE,
    team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    week VARCHAR(50) NOT NULL,
    date DATE NOT NULL,
    work_hours NUMERIC(6,2) NOT NULL DEFAULT 40.0,
    after_hours_activity NUMERIC(5,2) NOT NULL DEFAULT 0.0,
    focus_time_hours NUMERIC(5,2) DEFAULT 0.0,
    communication_count INTEGER DEFAULT 0,
    deadline_pressure NUMERIC(5,2) DEFAULT 0.0,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_work_activity_team_week ON work_activity(team_id, week);
CREATE INDEX IF NOT EXISTS idx_work_activity_date ON work_activity(date);

CREATE TABLE IF NOT EXISTS meetings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID REFERENCES employees(id) ON DELETE CASCADE,
    team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    week VARCHAR(50) NOT NULL,
    meeting_count INTEGER NOT NULL DEFAULT 0,
    meeting_duration_hours NUMERIC(6,2) NOT NULL DEFAULT 0.0,
    avg_meeting_duration_minutes NUMERIC(5,2) DEFAULT 0.0,
    after_hours_meeting_count INTEGER DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_meetings_team_week ON meetings(team_id, week);

CREATE TABLE IF NOT EXISTS tasks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID REFERENCES employees(id) ON DELETE CASCADE,
    team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    week VARCHAR(50) NOT NULL,
    tasks_assigned INTEGER NOT NULL DEFAULT 0,
    tasks_completed INTEGER NOT NULL DEFAULT 0,
    open_tasks INTEGER NOT NULL DEFAULT 0,
    cycle_time_days NUMERIC(5,2) DEFAULT 0.0,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tasks_team_week ON tasks(team_id, week);

-- -----------------------------------------------------------------------------
-- 5. WEEKLY FEATURES & ANALYTICS PIPELINE
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS weekly_features (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id UUID REFERENCES employees(id) ON DELETE CASCADE,
    team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    week VARCHAR(50) NOT NULL,
    work_hours NUMERIC(6,2) NOT NULL,
    after_hours_activity NUMERIC(5,2) NOT NULL,
    meeting_count INTEGER NOT NULL,
    meeting_duration_hours NUMERIC(6,2) NOT NULL,
    tasks_assigned INTEGER NOT NULL,
    tasks_completed INTEGER NOT NULL,
    communication_count INTEGER NOT NULL,
    deadline_pressure NUMERIC(5,2) NOT NULL,
    sentiment_negative NUMERIC(5,2) DEFAULT 0.0, -- Demo/simulated metric
    feature_vector NUMERIC[] NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    CONSTRAINT uq_weekly_features UNIQUE (employee_id, week)
);

CREATE INDEX IF NOT EXISTS idx_weekly_features_team_week ON weekly_features(team_id, week);

-- -----------------------------------------------------------------------------
-- 6. ANOMALY & RISK RESULTS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS anomaly_results (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    employee_id UUID REFERENCES employees(id) ON DELETE SET NULL,
    period_week VARCHAR(50) NOT NULL,
    anomaly_score NUMERIC(5,4) NOT NULL,
    is_anomaly BOOLEAN NOT NULL DEFAULT FALSE,
    anomaly_status VARCHAR(50) NOT NULL,
    contributing_factors JSONB NOT NULL DEFAULT '[]'::jsonb,
    why_flagged TEXT[] DEFAULT ARRAY[]::TEXT[],
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_anomaly_results_team_period ON anomaly_results(team_id, period_week);

CREATE TABLE IF NOT EXISTS risk_results (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    employee_id UUID REFERENCES employees(id) ON DELETE SET NULL,
    period_week VARCHAR(50) NOT NULL,
    composite_score NUMERIC(5,2) NOT NULL,
    risk_level VARCHAR(20) NOT NULL CHECK (risk_level IN ('LOW', 'MODERATE', 'HIGH')),
    persistence_weeks INTEGER NOT NULL DEFAULT 1,
    jdr_demands_score NUMERIC(5,2) NOT NULL DEFAULT 0.0,
    jdr_resources_score NUMERIC(5,2) NOT NULL DEFAULT 0.0,
    recovery_buffer_percent NUMERIC(5,2) DEFAULT 0.0,
    data_sufficiency VARCHAR(50) NOT NULL DEFAULT 'SUFFICIENT_DATA', -- 'SUFFICIENT_DATA', 'INSUFFICIENT_DATA'
    recommended_action TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_risk_results_team_period ON risk_results(team_id, period_week);
CREATE INDEX IF NOT EXISTS idx_risk_results_risk_level ON risk_results(risk_level);

-- -----------------------------------------------------------------------------
-- 7. ALERTS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS alerts (
    id VARCHAR(100) PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    employee_id UUID REFERENCES employees(id) ON DELETE SET NULL,
    risk_result_id UUID REFERENCES risk_results(id) ON DELETE SET NULL,
    indicator VARCHAR(100) NOT NULL,
    severity VARCHAR(20) NOT NULL CHECK (severity IN ('LOW', 'MODERATE', 'HIGH')),
    status VARCHAR(30) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'in_review', 'resolved', 'dismissed')),
    explanation TEXT NOT NULL,
    baseline_comparison TEXT,
    recommended_action TEXT,
    sustained_weeks INTEGER DEFAULT 1,
    contributing_factors TEXT[] DEFAULT ARRAY[]::TEXT[],
    date DATE NOT NULL DEFAULT CURRENT_DATE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_alerts_team_status ON alerts(team_id, status);
CREATE INDEX IF NOT EXISTS idx_alerts_severity ON alerts(severity);

-- -----------------------------------------------------------------------------
-- 8. AUDIT LOGS, PRIVACY SETTINGS & REPORTS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    user_email VARCHAR(255) NOT NULL,
    user_role VARCHAR(50) NOT NULL,
    action VARCHAR(100) NOT NULL,
    resource VARCHAR(255) NOT NULL,
    details TEXT,
    ip_address VARCHAR(50),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_timestamp ON audit_logs(created_at DESC);

CREATE TABLE IF NOT EXISTS privacy_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    retention_days INTEGER NOT NULL DEFAULT 90,
    differential_privacy_epsilon NUMERIC(4,2) NOT NULL DEFAULT 0.50,
    min_cohort_k_anonymity INTEGER NOT NULL DEFAULT 5,
    anonymize_cohort_identifiers BOOLEAN NOT NULL DEFAULT TRUE,
    consent_categories JSONB NOT NULL DEFAULT '{"taskMetadata": true, "workHourMetadata": true, "meetingMetadata": true, "communicationMetadata": true, "authorizedSentimentSignals": true}'::jsonb,
    last_audited_date DATE DEFAULT CURRENT_DATE,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Seed default privacy setting
INSERT INTO privacy_settings (id, retention_days, differential_privacy_epsilon, min_cohort_k_anonymity, anonymize_cohort_identifiers)
VALUES ('00000000-0000-0000-0000-000000000001'::uuid, 90, 0.50, 5, true)
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS reports (
    id VARCHAR(100) PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    period VARCHAR(100) NOT NULL,
    department VARCHAR(100) NOT NULL,
    team_id TEXT REFERENCES teams(id) ON DELETE SET NULL,
    type VARCHAR(50) NOT NULL DEFAULT 'cohort_health',
    status VARCHAR(50) NOT NULL DEFAULT 'ready',
    metrics JSONB NOT NULL DEFAULT '{}'::jsonb,
    generated_by_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 9. ROW LEVEL SECURITY (RLS) POLICIES
-- -----------------------------------------------------------------------------
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE employees ENABLE ROW LEVEL SECURITY;
ALTER TABLE integrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE integration_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE work_activity ENABLE ROW LEVEL SECURITY;
ALTER TABLE meetings ENABLE ROW LEVEL SECURITY;
ALTER TABLE tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE weekly_features ENABLE ROW LEVEL SECURITY;
ALTER TABLE anomaly_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE risk_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE privacy_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE reports ENABLE ROW LEVEL SECURITY;

-- Service Role has unrestricted bypass for backend server operations
-- (Supabase service_role automatically bypasses RLS, but explicit backend grants ensure isolation)

-- Read-only policies for authenticated frontend users
CREATE POLICY "Allow authenticated read on teams" ON teams
    FOR SELECT TO authenticated USING (true);

CREATE POLICY "Allow authenticated read on alerts" ON alerts
    FOR SELECT TO authenticated USING (true);

CREATE POLICY "Allow authenticated update on alerts" ON alerts
    FOR UPDATE TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "Allow authenticated read on risk_results" ON risk_results
    FOR SELECT TO authenticated USING (true);

CREATE POLICY "Allow authenticated read on anomaly_results" ON anomaly_results
    FOR SELECT TO authenticated USING (true);

CREATE POLICY "Allow authenticated read on privacy_settings" ON privacy_settings
    FOR SELECT TO authenticated USING (true);

CREATE POLICY "Allow authenticated read on reports" ON reports
    FOR SELECT TO authenticated USING (true);

-- Deny raw employee telemetry directly to frontend (must go through aggregated backend APIs)
CREATE POLICY "Deny direct anon employee access" ON employees
    FOR SELECT TO anon USING (false);

CREATE POLICY "Deny direct anon work activity access" ON work_activity
    FOR SELECT TO anon USING (false);

-- -----------------------------------------------------------------------------
-- 10. SUPABASE REALTIME REPLICATION CONFIGURATION
-- -----------------------------------------------------------------------------
-- Enable realtime publication for dynamic alert and anomaly updates
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables 
        WHERE pubname = 'supabase_realtime' AND tablename = 'alerts'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE alerts;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables 
        WHERE pubname = 'supabase_realtime' AND tablename = 'risk_results'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE risk_results;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables 
        WHERE pubname = 'supabase_realtime' AND tablename = 'anomaly_results'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE anomaly_results;
    END IF;
EXCEPTION
    WHEN OTHERS THEN
        -- If supabase_realtime publication is managed externally by Supabase Dashboard
        RAISE NOTICE 'Realtime publication configuration noted: %', SQLERRM;
END $$;
