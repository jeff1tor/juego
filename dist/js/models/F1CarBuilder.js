import * as THREE from 'three';
import {
  getCarbonTexture,
  getTireSidewallTexture,
  getNumberPlateTexture,
  getPilotDecalTexture,
  getWingWordmarkTexture
} from '../config/ProceduralTextures.js';
import { buildHelmetMesh } from './PilotBuilder.js';

/**
 * Procedural High-Detail Modern Formula 1 Car (+Z forward, ground at Y = 0)
 * Includes multi-plane front wing, low sculpted nose, sidepods, titanium Halo,
 * pilot helmet inside cockpit, DRS active rear wing, rear diffuser with blinking LED,
 * double-wishbone suspension, and 4 wide Pirelli-striped slick tires.
 */
export class F1CarModel {
  constructor(pilotData, teamData) {
    this.group = new THREE.Group();
    this.wheelSpinMeshes = [];
    this.frontSteerPivots = [];
    this.tireSidewallMaterials = [];
    this.blinkTimer = 0;

    this._initMaterials();
    this._buildChassis();
    this._buildFrontWing();
    this._buildCockpitAndHalo();
    this._buildRearWingAndDiffuser();
    this._buildSuspensionAndWheels();

    this.applyConfiguration(pilotData, teamData);
  }

  _initMaterials() {
    const carbonTex = getCarbonTexture();

    this.bodyMat = new THREE.MeshPhysicalMaterial({
      color: 0xdc0000,
      metalness: 0.34,
      roughness: 0.14,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06
    });

    this.noseTipMat = new THREE.MeshPhysicalMaterial({
      color: 0xdc0000,
      metalness: 0.34,
      roughness: 0.15,
      clearcoat: 0.9
    });

    this.numberPlateMat = new THREE.MeshPhysicalMaterial({
      roughness: 0.18,
      metalness: 0.25,
      clearcoat: 0.9
    });

    this.wingMat = new THREE.MeshPhysicalMaterial({
      color: 0x121316,
      map: carbonTex,
      metalness: 0.42,
      roughness: 0.26,
      clearcoat: 0.75
    });

    this.carbonMat = new THREE.MeshStandardMaterial({
      color: 0x181b20,
      map: carbonTex,
      metalness: 0.45,
      roughness: 0.34
    });

    this.accent1Mat = new THREE.MeshStandardMaterial({
      color: 0xfff200,
      metalness: 0.35,
      roughness: 0.2,
      emissive: 0x111100,
      emissiveIntensity: 0.18
    });

    this.drsFlapMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      metalness: 0.38,
      roughness: 0.18,
      clearcoat: 0.9
    });

    this.accent2Mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      metalness: 0.4,
      roughness: 0.2
    });

    this.haloMat = new THREE.MeshPhysicalMaterial({
      color: 0x1b1e24,
      metalness: 0.65,
      roughness: 0.22,
      clearcoat: 0.8
    });

    this.rubberTreadMat = new THREE.MeshStandardMaterial({
      color: 0x141619,
      roughness: 0.58,
      metalness: 0.08
    });

    this.rimMat = new THREE.MeshStandardMaterial({
      color: 0x22262e,
      metalness: 0.82,
      roughness: 0.22
    });

    this.exhaustMat = new THREE.MeshStandardMaterial({
      color: 0x8e95a2,
      metalness: 0.9,
      roughness: 0.2
    });

    this.rainLightMat = new THREE.MeshStandardMaterial({
      color: 0xff1515,
      emissive: 0xff0808,
      emissiveIntensity: 2.8,
      roughness: 0.15
    });

    this.drsFlameMat = new THREE.MeshBasicMaterial({
      color: 0x00eeff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });

    // Cockpit pilot materials
    this.helmetShellMat = new THREE.MeshPhysicalMaterial({
      color: 0xdc0000,
      metalness: 0.35,
      roughness: 0.14,
      clearcoat: 1.0
    });
    this.visorMat = new THREE.MeshPhysicalMaterial({
      color: 0x00e5ff,
      emissive: 0x004466,
      emissiveIntensity: 0.5,
      metalness: 0.9,
      roughness: 0.05,
      clearcoat: 1.0
    });
    this.pilotDecalMat = new THREE.MeshStandardMaterial({ roughness: 0.25 });
  }

  _buildChassis() {
    // 1. Ground-Effect Carbon Floor & Venturi Strakes
    const floorShape = new THREE.Shape();
    floorShape.moveTo(-0.82, -2.05);
    floorShape.lineTo(0.82, -2.05);
    floorShape.lineTo(0.88, -0.4);
    floorShape.lineTo(0.76, 0.85);
    floorShape.lineTo(0.28, 1.35);
    floorShape.lineTo(-0.28, 1.35);
    floorShape.lineTo(-0.76, 0.85);
    floorShape.lineTo(-0.88, -0.4);
    floorShape.closePath();

    const floorGeo = new THREE.ExtrudeGeometry(floorShape, {
      depth: 0.045,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.015,
      bevelSegments: 2
    });
    floorGeo.rotateX(Math.PI / 2);
    const floorMesh = new THREE.Mesh(floorGeo, this.carbonMat);
    floorMesh.position.y = 0.095;
    floorMesh.castShadow = true;
    floorMesh.receiveShadow = true;
    this.group.add(floorMesh);

    // Lateral floor accent flicks
    [-1, 1].forEach((side) => {
      const edgeStripe = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.03, 2.2), this.accent1Mat);
      edgeStripe.position.set(side * 0.855, 0.09, -0.55);
      this.group.add(edgeStripe);
    });

    // 2. Central Monocoque Tub
    const tub = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.38, 2.15), this.bodyMat);
    tub.position.set(0, 0.31, -0.15);
    tub.castShadow = true;
    this.group.add(tub);

    // Sculpted Nosecone (stepped aerodynamic taper)
    const noseUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.29, 1.55, 20), this.bodyMat);
    noseUpper.rotation.x = Math.PI / 2;
    noseUpper.scale.set(1.06, 0.68, 1);
    noseUpper.position.set(0, 0.27, 1.55);
    noseUpper.castShadow = true;
    this.group.add(noseUpper);

    // Nose tip cone (colored with team.noseColor — iconic yellow on Red Bull, silver on Mercedes!)
    const noseTip = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.152, 0.58, 20), this.noseTipMat);
    noseTip.rotation.x = Math.PI / 2;
    noseTip.scale.set(1.08, 0.62, 1);
    noseTip.position.set(0, 0.195, 2.48);
    noseTip.castShadow = true;
    this.group.add(noseTip);

    // Driver Number Plate on upper nosecone
    const numPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.44), this.numberPlateMat);
    numPlane.rotation.x = -Math.PI / 2 + 0.095;
    numPlane.position.set(0, 0.365, 1.48);
    this.group.add(numPlane);

    // 3. Sculpted Sidepods (Pontones Laterales) + Radiator Inlets + Racing Stripes
    [-1, 1].forEach((side) => {
      const podGroup = new THREE.Group();

      // Main aerodynamic sidepod body tapering down toward rear coke-bottle region
      const podMain = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.33, 1.75), this.bodyMat);
      podMain.position.set(side * 0.51, 0.28, -0.45);
      podMain.rotation.y = side * -0.085;
      podMain.castShadow = true;
      podGroup.add(podMain);

      // Upper rounded shoulder of sidepod
      const podTop = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.21, 1.72, 16), this.bodyMat);
      podTop.rotation.x = Math.PI / 2;
      podTop.rotation.z = side * 0.08;
      podTop.scale.set(1.25, 0.62, 1);
      podTop.position.set(side * 0.49, 0.42, -0.46);
      podTop.castShadow = true;
      podGroup.add(podTop);

      // Dark Radiator Air Intake mouth at front of sidepod
      const intakeRim = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.22, 0.12), this.carbonMat);
      intakeRim.position.set(side * 0.53, 0.34, 0.42);
      podGroup.add(intakeRim);

      const intakeDark = new THREE.Mesh(
        new THREE.PlaneGeometry(0.31, 0.16),
        new THREE.MeshBasicMaterial({ color: 0x050608 })
      );
      intakeDark.position.set(side * 0.53, 0.34, 0.482);
      podGroup.add(intakeDark);

      // Livery Accent Stripes along sidepod flank
      const stripe1 = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.065, 1.62), this.accent1Mat);
      stripe1.position.set(side * 0.735, 0.32, -0.42);
      stripe1.rotation.y = side * -0.085;
      podGroup.add(stripe1);

      const stripe2 = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.032, 1.52), this.accent2Mat);
      stripe2.position.set(side * 0.736, 0.265, -0.44);
      stripe2.rotation.y = side * -0.085;
      podGroup.add(stripe2);

      this.group.add(podGroup);
    });

    // 4. Engine Cover, Overhead Roll-Hoop Airbox, T-Cam & Aero Shark-Fin
    const engineSlope = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.29, 1.75, 18), this.bodyMat);
    engineSlope.rotation.x = Math.PI / 2 + 0.16;
    engineSlope.scale.set(0.88, 1.08, 1);
    engineSlope.position.set(0, 0.56, -1.18);
    engineSlope.castShadow = true;
    this.group.add(engineSlope);

    // Overhead Airbox Intake scoop
    const airbox = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.19, 0.46, 16), this.noseTipMat);
    airbox.rotation.x = Math.PI / 2;
    airbox.position.set(0, 0.77, -0.45);
    airbox.castShadow = true;
    this.group.add(airbox);

    const airboxMouth = new THREE.Mesh(
      new THREE.CircleGeometry(0.11, 16),
      new THREE.MeshBasicMaterial({ color: 0x050608 })
    );
    airboxMouth.position.set(0, 0.78, -0.218);
    this.group.add(airboxMouth);

    // FIA T-Cam on top of roll hoop
    const tCamStem = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.1, 0.05), this.carbonMat);
    tCamStem.position.set(0, 0.96, -0.38);
    const tCamBar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.035, 0.06), this.accent1Mat);
    tCamBar.position.set(0, 1.01, -0.38);
    this.group.add(tCamStem, tCamBar);

    // Dorsal Shark-Fin
    const finShape = new THREE.Shape();
    finShape.moveTo(-0.55, 0.74);
    finShape.lineTo(-1.82, 0.56);
    finShape.lineTo(-1.82, 0.38);
    finShape.lineTo(-0.55, 0.48);
    finShape.closePath();

    const finGeo = new THREE.ExtrudeGeometry(finShape, { depth: 0.026, bevelEnabled: false });
    finGeo.rotateY(Math.PI / 2);
    const sharkFin = new THREE.Mesh(finGeo, this.bodyMat);
    sharkFin.position.x = -0.013;
    sharkFin.castShadow = true;
    this.group.add(sharkFin);

    const finTopTrim = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.032, 1.28), this.accent1Mat);
    finTopTrim.position.set(0, 0.665, -1.18);
    finTopTrim.rotation.x = 0.14;
    this.group.add(finTopTrim);
  }

  _buildFrontWing() {
    const fwGroup = new THREE.Group();
    fwGroup.position.set(0, 0.11, 2.48);

    // Nose-to-wing pylons
    [-0.11, 0.11].forEach((px) => {
      const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.13, 0.24), this.carbonMat);
      pylon.position.set(px, 0.06, -0.05);
      fwGroup.add(pylon);
    });

    // Multi-level Front Wing: Mainplane + 3 stepped aero flaps
    const mainPlane = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.026, 0.26), this.wingMat);
    mainPlane.position.set(0, 0, 0.08);
    mainPlane.castShadow = true;
    fwGroup.add(mainPlane);

    for (let i = 0; i < 3; i++) {
      const flapMat = i === 2 ? this.accent1Mat : this.wingMat;
      const flap = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.018, 0.11), flapMat);
      flap.position.set(0, 0.032 + i * 0.028, -0.02 - i * 0.09);
      flap.rotation.x = -0.14 - i * 0.08;
      fwGroup.add(flap);
    }

    // Curved Front Wing Endplates + Canards
    [-1, 1].forEach((side) => {
      const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.24, 0.52), this.wingMat);
      endplate.position.set(side * 0.98, 0.1, -0.04);
      endplate.rotation.z = side * -0.08;
      endplate.castShadow = true;
      fwGroup.add(endplate);

      const epTrim = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.038, 0.5), this.accent1Mat);
      epTrim.position.set(side * 0.99, 0.205, -0.04);
      epTrim.rotation.z = side * -0.08;
      fwGroup.add(epTrim);

      // Diveplane canard
      const canard = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.018, 0.22), this.accent2Mat);
      canard.position.set(side * 1.02, 0.11, -0.05);
      canard.rotation.z = side * 0.28;
      fwGroup.add(canard);
    });

    this.group.add(fwGroup);
  }

  _buildCockpitAndHalo() {
    // Dark recessed cockpit cavity
    const cockpitTub = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.16, 0.88),
      new THREE.MeshStandardMaterial({ color: 0x07090c, roughness: 0.8 })
    );
    cockpitTub.position.set(0, 0.46, 0.12);
    this.group.add(cockpitTub);

    // F1 Steering Wheel with LED rev strip
    this.steeringWheel = new THREE.Group();
    this.steeringWheel.position.set(0, 0.55, 0.36);
    this.steeringWheel.rotation.x = -0.35;

    const wheelBody = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.13, 0.03), this.carbonMat);
    const revStrip = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.018, 0.034),
      new THREE.MeshBasicMaterial({ color: 0x00ffaa })
    );
    revStrip.position.y = 0.048;
    this.steeringWheel.add(wheelBody, revStrip);
    this.group.add(this.steeringWheel);

    // Pilot Shoulders + Detailed Helmet inside Cockpit!
    const shoulders = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.2, 8, 12), this.bodyMat);
    shoulders.rotation.z = Math.PI / 2;
    shoulders.position.set(0, 0.49, 0.02);
    this.group.add(shoulders);

    this.cockpitHelmet = buildHelmetMesh({
      shellMat: this.helmetShellMat,
      visorMat: this.visorMat,
      accentMat: this.accent1Mat,
      decalMat: this.pilotDecalMat,
      darkGearMat: this.carbonMat
    });
    this.cockpitHelmet.scale.setScalar(0.92);
    this.cockpitHelmet.position.set(0, 0.62, 0.04);
    this.group.add(this.cockpitHelmet);

    // Iconic Titanium HALO Safety Structure over Cockpit
    const haloGroup = new THREE.Group();

    // Curved halo hoop around driver's helmet
    const haloArc = new THREE.Mesh(
      new THREE.TorusGeometry(0.36, 0.03, 12, 28, Math.PI * 1.12),
      this.haloMat
    );
    haloArc.rotation.x = Math.PI / 2 - 0.14;
    haloArc.rotation.z = -Math.PI * 0.06;
    haloArc.scale.set(0.84, 1.55, 1);
    haloArc.position.set(0, 0.69, 0.04);
    haloArc.castShadow = true;
    haloGroup.add(haloArc);

    // Central Front Halo Pillar right in front of driver
    const frontPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.032, 0.25, 12), this.haloMat);
    frontPillar.position.set(0, 0.61, 0.56);
    frontPillar.rotation.x = 0.45;
    haloGroup.add(frontPillar);

    // Accent Halo aero strip
    const haloStripe = new THREE.Mesh(
      new THREE.TorusGeometry(0.365, 0.01, 8, 24, Math.PI * 0.9),
      this.accent1Mat
    );
    haloStripe.rotation.x = Math.PI / 2 - 0.14;
    haloStripe.rotation.z = Math.PI * 0.05;
    haloStripe.scale.set(0.84, 1.55, 1);
    haloStripe.position.set(0, 0.71, 0.04);
    haloGroup.add(haloStripe);

    this.group.add(haloGroup);
  }

  _buildRearWingAndDiffuser() {
    const rwGroup = new THREE.Group();
    rwGroup.position.set(0, 0, -2.18);

    // Dual Swan-Neck Pylons
    [-0.09, 0.09].forEach((px) => {
      const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.58, 0.18), this.carbonMat);
      pylon.position.set(px, 0.56, 0.12);
      pylon.rotation.x = -0.18;
      rwGroup.add(pylon);
    });

    // Lower Beam Wing
    const beamWing = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.028, 0.22), this.wingMat);
    beamWing.position.set(0, 0.36, 0.04);
    beamWing.rotation.x = 0.18;
    rwGroup.add(beamWing);

    // Main Rear Wing Lower Plane
    const mainRearPlane = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.034, 0.28), this.wingMat);
    mainRearPlane.position.set(0, 0.78, 0.02);
    mainRearPlane.rotation.x = 0.16;
    mainRearPlane.castShadow = true;
    rwGroup.add(mainRearPlane);

    // Active DRS Upper Flap (displays team wordmark e.g. "SARAY GP" & pivots open on DRS!)
    this.drsFlapPivot = new THREE.Group();
    this.drsFlapPivot.position.set(0, 0.88, -0.09);

    const drsFlap = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.028, 0.22), this.drsFlapMat);
    drsFlap.position.set(0, 0, 0.09);
    drsFlap.rotation.x = 0.38;
    drsFlap.castShadow = true;
    this.drsFlapPivot.add(drsFlap);
    rwGroup.add(this.drsFlapPivot);

    // Sculpted Rear Wing Endplates
    [-1, 1].forEach((side) => {
      const ep = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.58, 0.44), this.wingMat);
      ep.position.set(side * 0.55, 0.67, 0);
      ep.castShadow = true;
      rwGroup.add(ep);

      const epStripe = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.05, 0.42), this.accent1Mat);
      epStripe.position.set(side * 0.555, 0.92, 0);
      rwGroup.add(epStripe);
    });

    // Multi-Tunnel Rear Diffuser + Blinking FIA Red LED Rain/ERS Light
    const diffuserHousing = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.2, 0.36), this.carbonMat);
    diffuserHousing.position.set(0, 0.16, 0.08);
    diffuserHousing.rotation.x = -0.22;
    rwGroup.add(diffuserHousing);

    [-0.38, -0.18, 0.18, 0.38].forEach((sx) => {
      const strake = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.19, 0.38), this.accent2Mat);
      strake.position.set(sx, 0.14, 0.08);
      rwGroup.add(strake);
    });

    // Blinking Rear Rain/ERS LED Cluster + Night GP Halo Glow
    const ledFrame = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.13, 0.06), this.carbonMat);
    ledFrame.position.set(0, 0.24, -0.09);
    const ledCore = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.098, 0.03), this.rainLightMat);
    ledCore.position.set(0, 0.24, -0.115);

    this.rainHaloMat = new THREE.MeshBasicMaterial({
      color: 0xff1a1a,
      transparent: true,
      opacity: 0.35,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    this.rainHaloMesh = new THREE.Mesh(new THREE.CircleGeometry(0.28, 16), this.rainHaloMat);
    this.rainHaloMesh.position.set(0, 0.24, -0.13);
    rwGroup.add(ledFrame, ledCore, this.rainHaloMesh);

    // Night GP Front Aero LED Lamps & Asphalt Light Projection (flat on road, unobstructed view!)
    this.nightHeadlightGroup = new THREE.Group();
    this.nightHeadlightGroup.visible = false;
    const ledBulbMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const roadBeamMat = new THREE.MeshBasicMaterial({
      color: 0xdff4ff,
      transparent: true,
      opacity: 0.13,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    [-0.68, 0.68].forEach((hx) => {
      const diode = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.035, 0.04), ledBulbMat);
      diode.position.set(hx, 0.22, 2.52);
      const flatBeam = new THREE.Mesh(new THREE.CircleGeometry(1.85, 16, Math.PI * 0.32, Math.PI * 0.36), roadBeamMat);
      flatBeam.rotation.x = -Math.PI / 2;
      flatBeam.scale.set(1.0, 4.2, 1.0);
      flatBeam.position.set(hx * 0.85, 0.035, 2.6);
      this.nightHeadlightGroup.add(diode, flatBeam);
    });
    this.group.add(this.nightHeadlightGroup);

    // Central Titanium Exhaust + Wastegate Pipes + DRS Plasma Cone
    const exhaustPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.072, 0.28, 18), this.exhaustMat);
    exhaustPipe.rotation.x = Math.PI / 2;
    exhaustPipe.position.set(0, 0.39, 0.04);
    rwGroup.add(exhaustPipe);

    this.drsFlame = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.95, 16), this.drsFlameMat);
    this.drsFlame.rotation.x = -Math.PI / 2;
    this.drsFlame.position.set(0, 0.39, -0.52);
    rwGroup.add(this.drsFlame);

    this.group.add(rwGroup);
  }

  _buildSuspensionAndWheels() {
    const wheelSpecs = [
      { x: -0.89, z: 1.62, r: 0.34, w: 0.35, front: true, side: -1 },
      { x: 0.89, z: 1.62, r: 0.34, w: 0.35, front: true, side: 1 },
      { x: -0.92, z: -1.68, r: 0.355, w: 0.43, front: false, side: -1 },
      { x: 0.92, z: -1.68, r: 0.355, w: 0.43, front: false, side: 1 }
    ];

    // Create shared sidewall material updated on team change
    const sidewallMat = new THREE.MeshStandardMaterial({
      roughness: 0.45,
      metalness: 0.1
    });
    this.tireSidewallMaterials.push(sidewallMat);

    wheelSpecs.forEach((spec) => {
      // Double-Wishbone Carbon Suspension Arms connecting chassis to hub
      const innerX = spec.side * 0.26;
      const outerX = spec.x - spec.side * (spec.w * 0.38);
      const span = Math.abs(outerX - innerX);
      const midX = (innerX + outerX) * 0.5;

      [0.09, -0.07].forEach((dy) => {
        const arm1 = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, span, 8), this.carbonMat);
        arm1.rotation.z = Math.PI / 2;
        arm1.rotation.y = spec.side * 0.18;
        arm1.position.set(midX, spec.r + dy, spec.z + 0.07);
        this.group.add(arm1);

        const arm2 = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, span, 8), this.carbonMat);
        arm2.rotation.z = Math.PI / 2;
        arm2.rotation.y = spec.side * -0.18;
        arm2.position.set(midX, spec.r + dy, spec.z - 0.07);
        this.group.add(arm2);
      });

      // Pushrod / Pullrod diagonal strut
      const pushrod = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, span * 1.06, 8), this.accent1Mat);
      pushrod.rotation.z = Math.PI / 2 + spec.side * 0.28;
      pushrod.position.set(midX, spec.r + 0.14, spec.z);
      this.group.add(pushrod);

      // Steering pivot wrapper (for front wheels)
      const steerPivot = new THREE.Group();
      steerPivot.position.set(spec.x, spec.r, spec.z);
      this.group.add(steerPivot);
      if (spec.front) {
        this.frontSteerPivots.push(steerPivot);

        // Front wheel aero eyebrow fender (2026 F1 wheel wake deflector!)
        const fender = new THREE.Mesh(
          new THREE.TorusGeometry(spec.r + 0.038, 0.022, 8, 16, Math.PI * 0.55),
          this.carbonMat
        );
        fender.rotation.y = Math.PI / 2;
        fender.rotation.z = Math.PI * 0.35;
        fender.position.x = -spec.side * (spec.w * 0.42);
        steerPivot.add(fender);
      }

      // Spinning Tire + Rim Group
      const spinGroup = new THREE.Group();
      steerPivot.add(spinGroup);
      this.wheelSpinMeshes.push(spinGroup);

      // CylinderGeometry materials array: [side/tread, topCap, bottomCap]
      const tireGeo = new THREE.CylinderGeometry(spec.r, spec.r, spec.w, 32);
      tireGeo.rotateZ(Math.PI / 2);
      const tireMesh = new THREE.Mesh(tireGeo, [
        this.rubberTreadMat,
        sidewallMat,
        sidewallMat
      ]);
      tireMesh.castShadow = true;
      spinGroup.add(tireMesh);

      // Metallic Aero Wheel Cover & Center-Lock Nut
      const coverGeo = new THREE.CylinderGeometry(spec.r * 0.56, spec.r * 0.56, spec.w + 0.012, 24);
      coverGeo.rotateZ(Math.PI / 2);
      const wheelCover = new THREE.Mesh(coverGeo, this.rimMat);
      spinGroup.add(wheelCover);

      const nutMat = new THREE.MeshStandardMaterial({
        color: spec.side < 0 ? 0xff2222 : 0x0088ff,
        metalness: 0.85,
        roughness: 0.2
      });
      const lockNut = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, spec.w + 0.036, 12), nutMat);
      lockNut.rotation.z = Math.PI / 2;
      spinGroup.add(lockNut);
    });
  }

  applyConfiguration(pilotData, teamData) {
    const carbonTex = getCarbonTexture();

    this.bodyMat.color.set(teamData.primary);
    this.bodyMat.map = teamData.useCarbonBody ? carbonTex : null;
    this.bodyMat.metalness = teamData.paintPBR.metalness;
    this.bodyMat.roughness = teamData.paintPBR.roughness;
    this.bodyMat.clearcoat = teamData.paintPBR.clearcoat;
    this.bodyMat.clearcoatRoughness = teamData.paintPBR.clearcoatRoughness;
    this.bodyMat.needsUpdate = true;

    this.noseTipMat.color.set(teamData.noseColor);
    this.noseTipMat.metalness = teamData.id === 'mercedes' ? 0.88 : teamData.paintPBR.metalness;
    this.noseTipMat.roughness = teamData.id === 'mercedes' ? 0.14 : teamData.paintPBR.roughness;

    this.wingMat.color.set(teamData.wingColor);

    const brightAccent = teamData.accent1 === '#14161b' ? '#ff8000' : teamData.accent1;
    this.accent1Mat.color.set(brightAccent);
    this.accent2Mat.color.set(teamData.accent2);

    this.numberPlateMat.map = getNumberPlateTexture(pilotData, teamData);
    this.numberPlateMat.needsUpdate = true;

    this.drsFlapMat.map = getWingWordmarkTexture(teamData);
    this.drsFlapMat.needsUpdate = true;

    // Pirelli Tire Sidewall Color Stripe
    const tireTex = getTireSidewallTexture(teamData.tireStripe, teamData.tireCompound);
    this.tireSidewallMaterials.forEach((mat) => {
      mat.map = tireTex;
      mat.needsUpdate = true;
    });

    // Cockpit Pilot Helmet
    this.helmetShellMat.color.set(teamData.primary);
    this.visorMat.color.set(pilotData.visorColor);
    this.visorMat.emissive.set(pilotData.visorEmissive);
    this.pilotDecalMat.map = getPilotDecalTexture(pilotData, teamData);
    this.pilotDecalMat.needsUpdate = true;
  }

  setNightMode(isNight) {
    this.nightMode = Boolean(isNight);
    if (this.nightHeadlightGroup) {
      this.nightHeadlightGroup.visible = this.nightMode;
    }
  }

  update(dt, { speedMetersPerSec = 0, steerInput = 0, drsActive = false } = {}) {
    this.blinkTimer += dt;

    // Spin 4 wide slick wheels proportionally to forward speed
    const wheelAngularVel = speedMetersPerSec / 0.345;
    for (const w of this.wheelSpinMeshes) {
      w.rotation.x += wheelAngularVel * dt;
    }

    // Smoothly steer front wheels + steering wheel + driver helmet look-into-apex!
    const targetSteerAngle = steerInput * 0.38;
    for (const pivot of this.frontSteerPivots) {
      pivot.rotation.y = THREE.MathUtils.lerp(pivot.rotation.y, targetSteerAngle, Math.min(1, dt * 14));
    }
    this.steeringWheel.rotation.z = -steerInput * 0.65;
    this.cockpitHelmet.rotation.y = steerInput * 0.25;
    this.cockpitHelmet.rotation.z = -steerInput * 0.12;

    // Animate DRS Rear Wing Upper Flap opening when Turbo DRS is active
    const targetDrsRot = drsActive ? -0.44 : 0;
    this.drsFlapPivot.rotation.x = THREE.MathUtils.lerp(
      this.drsFlapPivot.rotation.x,
      targetDrsRot,
      Math.min(1, dt * 12)
    );

    // Blinking Rear Diffuser FIA Red LED Light (~4.5 Hz realistic FIA ERS pulse, extra vivid at Night!)
    const blinkOn = Math.sin(this.blinkTimer * 28) > -0.15;
    const peakIntensity = this.nightMode ? 6.5 : 3.5;
    this.rainLightMat.emissiveIntensity = blinkOn ? peakIntensity : 0.3;
    if (this.rainHaloMat) {
      this.rainHaloMat.opacity = blinkOn ? (this.nightMode ? 0.78 : 0.26) : 0.04;
      this.rainHaloMesh.scale.setScalar(this.nightMode ? 1.45 : 0.9);
    }

    // Exhaust Turbo DRS Plasma Glow
    const targetFlameOpacity = drsActive ? 0.78 + Math.sin(this.blinkTimer * 45) * 0.18 : 0;
    this.drsFlameMat.opacity = THREE.MathUtils.lerp(this.drsFlameMat.opacity, targetFlameOpacity, Math.min(1, dt * 15));
    if (this.drsFlameMat.opacity > 0.02) {
      this.drsFlame.visible = true;
      const flicker = 0.88 + Math.sin(this.blinkTimer * 60) * 0.16;
      this.drsFlame.scale.set(flicker, 0.85 + Math.random() * 0.35, flicker);
    } else {
      this.drsFlame.visible = false;
    }
  }
}
