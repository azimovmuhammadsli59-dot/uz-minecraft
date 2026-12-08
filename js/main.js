// UZ BLOCK GAMES — Main Application Orchestrator

import * as THREE from 'three';
import { initOnboarding, AGE_GROUPS } from './auth.js';
import { GAMES, GAME_CATEGORIES, renderGameThumbnail } from './games.js';
import {
  loadProfile,
  saveProfile,
  loadSettings,
  saveSettings,
  loadShopState,
  loadWorldsMeta,
  saveWorldData,
  loadWorldData,
  deleteWorldData,
  exportWorldToJson,
  importWorldFromFile,
} from './storage.js';
import { soundEngine } from './audio.js';
import { evaluateAchievements, renderProfileView } from './profile.js';
import { renderShopView } from './shop.js';
import { VoxelEngine } from './voxel-engine.js';
import { PlayerController } from './player.js';
import { InventoryManager, getItemDef, isPlaceableItem } from './inventory.js';
import { renderCraftingModal } from './crafting.js';
import { InputControls } from './controls.js';

// ==========================================================
// Lightweight 3D Voxel Portal Background Diorama
// ==========================================================
class PortalBackground3D {
  constructor(container) {
    this.container = container;
    this.active = true;
    this.frameId = 0;

    try {
      this.scene = new THREE.Scene();
      this.camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.1, 100);
      this.camera.position.set(0, 4.5, 13);
      this.camera.lookAt(0, 0, 0);

      this.renderer = new THREE.WebGLRenderer({ alpha: true, antialias: false, powerPreference: 'low-power' });
      this.renderer.setSize(window.innerWidth, window.innerHeight);
      this.renderer.setPixelRatio(1);
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
      this.container.appendChild(this.renderer.domElement);

      this.scene.add(new THREE.HemisphereLight('#7dd3fc', '#0f172a', 1.1));
      const key = new THREE.DirectionalLight('#fde047', 1.2);
      key.position.set(6, 10, 8);
      this.scene.add(key);

      const palette = ['#22c55e', '#38bdf8', '#f59e0b', '#10b981', '#0ea5e9'];
      const geo = new THREE.BoxGeometry(1, 1, 1);
      this.cubes = [];
      for (let i = 0; i < 22; i++) {
        const mat = new THREE.MeshStandardMaterial({
          color: palette[i % palette.length],
          roughness: 0.65,
          metalness: 0.1,
        });
        const m = new THREE.Mesh(geo, mat);
        m.position.set((Math.random() - 0.5) * 18, (Math.random() - 0.5) * 9, (Math.random() - 0.5) * 8 - 2);
        const s = 0.55 + Math.random() * 0.9;
        m.scale.set(s, s, s);
        m.userData = {
          baseY: m.position.y,
          speed: 0.4 + Math.random() * 0.6,
          phase: Math.random() * Math.PI * 2,
        };
        this.scene.add(m);
        this.cubes.push(m);
      }

      window.addEventListener('resize', () => {
        if (!this.renderer) return;
        this.camera.aspect = window.innerWidth / window.innerHeight;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(window.innerWidth, window.innerHeight);
      });

      this.renderOnceAndAnimate();
    } catch {
      // Fallback if WebGL unavailable on background
    }
  }

  setActive(flag) {
    this.active = flag;
    this.container.style.display = flag ? 'block' : 'none';
    if (flag && !this.frameId) this.renderOnceAndAnimate();
  }

  renderOnceAndAnimate() {
    if (!this.renderer || !this.active) {
      this.frameId = 0;
      return;
    }
    const t = performance.now() * 0.001;
    for (const c of this.cubes) {
      c.position.y = c.userData.baseY + Math.sin(t * c.userData.speed + c.userData.phase) * 0.45;
      c.rotation.x += 0.004;
      c.rotation.y += 0.006;
    }
    this.renderer.render(this.scene, this.camera);
    this.frameId = window.setTimeout(() => requestAnimationFrame(() => this.renderOnceAndAnimate()), 45);
  }
}

// ==========================================================
// Global Application State
// ==========================================================
const state = {
  profile: loadProfile(),
  settings: loadSettings(),
  navTab: 'home', // home | all | new | popular | favorites | worlds | shop | profile | settings
  categoryFilter: "Barcha o'yinlar",
  searchQuery: '',
  showAllAgesInAllTab: false,
  activeGameSession: null,
};

let bg3d = null;

function showPortalToast(msg) {
  const el = document.getElementById('portal-toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(showPortalToast._t);
  showPortalToast._t = setTimeout(() => el.classList.add('hidden'), 3200);
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// ==========================================================
// Portal Rendering & Navigation
// ==========================================================
function showPortal() {
  const portalShell = document.getElementById('portal-shell');
  const welcome = document.getElementById('welcome-screen');
  welcome.classList.add('hidden');
  portalShell.classList.remove('hidden');
  bg3d?.setActive(true);
  soundEngine.configure(state.settings);
  refreshHeaderAndHero();
  switchNav(state.navTab);
}

function refreshHeaderAndHero() {
  const p = state.profile;
  if (!p) return;
  const ageInfo = AGE_GROUPS.find((a) => a.id === p.ageGroup) || AGE_GROUPS[1];
  const worldsCount = loadWorldsMeta().length;

  document.getElementById('header-coins').textContent = String(p.coins);
  document.getElementById('header-player-name').textContent = p.name;
  document.getElementById('hero-greeting').textContent = `Xush kelibsiz, ${p.name}!`;
  document.getElementById('hero-age-meta').textContent = `${ageInfo.title} · ${ageInfo.subtitle} · 10 ta maxsus 3D o'yin`;

  document.getElementById('hero-stats-strip').innerHTML = `
    <div class="hero-stat-item">
      <span class="hero-stat-value tabular-nums">${p.coins}</span>
      <span class="hero-stat-label">Virtual tangalar</span>
    </div>
    <div class="hero-stat-item">
      <span class="hero-stat-value tabular-nums">${p.stats.gamesPlayed}</span>
      <span class="hero-stat-label">O'ynalgan o'yinlar</span>
    </div>
    <div class="hero-stat-item">
      <span class="hero-stat-value tabular-nums">${worldsCount}</span>
      <span class="hero-stat-label">Saqlangan dunyolar</span>
    </div>
    <div class="hero-stat-item">
      <span class="hero-stat-value tabular-nums">${p.stats.missionsCompleted}</span>
      <span class="hero-stat-label">Bajarilgan missiyalar</span>
    </div>
  `;
}

function switchNav(tab) {
  state.navTab = tab;

  document.querySelectorAll('.nav-link, .mobile-nav-item').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.nav === tab);
  });
  document.getElementById('mobile-nav-drawer').classList.add('hidden');
  document.getElementById('mobile-menu-toggle').setAttribute('aria-expanded', 'false');

  const views = ['view-games', 'view-worlds', 'view-shop', 'view-profile', 'view-settings'];
  views.forEach((v) => document.getElementById(v).classList.add('hidden'));

  if (tab === 'worlds') {
    document.getElementById('view-worlds').classList.remove('hidden');
    renderWorldsView();
  } else if (tab === 'shop') {
    document.getElementById('view-shop').classList.remove('hidden');
    renderShopView({
      tabsEl: document.getElementById('shop-tabs'),
      gridEl: document.getElementById('shop-grid'),
      balanceEl: document.getElementById('shop-coins-balance'),
      profile: state.profile,
      onUpdate: refreshHeaderAndHero,
      notify: showPortalToast,
    });
  } else if (tab === 'profile') {
    document.getElementById('view-profile').classList.remove('hidden');
    openProfileView();
  } else if (tab === 'settings') {
    document.getElementById('view-settings').classList.remove('hidden');
    renderSettingsView();
  } else {
    document.getElementById('view-games').classList.remove('hidden');
    renderGamesCatalog();
  }
}

function openProfileView() {
  renderProfileView(document.getElementById('profile-content'), state.profile, GAMES, {
    onProfileUpdated: (updated) => {
      state.profile = updated;
      refreshHeaderAndHero();
      showPortalToast("Profil ma'lumotlari saqlandi!");
      openProfileView();
    },
    onOpenOnboarding: reopenOnboarding,
    onLaunchGame: (id) => startGameById(id),
  });
}

function reopenOnboarding() {
  document.getElementById('portal-shell').classList.add('hidden');
  initOnboarding({
    existingProfile: state.profile,
    onComplete: (updated) => {
      state.profile = updated;
      showPortal();
      showPortalToast(`Yosh toifasi yangilandi: ${updated.ageGroup} yosh`);
    },
  });
}

function renderGamesCatalog() {
  const p = state.profile;
  const ageGames = GAMES.filter((g) => g.ageGroup === p.ageGroup);

  let pool = ageGames;
  let sectionTitle = `Sizning yoshingiz (${p.ageGroup} yosh) uchun o'yinlar`;

  if (state.navTab === 'new') {
    pool = ageGames.filter((g) => g.isNew);
    sectionTitle = "Yangi o'yinlar";
  } else if (state.navTab === 'popular') {
    pool = ageGames.filter((g) => g.isPopular);
    sectionTitle = "Mashhur o'yinlar";
  } else if (state.navTab === 'favorites') {
    pool = GAMES.filter((g) => p.favorites.includes(g.id));
    sectionTitle = "Sevimli o'yinlaringiz";
  } else if (state.navTab === 'all') {
    pool = state.showAllAgesInAllTab ? GAMES : ageGames;
    sectionTitle = state.showAllAgesInAllTab
      ? "Barcha 40 ta 3D sandbox o'yinlar"
      : `Barcha o'yinlar (${p.ageGroup} yosh toifasi)`;
  }

  if (state.categoryFilter !== "Barcha o'yinlar") {
    pool = pool.filter((g) => g.category === state.categoryFilter);
  }

  if (state.searchQuery.trim()) {
    const q = state.searchQuery.trim().toLowerCase();
    pool = pool.filter(
      (g) => g.title.toLowerCase().includes(q) || g.desc.toLowerCase().includes(q) || g.gameMode.toLowerCase().includes(q)
    );
  }

  // Category Tabs
  const catContainer = document.getElementById('category-tabs');
  catContainer.innerHTML = GAME_CATEGORIES.map(
    (cat) => `<button type="button" class="cat-tab ${cat === state.categoryFilter ? 'active' : ''}" data-cat="${escapeHtml(cat)}">${escapeHtml(cat)}</button>`
  ).join('');

  if (state.navTab === 'all') {
    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.className = `cat-tab ${state.showAllAgesInAllTab ? 'active' : ''}`;
    toggleBtn.textContent = state.showAllAgesInAllTab ? 'Faqat mening yoshim (10)' : "Barcha 40 o'yinni ko'rish";
    toggleBtn.addEventListener('click', () => {
      state.showAllAgesInAllTab = !state.showAllAgesInAllTab;
      renderGamesCatalog();
    });
    catContainer.appendChild(toggleBtn);
  }

  catContainer.querySelectorAll('.cat-tab[data-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.categoryFilter = btn.dataset.cat;
      renderGamesCatalog();
    });
  });

  document.getElementById('catalog-section-title').textContent = sectionTitle;
  document.getElementById('catalog-count-label').textContent = `${pool.length} ta o'yin`;

  const grid = document.getElementById('games-grid');
  const empty = document.getElementById('games-empty-state');

  if (pool.length === 0) {
    grid.innerHTML = '';
    empty.classList.remove('hidden');
    return;
  }

  empty.classList.add('hidden');
  grid.innerHTML = pool
    .map((game) => {
      const isFav = p.favorites.includes(game.id);
      return `
        <article class="game-card" data-game-id="${game.id}">
          <div class="game-card-thumb">
            ${renderGameThumbnail(game)}
            <button type="button" class="fav-toggle-btn ${isFav ? 'active' : ''}" data-fav-id="${game.id}" aria-label="Sevimlilarga qo'shish" title="Sevimli">
              ${isFav ? '♥' : '♡'}
            </button>
          </div>
          <div class="game-card-body">
            <div class="game-card-meta">
              <span>${escapeHtml(game.category)}</span>
              <span aria-hidden="true"> · </span>
              <span>${escapeHtml(game.gameMode)}</span>
              <span aria-hidden="true"> · </span>
              <span>${escapeHtml(game.difficulty)}</span>
            </div>
            <h3 class="game-card-title">${escapeHtml(game.title)}</h3>
            <p class="game-card-desc">${escapeHtml(game.desc)}</p>
            <div class="game-card-footer">
              <span class="game-card-reward tabular-nums">+${game.rewardCoins} Tanga</span>
              <button type="button" class="btn btn-primary btn-compact play-game-btn" data-play-id="${game.id}">
                O'ynash
              </button>
            </div>
          </div>
        </article>
      `;
    })
    .join('');

  grid.querySelectorAll('.fav-toggle-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = btn.dataset.favId;
      const idx = state.profile.favorites.indexOf(id);
      if (idx >= 0) {
        state.profile.favorites.splice(idx, 1);
        showPortalToast("Sevimlilardan olib tashlandi");
      } else {
        state.profile.favorites.push(id);
        showPortalToast("Sevimlilarga qo'shildi!");
      }
      saveProfile(state.profile);
      renderGamesCatalog();
    });
  });

  grid.querySelectorAll('.play-game-btn').forEach((btn) => {
    btn.addEventListener('click', () => startGameById(btn.dataset.playId));
  });
}

// ==========================================================
// My Worlds View
// ==========================================================
function renderWorldsView() {
  const metas = loadWorldsMeta();
  const grid = document.getElementById('worlds-grid');

  if (metas.length === 0) {
    grid.innerHTML = `
      <div class="empty-state" style="grid-column: 1 / -1;">
        <h3>Hali saqlangan dunyolar yo'q</h3>
        <p>Istalgan 3D o'yinni ochib "Saqlash" tugmasini bosing yoki yangi dunyo yarating.</p>
      </div>
    `;
    return;
  }

  grid.innerHTML = metas
    .map((m) => {
      const dateStr = new Date(m.updatedAt).toLocaleDateString('uz-UZ');
      return `
        <article class="world-card">
          <div class="game-card-meta">
            <span>${escapeHtml(m.gameTitle)}</span>
            <span aria-hidden="true"> · </span>
            <span>${escapeHtml(m.mode)}</span>
            <span aria-hidden="true"> · </span>
            <span>${dateStr}</span>
          </div>
          <h3>${escapeHtml(m.name)}</h3>
          <p class="meta-line tabular-nums">${m.blockEditsCount || 0} ta o'zgartirilgan blok</p>
          <div class="world-actions">
            <button type="button" class="btn btn-primary btn-compact load-world-btn" data-world-id="${m.id}">Yuklash</button>
            <button type="button" class="btn btn-secondary btn-compact export-world-btn" data-world-id="${m.id}">Eksport</button>
            <button type="button" class="btn btn-danger btn-compact delete-world-btn" data-world-id="${m.id}">O'chirish</button>
          </div>
        </article>
      `;
    })
    .join('');

  grid.querySelectorAll('.load-world-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const saved = await loadWorldData(btn.dataset.worldId);
      if (!saved) {
        showPortalToast("Dunyo ma'lumotlari topilmadi.");
        return;
      }
      const game = GAMES.find((g) => g.id === saved.gameId) || GAMES[0];
      launchGameSession({ ...game, gameMode: saved.mode || game.gameMode }, saved);
    });
  });

  grid.querySelectorAll('.export-world-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const ok = await exportWorldToJson(btn.dataset.worldId);
      showPortalToast(ok ? 'Dunyo fayli eksport qilindi!' : 'Eksport qilishda xatolik');
    });
  });

  grid.querySelectorAll('.delete-world-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await deleteWorldData(btn.dataset.worldId);
      renderWorldsView();
      refreshHeaderAndHero();
      showPortalToast("Dunyo o'chirildi");
    });
  });
}

// ==========================================================
// Settings View
// ==========================================================
function renderSettingsView() {
  const s = state.settings;
  const container = document.getElementById('settings-content');

  container.innerHTML = `
    <div class="settings-card">
      <h2>Ovoz va Musiqa</h2>
      <div class="setting-row">
        <div>
          <strong>O'yin ovozlari (SFX)</strong>
          <p class="meta-line" style="margin:0;">Blok sindirish, qo'yish, qadam va tanga tovushlari</p>
        </div>
        <button type="button" id="set-sound-btn" class="btn ${s.soundEnabled ? 'btn-primary' : 'btn-secondary'} btn-compact">
          ${s.soundEnabled ? 'Yoqilgan' : "O'chirilgan"}
        </button>
      </div>
      <div class="setting-row">
        <div>
          <strong>Fon musiqasi</strong>
          <p class="meta-line" style="margin:0;">Tinchlantiruvchi o'yin musiqasi</p>
        </div>
        <button type="button" id="set-music-btn" class="btn ${s.musicEnabled ? 'btn-primary' : 'btn-secondary'} btn-compact">
          ${s.musicEnabled ? 'Yoqilgan' : "O'chirilgan"}
        </button>
      </div>
    </div>

    <div class="settings-card">
      <h2>3D Grafika va Boshqaruv</h2>
      <div class="setting-row">
        <div>
          <strong>Grafika sifati</strong>
          <p class="meta-line" style="margin:0;">Kuchsiz qurilmalar uchun "Past" ni tanlang</p>
        </div>
        <select id="set-graphics-select" style="padding:8px 12px; background:var(--bg-canvas); border:1px solid var(--border-strong); border-radius:8px;">
          <option value="low" ${s.graphicsQuality === 'low' ? 'selected' : ''}>Past (Tezkor)</option>
          <option value="medium" ${s.graphicsQuality === 'medium' ? 'selected' : ''}>O'rta (Tavsiya)</option>
          <option value="high" ${s.graphicsQuality === 'high' ? 'selected' : ''}>Yuqori (Soyalar)</option>
        </select>
      </div>
      <div class="setting-row">
        <div>
          <strong>Mobil sensorli tugmalar</strong>
          <p class="meta-line" style="margin:0;">Ekrandagi virtual joystik va tugmalar</p>
        </div>
        <select id="set-mobile-select" style="padding:8px 12px; background:var(--bg-canvas); border:1px solid var(--border-strong); border-radius:8px;">
          <option value="auto" ${s.mobileControlsMode === 'auto' ? 'selected' : ''}>Avtomatik</option>
          <option value="on" ${s.mobileControlsMode === 'on' ? 'selected' : ''}>Doim yoqilgan</option>
          <option value="off" ${s.mobileControlsMode === 'off' ? 'selected' : ''}>O'chirilgan</option>
        </select>
      </div>
      <div class="setting-row">
        <div>
          <strong>Sichqoncha sezgirligi</strong>
          <p class="meta-line" style="margin:0;">Kamera burilish tezligi: <span id="sens-val">${s.mouseSensitivity.toFixed(1)}x</span></p>
        </div>
        <input id="set-sens-range" type="range" min="0.5" max="2.0" step="0.1" value="${s.mouseSensitivity}" />
      </div>
    </div>
  `;

  container.querySelector('#set-sound-btn').addEventListener('click', () => {
    state.settings.soundEnabled = !state.settings.soundEnabled;
    saveSettings(state.settings);
    soundEngine.configure(state.settings);
    renderSettingsView();
  });

  container.querySelector('#set-music-btn').addEventListener('click', () => {
    state.settings.musicEnabled = !state.settings.musicEnabled;
    soundEngine.ensureContext();
    saveSettings(state.settings);
    soundEngine.configure(state.settings);
    renderSettingsView();
  });

  container.querySelector('#set-graphics-select').addEventListener('change', (e) => {
    state.settings.graphicsQuality = e.target.value;
    saveSettings(state.settings);
    showPortalToast('Grafika sifati saqlandi!');
  });

  container.querySelector('#set-mobile-select').addEventListener('change', (e) => {
    state.settings.mobileControlsMode = e.target.value;
    saveSettings(state.settings);
    showPortalToast('Boshqaruv sozlamasi saqlandi!');
  });

  container.querySelector('#set-sens-range').addEventListener('input', (e) => {
    state.settings.mouseSensitivity = Number(e.target.value);
    container.querySelector('#sens-val').textContent = `${state.settings.mouseSensitivity.toFixed(1)}x`;
    saveSettings(state.settings);
  });
}

// ==========================================================
// Playable 3D Game Session Manager
// ==========================================================
function startGameById(gameId) {
  const game = GAMES.find((g) => g.id === gameId);
  if (!game) return;
  launchGameSession(game, null);
}

function launchGameSession(game, savedWorld = null) {
  // Cleanup any previous session
  exitActiveGameSession(false);

  soundEngine.ensureContext();
  soundEngine.configure(state.settings);
  bg3d?.setActive(false);

  document.getElementById('portal-shell').classList.add('hidden');
  const viewport = document.getElementById('game-viewport');
  viewport.classList.remove('hidden');

  // Update player stats
  state.profile.stats.gamesPlayed += 1;
  saveProfile(state.profile);
  const newAchs = evaluateAchievements(state.profile);

  const worldId = savedWorld?.id || `world_${game.id}_${Date.now()}`;
  const worldName = savedWorld?.name || game.title;

  const sessionMetrics = savedWorld?.metrics || { placed: 0, broken: 0, crafted: 0, distance: 0 };
  const completedMissions = new Set(savedWorld?.completedMissions || []);

  const showGameToast = (text) => {
    const area = document.getElementById('hud-toast-area');
    const div = document.createElement('div');
    div.className = 'hud-toast';
    div.textContent = text;
    area.appendChild(div);
    setTimeout(() => div.remove(), 3000);
  };

  newAchs.forEach((a) => showGameToast(`Yutuq ochildi: ${a.title} (+${a.reward} Tanga)`));

  const shopState = loadShopState();
  const inventory = new InventoryManager(game, savedWorld?.inventory || null);

  let engine = null;
  let player = null;
  let controls = null;

  const checkMissions = () => {
    const listEl = document.getElementById('hud-missions-list');
    listEl.innerHTML = game.missions
      .map((m) => {
        const val = Math.min(m.target, sessionMetrics[m.metric] || 0);
        const done = completedMissions.has(m.id) || val >= m.target;
        if (done && !completedMissions.has(m.id)) {
          completedMissions.add(m.id);
          state.profile.coins += m.reward;
          state.profile.stats.missionsCompleted += 1;
          saveProfile(state.profile);
          soundEngine.playCoin();
          showGameToast(`Missiya bajarildi! +${m.reward} Tanga`);
          evaluateAchievements(state.profile).forEach((a) =>
            showGameToast(`Yutuq: ${a.title} (+${a.reward} Tanga)`)
          );
        }
        return `<li class="${done ? 'done' : ''}"><span>${escapeHtml(m.label)}</span><span class="tabular-nums">${val}/${m.target}</span></li>`;
      })
      .join('');
    document.getElementById('hud-coins-val').textContent = String(state.profile.coins);
  };

  engine = new VoxelEngine({
    mountEl: document.getElementById('game-canvas-mount'),
    game,
    settings: state.settings,
    shopState,
    savedWorld,
    onEvent: (evt, payload) => {
      if (evt === 'break') {
        sessionMetrics.broken += 1;
        state.profile.stats.blocksBroken += 1;
        inventory.addItem(payload.id, 1);
        refreshHotbarUI();
        checkMissions();
      } else if (evt === 'place') {
        sessionMetrics.placed += 1;
        state.profile.stats.blocksPlaced += 1;
        if (state.profile.stats.blocksPlaced % 10 === 0) {
          state.profile.coins += 5;
          saveProfile(state.profile);
        }
        checkMissions();
      } else if (evt === 'damage') {
        player?.applyDamage(payload.amount);
      }
    },
  });

  player = new PlayerController({
    engine,
    game,
    shopState,
    savedWorld,
    onDistance: (meters) => {
      sessionMetrics.distance += meters;
      checkMissions();
    },
    onDamage: (type) => {
      if (type === 'respawn') {
        showGameToast('Siz boshlang\'ich nuqtaga qaytarildingiz!');
      }
    },
  });

  const hotbarEl = document.getElementById('hud-hotbar');
  const selectedNameEl = document.getElementById('hud-selected-item-name');
  const refreshHotbarUI = () => inventory.renderHotbar(hotbarEl, selectedNameEl);

  const invModal = document.getElementById('inventory-modal');
  const pauseModal = document.getElementById('pause-modal');
  invModal.classList.add('hidden');
  pauseModal.classList.add('hidden');

  const syncControlLock = () => {
    const anyModal = !invModal.classList.contains('hidden') || !pauseModal.classList.contains('hidden');
    engine.paused = !pauseModal.classList.contains('hidden');
    controls.enabled = !anyModal;
    if (anyModal && document.pointerLockElement && document.exitPointerLock) {
      document.exitPointerLock();
    }
  };

  const openInventoryModal = (tab = 'inventory') => {
    if (!pauseModal.classList.contains('hidden')) return;
    const isHidden = invModal.classList.contains('hidden');
    if (isHidden) {
      invModal.classList.remove('hidden');
      switchInvModalTab(tab);
    } else {
      invModal.classList.add('hidden');
    }
    syncControlLock();
  };

  const switchInvModalTab = (tab) => {
    const isInv = tab === 'inventory';
    document.getElementById('tab-inventory-btn').classList.toggle('active', isInv);
    document.getElementById('tab-crafting-btn').classList.toggle('active', !isInv);
    document.getElementById('inventory-tab-panel').classList.toggle('hidden', !isInv);
    document.getElementById('crafting-tab-panel').classList.toggle('hidden', isInv);

    if (isInv) {
      inventory.renderInventoryModal(
        document.getElementById('inventory-grid'),
        document.getElementById('inventory-hotbar-slots'),
        refreshHotbarUI
      );
    } else {
      renderCraftingModal(document.getElementById('crafting-recipes-list'), inventory, (recipe) => {
        sessionMetrics.crafted += 1;
        state.profile.stats.itemsCrafted += 1;
        saveProfile(state.profile);
        refreshHotbarUI();
        checkMissions();
        showGameToast(`${getItemDef(recipe.output).name} yasaldi!`);
      });
    }
  };

  const togglePauseModal = () => {
    if (!invModal.classList.contains('hidden')) {
      invModal.classList.add('hidden');
      syncControlLock();
      return;
    }
    pauseModal.classList.toggle('hidden');
    document.getElementById('pause-game-subtitle').textContent = `${game.title} · ${game.gameMode} rejimi`;
    document.getElementById('pause-sound-btn').textContent = `Ovoz: ${state.settings.soundEnabled ? 'Yoqilgan' : "O'chirilgan"}`;
    syncControlLock();
  };

  controls = new InputControls({
    canvas: engine.renderer.domElement,
    player,
    settings: state.settings,
    onPrimaryAction: () => {
      const hit = engine.raycastVoxel(player.position, player.yaw, player.pitch);
      if (hit) {
        engine.breakBlockAt(hit.hit.x, hit.hit.y, hit.hit.z);
      }
    },
    onSecondaryAction: () => {
      const selectedId = inventory.getSelectedItemId();
      if (!selectedId) return;
      if (selectedId === 'bread') {
        if (inventory.consumeItem('bread', 1)) {
          player.eatFood(35, 20);
          refreshHotbarUI();
          showGameToast("Issiq non yedingiz! (+Quvvat)");
        }
        return;
      }
      if (!isPlaceableItem(selectedId)) return;
      const hit = engine.raycastVoxel(player.position, player.yaw, player.pitch);
      if (hit && inventory.consumeItem(selectedId, 1)) {
        const ok = engine.placeBlockAt(hit.place.x, hit.place.y, hit.place.z, selectedId, player.position);
        if (!ok) {
          inventory.addItem(selectedId, 1);
        }
        refreshHotbarUI();
      }
    },
    onToggleInventory: () => openInventoryModal('inventory'),
    onTogglePause: () => togglePauseModal(),
    onToggleCamera: () => {
      const is3rd = player.toggleCameraView();
      showGameToast(is3rd ? '3-shaxs kamerasi' : '1-shaxs kamerasi');
    },
    onSelectSlot: (idx) => {
      inventory.selectSlot(idx);
      refreshHotbarUI();
    },
  });

  // HUD Initial Values
  document.getElementById('hud-game-title').textContent = game.title;
  document.getElementById('hud-game-mode').textContent = `${game.gameMode} rejimi`;
  const weatherLabels = { clear: 'Ochiq', rain: "Yomg'ir", snow: 'Qor', none: "Yer osti" };
  document.getElementById('hud-weather-label').textContent = weatherLabels[game.weather] || 'Ochiq';

  const survivalBars = document.getElementById('hud-survival-bars');
  survivalBars.style.display = game.gameMode === 'Kreativ' || game.ageGroup === '3-5' ? 'none' : 'flex';

  refreshHotbarUI();
  checkMissions();

  const saveCurrentWorld = async () => {
    const isNewSave = !loadWorldsMeta().some((m) => m.id === worldId);
    await saveWorldData({
      id: worldId,
      name: worldName,
      gameId: game.id,
      gameTitle: game.title,
      mode: game.gameMode,
      ageGroup: game.ageGroup,
      edits: engine.world.edits,
      playerPos: { x: player.position.x, y: player.position.y, z: player.position.z },
      playerYaw: player.yaw,
      health: player.health,
      hunger: player.hunger,
      timeOfDay: engine.timeOfDay,
      inventory: inventory.serialize(),
      metrics: sessionMetrics,
      completedMissions: [...completedMissions],
    });
    if (isNewSave) {
      state.profile.stats.worldsCreated += 1;
      saveProfile(state.profile);
      evaluateAchievements(state.profile);
    }
    showGameToast('Dunyo muvaffaqiyatli saqlandi!');
  };

  // Wire HUD Buttons cleanly
  document.getElementById('hud-pause-btn').onclick = togglePauseModal;
  document.getElementById('hud-camera-btn').onclick = () => {
    const is3rd = player.toggleCameraView();
    showGameToast(is3rd ? '3-shaxs kamerasi' : '1-shaxs kamerasi');
  };
  document.getElementById('hud-inventory-btn').onclick = () => openInventoryModal('inventory');
  document.getElementById('hud-save-world-btn').onclick = saveCurrentWorld;

  document.getElementById('tab-inventory-btn').onclick = () => switchInvModalTab('inventory');
  document.getElementById('tab-crafting-btn').onclick = () => switchInvModalTab('crafting');
  document.getElementById('close-inventory-btn').onclick = () => {
    invModal.classList.add('hidden');
    syncControlLock();
  };

  document.getElementById('pause-resume-btn').onclick = togglePauseModal;
  document.getElementById('pause-save-btn').onclick = saveCurrentWorld;
  document.getElementById('pause-restart-btn').onclick = () => launchGameSession(game, null);
  document.getElementById('pause-sound-btn').onclick = () => {
    state.settings.soundEnabled = !state.settings.soundEnabled;
    saveSettings(state.settings);
    soundEngine.configure(state.settings);
    document.getElementById('pause-sound-btn').textContent = `Ovoz: ${state.settings.soundEnabled ? 'Yoqilgan' : "O'chirilgan"}`;
  };
  document.getElementById('pause-exit-btn').onclick = () => exitActiveGameSession(true);

  const missionsList = document.getElementById('hud-missions-list');
  document.getElementById('toggle-missions-btn').onclick = () => {
    missionsList.classList.toggle('hidden');
  };

  // Start Game Loop
  let uiHudTimer = 0;
  engine.startLoop((dt) => {
    const moveInput = controls.enabled ? controls.getMoveInput() : { moveX: 0, moveZ: 0, jump: false, sprint: false };
    player.update(dt, moveInput);
    engine.updateAtmosphere(dt, player.position);

    // Update target voxel wireframe box
    const rayHit = engine.raycastVoxel(player.position, player.yaw, player.pitch);
    if (rayHit && engine.targetBox) {
      engine.targetBox.visible = true;
      engine.targetBox.position.set(rayHit.hit.x + 0.5, rayHit.hit.y + 0.5, rayHit.hit.z + 0.5);
    } else if (engine.targetBox) {
      engine.targetBox.visible = false;
    }

    uiHudTimer += dt;
    if (uiHudTimer > 0.15) {
      uiHudTimer = 0;
      document.getElementById('hud-coords-label').textContent = `${Math.floor(player.position.x)}, ${Math.floor(player.position.y)}, ${Math.floor(player.position.z)}`;
      const hour = Math.floor(((engine.timeOfDay + 0.25) % 1) * 24);
      const isNight = hour < 6 || hour >= 19;
      document.getElementById('hud-time-label').textContent = `${isNight ? 'Tun' : 'Kun'} · ${String(hour).padStart(2, '0')}:00`;
      document.getElementById('hud-health-fill').style.width = `${Math.round(player.health)}%`;
      document.getElementById('hud-health-val').textContent = String(Math.round(player.health));
      document.getElementById('hud-hunger-fill').style.width = `${Math.round(player.hunger)}%`;
      document.getElementById('hud-hunger-val').textContent = String(Math.round(player.hunger));
    }
  });

  state.activeGameSession = {
    dispose: () => {
      controls?.dispose();
      engine?.dispose();
    },
  };
}

function exitActiveGameSession(returnToPortal = true) {
  if (state.activeGameSession) {
    state.activeGameSession.dispose();
    state.activeGameSession = null;
  }
  document.getElementById('game-viewport').classList.add('hidden');
  document.getElementById('inventory-modal').classList.add('hidden');
  document.getElementById('pause-modal').classList.add('hidden');
  if (returnToPortal) {
    showPortal();
  }
}

// ==========================================================
// Portal Event Bindings & Bootstrap
// ==========================================================
function bindPortalEvents() {
  document.querySelectorAll('[data-nav]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.preventDefault();
      switchNav(el.dataset.nav);
    });
  });

  const mobileToggle = document.getElementById('mobile-menu-toggle');
  const mobileDrawer = document.getElementById('mobile-nav-drawer');
  mobileToggle.addEventListener('click', () => {
    const isHidden = mobileDrawer.classList.toggle('hidden');
    mobileToggle.setAttribute('aria-expanded', String(!isHidden));
  });

  const searchInput = document.getElementById('game-search-input');
  const clearSearchBtn = document.getElementById('clear-search-btn');
  searchInput.addEventListener('input', () => {
    state.searchQuery = searchInput.value;
    clearSearchBtn.classList.toggle('hidden', !state.searchQuery);
    renderGamesCatalog();
  });

  clearSearchBtn.addEventListener('click', () => {
    searchInput.value = '';
    state.searchQuery = '';
    clearSearchBtn.classList.add('hidden');
    renderGamesCatalog();
  });

  document.getElementById('reset-filters-btn').addEventListener('click', () => {
    searchInput.value = '';
    state.searchQuery = '';
    state.categoryFilter = "Barcha o'yinlar";
    clearSearchBtn.classList.add('hidden');
    renderGamesCatalog();
  });

  document.getElementById('hero-quick-play-btn').addEventListener('click', () => {
    const ageGames = GAMES.filter((g) => g.ageGroup === state.profile.ageGroup);
    if (ageGames.length > 0) startGameById(ageGames[0].id);
  });

  // New World Modal
  const newWorldModal = document.getElementById('new-world-modal');
  const gameSelect = document.getElementById('new-world-game-select');
  document.getElementById('create-custom-world-btn').addEventListener('click', () => {
    const ageGames = GAMES.filter((g) => g.ageGroup === state.profile.ageGroup);
    gameSelect.innerHTML = ageGames.map((g) => `<option value="${g.id}">${escapeHtml(g.title)}</option>`).join('');
    newWorldModal.classList.remove('hidden');
  });

  document.getElementById('close-new-world-btn').addEventListener('click', () => {
    newWorldModal.classList.add('hidden');
  });

  document.getElementById('new-world-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = document.getElementById('new-world-name').value.trim();
    const gId = gameSelect.value;
    const mode = document.getElementById('new-world-mode-select').value;
    if (!name) return;
    const game = GAMES.find((g) => g.id === gId) || GAMES[0];
    const customWorld = {
      id: `world_${Date.now()}`,
      name,
      gameId: game.id,
      gameTitle: game.title,
      mode,
      ageGroup: state.profile.ageGroup,
      edits: {},
    };
    await saveWorldData(customWorld);
    state.profile.stats.worldsCreated += 1;
    saveProfile(state.profile);
    newWorldModal.classList.add('hidden');
    launchGameSession({ ...game, gameMode: mode }, customWorld);
  });

  // Import World
  document.getElementById('import-world-input').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const imported = await importWorldFromFile(file);
      renderWorldsView();
      refreshHeaderAndHero();
      showPortalToast(`"${imported.name}" dunyosi import qilindi!`);
    } catch {
      showPortalToast("Faylni o'qishda xatolik yuz berdi.");
    }
    e.target.value = '';
  });
}

function bootstrap() {
  bg3d = new PortalBackground3D(document.getElementById('portal-bg-container'));
  bindPortalEvents();

  if (state.profile) {
    showPortal();
  } else {
    initOnboarding({
      onComplete: (newProfile) => {
        state.profile = newProfile;
        showPortal();
      },
    });
  }
}

bootstrap();
