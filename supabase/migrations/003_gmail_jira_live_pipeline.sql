-- =============================================================================
-- Migration 003: Gmail + Jira Live Pipeline & Employee Mapping
-- Database: Supabase PostgreSQL
-- Philosophy: Collect Metadata -> Minimize -> Analyze -> Aggregate -> Explain -> Alert
-- =============================================================================

-- 1. Extend Employees Table for Identity & Jira Mapping
ALTER TABLE IF EXISTS employees ADD COLUMN IF NOT EXISTS name VARCHAR(255);
ALTER TABLE IF EXISTS employees ADD COLUMN IF NOT EXISTS email VARCHAR(255);
ALTER TABLE IF EXISTS employees ADD COLUMN IF NOT EXISTS jira_account_id VARCHAR(100);

CREATE INDEX IF NOT EXISTS idx_employees_email ON employees(email);
CREATE INDEX IF NOT EXISTS idx_employees_jira_account ON employees(jira_account_id);

-- 2. Email Metadata Table (STRICT PRIVACY: NO BODY, NO ATTACHMENTS)
CREATE TABLE IF NOT EXISTS email_metadata (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    gmail_message_id VARCHAR(255) UNIQUE NOT NULL,
    thread_id VARCHAR(255),
    employee_id UUID REFERENCES employees(id) ON DELETE SET NULL,
    sender_email VARCHAR(255) NOT NULL,
    recipient_emails TEXT[] DEFAULT ARRAY[]::TEXT[],
    subject TEXT,
    received_at TIMESTAMPTZ NOT NULL,
    gmail_label TEXT[] DEFAULT ARRAY[]::TEXT[],
    is_after_hours BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_email_metadata_gmail_id ON email_metadata(gmail_message_id);
CREATE INDEX IF NOT EXISTS idx_email_metadata_received_at ON email_metadata(received_at);
CREATE INDEX IF NOT EXISTS idx_email_metadata_employee_id ON email_metadata(employee_id);
CREATE INDEX IF NOT EXISTS idx_email_metadata_sender ON email_metadata(sender_email);

-- 3. Jira Issues Table (Workload, Velocity, Deadline Signals)
CREATE TABLE IF NOT EXISTS jira_issues (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    jira_issue_id VARCHAR(100) UNIQUE NOT NULL,
    issue_key VARCHAR(50) NOT NULL,
    summary TEXT,
    status VARCHAR(50) NOT NULL,
    status_category VARCHAR(50),
    priority VARCHAR(50),
    assignee_account_id VARCHAR(100),
    employee_id UUID REFERENCES employees(id) ON DELETE SET NULL,
    created_date TIMESTAMPTZ,
    updated_date TIMESTAMPTZ,
    due_date TIMESTAMPTZ,
    resolution_date TIMESTAMPTZ,
    is_overdue BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_jira_issues_key ON jira_issues(issue_key);
CREATE INDEX IF NOT EXISTS idx_jira_issues_employee_id ON jira_issues(employee_id);
CREATE INDEX IF NOT EXISTS idx_jira_issues_assignee ON jira_issues(assignee_account_id);
CREATE INDEX IF NOT EXISTS idx_jira_issues_status ON jira_issues(status);

-- 4. Integration Accounts (OAuth Credentials & Handshake State)
CREATE TABLE IF NOT EXISTS integration_accounts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider VARCHAR(50) NOT NULL, -- 'GMAIL', 'JIRA'
    account_email VARCHAR(255),
    account_id VARCHAR(255),
    tokens_encrypted JSONB,
    scopes TEXT[] DEFAULT ARRAY[]::TEXT[],
    is_active BOOLEAN DEFAULT TRUE,
    last_sync_at TIMESTAMPTZ,
    last_error TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    CONSTRAINT uq_provider_account UNIQUE (provider, account_email)
);

CREATE INDEX IF NOT EXISTS idx_integration_accounts_provider ON integration_accounts(provider);

-- 5. Sync State (Polling & Cursor State)
CREATE TABLE IF NOT EXISTS sync_state (
    id VARCHAR(100) PRIMARY KEY,
    provider VARCHAR(50) NOT NULL,
    last_history_id VARCHAR(100),
    last_synced_timestamp TIMESTAMPTZ,
    items_processed_total INTEGER DEFAULT 0,
    status VARCHAR(50) DEFAULT 'IDLE', -- 'IDLE', 'POLLING', 'SUCCESS', 'ERROR'
    error_message TEXT,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 6. Row Level Security (RLS)
ALTER TABLE email_metadata ENABLE ROW LEVEL SECURITY;
ALTER TABLE jira_issues ENABLE ROW LEVEL SECURITY;
ALTER TABLE integration_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE sync_state ENABLE ROW LEVEL SECURITY;

-- Read policies for authenticated users
CREATE POLICY "Allow authenticated read on email_metadata" ON email_metadata
    FOR SELECT TO authenticated USING (true);

CREATE POLICY "Allow authenticated read on jira_issues" ON jira_issues
    FOR SELECT TO authenticated USING (true);

CREATE POLICY "Allow authenticated read on integration_accounts" ON integration_accounts
    FOR SELECT TO authenticated USING (true);

CREATE POLICY "Allow authenticated read on sync_state" ON sync_state
    FOR SELECT TO authenticated USING (true);

-- Realtime publication for live email and task arrival
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables 
        WHERE pubname = 'supabase_realtime' AND tablename = 'email_metadata'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE email_metadata;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables 
        WHERE pubname = 'supabase_realtime' AND tablename = 'jira_issues'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE jira_issues;
    END IF;
EXCEPTION
    WHEN OTHERS THEN
        RAISE NOTICE 'Realtime publication configuration noted: %', SQLERRM;
END $$;
