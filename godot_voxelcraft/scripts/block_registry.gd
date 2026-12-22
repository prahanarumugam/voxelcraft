extends Node
## Autoload singleton defining all VOXELCRAFT blocks, items, tools & crafting recipes.

const CHUNK_SIZE := 16
const WORLD_HEIGHT := 72
const WATER_LEVEL := 22

enum BlockId {
	AIR = 0,
	GRASS = 1,
	DIRT = 2,
	STONE = 3,
	COBBLESTONE = 4,
	SAND = 5,
	WOOD = 6,
	PLANKS = 7,
	LEAVES = 8,
	WATER = 9,
	GLASS = 10,
	COAL_ORE = 11,
	IRON_ORE = 12,
	GOLD_ORE = 13,
	DIAMOND_ORE = 14,
	SNOW = 15,
	BRICKS = 16,
	BEDROCK = 17,
	CRAFTING_TABLE = 18,
	TORCH = 19,
	SPRUCE_LOG = 20,
	SPRUCE_LEAVES = 21,
	KELP = 22,
	CORAL_PINK = 23,
	CORAL_BLUE = 24,
	SANDSTONE = 25,
	ICE = 26,
}

var block_defs: Dictionary = {
	BlockId.AIR: {"name": "Air", "solid": false, "opaque": false, "color": Color(0, 0, 0, 0), "hardness": 0.0},
	BlockId.GRASS: {"name": "Grass", "solid": true, "opaque": true, "color": Color(0.35, 0.62, 0.24), "side_color": Color(0.51, 0.36, 0.24), "hardness": 0.6, "drop": BlockId.DIRT},
	BlockId.DIRT: {"name": "Dirt", "solid": true, "opaque": true, "color": Color(0.51, 0.36, 0.24), "hardness": 0.55},
	BlockId.STONE: {"name": "Stone", "solid": true, "opaque": true, "color": Color(0.49, 0.51, 0.53), "hardness": 1.6, "drop": BlockId.COBBLESTONE},
	BlockId.COBBLESTONE: {"name": "Cobblestone", "solid": true, "opaque": true, "color": Color(0.41, 0.43, 0.45), "hardness": 1.8},
	BlockId.SAND: {"name": "Sand", "solid": true, "opaque": true, "color": Color(0.86, 0.79, 0.58), "hardness": 0.5},
	BlockId.WOOD: {"name": "Oak Log", "solid": true, "opaque": true, "color": Color(0.42, 0.30, 0.19), "hardness": 1.5},
	BlockId.PLANKS: {"name": "Oak Planks", "solid": true, "opaque": true, "color": Color(0.69, 0.54, 0.34), "hardness": 1.2},
	BlockId.LEAVES: {"name": "Oak Leaves", "solid": true, "opaque": false, "color": Color(0.24, 0.52, 0.18), "hardness": 0.25},
	BlockId.WATER: {"name": "Water", "solid": false, "opaque": false, "color": Color(0.10, 0.48, 0.64, 0.72), "hardness": 999.0},
	BlockId.GLASS: {"name": "Glass", "solid": true, "opaque": false, "color": Color(0.75, 0.90, 0.98, 0.5), "hardness": 0.35},
	BlockId.COAL_ORE: {"name": "Coal Ore", "solid": true, "opaque": true, "color": Color(0.28, 0.29, 0.31), "hardness": 2.1},
	BlockId.IRON_ORE: {"name": "Iron Ore", "solid": true, "opaque": true, "color": Color(0.68, 0.58, 0.50), "hardness": 2.6},
	BlockId.GOLD_ORE: {"name": "Gold Ore", "solid": true, "opaque": true, "color": Color(0.89, 0.72, 0.22), "hardness": 3.0},
	BlockId.DIAMOND_ORE: {"name": "Diamond Ore", "solid": true, "opaque": true, "color": Color(0.24, 0.82, 0.88), "hardness": 3.4},
	BlockId.SNOW: {"name": "Snow", "solid": true, "opaque": true, "color": Color(0.94, 0.96, 0.99), "hardness": 0.45},
	BlockId.BRICKS: {"name": "Bricks", "solid": true, "opaque": true, "color": Color(0.64, 0.30, 0.22), "hardness": 2.0},
	BlockId.BEDROCK: {"name": "Bedrock", "solid": true, "opaque": true, "color": Color(0.18, 0.18, 0.20), "hardness": 99999.0},
	BlockId.CRAFTING_TABLE: {"name": "Crafting Table", "solid": true, "opaque": true, "color": Color(0.62, 0.45, 0.26), "hardness": 1.3},
	BlockId.TORCH: {"name": "Torch", "solid": false, "opaque": false, "color": Color(1.0, 0.68, 0.2), "hardness": 0.08},
	BlockId.SPRUCE_LOG: {"name": "Spruce Log", "solid": true, "opaque": true, "color": Color(0.28, 0.19, 0.13), "hardness": 1.6},
	BlockId.SPRUCE_LEAVES: {"name": "Spruce Leaves", "solid": true, "opaque": false, "color": Color(0.14, 0.34, 0.21), "hardness": 0.25},
	BlockId.KELP: {"name": "Sea Kelp", "solid": false, "opaque": false, "color": Color(0.16, 0.56, 0.34), "hardness": 0.1},
	BlockId.CORAL_PINK: {"name": "Pink Coral", "solid": false, "opaque": false, "color": Color(0.92, 0.36, 0.56), "hardness": 0.2},
	BlockId.CORAL_BLUE: {"name": "Azure Coral", "solid": false, "opaque": false, "color": Color(0.22, 0.68, 0.92), "hardness": 0.2},
	BlockId.SANDSTONE: {"name": "Sandstone", "solid": true, "opaque": true, "color": Color(0.82, 0.74, 0.52), "hardness": 1.2},
	BlockId.ICE: {"name": "Ice", "solid": true, "opaque": false, "color": Color(0.62, 0.84, 0.96, 0.78), "hardness": 0.5},
}

var item_defs: Dictionary = {
	"diamond_axe": {"name": "Diamond Axe", "tool": "axe", "speed": 8.0, "damage": 10, "max_dur": 600, "glb": "res://assets/models/tools/diamond_axe.glb"},
	"diamond_pickaxe": {"name": "Diamond Pickaxe", "tool": "pickaxe", "speed": 7.5, "damage": 6, "max_dur": 600, "glb": "res://assets/models/tools/diamond_pickaxe.glb"},
	"diamond_sword": {"name": "Diamond Sword", "tool": "sword", "speed": 1.8, "damage": 12, "max_dur": 600, "glb": "res://assets/models/tools/diamond_sword.glb"},
	"totem": {"name": "Golden Totem", "glb": "res://assets/models/items/totem.glb"},
	"apple": {"name": "Apple", "food": 4, "glb": "res://assets/models/items/apple.glb"},
	"steak": {"name": "Steak", "food": 8, "glb": "res://assets/models/items/steak.glb"},
	"wool": {"name": "Wool", "glb": "res://assets/models/items/wool.glb"},
	"diamond": {"name": "Diamond", "glb": "res://assets/models/items/diamond.glb"},
	"ingot": {"name": "Iron Ingot", "glb": "res://assets/models/items/ingot.glb"},
	"coal": {"name": "Coal", "glb": "res://assets/models/items/coal.glb"},
	"stick": {"name": "Stick", "glb": "res://assets/models/items/stick.glb"},
	"torch": {"name": "Torch", "block": BlockId.TORCH, "glb": "res://assets/models/items/torch.glb"},
}

var recipes: Array = [
	{"name": "Oak Planks (x4)", "result": str(BlockId.PLANKS), "count": 4, "req": {str(BlockId.WOOD): 1}},
	{"name": "Sticks (x4)", "result": "stick", "count": 4, "req": {str(BlockId.PLANKS): 2}},
	{"name": "Torches (x4)", "result": "torch", "count": 4, "req": {"coal": 1, "stick": 1}},
	{"name": "Crafting Table", "result": str(BlockId.CRAFTING_TABLE), "count": 1, "req": {str(BlockId.PLANKS): 4}},
	{"name": "Diamond Axe", "result": "diamond_axe", "count": 1, "req": {"diamond": 3, "stick": 2}},
	{"name": "Diamond Pickaxe", "result": "diamond_pickaxe", "count": 1, "req": {"diamond": 3, "stick": 2}},
	{"name": "Diamond Sword", "result": "diamond_sword", "count": 1, "req": {"diamond": 2, "stick": 1}},
	{"name": "Bricks (x4)", "result": str(BlockId.BRICKS), "count": 4, "req": {str(BlockId.COBBLESTONE): 2}},
	{"name": "Glass (x4)", "result": str(BlockId.GLASS), "count": 4, "req": {str(BlockId.SAND): 2}},
]

func get_block_def(id: int) -> Dictionary:
	return block_defs.get(id, block_defs[BlockId.AIR])

func is_solid(id: int) -> bool:
	return bool(get_block_def(id).get("solid", false))

func is_opaque(id: int) -> bool:
	return bool(get_block_def(id).get("opaque", false))

func get_item_name(item_id: String) -> String:
	if item_defs.has(item_id):
		return item_defs[item_id]["name"]
	if item_id.is_valid_int():
		return get_block_def(int(item_id))["name"]
	return item_id.capitalize()
