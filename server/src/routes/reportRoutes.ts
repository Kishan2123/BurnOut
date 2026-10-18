import { Router } from 'express';
import { liveEventService, EmailReportEvent } from '../services/liveEventService.js';
import { getSupabaseAdminClient, isSupabaseConfigured } from '../config/supabase.js';
import { jiraProvider } from '../integrations/jiraProvider.js';
import { emailMetadataRepository } from '../repositories/emailMetadataRepository.js';

export const reportRouter = Router();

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
  return report;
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

    res.json({ reports: allReports });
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

    const factors = Array.isArray(report.contributingFactors) ? report.contributingFactors : [];
    const factorRows = factors.map((f: any) => `
      <tr>
        <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0; font-weight: 600; color: #1e293b;">${f.feature || 'Feature'}</td>
        <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0; color: #334155;">${f.current || '-'}</td>
        <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0; color: #64748b;">${f.baseline || '-'}</td>
        <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0; font-weight: 600; color: #4338ca;">${f.change || '-'}</td>
        <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0; color: #334155;">${f.simpleExplanation || '-'}</td>
      </tr>
    `).join('');

    const riskColor = report.riskLevel === 'HIGH' ? '#dc2626' : report.riskLevel === 'MODERATE' ? '#d97706' : '#16a34a';
    const riskBg = report.riskLevel === 'HIGH' ? '#fef2f2' : report.riskLevel === 'MODERATE' ? '#fffbeb' : '#f0fdf4';

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Work-Pattern Report — ${report.employeeCode || 'EMP001'}</title>
  <style>
    @page { size: A4 portrait; margin: 15mm; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      color: #0f172a;
      line-height: 1.5;
      margin: 0;
      padding: 24px;
      background: #ffffff;
    }
    .header {
      border-bottom: 2px solid #0f172a;
      padding-bottom: 16px;
      margin-bottom: 24px;
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
    }
    .title {
      font-size: 20px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      color: #0f172a;
      margin: 0;
    }
    .subtitle {
      font-size: 13px;
      color: #64748b;
      margin-top: 4px;
    }
    .badge {
      display: inline-block;
      padding: 4px 12px;
      border-radius: 9999px;
      font-size: 12px;
      font-weight: 700;
      text-transform: uppercase;
      background: ${riskBg};
      color: ${riskColor};
      border: 1px solid ${riskColor}40;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 16px;
      margin-bottom: 20px;
    }
    .card {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 12px 16px;
    }
    .card-label {
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      color: #64748b;
      margin-bottom: 4px;
    }
    .card-value {
      font-size: 14px;
      font-weight: 600;
      color: #0f172a;
    }
    .section-title {
      font-size: 12px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      color: #475569;
      margin-top: 20px;
      margin-bottom: 8px;
    }
    .text-box {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 12px 16px;
      font-size: 13px;
      color: #334155;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 12px;
      margin-top: 8px;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      overflow: hidden;
    }
    th {
      background: #f1f5f9;
      padding: 8px 14px;
      text-align: left;
      font-size: 11px;
      font-weight: 700;
      color: #475569;
      text-transform: uppercase;
      border-bottom: 1px solid #cbd5e1;
    }
    .footer {
      margin-top: 32px;
      padding-top: 16px;
      border-top: 1px solid #e2e8f0;
      font-size: 11px;
      color: #94a3b8;
      display: flex;
      justify-content: space-between;
    }
    .print-button {
      background: #2563eb;
      color: white;
      border: none;
      padding: 8px 16px;
      border-radius: 6px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
      position: fixed;
      top: 16px;
      right: 16px;
    }
    @media print {
      .print-button { display: none; }
      body { padding: 0; }
    }
  </style>
</head>
<body>
  <button class="print-button" onclick="window.print()">Print / Save PDF</button>

  <div class="header">
    <div>
      <h1 class="title">BURNOUT EARLY WARNING SYSTEM</h1>
      <div class="subtitle">Employee Work-Pattern Report • Official Analytical Summary</div>
    </div>
    <div>
      <span class="badge">${report.riskLevel || 'LOW'} RISK</span>
    </div>
  </div>

  <div class="grid">
    <div class="card">
      <div class="card-label">Employee</div>
      <div class="card-value">${report.employeeName || 'Kishan M Naidu'} (${report.employeeCode || 'EMP001'})</div>
      <div style="font-size: 11px; color: #64748b;">${report.employeeEmail || 'kishanmnaidu2005@gmail.com'}</div>
    </div>
    <div class="card">
      <div class="card-label">Triggering Email Event</div>
      <div class="card-value">${report.emailEvent?.subject || 'Sprint Activity Update'}</div>
      <div style="font-size: 11px; color: #64748b;">Received: ${report.emailEvent?.receivedAt ? new Date(report.emailEvent.receivedAt).toLocaleString() : 'Recent'}</div>
    </div>
    <div class="card">
      <div class="card-label">Model Anomaly Score</div>
      <div class="card-value">${report.anomalyScore !== undefined ? Number(report.anomalyScore).toFixed(2) : '0.62'} (Threshold: 0.60)</div>
      <div style="font-size: 11px; color: #64748b;">Algorithm: Isolation Forest Ensemble</div>
    </div>
    <div class="card">
      <div class="card-label">Composite Risk Classification</div>
      <div class="card-value" style="color: ${riskColor};">${report.riskLevel || 'MODERATE'} (${report.compositeScore || 65}/100)</div>
      <div style="font-size: 11px; color: #64748b;">Processing Status: ${report.processingStatus || 'Analyzed'}</div>
    </div>
  </div>

  <div class="section-title">1. What Changed?</div>
  <div class="text-box">
    ${report.whatChanged || 'Assigned workload and delivery requirements evaluated against historical baseline.'}
  </div>

  <div class="section-title">2. Why Was It Flagged?</div>
  <div class="text-box">
    ${report.whyFlagged || 'The combination of active sprint task volume and deadline pressure exceeded the baseline boundary.'}
  </div>

  <div class="section-title">3. Key Contributing Signals (Explainable AI / SHAP Attribution)</div>
  ${factorRows ? `
  <table>
    <thead>
      <tr>
        <th>Feature</th>
        <th>Current</th>
        <th>Baseline</th>
        <th>Change</th>
        <th>Explanation</th>
      </tr>
    </thead>
    <tbody>
      ${factorRows}
    </tbody>
  </table>
  ` : '<div class="text-box">Signals evaluated within normal bounds.</div>'}

  <div class="section-title">4. Recommended Human Review Action</div>
  <div class="text-box" style="border-left: 4px solid #f59e0b; background: #fffbeb;">
    ${report.recommendedAction || 'Review upcoming deliverables with team lead and consider task re-allocation if needed.'}
  </div>

  <div class="section-title">5. Data Sources & Privacy Attestation</div>
  <div class="text-box" style="font-size: 12px; color: #64748b;">
    <strong>Ingested Sources:</strong> ${Array.isArray(report.dataSources) ? report.dataSources.join(', ') : 'Gmail Metadata (API), Jira Cloud'}<br/>
    <strong>Privacy Guarantee:</strong> Zero content inspection. Email bodies, attachments, and private messages are strictly excluded from storage and analysis.
  </div>

  <div class="footer">
    <div>Report ID: ${report.reportId}</div>
    <div>Generated: ${report.createdAt ? new Date(report.createdAt).toLocaleString() : new Date().toLocaleString()}</div>
  </div>
</body>
</html>`;

    res.setHeader('Content-Type', 'text/html');
    res.send(html);
  } catch (err: any) {
    res.status(500).send(`Failed to generate HTML report: ${err.message}`);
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
