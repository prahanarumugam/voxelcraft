extends CharacterBody3D
class_name VoxelMob
## Passive & hostile 3D creature AI using Blender-exported .glb models.

var kind := "cow"
var hostile := false
var world: WorldData
var target_player: VoxelPlayer
var ai_timer := 2.0
var move_dir := Vector3.ZERO
var attack_cd := 0.0

func setup(p_kind: String, p_world: WorldData, p_player: VoxelPlayer) -> void:
	kind = p_kind
	hostile = (kind == "zombie")
	world = p_world
	target_player = p_player
	var path := "res://assets/models/mobs/%s.glb" % kind
	if ResourceLoader.exists(path):
		var scn = load(path)
		if scn is PackedScene:
			add_child(scn.instantiate())

func _physics_process(dt: float) -> void:
	if not world or not target_player:
		return
	if attack_cd > 0.0:
		attack_cd -= dt

	var dist := global_position.distance_to(target_player.global_position)
	if hostile and dist < 22.0 and target_player.play_mode != "creative":
		move_dir = (target_player.global_position - global_position)
		move_dir.y = 0.0
		if move_dir.length() > 0.1:
			move_dir = move_dir.normalized()
		if dist < 2.1 and attack_cd <= 0.0:
			attack_cd = 1.25
			target_player.take_damage(3.0)
	else:
		ai_timer -= dt
		if ai_timer <= 0.0:
			ai_timer = randf_range(2.0, 5.0)
			var a := randf() * TAU
			move_dir = Vector3(sin(a), 0, cos(a)) if randf() > 0.3 else Vector3.ZERO

	var spd := 2.4 if hostile else 1.4
	global_position.x += move_dir.x * spd * dt
	global_position.z += move_dir.z * spd * dt
	var gy := world.get_surface_y(floori(global_position.x), floori(global_position.z))
	global_position.y = lerpf(global_position.y, float(gy), minf(1.0, dt * 8.0))
	if move_dir.length() > 0.1:
		rotation.y = atan2(move_dir.x, move_dir.z)
