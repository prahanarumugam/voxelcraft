import * as THREE from 'three';

interface Particle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  rotSpeed: THREE.Vector3;
  gravity: number;
  baseScale: number;
}

const BLOCK_COLORS: Record<number, number> = {
  1: 0x5ca03c, // grass
  2: 0x845c3c, // dirt
  3: 0x7e8288, // stone
  4: 0x6b6f75, // cobble
  5: 0xe0ce98, // sand
  6: 0x6c4e32, // wood
  7: 0xb28a56, // planks
  8: 0x3e802c, // leaves
  9: 0x4ca6e8, // water
  10: 0xc2e6ff, // glass
  11: 0x2a2c30, // coal ore
  12: 0xc4a084, // iron ore
  13: 0xeec034, // gold ore
  14: 0x42dae8, // diamond ore
  15: 0xf0f5fc, // snow
  16: 0xa24c38, // bricks
  18: 0xa87c48, // crafting table
  19: 0xffaa22, // torch
  23: 0x488634, // cactus
  24: 0xd4c08a, // sandstone
};

export class ParticleSystem {
  private readonly group: THREE.Group;
  private readonly particles: Particle[] = [];
  private readonly geo = new THREE.BoxGeometry(0.16, 0.16, 0.16);
  private readonly leafGeo = new THREE.BoxGeometry(0.22, 0.04, 0.14);
  private readonly matCache: Map<number, THREE.MeshBasicMaterial | THREE.MeshLambertMaterial> = new Map();

  // Ambient floating sunlit dust motes (GPU Points for zero lag)
  private readonly dustPoints: THREE.Points;
  private readonly dustPositions: Float32Array;
  private readonly dustCount = 140;
  private leafTimer = 0;

  constructor(scene: THREE.Scene) {
    this.group = new THREE.Group();
    scene.add(this.group);

    this.dustPositions = new Float32Array(this.dustCount * 3);
    for (let i = 0; i < this.dustCount; i++) {
      this.dustPositions[i * 3] = (Math.random() - 0.5) * 44;
      this.dustPositions[i * 3 + 1] = (Math.random() - 0.5) * 20;
      this.dustPositions[i * 3 + 2] = (Math.random() - 0.5) * 44;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(this.dustPositions, 3));
    const dustMat = new THREE.PointsMaterial({
      color: 0xfff3c4,
      size: 0.16,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.dustPoints = new THREE.Points(dustGeo, dustMat);
    scene.add(this.dustPoints);
  }

  private getMaterial(color: number, emissive = false): THREE.MeshBasicMaterial | THREE.MeshLambertMaterial {
    const key = emissive ? -color : color;
    let m = this.matCache.get(key);
    if (!m) {
      m = emissive
        ? new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 })
        : new THREE.MeshLambertMaterial({ color });
      this.matCache.set(key, m);
    }
    return m;
  }

  private pushParticle(
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    vel: THREE.Vector3,
    maxLife: number,
    gravity: number,
    baseScale: number,
    rotSpeed: THREE.Vector3
  ): void {
    if (this.particles.length > 180) {
      const old = this.particles.shift()!;
      this.group.remove(old.mesh);
    }
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.scale.setScalar(baseScale);
    this.group.add(m);
    this.particles.push({ mesh: m, vel, life: 0, maxLife, rotSpeed, gravity, baseScale });
  }

  public spawnBlockBreak(x: number, y: number, z: number, blockId: number, count = 14): void {
    const color = BLOCK_COLORS[blockId] ?? 0x9aa0a6;
    const mat = this.getMaterial(color, blockId === 19 || blockId === 14);

    for (let i = 0; i < count; i++) {
      this.pushParticle(
        this.geo,
        mat,
        x + 0.15 + Math.random() * 0.7,
        y + 0.15 + Math.random() * 0.7,
        z + 0.15 + Math.random() * 0.7,
        new THREE.Vector3((Math.random() - 0.5) * 4.2, 2.2 + Math.random() * 3.4, (Math.random() - 0.5) * 4.2),
        0.48 + Math.random() * 0.42,
        14.5,
        0.65 + Math.random() * 0.75,
        new THREE.Vector3((Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12)
      );
    }
  }

  public spawnBlockPlace(x: number, y: number, z: number, blockId: number): void {
    const color = BLOCK_COLORS[blockId] ?? 0xf5d78e;
    const mat = this.getMaterial(color);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      this.pushParticle(
        this.geo,
        mat,
        x + 0.5 + Math.cos(a) * 0.48,
        y + 0.25,
        z + 0.5 + Math.sin(a) * 0.48,
        new THREE.Vector3(Math.cos(a) * 1.4, 1.2 + Math.random() * 0.8, Math.sin(a) * 1.4),
        0.28 + Math.random() * 0.16,
        6.5,
        0.45,
        new THREE.Vector3(4, 4, 4)
      );
    }
  }

  public spawnWaterSplash(x: number, y: number, z: number, count = 12): void {
    const mat = this.getMaterial(0xa8e0ff, true);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 0.8 + Math.random() * 2.2;
      this.pushParticle(
        this.geo,
        mat,
        x + (Math.random() - 0.5) * 0.6,
        y + 0.1,
        z + (Math.random() - 0.5) * 0.6,
        new THREE.Vector3(Math.cos(a) * spd, 2.8 + Math.random() * 2.4, Math.sin(a) * spd),
        0.42 + Math.random() * 0.25,
        12.5,
        0.55 + Math.random() * 0.45,
        new THREE.Vector3(2, 5, 2)
      );
    }
  }

  public spawnWaterBubble(x: number, y: number, z: number): void {
    const mat = this.getMaterial(0xd4f4ff, true);
    this.pushParticle(
      this.geo,
      mat,
      x + (Math.random() - 0.5) * 0.9,
      y,
      z + (Math.random() - 0.5) * 0.9,
      new THREE.Vector3((Math.random() - 0.5) * 0.35, 1.6 + Math.random() * 1.1, (Math.random() - 0.5) * 0.35),
      1.6 + Math.random() * 0.8,
      -0.8,
      0.32 + Math.random() * 0.28,
      new THREE.Vector3(1, 2, 1)
    );
  }

  public spawnTorchEmber(x: number, y: number, z: number): void {
    const isHot = Math.random() > 0.35;
    const mat = this.getMaterial(isHot ? 0xffb838 : 0xff5a1f, true);
    this.pushParticle(
      this.geo,
      mat,
      x + (Math.random() - 0.5) * 0.12,
      y,
      z + (Math.random() - 0.5) * 0.12,
      new THREE.Vector3((Math.random() - 0.5) * 0.45, 1.1 + Math.random() * 0.9, (Math.random() - 0.5) * 0.45),
      0.55 + Math.random() * 0.35,
      -0.4,
      0.32 + Math.random() * 0.2,
      new THREE.Vector3(3, 5, 3)
    );
  }

  public spawnHitSpark(x: number, y: number, z: number, color = 0xff4444, count = 8): void {
    const mat = this.getMaterial(color, true);
    for (let i = 0; i < count; i++) {
      this.pushParticle(
        this.geo,
        mat,
        x + (Math.random() - 0.5) * 0.4,
        y + (Math.random() - 0.5) * 0.4,
        z + (Math.random() - 0.5) * 0.4,
        new THREE.Vector3((Math.random() - 0.5) * 4.5, 2 + Math.random() * 3, (Math.random() - 0.5) * 4.5),
        0.35 + Math.random() * 0.2,
        12,
        0.55,
        new THREE.Vector3(6, 8, 5)
      );
    }
  }

  public updateAmbient(dt: number, elapsed: number, focusPos: THREE.Vector3, isDay: boolean, inForest: boolean): void {
    // Update drifting sunlit motes around player/camera
    this.dustPoints.position.set(focusPos.x, focusPos.y, focusPos.z);
    const mat = this.dustPoints.material as THREE.PointsMaterial;
    mat.color.setHex(isDay ? 0xfff3c4 : 0x8fb8ff);
    mat.opacity = isDay ? 0.45 : 0.22;

    const attr = this.dustPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    for (let i = 0; i < this.dustCount; i++) {
      const idx = i * 3;
      arr[idx] += Math.sin(elapsed * 0.4 + i) * 0.22 * dt;
      arr[idx + 1] += Math.cos(elapsed * 0.3 + i * 0.7) * 0.14 * dt;
      arr[idx + 2] += Math.cos(elapsed * 0.35 + i * 1.1) * 0.2 * dt;
      if (arr[idx + 1] > 12) arr[idx + 1] = -8;
      if (arr[idx + 1] < -8) arr[idx + 1] = 12;
    }
    attr.needsUpdate = true;

    // Gentle falling leaves in forest / plains
    if (inForest && isDay) {
      this.leafTimer -= dt;
      if (this.leafTimer <= 0) {
        this.leafTimer = 0.55 + Math.random() * 0.65;
        const leafColor = Math.random() > 0.3 ? 0x62a83c : 0xd4a63a;
        this.pushParticle(
          this.leafGeo,
          this.getMaterial(leafColor),
          focusPos.x + (Math.random() - 0.5) * 26,
          focusPos.y + 8 + Math.random() * 6,
          focusPos.z + (Math.random() - 0.5) * 26,
          new THREE.Vector3(0.75 + Math.random() * 0.6, -0.8 - Math.random() * 0.5, (Math.random() - 0.5) * 0.6),
          4.2,
          0.15,
          1.0,
          new THREE.Vector3(1.5, 2.2, 1.8)
        );
      }
    }
  }

  public update(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.group.remove(p.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      p.vel.y -= p.gravity * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.x += p.rotSpeed.x * dt;
      p.mesh.rotation.y += p.rotSpeed.y * dt;
      const t = 1 - p.life / p.maxLife;
      p.mesh.scale.setScalar(Math.max(0.01, t * p.baseScale));
    }
  }
}
