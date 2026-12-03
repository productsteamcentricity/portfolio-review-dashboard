// covers: E-73 E-74 U-45 U-46 U-68 AC-20 M9a
// Deck frame part 2, fix round (W-24b): the review's B1, B2, F1, F2, F3 and the C-08 marker (F4).
// A final deck can never hold the placeholder; one explicit mode decides final or preview; a plan drift is a refusal of
// the builder, not a throw at import; the guards look at what is rendered; the numbering follows the slides produced.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildDeckManifest, type DeckFacts, type DeckManifest } from '../../../app/src/exports/pptx/deck-manifest.ts';
import { SLIDE_MANIFEST } from '../../../app/src/exports/pptx/manifest.ts';
import { buildDeckFromIds, buildSectionsDeck, buildSelectedDeck, type ContentRenderer, type FrameBuild } from '../../../app/src/exports/pptx/frame-build.ts';
import { renderC08 } from '../../../app/src/exports/pptx/components/C-08-asset-allocation.ts';
import { C05_NAMES, DISCLAIMER_PLACEHOLDER, disclaimerGuard } from '../../../app/src/exports/pptx/components/C-05-disclaimer.ts';
import { addChrome } from '../../../app/src/exports/pptx/chrome.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { loadPptxGenJS } from '../../helpers/pptxgenjs.ts';
import { slideInventory, type Slide } from '../../helpers/slide-inventory.ts';
import { NOW, pngDataUri, standardVM } from './sample-vm.ts';

const lib = loadPptxGenJS();
const LOGO = { dataUri: pngDataUri(400, 100), widthPx: 400, heightPx: 100 };
const MARKER = 'Preview build, not for client use';
const TEXT = 'Synthetic approved disclaimer, one paragraph.';
const MARKER_SHAPE = 'chrome preview marker';

const synth: ContentRenderer = (pptx, s, ctx) => {
  addChrome(pptx.addSlide(), { title: s.title, page: 1, pages: 1, logo: ctx.logo, previewMarker: ctx.previewMarker, footnote: '' });
  return { pages: 1, charts: [] };
};
const CONTENT = { 'C-04': synth, 'C-21': synth, 'C-25': synth };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const opts = (over: Record<string, unknown> = {}): any => ({
  title: 'Synthetic Family Portfolio review', logo: LOGO, artwork: null, coverText: null, mode: 'final', previewMarker: null,
  disclaimer: { text: TEXT, source: null }, content: CONTENT, now: NOW, ...over,
});
const FACTS: DeckFacts = { mode: 'RO', rendered: ['C-04', 'C-08', 'C-21', 'C-25'], data: { 'C-04': { present: true } } };
const M = buildDeckManifest(FACTS);
const IDS = ['C-01', 'C-03:annexure', 'C-25', 'C-05', 'C-06'];

const build = (o: Record<string, unknown> = {}, ids: readonly string[] = IDS, m: DeckManifest = M): Promise<FrameBuild> =>
  buildDeckFromIds(m, ids, opts(o), lib);
const inv = async (b: FrameBuild): Promise<Slide[]> => (await slideInventory(b.bytes, lib.JSZip)).slides;
const hasPlaceholder = (slides: Slide[]): boolean => slides.some((s) => s.shapes.some((o) => o.name === C05_NAMES.placeholder));
const markerCount = (slides: Slide[]): number => slides.filter((s) => s.shapes.some((o) => o.name === MARKER_SHAPE)).length;

test('B1: approved text that is the placeholder, holds it, or shows nothing is refused in a final deck', async () => {
  const bad = [
    DISCLAIMER_PLACEHOLDER, `  ${DISCLAIMER_PLACEHOLDER}\n`, `Some words. ${DISCLAIMER_PLACEHOLDER}`, '[DISCLAIMER TEXT NOT SUPPLIED',
    '[disclaimer​ text not supplied: x]', '［DISCLAIMER TEXT NOT SUPPLIED',
    '​', '﻿', '', '   ', ' \n\t ', ' ', ' ​﻿⁠', '\u0007\u0000',
  ];
  for (const text of bad) {
    assert.notEqual(disclaimerGuard({ text, source: null }, true, cambria), null, JSON.stringify(text));
    await assert.rejects(build({ disclaimer: { text, source: null } }), /disclaimer/i, JSON.stringify(text));
  }
  // A genuine text still passes.
  assert.equal(disclaimerGuard({ text: TEXT, source: null }, true, cambria), null);
  assert.equal((await inv(await build())).length, 5);
});

test('B1: in a preview deck the same texts show the marked placeholder, never the text as if approved', async () => {
  for (const text of [DISCLAIMER_PLACEHOLDER, '​', ' ']) {
    const slides = await inv(await build({ mode: 'preview', previewMarker: MARKER, disclaimer: { text, source: null } }));
    assert.ok(hasPlaceholder(slides), JSON.stringify(text));
    assert.equal(markerCount(slides), slides.length);
  }
});

test('B2: the mode is explicit; every combination of mode and marker', async () => {
  const noMarker = [null, undefined];
  const emptyish = ['', '   ', '​', ' ', '﻿'];
  // final: no marker, approved text.
  for (const previewMarker of noMarker) {
    const slides = await inv(await build({ mode: 'final', previewMarker }));
    assert.equal(markerCount(slides), 0);
    assert.ok(!hasPlaceholder(slides));
  }
  for (const previewMarker of [MARKER, ...emptyish]) await assert.rejects(build({ mode: 'final', previewMarker }), /final deck/i, JSON.stringify(previewMarker));
  await assert.rejects(build({ mode: 'final', disclaimer: null }), /final deck is refused/);
  // preview: a visible marker is required and every slide draws it; the placeholder may stand.
  for (const previewMarker of [null, undefined, ...emptyish]) await assert.rejects(build({ mode: 'preview', previewMarker }), /preview/i, JSON.stringify(previewMarker));
  for (const disclaimer of [null, { text: TEXT, source: null }]) {
    const slides = await inv(await build({ mode: 'preview', previewMarker: MARKER, disclaimer }));
    assert.equal(markerCount(slides), slides.length);
    assert.equal(hasPlaceholder(slides), disclaimer === null);
  }
  // no mode, or a mode that is not one of the two: refused whatever else is given.
  for (const mode of [undefined, null, '', 'release', 'Final', 'PREVIEW']) {
    await assert.rejects(build({ mode, previewMarker: null }), /mode/i, String(mode));
    await assert.rejects(build({ mode, previewMarker: MARKER, disclaimer: null }), /mode/i, String(mode));
  }
});

test('B2 / F4: the real C-08 slide follows the one mode: no "Preview build" in a final deck, the marker in a preview', async () => {
  const vm = standardVM({ channel: 'preview' });
  assert.equal(vm.meta.previewMarker, MARKER);
  const c08: ContentRenderer = (pptx, _s, ctx) => {
    const r = renderC08(pptx, { ...vm, meta: { ...vm.meta, previewMarker: ctx.previewMarker } }, { logo: ctx.logo, measure: cambria });
    return { pages: r.pages, charts: r.charts };
  };
  const ids = ['C-01', 'C-03:portfolio-overview', 'C-08', 'C-05', 'C-06'];
  const fin = await inv(await build({ content: { ...CONTENT, 'C-08': c08 } }, ids));
  assert.equal(markerCount(fin), 0);
  assert.ok(!JSON.stringify(fin.map((s) => s.xml)).includes('Preview build'));
  // A renderer that keeps the review's own marker (not the frame's) in a final deck is refused from what the file shows.
  const stale: ContentRenderer = (pptx, _s, ctx) => {
    const r = renderC08(pptx, vm, { logo: ctx.logo, measure: cambria });
    return { pages: r.pages, charts: r.charts };
  };
  await assert.rejects(build({ content: { ...CONTENT, 'C-08': stale } }, ids), /final deck is refused.*preview marker/);
  // And a renderer that draws none in a preview deck.
  const bare: ContentRenderer = (pptx, _s, ctx) => {
    const r = renderC08(pptx, { ...vm, meta: { ...vm.meta, previewMarker: null } }, { logo: ctx.logo, measure: cambria });
    return { pages: r.pages, charts: r.charts };
  };
  await assert.rejects(build({ content: { ...CONTENT, 'C-08': bare }, mode: 'preview', previewMarker: MARKER }, ids), /preview deck is refused.*no preview marker/);
  const pre = await inv(await build({ content: { ...CONTENT, 'C-08': c08 }, mode: 'preview', previewMarker: MARKER }, ids));
  assert.equal(markerCount(pre), pre.length);
});

test('F1: a plan drift is a refusal returned by the builder, not a throw at import', async () => {
  // This file imported the module without throwing. A manifest that disagrees with the plan refuses the build.
  const drifted = structuredClone(SLIDE_MANIFEST);
  drifted.sections[0]!.title = 'Not the plan title';
  await assert.rejects(build({ slideManifest: drifted }), /disagree.*Not the plan title/);
  const extra = structuredClone(SLIDE_MANIFEST);
  extra.sections[0]!.components.push({ id: 'C-99', include: 'data' } as never);
  await assert.rejects(build({ slideManifest: extra }), /C-99/);
  assert.equal((await inv(await build({ slideManifest: structuredClone(SLIDE_MANIFEST) }))).length, 5);
});

const withRole = (m: DeckManifest, id: string, role: string): DeckManifest => ({
  ...m, slides: m.slides.map((s) => (s.id === id ? { ...s, role: role as never } : s)),
});

test('F2: the guard is on what is rendered: one disclaimer slide, at most one closing, in the documented positions', async () => {
  // C-05 turned into a closing slide: no disclaimer role left, two closings.
  await assert.rejects(build({}, IDS, withRole(M, 'C-05', 'closing')), /disclaimer/i);
  // C-06 turned into a disclaimer slide: two disclaimers.
  await assert.rejects(build({}, IDS, withRole(M, 'C-06', 'disclaimer')), /disclaimer/i);
  // C-01 turned into a closing slide: two closings (and one not last).
  await assert.rejects(build({}, IDS, withRole(M, 'C-01', 'closing')), /closing/i);
  // A hand-made order: the closing before the disclaimer.
  const order = (ids: string[]): DeckManifest => ({ ...M, slides: ids.map((id) => M.slides.find((s) => s.id === id) as never) });
  await assert.rejects(build({}, IDS, order(['C-01', 'C-03:annexure', 'C-25', 'C-06', 'C-05'])), /position|last|before/i);
  // The proper plan still builds.
  assert.equal((await inv(await build())).length, 5);
});

test('F3: the numbering follows the slides produced; a renderer whose count differs is refused', async () => {
  const under: ContentRenderer = (pptx, s, ctx) => { synth(pptx, s, ctx); synth(pptx, s, ctx); return { pages: 1, charts: [] }; };
  const over: ContentRenderer = (pptx, s, ctx) => { synth(pptx, s, ctx); return { pages: 3, charts: [] }; };
  const none: ContentRenderer = () => ({ pages: 1, charts: [] });
  for (const r of [under, over, none]) await assert.rejects(build({ content: { ...CONTENT, 'C-25': r } }), /reported|produced/i);
  const ok = await build();
  assert.equal(ok.slides, (await inv(ok)).length);
  assert.deepEqual(ok.numbering.map((n) => n.first), [1, 2, 3, 4, 5]);
});

test('sections deck builds through the same rules (final, then preview)', async () => {
  const f = await buildSectionsDeck(M, ['annexure'], opts(), lib);
  assert.equal(f.kind, 'deck');
  const p = await buildSectionsDeck(M, ['annexure'], opts({ mode: 'preview', previewMarker: MARKER, disclaimer: null }), lib);
  assert.equal(p.kind, 'deck');
  await assert.rejects(buildSectionsDeck(M, ['annexure'], opts({ mode: undefined }), lib), /mode/i);
});

test('B3: mode, marker and disclaimer text are read once; a changing accessor cannot make a final-looking placeholder deck', async () => {
  let reads = 0;
  const modeGetter = { ...opts({ disclaimer: null }) };
  Object.defineProperty(modeGetter, 'mode', { get: () => (++reads === 1 ? 'final' : 'preview'), enumerable: true });
  await assert.rejects(buildDeckFromIds(M, IDS, modeGetter, lib), /final deck is refused/);
  let textReads = 0;
  const disclaimer = { source: null };
  Object.defineProperty(disclaimer, 'text', { get: () => (++textReads === 1 ? TEXT : DISCLAIMER_PLACEHOLDER), enumerable: true });
  const b = await build({ disclaimer });
  const slides = await inv(b);
  assert.ok(!hasPlaceholder(slides));
  assert.equal(textReads, 1);
  const markerGetter = { ...opts({ mode: 'preview' }) };
  let m = 0;
  Object.defineProperty(markerGetter, 'previewMarker', { get: () => (++m === 1 ? MARKER : null), enumerable: true });
  const pre = await inv(await buildDeckFromIds(M, IDS, markerGetter, lib));
  assert.equal(markerCount(pre), pre.length);
  await assert.rejects(build({ disclaimer: { text: 5, source: null } }), /string/);
});

test('B3b: a final file holding the placeholder shape or text is refused whatever the options said', async () => {
  const sneaky: ContentRenderer = (pptx, s, ctx) => {
    const slide = pptx.addSlide();
    addChrome(slide, { title: s.title, page: 1, pages: 1, logo: ctx.logo, previewMarker: ctx.previewMarker, footnote: '' });
    slide.addText(DISCLAIMER_PLACEHOLDER, { x: 1, y: 1, w: 5, h: 1, objectName: 'other' });
    return { pages: 1, charts: [] };
  };
  await assert.rejects(build({ content: { ...CONTENT, 'C-25': sneaky } }), /placeholder/);
  const named: ContentRenderer = (pptx, s, ctx) => {
    const slide = pptx.addSlide();
    addChrome(slide, { title: s.title, page: 1, pages: 1, logo: ctx.logo, previewMarker: ctx.previewMarker, footnote: '' });
    slide.addText('x', { x: 1, y: 1, w: 5, h: 1, objectName: C05_NAMES.placeholder });
    return { pages: 1, charts: [] };
  };
  await assert.rejects(build({ content: { ...CONTENT, 'C-25': named } }), /placeholder/);
});

test('F5: a preview marker needs three letters or digits', async () => {
  for (const previewMarker of ['.', '..', '--- !!', 'ab', 'a b']) await assert.rejects(build({ mode: 'preview', previewMarker }), /preview/i, previewMarker);
  assert.equal((await inv(await build({ mode: 'preview', previewMarker: 'Test' }))).length, 5);
});

test('F6: the full scope requires the closing slide', async () => {
  const noClosing: DeckManifest = { ...M, slides: M.slides.map((s) => (s.role === 'closing' ? { ...s, dataPresent: false, reason: 'removed' } : s)) };
  const r = await buildSelectedDeck(M, { scope: 'full' }, opts({ content: { ...CONTENT, 'C-08': synth } }), lib);
  assert.equal(r.kind, 'deck');
  await assert.rejects(buildSelectedDeck(noClosing, { scope: 'full' }, opts({ content: { ...CONTENT, 'C-08': synth } }), lib), /closing/i);
  // picked scope: the closing may be left out, as before.
  const picked = await buildDeckFromIds(M, ['C-01', 'C-03:annexure', 'C-25', 'C-05'], opts(), lib);
  assert.equal(picked.slides, 4);
});
