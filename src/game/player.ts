import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { getBlockDef, getItemDef, isBlockId } from './blocks';
import { AudioEngine } from './audio';
import { Inventory } from './inventory';
import { TextureAtlas } from './textures';
import { buildToolMesh, buildVoxelAxe } from './toolModels';
import {
  BlockId,
  PLAYER_EYE_HEIGHT,
  PLAYER_HEIGHT,
  PLAYER_RADIUS,
  RaycastHit,
} from './types';
import { VoxelWorld } from './world';

export type CameraMode = 'first' | 'third_back' | 'third_front';

export class PlayerController {
  public readonly pos = new THREE.Vector3(0, 42, 0);
  public readonly vel = new THREE.Vector3();
  public yaw = 0;
  public pitch = 0;
  public cameraMode: CameraMode = 'first';

  public onGround = false;
  public inWater = false;
  public headUnderwater = false;
  public sprinting = false;
  public flying = false;
  public noClip = false;
  public allowFlight = false;
  public creativeMode = false;
  public hungerDrainMult = 1.0;

  public health = 20;
  public maxHealth = 20;
  public hunger = 20;
  public maxHunger = 20;
  public oxygen = 10;
  public maxOxygen = 10;
  private hungerTimer = 0;
  private oxygenTimer = 0;
  private drownTimer = 0;
  private fallStartY: number | null = null;
  private stepDist = 0;
  private bobPhase = 0;

  // Third-person voxel character avatar
  public readonly avatarGroup = new THREE.Group();
  private readonly avHead: THREE.Mesh;
  private readonly avArmL: THREE.Mesh;
  private readonly avArmR: THREE.Mesh;
  private readonly avLegL: THREE.Mesh;
  private readonly avLegR: THREE.Mesh;
  private readonly avCape: THREE.Mesh;

  // Held viewmodel
  public readonly handGroup = new THREE.Group();
  private readonly handMesh: THREE.Mesh;
  private toolModel: THREE.Group | null = null;
  private heldToolType: 'none' | 'axe' | 'pickaxe' | 'sword' = 'none';
  private swingTime = 0;
  private idleTime = 0;
  private atlasRef: TextureAtlas | null = null;
  private readonly itemLoader = new GLTFLoader();
  private readonly itemTemplates: Map<string, THREE.Group> = new Map();
  private lastInvRef: Inventory | null = null;

  // Keys
  private readonly keys: Set<string> = new Set();

  // Breaking state
  public breakingTarget: RaycastHit | null = null;
  public breakProgress = 0; // 0..1

  // Hit outline & cracking overlay
  public readonly outlineBox: THREE.LineSegments;
  public readonly crackOverlay: THREE.Mesh;

  private readonly camera: THREE.PerspectiveCamera;
  private readonly world: VoxelWorld;
  private readonly audio: AudioEngine;
  public baseFov = 75;
  public sensitivity = 1.0;
  public invertY = false;

  constructor(camera: THREE.PerspectiveCamera, scene: THREE.Scene, world: VoxelWorld, audio: AudioEngine) {
    this.camera = camera;
    this.world = world;
    this.audio = audio;

    // Selection outline
    const edges = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.006, 1.006, 1.006));
    this.outlineBox = new THREE.LineSegments(
      edges,
      new THREE.LineBasicMaterial({ color: 0xf5b82e, transparent: true, opacity: 0.92 })
    );
    this.outlineBox.visible = false;
    scene.add(this.outlineBox);

    // Block-breaking progress overlay
    this.crackOverlay = new THREE.Mesh(
      new THREE.BoxGeometry(1.012, 1.012, 1.012),
      new THREE.MeshBasicMaterial({
        color: 0x000000,
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
      })
    );
    this.crackOverlay.visible = false;
    scene.add(this.crackOverlay);

    // First-person hand/tool placeholder attached to camera
    this.handMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.28, 0.18),
      new THREE.MeshLambertMaterial({ color: 0xc89a6b })
    );
    this.handGroup.add(this.handMesh);
    this.handGroup.position.set(0.42, -0.34, -0.58);
    camera.add(this.handGroup);
    scene.add(camera);

    // Handcrafted 3D Voxel Ranger / Adventurer Avatar (visible in 3rd-person modes!)
    const mk = (w: number, h: number, d: number, col: number, x: number, y: number, z: number, rough = 0.82, metal = 0.06) => {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        new THREE.MeshStandardMaterial({ color: col, roughness: rough, metalness: metal })
      );
      m.position.set(x, y, z);
      m.castShadow = true;
      m.receiveShadow = true;
      return m;
    };
    const skin = 0xe3b892;
    const hairDark = 0x3b2416;
    const hairMid = 0x5c3822;
    const jacket = 0x314a3e;     // rugged forest-ranger coat
    const jacketTrim = 0x456656; // collar & lapel accent
    const leather = 0x6b4528;    // warm brown leather
    const leatherDark = 0x472d19;
    const brass = 0xd6ad58;      // muted gold buckle & clasp
    const scarf = 0x8f342d;      // deep crimson explorer scarf
    const pants = 0x363b42;      // slate-charcoal trousers
    const boot = 0x543822;       // warm adventurer leather boots
    const eyeWhite = 0xf4f6f8;
    const eyeIris = 0x268a9c;

    // Torso — layered ranger jacket, chest strap, scarf collar, pouches & brass buckle
    this.avatarGroup.add(mk(0.48, 0.64, 0.26, jacket, 0, 1.04, 0));
    this.avatarGroup.add(mk(0.12, 0.56, 0.275, jacketTrim, 0, 1.04, -0.005)); // inner vest line
    this.avatarGroup.add(mk(0.48, 0.09, 0.28, leatherDark, 0, 0.78, 0)); // waist belt
    this.avatarGroup.add(mk(0.11, 0.1, 0.04, brass, 0, 0.78, -0.15, 0.3, 0.85)); // brass buckle
    this.avatarGroup.add(mk(0.1, 0.12, 0.08, leather, -0.2, 0.76, -0.11)); // belt pouch L
    this.avatarGroup.add(mk(0.08, 0.11, 0.08, leather, 0.2, 0.76, -0.11)); // belt pouch R

    // Diagonal leather chest bandolier
    const strap = mk(0.09, 0.68, 0.285, leather, 0, 1.05, 0);
    strap.rotation.z = 0.55;
    this.avatarGroup.add(strap);

    // Cozy crimson scarf wrapping neck
    this.avatarGroup.add(mk(0.5, 0.11, 0.3, scarf, 0, 1.35, 0, 0.92));
    this.avatarGroup.add(mk(0.11, 0.22, 0.05, scarf, 0.14, 1.24, -0.16, 0.92)); // scarf tail

    // Explorer leather backpack + bedroll on the back!
    const pack = mk(0.38, 0.44, 0.18, leather, 0, 1.06, 0.21, 0.88);
    pack.add(mk(0.32, 0.16, 0.08, leatherDark, 0, 0.08, 0.1)); // front flap
    pack.add(mk(0.07, 0.06, 0.04, brass, 0, 0.02, 0.14, 0.3, 0.85)); // brass clasp
    pack.add(mk(0.42, 0.14, 0.14, 0x9c8f73, 0, 0.27, 0.01, 0.95)); // rolled canvas bedroll
    this.avatarGroup.add(pack);

    // Flowing weathered forest-green cape anchored below shoulders
    this.avCape = mk(0.44, 0.56, 0.03, 0x26382f, 0, 0.96, 0.15, 0.95);
    this.avCape.add(mk(0.44, 0.05, 0.036, brass, 0, -0.26, 0, 0.45, 0.65)); // gold trim hem
    this.avatarGroup.add(this.avCape);

    // Detailed head: layered chestnut hair, sideburns, swept fringe, expressive white+teal eyes & brows
    this.avHead = mk(0.44, 0.44, 0.44, skin, 0, 1.59, 0, 0.78);
    this.avHead.add(mk(0.47, 0.13, 0.47, hairDark, 0, 0.18, 0.01, 0.9)); // crown
    this.avHead.add(mk(0.47, 0.26, 0.11, hairDark, 0, 0.06, 0.19, 0.9)); // back hair
    this.avHead.add(mk(0.24, 0.08, 0.08, hairMid, -0.09, 0.13, -0.21, 0.88)); // swept fringe
    this.avHead.add(mk(0.16, 0.06, 0.07, hairDark, 0.12, 0.14, -0.21, 0.9));
    this.avHead.add(mk(0.06, 0.18, 0.12, hairDark, -0.22, 0.07, -0.04, 0.9)); // sideburn L
    this.avHead.add(mk(0.06, 0.18, 0.12, hairDark, 0.22, 0.07, -0.04, 0.9)); // sideburn R
    // Eyebrows
    this.avHead.add(mk(0.1, 0.025, 0.03, hairDark, -0.1, 0.06, -0.22));
    this.avHead.add(mk(0.1, 0.025, 0.03, hairDark, 0.1, 0.06, -0.22));
    // Expressive eyes (white sclera + teal iris)
    this.avHead.add(mk(0.1, 0.065, 0.02, eyeWhite, -0.1, 0.01, -0.22, 0.3));
    this.avHead.add(mk(0.05, 0.055, 0.026, eyeIris, -0.09, 0.01, -0.224, 0.25));
    this.avHead.add(mk(0.1, 0.065, 0.02, eyeWhite, 0.1, 0.01, -0.22, 0.3));
    this.avHead.add(mk(0.05, 0.055, 0.026, eyeIris, 0.09, 0.01, -0.224, 0.25));
    // Subtle smile / jaw accent
    this.avHead.add(mk(0.1, 0.024, 0.02, 0x9c6e52, 0, -0.12, -0.22));
    this.avatarGroup.add(this.avHead);

    // Arms with shoulder pauldrons, rolled sleeves & leather bracers/gauntlets
    const buildArm = (x: number) => {
      const arm = mk(0.18, 0.6, 0.18, skin, x, 1.04, 0, 0.8);
      arm.add(mk(0.21, 0.26, 0.21, jacket, 0, 0.17, 0)); // upper sleeve
      arm.add(mk(0.23, 0.12, 0.23, leather, 0, 0.26, 0)); // shoulder pauldron
      arm.add(mk(0.2, 0.17, 0.2, leatherDark, 0, -0.12, 0)); // leather forearm bracer
      return arm;
    };
    this.avArmL = buildArm(-0.34);
    this.avArmR = buildArm(0.34);

    // Legs with slate trousers, knee pads & laced brown adventurer boots
    const buildLeg = (x: number) => {
      const leg = mk(0.21, 0.72, 0.21, pants, x, 0.36, 0, 0.88);
      leg.add(mk(0.22, 0.1, 0.05, leatherDark, 0, 0.02, -0.1)); // knee pad
      leg.add(mk(0.23, 0.2, 0.24, boot, 0, -0.26, -0.015, 0.8)); // boot cuff
      leg.add(mk(0.23, 0.05, 0.25, leatherDark, 0, -0.34, -0.015, 0.9)); // thick sole
      return leg;
    };
    this.avLegL = buildLeg(-0.12);
    this.avLegR = buildLeg(0.12);

    this.avatarGroup.add(this.avArmL, this.avArmR, this.avLegL, this.avLegR);
    this.avatarGroup.visible = false;
    scene.add(this.avatarGroup);

    void this.preloadBlenderItems();
  }

  public cycleCameraMode(): CameraMode {
    if (this.cameraMode === 'first') this.cameraMode = 'third_back';
    else if (this.cameraMode === 'third_back') this.cameraMode = 'third_front';
    else this.cameraMode = 'first';
    return this.cameraMode;
  }

  public setAtlas(atlas: TextureAtlas): void {
    this.atlasRef = atlas;
    if (this.lastInvRef) this.updateHeldVisual(this.lastInvRef);
  }

  private async preloadBlenderItems(): Promise<void> {
    const names = ['apple', 'steak', 'torch', 'diamond', 'ingot', 'coal', 'stick', 'wool'];
    await Promise.all(
      names.map(
        (n) =>
          new Promise<void>((resolve) => {
            this.itemLoader.load(
              `./models/items/${n}.glb`,
              (gltf) => {
                this.itemTemplates.set(n, gltf.scene);
                resolve();
              },
              undefined,
              () => resolve()
            );
          })
      )
    );
    if (this.lastInvRef) this.updateHeldVisual(this.lastInvRef);
  }

  private buildHeldBlockMesh(blockId: BlockId, atlas: TextureAtlas): THREE.Mesh {
    const def = getBlockDef(blockId);
    const geo = new THREE.BoxGeometry(0.28, 0.28, 0.28);
    const uvAttr = geo.attributes.uv as THREE.BufferAttribute;
    const faceKeys = [
      def.textures.side, def.textures.side, // +X, -X
      def.textures.top, def.textures.bottom, // +Y, -Y
      def.textures.side, def.textures.side, // +Z, -Z
    ];
    for (let f = 0; f < 6; f++) {
      const uv = atlas.getUV(faceKeys[f]);
      const base = f * 4;
      uvAttr.setXY(base + 0, uv.u0, uv.v1);
      uvAttr.setXY(base + 1, uv.u1, uv.v1);
      uvAttr.setXY(base + 2, uv.u0, uv.v0);
      uvAttr.setXY(base + 3, uv.u1, uv.v0);
    }
    uvAttr.needsUpdate = true;
    const mat = new THREE.MeshStandardMaterial({
      map: atlas.texture,
      normalMap: atlas.normalTexture,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughnessMap: atlas.roughnessTexture,
      roughness: def.renderLayer === 'translucent' ? 0.18 : 0.86,
      metalness: def.renderLayer === 'translucent' ? 0.15 : 0.06,
      transparent: def.renderLayer === 'translucent' || def.renderLayer === 'cutout',
      opacity: def.renderLayer === 'translucent' ? 0.78 : 1.0,
      alphaTest: def.renderLayer === 'cutout' ? 0.45 : 0,
    });
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  }

  public setKey(code: string, down: boolean): void {
    if (down) this.keys.add(code);
    else this.keys.delete(code);
  }

  public clearKeys(): void {
    this.keys.clear();
  }

  public triggerSwing(): void {
    this.swingTime = 0.24;
  }

  public updateHeldVisual(inv: Inventory): void {
    this.lastInvRef = inv;
    const slot = inv.getSelected();
    const mat = this.handMesh.material as THREE.MeshLambertMaterial;

    // Remove previous 3D tool/item model if present
    if (this.toolModel) {
      this.handGroup.remove(this.toolModel);
      this.toolModel = null;
    }

    if (!slot.item) {
      this.heldToolType = 'none';
      this.handMesh.visible = true;
      this.handMesh.scale.set(0.8, 1.2, 0.8);
      mat.color.setHex(0xdcb08a);
      return;
    }

    const def = getItemDef(slot.item);
    if (def.isTool && def.toolType) {
      // Mount our rich handcrafted multi-part 3D voxel tool model!
      this.heldToolType = def.toolType;
      this.handMesh.visible = false;
      const model = slot.item === 'gold_axe'
        ? buildVoxelAxe('gold')
        : buildToolMesh(def.toolType, def.toolTier ?? 1);
      this.toolModel = model;
      // Natural first-person grip orientation (blade facing forward-left)
      this.toolModel.rotation.set(0.08, -Math.PI * 0.42, 0.06);
      this.toolModel.scale.setScalar(1.08);
      this.handGroup.add(this.toolModel);
      return;
    }

    // Check Blender .glb 3D held item models (Torch, Apple, Steak, Diamond, Ingots, Coal, Stick)
    const glbKey =
      slot.item === BlockId.Torch ? 'torch' :
      slot.item === 'apple' ? 'apple' :
      slot.item === 'cooked_beef' || slot.item === 'raw_beef' || slot.item === 'raw_pork' || slot.item === 'raw_chicken' ? 'steak' :
      slot.item === 'diamond' ? 'diamond' :
      slot.item === 'iron_ingot' || slot.item === 'gold_ingot' ? 'ingot' :
      slot.item === 'coal' ? 'coal' :
      slot.item === 'stick' ? 'stick' :
      slot.item === 'wool' ? 'wool' : null;

    if (glbKey && this.itemTemplates.has(glbKey)) {
      this.heldToolType = 'none';
      this.handMesh.visible = false;
      const wrap = new THREE.Group();
      const clone = this.itemTemplates.get(glbKey)!.clone(true);
      if (slot.item === 'gold_ingot') {
        clone.traverse((o) => {
          if ((o as THREE.Mesh).isMesh) {
            const m = ((o as THREE.Mesh).material as THREE.MeshStandardMaterial).clone();
            m.color.setHex(0xf0b429);
            m.roughness = 0.22;
            (o as THREE.Mesh).material = m;
          }
        });
      }
      if (glbKey === 'torch') {
        clone.rotation.set(0.18, 0.2, 0.08);
        clone.scale.setScalar(0.95);
      } else if (glbKey === 'stick') {
        clone.rotation.set(0.25, -0.3, -0.2);
        clone.scale.setScalar(1.05);
      } else if (glbKey === 'apple' || glbKey === 'diamond' || glbKey === 'coal') {
        clone.rotation.set(0.2, 0.5, 0.1);
        clone.scale.setScalar(0.95);
      } else {
        clone.rotation.set(0.35, -0.45, 0.15);
        clone.scale.setScalar(0.92);
      }
      wrap.add(clone);
      this.toolModel = wrap;
      this.handGroup.add(wrap);
      return;
    }

    // Real UV-textured miniature 3D PBR block in hand!
    if (isBlockId(slot.item) && this.atlasRef) {
      this.heldToolType = 'none';
      this.handMesh.visible = false;
      const wrap = new THREE.Group();
      const bMesh = this.buildHeldBlockMesh(slot.item, this.atlasRef);
      bMesh.rotation.set(0.16, 0.65, -0.08);
      wrap.add(bMesh);
      this.toolModel = wrap;
      this.handGroup.add(wrap);
      return;
    }

    this.heldToolType = 'none';
    this.handMesh.visible = true;
    this.handMesh.scale.set(0.65, 0.65, 0.65);
    mat.color.setHex(def.foodValue ? 0xdc2626 : 0xf5b82e);
  }

  public rotate(dx: number, dy: number): void {
    const scale = 0.0022 * this.sensitivity;
    this.yaw -= dx * scale;
    this.pitch -= dy * scale * (this.invertY ? -1 : 1);
    const limit = Math.PI * 0.492;
    this.pitch = Math.max(-limit, Math.min(limit, this.pitch));
  }

  public getLookDirection(): THREE.Vector3 {
    const dir = new THREE.Vector3(0, 0, -1);
    dir.applyEuler(new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ'));
    return dir.normalize();
  }

  public getEyePosition(): THREE.Vector3 {
    return new THREE.Vector3(this.pos.x, this.pos.y + PLAYER_EYE_HEIGHT, this.pos.z);
  }

  // Fast 3D DDA Voxel Raycast
  public raycast(maxDist = 6.2): RaycastHit | null {
    const origin = this.getEyePosition();
    const dir = this.getLookDirection();

    let x = Math.floor(origin.x);
    let y = Math.floor(origin.y);
    let z = Math.floor(origin.z);

    const stepX = dir.x >= 0 ? 1 : -1;
    const stepY = dir.y >= 0 ? 1 : -1;
    const stepZ = dir.z >= 0 ? 1 : -1;

    const tDeltaX = dir.x !== 0 ? Math.abs(1 / dir.x) : 1e9;
    const tDeltaY = dir.y !== 0 ? Math.abs(1 / dir.y) : 1e9;
    const tDeltaZ = dir.z !== 0 ? Math.abs(1 / dir.z) : 1e9;

    let tMaxX = dir.x !== 0 ? ((dir.x > 0 ? x + 1 - origin.x : origin.x - x) * tDeltaX) : 1e9;
    let tMaxY = dir.y !== 0 ? ((dir.y > 0 ? y + 1 - origin.y : origin.y - y) * tDeltaY) : 1e9;
    let tMaxZ = dir.z !== 0 ? ((dir.z > 0 ? z + 1 - origin.z : origin.z - z) * tDeltaZ) : 1e9;

    let dist = 0;
    let nx = 0, ny = 0, nz = 0;

    while (dist <= maxDist) {
      const id = this.world.getBlock(x, y, z);
      if (id !== BlockId.Air && id !== BlockId.Water) {
        return { x, y, z, nx, ny, nz, distance: dist, blockId: id };
      }

      if (tMaxX < tMaxY) {
        if (tMaxX < tMaxZ) {
          x += stepX;
          dist = tMaxX;
          tMaxX += tDeltaX;
          nx = -stepX; ny = 0; nz = 0;
        } else {
          z += stepZ;
          dist = tMaxZ;
          tMaxZ += tDeltaZ;
          nx = 0; ny = 0; nz = -stepZ;
        }
      } else {
        if (tMaxY < tMaxZ) {
          y += stepY;
          dist = tMaxY;
          tMaxY += tDeltaY;
          nx = 0; ny = -stepY; nz = 0;
        } else {
          z += stepZ;
          dist = tMaxZ;
          tMaxZ += tDeltaZ;
          nx = 0; ny = 0; nz = -stepZ;
        }
      }
    }
    return null;
  }

  private collidesAt(px: number, py: number, pz: number): boolean {
    const minX = Math.floor(px - PLAYER_RADIUS);
    const maxX = Math.floor(px + PLAYER_RADIUS);
    const minY = Math.floor(py);
    const maxY = Math.floor(py + PLAYER_HEIGHT - 0.05);
    const minZ = Math.floor(pz - PLAYER_RADIUS);
    const maxZ = Math.floor(pz + PLAYER_RADIUS);

    for (let y = minY; y <= maxY; y++) {
      for (let z = minZ; z <= maxZ; z++) {
        for (let x = minX; x <= maxX; x++) {
          if (this.world.isSolid(x, y, z)) return true;
        }
      }
    }
    return false;
  }

  public update(dt: number, onDamage: (dmg: number) => void): void {
    const wasInWater = this.inWater;
    this.inWater =
      this.world.isWater(this.pos.x, this.pos.y + 0.35, this.pos.z) ||
      this.world.isWater(this.pos.x, this.pos.y + 1.0, this.pos.z);
    this.headUnderwater = this.world.isWater(this.pos.x, this.pos.y + PLAYER_EYE_HEIGHT, this.pos.z);
    if (this.inWater && !wasInWater) {
      this.audio.playSplash();
    }

    // Input direction
    let moveFwd = 0;
    let moveRight = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveFwd += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveFwd -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveRight += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveRight -= 1;

    this.sprinting = (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) && moveFwd > 0 && (this.creativeMode || this.flying || this.hunger > 3);

    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    let wishX = -sin * moveFwd + cos * moveRight;
    let wishZ = -cos * moveFwd - sin * moveRight;
    const len = Math.hypot(wishX, wishZ);
    if (len > 0) {
      wishX /= len;
      wishZ /= len;
    }

    const speed = this.flying ? (this.sprinting ? 13.5 : 8.5) : this.inWater ? 3.5 : this.sprinting ? 7.2 : 4.85;
    const accel = this.flying ? 10 : this.onGround ? 14 : this.inWater ? 6 : 4.5;

    this.vel.x += (wishX * speed - this.vel.x) * Math.min(1, accel * dt);
    this.vel.z += (wishZ * speed - this.vel.z) * Math.min(1, accel * dt);

    // Gravity / Jump / Swimming / Creative or Spectator Flying
    if (this.flying) {
      let wishY = 0;
      if (this.keys.has('Space')) wishY += 1;
      if (this.keys.has('KeyC') || this.keys.has('ControlLeft')) wishY -= 1;
      this.vel.y += (wishY * 7.8 - this.vel.y) * Math.min(1, 10 * dt);
      this.fallStartY = null;
      this.onGround = false;
    } else if (this.inWater) {
      this.vel.y -= 9.0 * dt;
      if (this.keys.has('Space')) {
        this.vel.y = 4.2;
      }
      this.vel.y = Math.max(-4.5, Math.min(4.8, this.vel.y));
      this.fallStartY = null;
    } else {
      this.vel.y -= 24.5 * dt;
      if (this.keys.has('Space') && this.onGround) {
        this.vel.y = 8.6;
        this.onGround = false;
      }
    }

    // Track fall height
    if (!this.flying && !this.onGround && !this.inWater && this.vel.y < -2) {
      if (this.fallStartY === null) this.fallStartY = this.pos.y;
    }

    // Separate-axis collision resolution (clean wall sliding, or noclip for spectator)
    if (this.noClip) {
      this.pos.x += this.vel.x * dt;
      this.pos.y = Math.max(4, Math.min(92, this.pos.y + this.vel.y * dt));
      this.pos.z += this.vel.z * dt;
    } else {
      const nx = this.pos.x + this.vel.x * dt;
      if (!this.collidesAt(nx, this.pos.y, this.pos.z)) {
        this.pos.x = nx;
      } else {
        this.vel.x = 0;
      }

      const nz = this.pos.z + this.vel.z * dt;
      if (!this.collidesAt(this.pos.x, this.pos.y, nz)) {
        this.pos.z = nz;
      } else {
        this.vel.z = 0;
      }

      const ny = this.pos.y + this.vel.y * dt;
      if (!this.collidesAt(this.pos.x, ny, this.pos.z)) {
        this.pos.y = ny;
        this.onGround = false;
      } else {
        if (this.vel.y < 0) {
          this.onGround = true;
          if (!this.creativeMode && !this.flying && this.fallStartY !== null) {
            const drop = this.fallStartY - this.pos.y;
            if (drop > 4.2) {
              const dmg = Math.floor((drop - 3.5) * 1.4);
              if (dmg > 0) onDamage(dmg);
            }
          }
          this.fallStartY = null;
        }
        this.vel.y = 0;
      }
    }

    // Safety floor
    if (this.pos.y < -12) {
      const sp = this.world.findSpawnPoint();
      this.pos.set(sp.x, sp.y + 2, sp.z);
      this.vel.set(0, 0, 0);
      onDamage(4);
    }

    // Walking head bob & footsteps
    const horizSpeed = Math.hypot(this.vel.x, this.vel.z);
    if (this.onGround && horizSpeed > 0.6) {
      this.bobPhase += dt * (this.sprinting ? 12.5 : 9.0);
      this.stepDist += horizSpeed * dt;
      if (this.stepDist > (this.sprinting ? 2.1 : 1.75)) {
        this.stepDist = 0;
        const below = this.world.getBlock(this.pos.x, this.pos.y - 0.2, this.pos.z);
        this.audio.playFootstep(getBlockDef(below).sound);
      }
    } else {
      this.bobPhase *= Math.max(0, 1 - dt * 8);
    }

    // Real oxygen drain & drowning damage underwater (disabled in Creative / Spectator)
    if (!this.creativeMode && !this.noClip) {
      if (this.headUnderwater) {
        this.oxygenTimer += dt;
        if (this.oxygen > 0 && this.oxygenTimer >= 1.35) {
          this.oxygenTimer = 0;
          this.oxygen = Math.max(0, this.oxygen - 1);
        } else if (this.oxygen === 0) {
          this.drownTimer += dt;
          if (this.drownTimer >= 1.05) {
            this.drownTimer = 0;
            onDamage(2);
          }
        }
      } else {
        this.oxygenTimer = 0;
        this.drownTimer = 0;
        if (this.oxygen < this.maxOxygen) {
          this.oxygen = Math.min(this.maxOxygen, this.oxygen + dt * 3.8);
        }
      }
    } else {
      this.oxygen = this.maxOxygen;
    }

    // Subtle hunger drain & health regen (disabled in Creative / Spectator)
    if (!this.creativeMode && !this.noClip) {
      this.hungerTimer += dt * (this.sprinting ? 2.2 : 0.7) * this.hungerDrainMult;
      if (this.hungerTimer >= 16) {
        this.hungerTimer = 0;
        if (this.hunger > 0) this.hunger = Math.max(0, this.hunger - 1);
        if (this.hunger >= 17 && this.health < this.maxHealth) {
          this.health = Math.min(this.maxHealth, this.health + 1);
        } else if (this.hunger === 0) {
          onDamage(1);
        }
      }
    }

    // Smooth camera transform + sprint FOV kick
    const targetFov = this.baseFov + (this.sprinting ? 8 : 0);
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 10);
      this.camera.updateProjectionMatrix();
    }

    const bobY = this.onGround ? Math.sin(this.bobPhase) * 0.045 : 0;
    const bobX = this.onGround ? Math.cos(this.bobPhase * 0.5) * 0.025 : 0;
    const eyePos = new THREE.Vector3(this.pos.x, this.pos.y + PLAYER_EYE_HEIGHT, this.pos.z);

    if (this.cameraMode === 'first') {
      this.avatarGroup.visible = false;
      this.handGroup.visible = !this.noClip;
      this.camera.position.set(eyePos.x + bobX, eyePos.y + bobY, eyePos.z);
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.set(this.pitch, this.yaw, 0);
    } else {
      // Smooth 3rd-person avatar & collision-safe orbit camera
      this.handGroup.visible = false;
      this.avatarGroup.visible = !this.noClip;
      this.avatarGroup.position.copy(this.pos);
      this.avatarGroup.rotation.y = this.yaw;
      this.avHead.rotation.x = THREE.MathUtils.clamp(this.pitch, -0.7, 0.7);

      const limbSwing = this.onGround && horizSpeed > 0.45 ? Math.sin(this.bobPhase) * 0.65 : 0;
      this.avLegL.rotation.x = limbSwing;
      this.avLegR.rotation.x = -limbSwing;
      this.avArmL.rotation.x = -limbSwing * 0.85;
      this.avArmR.rotation.x = this.swingTime > 0 ? -Math.sin((1 - this.swingTime / 0.24) * Math.PI) * 1.4 : limbSwing * 0.85;
      // Gentle cape billow when running/flying
      this.avCape.rotation.x = 0.08 + Math.min(0.55, horizSpeed * 0.06) + Math.sin(this.bobPhase * 0.8) * 0.05;

      const lookDir = this.getLookDirection();
      const targetDist = 4.2;
      const camDir = this.cameraMode === 'third_back' ? lookDir.clone().negate() : lookDir.clone();

      // Ray-march camera back so it never clips inside walls or terrain
      let safeDist = targetDist;
      for (let d = 0.6; d <= targetDist; d += 0.3) {
        const cx = eyePos.x + camDir.x * d;
        const cy = eyePos.y + camDir.y * d + 0.3;
        const cz = eyePos.z + camDir.z * d;
        if (this.world.isSolid(cx, cy, cz)) {
          safeDist = Math.max(0.55, d - 0.35);
          break;
        }
      }

      this.camera.position.set(
        eyePos.x + camDir.x * safeDist,
        eyePos.y + camDir.y * safeDist + 0.3,
        eyePos.z + camDir.z * safeDist
      );
      this.camera.rotation.order = 'YXZ';
      if (this.cameraMode === 'third_back') {
        this.camera.rotation.set(this.pitch, this.yaw, 0);
      } else {
        this.camera.rotation.set(-this.pitch * 0.6, this.yaw + Math.PI, 0);
      }
    }

    // Viewmodel idle breathing + unique tool swing animations
    this.idleTime += dt;
    const idleY = Math.sin(this.idleTime * 2.1) * 0.012;
    const idleRot = Math.cos(this.idleTime * 1.4) * 0.018;
    const basePos = this.heldToolType !== 'none' ? { x: 0.44, y: -0.36, z: -0.56 } : { x: 0.42, y: -0.34, z: -0.58 };

    if (this.swingTime > 0) {
      this.swingTime = Math.max(0, this.swingTime - dt);
      const t = 1 - this.swingTime / 0.24;
      const arc = Math.sin(t * Math.PI);
      if (this.heldToolType === 'axe') {
        // Wide heavy woodcutting chop arc!
        this.handGroup.rotation.set(-arc * 1.15, arc * 0.42, arc * 0.55);
        this.handGroup.position.set(basePos.x - arc * 0.22, basePos.y - arc * 0.1, basePos.z - arc * 0.14);
      } else if (this.heldToolType === 'sword') {
        // Diagonal sweeping slash
        this.handGroup.rotation.set(-arc * 0.65, arc * 0.78, arc * 0.85);
        this.handGroup.position.set(basePos.x - arc * 0.3, basePos.y - arc * 0.05, basePos.z - arc * 0.12);
      } else {
        // Crisp overhead pickaxe strike / hand swing
        this.handGroup.rotation.set(-arc * 0.95, 0, arc * 0.25);
        this.handGroup.position.set(basePos.x - arc * 0.12, basePos.y - arc * 0.08, basePos.z - arc * 0.1);
      }
    } else {
      this.handGroup.rotation.set(idleRot, 0, idleRot * 0.5);
      this.handGroup.position.set(basePos.x, basePos.y + bobY * 0.5 + idleY, basePos.z);
    }
  }

  public updateTargetOutline(hit: RaycastHit | null): void {
    if (!hit) {
      this.outlineBox.visible = false;
      this.crackOverlay.visible = false;
      return;
    }
    this.outlineBox.visible = true;
    this.outlineBox.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);

    if (this.breakProgress > 0.02) {
      this.crackOverlay.visible = true;
      this.crackOverlay.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);
      (this.crackOverlay.material as THREE.MeshBasicMaterial).opacity = Math.min(0.65, this.breakProgress * 0.68);
    } else {
      this.crackOverlay.visible = false;
    }
  }
}
