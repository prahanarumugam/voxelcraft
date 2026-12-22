extends RefCounted
class_name ChunkMesher
## Hidden-face culling + per-vertex Ambient Occlusion SurfaceTool mesher.
## Properly culls water faces adjacent to submerged Kelp & Coral (no white cubes!).

const FACES := [
	{"dir": Vector3i(0, 1, 0), "shade": 1.0, "u": Vector3i(1, 0, 0), "v": Vector3i(0, 0, 1), "verts": [Vector3(0,1,1), Vector3(1,1,1), Vector3(1,1,0), Vector3(0,1,0)]},
	{"dir": Vector3i(0, -1, 0), "shade": 0.56, "u": Vector3i(1, 0, 0), "v": Vector3i(0, 0, 1), "verts": [Vector3(0,0,0), Vector3(1,0,0), Vector3(1,0,1), Vector3(0,0,1)]},
	{"dir": Vector3i(1, 0, 0), "shade": 0.84, "u": Vector3i(0, 0, 1), "v": Vector3i(0, 1, 0), "verts": [Vector3(1,0,1), Vector3(1,0,0), Vector3(1,1,0), Vector3(1,1,1)]},
	{"dir": Vector3i(-1, 0, 0), "shade": 0.78, "u": Vector3i(0, 0, 1), "v": Vector3i(0, 1, 0), "verts": [Vector3(0,0,0), Vector3(0,0,1), Vector3(0,1,1), Vector3(0,1,0)]},
	{"dir": Vector3i(0, 0, 1), "shade": 0.88, "u": Vector3i(1, 0, 0), "v": Vector3i(0, 1, 0), "verts": [Vector3(0,0,1), Vector3(1,0,1), Vector3(1,1,1), Vector3(0,1,1)]},
	{"dir": Vector3i(0, 0, -1), "shade": 0.76, "u": Vector3i(1, 0, 0), "v": Vector3i(0, 1, 0), "verts": [Vector3(1,0,0), Vector3(0,0,0), Vector3(0,1,0), Vector3(1,1,0)]},
]

const AO_CURVE := [1.0, 0.78, 0.58, 0.42]

static func _vertex_ao(world: WorldData, nx: int, ny: int, nz: int, u_ax: Vector3i, v_ax: Vector3i, su: int, sv: int) -> float:
	var s1 := BlockRegistry.is_opaque(world.get_block(nx + u_ax.x * su, ny + u_ax.y * su, nz + u_ax.z * su))
	var s2 := BlockRegistry.is_opaque(world.get_block(nx + v_ax.x * sv, ny + v_ax.y * sv, nz + v_ax.z * sv))
	if s1 and s2:
		return AO_CURVE[3]
	var cr := BlockRegistry.is_opaque(world.get_block(nx + u_ax.x * su + v_ax.x * sv, ny + u_ax.y * su + v_ax.y * sv, nz + u_ax.z * su + v_ax.z * sv))
	return AO_CURVE[int(s1) + int(s2) + int(cr)]

static func build_chunk(world: WorldData, cpos: Vector2i, water_mat: ShaderMaterial) -> Node3D:
	var root := Node3D.new()
	root.name = "Chunk_%d_%d" % [cpos.x, cpos.y]
	root.position = Vector3(cpos.x * BlockRegistry.CHUNK_SIZE, 0, cpos.y * BlockRegistry.CHUNK_SIZE)

	var st_solid := SurfaceTool.new()
	st_solid.begin(Mesh.PRIMITIVE_TRIANGLES)

	var st_water := SurfaceTool.new()
	st_water.begin(Mesh.PRIMITIVE_TRIANGLES)

	var base_x := cpos.x * BlockRegistry.CHUNK_SIZE
	var base_z := cpos.y * BlockRegistry.CHUNK_SIZE
	var has_solid := false
	var has_water := false

	for y in range(BlockRegistry.WORLD_HEIGHT):
		for lz in range(BlockRegistry.CHUNK_SIZE):
			var wz := base_z + lz
			for lx in range(BlockRegistry.CHUNK_SIZE):
				var wx := base_x + lx
				var bid := world.get_block(wx, y, wz)
				if bid == BlockRegistry.BlockId.AIR:
					continue
				var def := BlockRegistry.get_block_def(bid)
				var is_water := bid == BlockRegistry.BlockId.WATER
				var st := st_water if is_water else st_solid

				for f in FACES:
					var d: Vector3i = f["dir"]
					var nb := world.get_block(wx + d.x, y + d.y, wz + d.z)
					if is_water:
						var sub_flora := nb == BlockRegistry.BlockId.KELP or nb == BlockRegistry.BlockId.CORAL_PINK or nb == BlockRegistry.BlockId.CORAL_BLUE
						if nb == BlockRegistry.BlockId.WATER or BlockRegistry.is_opaque(nb) or sub_flora:
							continue
					else:
						if BlockRegistry.is_opaque(nb):
							continue

					var col: Color = def["color"]
					if bid == BlockRegistry.BlockId.GRASS and d.y == 0:
						col = def.get("side_color", col)
					var shade: float = f["shade"]
					col = Color(col.r * shade, col.g * shade, col.b * shade, col.a)

					var verts: Array = f["verts"]
					var n := Vector3(d.x, d.y, d.z)
					var base := Vector3(lx, y, lz)
					var w_drop := 0.14 if is_water and d.y >= 0 and world.get_block(wx, y + 1, wz) != BlockRegistry.BlockId.WATER else 0.0
					var p0: Vector3 = base + verts[0] - Vector3(0, w_drop if verts[0].y > 0.5 else 0.0, 0)
					var p1: Vector3 = base + verts[1] - Vector3(0, w_drop if verts[1].y > 0.5 else 0.0, 0)
					var p2: Vector3 = base + verts[2] - Vector3(0, w_drop if verts[2].y > 0.5 else 0.0, 0)
					var p3: Vector3 = base + verts[3] - Vector3(0, w_drop if verts[3].y > 0.5 else 0.0, 0)

					var u_ax: Vector3i = f["u"]
					var v_ax: Vector3i = f["v"]
					var aos: Array[float] = [1.0, 1.0, 1.0, 1.0]
					if not is_water:
						for ci in range(4):
							var cv: Vector3 = verts[ci]
							var su := 1 if (cv.x * u_ax.x + cv.y * u_ax.y + cv.z * u_ax.z) > 0.5 else -1
							var sv := 1 if (cv.x * v_ax.x + cv.y * v_ax.y + cv.z * v_ax.z) > 0.5 else -1
							aos[ci] = _vertex_ao(world, wx + d.x, y + d.y, wz + d.z, u_ax, v_ax, su, sv)

					var pts := [p0, p1, p2, p3]
					var tris := [0, 1, 2, 0, 2, 3] if (aos[0] + aos[2] > aos[1] + aos[3]) else [1, 2, 3, 1, 3, 0]
					for ti in tris:
						var ao: float = aos[ti]
						var vc := Color(col.r * ao, col.g * ao, col.b * ao, col.a)
						st.set_color(vc)
						st.set_normal(n)
						st.add_vertex(pts[ti])

					if is_water:
						has_water = true
					else:
						has_solid = true

	if has_solid:
		var mi := MeshInstance3D.new()
		mi.mesh = st_solid.commit()
		var mat := StandardMaterial3D.new()
		mat.vertex_color_use_as_albedo = true
		mat.roughness = 0.86
		mat.metallic = 0.04
		mi.material_override = mat
		root.add_child(mi)

	if has_water:
		var wm := MeshInstance3D.new()
		wm.mesh = st_water.commit()
		wm.material_override = water_mat
		root.add_child(wm)

	return root
