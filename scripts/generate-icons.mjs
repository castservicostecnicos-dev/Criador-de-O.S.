import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const publicDir = path.resolve(process.cwd(), 'public');
fs.mkdirSync(publicDir, { recursive: true });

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

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function renderIcon(size, { maskable = false, rounded = false } = {}) {
  const raw = Buffer.alloc(size * (size * 4 + 1));
  const cx = size / 2;
  const cy = maskable ? size * 0.48 : size * 0.46;
  const scale = maskable ? 0.68 : 0.82;

  const rOuter = size * 0.28 * scale;
  const rOuterThick = size * 0.08 * scale;
  const rMid = size * 0.155 * scale;
  const rMidThick = size * 0.042 * scale;
  const rDot = size * 0.058 * scale;

  const crossInner = size * 0.21 * scale;
  const crossOuter = size * 0.35 * scale;
  const crossHalf = size * 0.017 * scale;

  const barW = size * 0.52 * scale;
  const barH = size * 0.085 * scale;
  const barY = cy + rOuter + size * 0.085 * scale;

  const cornerR = rounded ? size * 0.18 : 0;

  // Anti-aliased helper
  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0; // filter none
    for (let x = 0; x < size; x++) {
      let r = 10, g = 10, b = 10, a = 255;

      // Optional rounded corners transparency
      if (cornerR > 0) {
        const dxC = Math.max(cornerR - x, x - (size - 1 - cornerR), 0);
        const dyC = Math.max(cornerR - y, y - (size - 1 - cornerR), 0);
        const dC = Math.hypot(dxC, dyC);
        if (dC > cornerR) {
          a = 0;
        }
      }

      if (a > 0) {
        const px = x + 0.5;
        const py = y + 0.5;
        const dx = px - cx;
        const dy = py - cy;
        const dist = Math.hypot(dx, dy);

        // Subtle navy-black inner frame for non-maskable icons
        if (!maskable) {
          const margin = size * 0.055;
          const border = Math.max(1.5, size * 0.012);
          if (
            (px >= margin && px <= size - margin && py >= margin && py <= size - margin) &&
            (px <= margin + border || px >= size - margin - border || py <= margin + border || py >= size - margin - border)
          ) {
            r = 15; g = 41; b = 66; // #0F2942
          }
        }

        // Crosshair lines (white)
        const inVert = Math.abs(dx) <= crossHalf && Math.abs(dy) >= crossInner && Math.abs(dy) <= crossOuter;
        const inHorz = Math.abs(dy) <= crossHalf && Math.abs(dx) >= crossInner && Math.abs(dx) <= crossOuter;
        if (inVert || inHorz) {
          r = 255; g = 255; b = 255;
        }

        // Outer red target ring (#D91B23)
        if (Math.abs(dist - rOuter) <= rOuterThick / 2) {
          r = 217; g = 27; b = 35;
        }

        // Mid white ring
        if (Math.abs(dist - rMid) <= rMidThick / 2) {
          r = 255; g = 255; b = 255;
        }

        // Center red dot
        if (dist <= rDot) {
          r = 217; g = 27; b = 35;
        }

        // Bottom accent red stripe representing the RELATÓRIO TÉCNICO band
        if (py >= barY && py <= barY + barH && Math.abs(dx) <= barW / 2) {
          r = 217; g = 27; b = 35;
        }
      }

      const idx = rowStart + 1 + x * 4;
      raw[idx] = r;
      raw[idx + 1] = g;
      raw[idx + 2] = b;
      raw[idx + 3] = a;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([sig, pngChunk('IHDR', ihdr), pngChunk('IDAT', compressed), pngChunk('IEND', Buffer.alloc(0))]);
}

fs.writeFileSync(path.join(publicDir, 'pwa-192x192.png'), renderIcon(192));
fs.writeFileSync(path.join(publicDir, 'pwa-512x512.png'), renderIcon(512));
fs.writeFileSync(path.join(publicDir, 'pwa-maskable-512x512.png'), renderIcon(512, { maskable: true }));
fs.writeFileSync(path.join(publicDir, 'apple-touch-icon.png'), renderIcon(180));
fs.writeFileSync(path.join(publicDir, 'favicon.ico'), renderIcon(64));

console.log('PWA icons generated in public/');
