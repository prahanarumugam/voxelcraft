import { BlockId, CraftingRecipe } from './types';
import { Inventory } from './inventory';

export const RECIPES: CraftingRecipe[] = [
  // Materials
  {
    id: 'planks_from_wood',
    name: 'Oak Planks',
    category: 'materials',
    ingredients: [{ item: BlockId.Wood, count: 1 }],
    result: { item: BlockId.Planks, count: 4 },
  },
  {
    id: 'sticks',
    name: 'Sticks',
    category: 'materials',
    ingredients: [{ item: BlockId.Planks, count: 2 }],
    result: { item: 'stick', count: 4 },
  },
  {
    id: 'crafting_table',
    name: 'Crafting Table',
    category: 'materials',
    ingredients: [{ item: BlockId.Planks, count: 4 }],
    result: { item: BlockId.CraftingTable, count: 1 },
  },
  {
    id: 'torch',
    name: 'Torches',
    category: 'survival',
    ingredients: [{ item: 'coal', count: 1 }, { item: 'stick', count: 1 }],
    result: { item: BlockId.Torch, count: 4 },
  },
  {
    id: 'cooked_beef',
    name: 'Steak (Cooked)',
    category: 'survival',
    ingredients: [{ item: 'raw_beef', count: 1 }, { item: 'coal', count: 1 }],
    result: { item: 'cooked_beef', count: 1 },
  },

  // Tools
  {
    id: 'wood_pickaxe',
    name: 'Wooden Pickaxe',
    category: 'tools',
    ingredients: [{ item: BlockId.Planks, count: 3 }, { item: 'stick', count: 2 }],
    result: { item: 'wood_pickaxe', count: 1 },
  },
  {
    id: 'stone_pickaxe',
    name: 'Stone Pickaxe',
    category: 'tools',
    ingredients: [{ item: BlockId.Cobblestone, count: 3 }, { item: 'stick', count: 2 }],
    result: { item: 'stone_pickaxe', count: 1 },
  },
  {
    id: 'iron_pickaxe',
    name: 'Iron Pickaxe',
    category: 'tools',
    ingredients: [{ item: 'iron_ingot', count: 3 }, { item: 'stick', count: 2 }],
    result: { item: 'iron_pickaxe', count: 1 },
  },
  {
    id: 'diamond_pickaxe',
    name: 'Diamond Pickaxe',
    category: 'tools',
    ingredients: [{ item: 'diamond', count: 3 }, { item: 'stick', count: 2 }],
    result: { item: 'diamond_pickaxe', count: 1 },
  },
  {
    id: 'wood_axe',
    name: 'Wooden Axe',
    category: 'tools',
    ingredients: [{ item: BlockId.Planks, count: 3 }, { item: 'stick', count: 2 }],
    result: { item: 'wood_axe', count: 1 },
  },
  {
    id: 'stone_axe',
    name: 'Stone Axe',
    category: 'tools',
    ingredients: [{ item: BlockId.Cobblestone, count: 3 }, { item: 'stick', count: 2 }],
    result: { item: 'stone_axe', count: 1 },
  },
  {
    id: 'iron_axe',
    name: 'Iron Axe',
    category: 'tools',
    ingredients: [{ item: 'iron_ingot', count: 3 }, { item: 'stick', count: 2 }],
    result: { item: 'iron_axe', count: 1 },
  },
  {
    id: 'gold_axe',
    name: 'Golden Axe',
    category: 'tools',
    ingredients: [{ item: 'gold_ingot', count: 3 }, { item: 'stick', count: 2 }],
    result: { item: 'gold_axe', count: 1 },
  },
  {
    id: 'diamond_axe',
    name: 'Diamond Axe',
    category: 'tools',
    ingredients: [{ item: 'diamond', count: 3 }, { item: 'stick', count: 2 }],
    result: { item: 'diamond_axe', count: 1 },
  },
  {
    id: 'wood_sword',
    name: 'Wooden Sword',
    category: 'tools',
    ingredients: [{ item: BlockId.Planks, count: 2 }, { item: 'stick', count: 1 }],
    result: { item: 'wood_sword', count: 1 },
  },
  {
    id: 'stone_sword',
    name: 'Stone Sword',
    category: 'tools',
    ingredients: [{ item: BlockId.Cobblestone, count: 2 }, { item: 'stick', count: 1 }],
    result: { item: 'stone_sword', count: 1 },
  },
  {
    id: 'iron_sword',
    name: 'Iron Sword',
    category: 'tools',
    ingredients: [{ item: 'iron_ingot', count: 2 }, { item: 'stick', count: 1 }],
    result: { item: 'iron_sword', count: 1 },
  },
  {
    id: 'diamond_sword',
    name: 'Diamond Sword',
    category: 'tools',
    ingredients: [{ item: 'diamond', count: 2 }, { item: 'stick', count: 1 }],
    result: { item: 'diamond_sword', count: 1 },
  },

  // Building
  {
    id: 'glass_from_sand',
    name: 'Glass Block',
    category: 'building',
    ingredients: [{ item: BlockId.Sand, count: 2 }, { item: 'coal', count: 1 }],
    result: { item: BlockId.Glass, count: 4 },
  },
  {
    id: 'bricks_from_clay',
    name: 'Bricks',
    category: 'building',
    ingredients: [{ item: BlockId.Clay, count: 2 }, { item: BlockId.Cobblestone, count: 2 }],
    result: { item: BlockId.Bricks, count: 4 },
  },
  {
    id: 'sandstone',
    name: 'Sandstone',
    category: 'building',
    ingredients: [{ item: BlockId.Sand, count: 4 }],
    result: { item: BlockId.Sandstone, count: 2 },
  },
  {
    id: 'door',
    name: 'Oak Door',
    category: 'building',
    ingredients: [{ item: BlockId.Planks, count: 6 }],
    result: { item: BlockId.WoodDoor, count: 2 },
  },
];

export function canCraft(recipe: CraftingRecipe, inv: Inventory): boolean {
  for (const ing of recipe.ingredients) {
    if (inv.countItem(ing.item) < ing.count) return false;
  }
  return true;
}

export function craftRecipe(recipe: CraftingRecipe, inv: Inventory): boolean {
  if (!canCraft(recipe, inv)) return false;
  for (const ing of recipe.ingredients) {
    inv.removeItem(ing.item, ing.count);
  }
  inv.addItem(recipe.result.item, recipe.result.count);
  return true;
}
