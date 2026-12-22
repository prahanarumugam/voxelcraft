# VOXELCRAFT — Native Godot Engine 4 Project

This folder (`godot_voxelcraft/`) is the **100% native Godot Engine 4 PC game** port of VOXELCRAFT — **zero HTML, zero CSS, zero JavaScript, zero browser/WebView**.

> The original web version remains untouched in the repository root as a backup.

## What's Inside
- **`project.godot`** — Godot 4.3 Forward+ project with full Input Map (`WASD`, `Space`, `Shift`, `C`, `F`, `V`, `E`, `F1`, `F3`, `F11`, `Esc`).
- **`scenes/main.tscn`** — Root 3D scene.
- **`scripts/`** (100% native GDScript):
  - `block_registry.gd` — Autoload singleton with blocks, items, tools & crafting recipes.
  - `world_data.gd` — Procedural `FastNoiseLite` terrain (biomes, caves, ores, mega-trees, underwater kelp/coral), scheduled real **water flow physics**, and JSON save/load (`user://worlds/`).
  - `chunk_mesh.gd` — Hidden-face culling `SurfaceTool` mesher (properly culls water faces around submerged kelp/coral).
  - `player.gd` — Native `CharacterBody3D` 1st & 3rd-person (`V`) controller with ranger avatar, Blender `.glb` held tools/items, Creative flight (`F` / 2×`Space`), real underwater oxygen & drowning, raycast block breaking & placement.
  - `mob.gd` — Native `CharacterBody3D` passive & hostile creature AI (`cow.glb`, `zombie.glb`).
  - `main.gd` — ProceduralSky, Volumetric Fog, Glow/Bloom, ACES tonemap, SSAO, SSIL, dynamic sun shadows, Blender prop spawning, cheat commands.
  - `ui_manager.gd` — 100% native Godot `Control` UI (Main Menu, Game Modes, Pause, Hearts HUD, Oxygen bubbles, Hunger bar, Hotbar, Inventory/Crafting, `F1` Cheat Console, `F3` Debug, Death/Respawn/Spectator).
- **`shaders/water.gdshader`** — Native Godot spatial shader with animated ripples, Fresnel sky/cloud reflections & specular sun glints.
- **`assets/models/`** — **18 real Blender 5.1.2-exported `.glb` 3D assets**:
  - Environment: `ancient_lantern.glb`, `campfire.glb`, `voxel_pine.glb`, `boulder_cluster.glb`
  - Tools: `diamond_axe.glb`, `diamond_pickaxe.glb`, `diamond_sword.glb`
  - Items: `apple.glb`, `coal.glb`, `diamond.glb`, `ingot.glb`, `steak.glb`, `stick.glb`, `torch.glb`, `wool.glb`, `totem.glb`
  - Mobs: `cow.glb`, `zombie.glb`

## How to Open & Export `.exe`
1. Install **Godot Engine 4.3+** from https://godotengine.org/download/
2. Open Godot → **Import** → select `godot_voxelcraft/project.godot`
3. Press **`F5`** to run as a native standalone 3D PC game!
4. To export **`VOXELCRAFT.exe`**:
   - **Project → Export → Add… → Windows Desktop**
   - Click **Download Export Templates** (first time only)
   - Click **Export Project…** → save `VOXELCRAFT.exe`!
