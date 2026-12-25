import { AlertCircle, Cloud, Eye, HardDrive, HelpCircle, Map, Maximize2, Minimize2, Play, Settings, Trophy, Volume2, VolumeX } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { SaveStatus, SaveStorageMode } from '../game/types';
import { CoinIcon, TitleLockup } from './GameIcons';

interface MainMenuProps {
  bestScore: number;
  bestDistance: number;
  totalCrystals: number;
  walletBalance: number;
  activeMapName: string;
  activeMapAccent: string;
  unlockedCount: number;
  totalMapsCount: number;
  unclaimedDailyCount: number;
  muted: boolean;
  isFullscreen: boolean;
  fullscreenSupported: boolean;
  storageMode: SaveStorageMode;
  saveStatus: SaveStatus;
  onPlay: () => void;
  onOpenMaps: () => void;
  onOpenSkins: () => void;
  onOpenDaily: () => void;
  onOpenHowTo: () => void;
  onOpenSettings: () => void;
  onOpenCredits: () => void;
  onToggleMute: () => void;
  onToggleFullscreen: () => void;
}

interface MenuViewportLayout {
  isPortraitPhone: boolean;
  isShortLandscape: boolean;
  isCompactPhone: boolean;
}

function getMenuViewportLayout(): MenuViewportLayout {
  if (typeof window === 'undefined') {
    return { isPortraitPhone: false, isShortLandscape: false, isCompactPhone: false };
  }
  const w = window.innerWidth;
  const h = window.innerHeight;
  const aspect = w / Math.max(1, h);
  return {
    isPortraitPhone: w < 640 && aspect < 0.9,
    isShortLandscape: w > h && h < 480,
    isCompactPhone: w < 640 && h < 700,
  };
}

export function MainMenu({
  bestScore,
  bestDistance,
  totalCrystals,
  walletBalance,
  activeMapName,
  activeMapAccent,
  unlockedCount,
  totalMapsCount,
  unclaimedDailyCount,
  muted,
  isFullscreen,
  fullscreenSupported,
  storageMode,
  saveStatus,
  onPlay,
  onOpenMaps,
  onOpenSkins,
  onOpenDaily,
  onOpenHowTo,
  onOpenSettings,
  onOpenCredits,
  onToggleMute,
  onToggleFullscreen,
}: MainMenuProps) {
  const [layout, setLayout] = useState<MenuViewportLayout>(() => getMenuViewportLayout());

  useEffect(() => {
    const sync = () => setLayout(getMenuViewportLayout());
    sync();
    window.addEventListener('resize', sync, { passive: true });
    window.addEventListener('orientationchange', sync, { passive: true });
    return () => {
      window.removeEventListener('resize', sync);
      window.removeEventListener('orientationchange', sync);
    };
  }, []);

  const btnHeightClass = layout.isShortLandscape
    ? 'h-9'
    : layout.isCompactPhone
      ? 'h-10'
      : 'h-11';
  const playHeightClass = layout.isShortLandscape
    ? 'h-11'
    : layout.isCompactPhone
      ? 'h-12'
      : 'h-14';

  return (
    <div
      className={`pointer-events-none fixed inset-0 z-20 flex flex-col justify-between overflow-x-hidden overflow-y-auto ${
        layout.isShortLandscape ? 'p-3 sm:p-4' : 'p-4 sm:p-10 lg:p-14'
      }`}
      style={{
        paddingTop: layout.isShortLandscape
          ? 'max(0.625rem, env(safe-area-inset-top))'
          : 'max(1rem, env(safe-area-inset-top))',
        paddingBottom: layout.isShortLandscape
          ? 'max(0.625rem, env(safe-area-inset-bottom))'
          : 'max(1rem, env(safe-area-inset-bottom))',
        paddingLeft: 'max(1rem, env(safe-area-inset-left))',
        paddingRight: 'max(1rem, env(safe-area-inset-right))',
      }}
    >
      {/* Orientation-aware contrast scrim that keeps the 3D Flying Eyeball completely clear */}
      <div
        className="pointer-events-none fixed inset-0 -z-10"
        style={{
          background: layout.isPortraitPhone
            ? 'linear-gradient(180deg, rgba(6,10,20,0.22) 0%, rgba(6,10,20,0.0) 28%, rgba(6,10,20,0.48) 54%, rgba(6,10,20,0.88) 82%)'
            : 'linear-gradient(90deg, rgba(6,10,20,0.80) 0%, rgba(6,10,20,0.44) 44%, rgba(6,10,20,0.0) 74%)',
        }}
      />

      {/* Top row: unboxed personal best summary, coin wallet & quick Credits link */}
      <div className="flex items-center justify-between gap-2 sm:gap-4 shrink-0">
        <div className="flex flex-wrap items-center gap-x-2.5 sm:gap-x-3 gap-y-1 text-xs sm:text-sm font-medium text-slate-300">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#0c1528]/90 border border-amber-400/35 text-amber-300">
            <CoinIcon className="w-4 h-4" />
            <strong className="font-mono-num font-bold leading-none">{walletBalance.toLocaleString()}</strong>
          </span>
          <span className="text-slate-600 hidden sm:inline" aria-hidden="true">·</span>
          <span>
            Best <strong className="font-mono-num text-white font-bold ml-1">{bestDistance.toLocaleString()}m</strong>
          </span>
          <span className="text-slate-600 hidden sm:inline" aria-hidden="true">·</span>
          <span className="hidden sm:inline">
            High Score <strong className="font-mono-num text-sky-300 font-bold ml-1">{bestScore.toLocaleString()}</strong>
          </span>
          <span className="text-slate-600 hidden md:inline" aria-hidden="true">·</span>
          <span className="hidden md:inline">
            Crystals <strong className="font-mono-num text-white font-bold ml-1">{totalCrystals.toLocaleString()}</strong>
          </span>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {storageMode !== 'loading' && (
            <span
              className={`inline-flex items-center gap-1.5 text-[11px] font-medium whitespace-nowrap ${
                saveStatus === 'error'
                  ? 'text-rose-300'
                  : storageMode === 'crazygames'
                  ? 'text-emerald-300/90'
                  : 'text-slate-400'
              }`}
              title={
                saveStatus === 'error'
                  ? 'Progress could not be saved'
                  : storageMode === 'crazygames'
                  ? 'Progress saves automatically to your CrazyGames account'
                  : 'Progress saves locally in this browser'
              }
            >
              {saveStatus === 'error' ? (
                <AlertCircle className="w-3.5 h-3.5" />
              ) : storageMode === 'crazygames' ? (
                <Cloud className="w-3.5 h-3.5" />
              ) : (
                <HardDrive className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">
                {saveStatus === 'error'
                  ? 'Save Error'
                  : saveStatus === 'saving'
                  ? 'Saving...'
                  : storageMode === 'crazygames'
                  ? 'Cloud Save'
                  : 'Local Save'}
              </span>
            </span>
          )}
          {fullscreenSupported && (
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onToggleFullscreen();
              }}
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
              className="pointer-events-auto inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#0c1528]/80 hover:bg-slate-800/90 border border-white/12 text-xs font-medium text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
            >
              {isFullscreen ? (
                <Minimize2 className="w-3.5 h-3.5 text-sky-300" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5 text-slate-300" />
              )}
              <span className="hidden sm:inline">{isFullscreen ? 'Exit' : 'Fullscreen'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenCredits}
            className="pointer-events-auto text-xs font-medium text-slate-300 hover:text-white underline-offset-4 hover:underline transition-colors cursor-pointer whitespace-nowrap"
          >
            Credits
          </button>
        </div>
      </div>

      {/* Title lockup & clean arcade action stack */}
      <div
        className={`pointer-events-auto flex flex-col items-start ${
          layout.isPortraitPhone
            ? `w-full max-w-sm mx-auto mt-auto pt-4 ${layout.isCompactPhone ? 'gap-2.5' : 'gap-4'}`
            : layout.isShortLandscape
              ? 'max-w-xs gap-2 my-auto'
              : 'max-w-md gap-6 my-auto'
        }`}
      >
        <TitleLockup compact={layout.isShortLandscape || layout.isCompactPhone} />

        <div
          className={`flex flex-col ${
            layout.isPortraitPhone
              ? `w-full ${layout.isCompactPhone ? 'gap-1.5' : 'gap-2'}`
              : layout.isShortLandscape
                ? 'w-[252px] gap-1.5'
                : 'w-full sm:w-[276px] gap-2.5'
          }`}
        >
          <button
            type="button"
            onClick={onPlay}
            className={`flex flex-col items-center justify-center w-full ${playHeightClass} px-8 rounded-xl bg-sky-400 hover:bg-sky-300 active:scale-[0.98] text-slate-950 font-display font-extrabold tracking-wider shadow-[0_10px_28px_rgba(56,189,248,0.38)] transition-all cursor-pointer`}
          >
            <span className="flex items-center gap-2.5 text-base sm:text-lg leading-none">
              <Play className="w-5 h-5 fill-slate-950" />
              <span>PLAY</span>
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenMaps}
            className={`flex items-center justify-between gap-2.5 w-full ${btnHeightClass} px-4 rounded-xl bg-[#0d172c] hover:bg-slate-800/95 border border-white/15 text-slate-100 font-medium text-sm transition-colors cursor-pointer whitespace-nowrap`}
          >
            <span className="flex items-center gap-2">
              <Map className="w-4 h-4" style={{ color: activeMapAccent }} />
              <span className="font-semibold">Maps</span>
            </span>
            <span className="flex items-center gap-2 text-xs">
              <span className="truncate max-w-[116px] font-medium" style={{ color: activeMapAccent }}>
                {activeMapName}
              </span>
              <span className="font-mono-num text-slate-400">
                {unlockedCount}/{totalMapsCount}
              </span>
            </span>
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onOpenSkins}
              className={`flex items-center justify-center gap-2 ${btnHeightClass} px-3 rounded-xl bg-slate-900/78 hover:bg-slate-800/92 border border-white/12 text-slate-100 font-medium text-sm transition-colors cursor-pointer whitespace-nowrap`}
            >
              <Eye className="w-4 h-4 text-sky-300" />
              <span>Eye Styles</span>
            </button>

            <button
              type="button"
              onClick={onOpenDaily}
              className={`relative flex items-center justify-center gap-2 ${btnHeightClass} px-3 rounded-xl bg-slate-900/78 hover:bg-slate-800/92 border border-white/12 text-slate-100 font-medium text-sm transition-colors cursor-pointer whitespace-nowrap`}
            >
              <Trophy className="w-4 h-4 text-amber-300" />
              <span>Daily</span>
              {unclaimedDailyCount > 0 && (
                <span className="ml-0.5 flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-amber-400 text-slate-950 font-mono-num text-[10px] font-extrabold leading-none">
                  {unclaimedDailyCount}
                </span>
              )}
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenHowTo}
            className={`flex items-center justify-center gap-2.5 w-full ${btnHeightClass} px-4 rounded-xl bg-slate-900/78 hover:bg-slate-800/92 border border-white/12 text-slate-100 font-medium text-sm transition-colors cursor-pointer whitespace-nowrap`}
          >
            <HelpCircle className="w-4 h-4 text-sky-300" />
            <span>How to Play</span>
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onOpenSettings}
              className={`flex items-center justify-center gap-2 ${btnHeightClass} px-3 rounded-xl bg-slate-900/78 hover:bg-slate-800/92 border border-white/12 text-slate-100 font-medium text-sm transition-colors cursor-pointer whitespace-nowrap`}
            >
              <Settings className="w-4 h-4 text-slate-300" />
              <span>Settings</span>
            </button>

            <button
              type="button"
              onClick={onToggleMute}
              className={`flex items-center justify-center gap-2 ${btnHeightClass} px-3 rounded-xl bg-slate-900/78 hover:bg-slate-800/92 border border-white/12 text-slate-100 font-medium text-sm transition-colors cursor-pointer whitespace-nowrap`}
            >
              {muted ? (
                <>
                  <VolumeX className="w-4 h-4 text-slate-400" />
                  <span>Sound Off</span>
                </>
              ) : (
                <>
                  <Volume2 className="w-4 h-4 text-sky-300" />
                  <span>Sound On</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Single flat control hint */}
      {!layout.isShortLandscape && (
        <div className="flex items-center justify-between gap-4 text-[10px] sm:text-xs text-slate-300/85 pt-2 shrink-0">
          <span>
            {layout.isPortraitPhone
              ? 'Hold UP/DOWN or Drag · Avoid Obstacles · Collect Coins & Diamonds'
              : 'Mouse / Drag · W A S D or ↑ ↓ ← → · Avoid Obstacles · Collect Coins & Diamonds'}
          </span>
        </div>
      )}
    </div>
  );
}
