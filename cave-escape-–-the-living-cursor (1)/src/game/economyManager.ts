import {
  createEmptyDailyRecord,
  type DailyChallengeDef,
  getChallengeProgress,
  getDailyChallengesForDate,
  getTodayDateKey,
} from './dailyChallenges';
import { getEyeSkinConfig } from './eyeSkins';
import { MapManager } from './mapManager';
import { type DistanceMilestone, RewardManager } from './rewardManager';
import { createDefaultSave, saveManager } from './saveManager';
import type {
  DailyChallengeRecord,
  EyeSkinId,
  GameSettings,
  MapId,
  SaveData,
  SaveStatus,
  SaveStorageMode,
} from './types';
import { WalletManager } from './walletManager';

export interface EconomySnapshot {
  balance: number;
  diamondBalance: number;
  unlockedMaps: MapId[];
  selectedMap: MapId;
  unlockedSkins: EyeSkinId[];
  selectedSkin: EyeSkinId;
  achievements: string[];
  dailyChallenge: DailyChallengeRecord;
  dailyDefs: DailyChallengeDef[];
  unclaimedDailyCount: number;
  bestScore: number;
  bestDistance: number;
  totalCrystals: number;
  totalRuns: number;
  storageMode: SaveStorageMode;
  saveStatus: SaveStatus;
}

export type PurchaseResult =
  | { ok: true; mapId: MapId; deducted: number; balance: number }
  | { ok: false; reason: 'already_unlocked' | 'insufficient_coins'; required: number; balance: number };

export type SkinPurchaseResult =
  | { ok: true; skinId: EyeSkinId; deducted: number; balance: number }
  | { ok: false; reason: 'already_unlocked' | 'insufficient_coins'; required: number; balance: number };

export const ACHIEVEMENT_DIAMOND_REWARDS: Record<string, number> = {
  first_flight: 15,
  dist_500: 25,
  dist_1000: 50,
  dist_2000: 100,
  dist_5000: 250,
  coins_1000: 40,
  maps_2: 50,
  maps_all: 300,
  skins_2: 30,
};

/**
 * Centralized Economy Manager coordinating SaveManager (CrazyGames SDK v3 Data Module
 * with localStorage dev fallback), Coin WalletManager, separate Diamond WalletManager,
 * MapManager, Eye Skins, Achievements, Daily Challenges, and RewardManager atomically.
 *
 * Starts with safe in-memory defaults until `hydrateFromStorage()` runs AFTER
 * `await crazyGames.init()`, preventing defaults from ever overwriting real saved data.
 */
export class EconomyManager {
  private saveData: SaveData;
  public wallet: WalletManager;
  public diamondWallet: WalletManager;
  public maps: MapManager;
  public readonly rewards: RewardManager;
  private listeners = new Set<(snap: EconomySnapshot) => void>();
  private dirty = false;

  constructor() {
    this.saveData = createDefaultSave();
    this.wallet = new WalletManager(this.saveData.coins);
    this.diamondWallet = new WalletManager(this.saveData.diamonds);
    this.maps = new MapManager(this.saveData.unlockedMaps, this.saveData.selectedMap);
    this.rewards = new RewardManager();
  }

  /**
   * MUST be called AFTER `await crazyGames.init()` resolves so that existing
   * CrazyGames guest/account progress is loaded before any writes are allowed.
   */
  public hydrateFromStorage(): void {
    this.saveData = saveManager.loadAfterSdkInit();
    this.wallet = new WalletManager(this.saveData.coins);
    this.diamondWallet = new WalletManager(this.saveData.diamonds);
    this.maps = new MapManager(this.saveData.unlockedMaps, this.saveData.selectedMap);
    this.dirty = false;
    this.ensureDailyDate();
    // Sync already-satisfied achievement flags on load without granting phantom bonus diamonds
    this.evaluateAchievements(false);
    this.emitListeners();
  }

  private ensureDailyDate(): void {
    const today = getTodayDateKey();
    if (this.saveData.dailyChallenge.dateKey !== today) {
      this.saveData.dailyChallenge = createEmptyDailyRecord(today);
    }
  }

  private unlockAchievement(id: string, grantReward: boolean): number {
    if (this.saveData.achievements.includes(id)) return 0;
    this.saveData.achievements.push(id);
    if (!grantReward) return 0;
    const reward = ACHIEVEMENT_DIAMOND_REWARDS[id] ?? 0;
    if (reward > 0) {
      this.diamondWallet.addCoins(reward);
      this.saveData.diamonds = this.diamondWallet.getBalance();
    }
    return reward;
  }

  private evaluateAchievements(grantRewards: boolean): number {
    let diamondsEarned = 0;
    if (this.saveData.totalRuns >= 1) {
      diamondsEarned += this.unlockAchievement('first_flight', grantRewards);
    }
    if (this.saveData.bestDistance >= 500) {
      diamondsEarned += this.unlockAchievement('dist_500', grantRewards);
    }
    if (this.saveData.bestDistance >= 1000) {
      diamondsEarned += this.unlockAchievement('dist_1000', grantRewards);
    }
    if (this.saveData.bestDistance >= 2000) {
      diamondsEarned += this.unlockAchievement('dist_2000', grantRewards);
    }
    if (this.saveData.bestDistance >= 5000) {
      diamondsEarned += this.unlockAchievement('dist_5000', grantRewards);
    }
    if (this.wallet.getBalance() >= 1000) {
      diamondsEarned += this.unlockAchievement('coins_1000', grantRewards);
    }
    if (this.maps.getUnlockedList().length >= 2) {
      diamondsEarned += this.unlockAchievement('maps_2', grantRewards);
    }
    if (this.maps.getUnlockedList().length >= 10) {
      diamondsEarned += this.unlockAchievement('maps_all', grantRewards);
    }
    // Azure Classic and Emerald Viper are both unlocked by default, so require 3+ (first paid style)
    if (this.saveData.unlockedSkins.length >= 3) {
      diamondsEarned += this.unlockAchievement('skins_2', grantRewards);
    }
    return diamondsEarned;
  }

  public subscribe(listener: (snap: EconomySnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emitListeners(): void {
    const snap = this.getSnapshot();
    for (const l of this.listeners) {
      l(snap);
    }
  }

  public getSnapshot(): EconomySnapshot {
    this.ensureDailyDate();
    const dailyDefs = getDailyChallengesForDate(this.saveData.dailyChallenge.dateKey);
    const unclaimedDailyCount = dailyDefs.filter(
      (d) =>
        !this.saveData.dailyChallenge.claimedIds.includes(d.id) &&
        getChallengeProgress(d, this.saveData.dailyChallenge) >= d.target
    ).length;

    return {
      balance: this.wallet.getBalance(),
      diamondBalance: this.diamondWallet.getBalance(),
      unlockedMaps: this.maps.getUnlockedList(),
      selectedMap: this.maps.getSelectedMap(),
      unlockedSkins: [...this.saveData.unlockedSkins],
      selectedSkin: this.saveData.selectedSkin,
      achievements: [...this.saveData.achievements],
      dailyChallenge: {
        ...this.saveData.dailyChallenge,
        claimedIds: [...this.saveData.dailyChallenge.claimedIds],
      },
      dailyDefs,
      unclaimedDailyCount,
      bestScore: this.saveData.bestScore,
      bestDistance: this.saveData.bestDistance,
      totalCrystals: this.saveData.totalCrystals,
      totalRuns: this.saveData.totalRuns,
      storageMode: saveManager.getStorageMode(),
      saveStatus: saveManager.getSaveStatus(),
    };
  }

  public getHudStats(): {
    balance: number;
    diamondBalance: number;
    bestScore: number;
    bestDistance: number;
    totalCrystals: number;
    storageMode: SaveStorageMode;
    saveStatus: SaveStatus;
  } {
    return {
      balance: this.wallet.getBalance(),
      diamondBalance: this.diamondWallet.getBalance(),
      bestScore: this.saveData.bestScore,
      bestDistance: this.saveData.bestDistance,
      totalCrystals: this.saveData.totalCrystals,
      storageMode: saveManager.getStorageMode(),
      saveStatus: saveManager.getSaveStatus(),
    };
  }

  private persist(): void {
    if (!saveManager.isHydrated()) return;
    this.dirty = false;
    this.saveData.coins = this.wallet.getBalance();
    this.saveData.diamonds = this.diamondWallet.getBalance();
    this.saveData.unlockedMaps = this.maps.getUnlockedList();
    this.saveData.selectedMap = this.maps.getSelectedMap();
    saveManager.save(this.saveData);
    this.emitListeners();
  }

  public flushSave(): void {
    if (this.dirty && saveManager.isHydrated()) {
      this.persist();
    }
  }

  public getSettings(): GameSettings {
    return { ...this.saveData.settings };
  }

  public updateSettings(partial: Partial<GameSettings>): void {
    this.saveData.settings = { ...this.saveData.settings, ...partial };
    this.persist();
  }

  public startNewRun(): void {
    this.rewards.resetRun();
  }

  public awardCoins(amount: number, flushNow = false): number {
    const newBal = this.wallet.addCoins(amount);
    this.saveData.coins = newBal;
    const bonusDiamonds = this.evaluateAchievements(true);
    if (flushNow || bonusDiamonds > 0) {
      this.persist();
    } else {
      // Batch frequent +1 coin writes; flushed periodically (~1.5s) and at checkpoints
      this.dirty = true;
    }
    return newBal;
  }

  public awardDiamonds(amount: number, flushNow = true): number {
    const newBal = this.diamondWallet.addCoins(amount);
    this.saveData.diamonds = newBal;
    if (flushNow) {
      this.persist();
    } else {
      this.dirty = true;
    }
    return newBal;
  }

  public claimDistanceMilestones(distanceMeters: number): DistanceMilestone[] {
    const earned = this.rewards.checkMilestones(distanceMeters);
    if (earned.length > 0) {
      const totalCoins = earned.reduce((acc, m) => acc + m.coins, 0);
      const totalDiamonds = earned.reduce((acc, m) => acc + m.diamonds, 0);
      this.wallet.addCoins(totalCoins);
      this.diamondWallet.addCoins(totalDiamonds);
      this.evaluateAchievements(true);
      this.persist();
    }
    return earned;
  }

  public recordRunResult(
    score: number,
    distance: number,
    crystals: number,
    coinsThisRun: number
  ): {
    isNewBestScore: boolean;
    isNewBestDistance: boolean;
    achievementDiamonds: number;
  } {
    this.ensureDailyDate();
    this.saveData.totalCrystals += Math.max(0, Math.floor(crystals));
    this.saveData.totalRuns += 1;

    // Track real Daily Challenge progress
    const dc = this.saveData.dailyChallenge;
    dc.bestRunDistance = Math.max(dc.bestRunDistance, Math.floor(distance));
    dc.bestRunCoins = Math.max(dc.bestRunCoins, Math.floor(coinsThisRun));
    dc.totalCrystalsToday += Math.max(0, Math.floor(crystals));

    let isNewBestScore = false;
    let isNewBestDistance = false;

    if (score > this.saveData.bestScore) {
      this.saveData.bestScore = Math.floor(score);
      isNewBestScore = true;
    }
    if (distance > this.saveData.bestDistance) {
      this.saveData.bestDistance = Math.floor(distance);
      isNewBestDistance = true;
    }
    const achievementDiamonds = this.evaluateAchievements(true);
    this.persist();
    return { isNewBestScore, isNewBestDistance, achievementDiamonds };
  }

  public claimDailyChallenge(challengeId: string): { ok: boolean; reward: number } {
    this.ensureDailyDate();
    const dc = this.saveData.dailyChallenge;
    if (dc.claimedIds.includes(challengeId)) {
      return { ok: false, reward: 0 };
    }
    const defs = getDailyChallengesForDate(dc.dateKey);
    const def = defs.find((d) => d.id === challengeId);
    if (!def) return { ok: false, reward: 0 };
    if (getChallengeProgress(def, dc) < def.target) return { ok: false, reward: 0 };

    dc.claimedIds.push(challengeId);
    this.wallet.addCoins(def.rewardCoins);
    this.evaluateAchievements(true);
    this.persist();
    return { ok: true, reward: def.rewardCoins };
  }

  public purchaseMap(id: MapId): PurchaseResult {
    const price = this.maps.getUnlockPrice(id);
    if (this.maps.isUnlocked(id)) {
      return { ok: false, reason: 'already_unlocked', required: 0, balance: this.wallet.getBalance() };
    }
    if (!this.wallet.canAfford(price)) {
      return { ok: false, reason: 'insufficient_coins', required: price, balance: this.wallet.getBalance() };
    }
    const spent = this.wallet.spendCoins(price);
    if (!spent) {
      return { ok: false, reason: 'insufficient_coins', required: price, balance: this.wallet.getBalance() };
    }
    this.maps.unlock(id);
    this.maps.select(id);
    this.evaluateAchievements(true);
    this.persist();
    return { ok: true, mapId: id, deducted: price, balance: this.wallet.getBalance() };
  }

  public selectMap(id: MapId): boolean {
    const ok = this.maps.select(id);
    if (ok) this.persist();
    return ok;
  }

  public getSelectedSkin(): EyeSkinId {
    return this.saveData.selectedSkin;
  }

  public isSkinUnlocked(id: EyeSkinId): boolean {
    return getEyeSkinConfig(id).price === 0 || this.saveData.unlockedSkins.includes(id);
  }

  public purchaseSkin(id: EyeSkinId): SkinPurchaseResult {
    const cfg = getEyeSkinConfig(id);
    if (this.isSkinUnlocked(id)) {
      return {
        ok: false,
        reason: 'already_unlocked',
        required: 0,
        balance: this.diamondWallet.getBalance(),
      };
    }
    // Eye Styles deduct strictly from the separate Diamond wallet — NEVER from Coins
    if (!this.diamondWallet.canAfford(cfg.price)) {
      return {
        ok: false,
        reason: 'insufficient_coins',
        required: cfg.price,
        balance: this.diamondWallet.getBalance(),
      };
    }
    const spent = this.diamondWallet.spendCoins(cfg.price);
    if (!spent) {
      return {
        ok: false,
        reason: 'insufficient_coins',
        required: cfg.price,
        balance: this.diamondWallet.getBalance(),
      };
    }
    if (!this.saveData.unlockedSkins.includes(id)) {
      this.saveData.unlockedSkins.push(id);
    }
    this.saveData.selectedSkin = id;
    this.evaluateAchievements(true);
    this.persist();
    return { ok: true, skinId: id, deducted: cfg.price, balance: this.diamondWallet.getBalance() };
  }

  public selectSkin(id: EyeSkinId): boolean {
    if (!this.isSkinUnlocked(id)) return false;
    this.saveData.selectedSkin = id;
    this.persist();
    return true;
  }
}
