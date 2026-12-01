import * as THREE from 'three';
import { getTrackAsphaltTexture } from '../config/ProceduralTextures.js';
import { WEATHER_PRESETS } from '../config/teamsAndPilots.js';
import { CIRCUITS } from '../config/circuits.js';

let cachedSkyscraperTex = null;
function getSkyscraperWindowTexture() {
  if (cachedSkyscraperTex) return cachedSkyscraperTex;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#0a101d';
  ctx.fillRect(0, 0, 256, 512);

  for (let row = 0; row < 32; row++) {
    for (let col = 0; col < 10; col++) {
      const lit = ((row * 13 + col * 7) % 5) !== 0;
      if (lit) {
        const warm = (row + col) % 3 === 0;
        ctx.fillStyle = warm ? '#ffe29a' : '#80e5ff';
        ctx.fillRect(10 + col * 24, 8 + row * 15.5, 14, 9);
      } else {
        ctx.fillStyle = '#141e33';
        ctx.fillRect(10 + col * 24, 8 + row * 15.5, 14, 9);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedSkyscraperTex = tex;
  return tex;
}

/**
 * Antigravity Sky Circuit (Phase 3 Multi-Circuit Engine)
 * Supports dynamic switching between:
 * 1. 'classic' — Sky GP Clásico
 * 2. 'monaco'  — Mónaco Aéreo (tight street corners, floating islands & suspended lit skyscrapers)
 * 3. 'stellar' — Autódromo Estelar (hyper-DRS straights, neon speed gates & 3D Aurora Borealis)
 */
export class SkyCircuit {
  constructor(initialCircuitId = 'classic') {
    this.group = new THREE.Group();
    this.circuitContentGroup = new THREE.Group();
    this.group.add(this.circuitContentGroup);

    this.tracks = [];
    this.portals = [];
    this.rings = [];
    this.drsZones = [];
    this.gantryPodMats = [];
    this.auroraMaterials = [];
    this.aerialURanges = [];
    this.animTime = 0;
    this.qualityLevel = 'high';
    this.currentWeather = WEATHER_PRESETS.day;
    this.currentCircuitId = initialCircuitId;

    this._buildSkyDome();
    this._buildStarfield();
    this._buildInstancedClouds();

    this.loadCircuit(initialCircuitId);
  }

  _buildSkyDome() {
    const skyGeo = new THREE.SphereGeometry(2800, 32, 24);
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color(0x0b3d91) },
        midColor: { value: new THREE.Color(0x2d8cf0) },
        horizonColor: { value: new THREE.Color(0x9be7ff) },
        bottomColor: { value: new THREE.Color(0xdaf4ff) },
        sunColor: { value: new THREE.Vector3(1.0, 0.94, 0.78) },
        sunDir: { value: new THREE.Vector3(0.55, 0.44, 0.71).normalize() },
        sunStrength: { value: 1.0 }
      },
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 midColor;
        uniform vec3 horizonColor;
        uniform vec3 bottomColor;
        uniform vec3 sunColor;
        uniform vec3 sunDir;
        uniform float sunStrength;
        varying vec3 vWorldDir;
        void main() {
          float h = vWorldDir.y;
          vec3 col;
          if (h >= 0.0) {
            vec3 c1 = mix(horizonColor, midColor, smoothstep(0.0, 0.34, h));
            col = mix(c1, topColor, smoothstep(0.34, 0.92, h));
          } else {
            col = mix(horizonColor, bottomColor, smoothstep(0.0, -0.45, h));
          }
          float sunAmt = max(dot(normalize(vWorldDir), sunDir), 0.0);
          col += sunColor * pow(sunAmt, 16.0) * 0.58 * sunStrength;
          col += vec3(1.0, 0.97, 0.9) * pow(sunAmt, 320.0) * 1.35 * sunStrength;
          gl_FragColor = vec4(col, 1.0);
        }
      `
    });
    this.group.add(new THREE.Mesh(skyGeo, this.skyMat));
  }

  _buildStarfield() {
    const count = 1400;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const theta = Math.random() * Math.PI * 2;
      const u = Math.random() * 0.92 + 0.04;
      const phi = Math.acos(u);
      const r = 2450;
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.cos(phi);
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.starMat = new THREE.PointsMaterial({
      color: 0xeef6ff,
      size: 6.5,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    this.starField = new THREE.Points(geo, this.starMat);
    this.group.add(this.starField);
  }

  _buildInstancedClouds() {
    const puffCount = 320;
    this.maxCloudPuffs = puffCount;
    const puffGeo = new THREE.DodecahedronGeometry(1, 2);
    const puffMat = new THREE.MeshLambertMaterial({
      color: 0xffffff,
      emissive: 0x587aa8,
      emissiveIntensity: 0.28,
      transparent: true,
      opacity: 0.9
    });

    this.cloudMesh = new THREE.InstancedMesh(puffGeo, puffMat, puffCount);
    const dummy = new THREE.Object3D();

    let idx = 0;
    const numClusters = 52;
    for (let c = 0; c < numClusters && idx < puffCount; c++) {
      const angle = (c / numClusters) * Math.PI * 2;
      const band = c % 3;
      let cx, cy, cz;

      if (band === 0) {
        cx = 240 + Math.cos(angle * 1.7) * 560;
        cz = 380 + Math.sin(angle * 1.3) * 720;
        cy = -38 - (c % 5) * 18;
      } else if (band === 1) {
        cx = 240 + Math.cos(angle) * (540 + (c % 4) * 95);
        cz = 380 + Math.sin(angle) * (700 + (c % 3) * 105);
        cy = 58 + (c % 6) * 24;
      } else {
        cx = 230 + Math.cos(angle * 2.1) * 155;
        cz = 360 + Math.sin(angle * 1.9) * 250;
        cy = 105 + (c % 5) * 30;
      }

      const puffsInCluster = Math.min(6, puffCount - idx);
      for (let p = 0; p < puffsInCluster; p++) {
        dummy.position.set(
          cx + (p - 2.5) * 18 + Math.sin(c * 7 + p) * 9,
          cy + (p % 2) * 7,
          cz + Math.cos(c * 5 + p) * 16
        );
        dummy.scale.set(
          24 + ((c + p) % 4) * 9,
          12 + ((c * 3 + p) % 3) * 5,
          22 + ((c + p * 2) % 4) * 8
        );
        dummy.rotation.set(0, (c + p) * 0.6, 0);
        dummy.updateMatrix();
        this.cloudMesh.setMatrixAt(idx++, dummy.matrix);
      }
    }

    this.maxCloudPuffs = idx;
    this.cloudMesh.count = idx;
    this.cloudMesh.instanceMatrix.needsUpdate = true;
    this.group.add(this.cloudMesh);
  }

  _clearCircuitContent() {
    while (this.circuitContentGroup.children.length > 0) {
      const child = this.circuitContentGroup.children.pop();
      child.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
      });
    }
    this.tracks = [];
    this.portals = [];
    this.rings = [];
    this.drsZones = [];
    this.gantryPodMats = [];
    this.auroraMaterials = [];
  }

  /**
   * Dynamically builds the chosen circuit ('classic' | 'monaco' | 'stellar')
   */
  loadCircuit(circuitId) {
    const cfg = CIRCUITS[circuitId] || CIRCUITS.classic;
    this.currentCircuitId = cfg.id;
    this.circuitConfig = cfg;

    this._clearCircuitContent();

    const halfW = cfg.trackWidth * 0.5;
    const curveA = new THREE.CatmullRomCurve3(
      cfg.curveAPoints.map((p) => new THREE.Vector3(...p)),
      false,
      'centripetal',
      0.45
    );
    const curveB = new THREE.CatmullRomCurve3(
      cfg.curveBPoints.map((p) => new THREE.Vector3(...p)),
      false,
      'centripetal',
      0.45
    );

    this.tracks.push(this._constructTrackSegment(curveA, halfW, 0, true, cfg));
    this.tracks.push(this._constructTrackSegment(curveB, halfW, 1, false, cfg));

    this.rivalGridPos = new THREE.Vector3(-3.2, 40.05, 3.0);
    this.playerGridPos = new THREE.Vector3(3.2, 40.05, -3.5);
    this.startPosition = this.playerGridPos.clone();
    this.startHeading = 0;

    this._buildStartingGridBoxes();
    this._buildTrackFloodlights();
    this._buildPortals(cfg);
    this._buildNavigationRings(cfg);
    this._buildMasterLapPath();
    this._buildFloatingSceneryPylons();

    if (cfg.hasMonacoTowers) {
      this._buildMonacoSkyscrapersAndIslands();
    }
    if (cfg.hasAuroras) {
      this._buildStellarAuroraAndNeonGates();
    }

    this.applyWeather(this.currentWeather);
    this.setQualityLevel(this.qualityLevel);
  }

  _buildStartingGridBoxes() {
    const bracketMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
    [this.rivalGridPos, this.playerGridPos].forEach((slot) => {
      const boxGroup = new THREE.Group();
      boxGroup.position.set(slot.x, slot.y + 0.03, slot.z);

      const frontLine = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 0.24), bracketMat);
      frontLine.rotation.x = -Math.PI / 2;
      frontLine.position.z = 2.85;
      boxGroup.add(frontLine);

      [-1.3, 1.3].forEach((sx) => {
        const sideLine = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 1.9), bracketMat);
        sideLine.rotation.x = -Math.PI / 2;
        sideLine.position.set(sx, 0, 2.0);
        boxGroup.add(sideLine);
      });

      this.circuitContentGroup.add(boxGroup);
    });
  }

  _constructTrackSegment(curve, halfW, id, hasStartFinish, cfg) {
    const numSamples = 240;
    const rawPts = curve.getSpacedPoints(numSamples);
    const totalLen = curve.getLength();
    const samples = [];

    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i <= numSamples; i++) {
      const pPrev = rawPts[Math.max(0, i - 1)];
      const pNext = rawPts[Math.min(numSamples, i + 1)];
      const tangent = new THREE.Vector3().subVectors(pNext, pPrev).normalize();
      const left = new THREE.Vector3().crossVectors(up, tangent).normalize();
      const normal = new THREE.Vector3().crossVectors(tangent, left).normalize();
      samples.push({
        index: i,
        s: i / numSamples,
        dist: (i / numSamples) * totalLen,
        pos: rawPts[i].clone(),
        tangent,
        left,
        normal
      });
    }

    const roadPositions = [];
    const roadUVs = [];
    const roadIndices = [];
    const hullPositions = [];
    const hullIndices = [];
    const deckDepth = 1.65;

    for (let i = 0; i <= numSamples; i++) {
      const s = samples[i];
      const L = s.pos.clone().addScaledVector(s.left, halfW);
      const R = s.pos.clone().addScaledVector(s.left, -halfW);

      roadPositions.push(L.x, L.y, L.z, R.x, R.y, R.z);
      const vCoord = s.dist / 16;
      roadUVs.push(0, vCoord, 1, vCoord);

      const Lb = s.pos.clone().addScaledVector(s.left, halfW * 0.78).addScaledVector(up, -deckDepth);
      const Rb = s.pos.clone().addScaledVector(s.left, -halfW * 0.78).addScaledVector(up, -deckDepth);
      hullPositions.push(L.x, L.y, L.z, R.x, R.y, R.z, Lb.x, Lb.y, Lb.z, Rb.x, Rb.y, Rb.z);

      if (i < numSamples) {
        const a = i * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        roadIndices.push(a, b, c, b, d, c);

        const h0 = i * 4;
        const h1 = h0 + 4;
        hullIndices.push(h0, h1, h0 + 2, h0 + 2, h1, h1 + 2);
        hullIndices.push(h0 + 1, h0 + 3, h1 + 1, h0 + 3, h1 + 3, h1 + 1);
        hullIndices.push(h0 + 2, h1 + 2, h0 + 3, h0 + 3, h1 + 2, h1 + 3);
      }
    }

    const roadGeo = new THREE.BufferGeometry();
    roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(roadPositions, 3));
    roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(roadUVs, 2));
    roadGeo.setIndex(roadIndices);
    roadGeo.computeVertexNormals();

    const roadMat = new THREE.MeshStandardMaterial({
      map: getTrackAsphaltTexture(),
      roughness: 0.62,
      metalness: 0.14
    });
    const roadMesh = new THREE.Mesh(roadGeo, roadMat);
    roadMesh.receiveShadow = true;
    this.circuitContentGroup.add(roadMesh);

    const hullGeo = new THREE.BufferGeometry();
    hullGeo.setAttribute('position', new THREE.Float32BufferAttribute(hullPositions, 3));
    hullGeo.setIndex(hullIndices);
    hullGeo.computeVertexNormals();
    const hullMat = new THREE.MeshStandardMaterial({
      color: 0x1b2436,
      metalness: 0.72,
      roughness: 0.32,
      side: THREE.DoubleSide
    });
    this.circuitContentGroup.add(new THREE.Mesh(hullGeo, hullMat));

    // Lateral Translucent Barriers in Circuit Theme Color
    const barrierStart = 5;
    const barrierEnd = numSamples - 6;
    const barrierH = 1.25;

    [-1, 1].forEach((sideSign) => {
      const bPos = [];
      const bIdx = [];
      const railPos = [];
      const railIdx = [];

      for (let i = barrierStart; i <= barrierEnd; i++) {
        const s = samples[i];
        const base = s.pos.clone().addScaledVector(s.left, sideSign * (halfW + 0.15));
        const top = base.clone().addScaledVector(s.normal, barrierH);
        bPos.push(base.x, base.y, base.z, top.x, top.y, top.z);

        const rBot = top.clone().addScaledVector(s.normal, -0.08);
        const rTop = top.clone().addScaledVector(s.normal, 0.08);
        railPos.push(rBot.x, rBot.y, rBot.z, rTop.x, rTop.y, rTop.z);

        if (i < barrierEnd) {
          const idx = (i - barrierStart) * 2;
          bIdx.push(idx, idx + 1, idx + 2, idx + 1, idx + 3, idx + 2);
          railIdx.push(idx, idx + 1, idx + 2, idx + 1, idx + 3, idx + 2);
        }
      }

      const bGeo = new THREE.BufferGeometry();
      bGeo.setAttribute('position', new THREE.Float32BufferAttribute(bPos, 3));
      bGeo.setIndex(bIdx);
      bGeo.computeVertexNormals();

      const bMat = new THREE.MeshPhysicalMaterial({
        color: cfg.barrierColor,
        emissive: cfg.barrierColor,
        emissiveIntensity: 0.35,
        transparent: true,
        opacity: 0.26,
        roughness: 0.08,
        metalness: 0.2,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      this.circuitContentGroup.add(new THREE.Mesh(bGeo, bMat));

      const rGeo = new THREE.BufferGeometry();
      rGeo.setAttribute('position', new THREE.Float32BufferAttribute(railPos, 3));
      rGeo.setIndex(railIdx);
      this.circuitContentGroup.add(
        new THREE.Mesh(rGeo, new THREE.MeshBasicMaterial({ color: cfg.railColor, side: THREE.DoubleSide }))
      );
    });

    const postGeo = new THREE.BoxGeometry(0.24, 1.45, 0.24);
    const postMat = new THREE.MeshStandardMaterial({ color: 0x20293d, metalness: 0.8, roughness: 0.25 });
    const thrusterGeo = new THREE.CylinderGeometry(3.2, 2.4, 0.45, 20);
    const thrusterMat = new THREE.MeshBasicMaterial({ color: cfg.railColor });

    for (let i = 10; i < numSamples - 8; i += 14) {
      const s = samples[i];
      [-1, 1].forEach((sideSign) => {
        const post = new THREE.Mesh(postGeo, postMat);
        post.position.copy(s.pos).addScaledVector(s.left, sideSign * (halfW + 0.22));
        post.position.y += 0.65;
        this.circuitContentGroup.add(post);
      });

      if (i % 28 === 10) {
        const pad = new THREE.Mesh(thrusterGeo, thrusterMat);
        pad.position.copy(s.pos).add(new THREE.Vector3(0, -1.85, 0));
        this.circuitContentGroup.add(pad);
      }
    }

    // Glowing DRS Turbo Strips
    const drsIndices = id === 0 ? cfg.drsIndicesA : cfg.drsIndicesB;
    const drsMat = new THREE.MeshBasicMaterial({
      color: 0x00ffaa,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false
    });

    drsIndices.forEach((centerIdx) => {
      const s = samples[Math.min(numSamples - 10, centerIdx)];
      const padGroup = new THREE.Group();
      padGroup.position.copy(s.pos).addScaledVector(s.normal, 0.06);
      padGroup.lookAt(s.pos.clone().add(s.tangent));

      const strip = new THREE.Mesh(new THREE.PlaneGeometry(halfW * 1.05, 26), drsMat);
      strip.rotation.x = -Math.PI / 2;
      padGroup.add(strip);

      for (let c = -2; c <= 2; c++) {
        const chev = new THREE.Mesh(
          new THREE.RingGeometry(2.4, 3.1, 3),
          new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide })
        );
        chev.rotation.x = -Math.PI / 2;
        chev.rotation.z = -Math.PI / 2;
        chev.position.set(0, 0.02, c * 4.5);
        padGroup.add(chev);
      }

      this.circuitContentGroup.add(padGroup);
      this.drsZones.push({
        pos: s.pos.clone(),
        radius: 15.5
      });
    });

    // Launch Ramp Chevrons
    for (let i = numSamples - 26; i <= numSamples - 3; i += 4) {
      const s = samples[i];
      const chevBar = new THREE.Mesh(
        new THREE.BoxGeometry(halfW * 1.55, 0.08, 0.8),
        new THREE.MeshBasicMaterial({ color: i % 8 === 0 ? cfg.portalLaunchColor : cfg.portalLaunchAccent })
      );
      chevBar.position.copy(s.pos).addScaledVector(s.normal, 0.05);
      chevBar.lookAt(s.pos.clone().add(s.tangent));
      this.circuitContentGroup.add(chevBar);
    }

    // Start / Finish Line & 5-Red-Light FIA Starting Gantry on Track 0
    if (hasStartFinish) {
      const sfSample = samples[26];
      this.finishLineSample = sfSample;

      const gantry = new THREE.Group();
      gantry.position.copy(sfSample.pos);
      gantry.lookAt(sfSample.pos.clone().add(sfSample.tangent));

      const checkCanvas = document.createElement('canvas');
      checkCanvas.width = 512;
      checkCanvas.height = 64;
      const cctx = checkCanvas.getContext('2d');
      for (let x = 0; x < 32; x++) {
        for (let y = 0; y < 4; y++) {
          cctx.fillStyle = (x + y) % 2 === 0 ? '#ffffff' : '#111111';
          cctx.fillRect(x * 16, y * 16, 16, 16);
        }
      }
      const checkTex = new THREE.CanvasTexture(checkCanvas);
      checkTex.colorSpace = THREE.SRGBColorSpace;
      const checkMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(halfW * 1.84, 3.2),
        new THREE.MeshBasicMaterial({ map: checkTex })
      );
      checkMesh.rotation.x = -Math.PI / 2;
      checkMesh.position.y = 0.04;
      gantry.add(checkMesh);

      const gantryMat = new THREE.MeshStandardMaterial({ color: 0x161c28, metalness: 0.82, roughness: 0.22 });
      [-halfW - 0.6, halfW + 0.6].forEach((gx) => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.65, 8.2, 0.85), gantryMat);
        leg.position.set(gx, 4.1, 0);
        gantry.add(leg);
      });

      const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2 + 2.2, 1.25, 1.1), gantryMat);
      crossBeam.position.set(0, 8.2, 0);
      gantry.add(crossBeam);

      this.gantryPodMats = [];
      for (let l = -2; l <= 2; l++) {
        const pod = new THREE.Mesh(new THREE.BoxGeometry(0.76, 1.48, 0.45), gantryMat);
        pod.position.set(l * 1.55, 7.05, -0.45);

        const lightMat = new THREE.MeshBasicMaterial({ color: 0x220707 });
        this.gantryPodMats.push(lightMat);

        const topLens = new THREE.Mesh(new THREE.SphereGeometry(0.21, 14, 14), lightMat);
        topLens.position.set(0, 0.32, -0.22);
        const botLens = new THREE.Mesh(new THREE.SphereGeometry(0.21, 14, 14), lightMat);
        botLens.position.set(0, -0.28, -0.22);

        pod.add(topLens, botLens);
        gantry.add(pod);
      }

      this.circuitContentGroup.add(gantry);
    }

    return {
      id,
      curve,
      samples,
      halfWidth: halfW,
      totalLength: totalLen
    };
  }

  _buildTrackFloodlights() {
    this.floodlightGroup = new THREE.Group();
    this.circuitContentGroup.add(this.floodlightGroup);

    const poleMat = new THREE.MeshStandardMaterial({
      color: 0x1d2536,
      metalness: 0.82,
      roughness: 0.28
    });
    this.floodBulbMat = new THREE.MeshBasicMaterial({ color: 0xfff8e8 });
    this.floodConeMat = new THREE.MeshBasicMaterial({
      color: 0xd8eeff,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    this.floodPoolMat = new THREE.MeshBasicMaterial({
      color: 0xcce8ff,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });

    for (const track of this.tracks) {
      const halfW = track.halfWidth;
      for (let i = 16; i < track.samples.length - 16; i += 24) {
        const s = track.samples[i];
        const rig = new THREE.Group();
        rig.position.copy(s.pos);
        rig.lookAt(s.pos.clone().add(s.tangent));

        [-1, 1].forEach((latSign) => {
          const px = latSign * (halfW + 0.55);
          const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 9.2, 8), poleMat);
          mast.position.set(px, 4.6, 0);
          rig.add(mast);

          const arm = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.22, 0.26), poleMat);
          arm.position.set(px - latSign * 1.55, 9.1, 0);
          arm.rotation.z = latSign * 0.16;
          rig.add(arm);

          const lampHead = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.26, 0.9), this.floodBulbMat);
          lampHead.position.set(px - latSign * 3.0, 8.85, 0);
          lampHead.rotation.z = latSign * 0.35;
          rig.add(lampHead);

          const cone = new THREE.Mesh(new THREE.ConeGeometry(6.8, 9.2, 12, 1, true), this.floodConeMat);
          cone.position.set(px - latSign * 4.8, 4.4, 0);
          cone.rotation.z = latSign * -0.22;
          rig.add(cone);
        });

        const pool = new THREE.Mesh(new THREE.CircleGeometry(9.4, 18), this.floodPoolMat);
        pool.rotation.x = -Math.PI / 2;
        pool.position.set(0, 0.05, 0);
        rig.add(pool);

        this.floodlightGroup.add(rig);
      }
    }
  }

  /**
   * MÓNACO AÉREO: Floating Terraced Islands + Suspended Illuminated Skyscrapers
   * flanking the aerial corridors so the Commercial Airliner maneuvers between lit towers!
   */
  _buildMonacoSkyscrapersAndIslands() {
    const monacoGroup = new THREE.Group();
    this.circuitContentGroup.add(monacoGroup);

    const winTex = getSkyscraperWindowTexture();
    const towerMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: winTex,
      emissiveMap: winTex,
      emissive: 0xffffff,
      emissiveIntensity: 0.95,
      metalness: 0.65,
      roughness: 0.22
    });
    const trimMat = new THREE.MeshBasicMaterial({ color: 0xffc857 });
    const cyanTrimMat = new THREE.MeshBasicMaterial({ color: 0x00e5ff });
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x3b3342, roughness: 0.85, metalness: 0.1 });
    const grassMat = new THREE.MeshStandardMaterial({ color: 0x1e6b52, roughness: 0.65 });

    // Place pairs of suspended skyscrapers flanking Aerial Rings 0..6 and Rings 7..13
    this.rings.forEach((ring, idx) => {
      if (idx % 1 !== 0) return;
      const nextRing = this.rings[(idx + 1) % this.rings.length];
      const dir = new THREE.Vector3().subVectors(nextRing.pos, ring.pos).setY(0).normalize();
      const sideVec = new THREE.Vector3(-dir.z, 0, dir.x);

      // Alternate single & twin suspended skyscraper gates beside the flight path (±36m to ±48m safe clearance!)
      const sides = idx % 2 === 0 ? [-1, 1] : [idx % 4 === 1 ? 1 : -1];
      sides.forEach((sSign) => {
        const distOff = 38 + (idx % 3) * 7;
        const tx = ring.pos.x + sideVec.x * sSign * distOff;
        const tz = ring.pos.z + sideVec.z * sSign * distOff;
        const height = 78 + (idx % 4) * 24;
        const width = 14 + (idx % 3) * 4;

        const tower = new THREE.Group();
        tower.position.set(tx, ring.pos.y - 12, tz);

        const body = new THREE.Mesh(new THREE.BoxGeometry(width, height, width), towerMat);
        tower.add(body);

        // Illuminated Gold/Cyan Penthouse Crown & Helipad Ring
        const crown = new THREE.Mesh(new THREE.BoxGeometry(width + 1.2, 2.2, width + 1.2), sSign > 0 ? trimMat : cyanTrimMat);
        crown.position.y = height * 0.5 + 1.1;
        tower.add(crown);

        const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.6, 16, 8), trimMat);
        spire.position.y = height * 0.5 + 9;
        tower.add(spire);

        // Antigravity Floating Island / Thruster Base under Skyscraper
        const crag = new THREE.Mesh(new THREE.ConeGeometry(width * 0.92, 26, 7), rockMat);
        crag.rotation.x = Math.PI;
        crag.position.y = -height * 0.5 - 13;
        tower.add(crag);

        const thrusterRing = new THREE.Mesh(new THREE.TorusGeometry(width * 0.65, 0.5, 8, 20), cyanTrimMat);
        thrusterRing.rotation.x = Math.PI / 2;
        thrusterRing.position.y = -height * 0.5 - 2;
        tower.add(thrusterRing);

        monacoGroup.add(tower);
      });
    });

    // Floating Terraced Marina Islands beside F1 technical hairpins
    const islandSpots = [
      [125, 42, 240, 32],
      [-85, 48, 330, 28],
      [125, 52, 460, 30],
      [400, 56, 230, 34],
      [585, 55, 340, 30]
    ];
    islandSpots.forEach(([ix, iy, iz, rad]) => {
      const isl = new THREE.Group();
      isl.position.set(ix, iy, iz);

      const deck = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad * 0.88, 5, 9), grassMat);
      const rock = new THREE.Mesh(new THREE.ConeGeometry(rad * 0.9, 38, 8), rockMat);
      rock.rotation.x = Math.PI;
      rock.position.y = -21;

      const villa = new THREE.Mesh(new THREE.BoxGeometry(rad * 0.65, 22, rad * 0.65), towerMat);
      villa.position.y = 13.5;

      const neonRim = new THREE.Mesh(new THREE.TorusGeometry(rad * 1.02, 0.45, 8, 28), trimMat);
      neonRim.rotation.x = Math.PI / 2;
      neonRim.position.y = 2.2;

      isl.add(deck, rock, villa, neonRim);
      monacoGroup.add(isl);
    });
  }

  /**
   * AUTÓDROMO ESTELAR: 3D Procedural Aurora Borealis Shader Curtains + Neon Speed Arches
   */
  _buildStellarAuroraAndNeonGates() {
    const stellarGroup = new THREE.Group();
    this.circuitContentGroup.add(stellarGroup);

    // 1. Neon Hyper-Speed Arches along both long DRS tracks
    const neonMagenta = new THREE.MeshBasicMaterial({ color: 0xff2be2 });
    const neonCyan = new THREE.MeshBasicMaterial({ color: 0x00f7ff });

    for (const track of this.tracks) {
      const hw = track.halfWidth;
      for (let i = 36; i < track.samples.length - 28; i += 28) {
        const s = track.samples[i];
        const gate = new THREE.Group();
        gate.position.copy(s.pos);
        gate.lookAt(s.pos.clone().add(s.tangent));

        const arch = new THREE.Mesh(
          new THREE.TorusGeometry(hw + 1.2, 0.32, 10, 32, Math.PI),
          (i / 28) % 2 === 0 ? neonMagenta : neonCyan
        );
        gate.add(arch);
        stellarGroup.add(gate);
      }
    }

    // 2. 3D Undulating Aurora Borealis Curtains across the high-altitude sky!
    const auroraConfigs = [
      { pos: [260, 235, 1180], rotY: 0.25, width: 1150, height: 195, seed: 0.0 },
      { pos: [340, 260, 620], rotY: -0.45, width: 1050, height: 180, seed: 2.1 },
      { pos: [110, 225, -320], rotY: 0.35, width: 980, height: 175, seed: 4.3 }
    ];

    auroraConfigs.forEach((ac) => {
      const geo = new THREE.PlaneGeometry(ac.width, ac.height, 96, 16);
      const mat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: ac.seed }
        },
        vertexShader: `
          uniform float uTime;
          varying vec2 vUv;
          void main() {
            vUv = uv;
            vec3 p = position;
            float wave = sin(p.x * 0.012 + uTime * 0.9) * 32.0 + cos(p.x * 0.027 - uTime * 0.6) * 16.0;
            p.z += wave * (0.35 + uv.y * 0.65);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uTime;
          varying vec2 vUv;
          void main() {
            // Vertical fade at bottom & top of curtain + horizontal edge taper
            float vMask = smoothstep(0.0, 0.22, vUv.y) * smoothstep(1.0, 0.28, vUv.y);
            float hMask = smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.88, vUv.x);

            // Shimmering vertical aurora rays
            float rays = 0.55 + 0.45 * sin(vUv.x * 68.0 + uTime * 1.8) * cos(vUv.x * 31.0 - uTime * 1.1);
            vec3 emerald = vec3(0.05, 1.0, 0.62);
            vec3 cyan = vec3(0.0, 0.88, 1.0);
            vec3 violet = vec3(0.76, 0.22, 1.0);

            vec3 col = mix(emerald, cyan, smoothstep(0.15, 0.55, vUv.y));
            col = mix(col, violet, smoothstep(0.5, 0.92, vUv.y));

            float alpha = vMask * hMask * rays * 0.52;
            gl_FragColor = vec4(col, alpha);
          }
        `
      });

      const curtain = new THREE.Mesh(geo, mat);
      curtain.position.set(...ac.pos);
      curtain.rotation.y = ac.rotY;
      stellarGroup.add(curtain);
      this.auroraMaterials.push(mat);
    });
  }

  setStartGantryLights(redCount, lightsOut = false) {
    for (let i = 0; i < this.gantryPodMats.length; i++) {
      if (lightsOut) {
        this.gantryPodMats[i].color.setHex(0x160606);
      } else if (i < redCount) {
        this.gantryPodMats[i].color.setHex(0xff1515);
      } else {
        this.gantryPodMats[i].color.setHex(0x220707);
      }
    }
  }

  setQualityLevel(level = 'high') {
    this.qualityLevel = level;
    if (this.cloudMesh) {
      this.cloudMesh.count = level === 'medium' ? Math.floor(this.maxCloudPuffs * 0.48) : this.maxCloudPuffs;
    }
    if (this.floodConeMat && this.currentWeather) {
      const fl = this.currentWeather.floodlightLevel;
      this.floodConeMat.opacity = level === 'medium' ? 0.04 * fl : 0.085 * fl;
    }
  }

  applyWeather(preset) {
    this.currentWeather = preset;
    this.skyMat.uniforms.topColor.value.setHex(preset.skyTop);
    this.skyMat.uniforms.midColor.value.setHex(preset.skyMid);
    this.skyMat.uniforms.horizonColor.value.setHex(preset.skyHorizon);
    this.skyMat.uniforms.bottomColor.value.setHex(preset.skyBottom);
    this.skyMat.uniforms.sunColor.value.set(...preset.sunGlowColor);
    this.skyMat.uniforms.sunDir.value.set(...preset.sunDir).normalize();
    this.skyMat.uniforms.sunStrength.value = preset.nightMode ? 0.32 : 1.0;

    // On Stellar circuit, ensure stars stay softly visible even if switched off Night
    this.starMat.opacity = this.currentCircuitId === 'stellar'
      ? Math.max(0.65, preset.starOpacity)
      : preset.starOpacity;

    if (this.cloudMesh) {
      this.cloudMesh.material.color.setHex(preset.cloudColor);
      this.cloudMesh.material.emissive.setHex(preset.cloudEmissive);
      this.cloudMesh.material.emissiveIntensity = preset.cloudEmissiveIntensity;
    }

    if (this.floodlightGroup) {
      const fl = preset.floodlightLevel;
      this.floodlightGroup.visible = fl > 0.01;
      if (fl > 0.01) {
        this.floodBulbMat.color.setHex(preset.nightMode ? 0xffffff : 0xffdfa8);
        this.floodConeMat.opacity = (this.qualityLevel === 'medium' ? 0.04 : 0.085) * fl;
        this.floodPoolMat.opacity = 0.22 * fl;
      }
    }
  }

  _buildPortals(cfg) {
    const endA = this.tracks[0].samples[this.tracks[0].samples.length - 1];
    this._createPortal({
      id: 'launch_1',
      type: 'to_jet',
      pos: endA.pos.clone().add(new THREE.Vector3(0, 3.2, 2)),
      forward: endA.tangent.clone(),
      radius: 14.5,
      color: cfg.portalLaunchColor,
      accent: cfg.portalLaunchAccent
    });

    this._createPortal({
      id: 'land_1',
      type: 'to_f1',
      pos: new THREE.Vector3(...cfg.landPortal1.pos),
      forward: new THREE.Vector3(...cfg.landPortal1.forward),
      radius: 17.5,
      color: cfg.portalLandColor,
      accent: cfg.portalLandAccent,
      targetTrackId: 1,
      targetSampleIndex: cfg.landPortal1.targetSampleIndex
    });

    const endB = this.tracks[1].samples[this.tracks[1].samples.length - 1];
    this._createPortal({
      id: 'launch_2',
      type: 'to_jet',
      pos: endB.pos.clone().add(new THREE.Vector3(-1.5, 3.2, -2)),
      forward: endB.tangent.clone(),
      radius: 14.5,
      color: cfg.portalLaunchColor,
      accent: cfg.portalLaunchAccent
    });

    this._createPortal({
      id: 'land_2',
      type: 'to_f1',
      pos: new THREE.Vector3(...cfg.landPortal2.pos),
      forward: new THREE.Vector3(...cfg.landPortal2.forward),
      radius: 17.5,
      color: cfg.portalLandColor,
      accent: cfg.portalLandAccent,
      targetTrackId: 0,
      targetSampleIndex: cfg.landPortal2.targetSampleIndex
    });
  }

  _createPortal(cfg) {
    const portalGroup = new THREE.Group();
    portalGroup.position.copy(cfg.pos);
    portalGroup.lookAt(cfg.pos.clone().add(cfg.forward));

    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x1a2234,
      metalness: 0.86,
      roughness: 0.2
    });
    portalGroup.add(new THREE.Mesh(new THREE.TorusGeometry(cfg.radius, 0.85, 16, 48), frameMat));

    const innerRing1 = new THREE.Mesh(
      new THREE.TorusGeometry(cfg.radius - 1.15, 0.34, 12, 48),
      new THREE.MeshBasicMaterial({ color: cfg.color })
    );
    const innerRing2 = new THREE.Mesh(
      new THREE.TorusGeometry(cfg.radius - 2.3, 0.22, 10, 8),
      new THREE.MeshBasicMaterial({ color: cfg.accent })
    );
    portalGroup.add(innerRing1, innerRing2);

    const fieldMat = new THREE.MeshBasicMaterial({
      color: cfg.color,
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    portalGroup.add(new THREE.Mesh(new THREE.CircleGeometry(cfg.radius - 1.1, 40), fieldMat));

    this.circuitContentGroup.add(portalGroup);
    this.portals.push({
      ...cfg,
      group: portalGroup,
      innerRing1,
      innerRing2,
      fieldMat
    });
  }

  _buildNavigationRings(cfg) {
    const ringVecs = cfg.ringCoords.map((c) => new THREE.Vector3(...c));

    for (let i = 0; i < ringVecs.length; i++) {
      const pos = ringVecs[i];
      let nextPos;
      if (i === 6) {
        nextPos = new THREE.Vector3(...cfg.landPortal1.pos);
      } else if (i === ringVecs.length - 1) {
        nextPos = new THREE.Vector3(...cfg.landPortal2.pos);
      } else {
        nextPos = ringVecs[i + 1];
      }

      const rGroup = new THREE.Group();
      rGroup.position.copy(pos);
      rGroup.lookAt(nextPos);

      const coreMat = new THREE.MeshBasicMaterial({ color: 0xffd700 });
      const haloMat = new THREE.MeshBasicMaterial({
        color: cfg.portalLaunchColor,
        transparent: true,
        opacity: 0.44,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false
      });

      const mainTorus = new THREE.Mesh(new THREE.TorusGeometry(11.5, 0.42, 12, 40), coreMat);
      const outerSpin = new THREE.Mesh(new THREE.TorusGeometry(12.8, 0.22, 8, 6), haloMat);
      const innerGlow = new THREE.Mesh(new THREE.RingGeometry(9.8, 11.4, 36), haloMat);

      rGroup.add(mainTorus, outerSpin, innerGlow);
      this.circuitContentGroup.add(rGroup);

      this.rings.push({
        index: i,
        pos: pos.clone(),
        radius: 14.5,
        group: rGroup,
        coreMat,
        haloMat,
        outerSpin,
        collectedThisLap: false,
        burstTimer: 0
      });
    }
  }

  _buildMasterLapPath() {
    const waypoints = [];
    const sA = this.tracks[0].samples;
    for (let i = 26; i <= 240; i += 12) {
      waypoints.push(sA[i].pos.clone());
    }
    waypoints.push(this.portals[0].pos.clone());

    for (let r = 0; r <= 6; r++) {
      waypoints.push(this.rings[r].pos.clone());
    }
    waypoints.push(this.portals[1].pos.clone());

    const sB = this.tracks[1].samples;
    for (let i = 10; i <= 240; i += 12) {
      waypoints.push(sB[i].pos.clone());
    }
    waypoints.push(this.portals[2].pos.clone());

    for (let r = 7; r < this.rings.length; r++) {
      waypoints.push(this.rings[r].pos.clone());
    }
    waypoints.push(this.portals[3].pos.clone());

    for (let i = 12; i <= 22; i += 5) {
      waypoints.push(sA[i].pos.clone());
    }

    this.masterCurve = new THREE.CatmullRomCurve3(waypoints, true, 'centripetal', 0.45);
    this.totalCircuitLength = this.masterCurve.getLength();

    const N = 720;
    const pts = this.masterCurve.getSpacedPoints(N);
    this.masterSamples = [];
    const up = new THREE.Vector3(0, 1, 0);

    for (let i = 0; i < N; i++) {
      const prev = pts[(i - 1 + N) % N];
      const curr = pts[i];
      const next = pts[(i + 1) % N];

      const t1 = new THREE.Vector3().subVectors(curr, prev).normalize();
      const t2 = new THREE.Vector3().subVectors(next, curr).normalize();
      const tangent = new THREE.Vector3().addVectors(t1, t2).normalize();
      const left = new THREE.Vector3().crossVectors(up, tangent).normalize();

      const horiz1 = new THREE.Vector2(t1.x, t1.z).normalize();
      const horiz2 = new THREE.Vector2(t2.x, t2.z).normalize();
      const dot = THREE.MathUtils.clamp(horiz1.dot(horiz2), -1, 1);
      const curvature = Math.acos(dot) / (this.totalCircuitLength / N);

      this.masterSamples.push({
        index: i,
        u: i / N,
        dist: (i / N) * this.totalCircuitLength,
        pos: curr.clone(),
        tangent,
        left,
        curvature
      });
    }

    // Compute exact normalized U ranges for Aerial Flight Sectors 1 & 2!
    const uLaunch1 = this.computeLapFraction(this.portals[0].pos);
    const uLand1 = this.computeLapFraction(this.portals[1].pos);
    const uLaunch2 = this.computeLapFraction(this.portals[2].pos);
    const uLand2 = this.computeLapFraction(this.portals[3].pos);
    this.aerialURanges = [
      [uLaunch1 + 0.008, uLand1 - 0.008],
      [uLaunch2 + 0.008, uLand2 - 0.008]
    ];
  }

  isAerialU(u) {
    const w = ((u % 1) + 1) % 1;
    for (const [uStart, uEnd] of this.aerialURanges) {
      if (w >= uStart && w <= uEnd) return true;
    }
    return false;
  }

  sampleMasterPath(u) {
    const wrapped = ((u % 1) + 1) % 1;
    const N = this.masterSamples.length;
    const f = wrapped * N;
    const i0 = Math.floor(f) % N;
    const i1 = (i0 + 1) % N;
    const alpha = f - Math.floor(f);

    const s0 = this.masterSamples[i0];
    const s1 = this.masterSamples[i1];

    return {
      u: wrapped,
      pos: new THREE.Vector3().lerpVectors(s0.pos, s1.pos, alpha),
      tangent: new THREE.Vector3().lerpVectors(s0.tangent, s1.tangent, alpha).normalize(),
      left: new THREE.Vector3().lerpVectors(s0.left, s1.left, alpha).normalize(),
      curvature: THREE.MathUtils.lerp(s0.curvature, s1.curvature, alpha)
    };
  }

  computeLapFraction(worldPos) {
    let bestIdx = 0;
    let bestDistSq = Infinity;
    const N = this.masterSamples.length;
    for (let i = 0; i < N; i++) {
      const p = this.masterSamples[i].pos;
      const dx = worldPos.x - p.x;
      const dy = worldPos.y - p.y;
      const dz = worldPos.z - p.z;
      const dSq = dx * dx + dy * dy * 0.5 + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestIdx = i;
      }
    }
    return bestIdx / N;
  }

  _buildFloatingSceneryPylons() {
    const spireMat = new THREE.MeshStandardMaterial({
      color: 0x1e283b,
      metalness: 0.78,
      roughness: 0.25
    });
    const beaconMat = new THREE.MeshBasicMaterial({ color: this.circuitConfig.railColor });

    const coords = [
      [-95, 45, 180], [95, 52, 160], [-105, 62, 540], [180, 95, 920],
      [390, 95, 880], [635, 68, 520], [635, 62, 180], [160, 75, -210]
    ];

    coords.forEach(([x, y, z]) => {
      const spire = new THREE.Group();
      spire.position.set(x, y, z);

      const tower = new THREE.Mesh(new THREE.ConeGeometry(4.5, 44, 6), spireMat);
      const lowerCone = new THREE.Mesh(new THREE.ConeGeometry(4.5, 22, 6), spireMat);
      lowerCone.rotation.x = Math.PI;
      lowerCone.position.y = -33;

      const ring = new THREE.Mesh(new THREE.TorusGeometry(8.5, 0.35, 10, 24), beaconMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = -8;

      spire.add(tower, lowerCone, ring);
      this.circuitContentGroup.add(spire);
    });
  }

  resetLapCollectibles() {
    for (const r of this.rings) {
      r.collectedThisLap = false;
      r.coreMat.color.setHex(0xffd700);
      r.haloMat.color.setHex(this.circuitConfig.portalLaunchColor);
      r.haloMat.opacity = 0.44;
      r.group.scale.setScalar(1);
    }
  }

  findClosestTrackPoint(worldPos, preferredTrackId = null) {
    let best = null;
    let bestDistSq = Infinity;

    for (const track of this.tracks) {
      if (preferredTrackId !== null && track.id !== preferredTrackId) continue;
      for (const sample of track.samples) {
        const dx = worldPos.x - sample.pos.x;
        const dy = worldPos.y - sample.pos.y;
        const dz = worldPos.z - sample.pos.z;
        const dSq = dx * dx + dy * dy * 1.5 + dz * dz;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          best = { track, sample, distSq: dSq, dist: Math.sqrt(dSq) };
        }
      }
    }
    return best;
  }

  /**
   * Finds the exact closest safe asphalt checkpoint for F1 respawn
   * (clamped away from ramp tips so the car always spawns cleanly on solid asphalt).
   */
  findNearestRespawnTrackSample(worldPos, preferredTrackId = null) {
    let best = null;
    let bestDistSq = Infinity;

    const scanTracks = (trackFilter) => {
      for (const track of this.tracks) {
        if (trackFilter !== null && track.id !== trackFilter) continue;
        const minIdx = 6;
        const maxIdx = Math.max(minIdx, track.samples.length - 14);
        for (let i = minIdx; i <= maxIdx; i++) {
          const sample = track.samples[i];
          const dx = worldPos.x - sample.pos.x;
          const dy = worldPos.y - sample.pos.y;
          const dz = worldPos.z - sample.pos.z;
          const dSq = dx * dx + dy * dy * 0.75 + dz * dz;
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            best = { track, sample, distSq: dSq, dist: Math.sqrt(dSq) };
          }
        }
      }
    };

    if (preferredTrackId !== null) scanTracks(preferredTrackId);
    if (!best) scanTracks(null);
    return best;
  }

  /**
   * Finds the closest point along the master closed circuit path (optionally restricted
   * to aerial flight corridors for exact Airliner respawn).
   */
  findClosestMasterSample(worldPos, aerialOnly = false) {
    let best = null;
    let bestDistSq = Infinity;

    for (let i = 0; i < this.masterSamples.length; i++) {
      const sample = this.masterSamples[i];
      if (aerialOnly && !this.isAerialU(sample.u)) continue;
      const dx = worldPos.x - sample.pos.x;
      const dy = worldPos.y - sample.pos.y;
      const dz = worldPos.z - sample.pos.z;
      const dSq = dx * dx + dy * dy * 0.65 + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = { sample, distSq: dSq, dist: Math.sqrt(dSq) };
      }
    }
    return best;
  }

  update(dt) {
    this.animTime += dt;

    for (const p of this.portals) {
      p.innerRing1.rotation.z += dt * 1.4;
      p.innerRing2.rotation.z -= dt * 2.2;
      p.fieldMat.opacity = 0.18 + Math.sin(this.animTime * 4.5) * 0.06;
    }

    for (const r of this.rings) {
      r.outerSpin.rotation.z += dt * 1.8;
      if (r.burstTimer > 0) {
        r.burstTimer = Math.max(0, r.burstTimer - dt);
        const s = 1 + (1 - r.burstTimer / 0.4) * 0.35;
        r.group.scale.setScalar(s);
      } else if (!r.collectedThisLap) {
        const pulse = 1 + Math.sin(this.animTime * 3.5 + r.index) * 0.035;
        r.group.scale.setScalar(pulse);
      }
    }

    for (const mat of this.auroraMaterials) {
      mat.uniforms.uTime.value += dt;
    }
  }
}
