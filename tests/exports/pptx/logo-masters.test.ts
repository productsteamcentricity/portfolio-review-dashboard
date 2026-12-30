// covers: U-07 E-52 E-73 E-74 E-113 BR-9.7
// CR-0022 (W-204): the review's logo is an object of the slide LAYOUT, never of a slide (View > Slide Master removes or
// replaces it once). Content slides use "Content, dark title band" (header bar, gold rule, footer band and the logo, its
// light form on black); the logo page, the cover, the dividers and the closing slide have a layout of their own each, the
// logo on their white ground in its dark form (CR-0037; CR-0062: the logo page, and the dividers without their black plate).
// A layout is written only when a slide uses it; an upload is placed as given. Read back from the XML.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { buildDeckManifest, type DeckFacts } from '../../../app/src/exports/pptx/deck-manifest.ts';
import { buildDeckFromIds, type ContentRenderer } from '../../../app/src/exports/pptx/frame-build.ts';
import { CHROME, chromeSlide, LAYOUT_NAMES } from '../../../app/src/exports/pptx/chrome.ts';
import { builtInLogos } from '../../../app/src/views/logo.ts';
import { loadPptxGenJS } from '../../helpers/pptxgenjs.ts';
import { REPO } from '../../helpers/sheetjs.ts';
import { readPackage } from '../../helpers/pptx-package.ts';
import { slideInventory } from '../../helpers/slide-inventory.ts';
import { buildDeck, NOW, pngDataUri, standardVM } from './sample-vm.ts';

const lib = loadPptxGenJS();
const brand = JSON.parse(fs.readFileSync(path.join(REPO, 'app', 'src', 'config', 'brand-logos.json'), 'utf8')) as { logos: Array<{ id: string; label: string; dataUri: string; darkUri?: string }> };
const LOGOS = builtInLogos(brand.logos);
const bytesOf = (uri: string): Buffer => Buffer.from(uri.slice(uri.indexOf(',') + 1), 'base64');

const synth: ContentRenderer = (pptx, s, ctx) => {
  chromeSlide(pptx, { title: s.title, page: 1, pages: 1, logo: ctx.logo, previewMarker: ctx.previewMarker, footnote: '' });
  return { pages: 1, charts: [] };
};
const FACTS: DeckFacts = { mode: 'RB', rendered: ['C-04', 'C-08', 'C-15', 'C-21', 'C-27', 'C-25'], data: { 'C-04': { present: true }, 'C-27': { present: true }, 'C-15:current': { present: true } } };
const IDS = ['C-56', 'C-01', 'C-03:market-update', 'C-04', 'C-03:portfolio-overview', 'C-08', 'C-21', 'C-25', 'C-05', 'C-06'];

async function frameDeck(logo: { dataUri: string; widthPx: number; heightPx: number } | null, ids = IDS) {
  const build = await buildDeckFromIds(buildDeckManifest(FACTS), ids, {
    title: 'Synthetic Family Portfolio review', logo, mode: 'preview', previewMarker: 'Preview build, not for client use', now: NOW,
    disclaimer: null, content: { 'C-04': synth, 'C-08': synth, 'C-21': synth, 'C-25': synth },
  }, lib);
  const inv = await slideInventory(build.bytes, lib.JSZip);
  const pkg = readPackage(build.bytes);
  /** the image parts each part refers to, by referring part */
  const images = new Map([...pkg.rels].map(([src, rs]) => [src, rs.filter((r) => /^ppt\/media\//.test(r.part)).map((r) => Buffer.from(pkg.z.files.get(r.part)!))]));
  return { inv, pkg, images, built: build.built };
}

test('a frame deck: no slide holds a picture of the logo; its layouts do, the light form on black and the dark one on white (CR-0037, CR-0062)', async () => {
  const logo = LOGOS.find((l) => l.id === 'invictus')!;
  const { inv, images, built } = await frameDeck(logo);
  const slideImgs = [...images].filter(([p]) => /^ppt\/slides\//.test(p)).flatMap(([, b]) => b);
  assert.ok(!slideImgs.some((b) => b.equals(bytesOf(logo.dataUri)) || b.equals(bytesOf(logo.darkUri!))), 'no slide part refers to the logo');
  const layouts = [...images].filter(([p, b]) => /^ppt\/slideLayouts\//.test(p) && b.length);
  assert.equal(layouts.length, 5, 'the logo page, cover, divider, content and closing layouts carry the logo');
  for (const [p, b] of layouts) assert.equal(b.length, 1, `${p}: once`);
  assert.equal(layouts.filter(([, b]) => b[0]!.equals(bytesOf(logo.darkUri!))).length, 4, 'the dark form on the four layouts with a white ground: the logo page, the cover, the dividers and the closing slide');
  assert.equal(layouts.filter(([, b]) => b[0]!.equals(bytesOf(logo.dataUri))).length, 1, 'the light form on the black title band only');
  const byId = new Map(built.map((id, i) => [id, inv.slides[i]!]));
  for (const [id, name] of [['C-56', LAYOUT_NAMES.logoPage], ['C-01', LAYOUT_NAMES.cover], ['C-03:market-update', LAYOUT_NAMES.divider], ['C-03:portfolio-overview', LAYOUT_NAMES.divider], ['C-06', LAYOUT_NAMES.closing]]) assert.equal(byId.get(id!)!.layout.name, name, id);
  for (const id of ['C-04', 'C-08', 'C-21', 'C-25', 'C-05']) assert.equal(byId.get(id)!.layout.name, LAYOUT_NAMES.content, id);
  for (const s of inv.slides) {
    assert.ok(!s.shapes.some((x) => x.kind === 'picture' && x.layer !== 'layout' && /logo/.test(x.name)), `slide ${s.index}: no logo of its own`);
    const lg = s.shapes.filter((x) => x.kind === 'picture' && /logo/.test(x.name));
    if (s.layout.name !== 'DEFAULT') assert.ok(lg.length === 1 && lg[0]!.layer === 'layout', `slide ${s.index}: the layout's logo is seen`);
  }
  const band = byId.get('C-08')!.shapes.filter((x) => x.layer === 'layout').map((x) => [x.name, x.fill]);
  assert.deepEqual(band, [['chrome header bar', '000000'], ['chrome header rule', 'BD9568'], ['chrome footer band', '000000'], ['chrome logo', null]], 'the band, its rule and the foot band lie under the slide, the logo on the bar');
  assert.ok(byId.get('C-08')!.shapes.some((x) => x.name === 'chrome title' && x.layer === undefined), 'the title is the slide\'s');
});

// CR-0081: the third logo, whose tagline runs past its word, is wider for its height (1353 x 312 px): 2.6 in, the size it has in the
// current page's deck. The other two stand as they did: 38.9 pt high, 717 and 632 px wide for 156 px of height.
const ON_BAND: Record<string, { x: number; y: number; w: number; h: number }> = {
  invictus: { x: 768.01, y: 13, w: 178.79, h: 38.9 }, onedigital: { x: 789.2, y: 13, w: 157.6, h: 38.9 }, gpc: { x: 759.6, y: 10.82, w: 187.2, h: 43.17 },
};
test('each built-in logo: its light form on the layout; logo box 768, 13, 178.8 x 38.9, Global Private Client 759.6, 10.1, 187.2 x 44.6', async () => {
  for (const logo of LOGOS) {
    const { inv, bytes } = await buildDeck(standardVM(), logo);
    const pkg = readPackage(bytes);
    const lay = [...pkg.rels].filter(([p]) => /^ppt\/slideLayouts\//.test(p)).map(([, rs]) => rs.filter((r) => /^ppt\/media\//.test(r.part))).filter((rs) => rs.length);
    assert.ok(lay.length === 1 && lay[0]!.length === 1 && Buffer.from(pkg.z.files.get(lay[0]![0]!.part)!).equals(bytesOf(logo.dataUri)), logo.id);
    assert.ok(![...pkg.rels].some(([p, rs]) => /^ppt\/slides\//.test(p) && rs.some((r) => /^ppt\/media\//.test(r.part))), `${logo.id}: no picture on a slide`);
    const p = inv.slides[0]!.shapes.find((x) => x.name === 'chrome logo')!;
    const want = ON_BAND[logo.id]!;
    for (const k of ['x', 'y', 'w', 'h'] as const) assert.ok(Math.abs(p[k] - want[k]) <= 0.05, `${logo.id}: ${k} ${p[k]}, not ${want[k]}`);
    assert.ok(Math.abs(p.x + p.w - 946.8) <= 0.05 && Math.abs(p.y + p.h / 2 - 32.4) <= 0.1 && p.layer === 'layout', `${logo.id}: one right edge and one centre line for all three`);
    // no title meets a logo, however long it is: its box ends before any of them
    const t = inv.slides[0]!.shapes.find((x) => x.name === 'chrome title')!;
    assert.ok(t.x + t.w <= CHROME.title.x + CHROME.title.w + 0.05 && p.x - (t.x + t.w) >= 8.5, `${logo.id}: ${p.x - (t.x + t.w)} pt from the title's box`);
  }
});

test('an upload is placed as given (no second form); no logo: the layouts carry the band and no picture', async () => {
  const up = { dataUri: pngDataUri(400, 100), widthPx: 400, heightPx: 100 };
  const a = await frameDeck(up);
  const lay = [...a.images].filter(([p, b]) => /slideLayouts/.test(p) && b.length);
  assert.ok(lay.length === 5 && lay.every(([, b]) => b.length === 1 && b[0]!.equals(bytesOf(up.dataUri))));
  assert.equal(a.built[0], 'C-56');
  const none = await frameDeck(null);
  assert.ok(!none.built.includes('C-56') && none.built[0] === 'C-01', 'CR-0062: without a logo there is no logo page, never an empty one');
  assert.ok(![...none.images].some(([p, b]) => /slideLayouts/.test(p) && b.length), 'no picture on a layout (the closing photograph is its slide\'s)');
  assert.ok(none.inv.slides.filter((s) => s.layout.name === LAYOUT_NAMES.content).every((s) => s.shapes.some((x) => x.name === 'chrome header bar' && x.layer === 'layout')));
});

test('a single-section download (with the disclaimer every deck holds) writes only the layout its slides use', async () => {
  const logo = LOGOS[2]!;
  const { inv, pkg } = await frameDeck(logo, ['C-08', 'C-05']);
  assert.deepEqual([...new Set(inv.slides.map((s) => s.layout.name))], [LAYOUT_NAMES.content]);
  assert.equal(pkg.parts.filter((p) => /^ppt\/slideLayouts\/slideLayout\d+\.xml$/.test(p)).length, 2, 'the library\'s default layout and the one used');
});
