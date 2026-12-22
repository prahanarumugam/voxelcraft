import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { coordHash } from './noise';
import { WATER_LEVEL } from './types';
import { VoxelWorld } from './world';

export class BlenderPropManager {
  private readonly group = new THREE.Group();
  private readonly loader = new GLTFLoader();
  private readonly lanternLights: Array<{ light: THREE.PointLight; phase: number; base: number }> = [];
  private readonly campfireLights: Array<{ light: THREE.PointLight; pos: THREE.Vector3; phase: number }> = [];
  private templates: {
    lantern?: THREE.Group;
    pine?: THREE.Group;
    boulder?: THREE.Group;
    campfire?: THREE.Group;
  } = {};
  private loaded = false;
  private disposed = false;

  constructor(scene: THREE.Scene) {
    scene.add(this.group);
    void this.preload();
  }

  private async preload(): Promise<void> {
    const loadOne = (url: string): Promise<THREE.Group | undefined> =>
      new Promise((resolve) => {
        this.loader.load(
          url,
          (gltf) => {
            const root = gltf.scene;
            root.traverse((obj) => {
              if ((obj as THREE.Mesh).isMesh) {
                const m = obj as THREE.Mesh;
                m.castShadow = true;
                m.receiveShadow = true;
              }
            });
            resolve(root);
          },
          undefined,
          () => resolve(undefined)
        );
      });

    const [lantern, pine, boulder, campfire] = await Promise.all([
      loadOne('./models/ancient_lantern.glb'),
      loadOne('./models/voxel_pine.glb'),
      loadOne('./models/boulder_cluster.glb'),
      loadOne('./models/campfire.glb'),
    ]);
    if (this.disposed) return;
    this.templates = { lantern, pine, boulder, campfire };
    this.loaded = true;
    this.pendingPopulate?.();
  }

  private pendingPopulate: (() => void) | null = null;

  public populateAround(world: VoxelWorld, origin: THREE.Vector3): void {
    const run = () => {
      this.clear();
      if (!this.loaded) return;

      // 0. Cozy glowing Blender campfire right near spawn with warm flickering firelight!
      if (this.templates.campfire) {
        const cx = Math.floor(origin.x + 3) + 0.5;
        const cz = Math.floor(origin.z - 2) + 0.5;
        const cy = world.getSurfaceY(cx, cz);
        if (cy > WATER_LEVEL) {
          const camp = this.templates.campfire.clone(true);
          camp.position.set(cx, cy - 0.03, cz);
          camp.scale.setScalar(1.15);
          this.group.add(camp);

          const fireLight = new THREE.PointLight(0xff7d29, 5.2, 22, 1.45);
          fireLight.position.set(cx, cy + 1.05, cz);
          this.group.add(fireLight);
          this.campfireLights.push({ light: fireLight, pos: new THREE.Vector3(cx, cy + 0.72, cz), phase: 0 });
        }
      }

      // 1. Warm glowing Blender lanterns near spawn to greet the player & reflect in water
      if (this.templates.lantern) {
        const offsets = [
          [4, 2],
          [-5, 6],
          [10, -4],
          [-9, -7],
          [15, 11],
        ];
        offsets.forEach(([ox, oz], idx) => {
          const wx = Math.floor(origin.x + ox) + 0.5;
          const wz = Math.floor(origin.z + oz) + 0.5;
          const sy = world.getSurfaceY(wx, wz);
          if (sy <= WATER_LEVEL) return;

          const clone = this.templates.lantern!.clone(true);
          clone.position.set(wx, sy - 0.02, wz);
          clone.rotation.y = idx * 1.45;
          clone.scale.setScalar(1.05);
          this.group.add(clone);

          const light = new THREE.PointLight(0xffa642, 3.2, 16, 1.5);
          light.position.set(wx + Math.cos(clone.rotation.y) * 0.72, sy + 1.72, wz - Math.sin(clone.rotation.y) * 0.72);
          this.group.add(light);
          this.lanternLights.push({ light, phase: idx * 2.1, base: 3.0 });
        });
      }

      // 2. Sculpted mossy boulder clusters framing riverbanks & clearings
      if (this.templates.boulder) {
        for (let i = 0; i < 14; i++) {
          const ang = (i / 14) * Math.PI * 2 + coordHash(i, world.seed, 19) * 0.4;
          const dist = 8 + coordHash(i, world.seed, 41) * 32;
          const wx = origin.x + Math.cos(ang) * dist;
          const wz = origin.z + Math.sin(ang) * dist;
          const sy = world.getSurfaceY(wx, wz);
          if (sy < WATER_LEVEL) continue;
          const clone = this.templates.boulder.clone(true);
          clone.position.set(wx, sy - 0.15, wz);
          clone.rotation.y = coordHash(i, world.seed, 73) * Math.PI * 2;
          clone.scale.setScalar(0.85 + coordHash(i, world.seed, 88) * 0.75);
          this.group.add(clone);
        }
      }

      // 3. Towering stylized Blender pine/redwood trees framing the valley
      if (this.templates.pine) {
        for (let i = 0; i < 16; i++) {
          const ang = (i / 16) * Math.PI * 2 + coordHash(i, world.seed, 101) * 0.35;
          const dist = 14 + coordHash(i, world.seed, 113) * 38;
          const wx = origin.x + Math.cos(ang) * dist;
          const wz = origin.z + Math.sin(ang) * dist;
          const sy = world.getSurfaceY(wx, wz);
          if (sy <= WATER_LEVEL + 1) continue;
          const clone = this.templates.pine.clone(true);
          clone.position.set(wx, sy - 0.25, wz);
          clone.rotation.y = coordHash(i, world.seed, 127) * Math.PI * 2;
          const s = 0.9 + coordHash(i, world.seed, 139) * 0.65;
          clone.scale.set(s, s * (0.95 + coordHash(i, world.seed, 149) * 0.35), s);
          this.group.add(clone);
        }
      }
    };

    if (this.loaded) run();
    else this.pendingPopulate = run;
  }

  public update(elapsed: number, nightBoost: number, spawnEmber?: (x: number, y: number, z: number) => void): void {
    for (const l of this.lanternLights) {
      const flicker = 0.92 + Math.sin(elapsed * 9.5 + l.phase) * 0.08 + Math.cos(elapsed * 17 + l.phase) * 0.04;
      l.light.intensity = l.base * (0.75 + nightBoost * 0.95) * flicker;
    }
    for (const f of this.campfireLights) {
      const flicker = 0.86 + Math.sin(elapsed * 11.2 + f.phase) * 0.14 + Math.cos(elapsed * 21.5) * 0.08;
      f.light.intensity = (4.8 + nightBoost * 3.8) * flicker;
      if (spawnEmber && Math.random() < 0.22) {
        spawnEmber(f.pos.x, f.pos.y, f.pos.z);
      }
    }
  }

  public clear(): void {
    while (this.group.children.length > 0) {
      this.group.remove(this.group.children[0]);
    }
    this.lanternLights.length = 0;
    this.campfireLights.length = 0;
  }

  public dispose(): void {
    this.disposed = true;
    this.clear();
  }
}
