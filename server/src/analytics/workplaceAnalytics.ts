import { WorkplaceRecord } from '../data/workplaceDataService.js';
import { extractFeatureVector, aggregateFeatureVector, FEATURE_NAMES } from './featureEngineering.js';
import { IsolationForest } from './isolationForest.js';
import { getActiveDataProvider, NormalizedWorkplaceData } from './dataProvider.js';
import { alertRepository, riskRepository, teamRepository } from '../repositories/index.js';
import { envConfig } from '../config/supabase.js';

export interface ComprehensiveAnalytics {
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
  recentAlerts: any[];
  selectedTeam: { id: string; name: string } | null;
  meta: {
    range: string;
    privacyDisclaimer: string;
    dataSource: string;
    isLiveMode: boolean;
    dataSufficiency: 'SUFFICIENT_DATA' | 'INSUFFICIENT_DATA';
    sentimentAvailable: boolean;
  };
}

export interface RiskAnalysisDetails {
  teamId: string;
  teamName: string;
  anomalyScore: number;
  isAnomaly: boolean;
  anomalyStatus: string;
  persistenceWeeks: number;
  contributingFeatures: {
    featureName: string;
    code: string;
    currentValue: number;
    baselineValue: number;
    deviationPercent: number;
    impactScore: number;
    explanation: string;
  }[];
  baselineComparison: string;
  privacyNotice: string;
  dataSource: string;
  compositeScore: number;
  riskLevel: 'LOW' | 'MODERATE' | 'HIGH';
  statusText: string;
  recommendedAction: string;
  jdrBalance: {
    demandsScore: number;
    resourcesScore: number;
    recoveryBufferPercent: number;
  };
  dataSufficiency: 'SUFFICIENT_DATA' | 'INSUFFICIENT_DATA';
  isLiveMode: boolean;
}

class WorkplaceAnalyticsService {
  private iForest: IsolationForest;

  constructor() {
    this.iForest = new IsolationForest(60, 32);
  }

  private trainModel(records: WorkplaceRecord[]) {
    if (records.length === 0) return;

    // Baseline: early weeks (Week 1 & 2) or entire available set
    const baselineRecords = records.filter((r) => r.week === 'Week 1' || r.week === 'Week 2');
    const trainingVectors = (baselineRecords.length > 0 ? baselineRecords : records).map(extractFeatureVector);
    this.iForest.fit(trainingVectors);
  }

  public async getDashboardAnalytics(teamId?: string, department?: string, range?: string): Promise<ComprehensiveAnalytics> {
    const dataProvider = getActiveDataProvider();
    const normalizedData: NormalizedWorkplaceData = await dataProvider.getWorkplaceData(teamId, department);
    const { records, isDemo, dataSourceName, dataSufficiency, sentimentAvailable } = normalizedData;

    // Fallback for empty database in live mode
    if (records.length === 0) {
      return {
        kpis: {
          teamMembers: 0,
          activeWorkloadPercent: 0,
          afterHoursPercent: 0,
          meetingLoadHours: 0,
          openTasks: 0,
          emergingRiskPatterns: 0,
        },
        charts: {
          riskTrend: [],
          workloadTrend: [],
          afterHoursTrend: [],
          meetingTrend: [],
          sentimentTrend: [],
        },
        recentAlerts: [],
        selectedTeam: teamId && teamId !== 'all' ? { id: teamId, name: teamId } : null,
        meta: {
          range: range || 'No Data Recorded',
          privacyDisclaimer: 'Privacy Engine online. Individual communications are never collected or monitored.',
          dataSource: dataSourceName,
          isLiveMode: !isDemo,
          dataSufficiency: 'INSUFFICIENT_DATA',
          sentimentAvailable: false,
        },
      };
    }

    // Determine unique members directly from database team/employee counts
    let teamMembers = 0;
    try {
      if (teamId && teamId.toLowerCase() !== 'all') {
        const dbTeam = await teamRepository.getTeamById(teamId);
        teamMembers = dbTeam ? Number(dbTeam.member_count) : 0;
      } else {
        const allTeams = await teamRepository.getAllTeams(department);
        teamMembers = allTeams.reduce((sum, t) => sum + Number(t.member_count || 0), 0);
      }
    } catch {
      // Fallback to record-level uniqueness if database query fails
    }
    if (teamMembers === 0) {
      const uniqueMembers = new Set(records.map((r) => r.employee_id));
      teamMembers = uniqueMembers.size;
    }

    // Weeks calculation based on range
    const allWeeks = Array.from(new Set(records.map((r) => r.week))).sort((a, b) => {
      const numA = parseInt(a.replace(/\D/g, '') || '0', 10);
      const numB = parseInt(b.replace(/\D/g, '') || '0', 10);
      return numA - numB;
    });

    let weeks = allWeeks;
    if (range) {
      const rLower = range.toLowerCase();
      if (rLower.includes('7 days') || rLower.includes('7')) {
        // Last 1-2 weeks (7-14 day window)
        weeks = allWeeks.slice(-2);
      } else if (rLower.includes('30 days') || rLower.includes('30')) {
        // Last 4-5 weeks (30 day window)
        weeks = allWeeks.slice(-4);
      } else if (rLower.includes('90 days') || rLower.includes('90') || rLower.includes('quarter')) {
        // All weeks in quarter (up to 12 weeks)
        weeks = allWeeks;
      }
    }

    if (weeks.length === 0) weeks = allWeeks;

    const calcRecords = records.filter((r) => weeks.includes(r.week));
    const latestWeek = weeks[weeks.length - 1];
    const latestRecords = records.filter((r) => r.week === latestWeek);
    const activeSampleRecords = latestRecords.length > 0 ? latestRecords : calcRecords;

    // Active workload %
    const avgWorkHours = activeSampleRecords.reduce((acc, r) => acc + r.work_hours, 0) / (activeSampleRecords.length || 1);
    const activeWorkloadPercent = Math.min(100, Math.round((avgWorkHours / 40) * 65));

    // After hours %
    const avgAfterHours = calcRecords.reduce((acc, r) => acc + r.after_hours_activity, 0) / (calcRecords.length || 1);
    const afterHoursPercent = Math.round(avgAfterHours);

    // Meeting hours
    const avgMeetingHours = calcRecords.reduce((acc, r) => acc + r.meeting_duration_hours, 0) / (calcRecords.length || 1);
    const meetingLoadHours = Number(avgMeetingHours.toFixed(1));

    // Open tasks - active sprint backlog from active sample records (latest week)
    const openTasks = activeSampleRecords.reduce((acc, r) => acc + Math.max(0, r.tasks_assigned - r.tasks_completed), 0);

    // Fit model on baseline
    this.trainModel(records);

    // Emerging risk patterns count
    let emergingRiskPatterns = 0;
    weeks.forEach((w) => {
      const weekRecs = records.filter((r) => r.week === w);
      if (weekRecs.length > 0) {
        const vec = aggregateFeatureVector(weekRecs);
        const score = this.iForest.predictScore(vec, records.length);
        if (score > 0.60) {
          emergingRiskPatterns++;
        }
      }
    });

    // Generate weekly trends
    const riskTrend: ComprehensiveAnalytics['charts']['riskTrend'] = [];
    const workloadTrend: ComprehensiveAnalytics['charts']['workloadTrend'] = [];
    const afterHoursTrend: ComprehensiveAnalytics['charts']['afterHoursTrend'] = [];
    const meetingTrend: ComprehensiveAnalytics['charts']['meetingTrend'] = [];
    const sentimentTrend: ComprehensiveAnalytics['charts']['sentimentTrend'] = [];

    const dateLabels: Record<string, string> = {
      'Week 1': 'Sep 01',
      'Week 2': 'Sep 08',
      'Week 3': 'Sep 15',
      'Week 4': 'Sep 22',
      'Week 5': 'Sep 29',
      'Week 6': 'Oct 06',
    };

    weeks.forEach((w) => {
      const wRecs = records.filter((r) => r.week === w);
      if (wRecs.length === 0) return;

      const wOpen = wRecs.reduce((acc, r) => acc + (r.tasks_assigned - r.tasks_completed), 0);
      const wCompleted = wRecs.reduce((acc, r) => acc + r.tasks_completed, 0);
      const wAvgHours = wRecs.reduce((acc, r) => acc + r.work_hours, 0) / wRecs.length;
      const wWorkloadPct = Math.min(100, Math.round((wAvgHours / 40) * 65));

      workloadTrend.push({
        week: w,
        openTasks: Math.max(0, wOpen),
        completedTasks: wCompleted,
        averageWorkload: wWorkloadPct,
      });

      const wAfter = Math.round(wRecs.reduce((acc, r) => acc + r.after_hours_activity, 0) / wRecs.length);
      afterHoursTrend.push({
        week: w,
        normalHours: 100 - wAfter,
        afterHours: wAfter,
      });

      const wMtgCount = Math.round(wRecs.reduce((acc, r) => acc + r.meeting_count, 0) / wRecs.length);
      const wMtgHours = Number((wRecs.reduce((acc, r) => acc + r.meeting_duration_hours, 0) / wRecs.length).toFixed(1));
      const wAvgMtgDuration = wMtgCount > 0 ? Math.round((wMtgHours / wMtgCount) * 60) : 45;

      meetingTrend.push({
        week: w,
        meetingCount: wMtgCount,
        totalMeetingHours: wMtgHours,
        avgMeetingDuration: wAvgMtgDuration,
      });

      const wVec = aggregateFeatureVector(wRecs);
      const wAnomalyScore = this.iForest.predictScore(wVec, records.length);
      const wComposite = Math.min(100, Math.round(wAnomalyScore * 75 + (wAfter / 100) * 25));

      riskTrend.push({
        week: w,
        dateLabel: dateLabels[w] || w,
        compositeRisk: wComposite,
        benchmark: 40,
      });

      let negPct = Math.round(wRecs.reduce((acc, r) => acc + r.sentiment_negative, 0) / wRecs.length);
      if (!sentimentAvailable) {
        negPct = 0;
      }
      const neuPct = 25;
      const posPct = Math.max(0, 100 - negPct - neuPct);

      sentimentTrend.push({
        week: w,
        positive: posPct,
        neutral: neuPct,
        negative: negPct,
      });
    });

    // Recent alerts: In live mode query alertRepository; in demo mode provide verified synthetic alerts
    let recentAlerts: any[] = [];
    if (!isDemo) {
      try {
        const dbAlerts = await alertRepository.getAlerts({ teamId: teamId || undefined });
        recentAlerts = dbAlerts.slice(0, 5).map((a) => ({
          id: a.id,
          title: a.title,
          teamId: a.team_id,
          teamName: a.team_id,
          indicator: a.indicator,
          severity: a.severity,
          date: a.date,
          status: a.status,
          explanation: a.explanation,
          baselineComparison: a.baseline_comparison || '',
          recommendedAction: a.recommended_action || '',
          sustainedWeeks: a.sustained_weeks || 1,
          contributingFactors: a.contributing_factors || [],
        }));
      } catch (err) {
        console.error('[WorkplaceAnalytics] Error fetching live alerts:', err);
      }
    } else {
      recentAlerts = [
        {
          id: 'alt_syn_01',
          title: 'Elevated After-Hours Activity Signal',
          teamId: teamId || 'team_eng',
          teamName: teamId === 'team_prod' ? 'Product Management' : teamId === 'team_des' ? 'Product Design' : 'Engineering',
          indicator: 'After-Hours Activity',
          severity: 'HIGH',
          date: '2026-09-22',
          status: 'active',
          explanation: 'Workplace activity after standard hours exceeded baseline thresholds for 3 consecutive weeks.',
          baselineComparison: '+19% above historical 4-week moving baseline',
          recommendedAction: 'Review task intake and milestone scope to ensure work-rest balance.',
          sustainedWeeks: 3,
          contributingFactors: ['After-Hours Activity', 'Deadline Pressure'],
        },
        {
          id: 'alt_syn_02',
          title: 'High Meeting Density Signal',
          teamId: teamId || 'team_prod',
          teamName: teamId === 'team_eng' ? 'Engineering' : 'Product Management',
          indicator: 'Meeting Hours Concentration',
          severity: 'MODERATE',
          date: '2026-09-20',
          status: 'in_review',
          explanation: 'Synchronous meeting load reached 24 hours/week per person, reducing deep focus time.',
          baselineComparison: '+3.4 hrs vs 15.2 hrs baseline',
          recommendedAction: 'Consolidate recurring team status meetings into asynchronous updates.',
          sustainedWeeks: 2,
          contributingFactors: ['Meeting Duration', 'Task Backlog'],
        },
      ];
    }

    const teamNames: Record<string, string> = {
      team_eng: 'Engineering',
      team_prod: 'Product Management',
      team_des: 'Product Design',
      team_data: 'Data & Analytics',
    };

    return {
      kpis: {
        teamMembers,
        activeWorkloadPercent,
        afterHoursPercent,
        meetingLoadHours,
        openTasks,
        emergingRiskPatterns,
      },
      charts: {
        riskTrend,
        workloadTrend,
        afterHoursTrend,
        meetingTrend,
        sentimentTrend,
      },
      recentAlerts,
      selectedTeam: teamId && teamId !== 'all' ? { id: teamId, name: teamNames[teamId] || teamId } : null,
      meta: {
        range: 'Last 6 Weeks',
        privacyDisclaimer:
          'Analytics use synthetic workplace activity data for this prototype and do not diagnose medical burnout. Individual communications are never collected or monitored.',
        dataSource: dataSourceName,
        isLiveMode: !isDemo,
        dataSufficiency,
        sentimentAvailable,
      },
    };
  }

  public async getRiskAnalysis(teamId?: string): Promise<RiskAnalysisDetails> {
    const targetTeam = teamId && teamId.toLowerCase() !== 'all' ? teamId : 'team_eng';
    const dataProvider = getActiveDataProvider();
    const { records, isDemo, dataSourceName, dataSufficiency } = await dataProvider.getWorkplaceData(targetTeam);

    const teamNames: Record<string, string> = {
      team_eng: 'Core Engineering',
      team_prod: 'Product Management',
      team_des: 'Product Design',
      team_data: 'Data Analytics',
      team_qa: 'Quality Assurance',
      team_devops: 'Cloud & DevOps',
      team_sales: 'Enterprise Sales',
    };
    const teamName = teamNames[targetTeam] || targetTeam;

    if (records.length === 0) {
      return {
        teamId: targetTeam,
        teamName,
        anomalyScore: 0.1,
        isAnomaly: false,
        anomalyStatus: 'Insufficient Data for Risk Analysis',
        persistenceWeeks: 0,
        contributingFeatures: [],
        baselineComparison: 'No historical records available in database.',
        privacyNotice: 'Analytics use privacy-first aggregate metadata and do not diagnose medical burnout.',
        dataSource: dataSourceName,
        compositeScore: 0,
        riskLevel: 'LOW',
        statusText: 'Awaiting sufficient telemetry records.',
        recommendedAction: 'Connect integrations or record workplace activity telemetry.',
        jdrBalance: { demandsScore: 0, resourcesScore: 0, recoveryBufferPercent: 50 },
        dataSufficiency: 'INSUFFICIENT_DATA',
        isLiveMode: !isDemo,
      };
    }

    // Baseline: Week 1 & 2
    const baselineRecs = records.filter((r) => r.week === 'Week 1' || r.week === 'Week 2');
    const baselineVec = aggregateFeatureVector(baselineRecs.length > 0 ? baselineRecs : records);

    // Current: Week 5 & 6 (or latest)
    const currentRecs = records.filter((r) => r.week === 'Week 5' || r.week === 'Week 6');
    const currentVec = aggregateFeatureVector(currentRecs.length > 0 ? currentRecs : records);

    // Train Isolation Forest on baseline
    this.trainModel(records);

    // Anomaly score
    const anomalyScore = this.iForest.predictScore(currentVec, records.length);
    const isAnomaly = anomalyScore >= 0.65;
    const anomalyStatus = isAnomaly
      ? 'Elevated Workload Anomaly Detected'
      : anomalyScore >= 0.5
      ? 'Moderate Pattern Variance'
      : 'Baseline Pattern Normal';

    // Calculate feature deviations
    const featureCodes = [
      'WORK_HOURS',
      'AFTER_HOURS',
      'MEETING_COUNT',
      'MEETING_HOURS',
      'TASKS_ASSIGNED',
      'TASKS_COMPLETED',
      'COMMUNICATION_COUNT',
      'DEADLINE_PRESSURE',
      'SENTIMENT_NEGATIVE',
    ];

    const explanations: Record<string, string> = {
      WORK_HOURS: 'Weekly work hours variance reflects overall time commitment.',
      AFTER_HOURS: 'Proportion of work conducted after 18:00 or on weekends signals recovery encroachment.',
      MEETING_COUNT: 'Total count of scheduled meetings throughout the week.',
      MEETING_HOURS: 'Hours occupied by synchronous meetings reduces uninterrupted focus time.',
      TASKS_ASSIGNED: 'Volume of work incoming relative to capacity.',
      TASKS_COMPLETED: 'Task completion rate relative to assignments reflects throughput capacity.',
      COMMUNICATION_COUNT: 'High communication frequency delta can indicate fragmented attention.',
      DEADLINE_PRESSURE: 'Concentration of approaching deadlines drives acute stress periods.',
      SENTIMENT_NEGATIVE: 'Simulated prototype metric indicating communication sentiment variance.',
    };

    const contributingFeatures = FEATURE_NAMES.map((name, idx) => {
      const baseVal = baselineVec[idx] || 0.1;
      const curVal = currentVec[idx] || 0;
      const dev = Math.round(((curVal - baseVal) / (baseVal || 1)) * 100);
      const impactScore = Math.min(10, Math.max(1, Math.round(Math.abs(dev) / 10)));

      return {
        featureName: name,
        code: featureCodes[idx],
        currentValue: curVal,
        baselineValue: baseVal,
        deviationPercent: dev,
        impactScore,
        explanation: explanations[featureCodes[idx]] || 'Analyzed work-pattern factor.',
      };
    }).sort((a, b) => b.deviationPercent - a.deviationPercent);

    // Persistence calculation
    let persistenceWeeks = 1;
    const weeks = Array.from(new Set(records.map((r) => r.week))).sort();
    for (let i = weeks.length - 1; i >= 0; i--) {
      const wRecs = records.filter((r) => r.week === weeks[i]);
      const wVec = aggregateFeatureVector(wRecs);
      const wScore = this.iForest.predictScore(wVec, records.length);
      if (wScore >= 0.60) {
        if (i < weeks.length - 1) persistenceWeeks++;
      } else {
        break;
      }
    }

    // Composite risk score
    const afterHoursIdx = 1;
    const meetingHoursIdx = 3;
    const deadlinePressureIdx = 7;

    const afterHoursDev = Math.max(0, contributingFeatures.find((f) => f.code === 'AFTER_HOURS')?.deviationPercent || 0);
    const deadlineDev = Math.max(0, contributingFeatures.find((f) => f.code === 'DEADLINE_PRESSURE')?.deviationPercent || 0);

    const compositeScore = Math.min(
      95,
      Math.max(15, Math.round(anomalyScore * 60 + (afterHoursDev / 100) * 20 + (deadlineDev / 100) * 20))
    );

    const riskLevel: 'LOW' | 'MODERATE' | 'HIGH' =
      compositeScore >= 70 ? 'HIGH' : compositeScore >= 45 ? 'MODERATE' : 'LOW';

    const statusText =
      riskLevel === 'HIGH'
        ? 'High Anomaly Signal — Workload Rebalancing Strongly Recommended'
        : riskLevel === 'MODERATE'
        ? 'Moderate Workload Elevation — Monitor Meeting Density & Overtime'
        : 'Workload Balance Stable Within Normal Baseline';

    const recommendedAction =
      riskLevel === 'HIGH'
        ? 'Review milestone deadlines, implement meeting-free focus days, and rebalance sprint deliverables.'
        : riskLevel === 'MODERATE'
        ? 'Consolidate recurring status meetings and monitor after-hours communication frequency.'
        : 'Maintain current cadence and weekly recovery buffers.';

    const demandsScore = Math.min(100, Math.round(compositeScore * 0.8 + 15));
    const resourcesScore = Math.max(20, Math.round(100 - demandsScore * 0.7));
    const recoveryBufferPercent = Math.max(5, 100 - demandsScore);

    // If live mode, persist the results and auto-create alert if HIGH
    if (!isDemo) {
      try {
        const savedRisk = await riskRepository.saveRiskResult({
          team_id: targetTeam,
          period_week: weeks[weeks.length - 1] || 'Current',
          composite_score: compositeScore,
          risk_level: riskLevel,
          persistence_weeks: persistenceWeeks,
          jdr_demands_score: demandsScore,
          jdr_resources_score: resourcesScore,
          recovery_buffer_percent: recoveryBufferPercent,
          data_sufficiency: dataSufficiency,
          recommended_action: recommendedAction,
        });

        await riskRepository.saveAnomalyResult({
          team_id: targetTeam,
          period_week: weeks[weeks.length - 1] || 'Current',
          anomaly_score: Number(anomalyScore.toFixed(4)),
          is_anomaly: isAnomaly,
          anomaly_status: anomalyStatus,
          contributing_factors: contributingFeatures,
          why_flagged: [
            isAnomaly
              ? `Unusual workplace activity pattern detected by Isolation Forest (Anomaly Score: ${anomalyScore.toFixed(2)}).`
              : 'Workplace activity patterns remain within historical baseline parameters.',
            `${contributingFeatures[0]?.featureName || 'Activity'} elevated by ${contributingFeatures[0]?.deviationPercent || 0}% compared to baseline.`,
          ],
        });

        if (riskLevel === 'HIGH' && isAnomaly) {
          await alertRepository.createAlert({
            id: `alt_live_${targetTeam}_${Date.now()}`,
            title: `Elevated Work-Pattern Risk Signal: ${teamName}`,
            team_id: targetTeam,
            risk_result_id: savedRisk.id,
            indicator: contributingFeatures[0]?.featureName || 'Workload Anomaly',
            severity: 'HIGH',
            status: 'active',
            explanation: `Isolation forest anomaly score reached ${anomalyScore.toFixed(2)} with sustained elevated after-hours activity.`,
            baseline_comparison: `+${contributingFeatures[0]?.deviationPercent || 0}% vs historical moving baseline`,
            recommended_action: recommendedAction,
            sustained_weeks: persistenceWeeks,
            contributing_factors: [contributingFeatures[0]?.featureName, contributingFeatures[1]?.featureName].filter(Boolean) as string[],
            date: new Date().toISOString().split('T')[0],
          });
        }
      } catch (err: any) {
        console.error('[WorkplaceAnalytics] Error persisting risk results in DB:', err.message);
      }
    }

    return {
      teamId: targetTeam,
      teamName,
      anomalyScore: Number(anomalyScore.toFixed(2)),
      isAnomaly,
      anomalyStatus,
      persistenceWeeks,
      contributingFeatures,
      baselineComparison: `Current period vs Week 1-2 baseline across ${records.length} activity samples`,
      privacyNotice:
        'Analytics use synthetic workplace activity data for this prototype and do not diagnose medical burnout. Individual communications are never collected or analyzed.',
      dataSource: dataSourceName,
      compositeScore,
      riskLevel,
      statusText,
      recommendedAction,
      jdrBalance: {
        demandsScore,
        resourcesScore,
        recoveryBufferPercent,
      },
      dataSufficiency,
      isLiveMode: !isDemo,
    };
  }
}

export const workplaceAnalytics = new WorkplaceAnalyticsService();
