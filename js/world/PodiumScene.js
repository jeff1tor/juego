import * as THREE from 'three';
import { PilotCharacter } from '../models/PilotBuilder.js';
import { PILOTS, TEAMS } from '../config/teamsAndPilots.js';
import { getCarbonTexture } from '../config/ProceduralTextures.js';

/**
 * 3D Grand Prix Winner Podium Stage overlooking the Antigravity Sky Circuit
 * Displays the winning vehicle (F1 Car / Commercial Airliner), both celebrating 3D pilots
 * on #1 Gold and #2 Silver pedestals, spotlights, and rising golden victory confetti.
 */
export class PodiumScene {
  constructor() {
    this.group = new THREE.Group();
    this.origin = new THREE.Vector3(-56, 54, 32);
    this.group.position.copy(this.origin);
    this.group.visible = false;

    this.vehicleAnchor = new THREE.Group();
    this.winnerPilot = new PilotCharacter(PILOTS.jeferson, TEAMS.ferrari);
    this.runnerUpPilot = new PilotCharacter(PILOTS.saray, TEAMS.redbull);
    this.animTime = 0;
    this.celebrateCooldown = 0;

    this._buildStage();
    this._buildConfetti();
    this._buildLights();
  }

  _buildStage() {
    const carbonTex = getCarbonTexture();

    // Floating circular winner platform
    const baseMat = new THREE.MeshPhysicalMaterial({
      color: 0x111726,
      map: carbonTex,
      metalness: 0.72,
      roughness: 0.2,
      clearcoat: 0.9
    });
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 6.2, 0.7, 56), baseMat);
    deck.position.y = -0.35;
    deck.receiveShadow = true;
    this.group.add(deck);

    this.goldRingMat = new THREE.MeshBasicMaterial({ color: 0xffd700 });
    const outerRing = new THREE.Mesh(new THREE.RingGeometry(6.85, 7.12, 56), this.goldRingMat);
    outerRing.rotation.x = -Math.PI / 2;
    outerRing.position.y = 0.015;
    this.group.add(outerRing);

    // Backdrop Winner Arch
    const archMat = new THREE.MeshStandardMaterial({
      color: 0x182032,
      metalness: 0.85,
      roughness: 0.22
    });
    const arch = new THREE.Mesh(new THREE.TorusGeometry(5.6, 0.18, 12, 48, Math.PI), archMat);
    arch.position.set(0, 0.2, -3.2);
    this.group.add(arch);

    this.archNeonMat = new THREE.MeshBasicMaterial({ color: 0xffd700 });
    const archNeon = new THREE.Mesh(new THREE.TorusGeometry(5.32, 0.07, 10, 48, Math.PI), this.archNeonMat);
    archNeon.position.set(0, 0.2, -3.15);
    this.group.add(archNeon);

    // #1 Gold Pedestal & #2 Silver Pedestal
    const p1Mat = new THREE.MeshStandardMaterial({ color: 0xd4af37, metalness: 0.86, roughness: 0.18 });
    const p1Step = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.05, 0.68, 28), p1Mat);
    p1Step.position.set(2.35, 0.34, 0.55);
    p1Step.castShadow = true;
    this.group.add(p1Step);

    const p2Mat = new THREE.MeshStandardMaterial({ color: 0xaab4c4, metalness: 0.82, roughness: 0.22 });
    const p2Step = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.9, 0.42, 28), p2Mat);
    p2Step.position.set(3.95, 0.21, -0.35);
    p2Step.castShadow = true;
    this.group.add(p2Step);

    // Position 3D Winner & Runner-Up Pilots on pedestals
    this.winnerPilot.group.position.set(2.35, 0.68, 0.55);
    this.winnerPilot.group.rotation.y = -0.25;
    this.group.add(this.winnerPilot.group);

    this.runnerUpPilot.group.position.set(3.95, 0.42, -0.35);
    this.runnerUpPilot.group.rotation.y = -0.45;
    this.group.add(this.runnerUpPilot.group);

    // Winning Vehicle Showcase Anchor
    this.vehicleAnchor.position.set(-1.35, 0.02, 0.25);
    this.vehicleAnchor.rotation.y = 0.42;
    this.group.add(this.vehicleAnchor);
  }

  _buildConfetti() {
    const count = 140;
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    this.confettiSpeeds = [];

    const palette = [
      new THREE.Color(0xffd700),
      new THREE.Color(0x00f0ff),
      new THREE.Color(0xffffff),
      new THREE.Color(0xff4477)
    ];

    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 11;
      pos[i * 3 + 1] = Math.random() * 6.5;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 9;
      const c = palette[i % palette.length];
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;
      this.confettiSpeeds.push(0.8 + Math.random() * 1.6);
    }

    this.confettiGeo = new THREE.BufferGeometry();
    this.confettiGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.confettiGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));

    const mat = new THREE.PointsMaterial({
      size: 0.16,
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.confettiPoints = new THREE.Points(this.confettiGeo, mat);
    this.group.add(this.confettiPoints);
  }

  _buildLights() {
    this.spot1 = new THREE.SpotLight(0xfff6dd, 85, 28, Math.PI * 0.42, 0.45, 1.3);
    this.spot1.position.set(4, 9.5, 7);
    this.spot1.target.position.set(0, 0.8, 0);
    this.group.add(this.spot1, this.spot1.target);

    this.spot2 = new THREE.SpotLight(0x55e2ff, 55, 26, Math.PI * 0.42, 0.5, 1.3);
    this.spot2.position.set(-6, 8, -5);
    this.spot2.target.position.set(-1, 0.8, 0);
    this.group.add(this.spot2, this.spot2.target);
  }

  presentWinners({ winnerRig, winnerPilot, winnerTeam, secondPilot, secondTeam }) {
    this.group.visible = true;

    const accentHex = winnerTeam.id === 'mercedes' ? '#00d2be' : winnerTeam.primary;
    this.archNeonMat.color.set(accentHex);

    this.winnerPilot.applyConfiguration(winnerPilot, winnerTeam, true);
    this.runnerUpPilot.applyConfiguration(secondPilot, secondTeam, false);

    winnerRig.setHangarContext(true);
    winnerRig.setMode('f1', true);
    winnerRig.group.position.set(0, 0, 0);
    winnerRig.group.rotation.set(0, 0, 0);
    winnerRig.visualPivot.rotation.set(0, 0, 0);
    this.vehicleAnchor.add(winnerRig.group);

    this.celebrateCooldown = 0.2;
  }

  hide() {
    this.group.visible = false;
  }

  update(dt, activeWinnerRig) {
    if (!this.group.visible) return;
    this.animTime += dt;

    // Trigger continuous celebratory podium waves on the #1 Winner Pilot!
    this.celebrateCooldown -= dt;
    if (this.celebrateCooldown <= 0) {
      this.winnerPilot.triggerSelectAnimation();
      this.celebrateCooldown = 2.1;
    }

    this.winnerPilot.update(dt);
    this.runnerUpPilot.update(dt);

    if (activeWinnerRig) {
      activeWinnerRig.update(dt, {
        speedMetersPerSec: 4,
        steerInput: Math.sin(this.animTime * 1.2) * 0.22,
        boostActive: false,
        thrustRatio: 0.45
      });
    }

    // Animate celebratory falling/swirling golden confetti
    const posAttr = this.confettiGeo.attributes.position;
    for (let i = 0; i < this.confettiSpeeds.length; i++) {
      let y = posAttr.getY(i) - this.confettiSpeeds[i] * dt;
      let x = posAttr.getX(i) + Math.sin(this.animTime * 2.5 + i) * 0.4 * dt;
      if (y < 0.1) {
        y = 6.2;
        x = (Math.random() - 0.5) * 10;
      }
      posAttr.setXY(i, x, y);
    }
    posAttr.needsUpdate = true;
  }
}
