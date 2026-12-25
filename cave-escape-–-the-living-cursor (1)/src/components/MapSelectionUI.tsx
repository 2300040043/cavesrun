import { ArrowLeft, Check, Eye, Lock, Play, X } from 'lucide-react';
import { useState } from 'react';
import { getAllMaps, getMapConfig } from '../game/mapConfiguration';
import type { MapId } from '../game/types';
import { CoinIcon } from './GameIcons';
import { MapThumbnail } from './MapThumbnail';

interface MapSelectionUIProps {
  walletBalance: number;
  unlockedMaps: MapId[];
  selectedMap: MapId;
  onSelectMap: (id: MapId) => void;
  onPreviewMap: (id: MapId) => void;
  onRestoreSelectedMap: () => void;
  onUnlockMap: (id: MapId) => { ok: boolean; reason?: string; required?: number };
  onPlaySelected: () => void;
  onBack: () => void;
}

export function MapSelectionUI({
  walletBalance,
  unlockedMaps,
  selectedMap,
  onSelectMap,
  onPreviewMap,
  onRestoreSelectedMap,
  onUnlockMap,
  onPlaySelected,
  onBack,
}: MapSelectionUIProps) {
  const allMaps = getAllMaps();
  const [confirmMapId, setConfirmMapId] = useState<MapId | null>(null);
  const [previewMapId, setPreviewMapId] = useState<MapId | null>(null);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);

  const confirmConfig = confirmMapId ? getMapConfig(confirmMapId) : null;
  const canAffordConfirm = confirmConfig ? walletBalance >= confirmConfig.unlockPrice : false;
  const previewConfig = previewMapId ? getMapConfig(previewMapId) : null;

  const handleCardAction = (id: MapId) => {
    const unlocked = unlockedMaps.includes(id) || getMapConfig(id).unlockPrice === 0;
    if (unlocked) {
      onSelectMap(id);
    } else {
      setFeedbackError(null);
      setConfirmMapId(id);
    }
  };

  const handleConfirmUnlock = () => {
    if (!confirmMapId) return;
    const res = onUnlockMap(confirmMapId);
    if (res.ok) {
      setConfirmMapId(null);
      setPreviewMapId(null);
      setFeedbackError(null);
    } else {
      const cfg = getMapConfig(confirmMapId);
      setFeedbackError(`Not enough coins! Need ${cfg.unlockPrice.toLocaleString()} coins.`);
    }
  };

  const activeCfg = getMapConfig(selectedMap);

  const handleStartPreview = (id: MapId) => {
    setPreviewMapId(id);
    onPreviewMap(id);
  };

  const handleExitPreview = () => {
    setPreviewMapId(null);
    onRestoreSelectedMap();
  };

  // Unobstructed live 3D preview overlay when inspecting a locked map
  if (previewConfig && !confirmConfig) {
    const isPrevUnlocked = previewConfig.unlockPrice === 0 || unlockedMaps.includes(previewConfig.id);
    return (
      <div className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between p-5 sm:p-8">
        <div className="flex items-start justify-between gap-3">
          <div className="pointer-events-auto flex items-center gap-3 rounded-2xl bg-[#070d1a]/88 border border-white/15 px-4 py-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-bold uppercase tracking-widest text-amber-300">
                  Live Preview · Map {previewConfig.numberLabel}
                </span>
              </div>
              <h2 className="font-display text-xl sm:text-2xl font-extrabold text-white leading-tight">
                {previewConfig.name}
              </h2>
              <p className="text-xs text-slate-300">{previewConfig.tagline}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleExitPreview}
            className="pointer-events-auto flex items-center gap-1.5 h-10 px-4 rounded-xl bg-[#070d1a]/90 hover:bg-slate-800 border border-white/15 text-slate-100 text-xs font-bold tracking-wider transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
            <span>EXIT PREVIEW</span>
          </button>
        </div>

        <div className="flex items-center justify-between gap-3">
          <div className="pointer-events-auto flex items-center gap-2 h-11 px-4 rounded-xl bg-[#070d1a]/90 border border-amber-400/35">
            <CoinIcon className="w-5 h-5" />
            <span className="font-mono-num text-base font-bold text-amber-300">
              {walletBalance.toLocaleString()}
            </span>
          </div>

          <div className="pointer-events-auto flex items-center gap-2.5">
            {!isPrevUnlocked && (
              <button
                type="button"
                onClick={() => {
                  setFeedbackError(null);
                  setConfirmMapId(previewConfig.id);
                }}
                className="flex items-center gap-2 h-11 px-5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display text-xs sm:text-sm font-extrabold tracking-wider transition-colors cursor-pointer"
              >
                <Lock className="w-4 h-4" />
                <span>UNLOCK ({previewConfig.unlockPrice.toLocaleString()})</span>
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-30 flex flex-col bg-[#060a14]/94 text-slate-100">
      {/* Header bar */}
      <div className="flex items-center justify-between gap-4 px-5 sm:px-8 py-4 border-b border-white/10 shrink-0">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="flex items-center justify-center w-10 h-10 rounded-xl bg-slate-900 hover:bg-slate-800 border border-white/12 text-slate-200 transition-colors cursor-pointer"
            aria-label="Back to menu"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-extrabold tracking-wide text-white leading-tight">
              Select Cave Map
            </h2>
            <p className="text-xs text-slate-400">
              {unlockedMaps.length} of {allMaps.length} unlocked · Playing{' '}
              <span className="font-semibold" style={{ color: activeCfg.accentHex }}>
                {activeCfg.name}
              </span>
            </p>
          </div>
        </div>

        {/* Live Wallet Balance */}
        <div className="flex items-center gap-2.5 h-11 px-4 rounded-xl bg-[#0c1528] border border-amber-400/35 shrink-0">
          <CoinIcon className="w-5 h-5" />
          <span className="font-mono-num text-base sm:text-lg font-bold text-amber-300 leading-none">
            {walletBalance.toLocaleString()}
          </span>
        </div>
      </div>

      {/* Scrollable responsive 10-card map grid */}
      <div className="flex-1 overflow-y-auto px-5 sm:px-8 py-6">
        <div className="max-w-6xl mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
          {allMaps.map((map) => {
            const isUnlocked = map.unlockPrice === 0 || unlockedMaps.includes(map.id);
            const isSelected = isUnlocked && selectedMap === map.id;

            return (
              <div
                key={map.id}
                className={`group flex flex-col rounded-2xl overflow-hidden bg-[#0c1426] border transition-all ${
                  isSelected
                    ? 'border-sky-400 shadow-[0_0_0_2px_rgba(56,189,248,0.32)]'
                    : isUnlocked
                      ? 'border-white/12 hover:border-white/30'
                      : 'border-white/8 hover:border-amber-400/40'
                }`}
              >
                {/* Thumbnail with lock / selected status */}
                <div className="relative">
                  <MapThumbnail mapId={map.id} locked={!isUnlocked} />

                  {!isUnlocked && (
                    <button
                      type="button"
                      onClick={() => handleStartPreview(map.id)}
                      className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-[#040812]/36 hover:bg-[#040812]/20 transition-colors cursor-pointer"
                      aria-label={`Preview ${map.name}`}
                    >
                      <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#070d1a]/90 border border-white/15 text-xs font-bold text-amber-300">
                        <Lock className="w-3.5 h-3.5" />
                        <span className="font-mono-num">{map.unlockPrice.toLocaleString()}</span>
                      </div>
                      <span className="flex items-center gap-1 px-2 py-0.5 rounded bg-[#070d1a]/82 text-[10px] font-semibold tracking-wider text-sky-300 opacity-0 group-hover:opacity-100 transition-opacity">
                        <Eye className="w-3 h-3" />
                        PREVIEW
                      </span>
                    </button>
                  )}

                  {isSelected && (
                    <div className="absolute top-2.5 right-2.5 flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-400 text-slate-950 font-display text-[11px] font-extrabold tracking-wider">
                      <Check className="w-3 h-3 stroke-[3]" />
                      <span>SELECTED</span>
                    </div>
                  )}
                </div>

                {/* Card details */}
                <div className="flex flex-col flex-1 justify-between gap-3 p-3.5">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-mono-num font-bold text-slate-400">
                        MAP {map.numberLabel}
                      </span>
                      <span
                        className="text-[11px] font-semibold"
                        style={{ color: isUnlocked ? map.accentHex : '#fcd34d' }}
                      >
                        {map.unlockPrice === 0 ? 'FREE' : isUnlocked ? 'Unlocked' : `${map.unlockPrice.toLocaleString()} coins`}
                      </span>
                    </div>
                    <h3 className="font-display text-base font-extrabold text-white mt-0.5 leading-snug">
                      {map.name}
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5 leading-snug">{map.tagline}</p>
                  </div>

                  {isUnlocked ? (
                    <button
                      type="button"
                      onClick={() => handleCardAction(map.id)}
                      className={`h-10 rounded-xl font-display text-xs font-extrabold tracking-wider transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-sky-400/20 border border-sky-400/50 text-sky-200'
                          : 'bg-slate-800 hover:bg-slate-700 border border-white/10 text-white'
                      }`}
                    >
                      {isSelected ? 'SELECTED' : 'SELECT'}
                    </button>
                  ) : (
                    <div className="grid grid-cols-[1fr_auto] gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleCardAction(map.id)}
                        className="flex items-center justify-center gap-1.5 h-10 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display text-xs font-extrabold tracking-wider transition-colors cursor-pointer"
                      >
                        <Lock className="w-3.5 h-3.5" />
                        <span>UNLOCK</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleStartPreview(map.id)}
                        title={`Preview ${map.name}`}
                        aria-label={`Preview ${map.name}`}
                        className="flex items-center justify-center w-10 h-10 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/12 text-sky-300 transition-colors cursor-pointer"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom quick launch strip */}
      <div className="flex items-center justify-between gap-4 px-5 sm:px-8 py-4 border-t border-white/10 bg-[#080e1d] shrink-0">
        <div className="text-xs sm:text-sm text-slate-300">
          Selected:{' '}
          <strong className="font-display font-bold" style={{ color: activeCfg.accentHex }}>
            {activeCfg.name}
          </strong>
        </div>

        <button
          type="button"
          onClick={onPlaySelected}
          className="flex items-center justify-center gap-2.5 h-12 px-7 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-display text-sm sm:text-base font-extrabold tracking-wider shadow-[0_8px_24px_rgba(56,189,248,0.3)] transition-colors cursor-pointer whitespace-nowrap"
        >
          <Play className="w-4 h-4 fill-slate-950" />
          <span>PLAY NOW</span>
        </button>
      </div>

      {/* Unlock Confirmation Dialog */}
      {confirmConfig && (
        <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#03060e]/80">
          <div className="animate-modal-in w-full max-w-sm rounded-2xl bg-[#0c1426] border border-white/15 p-6 shadow-2xl">
            <h3 className="font-display text-xl font-extrabold text-white mb-2">
              Unlock {confirmConfig.name}?
            </h3>
            <div className="rounded-xl overflow-hidden border border-white/10 mb-4">
              <MapThumbnail mapId={confirmConfig.id} />
            </div>

            <div className="flex flex-col gap-2 text-sm mb-4">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Unlock Price</span>
                <span className="flex items-center gap-1.5 font-mono-num font-bold text-amber-300">
                  <CoinIcon className="w-4 h-4" />
                  {confirmConfig.unlockPrice.toLocaleString()}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Your Wallet</span>
                <span className="font-mono-num font-bold text-white">{walletBalance.toLocaleString()}</span>
              </div>
              {canAffordConfirm && (
                <div className="flex items-center justify-between pt-2 border-t border-white/10">
                  <span className="text-slate-400">Balance After</span>
                  <span className="font-mono-num font-bold text-emerald-300">
                    {(walletBalance - confirmConfig.unlockPrice).toLocaleString()}
                  </span>
                </div>
              )}
            </div>

            {(!canAffordConfirm || feedbackError) && (
              <div className="rounded-xl bg-rose-500/15 border border-rose-400/35 px-3.5 py-2.5 text-xs font-medium text-rose-200 mb-4">
                {feedbackError ??
                  `Insufficient coins. Earn ${(
                    confirmConfig.unlockPrice - walletBalance
                  ).toLocaleString()} more coins to unlock ${confirmConfig.name}.`}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setConfirmMapId(null);
                  setFeedbackError(null);
                }}
                className="h-11 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/10 text-slate-100 font-semibold text-sm cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!canAffordConfirm}
                onClick={handleConfirmUnlock}
                className={`h-11 rounded-xl font-display text-sm font-extrabold tracking-wider transition-colors ${
                  canAffordConfirm
                    ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 cursor-pointer'
                    : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                }`}
              >
                UNLOCK
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
