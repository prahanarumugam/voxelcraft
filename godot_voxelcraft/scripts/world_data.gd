extends RefCounted
class_name WorldData
## Procedural voxel world generator (biomes, caves, ores, mega-redwoods, kelp, coral)
## + scheduled real voxel water flow physics + JSON save/load persistence.

var seed_value: int = 420819
var world_gen: String = "standard" # standard | amplified | flat
var noise_height := FastNoiseLite.new()
var noise_temp := FastNoiseLite.new()
var noise_cave := FastNoiseLite.new()

var chunks: Dictionary = {}        # Vector2i -> PackedByteArray
var modifications: Dictionary = {} # "x,y,z" -> int
var water_queue: Array[Vector3i] = []
var water_queued_set: Dictionary = {}

func _init(p_seed: int = 420819, p_gen: String = "standard") -> void:
	seed_value = p_seed
	world_gen = p_gen
	noise_height.seed = seed_value
	noise_height.noise_type = FastNoiseLite.TYPE_SIMPLEX_SMOOTH
	noise_height.frequency = 0.012
	noise_height.fractal_octaves = 4

	noise_temp.seed = seed_value + 1013
	noise_temp.frequency = 0.0045

	noise_cave.seed = seed_value + 4931
	noise_cave.noise_type = FastNoiseLite.TYPE_SIMPLEX_SMOOTH
	noise_cave.frequency = 0.055

func _idx(lx: int, y: int, lz: int) -> int:
	return (y * BlockRegistry.CHUNK_SIZE + lz) * BlockRegistry.CHUNK_SIZE + lx

func get_biome(wx: int, wz: int) -> String:
	if world_gen == "flat":
		return "plains"
	var t := noise_temp.get_noise_2d(wx, wz)
	var h := noise_height.get_noise_2d(wx * 0.5, wz * 0.5)
	if h < -0.32:
		return "ocean"
	if t < -0.25:
		return "snow"
	if t > 0.28:
		return "desert"
	if h > 0.22:
		return "mountains"
	return "forest" if noise_temp.get_noise_2d(wx + 500, wz - 300) > 0.0 else "plains"

func get_terrain_height(wx: int, wz: int) -> int:
	if world_gen == "flat":
		return BlockRegistry.WATER_LEVEL + 4
	var amp := 1.5 if world_gen == "amplified" else 1.0
	var n := noise_height.get_noise_2d(wx, wz)
	var h := int(round(26.0 + n * 16.0 * amp))
	return clampi(h, 6, BlockRegistry.WORLD_HEIGHT - 16)

func generate_chunk(cpos: Vector2i) -> PackedByteArray:
	if chunks.has(cpos):
		return chunks[cpos]
	var data := PackedByteArray()
	data.resize(BlockRegistry.CHUNK_SIZE * BlockRegistry.WORLD_HEIGHT * BlockRegistry.CHUNK_SIZE)
	var base_x := cpos.x * BlockRegistry.CHUNK_SIZE
	var base_z := cpos.y * BlockRegistry.CHUNK_SIZE

	for lz in range(BlockRegistry.CHUNK_SIZE):
		var wz := base_z + lz
		for lx in range(BlockRegistry.CHUNK_SIZE):
			var wx := base_x + lx
			var h := get_terrain_height(wx, wz)
			var biome := get_biome(wx, wz)
			data[_idx(lx, 0, lz)] = BlockRegistry.BlockId.BEDROCK

			for y in range(1, h + 1):
				var bid: int = BlockRegistry.BlockId.STONE
				if y == h:
					if h <= BlockRegistry.WATER_LEVEL + 1 and biome != "snow":
						bid = BlockRegistry.BlockId.SAND
					elif biome == "desert":
						bid = BlockRegistry.BlockId.SAND
					elif biome == "snow" or h > 42:
						bid = BlockRegistry.BlockId.SNOW
					else:
						bid = BlockRegistry.BlockId.GRASS
				elif y >= h - 3:
					bid = BlockRegistry.BlockId.SAND if biome == "desert" else BlockRegistry.BlockId.DIRT
				else:
					var ore := noise_cave.get_noise_3d(wx * 2.2, y * 2.2, wz * 2.2)
					if y < 12 and ore > 0.56:
						bid = BlockRegistry.BlockId.DIAMOND_ORE
					elif y < 18 and ore > 0.49:
						bid = BlockRegistry.BlockId.GOLD_ORE
					elif y < 30 and ore < -0.46:
						bid = BlockRegistry.BlockId.IRON_ORE
					elif ore > 0.44:
						bid = BlockRegistry.BlockId.COAL_ORE

				if y > 2 and y < h - 1 and absf(noise_cave.get_noise_3d(wx, y * 1.2, wz)) < 0.085:
					bid = BlockRegistry.BlockId.AIR
				data[_idx(lx, y, lz)] = bid

			for y in range(h + 1, BlockRegistry.WATER_LEVEL + 1):
				if y == BlockRegistry.WATER_LEVEL and biome == "snow":
					data[_idx(lx, y, lz)] = BlockRegistry.BlockId.ICE
				else:
					data[_idx(lx, y, lz)] = BlockRegistry.BlockId.WATER

			# Underwater kelp & coral
			if h <= BlockRegistry.WATER_LEVEL - 3 and biome != "snow":
				var r := fposmod(sin(wx * 12.9898 + wz * 78.233) * 43758.5453, 1.0)
				if r > 0.91:
					var kh := mini(BlockRegistry.WATER_LEVEL - h - 1, 3)
					for dy in range(1, kh + 1):
						data[_idx(lx, h + dy, lz)] = BlockRegistry.BlockId.KELP
				elif r < 0.04:
					data[_idx(lx, h + 1, lz)] = BlockRegistry.BlockId.CORAL_PINK if r < 0.02 else BlockRegistry.BlockId.CORAL_BLUE

			# Mega trees in forest/plains
			if h > BlockRegistry.WATER_LEVEL + 1 and (biome == "forest" or biome == "plains"):
				if lx >= 2 and lx < BlockRegistry.CHUNK_SIZE - 2 and lz >= 2 and lz < BlockRegistry.CHUNK_SIZE - 2:
					var tr := fposmod(sin(wx * 91.7 + wz * 47.3 + seed_value) * 19283.4, 1.0)
					if (biome == "forest" and tr > 0.975) or (biome == "plains" and tr > 0.992):
						var th := 6 + int(tr * 4.0)
						for dy in range(1, th + 1):
							if h + dy < BlockRegistry.WORLD_HEIGHT:
								data[_idx(lx, h + dy, lz)] = BlockRegistry.BlockId.SPRUCE_LOG
						for dy in range(th - 2, th + 2):
							var rad := 1 if dy >= th else 2
							for dz in range(-rad, rad + 1):
								for dx in range(-rad, rad + 1):
									if dx == 0 and dz == 0 and dy < th:
										continue
									if h + dy < BlockRegistry.WORLD_HEIGHT and data[_idx(lx + dx, h + dy, lz + dz)] == BlockRegistry.BlockId.AIR:
										data[_idx(lx + dx, h + dy, lz + dz)] = BlockRegistry.BlockId.SPRUCE_LEAVES

	# Apply saved block modifications
	for key in modifications.keys():
		var parts := str(key).split(",")
		var mx := int(parts[0])
		var my := int(parts[1])
		var mz := int(parts[2])
		if mx >= base_x and mx < base_x + BlockRegistry.CHUNK_SIZE and mz >= base_z and mz < base_z + BlockRegistry.CHUNK_SIZE:
			data[_idx(mx - base_x, my, mz - base_z)] = int(modifications[key])

	chunks[cpos] = data
	return data

func get_block(wx: int, wy: int, wz: int) -> int:
	if wy < 0 or wy >= BlockRegistry.WORLD_HEIGHT:
		return BlockRegistry.BlockId.AIR
	var cpos := Vector2i(floori(float(wx) / BlockRegistry.CHUNK_SIZE), floori(float(wz) / BlockRegistry.CHUNK_SIZE))
	if not chunks.has(cpos):
		return BlockRegistry.BlockId.AIR
	var lx := posmod(wx, BlockRegistry.CHUNK_SIZE)
	var lz := posmod(wz, BlockRegistry.CHUNK_SIZE)
	return chunks[cpos][_idx(lx, wy, lz)]

func set_block(wx: int, wy: int, wz: int, bid: int, record: bool = true) -> bool:
	if wy < 0 or wy >= BlockRegistry.WORLD_HEIGHT:
		return false
	var cpos := Vector2i(floori(float(wx) / BlockRegistry.CHUNK_SIZE), floori(float(wz) / BlockRegistry.CHUNK_SIZE))
	if not chunks.has(cpos):
		return false
	var lx := posmod(wx, BlockRegistry.CHUNK_SIZE)
	var lz := posmod(wz, BlockRegistry.CHUNK_SIZE)
	var data: PackedByteArray = chunks[cpos]
	var i := _idx(lx, wy, lz)
	if data[i] == bid:
		return false
	data[i] = bid
	chunks[cpos] = data
	if record:
		modifications["%d,%d,%d" % [wx, wy, wz]] = bid
	notify_water(Vector3i(wx, wy, wz))
	return true

func notify_water(pos: Vector3i) -> void:
	for off in [Vector3i.ZERO, Vector3i.UP, Vector3i.DOWN, Vector3i.LEFT, Vector3i.RIGHT, Vector3i.FORWARD, Vector3i.BACK]:
		var p: Vector3i = pos + off
		if not water_queued_set.has(p):
			water_queued_set[p] = true
			water_queue.append(p)

func step_water() -> Array[Vector2i]:
	var dirty: Array[Vector2i] = []
	var count := 0
	while water_queue.size() > 0 and count < 40:
		var p: Vector3i = water_queue.pop_front()
		water_queued_set.erase(p)
		count += 1
		if p.y <= 1 or p.y >= BlockRegistry.WORLD_HEIGHT:
			continue
		if get_block(p.x, p.y, p.z) == BlockRegistry.BlockId.WATER:
			for n in [Vector3i(p.x, p.y - 1, p.z), Vector3i(p.x + 1, p.y, p.z), Vector3i(p.x - 1, p.y, p.z), Vector3i(p.x, p.y, p.z + 1), Vector3i(p.x, p.y, p.z - 1)]:
				var nb := get_block(n.x, n.y, n.z)
				if nb == BlockRegistry.BlockId.AIR:
					set_block(n.x, n.y, n.z, BlockRegistry.BlockId.WATER, false)
					var c := Vector2i(floori(float(n.x) / BlockRegistry.CHUNK_SIZE), floori(float(n.z) / BlockRegistry.CHUNK_SIZE))
					if not dirty.has(c):
						dirty.append(c)
	return dirty

func get_surface_y(wx: int, wz: int) -> int:
	for y in range(BlockRegistry.WORLD_HEIGHT - 1, 0, -1):
		if BlockRegistry.is_solid(get_block(wx, y, wz)):
			return y + 1
	return BlockRegistry.WATER_LEVEL + 2

func save_to_disk(world_id: String, meta: Dictionary) -> void:
	DirAccess.make_dir_recursive_absolute("user://worlds")
	var payload := {"meta": meta, "modifications": modifications}
	var f := FileAccess.open("user://worlds/%s.json" % world_id, FileAccess.WRITE)
	if f:
		f.store_string(JSON.stringify(payload))

static func list_worlds() -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	var d := DirAccess.open("user://worlds")
	if not d:
		return out
	d.list_dir_begin()
	var fn := d.get_next()
	while fn != "":
		if fn.ends_with(".json"):
			var f := FileAccess.open("user://worlds/" + fn, FileAccess.READ)
			if f:
				var parsed = JSON.parse_string(f.get_as_text())
				if typeof(parsed) == TYPE_DICTIONARY and parsed.has("meta"):
					out.append(parsed["meta"])
		fn = d.get_next()
	return out
