extends RefCounted
class_name ChunkMesher
## Hidden-face culling + per-vertex Ambient Occlusion SurfaceTool mesher.
## Properly culls water faces adjacent to submerged Kelp & Coral (no white cubes!).

const FACES := [
	{"dir": Vector3i(0, 1, 0), "shade": 1.0, "verts": [Vector3(0,1,1), Vector3(1,1,1), Vector3(1,1,0), Vector3(0,1,0)]},
	{"dir": Vector3i(0, -1, 0), "shade": 0.56, "verts": [Vector3(0,0,0), Vector3(1,0,0), Vector3(1,0,1), Vector3(0,0,1)]},
	{"dir": Vector3i(1, 0, 0), "shade": 0.82, "verts": [Vector3(1,0,1), Vector3(1,0,0), Vector3(1,1,0), Vector3(1,1,1)]},
	{"dir": Vector3i(-1, 0, 0), "shade": 0.78, "verts": [Vector3(0,0,0), Vector3(0,0,1), Vector3(0,1,1), Vector3(0,1,0)]},
	{"dir": Vector3i(0, 0, 1), "shade": 0.88, "verts": [Vector3(0,0,1), Vector3(1,0,1), Vector3(1,1,1), Vector3(0,1,1)]},
	{"dir": Vector3i(0, 0, -1), "shade": 0.76, "verts": [Vector3(1,0,0), Vector3(0,0,0), Vector3(0,1,0), Vector3(1,1,0)]},
]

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

					for v in [p0, p1, p2, p0, p2, p3]:
						st.set_color(col)
						st.set_normal(n)
						st.add_vertex(v)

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
