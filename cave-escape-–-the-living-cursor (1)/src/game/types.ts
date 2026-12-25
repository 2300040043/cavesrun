export type GamePhase = 'loading' | 'menu' | 'maps' | 'playing' | 'paused' | 'gameover';

export type MapId =
  | 'crystal'
  | 'jungle'
  | 'lava'
  | 'frozen'
  | 'golden'
  | 'shadow'
  | 'ocean'
  | 'alien'
  | 'haunted'
  | 'galaxy';

export type BiomeId = MapId;

export type ModalId = 'none' | 'howto' | 'settings' | 'credits' | 'skins' | 'daily';

export type EyeSkinId = 'azure' | 'emerald' | 'amber' | 'amethyst' | 'crimson' | 'solar';

export type CrystalZoneId =
  | 'forest'
  | 'lake'
  | 'bridge'
  | 'ruins'
  | 'tunnel'
  | 'chamber'
  | 'waterfall'
  | 'valley';

export interface DailyChallengeRecord {
  dateKey: string; // YYYY-MM-DD
  bestRunDistance: number;
  bestRunCoins: number;
  totalCrystalsToday: number;
  claimedIds: string[];
}

export type DifficultyTier = 'Beginner' | 'Explorer' | 'Survivor' | 'Veteran' | 'Master';

export type EyeballExpression = 'neutral' | 'happy' | 'scared' | 'shocked' | 'dead';

export interface GameSettings {
  masterVolume: number; // 0..1
  musicVolume: number; // 0..1
  sfxVolume: number; // 0..1
  musicEnabled: boolean;
  sfxEnabled: boolean;
  screenShakeEnabled: boolean; // Disabled by default for rock-solid camera comfort
  muted: boolean;
  mouseSensitivity: number; // 0.6..1.6
}

export type SaveStorageMode = 'loading' | 'crazygames' | 'local';
export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

export interface SaveData {
  version: number;
  bestScore: number;
  bestDistance: number;
  totalCrystals: number;
  totalRuns: number;
  coins: number;
  diamonds: number;
  unlockedMaps: MapId[];
  selectedMap: MapId;
  unlockedSkins: EyeSkinId[];
  selectedSkin: EyeSkinId;
  achievements: string[];
  dailyChallenge: DailyChallengeRecord;
  settings: GameSettings;
  updatedAt: number;
}

export interface BonusPopup {
  id: number;
  label: string;
  color: string;
}

export interface MilestoneBanner {
  id: number;
  distance: number;
  coins: number;
  diamonds: number;
}

export interface HudSnapshot {
  phase: GamePhase;
  score: number;
  distance: number;
  crystals: number;
  coinsRun: number;
  bonusCoinsRun: number;
  walletBalance: number;
  diamondsRun: number;
  bonusDiamondsRun: number;
  diamondBalance: number;
  bestScore: number;
  bestDistance: number;
  totalCrystals: number;
  isNewBest: boolean;
  isNewBestDistance: boolean;
  activeMap: MapId;
  biome: MapId;
  biomeName: string;
  biomeAccent: string;
  crystalZoneName: string | null;
  difficulty: DifficultyTier;
  difficultyLevel: number;
  currentSpeed: number;
  speedMultiplier: number;
  speedRatio: number;
  nearMissCount: number;
  survivalTime: number;
  biomeBanner: { id: number; name: string; accent: string } | null;
  milestoneBanner: MilestoneBanner | null;
  bonusPopup: BonusPopup | null;
  impactFlashId: number;
  storageMode: SaveStorageMode;
  saveStatus: SaveStatus;
  isFullscreen: boolean;
  fullscreenSupported: boolean;
  loadingProgress: number;
  loadingLabel: string;
  webglError: string | null;
}

export interface DevPerfSnapshot {
  fps: number;
  avgFps: number;
  frameMs: number;
  maxFrameMs: number;
  movementMs: number;
  collisionMs: number;
  cameraMs: number;
  renderMs: number;
  activeObstacles: number;
  activeParticles: number;
  speedMultiplier: number;
}

export interface MapConfig {
  id: MapId;
  numberLabel: string;
  name: string;
  tagline: string;
  unlockPrice: number; // Central configurable price
  accentHex: string;
  secondaryHex: string;
  fogHex: number;
  fogDensity: number;
  backgroundHex: number;
  rockColor: number;
  rockDarkColor: number;
  rockRoughness: number;
  rockMetalness: number;
  floorLiquidColor: number;
  floorLiquidEmissive: number;
  floorLiquidIntensity: number;
  accentGlowHex: number;
  secondaryGlowHex: number;
  crystalColorHex: number;
  crystalEmissiveHex: number;
  crystalCoreHex: number;
  keyLightHex: number;
  keyLightIntensity: number;
  hemiSkyHex: number;
  hemiGroundHex: number;
  hemiIntensity: number;
  rimLightHex: number;
  rimLightIntensity: number;
  characterAuraHex: number;
  particleColorHex: number;
  particleSpeedY: number;
  obstacleBaseColor: number;
  obstacleTipColor: number;
  obstacleEmissive: number;
  obstacleRoughness: number;
  obstacleMetalness: number;
  musicRootHz: number;
  musicTempoMs: number;
  musicScale: number[];
  musicWave: OscillatorType;
}

export const PLAYABLE_TOP = 4.35;
export const PLAYABLE_BOTTOM = -4.35;
export const PLAYABLE_LEFT = -9.0;
export const PLAYABLE_RIGHT = -1.6;
export const CAVE_FLOOR_Y = -5.7;
export const CAVE_CEILING_Y = 5.7;
