import { CheckCircle2, Trophy, X } from 'lucide-react';
import { type DailyChallengeDef, getChallengeProgress } from '../game/dailyChallenges';
import type { DailyChallengeRecord } from '../game/types';
import { CoinIcon } from './GameIcons';

interface DailyChallengeModalProps {
  record: DailyChallengeRecord;
  defs: DailyChallengeDef[];
  onClaim: (challengeId: string) => void;
  onClose: () => void;
}

export function DailyChallengeModal({ record, defs, onClaim, onClose }: DailyChallengeModalProps) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#040812]/78">
      <div className="animate-modal-in w-full max-w-md rounded-2xl bg-[#0c1426] border border-white/15 shadow-[0_24px_64px_rgba(0,0,0,0.75)] p-6 text-slate-100">
        <div className="flex items-center justify-between gap-4 mb-5">
          <div className="flex items-center gap-2.5">
            <Trophy className="w-5 h-5 text-amber-300" />
            <div>
              <h2 className="font-display text-2xl font-extrabold tracking-wide text-white leading-tight">
                Daily Challenges
              </h2>
              <p className="text-[11px] text-slate-400">Resets daily · {record.dateKey}</p>
            </div>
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

        <div className="flex flex-col gap-3">
          {defs.map((def) => {
            const progress = getChallengeProgress(def, record);
            const pct = Math.min(100, Math.round((progress / def.target) * 100));
            const completed = progress >= def.target;
            const claimed = record.claimedIds.includes(def.id);

            return (
              <div
                key={def.id}
                className="flex flex-col gap-2.5 rounded-xl bg-[#070d1a] border border-white/10 p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="font-display text-sm font-extrabold text-white">{def.title}</div>
                    <div className="text-xs text-slate-400 mt-0.5">{def.description}</div>
                  </div>
                  <div className="flex items-center gap-1 font-mono-num text-xs font-bold text-amber-300 shrink-0">
                    <CoinIcon className="w-4 h-4" />+{def.rewardCoins}
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="h-2 flex-1 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${pct}%`,
                        background: claimed ? '#10b981' : completed ? '#fbbf24' : '#38bdf8',
                      }}
                    />
                  </div>
                  <span className="font-mono-num text-[11px] text-slate-300 whitespace-nowrap">
                    {progress.toLocaleString()}/{def.target.toLocaleString()}
                  </span>
                </div>

                {claimed ? (
                  <div className="flex items-center justify-center gap-1.5 h-8 rounded-lg bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 text-xs font-bold">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>CLAIMED</span>
                  </div>
                ) : completed ? (
                  <button
                    type="button"
                    onClick={() => onClaim(def.id)}
                    className="h-9 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-display text-xs font-extrabold tracking-wider transition-colors cursor-pointer"
                  >
                    CLAIM +{def.rewardCoins} COINS
                  </button>
                ) : null}
              </div>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-5 w-full h-11 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-display font-extrabold tracking-wider transition-colors cursor-pointer"
        >
          Done
        </button>
      </div>
    </div>
  );
}
