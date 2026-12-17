import { Router } from 'express';
import { liveEventService } from '../services/liveEventService.js';
import { workplaceAnalytics } from '../analytics/workplaceAnalytics.js';
import { teamRepository } from '../repositories/index.js';
import { envConfig, isSupabaseConfigured, getSupabaseAdminClient } from '../config/supabase.js';
import { jiraProvider } from '../integrations/jiraProvider.js';
import { JIRA_DUE_SOON_DAYS } from '../repositories/jiraRepository.js';

export const riskAnalysisRouter = Router();

// GET /api/risk-analysis or /api/risk-analysis/:reportId
riskAnalysisRouter.get('/:reportId?', async (req, res) => {
  try {
    const reportId = req.params.reportId || (req.query.reportId as string);
    const { teamId } = req.query as { teamId?: string };

    // 1. Check if a specific email report event is requested
    let eventReport = reportId ? liveEventService.getReportById(reportId) : null;

    // If not found in memory, try to find in Supabase reports table
    if (!eventReport && reportId && isSupabaseConfigured()) {
      try {
        const client = getSupabaseAdminClient();
        if (client) {
          const { data, error } = await client.from('reports').select('*').eq('id', reportId).single();
          if (!error && data && data.metrics) {
            eventReport = data.metrics as any;
          }
        }
      } catch (dbErr) {
        // Fall through
      }
    }

    // If no specific report was requested by ID, check if we have any live event reports
    if (!eventReport && !reportId) {
      eventReport = liveEventService.getLatestReport();
    }

    // If we have an event report (from live email pipeline):
    if (eventReport) {
      let jiraTasks = Array.isArray(eventReport.jiraTasks) ? eventReport.jiraTasks : undefined;
      let jiraTaskScope = eventReport.jiraTaskScope;
      let jiraDueSoonWindowDays = eventReport.jiraDueSoonWindowDays ?? JIRA_DUE_SOON_DAYS;
      let jiraUnavailableReason = eventReport.jiraUnavailableReason ?? null;
      let jiraSummary = eventReport.jiraSummary;

      // Enrich historical reports generated prior to task-detail snapshotting from live Jira
      if (!jiraTasks) {
        try {
          const snapshot = await jiraProvider.getEmployeeTaskSnapshot(
            eventReport.employeeCode || 'EMP001',
            false
          );
          jiraTasks = snapshot.tasks;
          jiraTaskScope = snapshot.scope;
          jiraDueSoonWindowDays = snapshot.dueSoonWindowDays;
          jiraUnavailableReason = snapshot.unavailableReason;
          if (!jiraSummary && snapshot.metrics.dataSufficiency === 'SUFFICIENT_DATA') {
            jiraSummary = {
              totalIssues: snapshot.metrics.totalIssues,
              openIssues: snapshot.metrics.openIssues,
              completedIssues: snapshot.metrics.completedIssues,
              overdueIssues: snapshot.metrics.overdueIssues,
              dueSoonIssues: snapshot.metrics.dueSoonIssues,
              completionRate: snapshot.metrics.completionRate,
              deadlinePressure: snapshot.metrics.deadlinePressure,
              jiraAccountId: snapshot.mappedAccountId || undefined,
              projectKey: snapshot.projectKey,
            };
          } else if (jiraSummary && jiraSummary.completedIssues === undefined) {
            jiraSummary = {
              ...jiraSummary,
              completedIssues: Math.max(0, jiraSummary.totalIssues - jiraSummary.openIssues),
            };
          }
        } catch (jiraErr: any) {
          jiraTasks = [];
          jiraUnavailableReason = `Jira task retrieval unavailable: ${jiraErr.message}`;
        }
      } else if (jiraSummary && jiraSummary.completedIssues === undefined) {
        jiraSummary = {
          ...jiraSummary,
          completedIssues: Math.max(0, jiraSummary.totalIssues - jiraSummary.openIssues),
        };
      }

      return res.json({
        result: {
          reportId: eventReport.reportId,
          employeeCode: eventReport.employeeCode,
          employeeName: eventReport.employeeName,
          employeeEmail: eventReport.employeeEmail,
          emailEvent: eventReport.emailEvent,
          teamId: 'team_eng',
          teamName: 'Core Engineering',
          riskLevel: eventReport.riskLevel,
          compositeScore: eventReport.compositeScore,
          isolationForestScore: eventReport.anomalyScore,
          anomalyScore: eventReport.anomalyScore,
          isAnomaly: eventReport.isAnomaly,
          statusText: `${eventReport.riskLevel} Work-Pattern Risk Indicator`,
          historicalComparison: `Evaluated against standard single-engineer capacity baseline and task history.`,
          persistenceWeeks: 1,
          whatChanged: eventReport.whatChanged,
          whyFlagged: [eventReport.whyFlagged],
          contributingFactors: eventReport.contributingFactors.map((f) => ({
            factor: f.feature,
            code: f.feature.toUpperCase().replace(/\s+/g, '_'),
            contributionPercent: Math.round(f.impact * 100),
            deltaValue: f.change,
            baselineDiff: `Current (${f.current}) vs Baseline (${f.baseline})`,
            impactScore: Math.round(f.impact * 100),
            explanation: f.explanation,
            jdrCategory: f.impact > 0.2 ? 'Job Demand' : 'Recovery Factor',
          })),
          recommendedAction: eventReport.recommendedAction,
          jdrBalance: {
            demandsScore: Math.min(95, eventReport.compositeScore + 5),
            resourcesScore: Math.max(15, 100 - eventReport.compositeScore),
            recoveryBufferPercent: Math.max(10, 100 - eventReport.compositeScore),
          },
          privacyNotice: eventReport.privacyNotice,
          dataSource: 'Live Pipeline (Gmail Metadata + Jira Cloud KAN)',
          dataSufficiency: 'SUFFICIENT_DATA',
          isLiveMode: true,
          jiraSummary,
          jiraTasks,
          jiraTaskScope,
          jiraDueSoonWindowDays,
          jiraUnavailableReason,
          createdAt: eventReport.createdAt,
        },
        allTeamsRiskOverview: [],
      });
    }

    // Fallback to team-level workplaceAnalytics if no event report exists yet
    const analysis = await workplaceAnalytics.getRiskAnalysis(teamId);

    const contributingFactors = analysis.contributingFeatures.map((f) => ({
      factor: f.featureName,
      code: f.code,
      contributionPercent: Math.round(f.deviationPercent > 0 ? f.deviationPercent : 0),
      deltaValue: `${f.deviationPercent >= 0 ? '+' : ''}${f.deviationPercent}%`,
      baselineDiff: `Current (${f.currentValue}) vs Baseline (${f.baselineValue})`,
      impactScore: f.impactScore,
      jdrCategory: 'Job Demand' as const,
      explanation: f.explanation,
    }));

    res.json({
      result: {
        teamId: analysis.teamId,
        teamName: analysis.teamName,
        riskLevel: analysis.riskLevel,
        compositeScore: analysis.compositeScore,
        isolationForestScore: analysis.anomalyScore,
        anomalyScore: analysis.anomalyScore,
        isAnomaly: analysis.isAnomaly,
        anomalyStatus: analysis.anomalyStatus,
        statusText: analysis.statusText,
        historicalComparison: analysis.baselineComparison,
        persistenceWeeks: analysis.persistenceWeeks,
        whatChanged: 'Workload and communication signals evaluated against baseline.',
        whyFlagged: analysis.isAnomaly
          ? [`Unusual pattern detected by Isolation Forest (Anomaly Score: ${analysis.anomalyScore.toFixed(2)})`]
          : ['Work-pattern signals remain within normal operational range.'],
        contributingFactors,
        recommendedAction: analysis.recommendedAction,
        jdrBalance: analysis.jdrBalance,
        privacyNotice: 'This system identifies work-pattern changes and does not diagnose medical conditions.',
        dataSource: analysis.dataSource,
        dataSufficiency: analysis.dataSufficiency,
        isLiveMode: analysis.isLiveMode,
      },
      allTeamsRiskOverview: [],
    });
  } catch (err: any) {
    console.error('[RiskAnalysisRoutes] Error:', err.message);
    res.status(500).json({ error: 'Failed to retrieve risk analysis', details: err.message });
  }
});
