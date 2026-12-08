// LocalStorage & IndexedDB Persistence for UZ BLOCK GAMES

const KEYS = {
  PROFILE: 'uzblock_profile_v1',
  SETTINGS: 'uzblock_settings_v1',
  WORLDS_META: 'uzblock_worlds_meta_v1',
  SHOP: 'uzblock_shop_v1',
};

const DB_NAME = 'uzBlockGamesDB';
const DB_VERSION = 1;
const STORE_WORLDS = 'worlds';

export const DEFAULT_SETTINGS = {
  soundEnabled: true,
  musicEnabled: false,
  graphicsQuality: 'medium', // 'low' | 'medium' | 'high'
  mobileControlsMode: 'auto', // 'auto' | 'on' | 'off'
  mouseSensitivity: 1.0,
};

export function createDefaultProfile(name, ageGroup) {
  return {
    name,
    ageGroup, // '3-5' | '6-9' | '10-15' | '16-20'
    coins: 120,
    favorites: [],
    recentGameIds: [],
    stats: {
      gamesPlayed: 0,
      worldsCreated: 0,
      blocksPlaced: 0,
      blocksBroken: 0,
      itemsCrafted: 0,
      missionsCompleted: 0,
    },
    achievements: [],
    createdAt: Date.now(),
  };
}

export function loadProfile() {
  try {
    const raw = localStorage.getItem(KEYS.PROFILE);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.name || !parsed.ageGroup) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveProfile(profile) {
  localStorage.setItem(KEYS.PROFILE, JSON.stringify(profile));
}

export function loadSettings() {
  try {
    const raw = localStorage.getItem(KEYS.SETTINGS);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings) {
  localStorage.setItem(KEYS.SETTINGS, JSON.stringify(settings));
}

export function loadShopState() {
  try {
    const raw = localStorage.getItem(KEYS.SHOP);
    if (!raw) {
      return {
        unlocked: ['skin_yashil', 'tex_klassik', 'theme_tabiat'],
        equippedSkin: 'skin_yashil',
        equippedTexture: 'tex_klassik',
        equippedTheme: 'theme_tabiat',
      };
    }
    return JSON.parse(raw);
  } catch {
    return {
      unlocked: ['skin_yashil', 'tex_klassik', 'theme_tabiat'],
      equippedSkin: 'skin_yashil',
      equippedTexture: 'tex_klassik',
      equippedTheme: 'theme_tabiat',
    };
  }
}

export function saveShopState(shopState) {
  localStorage.setItem(KEYS.SHOP, JSON.stringify(shopState));
}

export function loadWorldsMeta() {
  try {
    const raw = localStorage.getItem(KEYS.WORLDS_META);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveWorldsMeta(list) {
  localStorage.setItem(KEYS.WORLDS_META, JSON.stringify(list));
}

function openDB() {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) {
      reject(new Error('IndexedDB mavjud emas'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_WORLDS)) {
        db.createObjectStore(STORE_WORLDS, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveWorldData(worldPayload) {
  const metas = loadWorldsMeta();
  const metaEntry = {
    id: worldPayload.id,
    name: worldPayload.name,
    gameId: worldPayload.gameId,
    gameTitle: worldPayload.gameTitle,
    mode: worldPayload.mode,
    ageGroup: worldPayload.ageGroup,
    blockEditsCount: Object.keys(worldPayload.edits || {}).length,
    updatedAt: Date.now(),
  };

  const idx = metas.findIndex((m) => m.id === worldPayload.id);
  if (idx >= 0) metas[idx] = metaEntry;
  else metas.unshift(metaEntry);
  saveWorldsMeta(metas);

  const jsonStr = JSON.stringify(worldPayload);
  // Use LocalStorage for compact worlds (< 250KB) and IndexedDB for larger worlds
  if (jsonStr.length < 250000) {
    try {
      localStorage.setItem(`uzblock_world_${worldPayload.id}`, jsonStr);
    } catch {
      // Fallback straight to IndexedDB if LocalStorage quota is tight
    }
  }

  try {
    const db = await openDB();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_WORLDS, 'readwrite');
      tx.objectStore(STORE_WORLDS).put(worldPayload);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Already saved to localStorage if small
  }
}

export async function loadWorldData(worldId) {
  try {
    const db = await openDB();
    const result = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_WORLDS, 'readonly');
      const req = tx.objectStore(STORE_WORLDS).get(worldId);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (result) return result;
  } catch {
    // Try localStorage fallback
  }

  try {
    const raw = localStorage.getItem(`uzblock_world_${worldId}`);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export async function deleteWorldData(worldId) {
  const metas = loadWorldsMeta().filter((m) => m.id !== worldId);
  saveWorldsMeta(metas);
  localStorage.removeItem(`uzblock_world_${worldId}`);

  try {
    const db = await openDB();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_WORLDS, 'readwrite');
      tx.objectStore(STORE_WORLDS).delete(worldId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // ignore
  }
}

export async function exportWorldToJson(worldId) {
  const data = await loadWorldData(worldId);
  if (!data) return false;
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${(data.name || 'dunyo').replace(/[^a-zA-Z0-9_-]/g, '_')}.uzworld.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  return true;
}

export async function importWorldFromFile(file) {
  const text = await file.text();
  const parsed = JSON.parse(text);
  if (!parsed || !parsed.gameId || !parsed.name) {
    throw new Error("Noto'g'ri dunyo fayli formati");
  }
  const imported = {
    ...parsed,
    id: `world_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: `${parsed.name} (Import)`,
    updatedAt: Date.now(),
  };
  await saveWorldData(imported);
  return imported;
}
