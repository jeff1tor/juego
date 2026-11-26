import * as THREE from 'three';
import { getPilotDecalTexture, getHangarNameplateTexture } from '../config/ProceduralTextures.js';

/**
 * Creates a stylized, articulated 3D F1 Pilot character with team racing suit,
 * HANS collar, personalized helmet with visor banner, floating hologram nameplate,
 * and selection wave/salute animations.
 */
export class PilotCharacter {
  constructor(pilotData, teamData) {
    this.pilot = pilotData;
    this.team = teamData;

    this.group = new THREE.Group();
    this.saluteTimer = 0;
    this.saluteDuration = 1.65;
    this.idleTime = 0;

    this._initMaterials();
    this._buildCharacter();
    this.applyConfiguration(pilotData, teamData, false);
  }

  _initMaterials() {
    this.suitPrimaryMat = new THREE.MeshStandardMaterial({
      color: 0xdc0000,
      roughness: 0.45,
      metalness: 0.12
    });
    this.suitSecondaryMat = new THREE.MeshStandardMaterial({
      color: 0x15171c,
      roughness: 0.5,
      metalness: 0.15
    });
    this.accentMat = new THREE.MeshStandardMaterial({
      color: 0xfff200,
      roughness: 0.3,
      metalness: 0.25,
      emissive: 0x111100,
      emissiveIntensity: 0.25
    });
    this.helmetShellMat = new THREE.MeshPhysicalMaterial({
      color: 0xdc0000,
      roughness: 0.12,
      metalness: 0.35,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05
    });
    this.visorMat = new THREE.MeshPhysicalMaterial({
      color: 0x00e5ff,
      emissive: 0x004055,
      emissiveIntensity: 0.45,
      roughness: 0.05,
      metalness: 0.9,
      clearcoat: 1.0
    });
    this.decalMat = new THREE.MeshStandardMaterial({
      roughness: 0.25,
      metalness: 0.1
    });
    this.darkGearMat = new THREE.MeshStandardMaterial({
      color: 0x111318,
      roughness: 0.4,
      metalness: 0.4
    });
    this.hairMat = new THREE.MeshStandardMaterial({
      color: 0x261710,
      roughness: 0.65,
      metalness: 0.08
    });
    this.nameplateMat = new THREE.SpriteMaterial({
      transparent: true,
      depthWrite: false
    });
  }

  _buildCharacter() {
    this.bodyRoot = new THREE.Group();
    this.group.add(this.bodyRoot);

    // Boots & Legs
    const legGeo = new THREE.CapsuleGeometry(0.082, 0.56, 8, 14);
    const bootGeo = new THREE.BoxGeometry(0.14, 0.11, 0.25);

    this.leftLeg = new THREE.Group();
    this.leftLeg.position.set(-0.13, 0.44, 0);
    const lLegMesh = new THREE.Mesh(legGeo, this.suitPrimaryMat);
    lLegMesh.castShadow = true;
    this.leftLeg.add(lLegMesh);

    const lStripe = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.55, 0.09), this.accentMat);
    lStripe.position.set(-0.075, 0, 0);
    this.leftLeg.add(lStripe);

    const lBoot = new THREE.Mesh(bootGeo, this.darkGearMat);
    lBoot.position.set(0, -0.38, 0.04);
    lBoot.castShadow = true;
    this.leftLeg.add(lBoot);
    this.leftLeg.rotation.z = 0.04;
    this.bodyRoot.add(this.leftLeg);

    this.rightLeg = new THREE.Group();
    this.rightLeg.position.set(0.13, 0.44, 0);
    const rLegMesh = new THREE.Mesh(legGeo, this.suitPrimaryMat);
    rLegMesh.castShadow = true;
    this.rightLeg.add(rLegMesh);

    const rStripe = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.55, 0.09), this.accentMat);
    rStripe.position.set(0.075, 0, 0);
    this.rightLeg.add(rStripe);

    const rBoot = new THREE.Mesh(bootGeo, this.darkGearMat);
    rBoot.position.set(0, -0.38, 0.04);
    rBoot.castShadow = true;
    this.rightLeg.add(rBoot);
    this.rightLeg.rotation.z = -0.04;
    this.bodyRoot.add(this.rightLeg);

    // Pelvis & Racing Belt
    const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.17, 0.18, 16), this.suitSecondaryMat);
    pelvis.position.set(0, 0.82, 0);
    pelvis.castShadow = true;
    this.bodyRoot.add(pelvis);

    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.198, 0.198, 0.055, 18), this.accentMat);
    belt.position.set(0, 0.89, 0);
    this.bodyRoot.add(belt);

    // Torso Group (for subtle breathing & turn)
    this.torsoGroup = new THREE.Group();
    this.torsoGroup.position.set(0, 0.92, 0);
    this.bodyRoot.add(this.torsoGroup);

    const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.185, 0.48, 18), this.suitPrimaryMat);
    chest.position.set(0, 0.24, 0);
    chest.scale.set(1.08, 1, 0.76);
    chest.castShadow = true;
    this.torsoGroup.add(chest);

    // Racing suit chest name/team badge panel
    const chestBadge = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.09), this.decalMat);
    chestBadge.position.set(0, 0.31, 0.168);
    this.torsoGroup.add(chestBadge);

    // Epaulets (shoulder pads) & HANS safety collar
    const epGeo = new THREE.BoxGeometry(0.16, 0.04, 0.16);
    const lEp = new THREE.Mesh(epGeo, this.accentMat);
    lEp.position.set(-0.22, 0.47, 0);
    lEp.rotation.z = 0.15;
    this.torsoGroup.add(lEp);

    const rEp = new THREE.Mesh(epGeo, this.accentMat);
    rEp.position.set(0.22, 0.47, 0);
    rEp.rotation.z = -0.15;
    this.torsoGroup.add(rEp);

    const hansCollar = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.032, 10, 20, Math.PI * 1.35), this.darkGearMat);
    hansCollar.rotation.x = Math.PI / 2;
    hansCollar.rotation.z = Math.PI * 0.82;
    hansCollar.position.set(0, 0.49, -0.01);
    this.torsoGroup.add(hansCollar);

    // Articulated Left Arm (resting on hip or relaxed)
    this.leftShoulder = new THREE.Group();
    this.leftShoulder.position.set(-0.27, 0.44, 0);
    this.torsoGroup.add(this.leftShoulder);

    const armUpperGeo = new THREE.CapsuleGeometry(0.062, 0.22, 8, 12);
    const armLowerGeo = new THREE.CapsuleGeometry(0.055, 0.21, 8, 12);
    const gloveGeo = new THREE.SphereGeometry(0.068, 12, 12);

    const lUpper = new THREE.Mesh(armUpperGeo, this.suitPrimaryMat);
    lUpper.position.set(0, -0.13, 0);
    lUpper.castShadow = true;
    this.leftShoulder.add(lUpper);

    this.leftElbow = new THREE.Group();
    this.leftElbow.position.set(0, -0.27, 0);
    this.leftShoulder.add(this.leftElbow);

    const lLower = new THREE.Mesh(armLowerGeo, this.suitSecondaryMat);
    lLower.position.set(0, -0.12, 0);
    this.leftElbow.add(lLower);

    const lGlove = new THREE.Mesh(gloveGeo, this.accentMat);
    lGlove.position.set(0, -0.25, 0);
    this.leftElbow.add(lGlove);

    // Articulated Right Arm (performs salute / wave on selection!)
    this.rightShoulder = new THREE.Group();
    this.rightShoulder.position.set(0.27, 0.44, 0);
    this.torsoGroup.add(this.rightShoulder);

    const rUpper = new THREE.Mesh(armUpperGeo, this.suitPrimaryMat);
    rUpper.position.set(0, -0.13, 0);
    rUpper.castShadow = true;
    this.rightShoulder.add(rUpper);

    this.rightElbow = new THREE.Group();
    this.rightElbow.position.set(0, -0.27, 0);
    this.rightShoulder.add(this.rightElbow);

    const rLower = new THREE.Mesh(armLowerGeo, this.suitSecondaryMat);
    rLower.position.set(0, -0.12, 0);
    this.rightElbow.add(rLower);

    const rGlove = new THREE.Mesh(gloveGeo, this.accentMat);
    rGlove.position.set(0, -0.25, 0);
    this.rightElbow.add(rGlove);

    // Head / Custom F1 Aerodynamic Helmet
    this.headGroup = buildHelmetMesh({
      shellMat: this.helmetShellMat,
      visorMat: this.visorMat,
      accentMat: this.accentMat,
      decalMat: this.decalMat,
      darkGearMat: this.darkGearMat
    });
    this.headGroup.position.set(0, 0.67, 0.01);
    this.torsoGroup.add(this.headGroup);

    // Optional Ponytail detail (visible for Saray Molina)
    this.ponytailGroup = new THREE.Group();
    this.ponytailGroup.position.set(0, -0.09, -0.18);
    const tail1 = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.14, 8, 10), this.hairMat);
    tail1.rotation.x = 0.55;
    tail1.position.set(0, -0.05, -0.04);
    const tailTie = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.012, 8, 14), this.accentMat);
    tailTie.rotation.x = Math.PI / 2;
    this.ponytailGroup.add(tailTie, tail1);
    this.headGroup.add(this.ponytailGroup);

    // Floating 3D Hologram Nameplate above helmet in Hangar
    this.nameplateSprite = new THREE.Sprite(this.nameplateMat);
    this.nameplateSprite.position.set(0, 2.04, 0);
    this.nameplateSprite.scale.set(1.38, 0.345, 1);
    this.group.add(this.nameplateSprite);
  }

  applyConfiguration(pilotData, teamData, triggerAnim = true) {
    this.pilot = pilotData;
    this.team = teamData;

    this.suitPrimaryMat.color.set(teamData.primary);
    this.suitSecondaryMat.color.set(teamData.secondary);

    const brightAccent = teamData.accent1 === '#14161b' ? teamData.accent2 : teamData.accent1;
    this.accentMat.color.set(brightAccent);

    this.helmetShellMat.color.set(teamData.primary);
    this.helmetShellMat.metalness = teamData.paintPBR.metalness;
    this.helmetShellMat.roughness = Math.min(0.28, teamData.paintPBR.roughness);
    this.helmetShellMat.clearcoat = teamData.paintPBR.clearcoat;

    this.visorMat.color.set(pilotData.visorColor);
    this.visorMat.emissive.set(pilotData.visorEmissive);

    const decalTex = getPilotDecalTexture(pilotData, teamData);
    this.decalMat.map = decalTex;
    this.decalMat.needsUpdate = true;

    const plateTex = getHangarNameplateTexture(pilotData, teamData);
    this.nameplateMat.map = plateTex;
    this.nameplateMat.needsUpdate = true;

    this.ponytailGroup.visible = Boolean(pilotData.hasPonytail);
    const s = pilotData.heightScale || 1.0;
    this.bodyRoot.scale.set(s, s, s);

    if (triggerAnim) {
      this.triggerSelectAnimation();
    }
  }

  triggerSelectAnimation() {
    this.saluteTimer = this.saluteDuration;
  }

  update(dt) {
    this.idleTime += dt;

    // Subtle breathing & confident racing stance
    const breath = Math.sin(this.idleTime * 2.4) * 0.012;
    this.torsoGroup.position.y = 0.92 + breath;
    this.torsoGroup.rotation.y = Math.sin(this.idleTime * 1.1) * 0.06;
    this.nameplateSprite.position.y = 2.04 + Math.sin(this.idleTime * 2.8) * 0.025;

    // Left arm confident hip/side pose
    if (this.pilot.id === 'saray') {
      this.leftShoulder.rotation.set(0.08, 0, 0.42);
      this.leftElbow.rotation.set(-0.35, 0, -0.82);
    } else {
      this.leftShoulder.rotation.set(0.06, 0, 0.16);
      this.leftElbow.rotation.set(-0.28, 0, -0.1);
    }

    if (this.saluteTimer > 0) {
      this.saluteTimer = Math.max(0, this.saluteTimer - dt);
      const p = 1 - this.saluteTimer / this.saluteDuration;
      // Smooth ease-in-out envelope
      const env = Math.sin(Math.min(1, p < 0.2 ? p / 0.2 : p > 0.8 ? (1 - p) / 0.2 : 1) * (Math.PI / 2));

      if (this.pilot.saluteStyle === 'wave') {
        // Enthusiastic racing wave
        const waveOsc = Math.sin(p * Math.PI * 6) * 0.28 * env;
        this.rightShoulder.rotation.set(-0.45 * env, 0, (-2.25 + waveOsc * 0.4) * env - 0.14 * (1 - env));
        this.rightElbow.rotation.set(-0.35 * env, 0, (-0.55 + waveOsc) * env);
        this.headGroup.rotation.z = -0.09 * env;
        this.headGroup.rotation.x = -0.06 * env;
      } else {
        // Crisp F1 two-finger visor salute + fist pump
        const nod = Math.sin(p * Math.PI * 2) * 0.08 * env;
        this.rightShoulder.rotation.set(-1.15 * env, 0.2 * env, -0.55 * env - 0.14 * (1 - env));
        this.rightElbow.rotation.set(-1.45 * env, 0, 0.48 * env);
        this.headGroup.rotation.x = nod;
        this.headGroup.rotation.y = 0.08 * env;
      }
    } else {
      // Relaxed idle arm & subtle helmet look-around
      this.rightShoulder.rotation.set(0.06, 0, -0.15 - Math.sin(this.idleTime * 1.7) * 0.03);
      this.rightElbow.rotation.set(-0.26, 0, 0.08);
      this.headGroup.rotation.set(
        Math.sin(this.idleTime * 1.4) * 0.03,
        Math.sin(this.idleTime * 0.85) * 0.12,
        0
      );
    }
  }
}

/**
 * Shared high-detail procedural F1 Helmet builder (used for both Hangar Pilot and F1 Cockpit Driver)
 */
export function buildHelmetMesh({ shellMat, visorMat, accentMat, decalMat, darkGearMat }) {
  const helmet = new THREE.Group();

  // Main aerodynamic helmet dome
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.175, 24, 20), shellMat);
  dome.scale.set(0.95, 1.02, 1.12);
  dome.castShadow = true;
  helmet.add(dome);

  // Chin bar / jaw aero guard
  const chin = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.125, 0.13, 20), shellMat);
  chin.scale.set(0.92, 1, 1.18);
  chin.position.set(0, -0.085, 0.025);
  helmet.add(chin);

  // Rear aero spoiler duckbill
  const rearSpoiler = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.05, 0.12), accentMat);
  rearSpoiler.position.set(0, 0.05, -0.16);
  rearSpoiler.rotation.x = -0.28;
  helmet.add(rearSpoiler);

  // Top crown racing stripe
  const topStripe = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.025, 0.31), accentMat);
  topStripe.position.set(0, 0.172, -0.01);
  helmet.add(topStripe);

  // Curved Iridium Reflective Visor
  const visorGeo = new THREE.CylinderGeometry(0.168, 0.165, 0.095, 24, 1, true, -Math.PI * 0.36, Math.PI * 0.72);
  const visor = new THREE.Mesh(visorGeo, visorMat);
  visor.scale.set(0.96, 1, 1.13);
  visor.position.set(0, 0.005, 0.022);
  helmet.add(visor);

  // Visor top name strip decal (displays JEFERSON DANIEL / SARAY MOLINA + Team)
  const visorStripGeo = new THREE.CylinderGeometry(0.17, 0.169, 0.032, 24, 1, true, -Math.PI * 0.35, Math.PI * 0.7);
  const visorStrip = new THREE.Mesh(visorStripGeo, decalMat);
  visorStrip.scale.set(0.965, 1, 1.135);
  visorStrip.position.set(0, 0.058, 0.023);
  helmet.add(visorStrip);

  // Lower helmet rubber seal
  const neckRing = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.018, 10, 20), darkGearMat);
  neckRing.rotation.x = Math.PI / 2;
  neckRing.position.set(0, -0.145, 0.01);
  helmet.add(neckRing);

  return helmet;
}
