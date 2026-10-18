export type Role = 'team_leader' | 'manager' | 'hr';

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  teamId?: string;
  department?: string;
  avatarUrl?: string;
}

export interface Team {
  id: string;
  name: string;
  department: string;
  leadName: string;
  memberCount: number;
  openTasks: number;
  completedTasks: number;
  activeWorkloadPercent: number;
  afterHoursPercent: number;
  weeklyMeetingHours: number;
  sentimentScore: number;
  riskLevel: 'LOW' | 'MODERATE' | 'HIGH';
  compositeRiskScore: number;
  anomalyScore: number;
  activeAlertsCount: number;
}

export interface WeeklyDataPoint {
  week: string;
  dateLabel: string;
  compositeRisk: number;
  openTasks: number;
  completedTasks: number;
  workloadPercent: number;
  normalHoursActivity: number;
  afterHoursActivity: number;
  meetingCount: number;
  meetingHours: number;
  avgMeetingDuration: number;
  sentimentPositive: number;
  sentimentNeutral: number;
  sentimentNegative: number;
}

export interface ContributingFactor {
  factor: string;
  code: string;
  contributionPercent: number;
  deltaValue: string;
  baselineDiff: string;
  impactScore: number;
  jdrCategory: 'Job Demand' | 'Resource Deficit' | 'Recovery Factor';
  explanation: string;
}

export interface RiskAnalysisResult {
  teamId: string;
  teamName: string;
  riskLevel: 'LOW' | 'MODERATE' | 'HIGH';
  compositeScore: number;
  isolationForestScore: number;
  isAnomaly: boolean;
  statusText: string;
  historicalComparison: string;
  persistenceWeeks: number;
  contributingFactors: ContributingFactor[];
  whyFlagged: string[];
  recommendedAction: string;
  jdrBalance: {
    demandsScore: number;
    resourcesScore: number;
    recoveryBufferPercent: number;
  };
  privacyNotice: string;
  reportId?: string;
  employeeCode?: string;
  employeeName?: string;
  employeeEmail?: string;
  emailEvent?: {
    messageId: string;
    subject: string;
    sender: string;
    receivedAt: string;
    isAfterHours: boolean;
  };
  whatChanged?: string;
  jiraSummary?: {
    totalIssues: number;
    openIssues: number;
    overdueIssues: number;
    dueSoonIssues: number;
    completionRate: number;
  };
  dataSource?: string;
  isLiveMode?: boolean;
  createdAt?: string;
}


export interface Alert {
  id: string;
  title: string;
  teamId: string;
  teamName: string;
  indicator: string;
  severity: 'LOW' | 'MODERATE' | 'HIGH';
  date: string;
  status: 'active' | 'acknowledged' | 'in_review' | 'resolved';
  explanation: string;
  baselineComparison: string;
  recommendedAction: string;
  sustainedWeeks: number;
  contributingFactors: string[];
}

export interface WorkloadDistributionItem {
  name: string;
  value: number;
  color?: string;
}

export interface WorkloadAnalytics {
  teamId: string;
  teamName: string;
  summary: {
    openTasks: number;
    completedTasks: number;
    overdueTasks: number;
    tasksAssigned: number;
    avgCycleTimeDays: number;
    deadlinePressureScore: number;
  };
  byProject: WorkloadDistributionItem[];
  byCategory: WorkloadDistributionItem[];
  byPriority: WorkloadDistributionItem[];
  deadlinePressure: {
    dueThisWeek: number;
    overdue: number;
    highPriorityDue: number;
    deadlineConcentrationRatio: number;
  };
  hourlyHeatmap: { day: string; hour: number; activityIndex: number }[];
  workHourBreakdown: {
    normalHoursPercent: number;
    afterHoursPercent: number;
    weekendPercent: number;
  };
  integrationsActive?: { name: string; status: string; lastSync: string | null }[];
  privacyNotice?: string;
}

export interface CommunicationAnalytics {
  teamId: string;
  teamName: string;
  emailVolume: {
    totalEmailsWeekly: number;
    afterHoursEmailPercent: number;
    afterHoursDeltaVsBaseline: number;
    avgResponseLatencyHours: number;
  };
  meetings: {
    meetingsPerWeek: number;
    totalMeetingHours: number;
    avgDurationMinutes: number;
    backToBackCount: number;
    meetingLoadIndex: number;
  };
  weeklyMeetingTrend: {
    week: string;
    meetingHours: number;
    meetingsCount: number;
    backToBackCount: number;
  }[];
  afterHoursVelocityTrend: {
    week: string;
    normalVolume: number;
    afterHoursVolume: number;
  }[];
  privacyAssurance: string;
}

export interface ReportItem {
  id?: string;
  reportId?: string;
  type?: 'weekly' | 'monthly' | 'quarterly';
  title?: string;
  period?: string;
  generatedAt?: string;
  generatedBy?: string;
  executiveSummary?: string;
  teamHighlights?: {
    teamName: string;
    riskLevel: 'LOW' | 'MODERATE' | 'HIGH';
    workloadChange: string;
    afterHoursChange: string;
    statusSummary: string;
  }[];
  privacySummary?: string;
  stats?: {
    totalTeams: number;
    teamsWithElevatedRisks: number;
    avgWorkloadPercent: number;
    avgAfterHoursPercent: number;
    avgMeetingHours: number;
  };
  employeeCode?: string;
  employeeName?: string;
  employeeEmail?: string;
  emailEvent?: {
    messageId: string;
    subject: string;
    sender: string;
    receivedAt: string;
    isAfterHours: boolean;
  };
  riskLevel?: 'LOW' | 'MODERATE' | 'HIGH';
  compositeScore?: number;
  anomalyScore?: number;
  isAnomaly?: boolean;
  processingStatus?: string;
  whatChanged?: string;
  whyFlagged?: string;
  contributingFactors?: {
    feature: string;
    current: string;
    baseline: string;
    change: string;
    simpleExplanation: string;
    importance?: number;
  }[];
  recommendedAction?: string;
  jiraSummary?: any;
  dataSources?: string[];
  privacyNotice?: string;
  createdAt?: string;
}

export interface IntegrationItem {
  id: string;
  name: string;
  category: 'Communication' | 'Project Management' | 'Version Control';
  icon: string;
  status: 'connected' | 'not_connected' | 'coming_soon';
  description: string;
  lastSyncedAt?: string;
  dataCategoriesCollected: string[];
  permissionsScope: string[];
  privacyGuarantee: string;
}

export interface AuditLogItem {
  id: string;
  timestamp: string;
  userEmail: string;
  userRole: Role;
  action: string;
  resource: string;
  details: string;
  ipAddress: string;
}

export interface PrivacySettings {
  retentionDays: 30 | 90 | 180 | 365;
  differentialPrivacyEpsilon: number;
  minimumCohortKAnonymity: number;
  anonymizeCohortIdentifiers: boolean;
  consentCategories: {
    taskMetadata: boolean;
    workHourMetadata: boolean;
    meetingMetadata: boolean;
    communicationMetadata: boolean;
    authorizedSentimentSignals: boolean;
  };
  lastAuditedDate: string;
}

export interface EmailReportEvent {
  reportId: string;
  employeeCode: string;
  employeeName: string;
  employeeEmail: string;
  emailEvent: {
    messageId: string;
    subject: string;
    sender: string;
    receivedAt: string;
    isAfterHours: boolean;
  };
  riskLevel: 'LOW' | 'MODERATE' | 'HIGH';
  compositeScore: number;
  anomalyScore: number;
  isAnomaly: boolean;
  processingStatus: 'Received' | 'Processing' | 'Analyzed' | 'Insufficient Data' | 'Failed';
  whatChanged: string;
  whyFlagged: string;
  contributingFactors: {
    feature: string;
    current: string | number;
    baseline: string | number;
    change: string;
    impact: number;
    explanation: string;
  }[];
  recommendedAction: string;
  jiraSummary: {
    totalIssues: number;
    openIssues: number;
    overdueIssues: number;
    dueSoonIssues: number;
    completionRate: number;
  };
  dataSources: string[];
  privacyNotice: string;
  createdAt: string;
}

export interface DashboardResponse {
  kpis: {
    teamMembers: number;
    activeWorkloadPercent: number;
    afterHoursPercent: number;
    meetingLoadHours: number;
    openTasks: number;
    emergingRiskPatterns: number;
  };
  charts: {
    riskTrend: { week: string; dateLabel: string; compositeRisk: number; benchmark: number }[];
    workloadTrend: { week: string; openTasks: number; completedTasks: number; averageWorkload: number }[];
    afterHoursTrend: { week: string; normalHours: number; afterHours: number }[];
    meetingTrend: { week: string; meetingCount: number; totalMeetingHours: number; avgMeetingDuration: number }[];
    sentimentTrend: { week: string; positive: number; neutral: number; negative: number }[];
  };
  recentAlerts: Alert[];
  recentEmailReports?: EmailReportEvent[];
  recentEmails?: any[];
  selectedTeam: { id: string; name: string } | null;
  poller?: {
    isRunning: boolean;
    intervalSeconds: number;
    isGmailConnected: boolean;
    lastPollStatus?: string;
    statusNote?: string;
    status?: string;
    authUrl?: string | null;
    monitoredMailbox?: string;
    monitoredEmployeeEmail?: string;
    details?: {
      hasCredentials: boolean;
      hasTokens: boolean;
      hasAccessToken: boolean;
      hasRefreshToken: boolean;
      isExpired: boolean;
      lastError: string | null;
    };
  };
  meta: {
    range: string;
    privacyDisclaimer: string;
    dataSource?: string;
    isLiveMode?: boolean;
    dataSufficiency?: string;
  };
}

