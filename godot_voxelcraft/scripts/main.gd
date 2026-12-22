extends Node3D
## Master VOXELCRAFT Native Godot 4 Game Controller.
## Sets up ProceduralSky, Volumetric Fog, Glow/Bloom, ACES Tonemap, Dynamic Day/Night Sun,
## Chunk Streaming, Blender .glb Props, Mobs, Real Water Physics & Native Control UI.

var world: WorldData
var player: VoxelPlayer
var env: Environment
var sun: DirectionalLight3D
var water_mat: ShaderMaterial
var chunk_nodes: Dictionary = {}
var props_root: Node3D
var ui: CanvasLayer

var state := "menu" # menu | playing | paused | inventory | console | dead
var world_meta: Dictionary = {"name": "Frontier Valley", "seed": 420819, "mode": "survival", "gen": "standard", "day": 1}
var time_of_day := 0.14
var water_timer := 0.0

func _ready() -> void:
	_setup_environment()
	water_mat = ShaderMaterial.new()
	water_mat.shader = load("res://shaders/water.gdshader")
	props_root = Node3D.new()
	add_child(props_root)

	player = VoxelPlayer.new()
	player.block_modified.connect(_on_block_modified)
	player.player_died.connect(_on_player_died)
	add_child(player)

	ui = CanvasLayer.new()
	ui.set_script(load("res://scripts/ui_manager.gd"))
	add_child(ui)
	ui.call("setup", self)

	start_world("Frontier Valley", 420819, "survival", "standard", false)

func _setup_environment() -> void:
	var we := WorldEnvironment.new()
	env = Environment.new()
	var sky := Sky.new()
	var psky := ProceduralSkyMaterial.new()
	# Vibrant Fortnite-meets-Realistic golden-hour sky!
	psky.sky_top_color = Color(0.18, 0.48, 0.88)
	psky.sky_horizon_color = Color(0.95, 0.88, 0.78)
	psky.ground_horizon_color = Color(0.76, 0.74, 0.68)
	psky.ground_bottom_color = Color(0.18, 0.22, 0.16)
	psky.sun_angle_max = 35.0
	psky.sun_curve = 0.08
	sky.sky_material = psky
	env.background_mode = Environment.BG_SKY
	env.sky = sky
	env.tonemap_mode = Environment.TONE_MAPPER_ACES
	env.tonemap_exposure = 1.12
	env.glow_enabled = true
	env.glow_intensity = 0.55
	env.glow_strength = 1.05
	env.glow_bloom = 0.22
	env.glow_hdr_threshold = 0.85
	env.ssao_enabled = true
	env.ssao_radius = 1.25
	env.ssao_intensity = 2.4
	env.ssil_enabled = true
	env.sdfgi_enabled = true
	env.sdfgi_use_occlusion = true
	env.volumetric_fog_enabled = true
	env.volumetric_fog_density = 0.0048
	env.volumetric_fog_albedo = Color(0.98, 0.92, 0.84)
	env.volumetric_fog_anisotropy = 0.55
	# Vibrant Fortnite-style cinematic color grading
	env.adjustment_enabled = true
	env.adjustment_brightness = 1.03
	env.adjustment_contrast = 1.08
	env.adjustment_saturation = 1.24
	we.environment = env
	add_child(we)

	sun = DirectionalLight3D.new()
	sun.shadow_enabled = true
	sun.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_4_SPLITS
	sun.directional_shadow_max_distance = 120.0
	sun.shadow_blur = 1.6
	sun.light_energy = 1.95
	sun.light_color = Color(1.0, 0.94, 0.80)
	add_child(sun)

	# Drifting golden sunlit dust motes across the valley
	var dust := CPUParticles3D.new()
	dust.amount = 140
	dust.lifetime = 8.0
	dust.preprocess = 4.0
	dust.emission_shape = CPUParticles3D.EMISSION_SHAPE_BOX
	dust.emission_box_extents = Vector3(28, 12, 28)
	dust.gravity = Vector3(0.15, 0.05, 0.1)
	dust.scale_amount_min = 0.06
	dust.scale_amount_max = 0.14
	var dm := BoxMesh.new()
	dm.size = Vector3.ONE
	var dmat := StandardMaterial3D.new()
	dmat.albedo_color = Color(1.0, 0.92, 0.62, 0.65)
	dmat.emission_enabled = true
	dmat.emission = Color(1.0, 0.86, 0.45)
	dmat.emission_energy_multiplier = 2.0
	dmat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	dm.material = dmat
	dust.mesh = dm
	dust.position = Vector3(0, 32, 0)
	add_child(dust)

func start_world(p_name: String, p_seed: int, p_mode: String, p_gen: String, enter_play: bool = true) -> void:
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

	for dz in range(-3, 4):
		for dx in range(-3, 4):
			var cpos := Vector2i(dx, dz)
			world.generate_chunk(cpos)
			_rebuild_chunk(cpos)

	var sy := world.get_surface_y(0, 0)
	player.global_position = Vector3(0.5, float(sy + 2), 0.5)
	_spawn_blender_props()
	_spawn_mobs()
	if enter_play:
		set_game_state("playing")

func _spawn_blender_props() -> void:
	var spawn_list := [
		{"path": "res://assets/models/campfire.glb", "x": 3, "z": -2, "scale": 1.15, "light": Color(1.0, 0.52, 0.18), "energy": 5.5},
		{"path": "res://assets/models/ancient_lantern.glb", "x": 5, "z": 3, "scale": 1.05, "light": Color(1.0, 0.72, 0.30), "energy": 3.8},
		{"path": "res://assets/models/ancient_lantern.glb", "x": -4, "z": -4, "scale": 1.05, "light": Color(1.0, 0.72, 0.30), "energy": 3.8},
		{"path": "res://assets/models/boulder_cluster.glb", "x": -6, "z": 4, "scale": 1.15},
		{"path": "res://assets/models/boulder_cluster.glb", "x": 8, "z": 6, "scale": 1.35},
		{"path": "res://assets/models/voxel_pine.glb", "x": -10, "z": -9, "scale": 1.35},
		{"path": "res://assets/models/voxel_pine.glb", "x": 11, "z": -7, "scale": 1.25},
		{"path": "res://assets/models/voxel_pine.glb", "x": -14, "z": 8, "scale": 1.4},
		{"path": "res://assets/models/voxel_pine.glb", "x": 15, "z": 12, "scale": 1.3},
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
					ol.omni_range = 18.0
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
	if chunk_nodes.has(cpos):
		chunk_nodes[cpos].queue_free()
	var cn := ChunkMesher.build_chunk(world, cpos, water_mat)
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
	if state == "playing":
		Input.mouse_mode = Input.MOUSE_MODE_CAPTURED
	else:
		Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
	ui.call("refresh_screens", state)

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
			time_of_day = 0.14 if v == "day" else 0.49 if v == "sunset" else 0.75 if v == "night" else 0.25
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
	return "Commands: /gamemode creative|survival|hardcore, /time set day|sunset|night, /fly, /heal, /tp x y z"

func _input(ev: InputEvent) -> void:
	if ev.is_action_pressed("toggle_fullscreen"):
		var mode := DisplayServer.window_get_mode()
		DisplayServer.window_set_mode(DisplayServer.WINDOW_MODE_WINDOWED if mode == DisplayServer.WINDOW_MODE_FULLSCREEN else DisplayServer.WINDOW_MODE_FULLSCREEN)
	elif ev.is_action_pressed("toggle_debug"):
		ui.call("toggle_debug")
	elif ev.is_action_pressed("toggle_console") and state == "playing":
		set_game_state("console")
	elif ev.is_action_pressed("toggle_inventory") and state in ["playing", "inventory"]:
		set_game_state("inventory" if state == "playing" else "playing")
	elif ev.is_action_pressed("pause") and state != "menu":
		set_game_state("playing" if state in ["paused", "inventory", "console"] else "paused")
	elif state == "playing":
		if ev is InputEventMouseMotion:
			player.handle_mouse_motion(ev.relative)
		else:
			player.handle_input_event(ev)

func _process(dt: float) -> void:
	time_of_day = fposmod(time_of_day + dt * 0.002, 1.0)
	var ang := time_of_day * TAU
	sun.rotation = Vector3(-sin(ang) * 1.15 - 0.3, cos(ang) * 0.9, 0.0)
	sun.light_energy = clampf(sin(ang) * 2.0 + 0.3, 0.25, 1.85)
	water_mat.set_shader_parameter("sun_dir", Vector3(cos(ang), maxf(0.1, sin(ang)), 0.35).normalized())

	if state == "playing":
		player.tick_player(dt, true)
		water_timer += dt
		if water_timer >= 0.12:
			water_timer = 0.0
			var dirty := world.step_water()
			for c in dirty:
				_rebuild_chunk(c)
	elif state == "menu":
		var orbit := Time.get_ticks_msec() * 0.00018
		player.camera.global_position = Vector3(cos(orbit) * 26.0, 42.0, sin(orbit) * 26.0)
		player.camera.look_at(Vector3(0, 26, 0), Vector3.UP)
