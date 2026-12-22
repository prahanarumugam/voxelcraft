import { getItemDef } from './blocks';
import { BlockId, InventorySlot, ItemId } from './types';

export const HOTBAR_SIZE = 9;
export const INVENTORY_SIZE = 36; // 0..8 hotbar, 9..35 storage

export class Inventory {
  public slots: InventorySlot[] = [];
  public selectedSlot = 0;

  constructor(initial?: InventorySlot[]) {
    if (initial && initial.length === INVENTORY_SIZE) {
      this.slots = initial.map((s) => ({ ...s }));
    } else {
      this.slots = Array.from({ length: INVENTORY_SIZE }, () => ({ item: null, count: 0 }));
      this.giveStarterKit();
    }
  }

  public giveStarterKit(): void {
    this.slots.forEach((s) => {
      s.item = null;
      s.count = 0;
      delete s.durability;
    });
    this.slots[0] = { item: 'diamond_axe', count: 1, durability: 600 };
    this.slots[1] = { item: 'wood_pickaxe', count: 1, durability: 60 };
    this.slots[2] = { item: 'wood_sword', count: 1, durability: 60 };
    this.slots[3] = { item: BlockId.Planks, count: 24 };
    this.slots[4] = { item: BlockId.Cobblestone, count: 24 };
    this.slots[5] = { item: BlockId.Torch, count: 12 };
    this.slots[6] = { item: BlockId.Glass, count: 16 };
    this.slots[7] = { item: 'apple', count: 6 };
    this.slots[8] = { item: BlockId.CraftingTable, count: 1 };
    this.selectedSlot = 0;
  }

  public giveCreativeKit(): void {
    this.slots.forEach((s) => {
      s.item = null;
      s.count = 0;
      delete s.durability;
    });
    const palette: ItemId[] = [
      BlockId.Grass, BlockId.Dirt, BlockId.Stone, BlockId.Cobblestone,
      BlockId.Planks, BlockId.Wood, BlockId.Bricks, BlockId.Glass, BlockId.Torch,
      BlockId.Sand, BlockId.Sandstone, BlockId.Snow, BlockId.Ice,
      BlockId.SpruceLog, BlockId.SpruceLeaves, BlockId.BirchLog, BlockId.BirchLeaves,
      BlockId.Leaves, BlockId.CraftingTable, BlockId.WoodDoor, BlockId.Gravel,
      BlockId.Clay, BlockId.CoalOre, BlockId.IronOre, BlockId.GoldOre, BlockId.DiamondOre,
      BlockId.FlowerRed, BlockId.FlowerYellow, BlockId.TallGrass, BlockId.Cactus,
      'diamond_pickaxe', 'diamond_axe', 'gold_axe', 'diamond_sword', 'iron_axe', 'apple', 'cooked_beef', 'wool',
    ];
    palette.forEach((id, i) => {
      if (i >= INVENTORY_SIZE) return;
      const def = getItemDef(id);
      this.slots[i] = {
        item: id,
        count: def.isTool ? 1 : def.stackSize,
        ...(def.isTool ? { durability: def.durability } : {}),
      };
    });
    this.selectedSlot = 0;
  }

  public getSelected(): InventorySlot {
    return this.slots[this.selectedSlot];
  }

  public addItem(item: ItemId, count = 1, durability?: number): number {
    const def = getItemDef(item);
    if (!def) return count;
    let remaining = count;

    // First stack onto existing matching slots
    if (def.stackSize > 1) {
      for (let i = 0; i < INVENTORY_SIZE && remaining > 0; i++) {
        const s = this.slots[i];
        if (s.item === item && s.count < def.stackSize) {
          const add = Math.min(def.stackSize - s.count, remaining);
          s.count += add;
          remaining -= add;
        }
      }
    }

    // Then fill empty slots
    for (let i = 0; i < INVENTORY_SIZE && remaining > 0; i++) {
      const s = this.slots[i];
      if (s.item === null || s.count <= 0) {
        const add = Math.min(def.stackSize, remaining);
        s.item = item;
        s.count = add;
        if (def.isTool) {
          s.durability = durability ?? def.durability;
        } else {
          delete s.durability;
        }
        remaining -= add;
      }
    }

    return remaining;
  }

  public countItem(item: ItemId): number {
    let total = 0;
    for (const s of this.slots) {
      if (s.item === item) total += s.count;
    }
    return total;
  }

  public removeItem(item: ItemId, count: number): boolean {
    if (this.countItem(item) < count) return false;
    let remaining = count;
    for (let i = 0; i < INVENTORY_SIZE && remaining > 0; i++) {
      const s = this.slots[i];
      if (s.item === item) {
        const take = Math.min(s.count, remaining);
        s.count -= take;
        remaining -= take;
        if (s.count <= 0) {
          s.item = null;
          s.count = 0;
          delete s.durability;
        }
      }
    }
    return true;
  }

  public consumeSelected(amount = 1): boolean {
    const s = this.slots[this.selectedSlot];
    if (!s.item || s.count < amount) return false;
    s.count -= amount;
    if (s.count <= 0) {
      s.item = null;
      s.count = 0;
      delete s.durability;
    }
    return true;
  }

  public damageSelectedTool(amount = 1): boolean {
    const s = this.slots[this.selectedSlot];
    if (!s.item) return false;
    const def = getItemDef(s.item);
    if (!def.isTool || s.durability === undefined) return false;
    s.durability -= amount;
    if (s.durability <= 0) {
      s.item = null;
      s.count = 0;
      delete s.durability;
      return true; // tool broke
    }
    return false;
  }

  public moveOrSwap(fromIdx: number, toIdx: number): void {
    if (fromIdx === toIdx || fromIdx < 0 || toIdx < 0 || fromIdx >= INVENTORY_SIZE || toIdx >= INVENTORY_SIZE) return;
    const a = this.slots[fromIdx];
    const b = this.slots[toIdx];
    if (!a.item) return;

    if (b.item === a.item) {
      const max = getItemDef(a.item).stackSize;
      if (max > 1 && b.count < max) {
        const transfer = Math.min(max - b.count, a.count);
        b.count += transfer;
        a.count -= transfer;
        if (a.count <= 0) {
          a.item = null;
          a.count = 0;
          delete a.durability;
        }
        return;
      }
    }

    const tmp = { ...a };
    this.slots[fromIdx] = { ...b };
    this.slots[toIdx] = tmp;
  }

  public clone(): InventorySlot[] {
    return this.slots.map((s) => ({ ...s }));
  }
}
