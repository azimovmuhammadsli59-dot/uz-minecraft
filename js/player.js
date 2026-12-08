// Player Character, Physics, AABB Voxel Collision & Camera Controller

import * as THREE from 'three';
import { SHOP_ITEMS } from './shop.js';
import { soundEngine } from './audio.js';

export class PlayerController {
  constructor({ engine, game, shopState, savedWorld, onDistance, onDamage }) {
    this.engine = engine;
    this.game = game;
    this.onDistance = onDistance;
    this.onDamage = onDamage;

    const spawnY = engine.world.getSurfaceHeight(0, 0) + 1.2;
    this.position = new THREE.Vector3(
      savedWorld?.playerPos?.x ?? 0.5,
      savedWorld?.playerPos?.y ?? spawnY,
      savedWorld?.playerPos?.z ?? 0.5
    );
    this.velocity = new THREE.Vector3(0, 0, 0);
    this.yaw = savedWorld?.playerYaw ?? 0;
    this.pitch = -0.15;

    this.onGround = false;
    this.thirdPerson = game.ageGroup === '3-5';
    this.flying = false;
    this.canFly = game.gameMode === 'Kreativ' || game.gameMode === 'Qurilish' || game.ageGroup === '3-5';

    this.health = savedWorld?.health ?? 100;
    this.hunger = savedWorld?.hunger ?? 100;
    this.distanceAccum = 0;
    this.stepTimer = 0;

    this.buildAvatar(shopState?.equippedSkin || 'skin_yashil');
  }

  buildAvatar(skinId) {
    const skin = SHOP_ITEMS.find((s) => s.id === skinId) || SHOP_ITEMS[0];
    this.avatar = new THREE.Group();

    const makeBox = (w, h, d, color, roughness = 0.65) =>
      new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.1 })
      );

    const head = makeBox(0.46, 0.46, 0.46, '#fde68a', 0.6);
    head.position.y = 1.48;
    const visor = makeBox(0.38, 0.12, 0.06, skin.color, 0.3);
    visor.position.set(0, 1.5, -0.22);

    const torso = makeBox(0.5, 0.64, 0.28, skin.color, 0.65);
    torso.position.y = 0.94;

    this.armL = makeBox(0.18, 0.58, 0.2, skin.accent, 0.7);
    this.armL.position.set(-0.36, 0.94, 0);
    this.armR = makeBox(0.18, 0.58, 0.2, skin.accent, 0.7);
    this.armR.position.set(0.36, 0.94, 0);

    this.legL = makeBox(0.2, 0.58, 0.22, '#1e293b', 0.8);
    this.legL.position.set(-0.13, 0.3, 0);
    this.legR = makeBox(0.2, 0.58, 0.22, '#1e293b', 0.8);
    this.legR.position.set(0.13, 0.3, 0);

    this.avatar.add(head, visor, torso, this.armL, this.armR, this.legL, this.legR);
    this.avatar.traverse((c) => {
      if (c.isMesh) {
        c.castShadow = true;
        c.receiveShadow = true;
      }
    });
    this.engine.scene.add(this.avatar);
  }

  toggleCameraView() {
    this.thirdPerson = !this.thirdPerson;
    return this.thirdPerson;
  }

  toggleFly() {
    if (!this.canFly) return false;
    this.flying = !this.flying;
    this.velocity.y = 0;
    return this.flying;
  }

  collidesAt(nx, ny, nz) {
    const r = 0.28;
    const h = 1.72;
    const world = this.engine.world;
    const minX = Math.floor(nx - r);
    const maxX = Math.floor(nx + r);
    const minY = Math.floor(ny);
    const maxY = Math.floor(ny + h);
    const minZ = Math.floor(nz - r);
    const maxZ = Math.floor(nz + r);

    for (let x = minX; x <= maxX; x++) {
      for (let y = minY; y <= maxY; y++) {
        for (let z = minZ; z <= maxZ; z++) {
          if (world.isSolid(x, y, z)) return true;
        }
      }
    }
    return false;
  }

  update(dt, inputState) {
    const speed = (inputState.sprint ? 7.8 : 4.8) * (this.flying ? 1.45 : 1.0);
    const forwardX = -Math.sin(this.yaw);
    const forwardZ = -Math.cos(this.yaw);
    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);

    let moveX = inputState.moveX;
    let moveZ = inputState.moveZ;
    const mag = Math.hypot(moveX, moveZ);
    if (mag > 1) {
      moveX /= mag;
      moveZ /= mag;
    }

    const wishX = (forwardX * moveZ + rightX * moveX) * speed;
    const wishZ = (forwardZ * moveZ + rightZ * moveX) * speed;

    this.velocity.x = THREE.MathUtils.damp(this.velocity.x, wishX, 14, dt);
    this.velocity.z = THREE.MathUtils.damp(this.velocity.z, wishZ, 14, dt);

    const feetBlock = this.engine.world.getBlock(
      Math.floor(this.position.x),
      Math.floor(this.position.y + 0.2),
      Math.floor(this.position.z)
    );
    const inWater = feetBlock === 'water';

    if (this.flying) {
      const targetVy = inputState.jump ? 6.2 : inputState.sprint ? -5.0 : 0;
      this.velocity.y = THREE.MathUtils.damp(this.velocity.y, targetVy, 10, dt);
    } else {
      const gravity = inWater ? -7.5 : -22;
      this.velocity.y += gravity * dt;
      if (inputState.jump) {
        if (inWater) {
          this.velocity.y = 4.2;
        } else if (this.onGround) {
          this.velocity.y = 8.4;
          this.onGround = false;
          soundEngine.playJump();
        }
      }
    }

    const prevX = this.position.x;
    const prevZ = this.position.z;

    // Separate axis collision resolution
    const nextX = this.position.x + this.velocity.x * dt;
    if (!this.collidesAt(nextX, this.position.y, this.position.z)) {
      this.position.x = nextX;
    } else {
      this.velocity.x = 0;
    }

    const nextZ = this.position.z + this.velocity.z * dt;
    if (!this.collidesAt(this.position.x, this.position.y, nextZ)) {
      this.position.z = nextZ;
    } else {
      this.velocity.z = 0;
    }

    const nextY = this.position.y + this.velocity.y * dt;
    if (!this.collidesAt(this.position.x, nextY, this.position.z)) {
      this.position.y = nextY;
      this.onGround = false;
    } else {
      if (this.velocity.y < 0) {
        this.onGround = true;
      }
      this.velocity.y = 0;
    }

    // Void safety respawn
    if (this.position.y < -12) {
      const sy = this.engine.world.getSurfaceHeight(0, 0) + 2;
      this.position.set(0.5, sy, 0.5);
      this.velocity.set(0, 0, 0);
    }

    // Track distance & footstep sounds
    const moved = Math.hypot(this.position.x - prevX, this.position.z - prevZ);
    if (moved > 0.002) {
      this.distanceAccum += moved;
      if (this.distanceAccum >= 1) {
        const whole = Math.floor(this.distanceAccum);
        this.distanceAccum -= whole;
        this.onDistance?.(whole);
      }
      if (this.onGround || inWater) {
        this.stepTimer += dt;
        if (this.stepTimer > (inputState.sprint ? 0.28 : 0.42)) {
          this.stepTimer = 0;
          soundEngine.playStep(inWater);
        }
      }
    }

    // Survival hunger & regeneration
    if (this.game.gameMode === 'Omon qolish' || this.game.gameMode === 'Sinov') {
      this.hunger = Math.max(0, this.hunger - dt * (inputState.sprint ? 0.42 : 0.16));
      if (this.hunger <= 0) {
        this.applyDamage(dt * 3);
      } else if (this.hunger > 75 && this.health < 100) {
        this.health = Math.min(100, this.health + dt * 1.4);
      }
    }

    // Stream chunks dynamically as player travels
    this.engine.loadChunksAround(this.position.x, this.position.z);

    // Update avatar transform & limb animation
    this.avatar.visible = this.thirdPerson;
    this.avatar.position.copy(this.position);
    this.avatar.rotation.y = this.yaw;

    const walkSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    if (walkSpeed > 0.35 && this.onGround) {
      const swing = Math.sin(performance.now() * 0.012) * Math.min(0.7, walkSpeed * 0.12);
      this.legL.rotation.x = swing;
      this.legR.rotation.x = -swing;
      this.armL.rotation.x = -swing * 0.8;
      this.armR.rotation.x = swing * 0.8;
    } else {
      this.legL.rotation.x = THREE.MathUtils.damp(this.legL.rotation.x, 0, 12, dt);
      this.legR.rotation.x = THREE.MathUtils.damp(this.legR.rotation.x, 0, 12, dt);
      this.armL.rotation.x = THREE.MathUtils.damp(this.armL.rotation.x, 0, 12, dt);
      this.armR.rotation.x = THREE.MathUtils.damp(this.armR.rotation.x, 0, 12, dt);
    }

    // Position camera (1st-person or 3rd-person follow)
    const cam = this.engine.camera;
    const eyeY = this.position.y + 1.54;
    if (!this.thirdPerson) {
      cam.position.set(this.position.x, eyeY, this.position.z);
      cam.rotation.order = 'YXZ';
      cam.rotation.y = this.yaw;
      cam.rotation.x = this.pitch;
    } else {
      const dist = 4.6;
      const offsetX = Math.sin(this.yaw) * Math.cos(this.pitch * 0.7) * dist;
      const offsetZ = Math.cos(this.yaw) * Math.cos(this.pitch * 0.7) * dist;
      const offsetY = -Math.sin(this.pitch * 0.7) * dist + 1.1;
      const targetCamPos = new THREE.Vector3(
        this.position.x + offsetX,
        Math.max(this.position.y + 0.6, eyeY + offsetY),
        this.position.z + offsetZ
      );
      cam.position.lerp(targetCamPos, 1 - Math.exp(-14 * dt));
      cam.lookAt(this.position.x, eyeY - 0.15, this.position.z);
    }
  }

  applyDamage(amount) {
    if (this.game.gameMode === 'Kreativ' || this.game.ageGroup === '3-5') return;
    this.health = Math.max(0, this.health - amount);
    if (this.health <= 0) {
      this.health = 100;
      this.hunger = 100;
      const sy = this.engine.world.getSurfaceHeight(0, 0) + 2;
      this.position.set(0.5, sy, 0.5);
      this.velocity.set(0, 0, 0);
      this.onDamage?.('respawn');
    }
  }

  eatFood(restoreHunger = 35, restoreHealth = 20) {
    this.hunger = Math.min(100, this.hunger + restoreHunger);
    this.health = Math.min(100, this.health + restoreHealth);
  }
}
