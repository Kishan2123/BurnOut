import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const SUPABASE_URL = process.env.SUPABASE_URL || '';
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || '';

if (!SUPABASE_URL || !SUPABASE_KEY) {
  throw new Error('[Seed Telemetrics] SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY or SUPABASE_ANON_KEY must be configured in .env');
}

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

interface TeamTemplate {
  teamId: string;
  name: string;
  dept: string;
  baseHours: number;
  baseAfterHours: number;
  baseMeetings: number;
  baseMeetingHours: number;
  baseAssigned: number;
  baseCompleted: number;
  baseComms: number;
  basePressure: number;
  surgeMonth2: number; // multiplier for Month 2 (crunch)
  stabilizeMonth3: number; // multiplier for Month 3
}

const TEAMS: TeamTemplate[] = [
  {
    teamId: 'team_eng',
    name: 'Core Engineering',
    dept: 'Engineering',
    baseHours: 42.5,
    baseAfterHours: 18.0,
    baseMeetings: 24,
    baseMeetingHours: 18.5,
    baseAssigned: 38,
    baseCompleted: 35,
    baseComms: 390,
    basePressure: 52.0,
    surgeMonth2: 1.8,
    stabilizeMonth3: 1.65,
  },
  {
    teamId: 'team_devops',
    name: 'Cloud & DevOps',
    dept: 'Infrastructure',
    baseHours: 42.0,
    baseAfterHours: 18.5,
    baseMeetings: 18,
    baseMeetingHours: 14.0,
    baseAssigned: 32,
    baseCompleted: 30,
    baseComms: 310,
    basePressure: 48.0,
    surgeMonth2: 2.0,
    stabilizeMonth3: 1.85,
  },
  {
    teamId: 'team_sales',
    name: 'Enterprise Sales',
    dept: 'Commercial',
    baseHours: 43.0,
    baseAfterHours: 20.0,
    baseMeetings: 30,
    baseMeetingHours: 23.0,
    baseAssigned: 46,
    baseCompleted: 42,
    baseComms: 520,
    basePressure: 56.0,
    surgeMonth2: 1.4,
    stabilizeMonth3: 1.35,
  },
  {
    teamId: 'team_prod',
    name: 'Product Management',
    dept: 'Product',
    baseHours: 41.0,
    baseAfterHours: 16.0,
    baseMeetings: 26,
    baseMeetingHours: 21.0,
    baseAssigned: 34,
    baseCompleted: 31,
    baseComms: 410,
    basePressure: 50.0,
    surgeMonth2: 1.5,
    stabilizeMonth3: 1.4,
  },
  {
    teamId: 'team_data',
    name: 'Data & Analytics',
    dept: 'Data & AI',
    baseHours: 40.5,
    baseAfterHours: 14.0,
    baseMeetings: 19,
    baseMeetingHours: 15.0,
    baseAssigned: 29,
    baseCompleted: 28,
    baseComms: 290,
    basePressure: 42.0,
    surgeMonth2: 1.45,
    stabilizeMonth3: 1.35,
  },
  {
    teamId: 'team_des',
    name: 'Product Design',
    dept: 'Design',
    baseHours: 39.5,
    baseAfterHours: 12.0,
    baseMeetings: 16,
    baseMeetingHours: 13.5,
    baseAssigned: 24,
    baseCompleted: 25,
    baseComms: 250,
    basePressure: 36.0,
    surgeMonth2: 1.25,
    stabilizeMonth3: 1.15,
  },
  {
    teamId: 'team_qa',
    name: 'Quality Assurance',
    dept: 'Engineering',
    baseHours: 40.0,
    baseAfterHours: 13.5,
    baseMeetings: 18,
    baseMeetingHours: 15.0,
    baseAssigned: 41,
    baseCompleted: 39,
    baseComms: 320,
    basePressure: 46.0,
    surgeMonth2: 1.35,
    stabilizeMonth3: 1.25,
  },
  {
    teamId: 'team_mkt',
    name: 'Growth Marketing',
    dept: 'Marketing',
    baseHours: 39.0,
    baseAfterHours: 10.5,
    baseMeetings: 20,
    baseMeetingHours: 17.0,
    baseAssigned: 28,
    baseCompleted: 32,
    baseComms: 360,
    basePressure: 32.0,
    surgeMonth2: 1.2,
    stabilizeMonth3: 1.1,
  },
  {
    teamId: 'team_cs',
    name: 'Customer Success',
    dept: 'Support',
    baseHours: 40.5,
    baseAfterHours: 12.0,
    baseMeetings: 24,
    baseMeetingHours: 19.5,
    baseAssigned: 40,
    baseCompleted: 44,
    baseComms: 480,
    basePressure: 36.0,
    surgeMonth2: 1.2,
    stabilizeMonth3: 1.15,
  },
  {
    teamId: 'team_hrops',
    name: 'People Operations',
    dept: 'Human Resources',
    baseHours: 38.5,
    baseAfterHours: 7.5,
    baseMeetings: 17,
    baseMeetingHours: 15.0,
    baseAssigned: 19,
    baseCompleted: 21,
    baseComms: 230,
    basePressure: 22.0,
    surgeMonth2: 1.15,
    stabilizeMonth3: 1.05,
  },
];

// Start date: July 13, 2026 (Week 1) through October 12, 2026 (Week 14)
function getWeekDate(weekNum: number): string {
  const start = new Date(2026, 6, 13); // July 13, 2026
  const weekDate = new Date(start.getTime() + (weekNum - 1) * 7 * 24 * 60 * 60 * 1000);
  return weekDate.toISOString().split('T')[0];
}

async function runSeed() {
  console.log('[Seed] Starting generation of 3 months (14 weeks) telemetry for all 10 teams...');

  const weeklyFeaturesList: any[] = [];
  const workActivityList: any[] = [];
  const meetingsList: any[] = [];
  const tasksList: any[] = [];

  for (let w = 1; w <= 14; w++) {
    const weekLabel = `Week ${w}`;
    const dateStr = getWeekDate(w);

    // Multiplier for phase:
    // Weeks 1-4 (Month 1): 1.0 (Baseline)
    // Weeks 5-9 (Month 2): ramp to surge
    // Weeks 10-14 (Month 3): plateau at stabilize
    for (const team of TEAMS) {
      let phaseMult = 1.0;
      if (w <= 4) {
        phaseMult = 0.95 + (w - 1) * 0.03; // ~0.95 to 1.04
      } else if (w <= 9) {
        const t = (w - 5) / 4; // 0 to 1
        phaseMult = 1.05 + t * (team.surgeMonth2 - 1.05);
      } else {
        const t = (w - 10) / 4;
        phaseMult = team.surgeMonth2 - t * (team.surgeMonth2 - team.stabilizeMonth3);
      }

      // Add small deterministic jitter
      const jitter = Math.sin(w * 13 + team.name.length) * 0.04;
      const effectiveMult = Math.max(0.8, phaseMult + jitter);

      const workHours = Number((Math.min(54, team.baseHours * (1 + (effectiveMult - 1) * 0.25))).toFixed(1));
      const afterHours = Number((Math.min(42, team.baseAfterHours * effectiveMult)).toFixed(1));
      const meetingCount = Math.round(team.baseMeetings * (1 + (effectiveMult - 1) * 0.35));
      const meetingHours = Number((Math.min(30, team.baseMeetingHours * (1 + (effectiveMult - 1) * 0.4))).toFixed(1));
      const tasksAssigned = Math.round(team.baseAssigned * effectiveMult);
      const tasksCompleted = Math.round(team.baseCompleted * (1 + (effectiveMult - 1) * 0.2));
      const openTasks = Math.max(2, tasksAssigned - tasksCompleted);
      const commsCount = Math.round(team.baseComms * effectiveMult);
      const deadlinePressure = Number((Math.min(94, team.basePressure * effectiveMult)).toFixed(1));
      const avgDuration = Number((meetingHours > 0 ? (meetingHours * 60) / Math.max(1, meetingCount) : 45).toFixed(1));
      const cycleTime = Number((3.5 + (effectiveMult - 1) * 2.2).toFixed(1));

      // 1. Weekly feature row
      weeklyFeaturesList.push({
        team_id: team.teamId,
        week: weekLabel,
        work_hours: workHours,
        after_hours_activity: afterHours,
        meeting_count: meetingCount,
        meeting_duration_hours: meetingHours,
        tasks_assigned: tasksAssigned,
        tasks_completed: tasksCompleted,
        communication_count: commsCount,
        deadline_pressure: deadlinePressure,
        sentiment_negative: Number((Math.min(35, afterHours * 0.75)).toFixed(1)),
        feature_vector: [
          workHours,
          afterHours,
          meetingCount,
          meetingHours,
          tasksAssigned,
          tasksCompleted,
          commsCount,
          deadlinePressure,
        ],
      });

      // 2. Work Activity row
      workActivityList.push({
        team_id: team.teamId,
        week: weekLabel,
        date: dateStr,
        work_hours: workHours,
        after_hours_activity: afterHours,
        focus_time_hours: Number((Math.max(4, workHours - meetingHours - 10)).toFixed(1)),
        communication_count: commsCount,
        deadline_pressure: deadlinePressure,
      });

      // 3. Meeting row
      meetingsList.push({
        team_id: team.teamId,
        week: weekLabel,
        meeting_count: meetingCount,
        meeting_duration_hours: meetingHours,
        avg_meeting_duration_minutes: avgDuration,
        after_hours_meeting_count: Math.round(meetingCount * (afterHours / 100) * 0.6),
      });

      // 4. Task row
      tasksList.push({
        team_id: team.teamId,
        week: weekLabel,
        tasks_assigned: tasksAssigned,
        tasks_completed: tasksCompleted,
        open_tasks: openTasks,
        cycle_time_days: cycleTime,
      });
    }
  }

  console.log(`[Seed] Generated ${weeklyFeaturesList.length} rows per table. Inserting into Supabase...`);

  // Batch insert in chunks of 50
  async function batchInsert(table: string, rows: any[]) {
    console.log(`Inserting into ${table}... (${rows.length} rows)`);
    for (let i = 0; i < rows.length; i += 50) {
      const chunk = rows.slice(i, i + 50);
      const { error } = await supabase.from(table).upsert(chunk);
      if (error) {
        console.error(`Error inserting into ${table}:`, error.message);
      }
    }
    const { count } = await supabase.from(table).select('*', { count: 'exact', head: true });
    console.log(`Done ${table}, current row count in Supabase: ${count}`);
  }

  await batchInsert('weekly_features', weeklyFeaturesList);
  await batchInsert('work_activity', workActivityList);
  await batchInsert('meetings', meetingsList);
  await batchInsert('tasks', tasksList);

  console.log('[Seed] Supabase insertion completed successfully!');
}

runSeed().catch((err) => {
  console.error('[Seed Error]:', err);
});
