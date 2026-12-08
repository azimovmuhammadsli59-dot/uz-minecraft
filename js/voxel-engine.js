// Reusable Three.js Voxel Game Engine with Instanced Rendering, Lighting, Weather & Animated Entities

import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { BLOCK_DEFS, CHUNK_SIZE, VoxelWorld } from './world-generator.js';
import { soundEngine } from './audio.js';

const _mat4 = new THREE.Matrix4();
const _vec3 = new THREE.Vector3();
const _rayDir = new THREE.Vector3();

// Software WebGL detection (never user-agent sniffing)
function detectSoftwareGl() {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createProceduralBlockTexture(def, style = 'tex_klassik', maxAniso = 1) {
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 16;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = def.color;
  ctx.fillRect(0, 0, 16, 16);

  const noiseAmp = style === 'tex_yorqin' ? 14 : style === 'tex_tosh' ? 38 : 24;
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const n = ((Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1 + 1) % 1;
      const delta = Math.floor((n - 0.5) * noiseAmp);
      ctx.fillStyle = delta > 0 ? `rgba(255,255,255,${delta / 255})` : `rgba(0,0,0,${-delta / 255})`;
      ctx.fillRect(x, y, 1, 1);
    }
  }

  // Distinct block motifs
  if (def.id === 'brick' || def.id === 'marble') {
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.fillRect(0, 7, 16, 1);
    ctx.fillRect(0, 15, 16, 1);
    ctx.fillRect(7, 0, 1, 8);
    ctx.fillRect(15, 8, 1, 8);
  } else if (def.id === 'planks' || def.id === 'wood') {
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    for (let y = 3; y < 16; y += 4) ctx.fillRect(0, y, 16, 1);
  } else if (def.id === 'glass' || def.id === 'window') {
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, 14, 14);
    ctx.beginPath();
    ctx.moveTo(3, 12);
    ctx.lineTo(12, 3);
    ctx.stroke();
  } else if (def.id === 'gold_ore' || def.id === 'crystal') {
    ctx.fillStyle = def.id === 'gold_ore' ? '#fde047' : '#99f6e4';
    ctx.fillRect(3, 3, 3, 3);
    ctx.fillRect(10, 5, 3, 3);
    ctx.fillRect(5, 10, 4, 3);
  } else if (def.id === 'lantern') {
    ctx.fillStyle = '#fffbeb';
    ctx.fillRect(4, 4, 8, 8);
  } else if (def.id === 'door') {
    ctx.strokeStyle = '#451a03';
    ctx.strokeRect(2, 2, 12, 12);
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(11, 8, 2, 2);
  }

  // Subtle border edge for crisp voxel grid readability
  ctx.strokeStyle = 'rgba(0,0,0,0.14)';
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, 15, 15);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestMipmapLinearFilter;
  tex.anisotropy = maxAniso;
  return tex;
}

// Build composite 3-8 part procedural animal/creature models
function createVoxelCreatureMesh(type) {
  const group = new THREE.Group();
  const makePart = (w, h, d, color, roughness = 0.75) =>
    new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.05 })
    );

  if (type === 'dragon') {
    const body = makePart(1.6, 0.7, 0.9, '#991b1b', 0.55);
    body.position.y = 0.8;
    const head = makePart(0.65, 0.55, 0.6, '#b91c1c', 0.5);
    head.position.set(1.05, 1.05, 0);
    const wingL = makePart(0.8, 0.08, 1.4, '#f97316', 0.65);
    wingL.position.set(0, 1.05, 1.05);
    const wingR = makePart(0.8, 0.08, 1.4, '#f97316', 0.65);
    wingR.position.set(0, 1.05, -1.05);
    const tail = makePart(1.0, 0.25, 0.25, '#450a0a', 0.6);
    tail.position.set(-1.1, 0.85, 0);
    group.add(body, head, wingL, wingR, tail);
    group.userData.wings = [wingL, wingR];
    return group;
  }

  const palette = {
    bear: { body: '#d97706', head: '#f59e0b', accent: '#fef3c7', scale: 0.95 },
    sheep: { body: '#f8fafc', head: '#1e293b', accent: '#cbd5e1', scale: 0.85 },
    cow: { body: '#78350f', head: '#fef3c7', accent: '#1e293b', scale: 1.0 },
    chick: { body: '#facc15', head: '#fde047', accent: '#f97316', scale: 0.55 },
    deer: { body: '#b45309', head: '#d97706', accent: '#fde68a', scale: 0.9 },
    golem: { body: '#475569', head: '#334155', accent: '#ef4444', scale: 1.25 },
  }[type] || { body: '#f8fafc', head: '#1e293b', accent: '#94a3b8', scale: 0.85 };

  const s = palette.scale;
  const body = makePart(0.75 * s, 0.58 * s, 0.95 * s, palette.body, 0.8);
  body.position.set(0, 0.62 * s, 0);

  const head = makePart(0.48 * s, 0.46 * s, 0.48 * s, palette.head, 0.7);
  head.position.set(0, 0.92 * s, 0.55 * s);

  const eyeL = makePart(0.08 * s, 0.08 * s, 0.06 * s, type === 'golem' ? '#ef4444' : '#090d16', 0.3);
  eyeL.position.set(0.14 * s, 0.98 * s, 0.79 * s);
  const eyeR = eyeL.clone();
  eyeR.position.x = -0.14 * s;

  const legGeo = [0.18 * s, 0.36 * s, 0.18 * s];
  const legs = [
    [-0.22 * s, 0.18 * s, 0.3 * s],
    [0.22 * s, 0.18 * s, 0.3 * s],
    [-0.22 * s, 0.18 * s, -0.3 * s],
    [0.22 * s, 0.18 * s, -0.3 * s],
  ].map((pos) => {
    const leg = makePart(...legGeo, palette.accent, 0.85);
    leg.position.set(...pos);
    return leg;
  });

  group.add(body, head, eyeL, eyeR, ...legs);
  group.traverse((obj) => {
    if (obj.isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });
  group.userData.legs = legs;
  return group;
}

export class VoxelEngine {
  constructor({ mountEl, game, settings, shopState, savedWorld, onEvent }) {
    this.mountEl = mountEl;
    this.game = game;
    this.settings = settings;
    this.shopState = shopState;
    this.onEvent = onEvent;

    this.isSoftwareGl = detectSoftwareGl();
    this.disposed = false;
    this.paused = false;
    this.frameId = 0;

    this.world = new VoxelWorld(game, savedWorld?.edits || {});
    this.blockGeometry = new THREE.BoxGeometry(1, 1, 1);
    this.materials = {};
    this.meshesByType = new Map(); // blockId -> InstancedMesh
    this.instanceCoordLookup = new Map(); // blockId -> Array<{x,y,z}>
    this.particles = [];
    this.creatures = [];
    this.timeOfDay = savedWorld?.timeOfDay ?? 0.32; // 0..1 (0.25 dawn, 0.5 noon, 0.75 dusk)
    this.lastStepSound = 0;

    this.initScene();
    this.loadChunksAround(0, 0);
    this.spawnCreatures();
    this.initWeather();
    this.initTargetHighlight();
    this.initSkyBodies();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  getChunkRadius() {
    if (this.settings.graphicsQuality === 'low') return 1;
    if (this.settings.graphicsQuality === 'high') return 3;
    return 2;
  }

  initScene() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#6ec5ff');
    this.scene.fog = new THREE.FogExp2('#6ec5ff', this.game.biome === 'deep_caverns' ? 0.036 : 0.016);

    const w = this.mountEl.clientWidth || window.innerWidth;
    const h = this.mountEl.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(70, w / h, 0.1, 220);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && this.settings.graphicsQuality !== 'low',
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, this.settings.graphicsQuality === 'high' ? 2 : 1.5)
    );
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && this.settings.graphicsQuality !== 'low';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.mountEl.innerHTML = '';
    this.mountEl.appendChild(this.renderer.domElement);

    // Mandatory studio environment reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // 3-Point Warm/Cool Outdoor Lighting
    this.hemiLight = new THREE.HemisphereLight(0xa5d8ff, 0x3b2f24, 0.72);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff4d6, 1.35);
    this.sunLight.position.set(24, 42, 18);
    this.sunLight.castShadow = this.renderer.shadowMap.enabled;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    const d = 28;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 110;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Build PBR materials for all block types
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const texStyle = this.shopState?.equippedTexture || 'tex_klassik';
    for (const def of Object.values(BLOCK_DEFS)) {
      const tex = createProceduralBlockTexture(def, texStyle, maxAniso);
      this.materials[def.id] = new THREE.MeshStandardMaterial({
        map: tex,
        roughness: def.roughness ?? (def.id === 'glass' || def.id === 'water' ? 0.15 : 0.85),
        metalness: def.metalness ?? 0.05,
        transparent: Boolean(def.transparent),
        opacity: def.opacity ?? 1.0,
        emissive: def.emissive ? new THREE.Color(def.emissive) : new THREE.Color(0x000000),
        emissiveIntensity: def.emissive ? 0.75 : 0,
        depthWrite: def.id !== 'water',
      });
    }

    this.worldGroup = new THREE.Group();
    this.scene.add(this.worldGroup);

    this.handleResize = () => {
      if (this.disposed) return;
      const cw = this.mountEl.clientWidth || window.innerWidth;
      const ch = this.mountEl.clientHeight || window.innerHeight;
      this.camera.aspect = cw / ch;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(cw, ch);
    };
    window.addEventListener('resize', this.handleResize);
  }

  initSkyBodies() {
    const sunGeo = new THREE.BoxGeometry(5, 5, 5);
    this.sunMesh = new THREE.Mesh(sunGeo, new THREE.MeshBasicMaterial({ color: '#fde047' }));
    this.moonMesh = new THREE.Mesh(
      new THREE.BoxGeometry(4, 4, 4),
      new THREE.MeshBasicMaterial({ color: '#e2e8f0' })
    );
    this.scene.add(this.sunMesh, this.moonMesh);
  }

  initTargetHighlight() {
    const edges = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.02, 1.02, 1.02));
    this.targetBox = new THREE.LineSegments(
      edges,
      new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9 })
    );
    this.targetBox.visible = false;
    this.scene.add(this.targetBox);
  }

  initWeather() {
    if (this.game.weather === 'none' || this.game.weather === 'clear') return;
    const count = this.game.weather === 'snow' ? 420 : 520;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 44;
      positions[i * 3 + 1] = Math.random() * 24;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 44;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: this.game.weather === 'snow' ? '#ffffff' : '#7dd3fc',
      size: this.game.weather === 'snow' ? 0.22 : 0.14,
      transparent: true,
      opacity: 0.72,
    });
    this.weatherPoints = new THREE.Points(geo, mat);
    this.scene.add(this.weatherPoints);
  }

  loadChunksAround(wx, wz) {
    const pcx = Math.floor(wx / CHUNK_SIZE);
    const pcz = Math.floor(wz / CHUNK_SIZE);
    const rad = this.getChunkRadius();
    let changed = false;

    for (let cx = pcx - rad; cx <= pcx + rad; cx++) {
      for (let cz = pcz - rad; cz <= pcz + rad; cz++) {
        if (this.world.ensureChunk(cx, cz)) changed = true;
      }
    }

    if (changed) {
      this.rebuildWorldMeshes();
    }
  }

  isBlockExposed(x, y, z, id) {
    if (BLOCK_DEFS[id]?.transparent) return true;
    return (
      !this.world.isOpaque(x + 1, y, z) ||
      !this.world.isOpaque(x - 1, y, z) ||
      !this.world.isOpaque(x, y + 1, z) ||
      !this.world.isOpaque(x, y - 1, z) ||
      !this.world.isOpaque(x, y, z + 1) ||
      !this.world.isOpaque(x, y, z - 1)
    );
  }

  rebuildWorldMeshes() {
    // Clear existing InstancedMeshes
    for (const mesh of this.meshesByType.values()) {
      this.worldGroup.remove(mesh);
      mesh.dispose();
    }
    this.meshesByType.clear();
    this.instanceCoordLookup.clear();

    const buckets = new Map();
    for (const [k, id] of this.world.blocks.entries()) {
      const [x, y, z] = k.split(',').map(Number);
      if (!this.isBlockExposed(x, y, z, id)) continue;
      if (!buckets.has(id)) buckets.set(id, []);
      buckets.get(id).push({ x, y, z });
    }

    for (const [id, coords] of buckets.entries()) {
      const mat = this.materials[id];
      if (!mat || coords.length === 0) continue;
      const inst = new THREE.InstancedMesh(this.blockGeometry, mat, coords.length);
      inst.castShadow = this.renderer.shadowMap.enabled && id !== 'water';
      inst.receiveShadow = this.renderer.shadowMap.enabled;

      for (let i = 0; i < coords.length; i++) {
        const c = coords[i];
        _mat4.makeTranslation(c.x + 0.5, c.y + 0.5, c.z + 0.5);
        inst.setMatrixAt(i, _mat4);
      }
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      this.worldGroup.add(inst);
      this.meshesByType.set(id, inst);
      this.instanceCoordLookup.set(id, coords);
    }
  }

  spawnCreatures() {
    const list = this.game.animals || [];
    list.forEach((kind, idx) => {
      const mesh = createVoxelCreatureMesh(kind);
      const angle = (idx / Math.max(1, list.length)) * Math.PI * 2 + 0.6;
      const dist = kind === 'dragon' ? 14 : 6 + (idx % 4) * 3.5;
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist;
      const y = kind === 'dragon' ? 14 : this.world.getSurfaceHeight(Math.round(x), Math.round(z)) + 1;
      mesh.position.set(x, y, z);
      this.scene.add(mesh);

      this.creatures.push({
        kind,
        mesh,
        dirAngle: Math.random() * Math.PI * 2,
        speed: kind === 'dragon' ? 3.4 : kind === 'golem' ? 1.5 : 1.1,
        hostile: kind === 'golem' && this.game.hostileMobs,
        timer: Math.random() * 4,
      });
    });
  }

  spawnBreakParticles(wx, wy, wz, blockId) {
    const color = BLOCK_DEFS[blockId]?.color || '#ffffff';
    const geo = new THREE.BoxGeometry(0.16, 0.16, 0.16);
    const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.7 });
    for (let i = 0; i < 8; i++) {
      const p = new THREE.Mesh(geo, mat);
      p.position.set(wx + 0.5, wy + 0.5, wz + 0.5);
      this.scene.add(p);
      this.particles.push({
        mesh: p,
        vel: new THREE.Vector3((Math.random() - 0.5) * 4, 2 + Math.random() * 3, (Math.random() - 0.5) * 4),
        life: 0.45,
      });
    }
  }

  raycastVoxel(playerPos, yaw, pitch, maxDist = 6) {
    _rayDir.set(
      -Math.sin(yaw) * Math.cos(pitch),
      Math.sin(pitch),
      -Math.cos(yaw) * Math.cos(pitch)
    ).normalize();

    const origin = _vec3.set(playerPos.x, playerPos.y + 1.52, playerPos.z);
    const step = 0.08;
    let prevX = Math.floor(origin.x);
    let prevY = Math.floor(origin.y);
    let prevZ = Math.floor(origin.z);

    for (let d = 0.2; d <= maxDist; d += step) {
      const px = origin.x + _rayDir.x * d;
      const py = origin.y + _rayDir.y * d;
      const pz = origin.z + _rayDir.z * d;
      const bx = Math.floor(px);
      const by = Math.floor(py);
      const bz = Math.floor(pz);

      const block = this.world.getBlock(bx, by, bz);
      if (block && block !== 'water') {
        return {
          hit: { x: bx, y: by, z: bz, id: block },
          place: { x: prevX, y: prevY, z: prevZ },
        };
      }
      prevX = bx;
      prevY = by;
      prevZ = bz;
    }
    return null;
  }

  breakBlockAt(x, y, z) {
    const id = this.world.getBlock(x, y, z);
    if (!id || id === 'water' || y <= 0) return null;
    this.world.setBlock(x, y, z, null);
    this.spawnBreakParticles(x, y, z, id);
    this.rebuildWorldMeshes();
    soundEngine.playBreak(id);
    this.onEvent?.('break', { id, x, y, z });
    return id;
  }

  placeBlockAt(x, y, z, id, playerPos) {
    if (!id || !BLOCK_DEFS[id]) return false;
    // Prevent placing inside player's own body
    const px = Math.floor(playerPos.x);
    const pz = Math.floor(playerPos.z);
    const pyFoot = Math.floor(playerPos.y);
    const pyHead = Math.floor(playerPos.y + 1.5);
    if (x === px && z === pz && (y === pyFoot || y === pyHead)) return false;

    this.world.setBlock(x, y, z, id);
    this.rebuildWorldMeshes();
    soundEngine.playPlace(id);
    this.onEvent?.('place', { id, x, y, z });
    return true;
  }

  updateAtmosphere(dt, playerPos) {
    if (this.game.dayNightSpeed > 0) {
      this.timeOfDay = (this.timeOfDay + dt * 0.012 * this.game.dayNightSpeed) % 1;
    }

    const angle = this.timeOfDay * Math.PI * 2;
    const sunY = Math.sin(angle) * 45;
    const sunX = Math.cos(angle) * 45;

    this.sunLight.position.set(playerPos.x + sunX, Math.max(8, sunY), playerPos.z + 18);
    this.sunLight.target.position.copy(playerPos);
    this.sunLight.target.updateMatrixWorld();

    if (this.sunMesh && this.moonMesh) {
      this.sunMesh.position.set(playerPos.x + sunX * 1.4, sunY * 1.4, playerPos.z - 30);
      this.moonMesh.position.set(playerPos.x - sunX * 1.4, -sunY * 1.4, playerPos.z - 30);
    }

    const daylight = THREE.MathUtils.clamp((Math.sin(angle) + 0.25) / 1.15, 0.08, 1);
    const theme = this.shopState?.equippedTheme || 'theme_tabiat';
    const dayHex = theme === 'theme_oltin_shafaq' ? '#fb923c' : theme === 'theme_kristall' ? '#2dd4bf' : '#6ec5ff';

    if (this.game.biome === 'deep_caverns') {
      this.scene.background.set('#0a0f1c');
      this.scene.fog.color.set('#0a0f1c');
      this.sunLight.intensity = 0.55;
      this.hemiLight.intensity = 0.65;
    } else {
      const skyCol = new THREE.Color('#090d1a').lerp(new THREE.Color(dayHex), daylight);
      this.scene.background.copy(skyCol);
      this.scene.fog.color.copy(skyCol);
      this.sunLight.intensity = 0.35 + daylight * 1.15;
      this.hemiLight.intensity = 0.3 + daylight * 0.5;
    }

    // Update weather particles around player
    if (this.weatherPoints) {
      this.weatherPoints.position.set(playerPos.x, 0, playerPos.z);
      const posAttr = this.weatherPoints.geometry.attributes.position;
      const fallSpeed = this.game.weather === 'snow' ? 2.5 : 14;
      for (let i = 0; i < posAttr.count; i++) {
        let py = posAttr.getY(i) - fallSpeed * dt;
        if (py < 0) py = 24;
        posAttr.setY(i, py);
      }
      posAttr.needsUpdate = true;
    }

    // Update break particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.vel.y -= 12 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.scale.setScalar(Math.max(0.01, p.life * 2));
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        this.particles.splice(i, 1);
      }
    }

    // Animate creatures
    const t = performance.now() * 0.004;
    for (const c of this.creatures) {
      c.timer -= dt;
      if (c.kind === 'dragon') {
        c.dirAngle += dt * 0.35;
        c.mesh.position.x = Math.cos(c.dirAngle) * 16;
        c.mesh.position.z = Math.sin(c.dirAngle) * 16;
        c.mesh.position.y = 14 + Math.sin(t * 0.8) * 1.4;
        c.mesh.rotation.y = -c.dirAngle;
        if (c.mesh.userData.wings) {
          c.mesh.userData.wings[0].rotation.x = Math.sin(t * 3) * 0.45;
          c.mesh.userData.wings[1].rotation.x = -Math.sin(t * 3) * 0.45;
        }
        continue;
      }

      if (c.timer <= 0) {
        c.timer = 2 + Math.random() * 3;
        if (c.hostile && daylight < 0.45) {
          c.dirAngle = Math.atan2(playerPos.x - c.mesh.position.x, playerPos.z - c.mesh.position.z);
        } else {
          c.dirAngle += (Math.random() - 0.5) * 2.2;
        }
        if (Math.random() > 0.72 && playerPos.distanceTo(c.mesh.position) < 16) {
          soundEngine.playAnimal(c.kind);
        }
      }

      const nx = c.mesh.position.x + Math.sin(c.dirAngle) * c.speed * dt;
      const nz = c.mesh.position.z + Math.cos(c.dirAngle) * c.speed * dt;
      if (Math.abs(nx) < 30 && Math.abs(nz) < 30) {
        const groundY = this.world.getSurfaceHeight(Math.round(nx), Math.round(nz));
        if (groundY > this.world.waterLevel) {
          c.mesh.position.x = nx;
          c.mesh.position.z = nz;
          c.mesh.position.y = THREE.MathUtils.lerp(c.mesh.position.y, groundY + 1, 0.25);
        } else {
          c.dirAngle += Math.PI * 0.8;
        }
      } else {
        c.dirAngle += Math.PI;
      }
      c.mesh.rotation.y = c.dirAngle;

      if (c.mesh.userData.legs) {
        c.mesh.userData.legs.forEach((leg, i) => {
          leg.rotation.x = Math.sin(t * 2.5 + (i % 2 === 0 ? 0 : Math.PI)) * 0.35;
        });
      }

      // Hostile golem proximity damage
      if (c.hostile && playerPos.distanceTo(c.mesh.position) < 1.65) {
        this.onEvent?.('damage', { amount: 8 * dt });
      }
    }
  }

  renderFrame() {
    this.renderer.render(this.scene, this.camera);
  }

  afterDraw(cb) {
    const gl = this.renderer.getContext();
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  startLoop(onTick) {
    let last = performance.now();
    const tick = () => {
      if (this.disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      if (!this.paused) {
        onTick(dt);
      }
      this.renderFrame();

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };
    tick();
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    this.blockGeometry.dispose();
    Object.values(this.materials).forEach((m) => {
      if (m.map) m.map.dispose();
      m.dispose();
    });
    this.renderer.dispose();
  }
}
