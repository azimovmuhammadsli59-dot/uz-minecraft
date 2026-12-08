// Virtual Coin Shop (Skins, Block Themes, World Styles - Virtual Coins Only)

import { loadShopState, saveShopState, saveProfile } from './storage.js';

export const SHOP_ITEMS = [
  // Character Skins
  { id: 'skin_yashil', category: 'skin', title: 'Yashil Qahramon', desc: 'Standart kashfiyotchi kiyimi', price: 0, color: '#22c55e', accent: '#1e293b' },
  { id: 'skin_moviy', category: 'skin', title: 'Moviy Muhandis', desc: 'Osmon rangli futuristik kostyum', price: 80, color: '#38bdf8', accent: '#0f172a' },
  { id: 'skin_oltin', category: 'skin', title: 'Oltin Ritsar', desc: 'Qal\'a himoyachisining oltin zirhi', price: 150, color: '#f59e0b', accent: '#78350f' },
  { id: 'skin_zumrad', category: 'skin', title: 'Zümrad Ninja', desc: 'Tezkor tungi sarguzasht kiyimi', price: 220, color: '#10b981', accent: '#064e3b' },
  { id: 'skin_olov', category: 'skin', title: 'Olovli Sarguzashtchi', desc: 'Ajdarho oroli qahramoni', price: 300, color: '#ef4444', accent: '#7f1d1d' },

  // Block Texture Styles
  { id: 'tex_klassik', category: 'texture', title: 'Klassik Voxel', desc: 'Tabiiy muvozanatli blok teksturalari', price: 0, color: '#4ade80', accent: '#854d0e' },
  { id: 'tex_yorqin', category: 'texture', title: 'Yorqin Multfilm', desc: 'Toza va yorqin rangli bloklar uslubi', price: 100, color: '#facc15', accent: '#ec4899' },
  { id: 'tex_tosh', category: 'texture', title: 'Realistik Tosh', desc: 'Chuqur kontrastli me\'moriy tekstura', price: 180, color: '#94a3b8', accent: '#334155' },

  // World Themes / Decor
  { id: 'theme_tabiat', category: 'theme', title: 'Tabiiy Quyosh', desc: 'An\'anaviy kunduz va tun yorug\'ligi', price: 0, color: '#38bdf8', accent: '#22c55e' },
  { id: 'theme_oltin_shafaq', category: 'theme', title: 'Oltin Shafaq', desc: 'Issiq quyosh botishi atmosferasi', price: 140, color: '#fb923c', accent: '#f59e0b' },
  { id: 'theme_kristall', category: 'theme', title: 'Kristall Yorug\'lik', desc: 'Sehrli moviy-zümrad osmon yog\'dusi', price: 200, color: '#2dd4bf', accent: '#38bdf8' },
];

export function renderShopView({ tabsEl, gridEl, balanceEl, profile, onUpdate, notify }) {
  const shopState = loadShopState();
  balanceEl.textContent = `${profile.coins} Tanga`;

  const categories = [
    { id: 'all', label: 'Barchasi' },
    { id: 'skin', label: 'Qahramon kiyimlari' },
    { id: 'texture', label: 'Blok teksturalari' },
    { id: 'theme', label: 'Dunyo muhitlari' },
  ];

  let activeCat = tabsEl.dataset.activeCat || 'all';
  tabsEl.innerHTML = categories
    .map(
      (c) => `<button type="button" class="cat-tab ${c.id === activeCat ? 'active' : ''}" data-shop-cat="${c.id}">${c.label}</button>`
    )
    .join('');

  tabsEl.querySelectorAll('.cat-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      tabsEl.dataset.activeCat = btn.dataset.shopCat;
      renderShopView({ tabsEl, gridEl, balanceEl, profile, onUpdate, notify });
    });
  });

  const filtered = activeCat === 'all' ? SHOP_ITEMS : SHOP_ITEMS.filter((i) => i.category === activeCat);

  gridEl.innerHTML = filtered
    .map((item) => {
      const unlocked = shopState.unlocked.includes(item.id);
      const equipped =
        shopState.equippedSkin === item.id ||
        shopState.equippedTexture === item.id ||
        shopState.equippedTheme === item.id;

      let btnLabel = `${item.price} Tanga — Ochish`;
      let btnClass = 'btn-primary';
      if (equipped) {
        btnLabel = 'Tanlangan';
        btnClass = 'btn-secondary';
      } else if (unlocked) {
        btnLabel = 'Tanlash';
        btnClass = 'btn-secondary';
      }

      return `
        <article class="shop-card">
          <div class="shop-preview" style="background: linear-gradient(135deg, ${item.color}33, ${item.accent}44)">
            <div style="width: 44px; height: 44px; border-radius: 8px; background: ${item.color}; border: 3px solid ${item.accent};"></div>
          </div>
          <h3>${item.title}</h3>
          <p class="meta-line">${item.desc}</p>
          <div class="world-actions">
            <button type="button" class="btn ${btnClass} shop-action-btn" data-item-id="${item.id}" ${equipped ? 'disabled' : ''}>
              ${btnLabel}
            </button>
          </div>
        </article>
      `;
    })
    .join('');

  gridEl.querySelectorAll('.shop-action-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const item = SHOP_ITEMS.find((i) => i.id === btn.dataset.itemId);
      if (!item) return;
      const currentShop = loadShopState();
      const isUnlocked = currentShop.unlocked.includes(item.id);

      if (!isUnlocked) {
        if (profile.coins < item.price) {
          notify("Tangangiz yetarli emas! Missiyalarni bajarib tanga yig'ing.");
          return;
        }
        profile.coins -= item.price;
        currentShop.unlocked.push(item.id);
        saveProfile(profile);
        notify(`"${item.title}" ochildi!`);
      } else {
        notify(`"${item.title}" faollashtirildi!`);
      }

      if (item.category === 'skin') currentShop.equippedSkin = item.id;
      if (item.category === 'texture') currentShop.equippedTexture = item.id;
      if (item.category === 'theme') currentShop.equippedTheme = item.id;

      saveShopState(currentShop);
      onUpdate();
      renderShopView({ tabsEl, gridEl, balanceEl, profile, onUpdate, notify });
    });
  });
}
