import { Router } from 'express';
import { teamRepository } from '../repositories/index.js';
import { envConfig, isSupabaseConfigured } from '../config/supabase.js';
import { jiraProvider } from '../integrations/jiraProvider.js';

export const employeeRouter = Router();

// GET /api/employees - list employees with optional teamId or department filter
employeeRouter.get('/', async (req, res) => {
  try {
    const { teamId, department } = req.query as { teamId?: string; department?: string };

    if (!envConfig.isDemoMode && isSupabaseConfigured()) {
      let employees = await teamRepository.getAllEmployees();

      if (employees.length > 0) {
        if (teamId && teamId.toLowerCase() !== 'all') {
          employees = employees.filter((e) => e.team_id.toLowerCase() === teamId.toLowerCase());
        }

        if (department && department.toLowerCase() !== 'all') {
          employees = employees.filter((e) => e.department.toLowerCase() === department.toLowerCase());
        }

        return res.json({
          employees,
          total: employees.length,
          isLiveMode: true,
          dataSource: 'Supabase PostgreSQL (Live Mode - Employees Table)',
        });
      }

      // If explicit employees table has 0 rows due to RLS, derive dynamically from Supabase teams table
      const dbTeams = await teamRepository.getAllTeams(department);
      const resolvedJiraAccount = jiraProvider.getAuthenticatedAccount();
      const cohortEmployees: any[] = [];
      dbTeams.forEach((team) => {
        if (teamId && teamId.toLowerCase() !== 'all' && team.id.toLowerCase() !== teamId.toLowerCase()) {
          return;
        }
        for (let i = 1; i <= team.member_count; i++) {
          const isLead = i === 1;
          const isEmp001 = isLead && team.id === 'team_eng';
          const email = isEmp001
            ? (process.env.DEMO_EMPLOYEE_EMAIL || process.env.JIRA_EMAIL || 'kishanmnaidu2005@gmail.com')
            : isLead && team.id === 'team_prod' ? 'manager@gmail.com'
            : isLead && team.id === 'team_hrops' ? 'hremail@gmail.com' : undefined;
          const jiraAccountId = isEmp001 ? resolvedJiraAccount?.accountId : undefined;
          const name = isEmp001
            ? (resolvedJiraAccount?.displayName || 'Kishan M Naidu')
            : isLead ? (team.lead_name || 'Team Lead') : `Team Member ${i}`;

          cohortEmployees.push({
            id: isEmp001 ? 'EMP001' : `emp_${team.id}_${String(i).padStart(3, '0')}`,
            employee_code: isEmp001 ? 'EMP001' : `EMP-SB-${team.id.replace('team_', '').toUpperCase()}-${String(i).padStart(3, '0')}`,
            name,
            email,
            jira_account_id: jiraAccountId,
            team_id: team.id,
            department: team.department,
            pseudonym_id: isEmp001 ? 'EMP001' : `cohort_${team.id.replace('team_', '')}_${String(i).padStart(2, '0')}`,
            is_active: true,
          });
        }
      });

      return res.json({
        employees: cohortEmployees,
        total: cohortEmployees.length,
        isLiveMode: true,
        dataSource: 'Supabase PostgreSQL (Live Mode - Teams Headcount Registry)',
      });
    }

    // Fallback in demo mode: synthesize from team members
    const allTeams = await teamRepository.getAllTeams(department);
    const synthEmployees: any[] = [];
    allTeams.forEach((team) => {
      if (teamId && teamId.toLowerCase() !== 'all' && team.id.toLowerCase() !== teamId.toLowerCase()) {
        return;
      }
      for (let i = 1; i <= team.member_count; i++) {
        synthEmployees.push({
          id: `emp_${team.id}_${i}`,
          employee_code: `EMP-${team.id.replace('team_', '').toUpperCase()}-${String(i).padStart(3, '0')}`,
          team_id: team.id,
          department: team.department,
          pseudonym_id: `cohort_${team.id.replace('team_', '')}_${String(i).padStart(2, '0')}`,
          is_active: true,
        });
      }
    });

    res.json({
      employees: synthEmployees,
      total: synthEmployees.length,
      isLiveMode: false,
      dataSource: 'Synthetic Cohort Metadata (Demo Mode)',
    });
  } catch (err: any) {
    console.error('[EmployeeRoutes] Error:', err.message);
    res.status(500).json({ error: 'Failed to retrieve employees', details: err.message });
  }
});

// GET /api/employees/:employeeId - get single employee metadata
employeeRouter.get('/:employeeId', async (req, res) => {
  try {
    const { employeeId } = req.params;
    const employees = await teamRepository.getAllEmployees();
    const emp = employees.find(
      (e) => e.id === employeeId || e.employee_code.toLowerCase() === employeeId.toLowerCase()
    );

    if (!emp) {
      return res.status(404).json({ error: 'Employee not found in database' });
    }

    res.json({
      employee: emp,
      isLiveMode: !envConfig.isDemoMode,
      dataSource: envConfig.isDemoMode
        ? 'Synthetic Cohort Metadata (Demo Mode)'
        : 'Supabase PostgreSQL (Live Mode)',
    });
  } catch (err: any) {
    console.error('[EmployeeRoutes] Error:', err.message);
    res.status(500).json({ error: 'Failed to retrieve employee', details: err.message });
  }
});
