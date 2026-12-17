import React, { useEffect, useState } from 'react';
import {
  Sparkles,
  HelpCircle,
  Brain,
  Info,
  CheckCircle2,
  AlertCircle,
  Lightbulb,
  Scale,
  Mail,
  ArrowLeft,
  FileText,
  Printer,
} from 'lucide-react';
import { RiskBadge } from '../components/common/RiskBadge.js';
import { JiraTaskDetailsTable } from '../components/common/JiraTaskDetailsTable.js';
import { api } from '../services/api.js';
import { useFilters } from '../context/FilterContext.js';
import { RiskAnalysisResult } from '../types/index.js';

interface RiskAnalysisPageProps {
  reportId?: string;
  onNavigate?: (path: string) => void;
}

export const RiskAnalysisPage: React.FC<RiskAnalysisPageProps> = ({ reportId, onNavigate }) => {
  const { selectedTeamId } = useFilters();
  const [data, setData] = useState<{ result: RiskAnalysisResult; allTeamsRiskOverview: any[] } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api.getRiskAnalysis(selectedTeamId, reportId)
      .then((res) => {
        if (res && res.result) {
          setData(res);
        }
        setLoading(false);
      })
      .catch((err) => {
        console.error('Risk analysis load error:', err);
        setLoading(false);
      });
  }, [selectedTeamId, reportId]);

  if (loading && !data) {
    return <div className="p-8 text-center text-slate-500 animate-pulse">Running Isolation Forest & SHAP analysis...</div>;
  }

  if (!data || !data.result) {
    return (
      <div className="p-12 text-center space-y-3">
        <FileText className="w-10 h-10 text-slate-300 mx-auto" />
        <div className="text-lg font-semibold text-slate-800">No Analysis Available</div>
        <p className="text-sm text-slate-500 max-w-md mx-auto">
          Send an email from <strong>kishanmnaidu2005@gmail.com</strong> to <strong>burnout851@gmail.com</strong> to trigger a live analysis event.
        </p>
        {onNavigate && (
          <button
            onClick={() => onNavigate('/dashboard')}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-lg mt-4"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Dashboard
          </button>
        )}
      </div>
    );
  }

  const result = data.result;
  const isEmailReport = !!(result.emailEvent && result.reportId);

  return (
    <div className="space-y-8 print:space-y-6">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 print:hidden">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            {onNavigate && (
              <button
                onClick={() => onNavigate('/dashboard')}
                className="inline-flex items-center gap-1 px-2 py-1 text-xs text-slate-600 hover:text-blue-600 rounded-lg hover:bg-blue-50 transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Dashboard
              </button>
            )}
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">AI Risk Analysis</h1>
            <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200 flex items-center gap-1">
              <Sparkles className="w-3 h-3" />
              Isolation Forest + TreeSHAP
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Unsupervised anomaly detection with explainable feature attribution.
          </p>
        </div>

        {isEmailReport && result.reportId && (
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => window.open(api.getReportHtmlUrl(result.reportId!), '_blank')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg shadow-2xs transition-colors"
              title="Open standalone executive report"
            >
              <FileText className="w-3.5 h-3.5 text-indigo-600" />
              <span>View Export Report</span>
            </button>
            <button
              onClick={() => window.open(`${api.getReportHtmlUrl(result.reportId!)}?autoprint=1`, '_blank')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg shadow-xs transition-colors"
              title="Export standalone PDF / Print report"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Export PDF / Print</span>
            </button>
          </div>
        )}
      </div>

      {/* Print-only header */}
      <div className="hidden print:block">
        <h1 className="text-xl font-bold text-slate-900">BURNOUT EARLY WARNING SYSTEM — Employee Work-Pattern Report</h1>
        {isEmailReport && (
          <p className="text-sm text-slate-600 mt-1">
            Employee: {result.employeeName} ({result.employeeCode}) • Report: {result.reportId}
          </p>
        )}
      </div>

      {/* Employee Report Header (shown when email event report) */}
      {isEmailReport && (
        <div className="bg-white border border-slate-200/90 rounded-xl p-6 shadow-xs">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
              <Mail className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">Employee Report</h2>
              <p className="text-xs text-slate-500">
                Report ID: <span className="font-mono">{result.reportId}</span>
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="space-y-1">
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Employee</span>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded text-xs font-bold bg-slate-900 text-white font-mono">{result.employeeCode}</span>
                <span className="text-sm font-semibold text-slate-900">{result.employeeName}</span>
              </div>
              <span className="text-xs text-slate-500">{result.employeeEmail}</span>
            </div>

            <div className="space-y-1">
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Email Event</span>
              <div className="text-sm font-medium text-slate-900">"{result.emailEvent!.subject}"</div>
              <span className="text-xs text-slate-500">
                Received: {new Date(result.emailEvent!.receivedAt).toLocaleString()}
              </span>
            </div>

            <div className="space-y-1">
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Risk Level</span>
              <RiskBadge level={result.riskLevel} score={result.compositeScore} size="lg" />
            </div>

            <div className="space-y-1">
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Model Score</span>
              <div className="text-xl font-black text-indigo-600">
                {typeof result.isolationForestScore === 'number' ? result.isolationForestScore.toFixed(2) : result.isolationForestScore}
              </div>
              <span className="text-[10px] text-slate-500">
                {result.isAnomaly ? 'Unusual pattern detected' : 'Within normal variance'}
              </span>
            </div>
          </div>

          {/* Jira Summary */}
          {result.jiraSummary && (
            <div className="mt-4 pt-4 border-t border-slate-100">
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                Jira Cloud ({result.jiraSummary.projectKey || 'KAN'}) — Real Task Data
              </span>
              <div className="flex items-center gap-3 mt-2 flex-wrap">
                <span className="text-xs bg-slate-100 px-2.5 py-1 rounded font-mono">
                  Total: {result.jiraSummary.totalIssues}
                </span>
                <span className="text-xs bg-slate-100 px-2.5 py-1 rounded font-mono">
                  Open: {result.jiraSummary.openIssues}
                </span>
                <span className="text-xs bg-slate-100 px-2.5 py-1 rounded font-mono">
                  Completed: {result.jiraSummary.completedIssues ?? Math.max(0, result.jiraSummary.totalIssues - result.jiraSummary.openIssues)}
                </span>
                <span className="text-xs bg-rose-50 text-rose-800 border border-rose-200/80 px-2.5 py-1 rounded font-mono">
                  Overdue: {result.jiraSummary.overdueIssues}
                </span>
                <span className="text-xs bg-amber-50 text-amber-800 border border-amber-200/80 px-2.5 py-1 rounded font-mono">
                  Due Soon: {result.jiraSummary.dueSoonIssues}
                </span>
                <span className="text-xs bg-slate-100 px-2.5 py-1 rounded font-mono">
                  Completion: {result.jiraSummary.completionRate}%
                </span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Jira Workload — Assigned Task Details (immediately after Jira summary, before What Changed?) */}
      {isEmailReport && (
        <JiraTaskDetailsTable
          tasks={result.jiraTasks}
          scope={result.jiraTaskScope}
          dueSoonWindowDays={result.jiraDueSoonWindowDays}
          unavailableReason={result.jiraUnavailableReason}
          projectKey={result.jiraSummary?.projectKey || 'KAN'}
        />
      )}

      {/* Non-email-report: Team-Level Summary */}
      {!isEmailReport && (
        <div className="bg-white border border-slate-200/90 rounded-xl p-6 shadow-xs">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 pb-6 border-b border-slate-100">
            <div className="space-y-2">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-xl font-bold text-slate-900">{result.teamName}</h2>
                <RiskBadge level={result.riskLevel} score={result.compositeScore} size="lg" />
                <span className="text-xs text-slate-400">•</span>
                <span className="text-xs font-semibold text-slate-600 bg-slate-100 px-2 py-0.5 rounded">
                  {result.statusText}
                </span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed max-w-2xl">
                {result.historicalComparison}
              </p>
            </div>

            <div className="flex items-center gap-4 bg-slate-50 p-4 rounded-xl border border-slate-200/80 shrink-0">
              <div className="text-center">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Isolation Forest Score</span>
                <div className="text-2xl font-black text-indigo-600 mt-0.5">
                  {typeof result.isolationForestScore === 'number' ? result.isolationForestScore.toFixed(2) : result.isolationForestScore}
                </div>
                <span className="text-[10px] text-slate-500">
                  {result.isAnomaly ? 'Unusual pattern detected' : 'Within normal variance'}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* What Changed? */}
      {result.whatChanged && (
        <div className="bg-white border border-slate-200/90 rounded-xl p-6 shadow-xs space-y-4">
          <div className="flex items-center gap-2">
            <Info className="w-4 h-4 text-blue-600" />
            <h3 className="text-sm font-bold text-slate-900">What Changed?</h3>
          </div>
          <p className="text-sm text-slate-700 leading-relaxed">{result.whatChanged}</p>
        </div>
      )}

      {/* Why Was This Pattern Flagged? */}
      <div className="bg-white border border-slate-200/90 rounded-xl p-6 shadow-xs space-y-4">
        <div className="flex items-center gap-2">
          <HelpCircle className="w-4 h-4 text-blue-600" />
          <h3 className="text-sm font-bold text-slate-900">Why Was This Flagged?</h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {result.whyFlagged.map((reason, idx) => (
            <div key={idx} className="p-3 bg-blue-50/50 border border-blue-100 rounded-lg flex items-start gap-2.5 text-xs text-slate-700">
              <AlertCircle className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
              <span className="leading-relaxed">{reason}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Main Signals — Feature Attribution */}
      <div className="bg-white border border-slate-200/90 rounded-xl p-6 shadow-xs space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <Brain className="w-4 h-4 text-indigo-600" />
              <h3 className="text-base font-bold text-slate-900">
                Main Signals — Feature Attribution
              </h3>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Quantifies each factor's contribution to the composite risk score relative to baseline.
            </p>
          </div>
          <span className="text-[11px] font-mono bg-slate-100 px-2 py-0.5 rounded text-slate-600">
            TreeSHAP Attribution
          </span>
        </div>

        {/* Feature Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 font-semibold text-left">
                <th className="py-2 pr-4">Feature</th>
                <th className="py-2 pr-4">Current</th>
                <th className="py-2 pr-4">Baseline</th>
                <th className="py-2 pr-4">Change</th>
                <th className="py-2 pr-4">Impact</th>
                <th className="py-2">Explanation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {result.contributingFactors.map((factor, idx) => {
                const impactValue = factor.impactScore ?? (factor as any).contributionPercent ?? 0;
                const isHigh = impactValue >= 40;
                const isMod = impactValue >= 20;
                return (
                  <tr key={idx} className="text-slate-700">
                    <td className="py-3 pr-4 font-bold text-slate-900">{factor.factor}</td>
                    <td className="py-3 pr-4 font-mono">{factor.deltaValue}</td>
                    <td className="py-3 pr-4 font-mono text-slate-500">{factor.baselineDiff}</td>
                    <td className="py-3 pr-4">
                      <span className={`font-bold font-mono ${isHigh ? 'text-rose-600' : isMod ? 'text-amber-600' : 'text-blue-600'}`}>
                        {factor.deltaValue}
                      </span>
                    </td>
                    <td className="py-3 pr-4">
                      <div className="flex items-center gap-2">
                        <div className="w-16 bg-slate-200/80 h-2 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${isHigh ? 'bg-rose-500' : isMod ? 'bg-amber-500' : 'bg-blue-500'}`}
                            style={{ width: `${Math.min(100, Math.max(10, impactValue))}%` }}
                          />
                        </div>
                        <span className="text-[10px] font-mono text-slate-500">{impactValue}%</span>
                      </div>
                    </td>
                    <td className="py-3 text-slate-600 max-w-xs">{factor.explanation}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* JD-R Balance & Recommended Action */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Job Demands - Resources Gauge */}
        <div className="bg-white p-5 rounded-xl border border-slate-200/90 shadow-xs space-y-4">
          <div className="flex items-center gap-2">
            <Scale className="w-4 h-4 text-blue-600" />
            <h3 className="text-sm font-bold text-slate-900">Job Demands–Resources Balance</h3>
          </div>
          <p className="text-xs text-slate-500">
            Balancing workload demands against recovery capacity.
          </p>

          <div className="space-y-4 pt-2">
            <div>
              <div className="flex justify-between text-xs font-semibold mb-1">
                <span className="text-slate-700">Job Demands</span>
                <span className="text-rose-600">{result.jdrBalance.demandsScore} / 100</span>
              </div>
              <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden">
                <div className="bg-rose-500 h-full rounded-full" style={{ width: `${result.jdrBalance.demandsScore}%` }} />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs font-semibold mb-1">
                <span className="text-slate-700">Resources & Autonomy</span>
                <span className="text-emerald-600">{result.jdrBalance.resourcesScore} / 100</span>
              </div>
              <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden">
                <div className="bg-emerald-500 h-full rounded-full" style={{ width: `${result.jdrBalance.resourcesScore}%` }} />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs font-semibold mb-1">
                <span className="text-slate-700">Recovery Buffer</span>
                <span className="text-purple-600">{result.jdrBalance.recoveryBufferPercent}%</span>
              </div>
              <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden">
                <div className="bg-purple-500 h-full rounded-full" style={{ width: `${result.jdrBalance.recoveryBufferPercent}%` }} />
              </div>
            </div>
          </div>
        </div>

        {/* Recommended Review */}
        <div className="bg-white p-5 rounded-xl border border-slate-200/90 shadow-xs space-y-4">
          <div className="flex items-center gap-2">
            <Lightbulb className="w-4 h-4 text-amber-500" />
            <h3 className="text-sm font-bold text-slate-900">Recommended Review</h3>
          </div>
          <p className="text-xs text-slate-500">
            Guidance for managers to support sustainable team health.
          </p>

          <div className="p-4 bg-amber-50/70 border border-amber-200/80 rounded-xl space-y-3">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-amber-900 uppercase tracking-wider">
                Action Item
              </span>
            </div>
            <p className="text-xs text-amber-900 leading-relaxed font-medium">
              "{result.recommendedAction}"
            </p>
          </div>

          <div className="space-y-2 text-xs text-slate-600">
            <div className="font-semibold text-slate-800">Manager Checklist:</div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              <span>Review approaching deadlines and current task allocation</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              <span>Consider redistributing workload if overloaded</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              <span>Ensure recovery time between high-pressure periods</span>
            </div>
          </div>
        </div>
      </div>

      {/* Non-Medical Footer */}
      <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-500 leading-relaxed flex items-start gap-2.5 print:block">
        <Info className="w-4 h-4 text-slate-400 shrink-0 mt-0.5 print:hidden" />
        <span>
          This system identifies work-pattern changes and does not diagnose medical conditions. Email bodies and attachments are never analyzed or stored.
          {isEmailReport && result.dataSource && (
            <span className="ml-2 font-medium text-slate-600">Data Sources: {result.dataSource}</span>
          )}
          {result.createdAt && (
            <span className="ml-2 font-mono text-slate-400">
              Generated: {new Date(result.createdAt).toLocaleString()}
            </span>
          )}
        </span>
      </div>
    </div>
  );
};
