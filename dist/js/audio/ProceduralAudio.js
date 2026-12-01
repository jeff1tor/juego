/**
 * 100% Procedural Web Audio API Sound Engine (Zero external MP3/WAV files)
 * Synthesizes:
 * - F1 V6 Turbo-Hybrid Engine (RPM + 8-speed gear pitch modulation)
 * - Commercial Airliner Dual-Turbofan Roar + High-Frequency Compressor Whine
 * - Transformation Morph SFX, Turbo DRS Whoosh, Navigation Ring Chimes, and UI Telemetry Blips
 */
export class ProceduralAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.initialized = false;
    this.racingActive = false;
  }

  unlock() {
    if (this.initialized) {
      if (this.ctx && (this.ctx.state === 'suspended' || this.ctx.state === 'interrupted')) {
        this.ctx.resume().catch(() => {});
      }
      return;
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();

    // iOS Safari unlock: play a 1-sample silent buffer inside the first user touch/pointer gesture
    try {
      const silentBuf = this.ctx.createBuffer(1, 1, 22050);
      const src = this.ctx.createBufferSource();
      src.buffer = silentBuf;
      src.connect(this.ctx.destination);
      src.start(0);
    } catch {
      // Safe fallback
    }

    if (this.ctx.state === 'suspended' || this.ctx.state === 'interrupted') {
      this.ctx.resume().catch(() => {});
    }

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : 0.42;
    this.masterGain.connect(this.ctx.destination);

    // 1. F1 Engine Synth Chain (Dual harmonic oscillators + exhaust bandpass)
    this.f1Gain = this.ctx.createGain();
    this.f1Gain.gain.value = 0;

    this.f1Filter = this.ctx.createBiquadFilter();
    this.f1Filter.type = 'lowpass';
    this.f1Filter.frequency.value = 650;
    this.f1Filter.Q.value = 3.2;

    this.f1Osc1 = this.ctx.createOscillator();
    this.f1Osc1.type = 'sawtooth';
    this.f1Osc1.frequency.value = 95;

    this.f1Osc2 = this.ctx.createOscillator();
    this.f1Osc2.type = 'triangle';
    this.f1Osc2.frequency.value = 190;

    const osc2Gain = this.ctx.createGain();
    osc2Gain.gain.value = 0.45;

    this.f1Osc1.connect(this.f1Filter);
    this.f1Osc2.connect(osc2Gain);
    osc2Gain.connect(this.f1Filter);
    this.f1Filter.connect(this.f1Gain);
    this.f1Gain.connect(this.masterGain);

    this.f1Osc1.start();
    this.f1Osc2.start();

    // 2. Commercial Jet Turbofan Synth Chain (Filtered Noise Roar + Turbine Whine)
    this.jetGain = this.ctx.createGain();
    this.jetGain.gain.value = 0;

    const bufferSize = this.ctx.sampleRate * 2;
    const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      // Warm pink/brownian jet airflow character
      data[i] = (lastOut + 0.06 * white) / 1.06;
      lastOut = data[i];
      data[i] *= 2.8;
    }

    this.jetNoise = this.ctx.createBufferSource();
    this.jetNoise.buffer = noiseBuffer;
    this.jetNoise.loop = true;

    this.jetFilter = this.ctx.createBiquadFilter();
    this.jetFilter.type = 'bandpass';
    this.jetFilter.frequency.value = 420;
    this.jetFilter.Q.value = 0.75;

    this.jetWhineOsc = this.ctx.createOscillator();
    this.jetWhineOsc.type = 'sine';
    this.jetWhineOsc.frequency.value = 1650;

    this.jetWhineGain = this.ctx.createGain();
    this.jetWhineGain.gain.value = 0.045;

    this.jetNoise.connect(this.jetFilter);
    this.jetFilter.connect(this.jetGain);
    this.jetWhineOsc.connect(this.jetWhineGain);
    this.jetWhineGain.connect(this.jetGain);
    this.jetGain.connect(this.masterGain);

    this.jetNoise.start();
    this.jetWhineOsc.start();

    this.initialized = true;
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.initialized && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.42, this.ctx.currentTime, 0.04);
    }
    return this.muted;
  }

  setRacingActive(isActive) {
    this.racingActive = isActive;
    if (!this.initialized || !this.ctx) return;
    if (!isActive) {
      const now = this.ctx.currentTime;
      this.f1Gain.gain.setTargetAtTime(0, now, 0.08);
      this.jetGain.gain.setTargetAtTime(0, now, 0.08);
    }
  }

  updateContinuous(telemetry) {
    if (!this.initialized || !this.ctx || !this.racingActive) return;
    const now = this.ctx.currentTime;

    if (!telemetry.isJet) {
      // F1 V6 Hybrid RPM curve with 8 simulated gear sawtooth steps
      const speedNorm = Math.min(1, telemetry.kmh / 365);
      const gearNum = Math.max(1, parseInt(telemetry.gear, 10) || 1);
      const gearBand = (speedNorm * 8) % 1;
      const rpmPitch = 82 + speedNorm * 215 + gearBand * 92 + (telemetry.boostActive ? 45 : 0);

      this.f1Osc1.frequency.setTargetAtTime(rpmPitch, now, 0.04);
      this.f1Osc2.frequency.setTargetAtTime(rpmPitch * 2.0, now, 0.04);
      this.f1Filter.frequency.setTargetAtTime(420 + rpmPitch * 5.2 + gearNum * 60, now, 0.05);

      this.f1Gain.gain.setTargetAtTime(0.16 + speedNorm * 0.14, now, 0.06);
      this.jetGain.gain.setTargetAtTime(0, now, 0.08);
    } else {
      // Commercial Airliner Dual-Turbofan Roar + Whine
      const airNorm = Math.min(1, Math.max(0, (telemetry.knots - 180) / 340));
      const boostAdd = telemetry.boostActive ? 1 : 0;

      this.jetFilter.frequency.setTargetAtTime(340 + airNorm * 380 + boostAdd * 260, now, 0.06);
      this.jetWhineOsc.frequency.setTargetAtTime(1480 + airNorm * 780 + boostAdd * 420, now, 0.06);
      this.jetWhineGain.gain.setTargetAtTime(0.032 + boostAdd * 0.025, now, 0.06);

      this.jetGain.gain.setTargetAtTime(0.28 + airNorm * 0.14 + boostAdd * 0.12, now, 0.08);
      this.f1Gain.gain.setTargetAtTime(0, now, 0.08);
    }
  }

  playTransform(toMode) {
    this.unlock();
    if (!this.initialized || this.muted) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';

    if (toMode === 'jet') {
      osc.frequency.setValueAtTime(180, now);
      osc.frequency.exponentialRampToValueAtTime(920, now + 0.48);
    } else {
      osc.frequency.setValueAtTime(840, now);
      osc.frequency.exponentialRampToValueAtTime(165, now + 0.45);
    }

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.22, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.52);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.54);
  }

  playTurbo() {
    this.unlock();
    if (!this.initialized || this.muted) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(680, now + 0.25);

    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  playRingBoost() {
    this.unlock();
    if (!this.initialized || this.muted) return;
    const now = this.ctx.currentTime;

    // Bright ascending harmonic two-note chime
    [587.33, 880.0].forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      const t0 = now + idx * 0.075;
      osc.frequency.setValueAtTime(freq, t0);

      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(0.22, t0 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.34);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t0);
      osc.stop(t0 + 0.36);
    });
  }

  playLapComplete() {
    this.unlock();
    if (!this.initialized || this.muted) return;
    const now = this.ctx.currentTime;

    [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t0 = now + idx * 0.09;
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(0.2, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.42);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t0);
      osc.stop(t0 + 0.45);
    });
  }

  /**
   * Official F1 5-Light Start Beep (440 Hz on red light, 880+1320 Hz on LIGHTS OUT!)
   */
  playCountdownBeep(isLightsOut = false) {
    this.unlock();
    if (!this.initialized || this.muted) return;
    const now = this.ctx.currentTime;

    if (!isLightsOut) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(440, now);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.14, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.2);
    } else {
      [880, 1318.5].forEach((freq) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(0.16, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + 0.46);
      });
    }
  }

  playVictoryFanfare() {
    this.unlock();
    if (!this.initialized || this.muted) return;
    const now = this.ctx.currentTime;

    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t0 = now + idx * 0.11;
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(0.22, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.65);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t0);
      osc.stop(t0 + 0.68);
    });
  }

  /**
   * Authentic FIA F1 Pit-Wall Team Radio Chirp + Static Squelch
   */
  playTeamRadioBeep() {
    this.unlock();
    if (!this.initialized || this.muted) return;
    const now = this.ctx.currentTime;

    // Two-tone high-pitched F1 radio PTT beep (1580 Hz -> 2120 Hz)
    [1580, 2120].forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      const t0 = now + idx * 0.055;
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(0.13, t0 + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.052);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t0);
      osc.stop(t0 + 0.06);
    });
  }

  playUiBlip(freq = 520) {
    this.unlock();
    if (!this.initialized || this.muted) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.35, now + 0.07);

    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  /**
   * Subtle crisp tactile click for mobile circular buttons
   */
  playTouchTick(type = 'accel') {
    this.unlock();
    if (!this.initialized || this.muted) return;
    const now = this.ctx.currentTime;
    const baseFreq = type === 'brake' ? 290 : 420;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.25, now + 0.035);

    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.042);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.045);
  }

  /**
   * Quick clean warp-back chime on exact track/corridor respawn
   */
  playRespawnChime() {
    this.unlock();
    if (!this.initialized || this.muted) return;
    const now = this.ctx.currentTime;

    [392, 587.33, 783.99].forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      const t0 = now + idx * 0.055;
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(0.16, t0 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.22);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t0);
      osc.stop(t0 + 0.24);
    });
  }
}
