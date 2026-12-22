import { getBlockDef } from './blocks';
import { coordHash, NoiseEngine } from './noise';
import {
  BiomeId,
  BlockId,
  CHUNK_SIZE,
  WATER_LEVEL,
  WORLD_HEIGHT,
  WorldGenPreset,
} from './types';

export function chunkKey(cx: number, cz: number): string {
  return `${cx},${cz}`;
}

export function blockKey(x: number, y: number, z: number): string {
  return `${x},${y},${z}`;
}

export class Chunk {
  public readonly cx: number;
  public readonly cz: number;
  public readonly blocks: Uint8Array;
  public dirty = true;
  public generated = false;

  constructor(cx: number, cz: number) {
    this.cx = cx;
    this.cz = cz;
    this.blocks = new Uint8Array(CHUNK_SIZE * WORLD_HEIGHT * CHUNK_SIZE);
  }

  public getIndex(lx: number, y: number, lz: number): number {
    return (y * CHUNK_SIZE + lz) * CHUNK_SIZE + lx;
  }

  public get(lx: number, y: number, lz: number): BlockId {
    if (y < 0 || y >= WORLD_HEIGHT) return BlockId.Air;
    return this.blocks[(y * CHUNK_SIZE + lz) * CHUNK_SIZE + lx] as BlockId;
  }

  public set(lx: number, y: number, lz: number, id: BlockId): void {
    if (y < 0 || y >= WORLD_HEIGHT) return;
    this.blocks[(y * CHUNK_SIZE + lz) * CHUNK_SIZE + lx] = id;
    this.dirty = true;
  }
}

export class VoxelWorld {
  public readonly seed: number;
  public readonly worldGen: WorldGenPreset;
  private readonly noise: NoiseEngine;
  private readonly tempNoise: NoiseEngine;
  private readonly humidNoise: NoiseEngine;
  private readonly caveNoise: NoiseEngine;
  private readonly detailNoise: NoiseEngine;
  public readonly chunks: Map<string, Chunk> = new Map();
  public readonly modifications: Map<string, BlockId> = new Map();
  private readonly villageCenters: Set<string> = new Set();

  constructor(seed: number, modifications?: Array<[string, number]>, worldGen: WorldGenPreset = 'standard') {
    this.seed = seed >>> 0;
    this.worldGen = worldGen;
    this.noise = new NoiseEngine(this.seed);
    this.tempNoise = new NoiseEngine(this.seed + 1013);
    this.humidNoise = new NoiseEngine(this.seed + 2719);
    this.caveNoise = new NoiseEngine(this.seed + 4931);
    this.detailNoise = new NoiseEngine(this.seed + 7919);

    if (modifications) {
      for (const [k, v] of modifications) {
        this.modifications.set(k, v as BlockId);
      }
    }
  }

  public getBiome(wx: number, wz: number): BiomeId {
    const temp = this.tempNoise.fbm2D(wx * 0.0042, wz * 0.0042, 3);
    const humid = this.humidNoise.fbm2D(wx * 0.0045, wz * 0.0045, 3);
    const cont = this.noise.fbm2D(wx * 0.005, wz * 0.005, 3);
    if (cont < -0.24) return 'ocean';
    if (cont > 0.25 && this.detailNoise.ridged2D(wx * 0.008, wz * 0.008, 3) > 0.42) {
      return temp < -0.05 ? 'snow' : 'mountains';
    }
    if (temp < -0.18) return 'snow';
    if (temp > 0.2 && humid < 0.05) return 'desert';
    if (humid > 0.08) return 'forest';
    return 'plains';
  }

  public getTerrainHeight(wx: number, wz: number): { height: number; biome: BiomeId } {
    if (this.worldGen === 'flat') {
      return { height: WATER_LEVEL + 4, biome: 'plains' };
    }
    const biome = this.getBiome(wx, wz);
    const cont = this.noise.fbm2D(wx * 0.005, wz * 0.005, 4);
    const hills = this.noise.fbm2D(wx * 0.018, wz * 0.018, 3);
    const ridged = this.detailNoise.ridged2D(wx * 0.01, wz * 0.01, 4);
    const amp = this.worldGen === 'amplified' ? 1.55 : 1.0;

    // River carving
    const river = Math.abs(this.detailNoise.noise2D(wx * 0.0075 + 41.3, wz * 0.0075 - 17.8));
    const riverCut = river < 0.042 ? (1 - river / 0.042) : 0;

    let base = 31 + cont * 12 * amp + hills * 7 * amp;

    if (biome === 'ocean') {
      base = 20 + cont * 10 + hills * 3;
    } else if (biome === 'mountains') {
      base = 34 + cont * 14 * amp + ridged * 32 * amp + hills * 6;
    } else if (biome === 'snow') {
      base = 33 + cont * 10 * amp + ridged * 18 * amp + hills * 5;
    } else if (biome === 'desert') {
      base = 30 + cont * 6 + hills * 4;
    } else if (biome === 'forest') {
      base = 32 + cont * 9 * amp + hills * 6;
    }

    // Apply subtle river bed carve
    if (riverCut > 0 && biome !== 'mountains') {
      base = base * (1 - riverCut * 0.85) + (WATER_LEVEL - 4) * (riverCut * 0.85);
    }

    const height = Math.max(8, Math.min(WORLD_HEIGHT - 16, Math.round(base)));
    return { height, biome };
  }

  public hasChunk(cx: number, cz: number): boolean {
    return this.chunks.has(chunkKey(cx, cz));
  }

  public getChunk(cx: number, cz: number): Chunk | undefined {
    return this.chunks.get(chunkKey(cx, cz));
  }

  public getOrGenerateChunk(cx: number, cz: number): Chunk {
    const k = chunkKey(cx, cz);
    const existing = this.chunks.get(k);
    if (existing) return existing;

    const chunk = new Chunk(cx, cz);
    this.generateChunk(chunk);
    this.chunks.set(k, chunk);
    return chunk;
  }

  private generateChunk(chunk: Chunk): void {
    const { cx, cz } = chunk;
    const baseX = cx * CHUNK_SIZE;
    const baseZ = cz * CHUNK_SIZE;

    const heights = new Int16Array(CHUNK_SIZE * CHUNK_SIZE);
    const biomes: BiomeId[] = new Array(CHUNK_SIZE * CHUNK_SIZE);

    for (let lz = 0; lz < CHUNK_SIZE; lz++) {
      const wz = baseZ + lz;
      for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        const wx = baseX + lx;
        const { height, biome } = this.getTerrainHeight(wx, wz);
        heights[lz * CHUNK_SIZE + lx] = height;
        biomes[lz * CHUNK_SIZE + lx] = biome;

        // Bedrock layer
        chunk.set(lx, 0, lz, BlockId.Bedrock);

        for (let y = 1; y <= height; y++) {
          let id: BlockId = BlockId.Stone;

          if (y === height) {
            if (height <= WATER_LEVEL + 1 && biome !== 'snow') {
              id = BlockId.Sand;
            } else if (biome === 'desert') {
              id = BlockId.Sand;
            } else if (biome === 'snow') {
              id = height > 44 ? BlockId.Snow : BlockId.SnowGrass;
            } else if (biome === 'mountains') {
              if (height > 58) id = BlockId.Snow;
              else if (height > 47) id = BlockId.Stone;
              else id = BlockId.Grass;
            } else {
              id = BlockId.Grass;
            }
          } else if (y >= height - 3) {
            if (biome === 'desert' || height <= WATER_LEVEL) {
              id = y === height - 3 ? BlockId.Sandstone : BlockId.Sand;
            } else if (biome === 'mountains' && height > 48) {
              id = BlockId.Stone;
            } else {
              id = BlockId.Dirt;
            }
          } else {
            // Stone with ores & occasional gravel/clay pockets
            const oreRoll = this.detailNoise.noise3D(wx * 0.14, y * 0.14, wz * 0.14);
            if (y < 14 && oreRoll > 0.56) {
              id = BlockId.DiamondOre;
            } else if (y < 24 && oreRoll > 0.49) {
              id = BlockId.GoldOre;
            } else if (y < 42 && oreRoll < -0.44) {
              id = BlockId.IronOre;
            } else if (y < 52 && this.noise.noise3D(wx * 0.11, y * 0.11, wz * 0.11) > 0.43) {
              id = BlockId.CoalOre;
            } else if (y < WATER_LEVEL && oreRoll < -0.52) {
              id = BlockId.Clay;
            } else {
              id = BlockId.Stone;
            }
          }

          // 3D Caves (carved below surface)
          if (y > 2 && y < height - 1) {
            const c1 = this.caveNoise.fbm3D(wx * 0.045, y * 0.06, wz * 0.045, 2);
            const c2 = this.detailNoise.noise3D(wx * 0.075 + 21, y * 0.09, wz * 0.075 - 11);
            if (Math.abs(c1) < 0.068 && Math.abs(c2) < 0.34) {
              id = BlockId.Air;
            }
          }

          chunk.set(lx, y, lz, id);
        }

        // Fill water up to WATER_LEVEL & scatter lush coral/kelp on deeper seabeds
        for (let y = height + 1; y <= WATER_LEVEL; y++) {
          if (y === WATER_LEVEL && biome === 'snow' && height < WATER_LEVEL - 1) {
            chunk.set(lx, y, lz, BlockId.Ice);
          } else {
            chunk.set(lx, y, lz, BlockId.Water);
          }
        }
        if (height <= WATER_LEVEL - 3 && biome !== 'snow') {
          const aquaRoll = coordHash(wx, wz, this.seed + 311);
          if (aquaRoll > 0.9) {
            const kelpH = Math.min(WATER_LEVEL - height - 1, 2 + Math.floor(coordHash(wx, wz, this.seed + 331) * 4));
            for (let dy = 1; dy <= kelpH; dy++) {
              chunk.set(lx, height + dy, lz, BlockId.Kelp);
            }
          } else if (aquaRoll < 0.045) {
            chunk.set(lx, height + 1, lz, aquaRoll < 0.024 ? BlockId.CoralPink : BlockId.CoralBlue);
          }
        }
      }
    }

    // Flora & Trees (deterministic per world coordinate, placed safely inside chunk margins)
    for (let lz = 2; lz < CHUNK_SIZE - 2; lz++) {
      const wz = baseZ + lz;
      for (let lx = 2; lx < CHUNK_SIZE - 2; lx++) {
        const wx = baseX + lx;
        const h = heights[lz * CHUNK_SIZE + lx];
        const biome = biomes[lz * CHUNK_SIZE + lx];
        if (h <= WATER_LEVEL + 1) continue;
        if (chunk.get(lx, h, lz) === BlockId.Air) continue;

        const r = coordHash(wx, wz, this.seed + 55);
        if (biome === 'forest') {
          if (r > 0.962) {
            const treeKind = coordHash(wx, wz, this.seed + 99);
            if (treeKind > 0.72 && lx >= 3 && lx <= CHUNK_SIZE - 4 && lz >= 3 && lz <= CHUNK_SIZE - 4) {
              this.placeMegaRedwoodTree(chunk, lx, h + 1, lz, wx, wz);
            } else if (treeKind > 0.45) {
              this.placeBirchTree(chunk, lx, h + 1, lz, wx, wz);
            } else {
              this.placeOakTree(chunk, lx, h + 1, lz, wx, wz);
            }
          } else if (r < 0.14) {
            chunk.set(lx, h + 1, lz, r < 0.11 ? BlockId.TallGrass : r < 0.128 ? BlockId.FlowerYellow : BlockId.FlowerRed);
          }
        } else if (biome === 'plains') {
          if (r > 0.992) {
            this.placeOakTree(chunk, lx, h + 1, lz, wx, wz);
          } else if (r < 0.14) {
            chunk.set(lx, h + 1, lz, r < 0.11 ? BlockId.TallGrass : r < 0.128 ? BlockId.FlowerYellow : BlockId.FlowerRed);
          }
        } else if (biome === 'snow') {
          if (r > 0.982 && h < 54) {
            this.placeSpruceTree(chunk, lx, h + 1, lz, wx, wz);
          }
        } else if (biome === 'desert') {
          if (r > 0.988) {
            const ch = 2 + Math.floor(coordHash(wx, wz, this.seed + 17) * 3);
            for (let dy = 1; dy <= ch; dy++) {
              chunk.set(lx, h + dy, lz, BlockId.Cactus);
            }
          }
        }
      }
    }

    // Procedural Village House (deterministic in select flat chunks)
    const vHash = coordHash(cx, cz, this.seed + 777);
    const isSpawnVillage = cx === 1 && cz === 0;
    if ((isSpawnVillage || vHash > 0.95) && !this.villageCenters.has(chunkKey(cx, cz))) {
      const centerH = heights[8 * CHUNK_SIZE + 8];
      const centerBiome = biomes[8 * CHUNK_SIZE + 8];
      if (centerH > WATER_LEVEL + 2 && centerH < 48 && (centerBiome === 'plains' || centerBiome === 'desert' || isSpawnVillage)) {
        this.placeVillageHouse(chunk, 4, centerH, 4, centerBiome === 'desert');
        this.villageCenters.add(chunkKey(cx, cz));
      }
    }

    // Apply saved user modifications in this chunk
    if (this.modifications.size > 0) {
      for (let lz = 0; lz < CHUNK_SIZE; lz++) {
        const wz = baseZ + lz;
        for (let lx = 0; lx < CHUNK_SIZE; lx++) {
          const wx = baseX + lx;
          for (let y = 0; y < WORLD_HEIGHT; y++) {
            const mk = blockKey(wx, y, wz);
            if (this.modifications.has(mk)) {
              chunk.set(lx, y, lz, this.modifications.get(mk)!);
            }
          }
        }
      }
    }

    chunk.generated = true;
    chunk.dirty = true;
  }

  private placeOakTree(chunk: Chunk, x: number, y: number, z: number, wx: number, wz: number): void {
    const trunkH = 4 + Math.floor(coordHash(wx, wz, this.seed + 3) * 3);
    if (y + trunkH + 3 >= WORLD_HEIGHT) return;
    for (let dy = 0; dy < trunkH; dy++) {
      chunk.set(x, y + dy, z, BlockId.Wood);
    }
    for (let dy = trunkH - 2; dy <= trunkH + 1; dy++) {
      const radius = dy >= trunkH ? 1 : 2;
      for (let dz = -radius; dz <= radius; dz++) {
        for (let dx = -radius; dx <= radius; dx++) {
          const lx = x + dx;
          const lz = z + dz;
          if (lx < 0 || lx >= CHUNK_SIZE || lz < 0 || lz >= CHUNK_SIZE) continue;
          if (dx === 0 && dz === 0 && dy < trunkH) continue;
          if (Math.abs(dx) === radius && Math.abs(dz) === radius && dy === trunkH + 1) continue;
          if (chunk.get(lx, y + dy, lz) === BlockId.Air) {
            chunk.set(lx, y + dy, lz, BlockId.Leaves);
          }
        }
      }
    }
  }

  private placeBirchTree(chunk: Chunk, x: number, y: number, z: number, wx: number, wz: number): void {
    const trunkH = 5 + Math.floor(coordHash(wx, wz, this.seed + 7) * 2);
    if (y + trunkH + 3 >= WORLD_HEIGHT) return;
    for (let dy = 0; dy < trunkH; dy++) {
      chunk.set(x, y + dy, z, BlockId.BirchLog);
    }
    for (let dy = trunkH - 2; dy <= trunkH + 1; dy++) {
      const radius = dy >= trunkH ? 1 : 2;
      for (let dz = -radius; dz <= radius; dz++) {
        for (let dx = -radius; dx <= radius; dx++) {
          const lx = x + dx;
          const lz = z + dz;
          if (lx < 0 || lx >= CHUNK_SIZE || lz < 0 || lz >= CHUNK_SIZE) continue;
          if (dx === 0 && dz === 0 && dy < trunkH) continue;
          if (Math.abs(dx) === radius && Math.abs(dz) === radius && coordHash(wx + dx, wz + dz, this.seed) > 0.65) continue;
          if (chunk.get(lx, y + dy, lz) === BlockId.Air) {
            chunk.set(lx, y + dy, lz, BlockId.BirchLeaves);
          }
        }
      }
    }
  }

  private placeMegaRedwoodTree(chunk: Chunk, x: number, y: number, z: number, wx: number, wz: number): void {
    const trunkH = 11 + Math.floor(coordHash(wx, wz, this.seed + 31) * 5);
    if (y + trunkH + 4 >= WORLD_HEIGHT) return;
    // Dramatic 2x2 towering redwood trunk
    for (let dy = 0; dy < trunkH; dy++) {
      for (let dz = 0; dz <= 1; dz++) {
        for (let dx = 0; dx <= 1; dx++) {
          const lx = x + dx;
          const lz = z + dz;
          if (lx >= 0 && lx < CHUNK_SIZE && lz >= 0 && lz < CHUNK_SIZE) {
            chunk.set(lx, y + dy, lz, BlockId.SpruceLog);
          }
        }
      }
    }
    // Tiered dark conifer canopy layers
    for (let dy = Math.floor(trunkH * 0.48); dy <= trunkH + 2; dy++) {
      const layer = dy % 2 === 0;
      const topFade = dy >= trunkH ? 1 : 0;
      const radius = dy >= trunkH + 2 ? 1 : topFade ? 2 : layer ? 3 : 2;
      for (let dz = -radius; dz <= radius + 1; dz++) {
        for (let dx = -radius; dx <= radius + 1; dx++) {
          const lx = x + dx;
          const lz = z + dz;
          if (lx < 0 || lx >= CHUNK_SIZE || lz < 0 || lz >= CHUNK_SIZE) continue;
          const cx = dx - 0.5;
          const cz = dz - 0.5;
          if (cx * cx + cz * cz > (radius + 0.55) * (radius + 0.55)) continue;
          if (chunk.get(lx, y + dy, lz) === BlockId.Air) {
            chunk.set(lx, y + dy, lz, BlockId.SpruceLeaves);
          }
        }
      }
    }
  }

  private placeSpruceTree(chunk: Chunk, x: number, y: number, z: number, wx: number, wz: number): void {
    const trunkH = 6 + Math.floor(coordHash(wx, wz, this.seed + 13) * 3);
    if (y + trunkH + 2 >= WORLD_HEIGHT) return;
    for (let dy = 0; dy < trunkH; dy++) {
      chunk.set(x, y + dy, z, BlockId.SpruceLog);
    }
    for (let dy = 2; dy <= trunkH + 1; dy++) {
      const t = (dy - 2) / (trunkH - 1);
      const radius = t > 0.85 ? 0 : t > 0.55 ? 1 : 2;
      for (let dz = -radius; dz <= radius; dz++) {
        for (let dx = -radius; dx <= radius; dx++) {
          const lx = x + dx;
          const lz = z + dz;
          if (lx < 0 || lx >= CHUNK_SIZE || lz < 0 || lz >= CHUNK_SIZE) continue;
          if (dx === 0 && dz === 0 && dy < trunkH) continue;
          if (Math.abs(dx) === 2 && Math.abs(dz) === 2) continue;
          if (chunk.get(lx, y + dy, lz) === BlockId.Air) {
            chunk.set(lx, y + dy, lz, BlockId.SpruceLeaves);
          }
        }
      }
    }
  }

  private placeVillageHouse(chunk: Chunk, x0: number, groundY: number, z0: number, isDesert: boolean): void {
    const w = 7;
    const d = 7;
    const wallH = 4;
    const baseMat = isDesert ? BlockId.Sandstone : BlockId.Cobblestone;
    const wallMat = isDesert ? BlockId.Sandstone : BlockId.Planks;
    const roofMat = isDesert ? BlockId.Bricks : BlockId.Wood;

    // Foundation leveling
    for (let dz = 0; dz < d; dz++) {
      for (let dx = 0; dx < w; dx++) {
        for (let y = groundY - 4; y <= groundY; y++) {
          chunk.set(x0 + dx, y, z0 + dz, baseMat);
        }
        for (let y = groundY + 1; y <= groundY + wallH + 4; y++) {
          chunk.set(x0 + dx, y, z0 + dz, BlockId.Air);
        }
      }
    }

    // Walls & windows
    for (let y = 1; y <= wallH; y++) {
      for (let dz = 0; dz < d; dz++) {
        for (let dx = 0; dx < w; dx++) {
          const onEdge = dx === 0 || dx === w - 1 || dz === 0 || dz === d - 1;
          if (!onEdge) continue;
          const isCorner = (dx === 0 || dx === w - 1) && (dz === 0 || dz === d - 1);
          const isWindow = y === 2 && ((dx === 3 && (dz === 0 || dz === d - 1)) || (dz === 3 && (dx === 0 || dx === w - 1)));
          const isDoor = dz === 0 && dx === 3 && y <= 2;

          if (isDoor) {
            chunk.set(x0 + dx, groundY + y, z0 + dz, y === 1 ? BlockId.WoodDoor : BlockId.Air);
          } else if (isWindow && !(dz === 0 && dx === 3)) {
            chunk.set(x0 + dx, groundY + y, z0 + dz, BlockId.Glass);
          } else if (isCorner && !isDesert) {
            chunk.set(x0 + dx, groundY + y, z0 + dz, BlockId.Wood);
          } else {
            chunk.set(x0 + dx, groundY + y, z0 + dz, wallMat);
          }
        }
      }
    }

    // Pitched roof
    for (let r = 0; r < 4; r++) {
      for (let dx = r; dx < w - r; dx++) {
        for (let dz = r; dz < d - r; dz++) {
          if (dx === r || dx === w - 1 - r || dz === r || dz === d - 1 - r || r === 3) {
            chunk.set(x0 + dx, groundY + wallH + 1 + r, z0 + dz, r === 0 ? roofMat : BlockId.Planks);
          }
        }
      }
    }

    // Cozy interior crafting table + torches
    chunk.set(x0 + 1, groundY + 1, z0 + 5, BlockId.CraftingTable);
    chunk.set(x0 + 5, groundY + 2, z0 + 5, BlockId.Torch);
    chunk.set(x0 + 2, groundY + 2, z0 - 1 >= 0 ? z0 - 1 : z0 + 1, BlockId.Torch);
  }

  public getBlock(wx: number, wy: number, wz: number): BlockId {
    const x = Math.floor(wx);
    const y = Math.floor(wy);
    const z = Math.floor(wz);
    if (y < 0 || y >= WORLD_HEIGHT) return BlockId.Air;

    const cx = Math.floor(x / CHUNK_SIZE);
    const cz = Math.floor(z / CHUNK_SIZE);
    const chunk = this.chunks.get(chunkKey(cx, cz));
    if (!chunk) {
      const mk = blockKey(x, y, z);
      if (this.modifications.has(mk)) return this.modifications.get(mk)!;
      return BlockId.Air;
    }
    const lx = ((x % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    const lz = ((z % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    return chunk.get(lx, y, lz);
  }

  public setBlock(wx: number, wy: number, wz: number, id: BlockId, recordMod = true): boolean {
    const x = Math.floor(wx);
    const y = Math.floor(wy);
    const z = Math.floor(wz);
    if (y < 0 || y >= WORLD_HEIGHT) return false;

    const cx = Math.floor(x / CHUNK_SIZE);
    const cz = Math.floor(z / CHUNK_SIZE);
    const chunk = this.chunks.get(chunkKey(cx, cz));
    if (!chunk) return false;

    const lx = ((x % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    const lz = ((z % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    const prev = chunk.get(lx, y, lz);
    if (prev === id) return false;

    chunk.set(lx, y, lz, id);
    if (recordMod) {
      this.modifications.set(blockKey(x, y, z), id);
    }

    // Mark adjacent chunks dirty if on border (for seamless face culling & AO)
    if (lx === 0) {
      const nc = this.chunks.get(chunkKey(cx - 1, cz));
      if (nc) nc.dirty = true;
    } else if (lx === CHUNK_SIZE - 1) {
      const nc = this.chunks.get(chunkKey(cx + 1, cz));
      if (nc) nc.dirty = true;
    }
    if (lz === 0) {
      const nc = this.chunks.get(chunkKey(cx, cz - 1));
      if (nc) nc.dirty = true;
    } else if (lz === CHUNK_SIZE - 1) {
      const nc = this.chunks.get(chunkKey(cx, cz + 1));
      if (nc) nc.dirty = true;
    }

    return true;
  }

  public isSolid(wx: number, wy: number, wz: number): boolean {
    return getBlockDef(this.getBlock(wx, wy, wz)).solid;
  }

  public isWater(wx: number, wy: number, wz: number): boolean {
    return this.getBlock(wx, wy, wz) === BlockId.Water;
  }

  public findSpawnPoint(): { x: number; y: number; z: number } {
    for (let r = 0; r < 24; r += 2) {
      for (let dz = -r; dz <= r; dz += 2) {
        for (let dx = -r; dx <= r; dx += 2) {
          const { height, biome } = this.getTerrainHeight(dx, dz);
          if (height > WATER_LEVEL + 1 && biome !== 'ocean') {
            return { x: dx + 0.5, y: height + 1.2, z: dz + 0.5 };
          }
        }
      }
    }
    const { height } = this.getTerrainHeight(0, 0);
    return { x: 0.5, y: Math.max(WATER_LEVEL + 3, height + 2), z: 0.5 };
  }

  public getSurfaceY(wx: number, wz: number): number {
    const x = Math.floor(wx);
    const z = Math.floor(wz);
    for (let y = WORLD_HEIGHT - 1; y >= 0; y--) {
      const b = this.getBlock(x, y, z);
      if (b !== BlockId.Air && b !== BlockId.Water && getBlockDef(b).solid) {
        return y + 1;
      }
    }
    return WATER_LEVEL + 1;
  }

  public serializeModifications(): Array<[string, number]> {
    return Array.from(this.modifications.entries());
  }
}
