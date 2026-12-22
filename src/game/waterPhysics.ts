import { getBlockDef } from './blocks';
import { BlockId, WORLD_HEIGHT } from './types';
import { VoxelWorld } from './world';

/**
 * Lightweight scheduled voxel water flow engine.
 * Whenever a block is broken/placed near water, nearby water spreads
 * downward first and then horizontally into connected air/flora spaces
 * (including caves, tunnels, and across neighboring chunk borders).
 */
export class WaterPhysics {
  private readonly queue: Array<{ x: number; y: number; z: number }> = [];
  private readonly queuedSet = new Set<string>();
  private tickAccum = 0;
  private readonly tickInterval = 0.08; // ~12.5 fluid updates/sec for smooth responsive flow
  private readonly maxPerTick = 48;

  private key(x: number, y: number, z: number): string {
    return `${x},${y},${z}`;
  }

  private canFlowInto(world: VoxelWorld, x: number, y: number, z: number): boolean {
    if (y <= 1 || y >= WORLD_HEIGHT) return false;
    const b = world.getBlock(x, y, z);
    if (b === BlockId.Water) return false;
    if (b === BlockId.Air) return true;
    const def = getBlockDef(b);
    return !def.solid && b !== BlockId.Torch;
  }

  public notifyBlockChanged(world: VoxelWorld, wx: number, wy: number, wz: number): void {
    const x = Math.floor(wx);
    const y = Math.floor(wy);
    const z = Math.floor(wz);
    const neighbors = [
      [x, y, z],
      [x, y + 1, z],
      [x, y - 1, z],
      [x + 1, y, z],
      [x - 1, y, z],
      [x, y, z + 1],
      [x, y, z - 1],
    ];
    for (const [nx, ny, nz] of neighbors) {
      if (world.getBlock(nx, ny, nz) === BlockId.Water) {
        this.enqueue(nx, ny, nz);
      } else if (this.canFlowInto(world, nx, ny, nz)) {
        // Check if any neighbor of this air cell is water
        if (
          world.getBlock(nx, ny + 1, nz) === BlockId.Water ||
          world.getBlock(nx + 1, ny, nz) === BlockId.Water ||
          world.getBlock(nx - 1, ny, nz) === BlockId.Water ||
          world.getBlock(nx, ny, nz + 1) === BlockId.Water ||
          world.getBlock(nx, ny, nz - 1) === BlockId.Water
        ) {
          this.enqueue(nx, ny, nz);
        }
      }
    }
  }

  private enqueue(x: number, y: number, z: number): void {
    const k = this.key(x, y, z);
    if (this.queuedSet.has(k) || this.queue.length > 2400) return;
    this.queuedSet.add(k);
    this.queue.push({ x, y, z });
  }

  public update(dt: number, world: VoxelWorld): void {
    if (this.queue.length === 0) return;
    this.tickAccum += dt;
    if (this.tickAccum < this.tickInterval) return;
    this.tickAccum = 0;

    let processed = 0;
    while (this.queue.length > 0 && processed < this.maxPerTick) {
      const cell = this.queue.shift()!;
      this.queuedSet.delete(this.key(cell.x, cell.y, cell.z));
      processed++;

      const cur = world.getBlock(cell.x, cell.y, cell.z);
      if (cur === BlockId.Water) {
        // Try flowing down first
        if (this.canFlowInto(world, cell.x, cell.y - 1, cell.z)) {
          if (world.setBlock(cell.x, cell.y - 1, cell.z, BlockId.Water, false)) {
            this.enqueue(cell.x, cell.y - 1, cell.z);
          }
        }
        // Then spread horizontally into adjacent cavities
        const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
        for (const [dx, dz] of dirs) {
          const nx = cell.x + dx;
          const nz = cell.z + dz;
          if (this.canFlowInto(world, nx, cell.y, nz)) {
            if (world.setBlock(nx, cell.y, nz, BlockId.Water, false)) {
              this.enqueue(nx, cell.y, nz);
            }
          }
        }
      } else if (this.canFlowInto(world, cell.x, cell.y, cell.z)) {
        const hasWaterNeighbor =
          world.getBlock(cell.x, cell.y + 1, cell.z) === BlockId.Water ||
          world.getBlock(cell.x + 1, cell.y, cell.z) === BlockId.Water ||
          world.getBlock(cell.x - 1, cell.y, cell.z) === BlockId.Water ||
          world.getBlock(cell.x, cell.y, cell.z + 1) === BlockId.Water ||
          world.getBlock(cell.x, cell.y, cell.z - 1) === BlockId.Water;
        if (hasWaterNeighbor) {
          if (world.setBlock(cell.x, cell.y, cell.z, BlockId.Water, false)) {
            this.enqueue(cell.x, cell.y, cell.z);
          }
        }
      }
    }
  }

  public clear(): void {
    this.queue.length = 0;
    this.queuedSet.clear();
  }
}
