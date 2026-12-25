import * as THREE from 'three';
import type { MapId } from './types';

export interface PBRMaterialMaps {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  aoMap: THREE.CanvasTexture;
  dispose: () => void;
}

export interface ProceduralTextureSet {
  // 8 distinct seamless PBR material families (created lazily per map & cached)
  readonly strataRock: PBRMaterialMaps;
  readonly mossRock: PBRMaterialMaps;
  readonly basaltRock: PBRMaterialMaps;
  readonly glacierIce: PBRMaterialMaps;
  readonly templeStone: PBRMaterialMaps;
  readonly goldMetal: PBRMaterialMaps;
  readonly xenoPlate: PBRMaterialMaps;
  readonly cosmicRock: PBRMaterialMaps;

  // Animated liquids & environmental overlays (created lazily per map & cached)
  readonly lavaFlowMap: THREE.CanvasTexture;
  readonly lavaEmissiveMap: THREE.CanvasTexture;
  readonly waterNormalMap: THREE.CanvasTexture;
  readonly waterfallMap: THREE.CanvasTexture;
  readonly cobwebMap: THREE.CanvasTexture;
  readonly fogCloudMap: THREE.CanvasTexture;
  readonly nebulaMap: THREE.CanvasTexture;
  readonly portalSwirlMap: THREE.CanvasTexture;
  readonly rayShaftMap: THREE.CanvasTexture;

  // Shared sprites & hero character textures (ready at boot)
  readonly glowSprite: THREE.CanvasTexture;
  readonly particleDot: THREE.CanvasTexture;
  readonly contactShadow: THREE.CanvasTexture;
  readonly eyeballIrisMap: THREE.CanvasTexture;
  readonly eyeballScleraMap: THREE.CanvasTexture;

  // Legacy aliases kept for compatibility
  readonly rockMap: THREE.CanvasTexture;
  readonly rockBump: THREE.CanvasTexture;
  readonly liquidLavaMap: THREE.CanvasTexture;

  ensureMapTextures: (mapId: MapId) => void;
  ensureTempleAndWaterfall: () => void;
  dispose: () => void;
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Deterministic periodic 2D integer hash (0..1) for seamless tiling noise. */
function hash2Periodic(ix: number, iy: number, period: number, seed: number): number {
  const px = ((ix % period) + period) % period;
  const py = ((iy % period) + period) % period;
  let h = (px * 374761393 + py * 668265263 + seed * 1442695041) | 0;
  h = ((h ^ (h >> 13)) * 1274126177) | 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

/** Seamless tileable bilinear value noise. */
function valueNoise2D(u: number, v: number, period: number, seed: number): number {
  const x = u * period;
  const y = v * period;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = smoothstep(x - ix);
  const fy = smoothstep(y - iy);

  const a = hash2Periodic(ix, iy, period, seed);
  const b = hash2Periodic(ix + 1, iy, period, seed);
  const c = hash2Periodic(ix, iy + 1, period, seed);
  const d = hash2Periodic(ix + 1, iy + 1, period, seed);

  const ab = a + (b - a) * fx;
  const cd = c + (d - c) * fx;
  return ab + (cd - ab) * fy;
}

/** Tileable multi-octave FBM noise (0..1). */
function fbm2D(u: number, v: number, basePeriod: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let period = basePeriod;
  for (let o = 0; o < octaves; o++) {
    sum += valueNoise2D(u, v, period, seed + o * 97) * amp;
    norm += amp;
    period *= 2;
    amp *= 0.5;
  }
  return sum / norm;
}

/** Tileable cellular / Worley distance (returns f1 and f2-f1 crack edge). */
function worley2D(u: number, v: number, cells: number, seed: number): { f1: number; edge: number } {
  const x = u * cells;
  const y = v * cells;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  let f1 = 99;
  let f2 = 99;

  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const cx = ix + dx;
      const cy = iy + dy;
      const jx = hash2Periodic(cx, cy, cells, seed) * 0.8 + 0.1;
      const jy = hash2Periodic(cx, cy, cells, seed + 31) * 0.8 + 0.1;
      const px = cx + jx - x;
      const py = cy + jy - y;
      const d = Math.sqrt(px * px + py * py);
      if (d < f1) {
        f2 = f1;
        f1 = d;
      } else if (d < f2) {
        f2 = d;
      }
    }
  }
  return { f1: Math.min(1, f1), edge: Math.min(1, f2 - f1) };
}

function configureTexture(
  tex: THREE.CanvasTexture,
  isColor: boolean,
  maxAniso: number,
  repeatX = 1,
  repeatY = 1,
  wrap: THREE.Wrapping = THREE.RepeatWrapping
): THREE.CanvasTexture {
  tex.wrapS = wrap;
  tex.wrapT = wrap;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = Math.min(8, Math.max(1, maxAniso));
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function clampByte(n: number): number {
  return n < 0 ? 0 : n > 255 ? 255 : n | 0;
}

/**
 * Generates a full seamless PBR map tuple (albedo, Sobel tangent-space normal,
 * linear roughness, linear crevice AO) from a heightfield generator callback.
 */
function buildPBRSet(
  size: number,
  normalStrength: number,
  maxAniso: number,
  repeatX: number,
  repeatY: number,
  sample: (u: number, v: number) => {
    h: number;
    r: number;
    g: number;
    b: number;
    rough: number;
    ao: number;
  }
): PBRMaterialMaps {
  const height = new Float32Array(size * size);
  const [albedoC, albedoCtx] = makeCanvas(size);
  const [normalC, normalCtx] = makeCanvas(size);
  const [roughC, roughCtx] = makeCanvas(size);
  const [aoC, aoCtx] = makeCanvas(size);

  const albedoImg = albedoCtx.createImageData(size, size);
  const roughImg = roughCtx.createImageData(size, size);
  const aoImg = aoCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;
      const p = idx * 4;
      const s = sample(u, v);
      height[idx] = s.h;

      albedoImg.data[p] = clampByte(s.r);
      albedoImg.data[p + 1] = clampByte(s.g);
      albedoImg.data[p + 2] = clampByte(s.b);
      albedoImg.data[p + 3] = 255;

      const rByte = clampByte(s.rough * 255);
      roughImg.data[p] = rByte;
      roughImg.data[p + 1] = rByte;
      roughImg.data[p + 2] = rByte;
      roughImg.data[p + 3] = 255;

      const aoByte = clampByte(s.ao * 255);
      aoImg.data[p] = aoByte;
      aoImg.data[p + 1] = aoByte;
      aoImg.data[p + 2] = aoByte;
      aoImg.data[p + 3] = 255;
    }
  }

  albedoCtx.putImageData(albedoImg, 0, 0);
  roughCtx.putImageData(roughImg, 0, 0);
  aoCtx.putImageData(aoImg, 0, 0);

  const normalImg = normalCtx.createImageData(size, size);
  const at = (ix: number, iy: number): number => {
    const wx = ((ix % size) + size) % size;
    const wy = ((iy % size) + size) % size;
    return height[wy * size + wx];
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = at(x - 1, y - 1);
      const t = at(x, y - 1);
      const tr = at(x + 1, y - 1);
      const l = at(x - 1, y);
      const r = at(x + 1, y);
      const bl = at(x - 1, y + 1);
      const b = at(x, y + 1);
      const br = at(x + 1, y + 1);

      const dx = (tr + 2 * r + br) - (tl + 2 * l + bl);
      const dy = (bl + 2 * b + br) - (tl + 2 * t + tr);
      const nx = -dx * normalStrength;
      const ny = dy * normalStrength;
      const nz = 1.0;
      const invLen = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);

      const p = (y * size + x) * 4;
      normalImg.data[p] = clampByte((nx * invLen * 0.5 + 0.5) * 255);
      normalImg.data[p + 1] = clampByte((ny * invLen * 0.5 + 0.5) * 255);
      normalImg.data[p + 2] = clampByte((nz * invLen * 0.5 + 0.5) * 255);
      normalImg.data[p + 3] = 255;
    }
  }
  normalCtx.putImageData(normalImg, 0, 0);

  const map = configureTexture(new THREE.CanvasTexture(albedoC), true, maxAniso, repeatX, repeatY);
  const normalMap = configureTexture(new THREE.CanvasTexture(normalC), false, maxAniso, repeatX, repeatY);
  const roughnessMap = configureTexture(new THREE.CanvasTexture(roughC), false, maxAniso, repeatX, repeatY);
  const aoMap = configureTexture(new THREE.CanvasTexture(aoC), false, maxAniso, repeatX, repeatY);

  return {
    map,
    normalMap,
    roughnessMap,
    aoMap,
    dispose: () => {
      map.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
      aoMap.dispose();
    },
  };
}

function createStrataRockPBR(maxAniso: number, size: number): PBRMaterialMaps {
  return buildPBRSet(size, 3.8, maxAniso, 2, 1.5, (u, v) => {
    const warp = fbm2D(u, v, 4, 3, 101) * 0.14;
    const strata = Math.sin((v + warp) * Math.PI * 10) * 0.5 + 0.5;
    const base = fbm2D(u, v, 6, 4, 211);
    const fine = fbm2D(u, v, 18, 2, 307);
    const crack = worley2D(u, v, 7, 419);
    const crackMask = crack.edge < 0.08 ? crack.edge / 0.08 : 1;
    const h = Math.max(0, Math.min(1, (base * 0.55 + strata * 0.28 + fine * 0.17) * (0.5 + crackMask * 0.5)));

    const shade = 148 + h * 92;
    const moisture = Math.max(0, 1 - Math.abs(v - 0.5) * 1.4) * (1 - crackMask) * 0.45;
    const rough = Math.max(0.32, Math.min(0.95, 0.86 - fine * 0.16 - moisture * 0.35 + (1 - crackMask) * 0.1));
    const ao = Math.max(0.28, Math.min(1, 0.45 + h * 0.55 - (1 - crackMask) * 0.28));

    return {
      h,
      r: shade * (0.94 + crackMask * 0.06),
      g: shade * (0.96 + crackMask * 0.04),
      b: Math.min(255, shade * 1.03),
      rough,
      ao,
    };
  });
}

function createMossRockPBR(maxAniso: number, size: number): PBRMaterialMaps {
  return buildPBRSet(size, 3.6, maxAniso, 2, 1.5, (u, v) => {
    const base = fbm2D(u, v, 5, 4, 521);
    const mossNoise = fbm2D(u + 0.3, v + 0.1, 6, 3, 613);
    const crack = worley2D(u, v, 6, 709);
    const crackMask = crack.edge < 0.09 ? crack.edge / 0.09 : 1;
    const mossAmt = Math.max(0, Math.min(1, (mossNoise - 0.46) * 3.4));
    const h = (base * 0.65 + (1 - crack.f1) * 0.22 + mossAmt * 0.13) * (0.55 + 0.45 * crackMask);

    const stoneV = 128 + h * 85;
    const r = stoneV * (1 - mossAmt) + (98 + mossNoise * 55) * mossAmt;
    const g = stoneV * (1 - mossAmt) + (146 + mossNoise * 68) * mossAmt;
    const b = stoneV * 0.94 * (1 - mossAmt) + (82 + mossNoise * 38) * mossAmt;
    const rough = 0.56 * (1 - mossAmt) + 0.96 * mossAmt + (1 - crackMask) * 0.08;
    const ao = Math.max(0.25, 0.42 + h * 0.55 - (1 - crackMask) * 0.3);

    return { h, r, g, b, rough: Math.min(0.98, rough), ao };
  });
}

function createBasaltRockPBR(maxAniso: number, size: number): PBRMaterialMaps {
  return buildPBRSet(size, 4.6, maxAniso, 2, 1.5, (u, v) => {
    const cell = worley2D(u, v, 8, 821);
    const grain = fbm2D(u, v, 10, 4, 911);
    const isCrack = cell.edge < 0.065;
    const crackDepth = isCrack ? cell.edge / 0.065 : 1;
    const h = (0.35 + (1 - cell.f1) * 0.35 + grain * 0.3) * (0.28 + 0.72 * crackDepth);

    const base = 112 + h * 115;
    const r = isCrack ? base * 1.15 : base;
    const g = isCrack ? base * 0.85 : base * 0.95;
    const b = isCrack ? base * 0.72 : base * 0.92;
    const rough = Math.max(0.45, Math.min(0.96, 0.88 - grain * 0.22 + (1 - crackDepth) * 0.1));
    const ao = Math.max(0.18, 0.38 + h * 0.56 - (1 - crackDepth) * 0.42);

    return { h, r, g, b, rough, ao };
  });
}

function createGlacierIcePBR(maxAniso: number, size: number): PBRMaterialMaps {
  return buildPBRSet(size, 2.8, maxAniso, 2, 1.5, (u, v) => {
    const sweep = fbm2D(u, v * 0.5, 4, 4, 1013);
    const crystal = worley2D(u, v, 6, 1109);
    const fracture = crystal.edge < 0.055 ? 1 - crystal.edge / 0.055 : 0;
    const micro = fbm2D(u, v, 16, 2, 1217);
    const h = Math.max(0, Math.min(1, sweep * 0.55 + (1 - crystal.f1) * 0.25 + micro * 0.12 - fracture * 0.28));

    const r = 165 + h * 65 + fracture * 32;
    const g = 205 + h * 42 + fracture * 26;
    const b = 235 + h * 20 + fracture * 18;
    const rough = Math.max(0.08, Math.min(0.68, 0.16 + micro * 0.2 + fracture * 0.42));
    const ao = Math.max(0.55, 0.72 + h * 0.28 - fracture * 0.25);

    return { h, r, g, b, rough, ao };
  });
}

function createTempleStonePBR(maxAniso: number, size: number): PBRMaterialMaps {
  return buildPBRSet(size, 4.2, maxAniso, 2, 2, (u, v) => {
    const rows = 4;
    const cols = 4;
    const rowIdx = Math.floor(v * rows);
    const staggeredU = (u + (rowIdx % 2) * 0.5 / cols) % 1;
    const fu = (staggeredU * cols) % 1;
    const fv = (v * rows) % 1;

    const borderX = Math.min(fu, 1 - fu);
    const borderY = Math.min(fv, 1 - fv);
    const edgeDist = Math.min(borderX, borderY * (rows / cols));
    const mortar = edgeDist < 0.045 ? edgeDist / 0.045 : 1;

    const bevel = edgeDist > 0.09 && edgeDist < 0.13 ? 0.85 : 1.0;
    const wear = fbm2D(u, v, 8, 4, 1327);
    const pits = fbm2D(u, v, 20, 2, 1451);
    const h = (0.45 + wear * 0.35 + pits * 0.12) * bevel * (0.22 + 0.78 * mortar);

    const tone = (165 + wear * 65 - (1 - pits) * 28) * (0.52 + 0.48 * mortar);
    const rough = Math.max(0.42, Math.min(0.95, 0.68 + (1 - wear) * 0.2 + (1 - mortar) * 0.22));
    const ao = Math.max(0.2, 0.5 + h * 0.48 - (1 - mortar) * 0.42);

    return { h, r: tone * 1.05, g: tone * 0.96, b: tone * 0.78, rough, ao };
  });
}

function createGoldMetalPBR(maxAniso: number, size: number): PBRMaterialMaps {
  return buildPBRSet(size, 2.2, maxAniso, 1, 1, (u, v) => {
    const brush = fbm2D(u * 0.35, v * 4.0, 8, 3, 1559);
    const patina = fbm2D(u, v, 6, 3, 1667);
    const dent = worley2D(u, v, 9, 1777).f1;
    const h = 0.5 + brush * 0.22 + (1 - dent) * 0.18 - patina * 0.12;
    const tarnished = Math.max(0, (patina - 0.58) * 2.2);

    const r = (228 + brush * 22) * (1 - tarnished * 0.32);
    const g = (182 + brush * 20) * (1 - tarnished * 0.36);
    const b = (88 + brush * 14) * (1 - tarnished * 0.45);
    const rough = Math.max(0.14, Math.min(0.72, 0.22 + (1 - brush) * 0.14 + tarnished * 0.38));
    const ao = Math.max(0.42, 0.78 + h * 0.22 - tarnished * 0.28);

    return { h, r, g, b, rough, ao };
  });
}

function createXenoPlatePBR(maxAniso: number, size: number): PBRMaterialMaps {
  return buildPBRSet(size, 3.8, maxAniso, 2, 2, (u, v) => {
    const cell = worley2D(u, v, 6, 1879);
    const rib = Math.sin((u * 6 + fbm2D(u, v, 4, 2, 1993) * 0.6) * Math.PI * 2) * 0.5 + 0.5;
    const micro = fbm2D(u, v, 14, 3, 2081);
    const seam = cell.edge < 0.08 ? cell.edge / 0.08 : 1;
    const h = (0.35 + (1 - cell.f1) * 0.32 + rib * 0.2 + micro * 0.13) * (0.4 + 0.6 * seam);

    const r = 105 + h * 92;
    const g = 135 + h * 98;
    const b = 152 + h * 95;
    const rough = Math.max(0.18, Math.min(0.82, 0.26 + (1 - rib) * 0.28 + (1 - seam) * 0.28));
    const ao = Math.max(0.22, 0.45 + h * 0.5 - (1 - seam) * 0.32);

    return { h, r, g, b, rough, ao };
  });
}

function createCosmicRockPBR(maxAniso: number, size: number): PBRMaterialMaps {
  return buildPBRSet(size, 3.6, maxAniso, 2, 2, (u, v) => {
    const craters = worley2D(u, v, 7, 2143);
    const base = fbm2D(u, v, 6, 4, 2269);
    const speck = valueNoise2D(u, v, 32, 2381) > 0.94 ? 1 : 0;
    const h = Math.max(0, Math.min(1, base * 0.62 + craters.f1 * 0.38));

    const r = 128 + h * 85 + speck * 85;
    const g = 118 + h * 78 + speck * 70;
    const b = 162 + h * 90 + speck * 95;
    const rough = speck ? 0.12 : Math.max(0.45, Math.min(0.92, 0.78 - base * 0.22));
    const ao = Math.max(0.28, 0.45 + h * 0.52);

    return { h, r, g, b, rough, ao };
  });
}

function createLavaTextures(maxAniso: number, size: number): { flow: THREE.CanvasTexture; emissive: THREE.CanvasTexture } {
  const [flowC, flowCtx] = makeCanvas(size);
  const [emC, emCtx] = makeCanvas(size);
  const fImg = flowCtx.createImageData(size, size);
  const eImg = emCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const warp = fbm2D(u, v, 4, 3, 3001) * 0.22;
      const cell = worley2D(u + warp, v + warp * 0.6, 5, 3109);
      const vein = Math.max(0, Math.min(1, 1 - cell.edge * 4.2));
      const melt = Math.pow(vein, 0.85) * 0.85 + fbm2D(u, v, 8, 2, 3203) * 0.25;
      const crust = Math.max(0, Math.min(1, melt));

      const p = (y * size + x) * 4;
      const r = 34 + crust * 221;
      const g = 16 + Math.pow(crust, 1.8) * 185;
      const b = 14 + Math.pow(crust, 3.6) * 85;
      fImg.data[p] = clampByte(r);
      fImg.data[p + 1] = clampByte(g);
      fImg.data[p + 2] = clampByte(b);
      fImg.data[p + 3] = 255;

      const glow = Math.pow(Math.max(0, crust - 0.34) / 0.66, 1.25);
      eImg.data[p] = clampByte(glow * 255);
      eImg.data[p + 1] = clampByte(Math.pow(glow, 1.7) * 205);
      eImg.data[p + 2] = clampByte(Math.pow(glow, 3.4) * 90);
      eImg.data[p + 3] = 255;
    }
  }
  flowCtx.putImageData(fImg, 0, 0);
  emCtx.putImageData(eImg, 0, 0);

  return {
    flow: configureTexture(new THREE.CanvasTexture(flowC), true, maxAniso, 3, 1.5),
    emissive: configureTexture(new THREE.CanvasTexture(emC), true, maxAniso, 3, 1.5),
  };
}

function createWaterNormalTexture(maxAniso: number, size: number): THREE.CanvasTexture {
  const hField = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const w1 = Math.sin((u * 4 + v * 2) * Math.PI * 2) * 0.18;
      const w2 = Math.cos((u * 3 - v * 5) * Math.PI * 2) * 0.14;
      const n = fbm2D(u, v, 8, 3, 4007);
      hField[y * size + x] = 0.5 + w1 + w2 + (n - 0.5) * 0.6;
    }
  }
  const [c, ctx] = makeCanvas(size);
  const img = ctx.createImageData(size, size);
  const at = (ix: number, iy: number) => hField[(((iy % size) + size) % size) * size + (((ix % size) + size) % size)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * 4.5;
      const dy = (at(x, y + 1) - at(x, y - 1)) * 4.5;
      const inv = 1 / Math.sqrt(dx * dx + dy * dy + 1);
      const p = (y * size + x) * 4;
      img.data[p] = clampByte((-dx * inv * 0.5 + 0.5) * 255);
      img.data[p + 1] = clampByte((dy * inv * 0.5 + 0.5) * 255);
      img.data[p + 2] = clampByte((inv * 0.5 + 0.5) * 255);
      img.data[p + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return configureTexture(new THREE.CanvasTexture(c), false, maxAniso, 4, 2);
}

function createWaterfallTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 256;
  const [c, ctx] = makeCanvas(size);
  const rand = seededRand(55123);

  const grad = ctx.createLinearGradient(0, 0, size, 0);
  grad.addColorStop(0, 'rgba(180,235,250,0.0)');
  grad.addColorStop(0.18, 'rgba(140,215,240,0.42)');
  grad.addColorStop(0.5, 'rgba(225,248,255,0.78)');
  grad.addColorStop(0.82, 'rgba(140,215,240,0.42)');
  grad.addColorStop(1, 'rgba(180,235,250,0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 140; i++) {
    const x = 18 + rand() * (size - 36);
    const y = rand() * size;
    const len = 24 + rand() * 76;
    const alpha = 0.16 + rand() * 0.45;
    ctx.fillStyle = `rgba(255,255,255,${alpha})`;
    ctx.fillRect(x, y, 1 + rand() * 3.2, len);
  }
  return configureTexture(new THREE.CanvasTexture(c), true, maxAniso, 1, 2);
}

function createCobwebTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 256;
  const [c, ctx] = makeCanvas(size);
  const rand = seededRand(61231);
  ctx.clearRect(0, 0, size, size);

  const ox = 8;
  const oy = 8;
  const spokes = 8;

  ctx.strokeStyle = 'rgba(226,232,240,0.52)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < spokes; i++) {
    const angle = (i / (spokes - 1)) * (Math.PI * 0.48) + 0.02;
    const len = size * (0.94 + rand() * 0.12);
    ctx.beginPath();
    ctx.moveTo(ox, oy);
    ctx.lineTo(ox + Math.cos(angle) * len, oy + Math.sin(angle) * len);
    ctx.stroke();
  }

  for (let ring = 1; ring <= 9; ring++) {
    const rBase = ring * 26;
    ctx.lineWidth = 1.1;
    ctx.strokeStyle = `rgba(203,213,225,${0.48 - ring * 0.03})`;
    ctx.beginPath();
    for (let i = 0; i < spokes; i++) {
      const angle = (i / (spokes - 1)) * (Math.PI * 0.48) + 0.02;
      const r = rBase + (rand() - 0.5) * 6;
      const px = ox + Math.cos(angle) * r;
      const py = oy + Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(px, py);
      else {
        const prevAngle = ((i - 1) / (spokes - 1)) * (Math.PI * 0.48) + 0.02;
        const midAngle = (prevAngle + angle) * 0.5;
        const sag = rBase * 0.88;
        ctx.quadraticCurveTo(ox + Math.cos(midAngle) * sag, oy + Math.sin(midAngle) * sag, px, py);
      }
    }
    ctx.stroke();
  }
  return configureTexture(new THREE.CanvasTexture(c), true, maxAniso, 1, 1, THREE.ClampToEdgeWrapping);
}

function createFogCloudTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 128;
  const [c, ctx] = makeCanvas(size);
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    const dy = v - 0.5;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const dx = u - 0.5;
      const dist = Math.sqrt(dx * dx + dy * dy) * 2;
      const falloff = Math.max(0, 1 - dist);
      const puff = fbm2D(u, v, 4, 3, 7121);
      const a = Math.pow(falloff, 1.8) * (0.45 + puff * 0.65);
      const p = (y * size + x) * 4;
      img.data[p] = 255;
      img.data[p + 1] = 255;
      img.data[p + 2] = 255;
      img.data[p + 3] = clampByte(a * 200);
    }
  }
  ctx.putImageData(img, 0, 0);
  return configureTexture(new THREE.CanvasTexture(c), true, maxAniso, 1, 1, THREE.ClampToEdgeWrapping);
}

function createNebulaTexture(maxAniso: number, compact: boolean): THREE.CanvasTexture {
  const w = compact ? 384 : 512;
  const h = compact ? 192 : 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    const v = y / h;
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const n1 = fbm2D(u, v, 3, 4, 8009);
      const n2 = fbm2D(u + n1 * 0.25, v - n1 * 0.15, 5, 3, 8111);
      const band = Math.exp(-Math.pow((v - 0.5 + (n1 - 0.5) * 0.28) * 3.8, 2));
      const p = (y * w + x) * 4;
      const r = 10 + band * (n2 * 135 + 22) + n1 * 18;
      const g = 8 + band * (n2 * 52 + 10) + Math.pow(n1, 2) * 34;
      const b = 26 + band * (n1 * 165 + 40) + n2 * 48;
      img.data[p] = clampByte(r);
      img.data[p + 1] = clampByte(g);
      img.data[p + 2] = clampByte(b);
      img.data[p + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const rand = seededRand(88991);
  for (let i = 0; i < 420; i++) {
    const sx = rand() * w;
    const sy = rand() * h;
    const mag = Math.pow(rand(), 4);
    const rad = 0.5 + mag * 1.9;
    const tint = i % 5 === 0 ? '#bae6fd' : i % 7 === 0 ? '#f5d0fe' : '#f8fafc';
    ctx.globalAlpha = 0.28 + mag * 0.72;
    ctx.fillStyle = tint;
    ctx.beginPath();
    ctx.arc(sx, sy, rad, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  return configureTexture(new THREE.CanvasTexture(c), true, maxAniso, 2, 1);
}

function createPortalSwirlTexture(maxAniso: number, size: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(size);
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    const dy = (y / size) * 2 - 1;
    for (let x = 0; x < size; x++) {
      const dx = (x / size) * 2 - 1;
      const r = Math.sqrt(dx * dx + dy * dy);
      const a = Math.atan2(dy, dx);
      const swirl = Math.sin(a * 4 + r * 12) * 0.5 + 0.5;
      const ring = Math.exp(-Math.pow((r - 0.55) * 4.5, 2));
      const mask = r < 0.96 ? 1 - Math.pow(r, 2.2) : 0;
      const intensity = (ring * 0.8 + swirl * 0.35) * mask;
      const p = (y * size + x) * 4;
      img.data[p] = clampByte(115 + intensity * 140);
      img.data[p + 1] = clampByte(90 + ring * 135 + swirl * 40);
      img.data[p + 2] = clampByte(210 + intensity * 45);
      img.data[p + 3] = clampByte(Math.min(1, intensity * 1.15) * 235);
    }
  }
  ctx.putImageData(img, 0, 0);
  return configureTexture(new THREE.CanvasTexture(c), true, maxAniso, 1, 1, THREE.ClampToEdgeWrapping);
}

function createRayShaftTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  const gradX = ctx.createLinearGradient(0, 0, w, 0);
  gradX.addColorStop(0, 'rgba(255,255,255,0)');
  gradX.addColorStop(0.5, 'rgba(255,255,255,0.65)');
  gradX.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradX;
  ctx.fillRect(0, 0, w, h);

  ctx.globalCompositeOperation = 'destination-in';
  const gradY = ctx.createLinearGradient(0, 0, 0, h);
  gradY.addColorStop(0, 'rgba(255,255,255,0.0)');
  gradY.addColorStop(0.18, 'rgba(255,255,255,0.95)');
  gradY.addColorStop(0.65, 'rgba(255,255,255,0.35)');
  gradY.addColorStop(1, 'rgba(255,255,255,0.0)');
  ctx.fillStyle = gradY;
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'source-over';

  return configureTexture(new THREE.CanvasTexture(c), true, maxAniso, 1, 1, THREE.ClampToEdgeWrapping);
}

function createEyeballIrisTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = makeCanvas(size);
  const c = size / 2;
  const rand = seededRand(77319);

  ctx.fillStyle = '#1e1040';
  ctx.beginPath();
  ctx.arc(c, c, c, 0, Math.PI * 2);
  ctx.fill();

  const grad = ctx.createRadialGradient(c, c, c * 0.16, c, c, c * 0.94);
  grad.addColorStop(0.0, '#c4b5fd');
  grad.addColorStop(0.28, '#38bdf8');
  grad.addColorStop(0.62, '#6366f1');
  grad.addColorStop(0.86, '#7e22ce');
  grad.addColorStop(1.0, '#1e1040');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(c, c, c * 0.96, 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < 140; i++) {
    const angle = (i / 140) * Math.PI * 2 + (rand() - 0.5) * 0.04;
    const innerR = c * (0.24 + rand() * 0.12);
    const outerR = c * (0.76 + rand() * 0.18);
    ctx.strokeStyle =
      i % 3 === 0
        ? `rgba(186,230,253,${0.25 + rand() * 0.4})`
        : i % 2 === 0
          ? `rgba(196,181,253,${0.2 + rand() * 0.35})`
          : `rgba(49,10,92,${0.22 + rand() * 0.3})`;
    ctx.lineWidth = 1.1 + rand() * 2.0;
    ctx.beginPath();
    ctx.moveTo(c + Math.cos(angle) * innerR, c + Math.sin(angle) * innerR);
    ctx.lineTo(c + Math.cos(angle) * outerR, c + Math.sin(angle) * outerR);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(224,242,254,0.68)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(c, c, c * 0.36, 0, Math.PI * 2);
  ctx.stroke();

  return configureTexture(new THREE.CanvasTexture(canvas), true, maxAniso, 1, 1, THREE.ClampToEdgeWrapping);
}

function createEyeballScleraTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = makeCanvas(size);
  const rand = seededRand(12041);

  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, '#eef4ff');
  grad.addColorStop(0.55, '#ffffff');
  grad.addColorStop(1, '#e9e0f5');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 16; i++) {
    let x = rand() * size;
    let y = rand() * size;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(168,85,247,0.2)' : 'rgba(244,114,182,0.2)';
    ctx.lineWidth = 0.8 + rand() * 1.1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let s = 0; s < 5; s++) {
      x += (rand() - 0.5) * 32;
      y += (rand() - 0.5) * 30;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  return configureTexture(new THREE.CanvasTexture(canvas), true, maxAniso, 1, 1, THREE.ClampToEdgeWrapping);
}

function createRadialTexture(innerColor: string, midColor: string, outerColor: string, size = 64): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(size);
  const c = size / 2;
  const grad = ctx.createRadialGradient(c, c, 0, c, c, c);
  grad.addColorStop(0, innerColor);
  grad.addColorStop(0.45, midColor);
  grad.addColorStop(1, outerColor);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Creates a cached, lazy-loaded procedural texture registry.
 * Boot builds ONLY essential core hero/FX textures + the starting map's assets;
 * remaining maps generate and cache their PBR/overlay textures only when selected.
 */
export function createProceduralTextures(
  maxAniso: number,
  initialMap: MapId = 'crystal',
  compactResolution = false
): ProceduralTextureSet {
  const pbrSize = compactResolution ? 192 : 256;

  // Always needed at boot (hero eyeball, particles, fog, water surface, light shafts)
  const glowSprite = createRadialTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0.35)', 'rgba(255,255,255,0)', 64);
  const particleDot = createRadialTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0.72)', 'rgba(255,255,255,0)', 32);
  const contactShadow = createRadialTexture('rgba(0,0,0,0.58)', 'rgba(0,0,0,0.22)', 'rgba(0,0,0,0)', 64);
  const eyeballIrisMap = createEyeballIrisTexture(maxAniso);
  const eyeballScleraMap = createEyeballScleraTexture(maxAniso);
  const waterNormalMap = createWaterNormalTexture(maxAniso, pbrSize);
  const fogCloudMap = createFogCloudTexture(maxAniso);
  const rayShaftMap = createRayShaftTexture(maxAniso);

  // Lazy caches for per-map textures
  let _strataRock: PBRMaterialMaps | null = null;
  let _mossRock: PBRMaterialMaps | null = null;
  let _basaltRock: PBRMaterialMaps | null = null;
  let _glacierIce: PBRMaterialMaps | null = null;
  let _templeStone: PBRMaterialMaps | null = null;
  let _goldMetal: PBRMaterialMaps | null = null;
  let _xenoPlate: PBRMaterialMaps | null = null;
  let _cosmicRock: PBRMaterialMaps | null = null;

  let _lava: { flow: THREE.CanvasTexture; emissive: THREE.CanvasTexture } | null = null;
  let _waterfallMap: THREE.CanvasTexture | null = null;
  let _cobwebMap: THREE.CanvasTexture | null = null;
  let _nebulaMap: THREE.CanvasTexture | null = null;
  let _portalSwirlMap: THREE.CanvasTexture | null = null;

  const getStrataRock = () => (_strataRock ??= createStrataRockPBR(maxAniso, pbrSize));
  const getMossRock = () => (_mossRock ??= createMossRockPBR(maxAniso, pbrSize));
  const getBasaltRock = () => (_basaltRock ??= createBasaltRockPBR(maxAniso, pbrSize));
  const getGlacierIce = () => (_glacierIce ??= createGlacierIcePBR(maxAniso, pbrSize));
  const getTempleStone = () => (_templeStone ??= createTempleStonePBR(maxAniso, pbrSize));
  const getGoldMetal = () => (_goldMetal ??= createGoldMetalPBR(maxAniso, pbrSize));
  const getXenoPlate = () => (_xenoPlate ??= createXenoPlatePBR(maxAniso, pbrSize));
  const getCosmicRock = () => (_cosmicRock ??= createCosmicRockPBR(maxAniso, pbrSize));
  const getLava = () => (_lava ??= createLavaTextures(maxAniso, pbrSize));
  const getWaterfall = () => (_waterfallMap ??= createWaterfallTexture(maxAniso));
  const getCobweb = () => (_cobwebMap ??= createCobwebTexture(maxAniso));
  const getNebula = () => (_nebulaMap ??= createNebulaTexture(maxAniso, compactResolution));
  const getPortalSwirl = () => (_portalSwirlMap ??= createPortalSwirlTexture(maxAniso, pbrSize));

  const ensureMapTextures = (mapId: MapId): void => {
    switch (mapId) {
      case 'crystal':
        // Crystal Cave initial zones (0-2000m) need only strataRock + glacierIce;
        // templeStone + waterfallMap warm up in background idle or on zone entry.
        getStrataRock();
        getGlacierIce();
        break;
      case 'jungle':
        getMossRock();
        getStrataRock();
        getWaterfall();
        break;
      case 'lava':
        getBasaltRock();
        getGlacierIce();
        getLava();
        break;
      case 'frozen':
        getGlacierIce();
        getStrataRock();
        getWaterfall();
        break;
      case 'golden':
        getTempleStone();
        getGoldMetal();
        break;
      case 'shadow':
        getBasaltRock();
        getStrataRock();
        getGlacierIce();
        break;
      case 'ocean':
        getMossRock();
        getXenoPlate();
        getGlacierIce();
        break;
      case 'alien':
        getXenoPlate();
        getGlacierIce();
        break;
      case 'haunted':
        getTempleStone();
        getGlacierIce();
        getCobweb();
        break;
      case 'galaxy':
        getCosmicRock();
        getGlacierIce();
        getNebula();
        getPortalSwirl();
        break;
    }
  };

  // Warm ONLY the starting map immediately during boot
  ensureMapTextures(initialMap);

  return {
    get strataRock() { return getStrataRock(); },
    get mossRock() { return getMossRock(); },
    get basaltRock() { return getBasaltRock(); },
    get glacierIce() { return getGlacierIce(); },
    get templeStone() { return getTempleStone(); },
    get goldMetal() { return getGoldMetal(); },
    get xenoPlate() { return getXenoPlate(); },
    get cosmicRock() { return getCosmicRock(); },
    get lavaFlowMap() { return getLava().flow; },
    get lavaEmissiveMap() { return getLava().emissive; },
    waterNormalMap,
    get waterfallMap() { return getWaterfall(); },
    get cobwebMap() { return getCobweb(); },
    fogCloudMap,
    get nebulaMap() { return getNebula(); },
    get portalSwirlMap() { return getPortalSwirl(); },
    rayShaftMap,
    glowSprite,
    particleDot,
    contactShadow,
    eyeballIrisMap,
    eyeballScleraMap,
    get rockMap() { return getStrataRock().map; },
    get rockBump() { return getStrataRock().aoMap; },
    get liquidLavaMap() { return getLava().flow; },
    ensureMapTextures,
    ensureTempleAndWaterfall: () => {
      getTempleStone();
      getWaterfall();
    },
    dispose: () => {
      _strataRock?.dispose();
      _mossRock?.dispose();
      _basaltRock?.dispose();
      _glacierIce?.dispose();
      _templeStone?.dispose();
      _goldMetal?.dispose();
      _xenoPlate?.dispose();
      _cosmicRock?.dispose();
      _lava?.flow.dispose();
      _lava?.emissive.dispose();
      waterNormalMap.dispose();
      _waterfallMap?.dispose();
      _cobwebMap?.dispose();
      fogCloudMap.dispose();
      _nebulaMap?.dispose();
      _portalSwirlMap?.dispose();
      rayShaftMap.dispose();
      glowSprite.dispose();
      particleDot.dispose();
      contactShadow.dispose();
      eyeballIrisMap.dispose();
      eyeballScleraMap.dispose();
    },
  };
}
