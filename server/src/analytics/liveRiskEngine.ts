import { IsolationForest } from './isolationForest.js';
import { computeLiveFeaturesForEmployee, LiveFeatureVectorResult } from './liveFeatureEngineering.js';
import { alertRepository } from '../repositories/alertRepository.js';
import { riskRepository } from '../repositories/riskRepository.js';

export interface LiveRiskAssessmentResult {
  anomalyScore: number;
  isAnomaly: boolean;
  anomalyStatus: 'ELEVATED_WORK_PATTERN_ANOMALY' | 'NORMAL_VARIATION' | 'INSUFFICIENT_DATA';
  riskLevel: 'LOW' | 'MODERATE' | 'HIGH';
  compositeRiskScore: number;
  indicatorText: string;
  dataSufficiency: 'SUFFICIENT_DATA' | 'INSUFFICIENT_DATA';
  whyFlagged: string[];
  contributingFactors: { factor: string; contributionPercent: number }[];
  persistenceWeeks: number;
  recommendedAction: string;
  evaluatedAt: string;
}

export class LiveRiskEngine {
  private isolationForest: IsolationForest;
  private baselineTrained: boolean = false;

  constructor() {
    this.isolationForest = new IsolationForest(60, 64);
    this.trainBaselineModel();
  }

  private trainBaselineModel() {
    // Baseline distribution of typical work patterns:
    // [workloadDev%, afterHours%, meetingHours, deadlineRatio%, velocityDelta%, sentiment%]
    const baselineSamples: number[][] = [
      [0.0, 5.0, 8.0, 15.0, 0.0, 0.0],
      [5.0, 8.0, 10.0, 20.0, 5.0, 0.0],
      [-5.0, 4.0, 6.0, 10.0, -2.0, 0.0],
      [2.0, 6.0, 12.0, 25.0, 1.0, 0.0],
      [8.0, 10.0, 14.0, 30.0, 4.0, 0.0],
      [-2.0, 7.0, 9.0, 18.0, -1.0, 0.0],
      [3.0, 5.0, 11.0, 22.0, 2.0, 0.0],
      [10.0, 12.0, 15.0, 35.0, 8.0, 0.0],
      [1.0, 6.0, 7.0, 12.0, 0.0, 0.0],
      [4.0, 9.0, 13.0, 28.0, 3.0, 0.0],
    ];

    this.isolationForest.fit(baselineSamples);
    this.baselineTrained = true;
  }

  public async evaluateEmployee(employeeId?: string, teamId: string = 'team_eng'): Promise<LiveRiskAssessmentResult> {
    const liveFeatureData: LiveFeatureVectorResult = await computeLiveFeaturesForEmployee(employeeId, teamId);

    if (liveFeatureData.dataSufficiency === 'INSUFFICIENT_DATA') {
      return {
        anomalyScore: 0.15,
        isAnomaly: false,
        anomalyStatus: 'INSUFFICIENT_DATA',
        riskLevel: 'LOW',
        compositeRiskScore: 20,
        indicatorText: 'Insufficient telemetry data. Live Gmail or Jira connection is pending.',
        dataSufficiency: 'INSUFFICIENT_DATA',
        whyFlagged: [
          'Live data stream not fully connected.',
          ...liveFeatureData.missingSources.map((s) => `Awaiting data stream from: ${s}`),
        ],
        contributingFactors: [],
        persistenceWeeks: 0,
        recommendedAction: 'Connect Gmail via OAuth and configure Jira Cloud credentials to stream live workload signals.',
        evaluatedAt: new Date().toISOString(),
      };
    }

    // Run custom Isolation Forest on the 6-dimensional feature vector
    const score = this.isolationForest.predictScore(liveFeatureData.features, 50);
    const m = liveFeatureData.metrics;

    const whyFlagged: string[] = [];
    const factors: { factor: string; contributionPercent: number }[] = [];

    if (m.afterHoursRatio > 20) {
      whyFlagged.push(`After-hours email communication ratio reached ${m.afterHoursRatio}%`);
      factors.push({ factor: 'After-Hours Email Ratio', contributionPercent: Math.min(45, m.afterHoursRatio) });
    }

    if (m.deadlineConcentrationRatio > 40) {
      whyFlagged.push(`Elevated task deadline concentration at ${m.deadlineConcentrationRatio}%`);
      factors.push({ factor: 'Deadline Concentration', contributionPercent: Math.min(35, m.deadlineConcentrationRatio / 2) });
    }

    if (m.workloadDeviationPercent > 15) {
      whyFlagged.push(`Estimated workload exceeds standard baseline by ${m.workloadDeviationPercent}%`);
      factors.push({ factor: 'Workload Deviation', contributionPercent: Math.min(30, m.workloadDeviationPercent) });
    }

    if (factors.length === 0) {
      factors.push({ factor: 'Balanced Routine Cadence', contributionPercent: 100 });
    } else {
      const sum = factors.reduce((s, f) => s + f.contributionPercent, 0);
      factors.forEach((f) => {
        f.contributionPercent = Math.round((f.contributionPercent / sum) * 100);
      });
    }

    const isAnomaly = score > 0.65;
    const compositeRiskScore = Math.round(score * 100);
    const riskLevel: 'LOW' | 'MODERATE' | 'HIGH' =
      score >= 0.70 ? 'HIGH' : score >= 0.50 ? 'MODERATE' : 'LOW';

    const indicatorText = isAnomaly
      ? 'Elevated workload-risk indicator detected based on after-hours email and task deadline concentration.'
      : 'Normal work-pattern variation within organizational baselines.';

    const recommendedAction = isAnomaly
      ? 'Consider redistributing pending sprint tickets and reviewing after-hours communication expectations.'
      : 'Maintain current cadence and weekly check-ins.';

    // If high anomaly is confirmed, create persistent alert in Supabase
    if (isAnomaly) {
      try {
        await alertRepository.createAlert({
          id: `alt_live_${Date.now()}`,
          title: 'Elevated Workload & After-Hours Pattern Indicator',
          team_id: teamId,
          employee_id: employeeId,
          indicator: 'ELEVATED_WORKLOAD_TELEMETRY',
          severity: riskLevel,
          status: 'active',
          explanation: whyFlagged.join('. ') || 'Elevated anomaly score across email and task telemetry.',
          baseline_comparison: `Workload deviation: +${m.workloadDeviationPercent}% vs standard 40h baseline.`,
          recommended_action: recommendedAction,
          sustained_weeks: 1,
          contributing_factors: whyFlagged,
          date: new Date().toISOString().split('T')[0],
        });
      } catch (err: any) {
        console.warn('[LiveRiskEngine] Alert creation notice:', err.message);
      }
    }

    return {
      anomalyScore: score,
      isAnomaly,
      anomalyStatus: isAnomaly ? 'ELEVATED_WORK_PATTERN_ANOMALY' : 'NORMAL_VARIATION',
      riskLevel,
      compositeRiskScore,
      indicatorText,
      dataSufficiency: 'SUFFICIENT_DATA',
      whyFlagged,
      contributingFactors: factors,
      persistenceWeeks: isAnomaly ? 1 : 0,
      recommendedAction,
      evaluatedAt: new Date().toISOString(),
    };
  }
}

export const liveRiskEngine = new LiveRiskEngine();
