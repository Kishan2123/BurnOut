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

export type JiraDeadlineStatus = 'Overdue' | 'Due Soon' | 'Upcoming' | 'Completed' | 'No Due Date';

export interface JiraTaskDetail {
  issueKey: string;
  title: string;
  description: string | null;
  status: string;
  priority: string | null;
  assignee: string | null;
  assigneeAccountId: string | null;
  employeeCode: string | null;
  createdDate: string | null;
  dueDate: string | null;
  deadlineStatus: JiraDeadlineStatus;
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
    completedIssues?: number;
    overdueIssues: number;
    dueSoonIssues: number;
    completionRate: number;
    deadlinePressure?: number;
    jiraAccountId?: string;
    projectKey?: string;
  };
  jiraTasks?: JiraTaskDetail[];
  jiraTaskScope?: string;
  jiraDueSoonWindowDays?: number;
  jiraUnavailableReason?: string | null;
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

export interface ReceivedEmailEvent {
  gmailMessageId: string;
  threadId?: string | null;
  senderEmail: string;
  recipientEmail: string | null;
  subject: string;
  receivedAt: string;
  employeeName: string | null;
  employeeCode: string | null;
  teamId: string | null;
  isAfterHours: boolean;
  timingClassification: 'After-hours' | 'During working hours';
  processingStatus: 'Analyzed' | 'Received' | 'Processing';
}

export interface InternalMessage {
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

export interface CommunicationAnalytics {
  teamId: string;
  teamName: string;
  range?: string;
  emailVolume: {
    totalEmailsWeekly: number;
    totalEmails?: number;
    workingHoursCount?: number;
    afterHoursCount?: number;
    afterHoursEmailPercent: number;
    afterHoursDeltaVsBaseline: number;
    avgResponseLatencyHours: number;
  };
  receivedEmails?: ReceivedEmailEvent[];
  meetings?: {
    meetingsPerWeek: number;
    totalMeetingHours: number;
    avgDurationMinutes: number;
    backToBackCount: number;
    meetingLoadIndex: number;
  } | null;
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
    totalEvents?: number;
  }[];
  poller?: {
    isRunning: boolean;
    intervalSeconds: number;
    isGmailConnected: boolean;
    status: string;
    statusNote: string;
    lastPollTimestamp: string | null;
    lastPollStatus: string;
    monitoredMailbox: string;
    monitoredEmployeeEmail: string;
  };
  isLiveMode?: boolean;
  dataSource?: string;
  privacyAssurance?: string;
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
  jiraTasks?: JiraTaskDetail[];
  jiraTaskScope?: string;
  jiraDueSoonWindowDays?: number;
  jiraUnavailableReason?: string | null;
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
    completedIssues?: number;
    overdueIssues: number;
    dueSoonIssues: number;
    completionRate: number;
    deadlinePressure?: number;
    jiraAccountId?: string;
    projectKey?: string;
  };
  jiraTasks?: JiraTaskDetail[];
  jiraTaskScope?: string;
  jiraDueSoonWindowDays?: number;
  jiraUnavailableReason?: string | null;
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
  jira?: {
    configured: boolean;
    connected: boolean;
    status: string;
    statusNote: string;
    lastSyncAt: string | null;
    projectKey: string;
    projectName: string | null;
    mappedEmployee: {
      employeeCode: string;
      jiraAccountId: string;
      displayName: string;
      email: string;
    } | null;
    projectMetrics: {
      totalIssues: number;
      openIssues: number;
      completedIssues: number;
      overdueIssues: number;
      dueSoonIssues: number;
      completionRate: number;
      deadlinePressure: number;
      cycleTimeDays: number;
      sprintVelocity: number;
      dataSufficiency: 'SUFFICIENT_DATA' | 'INSUFFICIENT_DATA';
      statusNote: string;
    };
    employeeMetrics: {
      totalIssues: number;
      openIssues: number;
      completedIssues: number;
      overdueIssues: number;
      dueSoonIssues: number;
      completionRate: number;
      deadlinePressure: number;
      cycleTimeDays: number;
      sprintVelocity: number;
      dataSufficiency: 'SUFFICIENT_DATA' | 'INSUFFICIENT_DATA';
      statusNote: string;
    };
    issues: {
      issueKey: string;
      summary: string;
      status: string;
      priority?: string;
      assigneeAccountId: string | null;
      employeeCode: string | null;
      createdDate: string | null;
      dueDate: string | null;
      isOverdue: boolean;
    }[];
  };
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
    isJiraConnected?: boolean;
    databaseError?: string | null;
  };
}

