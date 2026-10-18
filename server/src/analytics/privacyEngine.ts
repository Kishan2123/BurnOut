/**
 * Differential Privacy & Data Minimization Engine
 * 
 * Research Reference:
 * - Dwork, C. (2006) "Differential Privacy", ICALP.
 * - Sweeney, L. (2002) "k-Anonymity: A Model for Protecting Privacy", Int. J. Uncertainty Fuzziness.
 */

export class PrivacyEngine {
  private epsilon: number; // Privacy parameter (e.g. 0.5)
  private totalEpsilonBudget: number = 10.0;
  private consumedBudget: number = 0.85;
  private minCohortSizeK: number = 5;

  constructor(epsilon: number = 0.5, minCohortSizeK: number = 5) {
    this.epsilon = epsilon;
    this.minCohortSizeK = minCohortSizeK;
  }

  getEpsilon(): number {
    return this.epsilon;
  }

  setEpsilon(val: number) {
    this.epsilon = Math.max(0.1, Math.min(2.0, val));
  }

  getConsumedBudget(): { consumed: number; total: number; percent: number } {
    return {
      consumed: Number(this.consumedBudget.toFixed(2)),
      total: this.totalEpsilonBudget,
      percent: Math.round((this.consumedBudget / this.totalEpsilonBudget) * 100),
    };
  }

  /**
   * Samples random noise from Laplace(0, b) where b = sensitivity / epsilon
   */
  sampleLaplace(sensitivity: number): number {
    const scale = sensitivity / this.epsilon;
    const u = Math.random() - 0.5;
    // Laplace quantile function: -b * sgn(u) * ln(1 - 2|u|)
    const noise = -scale * Math.sign(u) * Math.log(1 - 2 * Math.abs(u));
    // Increment privacy budget consumption slightly per query
    this.consumedBudget = Math.min(this.totalEpsilonBudget, this.consumedBudget + 0.005);
    return noise;
  }

  /**
   * Applies Differential Privacy to an aggregated count or percentage
   */
  applyLaplacePerturbation(value: number, sensitivity: number = 1.0, isPercentage: boolean = true): number {
    const noise = this.sampleLaplace(sensitivity);
    let perturbed = value + noise;
    if (isPercentage) {
      perturbed = Math.max(0, Math.min(100, Math.round(perturbed)));
    } else {
      perturbed = Math.max(0, Math.round(perturbed));
    }
    return perturbed;
  }

  /**
   * Enforces k-anonymity: ensures no data cohort smaller than K is exposed
   */
  checkKAnonymity(cohortSize: number): { allowed: boolean; reason?: string } {
    if (cohortSize < this.minCohortSizeK) {
      return {
        allowed: false,
        reason: `Cohort size (${cohortSize}) is below minimum k-anonymity threshold (k=${this.minCohortSizeK}). Aggregated cohort clustering required.`,
      };
    }
    return { allowed: true };
  }

  /**
   * Data Minimization pipeline
   * Ensures no raw text, message body, or employee PII is retained
   */
  minimizeWorkMetadata(rawInput: {
    userPseudonymId: string;
    actionType: 'task_update' | 'meeting' | 'email_sent';
    timestamp: Date;
    durationMinutes?: number;
    rawTextLength?: number;
  }) {
    // Only return temporal and volume metadata; never store or pass rawText or identities
    const date = new Date(rawInput.timestamp);
    const hour = date.getHours();
    const dayOfWeek = date.getDay();
    const isAfterHours = hour < 8 || hour >= 18 || dayOfWeek === 0 || dayOfWeek === 6;

    return {
      cohortId: `cohort_${rawInput.userPseudonymId.substring(0, 3)}`,
      hourOfDay: hour,
      dayOfWeek,
      isAfterHours,
      durationMinutes: rawInput.durationMinutes || 0,
      timestampMinuteBucket: Math.floor(date.getTime() / (1000 * 60 * 15)) * (1000 * 60 * 15), // 15-min bucket
    };
  }
}

export const globalPrivacyEngine = new PrivacyEngine(0.5, 5);
