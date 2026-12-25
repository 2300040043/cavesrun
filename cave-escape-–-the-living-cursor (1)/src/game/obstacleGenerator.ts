import * as THREE from 'three';
import type { CoinManager } from './coinManager';
import { getMapConfig } from './mapConfiguration';
import type { ParticlePool } from './particlePool';
import type { PBRMaterialMaps, ProceduralTextureSet } from './textures';
import { CAVE_CEILING_Y, CAVE_FLOOR_Y, type MapId, PLAYABLE_BOTTOM, PLAYABLE_TOP } from './types';

export type ObstacleKind =
  | 'ceilingSpike'
  | 'floorSpike'
  | 'midBarrier'
  | 'movingBarrier'
  | 'fallingRock';

export interface ActiveObstacle {
  active: boolean;
  kind: ObstacleKind;
  mapId: MapId;
  group: THREE.Group;
  x: number;
  y: number;
  halfW: number;
  halfH: number;
  baseY: number;
  ampY: number;
  freq: number;
  phase: number;
  fallingTriggered: boolean;
  warningTimer: number;
  fallVelY: number;
  dustTimer: number;
  nearMissAwarded: boolean;
  warningRing: THREE.Mesh;
  visualGroup: THREE.Group;
  // Pre-allocated pooled sub-meshes — zero new THREE.Mesh allocations or GC churn during runs
  baseMesh: THREE.Mesh;
  shaftMesh: THREE.Mesh;
  tipMesh: THREE.Mesh;
  collarMesh: THREE.Mesh;
  spurLeftMesh: THREE.Mesh;
  spurRightMesh: THREE.Mesh;
  railMesh: THREE.Mesh;
  boulderMesh: THREE.Mesh;
}

export interface ActiveCrystal {
  active: boolean;
  group: THREE.Group;
  x: number;
  y: number;
  bobPhase: number;
  outerMat: THREE.MeshPhysicalMaterial;
  coreMat: THREE.MeshBasicMaterial;
}

export interface NearestThreat {
  found: boolean;
  dx: number;
  dy: number;
  dangerClose: boolean;
}

const OBSTACLE_POOL = 22;
const CRYSTAL_POOL = 20;

function ensureUV2(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  if (geo.attributes.uv && !geo.attributes.uv2) {
    geo.setAttribute('uv2', geo.attributes.uv.clone());
  }
  return geo;
}

/** Natural displaced rock/stalagmite spike geometry so consecutive hazards never look identical. */
function createSculptedSpikeGeo(baseR: number, height: number, radialSegs: number, seed: number): THREE.BufferGeometry {
  const geo = new THREE.ConeGeometry(baseR, height, radialSegs, 5);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const hNorm = (y + height * 0.5) / height; // 0 base -> 1 tip
    const taperMask = (1 - hNorm) * 0.92;
    const ridge =
      Math.sin(Math.atan2(z, x) * 3 + seed + hNorm * 3.8) * 0.14 +
      Math.cos(y * 2.4 + seed * 1.3) * 0.08;
    const scale = 1 + ridge * taperMask;
    const bendX = Math.sin(hNorm * Math.PI + seed) * 0.06 * hNorm;
    pos.setXYZ(i, x * scale + bendX, y, z * scale);
  }
  geo.computeVertexNormals();
  return ensureUV2(geo);
}

/** Displaced natural irregular boulder geometry for falling rocks and mid barriers. */
function createSculptedBoulderGeo(radius: number, seed: number): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(radius, 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const n =
      1 +
      Math.sin(x * 2.1 + seed) * Math.cos(z * 2.3 + seed * 0.7) * 0.18 +
      Math.sin(y * 2.9 - x * 1.6 + seed * 1.4) * 0.11;
    pos.setXYZ(i, x * n, y * n * 1.08, z * n);
  }
  geo.computeVertexNormals();
  return ensureUV2(geo);
}

/** Bevelled hexagonal faceted natural crystal prism. */
function createFacetedCrystalGeo(radius: number, height: number): THREE.BufferGeometry {
  const pts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(radius * 0.95, height * 0.1),
    new THREE.Vector2(radius, height * 0.65),
    new THREE.Vector2(radius * 0.35, height * 0.94),
    new THREE.Vector2(0, height),
  ];
  const geo = new THREE.LatheGeometry(pts, 6);
  geo.translate(0, -height * 0.5, 0);
  geo.computeVertexNormals();
  return ensureUV2(geo);
}

/**
 * Procedural obstacle & crystal generator supporting all 10 unique maps.
 * Every obstacle uses multi-part sculpted PBR geometry mapped with normal/roughness/AO
 * textures so hazards look genuinely forged from their cave environment.
 * Preserves exact collision hitboxes and safe CoinManager coordination.
 */
export class ObstacleGenerator {
  public readonly group = new THREE.Group();
  private readonly obstacles: ActiveObstacle[] = [];
  private readonly crystals: ActiveCrystal[] = [];
  private readonly particlePool: ParticlePool;
  private readonly coinManager: CoinManager;

  // Varied sculpted geometry pools so consecutive obstacles look organic & non-repetitive
  private readonly spikeVariants: THREE.BufferGeometry[];
  private readonly spikeBaseVariants: THREE.BufferGeometry[];
  private readonly boulderVariants: THREE.BufferGeometry[];
  private readonly tipShardGeo: THREE.BufferGeometry;
  private readonly templeBlockGeo: THREE.BufferGeometry;
  private readonly collarRingGeo: THREE.BufferGeometry;
  private readonly warningRingGeo: THREE.BufferGeometry;
  private readonly railGeo: THREE.BufferGeometry;
  private readonly crystalOuterGeo: THREE.BufferGeometry;
  private readonly crystalCoreGeo: THREE.BufferGeometry;

  private readonly textures: ProceduralTextureSet;
  private readonly mapBaseMats: Partial<Record<MapId, THREE.MeshStandardMaterial>> = {};
  private readonly mapTipMats: Partial<Record<MapId, THREE.MeshPhysicalMaterial>> = {};
  private readonly warningMat: THREE.MeshBasicMaterial;
  private readonly railMat: THREE.MeshStandardMaterial;

  private spawnDistanceLeft = 10;
  private lastGapY = 0;
  private lastPattern = -1;
  private patternCount = 0;
  private variantSeq = 0;
  private readonly threat: NearestThreat = { found: false, dx: 99, dy: 0, dangerClose: false };

  constructor(
    scene: THREE.Scene,
    particlePool: ParticlePool,
    coinManager: CoinManager,
    textures: ProceduralTextureSet,
    initialMap: MapId = 'crystal'
  ) {
    this.particlePool = particlePool;
    this.coinManager = coinManager;
    this.textures = textures;
    scene.add(this.group);

    this.spikeVariants = [
      createSculptedSpikeGeo(0.76, 2.05, 10, 1.3),
      createSculptedSpikeGeo(0.72, 2.05, 9, 4.9),
      createSculptedSpikeGeo(0.78, 2.05, 8, 8.7),
    ];
    this.spikeBaseVariants = [
      createSculptedBoulderGeo(0.95, 2.2),
      createSculptedBoulderGeo(0.92, 7.6),
    ];
    this.boulderVariants = [
      createSculptedBoulderGeo(0.88, 1.8),
      createSculptedBoulderGeo(0.86, 5.4),
      createSculptedBoulderGeo(0.9, 9.1),
    ];
    this.tipShardGeo = createFacetedCrystalGeo(0.32, 0.92);
    this.templeBlockGeo = ensureUV2(new THREE.BoxGeometry(1.18, 0.95, 1.18));
    this.collarRingGeo = ensureUV2(new THREE.TorusGeometry(0.6, 0.1, 8, 18));
    this.warningRingGeo = new THREE.RingGeometry(0.55, 0.88, 20);
    this.warningRingGeo.rotateX(Math.PI / 2);
    this.railGeo = new THREE.BoxGeometry(0.14, 1.0, 0.14);
    this.crystalOuterGeo = createFacetedCrystalGeo(0.46, 1.48);
    this.crystalCoreGeo = createFacetedCrystalGeo(0.22, 0.78);

    this.ensureMapMaterials(initialMap);

    this.warningMat = new THREE.MeshBasicMaterial({
      color: 0xff6242,
      transparent: true,
      opacity: 0.82,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    });
    this.railMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      roughness: 0.45,
      metalness: 0.78,
      transparent: true,
      opacity: 0.52,
    });

    for (let i = 0; i < OBSTACLE_POOL; i++) {
      const root = new THREE.Group();
      root.visible = false;
      const visualGroup = new THREE.Group();
      const defaultBaseMat = this.mapBaseMats[initialMap]!;
      const defaultTipMat = this.mapTipMats[initialMap]!;

      const baseMesh = new THREE.Mesh(this.spikeBaseVariants[0], defaultBaseMat);
      baseMesh.castShadow = true;
      baseMesh.receiveShadow = true;
      baseMesh.visible = false;
      visualGroup.add(baseMesh);

      const shaftMesh = new THREE.Mesh(this.spikeVariants[0], defaultBaseMat);
      shaftMesh.castShadow = true;
      shaftMesh.receiveShadow = true;
      shaftMesh.visible = false;
      visualGroup.add(shaftMesh);

      const tipMesh = new THREE.Mesh(this.tipShardGeo, defaultTipMat);
      tipMesh.visible = false;
      visualGroup.add(tipMesh);

      const collarMesh = new THREE.Mesh(this.collarRingGeo, defaultTipMat);
      collarMesh.visible = false;
      visualGroup.add(collarMesh);

      const spurLeftMesh = new THREE.Mesh(this.tipShardGeo, defaultTipMat);
      spurLeftMesh.visible = false;
      visualGroup.add(spurLeftMesh);

      const spurRightMesh = new THREE.Mesh(this.tipShardGeo, defaultTipMat);
      spurRightMesh.visible = false;
      visualGroup.add(spurRightMesh);

      const railMesh = new THREE.Mesh(this.railGeo, this.railMat);
      railMesh.visible = false;
      visualGroup.add(railMesh);

      const boulderMesh = new THREE.Mesh(this.boulderVariants[0], defaultBaseMat);
      boulderMesh.castShadow = true;
      boulderMesh.receiveShadow = true;
      boulderMesh.visible = false;
      visualGroup.add(boulderMesh);

      const warningRing = new THREE.Mesh(this.warningRingGeo, this.warningMat);
      warningRing.visible = false;
      root.add(visualGroup);
      root.add(warningRing);
      this.group.add(root);

      this.obstacles.push({
        active: false,
        kind: 'floorSpike',
        mapId: 'crystal',
        group: root,
        x: 0,
        y: 0,
        halfW: 0.55,
        halfH: 1.5,
        baseY: 0,
        ampY: 0,
        freq: 0,
        phase: 0,
        fallingTriggered: false,
        warningTimer: 0,
        fallVelY: 0,
        dustTimer: 0,
        nearMissAwarded: false,
        warningRing,
        visualGroup,
        baseMesh,
        shaftMesh,
        tipMesh,
        collarMesh,
        spurLeftMesh,
        spurRightMesh,
        railMesh,
        boulderMesh,
      });
    }

    for (let i = 0; i < CRYSTAL_POOL; i++) {
      const cGroup = new THREE.Group();
      cGroup.visible = false;
      const outerMat = new THREE.MeshPhysicalMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.82,
        roughness: 0.08,
        metalness: 0.14,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
        transparent: true,
        opacity: 0.9,
      });
      const coreMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });

      cGroup.add(new THREE.Mesh(this.crystalOuterGeo, outerMat));
      cGroup.add(new THREE.Mesh(this.crystalCoreGeo, coreMat));
      this.group.add(cGroup);

      this.crystals.push({
        active: false,
        group: cGroup,
        x: 0,
        y: 0,
        bobPhase: i * 0.9,
        outerMat,
        coreMat,
      });
    }
  }

  public getActiveCount(): number {
    let count = 0;
    for (let i = 0; i < this.obstacles.length; i++) {
      if (this.obstacles[i].active) count++;
    }
    return count;
  }

  public reset(): void {
    for (const o of this.obstacles) {
      o.active = false;
      o.group.visible = false;
      o.warningRing.visible = false;
      o.visualGroup.rotation.set(0, 0, 0);
      this.hideObstacleMeshes(o);
    }
    for (const c of this.crystals) {
      c.active = false;
      c.group.visible = false;
    }
    this.spawnDistanceLeft = 14;
    this.lastGapY = 0;
    this.lastPattern = -1;
    this.patternCount = 0;
  }

  private hideObstacleMeshes(o: ActiveObstacle): void {
    o.baseMesh.visible = false;
    o.shaftMesh.visible = false;
    o.tipMesh.visible = false;
    o.collarMesh.visible = false;
    o.spurLeftMesh.visible = false;
    o.spurRightMesh.visible = false;
    o.railMesh.visible = false;
    o.boulderMesh.visible = false;
  }

  private getFreeObstacle(): ActiveObstacle | null {
    for (const o of this.obstacles) {
      if (!o.active) return o;
    }
    return null;
  }

  private getFreeCrystal(): ActiveCrystal | null {
    for (const c of this.crystals) {
      if (!c.active) return c;
    }
    return null;
  }

  private pickPBR(id: MapId): PBRMaterialMaps {
    switch (id) {
      case 'jungle':
      case 'ocean':
        return this.textures.mossRock;
      case 'lava':
        return this.textures.basaltRock;
      case 'frozen':
        return this.textures.glacierIce;
      case 'golden':
      case 'haunted':
        return this.textures.templeStone;
      case 'alien':
        return this.textures.xenoPlate;
      case 'galaxy':
        return this.textures.cosmicRock;
      default:
        return this.textures.strataRock;
    }
  }

  /** Lazily create and cache PBR obstacle materials for a single map on demand. */
  public ensureMapMaterials(id: MapId): void {
    if (this.mapBaseMats[id] && this.mapTipMats[id]) return;
    this.textures.ensureMapTextures(id);
    const cfg = getMapConfig(id);
    const pbr = this.pickPBR(id);

    this.mapBaseMats[id] = new THREE.MeshStandardMaterial({
      color: cfg.obstacleBaseColor,
      map: pbr.map,
      normalMap: pbr.normalMap,
      normalScale: new THREE.Vector2(1.25, 1.25),
      roughnessMap: pbr.roughnessMap,
      aoMap: pbr.aoMap,
      aoMapIntensity: 0.9,
      roughness: 1.0,
      metalness: cfg.obstacleMetalness,
    });

    const isGold = id === 'golden';
    const isIceOrCrystal = id === 'crystal' || id === 'frozen';
    this.mapTipMats[id] = new THREE.MeshPhysicalMaterial({
      color: cfg.obstacleTipColor,
      ...(isGold ? { map: this.textures.goldMetal.map } : {}),
      normalMap: isGold ? this.textures.goldMetal.normalMap : this.textures.glacierIce.normalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      emissive: cfg.obstacleEmissive,
      emissiveIntensity: id === 'lava' ? 1.25 : id === 'alien' || id === 'galaxy' ? 0.85 : isGold ? 0.25 : 0.48,
      roughness: isGold ? 0.24 : isIceOrCrystal ? 0.14 : 0.34,
      metalness: isGold ? 0.92 : id === 'alien' ? 0.45 : 0.18,
      clearcoat: isIceOrCrystal ? 1.0 : isGold ? 0.35 : 0.55,
      clearcoatRoughness: 0.08,
      transparent: isIceOrCrystal,
      opacity: isIceOrCrystal ? 0.9 : 1.0,
    });
  }

  /** Zero-allocation visual reconfiguration using pre-pooled child meshes. */
  private buildObstacleVisual(o: ActiveObstacle, kind: ObstacleKind, mapId: MapId, height: number): void {
    this.hideObstacleMeshes(o);
    o.visualGroup.rotation.set(0, 0, 0);
    this.ensureMapMaterials(mapId);

    const vIdx = this.variantSeq++;
    const baseMat = this.mapBaseMats[mapId]!;
    const tipMat = this.mapTipMats[mapId]!;
    const spikeGeo = this.spikeVariants[vIdx % this.spikeVariants.length];
    const baseRockGeo = this.spikeBaseVariants[vIdx % this.spikeBaseVariants.length];
    const boulderGeo = this.boulderVariants[vIdx % this.boulderVariants.length];
    const yaw = (vIdx * 1.37) % (Math.PI * 2);

    if (kind === 'floorSpike' || kind === 'ceilingSpike') {
      const isCeiling = kind === 'ceilingSpike';
      const dir = isCeiling ? -1 : 1;

      const useBlock = mapId === 'golden' || mapId === 'haunted' || mapId === 'alien';
      o.baseMesh.geometry = useBlock ? this.templeBlockGeo : baseRockGeo;
      o.baseMesh.material = baseMat;
      o.baseMesh.position.set(0, -dir * (height * 0.5 - 0.34), 0);
      o.baseMesh.rotation.set(0, useBlock ? 0 : yaw, 0);
      o.baseMesh.scale.set(1.05, useBlock ? 0.8 : 0.62, 1.05);
      o.baseMesh.castShadow = true;
      o.baseMesh.receiveShadow = true;
      o.baseMesh.visible = true;

      o.shaftMesh.geometry = spikeGeo;
      o.shaftMesh.material = baseMat;
      o.shaftMesh.position.set(0, 0, 0);
      o.shaftMesh.scale.set(0.96, (height * 0.88) / 2.05, 0.96);
      o.shaftMesh.rotation.set(0, yaw, isCeiling ? Math.PI : 0);
      o.shaftMesh.castShadow = true;
      o.shaftMesh.receiveShadow = true;
      o.shaftMesh.visible = true;

      o.tipMesh.geometry = this.tipShardGeo;
      o.tipMesh.material = tipMat;
      o.tipMesh.position.set(0, dir * (height * 0.42), 0);
      o.tipMesh.rotation.set(0, yaw + 0.5, isCeiling ? Math.PI : 0);
      o.tipMesh.scale.set(1, 1, 1);
      o.tipMesh.visible = true;

      if (mapId === 'jungle' || mapId === 'alien' || mapId === 'galaxy') {
        o.collarMesh.material = tipMat;
        o.collarMesh.position.set(0, -dir * height * 0.08, 0);
        o.collarMesh.rotation.set(Math.PI / 2, 0, 0);
        o.collarMesh.scale.setScalar(0.86);
        o.collarMesh.visible = true;

        o.spurLeftMesh.material = tipMat;
        o.spurLeftMesh.position.set(-0.52, -dir * height * 0.14, 0.16);
        o.spurLeftMesh.rotation.set(0, 0, isCeiling ? Math.PI - 0.48 : 0.48);
        o.spurLeftMesh.scale.setScalar(0.66);
        o.spurLeftMesh.visible = true;

        o.spurRightMesh.material = tipMat;
        o.spurRightMesh.position.set(0.52, -dir * height * 0.14, 0.16);
        o.spurRightMesh.rotation.set(0, 0, isCeiling ? Math.PI + 0.48 : -0.48);
        o.spurRightMesh.scale.setScalar(0.66);
        o.spurRightMesh.visible = true;
      } else if (mapId === 'crystal' || mapId === 'frozen' || mapId === 'shadow' || mapId === 'ocean') {
        o.spurLeftMesh.material = tipMat;
        o.spurLeftMesh.position.set(-0.45, -dir * height * 0.15, 0.14);
        o.spurLeftMesh.rotation.set(0, 0, isCeiling ? Math.PI - 0.42 : 0.42);
        o.spurLeftMesh.scale.set(0.75, 1.12, 0.75);
        o.spurLeftMesh.visible = true;

        o.spurRightMesh.material = tipMat;
        o.spurRightMesh.position.set(0.45, -dir * height * 0.15, 0.14);
        o.spurRightMesh.rotation.set(0, 0, isCeiling ? Math.PI + 0.42 : -0.42);
        o.spurRightMesh.scale.set(0.75, 1.12, 0.75);
        o.spurRightMesh.visible = true;
      } else if (mapId === 'golden' || mapId === 'haunted') {
        o.collarMesh.material = tipMat;
        o.collarMesh.position.set(0, -dir * (height * 0.25), 0);
        o.collarMesh.rotation.set(Math.PI / 2, 0, 0);
        o.collarMesh.scale.setScalar(1.05);
        o.collarMesh.visible = true;
      } else if (mapId === 'lava') {
        o.collarMesh.material = tipMat;
        o.collarMesh.position.set(0, -dir * (height * 0.06), 0);
        o.collarMesh.rotation.set(Math.PI / 2, 0, 0);
        o.collarMesh.scale.setScalar(0.92);
        o.collarMesh.visible = true;
      }
    } else if (kind === 'midBarrier' || kind === 'movingBarrier') {
      // Reuse shaftMesh as top cone, baseMesh as bottom cone
      o.shaftMesh.geometry = spikeGeo;
      o.shaftMesh.material = tipMat;
      o.shaftMesh.position.set(0, height * 0.25, 0);
      o.shaftMesh.rotation.set(0, yaw, 0);
      o.shaftMesh.scale.set(0.74, (height * 0.52) / 2.05, 0.74);
      o.shaftMesh.castShadow = true;
      o.shaftMesh.receiveShadow = false;
      o.shaftMesh.visible = true;

      o.baseMesh.geometry = spikeGeo;
      o.baseMesh.material = tipMat;
      o.baseMesh.position.set(0, -height * 0.25, 0);
      o.baseMesh.rotation.set(0, -yaw, Math.PI);
      o.baseMesh.scale.set(0.74, (height * 0.52) / 2.05, 0.74);
      o.baseMesh.castShadow = true;
      o.baseMesh.receiveShadow = false;
      o.baseMesh.visible = true;

      o.boulderMesh.geometry = mapId === 'golden' ? this.templeBlockGeo : boulderGeo;
      o.boulderMesh.material = baseMat;
      o.boulderMesh.position.set(0, 0, 0);
      o.boulderMesh.rotation.set(yaw * 0.2, yaw, 0.2);
      o.boulderMesh.scale.set(0.76, 0.76, 0.76);
      o.boulderMesh.castShadow = true;
      o.boulderMesh.receiveShadow = true;
      o.boulderMesh.visible = true;

      o.collarMesh.material = tipMat;
      o.collarMesh.position.set(0, 0, 0);
      o.collarMesh.rotation.set(Math.PI / 2, 0, 0);
      o.collarMesh.scale.setScalar(1.05);
      o.collarMesh.visible = true;

      if (kind === 'movingBarrier') {
        o.railMesh.position.set(0, 0, -0.35);
        o.railMesh.scale.set(1, 5.4, 1);
        o.railMesh.visible = true;
      }
    } else {
      o.boulderMesh.geometry = boulderGeo;
      o.boulderMesh.material = baseMat;
      o.boulderMesh.position.set(0, 0, 0);
      o.boulderMesh.rotation.set(yaw, yaw * 0.5, 0);
      o.boulderMesh.scale.set(0.95, 1.05, 0.95);
      o.boulderMesh.castShadow = true;
      o.boulderMesh.receiveShadow = true;
      o.boulderMesh.visible = true;

      o.tipMesh.geometry = this.tipShardGeo;
      o.tipMesh.material = tipMat;
      o.tipMesh.position.set(0, -0.78, 0);
      o.tipMesh.rotation.set(0, 0, Math.PI);
      o.tipMesh.scale.set(1.18, 0.85, 1.18);
      o.tipMesh.visible = true;
    }
  }

  private spawnSpike(kind: 'floorSpike' | 'ceilingSpike', x: number, height: number, mapId: MapId): void {
    const o = this.getFreeObstacle();
    if (!o) return;
    o.active = true;
    o.kind = kind;
    o.mapId = mapId;
    o.x = x;
    o.halfW = 0.56;
    o.halfH = height * 0.46;
    o.y = kind === 'ceilingSpike' ? CAVE_CEILING_Y - height * 0.5 : CAVE_FLOOR_Y + height * 0.5;
    o.baseY = o.y;
    o.ampY = 0;
    o.freq = 0;
    o.phase = 0;
    o.fallingTriggered = false;
    o.warningTimer = 0;
    o.fallVelY = 0;
    o.dustTimer = 0;
    o.nearMissAwarded = false;
    o.warningRing.visible = false;
    this.buildObstacleVisual(o, kind, mapId, height);
    o.group.position.set(o.x, o.y, 0);
    o.group.rotation.set(0, 0, 0);
    o.group.visible = true;
  }

  private spawnMidBarrier(x: number, y: number, height: number, mapId: MapId, moving: boolean, ampY = 1.6, freq = 1.8): void {
    const o = this.getFreeObstacle();
    if (!o) return;
    o.active = true;
    o.kind = moving ? 'movingBarrier' : 'midBarrier';
    o.mapId = mapId;
    o.x = x;
    o.y = y;
    o.baseY = y;
    o.halfW = 0.55;
    o.halfH = height * 0.44;
    o.ampY = moving ? ampY : 0;
    o.freq = moving ? freq : 0;
    o.phase = Math.random() * Math.PI * 2;
    o.fallingTriggered = false;
    o.warningTimer = 0;
    o.fallVelY = 0;
    o.dustTimer = 0;
    o.nearMissAwarded = false;
    o.warningRing.visible = false;
    this.buildObstacleVisual(o, o.kind, mapId, height);
    o.group.position.set(o.x, o.y, 0);
    o.group.rotation.set(0, 0, 0);
    o.group.visible = true;
  }

  private spawnFallingRock(x: number, mapId: MapId): void {
    const o = this.getFreeObstacle();
    if (!o) return;
    o.active = true;
    o.kind = 'fallingRock';
    o.mapId = mapId;
    o.x = x;
    o.y = CAVE_CEILING_Y - 0.85;
    o.baseY = o.y;
    o.halfW = 0.72;
    o.halfH = 0.78;
    o.ampY = 0;
    o.freq = 0;
    o.phase = 0;
    o.fallingTriggered = false;
    o.warningTimer = 0.42;
    o.fallVelY = 0;
    o.dustTimer = 0;
    o.nearMissAwarded = false;
    o.warningRing.visible = true;
    o.warningRing.position.set(0, -1.05, 0);
    this.buildObstacleVisual(o, 'fallingRock', mapId, 1.8);
    o.group.position.set(o.x, o.y, 0);
    o.group.rotation.set(0, 0, 0);
    o.group.visible = true;
  }

  private spawnCrystalArc(startX: number, centerY: number, count: number, mapId: MapId, arcSpread = 0.55): void {
    const cfg = getMapConfig(mapId);
    for (let i = 0; i < count; i++) {
      const c = this.getFreeCrystal();
      if (!c) return;
      c.active = true;
      c.x = startX + i * 1.85;
      const t = count > 1 ? i / (count - 1) : 0.5;
      const curve = Math.sin(t * Math.PI) * arcSpread;
      c.y = THREE.MathUtils.clamp(centerY + curve, PLAYABLE_BOTTOM + 0.65, PLAYABLE_TOP - 0.65);
      c.bobPhase = i * 0.7 + Math.random();
      c.outerMat.color.setHex(cfg.crystalColorHex);
      c.outerMat.emissive.setHex(cfg.crystalEmissiveHex);
      c.coreMat.color.setHex(cfg.crystalCoreHex);
      c.group.position.set(c.x, c.y, 0);
      c.group.scale.setScalar(1);
      c.group.visible = true;
    }
  }

  private spawnPattern(
    spawnX: number,
    difficulty: number,
    difficultyLevel: number,
    speedMultiplier: number,
    mapId: MapId
  ): void {
    // Keep vertical clearance physically fair at every speed (authoritative 0.8x..2.2x range)
    const speedNorm = THREE.MathUtils.clamp((speedMultiplier - 0.8) / 1.4, 0, 1);
    const gapSize = THREE.MathUtils.lerp(5.1, 3.45, difficulty);
    const totalSpan = CAVE_CEILING_Y - CAVE_FLOOR_Y;

    // Scale pattern spacing slightly with speed so higher speeds feel faster per second without impossible walls
    const spacingScale = THREE.MathUtils.lerp(1.0, 1.38, speedNorm);

    // Introduce moving barriers earlier (from 500m+ / Level 2+) for thrilling high-speed depth
    const maxPattern = difficultyLevel === 1 ? 3 : difficultyLevel === 2 ? 5 : 6;
    let pattern = Math.floor(Math.random() * maxPattern);
    if (pattern === this.lastPattern) {
      pattern = (pattern + 1) % maxPattern;
    }
    this.lastPattern = pattern;
    this.patternCount++;

    if (this.patternCount <= 2) {
      pattern = this.patternCount % 2 === 0 ? 1 : 0;
    }

    const maxShift = THREE.MathUtils.lerp(2.6, 3.7, difficulty);
    const safeMin = CAVE_FLOOR_Y + gapSize * 0.5 + 1.1;
    const safeMax = CAVE_CEILING_Y - gapSize * 0.5 - 1.1;
    const rawTarget = THREE.MathUtils.randFloat(safeMin, safeMax);
    const gapY = THREE.MathUtils.clamp(
      THREE.MathUtils.clamp(rawTarget, this.lastGapY - maxShift, this.lastGapY + maxShift),
      safeMin,
      safeMax
    );
    this.lastGapY = gapY;

    const spawnCoins = Math.random() < 0.8;

    if (pattern === 0) {
      const h = THREE.MathUtils.clamp(gapY - CAVE_FLOOR_Y - gapSize * 0.42, 2.5, 5.7);
      this.spawnSpike('floorSpike', spawnX, h, mapId);
      const safeY = Math.min(PLAYABLE_TOP - 1.05, gapY + 0.55);
      if (spawnCoins) {
        this.coinManager.spawnSafeLine(spawnX + 2.6, safeY, 4, 0.25);
      }
      if (Math.random() < 0.6) {
        this.spawnCrystalArc(spawnX - 0.8, safeY, 2, mapId, 0.4);
      }
      this.spawnDistanceLeft = THREE.MathUtils.lerp(13.6, 10.6, difficulty) * spacingScale;
    } else if (pattern === 1) {
      const h = THREE.MathUtils.clamp(CAVE_CEILING_Y - gapY - gapSize * 0.42, 2.5, 5.7);
      this.spawnSpike('ceilingSpike', spawnX, h, mapId);
      const safeY = Math.max(PLAYABLE_BOTTOM + 1.05, gapY - 0.55);
      if (spawnCoins) {
        this.coinManager.spawnSafeLine(spawnX + 2.6, safeY, 4, 0.25);
      }
      if (Math.random() < 0.6) {
        this.spawnCrystalArc(spawnX - 0.8, safeY, 2, mapId, -0.4);
      }
      this.spawnDistanceLeft = THREE.MathUtils.lerp(13.6, 10.6, difficulty) * spacingScale;
    } else if (pattern === 2) {
      const bottomTop = gapY - gapSize * 0.5;
      const topBottom = gapY + gapSize * 0.5;
      const bottomH = Math.max(1.8, bottomTop - CAVE_FLOOR_Y);
      const topH = Math.max(1.8, CAVE_CEILING_Y - topBottom);
      if (bottomH + topH < totalSpan - 3.15) {
        this.spawnSpike('floorSpike', spawnX, bottomH, mapId);
        this.spawnSpike('ceilingSpike', spawnX, topH, mapId);
        if (spawnCoins) {
          this.coinManager.spawnSafeLine(spawnX + 2.8, gapY, 3, 0.35);
        } else {
          this.spawnCrystalArc(spawnX - 1.0, gapY, 2, mapId, 0);
        }
      } else {
        this.spawnSpike('floorSpike', spawnX, 4.0, mapId);
      }
      this.spawnDistanceLeft = THREE.MathUtils.lerp(15.2, 12.0, difficulty) * spacingScale;
    } else if (pattern === 3) {
      const barrierY = THREE.MathUtils.randFloat(-1.3, 1.3);
      const barrierH = THREE.MathUtils.lerp(2.6, 3.25, difficulty);
      this.spawnMidBarrier(spawnX, barrierY, barrierH, mapId, false);
      const safeSide = barrierY > 0 ? -2.7 : 2.7;
      this.coinManager.spawnSafeLine(spawnX - 1.5, safeSide, 4, 0.3);
      this.spawnDistanceLeft = THREE.MathUtils.lerp(14.5, 11.4, difficulty) * spacingScale;
    } else if (pattern === 4) {
      const amp = THREE.MathUtils.lerp(1.45, 2.25, difficulty);
      // Scale oscillation smoothly with gameplay speed so moving gates stay rhythmic and fair
      const freq = THREE.MathUtils.lerp(1.5, 2.35, difficulty) * THREE.MathUtils.lerp(1.0, 1.35, speedNorm);
      this.spawnMidBarrier(spawnX, 0, 2.55, mapId, true, amp, freq);
      this.spawnCrystalArc(spawnX + 3.2, gapY, 2, mapId, 0.3);
      this.coinManager.spawnSafeLine(spawnX + 2.4, -gapY * 0.5, 3, 0.32);
      this.spawnDistanceLeft = THREE.MathUtils.lerp(15.8, 12.4, difficulty) * spacingScale;
    } else {
      this.spawnFallingRock(spawnX, mapId);
      if (this.patternCount % 2 === 0 && difficulty > 0.35) {
        this.spawnSpike('floorSpike', spawnX + 5.6 * spacingScale, 3.1, mapId);
      }
      this.coinManager.spawnSafeLine(spawnX - 1.6, -2.05, 4, 0.35);
      this.spawnDistanceLeft = THREE.MathUtils.lerp(15.6, 12.8, difficulty) * spacingScale;
    }
  }

  public update(
    dt: number,
    scrollSpeed: number,
    difficulty: number,
    difficultyLevel: number,
    speedMultiplier: number,
    mapId: MapId,
    prevPlayerX: number,
    playerX: number,
    prevPlayerY: number,
    playerY: number,
    isPlaying: boolean,
    onWarning: () => void,
    onCollectCrystal: (x: number, y: number, colorHex: number) => void,
    onNearMiss: () => void
  ): { hit: boolean; hitX: number; hitY: number; threat: NearestThreat } {
    const dx = scrollSpeed * dt;
    let hit = false;
    let hitX = 0;
    let hitY = 0;
    const threat = this.threat;
    threat.found = false;
    threat.dx = 99;
    threat.dy = 0;
    threat.dangerClose = false;

    if (isPlaying) {
      this.spawnDistanceLeft -= dx;
      if (this.spawnDistanceLeft <= 0) {
        this.spawnPattern(32, difficulty, difficultyLevel, speedMultiplier, mapId);
      }
    }

    const pRadius = 0.65;
    const pHalfW = pRadius;
    const pHalfH = pRadius;
    const nearMissMargin = 0.85;
    const fallWarnX = THREE.MathUtils.lerp(18.0, 24.5, THREE.MathUtils.clamp((speedMultiplier - 0.8) / 1.4, 0, 1));

    for (let i = 0; i < this.obstacles.length; i++) {
      const o = this.obstacles[i];
      if (!o.active) continue;

      const prevX = o.x;
      const prevY = o.y;
      o.x -= dx;
      if (o.x < -19) {
        o.active = false;
        o.group.visible = false;
        o.warningRing.visible = false;
        continue;
      }

      if (o.kind === 'movingBarrier') {
        o.phase += dt * o.freq;
        o.y = THREE.MathUtils.clamp(
          o.baseY + Math.sin(o.phase) * o.ampY,
          PLAYABLE_BOTTOM + o.halfH + 0.2,
          PLAYABLE_TOP - o.halfH - 0.2
        );
      } else if (o.kind === 'fallingRock') {
        if (!o.fallingTriggered && o.x < fallWarnX) {
          o.fallingTriggered = true;
          o.warningTimer = Math.max(0.3, 0.52 / Math.sqrt(Math.max(0.8, speedMultiplier)));
          onWarning();
        }
        if (o.fallingTriggered) {
          if (o.warningTimer > 0) {
            o.warningTimer -= dt;
            o.warningRing.scale.setScalar(1 + Math.sin(o.warningTimer * 28) * 0.25);
            o.dustTimer -= dt;
            if (o.dustTimer <= 0) {
              o.dustTimer = 0.08;
              this.particlePool.spawnDust(o.x, o.y - 0.9, 0, getMapConfig(o.mapId).obstacleTipColor);
            }
          } else {
            o.warningRing.visible = false;
            o.fallVelY -= 15.5 * Math.max(0.8, speedMultiplier) * dt;
            o.y += o.fallVelY * dt;
            o.visualGroup.rotation.z += dt * 2.4;
            if (o.y < CAVE_FLOOR_Y + 0.65) {
              o.y = CAVE_FLOOR_Y + 0.65;
              o.fallVelY = 0;
            }
          }
        }
      }

      o.group.position.set(o.x, o.y, 0);

      const relX = o.x - playerX;
      if (relX > -1.0 && relX < 18 && relX < threat.dx) {
        threat.found = true;
        threat.dx = relX;
        threat.dy = o.y - playerY;
      }
      if (isPlaying && relX > -0.2 && relX < 7.8 && Math.abs(o.y - playerY) < o.halfH + 1.95) {
        threat.dangerClose = true;
      }

      if (isPlaying && !hit) {
        const effHalfW = o.kind === 'floorSpike' || o.kind === 'ceilingSpike' ? o.halfW * 0.72 : o.halfW;
        // Fast broadphase covering full swept horizontal interval for BOTH obstacle and player
        const minPX = Math.min(prevPlayerX, playerX);
        const maxPX = Math.max(prevPlayerX, playerX);
        const minOX = Math.min(prevX, o.x) - effHalfW - pHalfW - 0.15;
        const maxOX = Math.max(prevX, o.x) + effHalfW + pHalfW + 0.15;
        if (maxPX >= minOX && minPX <= maxOX) {
          const travelDist =
            Math.abs(prevX - o.x) +
            Math.abs(playerX - prevPlayerX) +
            Math.abs(playerY - prevPlayerY) +
            Math.abs(o.y - prevY);
          const steps = Math.max(1, Math.min(12, Math.ceil(travelDist / 0.32)));

          for (let s = 0; s <= steps; s++) {
            const t = steps === 0 ? 1 : s / steps;
            const ox = THREE.MathUtils.lerp(prevX, o.x, t);
            const oy = THREE.MathUtils.lerp(prevY, o.y, t);
            const px = THREE.MathUtils.lerp(prevPlayerX, playerX, t);
            const py = THREE.MathUtils.lerp(prevPlayerY, playerY, t);
            const absX = Math.abs(ox - px);
            const absY = Math.abs(oy - py);

            if (o.kind === 'floorSpike' || o.kind === 'ceilingSpike') {
              if (absY < o.halfH + pHalfH && absX < effHalfW + pHalfW) {
                const distFromTip =
                  o.kind === 'floorSpike'
                    ? Math.max(0, oy + o.halfH - (py - pHalfH)) / (o.halfH * 2)
                    : Math.max(0, py + pHalfH - (oy - o.halfH)) / (o.halfH * 2);
                const widthAtHeight = THREE.MathUtils.lerp(0.18, o.halfW * 0.92, THREE.MathUtils.clamp(distFromTip, 0, 1));
                if (absX < widthAtHeight + pHalfW * 0.78) {
                  hit = true;
                  hitX = (px + ox) * 0.5;
                  hitY = (py + oy) * 0.5;
                  break;
                }
              }
            } else {
              if (absX < effHalfW + pHalfW * 0.82 && absY < o.halfH + pHalfH * 0.86) {
                hit = true;
                hitX = (px + ox) * 0.5;
                hitY = (py + oy) * 0.5;
                break;
              }
            }
          }
        }

        if (!hit && !o.nearMissAwarded && o.x < playerX - 0.55) {
          o.nearMissAwarded = true;
          const dyEdge = Math.abs(o.y - playerY) - (o.halfH + pHalfH);
          if (dyEdge > 0 && dyEdge < nearMissMargin) {
            onNearMiss();
          }
        }
      }
    }

    for (let i = 0; i < this.crystals.length; i++) {
      const c = this.crystals[i];
      if (!c.active) continue;
      const prevCX = c.x;
      c.x -= dx;
      if (c.x < -18) {
        c.active = false;
        c.group.visible = false;
        continue;
      }

      c.bobPhase += dt * 3.8;
      const curY = c.y + Math.sin(c.bobPhase) * 0.24;
      c.group.position.set(c.x, curY, 0);
      c.group.rotation.y += dt * 2.4;

      if (isPlaying) {
        // Swept relative closest-point segment check so crystals never miss at high speed
        const rStartX = prevCX - prevPlayerX;
        const rEndX = c.x - playerX;
        const rSegX = rStartX - rEndX;
        const t = Math.abs(rSegX) > 0.0001 ? THREE.MathUtils.clamp(rStartX / rSegX, 0, 1) : 1;
        const dxC = THREE.MathUtils.lerp(rStartX, rEndX, t);
        const closestPY = THREE.MathUtils.lerp(prevPlayerY, playerY, t);
        const distSq = dxC * dxC + (curY - closestPY) * (curY - closestPY);
        if (distSq < 2.25) {
          c.active = false;
          c.group.visible = false;
          onCollectCrystal(c.x, curY, c.outerMat.color.getHex());
        }
      }
    }

    return { hit, hitX, hitY, threat };
  }

  public dispose(): void {
    this.spikeVariants.forEach((g) => g.dispose());
    this.spikeBaseVariants.forEach((g) => g.dispose());
    this.boulderVariants.forEach((g) => g.dispose());
    this.tipShardGeo.dispose();
    this.templeBlockGeo.dispose();
    this.collarRingGeo.dispose();
    this.warningRingGeo.dispose();
    this.railGeo.dispose();
    this.crystalOuterGeo.dispose();
    this.crystalCoreGeo.dispose();
    this.warningMat.dispose();
    this.railMat.dispose();
    Object.values(this.mapBaseMats).forEach((m) => m?.dispose());
    Object.values(this.mapTipMats).forEach((m) => m?.dispose());
    for (const c of this.crystals) {
      c.outerMat.dispose();
      c.coreMat.dispose();
    }
  }
}
