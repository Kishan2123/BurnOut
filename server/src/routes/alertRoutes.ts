import { Router } from 'express';
import { alertRepository } from '../repositories/index.js';
import { SEED_ALERTS, SEED_TEAMS } from '../data/seedData.js';
import { envConfig, isSupabaseConfigured } from '../config/supabase.js';

export const alertRouter = Router();

let inMemoryAlerts = [...SEED_ALERTS];

alertRouter.get('/', async (req, res) => {
  const { severity, teamId, status } = req.query as {
    severity?: string;
    teamId?: string;
    status?: string;
  };

  // If live mode and Supabase configured, fetch from database
  if (!envConfig.isDemoMode && isSupabaseConfigured()) {
    try {
      const dbAlerts = await alertRepository.getAlerts({ severity, teamId, status });
      // Resolve team names from Supabase teams table
      const dbTeams = await (async () => {
        try { return await (await import('../repositories/index.js')).teamRepository.getAllTeams(); } catch { return []; }
      })();
      const teamNameMap = new Map(dbTeams.map((t) => [t.id, t.name]));

      const mapped = dbAlerts.map((a) => ({
        id: a.id,
        title: a.title,
        teamId: a.team_id,
        teamName: teamNameMap.get(a.team_id) || a.team_id,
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

      return res.json({
        alerts: mapped,
        totalCount: mapped.length,
        activeCount: mapped.filter((a) => a.status === 'active').length,
        highSeverityCount: mapped.filter((a) => a.severity === 'HIGH').length,
        source: 'Supabase PostgreSQL (Live Mode)',
      });
    } catch (err: any) {
      console.error('[AlertRoutes] Error fetching alerts from DB:', err.message);
      return res.status(500).json({ error: 'Failed to fetch alerts from database', details: err.message });
    }
  }

  // Demo mode fallback
  let filtered = [...inMemoryAlerts];

  if (severity && severity !== 'ALL') {
    filtered = filtered.filter((a) => a.severity.toUpperCase() === severity.toUpperCase());
  }

  if (teamId && teamId !== 'all') {
    filtered = filtered.filter((a) => a.teamId === teamId);
  }

  if (status && status !== 'ALL') {
    filtered = filtered.filter((a) => a.status.toLowerCase() === status.toLowerCase());
  }

  res.json({
    alerts: filtered,
    totalCount: filtered.length,
    activeCount: filtered.filter((a) => a.status === 'active').length,
    highSeverityCount: filtered.filter((a) => a.severity === 'HIGH').length,
    source: 'Synthetic Seed Alerts (Demo Mode)',
  });
});

alertRouter.patch('/:id', async (req, res) => {
  const { id } = req.params;
  const { status } = req.body;

  if (!envConfig.isDemoMode && isSupabaseConfigured()) {
    try {
      const updated = await alertRepository.updateAlertStatus(id, status);
      return res.json({ success: true, alert: updated });
    } catch (err: any) {
      console.error('[AlertRoutes] Error updating alert in DB:', err.message);
      return res.status(500).json({ error: 'Failed to update alert status in database', details: err.message });
    }
  }

  const target = inMemoryAlerts.find((a) => a.id === id);
  if (!target) {
    res.status(404).json({ error: 'Alert not found' });
    return;
  }

  if (status) {
    target.status = status;
  }

  res.json({ success: true, alert: target });
});

alertRouter.post('/', async (req, res) => {
  const { title, teamId, indicator, severity, explanation, baselineComparison, recommendedAction } = req.body;

  const newAlert = {
    id: `alt_${Date.now()}`,
    title: title || 'Workload Anomaly Signal',
    team_id: teamId || 'team_eng',
    indicator: indicator || 'Activity Variance',
    severity: (severity || 'MODERATE') as 'LOW' | 'MODERATE' | 'HIGH',
    status: 'active' as const,
    explanation: explanation || 'Workplace activity pattern exceeded baseline thresholds.',
    baseline_comparison: baselineComparison,
    recommended_action: recommendedAction,
    sustained_weeks: 1,
    date: new Date().toISOString().split('T')[0],
  };

  if (!envConfig.isDemoMode && isSupabaseConfigured()) {
    try {
      const created = await alertRepository.createAlert(newAlert);
      return res.status(201).json({ success: true, alert: created });
    } catch (err: any) {
      return res.status(500).json({ error: 'Failed to create alert in database', details: err.message });
    }
  }

  // Demo mode
  const demoAlert = {
    id: newAlert.id,
    title: newAlert.title,
    teamId: newAlert.team_id,
    teamName: newAlert.team_id === 'team_eng' ? 'Core Engineering' : newAlert.team_id,
    indicator: newAlert.indicator,
    severity: newAlert.severity,
    status: newAlert.status,
    explanation: newAlert.explanation,
    baselineComparison: newAlert.baseline_comparison,
    recommendedAction: newAlert.recommended_action,
    sustainedWeeks: newAlert.sustained_weeks,
    date: newAlert.date,
    contributingFactors: [],
  };
  inMemoryAlerts.unshift(demoAlert);
  res.status(201).json({ success: true, alert: demoAlert });
});
