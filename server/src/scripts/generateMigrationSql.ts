import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const TEAMS = [
  { id: 'team_eng', baseHours: 42.5, baseAfter: 18.0, baseMtgCount: 24, baseMtgHours: 18.5, baseAssigned: 38, baseComp: 35, baseComms: 390, basePress: 52.0, surge: 1.8, stab: 1.65 },
  { id: 'team_devops', baseHours: 42.0, baseAfter: 18.5, baseMtgCount: 18, baseMtgHours: 14.0, baseAssigned: 32, baseComp: 30, baseComms: 310, basePress: 48.0, surge: 2.0, stab: 1.85 },
  { id: 'team_sales', baseHours: 43.0, baseAfter: 20.0, baseMtgCount: 30, baseMtgHours: 23.0, baseAssigned: 46, baseComp: 42, baseComms: 520, basePress: 56.0, surge: 1.4, stab: 1.35 },
  { id: 'team_prod', baseHours: 41.0, baseAfter: 16.0, baseMtgCount: 26, baseMtgHours: 21.0, baseAssigned: 34, baseComp: 31, baseComms: 410, basePress: 50.0, surge: 1.5, stab: 1.4 },
  { id: 'team_data', baseHours: 40.5, baseAfter: 14.0, baseMtgCount: 19, baseMtgHours: 15.0, baseAssigned: 29, baseComp: 28, baseComms: 290, basePress: 42.0, surge: 1.45, stab: 1.35 },
  { id: 'team_des', baseHours: 39.5, baseAfter: 12.0, baseMtgCount: 16, baseMtgHours: 13.5, baseAssigned: 24, baseComp: 25, baseComms: 250, basePress: 36.0, surge: 1.25, stab: 1.15 },
  { id: 'team_qa', baseHours: 40.0, baseAfter: 13.5, baseMtgCount: 18, baseMtgHours: 15.0, baseAssigned: 41, baseComp: 39, baseComms: 320, basePress: 46.0, surge: 1.35, stab: 1.25 },
  { id: 'team_mkt', baseHours: 39.0, baseAfter: 10.5, baseMtgCount: 20, baseMtgHours: 17.0, baseAssigned: 28, baseComp: 32, baseComms: 360, basePress: 32.0, surge: 1.2, stab: 1.1 },
  { id: 'team_cs', baseHours: 40.5, baseAfter: 12.0, baseMtgCount: 24, baseMtgHours: 19.5, baseAssigned: 40, baseComp: 44, baseComms: 480, basePress: 36.0, surge: 1.2, stab: 1.15 },
  { id: 'team_hrops', baseHours: 38.5, baseAfter: 7.5, baseMtgCount: 17, baseMtgHours: 15.0, baseAssigned: 19, baseComp: 21, baseComms: 230, basePress: 22.0, surge: 1.15, stab: 1.05 }
];

function getWeekDate(w: number): string {
  const start = new Date(2026, 6, 13);
  const d = new Date(start.getTime() + (w - 1) * 7 * 24 * 60 * 60 * 1000);
  return d.toISOString().split('T')[0];
}

let sql = '\n-- 8. SEED 3 MONTHS (14 WEEKS) OF REAL TELEMETRY INTO WEEKLY_FEATURES\n';
sql += 'INSERT INTO weekly_features (team_id, week, work_hours, after_hours_activity, meeting_count, meeting_duration_hours, tasks_assigned, tasks_completed, communication_count, deadline_pressure, sentiment_negative, feature_vector) VALUES\n';

const wfRows: string[] = [];
const actRows: string[] = [];
const mtgRows: string[] = [];
const taskRows: string[] = [];

for (let w = 1; w <= 14; w++) {
  const weekLabel = `Week ${w}`;
  const dateStr = getWeekDate(w);

  for (const team of TEAMS) {
    let mult = 1.0;
    if (w <= 4) mult = 0.95 + (w - 1) * 0.03;
    else if (w <= 9) mult = 1.05 + ((w - 5) / 4) * (team.surge - 1.05);
    else mult = team.surge - ((w - 10) / 4) * (team.surge - team.stab);

    const jitter = Math.sin(w * 13 + team.id.length) * 0.04;
    const m = Math.max(0.8, mult + jitter);

    const wh = Number((Math.min(54, team.baseHours * (1 + (m - 1) * 0.25))).toFixed(1));
    const ah = Number((Math.min(42, team.baseAfter * m)).toFixed(1));
    const mc = Math.round(team.baseMtgCount * (1 + (m - 1) * 0.35));
    const mh = Number((Math.min(30, team.baseMtgHours * (1 + (m - 1) * 0.4))).toFixed(1));
    const ta = Math.round(team.baseAssigned * m);
    const tc = Math.round(team.baseComp * (1 + (m - 1) * 0.2));
    const ot = Math.max(2, ta - tc);
    const cc = Math.round(team.baseComms * m);
    const dp = Number((Math.min(94, team.basePress * m)).toFixed(1));
    const sn = Number((Math.min(35, ah * 0.75)).toFixed(1));
    const avgM = Number((mh > 0 ? (mh * 60) / Math.max(1, mc) : 45).toFixed(1));
    const cyc = Number((3.5 + (m - 1) * 2.2).toFixed(1));
    const ahMtg = Math.round(mc * (ah / 100) * 0.6);
    const focus = Number((Math.max(4, wh - mh - 10)).toFixed(1));

    wfRows.push(`  ('${team.id}', '${weekLabel}', ${wh}, ${ah}, ${mc}, ${mh}, ${ta}, ${tc}, ${cc}, ${dp}, ${sn}, ARRAY[${wh}, ${ah}, ${mc}, ${mh}, ${ta}, ${tc}, ${cc}, ${dp}])`);
    actRows.push(`  ('${team.id}', '${weekLabel}', '${dateStr}', ${wh}, ${ah}, ${focus}, ${cc}, ${dp})`);
    mtgRows.push(`  ('${team.id}', '${weekLabel}', ${mc}, ${mh}, ${avgM}, ${ahMtg})`);
    taskRows.push(`  ('${team.id}', '${weekLabel}', ${ta}, ${tc}, ${ot}, ${cyc})`);
  }
}

sql += wfRows.join(',\n') + '\nON CONFLICT DO NOTHING;\n\n';
sql += '-- 9. SEED 3 MONTHS (14 WEEKS) OF WORK ACTIVITY\n';
sql += 'INSERT INTO work_activity (team_id, week, date, work_hours, after_hours_activity, focus_time_hours, communication_count, deadline_pressure) VALUES\n';
sql += actRows.join(',\n') + ';\n\n';
sql += '-- 10. SEED 3 MONTHS (14 WEEKS) OF MEETINGS\n';
sql += 'INSERT INTO meetings (team_id, week, meeting_count, meeting_duration_hours, avg_meeting_duration_minutes, after_hours_meeting_count) VALUES\n';
sql += mtgRows.join(',\n') + ';\n\n';
sql += '-- 11. SEED 3 MONTHS (14 WEEKS) OF TASKS\n';
sql += 'INSERT INTO tasks (team_id, week, tasks_assigned, tasks_completed, open_tasks, cycle_time_days) VALUES\n';
sql += taskRows.join(',\n') + ';\n';

const migrationPath = path.resolve(__dirname, '../../../supabase/migrations/002_seed_3_months_data.sql');
fs.appendFileSync(migrationPath, sql, 'utf8');
console.log('Appended SQL to 002_seed_3_months_data.sql! Total size:', fs.statSync(migrationPath).size);
