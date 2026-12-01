import * as THREE from 'three';

/**
 * Arcade Physics, Mobile Handling Assist & Smart Exact-Point Respawn Controller
 * Includes:
 * - Official Starting Grid hold + "Salida Perfecta" (Perfect Start) reaction boost
 * - F1 Mode: Smoothed assisted steering (anti-spinout on mobile), Drift, DRS Turbo,
 *   Slipstream (Rebufo < 25m behind Rival), car-to-car separation
 * - Commercial Airliner Mode: Smooth roll/pitch auto-leveling on release, Max Turbine Thrust,
 *   Luminous Ring boosts, and Magnetic Landing Glide-Slope Assistant
 * - Strict Track & Aerial Corridor Limits + 0.5s Flash Exact-Point Respawn (never resets lap!)
 */
export class VehicleController {
  constructor(vehicleRig, skyCircuit, callbacks = {}) {
    this.rig = vehicleRig;
    this.circuit = skyCircuit;
    this.callbacks = callbacks;

    this.pos = new THREE.Vector3();
    this.yaw = 0;
    this.pitch = 0;
    this.roll = 0;
    this.speed = 0;
    this.verticalVel = 0;
    this.driftAngle = 0;
    this.smoothedSteer = 0;
    this.mobileAssist = false;

    this.activeTrackId = 0;
    this.portalCooldowns = new Map();
    this.turboEnergy = 100;
    this.boostActive = false;
    this.padBoostTimer = 0;
    this.ringBoostTimer = 0;
    this.perfectStartTimer = 0;
    this.slipstreamActive = false;
    this.landingAssistActive = false;

    // Limits & Exact Smart Respawn state
    this.respawnCooldown = 0;
    this.boundaryWarning = false;
    this.transformHighlighted = false;

    // Perfect Start reaction tracking
    this.lastThrottlePressMs = -99999;
    this.throttleHeldSinceMs = null;
    this.perfectStartWindowEndMs = 0;
    this.perfectStartAwarded = false;

    // Race progression & telemetry
    this.totalLaps = 3;
    this.lap = 1;
    this.lapTimeSec = 0;
    this.totalRaceTimeSec = 0;
    this.bestLapSec = null;
    this.ringsCollectedLap = 0;
    this.totalCheckpoints = 0;
    this.sectorArmedForLap = false;
    this.crossedStartLineOnce = false;
    this.u = -0.004;
    this.finished = false;

    this.keys = {
      forward: false,
      backward: false,
      left: false,
      right: false,
      boost: false
    };

    // Analog Gamepad / Touch overrides (merged seamlessly with keyboard!)
    this.analog = {
      steer: 0,     // -1 (Right) .. +1 (Left)
      pitch: 0,     // -1 (Nose down) .. +1 (Nose up)
      throttle: 0,  // 0..1
      brake: 0,     // 0..1
      boost: false
    };
  }

  notifyThrottleEdge(isDown, nowMs = performance.now()) {
    if (isDown && !this.keys.forward) {
      this.lastThrottlePressMs = nowMs;
      this.throttleHeldSinceMs = nowMs;
      if (!this.perfectStartAwarded && nowMs <= this.perfectStartWindowEndMs) {
        this._awardPerfectStart();
      }
    } else if (!isDown) {
      this.throttleHeldSinceMs = null;
    }
    this.keys.forward = isDown;
  }

  onLightsOut(nowMs = performance.now()) {
    this.perfectStartWindowEndMs = nowMs + 450;
    if (
      !this.perfectStartAwarded &&
      this.keys.forward &&
      this.throttleHeldSinceMs !== null &&
      nowMs - this.throttleHeldSinceMs <= 220
    ) {
      this._awardPerfectStart();
    }
  }

  _awardPerfectStart() {
    this.perfectStartAwarded = true;
    this.perfectStartTimer = 1.75;
    this.speed = Math.max(this.speed, 56);
    this.turboEnergy = 100;
    this.rig.triggerBurstVFX(0xffd700);
    this.callbacks.onPerfectStart?.();
  }

  resetToStartGrid(totalLaps = 3) {
    this.totalLaps = totalLaps;
    this.pos.copy(this.circuit.playerGridPos);
    this.yaw = this.circuit.startHeading;
    this.pitch = 0;
    this.roll = 0;
    this.speed = 0;
    this.verticalVel = 0;
    this.driftAngle = 0;
    this.smoothedSteer = 0;
    this.activeTrackId = 0;
    this.portalCooldowns.clear();

    this.turboEnergy = 100;
    this.boostActive = false;
    this.padBoostTimer = 0;
    this.ringBoostTimer = 0;
    this.perfectStartTimer = 0;
    this.slipstreamActive = false;
    this.landingAssistActive = false;
    this.respawnCooldown = 0;
    this.boundaryWarning = false;
    this.transformHighlighted = false;

    this.perfectStartWindowEndMs = 0;
    this.perfectStartAwarded = false;

    this.lap = 1;
    this.lapTimeSec = 0;
    this.totalRaceTimeSec = 0;
    this.bestLapSec = null;
    this.ringsCollectedLap = 0;
    this.totalCheckpoints = 0;
    this.sectorArmedForLap = false;
    this.crossedStartLineOnce = false;
    this.u = -16.1 / this.circuit.totalCircuitLength;
    this.finished = false;

    this.circuit.resetLapCollectibles();
    this.rig.setHangarContext(false);
    this.rig.setMode('f1', true);
    this.rig.clearTrails();
    this._applyTransformToRig(0, 0);
  }

  getTotalProgress() {
    return (this.lap - 1) + this.u;
  }

  getTotalDistanceMeters() {
    return this.getTotalProgress() * this.circuit.totalCircuitLength;
  }

  manualToggleTransform() {
    if (this.finished) return;
    if (this.rig.currentMode === 'f1') {
      this._switchToJet('MODO VUELO');
    } else {
      this._switchToF1(null, 'MODO F1');
    }
  }

  _switchToJet(bannerText = '⚡ MODO VUELO') {
    const changed = this.rig.setMode('jet', false);
    if (!changed) return;

    this.activeTrackId = null;
    this.slipstreamActive = false;
    this.driftAngle = 0;
    this.boundaryWarning = false;
    this.pitch = Math.max(this.pitch, 0.14);
    this.pos.y += 2.2;
    this.speed = Math.max(this.speed, 76);
    this.turboEnergy = Math.min(100, this.turboEnergy + 25);

    this.callbacks.onTransform?.('jet', bannerText, 0.44);
  }

  _switchToF1(portalCfg = null, bannerText = '🛬 MODO F1') {
    const changed = this.rig.setMode('f1', false);
    if (!changed) return;

    this.roll = 0;
    this.pitch = 0;
    this.verticalVel = 0;
    this.landingAssistActive = false;
    this.boundaryWarning = false;

    if (portalCfg && typeof portalCfg.targetTrackId === 'number') {
      this.activeTrackId = portalCfg.targetTrackId;
      const track = this.circuit.tracks[this.activeTrackId];
      const sample = track.samples[portalCfg.targetSampleIndex || 8];
      this.pos.copy(sample.pos).add(new THREE.Vector3(0, 0.05, 0));
      this.yaw = Math.atan2(sample.tangent.x, sample.tangent.z);
      this.speed = Math.max(this.speed, 72);
    } else {
      const nearest = this.circuit.findClosestTrackPoint(this.pos);
      if (nearest && nearest.dist < 28) {
        this.activeTrackId = nearest.track.id;
        this.pos.y = nearest.sample.pos.y + 0.05;
        this.yaw = Math.atan2(nearest.sample.tangent.x, nearest.sample.tangent.z);
      } else {
        this.activeTrackId = null;
      }
    }

    this.callbacks.onTransform?.('f1', bannerText, 0.4);
  }

  /**
   * Smart Exact-Point Respawn:
   * - Never resets lap progress or sends player back to the starting grid!
   * - Repositions cleanly at the center of the nearest asphalt track point (F1)
   *   or nearest aerial corridor checkpoint at safe altitude (Jet), pointing forward
   *   with a gentle forward recovery impulse + 0.5s screen flash.
   */
  _triggerSmartRespawn(targetMode, reasonLabel = 'EN PISTA') {
    if (this.finished || this.respawnCooldown > 0) return;

    this.respawnCooldown = 1.6;
    this.boundaryWarning = false;
    this.driftAngle = 0;
    this.verticalVel = 0;
    this.smoothedSteer = 0;

    if (targetMode === 'f1') {
      const nearest = this.circuit.findNearestRespawnTrackSample(this.pos, this.activeTrackId);
      if (nearest) {
        this.activeTrackId = nearest.track.id;
        this.pos.copy(nearest.sample.pos).add(new THREE.Vector3(0, 0.08, 0));
        this.yaw = Math.atan2(nearest.sample.tangent.x, nearest.sample.tangent.z);
        this.pitch = Math.asin(THREE.MathUtils.clamp(nearest.sample.tangent.y, -0.35, 0.35));
        this.roll = 0;
        this.speed = 48; // Gentle forward impulse (~173 km/h)
        this.padBoostTimer = 0.55;
      }
    } else {
      // Exact closest point in the aerial flight corridor (preserving lap progress & altitude)
      const nearestAir =
        this.circuit.findClosestMasterSample(this.pos, true) ||
        this.circuit.findClosestMasterSample(this.pos, false);

      if (nearestAir) {
        const s = nearestAir.sample;
        this.pos.copy(s.pos);
        this.pos.y = Math.max(this.pos.y, 68);
        this.yaw = Math.atan2(s.tangent.x, s.tangent.z);
        this.pitch = THREE.MathUtils.clamp(Math.asin(THREE.MathUtils.clamp(s.tangent.y, -0.4, 0.4)), -0.14, 0.14);
        this.roll = 0;
        this.speed = 76; // Smooth cruising impulse
        this.ringBoostTimer = 0.6;
      }
    }

    this.rig.clearTrails();
    this.rig.triggerBurstVFX(0x00e8ff);
    this._applyTransformToRig(0, 0);
    this.callbacks.onRespawn?.(targetMode, reasonLabel);
  }

  update(dt, { racingStarted = true, rivalController = null, mobileAssist = false } = {}) {
    this.mobileAssist = Boolean(mobileAssist);

    if (this.respawnCooldown > 0) {
      this.respawnCooldown = Math.max(0, this.respawnCooldown - dt);
    }

    // Decrement per-player portal cooldowns
    for (const [id, cd] of this.portalCooldowns.entries()) {
      if (cd <= dt) this.portalCooldowns.delete(id);
      else this.portalCooldowns.set(id, cd - dt);
    }

    if (!racingStarted) {
      this.rig.update(dt, {
        speedMetersPerSec: 0,
        steerInput: (this.keys.left ? 1 : 0) - (this.keys.right ? 1 : 0),
        boostActive: false,
        slipstreamActive: false
      });
      this._countdownRevKmh = this.keys.forward ? Math.round(140 + Math.sin(performance.now() * 0.03) * 28) : 0;
      return;
    }

    this._countdownRevKmh = 0;

    if (!this.finished) {
      this.lapTimeSec += dt;
      this.totalRaceTimeSec += dt;
    }

    if (this.padBoostTimer > 0) this.padBoostTimer = Math.max(0, this.padBoostTimer - dt);
    if (this.ringBoostTimer > 0) this.ringBoostTimer = Math.max(0, this.ringBoostTimer - dt);
    if (this.perfectStartTimer > 0) this.perfectStartTimer = Math.max(0, this.perfectStartTimer - dt);

    const kbSteer = (this.keys.left ? 1 : 0) - (this.keys.right ? 1 : 0);
    const kbThrottle = (this.keys.forward ? 1 : 0) - (this.keys.backward ? 1 : 0);

    const rawSteerInput = this.finished
      ? 0
      : THREE.MathUtils.clamp(kbSteer + this.analog.steer, -1, 1);

    // Smooth steering response (gentler filter on mobile touch to prevent twitching / spinouts)
    const steerSmoothRate = this.mobileAssist ? 10.5 : 16.5;
    this.smoothedSteer = THREE.MathUtils.lerp(
      this.smoothedSteer,
      rawSteerInput,
      Math.min(1, dt * steerSmoothRate)
    );
    const steerInput = Math.abs(this.smoothedSteer) < 0.004 ? 0 : this.smoothedSteer;

    const isJetMode = this.rig.currentMode === 'jet';
    const rawThrottleOrPitch = isJetMode
      ? kbThrottle + this.analog.pitch
      : kbThrottle + (this.analog.throttle - this.analog.brake);
    const throttleInput = this.finished
      ? 0.45
      : THREE.MathUtils.clamp(rawThrottleOrPitch, -1, 1);

    const wantsBoost = !this.finished && (this.keys.boost || this.analog.boost) && this.turboEnergy > 2;
    if (wantsBoost) {
      this.boostActive = true;
      this.turboEnergy = Math.max(0, this.turboEnergy - dt * 25);
    } else {
      this.boostActive = false;
      this.turboEnergy = Math.min(100, this.turboEnergy + dt * 13.5);
    }

    const effectiveBoost =
      this.boostActive ||
      this.padBoostTimer > 0 ||
      this.ringBoostTimer > 0 ||
      this.perfectStartTimer > 0;

    if (this.rig.currentMode === 'f1') {
      this.landingAssistActive = false;
      this._updateSlipstreamAndRivalSeparation(dt, rivalController);
      this._updateF1Physics(dt, throttleInput, steerInput, effectiveBoost);
    } else {
      this.slipstreamActive = false;
      this._updateJetPhysics(dt, throttleInput, steerInput, effectiveBoost);
    }

    this._checkPortals();
    this._checkRings();
    this._updateTransformHighlight();
    this._updateCircuitProgressAndLaps();

    this.rig.update(dt, {
      speedMetersPerSec: this.speed,
      steerInput,
      boostActive: effectiveBoost,
      slipstreamActive: this.slipstreamActive,
      thrustRatio: THREE.MathUtils.clamp((this.speed - 55) / 65, 0.25, 1.0),
      pitchInput: throttleInput,
      rollInput: steerInput
    });
  }

  _updateTransformHighlight() {
    this.transformHighlighted = false;
    const isJet = this.rig.currentMode === 'jet';
    const desiredType = isJet ? 'to_f1' : 'to_jet';

    for (const p of this.circuit.portals) {
      if (p.type !== desiredType) continue;
      if (this.pos.distanceTo(p.pos) < 120) {
        this.transformHighlighted = true;
        return;
      }
    }

    // Also highlight near launch ramp end in F1 mode
    if (!isJet && this.activeTrackId !== null) {
      const nearest = this.circuit.findClosestTrackPoint(this.pos, this.activeTrackId);
      if (nearest && nearest.sample.s > 0.86) {
        this.transformHighlighted = true;
      }
    }
  }

  /**
   * Slipstream (Rebufo < 25m behind Rival in F1 mode) + smooth car-to-car bumper separation
   */
  _updateSlipstreamAndRivalSeparation(dt, rival) {
    this.slipstreamActive = false;
    if (!rival || this.finished) return;

    const toRival = new THREE.Vector3().subVectors(rival.pos, this.pos);
    const dist = toRival.length();

    if (rival.rig.currentMode === 'f1' && dist > 0.01 && dist < 2.65 && Math.abs(toRival.y) < 2.0) {
      const pushOut = toRival.clone().setY(0).normalize().multiplyScalar(-(2.65 - dist) * 0.55);
      this.pos.add(pushOut);
    }

    if (rival.rig.currentMode === 'f1' && this.speed > 26 && Math.abs(toRival.y) < 5.0) {
      const fwdX = Math.sin(this.yaw);
      const fwdZ = Math.cos(this.yaw);
      const longitudinal = toRival.x * fwdX + toRival.z * fwdZ;
      const lateral = Math.abs(toRival.x * fwdZ - toRival.z * fwdX);

      if (longitudinal > 2.4 && longitudinal < 25.0 && lateral < 4.0) {
        this.slipstreamActive = true;
        this.turboEnergy = Math.min(100, this.turboEnergy + 7.5 * dt);
      }
    }
  }

  _updateF1Physics(dt, throttleInput, steerInput, effectiveBoost) {
    this.boundaryWarning = false;

    const slipBonus = this.slipstreamActive ? 6.2 : 0; // +22 KM/H in Slipstream!
    const maxSpeed = (effectiveBoost ? 102.5 : 83.0) + slipBonus;
    const reverseMax = -20.0;

    if (throttleInput > 0) {
      const accel = (effectiveBoost ? 65 : 44) + (this.slipstreamActive ? 12 : 0);
      this.speed = Math.min(maxSpeed, this.speed + accel * dt);
    } else if (throttleInput < 0) {
      const decel = this.speed > 0 ? 74 : 26;
      this.speed = Math.max(reverseMax, this.speed - decel * dt);
    } else {
      const drag = 14 * dt;
      if (Math.abs(this.speed) <= drag) this.speed = 0;
      else this.speed -= Math.sign(this.speed) * drag;
    }

    if (effectiveBoost && this.speed < 74 && throttleInput >= 0) {
      this.speed = Math.min(maxSpeed, this.speed + 56 * dt);
    }

    // Assisted steering curve: smooth, anti-spinout on touch devices while preserving cornering bite
    const speedFactor = THREE.MathUtils.clamp(Math.abs(this.speed) / 22, 0.2, 1.0);
    const reverseSign = this.speed >= -0.5 ? 1 : -1;
    const highSpeedSteerScale = this.mobileAssist
      ? THREE.MathUtils.lerp(1.0, 0.84, THREE.MathUtils.clamp((this.speed - 55) / 48, 0, 1))
      : 1.0;
    const turnRate = 1.62 * speedFactor * reverseSign * highSpeedSteerScale;
    this.yaw += steerInput * turnRate * dt;

    const maxDrift = this.mobileAssist ? 0.145 : 0.21;
    const targetDrift = Math.abs(this.speed) > 28 ? steerInput * maxDrift : 0;
    this.driftAngle = THREE.MathUtils.lerp(this.driftAngle, targetDrift, Math.min(1, dt * 8.5));

    const moveAngle = this.yaw - this.driftAngle * (this.mobileAssist ? 0.28 : 0.38);
    this.pos.x += Math.sin(moveAngle) * this.speed * dt;
    this.pos.z += Math.cos(moveAngle) * this.speed * dt;

    const nearest = this.circuit.findClosestTrackPoint(this.pos, this.activeTrackId);
    const onTrackDeck =
      nearest &&
      (this.activeTrackId !== null || (nearest.dist < 18 && this.pos.y >= nearest.sample.pos.y - 4));

    if (onTrackDeck) {
      this.activeTrackId = nearest.track.id;
      const { track, sample } = nearest;

      const rel = new THREE.Vector3().subVectors(this.pos, sample.pos);
      const latOffset = rel.dot(sample.left);
      const maxLat = track.halfWidth - 1.15;
      const fallOffLat = track.halfWidth + 4.8;

      // Clear Track Limit: if car escapes beyond deck outer limit or drops under deck -> Exact Point Respawn!
      if (Math.abs(latOffset) > fallOffLat || this.pos.y < sample.pos.y - 4.0) {
        this._triggerSmartRespawn('f1', 'EN PISTA');
        return;
      }

      const roadY = sample.pos.y + 0.03;
      this.pos.y = THREE.MathUtils.lerp(this.pos.y, roadY, Math.min(1, dt * 22));
      this.verticalVel = 0;

      const carForward = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
      const alongSign = carForward.dot(sample.tangent) >= 0 ? 1 : -1;
      const targetPitch = Math.asin(THREE.MathUtils.clamp(sample.tangent.y * alongSign, -0.55, 0.55));
      this.pitch = THREE.MathUtils.lerp(this.pitch, targetPitch, Math.min(1, dt * 14));
      this.roll = THREE.MathUtils.lerp(this.roll, 0, Math.min(1, dt * 12));

      // Subtle mobile heading stabilization toward track tangent to prevent accidental spinouts
      if (this.mobileAssist && alongSign > 0 && this.speed > 18) {
        const trackYaw = Math.atan2(sample.tangent.x, sample.tangent.z);
        const yawErr = Math.atan2(Math.sin(trackYaw - this.yaw), Math.cos(trackYaw - this.yaw));
        const assistFactor = Math.abs(steerInput) < 0.08 ? 1.8 : Math.abs(yawErr) > 0.72 ? 2.4 : 0.45;
        this.yaw += yawErr * Math.min(1, dt * assistFactor);
      }

      // Soft guardrail slide at kerb edge; if hit hard at wrong angle / off edge, flag boundary
      if (Math.abs(latOffset) > maxLat) {
        const clampedLat = Math.sign(latOffset) * maxLat;
        const correction = clampedLat - latOffset;
        this.pos.addScaledVector(sample.left, correction);
        const trackYaw = Math.atan2(sample.tangent.x * alongSign, sample.tangent.z * alongSign);
        const yawDiff = Math.atan2(Math.sin(trackYaw - this.yaw), Math.cos(trackYaw - this.yaw));
        this.yaw += yawDiff * Math.min(1, dt * (this.mobileAssist ? 10 : 7));
        this.speed *= 0.985;
      }

      for (const pad of this.circuit.drsZones) {
        if (this.pos.distanceToSquared(pad.pos) < pad.radius * pad.radius) {
          if (this.padBoostTimer <= 0.1) {
            this.callbacks.onDrsPad?.();
          }
          this.padBoostTimer = 1.15;
          this.turboEnergy = Math.min(100, this.turboEnergy + 35 * dt);
        }
      }

      if (sample.s > 0.985 && alongSign > 0) {
        this._switchToJet('⚡ DESPEGUE AÉREO');
      }
    } else {
      // Car is off-track in midair (e.g. transformed to F1 outside asphalt or fell off a gap)
      this.boundaryWarning = true;
      this.verticalVel -= 22 * dt;
      this.pos.y += this.verticalVel * dt;
      this.pitch = THREE.MathUtils.clamp(this.verticalVel * 0.012, -0.35, 0.35);

      const nearestAny = this.circuit.findNearestRespawnTrackSample(this.pos, null);
      const deckFloorY = nearestAny ? nearestAny.sample.pos.y - 6 : 24;
      if (this.pos.y < Math.max(18, deckFloorY)) {
        this._triggerSmartRespawn('f1', 'EN PISTA');
        return;
      }
    }

    this._applyTransformToRig(this.driftAngle, -this.driftAngle * 0.22);
  }

  _updateJetPhysics(dt, pitchInput, bankInput, effectiveBoost) {
    const targetSpeed = effectiveBoost ? 117.0 : 79.0;
    this.speed = THREE.MathUtils.lerp(this.speed, targetSpeed, Math.min(1, dt * 3.5));

    // Smooth responsive pitch with improved auto-leveling when thumb/key is released
    const maxPitch = 0.6;
    if (Math.abs(pitchInput) > 0.03) {
      this.pitch = THREE.MathUtils.clamp(this.pitch + pitchInput * 1.18 * dt, -maxPitch, maxPitch);
    } else {
      const pitchLevelRate = this.mobileAssist ? 4.0 : 2.5;
      this.pitch = THREE.MathUtils.lerp(this.pitch, 0, Math.min(1, dt * pitchLevelRate));
    }

    // Smooth roll & crisp auto-leveling wings when stick is released
    const maxRoll = this.mobileAssist ? 0.72 : 0.82;
    const targetRoll = bankInput * maxRoll;
    const rollLerpRate = Math.abs(bankInput) < 0.04 ? 6.8 : 5.2;
    this.roll = THREE.MathUtils.lerp(this.roll, targetRoll, Math.min(1, dt * rollLerpRate));
    this.yaw += (bankInput * 1.06 + this.roll * 0.4) * dt;

    const cosP = Math.cos(this.pitch);
    const forward = new THREE.Vector3(
      Math.sin(this.yaw) * cosP,
      Math.sin(this.pitch),
      Math.cos(this.yaw) * cosP
    );

    this.pos.addScaledVector(forward, this.speed * dt);

    // Clear Aerial Corridor Boundaries (minimum altitude, ceiling, and lateral corridor radius)
    const closestCorridor = this.circuit.findClosestMasterSample(this.pos, false);
    const corridorDist = closestCorridor ? closestCorridor.dist : 0;
    const minAirY = closestCorridor ? Math.max(18, closestCorridor.sample.pos.y - 44) : 18;
    const maxAirY = 240;
    const maxCorridorDist = 138;

    this.boundaryWarning =
      corridorDist > maxCorridorDist * 0.74 ||
      this.pos.y < minAirY + 8 ||
      this.pos.y > maxAirY - 14;

    if (
      this.respawnCooldown <= 0 &&
      (corridorDist > maxCorridorDist || this.pos.y < minAirY || this.pos.y > maxAirY)
    ) {
      this._triggerSmartRespawn('jet', 'EN CORREDOR AÉREO');
      return;
    }

    // Magnetic Landing Glide-Slope Assistant
    this.landingAssistActive = false;
    for (const portal of this.circuit.portals) {
      if (portal.type !== 'to_f1') continue;
      const toPortal = new THREE.Vector3().subVectors(portal.pos, this.pos);
      const dist = toPortal.length();

      if (dist > 4 && dist < 125) {
        const dirToPortal = toPortal.clone().normalize();
        const headingDot = forward.dot(dirToPortal);
        const runwayDot = forward.dot(portal.forward);

        if (headingDot > 0.52 && runwayDot > 0.42) {
          this.landingAssistActive = true;
          const strength = THREE.MathUtils.smoothstep(125 - dist, 0, 101);

          this.roll = THREE.MathUtils.lerp(this.roll, 0, Math.min(1, dt * (2.5 + strength * 7.5)));

          const runwayYaw = Math.atan2(portal.forward.x, portal.forward.z);
          const dYaw = Math.atan2(Math.sin(runwayYaw - this.yaw), Math.cos(runwayYaw - this.yaw));
          this.yaw += dYaw * Math.min(1, dt * (1.8 + strength * 5.5));

          const idealApproachPos = portal.pos.clone().addScaledVector(portal.forward, -dist);
          const desiredPitch = THREE.MathUtils.clamp((portal.pos.y - this.pos.y) / Math.max(20, dist), -0.35, 0.35);
          this.pitch = THREE.MathUtils.lerp(this.pitch, desiredPitch, Math.min(1, dt * (2.0 + strength * 5.0)));
          this.pos.lerp(idealApproachPos, Math.min(1, dt * (1.5 + strength * 4.2)));
          break;
        }
      }
    }

    this._applyTransformToRig(0, 0);
  }

  _applyTransformToRig(extraYawSlip = 0, extraRollSlip = 0) {
    this.rig.group.position.copy(this.pos);
    this.rig.group.rotation.order = 'YXZ';
    this.rig.group.rotation.set(-this.pitch, this.yaw, -this.roll);
    this.rig.visualPivot.rotation.set(0, extraYawSlip, extraRollSlip);
  }

  _checkPortals() {
    for (const p of this.circuit.portals) {
      if (this.portalCooldowns.has(p.id)) continue;
      const d = this.pos.distanceTo(p.pos);
      if (d <= p.radius + 3.0) {
        this.portalCooldowns.set(p.id, 3.2);
        if (p.type === 'to_jet' && this.rig.currentMode === 'f1') {
          this._switchToJet('⚡ MODO VUELO');
        } else if (p.type === 'to_f1' && this.rig.currentMode === 'jet') {
          this._switchToF1(p, '🛬 MODO F1');
        }
      }
    }
  }

  _checkRings() {
    for (const r of this.circuit.rings) {
      if (r.collectedThisLap) continue;
      if (this.pos.distanceTo(r.pos) <= r.radius) {
        r.collectedThisLap = true;
        r.burstTimer = 0.4;
        r.coreMat.color.setHex(0x00ffaa);
        r.haloMat.color.setHex(0x55ffff);
        r.haloMat.opacity = 0.78;

        this.ringsCollectedLap++;
        this.totalCheckpoints++;
        this.ringBoostTimer = 1.35;
        this.turboEnergy = Math.min(100, this.turboEnergy + 35);
        this.rig.triggerBurstVFX(0x00ffbb);
        this.callbacks.onRingPass?.(this.ringsCollectedLap, this.circuit.rings.length);
      }
    }
  }

  _updateCircuitProgressAndLaps() {
    const rawU = this.circuit.computeLapFraction(this.pos);

    if (!this.crossedStartLineOnce) {
      if (rawU < 0.25 && this.pos.z >= 12.0) {
        this.crossedStartLineOnce = true;
        this.u = rawU;
      } else {
        this.u = rawU > 0.8 ? rawU - 1.0 : rawU;
      }
    } else {
      this.u = rawU;
    }

    if (!this.sectorArmedForLap) {
      if (this.activeTrackId === 1 || this.u > 0.35) {
        this.sectorArmedForLap = true;
      }
    } else if (this.circuit.finishLineSample && !this.finished) {
      const sfPos = this.circuit.finishLineSample.pos;
      if (this.pos.distanceTo(sfPos) < 26 && this.pos.z >= sfPos.z - 2.5) {
        const completedLapSec = this.lapTimeSec;
        if (this.bestLapSec === null || completedLapSec < this.bestLapSec) {
          this.bestLapSec = completedLapSec;
        }

        if (this.lap >= this.totalLaps) {
          this.finished = true;
          this.u = 1.0;
          this.callbacks.onRaceFinish?.({
            totalTimeSec: this.totalRaceTimeSec,
            bestLapSec: this.bestLapSec,
            totalCheckpoints: this.totalCheckpoints
          });
        } else {
          this.lap++;
          this.lapTimeSec = 0;
          this.ringsCollectedLap = 0;
          this.sectorArmedForLap = false;
          this.circuit.resetLapCollectibles();
          this.callbacks.onLapComplete?.(this.lap, this.totalLaps, completedLapSec, this.bestLapSec);
        }
      }
    }
  }

  getTelemetry(rivalController = null) {
    const isJet = this.rig.currentMode === 'jet';
    const liveKmh = this._countdownRevKmh || Math.round(Math.abs(this.speed) * 3.6);
    const knots = Math.round(this.speed * 4.4);
    const altitudeMeters = Math.max(0, Math.round((this.pos.y - 38) * 12 + 850));

    let gear = 'N';
    if (this.speed < -1) gear = 'R';
    else if (this.speed > 0.5) {
      gear = String(THREE.MathUtils.clamp(Math.ceil((liveKmh / 345) * 8), 1, 8));
    }

    let position = 1;
    let deltaSeconds = 0;
    if (rivalController) {
      const diffMeters = this.getTotalDistanceMeters() - rivalController.getTotalDistanceMeters();
      position = diffMeters >= 0 ? 1 : 2;
      const refSpeed = Math.max(68, Math.abs(this.speed));
      deltaSeconds = -(diffMeters / refSpeed);
    }

    const boostActive =
      this.boostActive ||
      this.padBoostTimer > 0 ||
      this.ringBoostTimer > 0 ||
      this.perfectStartTimer > 0;

    return {
      mode: this.rig.currentMode,
      isJet,
      kmh: liveKmh,
      knots,
      altitudeMeters,
      gear,
      turboEnergy: this.turboEnergy,
      boostActive,
      slipstreamActive: this.slipstreamActive,
      landingAssistActive: this.landingAssistActive,
      boundaryWarning: this.boundaryWarning,
      transformHighlighted: this.transformHighlighted,
      lap: Math.min(this.lap, this.totalLaps),
      totalLaps: this.totalLaps,
      lapTimeSec: this.lapTimeSec,
      totalRaceTimeSec: this.totalRaceTimeSec,
      bestLapSec: this.bestLapSec,
      ringsCollected: this.ringsCollectedLap,
      ringsTotal: this.circuit.rings.length,
      totalCheckpoints: this.totalCheckpoints,
      position,
      deltaSeconds
    };
  }
}
