import { Check, Lock, X } from 'lucide-react';
import { getAllEyeSkins } from '../game/eyeSkins';
import type { EyeSkinId } from '../game/types';
import { DiamondIcon } from './GameIcons';

interface SkinsModalProps {
  diamondBalance: number;
  unlockedSkins: EyeSkinId[];
  selectedSkin: EyeSkinId;
  onSelectSkin: (id: EyeSkinId) => void;
  onBuySkin: (id: EyeSkinId) => { ok: boolean; reason?: string };
  onClose: () => void;
}

export function SkinsModal({
  diamondBalance,
  unlockedSkins,
  selectedSkin,
  onSelectSkin,
  onBuySkin,
  onClose,
}: SkinsModalProps) {
  const skins = getAllEyeSkins();

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#040812]/78">
      <div className="animate-modal-in w-full max-w-2xl rounded-2xl bg-[#0c1426] border border-white/15 shadow-[0_24px_64px_rgba(0,0,0,0.75)] p-6 text-slate-100 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between gap-4 mb-5">
          <div>
            <h2 className="font-display text-2xl font-extrabold tracking-wide text-white">Eye Styles</h2>
            <p className="text-xs text-slate-400">Customize your Flying Eyeball with earned diamonds</p>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#071324] border border-cyan-400/45 text-cyan-300 shadow-[0_0_16px_rgba(34,211,238,0.2)] font-mono-num text-sm font-bold">
              <DiamondIcon className="w-4 h-4 drop-shadow-[0_0_6px_rgba(56,189,248,0.75)]" />
              {diamondBalance.toLocaleString()}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="flex items-center justify-center w-9 h-9 rounded-lg bg-white/5 hover:bg-white/12 text-slate-300 hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5">
          {skins.map((skin) => {
            const isUnlocked = skin.price === 0 || unlockedSkins.includes(skin.id);
            const isSelected = isUnlocked && selectedSkin === skin.id;
            const canAfford = diamondBalance >= skin.price;

            return (
              <div
                key={skin.id}
                className={`flex flex-col justify-between gap-3 rounded-xl p-4 bg-[#070d1a] border transition-colors ${
                  isSelected
                    ? 'border-sky-400 shadow-[0_0_0_1px_rgba(56,189,248,0.4)]'
                    : 'border-white/10'
                }`}
              >
                <div className="flex flex-col items-center text-center gap-2">
                  {/* Live eye iris swatch preview */}
                  <div className="relative w-16 h-16 rounded-full bg-white flex items-center justify-center shadow-lg border-2 border-white/60">
                    <div
                      className="w-11 h-11 rounded-full flex items-center justify-center"
                      style={{ background: skin.previewGradient }}
                    >
                      <div className="w-4 h-4 rounded-full bg-[#060912] relative">
                        <div className="w-1.5 h-1.5 rounded-full bg-white absolute top-0.5 right-0.5" />
                      </div>
                    </div>
                  </div>
                  <div>
                    <div className="font-display text-sm font-extrabold text-white">{skin.name}</div>
                    <div className="text-[11px] text-slate-400 leading-snug mt-0.5">{skin.tagline}</div>
                  </div>
                </div>

                {isUnlocked ? (
                  <button
                    type="button"
                    onClick={() => onSelectSkin(skin.id)}
                    className={`flex items-center justify-center gap-1.5 h-9 rounded-lg font-display text-xs font-extrabold tracking-wider transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-sky-400/20 border border-sky-400/50 text-sky-200'
                        : 'bg-slate-800 hover:bg-slate-700 border border-white/10 text-white'
                    }`}
                  >
                    {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                    <span>{isSelected ? 'EQUIPPED' : 'EQUIP'}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={!canAfford}
                    onClick={() => onBuySkin(skin.id)}
                    className={`flex items-center justify-center gap-1.5 h-9 rounded-lg font-display text-xs font-extrabold tracking-wider transition-colors ${
                      canAfford
                        ? 'bg-cyan-400 hover:bg-cyan-300 text-slate-950 shadow-[0_0_16px_rgba(34,211,238,0.32)] cursor-pointer'
                        : 'bg-slate-800/80 border border-white/10 text-slate-400 cursor-not-allowed'
                    }`}
                  >
                    <Lock className="w-3 h-3" />
                    <DiamondIcon className="w-3.5 h-3.5 drop-shadow-[0_0_4px_rgba(56,189,248,0.65)]" />
                    <span>{skin.price.toLocaleString()}</span>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
