import * as THREE from 'three';

/**
 * Arcade Physics & Transformation Controller (Phase 2)
 * Includes:
 * - Official Starting Grid hold + "Salida Perfecta" (Perfect Start) reaction boost
 * - F1 Mode: Drift, DRS Turbo, Slipstream (Rebufo < 25m behind Rival), car-to-car separation
 * - Commercial Airliner Mode: Pitch, roll/yaw, Max Turbine Thrust, Luminous Ring boosts,
 *   and Magnetic Landing Glide-Slope Assistant on approach to Landing Portals
 * - Monotonic closed-loop race progress tracking for live P1/P2 & time delta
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

    this.activeTrackId = 0;
    this.portalCooldowns = new Map();
    this.turboEnergy = 100;
    this.boostActive = false;
    this.padBoostTimer = 0;
    this.ringBoostTimer = 0;
    this.perfectStartTimer = 0;
    this.slipstreamActive = false;
    this.landingAssistActive = false;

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
      // Check post-lights-out reaction window!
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
    // Award immediately if player timed throttle press within 220ms before Lights Out!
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
    this.activeTrackId = 0;
    this.portalCooldowns.clear();

    this.turboEnergy = 100;
    this.boostActive = false;
    this.padBoostTimer = 0;
    this.ringBoostTimer = 0;
    this.perfectStartTimer = 0;
    this.slipstreamActive = false;
    this.landingAssistActive = false;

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
      this._switchToJet('TRANSFORMACIÓN MANUAL // MODO VUELO');
    } else {
      this._switchToF1(null, 'TRANSFORMACIÓN MANUAL // MODO F1');
    }
  }

  _switchToJet(bannerText = 'PORTAL ANTIGRAVEDAD // MODO VUELO ACTIVADO') {
    const changed = this.rig.setMode('jet', false);
    if (!changed) return;

    this.activeTrackId = null;
    this.slipstreamActive = false;
    this.driftAngle = 0;
    this.pitch = Math.max(this.pitch, 0.14);
    this.pos.y += 2.2;
    this.speed = Math.max(this.speed, 76);
    this.turboEnergy = Math.min(100, this.turboEnergy + 25);

    this.callbacks.onTransform?.('jet', bannerText, 0.44);
  }

  _switchToF1(portalCfg = null, bannerText = 'ATERRIZAJE EN PISTA // MODO F1 ACTIVADO') {
    const changed = this.rig.setMode('f1', false);
    if (!changed) return;

    this.roll = 0;
    this.pitch = 0;
    this.verticalVel = 0;
    this.landingAssistActive = false;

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

  update(dt, { racingStarted = true, rivalController = null } = {}) {
    // Decrement per-player portal cooldowns
    for (const [id, cd] of this.portalCooldowns.entries()) {
      if (cd <= dt) this.portalCooldowns.delete(id);
      else this.portalCooldowns.set(id, cd - dt);
    }

    if (!racingStarted) {
      // Stationary on Starting Grid during FIA 5-Light Countdown (allow revving engine!)
      const revSpeed = this.keys.forward ? 38 : 4;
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

    const steerInput = this.finished
      ? 0
      : THREE.MathUtils.clamp(kbSteer + this.analog.steer, -1, 1);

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

  /**
   * Slipstream (Rebufo < 25m behind Rival in F1 mode) + smooth car-to-car bumper separation
   */
  _updateSlipstreamAndRivalSeparation(dt, rival) {
    this.slipstreamActive = false;
    if (!rival || this.finished) return;

    const toRival = new THREE.Vector3().subVectors(rival.pos, this.pos);
    const dist = toRival.length();

    // Gentle non-snagging car-to-car separation if wheels touch
    if (rival.rig.currentMode === 'f1' && dist > 0.01 && dist < 2.65 && Math.abs(toRival.y) < 2.0) {
      const pushOut = toRival.clone().setY(0).normalize().multiplyScalar(-(2.65 - dist) * 0.55);
      this.pos.add(pushOut);
    }

    // Aerodynamic Slipstream wake behind Rival (< 25m ahead, aligned within ±4.0m)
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

    const speedFactor = THREE.MathUtils.clamp(Math.abs(this.speed) / 22, 0.2, 1.0);
    const reverseSign = this.speed >= -0.5 ? 1 : -1;
    const turnRate = 1.62 * speedFactor * reverseSign;
    this.yaw += steerInput * turnRate * dt;

    const targetDrift = Math.abs(this.speed) > 28 ? steerInput * 0.21 : 0;
    this.driftAngle = THREE.MathUtils.lerp(this.driftAngle, targetDrift, Math.min(1, dt * 8));

    const moveAngle = this.yaw - this.driftAngle * 0.38;
    this.pos.x += Math.sin(moveAngle) * this.speed * dt;
    this.pos.z += Math.cos(moveAngle) * this.speed * dt;

    const nearest = this.circuit.findClosestTrackPoint(this.pos, this.activeTrackId);
    if (nearest && (this.activeTrackId !== null || (nearest.dist < 18 && this.pos.y >= nearest.sample.pos.y - 4))) {
      this.activeTrackId = nearest.track.id;
      const { track, sample } = nearest;

      const roadY = sample.pos.y + 0.03;
      this.pos.y = THREE.MathUtils.lerp(this.pos.y, roadY, Math.min(1, dt * 22));
      this.verticalVel = 0;

      const carForward = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
      const alongSign = carForward.dot(sample.tangent) >= 0 ? 1 : -1;
      const targetPitch = Math.asin(THREE.MathUtils.clamp(sample.tangent.y * alongSign, -0.55, 0.55));
      this.pitch = THREE.MathUtils.lerp(this.pitch, targetPitch, Math.min(1, dt * 14));
      this.roll = THREE.MathUtils.lerp(this.roll, 0, Math.min(1, dt * 12));

      const rel = new THREE.Vector3().subVectors(this.pos, sample.pos);
      const latOffset = rel.dot(sample.left);
      const maxLat = track.halfWidth - 1.15;

      if (Math.abs(latOffset) > maxLat) {
        const clampedLat = Math.sign(latOffset) * maxLat;
        const correction = clampedLat - latOffset;
        this.pos.addScaledVector(sample.left, correction);
        const trackYaw = Math.atan2(sample.tangent.x * alongSign, sample.tangent.z * alongSign);
        const yawDiff = Math.atan2(Math.sin(trackYaw - this.yaw), Math.cos(trackYaw - this.yaw));
        this.yaw += yawDiff * Math.min(1, dt * 7);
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
        this._switchToJet('RAMPA ANTIGRAVEDAD // DESPEGUE AÉREO');
      }
    } else {
      this.verticalVel -= 20 * dt;
      this.pos.y += this.verticalVel * dt;
      this.pitch = THREE.MathUtils.clamp(this.verticalVel * 0.012, -0.35, 0.35);

      if (this.pos.y < 12) {
        this.pos.y = 26;
        this.verticalVel = 0;
        this._switchToJet('SISTEMA ANTIGRAVEDAD // PROPULSIÓN DE EMERGENCIA');
      }
    }

    this._applyTransformToRig(this.driftAngle, -this.driftAngle * 0.22);
  }

  _updateJetPhysics(dt, pitchInput, bankInput, effectiveBoost) {
    const targetSpeed = effectiveBoost ? 117.0 : 79.0;
    this.speed = THREE.MathUtils.lerp(this.speed, targetSpeed, Math.min(1, dt * 3.5));

    const maxPitch = 0.64;
    if (Math.abs(pitchInput) > 0.01) {
      this.pitch = THREE.MathUtils.clamp(this.pitch + pitchInput * 1.25 * dt, -maxPitch, maxPitch);
    } else {
      this.pitch = THREE.MathUtils.lerp(this.pitch, 0, Math.min(1, dt * 1.4));
    }

    const maxRoll = 0.82;
    const targetRoll = bankInput * maxRoll;
    this.roll = THREE.MathUtils.lerp(this.roll, targetRoll, Math.min(1, dt * 5.2));
    this.yaw += (bankInput * 1.08 + this.roll * 0.42) * dt;

    const cosP = Math.cos(this.pitch);
    const forward = new THREE.Vector3(
      Math.sin(this.yaw) * cosP,
      Math.sin(this.pitch),
      Math.cos(this.yaw) * cosP
    );

    this.pos.addScaledVector(forward, this.speed * dt);

    if (this.pos.y < 14) {
      this.pos.y = 14;
      this.pitch = Math.max(0.08, this.pitch);
    } else if (this.pos.y > 260) {
      this.pos.y = 260;
      this.pitch = Math.min(-0.05, this.pitch);
    }

    // Magnetic Landing Glide-Slope Assistant (smoothly aligns height, heading & wings on approach!)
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
          // Smooth assist envelope ramping from 0 at 125m to 1.0 at 24m
          const strength = THREE.MathUtils.smoothstep(125 - dist, 0, 101);

          // 1. Gently level wings (roll -> 0) and pitch smoothly toward glide-slope
          this.roll = THREE.MathUtils.lerp(this.roll, 0, Math.min(1, dt * (2.5 + strength * 7.5)));

          // 2. Align aircraft heading smoothly toward runway centerline heading
          const runwayYaw = Math.atan2(portal.forward.x, portal.forward.z);
          const dYaw = Math.atan2(Math.sin(runwayYaw - this.yaw), Math.cos(runwayYaw - this.yaw));
          this.yaw += dYaw * Math.min(1, dt * (1.8 + strength * 5.5));

          // 3. Stabilize altitude & lateral alignment onto portal center ray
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
          this._switchToJet('⚡ PORTAL ANTIGRAVEDAD // VUELO COMERCIAL');
        } else if (p.type === 'to_f1' && this.rig.currentMode === 'jet') {
          this._switchToF1(p, '🛬 ATERRIZAJE MAGNÉTICO // MODO F1');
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

    // Live P1/P2 Position & Time Delta vs Rival AI
    let position = 1;
    let deltaSeconds = 0;
    if (rivalController) {
      const diffMeters = this.getTotalDistanceMeters() - rivalController.getTotalDistanceMeters();
      position = diffMeters >= 0 ? 1 : 2;
      const refSpeed = Math.max(68, Math.abs(this.speed));
      // Broadcast convention: negative (-1.2s) when leading in P1, positive (+0.8s) when chasing in P2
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
