/* ============================================================================
   png.js: the small PNG reader and writer the logo tools use (CR-0022).
   No dependency: Node's zlib only. Reads 8-bit, non-interlaced PNGs of colour
   type 0 (grey), 2 (RGB), 4 (grey + alpha) and 6 (RGBA) into RGBA pixels;
   writes RGBA pixels as the smallest of grey + alpha (when every pixel is
   grey) or RGBA, with no chunk but IHDR, IDAT and IEND (no metadata).
   ========================================================================== */
'use strict';
const zlib = require('zlib');

const SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/* CRC-32 of a chunk's type and data, as PNG needs it */
const CRC_TABLE = (() => { const t = new Int32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c; } return t; })();
function crc32(buf) { let c = -1; for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8); return (c ^ -1) >>> 0; }

/** { width, height, colourType, rgba: Buffer (width * height * 4) } of a PNG file's bytes. */
function decode(bytes) {
  const b = Buffer.from(bytes);
  if (!b.subarray(0, 8).equals(SIG)) throw new Error('not a PNG');
  let p = 8, w = 0, h = 0, depth = 0, ct = -1, il = 0; const idat = [];
  while (p < b.length) {
    const len = b.readUInt32BE(p), type = b.toString('latin1', p + 4, p + 8), d = b.subarray(p + 8, p + 8 + len);
    if (type === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); depth = d[8]; ct = d[9]; il = d[12]; }
    else if (type === 'IDAT') idat.push(d);
    else if (type === 'IEND') break;
    p += 12 + len;
  }
  const bpp = { 0: 1, 2: 3, 4: 2, 6: 4 }[ct];
  if (depth !== 8 || !bpp || il !== 0) throw new Error('only 8-bit, non-interlaced grey, RGB, grey + alpha or RGBA PNGs are read here');
  const raw = zlib.inflateSync(Buffer.concat(idat)), stride = w * bpp, rgba = Buffer.alloc(w * h * 4);
  let prev = Buffer.alloc(stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)), cur = Buffer.alloc(stride);
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? cur[x - bpp] : 0, up = prev[x], c = x >= bpp ? prev[x - bpp] : 0;
      let v = line[x];
      if (f === 1) v += a; else if (f === 2) v += up; else if (f === 3) v += (a + up) >> 1;
      else if (f === 4) { const pp = a + up - c, pa = Math.abs(pp - a), pb = Math.abs(pp - up), pc = Math.abs(pp - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? up : c; }
      cur[x] = v & 0xff;
    }
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4, s = x * bpp;
      if (ct === 0) { rgba[o] = rgba[o + 1] = rgba[o + 2] = cur[s]; rgba[o + 3] = 255; }
      else if (ct === 4) { rgba[o] = rgba[o + 1] = rgba[o + 2] = cur[s]; rgba[o + 3] = cur[s + 1]; }
      else if (ct === 2) { rgba[o] = cur[s]; rgba[o + 1] = cur[s + 1]; rgba[o + 2] = cur[s + 2]; rgba[o + 3] = 255; }
      else { cur.copy(rgba, o, s, s + 4); }
    }
    prev = cur;
  }
  return { width: w, height: h, colourType: ct, rgba };
}

function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

/** PNG bytes of RGBA pixels: grey + alpha when every pixel is grey, else RGBA; each row's filter the one of least sum. */
function encode(width, height, rgba) {
  let grey = true;
  for (let i = 0; i < width * height && grey; i++) { const o = i * 4; if (rgba[o] !== rgba[o + 1] || rgba[o] !== rgba[o + 2]) grey = false; }
  const bpp = grey ? 2 : 4, stride = width * bpp, out = Buffer.alloc(height * (stride + 1));
  let prev = Buffer.alloc(stride);
  for (let y = 0; y < height; y++) {
    const cur = Buffer.alloc(stride);
    for (let x = 0; x < width; x++) { const o = (y * width + x) * 4, s = x * bpp; if (grey) { cur[s] = rgba[o]; cur[s + 1] = rgba[o + 3]; } else rgba.copy(cur, s, o, o + 4); }
    let best = null, bestSum = Infinity;
    for (let f = 0; f < 5; f++) {
      const line = Buffer.alloc(stride + 1); line[0] = f; let sum = 0;
      for (let x = 0; x < stride; x++) {
        const a = x >= bpp ? cur[x - bpp] : 0, up = prev[x], c = x >= bpp ? prev[x - bpp] : 0;
        let pr = 0;
        if (f === 1) pr = a; else if (f === 2) pr = up; else if (f === 3) pr = (a + up) >> 1;
        else if (f === 4) { const pp = a + up - c, pa = Math.abs(pp - a), pb = Math.abs(pp - up), pc = Math.abs(pp - c); pr = pa <= pb && pa <= pc ? a : pb <= pc ? up : c; }
        const v = (cur[x] - pr) & 0xff; line[x + 1] = v; sum += v < 128 ? v : 256 - v;
      }
      if (sum < bestSum) { bestSum = sum; best = line; }
    }
    best.copy(out, y * (stride + 1));
    prev = cur;
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4); ihdr[8] = 8; ihdr[9] = grey ? 4 : 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([SIG, chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(out, { level: 9, memLevel: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

/** The chunk types of a PNG, in order (the tests check there is no metadata chunk). */
function chunkTypes(bytes) {
  const b = Buffer.from(bytes), t = []; let p = 8;
  while (p < b.length) { const len = b.readUInt32BE(p); t.push(b.toString('latin1', p + 4, p + 8)); p += 12 + len; }
  return t;
}

module.exports = { decode, encode, chunkTypes };
