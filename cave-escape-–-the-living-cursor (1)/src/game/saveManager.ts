import { crazyGames } from './crazyGames';
import { createEmptyDailyRecord, getTodayDateKey } from './dailyChallenges';
import { isValidEyeSkinId } from './eyeSkins';
import { isValidMapId } from './mapConfiguration';
import type {
  DailyChallengeRecord,
  EyeSkinId,
  GameSettings,
  MapId,
  SaveData,
  SaveStatus,
  SaveStorageMode,
} from './types';

/** Authoritative versioned save key used in CrazyGames Data Module & local dev fallback. */
export const SAVE_KEY = 'flyingEyeball_save_v1';
const LEGACY_STORAGE_KEYS = ['flying_eyeball_cave_survivor_v2', 'cave_escape_living_cursor_v1'];
export const SAVE_SCHEMA_VERSION = 1;

export const DEFAULT_SETTINGS: GameSettings = {
  masterVolume: 0.8,
  musicVolume: 0.62,
  sfxVolume: 0.82,
  musicEnabled: true,
  sfxEnabled: true,
  screenShakeEnabled: false, // Disabled by default for a rock-solid comfortable camera
  muted: false,
  mouseSensitivity: 1.05,
};

export function createDefaultSave(): SaveData {
  return {
    version: SAVE_SCHEMA_VERSION,
    bestScore: 0,
    bestDistance: 0,
    totalCrystals: 0,
    totalRuns: 0,
    coins: 0,
    diamonds: 0,
    unlockedMaps: ['crystal'],
    selectedMap: 'crystal',
    unlockedSkins: ['azure', 'emerald'],
    selectedSkin: 'emerald',
    achievements: [],
    dailyChallenge: createEmptyDailyRecord(),
    settings: { ...DEFAULT_SETTINGS },
    updatedAt: Date.now(),
  };
}

function clamp01(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(0, Math.min(1, value));
}

function sanitizeDaily(raw: Partial<DailyChallengeRecord> | undefined): DailyChallengeRecord {
  const today = getTodayDateKey();
  if (!raw || raw.dateKey !== today) {
    return createEmptyDailyRecord(today);
  }
  return {
    dateKey: today,
    bestRunDistance:
      typeof raw.bestRunDistance === 'number' && Number.isFinite(raw.bestRunDistance)
        ? Math.max(0, Math.floor(raw.bestRunDistance))
        : 0,
    bestRunCoins:
      typeof raw.bestRunCoins === 'number' && Number.isFinite(raw.bestRunCoins)
        ? Math.max(0, Math.floor(raw.bestRunCoins))
        : 0,
    totalCrystalsToday:
      typeof raw.totalCrystalsToday === 'number' && Number.isFinite(raw.totalCrystalsToday)
        ? Math.max(0, Math.floor(raw.totalCrystalsToday))
        : 0,
    claimedIds: Array.isArray(raw.claimedIds) ? raw.claimedIds.filter((x) => typeof x === 'string') : [],
  };
}

export function sanitizeSave(raw: Partial<SaveData> | null | undefined): SaveData {
  if (!raw || typeof raw !== 'object') {
    return createDefaultSave();
  }

  const s = (raw.settings ?? {}) as Partial<GameSettings>;
  const unlockedSet = new Set<MapId>(['crystal']); // Crystal Cave is always FREE & unlocked
  if (Array.isArray(raw.unlockedMaps)) {
    for (const entry of raw.unlockedMaps) {
      if (isValidMapId(entry)) unlockedSet.add(entry);
    }
  }
  const unlockedMaps = Array.from(unlockedSet);
  const selectedMap: MapId =
    isValidMapId(raw.selectedMap) && unlockedSet.has(raw.selectedMap) ? raw.selectedMap : 'crystal';

  const skinSet = new Set<EyeSkinId>(['azure', 'emerald']);
  if (Array.isArray(raw.unlockedSkins)) {
    for (const entry of raw.unlockedSkins) {
      if (isValidEyeSkinId(entry)) skinSet.add(entry);
    }
  }
  const unlockedSkins = Array.from(skinSet);
  const selectedSkin: EyeSkinId =
    isValidEyeSkinId(raw.selectedSkin) && skinSet.has(raw.selectedSkin) ? raw.selectedSkin : 'emerald';

  const achievementSet = new Set<string>();
  if (Array.isArray(raw.achievements)) {
    for (const entry of raw.achievements) {
      if (typeof entry === 'string' && entry.length > 0 && entry.length <= 64) {
        achievementSet.add(entry);
      }
    }
  }

  return {
    version: SAVE_SCHEMA_VERSION,
    bestScore:
      typeof raw.bestScore === 'number' && Number.isFinite(raw.bestScore)
        ? Math.max(0, Math.floor(raw.bestScore))
        : 0,
    bestDistance:
      typeof raw.bestDistance === 'number' && Number.isFinite(raw.bestDistance)
        ? Math.max(0, Math.floor(raw.bestDistance))
        : 0,
    totalCrystals:
      typeof raw.totalCrystals === 'number' && Number.isFinite(raw.totalCrystals)
        ? Math.max(0, Math.floor(raw.totalCrystals))
        : 0,
    totalRuns:
      typeof raw.totalRuns === 'number' && Number.isFinite(raw.totalRuns)
        ? Math.max(0, Math.floor(raw.totalRuns))
        : 0,
    coins:
      typeof raw.coins === 'number' && Number.isFinite(raw.coins)
        ? Math.max(0, Math.floor(raw.coins))
        : 0,
    diamonds:
      typeof raw.diamonds === 'number' && Number.isFinite(raw.diamonds)
        ? Math.max(0, Math.floor(raw.diamonds))
        : 0,
    unlockedMaps,
    selectedMap,
    unlockedSkins,
    selectedSkin,
    achievements: Array.from(achievementSet),
    dailyChallenge: sanitizeDaily(raw.dailyChallenge),
    settings: {
      masterVolume: clamp01(s.masterVolume, DEFAULT_SETTINGS.masterVolume),
      musicVolume: clamp01(s.musicVolume, DEFAULT_SETTINGS.musicVolume),
      sfxVolume: clamp01(s.sfxVolume, DEFAULT_SETTINGS.sfxVolume),
      musicEnabled: typeof s.musicEnabled === 'boolean' ? s.musicEnabled : DEFAULT_SETTINGS.musicEnabled,
      sfxEnabled: typeof s.sfxEnabled === 'boolean' ? s.sfxEnabled : DEFAULT_SETTINGS.sfxEnabled,
      screenShakeEnabled:
        typeof s.screenShakeEnabled === 'boolean'
          ? s.screenShakeEnabled
          : DEFAULT_SETTINGS.screenShakeEnabled,
      muted: typeof s.muted === 'boolean' ? s.muted : DEFAULT_SETTINGS.muted,
      mouseSensitivity:
        typeof s.mouseSensitivity === 'number' && Number.isFinite(s.mouseSensitivity)
          ? Math.max(0.6, Math.min(1.6, s.mouseSensitivity))
          : DEFAULT_SETTINGS.mouseSensitivity,
    },
    updatedAt:
      typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) ? raw.updatedAt : Date.now(),
  };
}

/**
 * Authoritative SaveManager backed by the official CrazyGames SDK v3 Data Module.
 *
 * Rules:
 * - On CrazyGames (or CrazyGames Preview): uses `window.CrazyGames.SDK.data` EXCLUSIVELY.
 *   Does NOT read or write a competing localStorage save system.
 * - During local VS Code / external development without the SDK: falls back cleanly to localStorage.
 * - Refuses to overwrite saved data with defaults before `loadAfterSdkInit()` completes.
 */
export class SaveManager {
  private storageMode: SaveStorageMode = 'loading';
  private saveStatus: SaveStatus = 'idle';
  private hydrated = false;
  private lastComparePayload = '';

  public getStorageMode(): SaveStorageMode {
    return this.storageMode;
  }

  public getSaveStatus(): SaveStatus {
    return this.saveStatus;
  }

  public isHydrated(): boolean {
    return this.hydrated;
  }

  /**
   * Loads player progress AFTER `await crazyGames.init()`.
   * Never overwrites existing CrazyGames account progress with local dev data or defaults.
   */
  public loadAfterSdkInit(): SaveData {
    if (crazyGames.isDataModuleAvailable()) {
      this.storageMode = 'crazygames';
      const result = crazyGames.dataGetItem(SAVE_KEY);
      if (result.ok && result.value) {
        try {
          const parsed = JSON.parse(result.value) as Partial<SaveData>;
          const clean = sanitizeSave(parsed);
          this.lastComparePayload = JSON.stringify({ ...clean, updatedAt: 0 });
          this.hydrated = true;
          this.saveStatus = 'saved';
          return clean;
        } catch (err) {
          console.warn('[SaveManager] Invalid JSON in CrazyGames save, keeping safe defaults in memory:', err);
          this.hydrated = true;
          this.saveStatus = 'error';
          return createDefaultSave();
        }
      }

      // First-time player on CrazyGames (guest or new account) — start cleanly with defaults.
      // Intentionally do NOT import local dev localStorage to avoid overwriting real platform state.
      this.hydrated = true;
      this.saveStatus = 'idle';
      return createDefaultSave();
    }

    // Local development / external host fallback (no CrazyGames SDK Data Module)
    this.storageMode = 'local';
    try {
      const current = window.localStorage.getItem(SAVE_KEY);
      if (current) {
        const clean = sanitizeSave(JSON.parse(current) as Partial<SaveData>);
        this.lastComparePayload = JSON.stringify({ ...clean, updatedAt: 0 });
        this.hydrated = true;
        this.saveStatus = 'saved';
        return clean;
      }

      // One-time local-only migration from earlier dev storage keys
      for (const legacyKey of LEGACY_STORAGE_KEYS) {
        const legacy = window.localStorage.getItem(legacyKey);
        if (legacy) {
          const migrated = sanitizeSave(JSON.parse(legacy) as Partial<SaveData>);
          this.hydrated = true;
          this.save(migrated);
          return migrated;
        }
      }
    } catch (err) {
      console.warn('[SaveManager] Local fallback read error:', err);
      this.saveStatus = 'error';
    }

    this.hydrated = true;
    return createDefaultSave();
  }

  /**
   * Persists progress safely using JSON.stringify() under `flyingEyeball_save_v1`.
   * Guards against overwriting before hydration and avoids duplicate writes for unchanged state.
   */
  public save(data: SaveData): boolean {
    if (!this.hydrated) {
      console.warn('[SaveManager] Ignored save() before SDK initialization finished.');
      return false;
    }

    const clean = sanitizeSave({ ...data, version: SAVE_SCHEMA_VERSION, updatedAt: data.updatedAt });
    const contentComparePayload = JSON.stringify({ ...clean, updatedAt: 0 });
    if (this.lastComparePayload && contentComparePayload === this.lastComparePayload) {
      return true;
    }

    clean.updatedAt = Date.now();
    const serialized = JSON.stringify(clean);
    this.saveStatus = 'saving';

    if (this.storageMode === 'crazygames' && crazyGames.isDataModuleAvailable()) {
      const res = crazyGames.dataSetItem(SAVE_KEY, serialized);
      if (res.ok) {
        this.lastComparePayload = contentComparePayload;
        this.saveStatus = 'saved';
        return true;
      }
      this.saveStatus = 'error';
      return false;
    }

    // Local development fallback ONLY (never used when CrazyGames Data Module is active)
    if (this.storageMode === 'local') {
      try {
        window.localStorage.setItem(SAVE_KEY, serialized);
        this.lastComparePayload = contentComparePayload;
        this.saveStatus = 'saved';
        return true;
      } catch (err) {
        console.warn('[SaveManager] Local fallback write error:', err);
        this.saveStatus = 'error';
        return false;
      }
    }

    this.saveStatus = 'error';
    return false;
  }
}

export const saveManager = new SaveManager();
