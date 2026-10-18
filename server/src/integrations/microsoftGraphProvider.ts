import dotenv from 'dotenv';

dotenv.config();

export interface MicrosoftGraphConfig {
  clientId: string;
  clientSecret: string;
  tenantId: string;
  redirectUri: string;
}

export interface MicrosoftTelemetryMetrics {
  meetingCount: number;
  totalMeetingHours: number;
  afterHoursMeetingCount: number;
  sentEmailCountEstimate: number;
}

export class MicrosoftGraphProvider {
  private config: MicrosoftGraphConfig;

  constructor() {
    this.config = {
      clientId: process.env.MICROSOFT_CLIENT_ID || '',
      clientSecret: process.env.MICROSOFT_CLIENT_SECRET || '',
      tenantId: process.env.MICROSOFT_TENANT_ID || '',
      redirectUri: process.env.MICROSOFT_REDIRECT_URI || 'http://localhost:5000/api/integrations/microsoft/callback',
    };
  }

  isConfigured(): boolean {
    return Boolean(this.config.clientId && this.config.clientSecret && this.config.tenantId);
  }

  getStatus(): { configured: boolean; verified: boolean; status: string; statusNote: string } {
    if (!this.isConfigured()) {
      return {
        configured: false,
        verified: false,
        status: 'NOT_CONFIGURED',
        statusNote: 'NOT VERIFIED — REQUIRES MICROSOFT ENVIRONMENT VARIABLES (MICROSOFT_CLIENT_ID, MICROSOFT_CLIENT_SECRET, MICROSOFT_TENANT_ID)',
      };
    }

    return {
      configured: true,
      verified: false,
      status: 'CONFIGURED_PENDING_AUTH',
      statusNote: 'Credentials configured. Requires user OAuth authorization flow.',
    };
  }

  getAuthorizationUrl(): string {
    if (!this.isConfigured()) {
      throw new Error('Microsoft Graph credentials are not configured in environment variables.');
    }

    const tenant = this.config.tenantId || 'common';
    const scopes = encodeURIComponent('offline_access User.Read Calendars.Read Mail.ReadBasic');
    return `https://login.microsoftonline.com/${tenant}/oauth2/v2.0/authorize?client_id=${this.config.clientId}&response_type=code&redirect_uri=${encodeURIComponent(
      this.config.redirectUri
    )}&response_mode=query&scope=${scopes}&state=burnout_msft_auth`;
  }

  async exchangeCodeForToken(code: string): Promise<{ accessToken: string; refreshToken?: string; expiresIn: number }> {
    if (!this.isConfigured()) {
      throw new Error('Microsoft Graph credentials missing.');
    }

    const tenant = this.config.tenantId || 'common';
    const tokenEndpoint = `https://login.microsoftonline.com/${tenant}/oauth2/v2.0/token`;

    const body = new URLSearchParams({
      client_id: this.config.clientId,
      client_secret: this.config.clientSecret,
      grant_type: 'authorization_code',
      code,
      redirect_uri: this.config.redirectUri,
    });

    const res = await fetch(tokenEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Microsoft token exchange failed: ${errText}`);
    }

    const data = await res.json();
    return {
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
      expiresIn: data.expires_in,
    };
  }

  /**
   * Fetches calendar meeting events and extracts strictly volume and temporal metadata.
   * PRIVACY RULE: Never reads or stores meeting bodies, descriptions, or participant chatter.
   */
  async extractCalendarMetadata(accessToken: string, startDateTime: string, endDateTime: string): Promise<MicrosoftTelemetryMetrics> {
    const endpoint = `https://graph.microsoft.com/v1.0/me/calendarView?startDateTime=${encodeURIComponent(
      startDateTime
    )}&endDateTime=${encodeURIComponent(endDateTime)}&$select=start,end,isAllDay,responseStatus`;

    const res = await fetch(endpoint, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!res.ok) {
      throw new Error(`Failed to fetch Microsoft calendar view: ${res.statusText}`);
    }

    const data = await res.json();
    const events: any[] = data.value || [];

    let meetingCount = 0;
    let totalMeetingMinutes = 0;
    let afterHoursMeetingCount = 0;

    for (const evt of events) {
      if (evt.isAllDay) continue;

      meetingCount++;
      const start = new Date(evt.start.dateTime + 'Z');
      const end = new Date(evt.end.dateTime + 'Z');
      const durationMin = Math.max(0, (end.getTime() - start.getTime()) / (1000 * 60));
      totalMeetingMinutes += durationMin;

      const hour = start.getUTCHours();
      const day = start.getUTCDay();
      if (hour < 8 || hour >= 18 || day === 0 || day === 6) {
        afterHoursMeetingCount++;
      }
    }

    return {
      meetingCount,
      totalMeetingHours: Number((totalMeetingMinutes / 60).toFixed(1)),
      afterHoursMeetingCount,
      sentEmailCountEstimate: 0,
    };
  }
}

export const microsoftGraphProvider = new MicrosoftGraphProvider();
