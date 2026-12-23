# VOXELCRAFT — Native Godot Engine 4.8 Project

This folder (`godot_voxelcraft/`) is the **100% native Godot Engine 4.8 PC game** port of VOXELCRAFT — **zero HTML, zero CSS, zero JavaScript, zero browser/WebView**.

> The original Three.js/TypeScript web version remains untouched in the repository root as a backup.

## What's Inside
- **`project.godot`** — Godot 4.8 Forward+ project with MSAA 3D, autoload `BlockRegistry`, and full Input Map (`WASD`, `Space`, `Shift`, `C`, `F`, `V`, `E`, `F1`, `F3`, `F11`, `Esc`).
- **`scenes/main.tscn`** — Root 3D scene (`res://scripts/main.gd`).
- **`scripts/`** (100% native GDScript):
  - `block_registry.gd` — Autoload singleton with blocks, items, tools & crafting recipes.
  - `texture_atlas.gd` — Procedural `16×16` per-tile pixel-art RGBA atlas (`128×64`, 28 named tiles) used for chunk terrain, UV-mapped miniature held blocks, and hotbar icons.
  - `world_data.gd` — Procedural `FastNoiseLite` terrain (biomes, caves, ores, mega-trees, underwater kelp/coral), scheduled real **water flow physics**, and JSON save/load (`user://worlds/`).
  - `chunk_mesh.gd` — Thread-safe hidden-face culling mesher with per-vertex AO, diagonal quad flip, `CW` triangle winding, and separate opaque/cutout/water surfaces.
  - `player.gd` — Native `CharacterBody3D` 1st & 3rd-person (`V`) controller with ranger avatar, Blender `.glb` held tools/items, UV-mapped held blocks, Creative flight (`F` / `2× Space`), real underwater oxygen & drowning, raycast block breaking & placement.
  - `mob.gd` — Native `CharacterBody3D` passive & hostile creature AI (`cow.glb`, `zombie.glb`).
  - `main.gd` — Balanced ACES `WorldEnvironment`, tuned `DirectionalLight3D` shadows, `WorkerThreadPool` chunk streaming (per-frame upload cap & clean task teardown), Blender prop spawning, and `F1`/`T`/`/` cheat commands.
  - `ui_manager.gd` — Native Godot `Control` UI with Dark-and-Gold `Theme`, asymmetrical Main Menu & Pause screens, Game Modes selector, 9-slot icon hotbar, Hearts HUD, Oxygen bubbles, Hunger bar, Inventory/Crafting, `F1`/`T`/`/` Cheat Console (blocking gameplay shortcuts while focused), `F3` Debug telemetry, and Death/Respawn/Spectator overlay.
- **`shaders/water.gdshader`** — Native Godot spatial shader with animated ripples, Fresnel sky/cloud reflections & specular sun glints.
- **`assets/models/`** — **18 real Blender 5.1.2-exported `.glb` 3D assets**:
  - Environment: `ancient_lantern.glb`, `boulder_cluster.glb`, `campfire.glb`, `voxel_pine.glb`
  - Tools: `diamond_axe.glb`, `diamond_pickaxe.glb`, `diamond_sword.glb`
  - Items: `apple.glb`, `coal.glb`, `diamond.glb`, `ingot.glb`, `steak.glb`, `stick.glb`, `torch.glb`, `totem.glb`, `wool.glb`
  - Mobs: `cow.glb`, `zombie.glb`

## How to Open & Export `.exe`
1. Install **Godot Engine 4.8** from https://godotengine.org/download/
2. Open Godot → **Import** → select `godot_voxelcraft/project.godot`
3. Press **`F5`** to run as a native standalone 3D PC game!
4. To export **`VOXELCRAFT.exe`**:
   - **Project → Export → Add… → Windows Desktop**
   - Click **Download Export Templates** (first time only)
   - Click **Export Project…** → save `VOXELCRAFT.exe`!
