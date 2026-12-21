// make-logos.mjs: makes the review's built-in logos in their two forms (CR-0022), on a transparent ground:
//   light: white mark and words, for a dark ground (the black title band of a content slide);
//   dark:  black mark and words, for a white or light ground (a divider's white corner, the page's light surface).
// The tagline of "Centricity Global Private Client" is gold in both forms.
//
// Inputs (in this folder): sources.json, the two logos as the page carried them before CR-0022 (white on transparent).
// Output: logos.json, read by tools/patches/2026-12-18-logos-masters.js (the current page) and by
// scripts/vendor-extract.mjs through the page (the new dashboard's app/src/config/brand-logos.json).
//
// How each form is made, from the source's own pixels, at three times the size the decks place it (0.54 in tall,
// 156 px at 96 dpi x 3):
//   - the source is drawn at that size (smooth scaling); each pixel's opacity becomes its source opacity times its
//     luminance, so a dark edge pixel fades out instead of leaving a dark fringe; colour white (light form) or black
//     (dark form). No box: every pixel outside the mark is fully transparent.
//   - "Centricity Global Private Client": the mark and the word "Centricity" cut from the Invictus logo (its rows above
//     the "Invictus Private Wealth" line), with the tagline under the word in a script face, in the house gold
//     (tokens.json "gold"), as wide as the word (from the left of its "C" to the right of its "y"), its top clear of
//     the descender of the "y", its strokes thickened in the same gold (a stroke 5% of its font size, drawn at three
//     times the size) so its thinnest strokes are 1.5 px or more on a 1600 px slide. The decks place this logo 0.62 in
//     high on a dark title band and on the dividers' white corner (the others 0.54 in and 0.42 in).
// Text is drawn by headless Edge or Chrome (tests/browser/lib/cdp.mjs) with a font installed with Windows; nothing is
// downloaded. The PNGs are written by png.js: palette with alpha (COLOURS entries), no metadata.
//
//   node buildtools/logos/make-logos.mjs                     writes buildtools/logos/logos.json
//   node buildtools/logos/make-logos.mjs --candidates <png>  also draws the tagline in each candidate script face
//   node buildtools/logos/make-logos.mjs --preview <png>     also draws the three logos, both forms, on white and black
//   node buildtools/logos/make-logos.mjs --sizes <png>       also draws the tagline sizes weighed (the first, half way,
//                                                            as wide as the word, and that placed taller) on a title band
//   node buildtools/logos/make-logos.mjs --check             makes them again and compares with logos.json (same
//                                                            browser and fonts only: text rendering differs by machine)

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { findBrowser, launch, openPage } from '../../tests/browser/lib/cdp.mjs';

const require = createRequire(import.meta.url);
const png = require('./png.js');
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..', '..');

/** The tagline's words: the one place they are written. */
export const TAGLINE = 'Global Private Client';
/** The built-in logos: id, the label both choosers show, and how each is made. Invictus is the default. */
export const LOGOS = [
  { id: 'invictus', label: 'Centricity Invictus Private Wealth', source: 'invictus' },
  { id: 'onedigital', label: 'OneDigital', source: 'onedigital' },
  { id: 'gpc', label: 'Centricity Global Private Client', source: 'invictus', crop: { x: 0, y: 0, w: 446, h: 74 }, tagline: TAGLINE },
];
/** The script faces tried for the tagline (installed with Windows), the first the one built with. */
export const FACES = ['Vivaldi', 'French Script MT', 'Script MT', 'Segoe Script', 'Gabriola', 'Kunstler Script'];
/** Height of every logo file in pixels: three times 0.54 in at 96 dpi. */
export const HEIGHT = 156;
/** Palette entries of each logo file: a palette PNG with alpha, its worst pixel within 6 of 255 of the full-colour one on
    white or black, about two thirds of the bytes of grey + alpha or RGBA. */
export const COLOURS = 128;
/** The word "Centricity" in the Invictus source, in its pixels: left edge of the "C", cap top and baseline. */
const WORD = { left: 93, capTop: 23, baseline: 60.5, right: 445 };
/* The tagline: as wide as the word, from the left of its "C" to the right of its "y" (size 'word'), its top clear of
   the descender of the "y" (rows 68 to 73 of the source); 'cap' was the first size, its capitals 0.62 of the word's. */
const TAG = { size: 'word', clearTop: 76, capShare: 0.62, below: 0.8, thicken: 0.05 };

const tokens = JSON.parse(fs.readFileSync(path.join(ROOT, 'app', 'src', 'config', 'tokens.json'), 'utf8'));
export const GOLD = tokens.colour.gold;

/* Runs in the page: draws one logo's mark layer and tagline layer at HEIGHT, returns RGBA pixels as base64. */
const PAGE_FN = String.raw`async function draw(spec){
  const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('image')); i.src = spec.src; });
  const crop = spec.crop || { x: 0, y: 0, w: img.naturalWidth, h: img.naturalHeight };
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; return [c, x]; };
  let box = { x0: 0, y0: 0, x1: crop.w, y1: crop.h }, t = null;
  if (spec.tagline) {
    const [, m] = mk(10, 10);
    const font = (s) => (spec.italic ? 'italic ' : '') + s + 'px "' + spec.face + '"';
    m.font = font(100); const g = m.measureText('G'), w100 = m.measureText(spec.tagline);
    /* the size: the tagline's ink as wide as spec.widthPx, or a given size, or its capitals spec.capPx tall */
    const size = spec.widthPx ? 100 * spec.widthPx / (w100.actualBoundingBoxLeft + w100.actualBoundingBoxRight) : spec.sizePx ? spec.sizePx : 100 * spec.capPx / g.actualBoundingBoxAscent;
    m.font = font(size); const mt = m.measureText(spec.tagline), xh = m.measureText('x').actualBoundingBoxAscent;
    /* under the word: its top spec.clearTop (below the descender of the y), or on a given baseline */
    const baseline = spec.clearTop != null ? spec.clearTop + mt.actualBoundingBoxAscent : spec.baseline;
    t = { size, xh, x: spec.x, y: baseline, l: spec.x - mt.actualBoundingBoxLeft, r: spec.x + mt.actualBoundingBoxRight, top: baseline - mt.actualBoundingBoxAscent, bottom: baseline + mt.actualBoundingBoxDescent, font: font };
    const pad = 2 + (spec.thicken ? spec.thicken * size / 2 : 0); /* clear of the edge, the thickening stroke included */
    box = { x0: Math.min(0, t.l - pad), y0: Math.min(0, t.top - pad), x1: Math.max(crop.w, t.r + pad), y1: Math.max(crop.h, t.bottom + pad) };
  }
  const K = spec.height / (box.y1 - box.y0), W = Math.round((box.x1 - box.x0) * K), H = spec.height;
  /* the crop is copied out first, so smooth scaling cannot reach the rows below it */
  const [c0, x0] = mk(crop.w, crop.h);
  x0.drawImage(img, crop.x, crop.y, crop.w, crop.h, 0, 0, crop.w, crop.h);
  const [c1, x1] = mk(W, H);
  x1.drawImage(c0, (0 - box.x0) * K, (0 - box.y0) * K, crop.w * K, crop.h * K);
  const mark = x1.getImageData(0, 0, W, H).data;
  let text = null;
  if (t) {
    const [c2, x2] = mk(W, H);
    /* drawn at three times the size, then scaled down, so the edges stay clean; spec.thicken: a stroke in the fill's
       colour around the glyphs, that share of the font size wide, so the script's hairlines read on a slide */
    const [c3, x3] = mk(3 * W, 3 * H); x3.scale(3, 3); x3.font = t.font(t.size * K); x3.textBaseline = 'alphabetic'; x3.fillStyle = '#000';
    x3.fillText(spec.tagline, (t.x - box.x0) * K, (t.y - box.y0) * K);
    if (spec.thicken) { x3.strokeStyle = '#000'; x3.lineJoin = 'round'; x3.lineWidth = spec.thicken * t.size * K; x3.strokeText(spec.tagline, (t.x - box.x0) * K, (t.y - box.y0) * K); }
    x2.drawImage(c3, 0, 0, W, H);
    text = x2.getImageData(0, 0, W, H).data;
  }
  const b64 = (u) => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
  return { W, H, K, mark: b64(mark), text: text ? b64(text) : null, size: t ? t.size : null, xh: t ? t.xh : null };
}`;

/** The two forms of one logo as RGBA buffers, from the page's layers. */
function forms(r, gold) {
  const mark = Buffer.from(r.mark, 'base64'), text = r.text ? Buffer.from(r.text, 'base64') : null;
  const g = [1, 3, 5].map((i) => parseInt(gold.slice(i, i + 2), 16));
  const make = (ink) => {
    const out = Buffer.alloc(r.W * r.H * 4);
    for (let i = 0; i < r.W * r.H; i++) {
      const o = i * 4, lum = (0.2126 * mark[o] + 0.7152 * mark[o + 1] + 0.0722 * mark[o + 2]) / 255;
      const am = (mark[o + 3] / 255) * lum, at = text ? text[o + 3] / 255 : 0;
      const a = at + am * (1 - at);
      if (a <= 0) continue;
      for (let k = 0; k < 3; k++) out[o + k] = Math.round((g[k] * at + ink * am * (1 - at)) / a);
      out[o + 3] = Math.round(a * 255);
    }
    return out;
  };
  return { light: make(255), dark: make(0) };
}

const uri = (bytes) => `data:image/png;base64,${Buffer.from(bytes).toString('base64')}`;

async function main(argv) {
  const opt = { candidates: null, preview: null, sizes: null, check: false };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--candidates') opt.candidates = argv[++i];
    else if (argv[i] === '--preview') opt.preview = argv[++i];
    else if (argv[i] === '--sizes') opt.sizes = argv[++i];
    else if (argv[i] === '--check') opt.check = true;
    else throw new Error(`unknown option ${argv[i]}`);
  }
  const sources = JSON.parse(fs.readFileSync(path.join(HERE, 'sources.json'), 'utf8'));
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'make-logos-'));
  const browser = await launch(findBrowser(), profile);
  try {
    const page = await openPage(browser.cdp);
    await page.navigate('about:blank');
    await page.eval(`window.draw = ${PAGE_FN}; true`);
    /* a face counts only if the browser has it: its width differs from the fallback's */
    const have = await page.eval(`(async () => { const c = document.createElement('canvas').getContext('2d'); const w = (f) => { c.font = f; return c.measureText(${JSON.stringify(TAGLINE)}).width; };
      return ${JSON.stringify(FACES)}.map((f) => [f, w('40px "' + f + '", monospace') !== w('40px monospace'), w('italic 40px "' + f + '", monospace') !== w('italic 40px monospace')]); })()`);
    const faces = have.filter((h) => h[1] || h[2]).map((h) => ({ face: h[0], italic: !h[1] && h[2] }));
    if (!faces.length || faces[0].face !== FACES[0]) throw new Error(`the script face "${FACES[0]}" is not installed here; faces found: ${faces.map((f) => f.face).join(', ') || 'none'}`);
    const capWord = WORD.baseline - WORD.capTop;
    const spec = (l, face, size = TAG.size, thicken = TAG.thicken) => ({
      src: sources[l.source], crop: l.crop ?? null, height: HEIGHT, tagline: l.tagline ?? null, face: face.face, italic: face.italic, x: WORD.left, thicken,
      ...(size === 'cap' ? { capPx: TAG.capShare * capWord, baseline: WORD.baseline + TAG.below * capWord }
        : { clearTop: TAG.clearTop, ...(size === 'word' ? { widthPx: WORD.right - WORD.left } : { sizePx: size }) }),
    });
    const built = [];
    for (const l of LOGOS) {
      const r = await page.eval(`draw(${JSON.stringify(spec(l, faces[0]))})`);
      const f = forms(r, GOLD);
      built.push({ id: l.id, label: l.label, width: r.W, height: r.H, light: png.encodePalette(r.W, r.H, f.light, COLOURS), dark: png.encodePalette(r.W, r.H, f.dark, COLOURS) });
    }
    const json = `${JSON.stringify({
      _comment: 'Made by buildtools/logos/make-logos.mjs from sources.json; never edited by hand. light: white mark and words for a dark ground; dark: black for a light ground; transparent ground; tagline in the gold token.',
      tagline: TAGLINE, face: faces[0].face, gold: GOLD, height: HEIGHT,
      logos: built.map((b) => ({ id: b.id, label: b.label, width: b.width, height: b.height, light: uri(b.light), dark: uri(b.dark) })),
    }, null, 2)}\n`;
    const out = path.join(HERE, 'logos.json');
    if (opt.check) {
      const same = fs.existsSync(out) && fs.readFileSync(out, 'utf8') === json;
      console.log(same ? 'make-logos --check: logos.json is what the sources make here' : 'make-logos --check: logos.json differs from what the sources make here');
      if (!same) process.exitCode = 1;
    } else {
      fs.writeFileSync(out, json);
      built.forEach((b) => console.log(`${b.id}: ${b.width} x ${b.height} px, light ${b.light.length} B, dark ${b.dark.length} B`));
      console.log(`tagline face: ${faces[0].face}${faces[0].italic ? ' (italic)' : ''}; faces found: ${faces.map((f) => f.face).join(', ')}`);
    }
    const sheet = async (file, rows) => {
      const dataUrl = await page.eval(`(async () => { const rows = ${JSON.stringify(rows)};
        const imgs = await Promise.all(rows.flatMap((r) => r.cells.map((c) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.src = c.src; }))));
        const cw = Math.max(...imgs.map((i) => i.naturalWidth)) + 40, ch = ${HEIGHT} + 40, lab = 28, n = Math.max(...rows.map((r) => r.cells.length));
        const c = document.createElement('canvas'); c.width = cw * n; c.height = rows.length * (ch + lab); const x = c.getContext('2d');
        let k = 0; rows.forEach((r, ri) => { r.cells.forEach((cell, ci) => { const X = ci * cw, Y = ri * (ch + lab);
          x.fillStyle = '#fff'; x.fillRect(X, Y, cw, lab); x.fillStyle = '#000'; x.font = '16px "Segoe UI", sans-serif'; x.fillText(cell.label, X + 10, Y + 20);
          x.fillStyle = cell.ground; x.fillRect(X, Y + lab, cw, ch); const im = imgs[k++]; x.drawImage(im, X + 20, Y + lab + 20); }); });
        return c.toDataURL('image/png'); })()`);
      fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
      fs.writeFileSync(file, Buffer.from(dataUrl.split(',')[1], 'base64'));
      console.log(`wrote ${file}`);
    };
    if (opt.candidates) {
      const gpc = LOGOS.find((l) => l.tagline);
      const rows = [];
      for (const face of faces) {
        const r = await page.eval(`draw(${JSON.stringify(spec(gpc, face))})`);
        const f = forms(r, GOLD);
        rows.push({ cells: [
          { label: `${face.face}${face === faces[0] ? ' (built)' : ''}: dark form on white`, ground: '#ffffff', src: uri(png.encode(r.W, r.H, f.dark)) },
          { label: 'light form on black', ground: '#000000', src: uri(png.encode(r.W, r.H, f.light)) },
        ] });
      }
      await sheet(opt.candidates, rows);
    }
    if (opt.sizes) {
      /* the tagline sizes side by side: each logo in both forms, then on a content slide's title band at the placed
         height, drawn at a 1600 px wide slide (120 px an inch), with the tagline's measured letters there */
      const gpc = LOGOS.find((l) => l.tagline), face = faces[0];
      const today = await page.eval(`draw(${JSON.stringify(spec(gpc, face, 'cap', 0))})`);
      const a = await page.eval(`draw(${JSON.stringify(spec(gpc, face, 'word', 0))})`), d = await page.eval(`draw(${JSON.stringify(spec(gpc, face, 'word'))})`);
      const b = await page.eval(`draw(${JSON.stringify(spec(gpc, face, (today.size + a.size) / 2, 0))})`);
      const opts = [['today', today, 0.54], ['(b) half way', b, 0.54], ['(a) as wide as the word', a, 0.54], ['(c) as (a), placed taller', a, 0.62], [`built: as (c), strokes thickened ${TAG.thicken * 100}%`, d, 0.62]];
      const rows = [];
      for (const [name, r, inch] of opts) {
        const f = forms(r, GOLD), px = inch * 120, k = (px / r.H) * r.K;
        const m = await page.eval(`(async () => { const c = document.createElement('canvas'), x = c.getContext('2d');
          x.font = ${JSON.stringify(face.italic ? 'italic ' : '')} + (${r.size} * ${k}) + 'px "${face.face}"';
          const mt = x.measureText(${JSON.stringify(TAGLINE)}); c.width = Math.ceil(mt.actualBoundingBoxLeft + mt.actualBoundingBoxRight) + 8; c.height = Math.ceil(mt.actualBoundingBoxAscent + mt.actualBoundingBoxDescent) + 8;
          x.font = ${JSON.stringify(face.italic ? 'italic ' : '')} + (${r.size} * ${k}) + 'px "${face.face}"'; x.fillText(${JSON.stringify(TAGLINE)}, 4 + mt.actualBoundingBoxLeft, 4 + mt.actualBoundingBoxAscent);
          const d = x.getImageData(0, 0, c.width, c.height).data, W = c.width, H = c.height; let area = 0, edge = 0;
          const on = (i, j) => i >= 0 && j >= 0 && i < W && j < H && d[(j * W + i) * 4 + 3] >= 128;
          for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { area += d[(j * W + i) * 4 + 3] / 255; if (on(i, j) && (!on(i - 1, j) || !on(i + 1, j) || !on(i, j - 1) || !on(i, j + 1))) edge++; }
          const z = document.createElement('canvas'); z.width = z.height = 2000; const q = z.getContext('2d'); q.font = ${JSON.stringify(face.italic ? 'italic ' : '')} + (8 * ${r.size} * ${k}) + 'px "${face.face}"'; q.fillText('x', 100, 1000);
          const e = q.getImageData(0, 0, 2000, 2000).data; let t = 2000, u = 0; for (let j = 0; j < 2000; j++) for (let i = 0; i < 2000; i++) if (e[(j * 2000 + i) * 4 + 3] >= 128) { if (j < t) t = j; if (j > u) u = j; }
          return { xh: (u - t + 1) / 8, stroke: 2 * area / edge }; })()`);
        const meas = `x-height ${m.xh.toFixed(1)} px, stroke ${m.stroke.toFixed(2)} px`;
        console.log(`${name}: logo ${r.W} x ${r.H} px, placed ${inch} in high (${(inch * r.W / r.H).toFixed(2)} in wide); tagline on a 1600 px slide: ${meas}`);
        const band = await page.eval(`(async () => { const i = await new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.src = ${JSON.stringify(uri(png.encode(r.W, r.H, f.light)))}; });
          const c = document.createElement('canvas'); c.width = 4 * 120; c.height = 1.2 * 120; const x = c.getContext('2d');
          x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#000'; x.fillRect(0, 0, c.width, 0.90 * 120);
          x.fillStyle = ${JSON.stringify(GOLD)}; x.fillRect(0, 0.88 * 120, c.width, 0.05 * 120);
          const h = ${inch} * 120, w = h * i.naturalWidth / i.naturalHeight; x.imageSmoothingQuality = 'high';
          x.drawImage(i, (13.15 - 9.333) * 120 - w, 0.45 * 120 - h / 2, w, h); return c.toDataURL('image/png'); })()`);
        rows.push({ cells: [
          { label: `${name}: dark form on white`, ground: '#ffffff', src: uri(png.encode(r.W, r.H, f.dark)) },
          { label: 'light form on black', ground: '#000000', src: uri(png.encode(r.W, r.H, f.light)) },
          { label: `title band, ${inch} in high; ${meas}`, ground: '#ffffff', src: band },
        ] });
      }
      await sheet(opt.sizes, rows);
    }
    if (opt.preview) {
      await sheet(opt.preview, built.map((b) => ({ cells: [
        { label: `${b.label}: dark form on white`, ground: '#ffffff', src: uri(b.dark) },
        { label: 'light form on black', ground: '#000000', src: uri(b.light) },
        { label: 'dark form on black (wrong ground)', ground: '#000000', src: uri(b.dark) },
        { label: 'light form on white (wrong ground)', ground: '#ffffff', src: uri(b.light) },
      ] })));
    }
  } finally {
    await browser.close();
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch { /* the browser may still hold its profile: left in the temporary folder */ }
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((e) => { console.error(e.message); process.exit(1); });
}
