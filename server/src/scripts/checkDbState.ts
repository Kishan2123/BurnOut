import { getSupabaseAdminClient } from '../config/supabase.js';

async function main() {
  const client = getSupabaseAdminClient()!;
  
  // 1. Check reports table
  const { data: reports, error: errRep } = await client.from('reports').select('*').limit(5);
  console.log('Reports query count:', reports?.length, 'error:', errRep ? errRep.message : 'none');
  if (reports && reports.length > 0) {
    console.log('Sample report:', reports[0]);
  }

  // 2. Check alerts table
  const { data: alerts, error: errAlt } = await client.from('alerts').select('*').limit(5);
  console.log('Alerts query count:', alerts?.length, 'error:', errAlt ? errAlt.message : 'none');

  // 3. Check risk_results table
  const { data: risks, error: errRisk } = await client.from('risk_results').select('*').limit(5);
  console.log('Risk results count:', risks?.length, 'error:', errRisk ? errRisk.message : 'none');

  // 4. Check anomaly_results table
  const { data: anomalies, error: errAnom } = await client.from('anomaly_results').select('*').limit(5);
  console.log('Anomaly results count:', anomalies?.length, 'error:', errAnom ? errAnom.message : 'none');
}

main().catch(console.error);
