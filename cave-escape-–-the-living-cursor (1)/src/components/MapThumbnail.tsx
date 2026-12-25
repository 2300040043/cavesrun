import { getMapConfig } from '../game/mapConfiguration';
import type { MapId } from '../game/types';

/**
 * Displays the artwork for each of the 10 maps from the compressed WebP sheet
 * `/assets/maps-sheet.webp` (1672 × 941, 5×2 card sheet, ~311 KB).
 * Uses SVG viewBox cropping so every single card displays cleanly on all aspect ratios
 * without baked-in border lines or overlaid text bleed.
 */
const SHEET_URL = `${import.meta.env.BASE_URL}assets/maps-sheet.webp`;
const SHEET_W = 1672;
const SHEET_H = 941;

const CROP_BOX: Record<MapId, { x: number; y: number; w: number; h: number }> = {
  // Top row (y = 20 .. 286 — cleanly frames artwork above card title/price badges)
  crystal: { x: 16, y: 20, w: 302, h: 266 },
  jungle: { x: 350, y: 20, w: 302, h: 266 },
  lava: { x: 684, y: 20, w: 302, h: 266 },
  frozen: { x: 1018, y: 20, w: 302, h: 266 },
  golden: { x: 1352, y: 20, w: 302, h: 266 },
  // Bottom row (y = 492 .. 758)
  shadow: { x: 16, y: 492, w: 302, h: 266 },
  ocean: { x: 350, y: 492, w: 302, h: 266 },
  alien: { x: 684, y: 492, w: 302, h: 266 },
  haunted: { x: 1018, y: 492, w: 302, h: 266 },
  galaxy: { x: 1352, y: 492, w: 302, h: 266 },
};

export function MapThumbnail({ mapId, locked }: { mapId: MapId; locked?: boolean }) {
  const box = CROP_BOX[mapId];
  const cfg = getMapConfig(mapId);

  return (
    <div
      className="relative w-full aspect-[4/3] overflow-hidden"
      style={{
        background: `linear-gradient(135deg, #060913 0%, ${cfg.accentHex}38 55%, #060913 100%)`,
      }}
    >
      <svg
        viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`}
        preserveAspectRatio="xMidYMid slice"
        className={`w-full h-full block transition-transform duration-300 group-hover:scale-105 ${
          locked ? 'brightness-[0.58] saturate-[0.72]' : ''
        }`}
        aria-hidden="true"
      >
        <image href={SHEET_URL} x="0" y="0" width={SHEET_W} height={SHEET_H} />
      </svg>
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-10"
        style={{ background: 'linear-gradient(180deg, rgba(12,20,38,0) 0%, rgba(12,20,38,0.88) 100%)' }}
      />
    </div>
  );
}
