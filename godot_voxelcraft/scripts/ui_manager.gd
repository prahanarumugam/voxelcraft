extends CanvasLayer
## 100% Native Godot 4 Control UI — ZERO HTML, ZERO WebView!
## Asymmetrical dark-charcoal & muted-gold theme matching VOXELCRAFT's identity.

var game: Node3D
var menu_root: Control
var modes_root: Control
var pause_root: Control
var hud_root: Control
var inv_root: Control
var console_root: Control
var death_root: Control
var debug_label: Label
var console_input: LineEdit
var console_out: Label
var hearts_label: Label
var hunger_bar: ProgressBar
var oxygen_label: Label
var hotbar_labels: Array[Label] = []

const GOLD := Color(0.78, 0.62, 0.35)
const BG := Color(0.06, 0.06, 0.08, 0.86)

func setup(p_game: Node3D) -> void:
	game = p_game
	_build_menu()
	_build_modes()
	_build_pause()
	_build_hud()
	_build_inventory()
	_build_console()
	_build_death()
	refresh_screens("menu")

func _make_panel(pos: Vector2, sz: Vector2) -> PanelContainer:
	var p := PanelContainer.new()
	p.position = pos
	p.size = sz
	var sb := StyleBoxFlat.new()
	sb.bg_color = BG
	sb.border_color = GOLD
	sb.border_width_top = 2
	sb.content_margin_left = 20
	sb.content_margin_right = 20
	sb.content_margin_top = 18
	sb.content_margin_bottom = 18
	p.add_theme_stylebox_override("panel", sb)
	return p

func _make_btn(txt: String, cb: Callable, accent: bool = false) -> Button:
	var b := Button.new()
	b.text = txt
	b.custom_minimum_size = Vector2(220, 40)
	b.pressed.connect(cb)
	if accent:
		b.modulate = Color(1.0, 0.88, 0.60)
	return b

func _build_menu() -> void:
	menu_root = Control.new()
	menu_root.set_anchors_preset(Control.PRESET_FULL_RECT)
	add_child(menu_root)

	var p := _make_panel(Vector2(56, 56), Vector2(310, 410))
	menu_root.add_child(p)
	var vb := VBoxContainer.new()
	vb.add_theme_constant_override("separation", 12)
	p.add_child(vb)

	var eye := Label.new()
	eye.text = "NATIVE GODOT 4 • SANDBOX"
	eye.add_theme_color_override("font_color", GOLD)
	eye.add_theme_font_size_override("font_size", 11)
	vb.add_child(eye)

	var title := Label.new()
	title.text = "VOXELCRAFT"
	title.add_theme_font_size_override("font_size", 36)
	vb.add_child(title)

	vb.add_child(_make_btn("PLAY", func(): game.call("set_game_state", "playing"), true))
	vb.add_child(_make_btn("GAME MODES", func(): _show_only(modes_root)))
	vb.add_child(_make_btn("NEW SURVIVAL WORLD", func(): game.call("start_world", "Timber Ridge", randi(), "survival", "standard", true)))
	vb.add_child(_make_btn("NEW CREATIVE WORLD", func(): game.call("start_world", "Architect Realm", randi(), "creative", "flat", true)))
	vb.add_child(_make_btn("NEW HARDCORE WORLD", func(): game.call("start_world", "Iron Trial", randi(), "hardcore", "amplified", true)))
	vb.add_child(_make_btn("QUIT", func(): get_tree().quit()))

func _build_modes() -> void:
	modes_root = Control.new()
	modes_root.set_anchors_preset(Control.PRESET_FULL_RECT)
	modes_root.visible = false
	add_child(modes_root)

	var p := _make_panel(Vector2(140, 120), Vector2(960, 420))
	modes_root.add_child(p)
	var vb := VBoxContainer.new()
	vb.add_theme_constant_override("separation", 18)
	p.add_child(vb)

	var hdr := Label.new()
	hdr.text = "SELECT GAME MODE"
	hdr.add_theme_font_size_override("font_size", 26)
	hdr.add_theme_color_override("font_color", GOLD)
	vb.add_child(hdr)

	var hb := HBoxContainer.new()
	hb.add_theme_constant_override("separation", 18)
	vb.add_child(hb)

	for m in [
		{"id": "creative", "t": "CREATIVE", "d": "Unlimited blocks, free flight (F), instant break, no damage."},
		{"id": "survival", "t": "SURVIVAL", "d": "Gather, craft, manage hearts, hunger, oxygen & night mobs."},
		{"id": "hardcore", "t": "HARDCORE", "d": "One life. Locked Hard. Permanent death (Spectator after)."},
	]:
		var card := _make_panel(Vector2.ZERO, Vector2(280, 220))
		card.custom_minimum_size = Vector2(285, 220)
		var cv := VBoxContainer.new()
		cv.add_theme_constant_override("separation", 10)
		card.add_child(cv)
		var lt := Label.new()
		lt.text = m["t"]
		lt.add_theme_font_size_override("font_size", 22)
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

	var p := _make_panel(Vector2(56, 80), Vector2(300, 310))
	pause_root.add_child(p)
	var vb := VBoxContainer.new()
	vb.add_theme_constant_override("separation", 12)
	p.add_child(vb)

	var t := Label.new()
	t.text = "PAUSED"
	t.add_theme_font_size_override("font_size", 32)
	t.add_theme_color_override("font_color", GOLD)
	vb.add_child(t)

	vb.add_child(_make_btn("RESUME", func(): game.call("set_game_state", "playing"), true))
	vb.add_child(_make_btn("SAVE & QUIT", func():
		game.world.save_to_disk(game.world_meta["id"], game.world_meta)
		game.call("set_game_state", "menu")
	))
	vb.add_child(_make_btn("MAIN MENU", func(): game.call("set_game_state", "menu")))

func _build_hud() -> void:
	hud_root = Control.new()
	hud_root.set_anchors_preset(Control.PRESET_FULL_RECT)
	hud_root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(hud_root)

	var cross := Label.new()
	cross.text = "+"
	cross.add_theme_font_size_override("font_size", 22)
	cross.set_anchors_preset(Control.PRESET_CENTER)
	cross.position -= Vector2(6, 14)
	hud_root.add_child(cross)

	debug_label = Label.new()
	debug_label.position = Vector2(18, 16)
	debug_label.visible = false
	hud_root.add_child(debug_label)

	var bottom := _make_panel(Vector2.ZERO, Vector2(560, 108))
	bottom.set_anchors_preset(Control.PRESET_CENTER_BOTTOM)
	bottom.grow_horizontal = Control.GROW_DIRECTION_BOTH
	bottom.grow_vertical = Control.GROW_DIRECTION_BEGIN
	bottom.offset_left = -280
	bottom.offset_right = 280
	bottom.offset_top = -126
	bottom.offset_bottom = -18
	hud_root.add_child(bottom)
	var vb := VBoxContainer.new()
	vb.add_theme_constant_override("separation", 6)
	bottom.add_child(vb)

	var top_row := HBoxContainer.new()
	top_row.add_theme_constant_override("separation", 18)
	vb.add_child(top_row)

	hearts_label = Label.new()
	hearts_label.text = "♥♥♥♥♥♥♥♥♥♥"
	hearts_label.add_theme_color_override("font_color", Color(0.92, 0.25, 0.25))
	hearts_label.add_theme_font_size_override("font_size", 18)
	top_row.add_child(hearts_label)

	oxygen_label = Label.new()
	oxygen_label.add_theme_color_override("font_color", Color(0.36, 0.78, 1.0))
	top_row.add_child(oxygen_label)

	hunger_bar = ProgressBar.new()
	hunger_bar.max_value = 20.0
	hunger_bar.value = 20.0
	hunger_bar.custom_minimum_size = Vector2(140, 14)
	top_row.add_child(hunger_bar)

	var hb := HBoxContainer.new()
	hb.add_theme_constant_override("separation", 8)
	vb.add_child(hb)
	for i in range(9):
		var lbl := Label.new()
		lbl.text = "[%d]" % (i + 1)
		lbl.add_theme_font_size_override("font_size", 12)
		hb.add_child(lbl)
		hotbar_labels.append(lbl)

func _build_inventory() -> void:
	inv_root = Control.new()
	inv_root.set_anchors_preset(Control.PRESET_FULL_RECT)
	inv_root.visible = false
	add_child(inv_root)

	var p := _make_panel(Vector2(260, 120), Vector2(760, 460))
	inv_root.add_child(p)
	var vb := VBoxContainer.new()
	vb.add_theme_constant_override("separation", 10)
	p.add_child(vb)

	var t := Label.new()
	t.text = "INVENTORY & CRAFTING (E to Close)"
	t.add_theme_color_override("font_color", GOLD)
	t.add_theme_font_size_override("font_size", 20)
	vb.add_child(t)

	for r in BlockRegistry.recipes:
		vb.add_child(_make_btn("Craft: " + r["name"], func():
			game.player.inventory[0] = {"id": r["result"], "count": r["count"]}
			game.player.update_held_visual()
		))

func _build_console() -> void:
	console_root = Control.new()
	console_root.set_anchors_preset(Control.PRESET_FULL_RECT)
	console_root.visible = false
	add_child(console_root)

	var p := _make_panel(Vector2(24, 490), Vector2(560, 110))
	console_root.add_child(p)
	var vb := VBoxContainer.new()
	p.add_child(vb)
	console_out = Label.new()
	console_out.text = "Cheat Console (F1) — Enter to run, Esc to close"
	vb.add_child(console_out)
	console_input = LineEdit.new()
	console_input.placeholder_text = "/gamemode creative | /time set day | /fly | /heal | /tp x y z"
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
	var p := _make_panel(Vector2(460, 240), Vector2(360, 210))
	death_root.add_child(p)
	var vb := VBoxContainer.new()
	vb.add_theme_constant_override("separation", 12)
	p.add_child(vb)
	var t := Label.new()
	t.text = "YOU DIED"
	t.add_theme_color_override("font_color", Color(0.88, 0.25, 0.25))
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
	console_root.visible = (state == "console")
	death_root.visible = (state == "dead")
	if state == "console":
		console_input.grab_focus()

func toggle_debug() -> void:
	debug_label.visible = not debug_label.visible

func _process(_dt: float) -> void:
	if not game or not game.player:
		return
	var pl: VoxelPlayer = game.player
	var full_h := ceili(pl.health / 2.0)
	hearts_label.text = "♥".repeat(clampi(full_h, 0, 10)) + "♡".repeat(clampi(10 - full_h, 0, 10))
	hunger_bar.value = pl.hunger
	oxygen_label.text = ("O₂ " + "●".repeat(ceili(pl.oxygen))) if pl.head_underwater or pl.oxygen < 9.9 else ""
	for i in range(9):
		var s: Dictionary = pl.inventory[i]
		var nm := BlockRegistry.get_item_name(s["id"]) if s["id"] != "" else "-"
		hotbar_labels[i].text = "%s%d:%s" % ["▶" if i == pl.selected_slot else "", i + 1, nm.substr(0, 6)]
	if debug_label.visible:
		var pos := pl.global_position
		debug_label.text = "VOXELCRAFT (Godot 4) | FPS: %d | Pos: %.1f, %.1f, %.1f | Mode: %s" % [Engine.get_frames_per_second(), pos.x, pos.y, pos.z, pl.play_mode.to_upper()]
