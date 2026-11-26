import * as THREE from 'three';
import {
  getAirlinerFuselageTextures,
  getTailFinTexture,
  getCarbonTexture
} from '../config/ProceduralTextures.js';

/**
 * Procedural Widebody Commercial Airliner (Boeing 787 Dreamliner / Airbus A350 XWB style)
 * +Z forward, centered around Y = 0.95.
 * Features: Long cylindrical fuselage with illuminated cabin windows, dark curved cockpit
 * windshield, swept wings with blended winglets, 2 large under-wing turbofan engines with
 * spinning fan blades & glowing propulsion cores, and a tall F1-liveried vertical tail fin.
 */
export class CommercialAirlinerModel {
  constructor(pilotData, teamData) {
    this.group = new THREE.Group();
    this.fanRotors = [];
    this.thrustPlumes = [];
    this.turbineGlowMats = [];
    this.heatShimmerRings = [];
    this.wingtipAnchors = [];
    this.nightMode = false;
    this.animTime = 0;

    this._initMaterials();
    this._buildFuselage();
    this._buildSweptWingsAndWinglets();
    this._buildTurbofanEngines();
    this._buildEmpennageTail();
    this._buildStrobeLights();

    this.applyConfiguration(pilotData, teamData);
  }

  _initMaterials() {
    const carbonTex = getCarbonTexture();

    this.fuselageMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      emissive: 0xffffff,
      emissiveIntensity: 0.92,
      metalness: 0.32,
      roughness: 0.16,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06
    });

    this.primaryPaintMat = new THREE.MeshPhysicalMaterial({
      color: 0xdc0000,
      metalness: 0.36,
      roughness: 0.15,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06
    });

    this.noseConeMat = new THREE.MeshPhysicalMaterial({
      color: 0xdc0000,
      metalness: 0.35,
      roughness: 0.16,
      clearcoat: 1.0
    });

    this.wingCompositeMat = new THREE.MeshPhysicalMaterial({
      color: 0xe6ebf2,
      metalness: 0.42,
      roughness: 0.18,
      clearcoat: 0.9,
      side: THREE.DoubleSide
    });

    this.engineCowlingMat = new THREE.MeshPhysicalMaterial({
      color: 0xdc0000,
      metalness: 0.4,
      roughness: 0.16,
      clearcoat: 1.0
    });

    this.tailFinMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      metalness: 0.35,
      roughness: 0.15,
      clearcoat: 1.0,
      side: THREE.DoubleSide
    });

    this.accentMat = new THREE.MeshStandardMaterial({
      color: 0xfff200,
      metalness: 0.35,
      roughness: 0.2,
      emissive: 0x111100,
      emissiveIntensity: 0.2,
      side: THREE.DoubleSide
    });

    this.chromeMat = new THREE.MeshStandardMaterial({
      color: 0xdce4ee,
      metalness: 0.94,
      roughness: 0.1
    });

    this.darkCompositeMat = new THREE.MeshStandardMaterial({
      color: 0x161920,
      map: carbonTex,
      metalness: 0.5,
      roughness: 0.32
    });

    this.cockpitGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0x060b14,
      emissive: 0x051828,
      emissiveIntensity: 0.35,
      metalness: 0.92,
      roughness: 0.04,
      clearcoat: 1.0
    });

    this.beaconMat = new THREE.MeshBasicMaterial({ color: 0xff1e1e });
  }

  _buildFuselage() {
    this.hullRoot = new THREE.Group();
    this.hullRoot.position.y = 0.95;
    this.group.add(this.hullRoot);

    const R = 0.58;
    const cabinLen = 5.2;

    // 1. Long Cylindrical Passenger Cabin with Illuminated Windows
    const cabinGeo = new THREE.CylinderGeometry(R, R, cabinLen, 36, 1, true);
    cabinGeo.rotateX(-Math.PI / 2);
    const cabinMesh = new THREE.Mesh(cabinGeo, this.fuselageMat);
    cabinMesh.castShadow = true;
    cabinMesh.receiveShadow = true;
    this.hullRoot.add(cabinMesh);

    // 2. Aerodynamic Boeing 787 / A350 Contoured Nosecone (z: +2.6 -> +4.55)
    const nosePoints = [];
    const noseLen = 1.95;
    const steps = 18;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps; // 0 at cabin join, 1 at nose tip
      const r = R * Math.pow(1 - Math.pow(t, 1.55), 0.62);
      nosePoints.push(new THREE.Vector2(Math.max(0.001, r), t * noseLen));
    }
    const noseGeo = new THREE.LatheGeometry(nosePoints, 36);
    noseGeo.rotateX(Math.PI / 2);
    const noseMesh = new THREE.Mesh(noseGeo, this.primaryPaintMat);
    noseMesh.position.z = cabinLen * 0.5;
    noseMesh.castShadow = true;
    this.hullRoot.add(noseMesh);

    // Radome tip cap in team.noseColor
    const radomePoints = [];
    for (let i = 9; i <= steps; i++) {
      const t = i / steps;
      const r = R * Math.pow(1 - Math.pow(t, 1.55), 0.62) + 0.003;
      radomePoints.push(new THREE.Vector2(Math.max(0.001, r), t * noseLen));
    }
    const radomeGeo = new THREE.LatheGeometry(radomePoints, 32);
    radomeGeo.rotateX(Math.PI / 2);
    const radomeMesh = new THREE.Mesh(radomeGeo, this.noseConeMat);
    radomeMesh.position.z = cabinLen * 0.5;
    this.hullRoot.add(radomeMesh);

    // Dark Wrap-Around Cockpit Windshield (Airbus A350 / Boeing 787 mask style!)
    const windshieldGeo = new THREE.CylinderGeometry(0.50, 0.37, 0.62, 28, 1, true, -Math.PI * 0.38, Math.PI * 0.76);
    windshieldGeo.rotateX(-Math.PI / 2 + 0.24);
    const windshield = new THREE.Mesh(windshieldGeo, this.cockpitGlassMat);
    windshield.position.set(0, 0.08, cabinLen * 0.5 + 0.68);
    this.hullRoot.add(windshield);

    // Subtle cockpit window pillar frames
    [-0.16, 0, 0.16].forEach((px) => {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.22, 0.45), this.darkCompositeMat);
      frame.position.set(px, 0.36, cabinLen * 0.5 + 0.72);
      frame.rotation.x = 0.52;
      frame.rotation.z = -px * 0.9;
      this.hullRoot.add(frame);
    });

    // 3. Tapered Rear Tailcone + APU Metallic Exhaust Nozzle (z: -2.6 -> -4.65)
    const tailPoints = [];
    const tailLen = 2.05;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const r = R * (1 - 0.88 * Math.pow(t, 1.35));
      tailPoints.push(new THREE.Vector2(Math.max(0.065, r), t * tailLen));
    }
    const tailGeo = new THREE.LatheGeometry(tailPoints, 36);
    tailGeo.rotateX(-Math.PI / 2);
    // Upswept airliner tailcone angle
    const tailGroup = new THREE.Group();
    tailGroup.position.set(0, 0, -cabinLen * 0.5);
    const tailMesh = new THREE.Mesh(tailGeo, this.primaryPaintMat);
    tailMesh.position.y = 0.04;
    tailMesh.castShadow = true;
    tailGroup.add(tailMesh);

    const apuNozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.072, 0.22, 16), this.chromeMat);
    apuNozzle.rotation.x = Math.PI / 2;
    apuNozzle.position.set(0, 0.05, -tailLen - 0.08);
    tailGroup.add(apuNozzle);
    this.hullRoot.add(tailGroup);

    // 4. Aerodynamic Wing-to-Body Belly Fairing
    const bellyBox = new THREE.Mesh(new THREE.SphereGeometry(0.64, 24, 16), this.darkCompositeMat);
    bellyBox.scale.set(1.12, 0.48, 2.55);
    bellyBox.position.set(0, -0.34, 0.15);
    this.hullRoot.add(bellyBox);
  }

  _buildSweptWingsAndWinglets() {
    this.wingsGroup = new THREE.Group();
    this.wingsGroup.position.set(0, 0.74, 0.35);
    this.group.add(this.wingsGroup);

    this.ailerons = [];

    [-1, 1].forEach((side) => {
      const wingHolder = new THREE.Group();
      // Slight upward dihedral like a modern 787 / A350 under wing flex!
      wingHolder.rotation.z = side * 0.085;

      // Swept Airfoil Planform in XZ plane
      const wingShape = new THREE.Shape();
      wingShape.moveTo(side * 0.42, 0.95);        // Root leading edge (+Z)
      wingShape.lineTo(side * 4.45, -1.55);       // Tip leading edge (swept back)
      wingShape.lineTo(side * 4.52, -2.02);       // Tip trailing edge
      wingShape.lineTo(side * 1.65, -0.82);       // Mid-wing Yehudi break
      wingShape.lineTo(side * 0.42, -0.72);       // Root trailing edge
      wingShape.closePath();

      const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
        depth: 0.068,
        bevelEnabled: true,
        bevelThickness: 0.022,
        bevelSize: 0.03,
        bevelSegments: 2
      });
      wingGeo.rotateX(Math.PI / 2);
      const wingMesh = new THREE.Mesh(wingGeo, this.wingCompositeMat);
      wingMesh.castShadow = true;
      wingMesh.receiveShadow = true;
      wingHolder.add(wingMesh);

      // Chrome Leading-Edge De-Icing Slat Strip
      const slatLen = 4.7;
      const slat = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.048, slatLen, 12), this.chromeMat);
      slat.position.set(side * 2.44, -0.025, -0.3);
      slat.rotation.z = Math.PI / 2;
      slat.rotation.y = side * -0.555;
      wingHolder.add(slat);

      // Team Accent Stripe across upper wing
      const wingStripe = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.015, 0.16), this.accentMat);
      wingStripe.position.set(side * 2.35, 0.022, -0.58);
      wingStripe.rotation.y = side * 0.52;
      wingHolder.add(wingStripe);

      // Flap Track Canoe Fairings under wing (3 per wing, classic widebody detail!)
      [1.35, 2.35, 3.25].forEach((fx, idx) => {
        const canoe = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.62 - idx * 0.1, 10), this.primaryPaintMat);
        canoe.rotation.x = -Math.PI / 2;
        canoe.position.set(side * fx, -0.085, -0.68 - idx * 0.34);
        wingHolder.add(canoe);
      });

      // Animated Outboard Aileron Control Surface
      const aileron = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.032, 0.22), this.primaryPaintMat);
      aileron.position.set(side * 3.65, -0.02, -1.52);
      aileron.rotation.y = side * 0.44;
      wingHolder.add(aileron);
      this.ailerons.push({ mesh: aileron, side });

      // Tall Curved Blended Winglet / Airbus A350 Sharklet at Wingtip!
      const wingletGroup = new THREE.Group();
      wingletGroup.position.set(side * 4.46, -0.02, -1.78);
      wingletGroup.rotation.z = side * -0.24; // Raked slightly outward

      const wlShape = new THREE.Shape();
      wlShape.moveTo(0, 0.24);
      wlShape.lineTo(-0.34, 0.92);
      wlShape.lineTo(-0.62, 0.92);
      wlShape.lineTo(-0.26, -0.22);
      wlShape.closePath();

      const wlGeo = new THREE.ExtrudeGeometry(wlShape, { depth: 0.032, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008 });
      wlGeo.rotateY(Math.PI / 2);
      // Note: rotateY(PI/2) maps shape X -> -Z, shape Y -> +Y!Wait: (x, y, z) -> (z, y, -x), so shape X=-0.34 becomes +Z=+0.34! Let's orient it swept BACK (-Z):
      const wlGeoSwept = new THREE.ExtrudeGeometry(wlShape, { depth: 0.032, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008 });
      wlGeoSwept.rotateY(-Math.PI / 2);
      const wingletMesh = new THREE.Mesh(wlGeoSwept, this.primaryPaintMat);
      wingletMesh.position.x = -0.016;
      wingletMesh.castShadow = true;
      wingletGroup.add(wingletMesh);

      const wlTipStripe = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.06, 0.3), this.accentMat);
      wlTipStripe.position.set(0, 0.88, -0.48);
      wingletGroup.add(wlTipStripe);

      // Exact Wingtip Contrail Emitter Anchor at top trailing tip of Winglet!
      const tipAnchor = new THREE.Object3D();
      tipAnchor.position.set(0, 0.91, -0.62);
      wingletGroup.add(tipAnchor);
      this.wingtipAnchors.push(tipAnchor);

      // Wingtip Aviation Navigation Light (Red on Left / Port X > 0? Wait: +Z is forward, +Y is up!
      // By right-hand rule: Forward = +Z, Up = +Y => Left (Port) = +X, Right (Starboard) = -X!
      // Let's verify: facing +Z, your nose points +Z, head +Y: right hand points -X (Starboard = Green), left hand points +X (Port = Red)!)
      const navColor = side > 0 ? 0xff2222 : 0x00ff55;
      const navLight = new THREE.Mesh(
        new THREE.SphereGeometry(0.055, 10, 10),
        new THREE.MeshBasicMaterial({ color: navColor })
      );
      navLight.position.set(side * 0.04, 0.05, 0.22);
      wingletGroup.add(navLight);

      wingHolder.add(wingletGroup);
      this.wingsGroup.add(wingHolder);
    });
  }

  _buildTurbofanEngines() {
    // Two large high-bypass GE9X / Trent XWB Turbofans slung beneath the wings
    [-1, 1].forEach((side) => {
      const engGroup = new THREE.Group();
      engGroup.position.set(side * 1.72, 0.44, 0.65);

      // Swept Aerodynamic Pylon connecting wing underside to nacelle
      const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.36, 0.92), this.darkCompositeMat);
      pylon.position.set(0, 0.34, -0.15);
      pylon.rotation.x = 0.16;
      engGroup.add(pylon);

      // Sculpted Outer Engine Cowling Nacelle
      const nacelleGeo = new THREE.CylinderGeometry(0.39, 0.35, 1.32, 28, 1, true);
      nacelleGeo.rotateX(Math.PI / 2);
      const nacelle = new THREE.Mesh(nacelleGeo, this.engineCowlingMat);
      nacelle.castShadow = true;
      engGroup.add(nacelle);

      // Nacelle Accent Stripe Ring
      const cowlingStripe = new THREE.Mesh(new THREE.TorusGeometry(0.382, 0.018, 10, 28), this.accentMat);
      cowlingStripe.position.z = 0.22;
      engGroup.add(cowlingStripe);

      // Polished Chrome Lip Intake Ring at front (+Z)
      const intakeLip = new THREE.Mesh(new THREE.TorusGeometry(0.375, 0.038, 14, 32), this.chromeMat);
      intakeLip.position.z = 0.65;
      engGroup.add(intakeLip);

      // Dark Inner Intake Duct Barrel
      const innerDuct = new THREE.Mesh(
        new THREE.CylinderGeometry(0.35, 0.33, 1.26, 24),
        new THREE.MeshStandardMaterial({ color: 0x0b0e14, roughness: 0.6, metalness: 0.4 })
      );
      innerDuct.rotation.x = Math.PI / 2;
      engGroup.add(innerDuct);

      // Spinning Multi-Blade Turbofan Rotor + Conical Spinner
      const rotorGroup = new THREE.Group();
      rotorGroup.position.z = 0.46;

      const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.26, 16), this.chromeMat);
      spinner.rotation.x = Math.PI / 2;
      spinner.position.z = 0.08;
      rotorGroup.add(spinner);

      const numBlades = 16;
      const bladeGeo = new THREE.BoxGeometry(0.045, 0.31, 0.012);
      for (let b = 0; b < numBlades; b++) {
        const bladePivot = new THREE.Group();
        bladePivot.rotation.z = (b / numBlades) * Math.PI * 2;
        const blade = new THREE.Mesh(bladeGeo, this.chromeMat);
        blade.position.y = 0.175;
        blade.rotation.y = 0.48; // Pitched fan blade twist
        bladePivot.add(blade);
        rotorGroup.add(bladePivot);
      }
      engGroup.add(rotorGroup);
      this.fanRotors.push(rotorGroup);

      // Rear Core Nozzle + Glowing Internal Propulsion Core!
      const coreCone = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.55, 20), this.darkCompositeMat);
      coreCone.rotation.x = -Math.PI / 2;
      coreCone.position.z = -0.72;
      engGroup.add(coreCone);

      const glowMat = new THREE.MeshBasicMaterial({
        color: 0x00d9ff,
        transparent: true,
        opacity: 0.85
      });
      this.turbineGlowMats.push(glowMat);

      const coreGlowRing = new THREE.Mesh(new THREE.RingGeometry(0.12, 0.33, 24), glowMat);
      coreGlowRing.rotation.y = Math.PI;
      coreGlowRing.position.z = -0.64;
      engGroup.add(coreGlowRing);

      // Dynamic Blue/Cyan Propulsion Jet Plume (extends dramatically on Spacebar Max Thrust!)
      const plumeMat = new THREE.MeshBasicMaterial({
        color: 0x2ae8ff,
        transparent: true,
        opacity: 0.45,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const plume = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.65, 20), plumeMat);
      plume.rotation.x = -Math.PI / 2;
      plume.position.z = -1.42;
      engGroup.add(plume);
      this.thrustPlumes.push({ mesh: plume, mat: plumeMat });

      // Turbine Exhaust Heat-Distortion & Shock-Diamond Shimmer Rings
      const shimmerMat = new THREE.MeshBasicMaterial({
        color: 0x8ef7ff,
        transparent: true,
        opacity: 0.35,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide
      });
      const shockRing1 = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.39, 24), shimmerMat);
      shockRing1.position.z = -0.92;
      const shockRing2 = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.31, 24), shimmerMat);
      shockRing2.position.z = -1.35;
      engGroup.add(shockRing1, shockRing2);
      this.heatShimmerRings.push({ r1: shockRing1, r2: shockRing2, mat: shimmerMat });

      this.group.add(engGroup);
    });
  }

  _buildEmpennageTail() {
    const tailRoot = new THREE.Group();
    tailRoot.position.set(0, 1.02, -3.55);
    this.group.add(tailRoot);

    // Tall Swept Vertical Stabilizer (Tail Fin) painted with F1 Team Livery!
    // Build custom UV-normalized Shape so getTailFinTexture maps 0..1 cleanly!
    const finShape = new THREE.Shape();
    finShape.moveTo(0, 0);          // Front root (+Z after rotation)
    finShape.lineTo(-1.35, 2.28);   // Swept top leading tip
    finShape.lineTo(-2.12, 2.22);   // Top trailing tip
    finShape.lineTo(-1.28, 0);      // Rear root
    finShape.closePath();

    const finGeo = new THREE.ExtrudeGeometry(finShape, {
      depth: 0.08,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.02,
      bevelSegments: 2
    });

    // Normalize UVs into [0..1] across the fin bounding box so the F1 livery emblem looks razor-sharp!
    finGeo.computeBoundingBox();
    const bb = finGeo.boundingBox;
    const uvAttr = finGeo.attributes.uv;
    const posAttr = finGeo.attributes.position;
    for (let i = 0; i < uvAttr.count; i++) {
      const px = posAttr.getX(i);
      const py = posAttr.getY(i);
      const u = 1 - (px - bb.min.x) / (bb.max.x - bb.min.x);
      const v = (py - bb.min.y) / (bb.max.y - bb.min.y);
      uvAttr.setXY(i, u, v);
    }
    uvAttr.needsUpdate = true;

    finGeo.rotateY(-Math.PI / 2);
    const verticalFin = new THREE.Mesh(finGeo, this.tailFinMat);
    verticalFin.position.set(0.04, 0.25, 0.45);
    verticalFin.castShadow = true;
    tailRoot.add(verticalFin);

    // Swept Horizontal Stabilizers + Elevators
    this.elevators = [];
    [-1, 1].forEach((side) => {
      const hStabShape = new THREE.Shape();
      hStabShape.moveTo(side * 0.14, 0.35);
      hStabShape.lineTo(side * 1.65, -0.58);
      hStabShape.lineTo(side * 1.72, -0.88);
      hStabShape.lineTo(side * 0.14, -0.45);
      hStabShape.closePath();

      const hStabGeo = new THREE.ExtrudeGeometry(hStabShape, {
        depth: 0.045,
        bevelEnabled: true,
        bevelThickness: 0.012,
        bevelSize: 0.015,
        bevelSegments: 2
      });
      hStabGeo.rotateX(Math.PI / 2);
      const hStabMesh = new THREE.Mesh(hStabGeo, this.wingCompositeMat);
      hStabMesh.position.set(0, 0.06, -0.2);
      hStabMesh.rotation.z = side * 0.09;
      hStabMesh.castShadow = true;
      tailRoot.add(hStabMesh);

      const elev = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.025, 0.16), this.accentMat);
      elev.position.set(side * 0.96, 0.1, -0.78);
      elev.rotation.y = side * 0.38;
      tailRoot.add(elev);
      this.elevators.push(elev);
    });
  }

  _buildStrobeLights() {
    // Dorsal & Belly red anti-collision beacons
    const dorsalBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 10), this.beaconMat);
    dorsalBeacon.position.set(0, 1.56, 0.9);

    const bellyBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 10), this.beaconMat);
    bellyBeacon.position.set(0, 0.32, 0.1);

    this.group.add(dorsalBeacon, bellyBeacon);
  }

  applyConfiguration(pilotData, teamData) {
    const { map, emissiveMap } = getAirlinerFuselageTextures(teamData, pilotData);
    this.fuselageMat.map = map;
    this.fuselageMat.emissiveMap = emissiveMap;
    this.fuselageMat.metalness = teamData.paintPBR.metalness;
    this.fuselageMat.roughness = teamData.paintPBR.roughness;
    this.fuselageMat.clearcoat = teamData.paintPBR.clearcoat;
    this.fuselageMat.needsUpdate = true;

    this.primaryPaintMat.color.set(teamData.primary);
    this.primaryPaintMat.metalness = teamData.paintPBR.metalness;
    this.primaryPaintMat.roughness = teamData.paintPBR.roughness;
    this.primaryPaintMat.clearcoat = teamData.paintPBR.clearcoat;

    this.noseConeMat.color.set(teamData.noseColor);
    this.engineCowlingMat.color.set(teamData.engineColor);
    this.engineCowlingMat.metalness = teamData.paintPBR.metalness;
    this.engineCowlingMat.roughness = teamData.paintPBR.roughness;

    // Wing composite tint: sleek silver/light grey or dark carbon accent
    if (teamData.id === 'mercedes') {
      this.wingCompositeMat.color.set('#cfd6de');
      this.wingCompositeMat.metalness = 0.78;
    } else if (teamData.id === 'mclaren') {
      this.wingCompositeMat.color.set('#1f232b');
      this.wingCompositeMat.metalness = 0.45;
    } else {
      this.wingCompositeMat.color.set('#e9edf4');
      this.wingCompositeMat.metalness = 0.42;
    }

    const brightAccent = teamData.accent1 === '#14161b' ? '#ff8000' : teamData.accent1;
    this.accentMat.color.set(brightAccent);

    this.tailFinMat.map = getTailFinTexture(teamData, pilotData);
    this.tailFinMat.metalness = teamData.paintPBR.metalness;
    this.tailFinMat.roughness = teamData.paintPBR.roughness;
    this.tailFinMat.needsUpdate = true;
  }

  setNightMode(isNight) {
    this.nightMode = Boolean(isNight);
    // Passenger cabin windows glow intensely in Night GP!
    this.fuselageMat.emissiveIntensity = this.nightMode ? 2.45 : 0.92;
  }

  update(dt, { thrustRatio = 0.55, boostActive = false, pitchInput = 0, rollInput = 0 } = {}) {
    this.animTime += dt;

    // Spin high-bypass turbofan blades rapidly
    const fanSpeed = 24 + thrustRatio * 34 + (boostActive ? 28 : 0);
    for (const rotor of this.fanRotors) {
      rotor.rotation.z += fanSpeed * dt;
    }

    // Internal turbine glow, shock-diamond heat distortion & jet exhaust plume intensity
    const targetPlumeLen = boostActive ? 2.25 : 0.78 + thrustRatio * 0.45;
    const targetOpacity = boostActive ? 0.88 : (this.nightMode ? 0.52 : 0.36);
    const glowColor = boostActive ? 0x66ffff : 0x00c8ff;

    for (const gm of this.turbineGlowMats) {
      gm.color.setHex(glowColor);
      gm.opacity = boostActive ? 1.0 : 0.82;
    }

    for (const p of this.thrustPlumes) {
      const flicker = 0.92 + Math.sin(this.animTime * 55) * 0.1;
      p.mesh.scale.set(
        boostActive ? 1.25 * flicker : 0.9,
        THREE.MathUtils.lerp(p.mesh.scale.y, targetPlumeLen, Math.min(1, dt * 12)) * flicker,
        boostActive ? 1.25 * flicker : 0.9
      );
      p.mat.opacity = THREE.MathUtils.lerp(p.mat.opacity, targetOpacity, Math.min(1, dt * 12));
    }

    for (const hs of this.heatShimmerRings) {
      const pulse1 = 0.92 + Math.sin(this.animTime * 38) * 0.18;
      const pulse2 = 0.9 + Math.cos(this.animTime * 44) * 0.22;
      hs.r1.scale.setScalar(boostActive ? pulse1 * 1.25 : pulse1 * 0.95);
      hs.r2.scale.setScalar(boostActive ? pulse2 * 1.35 : pulse2 * 0.85);
      hs.r2.position.z = boostActive ? -1.62 + Math.sin(this.animTime * 30) * 0.08 : -1.25;
      hs.mat.opacity = boostActive ? 0.65 : 0.28;
    }

    // Deflect ailerons on roll & elevators on pitch
    for (const a of this.ailerons) {
      a.mesh.rotation.x = a.side * rollInput * 0.35;
    }
    for (const el of this.elevators) {
      el.rotation.x = -pitchInput * 0.32;
    }

    // Aviation anti-collision red strobe pulse (1.2 Hz)
    const strobe = Math.sin(this.animTime * 7.5) > 0.72;
    this.beaconMat.color.setHex(strobe ? 0xff3333 : 0x330505);
  }
}
