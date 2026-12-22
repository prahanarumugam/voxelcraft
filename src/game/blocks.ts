import { BlockDef, BlockId, ItemDef, ItemId } from './types';

export const BLOCKS: Record<BlockId, BlockDef> = {
  [BlockId.Air]: {
    id: BlockId.Air, name: 'Air', solid: false, opaque: false, transparent: true,
    renderLayer: 'opaque', hardness: 0, sound: 'grass', stackSize: 64, placeable: false,
    textures: { top: 'air', bottom: 'air', side: 'air' },
  },
  [BlockId.Grass]: {
    id: BlockId.Grass, name: 'Grass Block', solid: true, opaque: true, transparent: false,
    renderLayer: 'opaque', hardness: 0.65, sound: 'grass', preferredTool: 'shovel', drop: BlockId.Dirt,
    textures: { top: 'grass_top', bottom: 'dirt', side: 'grass_side' }, stackSize: 64, placeable: true,
  },
  [BlockId.Dirt]: {
    id: BlockId.Dirt, name: 'Dirt', solid: true, opaque: true, transparent: false,
    renderLayer: 'opaque', hardness: 0.55, sound: 'grass', preferredTool: 'shovel',
    textures: { top: 'dirt', bottom: 'dirt', side: 'dirt' }, stackSize: 64, placeable: true,
  },
  [BlockId.Stone]: {
    id: BlockId.Stone, name: 'Stone', solid: true, opaque: true, transparent: false,
    renderLayer: 'opaque', hardness: 1.6, sound: 'stone', preferredTool: 'pickaxe', drop: BlockId.Cobblestone,
    textures: { top: 'stone', bottom: 'stone', side: 'stone' }, stackSize: 64, placeable: true,
  },
  [BlockId.Cobblestone]: {
    id: BlockId.Cobblestone, name: 'Cobblestone', solid: true, opaque: true, transparent: false,
    renderLayer: 'opaque', hardness: 2.0, sound: 'stone', preferredTool: 'pickaxe',
    textures: { top: 'cobblestone', bottom: 'cobblestone', side: 'cobblestone' }, stackSize: 64, placeable: true,
  },
  [BlockId.Sand]: {
    id: BlockId.Sand, name: 'Sand', solid: true, opaque: true, transparent: false,
    renderLayer: 'opaque', hardness: 0.5, sound: 'sand', preferredTool: 'shovel',
    textures: { top: 'sand', bottom: 'sand', side: 'sand' }, stackSize: 64, placeable: true,
  },
  [BlockId.Wood]: {
    id: BlockId.Wood, name: 'Oak Log', solid: true, opaque: true, transparent: false,
    renderLayer: 'opaque', hardness: 1.5, sound: 'wood', preferredTool: 'axe', flammable: true,
    textures: { top: 'log_top', bottom: 'log_top', side: 'log_side' }, stackSize: 64, placeable: true,
  },
  [BlockId.Planks]: {
    id: BlockId.Planks, name: 'Oak Planks', solid: true, opaque: true, transparent: false,
    renderLayer: 'opaque', hardness: 1.2, sound: 'wood', preferredTool: 'axe', flammable: true,
    textures: { top: 'planks', bottom: 'planks', side: 'planks' }, stackSize: 64, placeable: true,
  },
  [BlockId.Leaves]: {
    id: BlockId.Leaves, name: 'Oak Leaves', solid: true, opaque: false, transparent: true,
    renderLayer: 'cutout', hardness: 0.25, sound: 'leaves', preferredTool: 'axe', flammable: true,
    drop: 'apple', dropCount: 1,
    textures: { top: 'leaves', bottom: 'leaves', side: 'leaves' }, stackSize: 64, placeable: true,
  },
  [BlockId.Water]: {
    id: BlockId.Water, name: 'Water', solid: false, opaque: false, transparent: true,
    renderLayer: 'water', hardness: 999, sound: 'water', drop: null,
    textures: { top: 'water', bottom: 'water', side: 'water' }, stackSize: 64, placeable: false,
  },
  [BlockId.Glass]: {
    id: BlockId.Glass, name: 'Glass', solid: true, opaque: false, transparent: true,
    renderLayer: 'translucent', hardness: 0.35, sound: 'glass',
    textures: { top: 'glass', bottom: 'glass', side: 'glass' }, stackSize: 64, placeable: true,
  },
  [BlockId.CoalOre]: {
    id: BlockId.CoalOre, name: 'Coal Ore', solid: true, opaque: true, transparent: false,
    renderLayer: 'opaque', hardness: 2.3, sound: 'stone', preferredTool: 'pickaxe', drop: 'coal',
    textures: { top: 'coal_ore', bottom: 'coal_ore', side: 'coal_ore' }, stackSize: 64, placeable: true,
  },
  [BlockId.IronOre]: {
    id: BlockId.IronOre, name: 'Iron Ore', solid: true, opaque: true, transparent: false,
    renderLayer: 'opaque', hardness: 2.8, sound: 'stone', preferredTool: 'pickaxe', drop: 'iron_ingot',
    textures: { top: 'iron_ore', bottom: 'iron_ore', side: 'iron_ore' }, stackSize: 64, placeable: true,
  },
  [BlockId.GoldOre]: {
    id: BlockId.GoldOre, name: 'Gold Ore', solid: true, opaque: true, transparent: false,
    renderLayer: 'opaque', hardness: 3.1, sound: 'stone', preferredTool: 'pickaxe', drop: 'gold_ingot',
    textures: { top: 'gold_ore', bottom: 'gold_ore', side: 'gold_ore' }, stackSize: 64, placeable: true,
  },
  [BlockId.DiamondOre]: {
    id: BlockId.DiamondOre, name: 'Diamond Ore', solid: true, opaque: true, transparent: false,
    renderLayer: 'opaque', hardness: 3.6, sound: 'stone', preferredTool: 'pickaxe', drop: 'diamond',
    textures: { top: 'diamond_ore', bottom: 'diamond_ore', side: 'diamond_ore' }, stackSize: 64, placeable: true,
  },
  [BlockId.Snow]: {
    id: BlockId.Snow, name: 'Snow Block', solid: true, opaque: true, transparent: false,
    renderLayer: 'opaque', hardness: 0.45, sound: 'snow', preferredTool: 'shovel',
    textures: { top: 'snow', bottom: 'snow', side: 'snow' }, stackSize: 64, placeable: true,
  },
  [BlockId.Bricks]: {
    id: BlockId.Bricks, name: 'Bricks', solid: true, opaque: true, transparent: false,
    renderLayer: 'opaque', hardness: 2.2, sound: 'stone', preferredTool: 'pickaxe',
    textures: { top: 'bricks', bottom: 'bricks', side: 'bricks' }, stackSize: 64, placeable: true,
  },
  [BlockId.Bedrock]: {
    id: BlockId.Bedrock, name: 'Bedrock', solid: true, opaque: true, transparent: false,
    renderLayer: 'opaque', hardness: 99999, sound: 'stone', drop: null,
    textures: { top: 'bedrock', bottom: 'bedrock', side: 'bedrock' }, stackSize: 64, placeable: false,
  },
  [BlockId.CraftingTable]: {
    id: BlockId.CraftingTable, name: 'Crafting Table', solid: true, opaque: true, transparent: false,
    renderLayer: 'opaque', hardness: 1.4, sound: 'wood', preferredTool: 'axe',
    textures: { top: 'crafting_top', bottom: 'planks', side: 'crafting_side' }, stackSize: 64, placeable: true,
  },
  [BlockId.Torch]: {
    id: BlockId.Torch, name: 'Torch', solid: false, opaque: false, transparent: true,
    renderLayer: 'cutout', hardness: 0.08, sound: 'wood', lightEmission: 14, isTorch: true,
    textures: { top: 'torch', bottom: 'torch', side: 'torch' }, stackSize: 64, placeable: true,
  },
  [BlockId.TallGrass]: {
    id: BlockId.TallGrass, name: 'Tall Grass', solid: false, opaque: false, transparent: true,
    renderLayer: 'cutout', hardness: 0.06, sound: 'grass', isCross: true, drop: null,
    textures: { top: 'tall_grass', bottom: 'tall_grass', side: 'tall_grass' }, stackSize: 64, placeable: true,
  },
  [BlockId.FlowerRed]: {
    id: BlockId.FlowerRed, name: 'Poppy', solid: false, opaque: false, transparent: true,
    renderLayer: 'cutout', hardness: 0.05, sound: 'grass', isCross: true,
    textures: { top: 'flower_red', bottom: 'flower_red', side: 'flower_red' }, stackSize: 64, placeable: true,
  },
  [BlockId.FlowerYellow]: {
    id: BlockId.FlowerYellow, name: 'Dandelion', solid: false, opaque: false, transparent: true,
    renderLayer: 'cutout', hardness: 0.05, sound: 'grass', isCross: true,
    textures: { top: 'flower_yellow', bottom: 'flower_yellow', side: 'flower_yellow' }, stackSize: 64, placeable: true,
  },
  [BlockId.Cactus]: {
    id: BlockId.Cactus, name: 'Cactus', solid: true, opaque: true, transparent: false,
    renderLayer: 'opaque', hardness: 0.55, sound: 'grass',
    textures: { top: 'cactus_top', bottom: 'cactus_top', side: 'cactus_side' }, stackSize: 64, placeable: true,
  },
  [BlockId.Sandstone]: {
    id: BlockId.Sandstone, name: 'Sandstone', solid: true, opaque: true, transparent: false,
    renderLayer: 'opaque', hardness: 1.2, sound: 'stone', preferredTool: 'pickaxe',
    textures: { top: 'sandstone_top', bottom: 'sandstone_top', side: 'sandstone_side' }, stackSize: 64, placeable: true,
  },
  [BlockId.Gravel]: {
    id: BlockId.Gravel, name: 'Gravel', solid: true, opaque: true, transparent: false,
    renderLayer: 'opaque', hardness: 0.65, sound: 'sand', preferredTool: 'shovel',
    textures: { top: 'gravel', bottom: 'gravel', side: 'gravel' }, stackSize: 64, placeable: true,
  },
  [BlockId.Ice]: {
    id: BlockId.Ice, name: 'Ice', solid: true, opaque: false, transparent: true,
    renderLayer: 'translucent', hardness: 0.5, sound: 'glass',
    textures: { top: 'ice', bottom: 'ice', side: 'ice' }, stackSize: 64, placeable: true,
  },
  [BlockId.SpruceLog]: {
    id: BlockId.SpruceLog, name: 'Spruce Log', solid: true, opaque: true, transparent: false,
    renderLayer: 'opaque', hardness: 1.6, sound: 'wood', preferredTool: 'axe', drop: BlockId.Wood,
    textures: { top: 'log_top', bottom: 'log_top', side: 'spruce_side' }, stackSize: 64, placeable: true,
  },
  [BlockId.SpruceLeaves]: {
    id: BlockId.SpruceLeaves, name: 'Spruce Leaves', solid: true, opaque: false, transparent: true,
    renderLayer: 'cutout', hardness: 0.25, sound: 'leaves', drop: null,
    textures: { top: 'spruce_leaves', bottom: 'spruce_leaves', side: 'spruce_leaves' }, stackSize: 64, placeable: true,
  },
  [BlockId.BirchLog]: {
    id: BlockId.BirchLog, name: 'Birch Log', solid: true, opaque: true, transparent: false,
    renderLayer: 'opaque', hardness: 1.5, sound: 'wood', preferredTool: 'axe', drop: BlockId.Wood,
    textures: { top: 'log_top', bottom: 'log_top', side: 'birch_side' }, stackSize: 64, placeable: true,
  },
  [BlockId.BirchLeaves]: {
    id: BlockId.BirchLeaves, name: 'Birch Leaves', solid: true, opaque: false, transparent: true,
    renderLayer: 'cutout', hardness: 0.25, sound: 'leaves', drop: null,
    textures: { top: 'birch_leaves', bottom: 'birch_leaves', side: 'birch_leaves' }, stackSize: 64, placeable: true,
  },
  [BlockId.SnowGrass]: {
    id: BlockId.SnowGrass, name: 'Snowy Grass', solid: true, opaque: true, transparent: false,
    renderLayer: 'opaque', hardness: 0.6, sound: 'snow', preferredTool: 'shovel', drop: BlockId.Dirt,
    textures: { top: 'snow', bottom: 'dirt', side: 'snow_grass_side' }, stackSize: 64, placeable: true,
  },
  [BlockId.Clay]: {
    id: BlockId.Clay, name: 'Clay', solid: true, opaque: true, transparent: false,
    renderLayer: 'opaque', hardness: 0.6, sound: 'sand', preferredTool: 'shovel',
    textures: { top: 'clay', bottom: 'clay', side: 'clay' }, stackSize: 64, placeable: true,
  },
  [BlockId.WoodDoor]: {
    id: BlockId.WoodDoor, name: 'Oak Door', solid: false, opaque: false, transparent: true,
    renderLayer: 'cutout', hardness: 1.2, sound: 'wood', preferredTool: 'axe',
    textures: { top: 'planks', bottom: 'planks', side: 'door' }, stackSize: 16, placeable: true,
  },
  [BlockId.Kelp]: {
    id: BlockId.Kelp, name: 'Sea Kelp', solid: false, opaque: false, transparent: true,
    renderLayer: 'cutout', hardness: 0.1, sound: 'grass', isCross: true, drop: null,
    textures: { top: 'kelp', bottom: 'kelp', side: 'kelp' }, stackSize: 64, placeable: true,
  },
  [BlockId.CoralPink]: {
    id: BlockId.CoralPink, name: 'Pink Coral', solid: false, opaque: false, transparent: true,
    renderLayer: 'cutout', hardness: 0.2, sound: 'stone', isCross: true,
    textures: { top: 'coral_pink', bottom: 'coral_pink', side: 'coral_pink' }, stackSize: 64, placeable: true,
  },
  [BlockId.CoralBlue]: {
    id: BlockId.CoralBlue, name: 'Azure Coral', solid: false, opaque: false, transparent: true,
    renderLayer: 'cutout', hardness: 0.2, sound: 'stone', isCross: true,
    textures: { top: 'coral_blue', bottom: 'coral_blue', side: 'coral_blue' }, stackSize: 64, placeable: true,
  },
};

export function isBlockId(item: ItemId): item is BlockId {
  return typeof item === 'number';
}

export function getBlockDef(id: BlockId): BlockDef {
  return BLOCKS[id] ?? BLOCKS[BlockId.Air];
}

export const ITEMS: Record<ItemId, ItemDef> = {
  // Block items
  [BlockId.Air]: { id: BlockId.Air, name: 'Air', stackSize: 64, blockId: BlockId.Air, iconKey: 'air' },
  [BlockId.Grass]: { id: BlockId.Grass, name: 'Grass Block', stackSize: 64, blockId: BlockId.Grass, iconKey: 'grass_side' },
  [BlockId.Dirt]: { id: BlockId.Dirt, name: 'Dirt', stackSize: 64, blockId: BlockId.Dirt, iconKey: 'dirt' },
  [BlockId.Stone]: { id: BlockId.Stone, name: 'Stone', stackSize: 64, blockId: BlockId.Stone, iconKey: 'stone' },
  [BlockId.Cobblestone]: { id: BlockId.Cobblestone, name: 'Cobblestone', stackSize: 64, blockId: BlockId.Cobblestone, iconKey: 'cobblestone' },
  [BlockId.Sand]: { id: BlockId.Sand, name: 'Sand', stackSize: 64, blockId: BlockId.Sand, iconKey: 'sand' },
  [BlockId.Wood]: { id: BlockId.Wood, name: 'Oak Log', stackSize: 64, blockId: BlockId.Wood, iconKey: 'log_side' },
  [BlockId.Planks]: { id: BlockId.Planks, name: 'Oak Planks', stackSize: 64, blockId: BlockId.Planks, iconKey: 'planks' },
  [BlockId.Leaves]: { id: BlockId.Leaves, name: 'Oak Leaves', stackSize: 64, blockId: BlockId.Leaves, iconKey: 'leaves' },
  [BlockId.Water]: { id: BlockId.Water, name: 'Water', stackSize: 64, blockId: BlockId.Water, iconKey: 'water' },
  [BlockId.Glass]: { id: BlockId.Glass, name: 'Glass', stackSize: 64, blockId: BlockId.Glass, iconKey: 'glass' },
  [BlockId.CoalOre]: { id: BlockId.CoalOre, name: 'Coal Ore', stackSize: 64, blockId: BlockId.CoalOre, iconKey: 'coal_ore' },
  [BlockId.IronOre]: { id: BlockId.IronOre, name: 'Iron Ore', stackSize: 64, blockId: BlockId.IronOre, iconKey: 'iron_ore' },
  [BlockId.GoldOre]: { id: BlockId.GoldOre, name: 'Gold Ore', stackSize: 64, blockId: BlockId.GoldOre, iconKey: 'gold_ore' },
  [BlockId.DiamondOre]: { id: BlockId.DiamondOre, name: 'Diamond Ore', stackSize: 64, blockId: BlockId.DiamondOre, iconKey: 'diamond_ore' },
  [BlockId.Snow]: { id: BlockId.Snow, name: 'Snow Block', stackSize: 64, blockId: BlockId.Snow, iconKey: 'snow' },
  [BlockId.Bricks]: { id: BlockId.Bricks, name: 'Bricks', stackSize: 64, blockId: BlockId.Bricks, iconKey: 'bricks' },
  [BlockId.Bedrock]: { id: BlockId.Bedrock, name: 'Bedrock', stackSize: 64, blockId: BlockId.Bedrock, iconKey: 'bedrock' },
  [BlockId.CraftingTable]: { id: BlockId.CraftingTable, name: 'Crafting Table', stackSize: 64, blockId: BlockId.CraftingTable, iconKey: 'crafting_side' },
  [BlockId.Torch]: { id: BlockId.Torch, name: 'Torch', stackSize: 64, blockId: BlockId.Torch, iconKey: 'torch' },
  [BlockId.TallGrass]: { id: BlockId.TallGrass, name: 'Tall Grass', stackSize: 64, blockId: BlockId.TallGrass, iconKey: 'tall_grass' },
  [BlockId.FlowerRed]: { id: BlockId.FlowerRed, name: 'Poppy', stackSize: 64, blockId: BlockId.FlowerRed, iconKey: 'flower_red' },
  [BlockId.FlowerYellow]: { id: BlockId.FlowerYellow, name: 'Dandelion', stackSize: 64, blockId: BlockId.FlowerYellow, iconKey: 'flower_yellow' },
  [BlockId.Cactus]: { id: BlockId.Cactus, name: 'Cactus', stackSize: 64, blockId: BlockId.Cactus, iconKey: 'cactus_side' },
  [BlockId.Sandstone]: { id: BlockId.Sandstone, name: 'Sandstone', stackSize: 64, blockId: BlockId.Sandstone, iconKey: 'sandstone_side' },
  [BlockId.Gravel]: { id: BlockId.Gravel, name: 'Gravel', stackSize: 64, blockId: BlockId.Gravel, iconKey: 'gravel' },
  [BlockId.Ice]: { id: BlockId.Ice, name: 'Ice', stackSize: 64, blockId: BlockId.Ice, iconKey: 'ice' },
  [BlockId.SpruceLog]: { id: BlockId.SpruceLog, name: 'Spruce Log', stackSize: 64, blockId: BlockId.SpruceLog, iconKey: 'spruce_side' },
  [BlockId.SpruceLeaves]: { id: BlockId.SpruceLeaves, name: 'Spruce Leaves', stackSize: 64, blockId: BlockId.SpruceLeaves, iconKey: 'spruce_leaves' },
  [BlockId.BirchLog]: { id: BlockId.BirchLog, name: 'Birch Log', stackSize: 64, blockId: BlockId.BirchLog, iconKey: 'birch_side' },
  [BlockId.BirchLeaves]: { id: BlockId.BirchLeaves, name: 'Birch Leaves', stackSize: 64, blockId: BlockId.BirchLeaves, iconKey: 'birch_leaves' },
  [BlockId.SnowGrass]: { id: BlockId.SnowGrass, name: 'Snowy Grass', stackSize: 64, blockId: BlockId.SnowGrass, iconKey: 'snow_grass_side' },
  [BlockId.Clay]: { id: BlockId.Clay, name: 'Clay', stackSize: 64, blockId: BlockId.Clay, iconKey: 'clay' },
  [BlockId.WoodDoor]: { id: BlockId.WoodDoor, name: 'Oak Door', stackSize: 16, blockId: BlockId.WoodDoor, iconKey: 'door' },
  [BlockId.Kelp]: { id: BlockId.Kelp, name: 'Sea Kelp', stackSize: 64, blockId: BlockId.Kelp, iconKey: 'kelp' },
  [BlockId.CoralPink]: { id: BlockId.CoralPink, name: 'Pink Coral', stackSize: 64, blockId: BlockId.CoralPink, iconKey: 'coral_pink' },
  [BlockId.CoralBlue]: { id: BlockId.CoralBlue, name: 'Azure Coral', stackSize: 64, blockId: BlockId.CoralBlue, iconKey: 'coral_blue' },

  // Materials & Food
  stick: { id: 'stick', name: 'Stick', stackSize: 64, iconKey: 'item_stick' },
  coal: { id: 'coal', name: 'Coal', stackSize: 64, iconKey: 'item_coal' },
  iron_ingot: { id: 'iron_ingot', name: 'Iron Ingot', stackSize: 64, iconKey: 'item_iron' },
  gold_ingot: { id: 'gold_ingot', name: 'Gold Ingot', stackSize: 64, iconKey: 'item_gold' },
  diamond: { id: 'diamond', name: 'Diamond', stackSize: 64, iconKey: 'item_diamond' },
  wool: { id: 'wool', name: 'Wool', stackSize: 64, iconKey: 'item_wool' },
  apple: { id: 'apple', name: 'Apple', stackSize: 16, iconKey: 'item_apple', foodValue: 4, saturation: 3 },
  raw_beef: { id: 'raw_beef', name: 'Raw Beef', stackSize: 16, iconKey: 'item_beef', foodValue: 5, saturation: 4 },
  cooked_beef: { id: 'cooked_beef', name: 'Steak', stackSize: 16, iconKey: 'item_cooked_beef', foodValue: 8, saturation: 7 },
  raw_pork: { id: 'raw_pork', name: 'Porkchop', stackSize: 16, iconKey: 'item_pork', foodValue: 5, saturation: 4 },
  raw_chicken: { id: 'raw_chicken', name: 'Chicken', stackSize: 16, iconKey: 'item_chicken', foodValue: 4, saturation: 3 },

  // Tools
  wood_pickaxe: { id: 'wood_pickaxe', name: 'Wooden Pickaxe', stackSize: 1, iconKey: 'tool_wood_pickaxe', isTool: true, toolType: 'pickaxe', toolTier: 1, mineSpeed: 2.3, attackDamage: 3, durability: 60 },
  stone_pickaxe: { id: 'stone_pickaxe', name: 'Stone Pickaxe', stackSize: 1, iconKey: 'tool_stone_pickaxe', isTool: true, toolType: 'pickaxe', toolTier: 2, mineSpeed: 3.8, attackDamage: 4, durability: 132 },
  iron_pickaxe: { id: 'iron_pickaxe', name: 'Iron Pickaxe', stackSize: 1, iconKey: 'tool_iron_pickaxe', isTool: true, toolType: 'pickaxe', toolTier: 3, mineSpeed: 5.5, attackDamage: 5, durability: 250 },
  diamond_pickaxe: { id: 'diamond_pickaxe', name: 'Diamond Pickaxe', stackSize: 1, iconKey: 'tool_diamond_pickaxe', isTool: true, toolType: 'pickaxe', toolTier: 4, mineSpeed: 7.5, attackDamage: 6, durability: 600 },

  wood_axe: { id: 'wood_axe', name: 'Wooden Axe', stackSize: 1, iconKey: 'tool_wood_axe', isTool: true, toolType: 'axe', toolTier: 1, mineSpeed: 2.2, attackDamage: 5, durability: 60 },
  stone_axe: { id: 'stone_axe', name: 'Stone Axe', stackSize: 1, iconKey: 'tool_stone_axe', isTool: true, toolType: 'axe', toolTier: 2, mineSpeed: 3.6, attackDamage: 6, durability: 132 },
  iron_axe: { id: 'iron_axe', name: 'Iron Axe', stackSize: 1, iconKey: 'tool_iron_axe', isTool: true, toolType: 'axe', toolTier: 3, mineSpeed: 5.2, attackDamage: 7, durability: 250 },
  gold_axe: { id: 'gold_axe', name: 'Golden Axe', stackSize: 1, iconKey: 'tool_gold_axe', isTool: true, toolType: 'axe', toolTier: 3, mineSpeed: 6.4, attackDamage: 6, durability: 90 },
  diamond_axe: { id: 'diamond_axe', name: 'Diamond Axe', stackSize: 1, iconKey: 'tool_diamond_axe', isTool: true, toolType: 'axe', toolTier: 4, mineSpeed: 8.0, attackDamage: 10, durability: 600 },

  wood_sword: { id: 'wood_sword', name: 'Wooden Sword', stackSize: 1, iconKey: 'tool_wood_sword', isTool: true, toolType: 'sword', toolTier: 1, mineSpeed: 1.4, attackDamage: 5, durability: 60 },
  stone_sword: { id: 'stone_sword', name: 'Stone Sword', stackSize: 1, iconKey: 'tool_stone_sword', isTool: true, toolType: 'sword', toolTier: 2, mineSpeed: 1.5, attackDamage: 7, durability: 132 },
  iron_sword: { id: 'iron_sword', name: 'Iron Sword', stackSize: 1, iconKey: 'tool_iron_sword', isTool: true, toolType: 'sword', toolTier: 3, mineSpeed: 1.6, attackDamage: 9, durability: 250 },
  diamond_sword: { id: 'diamond_sword', name: 'Diamond Sword', stackSize: 1, iconKey: 'tool_diamond_sword', isTool: true, toolType: 'sword', toolTier: 4, mineSpeed: 1.8, attackDamage: 12, durability: 600 },
};

export function getItemDef(id: ItemId): ItemDef {
  return ITEMS[id];
}
