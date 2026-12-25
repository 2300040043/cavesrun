import { useEffect, useState } from 'react';
import type { GameEngine } from '../game/gameEngine';
import type { DevPerfSnapshot } from '../game/types';

interface DevPerfOverlayProps {
  engineRef: React.RefObject<GameEngine | null>;
}

const INITIAL_PERF: DevPerfSnapshot = {
  fps: 0,
  avgFps: 0,
  frameMs: 0,
  maxFrameMs: 0,
  movementMs: 0,
  collisionMs: 0,
  cameraMs: 0,
  renderMs: 0,
  activeObstacles: 0,
  activeParticles: 0,
  speedMultiplier: 0.8,
};

export function DevPerfOverlay({ engineRef }: DevPerfOverlayProps) {
  const [visible, setVisible] = useState<boolean>(() => {
    try {
      return new URLSearchParams(window.location.search).get('perf') === '1';
    } catch {
      return false;
    }
  });
  const [perf, setPerf] = useState<DevPerfSnapshot>(INITIAL_PERF);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && e.shiftKey && e.code === 'KeyP' && !e.repeat) {
        e.preventDefault();
        setVisible((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    if (!visible) {
      engine.setDevPerfCallback(null);
      return;
    }
    engine.setDevPerfCallback((snap) => setPerf(snap));
    return () => {
      engine.setDevPerfCallback(null);
    };
  }, [engineRef, visible]);

  if (!visible) return null;

  const fpsColor =
    perf.fps >= 55 ? 'text-emerald-400' : perf.fps >= 40 ? 'text-amber-300' : 'text-rose-400';

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed bottom-3 left-3 z-50 w-56 rounded-lg border border-sky-400/30 bg-[#050a14]/88 px-3 py-2 font-mono text-[11px] leading-snug text-slate-200 backdrop-blur-sm"
    >
      <div className="mb-1 flex items-center justify-between border-b border-white/10 pb-1 text-[10px] font-bold tracking-wider text-sky-300 uppercase">
        <span>Dev Perf Monitor</span>
        <span>{perf.speedMultiplier.toFixed(2)}x</span>
      </div>
      <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 tabular-nums">
        <span className="text-slate-400">FPS / Avg</span>
        <span className={`text-right font-bold ${fpsColor}`}>
          {perf.fps} / {perf.avgFps}
        </span>

        <span className="text-slate-400">Frame ms</span>
        <span className="text-right">{perf.frameMs.toFixed(2)} ms</span>

        <span className="text-slate-400">Max Frame</span>
        <span className="text-right text-amber-200">{perf.maxFrameMs.toFixed(2)} ms</span>

        <span className="text-slate-400">Movement</span>
        <span className="text-right">{perf.movementMs.toFixed(3)} ms</span>

        <span className="text-slate-400">Collision</span>
        <span className="text-right">{perf.collisionMs.toFixed(3)} ms</span>

        <span className="text-slate-400">Camera</span>
        <span className="text-right">{perf.cameraMs.toFixed(3)} ms</span>

        <span className="text-slate-400">Render</span>
        <span className="text-right">{perf.renderMs.toFixed(2)} ms</span>

        <span className="text-slate-400">Obstacles</span>
        <span className="text-right">{perf.activeObstacles}</span>

        <span className="text-slate-400">Particles</span>
        <span className="text-right">{perf.activeParticles}</span>
      </div>
      <div className="mt-1 border-t border-white/10 pt-1 text-[9px] text-slate-400">
        Alt+Shift+P toggle · dev only
      </div>
    </div>
  );
}
