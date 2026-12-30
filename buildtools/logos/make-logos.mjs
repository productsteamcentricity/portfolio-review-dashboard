// make-logos.mjs: makes the review's built-in logos in their two forms (CR-0022), on a transparent ground:
//   light: white mark and words, for a dark ground (the black title band of a content slide);
//   dark:  black mark and words, for a white or light ground (a divider's white corner, the page's light surface).
// The tagline of "Centricity Global Private Client" is gold in both forms.
//
// Input (in this folder): sources.json: two logos as the page carried them before CR-0022 (white on transparent), and the
// third as the company's own slides carry it, as two masks (CR-0081).
// Output: logos.json, read by tools/patches/2026-12-18-logos-masters.js and 2026-12-30-w311-gpc-lettering.js (the current
// page) and by scripts/vendor-extract.mjs through the page (the new dashboard's app/src/config/brand-logos.json).
//
// How the forms are made:
//   - Invictus and OneDigital, from the source's own pixels: drawn at HEIGHT, three times the size the decks place them
//     (0.54 in tall, 156 px at 96 dpi x 3), by headless Edge or Chrome (tests/browser/lib/cdp.mjs; smooth scaling); each
//     pixel's opacity becomes its source opacity times its luminance, so a dark edge pixel fades out instead of leaving a
//     dark fringe; colour white (light form) or black (dark form). No box: every pixel outside the mark is fully transparent.
//   - "Centricity Global Private Client" (CR-0081): the lettering of the company's own slides, as a picture, never from a
//     font (the script is not installed with Windows). gpcMark is the mark with the word "Centricity", gpcTagline the
//     tagline, both on one frame, so each stands where the slides have it: the tagline begins right of the word's "C", runs
//     past its "y", and its tall letters cross the word's foot, over it. The word is white or black, the tagline the house
//     gold (tokens.json "gold"). At slide size the script's hairlines would vanish, so its strokes are made wider by THICKEN
//     on each side, all alike; the mark and the word stay as they are. All arithmetic, no browser: the same on any machine.
// The PNGs are written by png.js: palette with alpha (COLOURS entries), no metadata. Nothing is downloaded.
//
//   node buildtools/logos/make-logos.mjs                  writes buildtools/logos/logos.json
//   node buildtools/logos/make-logos.mjs --preview <png>  also draws the three logos, both forms, on white and black
//   node buildtools/logos/make-logos.mjs --check          makes them again and compares with logos.json (same browser only:
//                                                         the scaling of the first two differs by browser)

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

/** Height of a logo file in pixels: three times 0.54 in at 96 dpi; the third logo's twice that, for a clean script in print. */
export const HEIGHT = 156;
/** The built-in logos: id, the label both choosers show, and what each is made of (sources.json). Invictus is the default. */
export const LOGOS = [
  { id: 'invictus', label: 'Centricity Invictus Private Wealth', height: HEIGHT, source: 'invictus' },
  { id: 'onedigital', label: 'OneDigital', height: HEIGHT, source: 'onedigital' },
  { id: 'gpc', label: 'Centricity Global Private Client', height: 2 * HEIGHT, mark: 'gpcMark', tagline: 'gpcTagline' },
];
/** Palette entries of each logo file: a palette PNG with alpha, half to two thirds of the bytes of grey + alpha or RGBA. On
    white or black a pixel is within 6 of 255 of the full-colour one, but for fewer than 100 where the third logo's script
    crosses the word (within 43). */
export const COLOURS = 128;
/** What is added to each side of the tagline's strokes, in pixels of the masks (2,349 wide). On a slide drawn 1,600 px wide,
    where the logo is 312 px wide, the thinnest stroke grows from 0.3 to 0.7 px: the weight of the heavier of the two versions
    the company uses, and no more (D524). */
export const THICKEN = 1.5;

const tokens = JSON.parse(fs.readFileSync(path.join(ROOT, 'app', 'src', 'config', 'tokens.json'), 'utf8'));
export const GOLD = tokens.colour.gold;

/* Runs in the page: one of the first two logos drawn `height` px tall, its RGBA pixels as base64. */
const PAGE_FN = String.raw`async function draw(spec){
  const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('image')); i.src = spec.src; });
  const w = img.naturalWidth, h = img.naturalHeight, K = spec.height / h, W = Math.round(w * K), H = spec.height;
  const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
  x.drawImage(img, 0, 0, w * K, h * K);
  const u = x.getImageData(0, 0, W, H).data; let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
  return { W, H, px: btoa(s) };
}`;

const bytesOf = (uri) => Buffer.from(uri.slice(uri.indexOf(',') + 1), 'base64');

/** What is seen of the mark, 0 to 1 a pixel, in a drawn source: its opacity times its luminance. */
function inkOf(px) {
  return Float64Array.from({ length: px.length / 4 }, (_, i) => { const o = i * 4; return (px[o + 3] / 255) * ((0.2126 * px[o] + 0.7152 * px[o + 1] + 0.0722 * px[o + 2]) / 255); });
}

/** A mask of sources.json as coverage, 0 to 1, with `pad` clear pixels round it. */
function maskOf(uri, pad) {
  const p = png.decode(bytesOf(uri)), w = p.width + 2 * pad, h = p.height + 2 * pad, a = new Float64Array(w * h);
  for (let y = 0; y < p.height; y++) for (let x = 0; x < p.width; x++) a[(y + pad) * w + x + pad] = p.rgba[(y * p.width + x) * 4] / 255;
  return { w, h, a };
}

/** A mask's strokes made wider by r pixels on each side, all alike: every inked pixel reaches r further than its own edge
    (its coverage), and a pixel takes the most that any of them gives it. The mask has more than r clear pixels round it. */
export function thicker({ w, h, a }, r) {
  const out = Float64Array.from(a), reach = Math.ceil(r), steps = [];
  for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) { const d = Math.hypot(dx, dy); if (d > 0 && d < r + 1) steps.push([dy * w + dx, r - d]); }
  for (let i = 0; i < a.length; i++) if (a[i] > 0) for (const [to, give] of steps) { const v = Math.min(1, a[i] + give); if (v > out[i + to]) out[i + to] = v; }
  return { w, h, a: out };
}

/** Coverage w x h drawn W x H: a new pixel is the mean of the part of the old picture that it covers. */
export function scaled(a, w, h, W, H) {
  const spans = (n, N) => Array.from({ length: N }, (_, k) => { const p = (k * n) / N, q = ((k + 1) * n) / N, s = []; for (let i = Math.floor(p); i < Math.min(n, Math.ceil(q)); i++) s.push([i, (Math.min(i + 1, q) - Math.max(i, p)) / (q - p)]); return s; });
  const across = new Float64Array(W * h), out = new Float64Array(W * H);
  spans(w, W).forEach((s, X) => { for (let y = 0; y < h; y++) { let v = 0; for (const [i, k] of s) v += a[y * w + i] * k; across[y * W + X] = v; } });
  spans(h, H).forEach((s, Y) => { for (let x = 0; x < W; x++) { let v = 0; for (const [i, k] of s) v += across[i * W + x] * k; out[Y * W + x] = v; } });
  return out;
}

/** The third logo's two layers at `height`: what is seen of the tagline, and of the mark and the word under it. */
export function lockUp(sources, l) {
  const pad = Math.ceil(THICKEN) + 1, mark = maskOf(sources[l.mark], pad), tag = thicker(maskOf(sources[l.tagline], pad), THICKEN);
  if (mark.w !== tag.w || mark.h !== tag.h) throw new Error('the two masks of the third logo must be on one frame');
  const H = l.height, W = Math.round((mark.w * H) / mark.h), under = mark.a.map((v, i) => v * (1 - tag.a[i]));
  return { W, H, mark: scaled(under, mark.w, mark.h, W, H), tag: scaled(tag.a, mark.w, mark.h, W, H) };
}

/** One form's RGBA pixels: `mark` in the ink (255 white, 0 black), `tag`, when there is one, in the gold. */
export function form(mark, tag, ink) {
  const gold = [1, 3, 5].map((i) => parseInt(GOLD.slice(i, i + 2), 16)), out = Buffer.alloc(mark.length * 4);
  for (let i = 0; i < mark.length; i++) {
    const t = tag ? tag[i] : 0, a = t + mark[i];
    if (a <= 0) continue;
    for (let k = 0; k < 3; k++) out[i * 4 + k] = Math.round((gold[k] * t + ink * mark[i]) / a);
    out[i * 4 + 3] = Math.round(a * 255);
  }
  return out;
}

const uri = (bytes) => `data:image/png;base64,${Buffer.from(bytes).toString('base64')}`;

async function main(argv) {
  const opt = { preview: null, check: false };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--preview') opt.preview = argv[++i];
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
    const built = [];
    for (const l of LOGOS) {
      let r;
      if (l.source) {
        const d = await page.eval(`draw(${JSON.stringify({ src: sources[l.source], height: l.height })})`);
        r = { W: d.W, H: d.H, mark: inkOf(Buffer.from(d.px, 'base64')), tag: null };
      } else r = lockUp(sources, l);
      /* the first two are written as they were in CR-0022, so that their files stay the same */
      const file = (ink) => png.encodePalette(r.W, r.H, form(r.mark, r.tag, ink), COLOURS, !l.source);
      built.push({ id: l.id, label: l.label, width: r.W, height: r.H, light: file(255), dark: file(0) });
    }
    const json = `${JSON.stringify({
      _comment: 'Made by buildtools/logos/make-logos.mjs from sources.json; never edited by hand. light: white mark and words for a dark ground; dark: black for a light ground; transparent ground; tagline in the gold token.',
      gold: GOLD,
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
    }
    if (opt.preview) {
      const rows = built.map((b) => [
        { label: `${b.label}: dark form on white`, ground: '#ffffff', src: uri(b.dark) },
        { label: 'light form on black', ground: '#000000', src: uri(b.light) },
        { label: 'dark form on black (wrong ground)', ground: '#000000', src: uri(b.dark) },
        { label: 'light form on white (wrong ground)', ground: '#ffffff', src: uri(b.light) },
      ]);
      /* each logo drawn as tall as the first two's files */
      const dataUrl = await page.eval(`(async () => { const rows = ${JSON.stringify(rows)}, H = ${HEIGHT};
        const imgs = await Promise.all(rows.flat().map((c) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.src = c.src; })));
        const wide = (i) => i.naturalWidth * H / i.naturalHeight, cw = Math.ceil(Math.max(...imgs.map(wide))) + 40, ch = H + 40, lab = 28;
        const c = document.createElement('canvas'); c.width = cw * rows[0].length; c.height = rows.length * (ch + lab); const x = c.getContext('2d'); x.imageSmoothingQuality = 'high';
        let k = 0; rows.forEach((r, ri) => { r.forEach((cell, ci) => { const X = ci * cw, Y = ri * (ch + lab);
          x.fillStyle = '#fff'; x.fillRect(X, Y, cw, lab); x.fillStyle = '#000'; x.font = '16px "Segoe UI", sans-serif'; x.fillText(cell.label, X + 10, Y + 20);
          x.fillStyle = cell.ground; x.fillRect(X, Y + lab, cw, ch); const im = imgs[k++]; x.drawImage(im, X + 20, Y + lab + 20, wide(im), H); }); });
        return c.toDataURL('image/png'); })()`);
      fs.mkdirSync(path.dirname(path.resolve(opt.preview)), { recursive: true });
      fs.writeFileSync(opt.preview, Buffer.from(dataUrl.split(',')[1], 'base64'));
      console.log(`wrote ${opt.preview}`);
    }
  } finally {
    await browser.close();
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch { /* the browser may still hold its profile: left in the temporary folder */ }
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((e) => { console.error(e.message); process.exit(1); });
}
