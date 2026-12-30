// covers: U-07 E-73 E-74 U-45 AC-20
// CR-0062: the logo page (C-56), the first page of a deck, before the cover: the logo the analyst chose, alone, centred on a white
// page. Its place in the plan and in the picker; the page read back from the file (its own layout, the logo once on the layout in
// its form for a white ground, no object and no text on the slide, not even the marker of a preview build); no logo, no page; and
// the two guards of the preview marker, whose exemption names that one slide only. Synthetic names; PowerPoint is never started.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { CLIENT_PLAN, DECK_ONLY } from '../../../app/src/exports/pptx/client-plan.ts';
import { buildDeckManifest, isBuilt, type DeckFacts } from '../../../app/src/exports/pptx/deck-manifest.ts';
import { buildPicker, resolveSelection } from '../../../app/src/exports/pptx/deck-picker.ts';
import { buildDeckFromIds, type ContentRenderer } from '../../../app/src/exports/pptx/frame-build.ts';
import { chromeSlide, LAYOUT_NAMES } from '../../../app/src/exports/pptx/chrome.ts';
import { C56_ID, C56_LAYOUT, C56_TITLE, centredLogo } from '../../../app/src/exports/pptx/components/C-56-logo-page.ts';
import { scanMarker } from '../../../app/src/exports/pptx/screen-deck.ts';
import { builtInLogos } from '../../../app/src/views/logo.ts';
import { loadPptxGenJS } from '../../helpers/pptxgenjs.ts';
import { REPO } from '../../helpers/sheetjs.ts';
import { readPackage } from '../../helpers/pptx-package.ts';
import { slideInventory } from '../../helpers/slide-inventory.ts';
import { NOW, pngDataUri } from './sample-vm.ts';

const lib = loadPptxGenJS();
const brand = JSON.parse(fs.readFileSync(path.join(REPO, 'app', 'src', 'config', 'brand-logos.json'), 'utf8')) as { logos: Array<{ id: string; label: string; dataUri: string; darkUri?: string }> };
const LOGOS = builtInLogos(brand.logos);
const UPLOAD = { dataUri: pngDataUri(300, 200), widthPx: 300, heightPx: 200 };
const MARKER = 'Preview build, not for client use';
const bytesOf = (uri: string): Buffer => Buffer.from(uri.slice(uri.indexOf(',') + 1), 'base64');

const synth: ContentRenderer = (pptx, s, ctx) => {
  chromeSlide(pptx, { title: s.title, page: 1, pages: 1, logo: ctx.logo, previewMarker: ctx.previewMarker, footnote: '' });
  return { pages: 1, charts: [] };
};
/** A renderer that forgets the marker it is given. */
const unmarked: ContentRenderer = (pptx, s, ctx) => {
  chromeSlide(pptx, { title: s.title, page: 1, pages: 1, logo: ctx.logo, previewMarker: null, footnote: '' });
  return { pages: 1, charts: [] };
};
const FACTS: DeckFacts = { mode: 'RO', rendered: ['C-08', 'C-21'], data: {} };
const M = buildDeckManifest(FACTS);
const IDS = [C56_ID, 'C-01', 'C-03:portfolio-overview', 'C-08', 'C-03:holdings-performance', 'C-21', 'C-05', 'C-06'];
type AnyLogo = { dataUri: string; darkUri?: string; widthPx: number; heightPx: number } | null;

async function deck(logo: AnyLogo, over: { mode?: 'final' | 'preview'; ids?: string[]; content?: Record<string, ContentRenderer> } = {}) {
  const mode = over.mode ?? 'preview';
  const build = await buildDeckFromIds(M, over.ids ?? IDS, {
    title: 'Synthetic Family Portfolio review', logo, mode, previewMarker: mode === 'preview' ? MARKER : null, now: NOW,
    disclaimer: mode === 'preview' ? null : { text: 'Synthetic approved text.', source: null }, content: over.content ?? { 'C-08': synth, 'C-21': synth },
  }, lib);
  return { build, inv: await slideInventory(build.bytes, lib.JSZip), pkg: readPackage(build.bytes) };
}

test('the plan: the logo page is the first slide of the client deck, in both modes, drawn by the deck itself and ticked as the cover is', () => {
  assert.deepEqual([C56_ID, C56_TITLE], ['C-56', 'Logo page']);
  assert.deepEqual(CLIENT_PLAN[0]!.slides, ['C-56', 'C-01'], 'the opening section: the logo page, then the cover');
  assert.deepEqual(DECK_ONLY.find((x) => x.id === 'C-56'), { id: 'C-56', title: 'Logo page', rule: 'always', role: 'logo', drawn: true });
  assert.deepEqual(DECK_ONLY.filter((x) => x.role !== 'content').map((x) => x.id), ['C-56'], 'the one deck-only slide that is not a content slide');
  for (const mode of ['RO', 'RB'] as const) {
    for (const rendered of [undefined, [] as string[], ['C-08']]) {
      const m = buildDeckManifest({ mode, data: {}, ...(rendered ? { rendered } : {}) });
      const first = m.slides[0]!;
      assert.deepEqual([first.id, first.title, first.role, first.section, first.position, first.dataPresent, first.byDefault], ['C-56', 'Logo page', 'logo', 'opening', 1, true, true], mode);
      assert.equal(m.slides[1]!.id, 'C-01');
      assert.equal(m.slides.filter((s) => s.role === 'logo').length, 1);
      const entry = buildPicker(m).groups[0]!.entries[0]!;
      assert.deepEqual([entry.id, entry.title, entry.state, entry.selectedByDefault, entry.reason], ['C-56', 'Logo page', 'selectable', true, null], 'offered and ticked, whatever content can be built');
    }
  }
  assert.equal(isBuilt('C-56'), true);
  assert.equal(isBuilt('C-56', []), true, 'a frame slide: built whatever the list of content renderers');
});

test('the selection: first in the full deck; a deck of one section, and a pick without it, have no logo page', () => {
  assert.deepEqual(resolveSelection(M, { scope: 'full' }).ids.slice(0, 3), ['C-56', 'C-01', 'C-03:portfolio-overview']);
  assert.deepEqual(resolveSelection(M, { scope: 'section', sectionId: 'portfolio-overview' }).ids, ['C-08', 'C-05'], 'a section download: its slides and the disclaimer');
  assert.deepEqual(resolveSelection(M, { scope: 'picked', ids: ['C-01', 'C-08'] }).ids, ['C-01', 'C-03:portfolio-overview', 'C-08', 'C-05'], 'unticked: left out');
  assert.deepEqual(resolveSelection(M, { scope: 'picked', ids: ['C-56', 'C-01', 'C-08'] }).ids, ['C-56', 'C-01', 'C-03:portfolio-overview', 'C-08', 'C-05']);
  assert.deepEqual(resolveSelection(M, { scope: 'sections', sectionIds: ['portfolio-overview'] }).ids.slice(0, 2), ['C-56', 'C-01'], 'a deck of sections opens as the full deck does');
});

test('the page: its own layout with the logo once, dark form on white, centred in its room; the slide holds no object and no text', async () => {
  for (const logo of [...LOGOS, UPLOAD as AnyLogo & { id?: string }]) {
    const what = (logo as { id?: string }).id ?? 'upload';
    const { build, inv, pkg } = await deck(logo);
    assert.deepEqual(build.built, IDS, what);
    assert.deepEqual(build.numbering[0], { id: 'C-56', section: 'opening', first: 1, pages: 1 });
    assert.deepEqual(build.sections[0], { id: 'opening', title: 'Opening', first: 1, slides: 2 });
    const s = inv.slides[0]!;
    assert.equal(s.layout.name, LAYOUT_NAMES.logoPage, what);
    assert.equal(LAYOUT_NAMES.logoPage, 'Logo page, white ground');
    assert.equal(inv.slides.filter((x) => x.layout.name === LAYOUT_NAMES.logoPage).length, 1, 'one slide of the deck uses that layout');
    // the slide's own part: no shape, no picture, no table, no chart, no text, no ground of its own
    assert.doesNotMatch(s.xml, /<p:sp>|<p:sp |<p:pic>|<p:pic |<p:graphicFrame|<a:t>|<p:bg>/, what);
    assert.equal(s.notes, '');
    assert.equal(s.tables.length + s.charts.length, 0);
    // what the reader sees: the layout's one object, the logo
    assert.deepEqual(s.shapes.map((o) => [o.kind, o.name, o.layer, o.hasText]), [['picture', 'placeholder logo', 'layout', false]], what);
    const layoutXml = Buffer.from(pkg.z.files.get(s.layout.part)!).toString('utf8');
    assert.doesNotMatch(layoutXml, /<a:t>[^<]/, 'no text on the layout');
    assert.doesNotMatch(layoutXml, /<p:bg>[\s\S]*<a:srgbClr val="(?!FFFFFF)/, 'a white ground');
    const media = pkg.rels.get(s.layout.part)!.filter((r) => /^ppt\/media\//.test(r.part));
    assert.equal(media.length, 1, 'the logo once');
    const want = 'darkUri' in (logo as object) && (logo as { darkUri?: string }).darkUri ? (logo as { darkUri: string }).darkUri : logo!.dataUri;
    assert.ok(Buffer.from(pkg.z.files.get(media[0]!.part)!).equals(bytesOf(want)), `${what}: the form for a white ground; an upload as given`);
    assert.ok(!(pkg.rels.get(s.part) ?? []).some((r) => /^ppt\/media\//.test(r.part)), 'the slide refers to no picture');
    // centred on the 960 x 540 pt slide, in a room 5.8 in wide and 1.6 in high, its shape kept, as large as the room allows;
    // CR-0081: the logo whose tagline runs past its word has a room 7 in wide, so that its word is as large as before
    const p = s.shapes[0]!;
    const room = { w: (what === 'gpc' ? 7 : 5.8) * 72, h: 1.6 * 72 };
    assert.ok(Math.abs(p.x + p.w / 2 - 480) <= 0.05 && Math.abs(p.y + p.h / 2 - 270) <= 0.05, `${what}: centre ${p.x + p.w / 2}, ${p.y + p.h / 2}`);
    assert.ok(p.w <= room.w + 0.05 && p.h <= room.h + 0.05 && (Math.abs(p.w - room.w) <= 0.05 || Math.abs(p.h - room.h) <= 0.05), `${what}: ${p.w} x ${p.h}`);
    assert.ok(Math.abs(p.w / p.h - logo!.widthPx / logo!.heightPx) <= 0.01, `${what}: the logo's shape is kept`);
  }
});

test('the logo\'s box in its room: known answers for a wide and a tall logo; a size of nothing is refused', () => {
  const r = (b: { x: number; y: number; w: number; h: number }): number[] => [b.x, b.y, b.w, b.h].map((v) => Math.round((v / 72) * 1000) / 1000);
  assert.deepEqual(r(C56_LAYOUT.logo), [3.767, 2.95, 5.8, 1.6]);
  assert.deepEqual(r(C56_LAYOUT.logoTall), [3.167, 2.95, 7, 1.6]);
  // 1353 x 312 px: as high as the room, 1.6 x 1353 / 312 = 6.9385 in wide, (13.3334 - 6.9385) / 2 = 3.1975 from the left; without its id, in the common room
  assert.deepEqual(r(centredLogo({ widthPx: 1353, heightPx: 312, id: 'gpc' })), [3.197, 2.95, 6.938, 1.6]);
  assert.deepEqual(r(centredLogo({ widthPx: 1353, heightPx: 312 })), [3.767, 3.081, 5.8, 1.337]);
  assert.deepEqual(r(centredLogo({ widthPx: 1353, heightPx: 312, id: 'invictus' })), [3.767, 3.081, 5.8, 1.337]);
  // 800 x 100 px: as wide as the room (5.8 in), 0.725 in high, 2.95 + (1.6 - 0.725) / 2 = 3.3875 from the top
  assert.deepEqual(r(centredLogo({ widthPx: 800, heightPx: 100 })), [3.767, 3.388, 5.8, 0.725]);
  // 300 x 200 px: as high as the room (1.6 in), 2.4 in wide, 3.7667 + (5.8 - 2.4) / 2 = 5.4667 from the left
  assert.deepEqual(r(centredLogo({ widthPx: 300, heightPx: 200 })), [5.467, 2.95, 2.4, 1.6]);
  assert.deepEqual(r(centredLogo({ widthPx: 50, heightPx: 100 }, { x: 0, y: 0, w: 144, h: 72 })), [0.75, 0, 0.5, 1]);
  assert.throws(() => centredLogo({ widthPx: 0, heightPx: 10 }), /logo size must be positive/);
});

test('no logo: no logo page, never an empty one; the deck opens with the cover', async () => {
  const { build, inv } = await deck(null);
  assert.deepEqual(build.built, IDS.slice(1));
  assert.deepEqual(build.numbering[0], { id: 'C-01', section: 'opening', first: 1, pages: 1 });
  assert.ok(!inv.slides.some((s) => s.layout.name === LAYOUT_NAMES.logoPage));
});

test('a preview build: the marker on every slide but the logo page; a final deck: on none', async () => {
  const pre = await deck(LOGOS[0]!);
  assert.deepEqual(pre.inv.slides.map((s) => s.shapes.filter((o) => o.name === 'chrome preview marker').map((o) => o.text)), [[], ...IDS.slice(1).map(() => [MARKER])]);
  const fin = await deck(LOGOS[0]!, { mode: 'final' });
  assert.deepEqual(fin.build.built, IDS);
  assert.ok(fin.inv.slides.every((s) => !s.shapes.some((o) => o.name === 'chrome preview marker')));
  assert.equal(fin.inv.slides[0]!.layout.name, LAYOUT_NAMES.logoPage);
});

test('the guards: the exemption names the logo page only; any other slide without the marker, and a logo page with text, refuse the deck', async () => {
  // the frame builder counts every slide but the logo page: seven slides are due the marker, and one content slide without it refuses
  await assert.rejects(deck(LOGOS[0]!, { content: { 'C-08': unmarked, 'C-21': synth } }), /A preview deck is refused: 1 of 7 slide\(s\) show no preview marker/);
  await assert.rejects(deck(null, { content: { 'C-08': unmarked, 'C-21': synth } }), /A preview deck is refused: 1 of 7 slide\(s\) show no preview marker/);
  // the scan of the finished file (screen-deck.ts), told the logo page's slide number
  const { build } = await deck(LOGOS[0]!);
  const page = new Set(build.numbering.filter((n) => n.id === C56_ID).map((n) => n.first));
  assert.deepEqual([...page], [1]);
  await scanMarker(build.bytes, lib, page);
  await assert.rejects(scanMarker(build.bytes, lib), /A preview deck is refused: 1 slide\(s\) do not show/, 'not told which slide: the page without the marker is counted');
  await assert.rejects(scanMarker(build.bytes, lib, new Set([2])), /A preview deck is refused: 2 slide\(s\) do not show/, 'another slide named: the logo page is counted, and the cover holds text');
  const edited = async (slide: number, change: (xml: string) => string): Promise<Uint8Array> => {
    const zip = await lib.JSZip.loadAsync(build.bytes);
    const name = `ppt/slides/slide${slide}.xml`;
    const xml = await zip.file(name)!.async('string');
    const next = change(xml);
    assert.notEqual(next, xml, `slide ${slide} is changed`);
    zip.file(name, next);
    return zip.generateAsync({ type: 'uint8array' });
  };
  for (let n = 2; n <= IDS.length; n++) {
    await assert.rejects(scanMarker(await edited(n, (x) => x.split(MARKER).join('Sample words')), lib, page), /A preview deck is refused: 1 slide\(s\) do not show/, `slide ${n} without its marker`);
  }
  const withText = await edited(1, (x) => x.replace('</p:spTree>', '<p:sp><p:nvSpPr><p:cNvPr id="90" name="Sample text"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:p><a:r><a:t>Sample words</a:t></a:r></a:p></p:txBody></p:sp></p:spTree>'));
  await assert.rejects(scanMarker(withText, lib, page), /A preview deck is refused: 1 slide\(s\) do not show/, 'a logo page that holds text is not the logo page');
});
