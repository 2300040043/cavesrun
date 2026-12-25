import type { DailyChallengeRecord } from './types';

export interface DailyChallengeDef {
  id: string;
  title: string;
  description: string;
  target: number;
  rewardCoins: number;
  metric: 'distance' | 'coins' | 'crystals';
}

export function getTodayDateKey(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function createEmptyDailyRecord(dateKey = getTodayDateKey()): DailyChallengeRecord {
  return {
    dateKey,
    bestRunDistance: 0,
    bestRunCoins: 0,
    totalCrystalsToday: 0,
    claimedIds: [],
  };
}

/** Deterministic daily challenge set seeded from YYYY-MM-DD so goals rotate cleanly every day. */
export function getDailyChallengesForDate(dateKey: string): DailyChallengeDef[] {
  let seed = 0;
  for (let i = 0; i < dateKey.length; i++) {
    seed = (seed * 31 + dateKey.charCodeAt(i)) % 10000;
  }

  const distTargets = [400, 550, 700, 850];
  const coinTargets = [20, 30, 40, 50];
  const crystalTargets = [6, 9, 12, 15];

  const distT = distTargets[seed % distTargets.length];
  const coinT = coinTargets[(seed >> 2) % coinTargets.length];
  const crysT = crystalTargets[(seed >> 4) % crystalTargets.length];

  return [
    {
      id: `dist_${distT}`,
      title: 'Cave Explorer',
      description: `Fly ${distT.toLocaleString()}m in a single run`,
      target: distT,
      rewardCoins: 150,
      metric: 'distance',
    },
    {
      id: `coins_${coinT}`,
      title: 'Treasure Hunter',
      description: `Collect ${coinT} coins in a single run`,
      target: coinT,
      rewardCoins: 120,
      metric: 'coins',
    },
    {
      id: `crystals_${crysT}`,
      title: 'Crystal Seeker',
      description: `Collect ${crysT} crystals today`,
      target: crysT,
      rewardCoins: 100,
      metric: 'crystals',
    },
  ];
}

export function getChallengeProgress(def: DailyChallengeDef, rec: DailyChallengeRecord): number {
  if (def.metric === 'distance') return Math.min(def.target, rec.bestRunDistance);
  if (def.metric === 'coins') return Math.min(def.target, rec.bestRunCoins);
  return Math.min(def.target, rec.totalCrystalsToday);
}
