import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { AudioEngine } from './audio';
import { BlenderPropManager } from './blenderAssets';
import { CinematicGradeShader } from './cinematicPass';
import { getBlockDef, getItemDef, isBlockId } from './blocks';
import { EntityManager } from './entities';
import { Inventory } from './inventory';
import { buildChunkMeshes } from './mesher';
import { ParticleSystem } from './particles';
import { PlayerController } from './player';
import { SkySystem } from './sky';
import { loadSettings, saveSettings, saveWorld } from './storage';
import { TextureAtlas } from './textures';
import {
  BiomeId,
  BlockId,
  CHUNK_SIZE,
  Difficulty,
  GameMode,
  GameSettings,
  PlayMode,
  PLAYER_HEIGHT,
  PLAYER_RADIUS,
  WorldGenPreset,
  WorldMetadata,
  WorldSaveData,
} from './types';
import { createWaterMaterial } from './water';
import { WaterPhysics } from './waterPhysics';
import { chunkKey, VoxelWorld } from './world';

interface ChunkVisual {
  group: THREE.Group;
  opaque?: THREE.Mesh;
  cutout?: THREE.Mesh;
  water?: THREE.Mesh;
  translucent?: THREE.Mesh;
}

export interface HudSnapshot {
  mode: GameMode;
  playMode: PlayMode;
  difficulty: Difficulty;
  hardcoreDead: boolean;
  flying: boolean;
  health: number;
  maxHealth: number;
  hunger: number;
  maxHunger: number;
  oxygen: number;
  maxOxygen: number;
  selectedSlot: number;
  biome: BiomeId;
  x: number;
  y: number;
  z: number;
  dayCount: number;
  timeOfDay: number;
  fps: number;
  breakProgress: number;
  underwater: boolean;
  hurtFlash: number;
  targetName: string | null;
  pointerLocked: boolean;
}

export class GameEngine {
  public readonly canvas: HTMLCanvasElement;
  public readonly renderer: THREE.WebGLRenderer;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly fog: THREE.FogExp2;
  public readonly atlas: TextureAtlas;
  public readonly audio: AudioEngine;
  public readonly sky: SkySystem;
  public readonly particles: ParticleSystem;
  public readonly blenderProps: BlenderPropManager;
  public readonly waterPhysics = new WaterPhysics();

  private readonly opaqueMat: THREE.MeshStandardMaterial;
  private readonly cutoutMat: THREE.MeshStandardMaterial;
  private readonly translucentMat: THREE.MeshStandardMaterial;
  private readonly waterMat: THREE.ShaderMaterial;
  private readonly windUniform = { value: 0 };

  private readonly composer: EffectComposer;
  private readonly bloomPass: UnrealBloomPass;
  private readonly gradePass: ShaderPass;
  private readonly envRT: THREE.WebGLRenderTarget;
  private readonly torchLight: THREE.PointLight;
  private readonly sunProjVec = new THREE.Vector3();
  private lastAOEnabled = true;

  public world: VoxelWorld;
  public player: PlayerController;
  public entities: EntityManager;
  public inventory: Inventory;

  public settings: GameSettings;
  public mode: GameMode = 'menu';
  public currentWorldMeta: WorldMetadata;

  private readonly chunkVisuals: Map<string, ChunkVisual> = new Map();
  private readonly worldGroup = new THREE.Group();

  private rafId = 0;
  private lastTime = 0;
  private elapsed = 0;
  private fpsAccum = 0;
  private fpsFrames = 0;
  private fpsDisplay = 60;
  private hurtFlash = 0;
  private mouseDownLeft = false;
  private mouseDownRight = false;
  private placeCooldown = 0;
  private menuAngle = 0;
  private lastSpaceTap = 0;
  private uiCallback: ((snap: HudSnapshot) => void) | null = null;
  private invChangeCallback: (() => void) | null = null;
  private toastCallback: ((msg: string) => void) | null = null;
  private uiTimer = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.settings = loadSettings();

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: this.settings.graphicsQuality !== 'low',
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.14;
    this.renderer.shadowMap.enabled = this.settings.graphicsQuality !== 'low';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.fog = new THREE.FogExp2(0xbce0ff, 0.0085);
    this.scene.fog = this.fog;
    this.scene.add(this.worldGroup);

    this.camera = new THREE.PerspectiveCamera(this.settings.fov, window.innerWidth / window.innerHeight, 0.1, 360);

    this.atlas = new TextureAtlas();
    this.audio = new AudioEngine();
    this.audio.setVolume(this.settings.masterVolume);

    this.opaqueMat = new THREE.MeshStandardMaterial({
      map: this.atlas.texture,
      normalMap: this.atlas.normalTexture,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: this.atlas.roughnessTexture,
      roughness: 0.84,
      metalness: 0.08,
      vertexColors: true,
    });
    this.cutoutMat = new THREE.MeshStandardMaterial({
      map: this.atlas.texture,
      roughness: 0.88,
      metalness: 0.02,
      vertexColors: true,
      alphaTest: 0.45,
      side: THREE.DoubleSide,
    });
    // GPU wind sway on leaves, tall grass & flowers
    this.cutoutMat.onBeforeCompile = (shader) => {
      shader.uniforms.uWindTime = this.windUniform;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uWindTime;')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           vec4 wPosWind = modelMatrix * vec4(transformed, 1.0);
           float windAmp = 0.055 * step(0.01, fract(transformed.y));
           transformed.x += sin(uWindTime * 1.9 + wPosWind.x * 0.7 + wPosWind.z * 0.5) * windAmp;
           transformed.z += cos(uWindTime * 1.5 + wPosWind.z * 0.7 - wPosWind.x * 0.4) * windAmp * 0.7;`
        );
    };
    this.translucentMat = new THREE.MeshStandardMaterial({
      map: this.atlas.texture,
      roughnessMap: this.atlas.roughnessTexture,
      roughness: 0.16,
      metalness: 0.12,
      vertexColors: true,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    this.waterMat = createWaterMaterial();

    // Dynamic warm flickering torch light near the player
    this.torchLight = new THREE.PointLight(0xffa43d, 0, 16, 1.6);
    this.scene.add(this.torchLight);

    // Procedural PMREM sky-tinted IBL environment map for real metallic/ore/glass reflections!
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x9ec0e0);
    const envDome = new THREE.Mesh(
      new THREE.SphereGeometry(20, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xdbeaf8, side: THREE.BackSide })
    );
    const envFloor = new THREE.Mesh(
      new THREE.CircleGeometry(18, 16),
      new THREE.MeshBasicMaterial({ color: 0x3b4834 })
    );
    envFloor.rotation.x = -Math.PI / 2;
    envFloor.position.y = -4;
    const envSun = new THREE.Mesh(
      new THREE.SphereGeometry(2.5, 12, 12),
      new THREE.MeshBasicMaterial({ color: 0xfff3d1 })
    );
    envSun.position.set(10, 12, 6);
    envScene.add(envDome, envFloor, envSun);
    this.envRT = pmrem.fromScene(envScene, 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.55;
    pmrem.dispose();

    // Post-processing pipeline (Render -> Bloom -> Volumetric Sun Rays & Color Grade -> Output)
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.34, // dreamy backlit glow strength
      0.78, // wide soft volumetric scatter radius
      0.86  // threshold
    );
    this.composer.addPass(this.bloomPass);
    this.gradePass = new ShaderPass(CinematicGradeShader);
    this.composer.addPass(this.gradePass);
    this.composer.addPass(new OutputPass());

    this.sky = new SkySystem(this.scene, this.fog);
    this.particles = new ParticleSystem(this.scene);
    this.blenderProps = new BlenderPropManager(this.scene);

    const defaultSeed = 420819;
    this.world = new VoxelWorld(defaultSeed);
    this.inventory = new Inventory();
    this.player = new PlayerController(this.camera, this.scene, this.world, this.audio);
    this.player.setAtlas(this.atlas);
    this.entities = new EntityManager(this.scene, this.world);

    const sp = this.world.findSpawnPoint();
    this.player.pos.set(sp.x, sp.y, sp.z);
    this.currentWorldMeta = this.createMeta('Frontier Valley', defaultSeed, sp);

    this.applySettings(this.settings);
    this.primeInitialChunks(Math.min(4, this.settings.renderDistance));
    this.entities.spawnInitialWildlife(this.player.pos);
    this.blenderProps.populateAround(this.world, this.player.pos);

    this.bindEvents();
    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  public onHudUpdate(cb: (snap: HudSnapshot) => void): void {
    this.uiCallback = cb;
  }

  public onInventoryChange(cb: () => void): void {
    this.invChangeCallback = cb;
  }

  public onToast(cb: (msg: string) => void): void {
    this.toastCallback = cb;
  }

  private toast(msg: string): void {
    this.toastCallback?.(msg);
  }

  private createMeta(
    name: string,
    seed: number,
    sp: { x: number; y: number; z: number },
    playMode: PlayMode = 'survival',
    difficulty: Difficulty = 'normal',
    worldGen: WorldGenPreset = 'standard'
  ): WorldMetadata {
    const now = Date.now();
    return {
      id: `world_${now}_${Math.floor(Math.random() * 9999)}`,
      name,
      seed,
      playMode,
      difficulty: playMode === 'hardcore' ? 'hard' : difficulty,
      worldGen,
      hardcoreDead: false,
      createdAt: now,
      lastPlayed: now,
      timeOfDay: 0.14,
      dayCount: 1,
      player: {
        x: sp.x,
        y: sp.y,
        z: sp.z,
        yaw: 0,
        pitch: 0,
        health: 20,
        maxHealth: 20,
        hunger: 20,
        maxHunger: 20,
      },
      inventory: this.inventory.clone(),
      selectedSlot: 0,
      modifiedCount: 0,
    };
  }

  private configurePlayerForMode(): void {
    const pm = this.currentWorldMeta.playMode;
    this.player.creativeMode = pm === 'creative';
    this.player.allowFlight = pm === 'creative';
    this.player.hungerDrainMult = pm === 'hardcore' ? 1.65 : this.currentWorldMeta.difficulty === 'hard' ? 1.35 : this.currentWorldMeta.difficulty === 'easy' ? 0.65 : 1.0;
    if (pm !== 'creative' && this.mode !== 'spectator') {
      this.player.flying = false;
      this.player.noClip = false;
    }
  }

  public applySettings(s: GameSettings): void {
    this.settings = { ...s };
    saveSettings(this.settings);

    this.audio.setVolume(s.masterVolume);
    this.player.sensitivity = s.mouseSensitivity;
    this.player.invertY = s.invertY;
    this.player.baseFov = s.fov;
    this.camera.fov = s.fov;
    this.camera.updateProjectionMatrix();

    const q = s.graphicsQuality;
    const dpr = q === 'ultra' ? Math.min(window.devicePixelRatio, 2) : q === 'high' ? Math.min(window.devicePixelRatio, 1.5) : 1;
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.composer.setSize(window.innerWidth, window.innerHeight);
    this.bloomPass.setSize(window.innerWidth, window.innerHeight);

    const sq = s.shadowQuality;
    if (sq === 'off') {
      this.renderer.shadowMap.enabled = false;
      this.sky.setShadowQuality(false, 512);
    } else if (sq === 'low') {
      this.renderer.shadowMap.enabled = true;
      this.sky.setShadowQuality(true, 512);
    } else if (sq === 'medium') {
      this.renderer.shadowMap.enabled = true;
      this.sky.setShadowQuality(true, 1024);
    } else {
      this.renderer.shadowMap.enabled = true;
      this.sky.setShadowQuality(true, 2048);
    }

    this.atlas.setFilterMode(s.textureQuality === 'smooth');
    this.bloomPass.enabled = s.bloomEnabled;
    this.bloomPass.strength = q === 'ultra' ? 0.36 : q === 'high' ? 0.28 : 0.2;

    if (this.lastAOEnabled !== s.ambientOcclusion) {
      this.lastAOEnabled = s.ambientOcclusion;
      for (const ch of this.world.chunks.values()) ch.dirty = true;
    }

    // Update fog density to hide chunk edges naturally
    const rdBlocks = Math.max(48, s.renderDistance * CHUNK_SIZE);
    this.fog.density = Math.max(0.0052, 1.0 / rdBlocks);
    this.waterMat.uniforms.uFogDensity.value = this.fog.density;
  }

  public startNewWorld(
    name: string,
    seed: number,
    playMode: PlayMode = 'survival',
    difficulty: Difficulty = 'normal',
    worldGen: WorldGenPreset = 'standard'
  ): void {
    this.clearWorldVisuals();
    this.entities.clear();
    this.waterPhysics.clear();

    this.world = new VoxelWorld(seed, undefined, worldGen);
    this.inventory = new Inventory();
    if (playMode === 'creative') {
      this.inventory.giveCreativeKit();
    }
    this.player = new PlayerController(this.camera, this.scene, this.world, this.audio);
    this.player.setAtlas(this.atlas);
    this.entities = new EntityManager(this.scene, this.world);
    this.applySettings(this.settings);

    const sp = this.world.findSpawnPoint();
    this.player.pos.set(sp.x, sp.y, sp.z);
    this.player.health = 20;
    this.player.hunger = 20;
    this.player.updateHeldVisual(this.inventory);
    this.sky.timeOfDay = 0.14;
    this.sky.dayCount = 1;

    this.currentWorldMeta = this.createMeta(name || 'New World', seed, sp, playMode, difficulty, worldGen);
    this.configurePlayerForMode();
    if (playMode === 'creative') {
      this.player.flying = true;
    }
    this.primeInitialChunks(Math.min(4, this.settings.renderDistance));
    this.entities.spawnInitialWildlife(this.player.pos);
    this.blenderProps.populateAround(this.world, this.player.pos);

    this.invChangeCallback?.();
    this.enterPlayMode();
    this.toast(`Created "${this.currentWorldMeta.name}" (${playMode.toUpperCase()})`);
  }

  public loadSavedWorld(save: WorldSaveData): void {
    this.clearWorldVisuals();
    this.entities.clear();
    this.waterPhysics.clear();

    const playMode: PlayMode = save.meta.playMode ?? 'survival';
    const difficulty: Difficulty = save.meta.difficulty ?? (playMode === 'hardcore' ? 'hard' : 'normal');
    const worldGen: WorldGenPreset = save.meta.worldGen ?? 'standard';

    this.world = new VoxelWorld(save.meta.seed, save.modifications, worldGen);
    this.inventory = new Inventory(save.meta.inventory);
    this.inventory.selectedSlot = save.meta.selectedSlot ?? 0;

    this.player = new PlayerController(this.camera, this.scene, this.world, this.audio);
    this.player.setAtlas(this.atlas);
    this.entities = new EntityManager(this.scene, this.world);
    this.applySettings(this.settings);

    const p = save.meta.player;
    this.player.pos.set(p.x, p.y, p.z);
    this.player.yaw = p.yaw;
    this.player.pitch = p.pitch;
    this.player.health = p.health;
    this.player.hunger = p.hunger;
    this.player.updateHeldVisual(this.inventory);

    this.sky.timeOfDay = save.meta.timeOfDay;
    this.sky.dayCount = save.meta.dayCount;
    this.currentWorldMeta = { ...save.meta, playMode, difficulty, worldGen, lastPlayed: Date.now() };
    this.configurePlayerForMode();

    this.primeInitialChunks(Math.min(4, this.settings.renderDistance));
    this.entities.spawnInitialWildlife(this.player.pos);
    this.blenderProps.populateAround(this.world, this.player.pos);

    this.invChangeCallback?.();
    if (this.currentWorldMeta.playMode === 'hardcore' && this.currentWorldMeta.hardcoreDead) {
      this.enterSpectatorMode();
      this.toast('Hardcore world locked — Spectator Mode');
    } else {
      this.enterPlayMode();
      this.toast(`Loaded "${this.currentWorldMeta.name}"`);
    }
  }

  public enterSpectatorMode(): void {
    this.audio.unlock();
    this.mode = 'spectator';
    this.player.flying = true;
    this.player.noClip = true;
    this.player.creativeMode = true;
    this.player.handGroup.visible = false;
    this.player.outlineBox.visible = false;
    this.player.crackOverlay.visible = false;
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.set(this.player.pitch, this.player.yaw, 0);
    this.requestPointerLock();
  }

  public capturePreviewThumbnail(): string | undefined {
    try {
      const c = document.createElement('canvas');
      c.width = 240;
      c.height = 135;
      const ctx = c.getContext('2d');
      if (!ctx) return undefined;
      ctx.drawImage(this.canvas, 0, 0, c.width, c.height);
      return c.toDataURL('image/jpeg', 0.72);
    } catch {
      return undefined;
    }
  }

  public async saveCurrentWorld(): Promise<void> {
    this.currentWorldMeta.lastPlayed = Date.now();
    this.currentWorldMeta.timeOfDay = this.sky.timeOfDay;
    this.currentWorldMeta.dayCount = this.sky.dayCount;
    this.currentWorldMeta.player = {
      x: this.player.pos.x,
      y: this.player.pos.y,
      z: this.player.pos.z,
      yaw: this.player.yaw,
      pitch: this.player.pitch,
      health: this.player.health,
      maxHealth: this.player.maxHealth,
      hunger: this.player.hunger,
      maxHunger: this.player.maxHunger,
    };
    this.currentWorldMeta.inventory = this.inventory.clone();
    this.currentWorldMeta.selectedSlot = this.inventory.selectedSlot;
    this.currentWorldMeta.modifiedCount = this.world.modifications.size;
    const thumb = this.capturePreviewThumbnail();
    if (thumb) this.currentWorldMeta.previewDataUrl = thumb;

    const data: WorldSaveData = {
      meta: this.currentWorldMeta,
      modifications: this.world.serializeModifications(),
    };
    await saveWorld(data);
    this.toast('World saved!');
  }

  public enterPlayMode(): void {
    this.audio.unlock();
    this.mode = 'playing';
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.set(this.player.pitch, this.player.yaw, 0);
    this.player.handGroup.visible = true;
    this.player.updateHeldVisual(this.inventory);
    this.requestPointerLock();
  }

  public pauseGame(): void {
    if (this.mode !== 'playing') return;
    this.mode = 'paused';
    this.mouseDownLeft = false;
    this.mouseDownRight = false;
    this.player.clearKeys();
    if (document.pointerLockElement === this.canvas) {
      document.exitPointerLock();
    }
  }

  public toggleInventory(): void {
    if (this.mode === 'playing') {
      this.mode = 'inventory';
      this.mouseDownLeft = false;
      this.mouseDownRight = false;
      this.player.clearKeys();
      if (document.pointerLockElement === this.canvas) {
        document.exitPointerLock();
      }
      this.invChangeCallback?.();
    } else if (this.mode === 'inventory') {
      this.enterPlayMode();
    }
  }

  public returnToMenu(): void {
    this.mode = 'menu';
    this.mouseDownLeft = false;
    this.mouseDownRight = false;
    this.player.clearKeys();
    this.player.handGroup.visible = false;
    if (document.pointerLockElement === this.canvas) {
      document.exitPointerLock();
    }
  }

  public respawnPlayer(): void {
    const sp = this.world.findSpawnPoint();
    this.player.pos.set(sp.x, sp.y + 1, sp.z);
    this.player.vel.set(0, 0, 0);
    this.player.health = this.player.maxHealth;
    this.player.hunger = this.player.maxHunger;
    this.player.oxygen = this.player.maxOxygen;
    this.enterPlayMode();
  }

  public requestPointerLock(): void {
    try {
      this.canvas.requestPointerLock?.();
    } catch {
      // ignore sandbox/pointerlock denials
    }
  }

  private clearWorldVisuals(): void {
    for (const v of this.chunkVisuals.values()) {
      this.disposeChunkVisual(v);
      this.worldGroup.remove(v.group);
    }
    this.chunkVisuals.clear();
  }

  private disposeChunkVisual(v: ChunkVisual): void {
    v.opaque?.geometry.dispose();
    v.cutout?.geometry.dispose();
    v.water?.geometry.dispose();
    v.translucent?.geometry.dispose();
  }

  private primeInitialChunks(radius: number): void {
    const pcx = Math.floor(this.player.pos.x / CHUNK_SIZE);
    const pcz = Math.floor(this.player.pos.z / CHUNK_SIZE);
    for (let dz = -radius; dz <= radius; dz++) {
      for (let dx = -radius; dx <= radius; dx++) {
        this.world.getOrGenerateChunk(pcx + dx, pcz + dz);
      }
    }
    for (let dz = -radius; dz <= radius; dz++) {
      for (let dx = -radius; dx <= radius; dx++) {
        this.rebuildChunkMesh(pcx + dx, pcz + dz);
      }
    }
  }

  private rebuildChunkMesh(cx: number, cz: number): void {
    const chunk = this.world.getChunk(cx, cz);
    if (!chunk) return;

    const enableAO = this.settings.ambientOcclusion;
    const set = buildChunkMeshes(this.world, chunk, this.atlas, enableAO);
    chunk.dirty = false;

    const k = chunkKey(cx, cz);
    const existing = this.chunkVisuals.get(k);
    if (existing) {
      this.disposeChunkVisual(existing);
      this.worldGroup.remove(existing.group);
    }

    const group = new THREE.Group();
    group.position.set(cx * CHUNK_SIZE, 0, cz * CHUNK_SIZE);
    const vis: ChunkVisual = { group };

    if (set.opaque) {
      const m = new THREE.Mesh(set.opaque, this.opaqueMat);
      m.castShadow = this.settings.graphicsQuality !== 'low';
      m.receiveShadow = true;
      group.add(m);
      vis.opaque = m;
    }
    if (set.cutout) {
      const m = new THREE.Mesh(set.cutout, this.cutoutMat);
      m.castShadow = this.settings.graphicsQuality === 'ultra';
      m.receiveShadow = true;
      group.add(m);
      vis.cutout = m;
    }
    if (set.water) {
      const m = new THREE.Mesh(set.water, this.waterMat);
      m.receiveShadow = true;
      group.add(m);
      vis.water = m;
    }
    if (set.translucent) {
      const m = new THREE.Mesh(set.translucent, this.translucentMat);
      group.add(m);
      vis.translucent = m;
    }

    this.worldGroup.add(group);
    this.chunkVisuals.set(k, vis);
  }

  private streamChunks(): void {
    const rd = this.settings.renderDistance;
    const pcx = Math.floor(this.player.pos.x / CHUNK_SIZE);
    const pcz = Math.floor(this.player.pos.z / CHUNK_SIZE);

    // Unload far chunks
    const maxDist = rd + 2;
    for (const [k, v] of this.chunkVisuals.entries()) {
      const [cxStr, czStr] = k.split(',');
      const cx = Number(cxStr);
      const cz = Number(czStr);
      if (Math.abs(cx - pcx) > maxDist || Math.abs(cz - pcz) > maxDist) {
        this.disposeChunkVisual(v);
        this.worldGroup.remove(v.group);
        this.chunkVisuals.delete(k);
      }
    }

    // Generate up to 1 chunk & rebuild up to 2 meshes per frame (nearest first)
    const missing: Array<{ cx: number; cz: number; d: number }> = [];
    const dirty: Array<{ cx: number; cz: number; d: number }> = [];

    for (let dz = -rd; dz <= rd; dz++) {
      for (let dx = -rd; dx <= rd; dx++) {
        const d = dx * dx + dz * dz;
        if (d > rd * rd + 2) continue;
        const cx = pcx + dx;
        const cz = pcz + dz;
        const chunk = this.world.getChunk(cx, cz);
        if (!chunk) {
          missing.push({ cx, cz, d });
        } else if (chunk.dirty || !this.chunkVisuals.has(chunkKey(cx, cz))) {
          dirty.push({ cx, cz, d });
        }
      }
    }

    if (missing.length > 0) {
      missing.sort((a, b) => a.d - b.d);
      const genBudget = missing.length > 10 ? 2 : 1;
      for (let i = 0; i < Math.min(genBudget, missing.length); i++) {
        const { cx, cz } = missing[i];
        this.world.getOrGenerateChunk(cx, cz);
        this.rebuildChunkMesh(cx, cz);
      }
    }

    if (dirty.length > 0) {
      dirty.sort((a, b) => a.d - b.d);
      for (let i = 0; i < Math.min(2, dirty.length); i++) {
        this.rebuildChunkMesh(dirty[i].cx, dirty[i].cz);
      }
    }
  }

  private damagePlayer(dmg: number): void {
    if (this.mode !== 'playing' || dmg <= 0) return;
    if (this.currentWorldMeta.playMode === 'creative') return;
    const mult = this.currentWorldMeta.playMode === 'hardcore' ? 1.8 : this.currentWorldMeta.difficulty === 'hard' ? 1.45 : this.currentWorldMeta.difficulty === 'easy' ? 0.65 : 1.0;
    const finalDmg = Math.max(1, Math.round(dmg * mult));
    this.player.health = Math.max(0, this.player.health - finalDmg);
    this.hurtFlash = 1.0;
    this.audio.playHurt();
    if (this.player.health <= 0) {
      if (this.currentWorldMeta.playMode === 'hardcore') {
        this.currentWorldMeta.hardcoreDead = true;
        void this.saveCurrentWorld();
      }
      this.mode = 'dead';
      this.mouseDownLeft = false;
      this.mouseDownRight = false;
      this.player.clearKeys();
      if (document.pointerLockElement === this.canvas) {
        document.exitPointerLock();
      }
    }
  }

  private handlePrimaryInteraction(dt: number): void {
    const hit = this.player.raycast(6.2);
    this.player.updateTargetOutline(hit);

    if (!this.mouseDownLeft) {
      this.player.breakProgress = 0;
      this.player.breakingTarget = null;
      return;
    }

    if (!hit) {
      this.player.breakProgress = 0;
      this.player.breakingTarget = null;
      return;
    }

    const def = getBlockDef(hit.blockId);
    if (def.hardness > 1000) return; // bedrock/water

    const sel = this.inventory.getSelected();
    const toolDef = sel.item ? getItemDef(sel.item) : null;
    let speed = 1.0;
    if (toolDef?.isTool) {
      if (def.preferredTool && toolDef.toolType === def.preferredTool) {
        speed = toolDef.mineSpeed ?? 2.0;
      } else {
        speed = 1.25;
      }
    }

    const targetChanged =
      !this.player.breakingTarget ||
      this.player.breakingTarget.x !== hit.x ||
      this.player.breakingTarget.y !== hit.y ||
      this.player.breakingTarget.z !== hit.z;

    if (targetChanged) {
      this.player.breakingTarget = hit;
      this.player.breakProgress = 0;
      this.player.triggerSwing();
    }

    this.player.breakProgress += this.currentWorldMeta.playMode === 'creative'
      ? 2.5
      : (dt * speed) / Math.max(0.08, def.hardness);

    if (this.player.breakProgress >= 1.0) {
      this.player.breakProgress = 0;
      this.player.breakingTarget = null;
      this.player.triggerSwing();

      if (this.world.setBlock(hit.x, hit.y, hit.z, BlockId.Air)) {
        this.waterPhysics.notifyBlockChanged(this.world, hit.x, hit.y, hit.z);
        this.audio.playBreak(def.sound);
        this.particles.spawnBlockBreak(hit.x, hit.y, hit.z, hit.blockId, def.sound === 'wood' ? 18 : 14);

        if (this.currentWorldMeta.playMode !== 'creative') {
          const dropItem = def.drop === null ? null : def.drop !== undefined ? def.drop : hit.blockId;
          if (dropItem !== null) {
            this.entities.spawnDrop(dropItem, def.dropCount ?? 1, hit.x + 0.5, hit.y + 0.4, hit.z + 0.5);
          }

          if (toolDef?.isTool) {
            const broke = this.inventory.damageSelectedTool(1);
            if (broke) {
              this.toast(`${toolDef.name} broke!`);
              this.player.updateHeldVisual(this.inventory);
            }
            this.invChangeCallback?.();
          }
        }
      }
    }
  }

  private tryPlaceOrUse(): void {
    const sel = this.inventory.getSelected();
    if (!sel.item) return;

    const itemDef = getItemDef(sel.item);

    // Eat food!
    if (itemDef.foodValue && this.player.hunger < this.player.maxHunger) {
      this.player.hunger = Math.min(this.player.maxHunger, this.player.hunger + itemDef.foodValue);
      this.player.health = Math.min(this.player.maxHealth, this.player.health + 2);
      this.inventory.consumeSelected(1);
      this.audio.playEat();
      this.player.triggerSwing();
      this.player.updateHeldVisual(this.inventory);
      this.invChangeCallback?.();
      this.toast(`Ate ${itemDef.name}`);
      return;
    }

    if (!isBlockId(sel.item)) return;
    const blockDef = getBlockDef(sel.item);
    if (!blockDef.placeable) return;

    const hit = this.player.raycast(6.2);
    if (!hit) return;

    const tx = hit.x + hit.nx;
    const ty = hit.y + hit.ny;
    const tz = hit.z + hit.nz;

    // Prevent placing block inside player hitbox
    const pMinX = this.player.pos.x - PLAYER_RADIUS;
    const pMaxX = this.player.pos.x + PLAYER_RADIUS;
    const pMinY = this.player.pos.y;
    const pMaxY = this.player.pos.y + PLAYER_HEIGHT;
    const pMinZ = this.player.pos.z - PLAYER_RADIUS;
    const pMaxZ = this.player.pos.z + PLAYER_RADIUS;

    if (
      blockDef.solid &&
      tx + 1 > pMinX && tx < pMaxX &&
      ty + 1 > pMinY && ty < pMaxY &&
      tz + 1 > pMinZ && tz < pMaxZ
    ) {
      return;
    }

    const existing = this.world.getBlock(tx, ty, tz);
    if (existing !== BlockId.Air && existing !== BlockId.Water && existing !== BlockId.TallGrass) return;

    if (this.world.setBlock(tx, ty, tz, sel.item)) {
      this.waterPhysics.notifyBlockChanged(this.world, tx, ty, tz);
      this.audio.playPlace(blockDef.sound);
      this.particles.spawnBlockPlace(tx, ty, tz, sel.item);
      this.player.triggerSwing();
      if (this.currentWorldMeta.playMode !== 'creative') {
        this.inventory.consumeSelected(1);
      }
      this.player.updateHeldVisual(this.inventory);
      this.invChangeCallback?.();
    }
  }

  private tryMeleeAttack(): boolean {
    const sel = this.inventory.getSelected();
    const def = sel.item ? getItemDef(sel.item) : null;
    const dmg = def?.attackDamage ?? 2;
    const mob = this.entities.hitMobAtRay(this.player.getEyePosition(), this.player.getLookDirection(), 3.8, dmg);
    if (mob) {
      this.player.triggerSwing();
      this.particles.spawnHitSpark(mob.pos.x, mob.pos.y + mob.height * 0.55, mob.pos.z, mob.hostile ? 0x65a30d : 0xef4444, 8);
      this.audio.playHurt();
      return true;
    }
    return false;
  }

  private selectHotbarSlot(idx: number): void {
    if (idx < 0 || idx > 8) return;
    this.inventory.selectedSlot = idx;
    this.player.updateHeldVisual(this.inventory);
    this.invChangeCallback?.();
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('mousemove', this.handleMouseMove);
    window.addEventListener('mousedown', this.handleMouseDown);
    window.addEventListener('mouseup', this.handleMouseUp);
    window.addEventListener('wheel', this.handleWheel, { passive: true });
    window.addEventListener('contextmenu', this.handleContextMenu);
    document.addEventListener('pointerlockchange', this.handlePointerLockChange);
  }

  private handleResize = (): void => {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.composer.setSize(window.innerWidth, window.innerHeight);
    this.bloomPass.setSize(window.innerWidth, window.innerHeight);
  };

  private handleContextMenu = (e: MouseEvent): void => {
    if (this.mode === 'playing') e.preventDefault();
  };

  private handlePointerLockChange = (): void => {
    if (document.pointerLockElement !== this.canvas && this.mode === 'playing') {
      // Soft pause when ESC exits pointer lock
      this.pauseGame();
    }
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (e.code === 'Escape') {
      if (this.mode === 'inventory') {
        this.toggleInventory();
      } else if (this.mode === 'paused') {
        this.enterPlayMode();
      } else if (this.mode === 'playing') {
        this.pauseGame();
      }
      return;
    }

    if (e.code === 'KeyE') {
      if (this.mode === 'playing' || this.mode === 'inventory') {
        e.preventDefault();
        this.toggleInventory();
      }
      return;
    }

    if ((e.code === 'F5' || e.code === 'KeyV') && (this.mode === 'playing' || this.mode === 'spectator')) {
      e.preventDefault();
      const next = this.player.cycleCameraMode();
      const label = next === 'first' ? 'First Person' : next === 'third_back' ? 'Third Person (Back)' : 'Third Person (Front)';
      this.toast(`Camera: ${label}`);
      return;
    }

    if (e.code === 'KeyF' && this.mode === 'playing' && this.player.allowFlight) {
      this.player.flying = !this.player.flying;
      this.player.vel.y = 0;
      this.toast(this.player.flying ? 'Flight enabled' : 'Flight disabled');
      return;
    }

    if (e.code === 'Space' && this.mode === 'playing' && this.player.allowFlight) {
      const now = performance.now();
      if (now - this.lastSpaceTap < 280) {
        this.player.flying = !this.player.flying;
        this.player.vel.y = 0;
        this.toast(this.player.flying ? 'Flight enabled' : 'Flight disabled');
      }
      this.lastSpaceTap = now;
    }

    if (this.mode !== 'playing' && this.mode !== 'spectator') return;

    this.player.setKey(e.code, true);
    if (this.mode === 'playing' && e.code.startsWith('Digit')) {
      const n = Number(e.code.replace('Digit', ''));
      if (n >= 1 && n <= 9) this.selectHotbarSlot(n - 1);
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.player.setKey(e.code, false);
  };

  private handleMouseMove = (e: MouseEvent): void => {
    if (this.mode !== 'playing' && this.mode !== 'spectator') return;
    if (document.pointerLockElement === this.canvas) {
      this.player.rotate(e.movementX, e.movementY);
    }
  };

  private handleMouseDown = (e: MouseEvent): void => {
    if (this.mode !== 'playing' && this.mode !== 'spectator') return;
    this.audio.unlock();
    if (document.pointerLockElement !== this.canvas) {
      this.requestPointerLock();
      return;
    }
    if (this.mode === 'spectator') return;
    if (e.button === 0) {
      if (!this.tryMeleeAttack()) {
        this.mouseDownLeft = true;
      }
    } else if (e.button === 2) {
      this.mouseDownRight = true;
      this.tryPlaceOrUse();
      this.placeCooldown = 0.22;
    }
  };

  private handleMouseUp = (e: MouseEvent): void => {
    if (e.button === 0) this.mouseDownLeft = false;
    if (e.button === 2) this.mouseDownRight = false;
  };

  private handleWheel = (e: WheelEvent): void => {
    if (this.mode !== 'playing') return;
    const dir = e.deltaY > 0 ? 1 : -1;
    const next = (this.inventory.selectedSlot + dir + 9) % 9;
    this.selectHotbarSlot(next);
  };

  private loop = (now: number): void => {
    this.rafId = requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.elapsed += dt;

    // FPS tracking
    this.fpsAccum += dt;
    this.fpsFrames++;
    if (this.fpsAccum >= 0.4) {
      this.fpsDisplay = Math.round(this.fpsFrames / this.fpsAccum);
      this.fpsAccum = 0;
      this.fpsFrames = 0;
    }

    if (this.hurtFlash > 0) this.hurtFlash = Math.max(0, this.hurtFlash - dt * 2.8);

    if (this.mode === 'menu') {
      // Cinematic orbit over the actual generated 3D voxel world!
      this.player.handGroup.visible = false;
      this.player.avatarGroup.visible = false;
      this.player.outlineBox.visible = false;
      this.player.crackOverlay.visible = false;
      this.menuAngle += dt * 0.085;
      const radius = 38;
      const cx = this.player.pos.x + Math.cos(this.menuAngle) * radius;
      const cz = this.player.pos.z + Math.sin(this.menuAngle) * radius;
      const cy = Math.max(46, this.player.pos.y + 16 + Math.sin(this.elapsed * 0.25) * 4);
      this.camera.position.set(cx, cy, cz);
      this.camera.lookAt(this.player.pos.x, this.player.pos.y + 2, this.player.pos.z);
      this.sky.update(dt, this.elapsed, this.camera.position, false);
    } else if (this.mode === 'playing') {
      this.player.update(dt, (d) => this.damagePlayer(d));
      this.handlePrimaryInteraction(dt);

      if (this.mouseDownRight) {
        this.placeCooldown -= dt;
        if (this.placeCooldown <= 0) {
          this.tryPlaceOrUse();
          this.placeCooldown = 0.22;
        }
      }

      const isNight = this.sky.state.dayFactor < 0.28 && this.currentWorldMeta.playMode !== 'creative';
      this.entities.update(
        dt,
        this.player.pos,
        isNight,
        (dmg, kx, kz) => {
          if (this.currentWorldMeta.playMode === 'creative') return;
          this.damagePlayer(dmg);
          this.player.vel.x += kx;
          this.player.vel.z += kz;
          this.player.vel.y = 4.2;
        },
        (item, count) => {
          this.inventory.addItem(item, count);
          this.audio.playPickup();
          this.player.updateHeldVisual(this.inventory);
          this.invChangeCallback?.();
        }
      );

      this.sky.update(dt, this.elapsed, this.player.pos, true);
      this.waterPhysics.update(dt, this.world);
      const isUnderground = this.player.pos.y < 24;
      this.audio.updateAmbience(dt, !isNight, isUnderground, this.player.headUnderwater);
      this.streamChunks();
    } else if (this.mode === 'spectator') {
      this.player.update(dt, () => {});
      this.sky.update(dt, this.elapsed, this.player.pos, false);
      this.streamChunks();
    } else {
      this.sky.update(dt, this.elapsed, this.player.pos, false);
    }

    // Dynamic underwater depth fog, caustic distortion & rising air bubbles (MUST run before waterMat uniform sync!)
    const submerged = this.mode === 'playing' && this.player.headUnderwater;
    if (submerged) {
      const depth = Math.max(0, 28 - this.player.pos.y);
      const shallowCol = new THREE.Color(0x0c6e91);
      const deepCol = new THREE.Color(0x041d36);
      this.fog.color.copy(shallowCol).lerp(deepCol, Math.min(1, depth / 14));
      this.fog.density = 0.036 + Math.min(0.045, depth * 0.003);
      if (Math.random() < 0.22) {
        this.particles.spawnWaterBubble(this.player.pos.x, this.player.pos.y + 1.0, this.player.pos.z - 0.6);
      }
    } else {
      const rdBlocks = Math.max(48, this.settings.renderDistance * CHUNK_SIZE);
      this.fog.density = Math.max(0.0052, 1.0 / rdBlocks);
    }

    // Update water & wind shader uniforms
    this.windUniform.value = this.elapsed;
    this.waterMat.uniforms.uTime.value = this.elapsed;
    this.waterMat.uniforms.uSunDir.value.copy(this.sky.state.sunDirection);
    this.waterMat.uniforms.uSunColor.value.copy(this.sky.state.sunColor);
    this.waterMat.uniforms.uSkyTopColor.value.copy(this.sky.state.skyTopColor);
    this.waterMat.uniforms.uSkyColor.value.copy(this.sky.state.horizonColor);
    this.waterMat.uniforms.uFogColor.value.copy(this.fog.color);
    this.waterMat.uniforms.uFogDensity.value = this.fog.density;

    // Dynamic flickering torch light when holding a torch or underground at night
    const selItem = this.inventory.getSelected().item;
    const holdingTorch = selItem === BlockId.Torch && this.mode === 'playing';
    if (holdingTorch) {
      const flicker = 2.6 + Math.sin(this.elapsed * 14) * 0.25 + Math.cos(this.elapsed * 23) * 0.15;
      this.torchLight.intensity = flicker;
      this.torchLight.position.set(this.player.pos.x, this.player.pos.y + 1.5, this.player.pos.z);
      if (Math.random() < 0.08) {
        this.particles.spawnTorchEmber(this.player.pos.x + 0.3, this.player.pos.y + 1.5, this.player.pos.z);
      }
    } else {
      this.torchLight.intensity = 0;
    }

    const focusPos = this.mode === 'menu' ? this.camera.position : this.player.pos;
    const isDay = this.sky.state.dayFactor >= 0.28;
    const biome = this.world.getBiome(focusPos.x, focusPos.z);
    this.blenderProps.update(this.elapsed, 1 - this.sky.state.dayFactor, (x, y, z) =>
      this.particles.spawnTorchEmber(x, y, z)
    );
    this.particles.updateAmbient(dt, this.elapsed, focusPos, isDay, biome === 'forest' || biome === 'plains');
    this.particles.update(dt);

    // Update screen-space sun position & visibility for god-ray / lens glare shader
    this.gradePass.uniforms.uUnderwater.value = submerged ? 1.0 : 0.0;
    this.gradePass.uniforms.uTime.value = this.elapsed;
    this.sunProjVec.copy(this.camera.position).addScaledVector(this.sky.state.sunDirection, 120);
    this.sunProjVec.project(this.camera);
    const inFront = this.sunProjVec.z < 1.0 ? 1.0 : 0.0;
    const sunSx = this.sunProjVec.x * 0.5 + 0.5;
    const sunSy = this.sunProjVec.y * 0.5 + 0.5;
    this.gradePass.uniforms.uSunScreenPos.value.set(sunSx, sunSy);
    const lookAlign = Math.max(0, this.player.getLookDirection().dot(this.sky.state.sunDirection));
    this.gradePass.uniforms.uSunVisibility.value =
      inFront * Math.pow(lookAlign, 1.8) * this.sky.state.dayFactor * (this.mode === 'menu' ? 0.65 : 1.0);
    this.gradePass.uniforms.uSunColor.value.copy(this.sky.state.sunColor);

    if (this.settings.bloomEnabled) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    // Throttled HUD snapshot push (~20Hz)
    this.uiTimer += dt;
    if (this.uiTimer >= 0.05 && this.uiCallback) {
      this.uiTimer = 0;
      const hit = this.mode === 'playing' ? this.player.breakingTarget ?? this.player.raycast(6.2) : null;
      this.uiCallback({
        mode: this.mode,
        playMode: this.currentWorldMeta.playMode,
        difficulty: this.currentWorldMeta.difficulty,
        hardcoreDead: !!this.currentWorldMeta.hardcoreDead,
        flying: this.player.flying,
        health: this.player.health,
        maxHealth: this.player.maxHealth,
        hunger: this.player.hunger,
        maxHunger: this.player.maxHunger,
        oxygen: this.player.oxygen,
        maxOxygen: this.player.maxOxygen,
        selectedSlot: this.inventory.selectedSlot,
        biome: this.world.getBiome(this.player.pos.x, this.player.pos.z),
        x: Math.floor(this.player.pos.x),
        y: Math.floor(this.player.pos.y),
        z: Math.floor(this.player.pos.z),
        dayCount: this.sky.dayCount,
        timeOfDay: this.sky.timeOfDay,
        fps: this.fpsDisplay,
        breakProgress: this.player.breakProgress,
        underwater: this.player.headUnderwater,
        hurtFlash: this.hurtFlash,
        targetName: hit ? getBlockDef(hit.blockId).name : null,
        pointerLocked: document.pointerLockElement === this.canvas,
      });
    }
  };

  public executeCommand(raw: string): string {
    const clean = raw.trim().replace(/^\/+/, '');
    if (!clean) return '';
    const parts = clean.split(/\s+/);
    const cmd = parts[0].toLowerCase();

    if (cmd === 'help') {
      return 'Commands: /gamemode creative|survival|hardcore • /time set day|sunset|night • /give <item> [count] • /heal • /fly • /tp x y z • /clear • /kill';
    }

    if (cmd === 'gamemode' || cmd === 'gm') {
      const arg = (parts[1] ?? '').toLowerCase();
      let target: PlayMode | null = null;
      if (arg === 'creative' || arg === 'c' || arg === '1') target = 'creative';
      else if (arg === 'survival' || arg === 's' || arg === '0') target = 'survival';
      else if (arg === 'hardcore' || arg === 'h' || arg === '2') target = 'hardcore';
      if (!target) return 'Usage: /gamemode creative | survival | hardcore';
      this.currentWorldMeta.playMode = target;
      this.currentWorldMeta.difficulty = target === 'hardcore' ? 'hard' : 'normal';
      this.configurePlayerForMode();
      if (target === 'creative') {
        this.player.allowFlight = true;
        this.inventory.giveCreativeKit();
        this.player.updateHeldVisual(this.inventory);
        this.invChangeCallback?.();
      }
      this.toast(`Game mode set to ${target.toUpperCase()}`);
      return `Set game mode to ${target}`;
    }

    if (cmd === 'time') {
      const val = (parts[2] ?? parts[1] ?? '').toLowerCase();
      if (val === 'day' || val === 'morning') this.sky.timeOfDay = 0.14;
      else if (val === 'noon') this.sky.timeOfDay = 0.25;
      else if (val === 'sunset' || val === 'dusk') this.sky.timeOfDay = 0.49;
      else if (val === 'night' || val === 'midnight') this.sky.timeOfDay = 0.75;
      else if (!isNaN(Number(val))) this.sky.timeOfDay = (Number(val) % 1 + 1) % 1;
      else return 'Usage: /time set day | noon | sunset | night';
      this.toast(`Time set to ${val}`);
      return `Time set to ${val}`;
    }

    if (cmd === 'heal') {
      this.player.health = this.player.maxHealth;
      this.player.hunger = this.player.maxHunger;
      this.player.oxygen = this.player.maxOxygen;
      this.toast('Restored health, hunger & oxygen');
      return 'Healed to full!';
    }

    if (cmd === 'fly') {
      this.player.allowFlight = true;
      this.player.flying = !this.player.flying;
      this.player.vel.y = 0;
      this.toast(this.player.flying ? 'Flight enabled' : 'Flight disabled');
      return this.player.flying ? 'Flight enabled (Space up / C down)' : 'Flight disabled';
    }

    if (cmd === 'tp') {
      const x = Number(parts[1]);
      const y = Number(parts[2]);
      const z = Number(parts[3]);
      if ([x, y, z].some((n) => isNaN(n))) return 'Usage: /tp <x> <y> <z>';
      this.player.pos.set(x, y, z);
      this.player.vel.set(0, 0, 0);
      this.toast(`Teleported to ${x}, ${y}, ${z}`);
      return `Teleported to ${x}, ${y}, ${z}`;
    }

    if (cmd === 'give') {
      const name = (parts[1] ?? '').toLowerCase();
      const count = Math.max(1, Math.min(64, Number(parts[2] ?? 1) || 1));
      const aliasMap: Record<string, any> = {
        diamond_axe: 'diamond_axe',
        gold_axe: 'gold_axe',
        iron_axe: 'iron_axe',
        diamond_sword: 'diamond_sword',
        diamond_pickaxe: 'diamond_pickaxe',
        diamond: 'diamond',
        gold: 'gold_ingot',
        iron: 'iron_ingot',
        coal: 'coal',
        stick: 'stick',
        apple: 'apple',
        steak: 'cooked_beef',
        grass: BlockId.Grass,
        dirt: BlockId.Dirt,
        stone: BlockId.Stone,
        cobblestone: BlockId.Cobblestone,
        planks: BlockId.Planks,
        wood: BlockId.Wood,
        glass: BlockId.Glass,
        bricks: BlockId.Bricks,
        torch: BlockId.Torch,
        sand: BlockId.Sand,
        snow: BlockId.Snow,
        ice: BlockId.Ice,
        kelp: BlockId.Kelp,
        coral_pink: BlockId.CoralPink,
        coral_blue: BlockId.CoralBlue,
      };
      const item = aliasMap[name];
      if (item === undefined) return `Unknown item "${name}". Try: diamond_axe, diamond, torch, glass, apple, steak, planks, bricks`;
      this.inventory.addItem(item, count);
      this.player.updateHeldVisual(this.inventory);
      this.invChangeCallback?.();
      this.toast(`Gave ${count}× ${name}`);
      return `Gave ${count}× ${name}`;
    }

    if (cmd === 'clear') {
      this.inventory.slots.forEach((s) => { s.item = null; s.count = 0; delete s.durability; });
      this.player.updateHeldVisual(this.inventory);
      this.invChangeCallback?.();
      return 'Cleared inventory';
    }

    if (cmd === 'kill') {
      this.damagePlayer(999);
      return 'Player eliminated';
    }

    return `Unknown command "/${cmd}". Type /help for list.`;
  }

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('mousemove', this.handleMouseMove);
    window.removeEventListener('mousedown', this.handleMouseDown);
    window.removeEventListener('mouseup', this.handleMouseUp);
    window.removeEventListener('wheel', this.handleWheel);
    window.removeEventListener('contextmenu', this.handleContextMenu);
    document.removeEventListener('pointerlockchange', this.handlePointerLockChange);
    this.clearWorldVisuals();
    this.blenderProps.dispose();
    this.envRT.dispose();
    this.atlas.dispose();
    this.audio.dispose();
    this.renderer.dispose();
  }
}
