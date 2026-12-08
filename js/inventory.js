// Inventory & Hotbar Management

import { BLOCK_DEFS } from './world-generator.js';

export const EXTRA_ITEMS = {
  wood_pickaxe: { id: 'wood_pickaxe', name: "Yog'och kirka", color: '#b47a42', isTool: true, placeable: false, label: 'K1' },
  stone_pickaxe: { id: 'stone_pickaxe', name: 'Tosh kirka', color: '#788292', isTool: true, placeable: false, label: 'K2' },
  gold_pickaxe: { id: 'gold_pickaxe', name: 'Oltin kirka', color: '#eab308', isTool: true, placeable: false, label: 'K3' },
  bread: { id: 'bread', name: 'Issiq non (Ovqat)', color: '#f59e0b', isFood: true, placeable: false, label: 'NON' },
};

export function getItemDef(id) {
  return BLOCK_DEFS[id] || EXTRA_ITEMS[id] || { id, name: id, color: '#64748b', placeable: false };
}

export function isPlaceableItem(id) {
  return Boolean(BLOCK_DEFS[id] && id !== 'water' && id !== 'lava');
}

export class InventoryManager {
  constructor(game, savedInv = null) {
    this.game = game;
    this.isCreative = game.gameMode === 'Kreativ' || game.gameMode === 'Qurilish' || game.ageGroup === '3-5';
    this.selectedSlot = 0;

    if (savedInv && Array.isArray(savedInv.hotbar)) {
      this.hotbar = savedInv.hotbar;
      this.items = savedInv.items || {};
    } else {
      this.items = {};
      if (this.isCreative) {
        this.hotbar =
          game.ageGroup === '3-5'
            ? ['rainbow_red', 'rainbow_blue', 'rainbow_yellow', 'rainbow_pink', 'grass', 'wood', 'planks', 'glass', 'flower']
            : ['grass', 'stone', 'planks', 'brick', 'glass', 'marble', 'steel', 'lantern', 'door'];
        Object.keys(BLOCK_DEFS).forEach((k) => {
          if (k !== 'water' && k !== 'lava') this.items[k] = 99;
        });
      } else {
        this.hotbar = ['wood_pickaxe', 'planks', 'stone', 'dirt', 'wood', 'lantern', 'door', 'window', 'bread'];
        this.items = {
          wood_pickaxe: 1,
          planks: 16,
          stone: 12,
          dirt: 16,
          wood: 8,
          lantern: 4,
          door: 2,
          window: 4,
          bread: 2,
        };
      }
    }
  }

  getSelectedItemId() {
    return this.hotbar[this.selectedSlot] || null;
  }

  addItem(id, count = 1) {
    if (!id) return;
    this.items[id] = (this.items[id] || 0) + count;
    // Put into an empty hotbar slot automatically if missing
    if (!this.hotbar.includes(id)) {
      const emptyIdx = this.hotbar.findIndex((s) => !s);
      if (emptyIdx >= 0) this.hotbar[emptyIdx] = id;
    }
  }

  consumeItem(id, count = 1) {
    if (this.isCreative) return true;
    if ((this.items[id] || 0) < count) return false;
    this.items[id] -= count;
    if (this.items[id] <= 0) {
      delete this.items[id];
    }
    return true;
  }

  getCount(id) {
    if (!id) return 0;
    if (this.isCreative) return '∞';
    return this.items[id] || 0;
  }

  assignHotbarSlot(slotIndex, itemId) {
    if (slotIndex < 0 || slotIndex >= 9) return;
    this.hotbar[slotIndex] = itemId;
  }

  selectSlot(index) {
    if (index >= 0 && index < 9) {
      this.selectedSlot = index;
    }
  }

  renderHotbar(hotbarEl, nameEl) {
    const activeId = this.getSelectedItemId();
    const activeDef = activeId ? getItemDef(activeId) : null;
    nameEl.textContent = activeDef ? activeDef.name : "Bo'sh qo'l";

    hotbarEl.innerHTML = Array.from({ length: 9 }, (_, i) => {
      const id = this.hotbar[i];
      const def = id ? getItemDef(id) : null;
      const count = id ? this.getCount(id) : '';
      const active = i === this.selectedSlot ? 'active' : '';
      return `
        <button type="button" class="hotbar-slot ${active}" data-slot="${i}" title="${def ? def.name : "Bo'sh"}">
          <span class="slot-key">${i + 1}</span>
          ${
            def
              ? `<span class="item-swatch" style="background:${def.color}">${def.label || ''}</span>`
              : ''
          }
          ${count ? `<span class="slot-count">${count}</span>` : ''}
        </button>
      `;
    }).join('');

    hotbarEl.querySelectorAll('.hotbar-slot').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectSlot(Number(btn.dataset.slot));
        this.renderHotbar(hotbarEl, nameEl);
      });
    });
  }

  renderInventoryModal(gridEl, hotbarPreviewEl, onChanged) {
    const allIds = Object.keys(this.items).filter((id) => this.isCreative || this.items[id] > 0);
    if (allIds.length === 0) {
      gridEl.innerHTML = `<p class="meta-line">Sumkangiz hozircha bo'sh. Bloklarni buzib resurs yig'ing!</p>`;
    } else {
      gridEl.innerHTML = allIds
        .map((id) => {
          const def = getItemDef(id);
          const count = this.getCount(id);
          const isSelected = this.getSelectedItemId() === id ? 'selected' : '';
          return `
            <button type="button" class="inv-item-btn ${isSelected}" data-item-id="${id}">
              <span class="item-swatch" style="background:${def.color}">${def.label || ''}</span>
              <span class="inv-item-name">${def.name}</span>
              <span class="inv-item-count tabular-nums">${count}</span>
            </button>
          `;
        })
        .join('');
    }

    gridEl.querySelectorAll('.inv-item-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.assignHotbarSlot(this.selectedSlot, btn.dataset.itemId);
        onChanged();
        this.renderInventoryModal(gridEl, hotbarPreviewEl, onChanged);
      });
    });

    hotbarPreviewEl.innerHTML = Array.from({ length: 9 }, (_, i) => {
      const id = this.hotbar[i];
      const def = id ? getItemDef(id) : null;
      return `
        <button type="button" class="hotbar-slot ${i === this.selectedSlot ? 'active' : ''}" data-prev-slot="${i}">
          <span class="slot-key">${i + 1}</span>
          ${def ? `<span class="item-swatch" style="background:${def.color}">${def.label || ''}</span>` : ''}
        </button>
      `;
    }).join('');

    hotbarPreviewEl.querySelectorAll('.hotbar-slot').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectSlot(Number(btn.dataset.prevSlot));
        onChanged();
        this.renderInventoryModal(gridEl, hotbarPreviewEl, onChanged);
      });
    });
  }

  serialize() {
    return {
      hotbar: [...this.hotbar],
      items: { ...this.items },
    };
  }
}
