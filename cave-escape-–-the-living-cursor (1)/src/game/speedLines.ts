import * as THREE from 'three';

interface SpeedStreak {
  x: number;
  y: number;
  z: number;
  len: number;
  speedMul: number;
  thickness: number;
}

const STREAK_COUNT = 56;
const _dummy = new THREE.Object3D();
const _whiteColor = new THREE.Color(0xffffff);

/**
 * Zero-GC pooled 3D high-speed motion streak ribbons rushing past the camera periphery.
 * Subtle at 1.5x cruise speed and increasingly energetic up to 3.5x peak survival speed.
 * Strictly positioned outside the central sightline so incoming obstacles stay crystal clear.
 */
export class SpeedLines {
  public readonly mesh: THREE.InstancedMesh;
  private readonly mat: THREE.MeshBasicMaterial;
  private readonly streaks: SpeedStreak[] = [];

  constructor(scene: THREE.Scene) {
    const geo = new THREE.PlaneGeometry(1, 0.045);
    this.mat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.12,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });

    this.mesh = new THREE.InstancedMesh(geo, this.mat, STREAK_COUNT);
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    for (let i = 0; i < STREAK_COUNT; i++) {
      const s = this.createStreak(true);
      this.streaks.push(s);
    }

    this.updateMatrices(0);
    scene.add(this.mesh);
  }

  private createStreak(randomX: boolean): SpeedStreak {
    // Push streaks toward upper/lower/background/foreground margins for clean gameplay readability
    const edgeBand = Math.random();
    let y: number;
    let z: number;
    if (edgeBand < 0.42) {
      y = (Math.random() < 0.5 ? 1 : -1) * (2.6 + Math.random() * 2.9);
      z = -2.2 + Math.random() * 6.8;
    } else {
      y = (Math.random() - 0.5) * 9.5;
      z = Math.random() < 0.5 ? -5.0 - Math.random() * 4.5 : 3.2 + Math.random() * 2.8;
    }

    return {
      x: randomX ? -18 + Math.random() * 48 : 24 + Math.random() * 14,
      y,
      z,
      len: 1.6 + Math.random() * 3.8,
      speedMul: 1.25 + Math.random() * 0.95,
      thickness: 0.55 + Math.random() * 0.95,
    };
  }

  public setColor(hex: number): void {
    this.mat.color.setHex(hex).lerp(_whiteColor, 0.55);
  }

  public update(dt: number, scrollSpeed: number, speedRatio: number, isPlaying: boolean): void {
    const activeTarget = isPlaying ? 0.08 + speedRatio * 0.42 : 0.04;
    this.mat.opacity = THREE.MathUtils.lerp(this.mat.opacity, activeTarget, Math.min(1, dt * 4));
    this.mesh.visible = this.mat.opacity > 0.01;
    if (!this.mesh.visible) return;

    const baseDx = scrollSpeed * dt;
    const stretch = isPlaying ? 0.8 + speedRatio * 1.95 : 0.55;

    for (let i = 0; i < STREAK_COUNT; i++) {
      const s = this.streaks[i];
      s.x -= baseDx * s.speedMul * (1.2 + speedRatio * 0.65);
      if (s.x < -22) {
        const next = this.createStreak(false);
        s.x = next.x;
        s.y = next.y;
        s.z = next.z;
        s.len = next.len;
        s.speedMul = next.speedMul;
        s.thickness = next.thickness;
      }

      // Show a subset calmly at low speed, full swarm at high speed
      const visible = i < 16 + Math.floor(speedRatio * (STREAK_COUNT - 16));
      if (!visible) {
        _dummy.scale.set(0, 0, 0);
      } else {
        _dummy.position.set(s.x, s.y, s.z);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.set(s.len * stretch, s.thickness * (0.75 + speedRatio * 0.45), 1);
      }
      _dummy.updateMatrix();
      this.mesh.setMatrixAt(i, _dummy.matrix);
    }

    this.mesh.instanceMatrix.needsUpdate = true;
  }

  private updateMatrices(speedRatio: number): void {
    const stretch = 0.8 + speedRatio * 1.95;
    for (let i = 0; i < STREAK_COUNT; i++) {
      const s = this.streaks[i];
      _dummy.position.set(s.x, s.y, s.z);
      _dummy.scale.set(s.len * stretch, s.thickness, 1);
      _dummy.updateMatrix();
      this.mesh.setMatrixAt(i, _dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  public dispose(): void {
    this.mesh.geometry.dispose();
    this.mat.dispose();
  }
}
