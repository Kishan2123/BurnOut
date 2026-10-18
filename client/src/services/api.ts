import {
  Alert,
  AuditLogItem,
  CommunicationAnalytics,
  DashboardResponse,
  IntegrationItem,
  PrivacySettings,
  ReportItem,
  RiskAnalysisResult,
  Role,
  Team,
  User,
  WorkloadAnalytics,
} from '../types/index.js';

const API_BASE = '/api';

export const api = {
  // Health
  async getHealth() {
    const res = await fetch(`${API_BASE}/health`);
    return res.json();
  },

  // Auth
  async login(email?: string, role?: Role): Promise<{ token: string; user: User }> {
    const res = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, role }),
    });
    return res.json();
  },

  async getCurrentUser(): Promise<{ user: User }> {
    const res = await fetch(`${API_BASE}/auth/me`);
    return res.json();
  },

  async switchDemoRole(role: Role): Promise<{ success: boolean; user: User }> {
    const res = await fetch(`${API_BASE}/auth/demo-switch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role }),
    });
    return res.json();
  },

  async logout(): Promise<{ success: boolean }> {
    const res = await fetch(`${API_BASE}/auth/logout`, { method: 'POST' });
    return res.json();
  },

  // Dashboard
  async getDashboard(params?: { range?: string; teamId?: string; department?: string }): Promise<DashboardResponse> {
    const q = new URLSearchParams();
    if (params?.range) q.set('range', params.range);
    if (params?.teamId) q.set('teamId', params.teamId);
    if (params?.department) q.set('department', params.department);

    const res = await fetch(`${API_BASE}/dashboard?${q.toString()}`);
    return res.json();
  },

  // Teams
  async getTeams(department?: string): Promise<{ teams: Team[]; totalTeams: number; departments: string[] }> {
    const q = department ? `?department=${encodeURIComponent(department)}` : '';
    const res = await fetch(`${API_BASE}/teams${q}`);
    return res.json();
  },

  async getTeamDetails(id: string): Promise<{ team: Team; history: any[]; weeklyVsMonthly: any }> {
    const res = await fetch(`${API_BASE}/teams/${id}`);
    return res.json();
  },

  // Workload
  async getWorkload(teamId?: string): Promise<WorkloadAnalytics> {
    const q = teamId ? `?teamId=${encodeURIComponent(teamId)}` : '';
    const res = await fetch(`${API_BASE}/workload${q}`);
    return res.json();
  },

  // Communication
  async getCommunication(teamId?: string): Promise<CommunicationAnalytics & { integrations: any[]; metadataPrivacyDeclaration: any }> {
    const q = teamId ? `?teamId=${encodeURIComponent(teamId)}` : '';
    const res = await fetch(`${API_BASE}/communication${q}`);
    return res.json();
  },

  // Risk Analysis
  async getRiskAnalysis(teamId?: string, reportId?: string): Promise<{ result: RiskAnalysisResult; allTeamsRiskOverview: any[] }> {
    const q = new URLSearchParams();
    if (teamId) q.set('teamId', teamId);
    if (reportId) q.set('reportId', reportId);
    const queryString = q.toString() ? `?${q.toString()}` : '';
    const res = await fetch(`${API_BASE}/risk-analysis${queryString}`);
    return res.json();
  },


  // Alerts
  async getAlerts(params?: { severity?: string; teamId?: string; status?: string }): Promise<{
    alerts: Alert[];
    totalCount: number;
    activeCount: number;
    highSeverityCount: number;
  }> {
    const q = new URLSearchParams();
    if (params?.severity) q.set('severity', params.severity);
    if (params?.teamId) q.set('teamId', params.teamId);
    if (params?.status) q.set('status', params.status);

    const res = await fetch(`${API_BASE}/alerts?${q.toString()}`);
    return res.json();
  },

  async updateAlertStatus(id: string, status: string): Promise<{ success: boolean; alert: Alert }> {
    const res = await fetch(`${API_BASE}/alerts/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    return res.json();
  },

  // Reports
  async getReports(): Promise<{ reports: ReportItem[] }> {
    const res = await fetch(`${API_BASE}/reports`);
    return res.json();
  },

  async generateReport(type: 'weekly' | 'monthly' | 'quarterly', period?: string): Promise<{ success: boolean; report: ReportItem }> {
    const res = await fetch(`${API_BASE}/reports/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type, period }),
    });
    return res.json();
  },

  getReportCsvUrl(id: string): string {
    return `${API_BASE}/reports/${id}/export-csv`;
  },

  getReportHtmlUrl(id: string): string {
    return `${API_BASE}/reports/${id}/export-html`;
  },

  // Integrations
  async getIntegrations(): Promise<{ integrations: IntegrationItem[] }> {
    const res = await fetch(`${API_BASE}/integrations`);
    return res.json();
  },

  async toggleIntegration(id: string): Promise<{ success: boolean; integration: IntegrationItem }> {
    const res = await fetch(`${API_BASE}/integrations/${id}/toggle`, { method: 'POST' });
    return res.json();
  },

  async syncIntegration(id: string): Promise<{ success: boolean; integration: IntegrationItem }> {
    const res = await fetch(`${API_BASE}/integrations/${id}/sync`, { method: 'POST' });
    return res.json();
  },

  async getGmailAuthUrl(): Promise<{ url: string; redirectUri: string }> {
    const res = await fetch(`${API_BASE}/integrations/gmail/auth-url`);
    return res.json();
  },

  async getGmailStatus(): Promise<any> {
    const res = await fetch(`${API_BASE}/integrations/gmail/status`);
    return res.json();
  },

  async syncGmail(): Promise<any> {
    const res = await fetch(`${API_BASE}/integrations/gmail/sync`, { method: 'POST' });
    return res.json();
  },

  async disconnectGmail(): Promise<any> {
    const res = await fetch(`${API_BASE}/integrations/gmail/disconnect`, { method: 'POST' });
    return res.json();
  },

  async getJiraStatus(): Promise<any> {
    const res = await fetch(`${API_BASE}/integrations/jira/status`);
    return res.json();
  },

  async syncJira(): Promise<any> {
    const res = await fetch(`${API_BASE}/integrations/jira/sync`, { method: 'POST' });
    return res.json();
  },

  async getPipelineStatus(): Promise<any> {
    const res = await fetch(`${API_BASE}/integrations/status`);
    return res.json();
  },

  // Privacy
  async getPrivacy(): Promise<{
    settings: PrivacySettings;
    budget: { consumed: number; total: number; percent: number };
    permissionMatrix: any[];
    auditLogs: AuditLogItem[];
    minimizationDeclaration: string;
  }> {
    const res = await fetch(`${API_BASE}/privacy`);
    return res.json();
  },

  async updatePrivacySettings(settings: Partial<PrivacySettings>): Promise<{ success: boolean; settings: PrivacySettings }> {
    const res = await fetch(`${API_BASE}/privacy/settings`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(settings),
    });
    return res.json();
  },

  async getSettings(): Promise<{ settings: any }> {
    const res = await fetch(`${API_BASE}/settings`);
    return res.json();
  },

  async updateSettings(settings: any): Promise<{ success: boolean; settings: any }> {
    const res = await fetch(`${API_BASE}/settings`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(settings),
    });
    return res.json();
  },

  async getSystemMode(): Promise<{ isDemoMode: boolean; modeText: string; supabaseConfigured: boolean; databaseConnected: boolean }> {
    const res = await fetch(`${API_BASE}/settings/mode`);
    return res.json();
  },

  async toggleSystemMode(isDemoMode: boolean): Promise<{ success: boolean; isDemoMode: boolean; modeText: string; databaseConnected: boolean; message: string }> {
    const res = await fetch(`${API_BASE}/settings/mode`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isDemoMode }),
    });
    return res.json();
  },
};
