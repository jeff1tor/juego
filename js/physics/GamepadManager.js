/**
 * Browser Gamepad API Controller Support
 * Mapping (Standard Gamepad Layout):
 * - Left Stick X (axes[0]) / D-Pad Left-Right (14/15): Steer (F1) / Bank & Turn (Airliner)
 * - Left Stick Y (axes[1]) / D-Pad Up-Down (12/13): Pitch Nose Up/Down (Airliner)
 * - Right Trigger RT/R2 (buttons[7]) or A/Cross (buttons[0]): Accelerate (+ Perfect Start)
 * - Left Trigger LT/L2 (buttons[6]): Brake / Reverse
 * - RB/R1 (buttons[5]) or B/Circle (buttons[1]): Turbo DRS / Max Turbines
 * - Y/Triangle (buttons[3]) or X/Square (buttons[2]): Transform F1 <-> Airliner
 * - LB/L1 (buttons[4]): Cycle Broadcast Camera
 * - Start / Options (buttons[9]): Toggle Pause Menu
 */
export class GamepadManager {
  constructor(callbacks = {}) {
    this.callbacks = callbacks;
    this.connected = false;
    this.deadzone = 0.15;

    this._prevAccel = false;
    this._prevBoost = false;
    this._prevTransform = false;
    this._prevCam = false;
    this._prevPause = false;

    window.addEventListener('gamepadconnected', () => {
      this.connected = true;
      this.callbacks.onConnectionChange?.(true);
    });

    window.addEventListener('gamepaddisconnected', () => {
      const pads = navigator.getGamepads ? Array.from(navigator.getGamepads()).filter(Boolean) : [];
      this.connected = pads.length > 0;
      this.callbacks.onConnectionChange?.(this.connected);
    });
  }

  _applyDeadzone(val) {
    if (Math.abs(val) < this.deadzone) return 0;
    return (val - Math.sign(val) * this.deadzone) / (1 - this.deadzone);
  }

  poll(controller, canControlVehicle = true) {
    if (!navigator.getGamepads) return false;
    const pads = navigator.getGamepads();
    let pad = null;
    for (let i = 0; i < pads.length; i++) {
      if (pads[i] && pads[i].connected) {
        pad = pads[i];
        break;
      }
    }

    if (!pad) {
      if (this.connected) {
        this.connected = false;
        this.callbacks.onConnectionChange?.(false);
      }
      return false;
    }

    if (!this.connected) {
      this.connected = true;
      this.callbacks.onConnectionChange?.(true);
    }

    const btnVal = (idx) => (pad.buttons[idx] ? pad.buttons[idx].value : 0);
    const btnPressed = (idx) => Boolean(pad.buttons[idx] && pad.buttons[idx].pressed);

    // Pause edge detection (works even while paused!)
    const pauseNow = btnPressed(9);
    if (pauseNow && !this._prevPause) {
      this.callbacks.onAnyInput?.();
      this.callbacks.onTogglePause?.();
    }
    this._prevPause = pauseNow;

    if (!canControlVehicle) return true;

    // Camera cycle (LB / L1)
    const camNow = btnPressed(4);
    if (camNow && !this._prevCam) {
      this.callbacks.onCycleCamera?.();
    }
    this._prevCam = camNow;

    // Transform (Y / X)
    const transNow = btnPressed(3) || btnPressed(2);
    if (transNow && !this._prevTransform) {
      this.callbacks.onTransform?.();
    }
    this._prevTransform = transNow;

    // Steer: Left Stick X (-1 is Left in DOM Gamepad API, +1 is Right; our controller +steer is Left!)
    const stickX = -this._applyDeadzone(pad.axes[0] || 0);
    const dpadX = (btnPressed(14) ? 1 : 0) - (btnPressed(15) ? 1 : 0);
    const steer = Math.max(-1, Math.min(1, stickX + dpadX));

    // Pitch: Left Stick Y (-1 is Up, +1 is Down -> invert so pushing Up/D-pad Up climbs or vice versa;
    // matching keyboard W=Up / S=Down: pushing stick Up (-axes[1]) or D-Pad Up (12) = +pitch!)
    const stickY = -this._applyDeadzone(pad.axes[1] || 0);
    const dpadY = (btnPressed(12) ? 1 : 0) - (btnPressed(13) ? 1 : 0);
    const pitch = Math.max(-1, Math.min(1, stickY + dpadY));

    const throttle = Math.max(btnVal(7), btnPressed(0) ? 1 : 0);
    const brake = btnVal(6);
    const boost = btnPressed(5) || btnPressed(1);

    const accelActive = throttle > 0.25;
    if (accelActive !== this._prevAccel) {
      this.callbacks.onAnyInput?.();
      this.callbacks.onThrottleEdge?.(accelActive);
      this._prevAccel = accelActive;
    }

    if (boost && !this._prevBoost) {
      this.callbacks.onAnyInput?.();
      this.callbacks.onBoostPress?.();
    }
    this._prevBoost = boost;

    controller.analog.steer = steer;
    controller.analog.pitch = pitch;
    controller.analog.throttle = throttle;
    controller.analog.brake = brake;
    controller.analog.boost = boost;

    return true;
  }
}
