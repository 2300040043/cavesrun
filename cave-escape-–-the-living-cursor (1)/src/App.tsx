import { lazy, Suspense, useCallback, useEffect, useRef, useState, type ComponentType } from 'react';
import { GameHUD } from './components/GameHUD';
import { EyeballEmblem } from './components/GameIcons';
import { MainMenu } from './components/MainMenu';
import type { DailyChallengeDef } from './game/dailyChallenges';

const MapSelectionUI = lazy(() =>
  import('./components/MapSelectionUI').then((m) => ({ default: m.MapSelectionUI }))
);
const SkinsModal = lazy(() =>
  import('./components/SkinsModal').then((m) => ({ default: m.SkinsModal }))
);
const DailyChallengeModal = lazy(() =>
  import('./components/DailyChallengeModal').then((m) => ({ default: m.DailyChallengeModal }))
);
const PauseModal = lazy(() =>
  import('./components/Modals').then((m) => ({ default: m.PauseModal }))
);
const GameOverModal = lazy(() =>
  import('./components/Modals').then((m) => ({ default: m.GameOverModal }))
);
const HowToPlayModal = lazy(() =>
  import('./components/Modals').then((m) => ({ default: m.HowToPlayModal }))
);
const SettingsModal = lazy(() =>
  import('./components/Modals').then((m) => ({ default: m.SettingsModal }))
);
const CreditsModal = lazy(() =>
  import('./components/Modals').then((m) => ({ default: m.CreditsModal }))
);
import { GameEngine } from './game/gameEngine';
import { getMapConfig, MAP_ORDER } from './game/mapConfiguration';
import { DEFAULT_SETTINGS } from './game/saveManager';
import type {
  DailyChallengeRecord,
  EyeSkinId,
  GameSettings,
  HudSnapshot,
  MapId,
  ModalId,
  SaveStatus,
  SaveStorageMode,
} from './game/types';

const INITIAL_HUD: HudSnapshot = {
  phase: 'loading',
  score: 0,
  distance: 0,
  crystals: 0,
  coinsRun: 0,
  bonusCoinsRun: 0,
  walletBalance: 0,
  diamondsRun: 0,
  bonusDiamondsRun: 0,
  diamondBalance: 0,
  bestScore: 0,
  bestDistance: 0,
  totalCrystals: 0,
  isNewBest: false,
  isNewBestDistance: false,
  activeMap: 'crystal',
  biome: 'crystal',
  biomeName: 'Crystal Cave',
  biomeAccent: '#38bdf8',
  crystalZoneName: null,
  difficulty: 'Beginner',
  difficultyLevel: 1,
  currentSpeed: 16,
  speedMultiplier: 0.8,
  speedRatio: 0,
  nearMissCount: 0,
  survivalTime: 0,
  biomeBanner: null,
  milestoneBanner: null,
  bonusPopup: null,
  impactFlashId: 0,
  webglError: null,
  storageMode: 'loading',
  saveStatus: 'idle',
  isFullscreen: false,
  fullscreenSupported: true,
  loadingProgress: 8,
  loadingLabel: 'Preparing your adventure...',
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [settings, setSettings] = useState<GameSettings>(DEFAULT_SETTINGS);
  const [modal, setModal] = useState<ModalId>('none');
  const [unlockedMaps, setUnlockedMaps] = useState<MapId[]>(['crystal']);
  const [selectedMap, setSelectedMap] = useState<MapId>('crystal');
  const [walletBalance, setWalletBalance] = useState<number>(0);
  const [diamondBalance, setDiamondBalance] = useState<number>(0);
  const [unlockedSkins, setUnlockedSkins] = useState<EyeSkinId[]>(['azure', 'emerald']);
  const [selectedSkin, setSelectedSkin] = useState<EyeSkinId>('emerald');
  const [dailyChallenge, setDailyChallenge] = useState<DailyChallengeRecord>({
    dateKey: '',
    bestRunDistance: 0,
    bestRunCoins: 0,
    totalCrystalsToday: 0,
    claimedIds: [],
  });
  const [dailyDefs, setDailyDefs] = useState<DailyChallengeDef[]>([]);
  const [unclaimedDailyCount, setUnclaimedDailyCount] = useState<number>(0);
  const [storageMode, setStorageMode] = useState<SaveStorageMode>('loading');
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');
  const [loadingSlow, setLoadingSlow] = useState(false);
  const [DevPerfComponent, setDevPerfComponent] = useState<
    ComponentType<{ engineRef: React.RefObject<GameEngine | null> }> | null
  >(null);

  useEffect(() => {
    if (!import.meta.env.DEV) return;
    let active = true;
    void import('./components/DevPerfOverlay').then((mod) => {
      if (active) setDevPerfComponent(() => mod.DevPerfOverlay);
    });
    return () => {
      active = false;
    };
  }, []);

  // Recovery prompt if loading ever stalls past 12s (prevents infinite spinner experience)
  useEffect(() => {
    if (hud.phase !== 'loading') {
      setLoadingSlow(false);
      return;
    }
    const timer = window.setTimeout(() => setLoadingSlow(true), 12000);
    return () => window.clearTimeout(timer);
  }, [hud.phase]);

  // Mount Three.js engine once inside isolated container
  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const engine = new GameEngine(el, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;
    setSettings(engine.getSettings());

    const unsubEconomy = engine.economy.subscribe((eco) => {
      setUnlockedMaps(eco.unlockedMaps);
      setSelectedMap(eco.selectedMap);
      setWalletBalance(eco.balance);
      setDiamondBalance(eco.diamondBalance);
      setUnlockedSkins(eco.unlockedSkins);
      setSelectedSkin(eco.selectedSkin);
      setDailyChallenge(eco.dailyChallenge);
      setDailyDefs(eco.dailyDefs);
      setUnclaimedDailyCount(eco.unclaimedDailyCount);
      setStorageMode(eco.storageMode);
      setSaveStatus(eco.saveStatus);
      setSettings(engine.getSettings());
    });

    return () => {
      unsubEconomy();
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Keyboard shortcuts for quick start / restart / Escape back from Maps
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (modal !== 'none') {
        if (e.code === 'Escape') {
          setModal('none');
        }
        return;
      }
      if (e.code === 'Escape' && hud.phase === 'maps') {
        engineRef.current?.closeMapSelection();
        return;
      }
      if ((e.code === 'Enter' || e.code === 'Space') && !e.repeat) {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'BUTTON' || tag === 'INPUT' || tag === 'A') return;
        if (hud.phase === 'menu' || hud.phase === 'gameover') {
          e.preventDefault();
          engineRef.current?.startGame();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hud.phase, modal]);

  const handlePlay = useCallback(() => {
    setModal('none');
    engineRef.current?.startGame();
  }, []);

  const handleOpenMaps = useCallback(() => {
    setModal('none');
    engineRef.current?.openMapSelection();
  }, []);

  const handleCloseMaps = useCallback(() => {
    engineRef.current?.closeMapSelection();
  }, []);

  const handleSelectMap = useCallback((id: MapId) => {
    engineRef.current?.selectMap(id);
  }, []);

  const handlePreviewMap = useCallback((id: MapId) => {
    engineRef.current?.previewMap(id);
  }, []);

  const handleRestoreSelectedMap = useCallback(() => {
    engineRef.current?.restoreSelectedMap();
  }, []);

  const handleUnlockMap = useCallback((id: MapId) => {
    const eng = engineRef.current;
    if (!eng) return { ok: false, reason: 'unavailable' };
    return eng.purchaseMap(id);
  }, []);

  const handleSelectSkin = useCallback((id: EyeSkinId) => {
    engineRef.current?.selectSkin(id);
  }, []);

  const handleBuySkin = useCallback((id: EyeSkinId) => {
    const eng = engineRef.current;
    if (!eng) return { ok: false, reason: 'unavailable' };
    return eng.purchaseSkin(id);
  }, []);

  const handleClaimDaily = useCallback((challengeId: string) => {
    engineRef.current?.claimDailyChallenge(challengeId);
  }, []);

  const handlePause = useCallback(() => {
    engineRef.current?.pauseGame();
  }, []);

  const handleResume = useCallback(() => {
    setModal('none');
    engineRef.current?.resumeGame();
  }, []);

  const handleMainMenu = useCallback(() => {
    setModal('none');
    engineRef.current?.returnToMenu();
  }, []);

  const handleToggleMute = useCallback(() => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.sound.unlock();
    const muted = eng.toggleMute();
    setSettings((prev) => ({ ...prev, muted }));
  }, []);

  const handleToggleFullscreen = useCallback(() => {
    void engineRef.current?.toggleFullscreen();
  }, []);

  const handleUpdateSettings = useCallback((partial: Partial<GameSettings>) => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.sound.unlock();
    eng.updateSettings(partial);
    setSettings(eng.getSettings());
  }, []);

  const handlePreviewAudio = useCallback((channel: 'music' | 'sfx') => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.sound.unlock();
    eng.sound.playSettingsPreview(channel);
  }, []);

  const handleTouchButton = useCallback((dir: 'up' | 'down', pressed: boolean) => {
    engineRef.current?.setTouchButton(dir, pressed);
  }, []);

  const activeMapConfig = getMapConfig(selectedMap);
  const hideOsCursor = hud.phase === 'playing' && modal === 'none';

  return (
    <div
      className={`relative w-screen h-dvh overflow-hidden bg-[#070b14] ${
        hideOsCursor ? 'cursor-none' : 'cursor-default'
      }`}
    >
      {/* Isolated WebGL canvas mount container */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* Brief impact flash on collision */}
      {hud.impactFlashId > 0 && (
        <div
          key={hud.impactFlashId}
          className="animate-impact-flash pointer-events-none fixed inset-0 z-20 bg-rose-500/70"
        />
      )}

      {/* Loading screen with real step-by-step progress & timeout recovery */}
      {hud.phase === 'loading' && (
        <div className="fixed inset-0 z-40 flex flex-col items-center justify-center gap-6 px-6 bg-[radial-gradient(circle_at_50%_40%,#0f1b33_0%,#070b14_72%)]">
          <div className="flex flex-col items-center gap-3 text-center">
            <div className="animate-float-emblem relative flex items-center justify-center w-24 h-20 rounded-2xl bg-sky-500/10 border border-sky-400/25 shadow-[0_0_40px_rgba(56,189,248,0.22)]">
              <EyeballEmblem className="w-20 h-16" />
            </div>
            <div className="flex flex-col items-center gap-1">
              <span className="font-display text-[11px] font-bold tracking-[0.32em] text-sky-300/90 uppercase">
                Eyeflight
              </span>
              <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-wide text-white">
                FLYING <span className="text-sky-400">EYEBALL</span>
              </h1>
              <p className="font-display text-xs font-semibold tracking-[0.28em] text-slate-400 uppercase">
                Cave Survivor
              </p>
            </div>
          </div>

          <div className="w-full max-w-xs flex flex-col gap-2">
            <div className="h-2.5 w-full rounded-full bg-slate-800/90 border border-white/10 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-sky-400 via-cyan-300 to-indigo-400 transition-all duration-300 ease-out"
                style={{ width: `${Math.max(8, hud.loadingProgress)}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-200 font-medium">{hud.loadingLabel}</span>
              <span className="font-mono-num text-sky-300 font-bold">{Math.round(hud.loadingProgress)}%</span>
            </div>
          </div>

          {loadingSlow && (
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-1 px-4 py-2 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-display text-xs font-extrabold tracking-wider cursor-pointer"
            >
              Reload Game
            </button>
          )}
        </div>
      )}

      {/* WebGL fallback notice if unavailable */}
      {hud.webglError && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-[#070b14]/95">
          <div className="max-w-md rounded-2xl bg-[#0c1426] border border-white/15 p-6 text-center">
            <h2 className="font-display text-xl font-bold text-white mb-2">3D Graphics Unavailable</h2>
            <p className="text-sm text-slate-300 mb-4">{hud.webglError}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-display font-bold text-sm cursor-pointer"
            >
              Reload Game
            </button>
          </div>
        </div>
      )}

      {/* Main Menu */}
      {hud.phase === 'menu' && modal === 'none' && !hud.webglError && (
        <MainMenu
          bestScore={hud.bestScore}
          bestDistance={hud.bestDistance}
          totalCrystals={hud.totalCrystals}
          walletBalance={walletBalance}
          activeMapName={activeMapConfig.name}
          activeMapAccent={activeMapConfig.accentHex}
          unlockedCount={unlockedMaps.length}
          totalMapsCount={MAP_ORDER.length}
          unclaimedDailyCount={unclaimedDailyCount}
          muted={settings.muted}
          isFullscreen={hud.isFullscreen}
          fullscreenSupported={hud.fullscreenSupported}
          storageMode={storageMode}
          saveStatus={saveStatus}
          onPlay={handlePlay}
          onOpenMaps={handleOpenMaps}
          onOpenSkins={() => setModal('skins')}
          onOpenDaily={() => setModal('daily')}
          onOpenHowTo={() => setModal('howto')}
          onOpenSettings={() => setModal('settings')}
          onOpenCredits={() => setModal('credits')}
          onToggleMute={handleToggleMute}
          onToggleFullscreen={handleToggleFullscreen}
        />
      )}

      {/* 10-Map Selection & Unlock Screen (code-split) */}
      <Suspense fallback={null}>
        {hud.phase === 'maps' && modal === 'none' && !hud.webglError && (
          <MapSelectionUI
            walletBalance={walletBalance}
            unlockedMaps={unlockedMaps}
            selectedMap={selectedMap}
            onSelectMap={handleSelectMap}
            onPreviewMap={handlePreviewMap}
            onRestoreSelectedMap={handleRestoreSelectedMap}
            onUnlockMap={handleUnlockMap}
            onPlaySelected={handlePlay}
            onBack={handleCloseMaps}
          />
        )}
      </Suspense>

      {/* Active Gameplay HUD */}
      {hud.phase === 'playing' && (
        <GameHUD
          hud={hud}
          muted={settings.muted}
          onPause={handlePause}
          onToggleMute={handleToggleMute}
          onToggleFullscreen={handleToggleFullscreen}
          onTouchButton={handleTouchButton}
        />
      )}

      {/* Lazy-loaded Pause, Game Over, and Secondary Modals */}
      <Suspense fallback={null}>
        {hud.phase === 'paused' && modal === 'none' && (
          <PauseModal
            onResume={handleResume}
            onRestart={handlePlay}
            onOpenSettings={() => setModal('settings')}
            onMainMenu={handleMainMenu}
          />
        )}

        {hud.phase === 'gameover' && modal === 'none' && (
          <GameOverModal
            hud={{ ...hud, walletBalance }}
            onRestart={handlePlay}
            onOpenMaps={handleOpenMaps}
            onMainMenu={handleMainMenu}
          />
        )}

        {modal === 'skins' && (
          <SkinsModal
            diamondBalance={diamondBalance}
            unlockedSkins={unlockedSkins}
            selectedSkin={selectedSkin}
            onSelectSkin={handleSelectSkin}
            onBuySkin={handleBuySkin}
            onClose={() => setModal('none')}
          />
        )}
        {modal === 'daily' && (
          <DailyChallengeModal
            record={dailyChallenge}
            defs={dailyDefs}
            onClaim={handleClaimDaily}
            onClose={() => setModal('none')}
          />
        )}
        {modal === 'howto' && <HowToPlayModal onClose={() => setModal('none')} />}
        {modal === 'settings' && (
          <SettingsModal
            settings={settings}
            trackName={engineRef.current?.sound.getTrackName(selectedMap) ?? 'Crystal Resonance'}
            onUpdate={handleUpdateSettings}
            onPreviewAudio={handlePreviewAudio}
            onClose={() => setModal('none')}
          />
        )}
        {modal === 'credits' && <CreditsModal onClose={() => setModal('none')} />}
      </Suspense>
      {import.meta.env.DEV && DevPerfComponent && <DevPerfComponent engineRef={engineRef} />}
    </div>
  );
}

