extends RefCounted
class_name VoxelTextureAtlas
## Procedural pixel-art texture atlas for native Godot 4.
## Generates crisp 16x16 tiles for EVERY block in BlockRegistry (zero external PNG dependency).

const TILE := 32
const COLS := 8
const ROWS := 4
const ATLAS_W := TILE * COLS
const ATLAS_H := TILE * ROWS

var texture: Texture2D
var normal_texture: Texture2D
var roughness_texture: Texture2D
var tile_index: Dictionary = {} # tile_name -> int

func _init() -> void:
	var names := [
		"grass_top", "grass_side", "dirt", "stone", "cobblestone", "sand", "log_side", "log_top",
		"planks", "leaves", "spruce_side", "spruce_leaves", "glass", "coal_ore", "iron_ore", "gold_ore",
		"diamond_ore", "snow", "bricks", "bedrock", "crafting_top", "crafting_side", "sandstone", "ice",
		"kelp", "coral_pink", "coral_blue", "torch",
	]
	for i in range(names.size()):
		tile_index[names[i]] = i

	var alb_path := "res://assets/textures/voxel_atlas_albedo.png"
	var nrm_path := "res://assets/textures/voxel_atlas_normal.png"
	var rgh_path := "res://assets/textures/voxel_atlas_roughness.png"
	if ResourceLoader.exists(alb_path):
		texture = load(alb_path)
		if ResourceLoader.exists(nrm_path):
			normal_texture = load(nrm_path)
		if ResourceLoader.exists(rgh_path):
			roughness_texture = load(rgh_path)
		return

	# Fallback procedural generation if PNGs are missing
	var img := Image.create(ATLAS_W, ATLAS_H, false, Image.FORMAT_RGBA8)
	for i in range(names.size()):
		var ox := (i % COLS) * TILE
		var oy := (i / COLS) * TILE
		var rng := RandomNumberGenerator.new()
		rng.seed = 1337 + i * 97
		_draw_tile(img, names[i], ox, oy, rng)
	texture = ImageTexture.create_from_image(img)

func get_uv_rect(tile_name: String) -> Rect2:
	var idx: int = tile_index.get(tile_name, 3) # fallback stone
	var col := idx % COLS
	var row := idx / COLS
	var pad := 0.0015
	return Rect2(
		float(col) / COLS + pad,
		float(row) / ROWS + pad,
		1.0 / COLS - pad * 2.0,
		1.0 / ROWS - pad * 2.0
	)

func get_tile_names(bid: int) -> Array[String]:
	# returns [top, side, bottom]
	match bid:
		BlockRegistry.BlockId.GRASS: return ["grass_top", "grass_side", "dirt"]
		BlockRegistry.BlockId.DIRT: return ["dirt", "dirt", "dirt"]
		BlockRegistry.BlockId.STONE: return ["stone", "stone", "stone"]
		BlockRegistry.BlockId.COBBLESTONE: return ["cobblestone", "cobblestone", "cobblestone"]
		BlockRegistry.BlockId.SAND: return ["sand", "sand", "sand"]
		BlockRegistry.BlockId.WOOD: return ["log_top", "log_side", "log_top"]
		BlockRegistry.BlockId.PLANKS: return ["planks", "planks", "planks"]
		BlockRegistry.BlockId.LEAVES: return ["leaves", "leaves", "leaves"]
		BlockRegistry.BlockId.GLASS: return ["glass", "glass", "glass"]
		BlockRegistry.BlockId.COAL_ORE: return ["coal_ore", "coal_ore", "coal_ore"]
		BlockRegistry.BlockId.IRON_ORE: return ["iron_ore", "iron_ore", "iron_ore"]
		BlockRegistry.BlockId.GOLD_ORE: return ["gold_ore", "gold_ore", "gold_ore"]
		BlockRegistry.BlockId.DIAMOND_ORE: return ["diamond_ore", "diamond_ore", "diamond_ore"]
		BlockRegistry.BlockId.SNOW: return ["snow", "snow", "snow"]
		BlockRegistry.BlockId.BRICKS: return ["bricks", "bricks", "bricks"]
		BlockRegistry.BlockId.BEDROCK: return ["bedrock", "bedrock", "bedrock"]
		BlockRegistry.BlockId.CRAFTING_TABLE: return ["crafting_top", "crafting_side", "planks"]
		BlockRegistry.BlockId.TORCH: return ["torch", "torch", "torch"]
		BlockRegistry.BlockId.SPRUCE_LOG: return ["log_top", "spruce_side", "log_top"]
		BlockRegistry.BlockId.SPRUCE_LEAVES: return ["spruce_leaves", "spruce_leaves", "spruce_leaves"]
		BlockRegistry.BlockId.SANDSTONE: return ["sandstone", "sandstone", "sandstone"]
		BlockRegistry.BlockId.ICE: return ["ice", "ice", "ice"]
		BlockRegistry.BlockId.KELP: return ["kelp", "kelp", "kelp"]
		BlockRegistry.BlockId.CORAL_PINK: return ["coral_pink", "coral_pink", "coral_pink"]
		BlockRegistry.BlockId.CORAL_BLUE: return ["coral_blue", "coral_blue", "coral_blue"]
	return ["stone", "stone", "stone"]

func _noisy(img: Image, ox: int, oy: int, base: Color, var_amt: float, rng: RandomNumberGenerator) -> void:
	for y in range(TILE):
		for x in range(TILE):
			var n := (rng.randf() - 0.5) * 2.0 * var_amt
			img.set_pixel(ox + x, oy + y, Color(
				clampf(base.r + n, 0, 1),
				clampf(base.g + n, 0, 1),
				clampf(base.b + n, 0, 1),
				1.0
			))

func _ore(img: Image, ox: int, oy: int, ore_col: Color, hi_col: Color, rng: RandomNumberGenerator) -> void:
	_noisy(img, ox, oy, Color(0.49, 0.51, 0.53), 0.07, rng)
	for _i in range(6):
		var px := ox + 2 + rng.randi_range(0, 10)
		var py := oy + 2 + rng.randi_range(0, 10)
		img.set_pixel(px, py, ore_col)
		img.set_pixel(px + 1, py, hi_col)
		img.set_pixel(px, py + 1, ore_col.darkened(0.25))
		img.set_pixel(px + 1, py + 1, ore_col)

func _draw_tile(img: Image, name: String, ox: int, oy: int, rng: RandomNumberGenerator) -> void:
	match name:
		"grass_top":
			_noisy(img, ox, oy, Color(0.36, 0.62, 0.24), 0.09, rng)
		"grass_side":
			_noisy(img, ox, oy, Color(0.51, 0.36, 0.23), 0.07, rng)
			for x in range(TILE):
				var depth := 3 + rng.randi_range(0, 2)
				for y in range(depth):
					var shade := -0.09 if y == depth - 1 else (rng.randf() - 0.5) * 0.1
					img.set_pixel(ox + x, oy + y, Color(clampf(0.36 + shade, 0, 1), clampf(0.62 + shade, 0, 1), clampf(0.23 + shade, 0, 1), 1.0))
		"dirt":
			_noisy(img, ox, oy, Color(0.51, 0.36, 0.23), 0.08, rng)
		"stone":
			_noisy(img, ox, oy, Color(0.49, 0.51, 0.53), 0.07, rng)
		"cobblestone":
			_noisy(img, ox, oy, Color(0.30, 0.31, 0.33), 0.04, rng)
			for r in [Rect2i(1,1,6,4), Rect2i(8,1,7,5), Rect2i(1,6,5,5), Rect2i(7,7,8,4), Rect2i(1,12,7,3), Rect2i(9,12,6,3)]:
				var sh := rng.randf_range(0.42, 0.56)
				for y in range(r.position.y, r.end.y):
					for x in range(r.position.x, r.end.x):
						img.set_pixel(ox + x, oy + y, Color(sh, sh + 0.01, sh + 0.02, 1.0))
		"sand":
			_noisy(img, ox, oy, Color(0.87, 0.80, 0.59), 0.06, rng)
		"sandstone":
			_noisy(img, ox, oy, Color(0.83, 0.75, 0.54), 0.05, rng)
			for x in range(TILE):
				img.set_pixel(ox + x, oy + 4, Color(0.69, 0.60, 0.40))
				img.set_pixel(ox + x, oy + 11, Color(0.69, 0.60, 0.40))
		"log_side":
			for x in range(TILE):
				var ridge := sin(x * 1.4) * 0.05
				for y in range(TILE):
					var n := (rng.randf() - 0.5) * 0.07 + ridge
					img.set_pixel(ox + x, oy + y, Color(0.42 + n, 0.30 + n * 0.7, 0.19 + n * 0.5))
		"spruce_side":
			for x in range(TILE):
				var ridge := sin(x * 1.5) * 0.04
				for y in range(TILE):
					var n := (rng.randf() - 0.5) * 0.06 + ridge
					img.set_pixel(ox + x, oy + y, Color(0.30 + n, 0.21 + n * 0.7, 0.14 + n * 0.5))
		"log_top":
			_noisy(img, ox, oy, Color(0.68, 0.53, 0.33), 0.05, rng)
			for i in range(TILE):
				img.set_pixel(ox + i, oy, Color(0.36, 0.25, 0.15))
				img.set_pixel(ox + i, oy + 15, Color(0.36, 0.25, 0.15))
				img.set_pixel(ox, oy + i, Color(0.36, 0.25, 0.15))
				img.set_pixel(ox + 15, oy + i, Color(0.36, 0.25, 0.15))
		"planks":
			_noisy(img, ox, oy, Color(0.70, 0.54, 0.34), 0.05, rng)
			for row in [3, 7, 11, 15]:
				for x in range(TILE):
					img.set_pixel(ox + x, oy + row, Color(0.42, 0.29, 0.16))
			for y in range(0, 4): img.set_pixel(ox + 6, oy + y, Color(0.42, 0.29, 0.16))
			for y in range(4, 8): img.set_pixel(ox + 11, oy + y, Color(0.42, 0.29, 0.16))
			for y in range(8, 12): img.set_pixel(ox + 4, oy + y, Color(0.42, 0.29, 0.16))
			for y in range(12, 16): img.set_pixel(ox + 13, oy + y, Color(0.42, 0.29, 0.16))
		"leaves":
			_noisy(img, ox, oy, Color(0.24, 0.52, 0.18), 0.12, rng)
		"spruce_leaves":
			_noisy(img, ox, oy, Color(0.16, 0.38, 0.22), 0.10, rng)
		"glass":
			for y in range(TILE):
				for x in range(TILE):
					var edge := x == 0 or y == 0 or x == 15 or y == 15
					img.set_pixel(ox + x, oy + y, Color(0.88, 0.96, 1.0, 0.9) if edge else Color(0.72, 0.88, 0.98, 0.25))
		"coal_ore":
			_ore(img, ox, oy, Color(0.12, 0.13, 0.15), Color(0.26, 0.28, 0.31), rng)
		"iron_ore":
			_ore(img, ox, oy, Color(0.76, 0.62, 0.50), Color(0.92, 0.80, 0.68), rng)
		"gold_ore":
			_ore(img, ox, oy, Color(0.92, 0.74, 0.20), Color(1.0, 0.94, 0.52), rng)
		"diamond_ore":
			_ore(img, ox, oy, Color(0.18, 0.82, 0.90), Color(0.72, 0.99, 1.0), rng)
		"snow":
			_noisy(img, ox, oy, Color(0.93, 0.95, 0.98), 0.03, rng)
		"bricks":
			for y in range(TILE):
				for x in range(TILE):
					var mortar := (y % 4 == 0) or (((x + (4 if (y / 4) % 2 == 1 else 0)) % 8) == 0)
					var n := (rng.randf() - 0.5) * 0.06
					img.set_pixel(ox + x, oy + y, Color(0.78, 0.75, 0.70) if mortar else Color(0.64 + n, 0.30 + n * 0.6, 0.22 + n * 0.5))
		"bedrock":
			_noisy(img, ox, oy, Color(0.22, 0.23, 0.25), 0.14, rng)
		"crafting_top":
			_draw_tile(img, "planks", ox, oy, rng)
			for i in range(2, 14):
				img.set_pixel(ox + i, oy + 5, Color(0.28, 0.18, 0.09))
				img.set_pixel(ox + i, oy + 10, Color(0.28, 0.18, 0.09))
				img.set_pixel(ox + 5, oy + i, Color(0.28, 0.18, 0.09))
				img.set_pixel(ox + 10, oy + i, Color(0.28, 0.18, 0.09))
		"crafting_side":
			_draw_tile(img, "planks", ox, oy, rng)
			for i in range(TILE):
				img.set_pixel(ox + i, oy, Color(0.32, 0.20, 0.10))
				img.set_pixel(ox + i, oy + 15, Color(0.32, 0.20, 0.10))
		"ice":
			_noisy(img, ox, oy, Color(0.62, 0.84, 0.96), 0.05, rng)
		"kelp":
			_noisy(img, ox, oy, Color(0.14, 0.54, 0.32), 0.09, rng)
		"coral_pink":
			_noisy(img, ox, oy, Color(0.92, 0.34, 0.54), 0.09, rng)
		"coral_blue":
			_noisy(img, ox, oy, Color(0.18, 0.64, 0.90), 0.09, rng)
		"torch":
			_noisy(img, ox, oy, Color(1.0, 0.68, 0.18), 0.1, rng)
