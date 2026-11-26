import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const assetsDir = path.join(rootDir, 'assets');
fs.mkdirSync(assetsDir, { recursive: true });

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePNG(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0; // filter none
    rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  }
  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    sig,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0))
  ]);
}

function renderAeroGPIcon(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const s = size;

  const blendPixel = (x, y, r, g, b, a) => {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || ix >= s || iy < 0 || iy >= s || a <= 0) return;
    const idx = (iy * s + ix) * 4;
    const alpha = Math.min(1, a);
    const inv = 1 - alpha;
    rgba[idx] = Math.round(rgba[idx] * inv + r * alpha);
    rgba[idx + 1] = Math.round(rgba[idx + 1] * inv + g * alpha);
    rgba[idx + 2] = Math.round(rgba[idx + 2] * inv + b * alpha);
    rgba[idx + 3] = 255;
  };

  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      // Normalized coordinates [-1, 1]
      const nx = (x / (s - 1)) * 2 - 1;
      const ny = (y / (s - 1)) * 2 - 1;
      const distCenter = Math.hypot(nx, ny);

      // 1. Deep Royal Midnight Radial Gradient
      const gT = Math.min(1, Math.hypot(nx, ny + 0.25) / 1.35);
      let r = 20 * (1 - gT) + 5 * gT;
      let g = 42 * (1 - gT) + 8 * gT;
      let b = 88 * (1 - gT) + 18 * gT;

      const idx = (y * s + x) * 4;
      rgba[idx] = Math.round(r);
      rgba[idx + 1] = Math.round(g);
      rgba[idx + 2] = Math.round(b);
      rgba[idx + 3] = 255;

      // 2. Glowing Antigravity Portal Ring (Cyan -> Gold gradient)
      const ringDist = Math.abs(distCenter - 0.77);
      if (ringDist < 0.045) {
        const ringAlpha = 1 - ringDist / 0.045;
        const grad = (nx + ny + 2) * 0.25;
        blendPixel(x, y, 0 * (1 - grad) + 245 * grad, 236 * (1 - grad) + 197 * grad, 255 * (1 - grad) + 66 * grad, ringAlpha * 0.95);
      }

      // 3. Commercial Airliner Silhouette (Upper center, tilted -20 deg)
      const ax = nx;
      const ay = ny + 0.24;
      const cosA = Math.cos(0.35);
      const sinA = Math.sin(0.35);
      const rx = ax * cosA - ay * sinA;
      const ry = ax * sinA + ay * cosA;

      // Fuselage
      const inFuselage = Math.abs(rx) < 0.055 * (1 - Math.max(0, -ry - 0.25) * 2.2) && ry > -0.44 && ry < 0.36;
      // Swept wings
      const wingY = Math.abs(rx) * 0.48 - 0.05;
      const inWings = Math.abs(rx) < 0.52 && Math.abs(ry - wingY) < (0.075 - Math.abs(rx) * 0.075);
      // Tail stabilizer
      const tailY = 0.27 + Math.abs(rx) * 0.32;
      const inTail = Math.abs(rx) < 0.19 && Math.abs(ry - tailY) < 0.045;
      // Under-wing turbofan engines
      const inEngines = (Math.abs(Math.abs(rx) - 0.19) < 0.042 && Math.abs(ry - 0.05) < 0.075);

      if (inEngines) {
        blendPixel(x, y, 220, 0, 0, 1);
      } else if (inWings) {
        blendPixel(x, y, 228, 240, 252, 1);
      } else if (inTail) {
        blendPixel(x, y, 245, 197, 66, 1);
      }
      if (inFuselage) {
        blendPixel(x, y, 255, 255, 255, 1);
        if (ry > -0.32 && ry < -0.24 && Math.abs(rx) < 0.036) {
          blendPixel(x, y, 10, 22, 46, 1); // Cockpit windshield
        }
      }

      // 4. Formula 1 Car Silhouette (Lower half)
      const fx = nx;
      const fy = ny - 0.38;
      // Wide Pirelli tires with Gold stripe
      const inLeftTire = fx > -0.50 && fx < -0.34 && fy > -0.14 && fy < 0.14;
      const inRightTire = fx > 0.34 && fx < 0.50 && fy > -0.14 && fy < 0.14;
      // Front Wing
      const inWing = Math.abs(fx) < 0.54 && fy > 0.12 && fy < 0.22;
      const inWingStripe = Math.abs(fx) < 0.48 && fy > 0.155 && fy < 0.185;
      // Red F1 Nose & Sidepods
      const inNose = Math.abs(fx) < 0.125 && fy > -0.22 && fy < 0.15;
      const inPods = Math.abs(fx) < 0.30 && fy > -0.06 && fy < 0.11;
      // Cyan Visor & Halo
      const inVisor = Math.hypot(fx, fy + 0.08) < 0.055;

      if (inLeftTire || inRightTire) {
        blendPixel(x, y, 22, 26, 34, 1);
        if (Math.abs(Math.abs(fx) - 0.42) < 0.025 && Math.abs(fy) < 0.11) {
          blendPixel(x, y, 245, 197, 66, 0.9);
        }
      }
      if (inPods || inNose) {
        blendPixel(x, y, 220, 14, 14, 1);
      }
      if (inVisor) {
        blendPixel(x, y, 0, 232, 255, 1);
      }
      if (inWing) {
        blendPixel(x, y, 20, 24, 34, 1);
      }
      if (inWingStripe) {
        blendPixel(x, y, 245, 197, 66, 1);
      }
    }
  }

  return encodePNG(size, size, rgba);
}

fs.writeFileSync(path.join(assetsDir, 'apple-touch-icon.png'), renderAeroGPIcon(180));
fs.writeFileSync(path.join(assetsDir, 'icon-512.png'), renderAeroGPIcon(512));
console.log('✅ Generated assets/apple-touch-icon.png (180x180) and assets/icon-512.png (512x512)');
