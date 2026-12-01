/**
 * Console-Grade Multi-Touch Controls (iOS Safari & Mobile Landscape)
 * - Left: Soft floating virtual joystick with deadzone + progressive sensitivity curve
 *   (precision F1 steering + smooth Jet roll/pitch control on a single thumb).
 * - Right: Ergonomic translucent circular action arc (Accelerate, Brake/Drift,
 *   Turbo DRS, contextual glowing Transform, and optional Auto-Accelerate).
 * - True independent Touch.identifier tracking + Pointer fallback + haptic & audio feedback.
 * - Portrait orientation lock with automatic pause overlay.
 */
export class TouchControls {
  constructor(callbacks = {}) {
    this.callbacks = callbacks;
    this.container = document.getElementById('touch-controls');
    this.rotateOverlay = document.getElementById('rotate-overlay');

    // Left Virtual Joystick elements
    this.joyZone = document.getElementById('touch-joystick-zone');
    this.joyBase = document.getElementById('touch-joy-base');
    this.joyKnob = document.getElementById('touch-joy-knob');
    this.joyPitchUp = document.getElementById('joy-pitch-up');
    this.joyPitchDown = document.getElementById('joy-pitch-down');

    // Right Action buttons
    this.accelBtn = document.getElementById('touch-accel');
    this.brakeBtn = document.getElementById('touch-brake');
    this.boostBtn = document.getElementById('touch-boost');
    this.transformBtn = document.getElementById('touch-transform');
    this.autoAccelBtn = document.getElementById('touch-auto-accel');

    this.isTouchDevice =
      'ontouchstart' in window ||
      navigator.maxTouchPoints > 0 ||
      Boolean(window.matchMedia?.('(pointer: coarse)')?.matches);

    this.manualOverride = null; // null = auto, true = force on, false = force off
    this.isPortraitBlocked = false;
    this.isJetMode = false;
    this.autoAccel = false;

    // Independent Virtual Joystick State
    this.joyMaxRadius = 42;
    this.joyTouchId = null; // e.g. 't_0' or 'p_1'
    this.joyOriginX = 0;
    this.joyOriginY = 0;
    this.joySteer = 0; // -1 (right) .. +1 (left)
    this.joyPitch = 0; // -1 (nose down) .. +1 (nose up)

    // Independent Right-Side Multi-Touch Button State
    this.state = {
      accelerate: false,
      brake: false,
      boost: false
    };
    this.activeTouches = new Map();
    this.buttonMeta = new Map();

    this._installIOSGestureLocks();
    this._bindVirtualJoystick();
    this._bindActionButtons();
    this._bindOrientationWatcher();
    this.syncVisibility(false, false);
    this.checkOrientation();
  }

  isActive() {
    return this.manualOverride !== null ? this.manualOverride : Boolean(this.isTouchDevice);
  }

  toggleManualOverride() {
    if (this.manualOverride === null) {
      this.manualOverride = !this.isTouchDevice;
    } else {
      this.manualOverride = !this.manualOverride;
    }
    return this.isActive();
  }

  setAutoAccel(enabled) {
    this.autoAccel = Boolean(enabled);
    this.autoAccelBtn?.classList.toggle('active', this.autoAccel);
    this.accelBtn?.classList.toggle('auto-on', this.autoAccel);
    this._haptic(12);
    return this.autoAccel;
  }

  toggleAutoAccel() {
    return this.setAutoAccel(!this.autoAccel);
  }

  setTransformHighlight(isHighlighted) {
    this.transformBtn?.classList.toggle('is-highlighted', Boolean(isHighlighted));
  }

  _haptic(pattern = 12) {
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(pattern);
      }
    } catch {
      // Safe no-op on unsupported browsers
    }
  }

  _installIOSGestureLocks() {
    ['gesturestart', 'gesturechange', 'gestureend'].forEach((evt) => {
      document.addEventListener(evt, (e) => e.preventDefault(), { passive: false });
    });

    if (this.container) {
      this.container.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
    }
  }

  _bindOrientationWatcher() {
    const onResizeOrRotate = () => this.checkOrientation();
    window.addEventListener('resize', onResizeOrRotate);
    window.addEventListener('orientationchange', onResizeOrRotate);
    if (window.screen?.orientation?.addEventListener) {
      window.screen.orientation.addEventListener('change', onResizeOrRotate);
    }
  }

  checkOrientation() {
    const isPortraitViewport = window.innerHeight > window.innerWidth && window.innerWidth < 920;
    const shouldBlock = (this.isTouchDevice || this.manualOverride === true) && isPortraitViewport;

    if (shouldBlock !== this.isPortraitBlocked) {
      this.isPortraitBlocked = shouldBlock;
      if (this.rotateOverlay) {
        this.rotateOverlay.classList.toggle('hidden', !shouldBlock);
      }
      if (shouldBlock) {
        this.resetAll();
      }
      this.callbacks.onOrientationPauseChange?.(shouldBlock);
    }
    return shouldBlock;
  }

  syncVisibility(inRaceActive, isJetMode = false) {
    if (!this.container) return;
    this.isJetMode = isJetMode;
    const show = inRaceActive && this.isActive() && !this.isPortraitBlocked;
    this.container.classList.toggle('hidden', !show);
    document.body.classList.toggle('touch-ui-active', show);

    if (show) {
      this.joyPitchUp?.classList.toggle('hidden', !isJetMode);
      this.joyPitchDown?.classList.toggle('hidden', !isJetMode);
    } else {
      this.resetAll();
    }
  }

  resetAll() {
    this._resetJoystick();
    this.activeTouches.clear();
    this._recomputeButtonState();
  }

  /* =========================================================
     LEFT FLOATING VIRTUAL JOYSTICK (PROGRESSIVE SENSITIVITY)
     ========================================================= */
  _applyProgressiveCurve(rawNormalized) {
    const deadzone = 0.07;
    const mag = Math.abs(rawNormalized);
    if (mag <= deadzone) return 0;
    const scaled = Math.min(1, (mag - deadzone) / (1 - deadzone));
    // Smooth progressive curve: surgical precision near center, full response at edge
    return Math.sign(rawNormalized) * Math.pow(scaled, 1.42);
  }

  _startJoystick(id, clientX, clientY) {
    if (!this.joyZone || !this.joyBase || !this.joyKnob) return;
    this.callbacks.onAnyInput?.();

    const zoneRect = this.joyZone.getBoundingClientRect();
    const defaultCx = zoneRect.left + zoneRect.width * 0.5;
    const defaultCy = zoneRect.top + zoneRect.height * 0.5;

    // Gentle floating offset clamped within ±22px so thumb always feels centered naturally
    const shiftX = Math.max(-22, Math.min(22, clientX - defaultCx));
    const shiftY = Math.max(-22, Math.min(22, clientY - defaultCy));

    this.joyTouchId = id;
    this.joyOriginX = defaultCx + shiftX;
    this.joyOriginY = defaultCy + shiftY;

    this.joyBase.classList.add('active');
    this.joyBase.style.transform = `translate3d(${shiftX.toFixed(1)}px, ${shiftY.toFixed(1)}px, 0)`;
    this._haptic(8);
    this._updateJoystickPosition(clientX, clientY);
  }

  _updateJoystickPosition(clientX, clientY) {
    const dx = clientX - this.joyOriginX;
    const dy = clientY - this.joyOriginY;
    const dist = Math.hypot(dx, dy);
    const maxR = this.joyMaxRadius;

    let clampedX = dx;
    let clampedY = dy;
    if (dist > maxR && dist > 0.001) {
      clampedX = (dx / dist) * maxR;
      clampedY = (dy / dist) * maxR;
    }

    if (this.joyKnob) {
      this.joyKnob.style.transform = `translate3d(${clampedX.toFixed(1)}px, ${clampedY.toFixed(1)}px, 0)`;
    }

    // X: dragging left (-dx) steers left (+1); dragging right (+dx) steers right (-1)
    this.joySteer = this._applyProgressiveCurve(-clampedX / maxR);
    // Y: dragging up (-dy) pitches nose up (+1); dragging down (+dy) pitches nose down (-1)
    this.joyPitch = this._applyProgressiveCurve(-clampedY / maxR);
  }

  _resetJoystick() {
    this.joyTouchId = null;
    this.joySteer = 0;
    this.joyPitch = 0;
    if (this.joyBase) {
      this.joyBase.classList.remove('active');
      this.joyBase.style.transform = 'translate3d(0, 0, 0)';
    }
    if (this.joyKnob) {
      this.joyKnob.style.transform = 'translate3d(0, 0, 0)';
    }
  }

  _bindVirtualJoystick() {
    if (!this.joyZone) return;

    // Native Multi-Touch Events for iOS Safari
    this.joyZone.addEventListener(
      'touchstart',
      (e) => {
        e.preventDefault();
        if (this.joyTouchId !== null) return;
        const t = e.changedTouches[0];
        if (!t) return;
        this._startJoystick(`t_${t.identifier}`, t.clientX, t.clientY);
      },
      { passive: false }
    );

    this.joyZone.addEventListener(
      'touchmove',
      (e) => {
        e.preventDefault();
        if (this.joyTouchId === null) return;
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          if (`t_${t.identifier}` === this.joyTouchId) {
            this._updateJoystickPosition(t.clientX, t.clientY);
            break;
          }
        }
      },
      { passive: false }
    );

    const endJoyTouch = (e) => {
      e.preventDefault();
      if (this.joyTouchId === null) return;
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (`t_${e.changedTouches[i].identifier}` === this.joyTouchId) {
          this._resetJoystick();
          break;
        }
      }
    };
    this.joyZone.addEventListener('touchend', endJoyTouch, { passive: false });
    this.joyZone.addEventListener('touchcancel', endJoyTouch, { passive: false });

    // Pointer fallback for mouse/stylus testing (skip touch to prevent double-fire)
    this.joyZone.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') return;
      e.preventDefault();
      if (this.joyTouchId !== null) return;
      try {
        this.joyZone.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture errors
      }
      this._startJoystick(`p_${e.pointerId}`, e.clientX, e.clientY);
    });

    this.joyZone.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      if (`p_${e.pointerId}` !== this.joyTouchId) return;
      this._updateJoystickPosition(e.clientX, e.clientY);
    });

    const endJoyPointer = (e) => {
      if (e.pointerType === 'touch') return;
      if (`p_${e.pointerId}` === this.joyTouchId) {
        this._resetJoystick();
      }
    };
    this.joyZone.addEventListener('pointerup', endJoyPointer);
    this.joyZone.addEventListener('pointercancel', endJoyPointer);
    this.joyZone.addEventListener('lostpointercapture', endJoyPointer);
  }

  /* =========================================================
     RIGHT CIRCULAR ERGONOMIC ACTION BUTTONS
     ========================================================= */
  _recomputeButtonState() {
    const prevAccel = this.state.accelerate;

    this.state.accelerate = false;
    this.state.brake = false;
    this.state.boost = false;

    for (const meta of this.buttonMeta.values()) {
      meta.el.classList.remove('pressed');
    }

    for (const entry of this.activeTouches.values()) {
      if (entry.stateKey && entry.stateKey in this.state) {
        this.state[entry.stateKey] = true;
      }
      if (entry.el) {
        entry.el.classList.add('pressed');
      }
    }

    if (this.state.accelerate !== prevAccel) {
      this.callbacks.onThrottleEdge?.(this.state.accelerate);
    }
  }

  _registerHoldButton(el, stateKey, { haptic = 12, onPressOnce = null } = {}) {
    if (!el) return;
    this.buttonMeta.set(el.id, { el, stateKey });

    el.addEventListener(
      'touchstart',
      (e) => {
        e.preventDefault();
        this.callbacks.onAnyInput?.();
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          const key = `t_${t.identifier}`;
          const isNew = !this.activeTouches.has(key);
          this.activeTouches.set(key, { stateKey, el });
          if (isNew) {
            this._haptic(haptic);
            onPressOnce?.();
          }
        }
        this._recomputeButtonState();
      },
      { passive: false }
    );

    const endTouch = (e) => {
      e.preventDefault();
      for (let i = 0; i < e.changedTouches.length; i++) {
        this.activeTouches.delete(`t_${e.changedTouches[i].identifier}`);
      }
      this._recomputeButtonState();
    };
    el.addEventListener('touchend', endTouch, { passive: false });
    el.addEventListener('touchcancel', endTouch, { passive: false });

    // Pointer fallback for non-touch testing
    el.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') return;
      e.preventDefault();
      this.callbacks.onAnyInput?.();
      const key = `p_${e.pointerId}`;
      this.activeTouches.set(key, { stateKey, el });
      this._haptic(haptic);
      onPressOnce?.();
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
      this._recomputeButtonState();
    });

    const endPointer = (e) => {
      if (e.pointerType === 'touch') return;
      if (this.activeTouches.delete(`p_${e.pointerId}`)) {
        this._recomputeButtonState();
      }
    };
    el.addEventListener('pointerup', endPointer);
    el.addEventListener('pointercancel', endPointer);
    el.addEventListener('lostpointercapture', endPointer);
  }

  _registerTapButton(el, { haptic = 16, onTap }) {
    if (!el) return;

    const trigger = () => {
      this.callbacks.onAnyInput?.();
      el.classList.add('pressed');
      this._haptic(haptic);
      onTap?.();
    };
    const release = () => el.classList.remove('pressed');

    el.addEventListener(
      'touchstart',
      (e) => {
        e.preventDefault();
        trigger();
      },
      { passive: false }
    );
    el.addEventListener('touchend', release, { passive: false });
    el.addEventListener('touchcancel', release, { passive: false });

    el.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') return;
      e.preventDefault();
      trigger();
    });
    el.addEventListener('pointerup', release);
    el.addEventListener('pointercancel', release);
  }

  _bindActionButtons() {
    this._registerHoldButton(this.accelBtn, 'accelerate', {
      haptic: 10,
      onPressOnce: () => this.callbacks.onButtonFeedback?.('accel')
    });
    this._registerHoldButton(this.brakeBtn, 'brake', {
      haptic: 12,
      onPressOnce: () => this.callbacks.onButtonFeedback?.('brake')
    });
    this._registerHoldButton(this.boostBtn, 'boost', {
      haptic: [16, 22, 16],
      onPressOnce: () => this.callbacks.onBoostPress?.()
    });

    this._registerTapButton(this.transformBtn, {
      haptic: [18, 26, 24],
      onTap: () => this.callbacks.onTransform?.()
    });

    this._registerTapButton(this.autoAccelBtn, {
      haptic: 14,
      onTap: () => {
        const next = this.toggleAutoAccel();
        this.callbacks.onAutoAccelChange?.(next);
      }
    });
  }

  applyToController(controller, isRacingLive = true) {
    if (!this.isActive() || this.isPortraitBlocked) return false;

    const wantsAutoThrottle = this.autoAccel && isRacingLive && !this.state.brake;
    const throttleVal = this.state.accelerate || wantsAutoThrottle ? 1 : 0;

    controller.analog.steer = this.joySteer;
    controller.analog.pitch = this.isJetMode ? this.joyPitch : 0;
    controller.analog.throttle = throttleVal;
    controller.analog.brake = this.state.brake ? 1 : 0;
    controller.analog.boost = this.state.boost;

    return (
      Math.abs(this.joySteer) > 0.001 ||
      Math.abs(this.joyPitch) > 0.001 ||
      throttleVal > 0 ||
      this.state.brake ||
      this.state.boost
    );
  }
}
