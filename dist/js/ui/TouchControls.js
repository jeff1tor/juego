/**
 * Multi-Touch Controls (Touch.identifier + Pointer fallback) & Portrait Rotation Lock
 * - Supports simultaneous multi-finger play on iOS Safari (steer with left thumb while
 *   accelerating & boosting with right thumb, including smooth thumb-slide between ◀ and ▶).
 * - Blocks iOS Safari pinch-zoom & double-tap gestures on canvas/buttons.
 * - Shows #rotate-overlay and auto-pauses race when a mobile/touch device is in portrait mode.
 */
export class TouchControls {
  constructor(callbacks = {}) {
    this.callbacks = callbacks;
    this.container = document.getElementById('touch-controls');
    this.rotateOverlay = document.getElementById('rotate-overlay');
    this.pitchUpBtn = document.getElementById('touch-pitch-up');
    this.pitchDownBtn = document.getElementById('touch-pitch-down');
    this.brakeBtn = document.getElementById('touch-brake');

    this.isTouchDevice =
      'ontouchstart' in window ||
      navigator.maxTouchPoints > 0 ||
      Boolean(window.matchMedia?.('(pointer: coarse)')?.matches);

    this.manualOverride = null; // null = auto, true = force on, false = force off
    this.isPortraitBlocked = false;

    this.state = {
      left: false,
      right: false,
      up: false,
      down: false,
      accelerate: false,
      brake: false,
      boost: false
    };

    // Map<touchIdentifierOrPointerId, { stateKey, btnEl }>
    this.activeTouches = new Map();
    this.buttonMeta = new Map();

    this._installIOSGestureLocks();
    this._bindTouchButtons();
    this._bindOrientationWatcher();
    this.syncVisibility(false);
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

  _installIOSGestureLocks() {
    // Prevent iOS Safari pinch-zoom gestures globally
    ['gesturestart', 'gesturechange', 'gestureend'].forEach((evt) => {
      document.addEventListener(evt, (e) => e.preventDefault(), { passive: false });
    });

    // Prevent double-tap zoom & elastic bounce on touch controls and canvas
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
    const show = inRaceActive && this.isActive() && !this.isPortraitBlocked;
    this.container.classList.toggle('hidden', !show);
    document.body.classList.toggle('touch-ui-active', show);

    if (show) {
      this.pitchUpBtn?.classList.toggle('hidden', !isJetMode);
      this.pitchDownBtn?.classList.toggle('hidden', !isJetMode);
      this.brakeBtn?.classList.toggle('hidden', isJetMode);
    } else {
      this.resetAll();
    }
  }

  resetAll() {
    this.activeTouches.clear();
    this._recomputeStateFromActiveTouches();
  }

  _recomputeStateFromActiveTouches() {
    const prevAccel = this.state.accelerate;

    Object.keys(this.state).forEach((k) => {
      this.state[k] = false;
    });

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

  _registerHoldButton(id, stateKey, onPressOnce = null) {
    const el = document.getElementById(id);
    if (!el) return;

    const meta = { id, el, stateKey, onPressOnce };
    this.buttonMeta.set(id, meta);

    // Native Multi-Touch Events with Touch.identifier tracking (bulletproof on iOS Safari!)
    el.addEventListener(
      'touchstart',
      (e) => {
        e.preventDefault();
        this.callbacks.onAnyInput?.();
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          const key = `t_${t.identifier}`;
          const alreadyHad = this.activeTouches.has(key);
          this.activeTouches.set(key, { stateKey, el });
          if (!alreadyHad && onPressOnce) onPressOnce();
        }
        this._recomputeStateFromActiveTouches();
      },
      { passive: false }
    );

    // Allow smooth thumb sliding between adjacent steering buttons (◀ <-> ▶)
    el.addEventListener(
      'touchmove',
      (e) => {
        e.preventDefault();
        let changed = false;
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          const key = `t_${t.identifier}`;
          const targetEl = document.elementFromPoint(t.clientX, t.clientY);
          const btnEl = targetEl?.closest?.('.touch-btn');
          if (btnEl && this.buttonMeta.has(btnEl.id)) {
            const targetMeta = this.buttonMeta.get(btnEl.id);
            const curr = this.activeTouches.get(key);
            if (!curr || curr.stateKey !== targetMeta.stateKey) {
              this.activeTouches.set(key, { stateKey: targetMeta.stateKey, el: targetMeta.el });
              changed = true;
            }
          }
        }
        if (changed) this._recomputeStateFromActiveTouches();
      },
      { passive: false }
    );

    const endTouch = (e) => {
      e.preventDefault();
      for (let i = 0; i < e.changedTouches.length; i++) {
        this.activeTouches.delete(`t_${e.changedTouches[i].identifier}`);
      }
      this._recomputeStateFromActiveTouches();
    };
    el.addEventListener('touchend', endTouch, { passive: false });
    el.addEventListener('touchcancel', endTouch, { passive: false });

    // Pointer Events fallback for mouse / stylus testing (skip pointerType === 'touch' to avoid double-fire)
    el.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') return;
      e.preventDefault();
      this.callbacks.onAnyInput?.();
      const key = `p_${e.pointerId}`;
      this.activeTouches.set(key, { stateKey, el });
      if (onPressOnce) onPressOnce();
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture errors
      }
      this._recomputeStateFromActiveTouches();
    });

    const endPointer = (e) => {
      if (e.pointerType === 'touch') return;
      if (this.activeTouches.delete(`p_${e.pointerId}`)) {
        this._recomputeStateFromActiveTouches();
      }
    };
    el.addEventListener('pointerup', endPointer);
    el.addEventListener('pointercancel', endPointer);
    el.addEventListener('lostpointercapture', endPointer);
  }

  _bindTouchButtons() {
    this._registerHoldButton('touch-left', 'left');
    this._registerHoldButton('touch-right', 'right');
    this._registerHoldButton('touch-pitch-up', 'up');
    this._registerHoldButton('touch-pitch-down', 'down');
    this._registerHoldButton('touch-brake', 'brake');
    this._registerHoldButton('touch-accel', 'accelerate');
    this._registerHoldButton('touch-boost', 'boost', () => {
      this.callbacks.onBoostPress?.();
    });

    const transBtn = document.getElementById('touch-transform');
    if (transBtn) {
      transBtn.addEventListener(
        'touchstart',
        (e) => {
          e.preventDefault();
          this.callbacks.onAnyInput?.();
          transBtn.classList.add('pressed');
          this.callbacks.onTransform?.();
        },
        { passive: false }
      );
      const releaseTrans = () => transBtn.classList.remove('pressed');
      transBtn.addEventListener('touchend', releaseTrans, { passive: false });
      transBtn.addEventListener('touchcancel', releaseTrans, { passive: false });

      transBtn.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'touch') return;
        e.preventDefault();
        this.callbacks.onAnyInput?.();
        transBtn.classList.add('pressed');
        this.callbacks.onTransform?.();
      });
      transBtn.addEventListener('pointerup', releaseTrans);
      transBtn.addEventListener('pointercancel', releaseTrans);
    }
  }

  applyToController(controller) {
    if (!this.isActive() || this.isPortraitBlocked) return false;

    const steer = (this.state.left ? 1 : 0) - (this.state.right ? 1 : 0);
    const pitch = (this.state.up ? 1 : 0) - (this.state.down ? 1 : 0);

    controller.analog.steer = steer;
    controller.analog.pitch = pitch;
    controller.analog.throttle = this.state.accelerate ? 1 : 0;
    controller.analog.brake = this.state.brake ? 1 : 0;
    controller.analog.boost = this.state.boost;

    return (
      steer !== 0 ||
      pitch !== 0 ||
      this.state.accelerate ||
      this.state.brake ||
      this.state.boost
    );
  }
}
