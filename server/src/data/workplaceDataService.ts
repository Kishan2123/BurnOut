import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface WorkplaceRecord {
  employee_id: string;
  team: string;
  department: string;
  week: string;
  work_hours: number;
  after_hours_activity: number;
  meeting_count: number;
  meeting_duration_hours: number;
  tasks_assigned: number;
  tasks_completed: number;
  communication_count: number;
  deadline_pressure: number;
  sentiment_negative: number;
}

const REQUIRED_COLUMNS = [
  'employee_id',
  'team',
  'department',
  'week',
  'work_hours',
  'after_hours_activity',
  'meeting_count',
  'meeting_duration_hours',
  'tasks_assigned',
  'tasks_completed',
  'communication_count',
  'deadline_pressure',
  'sentiment_negative',
];

class WorkplaceDataService {
  private records: WorkplaceRecord[] = [];
  private isLoaded = false;

  constructor() {
    this.loadData();
  }

  public loadData(): WorkplaceRecord[] {
    if (this.isLoaded && this.records.length > 0) {
      return this.records;
    }

    const candidatePaths = [
      path.resolve(__dirname, 'workplaceData.csv'),
      path.resolve(__dirname, '../../src/data/workplaceData.csv'),
      path.resolve(process.cwd(), 'src/data/workplaceData.csv'),
      path.resolve(process.cwd(), 'server/src/data/workplaceData.csv'),
    ];

    let filePath = '';
    for (const candidate of candidatePaths) {
      if (fs.existsSync(candidate)) {
        filePath = candidate;
        break;
      }
    }

    if (!filePath) {
      console.warn('[WorkplaceDataService] CSV file not found in candidate paths. Initializing empty dataset.');
      return [];
    }

    try {
      const fileContent = fs.readFileSync(filePath, 'utf-8');
      this.records = this.parseCsv(fileContent);
      this.isLoaded = true;
      console.log(`[WorkplaceDataService] Loaded ${this.records.length} synthetic workplace records from ${filePath}`);
    } catch (err) {
      console.error('[WorkplaceDataService] Failed to read or parse CSV:', err);
      this.records = [];
    }

    return this.records;
  }

  private parseCsv(content: string): WorkplaceRecord[] {
    const lines = content.split(/\r?\n/).filter((line) => line.trim().length > 0);
    if (lines.length === 0) return [];

    const headers = lines[0].split(',').map((h) => h.trim());
    
    // Validate required columns
    for (const col of REQUIRED_COLUMNS) {
      if (!headers.includes(col)) {
        throw new Error(`[WorkplaceDataService] Missing required column in CSV: ${col}`);
      }
    }

    const colIndices = new Map<string, number>();
    headers.forEach((h, idx) => colIndices.set(h, idx));

    const results: WorkplaceRecord[] = [];

    for (let i = 1; i < lines.length; i++) {
      const row = lines[i].split(',').map((cell) => cell.trim());
      if (row.length < headers.length) continue;

      const getVal = (col: string) => row[colIndices.get(col)!];
      const getNum = (col: string) => {
        const val = parseFloat(getVal(col));
        return isNaN(val) ? 0 : val;
      };

      const record: WorkplaceRecord = {
        employee_id: getVal('employee_id'),
        team: getVal('team'),
        department: getVal('department'),
        week: getVal('week'),
        work_hours: getNum('work_hours'),
        after_hours_activity: getNum('after_hours_activity'),
        meeting_count: getNum('meeting_count'),
        meeting_duration_hours: getNum('meeting_duration_hours'),
        tasks_assigned: getNum('tasks_assigned'),
        tasks_completed: getNum('tasks_completed'),
        communication_count: getNum('communication_count'),
        deadline_pressure: getNum('deadline_pressure'),
        sentiment_negative: getNum('sentiment_negative'),
      };

      results.push(record);
    }

    return results;
  }

  public getAllRecords(): WorkplaceRecord[] {
    if (!this.isLoaded) {
      this.loadData();
    }
    return [...this.records];
  }

  public filterRecords(teamId?: string, week?: string): WorkplaceRecord[] {
    let list = this.getAllRecords();

    if (teamId && teamId.toLowerCase() !== 'all') {
      list = list.filter((r) => r.team.toLowerCase() === teamId.toLowerCase());
    }

    if (week && week.toLowerCase() !== 'all') {
      list = list.filter((r) => r.week.toLowerCase() === week.toLowerCase());
    }

    return list;
  }

  public getTeams(): string[] {
    const list = this.getAllRecords();
    return Array.from(new Set(list.map((r) => r.team)));
  }

  public getWeeks(): string[] {
    const list = this.getAllRecords();
    return Array.from(new Set(list.map((r) => r.week)));
  }
}

export const workplaceDataService = new WorkplaceDataService();
