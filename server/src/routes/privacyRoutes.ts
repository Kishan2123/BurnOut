import { Router } from 'express';
import { globalPrivacyEngine } from '../analytics/privacyEngine.js';
import { DEFAULT_PRIVACY_SETTINGS, SEED_AUDIT_LOGS } from '../data/seedData.js';
import { PrivacySettings } from '../types/index.js';

export const privacyRouter = Router();

let privacySettings: PrivacySettings = { ...DEFAULT_PRIVACY_SETTINGS };
let auditLogs = [...SEED_AUDIT_LOGS];

privacyRouter.get('/', (req, res) => {
  const budget = globalPrivacyEngine.getConsumedBudget();

  const permissionMatrix = [
    {
      dataCategory: 'Team Workload & Task Velocity',
      teamLeader: 'Yes (Team Only)',
      manager: 'Yes (Multi-Team)',
      hr: 'Yes (Org-wide)',
      purpose: 'Capacity planning & sprint balance',
    },
    {
      dataCategory: 'Meeting Duration & Density',
      teamLeader: 'Yes (Aggregated)',
      manager: 'Yes (Aggregated)',
      hr: 'Yes (Aggregated)',
      purpose: 'Meeting load index evaluation',
    },
    {
      dataCategory: 'After-Hours Communication Velocity',
      teamLeader: 'Yes (Aggregated %)',
      manager: 'Yes (Aggregated %)',
      hr: 'Yes (Org Trends)',
      purpose: 'Work-recovery pattern monitoring',
    },
    {
      dataCategory: 'Authorized Sentiment Tone Trends',
      teamLeader: 'Limited (Team %)',
      manager: 'Limited (Dept %)',
      hr: 'Yes (Org Aggregated)',
      purpose: 'Psychosocial workplace climate',
    },
    {
      dataCategory: 'Individual Message & Email Content',
      teamLeader: 'STRICTLY NO',
      manager: 'STRICTLY NO',
      hr: 'STRICTLY NO',
      purpose: 'Zero content inspection principle',
    },
    {
      dataCategory: 'Employee Private Identifiers / PII',
      teamLeader: 'NO (Cohort Id)',
      manager: 'NO (Cohort Id)',
      hr: 'NO (Cohort Id)',
      purpose: 'Differential Privacy & k-anonymity (k≥5)',
    },
  ];

  res.json({
    settings: privacySettings,
    budget,
    permissionMatrix,
    auditLogs: auditLogs.slice(0, 10),
    minimizationDeclaration:
      'Data minimization is enforced at ingestion. All individual message bodies, chat histories, employee performance scoreboards, and surveillance logs are mathematically excluded from storage.',
  });
});

privacyRouter.patch('/settings', (req, res) => {
  const { retentionDays, differentialPrivacyEpsilon, anonymizeCohortIdentifiers } = req.body;

  if (retentionDays !== undefined) {
    privacySettings.retentionDays = retentionDays;
  }
  if (differentialPrivacyEpsilon !== undefined) {
    privacySettings.differentialPrivacyEpsilon = differentialPrivacyEpsilon;
    globalPrivacyEngine.setEpsilon(differentialPrivacyEpsilon);
  }
  if (anonymizeCohortIdentifiers !== undefined) {
    privacySettings.anonymizeCohortIdentifiers = anonymizeCohortIdentifiers;
  }

  // Record audit log
  auditLogs.unshift({
    id: `log_${Date.now()}`,
    timestamp: new Date().toISOString().replace('T', ' ').substring(0, 19),
    userEmail: 'hr@enterprise.org',
    userRole: 'hr',
    action: 'Update Privacy Configuration',
    resource: '/api/privacy/settings',
    details: `Updated retention to ${privacySettings.retentionDays} days and epsilon to ${privacySettings.differentialPrivacyEpsilon}.`,
    ipAddress: '127.0.0.1',
  });

  res.json({ success: true, settings: privacySettings });
});

privacyRouter.get('/audit-logs', (req, res) => {
  res.json({ auditLogs });
});
