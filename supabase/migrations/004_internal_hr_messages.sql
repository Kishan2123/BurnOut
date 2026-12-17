-- =============================================================================
-- Migration 004: Internal HR-to-Team-Leader Messaging
-- Database: Supabase PostgreSQL
-- Separation of Concerns:
--   1. email_metadata     -> Incoming Gmail communication metadata (no bodies)
--   2. internal_messages  -> Internal HR-to-Team-Leader BEWS messages
--   3. reports            -> Employee work-pattern risk assessments
-- =============================================================================

CREATE TABLE IF NOT EXISTS internal_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sender_user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    sender_name VARCHAR(255) NOT NULL,
    sender_role VARCHAR(50) NOT NULL CHECK (sender_role IN ('HR', 'ADMIN')),
    recipient_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    recipient_name VARCHAR(255),
    recipient_role VARCHAR(50) NOT NULL DEFAULT 'TEAM_LEADER' CHECK (recipient_role IN ('TEAM_LEADER')),
    team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    subject VARCHAR(255) NOT NULL,
    message_content TEXT NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'sent' CHECK (status IN ('sent', 'delivered', 'read')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    read_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_internal_messages_recipient ON internal_messages(recipient_user_id);
CREATE INDEX IF NOT EXISTS idx_internal_messages_team ON internal_messages(team_id);
CREATE INDEX IF NOT EXISTS idx_internal_messages_sender ON internal_messages(sender_user_id);
CREATE INDEX IF NOT EXISTS idx_internal_messages_created ON internal_messages(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_internal_messages_status ON internal_messages(status);

-- -----------------------------------------------------------------------------
-- Row Level Security (RLS)
-- -----------------------------------------------------------------------------
ALTER TABLE internal_messages ENABLE ROW LEVEL SECURITY;

-- Note: Backend Express API uses SUPABASE_SERVICE_ROLE_KEY (which bypasses RLS)
-- after enforcing JWT signature verification and strict RBAC checks.
-- These policies enforce database-level isolation for authenticated sessions.

DROP POLICY IF EXISTS "HR can send internal messages" ON internal_messages;
CREATE POLICY "HR can send internal messages" ON internal_messages
    FOR INSERT TO authenticated
    WITH CHECK (
        sender_role = 'HR'
        AND sender_user_id = auth.uid()
        AND EXISTS (
            SELECT 1 FROM users u
            WHERE u.id = auth.uid()
              AND u.role = 'HR'
              AND u.is_active = TRUE
        )
    );

DROP POLICY IF EXISTS "HR can read sent internal messages" ON internal_messages;
CREATE POLICY "HR can read sent internal messages" ON internal_messages
    FOR SELECT TO authenticated
    USING (
        sender_user_id = auth.uid()
        AND EXISTS (
            SELECT 1 FROM users u
            WHERE u.id = auth.uid()
              AND u.role = 'HR'
              AND u.is_active = TRUE
        )
    );

DROP POLICY IF EXISTS "Team Leaders can read their own or team internal messages" ON internal_messages;
CREATE POLICY "Team Leaders can read their own or team internal messages" ON internal_messages
    FOR SELECT TO authenticated
    USING (
        recipient_user_id = auth.uid()
        OR (
            recipient_role = 'TEAM_LEADER'
            AND EXISTS (
                SELECT 1 FROM users u
                WHERE u.id = auth.uid()
                  AND u.role = 'TEAM_LEADER'
                  AND u.team_id = internal_messages.team_id
                  AND u.is_active = TRUE
            )
        )
    );

DROP POLICY IF EXISTS "Team Leaders can mark their messages as read" ON internal_messages;
CREATE POLICY "Team Leaders can mark their messages as read" ON internal_messages
    FOR UPDATE TO authenticated
    USING (
        recipient_user_id = auth.uid()
        OR (
            recipient_role = 'TEAM_LEADER'
            AND EXISTS (
                SELECT 1 FROM users u
                WHERE u.id = auth.uid()
                  AND u.role = 'TEAM_LEADER'
                  AND u.team_id = internal_messages.team_id
                  AND u.is_active = TRUE
            )
        )
    )
    WITH CHECK (
        status IN ('delivered', 'read')
    );

-- Enable Supabase Realtime for live delivery of HR messages to Team Leaders
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime' AND tablename = 'internal_messages'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE internal_messages;
    END IF;
EXCEPTION
    WHEN OTHERS THEN
        RAISE NOTICE 'Realtime publication notice for internal_messages: %', SQLERRM;
END $$;
