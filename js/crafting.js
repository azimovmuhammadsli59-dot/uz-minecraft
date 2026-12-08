// Crafting & Tool/Decoration System

import { getItemDef } from './inventory.js';
import { soundEngine } from './audio.js';

export const CRAFTING_RECIPES = [
  {
    id: 'craft_planks',
    output: 'planks',
    outputCount: 4,
    ingredients: { wood: 1 },
  },
  {
    id: 'craft_wood_pickaxe',
    output: 'wood_pickaxe',
    outputCount: 1,
    ingredients: { planks: 3, wood: 1 },
  },
  {
    id: 'craft_stone_pickaxe',
    output: 'stone_pickaxe',
    outputCount: 1,
    ingredients: { stone: 3, planks: 2 },
  },
  {
    id: 'craft_gold_pickaxe',
    output: 'gold_pickaxe',
    outputCount: 1,
    ingredients: { gold_ore: 2, planks: 2 },
  },
  {
    id: 'craft_door',
    output: 'door',
    outputCount: 1,
    ingredients: { planks: 3 },
  },
  {
    id: 'craft_fence',
    output: 'fence',
    outputCount: 4,
    ingredients: { planks: 2 },
  },
  {
    id: 'craft_glass',
    output: 'glass',
    outputCount: 4,
    ingredients: { sand: 2 },
  },
  {
    id: 'craft_window',
    output: 'window',
    outputCount: 2,
    ingredients: { sand: 1, planks: 1 },
  },
  {
    id: 'craft_lantern',
    output: 'lantern',
    outputCount: 2,
    ingredients: { wood: 1, stone: 1 },
  },
  {
    id: 'craft_brick',
    output: 'brick',
    outputCount: 4,
    ingredients: { dirt: 2, stone: 2 },
  },
  {
    id: 'craft_marble',
    output: 'marble',
    outputCount: 4,
    ingredients: { stone: 3, sand: 1 },
  },
  {
    id: 'craft_steel',
    output: 'steel',
    outputCount: 2,
    ingredients: { stone: 2, gold_ore: 1 },
  },
  {
    id: 'craft_bread',
    output: 'bread',
    outputCount: 1,
    ingredients: { wheat: 2 },
  },
];

export function canCraft(recipe, inventory) {
  if (inventory.isCreative) return true;
  return Object.entries(recipe.ingredients).every(
    ([itemId, req]) => (inventory.items[itemId] || 0) >= req
  );
}

export function performCraft(recipe, inventory) {
  if (!canCraft(recipe, inventory)) return false;
  if (!inventory.isCreative) {
    for (const [itemId, req] of Object.entries(recipe.ingredients)) {
      inventory.consumeItem(itemId, req);
    }
  }
  inventory.addItem(recipe.output, recipe.outputCount);
  soundEngine.playCraft();
  return true;
}

export function renderCraftingModal(listEl, inventory, onCrafted) {
  listEl.innerHTML = CRAFTING_RECIPES.map((recipe) => {
    const outDef = getItemDef(recipe.output);
    const available = canCraft(recipe, inventory);
    const reqText = Object.entries(recipe.ingredients)
      .map(([id, count]) => `${getItemDef(id).name} ×${count}`)
      .join(' + ');

    return `
      <div class="recipe-card">
        <div class="recipe-info" style="display:flex; align-items:center; gap:10px;">
          <span class="item-swatch" style="background:${outDef.color}">${outDef.label || ''}</span>
          <div>
            <h4>${outDef.name} (×${recipe.outputCount})</h4>
            <p class="recipe-reqs">${inventory.isCreative ? 'Kreativ rejim: Bepul' : reqText}</p>
          </div>
        </div>
        <button type="button" class="btn ${available ? 'btn-primary' : 'btn-secondary'} btn-compact craft-btn" data-recipe-id="${recipe.id}" ${available ? '' : 'disabled'}>
          Yasash
        </button>
      </div>
    `;
  }).join('');

  listEl.querySelectorAll('.craft-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const recipe = CRAFTING_RECIPES.find((r) => r.id === btn.dataset.recipeId);
      if (recipe && performCraft(recipe, inventory)) {
        onCrafted(recipe);
        renderCraftingModal(listEl, inventory, onCrafted);
      }
    });
  });
}
