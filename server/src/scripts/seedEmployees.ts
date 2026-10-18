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
  throw new Error('[Seed Employees] SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY or SUPABASE_ANON_KEY must be configured in .env');
}

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const TEAM_SPECS = [
  { id: 'team_eng', prefix: 'ENG', dept: 'Engineering', count: 18 },
  { id: 'team_prod', prefix: 'PROD', dept: 'Product', count: 12 },
  { id: 'team_des', prefix: 'DES', dept: 'Design', count: 8 },
  { id: 'team_qa', prefix: 'QA', dept: 'Engineering', count: 10 },
  { id: 'team_data', prefix: 'DATA', dept: 'Data & AI', count: 11 },
  { id: 'team_devops', prefix: 'DEVOPS', dept: 'Infrastructure', count: 9 },
  { id: 'team_mkt', prefix: 'MKT', dept: 'Marketing', count: 14 },
  { id: 'team_sales', prefix: 'SALES', dept: 'Commercial', count: 16 },
  { id: 'team_cs', prefix: 'CS', dept: 'Support', count: 15 },
  { id: 'team_hrops', prefix: 'HROPS', dept: 'Human Resources', count: 7 },
];

async function seedEmployees() {
  console.log('[Seed Employees] Generating 120 employees across 10 teams...');

  const employeeRows: any[] = [];

  for (const team of TEAM_SPECS) {
    for (let i = 1; i <= team.count; i++) {
      const codeNum = String(i).padStart(3, '0');
      const employeeCode = `EMP-SB-${team.prefix}-${codeNum}`;
      const pseudonym = `cohort_${team.prefix.toLowerCase()}_${i}`;

      employeeRows.push({
        employee_code: employeeCode,
        team_id: team.id,
        department: team.dept,
        pseudonym_id: pseudonym,
        is_active: true,
      });
    }
  }

  console.log(`Generated ${employeeRows.length} employee records. Upserting in batches...`);

  for (let i = 0; i < employeeRows.length; i += 40) {
    const chunk = employeeRows.slice(i, i + 40);
    const { error } = await supabase.from('employees').upsert(chunk, { onConflict: 'employee_code' });
    if (error) {
      console.error(`Error in chunk ${i}:`, error.message);
    }
  }

  const { count, error } = await supabase.from('employees').select('*', { count: 'exact', head: true });
  console.log(`[Seed Employees] Completed. Total employees in Supabase: ${count}`, error ? error.message : '');
}

seedEmployees().catch(console.error);
