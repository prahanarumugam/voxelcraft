# VOXELCRAFT

A 3D voxel sandbox survival game built with **Three.js**, **TypeScript**, **WebGL2 PBR shaders**, **Web Audio API**, **IndexedDB**, and custom 3D assets sculpted in **Blender 5.1.2**.

---

## Features

### Graphics & Rendering
- **PBR Materials & Normal Maps**: `MeshStandardMaterial` with procedurally generated albedo, Sobel tangent-space **normal maps**, and **roughness maps** so stone, bark, planks, ores, ice, and glass respond authentically to sunlight.
- **Post-Processing Pipeline**: `EffectComposer` + `UnrealBloomPass` + custom **volumetric sun god rays**, film split-toning color grading, and underwater caustic/wave refraction distortion.
- **Dynamic Sky & Clouds**: Custom GLSL sky dome with soft multi-octave FBM volumetric clouds, Rayleigh/Mie scattering, sun & moon discs, twinkling stars, and dynamic sunrise/sunset transitions.
- **Mirror Fresnel Water**: Fragment-level procedural ripple normals reflecting the sky, clouds, and canopy silhouettes with Schlick Fresnel depth transparency and dual sun glints.
- **PMREM Sky IBL**: Real-time procedural environment map for metallic/glass/ore reflections.
- **Wind Sway & Particles**: GPU vertex wind sway on leaves, grass, kelp, and flowers; falling leaves, sunlit dust motes, torch/campfire embers, water bubbles, splashes, and block-break debris.
- **Custom Blender 5.1.2 `.glb` Assets**: Towering pine trees, glowing camp lanterns, mossy boulder clusters, stone-ring campfire, plus 3D held item models (`apple`, `steak`, `torch`, `diamond`, `ingot`, `coal`, `stick`, `wool`).

### Game Modes
- **Creative**: Unlimited blocks, full 36-item palette, free flight (`F` or double-tap `Space`), instant block breaking, no hunger or damage.
- **Survival**: Health hearts (full/half/empty + low-health pulse), hunger, real underwater oxygen & drowning, fall damage, crafting, tool durability, hostile night mobs, and respawning.
- **Hardcore**: One life only, difficulty locked to **Hard**, stronger mobs & faster hunger drain, permanent death confirmation, and **Spectator Mode** unlocked after death.

### World & Gameplay
- **Procedural World Generation**: Plains, forests with mega-redwoods, ridged mountains, snow peaks, deserts, oceans, rivers, 3D caves, ore veins (`coal`, `iron`, `gold`, `diamond`), underwater kelp & coral seabeds, and village houses.
- **Real Voxel Water Flow Physics**: Scheduled fluid simulation that flows downward and spreads horizontally into mined spaces, caves, and across chunk boundaries.
- **3D Voxel Tools**: Distinct multi-part 3D models & unique swing animations for **Axes** (`Wood`, `Stone`, `Iron`, `Gold`, `Diamond`), **Pickaxes**, and **Swords**.
- **1st & 3rd Person Perspectives**: Switch anytime with **`V`** or **`F5`** between First Person, Third Person (Back, wall-safe), and Third Person (Front) with an articulated animated 3D explorer avatar.
- **Inventory & Crafting**: 36-slot drag-and-drop inventory with hover item inspector and 20+ working crafting recipes.
- **World Persistence**: Save and load named worlds (with preview thumbnails, seed, mode, player stats, inventory, and block edits) in browser **IndexedDB**.
- **Procedural Web Audio**: Surface-specific footsteps, breaking/placement SFX, wind ambience, daytime birdsong, water splashes, pickup pops, eating, crafting, and combat sounds.

---

## Controls

| Key | Action |
| :--- | :--- |
| `W` `A` `S` `D` | Move |
| `Shift` | Sprint |
| `Space` | Jump / Swim up / Ascend (Flight) |
| `C` / `Ctrl` | Descend (Flight) |
| `F` or `2× Space` | Toggle Flight (Creative) |
| `V` / `F5` | Cycle Perspective (1st / 3rd Back / 3rd Front) |
| `Left Click` | Break block / Attack |
| `Right Click` | Place block / Eat food |
| `1`–`9` / Scroll | Select hotbar slot |
| `E` | Open Inventory & Crafting |
| `/` or `T` | Open Cheat Command Console |
| `Esc` | Pause Menu |

---

## Cheat Commands (`/` or `T`)

- `/gamemode creative | survival | hardcore` *(or `/gm c`, `/gm s`)*
- `/time set day | noon | sunset | night`
- `/give <item> [count]` *(e.g., `/give diamond_axe`, `/give diamond 64`, `/give torch 32`, `/give steak 16`)*
- `/fly` — Toggle flight in any mode
- `/heal` — Restore full health, hunger & oxygen
- `/tp <x> <y> <z>` — Teleport to coordinates
- `/clear` — Clear inventory
- `/kill` — Eliminate player
- `/help` — Show available commands

---

## Getting Started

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
public/models/         Blender-exported .glb environment & held item assets
src/
  game/
    audio.ts           Procedural Web Audio synthesizer
    blenderAssets.ts   GLTFLoader prop manager (lanterns, pines, boulders, campfire)
    blocks.ts          Block & item registry
    cinematicPass.ts   God-rays, color grading, vignette & underwater shader pass
    crafting.ts        Crafting recipes & helpers
    engine.ts          Main Three.js loop, PBR pipeline, commands, chunk streaming
    entities.ts        Passive & hostile 3D creatures + dropped items
    inventory.ts       36-slot inventory & starter/creative kits
    mesher.ts          Hidden-face culling & per-vertex ambient occlusion mesher
    noise.ts           Seeded 2D/3D gradient, FBM & ridged noise
    particles.ts       Debris, embers, leaves, dust, bubbles & splash particles
    player.ts          1st/3rd person controller, avatar, physics, drowning, 3D tools
    sky.ts             Day/night sky dome & volumetric FBM clouds
    storage.ts         IndexedDB world save/load & settings persistence
    textures.ts        Procedural pixel atlas, bump, Sobel normal & roughness maps
    toolModels.ts      Multi-part 3D voxel axe, pickaxe & sword builder
    types.ts           Shared TypeScript types & constants
    water.ts           Mirror Fresnel GLSL water shader
    waterPhysics.ts    Scheduled voxel fluid flow engine
    world.ts           Procedural terrain, biomes, caves, villages & seabed flora
  ui/
    app.ts             UI controller (menus, modes, HUD, inventory, settings, console)
    styles.css         Handcrafted asymmetrical dark-charcoal & muted-gold theme
```

---

## Tech Stack

- **Three.js** + WebGL2 + GLSL
- **TypeScript** + **Vite**
- **Blender 5.1.2** (glTF/GLB assets)
- **Web Audio API**
- **IndexedDB** + `localStorage`
