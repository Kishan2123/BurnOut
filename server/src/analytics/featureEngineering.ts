import { WorkplaceRecord } from '../data/workplaceDataService.js';

/**
 * Feature Engineering for Workplace Analytics & Anomaly Detection
 * 
 * Extracts numerical feature vectors from synthetic workplace activity records.
 * 
 * Features list:
 * 0: work_hours
 * 1: after_hours_activity
 * 2: meeting_count
 * 3: meeting_duration_hours
 * 4: tasks_assigned
 * 5: tasks_completed
 * 6: communication_count
 * 7: deadline_pressure
 * 8: sentiment_negative
 * 
 * IMPORTANT DEMO DISCLAIMER:
 * Note: sentiment_negative is a DEMO analytical feature for the prototype
 * and is NOT derived from real employee messages or individual communications.
 */

export const FEATURE_NAMES = [
  'Work Hours',
  'After-Hours Activity Ratio (%)',
  'Meeting Count',
  'Meeting Duration (hrs)',
  'Tasks Assigned',
  'Tasks Completed',
  'Communication Count',
  'Deadline Pressure Score',
  'Sentiment Negative Score (Demo Feature)',
];

export interface ProcessedFeatureVector {
  vector: number[];
  recordId: string;
  team: string;
  week: string;
}

/**
 * Converts a single WorkplaceRecord into a 9-dimensional feature vector for analytical modeling.
 */
export function extractFeatureVector(record: WorkplaceRecord): number[] {
  return [
    record.work_hours,
    record.after_hours_activity,
    record.meeting_count,
    record.meeting_duration_hours,
    record.tasks_assigned,
    record.tasks_completed,
    record.communication_count,
    record.deadline_pressure,
    record.sentiment_negative, // DEMO analytical feature only, NOT derived from real messages
  ];
}

/**
 * Converts multiple WorkplaceRecords into processed feature vectors.
 */
export function extractFeatureMatrix(records: WorkplaceRecord[]): ProcessedFeatureVector[] {
  return records.map((record) => ({
    vector: extractFeatureVector(record),
    recordId: record.employee_id,
    team: record.team,
    week: record.week,
  }));
}

/**
 * Aggregates records for a team over a specific week or all weeks into an average feature vector.
 */
export function aggregateFeatureVector(records: WorkplaceRecord[]): number[] {
  if (records.length === 0) {
    return [0, 0, 0, 0, 0, 0, 0, 0, 0];
  }

  const sums = new Array(9).fill(0);
  for (const record of records) {
    const vec = extractFeatureVector(record);
    for (let i = 0; i < 9; i++) {
      sums[i] += vec[i];
    }
  }

  return sums.map((val) => Number((val / records.length).toFixed(2)));
}
