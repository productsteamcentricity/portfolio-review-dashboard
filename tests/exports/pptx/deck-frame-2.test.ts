// covers: E-73 E-74 U-45 U-46 U-68 AC-20 M9a E-110
// The deck frame, part 2 (deck-design-system.md §1, §4, §6; Q-07, Q-40; KI-124 class): the review's follow-ups
// (no lone divider, plan order, the disclaimer required, "nothing selected", one source of truth with manifest.ts) and
// plan piece A30 (the disclaimer slide with its Q-07 guard, the closing slide, per-section downloads), read back from
// the produced file as zip/XML. PowerPoint is never started. Synthetic names and text only.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildDeckManifest, isBuilt, planDrift, type DeckFacts } from '../../../app/src/exports/pptx/deck-manifest.ts';
import { RENDERED_COMPONENTS, SLIDE_MANIFEST, type SlideManifest } from '../../../app/src/exports/pptx/manifest.ts';
import { buildPicker, NOTHING_SELECTED, REASON_NO_PRODUCIBLE, resolveSelection, type SelectionRequest } from '../../../app/src/exports/pptx/deck-picker.ts';
import { buildDeckFromIds, buildSectionsDeck, buildSelectedDeck, type ContentRenderer, type FrameBuild } from '../../../app/src/exports/pptx/frame-build.ts';
import { renderC08 } from '../../../app/src/exports/pptx/components/C-08-allocation-slide.ts';
import { C05_NAMES, DISCLAIMER_PLACEHOLDER, disclaimerGuard } from '../../../app/src/exports/pptx/components/C-05-disclaimer.ts';
import { C06_NAMES, CLOSING_DEFAULT_TEXT } from '../../../app/src/exports/pptx/components/C-06-closing.ts';
import { chromeSlide, LAYOUT_NAMES } from '../../../app/src/exports/pptx/chrome.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { loadPptxGenJS } from '../../helpers/pptxgenjs.ts';
import { slideInventory, type Slide } from '../../helpers/slide-inventory.ts';
import { unzip, partText } from '../../helpers/unzip.ts';
import { NOW, pngDataUri, standardVM } from './sample-vm.ts';

const lib = loadPptxGenJS();
const LOGO = { dataUri: pngDataUri(400, 100), widthPx: 400, heightPx: 100 };
const MARKER = 'Preview build, not for client use';
const TEXT = 'Synthetic approved disclaimer, paragraph one.\nSynthetic paragraph two & <three>.';

const synth: ContentRenderer = (pptx, s, ctx) => {
  chromeSlide(pptx, { title: s.title, page: 1, pages: 1, logo: ctx.logo, previewMarker: ctx.previewMarker, footnote: '' });
  return { pages: 1, charts: [] };
};
const vm = standardVM();
const c08: ContentRenderer = (pptx, _s, ctx) => {
  const r = renderC08(pptx, { ...vm, meta: { ...vm.meta, previewMarker: ctx.previewMarker } }, { logo: ctx.logo, measure: cambria });
  return { pages: r.pages, charts: r.charts };
};
const CONTENT = { 'C-04': synth, 'C-08': c08, 'C-21': synth, 'C-25': synth };
const opts = (over = {}) => ({
  title: 'Synthetic Family Portfolio review', logo: LOGO, mode: 'final' as 'final' | 'preview', previewMarker: null as string | null,
  disclaimer: { text: TEXT, source: 'synthetic disclaimer file v1' } as { text: string; source: string | null } | null,
  content: CONTENT, now: NOW, ...over,
});

/** Review Only; producible content: C-04 (market update), C-08 (overview), C-21 (holdings), C-25 (annexure). */
const FACTS: DeckFacts = { mode: 'RO', rendered: ['C-04', 'C-08', 'C-21', 'C-25'], data: { 'C-04': { present: true } } };
const M = buildDeckManifest(FACTS);
const DOWNLOADABLE = M.sections.filter((s) => s.downloadable).map((s) => s.id);

async function deckOf(sectionIds: readonly string[], over = {}): Promise<{ build: FrameBuild; slides: Slide[] }> {
  const r = await buildSectionsDeck(M, sectionIds, opts(over), lib);
  assert.equal(r.kind, 'deck', r.kind === 'nothing-selected' ? r.reason : '');
  const build = (r as { deck: FrameBuild }).deck;
  return { build, slides: (await slideInventory(build.bytes, lib.JSZip)).slides };
}

const disclaimerSlides = (slides: Slide[]): number[] =>
  slides.filter((s) => s.shapes.some((o) => o.name === C05_NAMES.text || o.name === C05_NAMES.placeholder)).map((s) => s.index);

/** The package is whole: unique slide ids and relationship ids, every target there, [Content_Types].xml matches the parts. */
function checkPackage(bytes: Uint8Array): void {
  const z = unzip(bytes);
  const names = [...z.files.keys()];
  const ct = partText(z, '[Content_Types].xml');
  const overrides = [...ct.matchAll(/<Override[^>]*PartName="\/([^"]+)"/g)].map((m) => m[1] as string);
  const defaults = new Set([...ct.matchAll(/<Default[^>]*Extension="([^"]+)"/g)].map((m) => (m[1] as string).toLowerCase()));
  for (const o of overrides) assert.ok(z.files.has(o), `[Content_Types].xml names ${o}, which is not in the package`);
  for (const n of names) {
    if (n === '[Content_Types].xml') continue;
    const ext = n.slice(n.lastIndexOf('.') + 1).toLowerCase();
    assert.ok(overrides.includes(n) || defaults.has(ext), `${n} has no content type`);
  }
  const pres = partText(z, 'ppt/presentation.xml');
  const sldIds = [...pres.matchAll(/<p:sldId [^>]*id="(\d+)"/g)].map((m) => m[1]);
  const sldRids = [...pres.matchAll(/<p:sldId [^>]*r:id="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(new Set(sldIds).size, sldIds.length, 'slide ids unique');
  assert.equal(new Set(sldRids).size, sldRids.length, 'slide relationship ids unique');
  for (const rels of names.filter((n) => n.endsWith('.rels'))) {
    const xml = partText(z, rels);
    const ids = [...xml.matchAll(/<Relationship [^>]*Id="([^"]+)"/g)].map((m) => m[1]);
    assert.equal(new Set(ids).size, ids.length, `relationship ids unique in ${rels}`);
    const base = rels.replace(/_rels\/[^/]*\.rels$/, '');
    for (const m of xml.matchAll(/<Relationship ([^>]*)\/?>/g)) {
      const attrs = m[1] as string;
      if (/TargetMode="External"/.test(attrs)) continue;
      const target = /Target="([^"]+)"/.exec(attrs)?.[1] as string;
      const parts = (target.startsWith('/') ? target.slice(1) : base + target).split('/');
      const out: string[] = [];
      for (const p of parts) if (p === '..') out.pop(); else if (p !== '.' && p !== '') out.push(p);
      assert.ok(z.files.has(out.join('/')), `${rels} points at ${target}, which is not in the package`);
    }
  }
}

/** Editable: text only in text runs of shapes and table cells; the only pictures are the logos and the closing slide's photograph (D207; no picture of text). */
function checkEditable(slides: Slide[]): void {
  for (const s of slides) {
    for (const o of s.shapes) if (o.kind === 'picture') assert.ok(o.name === 'placeholder logo' || o.name === 'chrome logo' || o.name === C06_NAMES.picture, `picture ${o.name}`);
    // CR-0062: the logo page holds the logo of its layout and nothing else; every other slide has editable text
    if (s.layout.name === LAYOUT_NAMES.logoPage) assert.deepEqual(s.shapes.map((o) => [o.kind, o.name, o.hasText]), [['picture', 'placeholder logo', false]], `slide ${s.index}`);
    else assert.ok(s.shapes.some((o) => o.hasText && o.text.trim() !== ''), `slide ${s.index} has editable text`);
    assert.doesNotMatch(s.xml, /<a:blipFill[\s\S]*?<p:txBody/, 'no text drawn over a picture fill');
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Known answers: slide count and order

// CR-0035: Cost analysis C-25 is an analyst toggle, off by default: it is in a deck of sections only because the Annexure has no
// other slide here. Full: the default deck.
// CR-0062: the logo page (C-56) opens every deck that has the cover and a logo.
const ALL = ['C-56', 'C-01', 'C-03:market-update', 'C-04', 'C-03:portfolio-overview', 'C-08', 'C-03:holdings-performance', 'C-21', 'C-03:annexure', 'C-25', 'C-05', 'C-06'];

test('all sections: 12 slides in plan order; the full deck without the Annexure of toggles; empty sections reported', async () => {
  const sel = resolveSelection(M, { scope: 'sections', sectionIds: DOWNLOADABLE });
  assert.deepEqual(sel.ids, ALL);
  assert.deepEqual(resolveSelection(M, { scope: 'full' }).ids, ALL.filter((id) => id !== 'C-03:annexure' && id !== 'C-25'));
  assert.deepEqual(resolveSelection(M, { scope: 'full', include: ['C-25'] }).ids, ALL, 'Cost analysis ticked');
  assert.deepEqual(sel.left, [{ id: 'taxation', reason: REASON_NO_PRODUCIBLE }]);
  const { build, slides } = await deckOf(DOWNLOADABLE);
  assert.equal(build.slides, 12);
  assert.equal(slides.length, 12);
  assert.deepEqual(build.numbering.map((n) => [n.id, n.first, n.pages]), ALL.map((id, i) => [id, i + 1, 1]));
  assert.deepEqual(build.sections.map((s) => [s.id, s.first, s.slides]), [
    ['opening', 1, 2], ['market-update', 3, 2], ['portfolio-overview', 5, 2], ['holdings-performance', 7, 2], ['annexure', 9, 2], ['closing', 11, 2],
  ]);
  assert.deepEqual(disclaimerSlides(slides), [11]);
  // C-08 is the real renderer: a native table and native charts.
  assert.ok((slides[5] as Slide).tables.length > 0 && (slides[5] as Slide).charts.length > 0);
  checkPackage(build.bytes);
  checkEditable(slides);
});

test('one section: logo page, cover, its divider and slide, disclaimer, closing (6 slides)', async () => {
  const { build, slides } = await deckOf(['holdings-performance']);
  assert.deepEqual(build.built, ['C-56', 'C-01', 'C-03:holdings-performance', 'C-21', 'C-05', 'C-06']);
  assert.deepEqual(build.numbering.map((n) => n.first), [1, 2, 3, 4, 5, 6]);
  assert.deepEqual(build.sections.map((s) => [s.id, s.first, s.slides]), [['opening', 1, 2], ['holdings-performance', 3, 2], ['closing', 5, 2]]);
  assert.deepEqual(disclaimerSlides(slides), [5]);
  checkPackage(build.bytes);
  checkEditable(slides);
});

test('two non-adjacent sections, asked in reverse: plan order, numbered for the subset (8 slides)', async () => {
  const { build, slides } = await deckOf(['annexure', 'market-update']);
  assert.deepEqual(build.built, ['C-56', 'C-01', 'C-03:market-update', 'C-04', 'C-03:annexure', 'C-25', 'C-05', 'C-06']);
  assert.deepEqual(build.sections.map((s) => [s.id, s.first, s.slides]), [['opening', 1, 2], ['market-update', 3, 2], ['annexure', 5, 2], ['closing', 7, 2]]);
  assert.deepEqual(disclaimerSlides(slides), [7]);
  assert.deepEqual(slides.map((s) => s.shapes.find((o) => o.name === 'C-03 divider title')?.text ?? null), [null, null, 'Market Update', null, 'Annexure', null, null, null]);
  checkPackage(build.bytes);
  checkEditable(slides);
});

test('a section that is empty: alone it is "nothing selected"; beside another it adds no slide and no divider', async () => {
  const alone = await buildSectionsDeck(M, ['taxation'], opts(), lib);
  assert.equal(alone.kind, 'nothing-selected');
  assert.equal(alone.kind === 'nothing-selected' ? alone.reason : '', NOTHING_SELECTED);
  assert.deepEqual(alone.selection.left, [{ id: 'taxation', reason: REASON_NO_PRODUCIBLE }]);
  const { build, slides } = await deckOf(['taxation', 'annexure']);
  assert.deepEqual(build.built, ['C-56', 'C-01', 'C-03:annexure', 'C-25', 'C-05', 'C-06']);
  assert.deepEqual(disclaimerSlides(slides), [5]);
  checkPackage(build.bytes);
});

// ---------------------------------------------------------------------------------------------------------------
// The review's follow-ups

test('(a) a section with no slide never leaves a divider: the builder refuses it, whatever the request', async () => {
  const rb = buildDeckManifest({ mode: 'RB', data: {}, rendered: ['C-08'] });
  // Rebalancing and Market update have no data, Holdings no renderer: their dividers are refused.
  for (const id of ['C-03:market-update', 'C-03:holdings-performance', 'C-03:rebalancing']) {
    await assert.rejects(buildDeckFromIds(rb, ['C-01', id, 'C-08', 'C-05'], opts({ content: { 'C-08': c08 } }), lib), new RegExp(`${id} cannot be in the deck`));
  }
});

test('(b) the order is the plan\'s: not the order of the request, not the order of the facts\' keys', async () => {
  const reversedData = Object.fromEntries(Object.entries({ 'C-27': { present: true }, 'C-04': { present: true }, 'C-15:current': { present: true } }).reverse());
  const a = buildDeckManifest({ mode: 'RB', data: { 'C-04': { present: true }, 'C-15:current': { present: true }, 'C-27': { present: true } } });
  const b = buildDeckManifest({ mode: 'RB', data: reversedData });
  assert.deepEqual(a.slides.map((s) => [s.id, s.position, s.dataPresent]), b.slides.map((s) => [s.id, s.position, s.dataPresent]));
  const fwd = await buildDeckFromIds(M, ALL, opts(), lib);
  const rev = await buildDeckFromIds(M, [...ALL].reverse(), opts(), lib);
  assert.deepEqual(rev.built, ALL);
  assert.ok(Buffer.from(fwd.bytes).equals(Buffer.from(rev.bytes)), 'byte-identical');
});

test('(c) the disclaimer is required: in every scope, and no deck is built without it', async () => {
  const reqs: SelectionRequest[] = [
    { scope: 'full' }, { scope: 'picked', ids: ['C-08'] }, { scope: 'section', sectionId: 'annexure' }, { scope: 'sections', sectionIds: ['annexure'] },
  ];
  for (const r of reqs) assert.equal(resolveSelection(M, r).ids.filter((id) => id === 'C-05').length, 1, r.scope);
  // Picking the disclaimer away does nothing; the picker shows it as always in.
  assert.ok(resolveSelection(M, { scope: 'picked', ids: ['C-08', 'C-05'] }).ids.includes('C-05'));
  assert.equal(buildPicker(M).groups.find((g) => g.sectionId === 'closing')!.entries[0]!.state, 'always');
  await assert.rejects(buildDeckFromIds(M, ['C-01', 'C-03:annexure', 'C-25', 'C-06'], opts(), lib), /exactly one disclaimer slide/);
});

test('(d) nothing ticked but the cover: "nothing selected", not a deck', async () => {
  for (const ids of [['C-01'], ['C-01', 'C-06'], []]) {
    const r = await buildSelectedDeck(M, { scope: 'picked', ids }, opts(), lib);
    assert.equal(r.kind, 'nothing-selected');
    assert.equal(r.kind === 'nothing-selected' ? r.reason : '', NOTHING_SELECTED);
    assert.deepEqual(r.selection.ids, []);
  }
  await assert.rejects(buildDeckFromIds(M, ['C-01', 'C-05', 'C-06'], opts(), lib), /nothing selected/);
});

test('(e) one source of truth: the plan derives rule, section and renderer list from manifest.ts and stops on drift', () => {
  assert.deepEqual(planDrift(SLIDE_MANIFEST), []);
  const altered = (over: object): SlideManifest => ({ version: 1, sections: [{ ...(SLIDE_MANIFEST.sections.find((x) => x.id === 'portfolio-overview') as SlideManifest['sections'][0]), ...over }] });
  assert.deepEqual(planDrift(altered({ n: 5 })), ['section portfolio-overview: number 5 in the manifest, 4 in the plan']);
  assert.deepEqual(planDrift(altered({ title: 'Overview' })), ['section portfolio-overview: title Overview in the manifest, Portfolio overview in the plan']);
  assert.deepEqual(planDrift(altered({ id: 'elsewhere' })), ['section elsewhere is not in the deck plan']);
  assert.deepEqual(planDrift(altered({ components: [{ id: 'C-34', name: 'x', include: 'always', variants: [], status: 'not started' }] })), ['C-34 is in portfolio-overview in the manifest, not in the plan']);
  // Renderer list: manifest.ts RENDERED_COMPONENTS, plus the frame slides of this folder.
  assert.deepEqual(RENDERED_COMPONENTS, ['C-04', 'C-07', 'C-08', 'C-09', 'C-10', 'C-11', 'C-12', 'C-13', 'C-14', 'C-15', 'C-16', 'C-17', 'C-18', 'C-19', 'C-20', 'C-21', 'C-22', 'C-23', 'C-24', 'C-25', 'C-26', 'C-27', 'C-28', 'C-29', 'C-34', 'C-35', 'C-36', 'C-37', 'C-38', 'C-40', 'C-44', 'C-45', 'C-46', 'C-47', 'C-48', 'C-49', 'C-50', 'C-51', 'C-52', 'C-53']); // W-232 C-50 to C-53; W-211 C-46 to C-49; CR-0020 C-44 and C-45; W-176 C-34 to C-38; A33 adds C-11, C-15, C-16, C-17; A35 C-07, C-13, C-14; W-117a C-09; W-117b C-10; W-171 C-04; C-20b C-20
  assert.deepEqual(['C-01', 'C-02', 'C-03:x', 'C-05', 'C-06', 'C-08', 'C-21', 'C-07', 'C-25', 'C-41'].map((id) => isBuilt(id)), [true, false, true, true, true, true, true, true, true, false]); // A35: C-07 built; CR-0042: C-02 is in no deck; W-175: C-25 built
  // C-08's rule 'always' comes from slide-manifest.json: present with no statement.
  assert.equal(buildDeckManifest({ mode: 'RO', data: {} }).slides.find((s) => s.id === 'C-08')!.dataPresent, true);
});

// ---------------------------------------------------------------------------------------------------------------
// A30: disclaimer and closing slides

test('(g) disclaimer: the supplied text as native text in the standard chrome, once; the placeholder only in a preview', async () => {
  const { slides } = await deckOf(['annexure']);
  const d = slides[4] as Slide;
  const body = d.shapes.find((o) => o.name === C05_NAMES.text)!;
  assert.equal(body.text, 'Synthetic approved disclaimer, paragraph one.\n\nSynthetic paragraph two & <three>.');
  assert.deepEqual([...new Set(body.runs.map((r) => [r.size, r.font, r.colour].join()))], ['14,Cambria,222222']);
  assert.equal(d.shapes.find((o) => o.name === 'chrome title')!.text, 'DISCLAIMER');
  assert.equal(d.shapes.find((o) => o.name === 'chrome footnote')!.text, 'Source: synthetic disclaimer file v1');
  assert.ok(d.shapes.some((o) => o.name === 'chrome logo'));
  assert.ok(body.y >= 70 && body.y + body.h <= 495 + 0.05 && body.x >= 13 - 0.05 && body.x + body.w <= 947 + 0.05);
  // No text supplied: a final (release) deck is refused; a preview carries the marked placeholder, once.
  await assert.rejects(buildSectionsDeck(M, ['annexure'], opts({ disclaimer: null }), lib), /final deck is refused/);
  await assert.rejects(buildSectionsDeck(M, ['annexure'], opts({ disclaimer: { text: '  ', source: null } }), lib), /final deck is refused/);
  const pre = await deckOf(['annexure'], { mode: 'preview', disclaimer: null, previewMarker: MARKER });
  assert.deepEqual(disclaimerSlides(pre.slides), [5]);
  assert.equal(pre.slides[4]!.shapes.find((o) => o.name === C05_NAMES.placeholder)!.text, DISCLAIMER_PLACEHOLDER);
  assert.equal(pre.slides[4]!.shapes.some((o) => o.name === 'chrome footnote'), false);
  // Never shrunk: a text longer than the box is refused. 14 pt x 1.2 = 16.8 pt a line and one empty line after the first paragraph
  // (CR-0037): n one-line paragraphs need 16.8 (n + 1) of the measured box's 253 pt: 14 need 252, 15 need 268.8.
  const lines = (n: number): string => Array.from({ length: n }, () => 'x').join('\n');
  assert.equal(disclaimerGuard({ text: lines(14), source: null }, true, cambria), null);
  assert.match(disclaimerGuard({ text: lines(15), source: null }, true, cambria) ?? '', /15 lines and does not fit/);
});

test('(h) closing (CR-0037): native, thin black bands, the photograph on the left, the words 70 pt bold black, the logo under them on the white', async () => {
  const { slides } = await deckOf(['annexure'], { mode: 'preview', previewMarker: MARKER });
  const c = slides[5] as Slide;
  const t = c.shapes.find((o) => o.name === C06_NAMES.text)!;
  assert.equal(t.text, CLOSING_DEFAULT_TEXT);
  assert.ok(t.runs.every((r) => r.size === 70 && r.font === 'Cambria' && r.colour === '000000' && r.bold));
  assert.equal(c.shapes.find((o) => o.name === C06_NAMES.topLine)!.fill, '000000');
  assert.ok(Math.abs(c.shapes.find((o) => o.name === 'chrome footer band')!.y / 72 - 7.305) <= 0.02);
  const logo = c.shapes.find((o) => o.name === 'placeholder logo')!;
  assert.ok(logo.x / 72 >= 8.46 && (logo.x + logo.w) / 72 <= 12.53 && logo.y / 72 >= 4.33 && (logo.y + logo.h) / 72 <= 5.23, 'inside the measured place under the words');
  assert.equal(c.shapes.find((o) => o.name === 'chrome preview marker')!.text, MARKER);
  assert.deepEqual(c.shapes.filter((o) => o.kind === 'picture').map((o) => o.name), ['placeholder logo', C06_NAMES.picture]); // CR-0022: the logo is the layout's
  const own = await deckOf(['annexure'], { closingText: 'Synthetic closing' });
  assert.equal(own.slides[5]!.shapes.find((o) => o.name === C06_NAMES.text)!.text, 'Synthetic closing');
});
