import * as THREE from 'three';
import { F1CarModel } from './F1CarBuilder.js';
import { CommercialAirlinerModel } from './AirlinerBuilder.js';

/**
 * Unified 3D Vehicle Rig (Phase 2)
 * Manages:
 * - F1 Car & Commercial Airliner 3D models + smooth morph animation
 * - Holographic scanning rings & particle burst VFX
 * - Golden Titanium Underbody Sparks (F1 high speed / Turbo DRS)
 * - Aerodynamic Slipstream (Rebufo) wind streaks
 * - World-space White Wingtip Condensation Contrails (Commercial Airliner winglets)
 */
export class VehicleRig {
  constructor(pilotData, teamData) {
    this.group = new THREE.Group();
    this.worldEffectsGroup = new THREE.Group(); // Added to scene root for world-space wingtip contrails!

    this.pilot = pilotData;
    this.team = teamData;

    this.f1Car = new F1CarModel(pilotData, teamData);
    this.airliner = new CommercialAirlinerModel(pilotData, teamData);

    this.visualPivot = new THREE.Group();
    this.group.add(this.visualPivot);

    this.f1Wrapper = new THREE.Group();
    this.f1Wrapper.add(this.f1Car.group);
    this.visualPivot.add(this.f1Wrapper);

    this.jetWrapper = new THREE.Group();
    this.jetWrapper.add(this.airliner.group);
    this.visualPivot.add(this.jetWrapper);

    this.currentMode = 'f1';
    this.morphProgress = 0;
    this.targetMorph = 0;
    this.morphFlashTimer = 0;
    this.hangarJetScale = 0.68;
    this.inHangar = true;

    this._buildMorphVFX();
    this._buildTitaniumSparks();
    this._buildSlipstreamStreaks();
    this._buildWingtipContrails();
    this._syncMorphVisuals(true);
  }

  _buildMorphVFX() {
    this.vfxGroup = new THREE.Group();
    this.visualPivot.add(this.vfxGroup);

    this.ringMat1 = new THREE.MeshBasicMaterial({
      color: 0x00f0ff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.ringMat2 = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });

    this.scanRing1 = new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.06, 12, 48), this.ringMat1);
    this.scanRing2 = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.045, 12, 48), this.ringMat2);
    this.vfxGroup.add(this.scanRing1, this.scanRing2);

    this.flashMat = new THREE.MeshBasicMaterial({
      color: 0x55f6ff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.flashSphere = new THREE.Mesh(new THREE.SphereGeometry(2.1, 20, 16), this.flashMat);
    this.flashSphere.position.y = 0.85;
    this.vfxGroup.add(this.flashSphere);

    const count = 90;
    const positions = new Float32Array(count * 3);
    this.particleVelocities = [];
    for (let i = 0; i < count; i++) {
      this.particleVelocities.push(new THREE.Vector3());
    }
    this.particleGeo = new THREE.BufferGeometry();
    this.particleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    this.particleMat = new THREE.PointsMaterial({
      color: 0x00f2ff,
      size: 0.22,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.particlePoints = new THREE.Points(this.particleGeo, this.particleMat);
    this.vfxGroup.add(this.particlePoints);
    this.particleLife = 0;
  }

  /**
   * Golden Titanium Skid-Plank Sparks trailing from rear lower F1 diffuser
   */
  _buildTitaniumSparks() {
    this.sparkCount = 68;
    const verts = new Float32Array(this.sparkCount * 6); // 2 vertices per LineSegment
    this.sparkGeo = new THREE.BufferGeometry();
    this.sparkGeo.setAttribute('position', new THREE.BufferAttribute(verts, 3));

    this.sparkMat = new THREE.LineBasicMaterial({
      color: 0xffd24c,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });

    this.sparkLines = new THREE.LineSegments(this.sparkGeo, this.sparkMat);
    this.sparkLines.frustumCulled = false;
    this.f1Wrapper.add(this.sparkLines);

    this.sparks = [];
    for (let i = 0; i < this.sparkCount; i++) {
      this.sparks.push({
        pos: new THREE.Vector3(0, -10, 0),
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 0.25
      });
    }
    this.sparkSpawnCursor = 0;
  }

  /**
   * Subtle aerodynamic slipstream (Rebufo) wind lines rushing past F1 chassis
   */
  _buildSlipstreamStreaks() {
    this.windCount = 18;
    const verts = new Float32Array(this.windCount * 6);
    this.windGeo = new THREE.BufferGeometry();
    this.windGeo.setAttribute('position', new THREE.BufferAttribute(verts, 3));

    this.windMat = new THREE.LineBasicMaterial({
      color: 0xbff6ff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });

    this.windLines = new THREE.LineSegments(this.windGeo, this.windMat);
    this.visualPivot.add(this.windLines);

    this.windParticles = [];
    for (let i = 0; i < this.windCount; i++) {
      const side = i % 2 === 0 ? 1 : -1;
      this.windParticles.push({
        x: side * (0.45 + Math.random() * 1.15),
        y: 0.25 + Math.random() * 1.1,
        z: (Math.random() - 0.5) * 6.5,
        len: 1.4 + Math.random() * 1.6,
        speed: 26 + Math.random() * 16
      });
    }
  }

  /**
   * World-space White Condensation Contrails streaming from both Commercial Airliner Winglets
   */
  _buildWingtipContrails() {
    this.contrailLength = 38;
    this.contrails = [0, 1].map(() => {
      const n = this.contrailLength;
      const positions = new Float32Array(n * 2 * 3);
      const colors = new Float32Array(n * 2 * 4);
      const indices = [];

      for (let i = 0; i < n - 1; i++) {
        const a = i * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        indices.push(a, b, c, b, d, c);
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 4));
      geo.setIndex(indices);

      const mat = new THREE.MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
        depthWrite: false
      });

      const mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false;
      mesh.visible = false;
      this.worldEffectsGroup.add(mesh);

      return {
        mesh,
        geo,
        points: [], // Array of { pos: Vector3, right: Vector3 }
        sampleAccum: 0
      };
    });

    this._tmpTipPos = new THREE.Vector3();
    this._tmpRight = new THREE.Vector3();
  }

  clearTrails() {
    for (const c of this.contrails) {
      c.points.length = 0;
      c.mesh.visible = false;
    }
  }

  setNightMode(isNight) {
    this.f1Car.setNightMode(isNight);
    this.airliner.setNightMode(isNight);
  }

  applyConfiguration(pilotData, teamData) {
    this.pilot = pilotData;
    this.team = teamData;
    this.f1Car.applyConfiguration(pilotData, teamData);
    this.airliner.applyConfiguration(pilotData, teamData);

    const bright = teamData.accent1 === '#14161b' ? '#ff8000' : teamData.accent1;
    this.ringMat2.color.set(bright);
  }

  setHangarContext(isHangar) {
    this.inHangar = isHangar;
    if (isHangar) {
      this.clearTrails();
      this.sparkLines.visible = false;
      this.windLines.visible = false;
    }
    this._syncMorphVisuals(true);
  }

  setMode(mode, instant = false) {
    if (mode !== 'f1' && mode !== 'jet') return false;
    const changed = this.currentMode !== mode;
    this.currentMode = mode;
    this.targetMorph = mode === 'jet' ? 1 : 0;

    if (mode === 'f1') {
      this.clearTrails();
    }

    if (instant) {
      this.morphProgress = this.targetMorph;
      this.morphFlashTimer = 0;
      this._syncMorphVisuals(true);
    } else if (changed) {
      this.triggerBurstVFX();
    }
    return changed;
  }

  toggleMode() {
    const next = this.currentMode === 'f1' ? 'jet' : 'f1';
    this.setMode(next, false);
    return next;
  }

  triggerBurstVFX(customColorHex = null) {
    this.morphFlashTimer = 0.65;
    this.particleLife = 0.75;
    this.particleMat.color.set(customColorHex || 0x00f0ff);

    const posAttr = this.particleGeo.attributes.position;
    for (let i = 0; i < this.particleVelocities.length; i++) {
      const angle = Math.random() * Math.PI * 2;
      const elev = (Math.random() - 0.35) * Math.PI;
      const speed = 4 + Math.random() * 11;
      posAttr.setXYZ(
        i,
        (Math.random() - 0.5) * 1.4,
        0.7 + (Math.random() - 0.5) * 0.8,
        (Math.random() - 0.5) * 2.2
      );
      this.particleVelocities[i].set(
        Math.cos(angle) * Math.cos(elev) * speed,
        Math.sin(elev) * speed + 1.5,
        Math.sin(angle) * Math.cos(elev) * speed
      );
    }
    posAttr.needsUpdate = true;
  }

  _syncMorphVisuals() {
    const p = this.morphProgress;
    const jetBaseScale = this.inHangar ? this.hangarJetScale : 0.92;

    if (p <= 0.005) {
      this.f1Wrapper.visible = true;
      this.jetWrapper.visible = false;
      this.f1Wrapper.scale.set(1, 1, 1);
    } else if (p >= 0.995) {
      this.f1Wrapper.visible = false;
      this.jetWrapper.visible = true;
      this.jetWrapper.scale.setScalar(jetBaseScale);
    } else {
      this.f1Wrapper.visible = true;
      this.jetWrapper.visible = true;

      const f1S = Math.max(0.01, 1 - p);
      this.f1Wrapper.scale.set(f1S * (1 - p * 0.35), f1S, f1S * (1 + p * 0.4));

      const jetS = Math.max(0.01, p) * jetBaseScale;
      this.jetWrapper.scale.set(jetS * (0.3 + 0.7 * p), jetS, jetS);
    }
  }

  _updateTitaniumSparks(dt, speedMetersPerSec, boostActive) {
    if (this.inHangar || !this.f1Wrapper.visible) {
      this.sparkLines.visible = false;
      return;
    }

    const shouldEmit = speedMetersPerSec > 71 || (boostActive && speedMetersPerSec > 25);
    const spawnCount = shouldEmit ? (boostActive ? 5 : 2) : 0;

    for (let s = 0; s < spawnCount; s++) {
      const sp = this.sparks[this.sparkSpawnCursor];
      this.sparkSpawnCursor = (this.sparkSpawnCursor + 1) % this.sparkCount;
      sp.pos.set((Math.random() - 0.5) * 0.68, 0.05, -1.88 + (Math.random() - 0.5) * 0.25);
      sp.vel.set(
        (Math.random() - 0.5) * 4.8,
        1.2 + Math.random() * 3.6,
        -(12 + Math.random() * 14)
      );
      sp.maxLife = 0.16 + Math.random() * 0.18;
      sp.life = sp.maxLife;
    }

    let anyAlive = false;
    const posAttr = this.sparkGeo.attributes.position;
    for (let i = 0; i < this.sparkCount; i++) {
      const sp = this.sparks[i];
      if (sp.life > 0) {
        anyAlive = true;
        sp.life -= dt;
        sp.vel.y -= 16 * dt;
        sp.pos.x += sp.vel.x * dt;
        sp.pos.y += sp.vel.y * dt;
        sp.pos.z += sp.vel.z * dt;
        if (sp.pos.y < 0.02) {
          sp.pos.y = 0.02;
          sp.vel.y = Math.abs(sp.vel.y) * 0.45;
        }
        const streakScale = 0.028;
        posAttr.setXYZ(i * 2, sp.pos.x, sp.pos.y, sp.pos.z);
        posAttr.setXYZ(
          i * 2 + 1,
          sp.pos.x - sp.vel.x * streakScale,
          sp.pos.y - sp.vel.y * streakScale,
          sp.pos.z - sp.vel.z * streakScale
        );
      } else {
        posAttr.setXYZ(i * 2, 0, -50, 0);
        posAttr.setXYZ(i * 2 + 1, 0, -50, 0);
      }
    }

    this.sparkLines.visible = anyAlive;
    if (anyAlive) posAttr.needsUpdate = true;
  }

  _updateSlipstreamStreaks(dt, slipstreamActive, boostActive, speedMetersPerSec) {
    if (this.inHangar) {
      this.windLines.visible = false;
      return;
    }

    const active = slipstreamActive || (boostActive && speedMetersPerSec > 75);
    const targetOpacity = slipstreamActive ? 0.58 : active ? 0.24 : 0;
    this.windMat.opacity = THREE.MathUtils.lerp(this.windMat.opacity, targetOpacity, Math.min(1, dt * 10));

    if (this.windMat.opacity < 0.02) {
      this.windLines.visible = false;
      return;
    }

    this.windLines.visible = true;
    const posAttr = this.windGeo.attributes.position;
    for (let i = 0; i < this.windCount; i++) {
      const wp = this.windParticles[i];
      wp.z -= wp.speed * dt;
      if (wp.z < -4.2) {
        wp.z = 3.8 + Math.random() * 1.5;
      }
      posAttr.setXYZ(i * 2, wp.x, wp.y, wp.z);
      posAttr.setXYZ(i * 2 + 1, wp.x, wp.y, wp.z + wp.len);
    }
    posAttr.needsUpdate = true;
  }

  _updateWingtipContrails(dt, speedMetersPerSec) {
    if (this.inHangar || this.currentMode !== 'jet' || this.morphProgress < 0.75 || speedMetersPerSec < 20) {
      for (const c of this.contrails) c.mesh.visible = false;
      return;
    }

    this.group.updateMatrixWorld(true);
    this._tmpRight.set(1, 0, 0).applyQuaternion(this.group.quaternion).normalize();

    const anchors = this.airliner.wingtipAnchors;
    if (!anchors || anchors.length < 2) return;

    for (let idx = 0; idx < 2; idx++) {
      const c = this.contrails[idx];
      anchors[idx].getWorldPosition(this._tmpTipPos);

      c.sampleAccum += dt;
      if (c.points.length === 0 || c.sampleAccum >= 0.022) {
        c.sampleAccum = 0;
        c.points.unshift({
          pos: this._tmpTipPos.clone(),
          right: this._tmpRight.clone()
        });
        if (c.points.length > this.contrailLength) {
          c.points.pop();
        }
      } else {
        c.points[0].pos.copy(this._tmpTipPos);
        c.points[0].right.copy(this._tmpRight);
      }

      if (c.points.length < 3) {
        c.mesh.visible = false;
        continue;
      }

      c.mesh.visible = true;
      const posAttr = c.geo.attributes.position;
      const colAttr = c.geo.attributes.color;
      const count = c.points.length;

      for (let i = 0; i < this.contrailLength; i++) {
        const pt = c.points[Math.min(i, count - 1)];
        const t = i / (count - 1);
        const halfWidth = 0.08 + t * 0.42;
        const alpha = i < count ? Math.pow(1 - t, 1.5) * 0.65 : 0;

        posAttr.setXYZ(
          i * 2,
          pt.pos.x - pt.right.x * halfWidth,
          pt.pos.y - pt.right.y * halfWidth,
          pt.pos.z - pt.right.z * halfWidth
        );
        posAttr.setXYZ(
          i * 2 + 1,
          pt.pos.x + pt.right.x * halfWidth,
          pt.pos.y + pt.right.y * halfWidth,
          pt.pos.z + pt.right.z * halfWidth
        );

        colAttr.setXYZW(i * 2, 0.94, 0.98, 1.0, alpha);
        colAttr.setXYZW(i * 2 + 1, 0.94, 0.98, 1.0, alpha);
      }

      posAttr.needsUpdate = true;
      colAttr.needsUpdate = true;
    }
  }

  update(dt, telemetry = {}) {
    if (Math.abs(this.morphProgress - this.targetMorph) > 0.001) {
      const dir = Math.sign(this.targetMorph - this.morphProgress);
      this.morphProgress = THREE.MathUtils.clamp(this.morphProgress + dir * dt * 2.1, 0, 1);
      this._syncMorphVisuals();
    } else if (this.morphProgress !== this.targetMorph) {
      this.morphProgress = this.targetMorph;
      this._syncMorphVisuals();
    }

    const speed = telemetry.speedMetersPerSec || 0;
    const boost = Boolean(telemetry.boostActive);
    const slipstream = Boolean(telemetry.slipstreamActive);

    if (this.f1Wrapper.visible) {
      this.f1Car.update(dt, {
        speedMetersPerSec: speed,
        steerInput: telemetry.steerInput || 0,
        drsActive: boost
      });
    }

    if (this.jetWrapper.visible) {
      this.airliner.update(dt, {
        thrustRatio: telemetry.thrustRatio ?? 0.6,
        boostActive: boost,
        pitchInput: telemetry.pitchInput || 0,
        rollInput: telemetry.rollInput || 0
      });
    }

    this._updateTitaniumSparks(dt, speed, boost);
    this._updateSlipstreamStreaks(dt, slipstream, boost, speed);
    this._updateWingtipContrails(dt, speed);

    if (this.morphFlashTimer > 0) {
      this.morphFlashTimer = Math.max(0, this.morphFlashTimer - dt);
      const norm = 1 - this.morphFlashTimer / 0.65;
      const pulse = Math.sin(norm * Math.PI);

      this.vfxGroup.visible = true;
      this.ringMat1.opacity = pulse * 0.9;
      this.ringMat2.opacity = pulse * 0.75;
      this.scanRing1.position.set(0, 0.9, THREE.MathUtils.lerp(-3.5, 3.8, norm));
      this.scanRing2.position.set(0, 0.9, THREE.MathUtils.lerp(3.8, -3.5, norm));
      this.scanRing1.rotation.z += dt * 9;
      this.scanRing2.rotation.z -= dt * 11;

      this.flashMat.opacity = pulse * 0.42;
      this.flashSphere.scale.setScalar(0.6 + pulse * 0.95);
    } else {
      this.ringMat1.opacity = 0;
      this.ringMat2.opacity = 0;
      this.flashMat.opacity = 0;
    }

    if (this.particleLife > 0) {
      this.particleLife = Math.max(0, this.particleLife - dt);
      this.particleMat.opacity = (this.particleLife / 0.75) * 0.95;
      const posAttr = this.particleGeo.attributes.position;
      for (let i = 0; i < this.particleVelocities.length; i++) {
        const v = this.particleVelocities[i];
        posAttr.setXYZ(
          i,
          posAttr.getX(i) + v.x * dt,
          posAttr.getY(i) + v.y * dt,
          posAttr.getZ(i) + v.z * dt
        );
      }
      posAttr.needsUpdate = true;
      this.particlePoints.visible = true;
    } else {
      this.particlePoints.visible = false;
    }
  }
}
