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
  sentimentScore: number; // 0 - 100
  riskLevel: 'LOW' | 'MODERATE' | 'HIGH';
  compositeRiskScore: number; // 0 - 100
  anomalyScore: number; // 0.0 - 1.0
  activeAlertsCount: number;
}

export interface WeeklyDataPoint {
  week: string; // e.g. "Week 1"
  dateLabel: string; // e.g. "Sep 01"
  compositeRisk: number;
  openTasks: number;
  completedTasks: number;
  workloadPercent: number;
  normalHoursActivity: number; // e.g. hours or %
  afterHoursActivity: number; // %
  meetingCount: number;
  meetingHours: number;
  avgMeetingDuration: number; // minutes
  sentimentPositive: number; // %
  sentimentNeutral: number; // %
  sentimentNegative: number; // %
}

export interface ContributingFactor {
  factor: string;
  code: string;
  contributionPercent: number; // e.g. +31%
  deltaValue: string;
  baselineDiff: string;
  impactScore: number; // for SHAP bar (-100 to +100)
  jdrCategory: 'Job Demand' | 'Resource Deficit' | 'Recovery Factor';
  explanation: string;
}

export interface RiskAnalysisResult {
  teamId: string;
  teamName: string;
  riskLevel: 'LOW' | 'MODERATE' | 'HIGH';
  compositeScore: number; // 0-100
  isolationForestScore: number; // 0.00 - 1.00
  isAnomaly: boolean;
  statusText: string;
  historicalComparison: string;
  persistenceWeeks: number;
  contributingFactors: ContributingFactor[];
  whyFlagged: string[];
  recommendedAction: string;
  jdrBalance: {
    demandsScore: number; // 0-100
    resourcesScore: number; // 0-100
    recoveryBufferPercent: number;
  };
  privacyNotice: string;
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
}

export interface CommunicationAnalytics {
  teamId: string;
  teamName: string;
  emailVolume: {
    totalEmailsWeekly: number;
    afterHoursEmailPercent: number;
    afterHoursDeltaVsBaseline: number; // e.g. +18%
    avgResponseLatencyHours: number;
  };
  meetings: {
    meetingsPerWeek: number;
    totalMeetingHours: number;
    avgDurationMinutes: number;
    backToBackCount: number;
    meetingLoadIndex: number; // 0-100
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
  id: string;
  type: 'weekly' | 'monthly' | 'quarterly';
  title: string;
  period: string;
  generatedAt: string;
  generatedBy: string;
  executiveSummary: string;
  teamHighlights: {
    teamName: string;
    riskLevel: 'LOW' | 'MODERATE' | 'HIGH';
    workloadChange: string;
    afterHoursChange: string;
    statusSummary: string;
  }[];
  privacySummary: string;
  stats: {
    totalTeams: number;
    teamsWithElevatedRisks: number;
    avgWorkloadPercent: number;
    avgAfterHoursPercent: number;
    avgMeetingHours: number;
  };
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
