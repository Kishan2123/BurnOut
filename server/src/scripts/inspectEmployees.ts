import { getSupabaseAdminClient } from '../config/supabase.js';

async function main() {
  const client = getSupabaseAdminClient();
  if (!client) {
    console.log('No client');
    return;
  }
  const { data: emp, error: errEmp } = await client.from('employees').select('*');
  console.log('Employees in DB count:', emp?.length, 'error:', errEmp ? errEmp.message : 'none');
  if (emp && emp.length > 0) {
    console.log('Employees:', JSON.stringify(emp.slice(0, 5), null, 2));
  }
  const { data: teams, error: errTeams } = await client.from('teams').select('id, name');
  console.log('Teams count:', teams?.length, 'error:', errTeams ? errTeams.message : 'none');
  if (teams && teams.length > 0) {
    console.log('Teams:', teams.map(t => t.id));
  }
}

main().catch(console.error);
