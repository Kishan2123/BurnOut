import { Router } from 'express';
import { liveEventService } from '../services/liveEventService.js';
import { getSupabaseAdminClient, isSupabaseConfigured } from '../config/supabase.js';
import { jiraProvider } from '../integrations/jiraProvider.js';
import { JiraTaskDetail, JIRA_DUE_SOON_DAYS } from '../repositories/jiraRepository.js';
import { emailMetadataRepository } from '../repositories/emailMetadataRepository.js';

export const reportRouter = Router();

function escapeHtml(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDateDisplay(value?: string | null, fallback: string = 'Not available'): string {
  if (!value) return fallback;
  const trimmed = String(value).trim();
  if (!trimmed) return fallback;
  // Preserve YYYY-MM-DD calendar date clearly without timezone shifting
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return trimmed;
  }
  const d = new Date(trimmed);
  if (Number.isNaN(d.getTime())) return trimmed;
  return d.toLocaleDateString('en-CA'); // YYYY-MM-DD
}

function formatDescriptionHtml(desc?: string | null): string {
  if (!desc || !desc.trim()) {
    return '<span style="color:#94a3b8;font-style:italic;">Not available</span>';
  }
  return escapeHtml(desc.trim()).replace(/\r?\n/g, '<br/>');
}

function getDeadlineBadgeHtml(status: string): string {
  const styles: Record<string, { bg: string; fg: string; border: string }> = {
    Overdue: { bg: '#fef2f2', fg: '#b91c1c', border: '#fecaca' },
    'Due Soon': { bg: '#fffbeb', fg: '#b45309', border: '#fde68a' },
    Upcoming: { bg: '#eff6ff', fg: '#1d4ed8', border: '#bfdbfe' },
    Completed: { bg: '#ecfdf5', fg: '#047857', border: '#a7f3d0' },
    'No Due Date': { bg: '#f8fafc', fg: '#475569', border: '#cbd5e1' },
  };
  const s = styles[status] || styles['No Due Date'];
  return `<span style="display:inline-block;padding:2px 8px;border-radius:9999px;font-size:10px;font-weight:700;white-space:nowrap;background:${s.bg};color:${s.fg};border:1px solid ${s.border};">${escapeHtml(status)}</span>`;
}

async function enrichReportWithJiraTasks(report: any): Promise<any> {
  if (!report) return report;
  if (Array.isArray(report.jiraTasks)) {
    const completedIssues =
      report.jiraSummary?.completedIssues ??
      Math.max(0, (report.jiraSummary?.totalIssues ?? 0) - (report.jiraSummary?.openIssues ?? 0));
    return {
      ...report,
      jiraDueSoonWindowDays: report.jiraDueSoonWindowDays ?? JIRA_DUE_SOON_DAYS,
      jiraSummary: report.jiraSummary
        ? { ...report.jiraSummary, completedIssues }
        : report.jiraSummary,
    };
  }

  try {
    const snapshot = await jiraProvider.getEmployeeTaskSnapshot(report.employeeCode || 'EMP001', false);
    const jiraSummary = report.jiraSummary
      ? {
          ...report.jiraSummary,
          completedIssues:
            report.jiraSummary.completedIssues ??
            Math.max(0, report.jiraSummary.totalIssues - report.jiraSummary.openIssues),
          projectKey: report.jiraSummary.projectKey || snapshot.projectKey,
          jiraAccountId: report.jiraSummary.jiraAccountId || snapshot.mappedAccountId || undefined,
        }
      : snapshot.metrics.dataSufficiency === 'SUFFICIENT_DATA'
      ? {
          totalIssues: snapshot.metrics.totalIssues,
          openIssues: snapshot.metrics.openIssues,
          completedIssues: snapshot.metrics.completedIssues,
          overdueIssues: snapshot.metrics.overdueIssues,
          dueSoonIssues: snapshot.metrics.dueSoonIssues,
          completionRate: snapshot.metrics.completionRate,
          deadlinePressure: snapshot.metrics.deadlinePressure,
          projectKey: snapshot.projectKey,
          jiraAccountId: snapshot.mappedAccountId || undefined,
        }
      : undefined;

    return {
      ...report,
      jiraSummary,
      jiraTasks: snapshot.tasks,
      jiraTaskScope: snapshot.scope,
      jiraDueSoonWindowDays: snapshot.dueSoonWindowDays,
      jiraUnavailableReason: snapshot.unavailableReason,
    };
  } catch (err: any) {
    return {
      ...report,
      jiraTasks: [],
      jiraDueSoonWindowDays: JIRA_DUE_SOON_DAYS,
      jiraUnavailableReason: `Jira task retrieval unavailable: ${err.message}`,
    };
  }
}

// Helper to find a report across in-memory live service and Supabase
async function findReport(reportId: string): Promise<any | null> {
  let report = liveEventService.getReportById(reportId);
  if (!report && isSupabaseConfigured()) {
    try {
      const client = getSupabaseAdminClient();
      if (client) {
        const { data } = await client.from('reports').select('*').eq('id', reportId).single();
        if (data && data.metrics) {
          report = data.metrics;
        }
      }
    } catch (e) {
      // Fall through
    }
  }
  return report ? enrichReportWithJiraTasks(report) : null;
}

export function renderExportReportHtml(report: any): string {
  const factors = Array.isArray(report.contributingFactors) ? report.contributingFactors : [];
  const factorRows = factors
    .map((f: any) => {
      const impactPct =
        typeof f.impact === 'number'
          ? `${Math.round(f.impact * 100)}%`
          : typeof f.impactScore === 'number'
          ? `${f.impactScore}%`
          : '-';
      return `
      <tr>
        <td style="font-weight: 600; color: #0f172a;">${escapeHtml(f.feature || f.factor || 'Feature')}</td>
        <td>${escapeHtml(f.current ?? '-')}</td>
        <td style="color: #64748b;">${escapeHtml(f.baseline ?? '-')}</td>
        <td style="font-weight: 600; color: #4338ca;">${escapeHtml(f.change ?? f.deltaValue ?? '-')}</td>
        <td style="font-family: ui-monospace, SFMono-Regular, Menlo, monospace;">${escapeHtml(impactPct)}</td>
        <td style="color: #334155;">${escapeHtml(f.explanation || f.simpleExplanation || '-')}</td>
      </tr>`;
    })
    .join('');

  const jiraTasks: JiraTaskDetail[] = Array.isArray(report.jiraTasks) ? report.jiraTasks : [];
  const jiraTaskRows = jiraTasks
    .map((t) => {
      const assigneeText = t.assignee
        ? `${escapeHtml(t.assignee)}${t.employeeCode ? ` <span style="font-family:monospace;font-size:10px;color:#475569;">(${escapeHtml(t.employeeCode)})</span>` : ''}`
        : t.employeeCode
        ? `<span style="font-family:monospace;">${escapeHtml(t.employeeCode)}</span>`
        : '<span style="color:#94a3b8;font-style:italic;">Unassigned</span>';

      const priorityText = t.priority
        ? escapeHtml(t.priority)
        : '<span style="color:#94a3b8;font-style:italic;">Not available</span>';

      const dueDateText = t.dueDate
        ? `<span style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;">${escapeHtml(formatDateDisplay(t.dueDate, 'No due date'))}</span>`
        : '<span style="color:#94a3b8;font-style:italic;">No due date</span>';

      return `
      <tr>
        <td style="font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-weight: 700; color: #1d4ed8; white-space: nowrap;">${escapeHtml(t.issueKey)}</td>
        <td style="font-weight: 600; color: #0f172a;">${escapeHtml(t.title)}</td>
        <td style="color: #334155; word-break: break-word;">${formatDescriptionHtml(t.description)}</td>
        <td style="white-space: nowrap;">${escapeHtml(t.status)}</td>
        <td style="white-space: nowrap;">${priorityText}</td>
        <td>${assigneeText}</td>
        <td style="font-family: ui-monospace, SFMono-Regular, Menlo, monospace; white-space: nowrap; color: #475569;">${escapeHtml(formatDateDisplay(t.createdDate, 'Not available'))}</td>
        <td style="white-space: nowrap;">${dueDateText}</td>
        <td style="white-space: nowrap;">${getDeadlineBadgeHtml(t.deadlineStatus)}</td>
      </tr>`;
    })
    .join('');

  const compositeScore = typeof report.compositeScore === 'number' ? report.compositeScore : 0;
  const demandsScore = Math.min(95, compositeScore + 5);
  const resourcesScore = Math.max(15, 100 - compositeScore);
  const recoveryBufferPercent = Math.max(10, 100 - compositeScore);

  const riskLevel = report.riskLevel || 'LOW';
  const riskColor = riskLevel === 'HIGH' ? '#dc2626' : riskLevel === 'MODERATE' ? '#d97706' : '#16a34a';
  const riskBg = riskLevel === 'HIGH' ? '#fef2f2' : riskLevel === 'MODERATE' ? '#fffbeb' : '#f0fdf4';

  const jiraSummary = report.jiraSummary;
  const completedCount =
    jiraSummary?.completedIssues ??
    (jiraSummary ? Math.max(0, jiraSummary.totalIssues - jiraSummary.openIssues) : 0);
  const dueSoonWindow = report.jiraDueSoonWindowDays ?? JIRA_DUE_SOON_DAYS;
  const projectKey = jiraSummary?.projectKey || jiraProvider.getProjectKey();

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Employee Risk Analysis Report — ${escapeHtml(report.employeeCode || 'EMP001')} (${escapeHtml(report.reportId || '')})</title>
  <style>
    @page { size: A4 landscape; margin: 12mm; }
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      color: #0f172a;
      line-height: 1.45;
      margin: 0;
      padding: 20px 24px;
      background: #ffffff;
      font-size: 12px;
    }
    .header {
      border-bottom: 2px solid #0f172a;
      padding-bottom: 12px;
      margin-bottom: 18px;
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
    }
    .title {
      font-size: 18px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.4px;
      color: #0f172a;
      margin: 0;
    }
    .subtitle {
      font-size: 12px;
      color: #475569;
      margin-top: 3px;
    }
    .meta-line {
      font-size: 11px;
      color: #64748b;
      margin-top: 4px;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    }
    .badge {
      display: inline-block;
      padding: 5px 12px;
      border-radius: 9999px;
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      background: ${riskBg};
      color: ${riskColor};
      border: 1px solid ${riskColor}40;
      white-space: nowrap;
    }
    .grid-4 {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 12px;
      margin-bottom: 16px;
    }
    .grid-2 {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 14px;
      margin-top: 12px;
    }
    .card {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 10px 12px;
    }
    .card-label {
      font-size: 10px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.4px;
      color: #64748b;
      margin-bottom: 4px;
    }
    .card-value {
      font-size: 13px;
      font-weight: 700;
      color: #0f172a;
      word-break: break-word;
    }
    .card-sub {
      font-size: 11px;
      color: #64748b;
      margin-top: 3px;
      word-break: break-word;
    }
    .summary-strip {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-top: 8px;
    }
    .pill {
      background: #f1f5f9;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      padding: 4px 9px;
      font-size: 11px;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      color: #0f172a;
    }
    .section-block {
      margin-top: 16px;
      break-inside: avoid-page;
      page-break-inside: avoid;
    }
    .task-table-section {
      margin-top: 16px;
      break-inside: auto;
    }
    .section-title {
      font-size: 12px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.4px;
      color: #1e293b;
      margin: 0 0 4px 0;
      border-left: 3px solid #2563eb;
      padding-left: 8px;
    }
    .section-subtitle {
      font-size: 11px;
      color: #64748b;
      margin: 0 0 8px 11px;
    }
    .text-box {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 10px 14px;
      font-size: 12px;
      color: #334155;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 11px;
      margin-top: 6px;
      background: #ffffff;
      border: 1px solid #cbd5e1;
    }
    thead {
      display: table-header-group;
    }
    tfoot {
      display: table-footer-group;
    }
    tr {
      break-inside: avoid;
      page-break-inside: avoid;
    }
    th {
      background: #f1f5f9;
      padding: 7px 9px;
      text-align: left;
      font-size: 10px;
      font-weight: 700;
      color: #334155;
      text-transform: uppercase;
      letter-spacing: 0.3px;
      border-bottom: 1.5px solid #cbd5e1;
      border-right: 1px solid #e2e8f0;
    }
    th:last-child, td:last-child { border-right: none; }
    td {
      padding: 7px 9px;
      border-bottom: 1px solid #e2e8f0;
      border-right: 1px solid #f1f5f9;
      vertical-align: top;
      color: #1e293b;
    }
    tbody tr:nth-child(even) {
      background: #f8fafc;
    }
    .bar-row {
      margin-bottom: 10px;
    }
    .bar-label {
      display: flex;
      justify-content: space-between;
      font-size: 11px;
      font-weight: 600;
      margin-bottom: 3px;
    }
    .bar-track {
      width: 100%;
      height: 8px;
      background: #e2e8f0;
      border-radius: 9999px;
      overflow: hidden;
    }
    .bar-fill {
      height: 100%;
      border-radius: 9999px;
    }
    .checklist {
      margin: 8px 0 0 0;
      padding-left: 18px;
      font-size: 11px;
      color: #334155;
    }
    .checklist li { margin-bottom: 3px; }
    .footer {
      margin-top: 20px;
      padding-top: 10px;
      border-top: 1px solid #cbd5e1;
      font-size: 10px;
      color: #64748b;
      display: flex;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 8px;
    }
    .print-button {
      background: #2563eb;
      color: white;
      border: none;
      padding: 8px 14px;
      border-radius: 6px;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      position: fixed;
      top: 14px;
      right: 16px;
      box-shadow: 0 2px 6px rgba(15, 23, 42, 0.15);
    }
    @media print {
      .print-button { display: none !important; }
      body { padding: 0; }
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
  </style>
</head>
<body>
  <button class="print-button" onclick="window.print()">Print / Save PDF</button>

  <div class="header">
    <div>
      <h1 class="title">Burnout Early Warning System — Employee Risk Analysis Report</h1>
      <div class="subtitle">Official Analytical Summary • Privacy-Preserving Work-Pattern Telemetry</div>
      <div class="meta-line">
        Report ID: ${escapeHtml(report.reportId || 'N/A')} &nbsp;|&nbsp;
        Generated: ${escapeHtml(report.createdAt ? new Date(report.createdAt).toLocaleString() : new Date().toLocaleString())}
      </div>
    </div>
    <div>
      <span class="badge">${escapeHtml(riskLevel)} RISK (${escapeHtml(compositeScore)}/100)</span>
    </div>
  </div>

  <!-- Employee, Email Event, Risk & Model Summary -->
  <div class="grid-4">
    <div class="card">
      <div class="card-label">Employee Information</div>
      <div class="card-value">${escapeHtml(report.employeeName || 'Not available')} (${escapeHtml(report.employeeCode || 'EMP001')})</div>
      <div class="card-sub">${escapeHtml(report.employeeEmail || 'Not available')}</div>
      ${jiraSummary?.jiraAccountId ? `<div class="card-sub" style="font-family:monospace;font-size:10px;">Jira ID: ${escapeHtml(jiraSummary.jiraAccountId)}</div>` : ''}
    </div>
    <div class="card">
      <div class="card-label">Email Event Metadata</div>
      <div class="card-value">"${escapeHtml(report.emailEvent?.subject || 'Not available')}"</div>
      <div class="card-sub">
        Sender: ${escapeHtml(report.emailEvent?.sender || report.employeeEmail || 'Not available')}<br/>
        Received: ${escapeHtml(report.emailEvent?.receivedAt ? new Date(report.emailEvent.receivedAt).toLocaleString() : 'Not available')}<br/>
        Timing: ${report.emailEvent?.isAfterHours ? 'After-Hours Activity' : 'Core Business Hours'}
      </div>
    </div>
    <div class="card">
      <div class="card-label">Risk Classification</div>
      <div class="card-value" style="color:${riskColor};">${escapeHtml(riskLevel)} (${escapeHtml(compositeScore)} / 100)</div>
      <div class="card-sub">Status: ${escapeHtml(report.processingStatus || 'Analyzed')}</div>
    </div>
    <div class="card">
      <div class="card-label">Isolation Forest Model Score</div>
      <div class="card-value" style="color:#4338ca;">${report.anomalyScore !== undefined ? Number(report.anomalyScore).toFixed(2) : 'N/A'}</div>
      <div class="card-sub">Threshold: 0.60 • ${report.isAnomaly ? 'Unusual pattern detected' : 'Within normal variance'}</div>
    </div>
  </div>

  <!-- Jira Workload Summary -->
  <div class="section-block">
    <div class="section-title">Jira Cloud (${escapeHtml(projectKey)}) — Workload Summary</div>
    <div class="section-subtitle">${escapeHtml(report.jiraTaskScope || `Assigned to ${report.employeeCode || 'EMP001'} in Project ${projectKey}`)} • Due-Soon Window: ≤ ${escapeHtml(dueSoonWindow)} days</div>
    ${jiraSummary ? `
    <div class="summary-strip">
      <span class="pill">Total Assigned: <strong>${escapeHtml(jiraSummary.totalIssues)}</strong></span>
      <span class="pill">Open Tasks: <strong>${escapeHtml(jiraSummary.openIssues)}</strong></span>
      <span class="pill">Completed: <strong>${escapeHtml(completedCount)}</strong></span>
      <span class="pill" style="background:#fef2f2;border-color:#fecaca;color:#b91c1c;">Overdue: <strong>${escapeHtml(jiraSummary.overdueIssues)}</strong></span>
      <span class="pill" style="background:#fffbeb;border-color:#fde68a;color:#b45309;">Due Soon: <strong>${escapeHtml(jiraSummary.dueSoonIssues)}</strong></span>
      <span class="pill">Completion Rate: <strong>${escapeHtml(jiraSummary.completionRate)}%</strong></span>
      ${jiraSummary.deadlinePressure !== undefined ? `<span class="pill">Deadline Pressure: <strong>${escapeHtml(jiraSummary.deadlinePressure)}%</strong></span>` : ''}
    </div>
    ` : '<div class="text-box">Jira workload summary unavailable for this report.</div>'}
  </div>

  <!-- Complete Assigned Jira Task Table (multi-page header repeat enabled) -->
  <div class="task-table-section">
    <div class="section-title">Jira Workload — Assigned Task Details</div>
    <div class="section-subtitle">Actual Jira tasks assigned to this employee, including their status, deadlines and workload information.</div>
    ${report.jiraUnavailableReason && jiraTasks.length === 0 ? `
      <div class="text-box" style="background:#fef2f2;border-color:#fecaca;color:#991b1b;">
        <strong>Jira Data Unavailable:</strong> ${escapeHtml(report.jiraUnavailableReason)}
      </div>
    ` : jiraTasks.length > 0 ? `
      <table>
        <thead>
          <tr>
            <th style="width:7%;">Issue Key</th>
            <th style="width:15%;">Task Title</th>
            <th style="width:26%;">Task Description</th>
            <th style="width:9%;">Status</th>
            <th style="width:8%;">Priority</th>
            <th style="width:12%;">Assignee</th>
            <th style="width:8%;">Created Date</th>
            <th style="width:8%;">Due Date</th>
            <th style="width:7%;">Deadline Status</th>
          </tr>
        </thead>
        <tbody>
          ${jiraTaskRows}
        </tbody>
      </table>
    ` : `
      <div class="text-box">No Jira tasks are currently assigned to this employee in Project ${escapeHtml(projectKey)}.</div>
    `}
  </div>

  <!-- Baseline Comparison: What Changed & Why Flagged -->
  <div class="section-block">
    <div class="section-title">Baseline Comparison & Pattern Assessment</div>
    <div class="grid-2">
      <div class="text-box">
        <div style="font-weight:700;color:#0f172a;margin-bottom:4px;">What Changed?</div>
        ${escapeHtml(report.whatChanged || 'Assigned workload and delivery requirements evaluated against historical baseline.')}
      </div>
      <div class="text-box" style="background:#eff6ff;border-color:#bfdbfe;">
        <div style="font-weight:700;color:#1e3a8a;margin-bottom:4px;">Why Was This Flagged?</div>
        ${escapeHtml(report.whyFlagged || 'Work-pattern signals evaluated against organizational baseline.')}
      </div>
    </div>
  </div>

  <!-- TreeSHAP Feature Attribution -->
  <div class="section-block">
    <div class="section-title">Main Signals — TreeSHAP Feature Attribution</div>
    ${factorRows ? `
      <table>
        <thead>
          <tr>
            <th style="width:18%;">Feature</th>
            <th style="width:15%;">Current</th>
            <th style="width:16%;">Baseline</th>
            <th style="width:14%;">Change</th>
            <th style="width:8%;">Impact</th>
            <th style="width:29%;">Explanation</th>
          </tr>
        </thead>
        <tbody>
          ${factorRows}
        </tbody>
      </table>
    ` : '<div class="text-box">Signals evaluated within normal baseline bounds.</div>'}
  </div>

  <!-- JD-R Balance & Recommended Managerial Action -->
  <div class="section-block">
    <div class="grid-2">
      <div class="card">
        <div class="section-title" style="margin-bottom:8px;">Job Demands–Resources Balance</div>
        <div class="bar-row">
          <div class="bar-label"><span>Job Demands</span><span style="color:#dc2626;">${demandsScore} / 100</span></div>
          <div class="bar-track"><div class="bar-fill" style="width:${demandsScore}%;background:#ef4444;"></div></div>
        </div>
        <div class="bar-row">
          <div class="bar-label"><span>Resources &amp; Autonomy</span><span style="color:#059669;">${resourcesScore} / 100</span></div>
          <div class="bar-track"><div class="bar-fill" style="width:${resourcesScore}%;background:#10b981;"></div></div>
        </div>
        <div class="bar-row" style="margin-bottom:0;">
          <div class="bar-label"><span>Recovery Buffer</span><span style="color:#7c3aed;">${recoveryBufferPercent}%</span></div>
          <div class="bar-track"><div class="bar-fill" style="width:${recoveryBufferPercent}%;background:#8b5cf6;"></div></div>
        </div>
      </div>

      <div class="card" style="background:#fffbeb;border-color:#fde68a;">
        <div class="section-title" style="border-left-color:#d97706;margin-bottom:8px;">Recommended Managerial Action</div>
        <div style="font-size:12px;font-weight:600;color:#78350f;">
          ${escapeHtml(report.recommendedAction || 'Review upcoming deliverables with team lead and consider task re-allocation if needed.')}
        </div>
        <ul class="checklist">
          <li>Review approaching and overdue Jira deadlines and current task allocation</li>
          <li>Consider redistributing sprint workload if capacity is exceeded</li>
          <li>Ensure adequate recovery time between high-pressure delivery periods</li>
        </ul>
      </div>
    </div>
  </div>

  <!-- Privacy & Data Sources Attestation -->
  <div class="section-block">
    <div class="text-box" style="font-size:11px;color:#475569;background:#f0fdf4;border-color:#bbf7d0;">
      <strong>Data Sources:</strong> ${escapeHtml(Array.isArray(report.dataSources) ? report.dataSources.join(', ') : `Gmail Metadata (API), Jira Cloud (${projectKey})`)}<br/>
      <strong>Privacy &amp; Non-Medical Notice:</strong> ${escapeHtml(report.privacyNotice || 'Zero content inspection. Private email bodies and attachments are strictly excluded from storage and analysis. This system identifies work-pattern changes and does not diagnose medical conditions.')}
    </div>
  </div>

  <div class="footer">
    <div>Report ID: ${escapeHtml(report.reportId || 'N/A')} • Employee: ${escapeHtml(report.employeeCode || 'EMP001')}</div>
    <div>Burnout Early Warning System (BEWS) • Generated ${escapeHtml(report.createdAt ? new Date(report.createdAt).toLocaleString() : new Date().toLocaleString())}</div>
  </div>
  <script>
    if (new URLSearchParams(window.location.search).get('autoprint') === '1') {
      window.addEventListener('load', function () {
        setTimeout(function () { window.print(); }, 250);
      });
    }
  </script>
</body>
</html>`;
}

// GET /api/reports - list all reports
reportRouter.get('/', async (req, res) => {
  try {
    const liveReports = liveEventService.getAllReports();

    // Also fetch historical reports from Supabase if table is present
    let dbReports: any[] = [];
    if (isSupabaseConfigured()) {
      try {
        const client = getSupabaseAdminClient();
        if (client) {
          const { data, error } = await client
            .from('reports')
            .select('*')
            .order('created_at', { ascending: false })
            .limit(30);

          if (!error && data) {
            for (const d of data) {
              if (d.metrics && d.metrics.reportId) {
                const rep = d.metrics;
                const msgId = rep.emailEvent?.messageId || '';
                // Filter out test/fake reports created by triggerRealEmail()
                const isTestRecord =
                  msgId.startsWith('msg_live_') ||
                  msgId.startsWith('msg_gen_') ||
                  rep.reportId === 'rep_1792327496006_9xa4';
                if (!isTestRecord) {
                  dbReports.push(rep);
                }
              }
              // Skip rows without proper metrics — do not fabricate fake reports
            }
          }
        }
      } catch (dbErr) {
        // Fallback to memory
      }
    }

    // Merge and deduplicate by reportId
    const mergedMap = new Map<string, any>();
    for (const r of liveReports) {
      mergedMap.set(r.reportId, r);
    }
    for (const r of dbReports) {
      if (!mergedMap.has(r.reportId)) {
        mergedMap.set(r.reportId, r);
      }
    }

    const allReports = Array.from(mergedMap.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );

    const enrichedReports = await Promise.all(allReports.map((r) => enrichReportWithJiraTasks(r)));

    res.json({ reports: enrichedReports });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to retrieve reports', details: err.message });
  }
});

// GET /api/reports/:id/export-html - Standalone printable executive report (no app UI/chrome)
reportRouter.get('/:id/export-html', async (req, res) => {
  try {
    const reportId = req.params.id;
    const report = await findReport(reportId);

    if (!report) {
      return res.status(404).send('<h1>Report not found</h1>');
    }

    const html = renderExportReportHtml(report);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(html);
  } catch (err: any) {
    res.status(500).send(`Failed to generate HTML report: ${escapeHtml(err.message)}`);
  }
});

// GET /api/reports/:id - get specific report
reportRouter.get('/:id', async (req, res) => {
  try {
    const reportId = req.params.id;
    const report = await findReport(reportId);

    if (!report) {
      return res.status(404).json({ error: `Report ${reportId} not found.` });
    }

    res.json({ report });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to fetch report', details: err.message });
  }
});

// POST /api/reports/generate - generate fresh on-demand report
reportRouter.post('/generate', async (req, res) => {
  try {
    const { subject, isAfterHours } = req.body as { subject?: string; isAfterHours?: boolean };

    // Generate real email event report
    const recentMetadata = await emailMetadataRepository.getRecentMetadata(1);
    const emailMeta = recentMetadata.length > 0 ? recentMetadata[0] : {
      gmail_message_id: `msg_gen_${Date.now()}`,
      sender_email: 'kishanmnaidu2005@gmail.com',
      recipient_emails: ['burnout851@gmail.com'],
      subject: subject || 'Sprint Workload & Capacity Assessment',
      received_at: new Date().toISOString(),
      gmail_label: ['INBOX'],
      is_after_hours: Boolean(isAfterHours),
      employee_id: 'EMP001',
    };

    const report = await liveEventService.processEmailEvent(emailMeta);
    res.json({ success: true, report });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to generate report', details: err.message });
  }
});
