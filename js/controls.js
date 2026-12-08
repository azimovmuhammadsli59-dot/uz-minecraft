// Desktop (Keyboard + Pointer Lock / Drag Look) & Mobile Touch Controls

export class InputControls {
  constructor({ canvas, player, settings, onPrimaryAction, onSecondaryAction, onToggleInventory, onTogglePause, onToggleCamera, onSelectSlot }) {
    this.canvas = canvas;
    this.player = player;
    this.settings = settings;
    this.onPrimaryAction = onPrimaryAction;
    this.onSecondaryAction = onSecondaryAction;
    this.onToggleInventory = onToggleInventory;
    this.onTogglePause = onTogglePause;
    this.onToggleCamera = onToggleCamera;
    this.onSelectSlot = onSelectSlot;

    this.keys = new Set();
    this.joyVec = { x: 0, y: 0 };
    this.touchJump = false;
    this.isDraggingLook = false;
    this.lastMouse = { x: 0, y: 0 };
    this.dragDist = 0;
    this.enabled = true;

    this.bindDesktop();
    this.bindMobile();
  }

  getMoveInput() {
    let moveX = this.joyVec.x;
    let moveZ = this.joyVec.y;

    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveZ += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveZ -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveX += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveX -= 1;

    return {
      moveX,
      moveZ,
      jump: this.keys.has('Space') || this.touchJump,
      sprint: this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'),
    };
  }

  bindDesktop() {
    this.onKeyDown = (e) => {
      if (e.code === 'Escape') {
        this.onTogglePause();
        return;
      }
      if (e.code === 'KeyE') {
        this.onToggleInventory();
        return;
      }
      if (!this.enabled) return;

      if (e.code === 'KeyV') {
        this.onToggleCamera();
        return;
      }
      if (e.code === 'KeyF') {
        this.player.toggleFly();
        return;
      }
      if (e.code.startsWith('Digit')) {
        const idx = Number(e.code.replace('Digit', '')) - 1;
        if (idx >= 0 && idx < 9) this.onSelectSlot(idx);
      }
      if (e.code === 'Space') e.preventDefault();
      this.keys.add(e.code);
    };

    this.onKeyUp = (e) => {
      this.keys.delete(e.code);
    };

    this.onMouseDown = (e) => {
      if (!this.enabled) return;
      if (e.button === 0) {
        this.isDraggingLook = true;
        this.dragDist = 0;
        this.lastMouse = { x: e.clientX, y: e.clientY };
        // Request pointer lock cleanly if supported
        if (document.pointerLockElement !== this.canvas && this.canvas.requestPointerLock) {
          try {
            const res = this.canvas.requestPointerLock();
            if (res && typeof res.catch === 'function') res.catch(() => {});
          } catch {
            // Drag look fallback remains active
          }
        }
      } else if (e.button === 2) {
        this.onSecondaryAction();
      }
    };

    this.onMouseMove = (e) => {
      if (!this.enabled) return;
      const sens = 0.0024 * (this.settings.mouseSensitivity || 1);
      if (document.pointerLockElement === this.canvas) {
        this.player.yaw -= e.movementX * sens;
        this.player.pitch = Math.max(-1.45, Math.min(1.45, this.player.pitch - e.movementY * sens));
      } else if (this.isDraggingLook) {
        const dx = e.clientX - this.lastMouse.x;
        const dy = e.clientY - this.lastMouse.y;
        this.dragDist += Math.hypot(dx, dy);
        this.lastMouse = { x: e.clientX, y: e.clientY };
        this.player.yaw -= dx * sens * 1.4;
        this.player.pitch = Math.max(-1.45, Math.min(1.45, this.player.pitch - dy * sens * 1.4));
      }
    };

    this.onMouseUp = (e) => {
      if (!this.enabled) return;
      if (e.button === 0) {
        if (document.pointerLockElement === this.canvas || this.dragDist < 6) {
          this.onPrimaryAction();
        }
        this.isDraggingLook = false;
      }
    };

    this.onContextMenu = (e) => e.preventDefault();

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    this.canvas.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mouseup', this.onMouseUp);
    this.canvas.addEventListener('contextmenu', this.onContextMenu);
  }

  bindMobile() {
    const mobilePanel = document.getElementById('mobile-controls');
    const isTouchDevice = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    const mode = this.settings.mobileControlsMode || 'auto';
    if (mode === 'on' || (mode === 'auto' && isTouchDevice)) {
      mobilePanel.classList.remove('hidden');
    } else {
      mobilePanel.classList.add('hidden');
    }

    const joyZone = document.getElementById('touch-joystick-zone');
    const joyKnob = document.getElementById('touch-joystick-knob');
    let joyTouchId = null;
    let joyCenter = { x: 0, y: 0 };

    this.onJoyStart = (e) => {
      const t = e.changedTouches[0];
      joyTouchId = t.identifier;
      const rect = joyZone.getBoundingClientRect();
      joyCenter = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    };

    this.onJoyMove = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === joyTouchId) {
          e.preventDefault();
          const maxR = 42;
          let dx = t.clientX - joyCenter.x;
          let dy = t.clientY - joyCenter.y;
          const dist = Math.hypot(dx, dy);
          if (dist > maxR) {
            dx = (dx / dist) * maxR;
            dy = (dy / dist) * maxR;
          }
          joyKnob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
          this.joyVec.x = dx / maxR;
          this.joyVec.y = -dy / maxR;
        }
      }
    };

    this.onJoyEnd = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === joyTouchId) {
          joyTouchId = null;
          joyKnob.style.transform = 'translate(-50%, -50%)';
          this.joyVec.x = 0;
          this.joyVec.y = 0;
        }
      }
    };

    joyZone.addEventListener('touchstart', this.onJoyStart, { passive: true });
    joyZone.addEventListener('touchmove', this.onJoyMove, { passive: false });
    joyZone.addEventListener('touchend', this.onJoyEnd);
    joyZone.addEventListener('touchcancel', this.onJoyEnd);

    const lookZone = document.getElementById('touch-look-zone');
    let lookTouchId = null;
    let lastLook = { x: 0, y: 0 };

    this.onLookStart = (e) => {
      const t = e.changedTouches[0];
      lookTouchId = t.identifier;
      lastLook = { x: t.clientX, y: t.clientY };
    };

    this.onLookMove = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === lookTouchId) {
          e.preventDefault();
          const dx = t.clientX - lastLook.x;
          const dy = t.clientY - lastLook.y;
          lastLook = { x: t.clientX, y: t.clientY };
          this.player.yaw -= dx * 0.006;
          this.player.pitch = Math.max(-1.45, Math.min(1.45, this.player.pitch - dy * 0.006));
        }
      }
    };

    this.onLookEnd = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === lookTouchId) lookTouchId = null;
      }
    };

    lookZone.addEventListener('touchstart', this.onLookStart, { passive: true });
    lookZone.addEventListener('touchmove', this.onLookMove, { passive: false });
    lookZone.addEventListener('touchend', this.onLookEnd);

    const breakBtn = document.getElementById('touch-break-btn');
    const placeBtn = document.getElementById('touch-place-btn');
    const jumpBtn = document.getElementById('touch-jump-btn');
    const invBtn = document.getElementById('touch-inv-btn');

    this.onBreakTap = () => this.onPrimaryAction();
    this.onPlaceTap = () => this.onSecondaryAction();
    this.onJumpStart = (e) => { e.preventDefault(); this.touchJump = true; };
    this.onJumpEnd = () => { this.touchJump = false; };
    this.onInvTap = () => this.onToggleInventory();

    breakBtn.addEventListener('click', this.onBreakTap);
    placeBtn.addEventListener('click', this.onPlaceTap);
    jumpBtn.addEventListener('touchstart', this.onJumpStart, { passive: false });
    jumpBtn.addEventListener('touchend', this.onJumpEnd);
    invBtn.addEventListener('click', this.onInvTap);

    this._cleanupMobile = () => {
      joyZone.removeEventListener('touchstart', this.onJoyStart);
      joyZone.removeEventListener('touchmove', this.onJoyMove);
      joyZone.removeEventListener('touchend', this.onJoyEnd);
      joyZone.removeEventListener('touchcancel', this.onJoyEnd);
      lookZone.removeEventListener('touchstart', this.onLookStart);
      lookZone.removeEventListener('touchmove', this.onLookMove);
      lookZone.removeEventListener('touchend', this.onLookEnd);
      breakBtn.removeEventListener('click', this.onBreakTap);
      placeBtn.removeEventListener('click', this.onPlaceTap);
      jumpBtn.removeEventListener('touchstart', this.onJumpStart);
      jumpBtn.removeEventListener('touchend', this.onJumpEnd);
      invBtn.removeEventListener('click', this.onInvTap);
    };
  }

  dispose() {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.canvas.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mouseup', this.onMouseUp);
    this.canvas.removeEventListener('contextmenu', this.onContextMenu);
    this._cleanupMobile?.();
    if (document.pointerLockElement === this.canvas && document.exitPointerLock) {
      document.exitPointerLock();
    }
  }
}
