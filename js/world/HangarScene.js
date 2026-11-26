import * as THREE from 'three';
import { getCarbonTexture } from '../config/ProceduralTextures.js';

/**
 * High-Tech 3D Interactive Hangar / F1 Paddock Showcase
 * Positioned inside an elevated aerospace sky-dock bay at (0, 420, 0).
 * Features an illuminated rotating turntable, concentric team-colored LED rings,
 * brushed dark metallic architecture, overhead light trusses, and dedicated
 * rim spotlights for dramatic PBR reflections.
 */
export class HangarScene {
  constructor(pilotCharacter) {
    this.group = new THREE.Group();
    this.origin = new THREE.Vector3(0, 420, 0);
    this.group.position.copy(this.origin);

    this.pilotCharacter = pilotCharacter;
    this.turntable = new THREE.Group();
    this.vehicleAnchor = new THREE.Group();
    this.animTime = 0;

    this._buildEnclosure();
    this._buildTurntable();
    this._buildLighting();
  }

  _buildEnclosure() {
    const carbonTex = getCarbonTexture();

    // Dark enclosed geodesic/cylindrical hangar bay so Hangar PBR contrast is crisp
    const wallMat = new THREE.MeshStandardMaterial({
      color: 0x090c14,
      roughness: 0.72,
      metalness: 0.35,
      side: THREE.BackSide
    });
    const dome = new THREE.Mesh(new THREE.CylinderGeometry(28, 28, 18, 36), wallMat);
    dome.position.y = 8;
    this.group.add(dome);

    // Reflective dark paddock floor
    const floorMat = new THREE.MeshPhysicalMaterial({
      color: 0x0d111a,
      map: carbonTex,
      metalness: 0.65,
      roughness: 0.22,
      clearcoat: 0.85,
      clearcoatRoughness: 0.14
    });
    const floor = new THREE.Mesh(new THREE.CircleGeometry(27.5, 48), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.group.add(floor);

    // Architectural Structural Arches & LED Light Ribs around the Hangar
    this.accentNeonMat = new THREE.MeshBasicMaterial({ color: 0xdc0000 });
    this.whiteLedMat = new THREE.MeshBasicMaterial({ color: 0xeef6ff });
    const pillarMat = new THREE.MeshStandardMaterial({
      color: 0x161b26,
      metalness: 0.75,
      roughness: 0.28
    });

    const numPillars = 8;
    for (let i = 0; i < numPillars; i++) {
      const angle = (i / numPillars) * Math.PI * 2;
      const r = 15.5;
      const px = Math.cos(angle) * r;
      const pz = Math.sin(angle) * r;

      const colGroup = new THREE.Group();
      colGroup.position.set(px, 0, pz);
      colGroup.rotation.y = -angle;

      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.65, 9.5, 0.9), pillarMat);
      pillar.position.y = 4.75;
      colGroup.add(pillar);

      const ledStrip = new THREE.Mesh(new THREE.BoxGeometry(0.12, 8.2, 0.12), this.accentNeonMat);
      ledStrip.position.set(-0.34, 4.6, 0);
      colGroup.add(ledStrip);

      // Slanted roof truss beam
      const beam = new THREE.Mesh(new THREE.BoxGeometry(7.5, 0.35, 0.55), pillarMat);
      beam.position.set(-3.4, 9.2, 0);
      beam.rotation.z = -0.14;
      colGroup.add(beam);

      const ceilingStrip = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.08, 0.18), this.whiteLedMat);
      ceilingStrip.position.set(-3.4, 8.98, 0);
      ceilingStrip.rotation.z = -0.14;
      colGroup.add(ceilingStrip);

      this.group.add(colGroup);
    }

    // Overhead Circular Halo Light Rig directly above turntable
    const overheadRig = new THREE.Mesh(
      new THREE.TorusGeometry(5.6, 0.14, 12, 64),
      this.whiteLedMat
    );
    overheadRig.rotation.x = Math.PI / 2;
    overheadRig.position.y = 6.6;
    this.group.add(overheadRig);

    const overheadTeamRing = new THREE.Mesh(
      new THREE.TorusGeometry(6.15, 0.06, 10, 64),
      this.accentNeonMat
    );
    overheadTeamRing.rotation.x = Math.PI / 2;
    overheadTeamRing.position.y = 6.55;
    this.group.add(overheadTeamRing);
  }

  _buildTurntable() {
    this.group.add(this.turntable);

    // Outer static bevel ramp
    const bevelMat = new THREE.MeshStandardMaterial({
      color: 0x181d28,
      metalness: 0.8,
      roughness: 0.25
    });
    const outerBase = new THREE.Mesh(new THREE.CylinderGeometry(5.3, 5.75, 0.18, 64), bevelMat);
    outerBase.position.y = 0.09;
    outerBase.receiveShadow = true;
    this.group.add(outerBase);

    // Rotating Platform Deck
    const deckMat = new THREE.MeshPhysicalMaterial({
      color: 0x131822,
      metalness: 0.72,
      roughness: 0.18,
      clearcoat: 0.9,
      clearcoatRoughness: 0.1
    });
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(5.15, 5.15, 0.24, 64), deckMat);
    deck.position.y = 0.12;
    deck.receiveShadow = true;
    this.turntable.add(deck);

    // Concentric Illuminated LED Rings on Turntable
    this.ringOuter = new THREE.Mesh(
      new THREE.RingGeometry(4.92, 5.1, 64),
      this.accentNeonMat
    );
    this.ringOuter.rotation.x = -Math.PI / 2;
    this.ringOuter.position.y = 0.245;
    this.turntable.add(this.ringOuter);

    this.ringMid = new THREE.Mesh(
      new THREE.RingGeometry(3.45, 3.53, 64),
      new THREE.MeshBasicMaterial({ color: 0x00e5ff, transparent: true, opacity: 0.7 })
    );
    this.ringMid.rotation.x = -Math.PI / 2;
    this.ringMid.position.y = 0.244;
    this.turntable.add(this.ringMid);

    // Vehicle mount point on turntable surface (y = 0.24)
    this.vehicleAnchor.position.set(-0.35, 0.24, 0);
    this.turntable.add(this.vehicleAnchor);

    // Standing 3D Pilot right next to the vehicle on the turntable!
    this.pilotCharacter.group.position.set(2.35, 0.24, 0.85);
    this.pilotCharacter.group.rotation.y = -0.38;
    this.turntable.add(this.pilotCharacter.group);
  }

  _buildLighting() {
    // Key studio light for crisp automotive clearcoat highlights
    this.keyLight = new THREE.SpotLight(0xffffff, 95, 32, Math.PI * 0.36, 0.45, 1.3);
    this.keyLight.position.set(6, 10.5, 7.5);
    this.keyLight.target.position.set(0, 0.6, 0);
    this.group.add(this.keyLight, this.keyLight.target);

    // Cool cyan rim light
    this.rimLight = new THREE.SpotLight(0x55d8ff, 65, 30, Math.PI * 0.4, 0.5, 1.3);
    this.rimLight.position.set(-7.5, 8.5, -6.5);
    this.rimLight.target.position.set(0, 0.8, 0);
    this.group.add(this.rimLight, this.rimLight.target);

    // Team-tinted accent under-glow point light
    this.teamGlowLight = new THREE.PointLight(0xdc0000, 18, 16, 1.5);
    this.teamGlowLight.position.set(0, 3.4, -3.5);
    this.group.add(this.teamGlowLight);
  }

  attachVehicle(vehicleRig) {
    vehicleRig.setHangarContext(true);
    vehicleRig.group.position.set(0, 0, 0);
    vehicleRig.group.rotation.set(0, 0.22, 0);
    vehicleRig.visualPivot.rotation.set(0, 0, 0);
    this.vehicleAnchor.add(vehicleRig.group);
  }

  applyTeamTheme(teamData) {
    const glowHex = teamData.id === 'mercedes' ? '#00d2be' : teamData.primary;
    this.accentNeonMat.color.set(glowHex);
    this.teamGlowLight.color.set(glowHex);

    // Adjust pilot stance offset slightly when viewing widebody commercial jet vs F1 car
    this.ringMid.material.color.set(teamData.accent1 === '#14161b' ? '#3ec6ff' : teamData.accent1);
  }

  setPilotOffsetForVehicle(mode) {
    if (mode === 'jet') {
      this.pilotCharacter.group.position.set(3.25, 0.24, 1.75);
    } else {
      this.pilotCharacter.group.position.set(2.15, 0.24, 0.85);
    }
  }

  update(dt) {
    this.animTime += dt;
    // Smooth paddock turntable rotation
    this.turntable.rotation.y += dt * 0.28;
    this.pilotCharacter.update(dt);
  }
}
