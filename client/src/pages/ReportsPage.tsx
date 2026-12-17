import React, { useEffect, useState } from 'react';
import {
  FileText,
  Printer,
  ShieldCheck,
  CheckCircle2,
  Eye,
} from 'lucide-react';
import { RiskBadge } from '../components/common/RiskBadge.js';
import { JiraTaskDetailsTable } from '../components/common/JiraTaskDetailsTable.js';
import { api } from '../services/api.js';

export const ReportsPage: React.FC = () => {
  const [reports, setReports] = useState<any[]>([]);
  const [selectedReport, setSelectedReport] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);

  const loadReports = async () => {
    setLoading(true);
    try {
      const res = await api.getReports();
      const reportsList = Array.isArray(res?.reports) ? res.reports : [];
      setReports(reportsList);
      if (reportsList.length > 0) {
        setSelectedReport(reportsList[0]);
      }
    } catch (e) {
      console.warn('Failed loading reports:', e);
      setReports([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReports();
  }, []);

  const handleExportHtml = (reportId: string) => {
    window.open(api.getReportHtmlUrl(reportId), '_blank');
  };

  const handlePrint = () => {
    if (selectedReport?.reportId) {
      window.open(`${api.getReportHtmlUrl(selectedReport.reportId)}?autoprint=1`, '_blank');
      return;
    }
    window.print();
  };

  if (loading && !selectedReport) {
    return <div className="p-8 text-center text-slate-500 animate-pulse">Loading employee reports...</div>;
  }

  const factors = Array.isArray(selectedReport?.contributingFactors) ? selectedReport.contributingFactors : [];

  return (
    <div className="space-y-8">
      {/* Print stylesheet to isolate the report document when printing */}
      <style>{`
        @media print {
          body * {
            visibility: hidden !important;
          }
          #printable-report-card, #printable-report-card * {
            visibility: visible !important;
          }
          #printable-report-card {
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            margin: 0 !important;
            padding: 20px !important;
            border: none !important;
            box-shadow: none !important;
            background: white !important;
          }
          .no-print {
            display: none !important;
          }
        }
      `}</style>

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Work-Pattern Reports & Exports</h1>
          <p className="text-xs text-slate-500 mt-1">
            Official analytical assessments generated per employee email event from Gmail metadata and Jira.
          </p>
        </div>
      </div>

      {/* Reports Selector Tabs Strip */}
      {reports.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-2 border-b border-slate-200 no-print">
          {reports.map((r) => {
            const isSelected = selectedReport?.reportId === r.reportId;
            const timeStr = r.createdAt ? new Date(r.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
            return (
              <button
                key={r.reportId}
                onClick={() => setSelectedReport(r)}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-all flex items-center gap-2 ${
                  isSelected
                    ? 'bg-blue-50 text-blue-700 border border-blue-200 shadow-2xs'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span className="font-bold">{r.employeeCode || 'EMP001'}</span>
                <span className="text-slate-500 font-normal truncate max-w-[140px]">{r.emailEvent?.subject || 'Update'}</span>
                <span className="text-[10px] text-slate-400">{timeStr}</span>
                <RiskBadge level={r.riskLevel} size="sm" />
              </button>
            );
          })}
        </div>
      )}

      {/* Report Document Container */}
      {!selectedReport ? (
        <div className="bg-white p-12 text-center rounded-xl border border-slate-200/90 text-slate-500 space-y-2">
          <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
          <h3 className="font-bold text-slate-800">No reports generated yet</h3>
          <p className="text-xs text-slate-500">
            Reports will appear automatically as incoming employee emails are processed.
          </p>
        </div>
      ) : (
        <div
          id="printable-report-card"
          className="bg-white border border-slate-200/90 rounded-xl shadow-xs overflow-hidden print:border-none print:shadow-none"
        >
          {/* Document Header & Print Controls */}
          <div className="p-6 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-50/60 print:bg-white">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-bold uppercase tracking-wider px-2 py-0.5 bg-blue-100 text-blue-800 rounded">
                  Official Work-Pattern Report
                </span>
                <span className="text-xs text-slate-400">•</span>
                <span className="text-xs font-mono text-slate-500">ID: {selectedReport.reportId}</span>
              </div>
              <h2 className="text-xl font-bold text-slate-900 mt-1">
                BURNOUT EARLY WARNING SYSTEM — EMPLOYEE REPORT
              </h2>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Generated: {selectedReport.createdAt ? new Date(selectedReport.createdAt).toLocaleString() : 'Recent'} • Target: {selectedReport.employeeName || 'Kishan M Naidu'} ({selectedReport.employeeCode || 'EMP001'})
              </div>
            </div>

            <div className="flex items-center gap-2 no-print">
              <button
                onClick={() => handleExportHtml(selectedReport.reportId)}
                className="px-3 py-1.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 shadow-2xs"
                title="Open standalone printable HTML document"
              >
                <Eye className="w-3.5 h-3.5 text-indigo-600" />
                <span>Executive View</span>
              </button>
              <button
                onClick={handlePrint}
                className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 shadow-xs"
                title="Print directly or save as PDF"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Export PDF / Print</span>
              </button>
            </div>
          </div>

          {/* Report Content Body */}
          <div className="p-8 space-y-6">
            {/* Metadata Summary Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200/80">
                <span className="text-[10px] text-slate-400 uppercase font-semibold block">Employee</span>
                <span className="text-sm font-bold text-slate-900 block mt-1">{selectedReport.employeeName || 'Kishan M Naidu'}</span>
                <span className="text-xs text-slate-500">{selectedReport.employeeCode || 'EMP001'}</span>
              </div>

              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200/80">
                <span className="text-[10px] text-slate-400 uppercase font-semibold block">Triggering Email Event</span>
                <span className="text-sm font-bold text-slate-900 block mt-1 truncate">{selectedReport.emailEvent?.subject || 'Status update'}</span>
                <span className="text-xs text-slate-500">
                  {selectedReport.emailEvent?.receivedAt ? new Date(selectedReport.emailEvent.receivedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Recent'}
                </span>
              </div>

              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200/80">
                <span className="text-[10px] text-slate-400 uppercase font-semibold block">Isolation Forest Anomaly</span>
                <span className="text-sm font-bold text-slate-900 block mt-1">
                  Score: {selectedReport.anomalyScore !== undefined ? Number(selectedReport.anomalyScore).toFixed(2) : '0.62'}
                </span>
                <span className="text-xs text-slate-500">Threshold: 0.60</span>
              </div>

              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200/80">
                <span className="text-[10px] text-slate-400 uppercase font-semibold block">Classification</span>
                <div className="mt-1">
                  <RiskBadge level={selectedReport.riskLevel} score={selectedReport.compositeScore} />
                </div>
                <span className="text-xs text-slate-500 block mt-0.5">{selectedReport.processingStatus || 'Analyzed'}</span>
              </div>
            </div>

            {/* Jira Workload Summary & Assigned Task Details */}
            {selectedReport.jiraSummary && (
              <div className="p-4 bg-slate-50/80 rounded-lg border border-slate-200/80">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                  Jira Cloud ({selectedReport.jiraSummary.projectKey || 'KAN'}) — Real Task Data
                </span>
                <div className="flex items-center gap-3 mt-2 flex-wrap">
                  <span className="text-xs bg-white border border-slate-200 px-2.5 py-1 rounded font-mono">
                    Total: {selectedReport.jiraSummary.totalIssues}
                  </span>
                  <span className="text-xs bg-white border border-slate-200 px-2.5 py-1 rounded font-mono">
                    Open: {selectedReport.jiraSummary.openIssues}
                  </span>
                  <span className="text-xs bg-white border border-slate-200 px-2.5 py-1 rounded font-mono">
                    Completed: {selectedReport.jiraSummary.completedIssues ?? Math.max(0, selectedReport.jiraSummary.totalIssues - selectedReport.jiraSummary.openIssues)}
                  </span>
                  <span className="text-xs bg-rose-50 text-rose-800 border border-rose-200 px-2.5 py-1 rounded font-mono">
                    Overdue: {selectedReport.jiraSummary.overdueIssues}
                  </span>
                  <span className="text-xs bg-amber-50 text-amber-800 border border-amber-200 px-2.5 py-1 rounded font-mono">
                    Due Soon: {selectedReport.jiraSummary.dueSoonIssues}
                  </span>
                  <span className="text-xs bg-white border border-slate-200 px-2.5 py-1 rounded font-mono">
                    Completion: {selectedReport.jiraSummary.completionRate}%
                  </span>
                </div>
              </div>
            )}

            <JiraTaskDetailsTable
              tasks={selectedReport.jiraTasks}
              scope={selectedReport.jiraTaskScope}
              dueSoonWindowDays={selectedReport.jiraDueSoonWindowDays}
              unavailableReason={selectedReport.jiraUnavailableReason}
              projectKey={selectedReport.jiraSummary?.projectKey || 'KAN'}
            />

            {/* 1. What Changed */}
            <div className="space-y-1.5">
              <h3 className="text-xs font-bold text-slate-600 uppercase tracking-wider">
                1. What Changed?
              </h3>
              <p className="text-xs text-slate-700 leading-relaxed bg-slate-50/80 p-3.5 rounded-lg border border-slate-200/70">
                {selectedReport.whatChanged || 'Assigned workload and delivery requirements evaluated against recent baseline.'}
              </p>
            </div>

            {/* 2. Why Flagged */}
            <div className="space-y-1.5">
              <h3 className="text-xs font-bold text-slate-600 uppercase tracking-wider">
                2. Why Was It Flagged?
              </h3>
              <p className="text-xs text-slate-700 leading-relaxed bg-slate-50/80 p-3.5 rounded-lg border border-slate-200/70">
                {selectedReport.whyFlagged || 'Active task volume and deadline pressure exceeded the calculated baseline boundary.'}
              </p>
            </div>

            {/* 3. Key Signals Table */}
            <div className="space-y-2">
              <h3 className="text-xs font-bold text-slate-600 uppercase tracking-wider">
                3. Key Contributing Signals (SHAP-Style Feature Attribution)
              </h3>
              {factors.length > 0 ? (
                <div className="border border-slate-200 rounded-lg overflow-hidden">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-600 uppercase font-semibold text-[10px] border-b border-slate-200">
                      <tr>
                        <th className="px-4 py-2.5">Feature</th>
                        <th className="px-4 py-2.5">Current</th>
                        <th className="px-4 py-2.5">Baseline</th>
                        <th className="px-4 py-2.5">Change</th>
                        <th className="px-4 py-2.5">Simple Explanation</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {factors.map((f: any, idx: number) => (
                        <tr key={idx} className="hover:bg-slate-50/50">
                          <td className="px-4 py-2.5 font-semibold text-slate-900">{f.feature}</td>
                          <td className="px-4 py-2.5 text-slate-700">{f.current}</td>
                          <td className="px-4 py-2.5 text-slate-500">{f.baseline}</td>
                          <td className="px-4 py-2.5 font-semibold text-indigo-700">{f.change}</td>
                          <td className="px-4 py-2.5 text-slate-600">{f.explanation || f.simpleExplanation || '-'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="p-3.5 bg-slate-50 rounded-lg text-xs text-slate-500 border border-slate-200/70">
                  Signals are within normal baseline range.
                </div>
              )}
            </div>

            {/* 4. Recommended Review Action */}
            <div className="space-y-1.5">
              <h3 className="text-xs font-bold text-slate-600 uppercase tracking-wider">
                4. Recommended Review Action
              </h3>
              <div className="p-3.5 bg-amber-50/70 border border-amber-200/80 rounded-lg text-xs text-amber-900 leading-relaxed">
                <strong>Review Guidance: </strong>
                {selectedReport.recommendedAction || 'Review upcoming deliverables with team lead and consider task re-allocation if needed.'}
              </div>
            </div>

            {/* 5. Data Sources & Privacy Attestation */}
            <div className="p-3.5 bg-emerald-50/70 border border-emerald-200 rounded-lg flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
              <div className="space-y-1 text-xs text-emerald-900">
                <span className="font-bold block">5. Data Sources & Privacy Attestation</span>
                <p className="leading-relaxed">
                  <strong>Ingested Sources:</strong> {Array.isArray(selectedReport.dataSources) ? selectedReport.dataSources.join(', ') : 'Gmail Metadata (API), Jira Cloud'}.
                </p>
                <p className="leading-relaxed text-[11px] text-emerald-800">
                  {selectedReport.privacyNotice || 'Zero content inspection. Email bodies, attachments, and personal message text are never accessed or stored.'}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
