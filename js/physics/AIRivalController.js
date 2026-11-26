import * as THREE from 'three';

/**
 * 1v1 AI Rival Controller (Jeferson Daniel vs Saray Molina)
 * - Uses the pilot NOT selected by the player + a distinct contrasting F1 team livery.
 * - Follows the closed-loop Master Circuit Path smoothly, accelerating on straights,
 *   braking realistically in tighter F1 corners, weaving cleanly for apexes/overtakes,
 *   dynamically transforming between F1 Car & Commercial Airliner at Antigravity Portals,
 *   and flying directly through the 14 Luminous Aerial Rings.
 * - Includes subtle rubber-banding so races stay thrilling right to the checkered flag.
 * - Renders a discreet 3D floating nameplate above the rival showing Pilot Name & live distance (m).
 */
export class AIRivalController {
  constructor(vehicleRig, skyCircuit) {
    this.rig = vehicleRig;
    this.circuit = skyCircuit;

    this.pos = new THREE.Vector3();
    this.yaw = 0;
    this.pitch = 0;
    this.roll = 0;
    this.speed = 0;

    this.lap = 1;
    this.u = 0; // Normalized lap progress (can start slightly < 0 on grid behind finish line)
    this.lateralOffset = -3.3;
    this.targetLateralOffset = -2.2;
    this.lateralTimer = 0;
    this.portalCooldowns = new Map();

    this.finished = false;
    this.finishTimeSec = null;
    this.raceElapsedSec = 0;

    this._buildFloatingTag();
  }

  _buildFloatingTag() {
    this.tagCanvas = document.createElement('canvas');
    this.tagCanvas.width = 420;
    this.tagCanvas.height = 96;
    this.tagCtx = this.tagCanvas.getContext('2d');

    this.tagTex = new THREE.CanvasTexture(this.tagCanvas);
    this.tagTex.colorSpace = THREE.SRGBColorSpace;

    this.tagMat = new THREE.SpriteMaterial({
      map: this.tagTex,
      transparent: true,
      depthWrite: false,
      depthTest: false
    });

    this.tagSprite = new THREE.Sprite(this.tagMat);
    this.tagSprite.renderOrder = 25;
    this.tagSprite.position.set(0, 2.5, 0);
    this.tagSprite.scale.set(4.4, 1.0, 1);
    this.rig.group.add(this.tagSprite);

    this._lastDrawnGapInt = null;
    this._lastDrawnAhead = null;
  }

  _redrawFloatingTag(distMeters, isAheadOfPlayer) {
    const rounded = Math.max(1, Math.round(Math.abs(distMeters)));
    if (this._lastDrawnGapInt === rounded && this._lastDrawnAhead === isAheadOfPlayer) {
      return;
    }
    this._lastDrawnGapInt = rounded;
    this._lastDrawnAhead = isAheadOfPlayer;

    const ctx = this.tagCtx;
    const w = this.tagCanvas.width;
    const h = this.tagCanvas.height;
    ctx.clearRect(0, 0, w, h);

    // Sleek dark glass pill
    ctx.fillStyle = 'rgba(8, 12, 22, 0.84)';
    ctx.beginPath();
    ctx.roundRect(8, 10, w - 16, h - 20, 22);
    ctx.fill();

    const teamColor = this.rig.team.id === 'mercedes' ? '#00d2be' : this.rig.team.primary;
    ctx.strokeStyle = teamColor;
    ctx.lineWidth = 3.5;
    ctx.stroke();

    // Left team color badge
    ctx.fillStyle = teamColor;
    ctx.beginPath();
    ctx.roundRect(18, 22, 12, h - 44, 6);
    ctx.fill();

    // Pilot Name
    ctx.fillStyle = '#f5f8ff';
    ctx.font = '800 26px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(this.rig.pilot.name, 42, h * 0.42);

    // Team code subtitle
    ctx.fillStyle = '#96a8c6';
    ctx.font = '700 17px "Segoe UI", Arial, sans-serif';
    ctx.fillText(`${this.rig.team.code} #${this.rig.pilot.number}`, 42, h * 0.72);

    // Distance pill on right (Ahead vs Behind indicator)
    const distLabel = isAheadOfPlayer ? `▲ ${rounded} m` : `▼ ${rounded} m`;
    ctx.fillStyle = isAheadOfPlayer ? '#ff9d5c' : '#35f2a8';
    ctx.font = '900 25px Consolas, "Segoe UI", monospace';
    ctx.textAlign = 'right';
    ctx.fillText(distLabel, w - 24, h * 0.52);

    this.tagTex.needsUpdate = true;
  }

  applyRivalConfiguration(pilotData, teamData) {
    this.rig.applyConfiguration(pilotData, teamData);
    this._lastDrawnGapInt = null;
    this._redrawFloatingTag(7, true);
  }

  resetToStartGrid() {
    this.pos.copy(this.circuit.rivalGridPos);
    this.yaw = this.circuit.startHeading;
    this.pitch = 0;
    this.roll = 0;
    this.speed = 0;

    // Rival grid slot (z = 3.0) is ~9.6m behind Finish Line (z = 12.6)
    this.lap = 1;
    this.u = -9.6 / this.circuit.totalCircuitLength;
    this.lateralOffset = -3.3;
    this.targetLateralOffset = -2.4;
    this.lateralTimer = 1.2;
    this.portalCooldowns.clear();

    this.finished = false;
    this.finishTimeSec = null;
    this.raceElapsedSec = 0;

    this.rig.setHangarContext(false);
    this.rig.setMode('f1', true);
    this.rig.clearTrails();
    this.tagSprite.visible = true;
    this._syncTransform(0);
    this._lastDrawnGapInt = null;
    this._redrawFloatingTag(7, true);
  }

  getTotalProgress() {
    return (this.lap - 1) + this.u;
  }

  getTotalDistanceMeters() {
    return this.getTotalProgress() * this.circuit.totalCircuitLength;
  }

  update(dt, { racingStarted = false, playerController = null, camera = null, totalLaps = 3 } = {}) {
    // Decrement per-rival portal cooldowns
    for (const [id, cd] of this.portalCooldowns.entries()) {
      if (cd <= dt) this.portalCooldowns.delete(id);
      else this.portalCooldowns.set(id, cd - dt);
    }

    if (!racingStarted) {
      // Stationary on Starting Grid during 5-light FIA countdown (engine rev idle)
      this.rig.update(dt, {
        speedMetersPerSec: 0,
        steerInput: 0,
        boostActive: false,
        thrustRatio: 0.3
      });
      this._updateTagVisibilityAndScale(playerController, camera);
      return;
    }

    if (!this.finished) {
      this.raceElapsedSec += dt;
    }

    const currSample = this.circuit.sampleMasterPath(this.u);
    const lookAheadSample = this.circuit.sampleMasterPath(this.u + 0.011);
    const isJet = this.rig.currentMode === 'jet';

    // 1. Subtle Dynamic Rubber-Banding relative to Player
    let rubberMultiplier = 1.0;
    if (playerController && !this.finished) {
      const gapMeters = playerController.getTotalDistanceMeters() - this.getTotalDistanceMeters();
      // If player is ahead (+gap), AI gains up to +10.5% pace; if AI is ahead (-gap), AI eases up to -8%
      rubberMultiplier = 1.0 + THREE.MathUtils.clamp(gapMeters / 250, -0.08, 0.105);
    }

    // Post-finish cooldown cruise
    if (this.finished) {
      rubberMultiplier = 0.72;
    }

    // 2. Realistic Speed Target: Fast on Straights / DRS, Braking into High-Curvature Corners
    const curv = Math.max(currSample.curvature, lookAheadSample.curvature * 1.15);
    let targetSpeed;
    let aiBoost = false;

    if (!isJet) {
      // Curvature typically ranges from 0.0002 (straight) to ~0.014 (tight curve)
      const cornerSlowdown = THREE.MathUtils.clamp(curv * 2100, 0, 21);
      targetSpeed = (86.5 - cornerSlowdown) * rubberMultiplier;
      if (cornerSlowdown < 4.5 && rubberMultiplier >= 0.98 && !this.finished) {
        aiBoost = true;
        targetSpeed += 6.5;
      }
    } else {
      const airTurnSlowdown = THREE.MathUtils.clamp(curv * 1200, 0, 12);
      targetSpeed = (86.0 - airTurnSlowdown) * rubberMultiplier;
      if (rubberMultiplier > 1.02 && !this.finished) {
        aiBoost = true;
        targetSpeed += 9.0;
      }
    }

    const accelRate = targetSpeed > this.speed ? 38 : 48;
    this.speed = THREE.MathUtils.lerp(this.speed, targetSpeed, Math.min(1, (accelRate / 40) * dt * 3.2));

    // 3. Advance smoothly along Master Circuit Spline
    const du = (this.speed * dt) / this.circuit.totalCircuitLength;
    const prevU = this.u;
    this.u += du;

    if (prevU < 1.0 && this.u >= 1.0) {
      this.u -= 1.0;
      this.lap++;
      if (!this.finished && this.lap > totalLaps) {
        this.finished = true;
        this.finishTimeSec = this.raceElapsedSec;
      }
    }

    // 4. Lateral Racing-Line & Player Avoidance Offset
    this.lateralTimer -= dt;
    if (this.lateralTimer <= 0) {
      this.lateralTimer = 1.8 + Math.random() * 1.6;
      this.targetLateralOffset = isJet ? (Math.random() - 0.5) * 2.5 : (Math.random() - 0.5) * 6.5;
    }

    // Smoothly avoid overlapping player laterally when side-by-side on F1 track
    if (!isJet && playerController && playerController.rig.currentMode === 'f1') {
      const distToPlayer = this.pos.distanceTo(playerController.pos);
      if (distToPlayer < 16) {
        const relToPlayer = new THREE.Vector3().subVectors(playerController.pos, currSample.pos);
        const playerLat = relToPlayer.dot(currSample.left);
        this.targetLateralOffset = playerLat >= 0 ? -4.2 : 4.2;
      }
    }

    const latStiffness = isJet ? 1.8 : 2.6;
    this.lateralOffset = THREE.MathUtils.lerp(this.lateralOffset, this.targetLateralOffset, Math.min(1, dt * latStiffness));

    // 5. Compute World 3D Position & Attitude (Clamped to F1 Track Ribbon when in F1 mode!)
    const nextSample = this.circuit.sampleMasterPath(this.u);
    const desiredWorldPos = nextSample.pos.clone().addScaledVector(nextSample.left, this.lateralOffset);

    let steerVisual = 0;
    // Project onto closest F1 track surface so tires ride cleanly on the asphalt & ramps
    if (!isJet) {
      const range0 = this.circuit.aerialURanges[0] || [0.22, 0.47];
      const range1 = this.circuit.aerialURanges[1] || [0.74, 0.96];
      const wrapped = ((this.u % 1) + 1) % 1;
      const preferredTrack = (wrapped > range0[1] - 0.03 && wrapped < range1[0] + 0.03) ? 1 : 0;
      const trackHit = this.circuit.findClosestTrackPoint(desiredWorldPos, preferredTrack);
      if (trackHit && trackHit.dist < 42) {
        const s = trackHit.sample;
        const maxTrackLat = trackHit.track.halfWidth - 2.2;
        const clampedLat = THREE.MathUtils.clamp(this.lateralOffset, -maxTrackLat, maxTrackLat);
        this.pos.copy(s.pos).addScaledVector(s.left, clampedLat);
        this.pos.y += 0.03;

        const targetYaw = Math.atan2(s.tangent.x, s.tangent.z);
        let dYaw = Math.atan2(Math.sin(targetYaw - this.yaw), Math.cos(targetYaw - this.yaw));
        steerVisual = THREE.MathUtils.clamp(dYaw * 6, -1, 1);
        this.yaw += dYaw * Math.min(1, dt * 12);

        const targetPitch = Math.asin(THREE.MathUtils.clamp(s.tangent.y, -0.55, 0.55));
        this.pitch = THREE.MathUtils.lerp(this.pitch, targetPitch, Math.min(1, dt * 12));
        this.roll = THREE.MathUtils.lerp(this.roll, 0, Math.min(1, dt * 10));
      } else {
        this.pos.copy(desiredWorldPos);
        this.yaw = Math.atan2(nextSample.tangent.x, nextSample.tangent.z);
      }
    } else {
      // Smooth Commercial Airliner 3D Flight Path through Luminous Aerial Rings
      this.pos.lerp(desiredWorldPos, Math.min(1, dt * 10));
      const targetYaw = Math.atan2(nextSample.tangent.x, nextSample.tangent.z);
      let dYaw = Math.atan2(Math.sin(targetYaw - this.yaw), Math.cos(targetYaw - this.yaw));
      this.yaw += dYaw * Math.min(1, dt * 8);

      const targetPitch = Math.asin(THREE.MathUtils.clamp(nextSample.tangent.y, -0.55, 0.55));
      this.pitch = THREE.MathUtils.lerp(this.pitch, targetPitch, Math.min(1, dt * 7));

      // Realistic aircraft bank (alabeo) proportional to yaw turn rate!
      const targetBank = THREE.MathUtils.clamp(dYaw * 5.2, -0.68, 0.68);
      this.roll = THREE.MathUtils.lerp(this.roll, targetBank, Math.min(1, dt * 5));
      steerVisual = THREE.MathUtils.clamp(targetBank, -1, 1);
    }

    // 6. Dynamic Portal Transformations (F1 <-> Commercial Airliner)
    this._checkPortalsAndZones();

    // 7. Apply Transform & Update 3D Rig VFX (Sparks, DRS Flap, Contrails, Holographic Morph)
    const driftSlip = !isJet ? steerVisual * 0.14 : 0;
    this._syncTransform(driftSlip);

    this.rig.update(dt, {
      speedMetersPerSec: this.speed,
      steerInput: steerVisual,
      boostActive: aiBoost,
      thrustRatio: THREE.MathUtils.clamp((this.speed - 55) / 55, 0.35, 1.0),
      pitchInput: this.pitch,
      rollInput: this.roll
    });

    this._updateTagVisibilityAndScale(playerController, camera);
  }

  _checkPortalsAndZones() {
    for (const p of this.circuit.portals) {
      if (this.portalCooldowns.has(p.id)) continue;
      if (this.pos.distanceTo(p.pos) <= p.radius + 4.5) {
        this.portalCooldowns.set(p.id, 4.0);
        if (p.type === 'to_jet' && this.rig.currentMode === 'f1') {
          this.rig.setMode('jet', false);
        } else if (p.type === 'to_f1' && this.rig.currentMode === 'jet') {
          this.rig.setMode('f1', false);
          this.roll = 0;
        }
      }
    }

    // Safety zone sync along dynamic circuit aerial U ranges so AI always matches Aerial vs Asphalt sectors
    const wrappedU = ((this.u % 1) + 1) % 1;
    const inAerialZone = this.circuit.isAerialU(wrappedU);
    const [r0, r1] = this.circuit.aerialURanges.length === 2
      ? this.circuit.aerialURanges
      : [[0.228, 0.468], [0.742, 0.962]];
    const inTrackCore =
      (wrappedU > 0.02 && wrappedU < r0[0] - 0.025) ||
      (wrappedU > r0[1] + 0.025 && wrappedU < r1[0] - 0.025);

    if (inAerialZone && this.rig.currentMode !== 'jet') {
      this.rig.setMode('jet', false);
    } else if (inTrackCore && this.rig.currentMode !== 'f1') {
      this.rig.setMode('f1', false);
      this.roll = 0;
    }
  }

  _syncTransform(driftSlip = 0) {
    this.rig.group.position.copy(this.pos);
    this.rig.group.rotation.order = 'YXZ';
    this.rig.group.rotation.set(-this.pitch, this.yaw, -this.roll);
    this.rig.visualPivot.rotation.set(0, driftSlip, -driftSlip * 0.2);
  }

  _updateTagVisibilityAndScale(playerController, camera) {
    if (!playerController || !camera) return;

    const rivalAhead = this.getTotalDistanceMeters() >= playerController.getTotalDistanceMeters();
    const directDist = this.pos.distanceTo(playerController.pos);
    this._redrawFloatingTag(directDist, rivalAhead);

    // Position tag cleanly above F1 Halo or Commercial Airliner tailfin
    const yOffset = this.rig.currentMode === 'jet' ? 4.3 : 2.35;
    this.tagSprite.position.set(0, yOffset, 0);

    // Scale gently with camera distance so tag stays discreet & legible from 6m to 250m
    const camDist = camera.position.distanceTo(this.pos);
    const s = THREE.MathUtils.clamp(camDist * 0.068, 2.5, 16.5);
    this.tagSprite.scale.set(s * 2.2, s * 0.5, 1);
  }
}
