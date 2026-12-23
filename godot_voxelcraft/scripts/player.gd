extends CharacterBody3D
class_name VoxelPlayer
## Native Godot 4 first-person & 3rd-person player controller with Blender .glb held items,
## ranger avatar, voxel AABB collision, Creative flight, underwater oxygen & drowning,
## and raycast block breaking / placement.

signal stats_changed
signal block_modified(pos: Vector3i, new_id: int)
signal player_died

const SPEED := 5.0
const SPRINT_SPEED := 7.6
const FLY_SPEED := 11.5
const JUMP_VEL := 8.8
const GRAVITY := 24.0
const EYE_HEIGHT := 1.54
const REACH := 6.5

var world: WorldData
var atlas: VoxelTextureAtlas
var camera: Camera3D
var hand_pivot: Node3D
var held_model: Node3D
var avatar: Node3D

var yaw := 0.0
var pitch := 0.0
var sensitivity := 0.0024
var camera_mode := 0 # 0=1st, 1=3rd back, 2=3rd front

var play_mode := "survival" # creative | survival | hardcore
var difficulty := "normal"
var flying := false
var spectator := false
var on_ground := false
var head_underwater := false

var health := 20.0
var max_health := 20.0
var hunger := 20.0
var max_hunger := 20.0
var oxygen := 10.0
var max_oxygen := 10.0

var hunger_timer := 0.0
var oxygen_timer := 0.0
var drown_timer := 0.0
var last_space_ms := 0
var swing_time := 0.0

var inventory: Array[Dictionary] = []
var selected_slot := 0

func _ready() -> void:
	camera = Camera3D.new()
	camera.fov = 75.0
	camera.far = 320.0
	add_child(camera)

	hand_pivot = Node3D.new()
	hand_pivot.position = Vector3(0.42, -0.34, -0.58)
	camera.add_child(hand_pivot)

	_build_ranger_avatar()
	_give_starter_kit()
	update_held_visual()

func _build_ranger_avatar() -> void:
	avatar = Node3D.new()
	var add_box := func(sz: Vector3, pos: Vector3, col: Color) -> MeshInstance3D:
		var mi := MeshInstance3D.new()
		var bm := BoxMesh.new()
		bm.size = sz
		mi.mesh = bm
		var mat := StandardMaterial3D.new()
		mat.albedo_color = col
		mat.roughness = 0.85
		mi.material_override = mat
		mi.position = pos
		avatar.add_child(mi)
		return mi

	add_box.call(Vector3(0.48, 0.64, 0.26), Vector3(0, 1.04, 0), Color(0.19, 0.29, 0.24)) # forest coat
	add_box.call(Vector3(0.50, 0.11, 0.30), Vector3(0, 1.35, 0), Color(0.56, 0.20, 0.18)) # crimson scarf
	add_box.call(Vector3(0.48, 0.09, 0.28), Vector3(0, 0.78, 0), Color(0.42, 0.27, 0.16)) # belt
	add_box.call(Vector3(0.11, 0.10, 0.05), Vector3(0, 0.78, -0.15), Color(0.84, 0.68, 0.34)) # brass buckle
	add_box.call(Vector3(0.38, 0.44, 0.18), Vector3(0, 1.06, 0.21), Color(0.42, 0.27, 0.16)) # backpack
	add_box.call(Vector3(0.44, 0.44, 0.44), Vector3(0, 1.59, 0), Color(0.89, 0.72, 0.57)) # head
	add_box.call(Vector3(0.47, 0.14, 0.47), Vector3(0, 1.78, 0.01), Color(0.23, 0.14, 0.09)) # hair
	add_box.call(Vector3(0.21, 0.72, 0.21), Vector3(-0.12, 0.36, 0), Color(0.21, 0.23, 0.26)) # leg L
	add_box.call(Vector3(0.21, 0.72, 0.21), Vector3(0.12, 0.36, 0), Color(0.21, 0.23, 0.26)) # leg R
	avatar.visible = false
	add_child(avatar)

func _give_starter_kit() -> void:
	inventory.clear()
	for i in range(36):
		inventory.append({"id": "", "count": 0})
	inventory[0] = {"id": "diamond_axe", "count": 1}
	inventory[1] = {"id": "diamond_pickaxe", "count": 1}
	inventory[2] = {"id": "diamond_sword", "count": 1}
	inventory[3] = {"id": str(BlockRegistry.BlockId.PLANKS), "count": 24}
	inventory[4] = {"id": str(BlockRegistry.BlockId.COBBLESTONE), "count": 24}
	inventory[5] = {"id": "torch", "count": 16}
	inventory[6] = {"id": "totem", "count": 1}
	inventory[7] = {"id": "apple", "count": 8}
	inventory[8] = {"id": "wool", "count": 12}

func update_held_visual() -> void:
	if held_model:
		held_model.queue_free()
		held_model = null
	var slot := inventory[selected_slot]
	var iid: String = slot.get("id", "")
	if iid == "":
		return
	if BlockRegistry.item_defs.has(iid) and BlockRegistry.item_defs[iid].has("glb"):
		var path: String = BlockRegistry.item_defs[iid]["glb"]
		if ResourceLoader.exists(path):
			var scn = load(path)
			if scn is PackedScene:
				held_model = scn.instantiate()
				held_model.rotation = Vector3(0.1, -1.2, 0.05)
				if iid == "torch":
					var tlight := OmniLight3D.new()
					tlight.light_color = Color(1.0, 0.62, 0.24)
					tlight.light_energy = 1.65
					tlight.omni_range = 10.5
					tlight.shadow_enabled = false
					tlight.position = Vector3(0.0, 0.42, 0.0)
					held_model.add_child(tlight)
				hand_pivot.add_child(held_model)
				return
	if iid.is_valid_int():
		var bid := int(iid)
		var mi := MeshInstance3D.new()
		if atlas:
			var tnames := atlas.get_tile_names(bid)
			var st := SurfaceTool.new()
			st.begin(Mesh.PRIMITIVE_TRIANGLES)
			var hs := 0.14
			var faces := [
				{"n": Vector3(0,1,0), "k": 0, "v": [Vector3(-hs,hs,hs), Vector3(hs,hs,hs), Vector3(hs,hs,-hs), Vector3(-hs,hs,-hs)]},
				{"n": Vector3(0,-1,0), "k": 2, "v": [Vector3(-hs,-hs,-hs), Vector3(hs,-hs,-hs), Vector3(hs,-hs,hs), Vector3(-hs,-hs,hs)]},
				{"n": Vector3(1,0,0), "k": 1, "v": [Vector3(hs,-hs,hs), Vector3(hs,-hs,-hs), Vector3(hs,hs,-hs), Vector3(hs,hs,hs)]},
				{"n": Vector3(-1,0,0), "k": 1, "v": [Vector3(-hs,-hs,-hs), Vector3(-hs,-hs,hs), Vector3(-hs,hs,hs), Vector3(-hs,hs,-hs)]},
				{"n": Vector3(0,0,1), "k": 1, "v": [Vector3(-hs,-hs,hs), Vector3(hs,-hs,hs), Vector3(hs,hs,hs), Vector3(-hs,hs,hs)]},
				{"n": Vector3(0,0,-1), "k": 1, "v": [Vector3(hs,-hs,-hs), Vector3(-hs,-hs,-hs), Vector3(-hs,hs,-hs), Vector3(hs,hs,-hs)]},
			]
			for f in faces:
				var r: Rect2 = atlas.get_uv_rect(tnames[int(f["k"])])
				var uv := [Vector2(r.position.x, r.end.y), Vector2(r.end.x, r.end.y), Vector2(r.end.x, r.position.y), Vector2(r.position.x, r.position.y)]
				var fv: Array = f["v"]
				for ti in [0, 2, 1, 0, 3, 2]:
					st.set_uv(uv[ti])
					st.set_normal(f["n"])
					st.add_vertex(fv[ti])
			mi.mesh = st.commit()
			var tmat := StandardMaterial3D.new()
			tmat.albedo_texture = atlas.texture
			tmat.texture_filter = BaseMaterial3D.TEXTURE_FILTER_NEAREST
			tmat.roughness = 0.85
			mi.material_override = tmat
		else:
			var bm := BoxMesh.new()
			bm.size = Vector3(0.28, 0.28, 0.28)
			mi.mesh = bm
			var mat := StandardMaterial3D.new()
			mat.albedo_color = BlockRegistry.get_block_def(bid)["color"]
			mi.material_override = mat
		mi.rotation = Vector3(0.2, 0.65, -0.08)
		held_model = mi
		hand_pivot.add_child(held_model)

func handle_mouse_motion(rel: Vector2) -> void:
	yaw -= rel.x * sensitivity
	pitch = clampf(pitch - rel.y * sensitivity, -1.52, 1.52)

func handle_input_event(ev: InputEvent) -> void:
	if ev.is_action_pressed("toggle_camera"):
		camera_mode = (camera_mode + 1) % 3
	elif ev.is_action_pressed("toggle_flight") and (play_mode == "creative" or spectator):
		flying = not flying
		velocity.y = 0.0
	elif ev.is_action_pressed("jump") and play_mode == "creative":
		var now := Time.get_ticks_msec()
		if now - last_space_ms < 280:
			flying = not flying
			velocity.y = 0.0
		last_space_ms = now
	elif ev is InputEventKey and ev.pressed and not ev.echo:
		if ev.keycode >= KEY_1 and ev.keycode <= KEY_9:
			selected_slot = ev.keycode - KEY_1
			update_held_visual()
			stats_changed.emit()
	elif ev is InputEventMouseButton and ev.pressed:
		if ev.button_index == MOUSE_BUTTON_LEFT and not spectator:
			_try_break_block()
		elif ev.button_index == MOUSE_BUTTON_RIGHT and not spectator:
			_try_place_or_eat()
		elif ev.button_index == MOUSE_BUTTON_WHEEL_UP:
			selected_slot = (selected_slot + 8) % 9
			update_held_visual()
			stats_changed.emit()
		elif ev.button_index == MOUSE_BUTTON_WHEEL_DOWN:
			selected_slot = (selected_slot + 1) % 9
			update_held_visual()
			stats_changed.emit()

func tick_player(dt: float, active: bool) -> void:
	if not active or not world:
		return
	var inp := Vector2.ZERO
	if Input.is_action_pressed("move_forward"): inp.y += 1
	if Input.is_action_pressed("move_back"): inp.y -= 1
	if Input.is_action_pressed("move_right"): inp.x += 1
	if Input.is_action_pressed("move_left"): inp.x -= 1
	inp = inp.normalized()

	var fwd := Vector3(-sin(yaw), 0, -cos(yaw))
	var right := Vector3(cos(yaw), 0, -sin(yaw))
	var wish := fwd * inp.y + right * inp.x
	var sprinting := Input.is_action_pressed("sprint") and inp.y > 0.0
	var spd := FLY_SPEED if flying else (SPRINT_SPEED if sprinting else SPEED)

	var eye := global_position + Vector3(0, EYE_HEIGHT, 0)
	head_underwater = world.get_block(floori(eye.x), floori(eye.y), floori(eye.z)) == BlockRegistry.BlockId.WATER

	if flying or spectator:
		var wy := 0.0
		if Input.is_action_pressed("jump"): wy += 1.0
		if Input.is_action_pressed("descend"): wy -= 1.0
		velocity = Vector3(wish.x * spd, wy * 8.0, wish.z * spd)
		global_position += velocity * dt
	else:
		velocity.x = lerpf(velocity.x, wish.x * spd, minf(1.0, dt * 12.0))
		velocity.z = lerpf(velocity.z, wish.z * spd, minf(1.0, dt * 12.0))
		if head_underwater:
			velocity.y = clampf(velocity.y - 8.5 * dt + (4.5 if Input.is_action_pressed("jump") else 0.0), -4.0, 4.8)
		else:
			velocity.y -= GRAVITY * dt
			if Input.is_action_pressed("jump") and on_ground:
				velocity.y = JUMP_VEL
				on_ground = false

		var nx := global_position.x + velocity.x * dt
		if not _collides(Vector3(nx, global_position.y, global_position.z)):
			global_position.x = nx
		var nz := global_position.z + velocity.z * dt
		if not _collides(Vector3(global_position.x, global_position.y, nz)):
			global_position.z = nz
		var ny := global_position.y + velocity.y * dt
		if not _collides(Vector3(global_position.x, ny, global_position.z)):
			global_position.y = ny
			on_ground = false
		else:
			if velocity.y < 0:
				on_ground = true
			velocity.y = 0.0

	# Real survival oxygen drain & drowning!
	if play_mode != "creative" and not spectator:
		if head_underwater:
			oxygen_timer += dt
			if oxygen > 0 and oxygen_timer >= 1.35:
				oxygen_timer = 0.0
				oxygen = maxf(0.0, oxygen - 1.0)
				stats_changed.emit()
			elif oxygen <= 0:
				drown_timer += dt
				if drown_timer >= 1.05:
					drown_timer = 0.0
					take_damage(2.0)
		else:
			oxygen_timer = 0.0
			drown_timer = 0.0
			if oxygen < max_oxygen:
				oxygen = minf(max_oxygen, oxygen + dt * 4.0)
				stats_changed.emit()

		hunger_timer += dt * (1.65 if play_mode == "hardcore" else 1.0) * (2.0 if sprinting else 0.7)
		if hunger_timer >= 18.0:
			hunger_timer = 0.0
			if hunger > 0:
				hunger = maxf(0.0, hunger - 1.0)
			if hunger == 0:
				take_damage(1.0)
			stats_changed.emit()

	_update_camera()
	if swing_time > 0.0:
		swing_time = maxf(0.0, swing_time - dt)
		var arc := sin((1.0 - swing_time / 0.22) * PI)
		hand_pivot.rotation = Vector3(-arc * 1.1, arc * 0.4, arc * 0.45)
	else:
		hand_pivot.rotation = Vector3.ZERO

func take_damage(dmg: float) -> void:
	if play_mode == "creative" or spectator:
		return
	var mult := 1.8 if play_mode == "hardcore" else 1.0
	health = maxf(0.0, health - dmg * mult)
	stats_changed.emit()
	if health <= 0:
		player_died.emit()

func _collides(p: Vector3) -> bool:
	for y in range(floori(p.y), floori(p.y + 1.68) + 1):
		for z in range(floori(p.z - 0.28), floori(p.z + 0.28) + 1):
			for x in range(floori(p.x - 0.28), floori(p.x + 0.28) + 1):
				if BlockRegistry.is_solid(world.get_block(x, y, z)):
					return true
	return false

func _update_camera() -> void:
	var eye := Vector3(0, EYE_HEIGHT, 0)
	if camera_mode == 0:
		avatar.visible = false
		hand_pivot.visible = not spectator
		camera.position = eye
		camera.rotation = Vector3(pitch, yaw, 0)
	else:
		hand_pivot.visible = false
		avatar.visible = not spectator
		avatar.rotation.y = yaw
		var look_dir := Vector3(-sin(yaw) * cos(pitch), sin(pitch), -cos(yaw) * cos(pitch))
		var offset := -look_dir * 4.2 if camera_mode == 1 else look_dir * 4.2
		camera.position = eye + offset + Vector3(0, 0.35, 0)
		camera.look_at(global_position + eye, Vector3.UP)

func _raycast_voxel() -> Dictionary:
	var origin := global_position + Vector3(0, EYE_HEIGHT, 0)
	var dir := Vector3(-sin(yaw) * cos(pitch), sin(pitch), -cos(yaw) * cos(pitch)).normalized()
	var prev := Vector3i(floori(origin.x), floori(origin.y), floori(origin.z))
	for i in range(1, 32):
		var p := origin + dir * (i * 0.2)
		var vp := Vector3i(floori(p.x), floori(p.y), floori(p.z))
		if vp == prev:
			continue
		var bid := world.get_block(vp.x, vp.y, vp.z)
		if bid != BlockRegistry.BlockId.AIR and bid != BlockRegistry.BlockId.WATER:
			return {"hit": vp, "prev": prev, "id": bid}
		prev = vp
	return {}

func _try_break_block() -> void:
	swing_time = 0.22
	var res := _raycast_voxel()
	if res.is_empty():
		return
	var hp: Vector3i = res["hit"]
	if world.set_block(hp.x, hp.y, hp.z, BlockRegistry.BlockId.AIR):
		block_modified.emit(hp, BlockRegistry.BlockId.AIR)

func _try_place_or_eat() -> void:
	var slot := inventory[selected_slot]
	var iid: String = slot.get("id", "")
	if iid == "":
		return
	if BlockRegistry.item_defs.has(iid) and BlockRegistry.item_defs[iid].has("food"):
		if hunger < max_hunger:
			hunger = minf(max_hunger, hunger + float(BlockRegistry.item_defs[iid]["food"]))
			health = minf(max_health, health + 2.0)
			if play_mode != "creative":
				slot["count"] -= 1
				if slot["count"] <= 0:
					slot["id"] = ""
			stats_changed.emit()
		return
	var bid := int(iid) if iid.is_valid_int() else int(BlockRegistry.item_defs.get(iid, {}).get("block", 0))
	if bid <= 0:
		return
	var res := _raycast_voxel()
	if res.is_empty():
		return
	var pp: Vector3i = res["prev"]
	if world.set_block(pp.x, pp.y, pp.z, bid):
		swing_time = 0.22
		if play_mode != "creative":
			slot["count"] -= 1
			if slot["count"] <= 0:
				slot["id"] = ""
		update_held_visual()
		stats_changed.emit()
		block_modified.emit(pp, bid)
