export interface DistanceMilestone {
  distance: number;
  coins: number;
  diamonds: number;
}

export const DISTANCE_MILESTONES: DistanceMilestone[] = [
  { distance: 500, coins: 25, diamonds: 10 },
  { distance: 1000, coins: 50, diamonds: 25 },
  { distance: 2000, coins: 100, diamonds: 50 },
  { distance: 5000, coins: 250, diamonds: 125 },
];

/**
 * Tracks survival distance milestones so each reward is granted
 * exactly ONCE per run.
 */
export class RewardManager {
  private claimed = new Set<number>();

  public resetRun(): void {
    this.claimed.clear();
  }

  public checkMilestones(distanceMeters: number): DistanceMilestone[] {
    const earned: DistanceMilestone[] = [];
    for (const m of DISTANCE_MILESTONES) {
      if (distanceMeters >= m.distance && !this.claimed.has(m.distance)) {
        this.claimed.add(m.distance);
        earned.push(m);
      }
    }
    return earned;
  }
}
