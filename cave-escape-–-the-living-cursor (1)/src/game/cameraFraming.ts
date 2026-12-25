import * as THREE from 'three';

export const EYEBALL_VISUAL_RADIUS_X = 1.68;
export const EYEBALL_VISUAL_RADIUS_Y = 1.12;

export interface GameplayCameraFraming {
  fov: number;
  camX: number;
  camY: number;
  camZ: number;
  lookAtX: number;
  lookAtY: number;
  lookAtZ: number;
  centerXAtPlayPlane: number;
  halfWAtPlayPlane: number;
  halfHAtPlayPlane: number;
}

export interface MenuCameraFraming {
  fov: number;
  camX: number;
  camY: number;
  camZ: number;
  lookAtX: number;
  lookAtY: number;
  lookAtZ: number;
  eyeballX: number;
  eyeballY: number;
  eyeballZ: number;
  eyeballScale: number;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Pure aspect-aware camera & follow calculation for active gameplay.
 * Guarantees the complete 3D Flying Eyeball (including wings & orbiting motes)
 * stays comfortably visible on every screen ratio from 9:19.5 portrait phones
 * to 21:9 desktop monitors without distorting geometry or exposing cave bounds.
 */
export function computeGameplayCameraFraming(
  viewWidth: number,
  viewHeight: number,
  playerX: number,
  playerY: number
): GameplayCameraFraming {
  const safeW = Math.max(1, viewWidth);
  const safeH = Math.max(1, viewHeight);
  const aspect = safeW / safeH;

  // Narrow portrait ratio factor: 0 on desktop/landscape (>=1.35), 1 on tall phones (~0.45)
  const narrowT = clamp((1.35 - aspect) / (1.35 - 0.45), 0, 1);
  // Wide framing transition factor: 0 on portrait/tablets (<=0.75), 1 on widescreen (>=1.60)
  const wideT = clamp((aspect - 0.75) / (1.60 - 0.75), 0, 1);

  const fov = lerp(48, 52, narrowT);
  const camZ = lerp(17.2, 18.2, narrowT);
  const lookAtZ = -0.9;

  const tanHalfFov = Math.tan(THREE.MathUtils.degToRad(fov * 0.5));
  const halfH = camZ * tanHalfFov;
  const halfW = halfH * aspect;

  // Desktop keeps original composition (centerX = 2.283 so -6.0 sits at ~20% from left with huge forward sightline).
  // Portrait phones center the eyeball near 36% from left edge (comfortably near center-left with ~5+ units sightline).
  const desktopCenterX = 2.2831;
  const mobileCenterX = playerX + halfW * 0.28;
  const preferredCenterX = lerp(mobileCenterX, desktopCenterX, wideT);

  // Hard viewport safety bounds: keep full winged character (including yawed perspective) inside visible screen
  const minSideClearance = Math.min(halfW * 0.48, 3.35);
  const minAllowedCenterX = playerX - (halfW - minSideClearance);
  const maxAllowedCenterX = playerX + (halfW - minSideClearance);
  const centerX = clamp(preferredCenterX, minAllowedCenterX, maxAllowedCenterX);

  // Reduce sideways tunnel skew on portrait screens so the eyeball & cave face cleanly forward
  const skewX = lerp(0.32, 2.35, wideT);
  const zRatio = camZ / (camZ - lookAtZ);
  const camX = centerX - skewX * zRatio;
  const lookAtX = camX + skewX;

  const isShortLandscape = safeH < 480 && aspect > 1.2;
  const yFollow = isShortLandscape ? 0.30 : 0.24;
  const baseYOffset = lerp(0.22, 0.45, wideT);
  const camY = playerY * yFollow + baseYOffset;
  const lookAtY = camY - 0.18;

  return {
    fov,
    camX,
    camY,
    camZ,
    lookAtX,
    lookAtY,
    lookAtZ,
    centerXAtPlayPlane: centerX,
    halfWAtPlayPlane: halfW,
    halfHAtPlayPlane: halfH,
  };
}

/**
 * Pure aspect-aware showcase framing for Main Menu & Map Preview.
 * Places the 3D eyeball in the open upper showcase zone on portrait phones,
 * cleanly to the right of the menu stack on tablets/landscape phones/desktop.
 */
export function computeMenuCameraFraming(viewWidth: number, viewHeight: number): MenuCameraFraming {
  const safeW = Math.max(1, viewWidth);
  const safeH = Math.max(1, viewHeight);
  const aspect = safeW / safeH;
  const isPortraitPhone = safeW < 640 && aspect < 0.9;

  if (isPortraitPhone) {
    // Portrait phones (360x640 .. 412x915): showcase eyeball in upper center above the bottom-anchored menu
    const compactH = clamp((840 - safeH) / (840 - 640), 0, 1);
    return {
      fov: 48,
      camX: 0,
      camY: 0.35,
      camZ: 12.6,
      lookAtX: 0,
      lookAtY: 0.05,
      lookAtZ: 0,
      eyeballX: 0,
      eyeballY: lerp(2.25, 2.55, compactH),
      eyeballZ: 1.0,
      eyeballScale: lerp(0.96, 0.88, compactH),
    };
  }

  if (aspect < 1.15) {
    // Portrait tablet (e.g., 768x1024): menu sits on left ~41%, eyeball shines on open right half
    return {
      fov: 49,
      camX: 0.45,
      camY: 0.45,
      camZ: 12.0,
      lookAtX: 0.45,
      lookAtY: 0.12,
      lookAtZ: 0,
      eyeballX: 1.75,
      eyeballY: 0.25,
      eyeballZ: 1.0,
      eyeballScale: 1.1,
    };
  }

  if (safeH < 480) {
    // Landscape phones (640x360, 844x390): left stack takes ~256px, eyeball sits cleanly on right
    return {
      fov: 48,
      camX: 0.65,
      camY: 0.45,
      camZ: 11.2,
      lookAtX: 0.55,
      lookAtY: 0.1,
      lookAtZ: 0,
      eyeballX: 2.55,
      eyeballY: 0.05,
      eyeballZ: 1.0,
      eyeballScale: 1.14,
    };
  }

  // Standard landscape tablet & desktop (1024x768, 1920x1080)
  return {
    fov: 48,
    camX: 0.85,
    camY: 0.5,
    camZ: 10.4,
    lookAtX: 0.65,
    lookAtY: 0.15,
    lookAtZ: 0,
    eyeballX: 2.3,
    eyeballY: 0.15,
    eyeballZ: 1.0,
    eyeballScale: 1.32,
  };
}
