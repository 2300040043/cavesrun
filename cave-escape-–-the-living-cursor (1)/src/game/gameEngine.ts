import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CoinManager } from './coinManager';
import {
  computeGameplayCameraFraming,
  computeMenuCameraFraming,
} from './cameraFraming';
import { CaveEnvironment } from './caveEnvironment';
import { crazyGames } from './crazyGames';
import { CRYSTAL_ZONES, getCrystalZoneForDistance } from './crystalZones';
import { EconomyManager, type PurchaseResult, type SkinPurchaseResult } from './economyManager';
import { EyeballCharacter } from './eyeballCharacter';
import { createIrisTextureForSkin } from './eyeSkins';
import { getMapConfig } from './mapConfiguration';
import { ObstacleGenerator } from './obstacleGenerator';
import { ParticlePool } from './particlePool';
import { SoundManager } from './soundManager';
import { SpeedLines } from './speedLines';
import {
  DEFAULT_SPEED_CONFIG,
  evaluateProgression,
  type SpeedProgressionConfig,
} from './speedProgression';
import { createProceduralTextures, type ProceduralTextureSet } from './textures';
import {
  type BonusPopup,
  type CrystalZoneId,
  type DevPerfSnapshot,
  type DifficultyTier,
  type EyeSkinId,
  type GamePhase,
  type GameSettings,
  type HudSnapshot,
  type MapId,
  type MilestoneBanner,
  PLAYABLE_BOTTOM,
  PLAYABLE_LEFT,
  PLAYABLE_RIGHT,
  PLAYABLE_TOP,
} from './types';

const _tmpColor = new THREE.Color();
const _tmpVec = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class GameEngine {
  private readonly container: HTMLElement;
  private readonly onHudUpdate: (snapshot: HudSnapshot) => void;
  private readonly isSoftwareGl: boolean;
  private readonly speedConfig: SpeedProgressionConfig = { ...DEFAULT_SPEED_CONFIG };

  public readonly economy: EconomyManager;
  public readonly sound: SoundManager;

  private renderer: THREE.WebGLRenderer | null = null;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private fog!: THREE.FogExp2;
  private envMap: THREE.Texture | null = null;

  private keyLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private rimLight!: THREE.DirectionalLight;
  private heroLight!: THREE.PointLight;
  private scoutLight!: THREE.PointLight;
  private contactShadowMesh!: THREE.Mesh;
  private contactShadowMat!: THREE.MeshBasicMaterial;
  private currentCamRoll = 0;

  private textures!: ProceduralTextureSet;
  private cave!: CaveEnvironment;
  private particlePool!: ParticlePool;
  private speedLines!: SpeedLines;
  private coinManager!: CoinManager;
  private eyeball!: EyeballCharacter;
  private obstacles!: ObstacleGenerator;

  private phase: GamePhase = 'loading';
  private activeMap: MapId = 'crystal';
  private activeCrystalZone: CrystalZoneId = 'forest';
  private crystalZoneName: string | null = null;

  // Player flight kinematics (unified position + velocity, zero fighting)
  private readonly defaultPlayerX = -6.0;
  private playerX = -6.0;
  private playerY = 0;
  private playerVelX = 0;
  private playerVelY = 0;
  private mouseTargetY = 0;
  private lastMouseClientX: number | null = null;
  private lastMouseClientY: number | null = null;
  private inputMode: 'mouse' | 'keys' | 'touch' = 'keys';

  // Held inputs (cleared uniformly on pause, blur, hide, collision, menu, reset)
  private keyUp = false;
  private keyDown = false;
  private keyLeft = false;
  private keyRight = false;
  private btnUp = false;
  private btnDown = false;
  private activeTouchId: number | null = null;
  private lastTouchClientX = 0;
  private lastTouchClientY = 0;
  private touchTargetX = -6.0;
  private touchTargetY = 0;
  private moveWhooshCooldown = 0;
  private pendingMoveWhoosh: number | null = null;
  private prewarmTimerId = 0;
  private lightingSettled = false;
  private lightingSettleFrames = 45;

  // Cached viewport dimensions (updated only on resize/fullscreenchange to eliminate layout thrashing)
  private viewWidth = 1280;
  private viewHeight = 720;
  private canvasTop = 0;
  private canvasHeight = 720;
  private canvasWidth = 1280;
  private coinFlushTimer = 0;
  private loopScheduled = false;
  private lastCameraFov = 48;
  private pendingViewportSync = false;
  private viewportSyncSettleFrames = 0;
  private isFullscreenActive = false;
  private resizeObserver: ResizeObserver | null = null;

  // Fixed-timestep physics accumulator for 30 / 60 / 90 / 120+ FPS determinism
  private readonly fixedDt = 1 / 120;
  private readonly maxFrameDt = 0.05;
  private readonly maxSubSteps = 8;
  private physicsAccumulator = 0;
  private prevPlayerX = -6.0;
  private prevPlayerY = 0;
  private renderPlayerX = -6.0;
  private renderPlayerY = 0;
  private threatFound = false;
  private threatDx = 6;
  private threatDy = 0;
  private threatDangerClose = false;
  private hudDirty = false;
  private hudForceEmit = false;
  private saveDirty = false;

  // Run stats & distance-based speed progression
  private distanceTravelled = 0;
  private score = 0;
  private bonusScore = 0;
  private crystals = 0;
  private coinsRun = 0;
  private bonusCoinsRun = 0;
  private diamondsRun = 0;
  private bonusDiamondsRun = 0;
  private nearMissCount = 0;
  private survivalTime = 0;
  private currentSpeed = DEFAULT_SPEED_CONFIG.referenceSpeed * DEFAULT_SPEED_CONFIG.minMultiplier;
  private speedMultiplier = DEFAULT_SPEED_CONFIG.minMultiplier;
  private difficultyLevel = 1;
  private difficultyTier: DifficultyTier = 'Beginner';
  private speedRatio = 0;
  private displaySpeedMps = Math.round(
    DEFAULT_SPEED_CONFIG.referenceSpeed * DEFAULT_SPEED_CONFIG.minMultiplier * DEFAULT_SPEED_CONFIG.metersPerUnit
  );
  private isNewBest = false;
  private isNewBestDistance = false;

  private hitstopTimer = 0;
  private shakeIntensity = 0;
  private trailTimer = 0;
  private gameOverDelay = 0;
  private deathPending = false;
  private elapsedClock = 0;
  private loadingProgress = 8;
  private loadingLabel = 'Preparing your adventure...';
  private webglError: string | null = null;

  // Transient HUD banners/popups
  private biomeBanner: { id: number; name: string; accent: string } | null = null;
  private biomeBannerTimer = 0;
  private milestoneBanner: MilestoneBanner | null = null;
  private milestoneBannerTimer = 0;
  private bonusPopup: BonusPopup | null = null;
  private bonusPopupTimer = 0;
  private impactFlashId = 0;
  private popupSeq = 1;

  // Loop & lifecycle (separate handles so rAF & setTimeout IDs never collide)
  private rafId = 0;
  private timeoutId = 0;
  private lastTime = 0;
  private hudEmitTimer = 0;
  private disposed = false;

  // Dev-only performance monitor state (strictly disabled in production builds)
  private devPerfCallback: ((snapshot: DevPerfSnapshot) => void) | null = null;
  private perfFrameAccumMs = 0;
  private perfFrameCount = 0;
  private perfLastFrameMs = 0;
  private perfWindowMaxMs = 0;
  private perfPrevWindowMaxMs = 0;
  private perfWindowTimer = 0;
  private perfMoveMs = 0;
  private perfCollisionMs = 0;
  private perfCameraMs = 0;
  private perfRenderMs = 0;
  private perfEmitTimer = 0;

  private readonly handleResizeBound: () => void;
  private readonly handleOrientationChangeBound: () => void;
  private readonly handleFullscreenChangeBound: () => void;
  private readonly handleFullscreenErrorBound: (e: Event) => void;
  private readonly handleKeyDownBound: (e: KeyboardEvent) => void;
  private readonly handleKeyUpBound: (e: KeyboardEvent) => void;
  private readonly handleMouseMoveBound: (e: MouseEvent) => void;
  private readonly handleTouchStartBound: (e: TouchEvent) => void;
  private readonly handleTouchMoveBound: (e: TouchEvent) => void;
  private readonly handleTouchEndBound: (e: TouchEvent) => void;
  private readonly handleBlurBound: () => void;
  private readonly handleVisibilityBound: () => void;
  private readonly handleContextLostBound: (e: Event) => void;
  private readonly handleContextRestoredBound: () => void;

  constructor(container: HTMLElement, onHudUpdate: (snapshot: HudSnapshot) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.isSoftwareGl = detectSoftwareWebGL();
    this.economy = new EconomyManager();
    this.activeMap = this.economy.maps.getSelectedMap();
    this.sound = new SoundManager(this.economy.getSettings());
    this.sound.setMap(this.activeMap);

    this.handleResizeBound = () => this.requestViewportSync(2);
    this.handleOrientationChangeBound = () => this.requestViewportSync(4);
    this.handleFullscreenChangeBound = () => this.onFullscreenChange();
    this.handleFullscreenErrorBound = (e) => {
      console.warn('[Fullscreen] Transition denied or failed:', e);
      this.syncFullscreenState();
    };
    this.handleKeyDownBound = (e) => this.onKeyDown(e);
    this.handleKeyUpBound = (e) => this.onKeyUp(e);
    this.handleMouseMoveBound = (e) => this.onMouseMove(e);
    this.handleTouchStartBound = (e) => this.onTouchStart(e);
    this.handleTouchMoveBound = (e) => this.onTouchMove(e);
    this.handleTouchEndBound = (e) => this.onTouchEnd(e);
    this.handleBlurBound = () => this.onWindowBlur();
    this.handleVisibilityBound = () => this.onVisibilityChange();
    this.handleContextLostBound = (e) => {
      e.preventDefault();
      this.webglError = 'Graphics context was interrupted. Please wait a moment or reload.';
      this.emitHud(true);
    };
    this.handleContextRestoredBound = () => {
      this.webglError = null;
      this.emitHud(true);
    };

    void this.init();
  }

  public getSettings(): GameSettings {
    return this.economy.getSettings();
  }

  public updateSettings(partial: Partial<GameSettings>): void {
    this.economy.updateSettings(partial);
    this.sound.updateSettings(this.economy.getSettings());
  }

  public setDevPerfCallback(cb: ((snapshot: DevPerfSnapshot) => void) | null): void {
    if (!import.meta.env.DEV) {
      this.devPerfCallback = null;
      return;
    }
    this.devPerfCallback = cb;
    this.perfFrameAccumMs = 0;
    this.perfFrameCount = 0;
    this.perfLastFrameMs = 0;
    this.perfWindowMaxMs = 0;
    this.perfPrevWindowMaxMs = 0;
    this.perfWindowTimer = 0;
    this.perfMoveMs = 0;
    this.perfCollisionMs = 0;
    this.perfCameraMs = 0;
    this.perfRenderMs = 0;
    this.perfEmitTimer = 0;
  }

  public toggleMute(): boolean {
    const nextMuted = !this.economy.getSettings().muted;
    this.updateSettings({ muted: nextMuted });
    return nextMuted;
  }

  public openMapSelection(): void {
    this.sound.unlock();
    this.sound.playUiClick();
    crazyGames.gameplayStop();
    this.phase = 'maps';
    this.emitHud(true);
  }

  public closeMapSelection(): void {
    this.sound.unlock();
    this.sound.playUiClick();
    this.restoreSelectedMap();
    this.phase = 'menu';
    this.emitHud(true);
  }

  private ensureMapReady(mapId: MapId): void {
    this.textures?.ensureMapTextures(mapId);
    this.obstacles?.ensureMapMaterials(mapId);
    this.cave?.ensureMapLoaded(mapId);
  }

  public previewMap(mapId: MapId): void {
    this.sound.unlock();
    this.sound.playUiClick();
    this.activeMap = mapId;
    this.activeCrystalZone = 'forest';
    this.crystalZoneName = mapId === 'crystal' ? CRYSTAL_ZONES.forest.name : null;
    this.sound.setMap(mapId);
    this.ensureMapReady(mapId);
    this.cave?.resetToMap(mapId);
    this.applyMapImmediate(mapId);
    this.emitHud(true);
  }

  public restoreSelectedMap(): void {
    const sel = this.economy.maps.getSelectedMap();
    if (this.activeMap === sel) return;
    this.activeMap = sel;
    this.activeCrystalZone = 'forest';
    this.crystalZoneName = sel === 'crystal' ? CRYSTAL_ZONES.forest.name : null;
    this.sound.setMap(sel);
    this.ensureMapReady(sel);
    this.cave?.resetToMap(sel);
    this.applyMapImmediate(sel);
    this.emitHud(true);
  }

  public selectMap(mapId: MapId): boolean {
    const ok = this.economy.selectMap(mapId);
    if (!ok) return false;
    this.sound.unlock();
    this.sound.playUiClick();
    this.activeMap = mapId;
    this.activeCrystalZone = 'forest';
    this.crystalZoneName = mapId === 'crystal' ? CRYSTAL_ZONES.forest.name : null;
    this.sound.setMap(mapId);
    this.ensureMapReady(mapId);
    this.cave?.resetToMap(mapId);
    this.applyMapImmediate(mapId);
    this.emitHud(true);
    return true;
  }

  public purchaseMap(mapId: MapId): PurchaseResult {
    this.sound.unlock();
    const res = this.economy.purchaseMap(mapId);
    if (res.ok) {
      this.sound.playUnlockSuccess();
      this.activeMap = mapId;
      this.activeCrystalZone = 'forest';
      this.crystalZoneName = mapId === 'crystal' ? CRYSTAL_ZONES.forest.name : null;
      this.sound.setMap(mapId);
      this.ensureMapReady(mapId);
      this.cave?.resetToMap(mapId);
      this.applyMapImmediate(mapId);
      this.emitHud(true);
    } else {
      this.sound.playError();
    }
    return res;
  }

  private applyEyeSkin(skinId: EyeSkinId): void {
    if (!this.eyeball) return;
    const customTex = skinId === 'azure' ? this.textures.eyeballIrisMap : createIrisTextureForSkin(skinId);
    this.eyeball.applySkin(skinId, customTex);
  }

  public selectSkin(skinId: EyeSkinId): boolean {
    const ok = this.economy.selectSkin(skinId);
    if (!ok) return false;
    this.sound.unlock();
    this.sound.playUiClick();
    this.applyEyeSkin(skinId);
    return true;
  }

  public purchaseSkin(skinId: EyeSkinId): SkinPurchaseResult {
    this.sound.unlock();
    const res = this.economy.purchaseSkin(skinId);
    if (res.ok) {
      this.sound.playUnlockSuccess();
      this.applyEyeSkin(skinId);
    } else {
      this.sound.playError();
    }
    return res;
  }

  public claimDailyChallenge(challengeId: string): { ok: boolean; reward: number } {
    this.sound.unlock();
    const res = this.economy.claimDailyChallenge(challengeId);
    if (res.ok) {
      this.sound.playMilestoneReward();
      this.emitHud(true);
    } else {
      this.sound.playError();
    }
    return res;
  }

  private reportLoading(progress: number, label: string): void {
    this.loadingProgress = Math.max(0, Math.min(100, progress));
    this.loadingLabel = label;
    this.emitHud(true);
  }

  private getTargetPixelRatio(): number {
    if (this.isSoftwareGl) return 1;
    const dpr = window.devicePixelRatio || 1;
    const shortEdge = Math.min(window.innerWidth || 1280, window.innerHeight || 720);
    return Math.min(dpr, shortEdge < 700 ? 1.5 : 2);
  }

  private yieldFrame(): Promise<void> {
    return new Promise((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        resolve();
      };
      const tid = window.setTimeout(done, 40);
      requestAnimationFrame(() => {
        window.clearTimeout(tid);
        done();
      });
    });
  }

  private scheduleCrystalZonePrewarm(): void {
    if (this.disposed || this.activeMap !== 'crystal') return;
    const zonesToWarm: CrystalZoneId[] = ['bridge', 'ruins', 'tunnel', 'chamber', 'waterfall', 'valley'];
    let idx = 0;
    const pump = () => {
      if (this.disposed || !this.cave) return;
      if (idx >= zonesToWarm.length) return;
      this.cave.ensureCrystalZoneBuilt(zonesToWarm[idx++]);
      if (idx < zonesToWarm.length) {
        this.prewarmTimerId = window.setTimeout(pump, 180);
      }
    };
    this.prewarmTimerId = window.setTimeout(pump, 900);
  }

  private async init(): Promise<void> {
    this.reportLoading(12, 'Preparing your adventure...');
    // Must await official CrazyGames SDK v3 init BEFORE calling any SDK method or loading saved progress
    await crazyGames.init(5000);
    if (this.disposed) return;

    crazyGames.loadingStart();
    this.reportLoading(28, 'Loading saved progress...');
    this.economy.hydrateFromStorage();
    this.activeMap = this.economy.maps.getSelectedMap();
    this.activeCrystalZone = 'forest';
    this.crystalZoneName = this.activeMap === 'crystal' ? CRYSTAL_ZONES.forest.name : null;
    this.sound.updateSettings(this.economy.getSettings());
    this.sound.setMap(this.activeMap);
    await this.yieldFrame();
    if (this.disposed) return;

    try {
      this.reportLoading(45, 'Initializing 3D renderer...');
      const width = Math.max(1, this.container.clientWidth || window.innerWidth);
      const height = Math.max(1, this.container.clientHeight || window.innerHeight);

      this.renderer = new THREE.WebGLRenderer({
        antialias: !this.isSoftwareGl,
        powerPreference: 'high-performance',
      });
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.12;
      this.renderer.setPixelRatio(this.getTargetPixelRatio());
      this.renderer.setSize(width, height, false);
      this.renderer.shadowMap.enabled = !this.isSoftwareGl;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

      this.renderer.domElement.style.display = 'block';
      this.renderer.domElement.style.width = '100%';
      this.renderer.domElement.style.height = '100%';
      this.renderer.domElement.style.touchAction = 'none';
      this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLostBound, false);
      this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestoredBound, false);

      this.container.innerHTML = '';
      this.container.appendChild(this.renderer.domElement);

      this.scene = new THREE.Scene();
      const cfg = getMapConfig(this.activeMap);
      this.scene.background = new THREE.Color(cfg.backgroundHex);
      this.fog = new THREE.FogExp2(cfg.fogHex, cfg.fogDensity);
      this.scene.fog = this.fog;

      // Studio environment reflections (RoomEnvironment via PMREMGenerator)
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const roomEnv = new RoomEnvironment();
      this.envMap = pmrem.fromScene(roomEnv, 0.04).texture;
      this.scene.environment = this.envMap;
      roomEnv.dispose();
      pmrem.dispose();

      const initialMenu = computeMenuCameraFraming(width, height);
      this.camera = new THREE.PerspectiveCamera(initialMenu.fov, width / height, 0.5, 120);
      this.camera.position.set(initialMenu.camX, initialMenu.camY, initialMenu.camZ);
      this.camera.lookAt(initialMenu.lookAtX, initialMenu.lookAtY, initialMenu.lookAtZ);
      this.lastCameraFov = initialMenu.fov;

      this.hemiLight = new THREE.HemisphereLight(cfg.hemiSkyHex, cfg.hemiGroundHex, cfg.hemiIntensity);
      this.scene.add(this.hemiLight);

      this.keyLight = new THREE.DirectionalLight(cfg.keyLightHex, cfg.keyLightIntensity);
      this.keyLight.position.set(7, 13, 14);
      this.keyLight.castShadow = !this.isSoftwareGl;
      if (this.keyLight.castShadow) {
        this.keyLight.shadow.mapSize.set(1024, 1024);
        this.keyLight.shadow.camera.near = 2;
        this.keyLight.shadow.camera.far = 52;
        this.keyLight.shadow.camera.left = -22;
        this.keyLight.shadow.camera.right = 24;
        this.keyLight.shadow.camera.top = 12;
        this.keyLight.shadow.camera.bottom = -12;
        this.keyLight.shadow.bias = -0.0004;
        this.keyLight.shadow.normalBias = 0.025;
        this.keyLight.shadow.radius = 2.4;
      }
      this.scene.add(this.keyLight);

      this.rimLight = new THREE.DirectionalLight(cfg.rimLightHex, cfg.rimLightIntensity);
      this.rimLight.position.set(-10, 4, -8);
      this.scene.add(this.rimLight);

      this.heroLight = new THREE.PointLight(cfg.accentGlowHex, 4.8, 18, 1.4);
      this.heroLight.position.set(this.playerX, 0, 2.8);
      this.scene.add(this.heroLight);

      // Subtle forward scout light illuminating upcoming sculpted rock normals & hazards early
      this.scoutLight = new THREE.PointLight(cfg.keyLightHex, 5.2, 26, 1.45);
      this.scoutLight.position.set(6, 1.6, 4.4);
      this.scene.add(this.scoutLight);

      await this.yieldFrame();
      if (this.disposed) return;

      this.reportLoading(66, 'Preparing your adventure...');
      const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
      const shortEdge = Math.min(width, height);
      const lowCores = typeof navigator.hardwareConcurrency === 'number' && navigator.hardwareConcurrency <= 4;
      const compactResolution = this.isSoftwareGl || shortEdge < 700 || lowCores;
      this.textures = createProceduralTextures(maxAniso, this.activeMap, compactResolution);

      await this.yieldFrame();
      if (this.disposed) return;

      this.reportLoading(82, 'Building cave world & Flying Eyeball...');
      this.cave = new CaveEnvironment(this.scene, this.textures, this.activeMap);
      this.cave.resetToMap(this.activeMap);
      this.particlePool = new ParticlePool(this.scene);
      this.speedLines = new SpeedLines(this.scene);
      this.speedLines.setColor(cfg.accentGlowHex);
      this.coinManager = new CoinManager(this.scene);
      this.eyeball = new EyeballCharacter(
        this.textures.eyeballIrisMap,
        this.textures.eyeballScleraMap,
        this.textures.glowSprite
      );
      this.applyEyeSkin(this.economy.getSelectedSkin());
      this.eyeball.root.position.set(initialMenu.eyeballX, initialMenu.eyeballY, initialMenu.eyeballZ);
      this.eyeball.root.scale.setScalar(initialMenu.eyeballScale);
      this.scene.add(this.eyeball.root);

      // Altitude-reactive grounded contact shadow directly beneath the Flying Eyeball
      const shadowGeo = new THREE.PlaneGeometry(3.4, 3.4);
      shadowGeo.rotateX(-Math.PI / 2);
      this.contactShadowMat = new THREE.MeshBasicMaterial({
        map: this.textures.contactShadow,
        transparent: true,
        opacity: 0.48,
        depthWrite: false,
      });
      this.contactShadowMesh = new THREE.Mesh(shadowGeo, this.contactShadowMat);
      this.contactShadowMesh.position.set(2.3, -5.42, 0.2);
      this.scene.add(this.contactShadowMesh);

      this.obstacles = new ObstacleGenerator(
        this.scene,
        this.particlePool,
        this.coinManager,
        this.textures,
        this.activeMap
      );

      await this.yieldFrame();
      if (this.disposed) return;

      this.reportLoading(94, 'Warming up shaders...');
      if (!this.isSoftwareGl) {
        this.renderer.compile(this.scene, this.camera);
      }

      this.bindEvents();
      this.cacheViewportMetrics();
      this.loadingProgress = 100;
      this.loadingLabel = 'Ready!';
      this.phase = 'menu';
      this.emitHud(true);
      crazyGames.loadingStop();
      this.scheduleCrystalZonePrewarm();

      this.lastTime = performance.now();
      this.scheduleNextFrame();
    } catch {
      this.webglError = 'Unable to initialize 3D WebGL rendering on this device.';
      this.loadingProgress = 100;
      this.loadingLabel = 'Graphics unavailable';
      this.phase = 'menu';
      this.emitHud(true);
      crazyGames.loadingStop();
    }
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResizeBound, { passive: true });
    window.addEventListener('orientationchange', this.handleOrientationChangeBound, { passive: true });
    document.addEventListener('fullscreenchange', this.handleFullscreenChangeBound);
    document.addEventListener('webkitfullscreenchange', this.handleFullscreenChangeBound);
    document.addEventListener('fullscreenerror', this.handleFullscreenErrorBound);
    window.addEventListener('keydown', this.handleKeyDownBound);
    window.addEventListener('keyup', this.handleKeyUpBound);
    window.addEventListener('mousemove', this.handleMouseMoveBound, { passive: true });
    window.addEventListener('blur', this.handleBlurBound);
    document.addEventListener('visibilitychange', this.handleVisibilityBound);

    if (typeof ResizeObserver === 'function') {
      this.resizeObserver = new ResizeObserver(() => this.requestViewportSync(1));
      this.resizeObserver.observe(this.container);
    }

    if (this.renderer) {
      const dom = this.renderer.domElement;
      dom.addEventListener('touchstart', this.handleTouchStartBound, { passive: false });
      dom.addEventListener('touchmove', this.handleTouchMoveBound, { passive: false });
      dom.addEventListener('touchend', this.handleTouchEndBound);
      dom.addEventListener('touchcancel', this.handleTouchEndBound);
    }
  }

  private getFullscreenElement(): Element | null {
    const doc = document as Document & { webkitFullscreenElement?: Element | null };
    return doc.fullscreenElement ?? doc.webkitFullscreenElement ?? null;
  }

  public isFullscreen(): boolean {
    return Boolean(this.getFullscreenElement());
  }

  public isFullscreenSupported(): boolean {
    const el = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    };
    return Boolean(el.requestFullscreen || el.webkitRequestFullscreen);
  }

  public async toggleFullscreen(): Promise<void> {
    this.sound.unlock();
    try {
      const doc = document as Document & {
        webkitExitFullscreen?: () => Promise<void> | void;
      };
      const el = document.documentElement as HTMLElement & {
        webkitRequestFullscreen?: () => Promise<void> | void;
      };
      if (this.getFullscreenElement()) {
        if (doc.exitFullscreen) {
          await doc.exitFullscreen();
        } else if (doc.webkitExitFullscreen) {
          await doc.webkitExitFullscreen();
        }
      } else {
        if (el.requestFullscreen) {
          await el.requestFullscreen({ navigationUI: 'hide' } as FullscreenOptions);
        } else if (el.webkitRequestFullscreen) {
          await el.webkitRequestFullscreen();
        }
      }
    } catch (err) {
      console.warn('[Fullscreen] Unable to toggle fullscreen:', err);
    } finally {
      this.syncFullscreenState();
      // Never restart the game loop or clear held keyboard keys on fullscreen transitions
      this.requestViewportSync(3);
    }
  }

  private syncFullscreenState(): void {
    const next = this.isFullscreen();
    if (next !== this.isFullscreenActive) {
      this.isFullscreenActive = next;
      this.emitHud(true);
    }
  }

  private onFullscreenChange(): void {
    this.syncFullscreenState();
    // Re-anchor mouse/touch reference coords without dropping held keys or shifting player position
    this.lastMouseClientX = null;
    this.lastMouseClientY = null;
    this.activeTouchId = null;
    this.touchTargetX = this.playerX;
    this.touchTargetY = this.playerY;
    // Sync immediately AND schedule follow-up settle frames for late browser/iframe layout commits
    this.syncViewport(true);
    this.requestViewportSync(3);
  }

  private requestViewportSync(settleFrames = 2): void {
    this.pendingViewportSync = true;
    this.viewportSyncSettleFrames = Math.max(this.viewportSyncSettleFrames, settleFrames);
  }

  private cacheViewportMetrics(): boolean {
    const rect = this.container.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width || window.innerWidth));
    const h = Math.max(1, Math.round(rect.height || window.innerHeight));
    const changed =
      w !== this.viewWidth ||
      h !== this.viewHeight ||
      Math.abs(rect.top - this.canvasTop) > 0.5;
    this.viewWidth = w;
    this.viewHeight = h;
    this.canvasTop = rect.top;
    this.canvasWidth = w;
    this.canvasHeight = h;
    return changed;
  }

  private syncViewport(force = false): void {
    if (!this.renderer || !this.camera) return;
    const changed = this.cacheViewportMetrics();
    if (!force && !changed) return;

    const dpr = this.getTargetPixelRatio();
    this.renderer.setPixelRatio(dpr);
    // Pass updateStyle=false so CSS width/height:100% stays cleanly controlled without inline thrashing
    this.renderer.setSize(this.viewWidth, this.viewHeight, false);

    this.camera.aspect = this.viewWidth / this.viewHeight;
    if (this.phase === 'menu' || this.phase === 'maps') {
      const m = computeMenuCameraFraming(this.viewWidth, this.viewHeight);
      this.camera.fov = m.fov;
      this.lastCameraFov = m.fov;
    } else {
      const g = computeGameplayCameraFraming(
        this.viewWidth,
        this.viewHeight,
        this.renderPlayerX,
        this.renderPlayerY
      );
      this.camera.fov = g.fov;
      this.lastCameraFov = g.fov;
    }
    this.camera.updateProjectionMatrix();

    // Re-anchor mouse coords cleanly after resize/fullscreen so the next move never jumps
    this.lastMouseClientX = null;
    this.lastMouseClientY = null;
  }

  private clearAllInputs(zeroVelocity = true): void {
    this.keyUp = false;
    this.keyDown = false;
    this.keyLeft = false;
    this.keyRight = false;
    this.btnUp = false;
    this.btnDown = false;
    this.activeTouchId = null;
    this.lastMouseClientX = null;
    this.lastMouseClientY = null;
    this.mouseTargetY = this.playerY;
    this.touchTargetX = this.playerX;
    this.touchTargetY = this.playerY;
    this.pendingMoveWhoosh = null;
    if (zeroVelocity) {
      this.playerVelX = 0;
      this.playerVelY = 0;
    }
  }

  public setTouchButton(dir: 'up' | 'down', pressed: boolean): void {
    if (pressed) {
      this.sound.unlock();
      if (this.phase !== 'playing' || this.deathPending) return;
      const wasHeld = dir === 'up' ? this.btnUp : this.btnDown;
      if (dir === 'up') this.btnUp = true;
      else this.btnDown = true;

      if (this.inputMode !== 'keys') {
        this.inputMode = 'keys';
        this.mouseTargetY = this.playerY;
        this.touchTargetX = this.playerX;
        this.touchTargetY = this.playerY;
        this.lastMouseClientX = null;
        this.lastMouseClientY = null;
      }
      if (!wasHeld && this.moveWhooshCooldown <= 0) {
        this.moveWhooshCooldown = 0.14;
        this.pendingMoveWhoosh = dir === 'up' ? 0.45 : 0.3;
      }
    } else {
      if (dir === 'up') this.btnUp = false;
      else this.btnDown = false;
    }
  }

  private resolveDirectionKey(e: KeyboardEvent): 'up' | 'down' | 'left' | 'right' | null {
    switch (e.code) {
      case 'KeyW':
      case 'ArrowUp':
        return 'up';
      case 'KeyS':
      case 'ArrowDown':
        return 'down';
      case 'KeyA':
      case 'ArrowLeft':
        return 'left';
      case 'KeyD':
      case 'ArrowRight':
        return 'right';
      default:
        break;
    }
    switch (e.key) {
      case 'ArrowUp':
      case 'w':
      case 'W':
        return 'up';
      case 'ArrowDown':
      case 's':
      case 'S':
        return 'down';
      case 'ArrowLeft':
      case 'a':
      case 'A':
        return 'left';
      case 'ArrowRight':
      case 'd':
      case 'D':
        return 'right';
      default:
        return null;
    }
  }

  private onKeyDown(e: KeyboardEvent): void {
    const dir = this.resolveDirectionKey(e);
    if (dir || e.code === 'Space') {
      if (this.phase === 'playing' || this.phase === 'paused') {
        e.preventDefault();
      }
    }

    if (e.code === 'Escape' && !e.repeat) {
      if (this.phase === 'playing') {
        this.pauseGame();
      } else if (this.phase === 'paused') {
        this.resumeGame();
      }
      return;
    }

    if (!dir) return;

    // Ignore modifier combos (Ctrl/Cmd/Alt) so browser shortcuts never stick keys
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    // Only PLAYING accepts gameplay movement input (prevents phantom held states from Menu/Pause/GameOver)
    if (this.phase !== 'playing' || this.deathPending) return;

    const wasHeld =
      (dir === 'up' && this.keyUp) ||
      (dir === 'down' && this.keyDown) ||
      (dir === 'left' && this.keyLeft) ||
      (dir === 'right' && this.keyRight);

    if (dir === 'up') this.keyUp = true;
    else if (dir === 'down') this.keyDown = true;
    else if (dir === 'left') this.keyLeft = true;
    else if (dir === 'right') this.keyRight = true;

    // Transition cleanly from mouse/touch without teleporting targetY
    if (this.inputMode !== 'keys') {
      this.inputMode = 'keys';
      this.mouseTargetY = this.playerY;
      this.touchTargetX = this.playerX;
      this.touchTargetY = this.playerY;
      this.lastMouseClientX = null;
      this.lastMouseClientY = null;
    }
    if (!wasHeld && this.moveWhooshCooldown <= 0) {
      this.moveWhooshCooldown = 0.14;
      // Queue audio off the synchronous DOM keydown path; played once inside tick()
      this.pendingMoveWhoosh = dir === 'up' ? 0.45 : 0.3;
    }
  }

  private onKeyUp(e: KeyboardEvent): void {
    const dir = this.resolveDirectionKey(e);
    if (dir === 'up') this.keyUp = false;
    else if (dir === 'down') this.keyDown = false;
    else if (dir === 'left') this.keyLeft = false;
    else if (dir === 'right') this.keyRight = false;
  }

  private onMouseMove(e: MouseEvent): void {
    if (this.phase !== 'playing' || this.deathPending) return;
    // Track actual pointer delta reliably (avoiding browser-quirky e.movementY)
    if (this.lastMouseClientX === null || this.lastMouseClientY === null) {
      this.lastMouseClientX = e.clientX;
      this.lastMouseClientY = e.clientY;
      return;
    }
    const dx = e.clientX - this.lastMouseClientX;
    const dy = e.clientY - this.lastMouseClientY;
    const moveDistSq = dx * dx + dy * dy;
    this.lastMouseClientX = e.clientX;
    this.lastMouseClientY = e.clientY;

    // Require genuine deliberate pointer motion (>= 4px when using keys/buttons) so a resting mouse never overrides keyboard/buttons
    const anyKeyHeld =
      this.keyUp || this.keyDown || this.keyLeft || this.keyRight || this.btnUp || this.btnDown;
    if (this.inputMode === 'keys' && (anyKeyHeld || moveDistSq < 16)) return;
    if (moveDistSq < 2.25) return;

    const norm = (e.clientY - this.canvasTop) / Math.max(1, this.canvasHeight);
    const centered = 0.5 - norm;
    const sens = this.economy.getSettings().mouseSensitivity;
    const span = (PLAYABLE_TOP - PLAYABLE_BOTTOM) * sens;
    this.mouseTargetY = THREE.MathUtils.clamp(centered * span, PLAYABLE_BOTTOM, PLAYABLE_TOP);
    this.inputMode = 'mouse';
  }

  private onTouchStart(e: TouchEvent): void {
    if (e.target !== this.renderer?.domElement) return;
    this.sound.unlock();
    if (this.phase !== 'playing' || this.deathPending) return;
    e.preventDefault();
    if (this.activeTouchId !== null) return; // Track first active finger cleanly; ignore extra palms/fingers
    const t = e.changedTouches[0];
    if (!t) return;
    this.activeTouchId = t.identifier;
    this.inputMode = 'touch';
    this.lastTouchClientX = t.clientX;
    this.lastTouchClientY = t.clientY;
    this.touchTargetX = this.playerX;
    this.touchTargetY = this.playerY;
  }

  private onTouchMove(e: TouchEvent): void {
    if (this.phase !== 'playing' || this.deathPending || this.activeTouchId === null) return;
    e.preventDefault();
    let tracked: Touch | null = null;
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === this.activeTouchId) {
        tracked = e.changedTouches[i];
        break;
      }
    }
    if (!tracked) return;

    const dxPx = tracked.clientX - this.lastTouchClientX;
    const dyPx = this.lastTouchClientY - tracked.clientY;
    this.lastTouchClientX = tracked.clientX;
    this.lastTouchClientY = tracked.clientY;

    const sens = this.economy.getSettings().mouseSensitivity;
    const worldPerPxY = ((PLAYABLE_TOP - PLAYABLE_BOTTOM) / Math.max(240, this.canvasHeight)) * 1.18 * sens;
    const worldPerPxX = ((PLAYABLE_RIGHT - PLAYABLE_LEFT) / Math.max(280, this.canvasWidth)) * 0.95 * sens;
    this.touchTargetY = THREE.MathUtils.clamp(this.touchTargetY + dyPx * worldPerPxY, PLAYABLE_BOTTOM, PLAYABLE_TOP);
    this.touchTargetX = THREE.MathUtils.clamp(this.touchTargetX + dxPx * worldPerPxX, PLAYABLE_LEFT, PLAYABLE_RIGHT);
  }

  private onTouchEnd(e: TouchEvent): void {
    if (this.activeTouchId === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === this.activeTouchId) {
        this.activeTouchId = null;
        // Anchor target to current position so character halts immediately on finger lift
        this.touchTargetX = this.playerX;
        this.touchTargetY = this.playerY;
        break;
      }
    }
  }

  private onWindowBlur(): void {
    this.clearAllInputs(true);
    this.economy.flushSave();
    if (this.phase === 'playing') {
      this.pauseGame();
    }
  }

  private onVisibilityChange(): void {
    this.sound.setHidden(document.hidden);
    if (document.hidden) {
      this.clearAllInputs(true);
      this.economy.flushSave();
      if (this.phase === 'playing') {
        this.pauseGame();
      }
    } else {
      this.lastTime = performance.now();
    }
  }

  public startGame(requestedMap?: MapId): void {
    this.sound.unlock();
    this.sound.playUiClick();
    this.sound.setPhaseMode('playing');

    if (requestedMap && this.economy.maps.isUnlocked(requestedMap)) {
      this.economy.selectMap(requestedMap);
    }
    this.activeMap = this.economy.maps.getSelectedMap();
    const cfg = getMapConfig(this.activeMap);

    this.economy.startNewRun();

    this.distanceTravelled = 0;
    this.score = 0;
    this.bonusScore = 0;
    this.crystals = 0;
    this.coinsRun = 0;
    this.bonusCoinsRun = 0;
    this.diamondsRun = 0;
    this.bonusDiamondsRun = 0;
    this.nearMissCount = 0;
    this.survivalTime = 0;

    const prog = evaluateProgression(0, this.speedConfig);
    this.currentSpeed = prog.currentSpeed;
    this.speedMultiplier = prog.speedMultiplier;
    this.difficultyLevel = prog.difficultyLevel;
    this.difficultyTier = prog.difficultyTier;
    this.speedRatio = prog.speedRatio;
    this.displaySpeedMps = prog.displaySpeedMps;

    this.isNewBest = false;
    this.isNewBestDistance = false;
    this.hitstopTimer = 0;
    this.shakeIntensity = 0;
    this.gameOverDelay = 0;
    this.deathPending = false;
    this.biomeBanner = null;
    this.biomeBannerTimer = 0;
    this.milestoneBanner = null;
    this.milestoneBannerTimer = 0;
    this.bonusPopup = null;
    this.bonusPopupTimer = 0;

    this.playerX = this.defaultPlayerX;
    this.playerY = 0;
    this.prevPlayerX = this.defaultPlayerX;
    this.prevPlayerY = 0;
    this.renderPlayerX = this.defaultPlayerX;
    this.renderPlayerY = 0;
    this.physicsAccumulator = 0;
    this.inputMode = 'keys';
    this.moveWhooshCooldown = 0;
    this.coinFlushTimer = 0;
    this.threatFound = false;
    this.threatDx = 6;
    this.threatDy = 0;
    this.threatDangerClose = false;
    this.hudDirty = false;
    this.hudForceEmit = false;
    this.saveDirty = false;
    this.clearAllInputs(true);
    this.lastTime = performance.now();

    // Set aspect-aware gameplay FOV & camera cleanly once on run start (zero snap mid-run)
    this.cacheViewportMetrics();
    if (this.camera) {
      const g = computeGameplayCameraFraming(
        this.viewWidth,
        this.viewHeight,
        this.playerX,
        this.playerY
      );
      this.camera.aspect = this.viewWidth / this.viewHeight;
      this.camera.fov = g.fov;
      this.camera.updateProjectionMatrix();
      this.lastCameraFov = g.fov;
      this.camera.position.set(g.camX, g.camY, g.camZ);
      this.camera.lookAt(g.lookAtX, g.lookAtY, g.lookAtZ);
    }

    this.activeCrystalZone = 'forest';
    this.crystalZoneName = this.activeMap === 'crystal' ? CRYSTAL_ZONES.forest.name : null;

    this.sound.setMap(this.activeMap);
    this.ensureMapReady(this.activeMap);
    this.cave.resetToMap(this.activeMap);
    this.obstacles.reset();
    this.coinManager.reset();
    this.particlePool.clear();
    this.eyeball.reset();
    this.eyeball.root.position.set(this.playerX, this.playerY, 0);
    this.eyeball.root.scale.setScalar(0.94);
    this.applyMapImmediate(this.activeMap);

    this.phase = 'playing';
    this.showBiomeBanner(
      this.activeMap === 'crystal' ? CRYSTAL_ZONES.forest.name : cfg.name,
      cfg.accentHex
    );
    crazyGames.gameplayStart();
    this.emitHud(true);
  }

  public pauseGame(): void {
    if (this.phase !== 'playing') return;
    this.phase = 'paused';
    this.clearAllInputs(true);
    this.economy.flushSave();
    this.sound.setPhaseMode('paused');
    crazyGames.gameplayStop();
    this.emitHud(true);
  }

  public resumeGame(): void {
    if (this.phase !== 'paused') return;
    this.sound.unlock();
    this.sound.playUiClick();
    this.sound.setPhaseMode('playing');
    this.clearAllInputs(true);
    this.physicsAccumulator = 0;
    this.lastTime = performance.now();
    this.phase = 'playing';
    crazyGames.gameplayStart();
    this.emitHud(true);
  }

  public returnToMenu(): void {
    this.sound.playUiClick();
    this.sound.setPhaseMode('menu');
    this.sound.setSpeedFactor(0, false);
    this.economy.flushSave();
    crazyGames.gameplayStop();

    this.deathPending = false;
    this.hitstopTimer = 0;
    this.biomeBanner = null;
    this.milestoneBanner = null;
    this.bonusPopup = null;
    this.clearAllInputs(true);
    this.activeMap = this.economy.maps.getSelectedMap();
    this.activeCrystalZone = 'forest';
    this.crystalZoneName = this.activeMap === 'crystal' ? CRYSTAL_ZONES.forest.name : null;
    this.sound.setMap(this.activeMap);
    this.ensureMapReady(this.activeMap);
    this.cave.resetToMap(this.activeMap);
    this.obstacles.reset();
    this.coinManager.reset();
    this.particlePool.clear();
    this.eyeball.reset();
    this.applyMapImmediate(this.activeMap);

    this.phase = 'menu';
    this.emitHud(true);
  }

  private applyMapImmediate(mapId: MapId): void {
    const cfg = getMapConfig(mapId);
    (this.scene.background as THREE.Color).setHex(cfg.backgroundHex);
    this.fog.color.setHex(cfg.fogHex);
    this.fog.density = cfg.fogDensity;
    this.keyLight.color.setHex(cfg.keyLightHex);
    this.keyLight.intensity = cfg.keyLightIntensity;
    this.hemiLight.color.setHex(cfg.hemiSkyHex);
    this.hemiLight.groundColor.setHex(cfg.hemiGroundHex);
    this.hemiLight.intensity = cfg.hemiIntensity;
    this.rimLight.color.setHex(cfg.rimLightHex);
    this.rimLight.intensity = cfg.rimLightIntensity;
    this.heroLight.color.setHex(cfg.accentGlowHex);
    this.scoutLight.color.setHex(cfg.keyLightHex);
    this.scoutLight.intensity = 5.2;
    this.speedLines?.setColor(cfg.accentGlowHex);
    this.lightingSettled = false;
    this.lightingSettleFrames = 45;
  }

  private showBiomeBanner(name: string, accent: string): void {
    this.biomeBanner = { id: this.popupSeq++, name, accent };
    this.biomeBannerTimer = 2.6;
  }

  private showBonusPopup(label: string, color: string): void {
    this.bonusPopup = { id: this.popupSeq++, label, color };
    this.bonusPopupTimer = 0.9;
  }

  private scheduleNextFrame(): void {
    if (this.disposed || this.loopScheduled) return;
    this.loopScheduled = true;
    if (this.isSoftwareGl) {
      this.afterDraw(() => {
        this.loopScheduled = false;
        this.tick();
      });
    } else {
      this.rafId = requestAnimationFrame(() => {
        this.loopScheduled = false;
        this.tick();
      });
    }
  }

  private afterDraw(cb: () => void): void {
    if (!this.renderer) return;
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync !== 'function') {
      this.timeoutId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.timeoutId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.timeoutId = window.setTimeout(cb, 80);
      }
    };
    this.timeoutId = window.setTimeout(poll, 5);
  }

  /**
   * SINGLE CENTRALIZED 9-STAGE GAME LOOP:
   * 1. Viewport sync (coalesced resize/fullscreen transitions)
   * 2. Fixed-timestep physics (input -> player movement -> speed -> environment -> obstacles -> swept collisions)
   * 3. Character & particle visual animations (interpolated cleanly between fixed steps)
   * 4. Environment lighting blend
   * 5. Single centralized camera update (zero random shake, locked gameplay FOV)
   * 6. Render frame
   */
  private tick(): void {
    if (this.disposed || !this.renderer) return;

    // Coalesced fullscreen / resize handling inside the existing loop (never restarts rAF)
    if (this.pendingViewportSync || this.viewportSyncSettleFrames > 0) {
      this.pendingViewportSync = false;
      this.syncViewport(this.viewportSyncSettleFrames >= 2);
      if (this.viewportSyncSettleFrames > 0) this.viewportSyncSettleFrames--;
    }

    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    const rawFrameMs = rawDt * 1000;
    this.lastTime = now;
    // Strict clamp so tab switches, fullscreen transitions, or GC pauses never teleport physics
    const dt = Number.isFinite(rawDt) ? Math.min(Math.max(rawDt, 0.001), this.maxFrameDt) : this.fixedDt;
    this.elapsedClock += dt;
    if (this.moveWhooshCooldown > 0) this.moveWhooshCooldown -= dt;

    const profile = import.meta.env.DEV && this.devPerfCallback !== null;
    if (profile) {
      this.perfMoveMs = 0;
      this.perfCollisionMs = 0;
      this.perfCameraMs = 0;
      this.perfRenderMs = 0;
    }

    if (this.biomeBannerTimer > 0) {
      this.biomeBannerTimer -= dt;
      if (this.biomeBannerTimer <= 0) {
        this.biomeBanner = null;
        this.emitHud(true);
      }
    }
    if (this.milestoneBannerTimer > 0) {
      this.milestoneBannerTimer -= dt;
      if (this.milestoneBannerTimer <= 0) {
        this.milestoneBanner = null;
        this.emitHud(true);
      }
    }
    if (this.bonusPopupTimer > 0) {
      this.bonusPopupTimer -= dt;
      if (this.bonusPopupTimer <= 0) {
        this.bonusPopup = null;
        this.emitHud(true);
      }
    }

    this.hitstopTimer = 0;

    if (this.phase === 'menu' || this.phase === 'maps') {
      this.updateMenu(dt);
    } else if (this.phase === 'playing') {
      if (this.deathPending) {
        this.gameOverDelay -= dt;
        this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 2.8);
        this.eyeball.update(dt, 0, 'gameover', 0, 0, false);
        this.particlePool.update(dt, 0);
        this.updateCamera(dt);
        if (this.gameOverDelay <= 0) {
          this.deathPending = false;
          this.finishRun();
        }
      } else {
        if (this.pendingMoveWhoosh !== null) {
          const intensity = this.pendingMoveWhoosh;
          this.pendingMoveWhoosh = null;
          this.sound.playMoveWhoosh(intensity);
        }

        // Fixed-timestep physics accumulator: deterministic across 30 / 60 / 90 / 120+ FPS
        this.physicsAccumulator = Math.min(
          this.physicsAccumulator + dt,
          this.fixedDt * this.maxSubSteps
        );
        let steps = 0;
        while (this.physicsAccumulator >= this.fixedDt && steps < this.maxSubSteps) {
          this.physicsAccumulator -= this.fixedDt;
          steps++;
          this.prevPlayerX = this.playerX;
          this.prevPlayerY = this.playerY;
          const collided = this.stepPlayingPhysics(this.fixedDt, profile);
          if (collided) {
            this.physicsAccumulator = 0;
            this.renderPlayerX = this.playerX;
            this.renderPlayerY = this.playerY;
            break;
          }
        }

        if (!this.deathPending) {
          const tVisStart = profile ? performance.now() : 0;
          // Smooth sub-tick visual interpolation between previous and latest fixed physics state
          const alpha = THREE.MathUtils.clamp(this.physicsAccumulator / this.fixedDt, 0, 1);
          this.renderPlayerX = THREE.MathUtils.lerp(this.prevPlayerX, this.playerX, alpha);
          this.renderPlayerY = THREE.MathUtils.lerp(this.prevPlayerY, this.playerY, alpha);

          this.eyeball.root.position.set(this.renderPlayerX, this.renderPlayerY, 0);
          this.heroLight.position.set(this.renderPlayerX + 1.2, this.renderPlayerY + 0.5, 3.2);
          this.scoutLight.position.set(this.renderPlayerX + 10.5, this.renderPlayerY * 0.28 + 1.1, 4.4);

          const heightNorm = THREE.MathUtils.clamp((this.renderPlayerY + 4.4) / 8.8, 0, 1);
          this.contactShadowMesh.position.set(this.renderPlayerX, -5.42, 0.05);
          this.contactShadowMesh.scale.setScalar(THREE.MathUtils.lerp(0.88, 1.85, heightNorm));
          this.contactShadowMat.opacity = THREE.MathUtils.lerp(0.56, 0.14, heightNorm);
          if (profile) this.perfMoveMs += performance.now() - tVisStart;

          // Run visual-only systems EXACTLY ONCE per rendered frame (never 2x-8x inside 120Hz sub-steps!)
          const cfg = getMapConfig(this.activeMap);
          this.cave.update(dt, this.currentSpeed);
          this.sound.setSpeedFactor(this.speedRatio, true);
          this.eyeball.update(
            dt,
            this.playerVelY,
            'playing',
            this.threatFound ? this.threatDx : 6,
            this.threatFound ? this.threatDy : 0,
            this.threatDangerClose,
            (intensity) => this.sound.playWingFlap(intensity),
            this.playerVelX
          );
          this.trailTimer -= dt;
          const trailInterval = THREE.MathUtils.lerp(0.036, 0.018, this.speedRatio);
          if (this.trailTimer <= 0) {
            this.trailTimer = trailInterval;
            this.eyeball.getTailWorldPosition(_tmpVec);
            this.particlePool.spawnTrail(_tmpVec.x, _tmpVec.y, _tmpVec.z, cfg.characterAuraHex, this.currentSpeed);
          }
          this.particlePool.update(dt, this.currentSpeed * dt);
          this.speedLines.update(dt, this.currentSpeed, this.speedRatio, true);

          this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 3.5);

          // Flush React HUD updates AT MOST ONCE per frame (immediate for milestones/diamonds, 10Hz otherwise)
          this.hudEmitTimer += dt;
          if (this.hudForceEmit || this.hudEmitTimer >= 0.1) {
            this.hudEmitTimer = 0;
            this.hudDirty = false;
            this.hudForceEmit = false;
            this.emitHud(false);
          }

          // Batch non-critical saves outside the 120Hz physics loop so JSON.stringify/storage never stalls a sub-step
          if (this.saveDirty) {
            this.coinFlushTimer += dt;
            if (this.coinFlushTimer >= 3.5) {
              this.coinFlushTimer = 0;
              this.saveDirty = false;
              const ric = (window as Window & { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number }).requestIdleCallback;
              if (typeof ric === 'function') {
                ric(() => {
                  if (!this.disposed) this.economy.flushSave();
                }, { timeout: 1000 });
              } else {
                this.economy.flushSave();
              }
            }
          }
        }

        // Single centralized camera update (Stage 8)
        const tCamStart = profile ? performance.now() : 0;
        this.updateCamera(dt);
        if (profile) this.perfCameraMs = performance.now() - tCamStart;
      }
    } else if (this.phase === 'gameover') {
      this.updateGameOver(dt);
    }

    if (this.phase !== 'paused' && !this.lightingSettled) {
      const cfg = getMapConfig(this.activeMap);
      const zoneCfg = this.activeMap === 'crystal' ? CRYSTAL_ZONES[this.activeCrystalZone] : null;
      const blend = Math.min(1, dt * 1.4);
      const targetBg = cfg.backgroundHex;
      const targetFogHex = zoneCfg ? zoneCfg.fogHex : cfg.fogHex;
      const targetFogDensity = zoneCfg ? zoneCfg.fogDensity : cfg.fogDensity;
      const targetKeyHex = zoneCfg ? zoneCfg.keyLightHex : cfg.keyLightHex;
      const targetHemiSky = zoneCfg ? zoneCfg.hemiSkyHex : cfg.hemiSkyHex;
      const targetRimHex = zoneCfg ? zoneCfg.rimLightHex : cfg.rimLightHex;

      const bg = this.scene.background as THREE.Color;
      _tmpColor.setHex(targetBg);
      bg.lerp(_tmpColor, blend);
      let maxDelta =
        Math.abs(bg.r - _tmpColor.r) +
        Math.abs(bg.g - _tmpColor.g) +
        Math.abs(bg.b - _tmpColor.b);

      _tmpColor.setHex(targetFogHex);
      this.fog.color.lerp(_tmpColor, blend);
      maxDelta = Math.max(
        maxDelta,
        Math.abs(this.fog.color.r - _tmpColor.r) +
          Math.abs(this.fog.color.g - _tmpColor.g) +
          Math.abs(this.fog.color.b - _tmpColor.b)
      );
      this.fog.density = THREE.MathUtils.lerp(this.fog.density, targetFogDensity, blend);
      maxDelta = Math.max(maxDelta, Math.abs(this.fog.density - targetFogDensity) * 40);

      _tmpColor.setHex(targetKeyHex);
      this.keyLight.color.lerp(_tmpColor, blend);
      maxDelta = Math.max(
        maxDelta,
        Math.abs(this.keyLight.color.r - _tmpColor.r) +
          Math.abs(this.keyLight.color.g - _tmpColor.g) +
          Math.abs(this.keyLight.color.b - _tmpColor.b)
      );
      this.keyLight.intensity = THREE.MathUtils.lerp(this.keyLight.intensity, cfg.keyLightIntensity, blend);
      maxDelta = Math.max(maxDelta, Math.abs(this.keyLight.intensity - cfg.keyLightIntensity));

      _tmpColor.setHex(targetHemiSky);
      this.hemiLight.color.lerp(_tmpColor, blend);
      maxDelta = Math.max(
        maxDelta,
        Math.abs(this.hemiLight.color.r - _tmpColor.r) +
          Math.abs(this.hemiLight.color.g - _tmpColor.g) +
          Math.abs(this.hemiLight.color.b - _tmpColor.b)
      );
      _tmpColor.setHex(cfg.hemiGroundHex);
      this.hemiLight.groundColor.lerp(_tmpColor, blend);
      this.hemiLight.intensity = THREE.MathUtils.lerp(this.hemiLight.intensity, cfg.hemiIntensity, blend);

      _tmpColor.setHex(targetRimHex);
      this.rimLight.color.lerp(_tmpColor, blend);
      maxDelta = Math.max(
        maxDelta,
        Math.abs(this.rimLight.color.r - _tmpColor.r) +
          Math.abs(this.rimLight.color.g - _tmpColor.g) +
          Math.abs(this.rimLight.color.b - _tmpColor.b)
      );
      this.rimLight.intensity = THREE.MathUtils.lerp(this.rimLight.intensity, cfg.rimLightIntensity, blend);

      _tmpColor.setHex(cfg.accentGlowHex);
      this.heroLight.color.lerp(_tmpColor, blend);
      _tmpColor.setHex(targetKeyHex);
      this.scoutLight.color.lerp(_tmpColor, blend);
      // Steady, flicker-free forward scout lighting across all 10 maps
      this.scoutLight.intensity = THREE.MathUtils.lerp(this.scoutLight.intensity, 5.2, blend * 2);
      this.eyeball.setBiomeAccent(cfg.characterAuraHex);

      if (this.lightingSettleFrames > 0) this.lightingSettleFrames--;
      if (maxDelta < 0.004 && this.lightingSettleFrames <= 0) {
        this.lightingSettled = true;
      }
    }

    // Stage 9: Render frame
    const tRenderStart = profile ? performance.now() : 0;
    this.renderer.render(this.scene, this.camera);
    if (profile && this.devPerfCallback) {
      this.perfRenderMs = performance.now() - tRenderStart;
      const frameMs = Number.isFinite(rawFrameMs) && rawFrameMs > 0 ? Math.min(rawFrameMs, 500) : dt * 1000;
      this.perfLastFrameMs = frameMs;
      this.perfFrameAccumMs += frameMs;
      this.perfFrameCount++;
      if (frameMs > this.perfWindowMaxMs) this.perfWindowMaxMs = frameMs;
      this.perfWindowTimer += dt;
      if (this.perfWindowTimer >= 1.0) {
        this.perfWindowTimer = 0;
        this.perfPrevWindowMaxMs = this.perfWindowMaxMs;
        this.perfWindowMaxMs = frameMs;
      }
      this.perfEmitTimer += dt;
      if (this.perfEmitTimer >= 0.25) {
        const avgMs = this.perfFrameCount > 0 ? this.perfFrameAccumMs / this.perfFrameCount : frameMs;
        this.devPerfCallback({
          fps: Math.round(1000 / Math.max(1, this.perfLastFrameMs)),
          avgFps: Math.round(1000 / Math.max(1, avgMs)),
          frameMs: this.perfLastFrameMs,
          maxFrameMs: Math.max(this.perfWindowMaxMs, this.perfPrevWindowMaxMs),
          movementMs: this.perfMoveMs,
          collisionMs: this.perfCollisionMs,
          cameraMs: this.perfCameraMs,
          renderMs: this.perfRenderMs,
          activeObstacles: this.obstacles.getActiveCount(),
          activeParticles: this.particlePool.getActiveCount(),
          speedMultiplier: this.speedMultiplier,
        });
        this.perfFrameAccumMs = 0;
        this.perfFrameCount = 0;
        this.perfEmitTimer = 0;
      }
    }

    this.scheduleNextFrame();
  }

  private updateMenu(dt: number): void {
    this.cave.update(dt, 4.4);
    this.particlePool.update(dt, 4.4 * dt);
    this.speedLines.update(dt, 4.4, 0, false);
    this.sound.setSpeedFactor(0, false);

    const framing = computeMenuCameraFraming(this.viewWidth, this.viewHeight);
    this.eyeball.root.position.x = THREE.MathUtils.damp(this.eyeball.root.position.x, framing.eyeballX, 4, dt);
    this.eyeball.root.position.y = THREE.MathUtils.damp(this.eyeball.root.position.y, framing.eyeballY, 4, dt);
    this.eyeball.root.position.z = THREE.MathUtils.damp(this.eyeball.root.position.z, framing.eyeballZ, 4, dt);
    this.eyeball.root.scale.setScalar(THREE.MathUtils.damp(this.eyeball.root.scale.x, framing.eyeballScale, 4, dt));
    this.eyeball.update(dt, 0, 'menu', 0.4, 0, false);

    this.heroLight.position.set(this.eyeball.root.position.x - 0.5, this.eyeball.root.position.y + 0.5, 3.8);
    this.scoutLight.position.set(this.eyeball.root.position.x + 8.5, 1.4, 4.2);
    this.contactShadowMesh.position.set(this.eyeball.root.position.x, -5.42, 0.2);
    this.contactShadowMat.opacity = 0.42;
    this.contactShadowMesh.scale.setScalar(1.05);

    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, framing.camX, 4.5, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, framing.camY, 4.5, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, framing.camZ, 4.5, dt);
    if (Math.abs(this.lastCameraFov - framing.fov) > 0.01) {
      this.camera.fov = framing.fov;
      this.camera.updateProjectionMatrix();
      this.lastCameraFov = framing.fov;
    }
    this.currentCamRoll = 0;
    this.camera.lookAt(framing.lookAtX, framing.lookAtY, framing.lookAtZ);
  }

  /**
   * Single deterministic fixed-timestep physics step (dt = 1/120s).
   * Returns true if the player collided this step.
   */
  private stepPlayingPhysics(dt: number, profile = false): boolean {

    const prog = evaluateProgression(this.distanceTravelled, this.speedConfig);
    // Exponential continuous tracking so acceleration feels silky with zero abrupt jumps
    const speedBlend = 1 - Math.exp(-this.speedConfig.accelerationRate * dt);
    this.currentSpeed += (prog.currentSpeed - this.currentSpeed) * speedBlend;
    this.speedMultiplier = this.currentSpeed / this.speedConfig.referenceSpeed;
    this.difficultyLevel = prog.difficultyLevel;
    this.difficultyTier = prog.difficultyTier;
    this.speedRatio = Math.max(
      0,
      Math.min(
        1,
        (this.speedMultiplier - this.speedConfig.minMultiplier) /
          Math.max(0.01, this.speedConfig.maxMultiplier - this.speedConfig.minMultiplier)
      )
    );
    this.displaySpeedMps = Math.round(this.currentSpeed * this.speedConfig.metersPerUnit);

    const distDelta = this.currentSpeed * dt * this.speedConfig.metersPerUnit;
    this.distanceTravelled += distDelta;
    this.survivalTime += dt;
    this.score = Math.floor(this.distanceTravelled * 1.6 + this.survivalTime * 3 + this.bonusScore);

    // Transition naturally through the 8 distinct zones in the free Crystal Cave map
    if (this.activeMap === 'crystal') {
      const nextZone = getCrystalZoneForDistance(this.distanceTravelled);
      if (nextZone.id !== this.activeCrystalZone) {
        this.activeCrystalZone = nextZone.id;
        this.crystalZoneName = nextZone.name;
        this.cave.setCrystalZone(nextZone.id);
        this.lightingSettled = false;
        this.lightingSettleFrames = 30;
        this.showBiomeBanner(nextZone.name, nextZone.accentHex);
        this.hudForceEmit = true;
      }
    }

    // Check exact once-per-run distance milestones (Coins + bonus Diamonds)
    const milestonesEarned = this.economy.claimDistanceMilestones(this.distanceTravelled);
    if (milestonesEarned.length > 0) {
      for (const m of milestonesEarned) {
        this.bonusCoinsRun += m.coins;
        this.bonusDiamondsRun += m.diamonds;
        this.milestoneBanner = {
          id: this.popupSeq++,
          distance: m.distance,
          coins: m.coins,
          diamonds: m.diamonds,
        };
        this.milestoneBannerTimer = 2.8;
        this.sound.playMilestoneReward();
      }
      this.saveDirty = true;
      this.hudForceEmit = true;
    }

    // Unified delta-time velocity controller (W/S/A/D, Arrows, Mouse, Multi-Touch)
    const tMoveStart = profile ? performance.now() : 0;
    const prevX = this.playerX;
    const prevY = this.playerY;
    const speedAssist = 1 + this.speedRatio * 0.28;

    let desiredVelX = 0;
    let desiredVelY = 0;
    let accelX = 18;
    let accelY = 18;

    if (this.inputMode === 'keys') {
      const upHeld = this.keyUp || this.btnUp;
      const downHeld = this.keyDown || this.btnDown;
      const axisX = (this.keyRight ? 1 : 0) - (this.keyLeft ? 1 : 0);
      const axisY = (upHeld ? 1 : 0) - (downHeld ? 1 : 0);
      const mag = Math.hypot(axisX, axisY);
      const normX = mag > 1 ? axisX / mag : axisX;
      const normY = mag > 1 ? axisY / mag : axisY;
      const maxVelY = 11.4 * speedAssist;
      const maxVelX = 9.2 * speedAssist;
      desiredVelX = normX * maxVelX;
      desiredVelY = normY * maxVelY;
      // Snappy acceleration on press, crisp immediate braking on release (zero drift/sticking)
      accelX = axisX !== 0 ? 19.0 : 24.0;
      accelY = axisY !== 0 ? 20.0 : 25.0;
    } else if (this.inputMode === 'touch') {
      desiredVelX = THREE.MathUtils.clamp((this.touchTargetX - this.playerX) * 16.5 * speedAssist, -18, 18);
      desiredVelY = THREE.MathUtils.clamp((this.touchTargetY - this.playerY) * 17.5 * speedAssist, -22, 22);
      accelX = 22.0;
      accelY = 23.0;
    } else {
      // Smooth mouse vertical control + gently return X toward default lane
      desiredVelX = THREE.MathUtils.clamp((this.defaultPlayerX - this.playerX) * 6.5, -10, 10);
      desiredVelY = THREE.MathUtils.clamp((this.mouseTargetY - this.playerY) * 14.5 * speedAssist, -21, 21);
      accelX = 10.0;
      accelY = 17.5;
    }

    this.playerVelX = THREE.MathUtils.damp(this.playerVelX, desiredVelX, accelX, dt);
    this.playerVelY = THREE.MathUtils.damp(this.playerVelY, desiredVelY, accelY, dt);

    // Snap tiny residual velocities strictly to zero when stopped
    if (Math.abs(desiredVelX) < 0.01 && Math.abs(this.playerVelX) < 0.04) this.playerVelX = 0;
    if (Math.abs(desiredVelY) < 0.01 && Math.abs(this.playerVelY) < 0.04) this.playerVelY = 0;

    this.playerX = THREE.MathUtils.clamp(this.playerX + this.playerVelX * dt, PLAYABLE_LEFT, PLAYABLE_RIGHT);
    this.playerY = THREE.MathUtils.clamp(this.playerY + this.playerVelY * dt, PLAYABLE_BOTTOM, PLAYABLE_TOP);
    if ((this.playerX === PLAYABLE_LEFT && this.playerVelX < 0) || (this.playerX === PLAYABLE_RIGHT && this.playerVelX > 0)) {
      this.playerVelX = 0;
    }
    if ((this.playerY === PLAYABLE_BOTTOM && this.playerVelY < 0) || (this.playerY === PLAYABLE_TOP && this.playerVelY > 0)) {
      this.playerVelY = 0;
    }
    if (profile) this.perfMoveMs += performance.now() - tMoveStart;

    // Scene transforms (eyeball, hero/scout lights, contact shadow) are applied ONCE per rendered frame in tick()
    const cfg = getMapConfig(this.activeMap);
    const tColStart = profile ? performance.now() : 0;

    // Update golden coins (+1 / +10) & rare glowing blue diamonds (+5) with swept X+Y pickup check
    this.coinManager.update(
      dt,
      this.currentSpeed,
      prevX,
      this.playerX,
      prevY,
      this.playerY,
      true,
      (cx, cy, value, isRare) => {
        this.coinsRun += value;
        this.economy.awardCoins(value, false); // Defer storage write out of physics loop
        this.saveDirty = true;
        this.bonusScore += isRare ? 50 : 10;
        this.sound.playCoinCollect(isRare);
        this.eyeball.triggerExpression('happy', isRare ? 0.8 : 0.42);
        this.particlePool.spawnBurst(cx, cy, 0, isRare ? 16 : 8, isRare ? 0xfef08a : 0xfacc15, isRare ? 7.0 : 4.8, isRare ? 1.15 : 0.85, -2.0);
        this.showBonusPopup(isRare ? '+10 Coins!' : '+1', isRare ? '#fef08a' : '#facc15');
        this.hudDirty = true;
      },
      (dx, dy, value) => {
        this.diamondsRun += value;
        this.economy.awardDiamonds(value, false); // Defer storage write out of physics loop
        this.saveDirty = true;
        this.bonusScore += 80;
        this.sound.playDiamondCollect();
        this.eyeball.triggerExpression('happy', 0.85);
        this.particlePool.spawnBurst(dx, dy, 0, 18, 0x38bdf8, 7.2, 1.2, -1.8);
        this.particlePool.spawnBurst(dx, dy, 0, 8, 0xe0f2fe, 5.4, 0.9, -1.0);
        this.showBonusPopup(`+${value} Diamonds!`, '#38bdf8');
        this.hudForceEmit = true;
      }
    );

    const obsResult = this.obstacles.update(
      dt,
      this.currentSpeed,
      prog.normalizedDifficulty,
      prog.difficultyLevel,
      this.speedMultiplier,
      this.activeMap,
      prevX,
      this.playerX,
      prevY,
      this.playerY,
      true,
      () => this.sound.playObstacleWarning(),
      (cx, cy, colorHex) => {
        this.crystals++;
        this.bonusScore += 35;
        this.sound.playCrystalCollect();
        this.eyeball.triggerExpression('happy', 0.65);
        this.particlePool.spawnBurst(cx, cy, 0, 12, colorHex, 6.2, 1.05, -2.5);
        this.showBonusPopup('+35', cfg.accentHex);
        this.hudDirty = true;
      },
      () => {
        this.nearMissCount++;
        this.bonusScore += 50;
        this.sound.playNearMiss();
        this.eyeball.triggerExpression('scared', 0.48);
        this.particlePool.spawnBurst(this.playerX, this.playerY, 0, 8, 0xffffff, 5.2, 0.72, 0);
        this.showBonusPopup('Close Call +50', '#fde047');
        this.hudDirty = true;
      }
    );

    if (profile) this.perfCollisionMs += performance.now() - tColStart;

    this.threatFound = obsResult.threat.found;
    this.threatDx = obsResult.threat.dx;
    this.threatDy = obsResult.threat.dy;
    this.threatDangerClose = obsResult.threat.dangerClose;

    if (obsResult.hit) {
      this.triggerCollision(obsResult.hitX, obsResult.hitY);
      return true;
    }

    return false;
  }

  private updateCamera(dt: number): void {
    const allowImpactShake =
      this.economy.getSettings().screenShakeEnabled && this.deathPending && this.shakeIntensity > 0.002;
    const impactPulseY = allowImpactShake
      ? Math.sin(this.elapsedClock * 36) * this.shakeIntensity * 0.45
      : 0;

    // Aspect-responsive third-person follow camera:
    // - Keeps full 3D eyeball centered & comfortably visible on every screen aspect
    // - Fixed Z/FOV per viewport aspect (no speed-driven zoom breathing)
    // - Zero sudden jumps on resize/orientation/fullscreen transitions
    const framing = computeGameplayCameraFraming(
      this.viewWidth,
      this.viewHeight,
      this.renderPlayerX,
      this.renderPlayerY
    );

    if (Math.abs(this.lastCameraFov - framing.fov) > 0.01) {
      this.camera.fov = framing.fov;
      this.camera.updateProjectionMatrix();
      this.lastCameraFov = framing.fov;
    }

    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, framing.camX, 8.5, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, framing.camY, 7.5, dt) + impactPulseY;
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, framing.camZ, 8.5, dt);

    const skewX = framing.lookAtX - framing.camX;
    this.currentCamRoll = 0;
    this.camera.lookAt(
      this.camera.position.x + skewX,
      this.camera.position.y - 0.18,
      framing.lookAtZ
    );
  }

  private triggerCollision(hitX: number, hitY: number): void {
    this.deathPending = true;
    this.gameOverDelay = 0.72;
    this.hitstopTimer = 0;
    this.shakeIntensity = this.economy.getSettings().screenShakeEnabled ? 0.14 : 0;
    this.impactFlashId++;
    this.clearAllInputs(true);
    this.economy.flushSave();
    this.sound.playCollision();
    this.sound.setPhaseMode('gameover');
    this.sound.setSpeedFactor(0, false);
    crazyGames.gameplayStop();

    this.eyeball.triggerExpression('shocked', 99);
    this.particlePool.spawnBurst(hitX, hitY, 0.2, 28, 0xffffff, 8.8, 1.35, -9);
    this.particlePool.spawnBurst(hitX, hitY, 0.2, 18, getMapConfig(this.activeMap).accentGlowHex, 7.2, 1.15, -6);
    this.emitHud(true);
  }

  private finishRun(): void {
    const finalScore = Math.floor(this.score);
    const finalDist = Math.floor(this.distanceTravelled);

    const coinsThisRun = this.coinsRun + this.bonusCoinsRun;
    const record = this.economy.recordRunResult(finalScore, finalDist, this.crystals, coinsThisRun);
    if (record.achievementDiamonds > 0) {
      this.bonusDiamondsRun += record.achievementDiamonds;
      this.showBonusPopup(`+${record.achievementDiamonds} Achievement Diamonds`, '#38bdf8');
    }
    this.isNewBest = record.isNewBestScore;
    this.isNewBestDistance = record.isNewBestDistance;
    if (record.isNewBestScore) {
      crazyGames.happytime();
    }

    this.sound.playGameOver();
    this.phase = 'gameover';
    this.emitHud(true);
  }

  private updateGameOver(dt: number): void {
    this.eyeball.update(dt, 0, 'gameover', 0, 0, false);
    this.particlePool.update(dt, 0);
    this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 2.5);
    this.updateCamera(dt);
  }

  private emitHud(force: boolean): void {
    if (!force && this.phase === 'paused') return;
    const cfg = getMapConfig(this.activeMap);
    const eco = this.economy.getHudStats();

    this.onHudUpdate({
      phase: this.phase,
      score: Math.floor(this.score),
      distance: Math.floor(this.distanceTravelled),
      crystals: this.crystals,
      coinsRun: this.coinsRun,
      bonusCoinsRun: this.bonusCoinsRun,
      walletBalance: eco.balance,
      diamondsRun: this.diamondsRun,
      bonusDiamondsRun: this.bonusDiamondsRun,
      diamondBalance: eco.diamondBalance,
      bestScore: eco.bestScore,
      bestDistance: eco.bestDistance,
      totalCrystals: eco.totalCrystals,
      isNewBest: this.isNewBest,
      isNewBestDistance: this.isNewBestDistance,
      activeMap: this.activeMap,
      biome: this.activeMap,
      biomeName: cfg.name,
      biomeAccent: cfg.accentHex,
      crystalZoneName: this.activeMap === 'crystal' ? this.crystalZoneName : null,
      difficulty: this.difficultyTier,
      difficultyLevel: this.difficultyLevel,
      currentSpeed: this.displaySpeedMps,
      speedMultiplier: this.speedMultiplier,
      speedRatio: this.speedRatio,
      nearMissCount: this.nearMissCount,
      survivalTime: this.survivalTime,
      biomeBanner: this.biomeBanner,
      milestoneBanner: this.milestoneBanner,
      bonusPopup: this.bonusPopup,
      impactFlashId: this.impactFlashId,
      webglError: this.webglError,
      storageMode: eco.storageMode,
      saveStatus: eco.saveStatus,
      isFullscreen: this.isFullscreenActive,
      fullscreenSupported: this.isFullscreenSupported(),
      loadingProgress: this.loadingProgress,
      loadingLabel: this.loadingLabel,
    });
  }

  public dispose(): void {
    this.disposed = true;
    this.loopScheduled = false;
    this.clearAllInputs(true);
    this.economy.flushSave();
    crazyGames.gameplayStop();
    cancelAnimationFrame(this.rafId);
    window.clearTimeout(this.timeoutId);
    window.clearTimeout(this.prewarmTimerId);

    this.resizeObserver?.disconnect();
    this.resizeObserver = null;

    window.removeEventListener('resize', this.handleResizeBound);
    window.removeEventListener('orientationchange', this.handleOrientationChangeBound);
    document.removeEventListener('fullscreenchange', this.handleFullscreenChangeBound);
    document.removeEventListener('webkitfullscreenchange', this.handleFullscreenChangeBound);
    document.removeEventListener('fullscreenerror', this.handleFullscreenErrorBound);
    window.removeEventListener('keydown', this.handleKeyDownBound);
    window.removeEventListener('keyup', this.handleKeyUpBound);
    window.removeEventListener('mousemove', this.handleMouseMoveBound);
    window.removeEventListener('blur', this.handleBlurBound);
    document.removeEventListener('visibilitychange', this.handleVisibilityBound);

    if (this.renderer) {
      const dom = this.renderer.domElement;
      dom.removeEventListener('touchstart', this.handleTouchStartBound);
      dom.removeEventListener('touchmove', this.handleTouchMoveBound);
      dom.removeEventListener('touchend', this.handleTouchEndBound);
      dom.removeEventListener('touchcancel', this.handleTouchEndBound);
      dom.removeEventListener('webglcontextlost', this.handleContextLostBound);
      dom.removeEventListener('webglcontextrestored', this.handleContextRestoredBound);
    }

    this.sound.dispose();
    this.cave?.dispose();
    this.obstacles?.dispose();
    this.coinManager?.dispose();
    this.particlePool?.dispose();
    this.speedLines?.dispose();
    this.eyeball?.dispose();
    this.contactShadowMesh?.geometry.dispose();
    this.contactShadowMat?.dispose();
    this.textures?.dispose();
    this.envMap?.dispose();
    this.renderer?.dispose();
    if (this.renderer?.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
