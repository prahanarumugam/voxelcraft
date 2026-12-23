extends RefCounted
class_name ChunkMesher
## Hidden-face culling + per-vertex Ambient Occlusion + crisp UV-mapped pixel atlas mesher.
## Separate opaque / cutout / water surfaces; thread-safe for WorkerThreadPool.

const FACES := [
	{"dir": Vector3i(0, 1, 0), "kind": 0, "shade": 1.0, "u": Vector3i(1, 0, 0), "v": Vector3i(0, 0, 1), "verts": [Vector3(0,1,1), Vector3(1,1,1), Vector3(1,1,0), Vector3(0,1,0)]},
	{"dir": Vector3i(0, -1, 0), "kind": 2, "shade": 0.68, "u": Vector3i(1, 0, 0), "v": Vector3i(0, 0, 1), "verts": [Vector3(0,0,0), Vector3(1,0,0), Vector3(1,0,1), Vector3(0,0,1)]},
	{"dir": Vector3i(1, 0, 0), "kind": 1, "shade": 0.88, "u": Vector3i(0, 0, 1), "v": Vector3i(0, 1, 0), "verts": [Vector3(1,0,1), Vector3(1,0,0), Vector3(1,1,0), Vector3(1,1,1)]},
	{"dir": Vector3i(-1, 0, 0), "kind": 1, "shade": 0.82, "u": Vector3i(0, 0, 1), "v": Vector3i(0, 1, 0), "verts": [Vector3(0,0,0), Vector3(0,0,1), Vector3(0,1,1), Vector3(0,1,0)]},
	{"dir": Vector3i(0, 0, 1), "kind": 1, "shade": 0.92, "u": Vector3i(1, 0, 0), "v": Vector3i(0, 1, 0), "verts": [Vector3(0,0,1), Vector3(1,0,1), Vector3(1,1,1), Vector3(0,1,1)]},
	{"dir": Vector3i(0, 0, -1), "kind": 1, "shade": 0.80, "u": Vector3i(1, 0, 0), "v": Vector3i(0, 1, 0), "verts": [Vector3(1,0,0), Vector3(0,0,0), Vector3(0,1,0), Vector3(1,1,0)]},
]

const AO_CURVE := [1.0, 0.86, 0.72, 0.58]

static func _vertex_ao(world: WorldData, nx: int, ny: int, nz: int, u_ax: Vector3i, v_ax: Vector3i, su: int, sv: int) -> float:
	var s1 := BlockRegistry.is_opaque(world.get_block(nx + u_ax.x * su, ny + u_ax.y * su, nz + u_ax.z * su))
	var s2 := BlockRegistry.is_opaque(world.get_block(nx + v_ax.x * sv, ny + v_ax.y * sv, nz + v_ax.z * sv))
	if s1 and s2:
		return AO_CURVE[3]
	var cr := BlockRegistry.is_opaque(world.get_block(nx + u_ax.x * su + v_ax.x * sv, ny + u_ax.y * su + v_ax.y * sv, nz + u_ax.z * su + v_ax.z * sv))
	return AO_CURVE[int(s1) + int(s2) + int(cr)]

static func _is_cutout(bid: int) -> bool:
	return bid in [BlockRegistry.BlockId.LEAVES, BlockRegistry.BlockId.SPRUCE_LEAVES, BlockRegistry.BlockId.KELP, BlockRegistry.BlockId.CORAL_PINK, BlockRegistry.BlockId.CORAL_BLUE]

static func _is_submerged_flora(bid: int) -> bool:
	return bid in [BlockRegistry.BlockId.KELP, BlockRegistry.BlockId.CORAL_PINK, BlockRegistry.BlockId.CORAL_BLUE]

static func build_chunk_arrays(world: WorldData, cpos: Vector2i, atlas: VoxelTextureAtlas) -> Dictionary:
	var o_verts := PackedVector3Array()
	var o_norms := PackedVector3Array()
	var o_tangs := PackedFloat32Array()
	var o_uvs := PackedVector2Array()
	var o_cols := PackedColorArray()

	var c_verts := PackedVector3Array()
	var c_norms := PackedVector3Array()
	var c_tangs := PackedFloat32Array()
	var c_uvs := PackedVector2Array()
	var c_cols := PackedColorArray()

	var w_verts := PackedVector3Array()
	var w_norms := PackedVector3Array()
	var w_cols := PackedColorArray()

	var base_x := cpos.x * BlockRegistry.CHUNK_SIZE
	var base_z := cpos.y * BlockRegistry.CHUNK_SIZE

	for y in range(BlockRegistry.WORLD_HEIGHT):
		for lz in range(BlockRegistry.CHUNK_SIZE):
			var wz := base_z + lz
			for lx in range(BlockRegistry.CHUNK_SIZE):
				var wx := base_x + lx
				var bid := world.get_block(wx, y, wz)
				if bid == BlockRegistry.BlockId.AIR:
					continue
				var is_water := (bid == BlockRegistry.BlockId.WATER)
				var is_cut := _is_cutout(bid)
				var tile_names: Array[String] = atlas.get_tile_names(bid)

				for f in FACES:
					var d: Vector3i = f["dir"]
					var nb := world.get_block(wx + d.x, y + d.y, wz + d.z)
					if is_water:
						if nb == BlockRegistry.BlockId.WATER or BlockRegistry.is_opaque(nb) or _is_submerged_flora(nb):
							continue
					elif is_cut:
						if nb == bid and bid != BlockRegistry.BlockId.LEAVES:
							continue
						if BlockRegistry.is_opaque(nb):
							continue
					else:
						if BlockRegistry.is_opaque(nb):
							continue

					var shade: float = f["shade"]
					var fv: Array = f["verts"]
					var n := Vector3(d.x, d.y, d.z)
					var b := Vector3(lx, y, lz)
					var w_drop := 0.14 if is_water and d.y >= 0 and world.get_block(wx, y + 1, wz) != BlockRegistry.BlockId.WATER else 0.0
					var p0: Vector3 = b + fv[0] - Vector3(0, w_drop if fv[0].y > 0.5 else 0.0, 0)
					var p1: Vector3 = b + fv[1] - Vector3(0, w_drop if fv[1].y > 0.5 else 0.0, 0)
					var p2: Vector3 = b + fv[2] - Vector3(0, w_drop if fv[2].y > 0.5 else 0.0, 0)
					var p3: Vector3 = b + fv[3] - Vector3(0, w_drop if fv[3].y > 0.5 else 0.0, 0)

					var u_ax: Vector3i = f["u"]
					var v_ax: Vector3i = f["v"]
					var aos := [1.0, 1.0, 1.0, 1.0]
					if not is_water and not is_cut:
						for ci in range(4):
							var cv: Vector3 = fv[ci]
							var su := 1 if (cv.x * u_ax.x + cv.y * u_ax.y + cv.z * u_ax.z) > 0.5 else -1
							var sv := 1 if (cv.x * v_ax.x + cv.y * v_ax.y + cv.z * v_ax.z) > 0.5 else -1
							aos[ci] = _vertex_ao(world, wx + d.x, y + d.y, wz + d.z, u_ax, v_ax, su, sv)

					var rect: Rect2 = atlas.get_uv_rect(tile_names[int(f["kind"])])
					var fuv := [
						Vector2(rect.position.x, rect.end.y),
						Vector2(rect.end.x, rect.end.y),
						Vector2(rect.end.x, rect.position.y),
						Vector2(rect.position.x, rect.position.y),
					]
					var pts := [p0, p1, p2, p3]
					var t_dir := (p1 - p0).normalized()
					# Godot 4 CLOCKWISE front-face winding
					var tris := [0, 2, 1, 0, 3, 2] if (aos[0] + aos[2] > aos[1] + aos[3]) else [1, 3, 2, 1, 0, 3]
					for ti in tris:
						var l: float = shade * aos[ti]
						var vc := Color(l, l, l, 1.0)
						if is_water:
							w_verts.append(pts[ti])
							w_norms.append(n)
							w_cols.append(Color(0.11, 0.44, 0.52, 0.72))
						elif is_cut:
							c_verts.append(pts[ti])
							c_norms.append(n)
							c_tangs.append(t_dir.x); c_tangs.append(t_dir.y); c_tangs.append(t_dir.z); c_tangs.append(1.0)
							c_uvs.append(fuv[ti])
							c_cols.append(vc)
						else:
							o_verts.append(pts[ti])
							o_norms.append(n)
							o_tangs.append(t_dir.x); o_tangs.append(t_dir.y); o_tangs.append(t_dir.z); o_tangs.append(1.0)
							o_uvs.append(fuv[ti])
							o_cols.append(vc)

	return {
		"cpos": cpos,
		"opaque": [o_verts, o_norms, o_uvs, o_cols, o_tangs],
		"cutout": [c_verts, c_norms, c_uvs, c_cols, c_tangs],
		"water": [w_verts, w_norms, w_cols],
	}

static func _make_array_mesh(data: Array, with_uv: bool) -> ArrayMesh:
	var verts: PackedVector3Array = data[0]
	if verts.is_empty():
		return null
	var arr := []
	arr.resize(Mesh.ARRAY_MAX)
	arr[Mesh.ARRAY_VERTEX] = verts
	arr[Mesh.ARRAY_NORMAL] = data[1]
	if with_uv:
		arr[Mesh.ARRAY_TEX_UV] = data[2]
		arr[Mesh.ARRAY_COLOR] = data[3]
		if data.size() > 4 and data[4].size() == verts.size() * 4:
			arr[Mesh.ARRAY_TANGENT] = data[4]
	else:
		arr[Mesh.ARRAY_COLOR] = data[2]
	var am := ArrayMesh.new()
	am.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
	return am

static func commit_chunk_node(payload: Dictionary, opaque_mat: StandardMaterial3D, cutout_mat: StandardMaterial3D, water_mat: ShaderMaterial) -> Node3D:
	var cpos: Vector2i = payload["cpos"]
	var root := Node3D.new()
	root.name = "Chunk_%d_%d" % [cpos.x, cpos.y]
	root.position = Vector3(cpos.x * BlockRegistry.CHUNK_SIZE, 0, cpos.y * BlockRegistry.CHUNK_SIZE)

	var o_mesh := _make_array_mesh(payload["opaque"], true)
	if o_mesh:
		var om := MeshInstance3D.new()
		om.mesh = o_mesh
		om.material_override = opaque_mat
		om.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON
		root.add_child(om)

	var c_mesh := _make_array_mesh(payload["cutout"], true)
	if c_mesh:
		var cm := MeshInstance3D.new()
		cm.mesh = c_mesh
		cm.material_override = cutout_mat
		cm.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		root.add_child(cm)

	var w_mesh := _make_array_mesh(payload["water"], false)
	if w_mesh:
		var wm := MeshInstance3D.new()
		wm.mesh = w_mesh
		wm.material_override = water_mat
		wm.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		root.add_child(wm)

	return root
