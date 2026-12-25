import * as THREE from 'three';
import { PLAYABLE_BOTTOM, PLAYABLE_TOP } from './types';

interface ActiveCoin {
  active: boolean;
  isRare: boolean;
  value: number;
  group: THREE.Group;
  haloMesh: THREE.Mesh;
  x: number;
  y: number;
  bobPhase: number;
  spinSpeed: number;
}

interface ActiveDiamond {
  active: boolean;
  value: number;
  group: THREE.Group;
  haloMesh: THREE.Mesh;
  x: number;
  y: number;
  bobPhase: number;
}

const COIN_POOL_SIZE = 32;
const DIAMOND_POOL_SIZE = 8;
const RARE_DIAMOND_VALUE = 5;

/**
 * Pooled 3D Golden Coin & Rare Royal Coin (+10) Manager.
 * Uses beveled multi-part metallic coin geometry with glowing outer edge rims.
 * Spawns coins in safe reachable lines/arcs synchronized away from obstacles.
 */
export class CoinManager {
  public readonly group = new THREE.Group();
  private readonly coins: ActiveCoin[] = [];
  private readonly diamonds: ActiveDiamond[] = [];

  private readonly discGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.11, 20);
  private readonly rimGeo = new THREE.TorusGeometry(0.46, 0.065, 8, 20);
  private readonly emblemGeo = new THREE.OctahedronGeometry(0.18, 0);
  private readonly haloGeo = new THREE.RingGeometry(0.58, 0.72, 20);
  private readonly diamondGeo = new THREE.OctahedronGeometry(0.52, 0);
  private readonly diamondInnerGeo = new THREE.OctahedronGeometry(0.28, 0);

  private readonly normalGoldMat: THREE.MeshStandardMaterial;
  private readonly normalRimMat: THREE.MeshStandardMaterial;
  private readonly rareGoldMat: THREE.MeshStandardMaterial;
  private readonly rareCoreMat: THREE.MeshBasicMaterial;
  private readonly rareHaloMat: THREE.MeshBasicMaterial;
  private readonly diamondMat: THREE.MeshStandardMaterial;
  private readonly diamondCoreMat: THREE.MeshBasicMaterial;
  private readonly diamondHaloMat: THREE.MeshBasicMaterial;

  constructor(scene: THREE.Scene) {
    scene.add(this.group);

    this.discGeo.rotateX(Math.PI / 2);
    this.emblemGeo.scale(1, 1, 0.45);
    this.diamondGeo.scale(0.86, 1.24, 0.68);
    this.diamondInnerGeo.scale(0.82, 1.2, 0.64);

    this.normalGoldMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xca8a04,
      emissiveIntensity: 0.48,
      roughness: 0.18,
      metalness: 0.92,
    });
    this.normalRimMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xeab308,
      emissiveIntensity: 0.68,
      roughness: 0.15,
      metalness: 0.95,
    });
    this.rareGoldMat = new THREE.MeshStandardMaterial({
      color: 0xffc83d,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.85,
      roughness: 0.12,
      metalness: 0.95,
    });
    this.rareCoreMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      toneMapped: false,
    });
    this.rareHaloMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    this.diamondMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.92,
      roughness: 0.08,
      metalness: 0.42,
      transparent: true,
      opacity: 0.94,
    });
    this.diamondCoreMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      toneMapped: false,
    });
    this.diamondHaloMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.76,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });

    for (let i = 0; i < COIN_POOL_SIZE; i++) {
      const root = new THREE.Group();
      root.visible = false;

      const disc = new THREE.Mesh(this.discGeo, this.normalGoldMat);
      disc.name = 'disc';
      root.add(disc);

      const rim = new THREE.Mesh(this.rimGeo, this.normalRimMat);
      rim.name = 'rim';
      root.add(rim);

      const frontEmblem = new THREE.Mesh(this.emblemGeo, this.normalRimMat);
      frontEmblem.position.z = 0.065;
      frontEmblem.name = 'emblemF';
      root.add(frontEmblem);

      const backEmblem = new THREE.Mesh(this.emblemGeo, this.normalRimMat);
      backEmblem.position.z = -0.065;
      backEmblem.name = 'emblemB';
      root.add(backEmblem);

      const haloMesh = new THREE.Mesh(this.haloGeo, this.rareHaloMat);
      haloMesh.visible = false;
      root.add(haloMesh);

      this.group.add(root);
      this.coins.push({
        active: false,
        isRare: false,
        value: 1,
        group: root,
        haloMesh,
        x: 0,
        y: 0,
        bobPhase: i * 0.65,
        spinSpeed: 3.1,
      });
    }

    for (let i = 0; i < DIAMOND_POOL_SIZE; i++) {
      const root = new THREE.Group();
      root.visible = false;

      const outerGem = new THREE.Mesh(this.diamondGeo, this.diamondMat);
      root.add(outerGem);

      const innerCore = new THREE.Mesh(this.diamondInnerGeo, this.diamondCoreMat);
      root.add(innerCore);

      const haloMesh = new THREE.Mesh(this.haloGeo, this.diamondHaloMat);
      haloMesh.scale.setScalar(1.08);
      root.add(haloMesh);

      this.group.add(root);
      this.diamonds.push({
        active: false,
        value: RARE_DIAMOND_VALUE,
        group: root,
        haloMesh,
        x: 0,
        y: 0,
        bobPhase: i * 0.9,
      });
    }
  }

  private getFreeCoin(): ActiveCoin | null {
    for (const c of this.coins) {
      if (!c.active) return c;
    }
    return null;
  }

  private getFreeDiamond(): ActiveDiamond | null {
    for (const d of this.diamonds) {
      if (!d.active) return d;
    }
    return null;
  }

  public reset(): void {
    for (const c of this.coins) {
      c.active = false;
      c.group.visible = false;
    }
    for (const d of this.diamonds) {
      d.active = false;
      d.group.visible = false;
    }
  }

  public spawnCoin(x: number, y: number, isRare = false): void {
    const c = this.getFreeCoin();
    if (!c) return;
    c.active = true;
    c.isRare = isRare;
    c.value = isRare ? 10 : 1;
    c.x = x;
    c.y = THREE.MathUtils.clamp(y, PLAYABLE_BOTTOM + 0.65, PLAYABLE_TOP - 0.65);
    c.bobPhase = Math.random() * Math.PI * 2;
    c.spinSpeed = isRare ? 4.4 : 2.9;

    const disc = c.group.getObjectByName('disc') as THREE.Mesh;
    const emblemF = c.group.getObjectByName('emblemF') as THREE.Mesh;
    const emblemB = c.group.getObjectByName('emblemB') as THREE.Mesh;
    disc.material = isRare ? this.rareGoldMat : this.normalGoldMat;
    emblemF.material = isRare ? this.rareCoreMat : this.normalRimMat;
    emblemB.material = isRare ? this.rareCoreMat : this.normalRimMat;
    c.haloMesh.visible = isRare;

    c.group.scale.setScalar(isRare ? 1.24 : 0.92);
    c.group.position.set(c.x, c.y, 0);
    c.group.visible = true;
  }

  public spawnDiamond(x: number, y: number, value = RARE_DIAMOND_VALUE): void {
    const d = this.getFreeDiamond();
    if (!d) return;
    d.active = true;
    d.value = value;
    d.x = x;
    d.y = THREE.MathUtils.clamp(y, PLAYABLE_BOTTOM + 0.72, PLAYABLE_TOP - 0.72);
    d.bobPhase = Math.random() * Math.PI * 2;
    d.group.scale.setScalar(1.06);
    d.group.position.set(d.x, d.y, 0);
    d.group.rotation.set(0, 0, 0);
    d.group.visible = true;
  }

  /**
   * Spawns a safe line/arc of golden coins along a known clear corridor Y,
   * with an occasional rare glowing blue Diamond collectible replacing one slot.
   */
  public spawnSafeLine(startX: number, centerY: number, count: number, includeRareChance = 0.2): void {
    const spawnDiamond = count >= 3 && Math.random() < 0.28;
    const diamondIdx = spawnDiamond ? Math.floor(count / 2) : -1;
    const rareCoinIdx = !spawnDiamond && Math.random() < includeRareChance ? Math.floor(count / 2) : -1;
    for (let i = 0; i < count; i++) {
      const wave = Math.sin((i / Math.max(1, count - 1)) * Math.PI) * 0.45;
      if (i === diamondIdx) {
        this.spawnDiamond(startX + i * 1.38, centerY + wave, RARE_DIAMOND_VALUE);
      } else {
        this.spawnCoin(startX + i * 1.38, centerY + wave, i === rareCoinIdx);
      }
    }
  }

  public update(
    dt: number,
    scrollSpeed: number,
    prevPlayerX: number,
    playerX: number,
    prevPlayerY: number,
    playerY: number,
    isPlaying: boolean,
    onCollect: (x: number, y: number, value: number, isRare: boolean) => void,
    onCollectDiamond?: (x: number, y: number, value: number) => void
  ): void {
    const dx = scrollSpeed * dt;
    for (let i = 0; i < this.coins.length; i++) {
      const c = this.coins[i];
      if (!c.active) continue;
      const prevCX = c.x;
      c.x -= dx;
      if (c.x < -19) {
        c.active = false;
        c.group.visible = false;
        continue;
      }

      c.bobPhase += dt * 3.6;
      const curY = c.y + Math.sin(c.bobPhase) * 0.2;
      c.group.position.set(c.x, curY, 0);
      c.group.rotation.y += dt * c.spinSpeed;

      if (c.isRare) {
        const pulse = 1.0 + Math.sin(c.bobPhase * 2.1) * 0.14;
        c.haloMesh.scale.setScalar(pulse);
      }

      if (isPlaying) {
        // Relative swept segment from (prevCX - prevPlayerX) to (c.x - playerX)
        const rStartX = prevCX - prevPlayerX;
        const rEndX = c.x - playerX;
        const rSegX = rStartX - rEndX;
        const t = Math.abs(rSegX) > 0.0001 ? THREE.MathUtils.clamp(rStartX / rSegX, 0, 1) : 1;
        const dxp = THREE.MathUtils.lerp(rStartX, rEndX, t);
        const py = THREE.MathUtils.lerp(prevPlayerY, playerY, t);
        const dyp = curY - py;
        const pickupRadiusSq = c.isRare ? 2.55 : 2.15;
        if (dxp * dxp + dyp * dyp < pickupRadiusSq) {
          c.active = false;
          c.group.visible = false;
          onCollect(c.x, curY, c.value, c.isRare);
        }
      }
    }

    for (let i = 0; i < this.diamonds.length; i++) {
      const d = this.diamonds[i];
      if (!d.active) continue;
      const prevDX = d.x;
      d.x -= dx;
      if (d.x < -19) {
        d.active = false;
        d.group.visible = false;
        continue;
      }

      d.bobPhase += dt * 3.2;
      const curY = d.y + Math.sin(d.bobPhase) * 0.24;
      d.group.position.set(d.x, curY, 0);
      d.group.rotation.y += dt * 2.4;
      d.haloMesh.scale.setScalar(1.06 + Math.sin(d.bobPhase * 2.3) * 0.14);

      if (isPlaying && onCollectDiamond) {
        const rStartX = prevDX - prevPlayerX;
        const rEndX = d.x - playerX;
        const rSegX = rStartX - rEndX;
        const t = Math.abs(rSegX) > 0.0001 ? THREE.MathUtils.clamp(rStartX / rSegX, 0, 1) : 1;
        const dxp = THREE.MathUtils.lerp(rStartX, rEndX, t);
        const py = THREE.MathUtils.lerp(prevPlayerY, playerY, t);
        const dyp = curY - py;
        if (dxp * dxp + dyp * dyp < 2.65) {
          d.active = false;
          d.group.visible = false;
          onCollectDiamond(d.x, curY, d.value);
        }
      }
    }
  }

  public dispose(): void {
    this.discGeo.dispose();
    this.rimGeo.dispose();
    this.emblemGeo.dispose();
    this.haloGeo.dispose();
    this.diamondGeo.dispose();
    this.diamondInnerGeo.dispose();
    this.normalGoldMat.dispose();
    this.normalRimMat.dispose();
    this.rareGoldMat.dispose();
    this.rareCoreMat.dispose();
    this.rareHaloMat.dispose();
    this.diamondMat.dispose();
    this.diamondCoreMat.dispose();
    this.diamondHaloMat.dispose();
  }
}
