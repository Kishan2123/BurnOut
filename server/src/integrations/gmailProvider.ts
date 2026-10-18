import { google } from 'googleapis';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { getSupabaseAdminClient } from '../config/supabase.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const TOKEN_FILE_CANDIDATES = [
  path.resolve(__dirname, '../../.gmail_tokens.json'),
  path.resolve(__dirname, '../../gmail_tokens.json'),
  path.resolve(process.cwd(), '.gmail_tokens.json'),
  path.resolve(process.cwd(), 'gmail_tokens.json'),
  path.resolve(process.cwd(), 'server/.gmail_tokens.json'),
  path.resolve(process.cwd(), 'server/gmail_tokens.json'),
];

const PRIMARY_TOKEN_PATH = TOKEN_FILE_CANDIDATES[0];

export interface GmailEmailMetadata {
  id?: string;
  gmail_message_id: string;
  thread_id?: string;
  sender_email: string;
  recipient_emails: string[];
  subject: string;
  received_at: string;
  gmail_label: string[];
  is_after_hours: boolean;
  employee_id?: string;
}

export interface GmailConnectionStatus {
  configured: boolean;
  connected: boolean;
  status: 'CONNECTED' | 'NOT_CONNECTED' | 'NOT_CONFIGURED' | 'ERROR';
  authenticatedEmail?: string;
  statusNote: string;
  lastSyncedAt?: string;
  pollIntervalMs: number;
  details?: {
    hasCredentials: boolean;
    hasTokens: boolean;
    hasAccessToken: boolean;
    hasRefreshToken: boolean;
    isExpired: boolean;
    lastError: string | null;
    monitoredMailbox: string;
    monitoredSender: string;
    redirectUri: string;
  };
}

export class GmailProvider {
  private oauth2Client: any = null;
  private tokens: any = null;
  private userEmail: string | null = null;
  private lastSyncedAt: string | null = null;
  private lastError: string | null = null;

  constructor() {
    this.initOAuthClient();
  }

  private initOAuthClient() {
    const clientId = process.env.GOOGLE_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
    const redirectUri =
      process.env.GOOGLE_REDIRECT_URI || 'http://localhost:5000/api/integrations/gmail/callback';

    if (clientId && clientSecret) {
      this.oauth2Client = new google.auth.OAuth2(clientId, clientSecret, redirectUri);

      // 1. Attempt to restore saved tokens from candidates
      for (const candidatePath of TOKEN_FILE_CANDIDATES) {
        try {
          if (fs.existsSync(candidatePath)) {
            const savedData = JSON.parse(fs.readFileSync(candidatePath, 'utf-8'));
            if (savedData.tokens && (savedData.tokens.access_token || savedData.tokens.refresh_token)) {
              this.tokens = savedData.tokens;
              this.oauth2Client.setCredentials(this.tokens);
              this.userEmail = savedData.userEmail || process.env.GMAIL_MONITORED_ADDRESS || 'burnout851@gmail.com';
              this.lastSyncedAt = savedData.lastSyncedAt || new Date().toISOString();
              console.log(`[GmailProvider] Restored saved OAuth tokens for ${this.userEmail} from ${candidatePath}`);
              break;
            }
          }
        } catch (loadErr: any) {
          console.warn(`[GmailProvider] Notice reading tokens from ${candidatePath}:`, loadErr.message);
        }
      }

      // 2. Fallback: check environment variables for tokens
      if (!this.tokens && process.env.GMAIL_REFRESH_TOKEN) {
        this.tokens = {
          refresh_token: process.env.GMAIL_REFRESH_TOKEN,
          access_token: process.env.GMAIL_ACCESS_TOKEN || '',
          token_type: 'Bearer',
        };
        this.oauth2Client.setCredentials(this.tokens);
        this.userEmail = process.env.GMAIL_MONITORED_ADDRESS || 'burnout851@gmail.com';
        console.log(`[GmailProvider] Loaded OAuth tokens from environment variables for ${this.userEmail}`);
      }
    }
  }

  public isConfigured(): boolean {
    return Boolean(
      process.env.GOOGLE_CLIENT_ID &&
      process.env.GOOGLE_CLIENT_SECRET
    );
  }

  public isConnected(): boolean {
    return Boolean(this.oauth2Client && this.tokens && (this.tokens.access_token || this.tokens.refresh_token));
  }

  public getStatus(): GmailConnectionStatus {
    const pollIntervalMs = Number(process.env.GMAIL_POLL_INTERVAL_MS) || 30000;
    const hasCredentials = this.isConfigured();
    const hasTokens = Boolean(this.tokens);
    const hasAccessToken = Boolean(this.tokens && this.tokens.access_token);
    const hasRefreshToken = Boolean(this.tokens && this.tokens.refresh_token);
    const isExpired = Boolean(this.tokens && this.tokens.expiry_date && Date.now() > this.tokens.expiry_date);
    const monitoredMailbox = process.env.GMAIL_MONITORED_ADDRESS || 'burnout851@gmail.com';
    const monitoredSender = process.env.DEMO_EMPLOYEE_EMAIL || 'kishanmnaidu2005@gmail.com';
    const redirectUri = process.env.GOOGLE_REDIRECT_URI || 'http://localhost:5000/api/integrations/gmail/callback';

    const details = {
      hasCredentials,
      hasTokens,
      hasAccessToken,
      hasRefreshToken,
      isExpired,
      lastError: this.lastError,
      monitoredMailbox,
      monitoredSender,
      redirectUri,
    };

    if (!hasCredentials) {
      return {
        configured: false,
        connected: false,
        status: 'NOT_CONFIGURED',
        statusNote: 'Google OAuth credentials missing: GOOGLE_CLIENT_ID or GOOGLE_CLIENT_SECRET not set in server/.env.',
        pollIntervalMs,
        details,
      };
    }

    if (this.lastError) {
      return {
        configured: true,
        connected: false,
        status: 'ERROR',
        statusNote: `Gmail API Error: ${this.lastError}`,
        pollIntervalMs,
        details,
      };
    }

    if (!hasTokens) {
      return {
        configured: true,
        connected: false,
        status: 'NOT_CONNECTED',
        statusNote: `OAuth authorization missing: No stored tokens found for ${monitoredMailbox}. One-time Google authorization required.`,
        pollIntervalMs,
        details,
      };
    }

    if (!hasAccessToken && !hasRefreshToken) {
      return {
        configured: true,
        connected: false,
        status: 'NOT_CONNECTED',
        statusNote: `OAuth token invalid: Both access_token and refresh_token are missing in storage for ${monitoredMailbox}.`,
        pollIntervalMs,
        details,
      };
    }

    if (isExpired && !hasRefreshToken) {
      return {
        configured: true,
        connected: false,
        status: 'NOT_CONNECTED',
        statusNote: `OAuth token expired: Access token expired on ${new Date(this.tokens.expiry_date).toLocaleTimeString()} and no refresh token is stored. Re-authorization required.`,
        pollIntervalMs,
        details,
      };
    }

    return {
      configured: true,
      connected: true,
      status: 'CONNECTED',
      authenticatedEmail: this.userEmail || monitoredMailbox,
      statusNote: `Connected to Gmail (${this.userEmail || monitoredMailbox}). Polling metadata every ${pollIntervalMs / 1000}s.`,
      lastSyncedAt: this.lastSyncedAt || 'Active Session',
      pollIntervalMs,
      details,
    };
  }

  public generateAuthUrl(): string {
    if (!this.oauth2Client) {
      this.initOAuthClient();
    }

    if (!this.oauth2Client) {
      throw new Error('Google OAuth client is not configured. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to .env.');
    }

    return this.oauth2Client.generateAuthUrl({
      access_type: 'offline',
      prompt: 'consent',
      scope: ['https://www.googleapis.com/auth/gmail.readonly'],
      login_hint: process.env.GMAIL_MONITORED_ADDRESS || 'burnout851@gmail.com',
    });
  }

  public async handleOAuthCallback(code: string): Promise<{ success: boolean; email?: string; error?: string }> {
    try {
      if (!this.oauth2Client) {
        this.initOAuthClient();
      }

      if (!this.oauth2Client) {
        throw new Error('Google OAuth client not configured in backend.');
      }

      const { tokens } = await this.oauth2Client.getToken(code);
      this.tokens = tokens;
      this.oauth2Client.setCredentials(tokens);

      // Verify connection by fetching authenticated user email profile
      const gmail = google.gmail({ version: 'v1', auth: this.oauth2Client });
      const profileRes = await gmail.users.getProfile({ userId: 'me' });
      this.userEmail = profileRes.data.emailAddress || null;
      this.lastSyncedAt = new Date().toISOString();
      this.lastError = null;

      // Safely persist integration account state to Supabase if table exists
      try {
        const client = getSupabaseAdminClient();
        if (client) {
          await client.from('integration_accounts').upsert({
            provider: 'GMAIL',
            account_email: this.userEmail,
            tokens_encrypted: {
              has_token: true,
              expiry_date: tokens.expiry_date,
              token_type: tokens.token_type,
            },
            scopes: ['https://www.googleapis.com/auth/gmail.readonly'],
            is_active: true,
            last_sync_at: new Date().toISOString(),
          }, { onConflict: 'provider,account_email' });
        }
      } catch (dbErr: any) {
        console.warn('[GmailProvider] Supabase token persistence notice:', dbErr.message);
      }

      // Persist tokens to local file for restart resilience
      try {
        const payload = JSON.stringify({
          tokens,
          userEmail: this.userEmail,
          lastSyncedAt: this.lastSyncedAt,
          savedAt: new Date().toISOString(),
        }, null, 2);
        fs.writeFileSync(PRIMARY_TOKEN_PATH, payload, 'utf-8');
        console.log(`[GmailProvider] Saved OAuth tokens to ${PRIMARY_TOKEN_PATH}`);
      } catch (fileErr: any) {
        console.warn('[GmailProvider] Could not save tokens to file:', fileErr.message);
      }

      const monitoredMailbox = (process.env.GMAIL_MONITORED_ADDRESS || 'burnout851@gmail.com').toLowerCase();
      if (this.userEmail && this.userEmail.toLowerCase() !== monitoredMailbox) {
        console.warn(`[GmailProvider] Warning: Authorized account (${this.userEmail}) does not match expected monitored mailbox (${monitoredMailbox})`);
      }

      console.log(`[GmailProvider] Successfully authenticated Gmail account: ${this.userEmail}`);
      return { success: true, email: this.userEmail || undefined };
    } catch (err: any) {
      this.lastError = err.message;
      console.error('[GmailProvider] OAuth callback failed:', err.message);
      return { success: false, error: err.message };
    }
  }

  public async disconnect(): Promise<void> {
    if (this.oauth2Client && this.tokens) {
      try {
        if (this.tokens.access_token) {
          await this.oauth2Client.revokeToken(this.tokens.access_token);
        }
      } catch (e: any) {
        console.warn('[GmailProvider] Error during token revocation:', e.message);
      }
    }

    this.tokens = null;
    this.userEmail = null;
    this.lastSyncedAt = null;

    // Remove saved token files
    for (const candidatePath of TOKEN_FILE_CANDIDATES) {
      try {
        if (fs.existsSync(candidatePath)) {
          fs.unlinkSync(candidatePath);
          console.log(`[GmailProvider] Removed saved token file: ${candidatePath}`);
        }
      } catch (fileErr: any) {
        // Ignore removal error
      }
    }

    try {
      const client = getSupabaseAdminClient();
      if (client) {
        await client.from('integration_accounts').update({
          is_active: false,
          tokens_encrypted: null,
          last_error: 'Disconnected by user',
        }).eq('provider', 'GMAIL');
      }
    } catch (dbErr: any) {
      // Ignore cleanup error
    }

    console.log('[GmailProvider] Gmail integration disconnected.');
  }

  /**
   * Fetches message metadata ONLY using Gmail API (Read-Only)
   * PRIVACY GUARANTEE: Never extracts or stores email body, Never downloads attachments.
   */
  public async fetchRecentMetadata(maxResults: number = 25): Promise<GmailEmailMetadata[]> {
    if (!this.isConnected()) {
      throw new Error('Gmail integration is not connected. Authenticate via OAuth first.');
    }

    const gmail = google.gmail({ version: 'v1', auth: this.oauth2Client });
    const monitoredSender = process.env.DEMO_EMPLOYEE_EMAIL || 'kishanmnaidu2005@gmail.com';
    const messages: any[] = [];

    // Query 1: Targeted query for messages from monitored employee
    try {
      const senderListRes = await gmail.users.messages.list({
        userId: 'me',
        q: `from:${monitoredSender}`,
        maxResults,
        includeSpamTrash: false,
      });
      if (senderListRes.data.messages) {
        messages.push(...senderListRes.data.messages);
      }
    } catch (qErr: any) {
      console.warn('[GmailProvider] Targeted sender query notice:', qErr.message);
    }

    // Query 2: General recent messages query to ensure no incoming messages are missed
    try {
      const generalListRes = await gmail.users.messages.list({
        userId: 'me',
        maxResults,
        includeSpamTrash: false,
      });
      if (generalListRes.data.messages) {
        for (const m of generalListRes.data.messages) {
          if (!messages.some((existing) => existing.id === m.id)) {
            messages.push(m);
          }
        }
      }
    } catch (gErr: any) {
      console.warn('[GmailProvider] General message query notice:', gErr.message);
    }

    const results: GmailEmailMetadata[] = [];

    for (const msgSummary of messages) {
      if (!msgSummary.id) continue;

      try {
        const msgRes = await gmail.users.messages.get({
          userId: 'me',
          id: msgSummary.id,
          format: 'metadata',
          metadataHeaders: ['From', 'To', 'Subject', 'Date'],
        });

        const headers = msgRes.data.payload?.headers || [];
        const getHeader = (name: string): string => {
          const h = headers.find((item) => item.name?.toLowerCase() === name.toLowerCase());
          return h?.value || '';
        };

        const from = getHeader('From');
        const to = getHeader('To');
        const subject = getHeader('Subject');
        const dateStr = getHeader('Date') || (msgRes.data.internalDate ? new Date(Number(msgRes.data.internalDate)).toISOString() : new Date().toISOString());

        const parsedDate = new Date(dateStr);
        const receivedAt = !isNaN(parsedDate.getTime()) ? parsedDate.toISOString() : new Date().toISOString();

        // Check if email occurred after hours
        const localHour = parsedDate.getHours();
        const dayOfWeek = parsedDate.getDay(); // 0 is Sunday, 6 is Saturday
        const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
        const isAfterHours = isWeekend || localHour < 7 || localHour >= 19;

        // Parse recipient emails
        const recipients = to
          .split(',')
          .map((r) => {
            const match = r.match(/<([^>]+)>/);
            return match ? match[1].trim().toLowerCase() : r.trim().toLowerCase();
          })
          .filter(Boolean);

        // Parse sender clean email
        const senderMatch = from.match(/<([^>]+)>/);
        const senderEmail = senderMatch ? senderMatch[1].trim().toLowerCase() : from.trim().toLowerCase();

        results.push({
          gmail_message_id: msgSummary.id,
          thread_id: msgSummary.threadId || undefined,
          sender_email: senderEmail,
          recipient_emails: recipients,
          subject: subject || '(No Subject)',
          received_at: receivedAt,
          gmail_label: msgRes.data.labelIds || [],
          is_after_hours: isAfterHours,
        });
      } catch (itemErr: any) {
        console.warn(`[GmailProvider] Error fetching metadata for message ${msgSummary.id}:`, itemErr.message);
      }
    }

    this.lastSyncedAt = new Date().toISOString();
    return results;
  }
}

export const gmailProvider = new GmailProvider();
