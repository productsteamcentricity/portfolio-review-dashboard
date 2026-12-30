// covers: U-07 KI-020
// CR-0022 (W-204): section 1's logo chooser. No "no logo" choice; a new session, and a stored state without a logo,
// start on Invictus; the choices are the three built-in logos and the upload; the chosen logo is shown under the chooser
// at once, in its dark form on a light ground ("on light slides") and its light form on a dark chip ("on dark title
// bars"); an uploaded logo is shown as given. The built-in logos are the ones of app/src/config/brand-logos.json.
// CR-0062: an uploaded logo with a solid ground is placed as it is; one line under the previews says what that shows: a box on
// the black title bars, and on the white pages too where the ground is not white (read from the picture's corner pixels, else its file).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { REPO } from '../../helpers/sheetjs.ts';
import { loadTsx } from '../../helpers/render-tsx.ts';
import { createStore, defaultLogo, restoreLogo, reviewBar, UPLOADED_LOGO_ID } from '../../../app/src/ui/store.ts';
import { builtInLogos, logoOnLight, solidGround, type Pixel } from '../../../app/src/views/logo.ts';
import type { LogoAsset } from '../../../app/src/ui/wiring.ts';
import { fakeWiring, memoryPrefs } from '../../helpers/sample-review.ts';
import { pngDataUri } from '../../exports/pptx/sample-vm.ts';

const brand = JSON.parse(fs.readFileSync(path.join(REPO, 'app', 'src', 'config', 'brand-logos.json'), 'utf8')) as { logos: Array<{ id: string; label: string; dataUri: string; darkUri?: string }> };
const LOGOS: LogoAsset[] = builtInLogos(brand.logos);
const UPLOAD: LogoAsset = { id: UPLOADED_LOGO_ID, label: 'Uploaded logo', dataUri: pngDataUri(80, 20), widthPx: 80, heightPx: 20 };

type VNode = { type: unknown; key?: unknown; props: Record<string, unknown> & { children?: unknown } };
type Entry = { options: Record<string, unknown>; h: (...a: unknown[]) => unknown; LogoPicker: unknown; LogoGroundLine: unknown; LOGO_SOLID_GROUND?: string; LOGO_COLOURED_GROUND?: string; LOGO_UNREAD_GROUND?: string };
const entry = async (): Promise<Entry> => (await loadTsx(path.join(REPO, 'tests', 'helpers', 'logo-picker-entry.tsx'))) as Entry;
/** A tree drawn with its hooks: every element, flat. An effect is noted by preact and never run here (Node has no canvas). */
function flat(mod: Entry, node: unknown): VNode[] {
  const begin = mod.options['__r'] as (v: unknown) => void;
  const out: VNode[] = [];
  const walk = (n: unknown): void => {
    if (Array.isArray(n)) { n.forEach(walk); return; }
    if (n === null || typeof n !== 'object') return;
    const v = n as VNode;
    if (typeof v.type === 'function') { begin({ __c: { __h: [], props: v.props, setState: () => undefined } }); walk((v.type as (p: unknown) => unknown)(v.props)); return; }
    out.push(v);
    walk(v.props.children);
  };
  walk(node);
  return out;
}
/** The chooser drawn with its hooks. */
async function draw(current: LogoAsset | null, picked: LogoAsset[] = []): Promise<VNode[]> {
  const mod = await entry();
  return flat(mod, mod.h(mod.LogoPicker, { logos: LOGOS, current, onPick: (l: LogoAsset) => picked.push(l) }));
}
const textOf = (n: unknown): string => (Array.isArray(n) ? n.map(textOf).join('') : n && typeof n === 'object' ? textOf((n as VNode).props.children) : n == null || typeof n === 'boolean' ? '' : String(n));

test('the built-in logos: three, each with a light and a dark form; Invictus is the default', () => {
  assert.deepEqual(LOGOS.map((l) => [l.id, l.label, !!l.darkUri && l.darkUri !== l.dataUri]), [
    ['invictus', 'Centricity Invictus Private Wealth', true], ['onedigital', 'OneDigital', true], ['gpc', 'Centricity Global Private Client', true]]);
  assert.equal(defaultLogo(LOGOS)?.id, 'invictus');
  assert.equal(logoOnLight(LOGOS[0]!), LOGOS[0]!.darkUri);
  assert.equal(logoOnLight(UPLOAD), UPLOAD.dataUri, 'an upload is shown as given');
});

test('no "none": a new session, a kept "no logo" (no value, an unknown id) and an unreadable kept picture all start on Invictus', () => {
  const { wiring } = fakeWiring();
  assert.equal(createStore({ wiring, prefs: memoryPrefs().prefs, logos: LOGOS }).get().logo?.id, 'invictus');
  for (const kept of ['none', 'gone', 'data:image/png;base64,AAAA']) {
    assert.equal(restoreLogo(memoryPrefs({ 'prd.next.v1.logo-2': kept }).prefs, LOGOS)?.id, 'invictus', kept);
  }
  assert.equal(restoreLogo(memoryPrefs({ 'prd.next.v1.logo-2': 'gpc' }).prefs, LOGOS)?.id, 'gpc', 'a kept built-in logo stays');
  assert.equal(restoreLogo(memoryPrefs({ 'prd.next.v1.logo-2': UPLOAD.dataUri }).prefs, LOGOS)?.id, UPLOADED_LOGO_ID, 'a kept upload stays');
  assert.equal(restoreLogo(memoryPrefs({ 'prd.next.v1.logo': 'gpc' }).prefs, LOGOS)?.id, 'invictus', 'CR-0037: a choice of the first builds starts once on Invictus');
  assert.equal(restoreLogo(memoryPrefs().prefs, [])?.id, undefined, 'a build without built-in logos: none to default to');
  assert.equal(reviewBar(createStore({ wiring, prefs: memoryPrefs().prefs, logos: LOGOS }).get()).logo?.id, 'invictus');
});

test('the chooser: the three logos and the upload, no "No logo"; a click picks', async () => {
  const picked: LogoAsset[] = [];
  const all = await draw(LOGOS[0]!, picked);
  const radios = all.filter((e) => e.type === 'input' && e.props['type'] === 'radio');
  assert.deepEqual(radios.map((r) => r.props['id']), ['logo-invictus', 'logo-onedigital', 'logo-gpc']);
  assert.deepEqual(all.filter((e) => e.type === 'label' && /^logo-(?!file)/.test(String(e.props['for']))).map((l) => textOf(l.props.children)),
    ['Centricity Invictus Private Wealth', 'OneDigital', 'Centricity Global Private Client']);
  assert.ok(!all.some((e) => /no logo/i.test(textOf(e.props.children))) && !all.some((e) => e.props['id'] === 'logo-none'), 'no "No logo"');
  assert.ok(all.some((e) => e.props['id'] === 'logo-file' && e.props['accept'] === 'image/png,image/jpeg'), 'the upload');
  (radios[2]!.props['onChange'] as () => void)();
  assert.equal(picked[0]?.id, 'gpc');
  assert.equal(radios.filter((r) => r.props['checked'] === true).length, 1);
});

test('the chosen logo is shown under the chooser: dark form on light slides, light form on dark title bars; an upload as given', async () => {
  for (const l of LOGOS) {
    const all = await draw(l);
    const imgs = all.filter((e) => e.type === 'img');
    assert.deepEqual(imgs.map((i) => [i.props['src'], i.props['alt']]), [[l.darkUri, `${l.label}, on light slides`], [l.dataUri, `${l.label}, on dark title bars`]], l.id);
    assert.deepEqual(all.filter((e) => e.type === 'figcaption').map((f) => textOf(f.props.children)), ['on light slides', 'on dark title bars']);
    assert.ok(all.some((e) => e.type === 'figure' && /logo-preview-dark/.test(String(e.props['class']))), 'the dark chip');
  }
  const up = await draw(UPLOAD);
  assert.deepEqual(up.filter((e) => e.type === 'img').map((i) => i.props['src']), [UPLOAD.dataUri, UPLOAD.dataUri]);
  assert.ok(up.some((e) => e.props['id'] === 'logo-uploaded'), 'the upload is a choice once uploaded');
});

test('CR-0062: an uploaded logo with a solid ground: one line under the previews says what the slides show; a see-through upload and a built-in logo have none', async () => {
  const mod = await entry();
  const AS_IT_IS = ' An uploaded logo is placed as it is on every slide; a built-in logo has a form for each ground.';
  const WHITE_PAGES = '(the logo page, the cover, the section dividers and the closing slide)';
  const LINE = {
    white: `This logo has a solid background: on the black title bars of the slides it shows as a box of that colour.${AS_IT_IS}`,
    coloured: `This logo has a solid background that is not white: it shows as a box of that colour on the black title bars of the slides, and on the white pages too ${WHITE_PAGES}.${AS_IT_IS}`,
    unread: `This logo has a solid background: on the black title bars of the slides it shows as a box of that colour, and on the white pages too ${WHITE_PAGES} unless that colour is white.${AS_IT_IS}`,
  };
  assert.deepEqual([mod.LOGO_SOLID_GROUND, mod.LOGO_COLOURED_GROUND, mod.LOGO_UNREAD_GROUND], [LINE.white, LINE.coloured, LINE.unread]);
  for (const t of Object.values(LINE)) assert.ok(!/[\u2013\u2014]/.test(t), 'no en or em dash');
  const lineOf = (all: VNode[]): string[] => all.filter((e) => e.props['id'] === 'logo-solid-ground').map((e) => textOf(e.props.children));
  // The test's upload is a grey PNG with no alpha channel: a solid ground. Node has no canvas, so its pixels are not read and its
  // colour is not known: the line says what is certain (the black title bars) and what depends on the colour (the white pages).
  assert.equal(solidGround(UPLOAD.dataUri), true);
  const solid = await draw(UPLOAD);
  assert.deepEqual(lineOf(solid), [LINE.unread]);
  assert.deepEqual(solid.filter((e) => e.props['id'] === 'logo-solid-ground').map((e) => [e.type, e.props['class']]), [['p', 'field-help']]);
  // the same picture's header with an alpha channel (colour type 6): see-through by its file, so no line while its pixels are not read
  const bytes = Buffer.from(UPLOAD.dataUri.slice(UPLOAD.dataUri.indexOf(',') + 1), 'base64');
  bytes[25] = 6;
  const clear: LogoAsset = { ...UPLOAD, dataUri: `data:image/png;base64,${bytes.toString('base64')}` };
  assert.equal(solidGround(clear.dataUri), false);
  assert.deepEqual(lineOf(await draw(clear)), []);
  for (const l of LOGOS) assert.deepEqual(lineOf(await draw(l)), [], l.id);
  // a built-in logo is never read for its ground: only the upload is
  assert.deepEqual(lineOf(await draw({ ...UPLOAD, id: 'invictus' })), []);

  // After its review: once the browser has read the picture's corner pixels, they decide, whatever the file type. The chooser's
  // line, drawn with them (the read itself needs a canvas, so it runs in a browser only):
  const four = (p: Pixel): Pixel[] => [p, p, p, p];
  const withPixels = (logo: LogoAsset, corners: Pixel[] | null): string[] => lineOf(flat(mod, mod.h(mod.LogoGroundLine, { logo, corners })));
  const WHITE: Pixel = [255, 255, 255, 255], CREAM: Pixel = [255, 250, 235, 255], NONE: Pixel = [0, 0, 0, 0];
  assert.deepEqual(withPixels(clear, four(WHITE)), [LINE.white], 'a 32-bit PNG painted white: the box on the black title bars');
  assert.deepEqual(withPixels(clear, four(CREAM)), [LINE.coloured], 'a 32-bit PNG painted cream: a box on the white pages too, each named');
  assert.deepEqual(withPixels(clear, four(NONE)), [], 'see-through at its corners: no line');
  assert.deepEqual(withPixels(clear, null), [], 'not read yet: its file says see-through');
  assert.deepEqual(withPixels(UPLOAD, four(WHITE)), [LINE.white], 'a PNG with no alpha channel, white: the white pages are not named');
  assert.deepEqual(withPixels(UPLOAD, four(CREAM)), [LINE.coloured]);
  assert.deepEqual(withPixels(UPLOAD, null), [LINE.unread]);
  for (const page of ['the logo page', 'the cover', 'the section dividers', 'the closing slide']) assert.ok(LINE.coloured.includes(page) && LINE.unread.includes(page) && !LINE.white.includes(page), page);
});
