# VOXELCRAFT

A 3D voxel sandbox survival game featuring a **native Godot Engine 4.8 PC port** (`godot_voxelcraft/`), custom 3D assets sculpted in **Blender 5.1.2**, and the preserved **Three.js + TypeScript** web edition in the repository root.

---

## Editions in This Repository

| Edition | Location | Engine / Stack |
| :--- | :--- | :--- |
| **Native PC Game (Primary)** | [`godot_voxelcraft/`](godot_voxelcraft/) | Godot Engine 4.8 (Forward+), GDScript, GLSL shader, Blender `.glb` |
| **Web Edition (Backup)** | [`src/`](src/) | Three.js, TypeScript, WebGL2 PBR shaders, Vite, Web Audio API, IndexedDB |

---

## Native Godot 4.8 Features (`godot_voxelcraft/`)

### Graphics, Lighting & World Pipeline
- **Procedural Pixel-Art Texture Atlas (`texture_atlas.gd`)**: Crisp `16×16` per-tile RGBA textures (`128×64`, 28 named tiles covering grass, dirt, stone, cobblestone, sand, logs, planks, oak/spruce leaves, glass, coal/iron/gold/diamond ores, snow, bricks, bedrock, crafting table, sandstone, ice, kelp, coral, and torches) mapped across terrain chunks, held miniature 3D blocks, and hotbar icons.
- **Multithreaded Chunk Streaming**: Background terrain and mesh generation via `WorkerThreadPool` (synchronized with mutexes and clean task teardown) with a per-frame upload cap sorted by player distance.
- **Optimized Voxel Mesher (`chunk_mesh.gd`)**: Hidden-face culling, per-vertex ambient occlusion with diagonal quad flipping, watertight `CW` triangle winding, and separate opaque, cutout (leaves/flora), and transparent (water) surfaces.
- **Balanced ACES Lighting**: Tuned `WorldEnvironment` (ACES tonemapping, balanced exposure, sky-sourced ambient light, lightweight SSAO, capped atmospheric fog, glare-free glow disabled) and soft `DirectionalLight3D` shadows with tuned bias to avoid stippling.
- **Fresnel Water Shader (`shaders/water.gdshader`)**: Animated surface ripples, Fresnel sky/cloud reflections, transparency, and specular sun glints.
- **Real Voxel Water Flow Physics (`world_data.gd`)**: Scheduled fluid simulation that flows downward and spreads horizontally into mined spaces, caves, and across chunk boundaries.
- **Procedural Biomes & Caves**: `FastNoiseLite`-driven plains, forests with mega-trees, mountains, snow peaks, deserts, oceans, 3D caves, ore veins, and underwater kelp/coral seabeds.
- **18 Custom Blender 5.1.2 `.glb` Assets**:
  - **Environment**: `ancient_lantern.glb`, `boulder_cluster.glb`, `campfire.glb`, `voxel_pine.glb`
  - **Tools**: `diamond_axe.glb`, `diamond_pickaxe.glb`, `diamond_sword.glb`
  - **Items**: `apple.glb`, `coal.glb`, `diamond.glb`, `ingot.glb`, `steak.glb`, `stick.glb`, `torch.glb`, `totem.glb`, `wool.glb`
  - **Mobs**: `cow.glb`, `zombie.glb`

### Gameplay, Modes & UI
- **Three Game Modes**:
  - **Creative**: Unlimited blocks, free flight (`F` or `2× Space`), instant breaking, no hunger or damage.
  - **Survival**: Heart health bar (`20/20`), hunger, real underwater oxygen & drowning, crafting, tool durability, passive/hostile creatures (`cow.glb`, `zombie.glb`), and respawning.
  - **Hardcore**: One life, locked Hard difficulty, stronger hostile mobs, permanent death, and **Spectator Mode** after death.
- **1st & 3rd Person Perspectives**: Toggle anytime with `V` featuring an animated 3D ranger avatar and held Blender `.glb` tools/items or UV-mapped miniature blocks.
- **Dark-and-Gold Native Godot UI (`ui_manager.gd`)**: Shared charcoal (`#14161A` / `#1E2229`) and muted-gold (`#D4AF37` / `#B8922A`) `Theme`, asymmetrical left-rail Main Menu & Pause screens, Game Modes selector, styled 9-slot icon hotbar (real block atlas tiles, stack counts, durability bars, gold active highlight), Inventory & Crafting, hearts/oxygen/hunger HUD, and Death/Respawn/Spectator overlay.
- **Persistence**: Save and load world state in `user://worlds/` as JSON.
- **Live Debug Telemetry (`F3`)**: Displays FPS, game mode, coordinates, current chunk, loaded chunk count, queue depth, render distance, and chunk errors.

---

## Controls

| Key | Action |
| :--- | :--- |
| `W` `A` `S` `D` | Move |
| `Shift` | Sprint |
| `Space` | Jump / Swim up / Ascend (Flight) |
| `C` | Descend (Flight) |
| `F` or `2× Space` | Toggle Flight (Creative) |
| `V` | Toggle Perspective (1st / 3rd Person) |
| `Left Click` | Break block / Attack |
| `Right Click` | Place block / Eat food |
| `1`–`9` / Scroll | Select hotbar slot |
| `E` | Open Inventory & Crafting |
| `F1` / `T` / `/` | Open Cheat Command Console |
| `F3` | Toggle Debug Info Overlay |
| `F11` | Toggle Fullscreen |
| `Esc` | Pause Menu / Close Console |

---

## Cheat Commands (`F1`, `T`, or `/`)

*(While the console is focused, gameplay shortcuts like `WASD`, `1`–`9`, and `E` are blocked.)*

- `/gamemode creative | survival | hardcore` *(or `/gm c`, `/gm s`)*
- `/time set day | noon | sunset | night`
- `/give <item> [count]` *(e.g., `/give diamond_axe`, `/give diamond 64`, `/give torch 32`, `/give steak 16`)*
- `/fly` — Toggle flight in any mode
- `/heal` — Restore full health, hunger & oxygen
- `/tp <x> <y> <z>` — Teleport to coordinates
- `/clear` — Clear inventory
- `/help` — Show available commands

---

## Getting Started

### Native Godot 4.8 PC Game (`godot_voxelcraft/`)
1. Download/install **Godot Engine 4.8** (https://godotengine.org/download/).
2. Open Godot → **Import** → select [`godot_voxelcraft/project.godot`](godot_voxelcraft/project.godot).
3. Press **`F5`** to run as a standalone native 3D PC game (no browser or local server required).
4. **Export `VOXELCRAFT.exe`**:
   - **Project → Export → Add… → Windows Desktop**
   - Click **Download Export Templates** (first time only)
   - Click **Export Project…** → save `VOXELCRAFT.exe`

### Web Backup (`src/`)
```bash
# Install dependencies
npm install

# Run development server (http://localhost:5173)
npm run dev

# Typecheck & build for production
npm run build
```

---

## Project Structure

```text
godot_voxelcraft/            Native Godot Engine 4.8 PC project (primary)
  project.godot              Forward+ project config, autoloads & Input Map
  README_GODOT.md            Quick-start guide for Godot & .exe export
  scenes/
    main.tscn                Root 3D scene
  scripts/
    block_registry.gd        Autoload singleton (blocks, items, tools, recipes)
    texture_atlas.gd         Procedural 16x16 pixel-art RGBA atlas (28 tiles)
    chunk_mesh.gd            Threaded CW watertight AO mesher (opaque/cutout/water)
    world_data.gd            FastNoiseLite biomes, caves, water flow, JSON saves
    player.gd                CharacterBody3D, 1st/3rd person, flight, drowning, tools
    mob.gd                   Passive & hostile AI (cow.glb, zombie.glb)
    main.gd                  Lighting, WorkerThreadPool chunk streaming, console, props
    ui_manager.gd            Dark-and-Gold Theme, menus, hotbar, HUD, inventory, F1/F3
  shaders/
    water.gdshader           Fresnel sky/cloud reflection & ripple water shader
  assets/models/             18 Blender 5.1.2-exported .glb assets (env, tools, items, mobs)

public/models/               Blender .glb assets for the web edition
src/                         Preserved Three.js + TypeScript web edition (backup)
  game/                      Engine, PBR textures, mesher, sky, water, audio, storage
  ui/                        HUD, menus, inventory & CSS theme
```

---

## Tech Stack

- **Godot Engine 4.8** (Forward+, GDScript, Spatial Shaders, `WorkerThreadPool`)
- **Blender 5.1.2** (glTF/GLB 3D modeling & asset pipeline, MCP-integrated)
- **Three.js** + **TypeScript** + **Vite** + **Web Audio API** + **IndexedDB** *(web backup)*
