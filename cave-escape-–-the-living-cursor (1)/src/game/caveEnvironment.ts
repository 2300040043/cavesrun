import * as THREE from 'three';
import { CRYSTAL_ZONE_ORDER, CRYSTAL_ZONES } from './crystalZones';
import { getMapConfig, MAP_ORDER } from './mapConfiguration';
import type { PBRMaterialMaps, ProceduralTextureSet } from './textures';
import { CAVE_CEILING_Y, CAVE_FLOOR_Y, type CrystalZoneId, type MapId } from './types';

const CHUNK_WIDTH = 18;
const CHUNK_COUNT = 8;
const PARTICLE_COUNT = 220;
const DRIP_COUNT = 16;

interface AnimatedProp {
  obj: THREE.Object3D;
  kind: 'spin' | 'sway' | 'bob' | 'flicker' | 'bubble' | 'portal' | 'mist';
  baseY: number;
  baseRotZ: number;
  baseScale: number;
  phase: number;
  speed: number;
}

interface TunnelChunk {
  index: number;
  group: THREE.Group;
  x: number;
  crystalRoot: THREE.Group | null;
  mapGroups: Partial<Record<MapId, THREE.Group>>;
  crystalZoneGroups: Partial<Record<CrystalZoneId, THREE.Group>>;
  animated: AnimatedProp[];
}

interface WaterDrip {
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  vy: number;
  delay: number;
}

const _cA = new THREE.Color();
const _cB = new THREE.Color();

/** Deterministic pseudo-random helper for consistent sculpted organic geometry. */
function hash1(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/** Ensures uv2 exists so Three.js MeshStandardMaterial.aoMap renders properly. */
function ensureUV2(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  if (geo.attributes.uv && !geo.attributes.uv2) {
    geo.setAttribute('uv2', geo.attributes.uv.clone());
  }
  return geo;
}

/** Multi-octave organic FBM displacement for realistic non-repetitive cave rock. */
function organicRockNoise(x: number, y: number, z: number, seed: number): number {
  return (
    Math.sin(x * 0.42 + seed) * Math.cos(z * 0.48 + seed * 0.6) * 0.46 +
    Math.sin((x + z) * 0.91 - seed * 0.4) * 0.24 +
    Math.cos((y * 1.15 - x * 0.72) + seed * 1.3) * 0.19 +
    Math.sin((x * 1.85 + z * 1.65) + seed * 2.1) * 0.09
  );
}

/** High-detail irregular rocky boulder / outcrop geometry. */
function createSculptedRockGeo(radius: number, seed: number, detail = 2, flattenY = 0.75): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(radius, detail);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const n = 1 + organicRockNoise(x * 1.2, y * 1.2, z * 1.2, seed) * 0.34;
    const strata = Math.sin(y * 3.8 + seed) * 0.06;
    pos.setXYZ(i, x * (n + strata), y * (n * flattenY), z * n);
  }
  geo.computeVertexNormals();
  return ensureUV2(geo);
}

/** Irregular sculpted floor or ceiling cavern slab with overhanging stratified ledges. */
function createSculptedSlabGeo(
  width: number,
  height: number,
  depth: number,
  seed: number,
  isCeiling: boolean
): THREE.BufferGeometry {
  const geo = new THREE.BoxGeometry(width, height, depth, 14, 4, 8);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const seamFade = Math.min(1, (width * 0.5 - Math.abs(x)) / 1.8); // Blend smoothly at chunk edges
    const n = organicRockNoise(x, y, z, seed);
    const shelf = Math.sin((x + seed) * 0.34) * 0.32 * seamFade;
    const isInner = (isCeiling && y < -height * 0.25) || (!isCeiling && y > height * 0.25);
    if (isInner) {
      // Sculpt natural rocky ridges without dropping into the safe flight corridor
      const amp = z < -1.5 ? 1.15 : 0.42;
      pos.setY(i, y + (n * amp + shelf) * (0.35 + 0.65 * seamFade));
    } else {
      pos.setY(i, y + n * 0.16);
    }
    if (z > depth * 0.3) {
      pos.setZ(i, z + n * 0.35 * seamFade);
    }
  }
  geo.computeVertexNormals();
  return ensureUV2(geo);
}

/** Deep irregular cavern rear wall with recessed grotto pockets & rock ribs. */
function createSculptedWallGeo(width: number, height: number, seed: number): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(width, height, 14, 10);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const seamFade = Math.min(1, (width * 0.5 - Math.abs(x)) / 2.2);
    const rib = Math.cos((x + seed * 1.4) * 0.45) * 1.15;
    const n = organicRockNoise(x * 0.75, y * 0.75, 0, seed) * 1.65;
    // Slight inward curve near top & bottom to form a true enclosed arched cavern tunnel
    const archCurve = Math.pow(y / (height * 0.5), 2) * 2.4;
    pos.setZ(i, (rib + n) * (0.4 + 0.6 * seamFade) + archCurve);
  }
  geo.computeVertexNormals();
  return ensureUV2(geo);
}

/** Pointed hexagonal natural mineral crystal prism geometry. */
function createCrystalPrismGeo(radius: number, height: number): THREE.BufferGeometry {
  const pts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(radius * 0.92, 0),
    new THREE.Vector2(radius, height * 0.16),
    new THREE.Vector2(radius * 0.86, height * 0.72),
    new THREE.Vector2(radius * 0.42, height * 0.92),
    new THREE.Vector2(0, height),
  ];
  const geo = new THREE.LatheGeometry(pts, 6);
  geo.computeVertexNormals();
  return ensureUV2(geo);
}

/** Sculpted stepped classical temple column shaft via LatheGeometry. */
function createTempleColumnGeo(height: number): THREE.BufferGeometry {
  const h = height * 0.5;
  const pts = [
    new THREE.Vector2(0.0, -h),
    new THREE.Vector2(1.08, -h),
    new THREE.Vector2(1.08, -h + 0.55),
    new THREE.Vector2(0.92, -h + 0.72),
    new THREE.Vector2(0.76, -h + 1.0),
    new THREE.Vector2(0.68, 0),
    new THREE.Vector2(0.64, h - 1.1),
    new THREE.Vector2(0.86, h - 0.8),
    new THREE.Vector2(1.05, h - 0.45),
    new THREE.Vector2(1.05, h),
    new THREE.Vector2(0.0, h),
  ];
  const geo = new THREE.LatheGeometry(pts, 12);
  geo.computeVertexNormals();
  return ensureUV2(geo);
}

/** Gothic pointed stone archway geometry with bevels for Haunted Cave. */
function createGothicArchGeo(span: number, height: number, thickness: number): THREE.BufferGeometry {
  const outer = new THREE.Shape();
  const hw = span * 0.5;
  outer.moveTo(-hw - thickness, 0);
  outer.lineTo(-hw - thickness, height * 0.6);
  outer.quadraticCurveTo(-hw - thickness * 0.5, height * 0.95, 0, height + thickness * 0.55);
  outer.quadraticCurveTo(hw + thickness * 0.5, height * 0.95, hw + thickness, height * 0.6);
  outer.lineTo(hw + thickness, 0);
  outer.lineTo(hw, 0);
  outer.lineTo(hw, height * 0.56);
  outer.quadraticCurveTo(hw * 0.55, height * 0.85, 0, height);
  outer.quadraticCurveTo(-hw * 0.55, height * 0.85, -hw, height * 0.56);
  outer.lineTo(-hw, 0);
  outer.closePath();

  const geo = new THREE.ExtrudeGeometry(outer, {
    depth: 1.05,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.12,
    bevelSegments: 2,
    curveSegments: 14,
  });
  geo.center();
  return ensureUV2(geo);
}

/** Sculpted hanging root / curving vine via CatmullRomCurve3 + TubeGeometry. */
function createCurvedRootGeo(seed: number, length: number, radius: number): THREE.BufferGeometry {
  const pts: THREE.Vector3[] = [];
  const segs = 5;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    pts.push(
      new THREE.Vector3(
        Math.sin(t * 4.5 + seed) * 0.58 * t,
        -t * length,
        Math.cos(t * 3.8 + seed * 1.3) * 0.35 * t
      )
    );
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  return ensureUV2(new THREE.TubeGeometry(curve, 12, radius, 6, false));
}

/** Biomechanical arched rib for Alien Cave. */
function createAlienRibGeo(height: number, seed: number): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-1.4, -height * 0.52, 0.4),
    new THREE.Vector3(-0.3 + hash1(seed) * 0.6, -height * 0.18, -1.6),
    new THREE.Vector3(0.5 - hash1(seed + 3) * 0.7, height * 0.18, -1.3),
    new THREE.Vector3(-0.8, height * 0.52, 0.2),
  ]);
  return ensureUV2(new THREE.TubeGeometry(curve, 14, 0.42, 7, false));
}

/**
 * Naturalistic, multi-layer parallax 3D cave environment supporting all 10 unique maps.
 * Uses seamless PBR texture sets (albedo, tangent normal, roughness, AO via uv2),
 * multiple sculpted geometry variants, foreground framing silhouettes, volumetric
 * light shafts, animated waterfalls/lava/water normals, drifting mist, and water drips.
 */
export class CaveEnvironment {
  public readonly group = new THREE.Group();
  private readonly chunks: TunnelChunk[] = [];
  private readonly textures: ProceduralTextureSet;

  // Shared core PBR terrain materials (swapped & tinted per map)
  private readonly rockMat: THREE.MeshStandardMaterial;
  private readonly rockDarkMat: THREE.MeshStandardMaterial;
  private readonly liquidMat: THREE.MeshPhysicalMaterial;

  // Deep atmospheric backdrop planes (parallax nebula / cavern haze)
  private nebulaBackdrop: THREE.Mesh | null = null;
  private nebulaMat: THREE.MeshBasicMaterial | null = null;
  private readonly vistaRidgeGroup = new THREE.Group();
  private readonly vistaRidgeMat: THREE.MeshStandardMaterial;
  private readonly sceneRef: THREE.Scene;

  // Lazily created per-map specialty materials (guaranteed initialized before their build* helper runs)
  private crystalCyanMat!: THREE.MeshPhysicalMaterial;
  private crystalVioletMat!: THREE.MeshPhysicalMaterial;
  private mossMat!: THREE.MeshStandardMaterial;
  private mushroomCapMat!: THREE.MeshStandardMaterial;
  private mushroomStemMat!: THREE.MeshStandardMaterial;
  private barkMat!: THREE.MeshStandardMaterial;
  private fernMat!: THREE.MeshStandardMaterial;
  private waterfallMat?: THREE.MeshBasicMaterial;
  private readonly mistMat: THREE.MeshBasicMaterial;
  private basaltMat!: THREE.MeshStandardMaterial;
  private lavafallMat!: THREE.MeshBasicMaterial;
  private lavaCrackMat!: THREE.MeshBasicMaterial;
  private smokeMat!: THREE.MeshBasicMaterial;
  private iceWallMat!: THREE.MeshPhysicalMaterial;
  private iceSnowMat!: THREE.MeshStandardMaterial;
  private templeStoneMat!: THREE.MeshStandardMaterial;
  private goldMetalMat!: THREE.MeshStandardMaterial;
  private brazierFlameMat!: THREE.MeshBasicMaterial;
  private obsidianMat!: THREE.MeshStandardMaterial;
  private shadowGlowMat!: THREE.MeshBasicMaterial;
  private coralPinkMat!: THREE.MeshStandardMaterial;
  private coralOchreMat!: THREE.MeshStandardMaterial;
  private kelpMat!: THREE.MeshStandardMaterial;
  private oceanBubbleMat!: THREE.MeshPhysicalMaterial;
  private xenoCarapaceMat!: THREE.MeshStandardMaterial;
  private alienPodMat!: THREE.MeshPhysicalMaterial;
  private alienGlowMat!: THREE.MeshBasicMaterial;
  private ruinStoneMat!: THREE.MeshStandardMaterial;
  private cobwebMat!: THREE.MeshBasicMaterial;
  private ghostGlowMat!: THREE.MeshBasicMaterial;
  private galaxyRockMat!: THREE.MeshStandardMaterial;
  private portalCoreMat!: THREE.MeshBasicMaterial;
  private galaxyRimMat!: THREE.MeshStandardMaterial;
  private readonly shaftMat: THREE.MeshBasicMaterial;
  private readonly dripMat: THREE.MeshPhysicalMaterial;

  // Shared core & lazily constructed specialty geometries
  private readonly gRockA: THREE.BufferGeometry;
  private readonly gRockB: THREE.BufferGeometry;
  private readonly gMist: THREE.BufferGeometry;
  private gCrystalA: THREE.BufferGeometry | null = null;
  private gCrystalB: THREE.BufferGeometry | null = null;
  private gWaterfall: THREE.BufferGeometry | null = null;
  private gTempleCol: THREE.BufferGeometry | null = null;
  private gArchBlock: THREE.BufferGeometry | null = null;
  private gGoldRing: THREE.BufferGeometry | null = null;
  private gPortalRing: THREE.BufferGeometry | null = null;

  private readonly builtMaps = new Set<MapId>();
  private readonly builtCrystalZones = new Set<CrystalZoneId>();

  // Ambient dust / embers / snow / bubbles / spores
  private readonly ambientPoints: THREE.Points;
  private readonly ambientPos: Float32Array;
  private readonly ambientSpeeds: Float32Array;
  private readonly ambientDrift: Float32Array;
  private readonly ambientMat: THREE.PointsMaterial;

  // Dripping water droplets
  private readonly drips: WaterDrip[] = [];

  private activeMap: MapId = 'crystal';
  private activeCrystalZone: CrystalZoneId = 'forest';
  private particleSpeedY = 0.38;
  private elapsedTime = 0;

  private readonly disposableGeometries: THREE.BufferGeometry[] = [];
  private readonly disposableMaterials: THREE.Material[] = [];

  constructor(scene: THREE.Scene, textures: ProceduralTextureSet, initialMap: MapId = 'crystal') {
    this.sceneRef = scene;
    this.textures = textures;
    this.activeMap = initialMap;
    this.textures.ensureMapTextures(initialMap);
    scene.add(this.group);

    const cfg = getMapConfig(initialMap);
    const initialPbr = this.getPBRForMap(initialMap);

    // Primary tunnel rock materials (dynamically mapped to active map's PBR family)
    this.rockMat = new THREE.MeshStandardMaterial({
      color: cfg.rockColor,
      map: initialPbr.map,
      normalMap: initialPbr.normalMap,
      normalScale: new THREE.Vector2(1.25, 1.25),
      roughnessMap: initialPbr.roughnessMap,
      aoMap: initialPbr.aoMap,
      aoMapIntensity: 0.9,
      roughness: 1.0,
      metalness: cfg.rockMetalness,
    });
    this.rockDarkMat = new THREE.MeshStandardMaterial({
      color: cfg.rockDarkColor,
      map: initialPbr.map,
      normalMap: initialPbr.normalMap,
      normalScale: new THREE.Vector2(1.35, 1.35),
      roughnessMap: initialPbr.roughnessMap,
      aoMap: initialPbr.aoMap,
      aoMapIntensity: 1.0,
      roughness: 1.0,
      metalness: cfg.rockMetalness * 0.65,
    });
    this.liquidMat = new THREE.MeshPhysicalMaterial({
      color: cfg.floorLiquidColor,
      normalMap: textures.waterNormalMap,
      normalScale: new THREE.Vector2(0.75, 0.75),
      emissive: cfg.floorLiquidEmissive,
      emissiveIntensity: cfg.floorLiquidIntensity,
      roughness: 0.12,
      metalness: 0.18,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    });

    // Distant parallax mountain/cavern silhouettes behind the main tunnel wall
    this.vistaRidgeMat = new THREE.MeshStandardMaterial({
      color: cfg.rockDarkColor,
      roughness: 0.95,
      metalness: 0.08,
      map: initialPbr.map,
    });
    this.disposableMaterials.push(this.vistaRidgeMat);
    const ridgeGeo = createSculptedRockGeo(5.6, 88.2, 2, 1.3);
    this.disposableGeometries.push(ridgeGeo);
    for (let i = 0; i < 10; i++) {
      const m = new THREE.Mesh(ridgeGeo, this.vistaRidgeMat);
      m.position.set(-22 + i * 11, (i % 2 === 0 ? -1.8 : 2.8) + (hash1(i * 3) - 0.5) * 1.4, -18.5 - (i % 3) * 1.8);
      m.scale.set(1.3 + hash1(i) * 0.8, 1.0 + hash1(i + 7) * 0.65, 0.45);
      this.vistaRidgeGroup.add(m);
    }
    scene.add(this.vistaRidgeGroup);

    this.mistMat = new THREE.MeshBasicMaterial({
      map: textures.fogCloudMap,
      color: 0xdbeafe,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });

    // Soft volumetric light shafts slanting through cavern fissures
    this.shaftMat = new THREE.MeshBasicMaterial({
      map: textures.rayShaftMap,
      color: cfg.accentGlowHex,
      transparent: true,
      opacity: 0.14,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    this.dripMat = new THREE.MeshPhysicalMaterial({
      color: 0xdff4ff,
      roughness: 0.04,
      metalness: 0.1,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.72,
    });

    this.disposableMaterials.push(this.rockMat, this.rockDarkMat, this.liquidMat, this.mistMat, this.shaftMat, this.dripMat);

    // Core shared rock & tunnel geometries needed immediately
    this.gRockA = createSculptedRockGeo(1.4, 3.1, 2, 0.7);
    this.gRockB = createSculptedRockGeo(1.25, 11.7, 2, 0.85);
    this.gMist = new THREE.PlaneGeometry(5.6, 3.4);
    const gLiquid = new THREE.PlaneGeometry(CHUNK_WIDTH + 0.6, 12.8);
    gLiquid.rotateX(-Math.PI / 2);
    const gShaft = new THREE.PlaneGeometry(4.2, 14.2);

    this.disposableGeometries.push(this.gRockA, this.gRockB, this.gMist, gLiquid, gShaft);

    // Build 4 distinct sculpted floor/ceiling/wall variants so chunks don't visibly repeat
    const floorVariants = [0, 1, 2, 3].map((v) => createSculptedSlabGeo(CHUNK_WIDTH + 0.7, 3.4, 17, v * 5.3 + 1.1, false));
    const ceilVariants = [0, 1, 2, 3].map((v) => createSculptedSlabGeo(CHUNK_WIDTH + 0.7, 3.4, 17, v * 6.7 + 9.4, true));
    const wallVariants = [0, 1, 2, 3].map((v) => createSculptedWallGeo(CHUNK_WIDTH + 0.9, 16.5, v * 4.1 + 3.2));
    this.disposableGeometries.push(...floorVariants, ...ceilVariants, ...wallVariants);

    for (let i = 0; i < CHUNK_COUNT; i++) {
      const x = (i - 2) * CHUNK_WIDTH;
      const chunkGroup = new THREE.Group();
      chunkGroup.position.x = x;

      const floorMesh = new THREE.Mesh(floorVariants[i % 4], this.rockDarkMat);
      floorMesh.position.set(0, CAVE_FLOOR_Y - 1.65, -2.5);
      floorMesh.receiveShadow = true;
      chunkGroup.add(floorMesh);

      const ceilMesh = new THREE.Mesh(ceilVariants[(i + 2) % 4], this.rockDarkMat);
      ceilMesh.position.set(0, CAVE_CEILING_Y + 1.65, -2.5);
      ceilMesh.receiveShadow = true;
      chunkGroup.add(ceilMesh);

      const backWall = new THREE.Mesh(wallVariants[i % 4], this.rockMat);
      backWall.position.set(0, 0, -9.8);
      backWall.receiveShadow = true;
      chunkGroup.add(backWall);

      const liquid = new THREE.Mesh(gLiquid, this.liquidMat);
      liquid.position.set(0, CAVE_FLOOR_Y + 0.14, -4.0);
      liquid.receiveShadow = true;
      chunkGroup.add(liquid);

      // Sculpted mid-ground buttress rock ledges varied per chunk
      for (let r = 0; r < 2; r++) {
        const ledge = new THREE.Mesh(r % 2 === 0 ? this.gRockA : this.gRockB, this.rockDarkMat);
        const side = r === 0 ? -1 : 1;
        ledge.position.set((r - 0.5) * 8.2 + (hash1(i + r * 9) - 0.5) * 2.5, side * 5.25, -6.2 - (r % 2) * 1.4);
        ledge.scale.set(2.0 + hash1(i * 3 + r) * 0.9, 1.15 + hash1(i * 5) * 0.4, 1.25);
        ledge.rotation.set(i * 0.35, r * 1.1, (hash1(i + r) - 0.5) * 0.4);
        ledge.receiveShadow = true;
        chunkGroup.add(ledge);
      }

      // Subtle foreground camera-edge silhouette rocks (strictly outer top/bottom edge)
      if (i % 2 === 0) {
        const fgTop = new THREE.Mesh(this.gRockB, this.rockDarkMat);
        fgTop.position.set((hash1(i * 7) - 0.5) * 6, CAVE_CEILING_Y + 1.55, 5.9);
        fgTop.scale.set(1.65, 0.72, 0.85);
        fgTop.rotation.set(0.2, i * 0.8, 0.1);
        chunkGroup.add(fgTop);
      } else {
        const fgBot = new THREE.Mesh(this.gRockA, this.rockDarkMat);
        fgBot.position.set((hash1(i * 11) - 0.5) * 6, CAVE_FLOOR_Y - 1.55, 5.9);
        fgBot.scale.set(1.75, 0.7, 0.85);
        fgBot.rotation.set(-0.2, i * 0.6, -0.1);
        chunkGroup.add(fgBot);
      }

      // Soft angled volumetric light shaft on alternating chunks
      if (i % 2 === 0) {
        const shaft = new THREE.Mesh(gShaft, this.shaftMat);
        shaft.position.set((hash1(i * 13) - 0.5) * 4, 1.2, -6.6);
        shaft.rotation.z = 0.28 + (hash1(i * 4) - 0.5) * 0.16;
        chunkGroup.add(shaft);
      }

      this.group.add(chunkGroup);
      this.chunks.push({
        index: i,
        group: chunkGroup,
        x,
        crystalRoot: null,
        mapGroups: {},
        crystalZoneGroups: {},
        animated: [],
      });
    }

    // Build ONLY the initial active map at boot (Crystal starts with Forest/Lake/Bridge only)
    this.ensureMapBuilt(initialMap);

    // Ambient floating dust / embers / snow / bubbles / cosmic motes
    const pGeom = new THREE.BufferGeometry();
    this.ambientPos = new Float32Array(PARTICLE_COUNT * 3);
    this.ambientSpeeds = new Float32Array(PARTICLE_COUNT);
    this.ambientDrift = new Float32Array(PARTICLE_COUNT);
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      this.ambientPos[i * 3] = (Math.random() - 0.35) * 62;
      this.ambientPos[i * 3 + 1] = (Math.random() - 0.5) * 12;
      this.ambientPos[i * 3 + 2] = -8.5 + Math.random() * 14;
      this.ambientSpeeds[i] = 0.4 + Math.random() * 1.15;
      this.ambientDrift[i] = Math.random() * Math.PI * 2;
    }
    pGeom.setAttribute('position', new THREE.BufferAttribute(this.ambientPos, 3));
    this.disposableGeometries.push(pGeom);

    this.ambientMat = new THREE.PointsMaterial({
      color: cfg.particleColorHex,
      map: textures.particleDot,
      size: 0.24,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.disposableMaterials.push(this.ambientMat);

    this.ambientPoints = new THREE.Points(pGeom, this.ambientMat);
    this.ambientPoints.frustumCulled = false;
    scene.add(this.ambientPoints);

    // Dripping water droplets falling subtly in wet caves
    const dripGeo = new THREE.SphereGeometry(0.065, 6, 6);
    dripGeo.scale(0.65, 2.2, 0.65);
    this.disposableGeometries.push(dripGeo);
    for (let i = 0; i < DRIP_COUNT; i++) {
      const m = new THREE.Mesh(dripGeo, this.dripMat);
      const x = -10 + Math.random() * 34;
      const z = -2.2 - Math.random() * 4.5;
      m.position.set(x, CAVE_CEILING_Y - 0.2, z);
      scene.add(m);
      this.drips.push({ mesh: m, x, y: CAVE_CEILING_Y - 0.2, z, vy: 0, delay: Math.random() * 3.5 });
    }
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.disposableMaterials.push(m);
    return m;
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.disposableGeometries.push(g);
    return g;
  }

  private ensureCrystalGeos(): { cA: THREE.BufferGeometry; cB: THREE.BufferGeometry } {
    if (!this.gCrystalA) this.gCrystalA = this.trackGeo(createCrystalPrismGeo(0.46, 2.5));
    if (!this.gCrystalB) this.gCrystalB = this.trackGeo(createCrystalPrismGeo(0.32, 1.85));
    return { cA: this.gCrystalA, cB: this.gCrystalB };
  }

  private ensureCrystalMats(): void {
    if (this.crystalCyanMat) return;
    this.textures.ensureMapTextures('crystal');
    this.crystalCyanMat = this.trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x67d3ff,
        emissive: 0x0b5e8f,
        emissiveIntensity: 0.72,
        normalMap: this.textures.glacierIce.normalMap,
        normalScale: new THREE.Vector2(0.55, 0.55),
        roughness: 0.14,
        metalness: 0.12,
        clearcoat: 1.0,
        clearcoatRoughness: 0.05,
        reflectivity: 0.95,
        transparent: true,
        opacity: 0.88,
      })
    );
    this.crystalVioletMat = this.trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xab82eb,
        emissive: 0x5c24a3,
        emissiveIntensity: 0.68,
        normalMap: this.textures.glacierIce.normalMap,
        normalScale: new THREE.Vector2(0.55, 0.55),
        roughness: 0.16,
        metalness: 0.14,
        clearcoat: 1.0,
        clearcoatRoughness: 0.06,
        transparent: true,
        opacity: 0.86,
      })
    );
  }

  private getWaterfallGeo(): THREE.BufferGeometry {
    if (!this.gWaterfall) this.gWaterfall = this.trackGeo(new THREE.PlaneGeometry(2.8, 11.8));
    return this.gWaterfall;
  }

  private ensureWaterfallMat(): THREE.MeshBasicMaterial {
    if (!this.waterfallMat) {
      this.waterfallMat = this.trackMat(
        new THREE.MeshBasicMaterial({
          map: this.textures.waterfallMap,
          color: 0xc2edf7,
          transparent: true,
          opacity: 0.62,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
    }
    return this.waterfallMat;
  }

  private getTempleColGeo(): THREE.BufferGeometry {
    if (!this.gTempleCol) this.gTempleCol = this.trackGeo(createTempleColumnGeo(11.8));
    return this.gTempleCol;
  }

  private getArchBlockGeo(): THREE.BufferGeometry {
    if (!this.gArchBlock) {
      this.gArchBlock = this.trackGeo(ensureUV2(new THREE.BoxGeometry(1.2, 1.2, 1.2)));
    }
    return this.gArchBlock;
  }

  private getGoldRingGeo(): THREE.BufferGeometry {
    if (!this.gGoldRing) {
      const geo = new THREE.TorusGeometry(0.76, 0.08, 10, 24);
      geo.rotateX(Math.PI / 2);
      this.gGoldRing = this.trackGeo(geo);
    }
    return this.gGoldRing;
  }

  private getPortalRingGeo(): THREE.BufferGeometry {
    if (!this.gPortalRing) this.gPortalRing = this.trackGeo(new THREE.TorusGeometry(2.7, 0.18, 12, 32));
    return this.gPortalRing;
  }

  private ensureTempleStoneMat(): THREE.MeshStandardMaterial {
    if (!this.templeStoneMat) {
      this.templeStoneMat = this.trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xa68f68,
          map: this.textures.templeStone.map,
          normalMap: this.textures.templeStone.normalMap,
          normalScale: new THREE.Vector2(1.4, 1.4),
          roughnessMap: this.textures.templeStone.roughnessMap,
          aoMap: this.textures.templeStone.aoMap,
          aoMapIntensity: 0.95,
          roughness: 1.0,
          metalness: 0.08,
        })
      );
    }
    return this.templeStoneMat;
  }

  public ensureCrystalZoneBuilt(zoneId: CrystalZoneId): void {
    if (this.builtCrystalZones.has(zoneId)) return;
    this.ensureMapBuilt('crystal');
    if (this.builtCrystalZones.has(zoneId)) return;

    this.ensureCrystalMats();
    const { cA, cB } = this.ensureCrystalGeos();
    if (zoneId === 'ruins') {
      this.textures.ensureTempleAndWaterfall();
      this.ensureTempleStoneMat();
    } else if (zoneId === 'waterfall') {
      this.textures.ensureTempleAndWaterfall();
      this.ensureWaterfallMat();
    }

    for (const chunk of this.chunks) {
      const root = chunk.crystalRoot;
      if (!root || chunk.crystalZoneGroups[zoneId]) continue;
      let zg: THREE.Group;
      if (zoneId === 'forest') {
        zg = this.buildCrystal(chunk.index, cA, cB, this.gRockA, chunk.animated);
      } else if (zoneId === 'lake') {
        zg = this.buildCrystalLake(chunk.index, cA, cB, this.gRockA, this.gMist, chunk.animated);
      } else if (zoneId === 'bridge') {
        zg = this.buildCrystalBridge(chunk.index, cA, cB, this.getArchBlockGeo(), this.getTempleColGeo(), this.gRockA);
      } else if (zoneId === 'ruins') {
        zg = this.buildCrystalRuins(chunk.index, cA, cB, this.getTempleColGeo(), this.getArchBlockGeo(), this.gMist, chunk.animated);
      } else if (zoneId === 'tunnel') {
        zg = this.buildCrystalTunnel(chunk.index, cA, cB, this.getPortalRingGeo());
      } else if (zoneId === 'chamber') {
        zg = this.buildCrystalChamber(chunk.index, cA, cB, this.gRockA, this.gMist, chunk.animated);
      } else if (zoneId === 'waterfall') {
        zg = this.buildCrystalWaterfall(chunk.index, cA, cB, this.getWaterfallGeo(), this.gMist, chunk.animated);
      } else {
        zg = this.buildCrystalValley(chunk.index, cA, cB, this.gRockA);
      }
      zg.visible = this.activeMap === 'crystal' && zoneId === this.activeCrystalZone;
      chunk.crystalZoneGroups[zoneId] = zg;
      root.add(zg);
    }

    this.builtCrystalZones.add(zoneId);
  }

  public prewarmCrystalZones(): void {
    this.ensureMapLoaded('crystal');
    for (const zId of CRYSTAL_ZONE_ORDER) {
      this.ensureCrystalZoneBuilt(zId);
    }
  }

  public ensureMapLoaded(mapId: MapId): void {
    this.textures.ensureMapTextures(mapId);
    this.ensureMapBuilt(mapId);
  }

  private ensureMapBuilt(mapId: MapId): void {
    if (this.builtMaps.has(mapId)) return;
    this.textures.ensureMapTextures(mapId);

    if (mapId === 'crystal') {
      this.ensureCrystalMats();
      const { cA, cB } = this.ensureCrystalGeos();
      for (const chunk of this.chunks) {
        const root = new THREE.Group();
        root.visible = this.activeMap === 'crystal';
        const forestGroup = this.buildCrystal(chunk.index, cA, cB, this.gRockA, chunk.animated);
        forestGroup.visible = this.activeCrystalZone === 'forest';
        chunk.crystalZoneGroups.forest = forestGroup;
        root.add(forestGroup);
        chunk.crystalRoot = root;
        chunk.mapGroups.crystal = root;
        chunk.group.add(root);
      }
      this.builtCrystalZones.add('forest');
      this.builtMaps.add('crystal');
      // Prebuild Lake (next early zone) right away without triggering templeStone/waterfall textures
      this.ensureCrystalZoneBuilt('lake');
      return;
    }

    if (mapId === 'jungle') {
      this.mossMat = this.trackMat(
        new THREE.MeshStandardMaterial({
          color: 0x587a4e,
          map: this.textures.mossRock.map,
          normalMap: this.textures.mossRock.normalMap,
          normalScale: new THREE.Vector2(1.1, 1.1),
          roughnessMap: this.textures.mossRock.roughnessMap,
          aoMap: this.textures.mossRock.aoMap,
          roughness: 1.0,
          metalness: 0.02,
        })
      );
      this.barkMat = this.trackMat(
        new THREE.MeshStandardMaterial({
          color: 0x453526,
          map: this.textures.strataRock.map,
          normalMap: this.textures.strataRock.normalMap,
          normalScale: new THREE.Vector2(1.4, 1.4),
          roughness: 0.92,
          metalness: 0.02,
        })
      );
      this.fernMat = this.trackMat(
        new THREE.MeshStandardMaterial({
          color: 0x3b7a48,
          roughness: 0.72,
          metalness: 0.02,
          side: THREE.DoubleSide,
        })
      );
      this.mushroomCapMat = this.trackMat(
        new THREE.MeshPhysicalMaterial({
          color: 0x5ad488,
          emissive: 0x166534,
          emissiveIntensity: 0.72,
          roughness: 0.34,
          clearcoat: 0.45,
          metalness: 0.04,
        })
      );
      this.mushroomStemMat = this.trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xd9e8c8,
          roughness: 0.82,
          metalness: 0.02,
        })
      );
      this.ensureWaterfallMat();

      const gMushCap = this.trackGeo(new THREE.SphereGeometry(0.9, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56));
      const gMushStem = this.trackGeo(new THREE.CylinderGeometry(0.14, 0.28, 1.4, 10));
      const gFern = this.trackGeo(new THREE.PlaneGeometry(1.1, 2.2, 2, 4));
      gFern.translate(0, 1.0, 0);
      const gFernPos = gFern.attributes.position;
      for (let i = 0; i < gFernPos.count; i++) {
        const y = gFernPos.getY(i);
        const x = gFernPos.getX(i);
        const t = y / 2.2;
        gFernPos.setX(i, x * (1 - t * 0.78));
        gFernPos.setZ(i, -t * t * 0.65);
      }
      gFern.computeVertexNormals();
      const gRootA = this.trackGeo(createCurvedRootGeo(1.2, 4.4, 0.11));
      const gRootB = this.trackGeo(createCurvedRootGeo(5.7, 3.6, 0.08));
      const gFall = this.getWaterfallGeo();

      for (const chunk of this.chunks) {
        const mg = this.buildJungle(
          chunk.index,
          gMushCap,
          gMushStem,
          gFern,
          gRootA,
          gRootB,
          gFall,
          this.gMist,
          this.gRockA,
          chunk.animated
        );
        mg.visible = this.activeMap === 'jungle';
        chunk.mapGroups.jungle = mg;
        chunk.group.add(mg);
      }
    } else if (mapId === 'lava') {
      this.basaltMat = this.trackMat(
        new THREE.MeshStandardMaterial({
          color: 0x3b2e2b,
          map: this.textures.basaltRock.map,
          normalMap: this.textures.basaltRock.normalMap,
          normalScale: new THREE.Vector2(1.5, 1.5),
          roughnessMap: this.textures.basaltRock.roughnessMap,
          aoMap: this.textures.basaltRock.aoMap,
          roughness: 1.0,
          metalness: 0.14,
        })
      );
      this.lavafallMat = this.trackMat(
        new THREE.MeshBasicMaterial({
          map: this.textures.lavaFlowMap,
          color: 0xffa852,
          transparent: true,
          opacity: 0.92,
          side: THREE.DoubleSide,
        })
      );
      this.lavaCrackMat = this.trackMat(new THREE.MeshBasicMaterial({ color: 0xff7024, toneMapped: false }));
      this.smokeMat = this.trackMat(
        new THREE.MeshBasicMaterial({
          map: this.textures.fogCloudMap,
          color: 0x3b2b28,
          transparent: true,
          opacity: 0.3,
          depthWrite: false,
        })
      );

      const gBasaltCol = this.trackGeo(ensureUV2(new THREE.CylinderGeometry(0.55, 0.68, 11.8, 6)));
      const gRing = this.getGoldRingGeo();
      const gFall = this.getWaterfallGeo();
      for (const chunk of this.chunks) {
        const mg = this.buildLava(
          chunk.index,
          gBasaltCol,
          gRing,
          this.gRockA,
          gLavafall(gFall),
          this.gMist,
          chunk.animated
        );
        mg.visible = this.activeMap === 'lava';
        chunk.mapGroups.lava = mg;
        chunk.group.add(mg);
      }
    } else if (mapId === 'frozen') {
      this.iceWallMat = this.trackMat(
        new THREE.MeshPhysicalMaterial({
          color: 0xaddbf5,
          map: this.textures.glacierIce.map,
          normalMap: this.textures.glacierIce.normalMap,
          normalScale: new THREE.Vector2(0.85, 0.85),
          roughnessMap: this.textures.glacierIce.roughnessMap,
          emissive: 0x1e5178,
          emissiveIntensity: 0.32,
          roughness: 1.0,
          metalness: 0.06,
          clearcoat: 1.0,
          clearcoatRoughness: 0.06,
          ior: 1.31,
          transparent: true,
          opacity: 0.86,
        })
      );
      this.iceSnowMat = this.trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xe6f2fc,
          normalMap: this.textures.strataRock.normalMap,
          normalScale: new THREE.Vector2(0.45, 0.45),
          roughness: 0.72,
          metalness: 0.03,
          emissive: 0x1f3a54,
          emissiveIntensity: 0.16,
        })
      );
      const gIcicle = this.trackGeo(createCrystalPrismGeo(0.42, 3.4));
      const gFall = this.getWaterfallGeo();
      for (const chunk of this.chunks) {
        const mg = this.buildFrozen(chunk.index, gIcicle, this.gRockA, gFall, chunk.animated);
        mg.visible = this.activeMap === 'frozen';
        chunk.mapGroups.frozen = mg;
        chunk.group.add(mg);
      }
    } else if (mapId === 'golden') {
      this.ensureTempleStoneMat();
      this.goldMetalMat = this.trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xeec456,
          map: this.textures.goldMetal.map,
          normalMap: this.textures.goldMetal.normalMap,
          normalScale: new THREE.Vector2(0.75, 0.75),
          roughnessMap: this.textures.goldMetal.roughnessMap,
          aoMap: this.textures.goldMetal.aoMap,
          roughness: 1.0,
          metalness: 0.9,
          envMapIntensity: 1.35,
        })
      );
      this.brazierFlameMat = this.trackMat(
        new THREE.MeshBasicMaterial({
          map: this.textures.glowSprite,
          color: 0xffb347,
          transparent: true,
          opacity: 0.88,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
        })
      );
      const gCol = this.getTempleColGeo();
      const gBlock = this.getArchBlockGeo();
      const gRing = this.getGoldRingGeo();
      for (const chunk of this.chunks) {
        const mg = this.buildGolden(chunk.index, gCol, gBlock, gRing, this.gMist, chunk.animated);
        mg.visible = this.activeMap === 'golden';
        chunk.mapGroups.golden = mg;
        chunk.group.add(mg);
      }
    } else if (mapId === 'shadow') {
      this.obsidianMat = this.trackMat(
        new THREE.MeshPhysicalMaterial({
          color: 0x261d36,
          map: this.textures.basaltRock.map,
          normalMap: this.textures.basaltRock.normalMap,
          normalScale: new THREE.Vector2(1.2, 1.2),
          roughness: 0.24,
          metalness: 0.58,
          clearcoat: 0.65,
          clearcoatRoughness: 0.18,
          emissive: 0x1d0e3d,
          emissiveIntensity: 0.22,
        })
      );
      this.shadowGlowMat = this.trackMat(new THREE.MeshBasicMaterial({ color: 0xc084fc, toneMapped: false }));
      const { cA } = this.ensureCrystalGeos();
      const gRing = this.getGoldRingGeo();
      for (const chunk of this.chunks) {
        const mg = this.buildShadow(chunk.index, cA, this.gRockB, gRing, this.gMist, chunk.animated);
        mg.visible = this.activeMap === 'shadow';
        chunk.mapGroups.shadow = mg;
        chunk.group.add(mg);
      }
    } else if (mapId === 'ocean') {
      this.coralPinkMat = this.trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xd97384,
          normalMap: this.textures.xenoPlate.normalMap,
          normalScale: new THREE.Vector2(0.95, 0.95),
          roughness: 0.76,
          metalness: 0.04,
          emissive: 0x5c1a2c,
          emissiveIntensity: 0.18,
        })
      );
      this.coralOchreMat = this.trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xc98a5b,
          normalMap: this.textures.xenoPlate.normalMap,
          normalScale: new THREE.Vector2(0.95, 0.95),
          roughness: 0.8,
          metalness: 0.04,
        })
      );
      this.kelpMat = this.trackMat(
        new THREE.MeshStandardMaterial({
          color: 0x1f6e62,
          roughness: 0.68,
          metalness: 0.04,
          side: THREE.DoubleSide,
        })
      );
      this.oceanBubbleMat = this.trackMat(
        new THREE.MeshPhysicalMaterial({
          color: 0xdffaff,
          roughness: 0.05,
          metalness: 0.0,
          clearcoat: 1.0,
          reflectivity: 1.0,
          transparent: true,
          opacity: 0.42,
          depthWrite: false,
        })
      );
      const gCoralBranch = this.trackGeo(createCurvedRootGeo(3.4, 2.4, 0.16));
      const gKelp = this.trackGeo(new THREE.PlaneGeometry(0.55, 4.8, 1, 6));
      gKelp.translate(0, 2.4, 0);
      const gBubble = this.trackGeo(new THREE.SphereGeometry(0.28, 14, 12));
      for (const chunk of this.chunks) {
        const mg = this.buildOcean(chunk.index, gCoralBranch, this.gRockA, gKelp, gBubble, chunk.animated);
        mg.visible = this.activeMap === 'ocean';
        chunk.mapGroups.ocean = mg;
        chunk.group.add(mg);
      }
    } else if (mapId === 'alien') {
      this.xenoCarapaceMat = this.trackMat(
        new THREE.MeshStandardMaterial({
          color: 0x3b4d54,
          map: this.textures.xenoPlate.map,
          normalMap: this.textures.xenoPlate.normalMap,
          normalScale: new THREE.Vector2(1.35, 1.35),
          roughnessMap: this.textures.xenoPlate.roughnessMap,
          aoMap: this.textures.xenoPlate.aoMap,
          roughness: 1.0,
          metalness: 0.56,
        })
      );
      this.alienPodMat = this.trackMat(
        new THREE.MeshPhysicalMaterial({
          color: 0x9ce34d,
          emissive: 0x437811,
          emissiveIntensity: 0.65,
          roughness: 0.2,
          clearcoat: 0.9,
          transparent: true,
          opacity: 0.78,
        })
      );
      this.alienGlowMat = this.trackMat(new THREE.MeshBasicMaterial({ color: 0xc0e86b, toneMapped: false }));
      const gAlienRibA = this.trackGeo(createAlienRibGeo(12.2, 2.1));
      const gAlienRibB = this.trackGeo(createAlienRibGeo(12.2, 8.4));
      const gPod = this.trackGeo(new THREE.SphereGeometry(0.68, 16, 14));
      gPod.scale(0.85, 1.32, 0.85);
      const gRing = this.getGoldRingGeo();
      for (const chunk of this.chunks) {
        const mg = this.buildAlien(chunk.index, gAlienRibA, gAlienRibB, gPod, gRing, chunk.animated);
        mg.visible = this.activeMap === 'alien';
        chunk.mapGroups.alien = mg;
        chunk.group.add(mg);
      }
    } else if (mapId === 'haunted') {
      this.ruinStoneMat = this.trackMat(
        new THREE.MeshStandardMaterial({
          color: 0x5c666b,
          map: this.textures.templeStone.map,
          normalMap: this.textures.templeStone.normalMap,
          normalScale: new THREE.Vector2(1.45, 1.45),
          roughnessMap: this.textures.templeStone.roughnessMap,
          aoMap: this.textures.templeStone.aoMap,
          aoMapIntensity: 1.0,
          roughness: 1.0,
          metalness: 0.05,
        })
      );
      this.cobwebMat = this.trackMat(
        new THREE.MeshBasicMaterial({
          map: this.textures.cobwebMap,
          color: 0xcbd5e1,
          transparent: true,
          opacity: 0.52,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      this.ghostGlowMat = this.trackMat(
        new THREE.MeshBasicMaterial({
          map: this.textures.glowSprite,
          color: 0x7dd3e8,
          transparent: true,
          opacity: 0.82,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
        })
      );
      const gGothicArch = this.trackGeo(createGothicArchGeo(4.8, 8.2, 0.85));
      const gBlock = this.getArchBlockGeo();
      const gCobweb = this.trackGeo(new THREE.PlaneGeometry(3.4, 3.4));
      for (const chunk of this.chunks) {
        const mg = this.buildHaunted(chunk.index, gGothicArch, gBlock, gCobweb, this.gMist, chunk.animated);
        mg.visible = this.activeMap === 'haunted';
        chunk.mapGroups.haunted = mg;
        chunk.group.add(mg);
      }
    } else if (mapId === 'galaxy') {
      this.ensureCrystalMats();
      if (!this.nebulaBackdrop) {
        const nebulaGeo = this.trackGeo(new THREE.PlaneGeometry(110, 42));
        this.nebulaMat = this.trackMat(
          new THREE.MeshBasicMaterial({
            map: this.textures.nebulaMap,
            depthWrite: false,
            fog: false,
          })
        );
        this.nebulaBackdrop = new THREE.Mesh(nebulaGeo, this.nebulaMat);
        this.nebulaBackdrop.position.set(8, 1.5, -24);
        this.nebulaBackdrop.visible = this.activeMap === 'galaxy';
        this.sceneRef.add(this.nebulaBackdrop);
      }
      this.galaxyRockMat = this.trackMat(
        new THREE.MeshStandardMaterial({
          color: 0x514773,
          map: this.textures.cosmicRock.map,
          normalMap: this.textures.cosmicRock.normalMap,
          normalScale: new THREE.Vector2(1.3, 1.3),
          roughnessMap: this.textures.cosmicRock.roughnessMap,
          aoMap: this.textures.cosmicRock.aoMap,
          roughness: 1.0,
          metalness: 0.36,
        })
      );
      this.portalCoreMat = this.trackMat(
        new THREE.MeshBasicMaterial({
          map: this.textures.portalSwirlMap,
          color: 0xf5d0fe,
          transparent: true,
          opacity: 0.82,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
          toneMapped: false,
        })
      );
      this.galaxyRimMat = this.trackMat(
        new THREE.MeshStandardMaterial({
          color: 0x6b6fa8,
          emissive: 0x3b82f6,
          emissiveIntensity: 0.55,
          roughness: 0.25,
          metalness: 0.82,
        })
      );
      const gPortalRing = this.getPortalRingGeo();
      const gPortalDisk = this.trackGeo(new THREE.CircleGeometry(2.6, 28));
      const { cB } = this.ensureCrystalGeos();
      for (const chunk of this.chunks) {
        const mg = this.buildGalaxy(
          chunk.index,
          this.gRockA,
          this.gRockB,
          gPortalRing,
          gPortalDisk,
          cB,
          chunk.animated
        );
        mg.visible = this.activeMap === 'galaxy';
        chunk.mapGroups.galaxy = mg;
        chunk.group.add(mg);
      }
    }

    this.builtMaps.add(mapId);
  }

  private buildCrystal(
    idx: number,
    cA: THREE.BufferGeometry,
    cB: THREE.BufferGeometry,
    rock: THREE.BufferGeometry,
    _anim: AnimatedProp[]
  ): THREE.Group {
    const g = new THREE.Group();
    for (let c = 0; c < 4; c++) {
      const cluster = new THREE.Group();
      const isTop = (c + idx) % 2 === 0;
      cluster.position.set(
        -6.8 + c * 4.4 + (hash1(idx * 5 + c) - 0.5) * 1.4,
        isTop ? CAVE_CEILING_Y - 0.15 : CAVE_FLOOR_Y + 0.15,
        -3.6 - (c % 2) * 3.2
      );
      if (isTop) cluster.rotation.z = Math.PI;
      cluster.rotation.y = hash1(idx + c * 7) * Math.PI * 2;

      // Grounded rocky geode matrix base
      const baseRock = new THREE.Mesh(rock, this.rockDarkMat);
      baseRock.scale.set(0.68, 0.35, 0.68);
      cluster.add(baseRock);

      const mat = (c + idx) % 3 === 0 ? this.crystalVioletMat : this.crystalCyanMat;
      const count = 3 + ((idx + c) % 2);
      for (let s = 0; s < count; s++) {
        const m = new THREE.Mesh(s % 2 === 0 ? cA : cB, mat);
        const angle = (s / count) * Math.PI * 2 + 0.3;
        m.position.set(Math.cos(angle) * 0.34, 0.05, Math.sin(angle) * 0.34);
        m.rotation.z = -Math.cos(angle) * (0.28 + (s % 2) * 0.18);
        m.rotation.x = Math.sin(angle) * 0.24;
        m.scale.setScalar(0.75 + hash1(idx * 13 + s + c) * 0.45);
        cluster.add(m);
      }
      g.add(cluster);
    }
    return g;
  }

  private buildCrystalLake(
    idx: number,
    cA: THREE.BufferGeometry,
    cB: THREE.BufferGeometry,
    rock: THREE.BufferGeometry,
    mist: THREE.BufferGeometry,
    anim: AnimatedProp[]
  ): THREE.Group {
    const g = new THREE.Group();
    // Open calm shoreline islands + glistening low mist
    for (let s = 0; s < 3; s++) {
      const rockBank = new THREE.Mesh(rock, this.rockDarkMat);
      rockBank.position.set(-6 + s * 6, CAVE_FLOOR_Y + 0.12, -5.2 - (s % 2) * 1.4);
      rockBank.scale.set(1.2, 0.34, 0.9);
      g.add(rockBank);
      const shard = new THREE.Mesh(s % 2 === 0 ? cA : cB, this.crystalCyanMat);
      shard.position.set(-5.8 + s * 6, CAVE_FLOOR_Y + 0.28, -5.0);
      shard.rotation.z = (hash1(idx + s) - 0.5) * 0.45;
      shard.scale.setScalar(0.85);
      g.add(shard);
    }
    const cloud = new THREE.Mesh(mist, this.mistMat);
    cloud.position.set((hash1(idx) - 0.5) * 4, CAVE_FLOOR_Y + 0.95, -4.6);
    g.add(cloud);
    anim.push({ obj: cloud, kind: 'mist', baseY: cloud.position.y, baseRotZ: 0, baseScale: 1.4, phase: idx * 1.2, speed: 0.5 });
    return g;
  }

  private buildCrystalBridge(
    idx: number,
    cA: THREE.BufferGeometry,
    cB: THREE.BufferGeometry,
    block: THREE.BufferGeometry,
    col: THREE.BufferGeometry,
    rock: THREE.BufferGeometry
  ): THREE.Group {
    const g = new THREE.Group();
    // Arched stone-and-crystal bridge span running along background chasm
    for (let p = 0; p < 2; p++) {
      const pillar = new THREE.Mesh(col, this.rockMat);
      pillar.position.set(-4.8 + p * 9.6, -2.1, -6.2);
      pillar.scale.set(0.65, 0.72, 0.65);
      g.add(pillar);
      const lantern = new THREE.Mesh(cB, this.crystalCyanMat);
      lantern.position.set(-4.8 + p * 9.6, 2.2, -5.9);
      lantern.scale.setScalar(0.7);
      g.add(lantern);
    }
    for (let b = 0; b < 9; b++) {
      const t = b / 8 - 0.5;
      const archY = 1.6 - t * t * 3.8;
      const deck = new THREE.Mesh(block, b % 2 === 0 ? this.rockDarkMat : this.crystalVioletMat);
      deck.position.set(t * 15, archY - 1.2, -6.4);
      deck.scale.set(1.5, 0.45, 1.15);
      g.add(deck);
    }
    const outcrop = new THREE.Mesh(rock, this.rockDarkMat);
    outcrop.position.set((hash1(idx) - 0.5) * 4, CAVE_CEILING_Y - 0.5, -5.2);
    outcrop.scale.set(1.1, 0.5, 0.9);
    g.add(outcrop);
    const hang = new THREE.Mesh(cA, this.crystalVioletMat);
    hang.position.set((hash1(idx) - 0.5) * 4, CAVE_CEILING_Y - 0.25, -5.0);
    hang.rotation.z = Math.PI;
    g.add(hang);
    return g;
  }

  private buildCrystalRuins(
    idx: number,
    cA: THREE.BufferGeometry,
    cB: THREE.BufferGeometry,
    col: THREE.BufferGeometry,
    block: THREE.BufferGeometry,
    mist: THREE.BufferGeometry,
    anim: AnimatedProp[]
  ): THREE.Group {
    const g = new THREE.Group();
    for (let r = 0; r < 2; r++) {
      const pillar = new THREE.Mesh(col, this.templeStoneMat);
      pillar.position.set(-5.2 + r * 10.4, -0.4, -5.6);
      pillar.scale.set(0.75, 0.95, 0.75);
      if (r === 1 && idx % 2 === 0) pillar.rotation.z = 0.08;
      g.add(pillar);
      const relic = new THREE.Mesh(cB, this.crystalVioletMat);
      relic.position.set(-5.2 + r * 10.4, 2.2, -5.1);
      relic.scale.setScalar(0.8);
      g.add(relic);
    }
    const lintel = new THREE.Mesh(block, this.templeStoneMat);
    lintel.position.set(0, 4.3, -5.8);
    lintel.scale.set(11.5, 0.8, 1.3);
    g.add(lintel);
    const spire = new THREE.Mesh(cA, this.crystalCyanMat);
    spire.position.set(0, CAVE_FLOOR_Y + 0.15, -4.8);
    spire.scale.set(1.2, 1.25, 1.2);
    g.add(spire);
    const fog = new THREE.Mesh(mist, this.mistMat);
    fog.position.set(0, CAVE_FLOOR_Y + 1.0, -4.8);
    g.add(fog);
    anim.push({ obj: fog, kind: 'mist', baseY: fog.position.y, baseRotZ: 0, baseScale: 1.3, phase: idx * 0.9, speed: 0.45 });
    return g;
  }

  private buildCrystalTunnel(
    idx: number,
    cA: THREE.BufferGeometry,
    cB: THREE.BufferGeometry,
    ring: THREE.BufferGeometry
  ): THREE.Group {
    const g = new THREE.Group();
    for (let k = 0; k < 2; k++) {
      const arch = new THREE.Mesh(ring, k % 2 === 0 ? this.crystalVioletMat : this.crystalCyanMat);
      arch.position.set(-4.5 + k * 9.0, 0, -4.8);
      arch.scale.set(2.35, 2.35, 1.0);
      g.add(arch);
    }
    for (let s = 0; s < 6; s++) {
      const isTop = s % 2 === 0;
      const m = new THREE.Mesh(s % 3 === 0 ? cA : cB, s % 2 === 0 ? this.crystalVioletMat : this.crystalCyanMat);
      m.position.set(-7.5 + s * 3.0, isTop ? CAVE_CEILING_Y - 0.1 : CAVE_FLOOR_Y + 0.1, -3.5 - (s % 2) * 1.4);
      if (isTop) m.rotation.z = Math.PI;
      m.rotation.x = 0.25;
      m.scale.setScalar(0.85 + hash1(idx + s) * 0.4);
      g.add(m);
    }
    return g;
  }

  private buildCrystalChamber(
    idx: number,
    cA: THREE.BufferGeometry,
    cB: THREE.BufferGeometry,
    rock: THREE.BufferGeometry,
    mist: THREE.BufferGeometry,
    anim: AnimatedProp[]
  ): THREE.Group {
    const g = new THREE.Group();
    // Giant suspended glowing crystal chandelier cluster
    const chand = new THREE.Group();
    chand.position.set((hash1(idx) - 0.5) * 3.5, 3.85, -4.8);
    const crown = new THREE.Mesh(rock, this.rockDarkMat);
    crown.scale.set(0.85, 0.42, 0.85);
    chand.add(crown);
    for (let s = 0; s < 5; s++) {
      const a = (s / 5) * Math.PI * 2;
      const p = new THREE.Mesh(s % 2 === 0 ? cA : cB, s % 2 === 0 ? this.crystalCyanMat : this.crystalVioletMat);
      p.position.set(Math.cos(a) * 0.55, -0.35, Math.sin(a) * 0.55);
      p.rotation.z = Math.PI + Math.cos(a) * 0.28;
      p.scale.setScalar(0.95);
      chand.add(p);
    }
    g.add(chand);
    anim.push({ obj: chand, kind: 'bob', baseY: chand.position.y, baseRotZ: 0, baseScale: 1, phase: idx, speed: 0.7 });

    const cloud = new THREE.Mesh(mist, this.mistMat);
    cloud.position.set(0, CAVE_FLOOR_Y + 1.1, -5.0);
    g.add(cloud);
    anim.push({ obj: cloud, kind: 'mist', baseY: cloud.position.y, baseRotZ: 0, baseScale: 1.5, phase: idx + 2, speed: 0.4 });
    return g;
  }

  private buildCrystalWaterfall(
    idx: number,
    cA: THREE.BufferGeometry,
    cB: THREE.BufferGeometry,
    fall: THREE.BufferGeometry,
    mist: THREE.BufferGeometry,
    anim: AnimatedProp[]
  ): THREE.Group {
    const g = new THREE.Group();
    for (let w = 0; w < 2; w++) {
      const wf = new THREE.Mesh(fall, this.waterfallMat);
      wf.position.set(-4.2 + w * 8.4, 0, -6.5);
      wf.scale.set(1.0 + w * 0.25, 1.0, 1.0);
      g.add(wf);
      const sp = new THREE.Mesh(mist, this.mistMat);
      sp.position.set(-4.2 + w * 8.4, CAVE_FLOOR_Y + 1.15, -5.5);
      g.add(sp);
      anim.push({ obj: sp, kind: 'mist', baseY: sp.position.y, baseRotZ: 0, baseScale: 1.25, phase: idx + w * 1.7, speed: 0.85 });
    }
    for (let c = 0; c < 3; c++) {
      const m = new THREE.Mesh(c % 2 === 0 ? cA : cB, this.crystalCyanMat);
      m.position.set(-6 + c * 6, CAVE_FLOOR_Y + 0.12, -4.0);
      m.rotation.z = (hash1(idx + c) - 0.5) * 0.4;
      m.scale.setScalar(1.05);
      g.add(m);
    }
    return g;
  }

  private buildCrystalValley(
    idx: number,
    cA: THREE.BufferGeometry,
    cB: THREE.BufferGeometry,
    rock: THREE.BufferGeometry
  ): THREE.Group {
    const g = new THREE.Group();
    // Colossal angled mega-crystal towers soaring across the open valley
    for (let v = 0; v < 4; v++) {
      const mat = v % 2 === 0 ? this.crystalCyanMat : this.crystalVioletMat;
      const mega = new THREE.Mesh(v % 2 === 0 ? cA : cB, mat);
      mega.position.set(-6.5 + v * 4.5, CAVE_FLOOR_Y - 0.2, -5.8 - (v % 2) * 1.8);
      mega.scale.set(2.1 + hash1(idx + v) * 0.8, 2.75 + hash1(v * 3) * 0.9, 2.1);
      mega.rotation.z = (v % 2 === 0 ? 1 : -1) * (0.28 + hash1(idx + v) * 0.18);
      g.add(mega);
    }
    const base = new THREE.Mesh(rock, this.rockDarkMat);
    base.position.set(0, CAVE_FLOOR_Y + 0.2, -6.2);
    base.scale.set(2.2, 0.5, 1.4);
    g.add(base);
    return g;
  }

  private buildJungle(
    idx: number,
    cap: THREE.BufferGeometry,
    stem: THREE.BufferGeometry,
    fern: THREE.BufferGeometry,
    rootA: THREE.BufferGeometry,
    rootB: THREE.BufferGeometry,
    fall: THREE.BufferGeometry,
    mist: THREE.BufferGeometry,
    rock: THREE.BufferGeometry,
    anim: AnimatedProp[]
  ): THREE.Group {
    const g = new THREE.Group();
    // Mossy boulder outcrops & fan fern clusters
    for (let f = 0; f < 3; f++) {
      const boulder = new THREE.Mesh(rock, this.mossMat);
      boulder.position.set(-5.8 + f * 5.6 + (hash1(idx + f) - 0.5) * 1.4, CAVE_FLOOR_Y + 0.3, -4.4 - (f % 2) * 2.0);
      boulder.scale.set(0.95 + hash1(f + idx) * 0.5, 0.55, 0.85);
      g.add(boulder);

      for (let leaf = 0; leaf < 3; leaf++) {
        const fm = new THREE.Mesh(fern, this.fernMat);
        fm.position.set(-5.8 + f * 5.6, CAVE_FLOOR_Y + 0.45, -3.9 - (f % 2) * 1.8);
        fm.rotation.y = (leaf / 3) * Math.PI * 2 + idx * 0.7;
        fm.rotation.x = 0.52;
        fm.scale.setScalar(0.7 + hash1(leaf + f * 3) * 0.4);
        g.add(fm);
      }
    }
    // Layered glowing bioluminescent mushrooms
    for (let m = 0; m < 3; m++) {
      const mush = new THREE.Group();
      mush.position.set(-4.2 + m * 4.5, CAVE_FLOOR_Y + 0.15, -3.5 - (m % 2) * 2.2);
      mush.scale.setScalar(0.68 + hash1(idx * 3 + m) * 0.42);
      const s = new THREE.Mesh(stem, this.mushroomStemMat);
      s.position.y = 0.68;
      s.rotation.z = (hash1(m + idx) - 0.5) * 0.18;
      mush.add(s);
      const c = new THREE.Mesh(cap, this.mushroomCapMat);
      c.position.y = 1.24;
      c.scale.set(1.08, 0.62, 1.08);
      mush.add(c);
      g.add(mush);
    }
    // Gnarled curving hanging roots gently swaying
    for (let v = 0; v < 4; v++) {
      const root = new THREE.Mesh(v % 2 === 0 ? rootA : rootB, this.barkMat);
      root.position.set(-6.5 + v * 4.2 + (hash1(idx + v) - 0.5) * 1.1, CAVE_CEILING_Y + 0.2, -3.4 - (v % 2) * 2.5);
      root.scale.setScalar(0.75 + hash1(v * 7 + idx) * 0.42);
      g.add(root);
      anim.push({ obj: root, kind: 'sway', baseY: root.position.y, baseRotZ: 0, baseScale: 1, phase: v * 1.3 + idx, speed: 0.9 });
    }
    if (idx % 2 === 0) {
      const wf = new THREE.Mesh(fall, this.waterfallMat);
      wf.position.set(1.4, 0.15, -8.3);
      g.add(wf);
      const splash = new THREE.Mesh(mist, this.mistMat);
      splash.position.set(1.4, CAVE_FLOOR_Y + 1.2, -7.8);
      g.add(splash);
      anim.push({ obj: splash, kind: 'mist', baseY: splash.position.y, baseRotZ: 0, baseScale: 1, phase: idx, speed: 0.7 });
    }
    return g;
  }

  private buildLava(
    idx: number,
    basaltCol: THREE.BufferGeometry,
    ring: THREE.BufferGeometry,
    rock: THREE.BufferGeometry,
    fall: THREE.BufferGeometry,
    mist: THREE.BufferGeometry,
    anim: AnimatedProp[]
  ): THREE.Group {
    const g = new THREE.Group();
    // Fractured hexagonal volcanic basalt stacks
    for (let p = 0; p < 3; p++) {
      const stack = new THREE.Group();
      stack.position.set(-5.8 + p * 5.8 + (hash1(idx + p) - 0.5) * 1.2, 0, -6.0 - (p % 2) * 1.6);
      const col = new THREE.Mesh(basaltCol, this.basaltMat);
      col.scale.set(0.85 + (p % 2) * 0.35, 1.0, 0.85);
      stack.add(col);
      const fissure = new THREE.Mesh(ring, this.lavaCrackMat);
      fissure.position.y = -2.4 + (p % 3) * 2.1;
      fissure.scale.setScalar(0.95);
      stack.add(fissure);
      g.add(stack);
    }
    // Cooled obsidian boulders on molten bank
    const b = new THREE.Mesh(rock, this.basaltMat);
    b.position.set((hash1(idx * 5) - 0.5) * 4, CAVE_FLOOR_Y + 0.55, -3.5);
    b.scale.set(1.45, 0.55, 1.1);
    g.add(b);
    // Flowing magma waterfall down rear volcanic cliff
    if (idx % 2 === 1) {
      const lf = new THREE.Mesh(fall, this.lavafallMat);
      lf.position.set(-1.2, 0.1, -8.35);
      lf.scale.set(0.75, 1.0, 1.0);
      g.add(lf);
    }
    // Rising soft dark volcanic smoke puff
    const smoke = new THREE.Mesh(mist, this.smokeMat);
    smoke.position.set((hash1(idx * 2) - 0.5) * 5, CAVE_FLOOR_Y + 1.8, -6.8);
    g.add(smoke);
    anim.push({ obj: smoke, kind: 'mist', baseY: smoke.position.y, baseRotZ: 0, baseScale: 1.1, phase: idx * 1.7, speed: 0.55 });
    return g;
  }

  private buildFrozen(
    idx: number,
    icicle: THREE.BufferGeometry,
    rock: THREE.BufferGeometry,
    fall: THREE.BufferGeometry,
    _anim: AnimatedProp[]
  ): THREE.Group {
    const g = new THREE.Group();
    // Multi-tier translucent glacial icicle curtains
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(icicle, this.iceWallMat);
      m.rotation.z = Math.PI;
      m.position.set(-7.2 + i * 2.85 + (hash1(idx + i) - 0.5) * 0.6, CAVE_CEILING_Y + 0.15, -3.5 - (i % 3) * 1.75);
      m.scale.set(0.62 + hash1(i * 3) * 0.52, 0.62 + hash1(idx * 4 + i) * 0.72, 0.62);
      g.add(m);
    }
    // Wind-sculpted snowbanks along floor
    for (let s = 0; s < 2; s++) {
      const bank = new THREE.Mesh(rock, this.iceSnowMat);
      bank.position.set(-4.2 + s * 8.4, CAVE_FLOOR_Y + 0.15, -4.5 - s * 0.9);
      bank.scale.set(2.3, 0.55, 1.3);
      g.add(bank);
    }
    // Frozen waterfall ice columns
    if (idx % 2 === 1) {
      const col = new THREE.Mesh(fall, this.iceWallMat);
      col.position.set(-1.8, 0.1, -8.1);
      g.add(col);
    }
    return g;
  }

  private buildGolden(
    idx: number,
    templeCol: THREE.BufferGeometry,
    block: THREE.BufferGeometry,
    ring: THREE.BufferGeometry,
    _mist: THREE.BufferGeometry,
    anim: AnimatedProp[]
  ): THREE.Group {
    const g = new THREE.Group();
    for (let p = 0; p < 2; p++) {
      const col = new THREE.Group();
      col.position.set(-4.6 + p * 9.2, 0, -6.1);
      const shaft = new THREE.Mesh(templeCol, this.templeStoneMat);
      shaft.receiveShadow = true;
      col.add(shaft);

      // Weathered hammered gold frieze collars
      for (const y of [-3.9, 0.0, 3.9]) {
        const band = new THREE.Mesh(ring, this.goldMetalMat);
        band.position.y = y;
        band.scale.setScalar(1.04);
        col.add(band);
      }
      g.add(col);
    }
    // Carved stone arch lintel with gold trim strip
    const lintel = new THREE.Mesh(block, this.templeStoneMat);
    lintel.position.set(0, CAVE_CEILING_Y - 0.65, -6.1);
    lintel.scale.set(14.5, 0.85, 1.65);
    g.add(lintel);

    const trim = new THREE.Mesh(block, this.goldMetalMat);
    trim.position.set(0, CAVE_CEILING_Y - 1.12, -5.25);
    trim.scale.set(14.2, 0.18, 0.22);
    g.add(trim);

    // Temple floor brazier with flickering warm flame sprite
    const brazier = new THREE.Group();
    brazier.position.set((idx % 2 === 0 ? -1 : 1) * 0.6, CAVE_FLOOR_Y + 0.35, -4.3);
    const bowl = new THREE.Mesh(block, this.goldMetalMat);
    bowl.scale.set(1.15, 0.72, 1.15);
    bowl.position.y = 0.55;
    brazier.add(bowl);

    const flame = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.8), this.brazierFlameMat);
    flame.position.y = 1.65;
    this.disposableGeometries.push(flame.geometry);
    brazier.add(flame);
    anim.push({ obj: flame, kind: 'flicker', baseY: 1.65, baseRotZ: 0, baseScale: 1, phase: idx * 2.1, speed: 6.5 });
    g.add(brazier);
    return g;
  }

  private buildShadow(
    idx: number,
    spire: THREE.BufferGeometry,
    rock: THREE.BufferGeometry,
    ring: THREE.BufferGeometry,
    mist: THREE.BufferGeometry,
    anim: AnimatedProp[]
  ): THREE.Group {
    const g = new THREE.Group();
    for (let m = 0; m < 3; m++) {
      const mono = new THREE.Mesh(spire, this.obsidianMat);
      mono.position.set(-5.8 + m * 5.8 + (hash1(idx + m) - 0.5) * 1.1, CAVE_FLOOR_Y + 0.1, -5.6 - (m % 2) * 1.4);
      mono.scale.set(1.35 + (m % 2) * 0.4, 1.85 + hash1(idx * 3 + m) * 0.85, 1.35);
      mono.rotation.z = (hash1(m + idx) - 0.5) * 0.16;
      g.add(mono);
    }
    // Floating fractured obsidian monolith fragment ringed by arcane band
    const shard = new THREE.Group();
    shard.position.set((idx % 2 === 0 ? -2.2 : 2.2), 1.3, -5.2);
    const body = new THREE.Mesh(rock, this.obsidianMat);
    body.scale.set(0.55, 0.95, 0.55);
    shard.add(body);
    const rune = new THREE.Mesh(ring, this.shadowGlowMat);
    rune.scale.setScalar(1.05);
    rune.rotation.x = 0.4;
    shard.add(rune);
    g.add(shard);
    anim.push({ obj: shard, kind: 'bob', baseY: shard.position.y, baseRotZ: 0, baseScale: 1, phase: idx * 1.5, speed: 1.4 });

    const mFloor = new THREE.Mesh(mist, this.mistMat);
    mFloor.position.set(0, CAVE_FLOOR_Y + 1.35, -5.5);
    mFloor.scale.set(1.8, 1.0, 1.0);
    g.add(mFloor);
    return g;
  }

  private buildOcean(
    idx: number,
    coralBranch: THREE.BufferGeometry,
    rock: THREE.BufferGeometry,
    kelp: THREE.BufferGeometry,
    bubble: THREE.BufferGeometry,
    anim: AnimatedProp[]
  ): THREE.Group {
    const g = new THREE.Group();
    // Reef limestone mound & organic branching staghorn coral
    for (let c = 0; c < 3; c++) {
      const mound = new THREE.Mesh(rock, this.rockDarkMat);
      mound.position.set(-5.6 + c * 5.6, CAVE_FLOOR_Y + 0.2, -4.4 - (c % 2) * 2.1);
      mound.scale.set(0.9, 0.48, 0.85);
      g.add(mound);

      const cg = new THREE.Group();
      cg.position.set(-5.6 + c * 5.6, CAVE_FLOOR_Y + 0.55, -4.2 - (c % 2) * 2.0);
      const cMat = (c + idx) % 2 === 0 ? this.coralPinkMat : this.coralOchreMat;
      for (let b = 0; b < 3; b++) {
        const branch = new THREE.Mesh(coralBranch, cMat);
        branch.rotation.z = Math.PI + (b - 1) * 0.42;
        branch.rotation.y = b * 1.1 + idx;
        branch.scale.setScalar(0.55 + (b === 1 ? 0.25 : 0));
        cg.add(branch);
      }
      g.add(cg);
    }
    // Gently swaying kelp forest ribbons
    for (let k = 0; k < 4; k++) {
      const km = new THREE.Mesh(kelp, this.kelpMat);
      km.position.set(-6.4 + k * 4.4, CAVE_FLOOR_Y + 0.15, -5.8 - (k % 2) * 1.2);
      km.scale.set(1.1, 0.85 + hash1(idx + k) * 0.55, 1.0);
      g.add(km);
      anim.push({ obj: km, kind: 'sway', baseY: km.position.y, baseRotZ: 0, baseScale: 1, phase: k * 1.2 + idx, speed: 1.5 });
    }
    // Rising specular bubbles
    for (let u = 0; u < 4; u++) {
      const bm = new THREE.Mesh(bubble, this.oceanBubbleMat);
      bm.position.set(-5.8 + u * 3.9, -2.5 + u * 1.4, -3.5 - (u % 2) * 1.6);
      const sc = 0.55 + hash1(u * 3 + idx) * 0.65;
      bm.scale.setScalar(sc);
      g.add(bm);
      anim.push({ obj: bm, kind: 'bubble', baseY: bm.position.y, baseRotZ: 0, baseScale: sc, phase: u * 1.6, speed: 1.4 + u * 0.25 });
    }
    return g;
  }

  private buildAlien(
    idx: number,
    ribA: THREE.BufferGeometry,
    ribB: THREE.BufferGeometry,
    pod: THREE.BufferGeometry,
    ring: THREE.BufferGeometry,
    anim: AnimatedProp[]
  ): THREE.Group {
    const g = new THREE.Group();
    // Ribbed biomechanical arches
    for (let p = 0; p < 2; p++) {
      const rib = new THREE.Mesh((p + idx) % 2 === 0 ? ribA : ribB, this.xenoCarapaceMat);
      rib.position.set(-4.8 + p * 9.6, 0, -5.5);
      rib.rotation.y = p === 0 ? 0.35 : -0.35;
      g.add(rib);
    }
    // Suspended translucent glowing bio-pod in organic collar
    const podGroup = new THREE.Group();
    podGroup.position.set((hash1(idx * 5) - 0.5) * 4.5, idx % 2 === 0 ? 1.45 : -1.55, -5.0);
    const shell = new THREE.Mesh(pod, this.alienPodMat);
    podGroup.add(shell);
    const collar = new THREE.Mesh(ring, this.xenoCarapaceMat);
    collar.scale.setScalar(0.92);
    podGroup.add(collar);
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), this.alienGlowMat);
    this.disposableGeometries.push(core.geometry);
    podGroup.add(core);
    g.add(podGroup);
    anim.push({ obj: podGroup, kind: 'bob', baseY: podGroup.position.y, baseRotZ: 0, baseScale: 1, phase: idx * 1.8, speed: 1.2 });
    return g;
  }

  private buildHaunted(
    idx: number,
    gothicArch: THREE.BufferGeometry,
    block: THREE.BufferGeometry,
    cobweb: THREE.BufferGeometry,
    mist: THREE.BufferGeometry,
    anim: AnimatedProp[]
  ): THREE.Group {
    const g = new THREE.Group();
    // Pointed ruined gothic stone archway
    const arch = new THREE.Mesh(gothicArch, this.ruinStoneMat);
    arch.position.set(0, CAVE_FLOOR_Y + 4.35, -6.2);
    arch.rotation.z = idx % 2 === 0 ? 0.03 : -0.025;
    g.add(arch);

    // Corner draped cobwebs (alpha cutout!)
    const webL = new THREE.Mesh(cobweb, this.cobwebMat);
    webL.position.set(-2.9, CAVE_CEILING_Y - 1.75, -5.35);
    g.add(webL);
    const webR = new THREE.Mesh(cobweb, this.cobwebMat);
    webR.position.set(3.2, CAVE_CEILING_Y - 1.65, -5.35);
    webR.scale.x = -1;
    g.add(webR);

    // Leaning weathered tombstones & wrought iron lantern post
    for (let t = 0; t < 2; t++) {
      const slab = new THREE.Mesh(block, this.ruinStoneMat);
      slab.position.set(-3.4 + t * 6.8, CAVE_FLOOR_Y + 0.9, -4.3);
      slab.scale.set(0.75, 1.55, 0.32);
      slab.rotation.z = (t === 0 ? -1 : 1) * 0.16;
      g.add(slab);
    }

    const lantern = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15), this.ghostGlowMat);
    lantern.position.set(idx % 2 === 0 ? -2.2 : 2.2, 1.5, -4.1);
    this.disposableGeometries.push(lantern.geometry);
    g.add(lantern);
    anim.push({ obj: lantern, kind: 'bob', baseY: 1.5, baseRotZ: 0, baseScale: 1, phase: idx * 2.2, speed: 1.3 });

    const fog = new THREE.Mesh(mist, this.mistMat);
    fog.position.set(0, CAVE_FLOOR_Y + 1.3, -4.9);
    fog.scale.set(2.1, 1.0, 1.0);
    g.add(fog);
    return g;
  }

  private buildGalaxy(
    idx: number,
    rockA: THREE.BufferGeometry,
    rockB: THREE.BufferGeometry,
    portalRing: THREE.BufferGeometry,
    portalDisk: THREE.BufferGeometry,
    crystal: THREE.BufferGeometry,
    anim: AnimatedProp[]
  ): THREE.Group {
    const g = new THREE.Group();
    // Shattered floating cosmic asteroid islands with crystal undersides
    for (let a = 0; a < 3; a++) {
      const ast = new THREE.Group();
      ast.position.set(-6.0 + a * 6.0, -2.2 + ((a + idx) % 3) * 2.4, -5.8 - (a % 2) * 1.9);
      const body = new THREE.Mesh(a % 2 === 0 ? rockA : rockB, this.galaxyRockMat);
      body.scale.set(0.95 + (a % 2) * 0.3, 0.5, 0.9);
      ast.add(body);
      const spire = new THREE.Mesh(crystal, this.crystalVioletMat);
      spire.rotation.z = Math.PI;
      spire.position.y = -0.3;
      spire.scale.setScalar(0.58);
      ast.add(spire);
      g.add(ast);
      anim.push({ obj: ast, kind: 'bob', baseY: ast.position.y, baseRotZ: 0, baseScale: 1, phase: a * 1.7 + idx, speed: 0.75 });
    }
    // Rotating celestial portal ring with swirling galaxy energy disk
    const portal = new THREE.Group();
    portal.position.set(0, 0.15, -7.8);
    const rim = new THREE.Mesh(portalRing, this.galaxyRimMat);
    const disk = new THREE.Mesh(portalDisk, this.portalCoreMat);
    portal.add(rim);
    portal.add(disk);
    g.add(portal);
    anim.push({ obj: disk, kind: 'portal', baseY: 0, baseRotZ: 0, baseScale: 1, phase: idx, speed: 0.85 });
    return g;
  }

  private getPBRForMap(mapId: MapId): PBRMaterialMaps {
    switch (mapId) {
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

  public setMap(mapId: MapId): void {
    this.activeMap = mapId;
    this.ensureMapLoaded(mapId);
    this.applyMapSurfaceMaterials(mapId);
  }

  private applyMapSurfaceMaterials(mapId: MapId): void {
    this.textures.ensureMapTextures(mapId);
    const cfg = getMapConfig(mapId);
    const pbr = this.getPBRForMap(mapId);

    this.rockMat.map = pbr.map;
    this.rockMat.normalMap = pbr.normalMap;
    this.rockMat.roughnessMap = pbr.roughnessMap;
    this.rockMat.aoMap = pbr.aoMap;
    this.rockMat.needsUpdate = true;

    this.rockDarkMat.map = pbr.map;
    this.rockDarkMat.normalMap = pbr.normalMap;
    this.rockDarkMat.roughnessMap = pbr.roughnessMap;
    this.rockDarkMat.aoMap = pbr.aoMap;
    this.rockDarkMat.needsUpdate = true;

    this.vistaRidgeMat.map = pbr.map;
    this.vistaRidgeMat.color.setHex(cfg.rockDarkColor);
    this.vistaRidgeMat.needsUpdate = true;

    // Toggle cosmic nebula sky dome for Galaxy Cave (open rifts)
    if (this.nebulaBackdrop) {
      this.nebulaBackdrop.visible = mapId === 'galaxy';
    }

    // Swap liquid map cleanly for Lava World vs water/ice/mist rivers
    if (mapId === 'lava') {
      this.liquidMat.map = this.textures.lavaFlowMap;
      this.liquidMat.color.setHex(0xffffff);
      this.liquidMat.emissiveMap = this.textures.lavaEmissiveMap;
      this.liquidMat.emissive.setHex(0xffffff);
      this.liquidMat.emissiveIntensity = 1.65;
      this.liquidMat.roughness = 0.45;
      this.liquidMat.clearcoat = 0.25;
    } else {
      this.liquidMat.map = null;
      this.liquidMat.emissiveMap = null;
      this.liquidMat.color.setHex(cfg.floorLiquidColor);
      this.liquidMat.emissive.setHex(cfg.floorLiquidEmissive);
      this.liquidMat.emissiveIntensity = cfg.floorLiquidIntensity;
      this.liquidMat.roughness = mapId === 'frozen' ? 0.08 : 0.14;
      this.liquidMat.clearcoat = 1.0;
    }
    this.liquidMat.needsUpdate = true;

    // Volumetric light-shaft tint & intensity tuned per atmosphere
    this.shaftMat.color.setHex(cfg.accentGlowHex);
    this.shaftMat.opacity =
      mapId === 'ocean' ? 0.2 : mapId === 'frozen' || mapId === 'crystal' ? 0.14 : mapId === 'lava' ? 0.09 : 0.11;

    // Show/hide subtle dripping water droplets depending on cave humidity
    const wetCave = mapId === 'crystal' || mapId === 'jungle' || mapId === 'ocean' || mapId === 'haunted';
    for (const d of this.drips) {
      d.mesh.visible = wetCave;
    }

    // Subtle mist color tinting per biome
    this.mistMat.color.setHex(
      mapId === 'shadow' ? 0x6d28d9 : mapId === 'haunted' ? 0x94a3b8 : mapId === 'jungle' ? 0xd1fae5 : 0xcbd5e1
    );
  }

  public setCrystalZone(zoneId: CrystalZoneId): void {
    if (this.activeCrystalZone === zoneId) return;
    this.activeCrystalZone = zoneId;
    this.ensureCrystalZoneBuilt(zoneId);
    if (this.activeMap !== 'crystal') return;
    const zCfg = CRYSTAL_ZONES[zoneId];
    this.shaftMat.color.setHex(zCfg.shaftHex);
    this.shaftMat.opacity = zCfg.shaftOpacity;
  }

  public resetToMap(mapId: MapId): void {
    this.activeMap = mapId;
    this.activeCrystalZone = 'forest';
    this.ensureMapLoaded(mapId);
    const cfg = getMapConfig(mapId);
    this.applyMapSurfaceMaterials(mapId);

    this.rockMat.color.setHex(cfg.rockColor);
    this.rockMat.metalness = cfg.rockMetalness;
    this.rockDarkMat.color.setHex(cfg.rockDarkColor);
    this.ambientMat.color.setHex(cfg.particleColorHex);
    this.particleSpeedY = cfg.particleSpeedY;

    for (const chunk of this.chunks) {
      for (const id of MAP_ORDER) {
        const mg = chunk.mapGroups[id];
        if (mg) mg.visible = id === mapId;
      }
      if (mapId === 'crystal') {
        for (const zId of CRYSTAL_ZONE_ORDER) {
          const zg = chunk.crystalZoneGroups[zId];
          if (zg) zg.visible = zId === 'forest';
        }
      }
    }
  }

  public update(dt: number, scrollSpeed: number): void {
    const cfg = getMapConfig(this.activeMap);
    const blend = Math.min(1, dt * 1.8);
    this.elapsedTime += dt;

    _cA.setHex(cfg.rockColor);
    this.rockMat.color.lerp(_cA, blend);
    this.rockMat.metalness = THREE.MathUtils.lerp(this.rockMat.metalness, cfg.rockMetalness, blend);

    _cB.setHex(cfg.rockDarkColor);
    this.rockDarkMat.color.lerp(_cB, blend);

    if (this.activeMap === 'crystal') {
      const zCfg = CRYSTAL_ZONES[this.activeCrystalZone];
      _cA.setHex(zCfg.rockTint);
      this.rockMat.color.lerp(_cA, blend * 0.7);
      _cA.setHex(zCfg.liquidColor);
      this.liquidMat.color.lerp(_cA, blend * 0.7);
      _cB.setHex(zCfg.liquidEmissive);
      this.liquidMat.emissive.lerp(_cB, blend * 0.7);
      this.liquidMat.emissiveIntensity = THREE.MathUtils.lerp(this.liquidMat.emissiveIntensity, zCfg.liquidIntensity, blend * 0.7);
    } else if (this.activeMap !== 'lava') {
      _cA.setHex(cfg.floorLiquidColor);
      this.liquidMat.color.lerp(_cA, blend);
      _cB.setHex(cfg.floorLiquidEmissive);
      this.liquidMat.emissive.lerp(_cB, blend);
      this.liquidMat.emissiveIntensity = THREE.MathUtils.lerp(this.liquidMat.emissiveIntensity, cfg.floorLiquidIntensity, blend);
    }

    _cA.setHex(cfg.particleColorHex);
    this.ambientMat.color.lerp(_cA, blend);
    this.particleSpeedY = THREE.MathUtils.lerp(this.particleSpeedY, cfg.particleSpeedY, blend);

    // Smooth scrolling normal/albedo maps for living liquids & cascades (guarded so inactive biome textures aren't forced at boot)
    this.textures.waterNormalMap.offset.x = (this.elapsedTime * 0.16) % 1;
    this.textures.waterNormalMap.offset.y = Math.sin(this.elapsedTime * 0.35) * 0.08;
    if (this.activeMap === 'lava') {
      this.textures.lavaFlowMap.offset.x = (this.elapsedTime * 0.075) % 1;
      this.textures.lavaFlowMap.offset.y = (this.elapsedTime * 0.025) % 1;
      this.textures.lavaEmissiveMap.offset.copy(this.textures.lavaFlowMap.offset);
    }
    if (this.waterfallMat && (this.activeMap === 'jungle' || (this.activeMap === 'crystal' && this.activeCrystalZone === 'waterfall'))) {
      this.textures.waterfallMap.offset.y = -(this.elapsedTime * 0.85) % 1;
    }
    if (this.nebulaBackdrop && this.nebulaBackdrop.visible) {
      this.textures.nebulaMap.offset.x = (this.elapsedTime * 0.008) % 1;
    }

    // Parallax scroll distant cavern ridges slowly
    const vistaDx = scrollSpeed * dt * 0.16;
    for (const child of this.vistaRidgeGroup.children) {
      child.position.x -= vistaDx;
      if (child.position.x < -30) child.position.x += 110;
    }

    // Recycle main sculpted tunnel chunks
    const dx = scrollSpeed * dt;
    let maxX = -Infinity;
    for (let i = 0; i < this.chunks.length; i++) {
      if (this.chunks[i].x > maxX) maxX = this.chunks[i].x;
    }

    for (let i = 0; i < this.chunks.length; i++) {
      const c = this.chunks[i];
      c.x -= dx;
      if (c.x < -CHUNK_WIDTH * 2.4) {
        c.x = maxX + CHUNK_WIDTH;
        maxX = c.x;
        for (const id of MAP_ORDER) {
          const mg = c.mapGroups[id];
          if (mg) mg.visible = id === this.activeMap;
        }
        if (this.activeMap === 'crystal') {
          for (const zId of CRYSTAL_ZONE_ORDER) {
            const zg = c.crystalZoneGroups[zId];
            if (zg) zg.visible = zId === this.activeCrystalZone;
          }
        }
      }
      c.group.position.x = c.x;

      // Living secondary animations (swaying roots/kelp, rising bubbles, flickering braziers, swirling portals)
      for (let a = 0; a < c.animated.length; a++) {
        const item = c.animated[a];
        const t = this.elapsedTime * item.speed + item.phase;
        if (item.kind === 'sway') {
          item.obj.rotation.z = item.baseRotZ + Math.sin(t) * 0.11;
        } else if (item.kind === 'bob') {
          item.obj.position.y = item.baseY + Math.sin(t) * 0.28;
          item.obj.rotation.y += dt * 0.55;
        } else if (item.kind === 'flicker') {
          const s = 0.88 + Math.sin(t * 1.9) * 0.12 + Math.cos(t * 3.1) * 0.08;
          item.obj.scale.set(s, 0.92 + Math.sin(t * 2.5) * 0.14, 1);
        } else if (item.kind === 'bubble') {
          item.obj.position.y += dt * item.speed;
          item.obj.position.x += Math.sin(t * 2.0) * dt * 0.25;
          if (item.obj.position.y > CAVE_CEILING_Y - 0.5) {
            item.obj.position.y = CAVE_FLOOR_Y + 0.4;
          }
        } else if (item.kind === 'portal') {
          item.obj.rotation.z += dt * item.speed;
        } else if (item.kind === 'mist') {
          const s = item.baseScale * (0.94 + Math.sin(t) * 0.12);
          item.obj.scale.set(s, s * 0.85, 1);
        }
      }
    }

    // Update ambient floating particles (dust, embers, snow, spores, cosmic specks)
    const posAttr = this.ambientPoints.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const idx = i * 3;
      const spd = this.ambientSpeeds[i];
      let px = this.ambientPos[idx] - dx * (0.42 + spd * 0.35);
      let py = this.ambientPos[idx + 1] + this.particleSpeedY * spd * dt;
      px += Math.sin(this.elapsedTime * 1.2 + this.ambientDrift[i]) * dt * 0.22;
      if (px < -24) px += 62;
      if (py > 6.5) py = -6.0;
      if (py < -6.2) py = 6.2;
      this.ambientPos[idx] = px;
      this.ambientPos[idx + 1] = py;
    }
    posAttr.needsUpdate = true;

    // Update subtle ceiling water drips
    for (let i = 0; i < this.drips.length; i++) {
      const d = this.drips[i];
      if (!d.mesh.visible) continue;
      if (d.delay > 0) {
        d.delay -= dt;
        d.mesh.scale.setScalar(0.01);
        continue;
      }
      d.mesh.scale.set(0.65, 2.2, 0.65);
      d.vy -= 14.5 * dt;
      d.y += d.vy * dt;
      d.x -= dx * 0.6;
      if (d.y < CAVE_FLOOR_Y + 0.2 || d.x < -14) {
        d.y = CAVE_CEILING_Y - 0.15;
        d.x = 6 + Math.random() * 24;
        d.vy = 0;
        d.delay = 1.2 + Math.random() * 3.2;
      }
      d.mesh.position.set(d.x, d.y, d.z);
    }
  }

  public dispose(): void {
    this.disposableGeometries.forEach((g) => g.dispose());
    this.disposableMaterials.forEach((m) => m.dispose());
  }
}

function gLavafall(base: THREE.BufferGeometry): THREE.BufferGeometry {
  return base;
}
