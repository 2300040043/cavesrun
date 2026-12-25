import * as THREE from 'three';
import type { EyeSkinId } from './types';

export interface EyeSkinConfig {
  id: EyeSkinId;
  name: string;
  price: number;
  tagline: string;
  irisCoreHex: string;
  irisMidHex: string;
  irisRimHex: string;
  emissiveHex: number;
  wingColorHex: number;
  wingEmissiveHex: number;
  lidColorHex: number;
  auraColorHex: number;
  previewGradient: string;
}

export const EYE_SKIN_ORDER: EyeSkinId[] = ['azure', 'emerald', 'amber', 'amethyst', 'crimson', 'solar'];

export const EYE_SKINS: Record<EyeSkinId, EyeSkinConfig> = {
  azure: {
    id: 'azure',
    name: 'Azure Classic',
    price: 0,
    tagline: 'Sapphire-violet glowing iris',
    irisCoreHex: '#bae6fd',
    irisMidHex: '#3b82f6',
    irisRimHex: '#312e81',
    emissiveHex: 0x4338ca,
    wingColorHex: 0x7c3aed,
    wingEmissiveHex: 0x4f46e5,
    lidColorHex: 0x5b3fa6,
    auraColorHex: 0x38bdf8,
    previewGradient: 'radial-gradient(circle, #060912 24%, #bae6fd 38%, #3b82f6 64%, #312e81 100%)',
  },
  emerald: {
    id: 'emerald',
    name: 'Emerald Viper',
    price: 0,
    tagline: 'Jade mystic eyes & moss wings',
    irisCoreHex: '#d9f99d',
    irisMidHex: '#10b981',
    irisRimHex: '#064e3b',
    emissiveHex: 0x059669,
    wingColorHex: 0x0d9488,
    wingEmissiveHex: 0x047857,
    lidColorHex: 0x115e59,
    auraColorHex: 0x34d399,
    previewGradient: 'radial-gradient(circle, #060912 24%, #d9f99d 38%, #10b981 64%, #064e3b 100%)',
  },
  amber: {
    id: 'amber',
    name: 'Amber Phoenix',
    price: 600,
    tagline: 'Warm honey flame & copper wings',
    irisCoreHex: '#fef08a',
    irisMidHex: '#f97316',
    irisRimHex: '#7c2d12',
    emissiveHex: 0xc2410c,
    wingColorHex: 0xd97706,
    wingEmissiveHex: 0x9a3412,
    lidColorHex: 0x7c2d12,
    auraColorHex: 0xfb923c,
    previewGradient: 'radial-gradient(circle, #060912 24%, #fef08a 38%, #f97316 64%, #7c2d12 100%)',
  },
  amethyst: {
    id: 'amethyst',
    name: 'Amethyst Void',
    price: 1000,
    tagline: 'Deep astral violet & cosmic sheen',
    irisCoreHex: '#f5d0fe',
    irisMidHex: '#a855f7',
    irisRimHex: '#3b0764',
    emissiveHex: 0x7e22ce,
    wingColorHex: 0x9333ea,
    wingEmissiveHex: 0x581c87,
    lidColorHex: 0x4c1d95,
    auraColorHex: 0xc084fc,
    previewGradient: 'radial-gradient(circle, #060912 24%, #f5d0fe 38%, #a855f7 64%, #3b0764 100%)',
  },
  crimson: {
    id: 'crimson',
    name: 'Crimson Eclipse',
    price: 1500,
    tagline: 'Ruby twilight gaze & obsidian wings',
    irisCoreHex: '#fecdd3',
    irisMidHex: '#e11d48',
    irisRimHex: '#4c0519',
    emissiveHex: 0x9f1239,
    wingColorHex: 0xbe123c,
    wingEmissiveHex: 0x881337,
    lidColorHex: 0x4c0519,
    auraColorHex: 0xfb7185,
    previewGradient: 'radial-gradient(circle, #060912 24%, #fecdd3 38%, #e11d48 64%, #4c0519 100%)',
  },
  solar: {
    id: 'solar',
    name: 'Golden Solar',
    price: 2500,
    tagline: 'Radiant temple gold & bright halo',
    irisCoreHex: '#fefce8',
    irisMidHex: '#eab308',
    irisRimHex: '#713f12',
    emissiveHex: 0xca8a04,
    wingColorHex: 0xf59e0b,
    wingEmissiveHex: 0xa16207,
    lidColorHex: 0x854d0e,
    auraColorHex: 0xfacc15,
    previewGradient: 'radial-gradient(circle, #060912 24%, #fefce8 38%, #eab308 64%, #713f12 100%)',
  },
};

export function isValidEyeSkinId(val: unknown): val is EyeSkinId {
  return typeof val === 'string' && EYE_SKIN_ORDER.includes(val as EyeSkinId);
}

export function getEyeSkinConfig(id: EyeSkinId): EyeSkinConfig {
  return EYE_SKINS[id] ?? EYE_SKINS.azure;
}

export function getAllEyeSkins(): EyeSkinConfig[] {
  return EYE_SKIN_ORDER.map((id) => EYE_SKINS[id]);
}

/** Synthesizes a rich radial starburst iris texture for any unlockable skin live. */
export function createIrisTextureForSkin(skinId: EyeSkinId): THREE.CanvasTexture {
  const cfg = getEyeSkinConfig(skinId);
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const half = size / 2;

  const grad = ctx.createRadialGradient(half, half, size * 0.14, half, half, half);
  grad.addColorStop(0.0, cfg.irisCoreHex);
  grad.addColorStop(0.32, cfg.irisMidHex);
  grad.addColorStop(0.76, cfg.irisRimHex);
  grad.addColorStop(0.95, '#070a14');
  grad.addColorStop(1.0, '#04060c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  ctx.save();
  ctx.translate(half, half);
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(0,0,0,0.24)';
    ctx.lineWidth = i % 3 === 0 ? 2.4 : 1.2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * size * 0.17, Math.sin(a) * size * 0.17);
    ctx.lineTo(Math.cos(a) * size * (0.4 + (i % 4) * 0.025), Math.sin(a) * size * (0.4 + (i % 4) * 0.025));
    ctx.stroke();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
