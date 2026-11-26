import * as THREE from 'three';

const cache = new Map();

/**
 * High-detail woven carbon fiber diffuse & bump map
 */
export function getCarbonTexture() {
  if (cache.has('carbon')) return cache.get('carbon');

  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#14161a';
  ctx.fillRect(0, 0, size, size);

  const cell = 16;
  for (let y = 0; y < size; y += cell) {
    for (let x = 0; x < size; x += cell) {
      const alt = ((x + y) / cell) % 2 === 0;
      const grad = ctx.createLinearGradient(x, y, x + cell, y + cell);
      if (alt) {
        grad.addColorStop(0, '#2a2e36');
        grad.addColorStop(0.5, '#1a1d23');
        grad.addColorStop(1, '#0e1014');
      } else {
        grad.addColorStop(0, '#101217');
        grad.addColorStop(0.5, '#262a32');
        grad.addColorStop(1, '#181b20');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(x + 0.5, y + 0.5, cell - 1, cell - 1);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  tex.colorSpace = THREE.SRGBColorSpace;
  cache.set('carbon', tex);
  return tex;
}

/**
 * Pirelli-style sidewall ring texture for wide F1 slick tires
 */
export function getTireSidewallTexture(stripeColor, compoundLabel = 'SOFT') {
  const key = `tire_${stripeColor}_${compoundLabel}`;
  if (cache.has(key)) return cache.get(key);

  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const cx = size / 2;
  const cy = size / 2;

  ctx.fillStyle = '#141518';
  ctx.fillRect(0, 0, size, size);

  // Subtle rubber radial rings
  for (let r = 90; r < 245; r += 8) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = r % 16 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // Iconic colored Pirelli compound arcs
  ctx.lineWidth = 15;
  ctx.strokeStyle = stripeColor;
  ctx.lineCap = 'round';

  ctx.beginPath();
  ctx.arc(cx, cy, 186, -0.58 * Math.PI, 0.08 * Math.PI);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, 186, 0.42 * Math.PI, 1.08 * Math.PI);
  ctx.stroke();

  // Inner thin white ring
  ctx.beginPath();
  ctx.arc(cx, cy, 152, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Text arcs
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = stripeColor;
  ctx.font = '900 26px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('P ZERO', 0, -206);
  ctx.rotate(Math.PI);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(compoundLabel, 0, -206);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cache.set(key, tex);
  return tex;
}

/**
 * Driver helmet visor banner + suit chest badge texture
 */
export function getPilotDecalTexture(pilot, team) {
  const key = `pilot_decal_${pilot.id}_${team.id}`;
  if (cache.has(key)) return cache.get(key);

  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  // Background in team primary
  ctx.fillStyle = team.secondary;
  ctx.fillRect(0, 0, 1024, 256);

  // Top & bottom team accent bars
  ctx.fillStyle = team.primary;
  ctx.fillRect(0, 0, 1024, 54);
  ctx.fillStyle = team.accent1;
  ctx.fillRect(0, 206, 1024, 50);

  // Diagonal speed slashes
  ctx.fillStyle = team.accent2;
  ctx.beginPath();
  ctx.moveTo(80, 54);
  ctx.lineTo(135, 54);
  ctx.lineTo(95, 206);
  ctx.lineTo(40, 206);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(900, 54);
  ctx.lineTo(955, 54);
  ctx.lineTo(915, 206);
  ctx.lineTo(860, 206);
  ctx.closePath();
  ctx.fill();

  // Pilot Full Name & Number
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 58px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${pilot.name.toUpperCase()}  #${pilot.number}`, 512, 132);

  // Team code on top strip
  ctx.fillStyle = team.id === 'mercedes' && team.primary === '#cfd6de' ? '#111' : '#ffffff';
  ctx.font = '800 28px "Segoe UI", Arial, sans-serif';
  ctx.fillText(`${team.name.toUpperCase()} // OFFICIAL DRIVER`, 512, 28);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cache.set(key, tex);
  return tex;
}

/**
 * Driver number plate for F1 nosecone & chassis
 */
export function getNumberPlateTexture(pilot, team) {
  const key = `numplate_${pilot.id}_${team.id}`;
  if (cache.has(key)) return cache.get(key);

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = team.noseColor;
  ctx.fillRect(0, 0, 512, 512);

  // Racing stripe along center
  ctx.fillStyle = team.accent1;
  ctx.fillRect(0, 56, 512, 34);
  ctx.fillStyle = team.accent2;
  ctx.fillRect(0, 90, 512, 18);

  // Contrasting number circle/shield
  const isLightNose = team.id === 'redbull' || team.id === 'mercedes' || team.id === 'mclaren';
  ctx.fillStyle = isLightNose ? '#101318' : '#ffffff';
  ctx.beginPath();
  ctx.roundRect(116, 150, 280, 220, 36);
  ctx.fill();

  ctx.strokeStyle = team.accent1;
  ctx.lineWidth = 12;
  ctx.stroke();

  ctx.fillStyle = isLightNose ? '#ffffff' : '#111216';
  ctx.font = 'italic 900 148px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(pilot.number, 250, 265);

  ctx.fillStyle = isLightNose ? '#111216' : '#ffffff';
  ctx.font = '800 32px "Segoe UI", Arial, sans-serif';
  ctx.fillText(team.code, 256, 435);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cache.set(key, tex);
  return tex;
}

/**
 * Commercial Airliner (Boeing 787 / Airbus A350) Fuselage Livery + Illuminated Windows
 * Returns { map, emissiveMap }
 */
export function getAirlinerFuselageTextures(team, pilot) {
  const key = `airliner_fuselage_${team.id}_${pilot.id}`;
  if (cache.has(key)) return cache.get(key);

  const w = 2048;
  const h = 1024;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  const emCanvas = document.createElement('canvas');
  emCanvas.width = w;
  emCanvas.height = h;
  const emCtx = emCanvas.getContext('2d');
  emCtx.fillStyle = '#000000';
  emCtx.fillRect(0, 0, w, h);

  // Cylinder UV wraps horizontally around circumference (U: 0..1 around hull, V: 0..1 tail to nose)
  // Wait: CylinderGeometry has U = angle around circumference (0 = back/top depending on rotation), V = height along cylinder!
  // Let's orient cylinder along Z: top of fuselage corresponds to U around 0.5 (or 0.0/1.0) and sides at U = 0.25 and U = 0.75!
  // Let's check Three.js CylinderGeometry UV mapping:
  // theta goes 0 .. 2*PI around Y axis: x = sin(theta), z = cos(theta).
  // When cylinder is rotated `rotation.x = Math.PI / 2`:
  // Local +Y becomes +Z (or -Z). Local +Z becomes -Y (or +Y).
  // Specifically, with `geo.rotateX(-Math.PI / 2)`:
  // Local (x, y, z) -> (x, z, -y):
  // theta = 0: sin(0)=0, cos(0)=1 -> (0, +1, -y) => TOP of fuselage is U = 0 and U = 1!
  // theta = PI: sin(PI)=0, cos(PI)=-1 -> (0, -1, -y) => BELLY of fuselage is U = 0.5!
  // theta = PI/2: x = +1 (Right side) => U = 0.25!
  // theta = 3*PI/2: x = -1 (Left side) => U = 0.75!
  // Let's paint symmetrically around U = 0.5 (belly) and U = 0.0 / 1.0 (crown/top)!

  // Fill upper crown (primary team color) everywhere first
  ctx.fillStyle = team.airlinerUpper;
  ctx.fillRect(0, 0, w, h);

  // Belly band centered at U = 0.5 (from U = 0.34 to U = 0.66)
  const bellyLeft = w * 0.33;
  const bellyWidth = w * 0.34;
  ctx.fillStyle = team.airlinerBelly;
  ctx.fillRect(bellyLeft, 0, bellyWidth, h);

  // Cheatline stripes separating crown & belly on RIGHT side (around U = 0.33) and LEFT side (around U = 0.67)
  const stripeW1 = 22;
  const stripeW2 = 12;

  // Right cheatlines
  ctx.fillStyle = team.accent1;
  ctx.fillRect(bellyLeft - stripeW1, 0, stripeW1, h);
  ctx.fillStyle = team.accent2;
  ctx.fillRect(bellyLeft - stripeW1 - stripeW2 - 4, 0, stripeW2, h);

  // Left cheatlines
  const bellyRight = bellyLeft + bellyWidth;
  ctx.fillStyle = team.accent1;
  ctx.fillRect(bellyRight, 0, stripeW1, h);
  ctx.fillStyle = team.accent2;
  ctx.fillRect(bellyRight + stripeW1 + 4, 0, stripeW2, h);

  // Subtle dorsal racing stripe along very top (U = 0 and U = 1)
  ctx.fillStyle = team.accent1;
  ctx.fillRect(0, 0, 14, h);
  ctx.fillRect(w - 14, 0, 14, h);

  // Illuminated cabin windows row along Right side (U = 0.24) and Left side (U = 0.76)
  // V goes from 0 (rear) to 1 (front) -> in canvas Y, y=0 is V=1, y=h is V=0
  const winRightX = Math.round(w * 0.235);
  const winLeftX = Math.round(w * 0.765);

  // Draw 34 oval Boeing 787 / Airbus A350 passenger windows along fuselage
  const numWindows = 34;
  const startY = Math.round(h * 0.14);
  const endY = Math.round(h * 0.86);
  const stepY = (endY - startY) / numWindows;

  for (let i = 0; i < numWindows; i++) {
    // Skip door gaps at i === 8 and i === 25 for realistic airliner cabin doors!
    const wy = startY + i * stepY;
    if (i === 8 || i === 25) {
      // Draw passenger cabin door outline
      [winRightX, winLeftX].forEach((wx) => {
        ctx.strokeStyle = 'rgba(255,255,255,0.55)';
        ctx.lineWidth = 3;
        ctx.strokeRect(wx - 18, wy - 6, 36, stepY * 1.35);
      });
      continue;
    }

    [winRightX, winLeftX].forEach((wx) => {
      // Window bezel
      ctx.fillStyle = '#091322';
      ctx.beginPath();
      ctx.roundRect(wx - 9, wy, 18, 12, 5);
      ctx.fill();

      // Warm/cyan illuminated cabin interior glow
      const warmWindow = (i * 7) % 5 !== 0;
      const glowColor = warmWindow ? '#ffe9b8' : '#9beeff';
      ctx.fillStyle = glowColor;
      ctx.beginPath();
      ctx.roundRect(wx - 6.5, wy + 2, 13, 8, 3.5);
      ctx.fill();

      emCtx.fillStyle = glowColor;
      emCtx.beginPath();
      emCtx.roundRect(wx - 7, wy + 1.5, 14, 9, 4);
      emCtx.fill();
    });
  }

  // Team title painted along upper fuselage sides (rotated along fuselage length)
  const isSarayEdition = team.id === 'saray_gp';
  const drawSideTitle = (cx, flipRot) => {
    ctx.save();
    ctx.translate(cx, h * 0.5);
    ctx.rotate(flipRot ? Math.PI / 2 : -Math.PI / 2);
    ctx.fillStyle = isSarayEdition ? '#f5c542' : '#ffffff';
    ctx.font = '900 46px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    const headline = isSarayEdition
      ? `★ SARAY GP EDITION ★  //  ${pilot.shortName} #${pilot.number}`
      : `${team.name.toUpperCase()}  //  ${pilot.shortName} #${pilot.number}`;
    ctx.fillText(headline, 0, 0);
    ctx.restore();
  };

  drawSideTitle(w * 0.155, false);
  drawSideTitle(w * 0.845, true);

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const emissiveMap = new THREE.CanvasTexture(emCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;

  const pair = { map, emissiveMap };
  cache.set(key, pair);
  return pair;
}

/**
 * Tail fin (Vertical Stabilizer) custom F1 Team Livery Texture
 */
export function getTailFinTexture(team, pilot) {
  const key = `tailfin_${team.id}_${pilot.id}`;
  if (cache.has(key)) return cache.get(key);

  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = team.primary;
  ctx.fillRect(0, 0, size, size);

  // Bold aerodynamic diagonal stripes
  ctx.fillStyle = team.accent1;
  ctx.beginPath();
  ctx.moveTo(0, size * 0.72);
  ctx.lineTo(size, size * 0.22);
  ctx.lineTo(size, size * 0.36);
  ctx.lineTo(0, size * 0.86);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = team.accent2;
  ctx.beginPath();
  ctx.moveTo(0, size * 0.88);
  ctx.lineTo(size, size * 0.38);
  ctx.lineTo(size, size * 0.46);
  ctx.lineTo(0, size * 0.96);
  ctx.closePath();
  ctx.fill();

  // Team code & driver number emblem
  ctx.fillStyle = team.id === 'saray_gp' ? '#f5c542' : '#ffffff';
  ctx.font = team.id === 'saray_gp'
    ? 'italic 900 68px "Segoe UI", Arial, sans-serif'
    : 'italic 900 92px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(team.id === 'saray_gp' ? 'SARAY GP' : team.code, size * 0.52, size * 0.34);

  ctx.fillStyle = team.id === 'saray_gp' ? '#ffffff' : team.accent1;
  ctx.font = '900 52px "Segoe UI", Arial, sans-serif';
  ctx.fillText(`#${pilot.number}`, size * 0.52, size * 0.5);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cache.set(key, tex);
  return tex;
}

/**
 * Rear & Front Wing Wordmark Texture (displays "SARAY GP" in Gold/White or Team Name)
 */
export function getWingWordmarkTexture(team) {
  const key = `wing_wordmark_${team.id}`;
  if (cache.has(key)) return cache.get(key);

  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  const isSaray = team.id === 'saray_gp';
  ctx.fillStyle = isSaray ? '#08142e' : (team.accent1 === '#14161b' ? '#ff8000' : team.wingColor);
  ctx.fillRect(0, 0, 1024, 256);

  // Top & bottom trim bars
  ctx.fillStyle = isSaray ? '#f5c542' : team.accent1;
  ctx.fillRect(0, 0, 1024, 24);
  ctx.fillStyle = team.accent2;
  ctx.fillRect(0, 232, 1024, 24);

  ctx.fillStyle = isSaray ? '#f5c542' : '#ffffff';
  ctx.font = 'italic 900 112px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(team.wingWordmark || team.shortName, 512, 132);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cache.set(key, tex);
  return tex;
}

/**
 * Floating F1 Track Asphalt + Classic Red/White Curbs (Pianos) Texture
 */
export function getTrackAsphaltTexture() {
  if (cache.has('track_asphalt')) return cache.get('track_asphalt');

  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // U across road width (0..1), V along track length (0..1)
  // Curbs occupy 0..0.085 and 0.915..1.0
  ctx.fillStyle = '#1b1e25';
  ctx.fillRect(0, 0, w, h);

  // Subtle asphalt aggregate noise
  for (let i = 0; i < 9000; i++) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    const shade = 20 + Math.floor(Math.random() * 24);
    ctx.fillStyle = `rgb(${shade},${shade + 2},${shade + 6})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Darker rubberized racing groove near center
  const groove = ctx.createLinearGradient(w * 0.2, 0, w * 0.8, 0);
  groove.addColorStop(0, 'rgba(0,0,0,0)');
  groove.addColorStop(0.5, 'rgba(8,10,14,0.45)');
  groove.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = groove;
  ctx.fillRect(w * 0.2, 0, w * 0.6, h);

  // Classic Red & White F1 Curbs (Pianos) on left and right borders
  const curbW = Math.round(w * 0.085);
  const numBlocks = 8;
  const blockH = h / numBlocks;
  for (let i = 0; i < numBlocks; i++) {
    const isRed = i % 2 === 0;
    ctx.fillStyle = isRed ? '#e11414' : '#f4f6fa';
    ctx.fillRect(0, i * blockH, curbW, blockH);
    ctx.fillRect(w - curbW, i * blockH, curbW, blockH);

    // Serrated curb bevel shadow
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(0, i * blockH, curbW, 4);
    ctx.fillRect(w - curbW, i * blockH, curbW, 4);
  }

  // Crisp white track limit lines inside curbs
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(curbW + 4, 0, 10, h);
  ctx.fillRect(w - curbW - 14, 0, 10, h);

  // Subtle dashed center telemetry line
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  for (let i = 0; i < 4; i++) {
    ctx.fillRect(w / 2 - 3, i * (h / 4) + 18, 6, h / 8);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  cache.set('track_asphalt', tex);
  return tex;
}

/**
 * Floating 3D Pilot Nameplate Hologram Texture for Hangar
 */
export function getHangarNameplateTexture(pilot, team) {
  const key = `hangar_plate_${pilot.id}_${team.id}`;
  if (cache.has(key)) return cache.get(key);

  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');

  ctx.clearRect(0, 0, 768, 192);

  // Dark glass rounded pill
  ctx.fillStyle = 'rgba(10, 14, 24, 0.86)';
  ctx.beginPath();
  ctx.roundRect(12, 16, 744, 160, 24);
  ctx.fill();

  ctx.strokeStyle = team.accent1;
  ctx.lineWidth = 5;
  ctx.stroke();

  // Left team color bar
  ctx.fillStyle = team.primary;
  ctx.beginPath();
  ctx.roundRect(28, 34, 20, 124, 8);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 44px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(pilot.name.toUpperCase(), 70, 92);

  ctx.fillStyle = team.accent1 === '#14161b' ? '#ff8000' : team.accent1;
  ctx.font = '800 26px "Segoe UI", Arial, sans-serif';
  ctx.fillText(`#${pilot.number}  •  ${team.name.toUpperCase()}`, 70, 140);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cache.set(key, tex);
  return tex;
}
