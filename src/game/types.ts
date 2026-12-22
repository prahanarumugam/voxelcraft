export const CHUNK_SIZE = 16;
export const WORLD_HEIGHT = 96;
export const WATER_LEVEL = 28;
export const PLAYER_HEIGHT = 1.72;
export const PLAYER_EYE_HEIGHT = 1.54;
export const PLAYER_RADIUS = 0.3;

export type GameMode = 'menu' | 'playing' | 'paused' | 'inventory' | 'dead' | 'spectator';
export type PlayMode = 'creative' | 'survival' | 'hardcore';
export type Difficulty = 'easy' | 'normal' | 'hard';
export type WorldGenPreset = 'standard' | 'amplified' | 'flat';
export type GraphicsQuality = 'low' | 'medium' | 'high' | 'ultra' | 'custom';
export type ShadowQuality = 'off' | 'low' | 'medium' | 'high';
export type TextureQuality = 'crisp' | 'smooth';

export type BiomeId = 'plains' | 'forest' | 'mountains' | 'snow' | 'desert' | 'ocean';

export const enum BlockId {
  Air = 0,
  Grass = 1,
  Dirt = 2,
  Stone = 3,
  Cobblestone = 4,
  Sand = 5,
  Wood = 6,
  Planks = 7,
  Leaves = 8,
  Water = 9,
  Glass = 10,
  CoalOre = 11,
  IronOre = 12,
  GoldOre = 13,
  DiamondOre = 14,
  Snow = 15,
  Bricks = 16,
  Bedrock = 17,
  CraftingTable = 18,
  Torch = 19,
  TallGrass = 20,
  FlowerRed = 21,
  FlowerYellow = 22,
  Cactus = 23,
  Sandstone = 24,
  Gravel = 25,
  Ice = 26,
  SpruceLog = 27,
  SpruceLeaves = 28,
  BirchLog = 29,
  BirchLeaves = 30,
  SnowGrass = 31,
  Clay = 32,
  WoodDoor = 33,
  Kelp = 34,
  CoralPink = 35,
  CoralBlue = 36,
}

export type ItemId =
  | BlockId
  | 'stick'
  | 'coal'
  | 'iron_ingot'
  | 'gold_ingot'
  | 'diamond'
  | 'raw_beef'
  | 'cooked_beef'
  | 'raw_pork'
  | 'raw_chicken'
  | 'wool'
  | 'apple'
  | 'wood_pickaxe'
  | 'stone_pickaxe'
  | 'iron_pickaxe'
  | 'diamond_pickaxe'
  | 'wood_axe'
  | 'stone_axe'
  | 'iron_axe'
  | 'gold_axe'
  | 'diamond_axe'
  | 'wood_sword'
  | 'stone_sword'
  | 'iron_sword'
  | 'diamond_sword';

export type SoundGroup = 'grass' | 'stone' | 'wood' | 'sand' | 'snow' | 'glass' | 'water' | 'leaves';

export type RenderLayer = 'opaque' | 'cutout' | 'water' | 'translucent';

export interface BlockDef {
  id: BlockId;
  name: string;
  solid: boolean;
  opaque: boolean;
  transparent: boolean;
  renderLayer: RenderLayer;
  hardness: number; // seconds by hand
  sound: SoundGroup;
  preferredTool?: 'pickaxe' | 'axe' | 'shovel';
  drop?: ItemId | null;
  dropCount?: number;
  lightEmission?: number;
  flammable?: boolean;
  textures: {
    top: string;
    bottom: string;
    side: string;
  };
  tintTop?: boolean;
  tintSide?: boolean;
  isCross?: boolean;
  isTorch?: boolean;
  stackSize: number;
  placeable: boolean;
}

export interface ItemDef {
  id: ItemId;
  name: string;
  stackSize: number;
  blockId?: BlockId;
  iconKey: string;
  isTool?: boolean;
  toolType?: 'pickaxe' | 'axe' | 'sword';
  toolTier?: number; // 1=wood, 2=stone, 3=iron, 4=diamond
  mineSpeed?: number;
  attackDamage?: number;
  durability?: number;
  foodValue?: number;
  saturation?: number;
  color?: string;
}

export interface InventorySlot {
  item: ItemId | null;
  count: number;
  durability?: number;
}

export interface CraftingRecipe {
  id: string;
  name: string;
  category: 'building' | 'tools' | 'survival' | 'materials';
  ingredients: Array<{ item: ItemId; count: number }>;
  result: { item: ItemId; count: number };
  requiresTable?: boolean;
}

export interface GameSettings {
  graphicsQuality: GraphicsQuality;
  renderDistance: number; // in chunks (3..10)
  shadowQuality: ShadowQuality;
  ambientOcclusion: boolean;
  bloomEnabled: boolean;
  textureQuality: TextureQuality;
  antialias: boolean;
  mouseSensitivity: number; // 0.2..2.5
  masterVolume: number; // 0..1
  invertY: boolean;
  showFps: boolean;
  fov: number;
}

export interface WorldMetadata {
  id: string;
  name: string;
  seed: number;
  playMode: PlayMode;
  difficulty: Difficulty;
  worldGen: WorldGenPreset;
  hardcoreDead?: boolean;
  previewDataUrl?: string;
  createdAt: number;
  lastPlayed: number;
  timeOfDay: number; // 0..1 (0.25=noon, 0.75=midnight)
  dayCount: number;
  player: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    pitch: number;
    health: number;
    maxHealth: number;
    hunger: number;
    maxHunger: number;
  };
  inventory: InventorySlot[];
  selectedSlot: number;
  modifiedCount: number;
}

export interface WorldSaveData {
  meta: WorldMetadata;
  modifications: Array<[string, number]>; // "x,y,z" -> BlockId
}

export interface RaycastHit {
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
  nz: number;
  distance: number;
  blockId: BlockId;
}

export const DEFAULT_SETTINGS: GameSettings = {
  graphicsQuality: 'high',
  renderDistance: 6,
  shadowQuality: 'high',
  ambientOcclusion: true,
  bloomEnabled: true,
  textureQuality: 'crisp',
  antialias: true,
  mouseSensitivity: 1.0,
  masterVolume: 0.75,
  invertY: false,
  showFps: false,
  fov: 75,
};
