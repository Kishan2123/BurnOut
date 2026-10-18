import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const SUPABASE_URL = process.env.SUPABASE_URL || '';
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || '';

if (!SUPABASE_URL || !SUPABASE_KEY) {
  throw new Error('[Supabase Seeder] SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY or SUPABASE_ANON_KEY must be configured in .env');
}

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

export async function seedSupabaseData() {
  console.log(`[Supabase Seeder] Connecting to ${SUPABASE_URL}...`);

  // 1. Roles
  const roles = [
    { code: 'TEAM_LEADER', description: 'Access to direct team aggregate metrics without individual identifying signals' },
    { code: 'MANAGER', description: 'Access to cross-team departmental analytics, trends, and risk summaries' },
    { code: 'HR', description: 'Access to enterprise psychosocial health posture, compliance audits, and privacy settings' },
    { code: 'ADMIN', description: 'Full system administration and infrastructure configuration' },
  ];
  const { error: rolesErr } = await supabase.from('roles').upsert(roles, { onConflict: 'code' });
  if (rolesErr) console.warn('Roles upsert warning:', rolesErr.message);

  // 2. Users (including required emails: hremail@gmail.com, manager@gmail.com, teamleader@gmail.com)
  const users = [
    {
      email: 'hremail@gmail.com',
      full_name: 'Company HR',
      role: 'HR',
      department: 'Human Resources',
      team_id: 'team_hrops',
      is_active: true,
    },
    {
      email: 'manager@gmail.com',
      full_name: 'Manager',
      role: 'MANAGER',
      department: 'Product & Technology',
      team_id: null,
      is_active: true,
    },
    {
      email: 'teamleader@gmail.com',
      full_name: 'Team Leader',
      role: 'TEAM_LEADER',
      department: 'Engineering',
      team_id: 'team_eng',
      is_active: true,
    },
    {
      email: 'hr@enterprise.org',
      full_name: 'Company HR',
      role: 'HR',
      department: 'Human Resources',
      team_id: 'team_hrops',
      is_active: true,
    },
    {
      email: 'manager@enterprise.org',
      full_name: 'Manager',
      role: 'MANAGER',
      department: 'Product & Technology',
      team_id: null,
      is_active: true,
    },
    {
      email: 'lead@enterprise.org',
      full_name: 'Team Leader',
      role: 'TEAM_LEADER',
      department: 'Engineering',
      team_id: 'team_eng',
      is_active: true,
    },
  ];
  const { error: usersErr } = await supabase.from('users').upsert(users, { onConflict: 'email' });
  if (usersErr) console.warn('Users upsert warning:', usersErr.message);

  // 3. Teams (10 diverse enterprise teams)
  const teams = [
    {
      id: 'team_eng',
      name: 'Core Engineering',
      department: 'Engineering',
      lead_name: 'Team Leader',
      member_count: 18,
      open_tasks: 62,
      completed_tasks: 45,
      active_workload_percent: 86.5,
      after_hours_percent: 32.4,
      weekly_meeting_hours: 22.5,
      sentiment_score: 61.2,
      risk_level: 'HIGH',
      composite_risk_score: 82.5,
      anomaly_score: 0.785,
      active_alerts_count: 2,
    },
    {
      id: 'team_prod',
      name: 'Product Management',
      department: 'Product',
      lead_name: 'Team Leader',
      member_count: 12,
      open_tasks: 38,
      completed_tasks: 31,
      active_workload_percent: 76.0,
      after_hours_percent: 24.5,
      weekly_meeting_hours: 25.0,
      sentiment_score: 68.0,
      risk_level: 'MODERATE',
      composite_risk_score: 62.0,
      anomaly_score: 0.640,
      active_alerts_count: 1,
    },
    {
      id: 'team_des',
      name: 'Product Design',
      department: 'Design',
      lead_name: 'Team Leader',
      member_count: 8,
      open_tasks: 24,
      completed_tasks: 28,
      active_workload_percent: 68.5,
      after_hours_percent: 16.0,
      weekly_meeting_hours: 14.5,
      sentiment_score: 75.0,
      risk_level: 'LOW',
      composite_risk_score: 38.0,
      anomaly_score: 0.350,
      active_alerts_count: 0,
    },
    {
      id: 'team_qa',
      name: 'Quality Assurance',
      department: 'Engineering',
      lead_name: 'Team Leader',
      member_count: 10,
      open_tasks: 44,
      completed_tasks: 39,
      active_workload_percent: 71.0,
      after_hours_percent: 18.5,
      weekly_meeting_hours: 16.0,
      sentiment_score: 70.0,
      risk_level: 'LOW',
      composite_risk_score: 41.0,
      anomaly_score: 0.380,
      active_alerts_count: 0,
    },
    {
      id: 'team_data',
      name: 'Data & Analytics',
      department: 'Data & AI',
      lead_name: 'Team Leader',
      member_count: 11,
      open_tasks: 35,
      completed_tasks: 40,
      active_workload_percent: 74.0,
      after_hours_percent: 21.0,
      weekly_meeting_hours: 18.0,
      sentiment_score: 73.0,
      risk_level: 'MODERATE',
      composite_risk_score: 54.0,
      anomaly_score: 0.520,
      active_alerts_count: 1,
    },
    {
      id: 'team_devops',
      name: 'Cloud & DevOps',
      department: 'Infrastructure',
      lead_name: 'Team Leader',
      member_count: 9,
      open_tasks: 51,
      completed_tasks: 36,
      active_workload_percent: 88.0,
      after_hours_percent: 36.0,
      weekly_meeting_hours: 17.5,
      sentiment_score: 58.0,
      risk_level: 'HIGH',
      composite_risk_score: 84.0,
      anomaly_score: 0.810,
      active_alerts_count: 2,
    },
    {
      id: 'team_mkt',
      name: 'Growth Marketing',
      department: 'Marketing',
      lead_name: 'Team Leader',
      member_count: 14,
      open_tasks: 29,
      completed_tasks: 35,
      active_workload_percent: 62.0,
      after_hours_percent: 12.0,
      weekly_meeting_hours: 19.0,
      sentiment_score: 79.0,
      risk_level: 'LOW',
      composite_risk_score: 32.0,
      anomaly_score: 0.290,
      active_alerts_count: 0,
    },
    {
      id: 'team_sales',
      name: 'Enterprise Sales',
      department: 'Commercial',
      lead_name: 'Team Leader',
      member_count: 16,
      open_tasks: 58,
      completed_tasks: 50,
      active_workload_percent: 79.0,
      after_hours_percent: 28.0,
      weekly_meeting_hours: 26.5,
      sentiment_score: 64.0,
      risk_level: 'MODERATE',
      composite_risk_score: 66.0,
      anomaly_score: 0.680,
      active_alerts_count: 1,
    },
    {
      id: 'team_cs',
      name: 'Customer Success',
      department: 'Support',
      lead_name: 'Team Leader',
      member_count: 15,
      open_tasks: 41,
      completed_tasks: 48,
      active_workload_percent: 65.0,
      after_hours_percent: 14.0,
      weekly_meeting_hours: 21.0,
      sentiment_score: 72.0,
      risk_level: 'LOW',
      composite_risk_score: 36.0,
      anomaly_score: 0.330,
      active_alerts_count: 0,
    },
    {
      id: 'team_hrops',
      name: 'People Operations',
      department: 'Human Resources',
      lead_name: 'Company HR',
      member_count: 7,
      open_tasks: 19,
      completed_tasks: 22,
      active_workload_percent: 54.0,
      after_hours_percent: 8.5,
      weekly_meeting_hours: 16.0,
      sentiment_score: 83.0,
      risk_level: 'LOW',
      composite_risk_score: 22.0,
      anomaly_score: 0.210,
      active_alerts_count: 0,
    },
  ];
  const { error: teamsErr } = await supabase.from('teams').upsert(teams, { onConflict: 'id' });
  if (teamsErr) console.warn('Teams upsert warning:', teamsErr.message);

  // 4. Employees (3 per team)
  const employees: any[] = [];
  teams.forEach((t) => {
    for (let i = 1; i <= 3; i++) {
      employees.push({
        id: `00000000-0000-0000-${t.id.replace('team_', '').padEnd(4, '0')}-00000000000${i}`.slice(0, 36),
        employee_code: `EMP-SB-${t.id.toUpperCase()}-${100 + i}`,
        team_id: t.id,
        department: t.department,
        pseudonym_id: `cohort_${t.id}_${i}`,
        is_active: true,
      });
    }
  });
  const { error: empErr } = await supabase.from('employees').upsert(employees, { onConflict: 'employee_code' });
  if (empErr) console.warn('Employees upsert warning:', empErr.message);

  // 5. 3 Months of Historical Telemetry (Weeks 1 to 14, spanning Month 1, Month 2, Month 3)
  // Completely DIFFERENT patterns from CSV demo:
  // Month 1: Weeks 1 - 4 (Normal baseline across enterprise)
  // Month 2: Weeks 5 - 9 (Engineering and DevOps hit major release, hours surge, after-hours up to 35%)
  // Month 3: Weeks 10 - 14 (Sales end of quarter push, Engineering stabilizes, DevOps remains elevated)
  const workActivities: any[] = [];
  const meetingsData: any[] = [];
  const tasksData: any[] = [];
  const weeklyFeatures: any[] = [];

  const startDate = new Date('2026-07-06'); // 14 weeks history up to Oct

  for (let w = 1; w <= 14; w++) {
    const weekLabel = `Week ${w}`;
    const weekDate = new Date(startDate.getTime() + (w - 1) * 7 * 24 * 60 * 60 * 1000);
    const dateStr = weekDate.toISOString().split('T')[0];

    for (const t of teams) {
      // Dynamic workload trajectory based on team and month
      let baseHours = 40.0;
      let afterHoursRatio = 12.0;
      let mtgCount = 12;
      let mtgHours = 12.0;
      let assigned = 25;
      let completed = 22;
      let commCount = 130;
      let deadlinePressure = 35.0;

      if (t.id === 'team_eng') {
        if (w <= 4) {
          // Month 1: Moderate
          baseHours = 41.5 + (w % 2);
          afterHoursRatio = 14.0 + w;
          mtgHours = 15.0 + w;
          deadlinePressure = 40.0 + w * 2;
        } else if (w <= 9) {
          // Month 2: Sprint surge
          baseHours = 48.0 + (w - 4) * 1.5;
          afterHoursRatio = 24.0 + (w - 4) * 2.2;
          mtgHours = 20.0 + (w - 4);
          assigned = 34 + (w - 4) * 2;
          completed = 25 + (w - 4);
          commCount = 180 + (w - 4) * 15;
          deadlinePressure = 65.0 + (w - 4) * 4;
        } else {
          // Month 3: Sustained high pressure
          baseHours = 52.0 - (w - 9) * 0.5;
          afterHoursRatio = 32.0;
          mtgHours = 22.5;
          assigned = 38;
          completed = 28;
          commCount = 220;
          deadlinePressure = 80.0;
        }
      } else if (t.id === 'team_devops') {
        if (w >= 6) {
          // Incident & migration surge
          baseHours = 50.0 + (w % 3);
          afterHoursRatio = 35.0 + (w % 4);
          mtgHours = 18.0;
          assigned = 32;
          completed = 24;
          commCount = 240;
          deadlinePressure = 85.0;
        } else {
          baseHours = 42.0;
          afterHoursRatio = 16.0;
        }
      } else if (t.id === 'team_sales') {
        if (w >= 10) {
          // End of quarter commercial push
          baseHours = 49.0;
          afterHoursRatio = 29.0;
          mtgHours = 28.0;
          deadlinePressure = 78.0;
        }
      } else {
        // Balanced steady cadence for others
        baseHours = 39.0 + (w % 3);
        afterHoursRatio = 10.0 + (w % 4);
        mtgHours = 14.0 + (w % 3);
        assigned = 20 + (w % 5);
        completed = assigned - 2;
      }

      const open = Math.max(0, assigned - completed);

      workActivities.push({
        team_id: t.id,
        week: weekLabel,
        date: dateStr,
        work_hours: Number(baseHours.toFixed(1)),
        after_hours_activity: Number(afterHoursRatio.toFixed(1)),
        focus_time_hours: Number(Math.max(10, 40 - mtgHours - afterHoursRatio * 0.2).toFixed(1)),
        communication_count: commCount,
        deadline_pressure: Number(deadlinePressure.toFixed(1)),
      });

      meetingsData.push({
        team_id: t.id,
        week: weekLabel,
        meeting_count: mtgCount,
        meeting_duration_hours: Number(mtgHours.toFixed(1)),
        avg_meeting_duration_minutes: 50.0,
        after_hours_meeting_count: Math.round(afterHoursRatio / 10),
      });

      tasksData.push({
        team_id: t.id,
        week: weekLabel,
        tasks_assigned: assigned,
        tasks_completed: completed,
        open_tasks: open,
        cycle_time_days: Number((3.5 + open * 0.1).toFixed(1)),
      });

      const featureVector = [
        Number(baseHours.toFixed(1)),
        Number(afterHoursRatio.toFixed(1)),
        mtgCount,
        Number(mtgHours.toFixed(1)),
        assigned,
        completed,
        commCount,
        Number(deadlinePressure.toFixed(1)),
        0.0, // Live mode does not fake NLP sentiment
      ];

      weeklyFeatures.push({
        team_id: t.id,
        week: weekLabel,
        work_hours: Number(baseHours.toFixed(1)),
        after_hours_activity: Number(afterHoursRatio.toFixed(1)),
        meeting_count: mtgCount,
        meeting_duration_hours: Number(mtgHours.toFixed(1)),
        tasks_assigned: assigned,
        tasks_completed: completed,
        communication_count: commCount,
        deadline_pressure: Number(deadlinePressure.toFixed(1)),
        sentiment_negative: 0.0,
        feature_vector: featureVector,
      });
    }
  }

  // Upsert in batches to Supabase
  console.log(`[Supabase Seeder] Inserting ${workActivities.length} work_activity records...`);
  await supabase.from('work_activity').upsert(workActivities);

  console.log(`[Supabase Seeder] Inserting ${meetingsData.length} meetings records...`);
  await supabase.from('meetings').upsert(meetingsData);

  console.log(`[Supabase Seeder] Inserting ${tasksData.length} tasks records...`);
  await supabase.from('tasks').upsert(tasksData);

  console.log(`[Supabase Seeder] Inserting ${weeklyFeatures.length} weekly_features records...`);
  await supabase.from('weekly_features').upsert(weeklyFeatures);

  // 6. Persistent Anomaly & Risk Results for 3 Months
  const riskResults = [
    {
      team_id: 'team_eng',
      period_week: 'Week 14',
      composite_score: 82.5,
      risk_level: 'HIGH',
      persistence_weeks: 6,
      jdr_demands_score: 84.0,
      jdr_resources_score: 42.0,
      recovery_buffer_percent: 16.0,
      data_sufficiency: 'SUFFICIENT_DATA',
      recommended_action: 'Rebalance upcoming sprint deliverables, enforce no-meeting focus blocks, and audit overtime.',
    },
    {
      team_id: 'team_devops',
      period_week: 'Week 14',
      composite_score: 84.0,
      risk_level: 'HIGH',
      persistence_weeks: 7,
      jdr_demands_score: 88.0,
      jdr_resources_score: 38.0,
      recovery_buffer_percent: 12.0,
      data_sufficiency: 'SUFFICIENT_DATA',
      recommended_action: 'Establish rotating on-call secondary support and automate alert triage to reduce evening interrupts.',
    },
    {
      team_id: 'team_sales',
      period_week: 'Week 14',
      composite_score: 66.0,
      risk_level: 'MODERATE',
      persistence_weeks: 3,
      jdr_demands_score: 68.0,
      jdr_resources_score: 55.0,
      recovery_buffer_percent: 32.0,
      data_sufficiency: 'SUFFICIENT_DATA',
      recommended_action: 'Monitor quota milestone pressure and consolidate cross-department review syncs.',
    },
    {
      team_id: 'team_prod',
      period_week: 'Week 14',
      composite_score: 62.0,
      risk_level: 'MODERATE',
      persistence_weeks: 2,
      jdr_demands_score: 64.0,
      jdr_resources_score: 58.0,
      recovery_buffer_percent: 36.0,
      data_sufficiency: 'SUFFICIENT_DATA',
      recommended_action: 'Prune recurring alignment meetings into asynchronous RFC documents.',
    },
    {
      team_id: 'team_des',
      period_week: 'Week 14',
      composite_score: 38.0,
      risk_level: 'LOW',
      persistence_weeks: 1,
      jdr_demands_score: 35.0,
      jdr_resources_score: 82.0,
      recovery_buffer_percent: 65.0,
      data_sufficiency: 'SUFFICIENT_DATA',
      recommended_action: 'Maintain healthy sprint cadence and design critique focus blocks.',
    },
  ];
  await supabase.from('risk_results').upsert(riskResults);

  // 7. Live Supabase Persistent Alerts
  const alerts = [
    {
      id: 'alt_sb_eng_01',
      title: 'Prolonged After-Hours Surge: Core Engineering',
      team_id: 'team_eng',
      indicator: 'After-Hours Activity',
      severity: 'HIGH',
      status: 'active',
      explanation: 'Core Engineering after-hours volume sustained above 32% threshold for 6 consecutive weeks.',
      baseline_comparison: '+18.4% above 3-month baseline',
      recommended_action: 'Implement meeting-free Fridays and review milestone deadline distribution with leads.',
      sustained_weeks: 6,
      contributing_factors: ['After-Hours Activity', 'Deadline Pressure Concentration', 'Weekly Work Hours'],
      date: '2026-10-14',
    },
    {
      id: 'alt_sb_devops_02',
      title: 'Acute On-Call & Overtime Strain: Cloud & DevOps',
      team_id: 'team_devops',
      indicator: 'On-Call Overtime Index',
      severity: 'HIGH',
      status: 'active',
      explanation: 'Overtime activity reached 36% during infrastructure migration, severely limiting recovery buffers.',
      baseline_comparison: '+20% above historical enterprise norm',
      recommended_action: 'Provide on-call compensatory recovery time and redistribute infrastructure backlog tickets.',
      sustained_weeks: 7,
      contributing_factors: ['On-Call Frequency', 'After-Hours Activity'],
      date: '2026-10-12',
    },
    {
      id: 'alt_sb_sales_03',
      title: 'High Meeting Density Alert: Enterprise Sales',
      team_id: 'team_sales',
      indicator: 'Synchronous Meeting Load',
      severity: 'MODERATE',
      status: 'in_review',
      explanation: 'Weekly meeting volume exceeded 26 hours, restricting client follow-up and prep time.',
      baseline_comparison: '+6.5 hrs above 3-month baseline',
      recommended_action: 'Audit internal status meetings and transition weekly sales syncs to async summaries.',
      sustained_weeks: 3,
      contributing_factors: ['Meeting Hours', 'Communication Velocity'],
      date: '2026-10-09',
    },
    {
      id: 'alt_sb_prod_04',
      title: 'Sprint Scope Creep: Product Management',
      team_id: 'team_prod',
      indicator: 'Open Backlog Velocity',
      severity: 'MODERATE',
      status: 'resolved',
      explanation: 'Open task backlog expanded by 35% without corresponding capacity reallocation.',
      baseline_comparison: '+12 tasks vs 3-month average',
      recommended_action: 'Conducted backlog grooming and deprioritized non-essential Q3 feature requests.',
      sustained_weeks: 2,
      contributing_factors: ['Tasks Assigned', 'Cycle Time'],
      date: '2026-09-28',
    },
  ];
  await supabase.from('alerts').upsert(alerts, { onConflict: 'id' });

  // 8. 3-Month Historical Reports
  const reports = [
    {
      id: 'rep_m1_2026',
      title: 'Month 1 Workforce Health Baseline (July - August 2026)',
      period: 'Month 1 (Weeks 1 - 4)',
      department: 'All Departments',
      type: 'monthly_summary',
      status: 'ready',
      metrics: { avgWorkload: 68, avgAfterHours: 14.5, totalAlerts: 1, healthyTeamsPct: 90 },
    },
    {
      id: 'rep_m2_2026',
      title: 'Month 2 Mid-Quarter Surge Analysis (August - September 2026)',
      period: 'Month 2 (Weeks 5 - 9)',
      department: 'Engineering & Infrastructure',
      type: 'monthly_summary',
      status: 'ready',
      metrics: { avgWorkload: 81, avgAfterHours: 26.0, totalAlerts: 4, healthyTeamsPct: 70 },
    },
    {
      id: 'rep_m3_2026',
      title: 'Month 3 Comprehensive Psychosocial Posture (September - October 2026)',
      period: 'Month 3 (Weeks 10 - 14)',
      department: 'All Departments',
      type: 'monthly_summary',
      status: 'ready',
      metrics: { avgWorkload: 76, avgAfterHours: 22.0, totalAlerts: 3, healthyTeamsPct: 80 },
    },
  ];
  await supabase.from('reports').upsert(reports, { onConflict: 'id' });

  console.log('[Supabase Seeder] Successfully seeded 3 months of live data into Supabase!');
}

// Execute if run directly
seedSupabaseData().catch((err) => {
  console.error('[Supabase Seeder] Fatal error:', err);
  process.exit(1);
});
