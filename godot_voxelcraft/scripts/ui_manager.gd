extends CanvasLayer
## 100% Native Godot 4 Control UI with shared Dark-and-Gold VOXELCRAFT Theme:
## #14161A / #1E2229 charcoal surfaces, #D4AF37 / #B8922A muted gold accents,
## proper 9-slot HBoxContainer of fixed-size 52x52 PanelContainer slots with
## crisp procedural icons, stack count, durability bar, active gold highlight,
## styled health hearts / hunger / oxygen bars, and full F3 telemetry.

const BG_DARK := Color("#14161A")
const BG_SLOT := Color("#1E2229")
const BG_SLOT_ACTIVE := Color("#2B2618")
const GOLD := Color("#D4AF37")
const GOLD_DIM := Color("#B8922A")
const BORDER_SOFT := Color("#343A46")
const TEXT_MAIN := Color("#F0ECE2")
const TEXT_MUTED := Color("#9A9FA8")

var game: Node3D
var app_theme: Theme
var menu_root: Control
var modes_root: Control
var pause_root: Control
var hud_root: Control
var inv_root: Control
var console_root: Control
var death_root: Control

var debug_panel: PanelContainer
var debug_label: Label
var console_input: LineEdit
var console_out: Label

var hearts_label: Label
var hp_val_label: Label
var hunger_bar: ProgressBar
var hunger_val_label: Label
var oxygen_label: Label
var hotbar_slots: Array[Dictionary] = []
var inv_slots: Array[Dictionary] = []
var inv_selected_slot := -1
var inv_inspect_icon: TextureRect
var inv_inspect_name: Label
var inv_inspect_meta: Label
var inv_mode_badge: Label
var icon_cache: Dictionary = {}

func setup(p_game: Node3D) -> void:
	game = p_game
	_build_theme()
	_build_menu()
	_build_modes()
	_build_pause()
	_build_hud()
	_build_inventory()
	_build_console()
	_build_death()
	refresh_screens("menu")

func _build_theme() -> void:
	app_theme = Theme.new()
	var btn_norm := StyleBoxFlat.new()
	btn_norm.bg_color = BG_SLOT
	btn_norm.border_color = BORDER_SOFT
	btn_norm.set_border_width_all(1)
	btn_norm.set_corner_radius_all(3)
	btn_norm.content_margin_left = 14
	btn_norm.content_margin_right = 14
	btn_norm.content_margin_top = 8
	btn_norm.content_margin_bottom = 8
	var btn_hov := btn_norm.duplicate()
	btn_hov.border_color = GOLD
	btn_hov.bg_color = Color("#282C35")
	app_theme.set_stylebox("normal", "Button", btn_norm)
	app_theme.set_stylebox("hover", "Button", btn_hov)
	app_theme.set_stylebox("pressed", "Button", btn_hov)
	app_theme.set_color("font_color", "Button", TEXT_MAIN)
	app_theme.set_color("font_color", "Label", TEXT_MAIN)

func _slot_style(active: bool) -> StyleBoxFlat:
	var sb := StyleBoxFlat.new()
	sb.bg_color = BG_SLOT_ACTIVE if active else BG_SLOT
	sb.border_color = GOLD if active else BORDER_SOFT
	sb.set_border_width_all(2 if active else 1)
	sb.set_corner_radius_all(4)
	return sb

func _make_panel(pos: Vector2, sz: Vector2, pad: int = 18) -> PanelContainer:
	var p := PanelContainer.new()
	p.position = pos
	p.size = sz
	p.theme = app_theme
	var sb := StyleBoxFlat.new()
	sb.bg_color = Color(BG_DARK.r, BG_DARK.g, BG_DARK.b, 0.90)
	sb.border_color = GOLD_DIM
	sb.border_width_top = 2
	sb.border_width_bottom = 1
	sb.border_width_left = 1
	sb.border_width_right = 1
	sb.set_corner_radius_all(3)
	sb.set_content_margin_all(pad)
	p.add_theme_stylebox_override("panel", sb)
	return p

func _make_btn(txt: String, cb: Callable, accent: bool = false) -> Button:
	var b := Button.new()
	b.text = txt
	b.theme = app_theme
	b.custom_minimum_size = Vector2(220, 40)
	b.pressed.connect(cb)
	if accent:
		var sb := StyleBoxFlat.new()
		sb.bg_color = GOLD
		sb.border_color = Color("#F0D475")
		sb.set_border_width_all(1)
		sb.set_corner_radius_all(3)
		b.add_theme_stylebox_override("normal", sb)
		b.add_theme_color_override("font_color", Color("#14120A"))
	return b

func _get_item_icon(item_id: String) -> ImageTexture:
	if icon_cache.has(item_id):
		return icon_cache[item_id]
	var img := Image.create(16, 16, false, Image.FORMAT_RGBA8)
	img.fill(Color(0, 0, 0, 0))
	var col := Color("#C9C5BA")
	var hi := Color("#FFFFFF")
	if item_id.is_valid_int():
		var bid := int(item_id)
		if game and game.atlas:
			var tname: String = game.atlas.get_tile_names(bid)[1]
			var idx: int = game.atlas.tile_index.get(tname, 3)
			var col_i := idx % VoxelTextureAtlas.COLS
			var row_i := idx / VoxelTextureAtlas.COLS
			var region := Rect2i(col_i * VoxelTextureAtlas.TILE, row_i * VoxelTextureAtlas.TILE, VoxelTextureAtlas.TILE, VoxelTextureAtlas.TILE)
			var sub_img: Image = game.atlas.texture.get_image().get_region(region)
			var tex_blk := ImageTexture.create_from_image(sub_img)
			icon_cache[item_id] = tex_blk
			return tex_blk
		col = BlockRegistry.get_block_def(bid)["color"]
		hi = col.lightened(0.28)
		img.fill_rect(Rect2i(2, 2, 12, 12), col.darkened(0.18))
		img.fill_rect(Rect2i(3, 3, 10, 10), col)
		img.fill_rect(Rect2i(3, 3, 10, 3), hi)
	elif item_id.contains("axe"):
		var blade := Color("#26C6DA") if item_id.contains("diamond") else Color("#B5BAC2")
		for i in range(9): img.fill_rect(Rect2i(3 + i, 12 - i, 2, 2), Color("#6B4528"))
		img.fill_rect(Rect2i(7, 2, 7, 5), blade)
		img.fill_rect(Rect2i(10, 4, 4, 5), blade.lightened(0.25))
	elif item_id.contains("pickaxe"):
		var blade := Color("#26C6DA") if item_id.contains("diamond") else Color("#B5BAC2")
		for i in range(9): img.fill_rect(Rect2i(3 + i, 12 - i, 2, 2), Color("#6B4528"))
		img.fill_rect(Rect2i(5, 2, 9, 2), blade)
		img.fill_rect(Rect2i(12, 3, 2, 7), blade.lightened(0.25))
	elif item_id.contains("sword"):
		var blade := Color("#26C6DA") if item_id.contains("diamond") else Color("#B5BAC2")
		img.fill_rect(Rect2i(2, 12, 3, 3), Color("#4A301D"))
		img.fill_rect(Rect2i(4, 9, 5, 2), GOLD)
		for i in range(7): img.fill_rect(Rect2i(6 + i, 9 - i, 3, 3), blade)
	elif item_id == "apple":
		img.fill_rect(Rect2i(4, 5, 8, 8), Color("#D63333"))
		img.fill_rect(Rect2i(5, 6, 3, 3), Color("#FF7575"))
		img.fill_rect(Rect2i(7, 2, 2, 3), Color("#6B4528"))
		img.fill_rect(Rect2i(9, 2, 3, 2), Color("#38A143"))
	elif item_id == "torch":
		img.fill_rect(Rect2i(7, 6, 2, 9), Color("#6B4528"))
		img.fill_rect(Rect2i(6, 2, 4, 5), Color("#FF8F1F"))
		img.fill_rect(Rect2i(7, 3, 2, 3), Color("#FFF176"))
	elif item_id == "totem":
		img.fill_rect(Rect2i(5, 3, 6, 10), GOLD)
		img.fill_rect(Rect2i(2, 6, 12, 3), Color("#F0D475"))
		img.fill_rect(Rect2i(6, 5, 1, 2), Color("#22C55E"))
		img.fill_rect(Rect2i(9, 5, 1, 2), Color("#22C55E"))
	elif item_id == "wool":
		img.fill_rect(Rect2i(2, 3, 12, 10), Color("#E8E2D6"))
		img.fill_rect(Rect2i(3, 4, 5, 4), Color("#F8F5EE"))
		img.fill_rect(Rect2i(7, 3, 2, 10), Color("#8B623C"))
	elif item_id == "steak":
		img.fill_rect(Rect2i(3, 5, 10, 7), Color("#7C3A1E"))
		img.fill_rect(Rect2i(5, 6, 6, 3), Color("#B05B2E"))
	elif item_id == "diamond":
		img.fill_rect(Rect2i(5, 3, 6, 10), Color("#06B6D4"))
		img.fill_rect(Rect2i(3, 5, 10, 6), Color("#22D3EE"))
		img.fill_rect(Rect2i(5, 5, 3, 3), Color("#CFFAFE"))
	else:
		img.fill_rect(Rect2i(4, 4, 8, 8), col)

	var tex := ImageTexture.create_from_image(img)
	icon_cache[item_id] = tex
	return tex

func _make_nav_btn(txt: String, cb: Callable, primary: bool = false, muted: bool = false) -> Button:
	var b := Button.new()
	b.text = ("  ▸  " if primary else "     ") + txt
	b.alignment = HORIZONTAL_ALIGNMENT_LEFT
	b.custom_minimum_size = Vector2(280, 44 if primary else 38)
	var empty := StyleBoxEmpty.new()
	var hov := StyleBoxFlat.new()
	hov.bg_color = Color(0.83, 0.69, 0.22, 0.14)
	hov.border_color = GOLD
	hov.border_width_left = 3
	hov.content_margin_left = 8
	b.add_theme_stylebox_override("normal", empty)
	b.add_theme_stylebox_override("focus", empty)
	b.add_theme_stylebox_override("hover", hov)
	b.add_theme_stylebox_override("pressed", hov)
	b.add_theme_font_size_override("font_size", 22 if primary else (14 if muted else 18))
	b.add_theme_color_override("font_color", GOLD if primary else (TEXT_MUTED if muted else TEXT_MAIN))
	b.add_theme_color_override("font_hover_color", Color.WHITE)
	b.pressed.connect(cb)
	return b

func _build_menu() -> void:
	menu_root = Control.new()
	menu_root.set_anchors_preset(Control.PRESET_FULL_RECT)
	add_child(menu_root)

	# Atmospheric left-edge gradient backdrop (NO boxy rectangle — full open 3D world!)
	var grad := Gradient.new()
	grad.colors = PackedColorArray([Color(0.04, 0.05, 0.06, 0.88), Color(0.04, 0.05, 0.06, 0.52), Color(0.04, 0.05, 0.06, 0.0)])
	grad.offsets = PackedFloat32Array([0.0, 0.34, 0.68])
	var gtex := GradientTexture2D.new()
	gtex.gradient = grad
	gtex.fill_from = Vector2(0, 0.5)
	gtex.fill_to = Vector2(1, 0.5)
	var bg := TextureRect.new()
	bg.texture = gtex
	bg.set_anchors_preset(Control.PRESET_FULL_RECT)
	bg.mouse_filter = Control.MOUSE_FILTER_IGNORE
	menu_root.add_child(bg)

	# Upper-left engraved brand wordmark
	var brand := VBoxContainer.new()
	brand.position = Vector2(64, 56)
	brand.add_theme_constant_override("separation", 6)
	menu_root.add_child(brand)

	var eye := Label.new()
	eye.text = "SANDBOX SURVIVAL"
	eye.add_theme_color_override("font_color", GOLD)
	eye.add_theme_font_size_override("font_size", 11)
	brand.add_child(eye)

	var title := Label.new()
	title.text = "VOXELCRAFT"
	title.add_theme_font_size_override("font_size", 54)
	title.add_theme_color_override("font_color", Color("#F4F1EA"))
	brand.add_child(title)

	var rule := ColorRect.new()
	rule.custom_minimum_size = Vector2(72, 2)
	rule.color = GOLD
	brand.add_child(rule)

	var sub := Label.new()
	sub.text = "EXPLORE  •  BUILD  •  ENDURE"
	sub.add_theme_color_override("font_color", TEXT_MUTED)
	sub.add_theme_font_size_override("font_size", 12)
	brand.add_child(sub)

	# Sleek borderless left navigation rail
	var rail := VBoxContainer.new()
	rail.position = Vector2(64, 240)
	rail.add_theme_constant_override("separation", 4)
	menu_root.add_child(rail)

	rail.add_child(_make_nav_btn("PLAY", func(): game.call("set_game_state", "playing"), true))
	rail.add_child(_make_nav_btn("GAME MODES", func(): _show_only(modes_root)))
	rail.add_child(_make_nav_btn("NEW SURVIVAL", func(): game.call("start_world", "Timber Ridge", randi(), "survival", "standard", true)))
	rail.add_child(_make_nav_btn("NEW CREATIVE", func(): game.call("start_world", "Architect Realm", randi(), "creative", "flat", true)))
	rail.add_child(_make_nav_btn("NEW HARDCORE", func(): game.call("start_world", "Iron Trial", randi(), "hardcore", "amplified", true)))
	rail.add_child(_make_nav_btn("QUIT", func(): get_tree().quit(), false, true))

	# Bottom-left build stamp
	var ver := Label.new()
	ver.text = "VOXELCRAFT • NATIVE GODOT 4.8 • F1 / T / / CHEATS"
	ver.set_anchors_preset(Control.PRESET_BOTTOM_LEFT)
	ver.offset_left = 64
	ver.offset_top = -38
	ver.add_theme_color_override("font_color", Color(1, 1, 1, 0.45))
	ver.add_theme_font_size_override("font_size", 11)
	menu_root.add_child(ver)

func _build_modes() -> void:
	modes_root = Control.new()
	modes_root.set_anchors_preset(Control.PRESET_FULL_RECT)
	modes_root.visible = false
	add_child(modes_root)

	var p := _make_panel(Vector2(140, 120), Vector2(960, 420), 24)
	modes_root.add_child(p)
	var vb := VBoxContainer.new()
	vb.add_theme_constant_override("separation", 18)
	p.add_child(vb)

	var hdr := Label.new()
	hdr.text = "SELECT GAME MODE"
	hdr.add_theme_font_size_override("font_size", 24)
	hdr.add_theme_color_override("font_color", GOLD)
	vb.add_child(hdr)

	var hb := HBoxContainer.new()
	hb.add_theme_constant_override("separation", 16)
	vb.add_child(hb)

	for m in [
		{"id": "creative", "t": "CREATIVE", "d": "Unlimited blocks, free flight (F), instant break, no damage."},
		{"id": "survival", "t": "SURVIVAL", "d": "Gather, craft, manage hearts, hunger, oxygen & night mobs."},
		{"id": "hardcore", "t": "HARDCORE", "d": "One life. Locked Hard. Permanent death (Spectator after)."},
	]:
		var card := _make_panel(Vector2.ZERO, Vector2(280, 220), 18)
		card.custom_minimum_size = Vector2(285, 220)
		var cv := VBoxContainer.new()
		cv.add_theme_constant_override("separation", 10)
		card.add_child(cv)
		var lt := Label.new()
		lt.text = m["t"]
		lt.add_theme_font_size_override("font_size", 20)
		lt.add_theme_color_override("font_color", GOLD if m["id"] != "hardcore" else Color("#E06A6A"))
		cv.add_child(lt)
		var ld := Label.new()
		ld.text = m["d"]
		ld.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		cv.add_child(ld)
		var mid: String = m["id"]
		cv.add_child(_make_btn("PLAY " + m["t"], func(): game.call("start_world", m["t"].capitalize() + " World", randi(), mid, "standard", true), mid != "hardcore"))
		hb.add_child(card)

	vb.add_child(_make_btn("BACK", func(): _show_only(menu_root)))

func _build_pause() -> void:
	pause_root = Control.new()
	pause_root.set_anchors_preset(Control.PRESET_FULL_RECT)
	pause_root.visible = false
	add_child(pause_root)

	var grad := Gradient.new()
	grad.colors = PackedColorArray([Color(0.04, 0.05, 0.06, 0.90), Color(0.04, 0.05, 0.06, 0.55), Color(0.04, 0.05, 0.06, 0.15)])
	grad.offsets = PackedFloat32Array([0.0, 0.35, 0.72])
	var gtex := GradientTexture2D.new()
	gtex.gradient = grad
	gtex.fill_from = Vector2(0, 0.5)
	gtex.fill_to = Vector2(1, 0.5)
	var bg := TextureRect.new()
	bg.texture = gtex
	bg.set_anchors_preset(Control.PRESET_FULL_RECT)
	bg.mouse_filter = Control.MOUSE_FILTER_IGNORE
	pause_root.add_child(bg)

	var hdr := VBoxContainer.new()
	hdr.position = Vector2(64, 72)
	hdr.add_theme_constant_override("separation", 6)
	pause_root.add_child(hdr)
	var eye := Label.new()
	eye.text = "SESSION SUSPENDED"
	eye.add_theme_color_override("font_color", GOLD)
	eye.add_theme_font_size_override("font_size", 11)
	hdr.add_child(eye)
	var t := Label.new()
	t.text = "PAUSED"
	t.add_theme_font_size_override("font_size", 46)
	t.add_theme_color_override("font_color", Color("#F4F1EA"))
	hdr.add_child(t)
	var rule := ColorRect.new()
	rule.custom_minimum_size = Vector2(58, 2)
	rule.color = GOLD
	hdr.add_child(rule)

	var rail := VBoxContainer.new()
	rail.position = Vector2(64, 210)
	rail.add_theme_constant_override("separation", 6)
	pause_root.add_child(rail)
	rail.add_child(_make_nav_btn("RESUME", func(): game.call("set_game_state", "playing"), true))
	rail.add_child(_make_nav_btn("CHEATS / CONSOLE", func(): game.call("set_game_state", "console")))
	rail.add_child(_make_nav_btn("SAVE & QUIT", func():
		game.world.save_to_disk(game.world_meta["id"], game.world_meta)
		game.call("set_game_state", "menu")
	))
	rail.add_child(_make_nav_btn("EXIT TO MAIN MENU", func(): game.call("set_game_state", "menu"), false, true))

func _build_hud() -> void:
	hud_root = Control.new()
	hud_root.set_anchors_preset(Control.PRESET_FULL_RECT)
	hud_root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(hud_root)

	# Crisp minimal crosshair
	var cross := Label.new()
	cross.text = "+"
	cross.add_theme_font_size_override("font_size", 20)
	cross.add_theme_color_override("font_color", Color(1, 1, 1, 0.9))
	cross.set_anchors_preset(Control.PRESET_CENTER)
	cross.position -= Vector2(6, 13)
	hud_root.add_child(cross)

	# Rich F3 telemetry panel (top-left)
	debug_panel = _make_panel(Vector2(16, 16), Vector2(460, 72), 10)
	debug_panel.visible = false
	debug_label = Label.new()
	debug_label.add_theme_font_size_override("font_size", 12)
	debug_label.add_theme_color_override("font_color", TEXT_MAIN)
	debug_panel.add_child(debug_label)
	hud_root.add_child(debug_panel)

	# Centered Dark-and-Gold Bottom HUD + 9-Slot Icon Hotbar
	var bottom := _make_panel(Vector2.ZERO, Vector2(534, 118), 10)
	bottom.set_anchors_preset(Control.PRESET_CENTER_BOTTOM)
	bottom.grow_horizontal = Control.GROW_DIRECTION_BOTH
	bottom.grow_vertical = Control.GROW_DIRECTION_BEGIN
	bottom.offset_left = -267
	bottom.offset_right = 267
	bottom.offset_top = -132
	bottom.offset_bottom = -14
	hud_root.add_child(bottom)

	var vb := VBoxContainer.new()
	vb.add_theme_constant_override("separation", 6)
	bottom.add_child(vb)

	# Status bar row: Hearts | Oxygen | Hunger
	var status_row := HBoxContainer.new()
	status_row.add_theme_constant_override("separation", 14)
	status_row.alignment = BoxContainer.ALIGNMENT_CENTER
	vb.add_child(status_row)

	var hp_box := HBoxContainer.new()
	hp_box.add_theme_constant_override("separation", 6)
	hearts_label = Label.new()
	hearts_label.text = "♥♥♥♥♥♥♥♥♥♥"
	hearts_label.add_theme_color_override("font_color", Color("#E04646"))
	hearts_label.add_theme_font_size_override("font_size", 17)
	hp_val_label = Label.new()
	hp_val_label.text = "20/20"
	hp_val_label.add_theme_color_override("font_color", TEXT_MUTED)
	hp_val_label.add_theme_font_size_override("font_size", 11)
	hp_box.add_child(hearts_label)
	hp_box.add_child(hp_val_label)
	status_row.add_child(hp_box)

	oxygen_label = Label.new()
	oxygen_label.add_theme_color_override("font_color", Color("#5AC4FF"))
	oxygen_label.add_theme_font_size_override("font_size", 12)
	status_row.add_child(oxygen_label)

	var food_wrap := HBoxContainer.new()
	food_wrap.add_theme_constant_override("separation", 6)
	hunger_bar = ProgressBar.new()
	hunger_bar.max_value = 20.0
	hunger_bar.value = 20.0
	hunger_bar.show_percentage = false
	hunger_bar.custom_minimum_size = Vector2(126, 10)
	var fbg := StyleBoxFlat.new()
	fbg.bg_color = Color("#1A1D24")
	fbg.border_color = BORDER_SOFT
	fbg.set_border_width_all(1)
	var ffill := StyleBoxFlat.new()
	ffill.bg_color = GOLD
	hunger_bar.add_theme_stylebox_override("background", fbg)
	hunger_bar.add_theme_stylebox_override("fill", ffill)
	hunger_val_label = Label.new()
	hunger_val_label.text = "FOOD 20"
	hunger_val_label.add_theme_color_override("font_color", GOLD)
	hunger_val_label.add_theme_font_size_override("font_size", 11)
	food_wrap.add_child(hunger_val_label)
	food_wrap.add_child(hunger_bar)
	status_row.add_child(food_wrap)

	# Proper 9-Slot HBoxContainer of fixed-size 52x52 PanelContainer slots
	var hb := HBoxContainer.new()
	hb.add_theme_constant_override("separation", 5)
	hb.alignment = BoxContainer.ALIGNMENT_CENTER
	vb.add_child(hb)

	for i in range(9):
		var slot := PanelContainer.new()
		slot.custom_minimum_size = Vector2(52, 52)
		slot.add_theme_stylebox_override("panel", _slot_style(i == 0))

		var inner := Control.new()
		inner.set_anchors_preset(Control.PRESET_FULL_RECT)
		slot.add_child(inner)

		var icon := TextureRect.new()
		icon.position = Vector2(8, 8)
		icon.size = Vector2(36, 36)
		icon.expand_mode = TextureRect.EXPAND_FIT_WIDTH_PROPORTIONAL
		icon.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
		icon.texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST
		inner.add_child(icon)

		var key_lbl := Label.new()
		key_lbl.text = str(i + 1)
		key_lbl.position = Vector2(3, 1)
		key_lbl.add_theme_font_size_override("font_size", 9)
		key_lbl.add_theme_color_override("font_color", Color(1, 1, 1, 0.45))
		inner.add_child(key_lbl)

		var cnt_lbl := Label.new()
		cnt_lbl.position = Vector2(26, 33)
		cnt_lbl.size = Vector2(23, 16)
		cnt_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
		cnt_lbl.add_theme_font_size_override("font_size", 10)
		cnt_lbl.add_theme_color_override("font_color", Color.WHITE)
		inner.add_child(cnt_lbl)

		var dur_bar := ColorRect.new()
		dur_bar.position = Vector2(6, 46)
		dur_bar.size = Vector2(40, 3)
		dur_bar.color = Color("#5CD66D")
		dur_bar.visible = false
		inner.add_child(dur_bar)

		hb.add_child(slot)
		hotbar_slots.append({"panel": slot, "icon": icon, "count": cnt_lbl, "dur": dur_bar})

func _build_inventory() -> void:
	inv_root = Control.new()
	inv_root.set_anchors_preset(Control.PRESET_FULL_RECT)
	inv_root.visible = false
	add_child(inv_root)

	# Soft dark backdrop scrim
	var dim := ColorRect.new()
	dim.set_anchors_preset(Control.PRESET_FULL_RECT)
	dim.color = Color(0.03, 0.04, 0.06, 0.62)
	inv_root.add_child(dim)

	# Properly centered two-column Dark-and-Gold container (never clips off-screen!)
	var p := _make_panel(Vector2.ZERO, Vector2(856, 488), 20)
	p.set_anchors_preset(Control.PRESET_CENTER)
	p.grow_horizontal = Control.GROW_DIRECTION_BOTH
	p.grow_vertical = Control.GROW_DIRECTION_BOTH
	p.offset_left = -428
	p.offset_right = 428
	p.offset_top = -244
	p.offset_bottom = 244
	inv_root.add_child(p)

	var main_vb := VBoxContainer.new()
	main_vb.add_theme_constant_override("separation", 14)
	p.add_child(main_vb)

	# Header bar
	var hdr := HBoxContainer.new()
	hdr.add_theme_constant_override("separation", 12)
	main_vb.add_child(hdr)

	var title_box := VBoxContainer.new()
	title_box.add_theme_constant_override("separation", 2)
	var t := Label.new()
	t.text = "INVENTORY & CRAFTING"
	t.add_theme_color_override("font_color", GOLD)
	t.add_theme_font_size_override("font_size", 20)
	title_box.add_child(t)
	var sub := Label.new()
	sub.text = "Click a slot to select & swap  •  Press E or Esc to close"
	sub.add_theme_color_override("font_color", TEXT_MUTED)
	sub.add_theme_font_size_override("font_size", 11)
	title_box.add_child(sub)
	hdr.add_child(title_box)

	var spacer := Control.new()
	spacer.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	hdr.add_child(spacer)

	inv_mode_badge = Label.new()
	inv_mode_badge.text = "SURVIVAL"
	inv_mode_badge.add_theme_color_override("font_color", GOLD)
	inv_mode_badge.add_theme_font_size_override("font_size", 11)
	var badge_p := PanelContainer.new()
	var bsb := StyleBoxFlat.new()
	bsb.bg_color = Color("#242014")
	bsb.border_color = GOLD_DIM
	bsb.set_border_width_all(1)
	bsb.set_corner_radius_all(3)
	bsb.content_margin_left = 10; bsb.content_margin_right = 10; bsb.content_margin_top = 4; bsb.content_margin_bottom = 4
	badge_p.add_theme_stylebox_override("panel", bsb)
	badge_p.add_child(inv_mode_badge)
	hdr.add_child(badge_p)

	var close_btn := _make_btn("×", func(): game.call("set_game_state", "playing"))
	close_btn.custom_minimum_size = Vector2(36, 32)
	hdr.add_child(close_btn)

	# Gold hairline divider
	var div_top := ColorRect.new()
	div_top.custom_minimum_size = Vector2(0, 1)
	div_top.color = Color(GOLD_DIM.r, GOLD_DIM.g, GOLD_DIM.b, 0.55)
	main_vb.add_child(div_top)

	# Two-column body
	var body := HBoxContainer.new()
	body.add_theme_constant_override("separation", 20)
	body.size_flags_vertical = Control.SIZE_EXPAND_FILL
	main_vb.add_child(body)

	# LEFT COLUMN: 27-slot Backpack + 9-slot Hotbar
	var left_vb := VBoxContainer.new()
	left_vb.add_theme_constant_override("separation", 8)
	body.add_child(left_vb)

	var bp_lbl := Label.new()
	bp_lbl.text = "BACKPACK"
	bp_lbl.add_theme_color_override("font_color", TEXT_MUTED)
	bp_lbl.add_theme_font_size_override("font_size", 11)
	left_vb.add_child(bp_lbl)

	var bp_grid := GridContainer.new()
	bp_grid.columns = 9
	bp_grid.add_theme_constant_override("h_separation", 6)
	bp_grid.add_theme_constant_override("v_separation", 6)
	left_vb.add_child(bp_grid)

	inv_slots.clear()
	inv_slots.resize(36)
	var make_inv_slot := func(slot_idx: int, show_key: bool) -> PanelContainer:
		var slot := PanelContainer.new()
		slot.custom_minimum_size = Vector2(48, 48)
		slot.add_theme_stylebox_override("panel", _slot_style(false))
		slot.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND

		var inner := Control.new()
		inner.set_anchors_preset(Control.PRESET_FULL_RECT)
		inner.mouse_filter = Control.MOUSE_FILTER_IGNORE
		slot.add_child(inner)

		var icon := TextureRect.new()
		icon.position = Vector2(7, 7)
		icon.size = Vector2(34, 34)
		icon.expand_mode = TextureRect.EXPAND_FIT_WIDTH_PROPORTIONAL
		icon.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
		icon.texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST
		icon.mouse_filter = Control.MOUSE_FILTER_IGNORE
		inner.add_child(icon)

		if show_key:
			var kl := Label.new()
			kl.text = str(slot_idx + 1)
			kl.position = Vector2(3, 1)
			kl.add_theme_font_size_override("font_size", 9)
			kl.add_theme_color_override("font_color", Color(1, 1, 1, 0.40))
			inner.add_child(kl)

		var cnt := Label.new()
		cnt.position = Vector2(22, 30)
		cnt.size = Vector2(23, 16)
		cnt.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
		cnt.add_theme_font_size_override("font_size", 10)
		cnt.add_theme_color_override("font_color", Color.WHITE)
		inner.add_child(cnt)

		var dur := ColorRect.new()
		dur.position = Vector2(6, 42)
		dur.size = Vector2(36, 3)
		dur.color = Color("#5CD66D")
		dur.visible = false
		inner.add_child(dur)

		slot.gui_input.connect(func(ev: InputEvent):
			if ev is InputEventMouseButton and ev.pressed and ev.button_index == MOUSE_BUTTON_LEFT:
				_on_inv_slot_clicked(slot_idx)
		)
		slot.mouse_entered.connect(func(): _update_inv_inspector(slot_idx))
		inv_slots[slot_idx] = {"panel": slot, "icon": icon, "count": cnt, "dur": dur}
		return slot

	for i in range(9, 36):
		bp_grid.add_child(make_inv_slot.call(i, false))

	var bp_sep := ColorRect.new()
	bp_sep.custom_minimum_size = Vector2(0, 1)
	bp_sep.color = BORDER_SOFT
	left_vb.add_child(bp_sep)

	var hb_lbl := Label.new()
	hb_lbl.text = "HOTBAR  (1–9)"
	hb_lbl.add_theme_color_override("font_color", GOLD_DIM)
	hb_lbl.add_theme_font_size_override("font_size", 11)
	left_vb.add_child(hb_lbl)

	var hb_row := HBoxContainer.new()
	hb_row.add_theme_constant_override("separation", 6)
	left_vb.add_child(hb_row)
	for i in range(9):
		hb_row.add_child(make_inv_slot.call(i, true))

	# Vertical divider
	var v_div := ColorRect.new()
	v_div.custom_minimum_size = Vector2(1, 0)
	v_div.color = BORDER_SOFT
	body.add_child(v_div)

	# RIGHT COLUMN: Inspector card + Icon Crafting list
	var right_vb := VBoxContainer.new()
	right_vb.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	right_vb.add_theme_constant_override("separation", 10)
	body.add_child(right_vb)

	# Inspector card
	var insp := PanelContainer.new()
	var isb := StyleBoxFlat.new()
	isb.bg_color = Color("#1A1E25")
	isb.border_color = BORDER_SOFT
	isb.set_border_width_all(1)
	isb.set_corner_radius_all(4)
	isb.set_content_margin_all(10)
	insp.add_theme_stylebox_override("panel", isb)
	var insp_hb := HBoxContainer.new()
	insp_hb.add_theme_constant_override("separation", 12)
	insp.add_child(insp_hb)

	var ip_bg := PanelContainer.new()
	ip_bg.custom_minimum_size = Vector2(52, 52)
	ip_bg.add_theme_stylebox_override("panel", _slot_style(true))
	inv_inspect_icon = TextureRect.new()
	inv_inspect_icon.expand_mode = TextureRect.EXPAND_FIT_WIDTH_PROPORTIONAL
	inv_inspect_icon.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	inv_inspect_icon.texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST
	ip_bg.add_child(inv_inspect_icon)
	insp_hb.add_child(ip_bg)

	var itxt := VBoxContainer.new()
	itxt.alignment = BoxContainer.ALIGNMENT_CENTER
	itxt.add_theme_constant_override("separation", 2)
	inv_inspect_name = Label.new()
	inv_inspect_name.text = "Select an item"
	inv_inspect_name.add_theme_color_override("font_color", TEXT_MAIN)
	inv_inspect_name.add_theme_font_size_override("font_size", 15)
	itxt.add_child(inv_inspect_name)
	inv_inspect_meta = Label.new()
	inv_inspect_meta.text = "Hover or click any slot"
	inv_inspect_meta.add_theme_color_override("font_color", TEXT_MUTED)
	inv_inspect_meta.add_theme_font_size_override("font_size", 11)
	itxt.add_child(inv_inspect_meta)
	insp_hb.add_child(itxt)
	right_vb.add_child(insp)

	var cr_lbl := Label.new()
	cr_lbl.text = "CRAFTING RECIPES"
	cr_lbl.add_theme_color_override("font_color", GOLD)
	cr_lbl.add_theme_font_size_override("font_size", 11)
	right_vb.add_child(cr_lbl)

	var scroll := ScrollContainer.new()
	scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	right_vb.add_child(scroll)

	var cr_list := VBoxContainer.new()
	cr_list.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	cr_list.add_theme_constant_override("separation", 6)
	scroll.add_child(cr_list)

	for r in BlockRegistry.recipes:
		var card := PanelContainer.new()
		var csb := StyleBoxFlat.new()
		csb.bg_color = BG_SLOT
		csb.border_color = BORDER_SOFT
		csb.set_border_width_all(1)
		csb.set_corner_radius_all(4)
		csb.content_margin_left = 8; csb.content_margin_right = 8; csb.content_margin_top = 6; csb.content_margin_bottom = 6
		card.add_theme_stylebox_override("panel", csb)

		var row := HBoxContainer.new()
		row.add_theme_constant_override("separation", 10)
		card.add_child(row)

		var ric := TextureRect.new()
		ric.texture = _get_item_icon(str(r["result"]))
		ric.custom_minimum_size = Vector2(30, 30)
		ric.expand_mode = TextureRect.EXPAND_FIT_WIDTH_PROPORTIONAL
		ric.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
		ric.texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST
		row.add_child(ric)

		var rvb := VBoxContainer.new()
		rvb.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		rvb.add_theme_constant_override("separation", 1)
		var rn := Label.new()
		rn.text = r["name"]
		rn.add_theme_color_override("font_color", TEXT_MAIN)
		rn.add_theme_font_size_override("font_size", 12)
		rvb.add_child(rn)

		var req_parts: Array[String] = []
		var req_dict: Dictionary = r.get("req", {})
		for k in req_dict.keys():
			req_parts.append("%dx %s" % [int(req_dict[k]), BlockRegistry.get_item_name(str(k))])
		var rd := Label.new()
		rd.text = " + ".join(req_parts)
		rd.add_theme_color_override("font_color", TEXT_MUTED)
		rd.add_theme_font_size_override("font_size", 10)
		rvb.add_child(rd)
		row.add_child(rvb)

		var cbtn := _make_btn("CRAFT", func():
			_craft_recipe(r)
		, true)
		cbtn.custom_minimum_size = Vector2(64, 28)
		cbtn.add_theme_font_size_override("font_size", 11)
		row.add_child(cbtn)
		cr_list.add_child(card)

func _on_inv_slot_clicked(idx: int) -> void:
	if not game or not game.player:
		return
	var pl: VoxelPlayer = game.player
	if inv_selected_slot == -1:
		inv_selected_slot = idx
	elif inv_selected_slot == idx:
		inv_selected_slot = -1
	else:
		var tmp: Dictionary = pl.inventory[inv_selected_slot]
		pl.inventory[inv_selected_slot] = pl.inventory[idx]
		pl.inventory[idx] = tmp
		inv_selected_slot = -1
		pl.update_held_visual()
	_update_inv_inspector(idx)
	_refresh_inventory_grid()

func _craft_recipe(r: Dictionary) -> void:
	if not game or not game.player:
		return
	var pl: VoxelPlayer = game.player
	var target := pl.selected_slot
	for i in range(pl.inventory.size()):
		if str(pl.inventory[i].get("id", "")) == "":
			target = i
			break
	pl.inventory[target] = {"id": str(r["result"]), "count": int(r["count"])}
	pl.update_held_visual()
	_update_inv_inspector(target)
	_refresh_inventory_grid()

func _update_inv_inspector(idx: int) -> void:
	if not game or not game.player or idx < 0 or idx >= 36:
		return
	var s: Dictionary = game.player.inventory[idx]
	var iid: String = str(s.get("id", ""))
	if iid == "":
		inv_inspect_icon.visible = false
		inv_inspect_name.text = "Empty Slot"
		inv_inspect_meta.text = "Slot %d  •  Click another item to move here" % (idx + 1)
		return
	inv_inspect_icon.texture = _get_item_icon(iid)
	inv_inspect_icon.visible = true
	inv_inspect_name.text = BlockRegistry.get_item_name(iid)
	var cat := "Block" if iid.is_valid_int() else ("Tool" if (BlockRegistry.item_defs.has(iid) and BlockRegistry.item_defs[iid].has("tool")) else ("Food" if (BlockRegistry.item_defs.has(iid) and BlockRegistry.item_defs[iid].has("food")) else "Item"))
	inv_inspect_meta.text = "%s  •  Qty: %d  •  Slot %d" % [cat, int(s.get("count", 0)), idx + 1]

func _refresh_inventory_grid() -> void:
	if not game or not game.player or inv_slots.size() < 36:
		return
	var pl: VoxelPlayer = game.player
	if inv_mode_badge:
		inv_mode_badge.text = pl.play_mode.to_upper()
	for i in range(36):
		var slot: Dictionary = inv_slots[i]
		var s: Dictionary = pl.inventory[i]
		var is_sel := (i == inv_selected_slot)
		var is_active_hb := (i == pl.selected_slot and inv_selected_slot == -1)
		slot["panel"].add_theme_stylebox_override("panel", _slot_style(is_sel or is_active_hb))
		var iid: String = str(s.get("id", ""))
		if iid != "":
			slot["icon"].texture = _get_item_icon(iid)
			slot["icon"].visible = true
			var cnt := int(s.get("count", 0))
			slot["count"].text = str(cnt) if cnt > 1 else ""
			var is_tool: bool = BlockRegistry.item_defs.has(iid) and BlockRegistry.item_defs[iid].has("tool")
			slot["dur"].visible = is_tool
			slot["panel"].tooltip_text = BlockRegistry.get_item_name(iid)
		else:
			slot["icon"].visible = false
			slot["count"].text = ""
			slot["dur"].visible = false
			slot["panel"].tooltip_text = ""

func _build_console() -> void:
	console_root = Control.new()
	console_root.set_anchors_preset(Control.PRESET_FULL_RECT)
	console_root.visible = false
	add_child(console_root)

	var p := _make_panel(Vector2(24, 510), Vector2(560, 108), 14)
	console_root.add_child(p)
	var vb := VBoxContainer.new()
	vb.add_theme_constant_override("separation", 8)
	p.add_child(vb)
	console_out = Label.new()
	console_out.text = "Cheat Console (F1 / T / /) — Enter to run • Esc to resume"
	console_out.add_theme_color_override("font_color", GOLD)
	console_out.add_theme_font_size_override("font_size", 12)
	vb.add_child(console_out)
	console_input = LineEdit.new()
	console_input.placeholder_text = "/gamemode creative | /give diamond_axe | /time set day | /fly | /heal"
	console_input.text_submitted.connect(func(txt: String):
		console_out.text = str(game.call("execute_cheat", txt))
		console_input.text = ""
	)
	vb.add_child(console_input)

func _build_death() -> void:
	death_root = Control.new()
	death_root.set_anchors_preset(Control.PRESET_FULL_RECT)
	death_root.visible = false
	add_child(death_root)
	var p := _make_panel(Vector2(460, 240), Vector2(360, 210), 22)
	death_root.add_child(p)
	var vb := VBoxContainer.new()
	vb.add_theme_constant_override("separation", 12)
	p.add_child(vb)
	var t := Label.new()
	t.text = "YOU DIED"
	t.add_theme_color_override("font_color", Color("#E04646"))
	t.add_theme_font_size_override("font_size", 28)
	vb.add_child(t)
	vb.add_child(_make_btn("RESPAWN / SPECTATE", func():
		if game.player.play_mode == "hardcore":
			game.player.spectator = true
			game.player.flying = true
		else:
			game.player.health = 20.0
			game.player.hunger = 20.0
			game.player.oxygen = 10.0
			game.player.global_position = Vector3(0.5, float(game.world.get_surface_y(0, 0) + 2), 0.5)
		game.call("set_game_state", "playing")
	, true))
	vb.add_child(_make_btn("MAIN MENU", func(): game.call("set_game_state", "menu")))

func _show_only(target: Control) -> void:
	for n in [menu_root, modes_root, pause_root, hud_root, inv_root, console_root, death_root]:
		n.visible = (n == target)

func refresh_screens(state: String) -> void:
	menu_root.visible = (state == "menu")
	modes_root.visible = false
	pause_root.visible = (state == "paused")
	hud_root.visible = (state == "playing")
	inv_root.visible = (state == "inventory")
	if state == "inventory":
		inv_selected_slot = -1
		_refresh_inventory_grid()
		if game and game.player:
			_update_inv_inspector(game.player.selected_slot)
	console_root.visible = (state == "console")
	death_root.visible = (state == "dead")
	if state == "console":
		console_input.grab_focus()
	else:
		console_input.release_focus()

func toggle_debug() -> void:
	debug_panel.visible = not debug_panel.visible

func _process(_dt: float) -> void:
	if not game or not game.player:
		return
	var pl: VoxelPlayer = game.player
	var full_h := ceili(pl.health / 2.0)
	hearts_label.text = "♥".repeat(clampi(full_h, 0, 10)) + "♡".repeat(clampi(10 - full_h, 0, 10))
	hp_val_label.text = "%d/%d" % [ceili(pl.health), int(pl.max_health)]
	hunger_bar.value = pl.hunger
	hunger_val_label.text = "FOOD %d" % ceili(pl.hunger)
	oxygen_label.text = ("O₂ " + "●".repeat(ceili(pl.oxygen))) if (pl.head_underwater or pl.oxygen < 9.9) else ""

	for i in range(9):
		var slot: Dictionary = hotbar_slots[i]
		var s: Dictionary = pl.inventory[i]
		var active := (i == pl.selected_slot)
		slot["panel"].add_theme_stylebox_override("panel", _slot_style(active))
		var iid: String = s.get("id", "")
		if iid != "":
			slot["icon"].texture = _get_item_icon(iid)
			slot["icon"].visible = true
			var cnt := int(s.get("count", 0))
			slot["count"].text = str(cnt) if cnt > 1 else ""
			var is_tool: bool = BlockRegistry.item_defs.has(iid) and BlockRegistry.item_defs[iid].has("tool")
			slot["dur"].visible = is_tool
			slot["panel"].tooltip_text = BlockRegistry.get_item_name(iid)
		else:
			slot["icon"].visible = false
			slot["count"].text = ""
			slot["dur"].visible = false
			slot["panel"].tooltip_text = ""

	if debug_panel.visible:
		var pos := pl.global_position
		var st: Dictionary = game.call("get_debug_stats")
		debug_label.text = (
			"VOXELCRAFT (Godot 4.8)  |  FPS: %d  |  Mode: %s\n" % [Engine.get_frames_per_second(), pl.play_mode.to_upper()]
			+ "XYZ: %.1f, %.1f, %.1f  |  Chunk: (%d, %d)\n" % [pos.x, pos.y, pos.z, st["chunk_x"], st["chunk_z"]]
			+ "Loaded: %d  |  Queue: %d  |  RD: %d  |  Errors: %d" % [st["loaded"], st["queue"], st["render_dist"], st["errors"]]
		)
