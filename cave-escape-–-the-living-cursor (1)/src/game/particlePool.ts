import * as THREE from 'three';

interface BurstParticle {
  active: boolean;
  life: number;
  maxLife: number;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rot: THREE.Vector3;
  rotSpeed: THREE.Vector3;
  baseScale: number;
  gravity: number;
  color: THREE.Color;
}

const POOL_SIZE = 160;
const _dummy = new THREE.Object3D();

/**
 * Zero-GC pooled 3D burst particle system rendered with a single InstancedMesh draw call.
 * Used for crystal pickups, near-miss sparks, warning dust, cursor trail, and collision shatters.
 */
export class ParticlePool {
  public readonly mesh: THREE.InstancedMesh;
  private readonly particles: BurstParticle[] = [];
  private cursor = 0;

  constructor(scene: THREE.Scene) {
    const geom = new THREE.OctahedronGeometry(0.14, 0);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });

    this.mesh = new THREE.InstancedMesh(geom, mat, POOL_SIZE);
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    const hiddenColor = new THREE.Color(0xffffff);
    _dummy.scale.set(0, 0, 0);
    _dummy.updateMatrix();

    for (let i = 0; i < POOL_SIZE; i++) {
      this.mesh.setMatrixAt(i, _dummy.matrix);
      this.mesh.setColorAt(i, hiddenColor);
      this.particles.push({
        active: false,
        life: 0,
        maxLife: 1,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        rot: new THREE.Vector3(),
        rotSpeed: new THREE.Vector3(),
        baseScale: 1,
        gravity: 0,
        color: new THREE.Color(0xffffff),
      });
    }

    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    scene.add(this.mesh);
  }

  private next(): BurstParticle {
    const p = this.particles[this.cursor];
    this.cursor = (this.cursor + 1) % POOL_SIZE;
    return p;
  }

  public spawnBurst(
    x: number,
    y: number,
    z: number,
    count: number,
    colorHex: number,
    speed: number,
    scale = 1,
    gravity = -6
  ): void {
    for (let i = 0; i < count; i++) {
      const p = this.next();
      p.active = true;
      p.life = 0;
      p.maxLife = 0.35 + Math.random() * 0.45;
      p.pos.set(x, y, z);
      const angle = Math.random() * Math.PI * 2;
      const spread = (0.35 + Math.random() * 0.85) * speed;
      p.vel.set(Math.cos(angle) * spread, Math.sin(angle) * spread, (Math.random() - 0.5) * speed * 0.8);
      p.rotSpeed.set((Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10);
      p.baseScale = scale * (0.65 + Math.random() * 0.75);
      p.gravity = gravity;
      p.color.setHex(colorHex);
    }
  }

  public spawnTrail(x: number, y: number, z: number, colorHex: number, scrollSpeed: number): void {
    const p = this.next();
    p.active = true;
    p.life = 0;
    p.maxLife = 0.28 + Math.random() * 0.2;
    p.pos.set(x, y + (Math.random() - 0.5) * 0.28, z + (Math.random() - 0.5) * 0.2);
    p.vel.set(-scrollSpeed * 0.42 - Math.random() * 2.2, (Math.random() - 0.5) * 0.9, (Math.random() - 0.5) * 0.4);
    p.rotSpeed.set(3, 5, 2);
    p.baseScale = 0.52 + Math.random() * 0.4;
    p.gravity = 0;
    p.color.setHex(colorHex);
  }

  public spawnDust(x: number, y: number, z: number, colorHex: number): void {
    const p = this.next();
    p.active = true;
    p.life = 0;
    p.maxLife = 0.5 + Math.random() * 0.25;
    p.pos.set(x + (Math.random() - 0.5) * 0.9, y, z + (Math.random() - 0.5) * 0.4);
    p.vel.set((Math.random() - 0.5) * 0.7, -2.2 - Math.random() * 2.4, (Math.random() - 0.5) * 0.5);
    p.rotSpeed.set(2, 2, 2);
    p.baseScale = 0.65 + Math.random() * 0.45;
    p.gravity = -3.5;
    p.color.setHex(colorHex);
  }

  public getActiveCount(): number {
    let count = 0;
    for (let i = 0; i < POOL_SIZE; i++) {
      if (this.particles[i].active) count++;
    }
    return count;
  }

  public clear(): void {
    _dummy.scale.set(0, 0, 0);
    _dummy.updateMatrix();
    for (let i = 0; i < POOL_SIZE; i++) {
      this.particles[i].active = false;
      this.mesh.setMatrixAt(i, _dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  public update(dt: number, scrollDelta: number): void {
    let dirty = false;
    for (let i = 0; i < POOL_SIZE; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      dirty = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        _dummy.scale.set(0, 0, 0);
        _dummy.updateMatrix();
        this.mesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }

      p.vel.y += p.gravity * dt;
      p.pos.x += p.vel.x * dt - scrollDelta * 0.22;
      p.pos.y += p.vel.y * dt;
      p.pos.z += p.vel.z * dt;

      const t = 1 - p.life / p.maxLife;
      const s = p.baseScale * t;
      p.rot.x += p.rotSpeed.x * dt;
      p.rot.y += p.rotSpeed.y * dt;
      p.rot.z += p.rotSpeed.z * dt;
      _dummy.position.copy(p.pos);
      _dummy.rotation.set(p.rot.x, p.rot.y, p.rot.z);
      _dummy.scale.set(s, s, s);
      _dummy.updateMatrix();
      this.mesh.setMatrixAt(i, _dummy.matrix);
      this.mesh.setColorAt(i, p.color);
    }

    if (dirty) {
      this.mesh.instanceMatrix.needsUpdate = true;
      if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    }
  }

  public dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
