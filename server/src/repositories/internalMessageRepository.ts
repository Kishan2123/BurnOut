import { getSupabaseAdminClient, isSupabaseConfigured, getSupabaseKeyRole } from '../config/supabase.js';
import { User } from '../types/index.js';

export interface InternalMessageRecord {
  id: string;
  sender_user_id: string;
  sender_name: string;
  sender_role: string;
  recipient_user_id: string | null;
  recipient_name: string | null;
  recipient_role: string;
  team_id: string;
  team_name?: string;
  subject: string;
  message_content: string;
  status: 'sent' | 'delivered' | 'read';
  created_at: string;
  read_at: string | null;
  updated_at?: string;
}

export interface TeamLeaderRecipient {
  id: string;
  name: string;
  email: string;
  teamId: string | null;
  teamName: string | null;
  department: string | null;
}

export interface TeamOption {
  id: string;
  name: string;
  department: string;
  leadName: string | null;
}

export class InternalMessageError extends Error {
  public statusCode: number;
  constructor(message: string, statusCode: number = 500) {
    super(message);
    this.statusCode = statusCode;
  }
}

export class InternalMessageRepository {
  private getClient() {
    if (!isSupabaseConfigured()) {
      throw new InternalMessageError('Supabase database is not configured.', 503);
    }
    const client = getSupabaseAdminClient();
    if (!client) {
      throw new InternalMessageError('Supabase client unavailable.', 503);
    }
    return client;
  }

  private mapSupabaseError(error: any, context: string): InternalMessageError {
    const code = error?.code || '';
    const msg = error?.message || String(error);
    if (code === 'PGRST205' || msg.includes("Could not find the table 'public.internal_messages'")) {
      return new InternalMessageError(
        `Supabase table 'internal_messages' does not exist yet. Run supabase/migrations/004_internal_hr_messages.sql in your Supabase SQL Editor.`,
        503
      );
    }
    if (code === '42501' || msg.toLowerCase().includes('row-level security')) {
      const keyRole = getSupabaseKeyRole();
      return new InternalMessageError(
        `Supabase RLS rejected ${context} (current server key role: "${keyRole}"). Configure server/.env SUPABASE_SERVICE_ROLE_KEY with your Supabase project's service_role secret key (from Supabase Dashboard -> Project Settings -> API Keys) and restart the backend server.`,
        403
      );
    }
    return new InternalMessageError(`${context} failed: ${msg}`, 500);
  }

  private async getTeamNameMap(): Promise<Map<string, string>> {
    const client = this.getClient();
    const map = new Map<string, string>();
    const { data } = await client.from('teams').select('id,name');
    if (Array.isArray(data)) {
      for (const t of data) {
        map.set(t.id, t.name);
      }
    }
    return map;
  }

  /**
   * Retrieves actual active Team Leaders and Teams from Supabase database (zero hardcoded emails).
   */
  public async getTeamLeaderRecipients(): Promise<{
    teamLeaders: TeamLeaderRecipient[];
    teams: TeamOption[];
  }> {
    const client = this.getClient();

    const [{ data: teamsData, error: teamsErr }, { data: usersData, error: usersErr }] = await Promise.all([
      client.from('teams').select('id,name,department,lead_name').order('name'),
      client
        .from('users')
        .select('id,full_name,email,role,department,team_id,is_active')
        .eq('role', 'TEAM_LEADER')
        .eq('is_active', true)
        .order('full_name'),
    ]);

    if (teamsErr) {
      throw new InternalMessageError(`Failed to load teams from Supabase: ${teamsErr.message}`, 500);
    }
    if (usersErr) {
      throw new InternalMessageError(`Failed to load team leaders from Supabase: ${usersErr.message}`, 500);
    }

    const teamMap = new Map<string, string>();
    const teams: TeamOption[] = (teamsData || []).map((t: any) => {
      teamMap.set(t.id, t.name);
      return {
        id: t.id,
        name: t.name,
        department: t.department,
        leadName: t.lead_name || null,
      };
    });

    const teamLeaders: TeamLeaderRecipient[] = (usersData || []).map((u: any) => ({
      id: u.id,
      name: u.full_name,
      email: u.email,
      teamId: u.team_id || null,
      teamName: u.team_id ? teamMap.get(u.team_id) || u.team_id : null,
      department: u.department || null,
    }));

    return { teamLeaders, teams };
  }

  /**
   * Sends and persists an internal HR-to-Team-Leader message strictly to Supabase.
   * Sender identity and HR role come exclusively from the verified JWT user object.
   */
  public async createMessage(params: {
    sender: User;
    recipientUserId?: string | null;
    teamId: string;
    subject: string;
    messageContent: string;
  }): Promise<InternalMessageRecord> {
    if (params.sender.role !== 'hr') {
      throw new InternalMessageError('Forbidden: Only Company HR users can send HR-to-Team-Leader messages.', 403);
    }

    const client = this.getClient();
    const trimmedSubject = (params.subject || '').trim();
    const trimmedBody = (params.messageContent || '').trim();
    const trimmedTeamId = (params.teamId || '').trim();

    if (!trimmedTeamId) {
      throw new InternalMessageError('A valid target team is required.', 400);
    }
    if (!trimmedSubject) {
      throw new InternalMessageError('Message subject is required.', 400);
    }
    if (!trimmedBody) {
      throw new InternalMessageError('Message content is required.', 400);
    }

    // Re-verify the authenticated sender directly in Supabase users table before performing elevated write
    const { data: senderRow, error: senderErr } = await client
      .from('users')
      .select('id,full_name,email,role,is_active')
      .eq('id', params.sender.id)
      .single();

    if (senderErr || !senderRow || !senderRow.is_active || (senderRow.role || '').toUpperCase() !== 'HR') {
      throw new InternalMessageError(
        'Forbidden: Authenticated sender could not be verified as an active Company HR user in database.',
        403
      );
    }

    // Verify target team exists in Supabase
    const { data: teamRow, error: teamErr } = await client
      .from('teams')
      .select('id,name')
      .eq('id', trimmedTeamId)
      .single();

    if (teamErr || !teamRow) {
      throw new InternalMessageError(`Selected team '${trimmedTeamId}' does not exist in database.`, 400);
    }

    // Verify recipient Team Leader if specified
    let resolvedRecipientId: string | null = null;
    let resolvedRecipientName: string | null = null;

    if (params.recipientUserId) {
      const { data: recUser, error: recErr } = await client
        .from('users')
        .select('id,full_name,email,role,team_id,is_active')
        .eq('id', params.recipientUserId)
        .single();

      if (recErr || !recUser || !recUser.is_active) {
        throw new InternalMessageError('Selected Team Leader recipient was not found or is inactive.', 400);
      }
      if ((recUser.role || '').toUpperCase() !== 'TEAM_LEADER') {
        throw new InternalMessageError('Recipient must have the TEAM_LEADER role.', 400);
      }
      resolvedRecipientId = recUser.id;
      resolvedRecipientName = recUser.full_name;
    }

    const { data: inserted, error: insertErr } = await client
      .from('internal_messages')
      .insert({
        sender_user_id: senderRow.id,
        sender_name: senderRow.full_name || 'Company HR',
        sender_role: 'HR',
        recipient_user_id: resolvedRecipientId,
        recipient_name: resolvedRecipientName,
        recipient_role: 'TEAM_LEADER',
        team_id: teamRow.id,
        subject: trimmedSubject,
        message_content: trimmedBody,
        status: 'delivered',
      })
      .select('*')
      .single();

    if (insertErr || !inserted) {
      throw this.mapSupabaseError(insertErr || new Error('Insert returned empty row'), 'internal message insert');
    }

    return {
      ...inserted,
      team_name: teamRow.name,
    };
  }

  /**
   * Lists authorized internal messages for the authenticated user:
   * - HR: messages sent by HR
   * - Team Leader: ONLY messages addressed to them (recipient_user_id = user.id)
   *   OR targeted to their assigned team (team_id = user.teamId AND recipient_user_id IS NULL)
   *   or addressed directly to them for their team.
   */
  public async getMessagesForUser(user: User): Promise<{
    messages: InternalMessageRecord[];
    unreadCount: number;
  }> {
    const client = this.getClient();
    const teamNames = await this.getTeamNameMap();

    if (user.role === 'hr') {
      const { data, error } = await client
        .from('internal_messages')
        .select('*')
        .eq('sender_role', 'HR')
        .order('created_at', { ascending: false })
        .limit(100);

      if (error) {
        throw this.mapSupabaseError(error, 'HR sent messages query');
      }

      const messages: InternalMessageRecord[] = (data || []).map((row: any) => ({
        ...row,
        team_name: teamNames.get(row.team_id) || row.team_id,
      }));
      return { messages, unreadCount: 0 };
    }

    if (user.role === 'team_leader') {
      // Strictly scope at BOTH query level and application level to messages addressed directly
      // to this Team Leader OR team-wide messages for their assigned team.
      let query = client
        .from('internal_messages')
        .select('*')
        .eq('recipient_role', 'TEAM_LEADER')
        .order('created_at', { ascending: false })
        .limit(100);

      if (user.teamId) {
        query = query.or(
          `recipient_user_id.eq.${user.id},and(recipient_user_id.is.null,team_id.eq.${user.teamId})`
        );
      } else {
        query = query.eq('recipient_user_id', user.id);
      }

      const { data, error } = await query;

      if (error) {
        throw this.mapSupabaseError(error, 'Team Leader messages query');
      }

      const authorizedRows = (data || []).filter((row: any) => {
        if (row.recipient_user_id && row.recipient_user_id === user.id) {
          return true;
        }
        if (!row.recipient_user_id && user.teamId && row.team_id === user.teamId) {
          return true;
        }
        return false;
      });

      const messages: InternalMessageRecord[] = authorizedRows.map((row: any) => ({
        ...row,
        team_name: teamNames.get(row.team_id) || row.team_id,
      }));
      const unreadCount = messages.filter((m) => m.status !== 'read').length;
      return { messages, unreadCount };
    }

    throw new InternalMessageError('Forbidden: Role not permitted to access internal HR-to-Team-Leader messages.', 403);
  }

  /**
   * Marks a message as read after strictly verifying recipient / team ownership on the backend.
   */
  public async markAsRead(messageId: string, user: User): Promise<InternalMessageRecord> {
    if (user.role !== 'team_leader') {
      throw new InternalMessageError('Forbidden: Only the intended Team Leader can mark HR messages as read.', 403);
    }

    const client = this.getClient();
    const { data: existing, error: fetchErr } = await client
      .from('internal_messages')
      .select('*')
      .eq('id', messageId)
      .single();

    if (fetchErr) {
      if (fetchErr.code === 'PGRST116') {
        throw new InternalMessageError('Message not found.', 404);
      }
      throw this.mapSupabaseError(fetchErr, 'message lookup');
    }

    const isDirectRecipient = Boolean(existing.recipient_user_id && existing.recipient_user_id === user.id);
    const isTeamRecipient = Boolean(
      !existing.recipient_user_id &&
        existing.recipient_role === 'TEAM_LEADER' &&
        user.teamId &&
        existing.team_id === user.teamId
    );

    if (!isDirectRecipient && !isTeamRecipient) {
      throw new InternalMessageError('Forbidden: You are not authorized to access this message.', 403);
    }

    const nowIso = new Date().toISOString();
    const { data: updated, error: updateErr } = await client
      .from('internal_messages')
      .update({
        status: 'read',
        read_at: existing.read_at || nowIso,
        updated_at: nowIso,
      })
      .eq('id', messageId)
      .select('*')
      .single();

    if (updateErr || !updated) {
      throw this.mapSupabaseError(updateErr || new Error('Update failed'), 'mark message read');
    }

    const teamNames = await this.getTeamNameMap();
    return {
      ...updated,
      team_name: teamNames.get(updated.team_id) || updated.team_id,
    };
  }
}

export const internalMessageRepository = new InternalMessageRepository();
