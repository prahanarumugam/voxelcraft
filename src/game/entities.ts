import * as THREE from 'three';
import { BlockId, ItemId } from './types';
import { VoxelWorld } from './world';

export type MobKind = 'cow' | 'pig' | 'sheep' | 'chicken' | 'zombie' | 'skeleton';

export interface MobEntity {
  id: number;
  kind: MobKind;
  hostile: boolean;
  group: THREE.Group;
  legs: THREE.Mesh[];
  head: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  yaw: number;
  hp: number;
  maxHp: number;
  walkPhase: number;
  aiTimer: number;
  targetYaw: number;
  moving: boolean;
  hurtTimer: number;
  attackCooldown: number;
  radius: number;
  height: number;
}

export interface DroppedItem {
  id: number;
  item: ItemId;
  count: number;
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  age: number;
}

function makeBox(w: number, h: number, d: number, color: number, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshLambertMaterial({ color })
  );
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function buildMobMesh(kind: MobKind): { group: THREE.Group; legs: THREE.Mesh[]; head: THREE.Mesh; radius: number; height: number } {
  const group = new THREE.Group();
  const legs: THREE.Mesh[] = [];
  let head: THREE.Mesh;
  let radius = 0.45;
  let height = 1.4;

  if (kind === 'cow') {
    group.add(makeBox(0.75, 0.65, 1.15, 0x4b3526, 0, 0.85, 0));
    group.add(makeBox(0.78, 0.3, 0.42, 0xe8e2d8, 0, 0.92, 0.1)); // patch
    head = makeBox(0.48, 0.46, 0.46, 0x5c4230, 0, 1.1, 0.72);
    head.add(makeBox(0.14, 0.14, 0.08, 0x1a1a1a, -0.13, 0.06, 0.22));
    head.add(makeBox(0.14, 0.14, 0.08, 0x1a1a1a, 0.13, 0.06, 0.22));
    head.add(makeBox(0.32, 0.18, 0.1, 0xd8b2a4, 0, -0.12, 0.22));
    group.add(head);
    const lPos = [[-0.24, 0.3, -0.4], [0.24, 0.3, -0.4], [-0.24, 0.3, 0.4], [0.24, 0.3, 0.4]];
    for (const [x, y, z] of lPos) {
      const l = makeBox(0.2, 0.6, 0.2, 0x3b281c, x, y, z);
      legs.push(l); group.add(l);
    }
    height = 1.35;
  } else if (kind === 'pig') {
    group.add(makeBox(0.68, 0.52, 0.95, 0xf2a6b3, 0, 0.62, 0));
    head = makeBox(0.46, 0.44, 0.46, 0xf5b3be, 0, 0.76, 0.6);
    head.add(makeBox(0.22, 0.16, 0.12, 0xe88ca0, 0, -0.06, 0.24));
    group.add(head);
    const lPos = [[-0.2, 0.22, -0.32], [0.2, 0.22, -0.32], [-0.2, 0.22, 0.32], [0.2, 0.22, 0.32]];
    for (const [x, y, z] of lPos) {
      const l = makeBox(0.18, 0.44, 0.18, 0xe28d9c, x, y, z);
      legs.push(l); group.add(l);
    }
    height = 1.05;
  } else if (kind === 'sheep') {
    group.add(makeBox(0.76, 0.68, 1.08, 0xf1f5f9, 0, 0.82, 0));
    head = makeBox(0.4, 0.4, 0.44, 0xd8c8b6, 0, 1.05, 0.66);
    group.add(head);
    const lPos = [[-0.22, 0.28, -0.36], [0.22, 0.28, -0.36], [-0.22, 0.28, 0.36], [0.22, 0.28, 0.36]];
    for (const [x, y, z] of lPos) {
      const l = makeBox(0.18, 0.56, 0.18, 0xcebca8, x, y, z);
      legs.push(l); group.add(l);
    }
    height = 1.25;
  } else if (kind === 'chicken') {
    group.add(makeBox(0.36, 0.32, 0.48, 0xffffff, 0, 0.42, 0));
    head = makeBox(0.24, 0.28, 0.24, 0xffffff, 0, 0.66, 0.22);
    head.add(makeBox(0.14, 0.08, 0.14, 0xf59e0b, 0, -0.02, 0.16)); // beak
    head.add(makeBox(0.08, 0.1, 0.08, 0xef4444, 0, -0.1, 0.14)); // wattle
    group.add(head);
    const l1 = makeBox(0.08, 0.28, 0.08, 0xeab308, -0.1, 0.14, 0);
    const l2 = makeBox(0.08, 0.28, 0.08, 0xeab308, 0.1, 0.14, 0);
    legs.push(l1, l2);
    group.add(l1, l2);
    radius = 0.28;
    height = 0.85;
  } else if (kind === 'zombie') {
    group.add(makeBox(0.54, 0.72, 0.28, 0x1d7080, 0, 1.05, 0)); // teal shirt
    head = makeBox(0.46, 0.46, 0.46, 0x5c8c4a, 0, 1.64, 0);
    head.add(makeBox(0.12, 0.08, 0.05, 0x142410, -0.1, 0.05, 0.23));
    head.add(makeBox(0.12, 0.08, 0.05, 0x142410, 0.1, 0.05, 0.23));
    group.add(head);
    // Outstretched arms
    group.add(makeBox(0.2, 0.2, 0.62, 0x5c8c4a, -0.38, 1.25, 0.32));
    group.add(makeBox(0.2, 0.2, 0.62, 0x5c8c4a, 0.38, 1.25, 0.32));
    const l1 = makeBox(0.22, 0.7, 0.22, 0x2c3c8a, -0.14, 0.35, 0);
    const l2 = makeBox(0.22, 0.7, 0.22, 0x2c3c8a, 0.14, 0.35, 0);
    legs.push(l1, l2);
    group.add(l1, l2);
    radius = 0.38;
    height = 1.9;
  } else {
    // skeleton
    group.add(makeBox(0.44, 0.68, 0.22, 0xe2e8f0, 0, 1.06, 0));
    head = makeBox(0.44, 0.44, 0.44, 0xf1f5f9, 0, 1.62, 0);
    head.add(makeBox(0.12, 0.1, 0.05, 0x0f172a, -0.1, 0.04, 0.22));
    head.add(makeBox(0.12, 0.1, 0.05, 0x0f172a, 0.1, 0.04, 0.22));
    group.add(head);
    group.add(makeBox(0.12, 0.12, 0.56, 0xdbe3ec, 0.32, 1.24, 0.28));
    group.add(makeBox(0.12, 0.12, 0.56, 0xdbe3ec, -0.32, 1.24, 0.28));
    const l1 = makeBox(0.13, 0.72, 0.13, 0xdbe3ec, -0.12, 0.36, 0);
    const l2 = makeBox(0.13, 0.72, 0.13, 0xdbe3ec, 0.12, 0.36, 0);
    legs.push(l1, l2);
    group.add(l1, l2);
    radius = 0.36;
    height = 1.88;
  }

  return { group, legs, head, radius, height };
}

const DROP_COLORS: Record<string, number> = {
  [BlockId.Grass]: 0x5ca03c,
  [BlockId.Dirt]: 0x845c3c,
  [BlockId.Stone]: 0x7e8288,
  [BlockId.Cobblestone]: 0x6b6f75,
  [BlockId.Sand]: 0xe0ce98,
  [BlockId.Wood]: 0x6c4e32,
  [BlockId.Planks]: 0xb28a56,
  [BlockId.Leaves]: 0x3e802c,
  coal: 0x24262a,
  iron_ingot: 0xd8dee4,
  gold_ingot: 0xfacc15,
  diamond: 0x22d3ee,
  apple: 0xdc2626,
  raw_beef: 0xef4444,
  raw_pork: 0xf472b6,
  raw_chicken: 0xfde68a,
  wool: 0xf1f5f9,
};

export class EntityManager {
  private readonly scene: THREE.Scene;
  private readonly world: VoxelWorld;
  public readonly mobs: MobEntity[] = [];
  public readonly drops: DroppedItem[] = [];
  private nextId = 1;
  private spawnTimer = 2.0;
  private readonly dropGeo = new THREE.BoxGeometry(0.28, 0.28, 0.28);

  constructor(scene: THREE.Scene, world: VoxelWorld) {
    this.scene = scene;
    this.world = world;
  }

  public spawnInitialWildlife(origin: THREE.Vector3): void {
    const kinds: MobKind[] = ['cow', 'pig', 'sheep', 'chicken'];
    for (let i = 0; i < 12; i++) {
      const angle = (i / 12) * Math.PI * 2 + Math.random() * 0.4;
      const dist = 10 + Math.random() * 24;
      const x = origin.x + Math.cos(angle) * dist;
      const z = origin.z + Math.sin(angle) * dist;
      const y = this.world.getSurfaceY(x, z);
      if (y > 29) {
        this.spawnMob(kinds[i % kinds.length], x, y, z);
      }
    }
  }

  public spawnMob(kind: MobKind, x: number, y: number, z: number): MobEntity {
    const built = buildMobMesh(kind);
    const hostile = kind === 'zombie' || kind === 'skeleton';
    const maxHp = kind === 'zombie' ? 20 : kind === 'skeleton' ? 16 : kind === 'chicken' ? 6 : 12;

    built.group.position.set(x, y, z);
    this.scene.add(built.group);

    const mob: MobEntity = {
      id: this.nextId++,
      kind,
      hostile,
      group: built.group,
      legs: built.legs,
      head: built.head,
      pos: new THREE.Vector3(x, y, z),
      vel: new THREE.Vector3(),
      yaw: Math.random() * Math.PI * 2,
      hp: maxHp,
      maxHp,
      walkPhase: Math.random() * Math.PI * 2,
      aiTimer: 1 + Math.random() * 3,
      targetYaw: Math.random() * Math.PI * 2,
      moving: false,
      hurtTimer: 0,
      attackCooldown: 0,
      radius: built.radius,
      height: built.height,
    };
    this.mobs.push(mob);
    return mob;
  }

  public spawnDrop(item: ItemId, count: number, x: number, y: number, z: number): void {
    const color = DROP_COLORS[String(item)] ?? 0xf5b82e;
    const mesh = new THREE.Mesh(
      this.dropGeo,
      new THREE.MeshLambertMaterial({ color })
    );
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    this.scene.add(mesh);

    this.drops.push({
      id: this.nextId++,
      item,
      count,
      mesh,
      pos: new THREE.Vector3(x, y, z),
      vel: new THREE.Vector3((Math.random() - 0.5) * 2.4, 3.2, (Math.random() - 0.5) * 2.4),
      age: 0,
    });
  }

  public hitMobAtRay(origin: THREE.Vector3, dir: THREE.Vector3, maxDist: number, damage: number): MobEntity | null {
    let best: MobEntity | null = null;
    let bestDist = maxDist;

    for (const m of this.mobs) {
      const center = new THREE.Vector3(m.pos.x, m.pos.y + m.height * 0.55, m.pos.z);
      const toMob = center.sub(origin);
      const proj = toMob.dot(dir);
      if (proj < 0 || proj > bestDist) continue;
      const closestSq = toMob.lengthSq() - proj * proj;
      const hitR = m.radius + 0.35;
      if (closestSq <= hitR * hitR) {
        best = m;
        bestDist = proj;
      }
    }

    if (best) {
      best.hp -= damage;
      best.hurtTimer = 0.22;
      best.vel.x += dir.x * 5.2;
      best.vel.z += dir.z * 5.2;
      best.vel.y = 3.6;
      if (!best.hostile) {
        best.targetYaw = Math.atan2(dir.x, dir.z);
        best.moving = true;
        best.aiTimer = 3.0;
      }

      if (best.hp <= 0) {
        this.dropLootForMob(best);
        this.scene.remove(best.group);
        const idx = this.mobs.indexOf(best);
        if (idx >= 0) this.mobs.splice(idx, 1);
      }
    }

    return best;
  }

  private dropLootForMob(mob: MobEntity): void {
    const { x, y, z } = mob.pos;
    if (mob.kind === 'cow') this.spawnDrop('raw_beef', 2, x, y + 0.6, z);
    else if (mob.kind === 'pig') this.spawnDrop('raw_pork', 2, x, y + 0.5, z);
    else if (mob.kind === 'sheep') this.spawnDrop('wool', 2, x, y + 0.6, z);
    else if (mob.kind === 'chicken') this.spawnDrop('raw_chicken', 1, x, y + 0.4, z);
    else if (mob.kind === 'zombie') this.spawnDrop('apple', 1, x, y + 0.8, z);
    else if (mob.kind === 'skeleton') this.spawnDrop('coal', 2, x, y + 0.8, z);
  }

  public update(
    dt: number,
    playerPos: THREE.Vector3,
    isNight: boolean,
    onPlayerAttacked: (damage: number, knockX: number, knockZ: number) => void,
    onPickup: (item: ItemId, count: number) => void
  ): void {
    // Periodic spawning & despawning
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnTimer = 4.5;
      const hostiles = this.mobs.filter((m) => m.hostile).length;
      const passives = this.mobs.length - hostiles;

      if (isNight && hostiles < 6) {
        const ang = Math.random() * Math.PI * 2;
        const dist = 16 + Math.random() * 14;
        const sx = playerPos.x + Math.cos(ang) * dist;
        const sz = playerPos.z + Math.sin(ang) * dist;
        const sy = this.world.getSurfaceY(sx, sz);
        if (sy > 29) {
          this.spawnMob(Math.random() > 0.35 ? 'zombie' : 'skeleton', sx, sy, sz);
        }
      } else if (!isNight && passives < 12) {
        const ang = Math.random() * Math.PI * 2;
        const dist = 18 + Math.random() * 18;
        const sx = playerPos.x + Math.cos(ang) * dist;
        const sz = playerPos.z + Math.sin(ang) * dist;
        const sy = this.world.getSurfaceY(sx, sz);
        if (sy > 29) {
          const kinds: MobKind[] = ['cow', 'pig', 'sheep', 'chicken'];
          this.spawnMob(kinds[Math.floor(Math.random() * kinds.length)], sx, sy, sz);
        }
      }
    }

    // Update mobs
    for (let i = this.mobs.length - 1; i >= 0; i--) {
      const m = this.mobs[i];
      const dx = playerPos.x - m.pos.x;
      const dz = playerPos.z - m.pos.z;
      const distSq = dx * dx + dz * dz;

      // Despawn far mobs
      if (distSq > 75 * 75) {
        this.scene.remove(m.group);
        this.mobs.splice(i, 1);
        continue;
      }

      if (m.hurtTimer > 0) {
        m.hurtTimer -= dt;
      }
      if (m.attackCooldown > 0) {
        m.attackCooldown -= dt;
      }

      if (m.hostile && distSq < 26 * 26) {
        m.targetYaw = Math.atan2(dx, dz);
        m.moving = distSq > 1.8 * 1.8;
        if (distSq < 2.2 * 2.2 && Math.abs(playerPos.y - m.pos.y) < 2.2 && m.attackCooldown <= 0) {
          m.attackCooldown = 1.25;
          const dist = Math.sqrt(distSq) || 1;
          onPlayerAttacked(m.kind === 'zombie' ? 3 : 2, (dx / dist) * 4.5, (dz / dist) * 4.5);
        }
      } else {
        m.aiTimer -= dt;
        if (m.aiTimer <= 0) {
          m.aiTimer = 2 + Math.random() * 4;
          m.moving = Math.random() > 0.35;
          m.targetYaw = Math.random() * Math.PI * 2;
        }
      }

      // Smooth turn
      let diff = m.targetYaw - m.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      m.yaw += diff * Math.min(1, dt * 6);

      const moveSpeed = m.hostile ? (m.kind === 'zombie' ? 2.55 : 2.3) : 1.55;
      const dirX = Math.sin(m.yaw);
      const dirZ = Math.cos(m.yaw);
      const targetVx = m.moving ? dirX * moveSpeed : 0;
      const targetVz = m.moving ? dirZ * moveSpeed : 0;

      m.vel.x += (targetVx - m.vel.x) * Math.min(1, dt * 7);
      m.vel.z += (targetVz - m.vel.z) * Math.min(1, dt * 7);
      m.vel.y -= 20 * dt;

      // Horizontal move & smooth 1-block step-up (only when walking into a ledge, no jumping loop!)
      const isGroundedNow = this.world.isSolid(m.pos.x, m.pos.y - 0.08, m.pos.z) && m.vel.y <= 0.1;

      const nextX = m.pos.x + m.vel.x * dt;
      if (this.world.isSolid(nextX, m.pos.y + 0.45, m.pos.z)) {
        const canStep =
          isGroundedNow &&
          !this.world.isSolid(nextX, m.pos.y + 1.45, m.pos.z) &&
          !this.world.isSolid(nextX, m.pos.y + 2.0, m.pos.z);
        if (canStep) {
          m.pos.x = nextX;
          m.pos.y = Math.floor(m.pos.y) + 1.0;
          m.vel.y = 0;
        } else {
          m.vel.x = 0;
          if (!m.hostile) m.targetYaw += Math.PI * 0.6;
        }
      } else {
        m.pos.x = nextX;
      }

      const nextZ = m.pos.z + m.vel.z * dt;
      if (this.world.isSolid(m.pos.x, m.pos.y + 0.45, nextZ)) {
        const canStep =
          isGroundedNow &&
          !this.world.isSolid(m.pos.x, m.pos.y + 1.45, nextZ) &&
          !this.world.isSolid(m.pos.x, m.pos.y + 2.0, nextZ);
        if (canStep) {
          m.pos.z = nextZ;
          m.pos.y = Math.floor(m.pos.y) + 1.0;
          m.vel.y = 0;
        } else {
          m.vel.z = 0;
          if (!m.hostile) m.targetYaw -= Math.PI * 0.6;
        }
      } else {
        m.pos.z = nextZ;
      }

      // Gravity & exact ground clamp (feet rest cleanly on top surface of solid block)
      const nextY = m.pos.y + m.vel.y * dt;
      if (m.vel.y <= 0 && this.world.isSolid(m.pos.x, nextY, m.pos.z)) {
        m.pos.y = Math.floor(nextY) + 1.0;
        m.vel.y = 0;
      } else {
        m.pos.y = nextY;
      }

      // Leg animation
      if (m.moving) {
        m.walkPhase += dt * (m.hostile ? 8.5 : 6.0);
      }
      const swing = m.moving ? Math.sin(m.walkPhase) * 0.52 : 0;
      m.legs.forEach((leg, idx) => {
        leg.rotation.x = idx % 2 === 0 ? swing : -swing;
      });
      m.head.rotation.y = Math.sin(m.walkPhase * 0.3) * 0.12;

      m.group.position.copy(m.pos);
      m.group.rotation.y = m.yaw;

      // Hurt flash scale feedback
      const sc = m.hurtTimer > 0 ? 1.08 : 1.0;
      m.group.scale.setScalar(sc);
    }

    // Update dropped items
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      d.age += dt;
      d.vel.y -= 16 * dt;
      d.pos.addScaledVector(d.vel, dt);
      const gy = Math.floor(d.pos.y - 0.14);
      if (this.world.isSolid(d.pos.x, gy, d.pos.z) && d.vel.y < 0) {
        d.pos.y = gy + 1.14;
        d.vel.y = 0;
        d.vel.x *= 0.8;
        d.vel.z *= 0.8;
      }

      // Magnetic pickup near player
      const toPlayer = new THREE.Vector3(playerPos.x, playerPos.y + 0.9, playerPos.z).sub(d.pos);
      const dist = toPlayer.length();
      if (dist < 2.8 && d.age > 0.35) {
        d.pos.addScaledVector(toPlayer.normalize(), dt * 7.5);
      }
      if (dist < 1.15 && d.age > 0.35) {
        onPickup(d.item, d.count);
        this.scene.remove(d.mesh);
        this.drops.splice(i, 1);
        continue;
      }
      if (d.age > 120) {
        this.scene.remove(d.mesh);
        this.drops.splice(i, 1);
        continue;
      }

      d.mesh.position.set(d.pos.x, d.pos.y + Math.sin(d.age * 3.5) * 0.08, d.pos.z);
      d.mesh.rotation.y += dt * 2.1;
    }
  }

  public clear(): void {
    for (const m of this.mobs) this.scene.remove(m.group);
    for (const d of this.drops) this.scene.remove(d.mesh);
    this.mobs.length = 0;
    this.drops.length = 0;
  }
}
