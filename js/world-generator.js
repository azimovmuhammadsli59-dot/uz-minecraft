// Procedural Chunked Voxel World Generator & Block Registry

export const BLOCK_DEFS = {
  grass: { id: 'grass', name: 'Maysa bloki', color: '#38a148', topColor: '#4ade80', solid: true, transparent: false, hardness: 1 },
  dirt: { id: 'dirt', name: 'Tuproq bloki', color: '#854d27', solid: true, transparent: false, hardness: 1 },
  stone: { id: 'stone', name: 'Tosh bloki', color: '#788292', solid: true, transparent: false, hardness: 2 },
  sand: { id: 'sand', name: 'Qum bloki', color: '#e6c875', solid: true, transparent: false, hardness: 1 },
  water: { id: 'water', name: 'Suv', color: '#1d8cd8', solid: false, transparent: true, opacity: 0.68, hardness: 99 },
  wood: { id: 'wood', name: "Yog'och tanasi", color: '#6b4226', solid: true, transparent: false, hardness: 2 },
  leaves: { id: 'leaves', name: 'Daraxt bargi', color: '#228b3b', solid: true, transparent: false, hardness: 1 },
  planks: { id: 'planks', name: "Taxta bloki", color: '#b47a42', solid: true, transparent: false, hardness: 1 },
  brick: { id: 'brick', name: "G'isht bloki", color: '#b84a39', solid: true, transparent: false, hardness: 2 },
  glass: { id: 'glass', name: 'Shisha bloki', color: '#93e5ff', solid: true, transparent: true, opacity: 0.45, hardness: 1 },
  gold_ore: { id: 'gold_ore', name: 'Oltin ruda', color: '#eab308', solid: true, transparent: false, hardness: 3 },
  crystal: { id: 'crystal', name: 'Kristall ruda', color: '#2dd4bf', solid: true, transparent: false, emissive: '#14b8a6', hardness: 3 },
  snow: { id: 'snow', name: 'Qor bloki', color: '#eef6ff', solid: true, transparent: false, hardness: 1 },
  basalt: { id: 'basalt', name: 'Bazalt tosh', color: '#2d3340', solid: true, transparent: false, hardness: 3 },
  lava: { id: 'lava', name: 'Lava', color: '#f97316', solid: false, transparent: false, emissive: '#ea580c', hardness: 99 },
  asphalt: { id: 'asphalt', name: "Asfalt yo'l", color: '#333b48', solid: true, transparent: false, hardness: 2 },
  marble: { id: 'marble', name: 'Marmar bloki', color: '#e2e8f0', solid: true, transparent: false, hardness: 2 },
  steel: { id: 'steel', name: "Po'lat bloki", color: '#64748b', solid: true, transparent: false, metalness: 0.7, roughness: 0.28, hardness: 3 },
  farmland: { id: 'farmland', name: 'Ekin yeri', color: '#5c3419', solid: true, transparent: false, hardness: 1 },
  wheat: { id: 'wheat', name: "Bug'doy ekin", color: '#facc15', solid: false, transparent: false, hardness: 1 },
  flower: { id: 'flower', name: 'Sehrli gul', color: '#f472b6', solid: false, transparent: false, hardness: 1 },
  lantern: { id: 'lantern', name: 'Yorug\' chiroq', color: '#fde047', solid: true, transparent: false, emissive: '#f59e0b', hardness: 1 },
  door: { id: 'door', name: "Yog'och eshik", color: '#7c4a21', solid: true, transparent: false, hardness: 1 },
  window: { id: 'window', name: 'Deraza bloki', color: '#bae6fd', solid: true, transparent: true, opacity: 0.55, hardness: 1 },
  fence: { id: 'fence', name: "Yog'och to'siq", color: '#9a6534', solid: true, transparent: false, hardness: 1 },
  rainbow_red: { id: 'rainbow_red', name: 'Qizil blok', color: '#ef4444', solid: true, transparent: false, hardness: 1 },
  rainbow_blue: { id: 'rainbow_blue', name: 'Moviy blok', color: '#38bdf8', solid: true, transparent: false, hardness: 1 },
  rainbow_yellow: { id: 'rainbow_yellow', name: 'Sariq blok', color: '#facc15', solid: true, transparent: false, hardness: 1 },
  rainbow_pink: { id: 'rainbow_pink', name: 'Pushti blok', color: '#ec4899', solid: true, transparent: false, hardness: 1 },
};

export const CHUNK_SIZE = 16;

// Deterministic hash noise
function hash2(x, z, seed = 1337) {
  let n = Math.sin(x * 127.1 + z * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function smoothNoise(x, z, seed = 1337) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);

  const a = hash2(ix, iz, seed);
  const b = hash2(ix + 1, iz, seed);
  const c = hash2(ix, iz + 1, seed);
  const d = hash2(ix + 1, iz + 1, seed);

  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function fbm(x, z, seed = 1337, octaves = 3) {
  let value = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    value += amp * smoothNoise(x * freq, z * freq, seed + i * 31);
    freq *= 2.05;
    amp *= 0.5;
  }
  return value;
}

export function blockKey(x, y, z) {
  return `${x},${y},${z}`;
}

export class VoxelWorld {
  constructor(game, savedEdits = {}) {
    this.game = game;
    this.biome = game.biome || 'oak_plains';
    this.seed = game.id.split('').reduce((a, c) => a + c.charCodeAt(0) * 17, 101);
    this.blocks = new Map(); // key -> blockId
    this.edits = { ...savedEdits }; // key -> blockId | null (air)
    this.generatedChunks = new Set();
    this.waterLevel = this.getWaterLevel();
  }

  getWaterLevel() {
    if (this.biome === 'tropical_island') return 3;
    if (this.biome === 'river_valley' || this.biome === 'multi_biome_valley') return 2;
    if (this.biome === 'skyblock_void' || this.biome === 'pastel_sky_island' || this.biome === 'deep_caverns') return -99;
    return 1;
  }

  setBaseBlock(x, y, z, id) {
    const k = blockKey(x, y, z);
    if (Object.prototype.hasOwnProperty.call(this.edits, k)) return;
    if (id === null) this.blocks.delete(k);
    else this.blocks.set(k, id);
  }

  setBlock(x, y, z, id) {
    const k = blockKey(x, y, z);
    this.edits[k] = id;
    if (id === null) this.blocks.delete(k);
    else this.blocks.set(k, id);
  }

  getBlock(x, y, z) {
    return this.blocks.get(blockKey(x, y, z)) || null;
  }

  isSolid(x, y, z) {
    const b = this.getBlock(x, y, z);
    return b ? Boolean(BLOCK_DEFS[b]?.solid) : false;
  }

  isOpaque(x, y, z) {
    const b = this.getBlock(x, y, z);
    if (!b) return false;
    const def = BLOCK_DEFS[b];
    return Boolean(def && def.solid && !def.transparent);
  }

  ensureChunk(cx, cz) {
    const ck = `${cx},${cz}`;
    if (this.generatedChunks.has(ck)) return false;
    this.generatedChunks.add(ck);

    const startX = cx * CHUNK_SIZE;
    const startZ = cz * CHUNK_SIZE;

    for (let lx = 0; lx < CHUNK_SIZE; lx++) {
      for (let lz = 0; lz < CHUNK_SIZE; lz++) {
        const wx = startX + lx;
        const wz = startZ + lz;
        this.generateColumn(wx, wz);
      }
    }

    // Generate landmark structures in center chunk (0,0) or periodic chunks
    if (cx === 0 && cz === 0) {
      this.generateCenterLandmark();
    } else if (Math.abs(cx) <= 1 && Math.abs(cz) <= 1 && hash2(cx, cz, this.seed) > 0.68) {
      this.generateOutpost(startX + 6, startZ + 6);
    }

    // Re-apply user edits in this chunk
    for (const [k, val] of Object.entries(this.edits)) {
      const [ex, ey, ez] = k.split(',').map(Number);
      if (Math.floor(ex / CHUNK_SIZE) === cx && Math.floor(ez / CHUNK_SIZE) === cz) {
        if (val === null) this.blocks.delete(k);
        else this.blocks.set(k, val);
      }
    }
    return true;
  }

  generateColumn(x, z) {
    const b = this.biome;

    // Skyblock & Pastel Sky Islands
    if (b === 'skyblock_void' || b === 'pastel_sky_island') {
      const distMain = Math.hypot(x, z);
      const distSide = Math.hypot(x - 16, z - 4);
      const distNorth = Math.hypot(x + 4, z + 16);
      const onIsland = distMain < 7.5 || distSide < 4.5 || distNorth < 4.5;
      if (!onIsland) return;

      const topY = distMain < 7.5 ? 5 : 6;
      const depth = distMain < 7.5 ? 3 : 2;
      for (let y = topY - depth; y <= topY; y++) {
        const block =
          y === topY
            ? b === 'pastel_sky_island'
              ? (Math.abs(x + z) % 2 === 0 ? 'grass' : 'rainbow_pink')
              : 'grass'
            : y === topY - 1
              ? 'dirt'
              : 'stone';
        this.setBaseBlock(x, y, z, block);
      }
      if (x === 3 && z === 3) this.placeTree(x, topY + 1, z, 'oak');
      if (x === 16 && z === 4) this.setBaseBlock(x, topY + 1, z, 'crystal');
      if (x === -4 && z === -16) this.setBaseBlock(x, topY + 1, z, 'gold_ore');
      return;
    }

    // Deep Caverns (Underground Mode)
    if (b === 'deep_caverns') {
      const floorH = Math.floor(fbm(x * 0.08, z * 0.08, this.seed) * 4) + 1;
      const roofH = 15 + Math.floor(fbm(x * 0.07, z * 0.07, this.seed + 99) * 4);
      for (let y = 0; y <= floorH; y++) {
        let mat = y === 0 ? 'basalt' : 'stone';
        if (y === floorH && hash2(x, z, this.seed + 7) > 0.94) mat = 'crystal';
        if (y === floorH && hash2(x, z, this.seed + 19) > 0.96) mat = 'gold_ore';
        this.setBaseBlock(x, y, z, mat);
      }
      // Lava pools in low pockets
      if (floorH <= 1 && Math.hypot(x, z) > 6) {
        this.setBaseBlock(x, 2, z, 'lava');
      }
      // Cavern ceiling
      for (let y = roofH; y <= 19; y++) {
        this.setBaseBlock(x, y, z, y === roofH && hash2(x, z, this.seed + 5) > 0.92 ? 'crystal' : 'basalt');
      }
      return;
    }

    // Tropical Island
    if (b === 'tropical_island') {
      const dist = Math.hypot(x, z);
      const n = fbm(x * 0.06, z * 0.06, this.seed) * 6;
      const islandMask = Math.max(0, 1 - dist / 24);
      const h = Math.floor(islandMask * 8 + n * islandMask);
      for (let y = 0; y <= Math.max(h, this.waterLevel); y++) {
        if (y <= h) {
          const mat = y === h ? (h <= this.waterLevel + 1 ? 'sand' : 'grass') : y >= h - 1 ? 'dirt' : 'stone';
          this.setBaseBlock(x, y, z, mat);
        } else {
          this.setBaseBlock(x, y, z, 'water');
        }
      }
      if (h > this.waterLevel + 1 && hash2(x, z, this.seed + 3) > 0.95 && Math.hypot(x, z) > 5) {
        this.placeTree(x, h + 1, z, 'palm');
      }
      if (h === this.waterLevel + 1 && hash2(x, z, this.seed + 12) > 0.965) {
        this.setBaseBlock(x, h, z, 'gold_ore');
      }
      return;
    }

    // Flat / City / Plaza / Castle / Farm Biomes
    if (
      b === 'mini_city' ||
      b === 'mega_metropolis' ||
      b === 'creative_plaza' ||
      b === 'colorful_cottages' ||
      b === 'toy_castle' ||
      b === 'starter_village' ||
      b === 'builder_meadow' ||
      b === 'happy_farm' ||
      b === 'rainbow_meadow' ||
      b === 'rainbow_trail' ||
      b === 'magic_garden'
    ) {
      const baseH = 3;
      const isRoad = (b === 'mini_city' || b === 'mega_metropolis') && (Math.abs(x % 12) <= 1 || Math.abs(z % 12) <= 1);
      for (let y = 0; y <= baseH; y++) {
        let mat = y < 2 ? 'stone' : y === 2 ? 'dirt' : 'grass';
        if (y === baseH && isRoad) mat = 'asphalt';
        if (y === baseH && b === 'rainbow_meadow' && (Math.abs(x) + Math.abs(z)) % 7 === 0) {
          mat = ['rainbow_red', 'rainbow_blue', 'rainbow_yellow', 'rainbow_pink'][Math.abs(x + z) % 4];
        }
        this.setBaseBlock(x, y, z, mat);
      }

      if (b === 'magic_garden' && hash2(x, z, this.seed) > 0.9 && Math.hypot(x, z) > 4) {
        this.setBaseBlock(x, baseH + 1, z, 'flower');
      }
      if (b === 'happy_farm' && x >= -6 && x <= -2 && z >= 3 && z <= 7) {
        this.setBaseBlock(x, baseH, z, 'farmland');
        this.setBaseBlock(x, baseH + 1, z, 'wheat');
      }
      if (hash2(x, z, this.seed + 88) > 0.975 && Math.hypot(x, z) > 10 && !isRoad) {
        this.placeTree(x, baseH + 1, z, b === 'magic_garden' ? 'magic' : 'oak');
      }
      return;
    }

    // General Terrain Biomes (Mountains, Valleys, Rivers, Taiga, Desert, Snow, Dragon Peaks)
    const scale = b === 'dragon_peaks' || b === 'highland_survival' ? 0.055 : 0.045;
    const amp = b === 'dragon_peaks' ? 12 : b === 'snow_frontier' || b === 'highland_survival' ? 9 : 7;
    let h = Math.floor(fbm(x * scale, z * scale, this.seed) * amp) + 2;

    // Keep spawn area gentler
    const spawnDist = Math.hypot(x, z);
    if (spawnDist < 7) {
      h = Math.min(h, 4);
    }

    // River carving for valley biomes
    const isRiver = (b === 'river_valley' || b === 'multi_biome_valley') && Math.abs(x - Math.sin(z * 0.12) * 5) < 2.4;
    if (isRiver) h = 0;

    for (let y = 0; y <= Math.max(h, this.waterLevel); y++) {
      if (y <= h) {
        let mat = 'stone';
        if (b === 'lost_desert_ruins') {
          mat = y >= h - 1 ? 'sand' : 'stone';
        } else if (b === 'dragon_peaks') {
          mat = y === h && h > 9 ? 'lava' : y >= h - 2 ? 'basalt' : 'stone';
        } else if (b === 'snow_frontier') {
          mat = y === h ? 'snow' : y >= h - 1 ? 'dirt' : 'stone';
        } else if (b === 'multi_biome_valley') {
          if (x > 14) mat = y >= h - 1 ? 'sand' : 'stone';
          else if (z < -14) mat = y === h ? 'snow' : 'stone';
          else mat = y === h ? (h <= this.waterLevel ? 'sand' : 'grass') : y >= h - 1 ? 'dirt' : 'stone';
        } else {
          mat = y === h ? (h <= this.waterLevel ? 'sand' : 'grass') : y >= h - 1 ? 'dirt' : 'stone';
        }

        // Occasional ore veins
        if (y < h - 1 && hash2(x * 3 + y, z * 5, this.seed) > 0.94) {
          mat = hash2(x, y + z, this.seed + 1) > 0.5 ? 'gold_ore' : 'crystal';
        }
        this.setBaseBlock(x, y, z, mat);
      } else {
        this.setBaseBlock(x, y, z, 'water');
      }
    }

    // Vegetation & surface props
    if (h > this.waterLevel && spawnDist > 5 && hash2(x, z, this.seed + 42) > 0.962) {
      if (b === 'pine_taiga' || b === 'snow_frontier') this.placeTree(x, h + 1, z, 'pine');
      else if (b === 'enchanted_forest') this.placeTree(x, h + 1, z, 'magic');
      else if (b === 'lost_desert_ruins') this.setBaseBlock(x, h + 1, z, 'gold_ore');
      else if (b !== 'dragon_peaks') this.placeTree(x, h + 1, z, 'oak');
    } else if (h > this.waterLevel && b === 'enchanted_forest' && hash2(x, z, this.seed + 9) > 0.95) {
      this.setBaseBlock(x, h + 1, z, 'crystal');
    }
  }

  placeTree(x, y, z, style = 'oak') {
    const trunkH = style === 'pine' ? 5 : 4;
    for (let i = 0; i < trunkH; i++) {
      this.setBaseBlock(x, y + i, z, 'wood');
    }
    const leafMat = style === 'magic' ? 'crystal' : 'leaves';
    if (style === 'palm') {
      for (let dx = -2; dx <= 2; dx++) {
        for (let dz = -2; dz <= 2; dz++) {
          if (Math.abs(dx) + Math.abs(dz) <= 2) {
            this.setBaseBlock(x + dx, y + trunkH, z + dz, 'leaves');
          }
        }
      }
      return;
    }
    for (let dy = 0; dy <= 2; dy++) {
      const r = dy === 2 ? 1 : 2;
      for (let dx = -r; dx <= r; dx++) {
        for (let dz = -r; dz <= r; dz++) {
          if (Math.abs(dx) === r && Math.abs(dz) === r && dy > 0) continue;
          if (dx === 0 && dz === 0 && dy === 0) continue;
          this.setBaseBlock(x + dx, y + trunkH - 1 + dy, z + dz, leafMat);
        }
      }
    }
  }

  generateCenterLandmark() {
    const b = this.biome;

    if (b === 'toy_castle') {
      // Build a welcoming voxel castle at (0, 4, -8)
      this.buildStructureBox(-5, 4, -12, 10, 4, 8, 'marble', 'window');
      this.buildTower(-5, 4, -12, 7, 'brick');
      this.buildTower(4, 4, -12, 7, 'brick');
      this.setBaseBlock(0, 4, -4, 'door');
      this.setBaseBlock(0, 5, -4, 'lantern');
      return;
    }

    if (b === 'mini_city' || b === 'mega_metropolis') {
      const h = b === 'mega_metropolis' ? 12 : 7;
      this.buildStructureBox(4, 4, 4, 6, h, 6, b === 'mega_metropolis' ? 'steel' : 'brick', 'glass');
      this.buildStructureBox(-9, 4, -9, 6, h - 2, 6, 'marble', 'window');
      this.setBaseBlock(3, 7, 3, 'lantern');
      return;
    }

    if (b === 'starter_village' || b === 'colorful_cottages' || b === 'builder_meadow') {
      const wall = b === 'colorful_cottages' ? 'rainbow_blue' : 'planks';
      this.buildStructureBox(4, 4, 4, 5, 4, 5, wall, 'window');
      this.setBaseBlock(4, 4, 6, 'door');
      this.setBaseBlock(4, 6, 6, 'lantern');
      return;
    }

    if (b === 'lost_desert_ruins' || b === 'jungle_temple' || b === 'ruins_arena') {
      const mat = b === 'jungle_temple' ? 'stone' : 'sand';
      for (let layer = 0; layer < 5; layer++) {
        const size = 9 - layer * 2;
        const start = -Math.floor(size / 2);
        for (let dx = 0; dx < size; dx++) {
          for (let dz = 0; dz < size; dz++) {
            this.setBaseBlock(start + dx, 5 + layer, -10 + start + dz, layer === 4 ? 'gold_ore' : mat);
          }
        }
      }
      return;
    }

    if (b === 'rainbow_trail') {
      const colors = ['rainbow_red', 'rainbow_yellow', 'rainbow_blue', 'rainbow_pink'];
      for (let i = 1; i <= 16; i++) {
        this.setBaseBlock(0, 4 + Math.floor(i / 4), i + 2, colors[i % colors.length]);
      }
      this.setBaseBlock(0, 9, 19, 'lantern');
      return;
    }

    if (b === 'craft_quarry') {
      this.buildStructureBox(4, 4, 3, 5, 3, 5, 'planks', 'window');
      this.setBaseBlock(6, 5, 5, 'lantern');
      this.setBaseBlock(-5, 4, 4, 'gold_ore');
      this.setBaseBlock(-6, 4, 4, 'crystal');
      return;
    }

    // Default survival/adventure campfire & supply marker near spawn
    if (b !== 'skyblock_void' && b !== 'pastel_sky_island' && b !== 'deep_caverns') {
      const sy = this.getSurfaceHeight(3, 3);
      this.setBaseBlock(3, sy + 1, 3, 'planks');
      this.setBaseBlock(3, sy + 2, 3, 'lantern');
    }
  }

  generateOutpost(x, z) {
    if (this.biome === 'skyblock_void' || this.biome === 'pastel_sky_island' || this.biome === 'deep_caverns') return;
    const y = this.getSurfaceHeight(x, z);
    if (y <= this.waterLevel) return;
    this.setBaseBlock(x, y + 1, z, 'wood');
    this.setBaseBlock(x, y + 2, z, 'lantern');
  }

  buildStructureBox(sx, sy, sz, w, h, d, wallMat, winMat) {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        for (let z = 0; z < d; z++) {
          const isEdge = x === 0 || x === w - 1 || z === 0 || z === d - 1 || y === h - 1;
          if (!isEdge) {
            this.setBaseBlock(sx + x, sy + y, sz + z, null);
            continue;
          }
          const isWin = y >= 1 && y < h - 1 && (x === Math.floor(w / 2) || z === Math.floor(d / 2));
          this.setBaseBlock(sx + x, sy + y, sz + z, isWin ? winMat : wallMat);
        }
      }
    }
  }

  buildTower(sx, sy, sz, h, mat) {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < 3; x++) {
        for (let z = 0; z < 3; z++) {
          this.setBaseBlock(sx + x, sy + y, sz + z, y === h - 1 && (x + z) % 2 === 0 ? 'lantern' : mat);
        }
      }
    }
  }

  getSurfaceHeight(x, z) {
    for (let y = 26; y >= 0; y--) {
      if (this.isSolid(x, y, z)) return y;
    }
    return 4;
  }
}
