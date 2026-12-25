import { Award, Home, Map, Music, Play, RotateCcw, Settings, Sparkles, Volume2, VolumeX, X } from 'lucide-react';
import type { GameSettings, HudSnapshot } from '../game/types';
import { CoinIcon, CrystalIcon, DiamondIcon } from './GameIcons';

interface ModalShellProps {
  title: string;
  onClose?: () => void;
  children: React.ReactNode;
}

function ModalShell({ title, onClose, children }: ModalShellProps) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#040812]/74">
      <div className="animate-modal-in w-full max-w-md rounded-2xl bg-[#0c1426] border border-white/15 shadow-[0_24px_64px_rgba(0,0,0,0.72)] p-6 text-slate-100">
        <div className="flex items-center justify-between gap-4 mb-5">
          <h2 className="font-display text-2xl font-extrabold tracking-wide text-white">{title}</h2>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="flex items-center justify-center w-9 h-9 rounded-lg bg-white/5 hover:bg-white/12 text-slate-300 hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>
        {children}
      </div>
    </div>
  );
}

export function PauseModal({
  onResume,
  onRestart,
  onOpenSettings,
  onMainMenu,
}: {
  onResume: () => void;
  onRestart: () => void;
  onOpenSettings: () => void;
  onMainMenu: () => void;
}) {
  return (
    <ModalShell title="Paused">
      <div className="flex flex-col gap-3">
        <button
          type="button"
          onClick={onResume}
          className="flex items-center justify-center gap-2.5 h-12 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-display font-extrabold tracking-wider transition-colors cursor-pointer"
        >
          <Play className="w-4 h-4 fill-slate-950" />
          <span>Resume</span>
        </button>
        <button
          type="button"
          onClick={onRestart}
          className="flex items-center justify-center gap-2.5 h-11 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/10 text-white font-semibold text-sm transition-colors cursor-pointer"
        >
          <RotateCcw className="w-4 h-4" />
          <span>Restart</span>
        </button>
        <button
          type="button"
          onClick={onOpenSettings}
          className="flex items-center justify-center gap-2.5 h-11 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/10 text-white font-semibold text-sm transition-colors cursor-pointer"
        >
          <Settings className="w-4 h-4" />
          <span>Settings</span>
        </button>
        <button
          type="button"
          onClick={onMainMenu}
          className="flex items-center justify-center gap-2.5 h-11 rounded-xl bg-transparent hover:bg-white/6 border border-white/12 text-slate-300 hover:text-white font-semibold text-sm transition-colors cursor-pointer"
        >
          <Home className="w-4 h-4" />
          <span>Main Menu</span>
        </button>
      </div>
    </ModalShell>
  );
}

export function GameOverModal({
  hud,
  onRestart,
  onOpenMaps,
  onMainMenu,
}: {
  hud: HudSnapshot;
  onRestart: () => void;
  onOpenMaps: () => void;
  onMainMenu: () => void;
}) {
  const showRecord = hud.isNewBest || hud.isNewBestDistance;

  return (
    <ModalShell title="Game Over">
      <div className="flex flex-col gap-4">
        {showRecord && (
          <div className="flex items-center justify-center gap-2 py-2 px-3 rounded-xl bg-amber-400/15 border border-amber-400/40 text-amber-300 font-display text-sm font-bold tracking-wider uppercase">
            <Award className="w-4 h-4" />
            <span>{hud.isNewBestDistance ? 'New Distance Record' : 'New Best Score'}</span>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-xl bg-[#070d1a] border border-white/8 p-3">
            <div className="text-[11px] text-slate-400">Final Score</div>
            <div className="font-mono-num text-2xl font-bold text-white mt-0.5">{hud.score.toLocaleString()}</div>
          </div>
          <div className="rounded-xl bg-[#070d1a] border border-white/8 p-3">
            <div className="text-[11px] text-slate-400">Distance Travelled</div>
            <div className="font-mono-num text-2xl font-bold text-sky-300 mt-0.5">{hud.distance.toLocaleString()}m</div>
          </div>
        </div>

        {/* Coin & Diamond earnings summary */}
        <div className="rounded-xl bg-[#070d1a] border border-amber-400/25 p-3.5 flex flex-col gap-2 text-xs sm:text-sm">
          <div className="flex items-center justify-between">
            <span className="text-slate-400">Coins Earned</span>
            <span className="flex items-center gap-1.5 font-mono-num font-bold text-amber-300">
              <CoinIcon className="w-4 h-4" />+{(hud.coinsRun + hud.bonusCoinsRun).toLocaleString()}
              {hud.bonusCoinsRun > 0 && (
                <span className="text-[11px] font-semibold text-emerald-300">
                  (incl. +{hud.bonusCoinsRun} bonus)
                </span>
              )}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-400">Diamonds Earned</span>
            <span className="flex items-center gap-1.5 font-mono-num font-bold text-cyan-300">
              <DiamondIcon className="w-4 h-4" />+{(hud.diamondsRun + hud.bonusDiamondsRun).toLocaleString()}
              {hud.bonusDiamondsRun > 0 && (
                <span className="text-[11px] font-semibold text-emerald-300">
                  (incl. +{hud.bonusDiamondsRun} bonus)
                </span>
              )}
            </span>
          </div>
          <div className="flex items-center justify-between pt-2 border-t border-white/10">
            <span className="font-medium text-slate-200">Wallet Balances</span>
            <span className="flex items-center gap-3 font-mono-num text-sm sm:text-base font-extrabold">
              <span className="inline-flex items-center gap-1 text-amber-300">
                <CoinIcon className="w-4 h-4" />
                {hud.walletBalance.toLocaleString()}
              </span>
              <span className="inline-flex items-center gap-1 text-cyan-300">
                <DiamondIcon className="w-4 h-4" />
                {hud.diamondBalance.toLocaleString()}
              </span>
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-slate-300">
          <span className="font-semibold" style={{ color: hud.biomeAccent }}>
            {hud.biomeName}
          </span>
          <span className="text-slate-600" aria-hidden="true">·</span>
          <span>Lv.{hud.difficultyLevel} {hud.difficulty}</span>
          <span className="text-slate-600" aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1">
            <CrystalIcon color={hud.biomeAccent} className="w-3.5 h-3.5" />
            <span className="font-mono-num text-white">{hud.crystals}</span>
          </span>
          <span className="text-slate-600" aria-hidden="true">·</span>
          <span>Best {hud.bestDistance.toLocaleString()}m</span>
        </div>

        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={onRestart}
            className="flex items-center justify-center gap-2.5 h-12 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-display text-base font-extrabold tracking-wider transition-colors cursor-pointer"
          >
            <RotateCcw className="w-5 h-5" />
            <span>PLAY AGAIN</span>
          </button>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onOpenMaps}
              className="flex items-center justify-center gap-2 h-11 rounded-xl bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/40 text-amber-200 font-semibold text-xs sm:text-sm transition-colors cursor-pointer whitespace-nowrap"
            >
              <Map className="w-4 h-4" />
              <span>MAP SELECTION</span>
            </button>
            <button
              type="button"
              onClick={onMainMenu}
              className="flex items-center justify-center gap-2 h-11 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/10 text-slate-100 font-semibold text-xs sm:text-sm transition-colors cursor-pointer whitespace-nowrap"
            >
              <Home className="w-4 h-4" />
              <span>MAIN MENU</span>
            </button>
          </div>
        </div>
      </div>
    </ModalShell>
  );
}

export function HowToPlayModal({ onClose }: { onClose: () => void }) {
  return (
    <ModalShell title="How to Play" onClose={onClose}>
      <div className="flex flex-col gap-4 text-sm text-slate-300 leading-relaxed">
        <div className="rounded-xl bg-[#070d1a] border border-white/8 p-4 flex flex-col gap-2">
          <div className="font-display font-bold text-white text-base">Flight Controls</div>
          <p>
            <strong className="text-sky-300">Desktop:</strong> Move your mouse up/down to fly, or hold{' '}
            <strong className="text-white">W / A / S / D</strong> or <strong className="text-white">Arrow Keys</strong>. Press{' '}
            <strong className="text-white">Esc</strong> to pause.
          </p>
          <p>
            <strong className="text-sky-300">Mobile:</strong> Touch and drag smoothly in any direction to guide the Flying Eyeball.
          </p>
        </div>

        <div className="rounded-xl bg-[#070d1a] border border-white/8 p-4 flex flex-col gap-2">
          <div className="font-display font-bold text-white text-base">Coins, Diamonds &amp; Rewards</div>
          <p className="text-xs text-slate-300">
            Collect golden <strong className="text-amber-300">Coins (+1 / +10)</strong> to unlock 9 additional cave maps.
            Collect rare blue <strong className="text-cyan-300">Diamonds (+5)</strong> and hit milestones to buy Eye Styles.
          </p>
          <div className="grid grid-cols-2 gap-1.5 pt-1 text-xs font-mono-num text-emerald-300">
            <span>500m → +25c · +10d</span>
            <span>1,000m → +50c · +25d</span>
            <span>2,000m → +100c · +50d</span>
            <span>5,000m → +250c · +125d</span>
          </div>
          <p className="text-xs text-slate-400 pt-1">
            Collect glowing crystals (+35 score). Progress saves automatically with zero login required.
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="h-11 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-display font-extrabold tracking-wider transition-colors cursor-pointer"
        >
          Got It
        </button>
      </div>
    </ModalShell>
  );
}

export function SettingsModal({
  settings,
  trackName,
  onUpdate,
  onPreviewAudio,
  onClose,
}: {
  settings: GameSettings;
  trackName: string;
  onUpdate: (partial: Partial<GameSettings>) => void;
  onPreviewAudio?: (channel: 'music' | 'sfx') => void;
  onClose: () => void;
}) {
  return (
    <ModalShell title="Audio & Settings" onClose={onClose}>
      <div className="flex flex-col gap-4">
        {/* Global Mute & Now Playing */}
        <div className="flex items-center justify-between gap-3 rounded-xl bg-[#070d1a] border border-white/8 px-3.5 py-2.5">
          <div className="flex flex-col min-w-0">
            <span className="text-[11px] font-medium text-slate-400">Ambient Soundtrack</span>
            <span className="text-xs sm:text-sm font-semibold text-sky-300 truncate">{trackName}</span>
          </div>
          <button
            type="button"
            onClick={() => onUpdate({ muted: !settings.muted })}
            className={`shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              settings.muted
                ? 'bg-rose-500/20 border border-rose-400/40 text-rose-200'
                : 'bg-sky-400/20 border border-sky-400/40 text-sky-200'
            }`}
          >
            {settings.muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            <span>{settings.muted ? 'Muted' : 'Mute'}</span>
          </button>
        </div>

        {/* Music channel: ON/OFF + Volume */}
        <div className="flex flex-col gap-2 rounded-xl bg-[#070d1a]/65 border border-white/8 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 text-sm font-semibold text-slate-100">
              <Music className="w-4 h-4 text-sky-300" />
              Background Music
            </span>
            <button
              type="button"
              onClick={() => {
                const next = !settings.musicEnabled;
                onUpdate({ musicEnabled: next });
                if (next) onPreviewAudio?.('music');
              }}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold tracking-wide transition-colors cursor-pointer ${
                settings.musicEnabled
                  ? 'bg-emerald-500/20 border border-emerald-400/40 text-emerald-200'
                  : 'bg-slate-800 border border-white/10 text-slate-400'
              }`}
            >
              {settings.musicEnabled ? 'ON' : 'OFF'}
            </button>
          </div>
          <div className="flex items-center gap-3">
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              disabled={!settings.musicEnabled}
              value={settings.musicVolume}
              onChange={(e) => onUpdate({ musicVolume: parseFloat(e.target.value) })}
              onMouseUp={() => onPreviewAudio?.('music')}
              onTouchEnd={() => onPreviewAudio?.('music')}
              className="game-slider disabled:opacity-40"
            />
            <span className="font-mono-num text-xs text-slate-200 w-9 text-right">
              {Math.round(settings.musicVolume * 100)}%
            </span>
          </div>
        </div>

        {/* Sound Effects channel: ON/OFF + Volume */}
        <div className="flex flex-col gap-2 rounded-xl bg-[#070d1a]/65 border border-white/8 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 text-sm font-semibold text-slate-100">
              <Sparkles className="w-4 h-4 text-amber-300" />
              Sound Effects & Wind
            </span>
            <button
              type="button"
              onClick={() => {
                const next = !settings.sfxEnabled;
                onUpdate({ sfxEnabled: next });
                if (next) onPreviewAudio?.('sfx');
              }}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold tracking-wide transition-colors cursor-pointer ${
                settings.sfxEnabled
                  ? 'bg-emerald-500/20 border border-emerald-400/40 text-emerald-200'
                  : 'bg-slate-800 border border-white/10 text-slate-400'
              }`}
            >
              {settings.sfxEnabled ? 'ON' : 'OFF'}
            </button>
          </div>
          <div className="flex items-center gap-3">
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              disabled={!settings.sfxEnabled}
              value={settings.sfxVolume}
              onChange={(e) => onUpdate({ sfxVolume: parseFloat(e.target.value) })}
              onMouseUp={() => onPreviewAudio?.('sfx')}
              onTouchEnd={() => onPreviewAudio?.('sfx')}
              className="game-slider disabled:opacity-40"
            />
            <span className="font-mono-num text-xs text-slate-200 w-9 text-right">
              {Math.round(settings.sfxVolume * 100)}%
            </span>
          </div>
        </div>

        {/* Mouse & Touch Sensitivity */}
        <div className="flex flex-col gap-1.5 px-1">
          <div className="flex items-center justify-between text-xs sm:text-sm">
            <span className="text-slate-300">Mouse & Touch Sensitivity</span>
            <span className="font-mono-num text-white">{settings.mouseSensitivity.toFixed(2)}×</span>
          </div>
          <input
            type="range"
            min={0.6}
            max={1.6}
            step={0.05}
            value={settings.mouseSensitivity}
            onChange={(e) => onUpdate({ mouseSensitivity: parseFloat(e.target.value) })}
            className="game-slider"
          />
        </div>

        {/* Screen Shake (OFF by default — subtle impact shake only when enabled) */}
        <div className="flex items-center justify-between gap-3 rounded-xl bg-[#070d1a]/65 border border-white/8 px-3.5 py-2.5">
          <div className="flex flex-col">
            <span className="text-sm font-semibold text-slate-100">Screen Shake</span>
            <span className="text-[11px] text-slate-400">
              {settings.screenShakeEnabled ? 'Gentle impact pulse on crash' : 'Off · Completely steady camera'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onUpdate({ screenShakeEnabled: !settings.screenShakeEnabled })}
            className={`px-3 py-1 rounded-lg text-[11px] font-bold tracking-wide transition-colors cursor-pointer ${
              settings.screenShakeEnabled
                ? 'bg-emerald-500/20 border border-emerald-400/40 text-emerald-200'
                : 'bg-slate-800 border border-white/10 text-slate-300'
            }`}
          >
            {settings.screenShakeEnabled ? 'ON' : 'OFF'}
          </button>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="h-11 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-display font-extrabold tracking-wider transition-colors cursor-pointer"
        >
          Done
        </button>
      </div>
    </ModalShell>
  );
}

export function CreditsModal({ onClose }: { onClose: () => void }) {
  return (
    <ModalShell title="Credits" onClose={onClose}>
      <div className="flex flex-col gap-4 text-sm text-slate-300 leading-relaxed">
        <div className="rounded-xl bg-[#070d1a] border border-white/8 p-4 flex flex-col gap-2">
          <div className="font-display font-bold text-white text-base">Flying Eyeball – Cave Survivor</div>
          <p>Original 3D endless cave survival game powered by Three.js, React, TypeScript, and procedural Web Audio.</p>
        </div>

        <div className="flex flex-col gap-2 text-xs text-slate-400 px-1">
          <div className="flex justify-between gap-2">
            <span>3D Engine &amp; Shaders</span>
            <span className="text-slate-200 text-right">Three.js WebGL PBR (MIT)</span>
          </div>
          <div className="flex justify-between gap-2">
            <span>Flying Eyeball &amp; Caves</span>
            <span className="text-slate-200 text-right">100% Original Procedural 3D</span>
          </div>
          <div className="flex justify-between gap-2">
            <span>Music &amp; Sound Effects</span>
            <span className="text-slate-200 text-right">Original Procedural Web Audio</span>
          </div>
          <div className="flex justify-between gap-2">
            <span>Map Card Artwork</span>
            <span className="text-slate-200 text-right">Custom Game Artwork Sheet</span>
          </div>
          <div className="flex justify-between gap-2">
            <span>Typography</span>
            <span className="text-slate-200 text-right">Oxanium, Plus Jakarta Sans &amp; JetBrains Mono (SIL OFL)</span>
          </div>
          <div className="flex justify-between gap-2">
            <span>Platform Save SDK</span>
            <span className="text-slate-200 text-right">Official CrazyGames HTML5 SDK v3</span>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="h-11 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-display font-extrabold tracking-wider transition-colors cursor-pointer"
        >
          Close
        </button>
      </div>
    </ModalShell>
  );
}
