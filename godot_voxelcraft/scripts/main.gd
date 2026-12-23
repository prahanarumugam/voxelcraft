extends Node3D
## Master VOXELCRAFT Native Godot 4 Game Controller.
## Clean ACES lighting (zero whiteout bloom, zero black shadows, zero shadow acne),
## WorkerThreadPool chunk streaming with per-frame upload cap & rich F3 telemetry,
## Blender .glb props, real water physics, and strict F1 console input gating.

var world: WorldData
var atlas: VoxelTextureAtlas
var player: VoxelPlayer
var env: Environment
var sun: DirectionalLight3D
var sky_mat: ShaderMaterial
var opaque_mat: StandardMaterial3D
var cutout_mat: StandardMaterial3D
var water_mat: ShaderMaterial

var chunk_nodes: Dictionary = {}   # Vector2i -> Node3D
var pending_chunks: Dictionary = {} # Vector2i -> true
var chunk_queue: Array[Vector2i] = []
var ready_uploads: Array[Dictionary] = []
var queue_mutex := Mutex.new()
var chunk_mutex := Mutex.new()
var active_tasks: Array[int] = []
var chunk_errors := 0
var render_distance := 6
const MAX_UPLOADS_PER_FRAME := 6

var props_root: Node3D
var ui: CanvasLayer

var state := "menu" # menu | playing | paused | inventory | console | dead
var world_meta: Dictionary = {"name": "Frontier Valley", "seed": 420819, "mode": "survival", "gen": "standard", "day": 1}
var time_of_day := 0.18
var water_timer := 0.0
var stream_timer := 0.0

func _ready() -> void:
	_setup_materials()
	_setup_environment()
	props_root = Node3D.new()
	add_child(props_root)

	player = VoxelPlayer.new()
	player.atlas = atlas
	player.block_modified.connect(_on_block_modified)
	player.player_died.connect(_on_player_died)
	add_child(player)
	player.update_held_visual()

	ui = CanvasLayer.new()
	ui.set_script(load("res://scripts/ui_manager.gd"))
	add_child(ui)
	ui.call("setup", self)

	start_world("Frontier Valley", 420819, "survival", "standard", false)

func _setup_materials() -> void:
	atlas = VoxelTextureAtlas.new()

	opaque_mat = StandardMaterial3D.new()
	opaque_mat.albedo_texture = atlas.texture
	if atlas.normal_texture:
		opaque_mat.normal_enabled = true
		opaque_mat.normal_texture = atlas.normal_texture
		opaque_mat.normal_scale = 0.72
	if atlas.roughness_texture:
		opaque_mat.roughness_texture = atlas.roughness_texture
		opaque_mat.roughness = 1.0
	else:
		opaque_mat.roughness = 0.88
	opaque_mat.texture_filter = BaseMaterial3D.TEXTURE_FILTER_NEAREST_WITH_MIPMAPS
	opaque_mat.vertex_color_use_as_albedo = true
	opaque_mat.metallic = 0.04
	opaque_mat.emission_enabled = false

	cutout_mat = StandardMaterial3D.new()
	cutout_mat.albedo_texture = atlas.texture
	if atlas.normal_texture:
		cutout_mat.normal_enabled = true
		cutout_mat.normal_texture = atlas.normal_texture
		cutout_mat.normal_scale = 0.45
	cutout_mat.texture_filter = BaseMaterial3D.TEXTURE_FILTER_NEAREST_WITH_MIPMAPS
	cutout_mat.vertex_color_use_as_albedo = true
	cutout_mat.roughness = 0.82
	cutout_mat.metallic = 0.0
	cutout_mat.emission_enabled = false
	cutout_mat.cull_mode = BaseMaterial3D.CULL_DISABLED

	water_mat = ShaderMaterial.new()
	water_mat.shader = load("res://shaders/water.gdshader")

func _setup_environment() -> void:
	var we := WorldEnvironment.new()
	env = Environment.new()
	var sky := Sky.new()
	sky_mat = ShaderMaterial.new()
	sky_mat.shader = load("res://shaders/sky.gdshader")
	sky.sky_material = sky_mat

	env.background_mode = Environment.BG_SKY
	env.sky = sky

	# Balanced cool slate-blue sky ambient so shadows feel natural and crisp, never flat black
	env.ambient_light_source = Environment.AMBIENT_SOURCE_SKY
	env.ambient_light_sky_contribution = 0.52
	env.ambient_light_color = Color(0.46, 0.60, 0.80)
	env.ambient_light_energy = 0.44

	# Grounded ACES tonemapping — ZERO snow whiteout or washed-out totem!
	env.tonemap_mode = Environment.TONE_MAPPER_ACES
	env.tonemap_exposure = 0.80

	# Disable aggressive bloom wash so snow and gold items stay ultra crisp
	env.glow_enabled = false

	# Richer SSAO for grounded voxel crevices & contact shadows
	env.ssao_enabled = true
	env.ssao_radius = 0.95
	env.ssao_intensity = 1.45
	env.ssil_enabled = false
	env.sdfgi_enabled = false
	env.volumetric_fog_enabled = false

	env.fog_enabled = true
	env.fog_light_color = Color(0.56, 0.74, 0.90)
	env.fog_density = 0.0046
	env.fog_aerial_perspective = 0.0

	env.adjustment_enabled = true
	env.adjustment_brightness = 0.96
	env.adjustment_contrast = 1.12
	env.adjustment_saturation = 1.04

	we.environment = env
	add_child(we)

	sun = DirectionalLight3D.new()
	sun.shadow_enabled = true
	sun.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_2_SPLITS
	sun.directional_shadow_max_distance = 104.0
	sun.shadow_bias = 0.04
	sun.shadow_normal_bias = 1.35
	sun.shadow_blur = 1.8
	sun.light_energy = 1.05
	sun.light_color = Color(1.0, 0.93, 0.80)
	add_child(sun)

func start_world(p_name: String, p_seed: int, p_mode: String, p_gen: String, enter_play: bool = true) -> void:
	queue_mutex.lock()
	chunk_queue.clear()
	ready_uploads.clear()
	pending_chunks.clear()
	queue_mutex.unlock()
	chunk_errors = 0

	for c in chunk_nodes.values():
		c.queue_free()
	chunk_nodes.clear()
	for ch in props_root.get_children():
		ch.queue_free()

	world = WorldData.new(p_seed, p_gen)
	world_meta = {"id": "w_%d" % Time.get_unix_time_from_system(), "name": p_name, "seed": p_seed, "mode": p_mode, "gen": p_gen, "day": 1}
	player.world = world
	player.play_mode = p_mode
	player.flying = (p_mode == "creative")
	player.spectator = false
	player.health = 20.0
	player.hunger = 20.0
	player.oxygen = 10.0

	# Synchronously build the 5x5 spawn region (with neighbor data ready) so spawn has zero holes or cliff walls
	for dz in range(-3, 4):
		for dx in range(-3, 4):
			world.generate_chunk(Vector2i(dx, dz))
	for dz in range(-2, 3):
		for dx in range(-2, 3):
			var cpos := Vector2i(dx, dz)
			var payload := ChunkMesher.build_chunk_arrays(world, cpos, atlas)
			var cn := ChunkMesher.commit_chunk_node(payload, opaque_mat, cutout_mat, water_mat)
			add_child(cn)
			chunk_nodes[cpos] = cn

	var sy := world.get_surface_y(0, 0)
	player.global_position = Vector3(0.5, float(sy + 2), 0.5)
	_spawn_blender_props()
	_spawn_mobs()
	_queue_chunks_around_player()
	if enter_play:
		set_game_state("playing")

func _queue_chunks_around_player() -> void:
	var pcx := floori(player.global_position.x / BlockRegistry.CHUNK_SIZE)
	var pcz := floori(player.global_position.z / BlockRegistry.CHUNK_SIZE)

	# Unload far chunks
	var max_d := render_distance + 2
	for cpos in chunk_nodes.keys().duplicate():
		if absi(cpos.x - pcx) > max_d or absi(cpos.y - pcz) > max_d:
			chunk_nodes[cpos].queue_free()
			chunk_nodes.erase(cpos)

	var candidates: Array[Vector2i] = []
	for dz in range(-render_distance, render_distance + 1):
		for dx in range(-render_distance, render_distance + 1):
			var cpos := Vector2i(pcx + dx, pcz + dz)
			if not chunk_nodes.has(cpos) and not pending_chunks.has(cpos):
				candidates.append(cpos)

	# Sort nearest-first
	candidates.sort_custom(func(a: Vector2i, b: Vector2i) -> bool:
		var da := (a.x - pcx) * (a.x - pcx) + (a.y - pcz) * (a.y - pcz)
		var db := (b.x - pcx) * (b.x - pcx) + (b.y - pcz) * (b.y - pcz)
		return da < db
	)

	for cpos in candidates:
		pending_chunks[cpos] = true
		chunk_queue.append(cpos)
		var tid := WorkerThreadPool.add_task(_worker_build_chunk.bind(cpos))
		active_tasks.append(tid)

func _worker_build_chunk(cpos: Vector2i) -> void:
	if not world:
		chunk_errors += 1
		return
	chunk_mutex.lock()
	# Always ensure cardinal neighbor chunks exist BEFORE meshing so we never emit vertical void cliff walls!
	world.generate_chunk(cpos)
	world.generate_chunk(cpos + Vector2i(1, 0))
	world.generate_chunk(cpos + Vector2i(-1, 0))
	world.generate_chunk(cpos + Vector2i(0, 1))
	world.generate_chunk(cpos + Vector2i(0, -1))
	var payload := ChunkMesher.build_chunk_arrays(world, cpos, atlas)
	chunk_mutex.unlock()
	queue_mutex.lock()
	ready_uploads.append(payload)
	queue_mutex.unlock()

func _exit_tree() -> void:
	for tid in active_tasks:
		if not WorkerThreadPool.is_task_completed(tid):
			WorkerThreadPool.wait_for_task_completion(tid)
	active_tasks.clear()

func _flush_chunk_uploads() -> void:
	var pcx := floori(player.global_position.x / BlockRegistry.CHUNK_SIZE)
	var pcz := floori(player.global_position.z / BlockRegistry.CHUNK_SIZE)
	var uploaded := 0
	while uploaded < MAX_UPLOADS_PER_FRAME:
		var payload: Dictionary = {}
		queue_mutex.lock()
		if ready_uploads.size() > 0:
			ready_uploads.sort_custom(func(a: Dictionary, b: Dictionary) -> bool:
				var ca: Vector2i = a["cpos"]
				var cb: Vector2i = b["cpos"]
				var da := (ca.x - pcx) * (ca.x - pcx) + (ca.y - pcz) * (ca.y - pcz)
				var db := (cb.x - pcx) * (cb.x - pcx) + (cb.y - pcz) * (cb.y - pcz)
				return da < db
			)
			payload = ready_uploads.pop_front()
		queue_mutex.unlock()
		if payload.is_empty():
			break
		var cpos: Vector2i = payload["cpos"]
		pending_chunks.erase(cpos)
		var idx := chunk_queue.find(cpos)
		if idx >= 0:
			chunk_queue.remove_at(idx)
		if chunk_nodes.has(cpos):
			chunk_nodes[cpos].queue_free()
		var cn := ChunkMesher.commit_chunk_node(payload, opaque_mat, cutout_mat, water_mat)
		add_child(cn)
		chunk_nodes[cpos] = cn
		uploaded += 1

func _spawn_blender_props() -> void:
	var spawn_list := [
		{"path": "res://assets/models/campfire.glb", "x": 3, "z": -2, "scale": 1.12, "light": Color(1.0, 0.54, 0.20), "energy": 2.8},
		{"path": "res://assets/models/ancient_lantern.glb", "x": 5, "z": 3, "scale": 1.05, "light": Color(1.0, 0.74, 0.34), "energy": 2.0},
		{"path": "res://assets/models/ancient_lantern.glb", "x": -4, "z": -4, "scale": 1.05, "light": Color(1.0, 0.74, 0.34), "energy": 2.0},
		{"path": "res://assets/models/boulder_cluster.glb", "x": -6, "z": 4, "scale": 1.15},
		{"path": "res://assets/models/voxel_pine.glb", "x": -10, "z": -9, "scale": 1.3},
		{"path": "res://assets/models/voxel_pine.glb", "x": 11, "z": -7, "scale": 1.2},
	]
	for item in spawn_list:
		if ResourceLoader.exists(item["path"]):
			var scn = load(item["path"])
			if scn is PackedScene:
				var inst: Node3D = scn.instantiate()
				var y := world.get_surface_y(item["x"], item["z"])
				inst.position = Vector3(item["x"] + 0.5, float(y), item["z"] + 0.5)
				inst.scale = Vector3.ONE * float(item["scale"])
				props_root.add_child(inst)
				if item.has("light"):
					var ol := OmniLight3D.new()
					ol.light_color = item["light"]
					ol.light_energy = float(item["energy"])
					ol.omni_range = 14.0
					ol.shadow_enabled = false
					ol.position = inst.position + Vector3(0, 1.35, 0)
					props_root.add_child(ol)

func _spawn_mobs() -> void:
	for i in range(4):
		var m := VoxelMob.new()
		m.setup("cow" if i < 3 else "zombie", world, player)
		var mx := -12 + i * 8
		var mz := 10
		m.position = Vector3(mx, float(world.get_surface_y(mx, mz)), mz)
		props_root.add_child(m)

func _rebuild_chunk(cpos: Vector2i) -> void:
	if not world.chunks.has(cpos):
		return
	var payload := ChunkMesher.build_chunk_arrays(world, cpos, atlas)
	if chunk_nodes.has(cpos):
		chunk_nodes[cpos].queue_free()
	var cn := ChunkMesher.commit_chunk_node(payload, opaque_mat, cutout_mat, water_mat)
	add_child(cn)
	chunk_nodes[cpos] = cn

func _on_block_modified(pos: Vector3i, _new_id: int) -> void:
	var cx := floori(float(pos.x) / BlockRegistry.CHUNK_SIZE)
	var cz := floori(float(pos.z) / BlockRegistry.CHUNK_SIZE)
	var lx := posmod(pos.x, BlockRegistry.CHUNK_SIZE)
	var lz := posmod(pos.z, BlockRegistry.CHUNK_SIZE)
	_rebuild_chunk(Vector2i(cx, cz))
	if lx == 0: _rebuild_chunk(Vector2i(cx - 1, cz))
	elif lx == BlockRegistry.CHUNK_SIZE - 1: _rebuild_chunk(Vector2i(cx + 1, cz))
	if lz == 0: _rebuild_chunk(Vector2i(cx, cz - 1))
	elif lz == BlockRegistry.CHUNK_SIZE - 1: _rebuild_chunk(Vector2i(cx, cz + 1))

func _on_player_died() -> void:
	set_game_state("dead")

func set_game_state(next: String) -> void:
	state = next
	if player and player.hand_pivot:
		player.hand_pivot.visible = (state == "playing" and player.camera_mode == 0 and not player.spectator)
	if player and player.avatar:
		player.avatar.visible = (state == "playing" and player.camera_mode != 0 and not player.spectator)
	if state == "playing":
		Input.mouse_mode = Input.MOUSE_MODE_CAPTURED
	else:
		Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
	ui.call("refresh_screens", state)

func get_debug_stats() -> Dictionary:
	var pcx := floori(player.global_position.x / BlockRegistry.CHUNK_SIZE)
	var pcz := floori(player.global_position.z / BlockRegistry.CHUNK_SIZE)
	return {
		"loaded": chunk_nodes.size(),
		"queue": pending_chunks.size(),
		"render_dist": render_distance,
		"errors": chunk_errors,
		"chunk_x": pcx,
		"chunk_z": pcz,
	}

func execute_cheat(cmd_raw: String) -> String:
	var parts := cmd_raw.strip_edges().trim_prefix("/").split(" ", false)
	if parts.is_empty():
		return ""
	var cmd := parts[0].to_lower()
	match cmd:
		"gamemode", "gm":
			if parts.size() >= 2:
				var m := parts[1].to_lower()
				if m in ["creative", "survival", "hardcore"]:
					player.play_mode = m
					player.flying = (m == "creative")
					world_meta["mode"] = m
					return "Game mode -> " + m.to_upper()
		"time":
			var v := parts[-1].to_lower()
			time_of_day = 0.18 if v == "day" else 0.49 if v == "sunset" else 0.75 if v == "night" else 0.25
			return "Time -> " + v
		"fly":
			player.flying = not player.flying
			return "Flight: " + ("ON" if player.flying else "OFF")
		"heal":
			player.health = player.max_health
			player.hunger = player.max_hunger
			player.oxygen = player.max_oxygen
			return "Healed!"
		"tp":
			if parts.size() >= 4:
				player.global_position = Vector3(float(parts[1]), float(parts[2]), float(parts[3]))
				return "Teleported!"
		"give":
			if parts.size() >= 2:
				var item_name := parts[1].to_lower()
				var count := int(parts[2]) if parts.size() >= 3 else 1
				var slot_id := item_name
				if item_name == "planks": slot_id = str(BlockRegistry.BlockId.PLANKS)
				elif item_name == "stone": slot_id = str(BlockRegistry.BlockId.STONE)
				elif item_name == "glass": slot_id = str(BlockRegistry.BlockId.GLASS)
				elif item_name == "bricks": slot_id = str(BlockRegistry.BlockId.BRICKS)
				elif item_name == "wood": slot_id = str(BlockRegistry.BlockId.WOOD)
				elif item_name == "sand": slot_id = str(BlockRegistry.BlockId.SAND)
				player.inventory[player.selected_slot] = {"id": slot_id, "count": clampi(count, 1, 64)}
				player.update_held_visual()
				return "Gave %dx %s" % [count, item_name]
		"clear":
			for i in range(player.inventory.size()):
				player.inventory[i] = {"id": "", "count": 0}
			player.update_held_visual()
			return "Cleared inventory"
		"help":
			return "/gamemode creative|survival|hardcore • /time set day|sunset|night • /give <item> [n] • /fly • /heal • /tp x y z • /clear"
	return "Commands: /gamemode, /time set day|sunset|night, /give <item> [n], /fly, /heal, /tp x y z, /clear"

func _input(ev: InputEvent) -> void:
	# Always allow F11 fullscreen and F3 debug
	if ev.is_action_pressed("toggle_fullscreen"):
		var mode := DisplayServer.window_get_mode()
		DisplayServer.window_set_mode(DisplayServer.WINDOW_MODE_WINDOWED if mode == DisplayServer.WINDOW_MODE_FULLSCREEN else DisplayServer.WINDOW_MODE_FULLSCREEN)
		return
	if ev.is_action_pressed("toggle_debug"):
		ui.call("toggle_debug")
		return

	# When F1 / / / T console is open, ONLY allow Esc to close it — block WASD, 1-9, E, V, F!
	if state == "console":
		if ev.is_action_pressed("pause"):
			set_game_state("playing")
		return

	var open_chat: bool = ev.is_action_pressed("toggle_console") or (ev is InputEventKey and ev.pressed and not ev.echo and (ev.keycode == KEY_SLASH or ev.keycode == KEY_T))
	if open_chat and state == "playing":
		set_game_state("console")
		get_viewport().set_input_as_handled()
	elif ev.is_action_pressed("toggle_inventory") and state in ["playing", "inventory"]:
		set_game_state("inventory" if state == "playing" else "playing")
	elif ev.is_action_pressed("pause") and state != "menu":
		set_game_state("playing" if state in ["paused", "inventory"] else "paused")
	elif state == "playing":
		if ev is InputEventMouseMotion:
			player.handle_mouse_motion(ev.relative)
		else:
			player.handle_input_event(ev)

func _process(dt: float) -> void:
	_flush_chunk_uploads()

	time_of_day = fposmod(time_of_day + dt * 0.0018, 1.0)
	var ang := time_of_day * TAU
	var elev := sin(ang)
	var sdir := Vector3(cos(ang), maxf(0.15, elev), 0.35).normalized()
	sun.rotation = Vector3(-elev * 1.1 - 0.35, cos(ang) * 0.9, 0.0)
	sun.light_energy = clampf(elev * 0.95 + 0.28, 0.18, 1.08)
	env.ambient_light_energy = clampf(elev * 0.18 + 0.34, 0.26, 0.48)
	if sky_mat:
		sky_mat.set_shader_parameter("sun_dir", sdir)
	water_mat.set_shader_parameter("sun_dir", sdir)

	if state == "playing":
		player.tick_player(dt, true)
		stream_timer += dt
		if stream_timer >= 0.6:
			stream_timer = 0.0
			_queue_chunks_around_player()
		water_timer += dt
		if water_timer >= 0.14:
			water_timer = 0.0
			var dirty := world.step_water()
			for c in dirty:
				_rebuild_chunk(c)
	elif state == "menu":
		player.hand_pivot.visible = false
		player.avatar.visible = false
		var orbit := Time.get_ticks_msec() * 0.00014
		player.camera.global_position = Vector3(cos(orbit) * 32.0, 40.0, sin(orbit) * 32.0)
		player.camera.look_at(Vector3(0, 25, 0), Vector3.UP)
