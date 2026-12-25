import * as THREE from 'three';
import { getEyeSkinConfig } from './eyeSkins';
import type { EyeballExpression, EyeSkinId } from './types';

interface WingRig {
  pivot: THREE.Group;
  side: -1 | 1;
}

interface OrbitMote {
  mesh: THREE.Mesh;
  radius: number;
  speed: number;
  phase: number;
  yAmp: number;
}

const _tmpColor = new THREE.Color();

/**
 * Original 3D Flying Eyeball Fantasy Monster Mascot.
 * Built completely from procedural Three.js geometry and textures:
 * - Large glossy spherical eyeball with delicate ivory sclera texture
 * - Detailed radial blue-purple glowing iris + black pupil + dual specular catchlights
 * - Translucent glossy cornea dome for authentic wet eye reflection
 * - Articulated upper & lower eyelids for natural blinking and emotional expressions
 * - Two small curved expressive 3D eyebrows
 * - Two multi-part animated bat-like fantasy wings attached cleanly to side sockets
 * - Glowing ambient aura halo + tiny orbiting energy motes
 * - Expression states: neutral, happy, scared, shocked, dead
 */
export class EyeballCharacter {
  public readonly root = new THREE.Group();
  private readonly bodyTiltGroup = new THREE.Group();
  private readonly squashGroup = new THREE.Group();
  private readonly eyeAimGroup = new THREE.Group();
  private readonly irisMesh: THREE.Mesh;
  private readonly pupilGroup = new THREE.Group();
  private readonly pupilMesh: THREE.Mesh;
  private readonly upperLid: THREE.Mesh;
  private readonly lowerLid: THREE.Mesh;
  private readonly browLeft: THREE.Mesh;
  private readonly browRight: THREE.Mesh;
  private readonly wings: WingRig[] = [];
  private readonly auraSprite: THREE.Sprite;
  private readonly rimGlowMat: THREE.MeshBasicMaterial;
  private readonly wingMembraneMat: THREE.MeshPhysicalMaterial;
  private readonly wingBoneMat: THREE.MeshStandardMaterial;
  private readonly lidMat: THREE.MeshStandardMaterial;
  private readonly irisMat: THREE.MeshPhysicalMaterial;
  private readonly motes: OrbitMote[] = [];
  private readonly tailLocal = new THREE.Vector3(-0.98, 0.0, -0.1);
  private readonly worldTailPos = new THREE.Vector3();

  private expression: EyeballExpression = 'neutral';
  private expressionTimer = 0;
  private blinkTimer = 2.4;
  private blinkProgress = 0;
  private isBlinking = false;
  private bobPhase = 0;
  private wingPhase = 0;
  private lastFlapSign = 1;
  private squashY = 1;
  private squashVel = 0;
  private lookX = 0.08;
  private lookY = 0;
  private currentTiltZ = 0;
  private currentBankX = 0;
  private deathTimer = 0;
  private auraPulse = 0;
  private skinEmissiveHex = 0x4338ca;
  private activeSkinTexture: THREE.CanvasTexture | null = null;

  constructor(
    irisTexture: THREE.CanvasTexture,
    scleraTexture: THREE.CanvasTexture,
    glowTexture: THREE.CanvasTexture
  ) {
    this.root.add(this.bodyTiltGroup);
    this.bodyTiltGroup.add(this.squashGroup);

    // 1. Large glossy spherical eyeball body (radius 0.86)
    const eyeballGeo = new THREE.SphereGeometry(0.86, 36, 28);
    // Rotate sphere UV so front iris region faces +Z cleanly
    eyeballGeo.rotateY(-Math.PI * 0.5);
    const scleraMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: scleraTexture,
      roughness: 0.14,
      metalness: 0.02,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      emissive: 0x1a2038,
      emissiveIntensity: 0.34,
    });
    const eyeballMesh = new THREE.Mesh(eyeballGeo, scleraMat);
    eyeballMesh.castShadow = true;
    eyeballMesh.receiveShadow = true;
    this.squashGroup.add(eyeballMesh);

    // 2. Subtle outer luminous rim glow shell behind eyeball
    const rimGeo = new THREE.SphereGeometry(0.96, 24, 18);
    this.rimGlowMat = new THREE.MeshBasicMaterial({
      color: 0x818cf8,
      transparent: true,
      opacity: 0.28,
      side: THREE.BackSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const rimMesh = new THREE.Mesh(rimGeo, this.rimGlowMat);
    this.squashGroup.add(rimMesh);

    // 3. Soft glowing fantasy aura sprite behind character
    const auraMat = new THREE.SpriteMaterial({
      map: glowTexture,
      color: 0x60a5fa,
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.auraSprite = new THREE.Sprite(auraMat);
    this.auraSprite.scale.set(4.1, 3.8, 1);
    this.auraSprite.position.set(-0.15, 0, -0.75);
    this.squashGroup.add(this.auraSprite);

    // 4. Eye aim group (rotates gently to track nearby obstacles & crystals!)
    this.squashGroup.add(this.eyeAimGroup);

    // Planar-UV spherical cap helper so radial iris texture hugs the eyeball with ZERO clipping
    const makeSphericalCap = (radius: number, thetaLen: number, segW = 32, segH = 14): THREE.BufferGeometry => {
      const geo = new THREE.SphereGeometry(radius, segW, segH, 0, Math.PI * 2, 0, thetaLen);
      const pos = geo.attributes.position;
      const uv = geo.attributes.uv;
      const maxR = radius * Math.sin(thetaLen);
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const z = pos.getZ(i);
        uv.setXY(i, 0.5 + x / (maxR * 2), 0.5 + z / (maxR * 2));
      }
      uv.needsUpdate = true;
      geo.rotateX(Math.PI * 0.5); // pole faces +Z forward
      return geo;
    };

    // Large glowing blue-violet iris hugging the front sphere surface seamlessly
    const irisGeo = makeSphericalCap(0.868, 0.55, 32, 14);
    this.irisMat = new THREE.MeshPhysicalMaterial({
      map: irisTexture,
      color: 0xffffff,
      emissive: 0x4338ca,
      emissiveMap: irisTexture,
      emissiveIntensity: 0.62,
      roughness: 0.1,
      metalness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
    });
    this.irisMesh = new THREE.Mesh(irisGeo, this.irisMat);
    this.eyeAimGroup.add(this.irisMesh);

    // Detailed black pupil spherical cap + dual crisp wet-eye specular catchlights
    const pupilGeo = makeSphericalCap(0.873, 0.25, 24, 10);
    const pupilMat = new THREE.MeshBasicMaterial({ color: 0x060912 });
    this.pupilMesh = new THREE.Mesh(pupilGeo, pupilMat);
    this.pupilGroup.add(this.pupilMesh);

    const catchBigGeo = new THREE.SphereGeometry(0.082, 12, 10);
    const catchSmallGeo = new THREE.SphereGeometry(0.038, 10, 8);
    const catchMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });

    const catchBig = new THREE.Mesh(catchBigGeo, catchMat);
    catchBig.position.set(0.16, 0.16, 0.855);
    catchBig.scale.set(1, 1, 0.45);
    this.pupilGroup.add(catchBig);

    const catchSmall = new THREE.Mesh(catchSmallGeo, catchMat);
    catchSmall.position.set(-0.14, -0.14, 0.862);
    catchSmall.scale.set(1, 1, 0.45);
    this.pupilGroup.add(catchSmall);

    this.eyeAimGroup.add(this.pupilGroup);

    // Translucent curved cornea dome right over the iris for realistic glass reflection
    const corneaGeo = makeSphericalCap(0.89, 0.58, 28, 12);
    const corneaMat = new THREE.MeshPhysicalMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.22,
      roughness: 0.04,
      metalness: 0.05,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      depthWrite: false,
    });
    const corneaMesh = new THREE.Mesh(corneaGeo, corneaMat);
    this.eyeAimGroup.add(corneaMesh);

    // 5. Fantasy violet-indigo eyelids for smooth natural blinking & expressions
    this.lidMat = new THREE.MeshStandardMaterial({
      color: 0x5b3fa6,
      roughness: 0.46,
      metalness: 0.1,
      emissive: 0x26174f,
      emissiveIntensity: 0.38,
    });

    const lidGeo = new THREE.SphereGeometry(0.905, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.52);
    this.upperLid = new THREE.Mesh(lidGeo, this.lidMat);
    this.upperLid.rotation.x = -Math.PI * 0.46; // open resting
    this.squashGroup.add(this.upperLid);

    this.lowerLid = new THREE.Mesh(lidGeo, this.lidMat);
    this.lowerLid.rotation.z = Math.PI;
    this.lowerLid.rotation.x = -Math.PI * 0.48; // open resting
    this.squashGroup.add(this.lowerLid);

    // 6. Small curved expressive 3D eyebrows floating neatly above the eye
    const browMat = new THREE.MeshStandardMaterial({
      color: 0x2e1a61,
      roughness: 0.38,
      metalness: 0.15,
      emissive: 0x160a33,
      emissiveIntensity: 0.3,
    });

    const leftBrowCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.34, 0.02, 0),
      new THREE.Vector3(-0.18, 0.11, 0.04),
      new THREE.Vector3(-0.02, 0.04, 0.02),
    ]);
    const rightBrowCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.02, 0.04, 0.02),
      new THREE.Vector3(0.18, 0.11, 0.04),
      new THREE.Vector3(0.34, 0.02, 0),
    ]);
    const leftBrowGeo = new THREE.TubeGeometry(leftBrowCurve, 12, 0.056, 8, false);
    const rightBrowGeo = new THREE.TubeGeometry(rightBrowCurve, 12, 0.056, 8, false);
    leftBrowGeo.center();
    rightBrowGeo.center();

    this.browLeft = new THREE.Mesh(leftBrowGeo, browMat);
    this.browLeft.position.set(-0.24, 0.72, 0.63);
    this.browLeft.rotation.y = -0.22;
    this.squashGroup.add(this.browLeft);

    this.browRight = new THREE.Mesh(rightBrowGeo, browMat);
    this.browRight.position.set(0.24, 0.72, 0.63);
    this.browRight.rotation.y = 0.22;
    this.squashGroup.add(this.browRight);

    // 7. Tiny cute rear tuft / tail nub to balance the silhouette
    const tuftGeo = new THREE.ConeGeometry(0.18, 0.52, 7);
    tuftGeo.rotateZ(Math.PI * 0.5);
    const tuft = new THREE.Mesh(tuftGeo, this.lidMat);
    tuft.position.set(-0.92, -0.05, -0.18);
    this.squashGroup.add(tuft);

    // 8. Two articulated multi-part animated bat-like wings
    this.wingBoneMat = new THREE.MeshStandardMaterial({
      color: 0x3b2670,
      roughness: 0.42,
      metalness: 0.18,
      emissive: 0x1a0e38,
      emissiveIntensity: 0.35,
    });
    this.wingMembraneMat = new THREE.MeshPhysicalMaterial({
      color: 0x7c3aed,
      emissive: 0x4f46e5,
      emissiveIntensity: 0.48,
      roughness: 0.36,
      metalness: 0.08,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
    });

    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, 0.06);
    wingShape.quadraticCurveTo(0.45, 0.62, 1.05, 0.78); // arching upper wing peak
    wingShape.quadraticCurveTo(1.22, 0.72, 1.15, 0.42); // outer wing tip flare
    wingShape.quadraticCurveTo(0.95, 0.24, 1.02, -0.08); // scalloped bat notch 1
    wingShape.quadraticCurveTo(0.76, -0.06, 0.68, -0.34); // scalloped bat notch 2
    wingShape.quadraticCurveTo(0.42, -0.18, 0.28, -0.36); // scalloped inner arch
    wingShape.quadraticCurveTo(0.12, -0.22, 0, -0.1);
    wingShape.closePath();

    const wingMembraneGeo = new THREE.ExtrudeGeometry(wingShape, {
      depth: 0.045,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.015,
      bevelSegments: 2,
      curveSegments: 14,
    });

    const armBoneCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.05, 0.03),
      new THREE.Vector3(0.46, 0.56, 0.03),
      new THREE.Vector3(1.06, 0.76, 0.03),
    ]);
    const armBoneGeo = new THREE.TubeGeometry(armBoneCurve, 12, 0.052, 8, false);

    const fingerRibCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.46, 0.54, 0.03),
      new THREE.Vector3(0.74, 0.14, 0.03),
      new THREE.Vector3(0.96, -0.06, 0.03),
    ]);
    const fingerRibGeo = new THREE.TubeGeometry(fingerRibCurve, 8, 0.032, 6, false);

    const innerRibCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.32, 0.36, 0.03),
      new THREE.Vector3(0.52, -0.04, 0.03),
      new THREE.Vector3(0.66, -0.3, 0.03),
    ]);
    const innerRibGeo = new THREE.TubeGeometry(innerRibCurve, 8, 0.028, 6, false);

    const socketGeo = new THREE.SphereGeometry(0.14, 12, 10);
    const clawGeo = new THREE.ConeGeometry(0.05, 0.2, 6);

    for (const side of [-1, 1] as const) {
      const pivot = new THREE.Group();
      // Mount cleanly onto anatomical left/right flanks (±X), sweeping backward away from the iris
      pivot.position.set(side * 0.78, 0.16, -0.18);
      pivot.rotation.y = side === -1 ? Math.PI - 0.38 : 0.38;

      const socket = new THREE.Mesh(socketGeo, this.wingBoneMat);
      pivot.add(socket);

      const membrane = new THREE.Mesh(wingMembraneGeo, this.wingMembraneMat);
      membrane.position.z = -0.02;
      membrane.castShadow = true;
      pivot.add(membrane);

      const armBone = new THREE.Mesh(armBoneGeo, this.wingBoneMat);
      pivot.add(armBone);

      const rib1 = new THREE.Mesh(fingerRibGeo, this.wingBoneMat);
      pivot.add(rib1);

      const rib2 = new THREE.Mesh(innerRibGeo, this.wingBoneMat);
      pivot.add(rib2);

      // Cute tiny wing thumb-claw at the arch peak
      const claw = new THREE.Mesh(clawGeo, scleraMat);
      claw.position.set(0.46, 0.66, 0.03);
      claw.rotation.z = -0.25;
      pivot.add(claw);

      pivot.scale.setScalar(1.06);
      this.squashGroup.add(pivot);
      this.wings.push({ pivot, side });
    }

    // 9. Tiny orbiting glowing energy motes around the magical eyeball
    const moteGeo = new THREE.OctahedronGeometry(0.085, 0);
    for (let i = 0; i < 4; i++) {
      const mMat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0x7dd3fc : 0xc4b5fd,
        transparent: true,
        opacity: 0.9,
        toneMapped: false,
      });
      const mesh = new THREE.Mesh(moteGeo, mMat);
      this.root.add(mesh);
      this.motes.push({
        mesh,
        radius: 1.28 + (i % 2) * 0.28,
        speed: 1.8 + i * 0.35,
        phase: (i / 4) * Math.PI * 2,
        yAmp: 0.35 + (i % 2) * 0.2,
      });
    }

    // Angle eyeball slightly toward the camera so the big iris + BOTH wings shine clearly!
    this.bodyTiltGroup.rotation.y = 0.85; // local +Z faces forward-right toward camera!
    this.root.scale.setScalar(0.95);
  }

  public applySkin(skinId: EyeSkinId, customIrisTex?: THREE.CanvasTexture): void {
    const cfg = getEyeSkinConfig(skinId);
    this.skinEmissiveHex = cfg.emissiveHex;
    if (customIrisTex) {
      if (this.activeSkinTexture && this.activeSkinTexture !== customIrisTex) {
        this.activeSkinTexture.dispose();
      }
      this.activeSkinTexture = customIrisTex;
      this.irisMat.map = customIrisTex;
      this.irisMat.emissiveMap = customIrisTex;
      this.irisMat.needsUpdate = true;
    }
    this.irisMat.emissive.setHex(cfg.emissiveHex);
    this.wingMembraneMat.color.setHex(cfg.wingColorHex);
    this.wingMembraneMat.emissive.setHex(cfg.wingEmissiveHex);
    this.lidMat.color.setHex(cfg.lidColorHex);
    this.rimGlowMat.color.setHex(cfg.auraColorHex);
    this.auraSprite.material.color.setHex(cfg.auraColorHex);
  }

  public setBiomeAccent(colorHex: number): void {
    _tmpColor.setHex(colorHex);
    this.rimGlowMat.color.lerp(_tmpColor, 0.06);
    this.auraSprite.material.color.lerp(_tmpColor, 0.06);
    for (let i = 0; i < this.motes.length; i++) {
      if (i % 2 === 0) {
        (this.motes[i].mesh.material as THREE.MeshBasicMaterial).color.lerp(_tmpColor, 0.08);
      }
    }
  }

  public triggerExpression(expr: EyeballExpression, duration = 0.72): void {
    if (this.expression === 'dead' && expr !== 'neutral') return;
    this.expression = expr;
    this.expressionTimer = duration;

    if (expr === 'happy') {
      this.squashY = 1.22;
      this.squashVel = -1.7;
      this.auraPulse = 1.0;
    } else if (expr === 'scared') {
      this.auraPulse = 0.45;
    } else if (expr === 'shocked' || expr === 'dead') {
      this.squashY = 1.28;
      this.squashVel = -2.4;
      this.deathTimer = 0;
      this.auraPulse = 0.85;
    }
  }

  public reset(): void {
    this.expression = 'neutral';
    this.expressionTimer = 0;
    this.isBlinking = false;
    this.blinkProgress = 0;
    this.blinkTimer = 2.0 + Math.random() * 1.8;
    this.squashY = 1;
    this.squashVel = 0;
    this.currentTiltZ = 0;
    this.currentBankX = 0;
    this.deathTimer = 0;
    this.auraPulse = 0;
    this.wingPhase = 0;
    this.lastFlapSign = 1;
    this.bodyTiltGroup.rotation.set(0, 0.85, 0);
    this.bodyTiltGroup.position.set(0, 0, 0);
    this.squashGroup.scale.set(1, 1, 1);
    this.irisMat.emissive.setHex(this.skinEmissiveHex);
    this.irisMat.emissiveIntensity = 0.58;
  }

  public getTailWorldPosition(target = this.worldTailPos): THREE.Vector3 {
    target.copy(this.tailLocal);
    this.squashGroup.localToWorld(target);
    return target;
  }

  public update(
    dt: number,
    verticalVelocity: number,
    mode: 'menu' | 'playing' | 'paused' | 'gameover',
    lookTargetX: number,
    lookTargetY: number,
    dangerClose: boolean,
    onWingFlap?: (intensity: number) => void,
    horizontalVelocity = 0
  ): void {
    this.bobPhase += dt * (mode === 'menu' ? 2.1 : 4.1);

    // Handle timed expressions
    if (this.expression !== 'neutral' && this.expression !== 'dead' && this.expression !== 'shocked') {
      this.expressionTimer -= dt;
      if (this.expressionTimer <= 0) {
        this.expression = 'neutral';
      }
    }

    // Smoothly show scared face when danger is closing in (unless celebrating crystal or dead)
    const effectiveExpr: EyeballExpression =
      this.expression === 'neutral' && mode === 'playing' && dangerClose ? 'scared' : this.expression;

    // Wing flap rhythm: faster when climbing upward, scared, or flying quickly!
    let flapRate = mode === 'menu' ? 6.2 : 10.5;
    if (mode === 'playing') {
      if (verticalVelocity > 1.2) flapRate += 5.2;
      else if (verticalVelocity < -1.8) flapRate -= 2.2;
      if (effectiveExpr === 'scared') flapRate += 4.0;
    } else if (mode === 'gameover') {
      flapRate = 4.0;
    }

    this.wingPhase += dt * flapRate;
    const flapSin = Math.sin(this.wingPhase);
    // Fire subtle flap audio on downstroke crossing
    if (mode === 'playing' && this.lastFlapSign > 0 && flapSin <= 0) {
      onWingFlap?.(verticalVelocity > 1 ? 0.95 : 0.65);
    }
    this.lastFlapSign = flapSin >= 0 ? 1 : -1;

    for (const w of this.wings) {
      if (mode === 'gameover') {
        const shiver = Math.sin(this.deathTimer * 24) * 0.18;
        w.pivot.rotation.z = -0.35 + shiver;
        w.pivot.rotation.x = 0.25 * w.side;
      } else {
        const beat = Math.sin(this.wingPhase) * 0.58 + 0.18;
        w.pivot.rotation.z = beat;
        const baseY = w.side === -1 ? Math.PI - 0.38 : 0.38;
        w.pivot.rotation.y = baseY + Math.cos(this.wingPhase) * 0.22 * w.side;
      }
    }

    // Spring squash & stretch
    const stiffness = 135;
    const damping = 12;
    const force = (1 - this.squashY) * stiffness - this.squashVel * damping;
    this.squashVel += force * dt;
    this.squashY += this.squashVel * dt;
    const stretchXZ = 1 / Math.sqrt(Math.max(0.5, this.squashY));
    this.squashGroup.scale.set(stretchXZ, this.squashY, stretchXZ);

    // Aura glow pulse
    this.auraPulse = Math.max(0, this.auraPulse - dt * 2.2);
    this.rimGlowMat.opacity = 0.26 + this.auraPulse * 0.42 + Math.sin(this.bobPhase * 1.5) * 0.05;
    this.auraSprite.material.opacity = 0.24 + this.auraPulse * 0.34;

    // Orbit tiny glowing energy motes smoothly around the eyeball
    for (const m of this.motes) {
      m.phase += dt * m.speed;
      m.mesh.position.set(
        Math.cos(m.phase) * m.radius * 0.85 - 0.15,
        Math.sin(m.phase * 1.35) * m.yAmp,
        Math.sin(m.phase) * m.radius * 0.65
      );
      m.mesh.rotation.x += dt * 3;
      m.mesh.rotation.y += dt * 2.2;
    }

    // Overall body hover / flight tilt orientation
    if (mode === 'gameover') {
      this.deathTimer += dt;
      this.bodyTiltGroup.rotation.y = THREE.MathUtils.damp(this.bodyTiltGroup.rotation.y, 0.35, 4.5, dt);
      this.bodyTiltGroup.rotation.x = THREE.MathUtils.damp(this.bodyTiltGroup.rotation.x, -0.25, 4.5, dt);
      this.bodyTiltGroup.rotation.z = THREE.MathUtils.damp(this.bodyTiltGroup.rotation.z, Math.sin(this.deathTimer * 14) * 0.18, 6, dt);
      this.bodyTiltGroup.position.y = Math.sin(this.deathTimer * 12) * Math.max(0, 0.22 - this.deathTimer * 0.35);
      this.irisMat.emissive.setHex(0xe11d48);
      this.irisMat.emissiveIntensity = 0.72 + Math.sin(this.deathTimer * 22) * 0.2;
    } else if (mode === 'menu') {
      this.bodyTiltGroup.position.y = Math.sin(this.bobPhase) * 0.24;
      this.bodyTiltGroup.rotation.y = THREE.MathUtils.damp(this.bodyTiltGroup.rotation.y, 0.56 + Math.sin(this.bobPhase * 0.45) * 0.18, 4, dt);
      this.bodyTiltGroup.rotation.x = THREE.MathUtils.damp(this.bodyTiltGroup.rotation.x, Math.cos(this.bobPhase * 0.4) * 0.08, 4, dt);
      this.bodyTiltGroup.rotation.z = THREE.MathUtils.damp(this.bodyTiltGroup.rotation.z, Math.sin(this.bobPhase * 0.6) * 0.07, 4, dt);
    } else {
      const targetPitch = THREE.MathUtils.clamp(-verticalVelocity * 0.036, -0.36, 0.36);
      const targetRoll = THREE.MathUtils.clamp(
        verticalVelocity * 0.018 - horizontalVelocity * 0.022,
        -0.28,
        0.28
      );
      this.currentBankX = THREE.MathUtils.damp(this.currentBankX, targetPitch, 11, dt);
      this.currentTiltZ = THREE.MathUtils.damp(this.currentTiltZ, targetRoll, 11, dt);
      // Lock visual eyeball strictly to its physics/collision center during flight (zero micro-bob jitter)
      this.bodyTiltGroup.position.y = 0;
      this.bodyTiltGroup.rotation.y = THREE.MathUtils.damp(this.bodyTiltGroup.rotation.y, 0.92, 6, dt);
      this.bodyTiltGroup.rotation.x = this.currentBankX;
      this.bodyTiltGroup.rotation.z = this.currentTiltZ;
      this.irisMat.emissive.setHex(effectiveExpr === 'happy' ? 0x0ea5e9 : effectiveExpr === 'scared' ? 0x9333ea : this.skinEmissiveHex);
      this.irisMat.emissiveIntensity = 0.58 + this.auraPulse * 0.35;
    }

    // Natural random blinking
    if (effectiveExpr !== 'shocked' && effectiveExpr !== 'dead' && effectiveExpr !== 'scared') {
      this.blinkTimer -= dt;
      if (this.blinkTimer <= 0 && !this.isBlinking) {
        this.isBlinking = true;
        this.blinkProgress = 0;
        this.blinkTimer = 2.2 + Math.random() * 3.0;
      }
    }
    let blinkAmt = 0;
    if (this.isBlinking) {
      this.blinkProgress += dt * 7.8;
      if (this.blinkProgress >= Math.PI) {
        this.isBlinking = false;
        blinkAmt = 0;
      } else {
        blinkAmt = Math.sin(this.blinkProgress);
      }
    }

    // Dynamic pupil/iris tracking toward nearest obstacle or crystal
    const desiredAimY = mode === 'menu' ? Math.sin(this.bobPhase * 0.55) * 0.14 + 0.04 : THREE.MathUtils.clamp(lookTargetX * 0.032, -0.1, 0.28);
    const desiredAimX = mode === 'menu' ? Math.cos(this.bobPhase * 0.4) * 0.1 : THREE.MathUtils.clamp(-lookTargetY * 0.055, -0.24, 0.24);
    this.lookX = THREE.MathUtils.damp(this.lookX, desiredAimY, 8, dt);
    this.lookY = THREE.MathUtils.damp(this.lookY, desiredAimX, 8, dt);
    this.eyeAimGroup.rotation.y = this.lookX;
    this.eyeAimGroup.rotation.x = this.lookY;

    // Expression morphs for eyelids, pupil dilation, and curved eyebrows
    let upperTarget = -Math.PI * 0.46 + blinkAmt * 1.15;
    let lowerTarget = -Math.PI * 0.48 + blinkAmt * 1.12;
    let pupilScale = 1.0;
    let browY = 0.72;
    let browTilt = 0.06;

    if (effectiveExpr === 'happy') {
      lowerTarget = -0.12;
      upperTarget = -Math.PI * 0.45;
      pupilScale = 1.14;
      browY = 0.8;
      browTilt = 0.22;
    } else if (effectiveExpr === 'scared') {
      upperTarget = -Math.PI * 0.56;
      lowerTarget = -Math.PI * 0.54;
      pupilScale = 0.62;
      browY = 0.84;
      browTilt = -0.34; // worried raised inner brows
    } else if (effectiveExpr === 'shocked' || effectiveExpr === 'dead') {
      upperTarget = -Math.PI * 0.58;
      lowerTarget = -Math.PI * 0.56;
      pupilScale = 0.46; // tiny stunned pupil!
      browY = 0.88;
      browTilt = -0.45;
    } else {
      browTilt += THREE.MathUtils.clamp(verticalVelocity * 0.025, -0.18, 0.18);
    }

    this.upperLid.rotation.x = THREE.MathUtils.damp(this.upperLid.rotation.x, upperTarget, 15, dt);
    this.lowerLid.rotation.x = THREE.MathUtils.damp(this.lowerLid.rotation.x, lowerTarget, 15, dt);
    const curPupilScale = THREE.MathUtils.damp(this.pupilMesh.scale.x, pupilScale, 14, dt);
    this.pupilMesh.scale.set(curPupilScale, curPupilScale, 1.0);

    this.browLeft.position.y = THREE.MathUtils.damp(this.browLeft.position.y, browY, 12, dt);
    this.browRight.position.y = THREE.MathUtils.damp(this.browRight.position.y, browY, 12, dt);
    this.browLeft.rotation.z = THREE.MathUtils.damp(this.browLeft.rotation.z, browTilt, 12, dt);
    this.browRight.rotation.z = THREE.MathUtils.damp(this.browRight.rotation.z, -browTilt, 12, dt);
  }

  public dispose(): void {
    this.activeSkinTexture?.dispose();
    this.root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      } else if (obj instanceof THREE.Sprite) {
        obj.material.dispose();
      }
    });
  }
}
