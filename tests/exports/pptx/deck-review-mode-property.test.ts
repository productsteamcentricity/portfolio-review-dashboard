// covers: KI-423b D7 AC-03 AC-20
// W-109b (D7, the Moderator's decision under the owner's delegation of 10 Dec 2026; he can overturn it, it is not the owner's
// ruling): the deck's FILE names the review mode as docProps/core.xml `cp:category` (the screen's label, MODE_LABEL) and
// nothing visible on a slide changes. Every deck kind that goes through postprocessDeck carries it: the full deck, a section
// download, picked slides (all through buildScreenDeck), the one-slide deck (buildOverviewDeck), and the frame builder for RB
// (the store refuses Rebalancing today, ui/store.ts rebalancingRefusal). A caller that names no mode writes nothing. No clock,
// no audit entry, no manifest row. core.xml stays well-formed and holds the element once. NOT verified in PowerPoint.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MODE_LABEL } from '../../../app/src/views/observations-vm.ts';
import { setCoreCategory } from '../../../app/src/exports/pptx/postprocess.ts';
import { buildOverviewDeck } from '../../../app/src/exports/pptx/deck.ts';
import { addChrome } from '../../../app/src/exports/pptx/chrome.ts';
import { buildDeckFromIds, type ContentRenderer, type FrameOptions } from '../../../app/src/exports/pptx/frame-build.ts';
import { buildDeckManifest } from '../../../app/src/exports/pptx/deck-manifest.ts';
import { buildScreenDeck } from '../../../app/src/exports/pptx/screen-deck.ts';
import { createStore, deckInputsOf } from '../../../app/src/ui/store.ts';
import { loadPptxGenJS } from '../../helpers/pptxgenjs.ts';
import { parseXml } from '../../helpers/slide-inventory.ts';
import { fixtureById, nodeWiring } from '../../helpers/node-wiring.ts';
import { memoryPrefs } from '../../helpers/sample-review.ts';
import { acknowledgeAllCatalogue } from '../../helpers/catalogue-ack.ts';
import { ymdToDay } from '../../../app/src/engine/dates.ts';
import { NOW, standardVM } from './sample-vm.ts';

const lib = loadPptxGenJS();
const CORE = 'docProps/core.xml';
const NOW_ISO = '2026-10-24T00:00:00.000Z';
const CORE_XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>T</dc:title><cp:revision>1</cp:revision></cp:coreProperties>';

async function core(bytes: Uint8Array): Promise<string> {
  return (await (await lib.JSZip.loadAsync(bytes)).file(CORE)!.async('string'));
}
/** The core part must parse, hold the category once, and (core-properties.xsd is an xsd:all) any order is valid. */
function wellFormedWith(xml: string, label: string | null): void {
  const root = parseXml(xml);
  const cats = (root.children ?? []).filter((c: { name: string }) => c.name === 'cp:category');
  assert.equal(cats.length, label === null ? 0 : 1);
  if (label !== null) assert.equal(cats[0].text, label);
  assert.equal((xml.match(/<cp:category/g) ?? []).length, label === null ? 0 : 1);
}

test('setCoreCategory: inserts before the root close, replaces an existing element once, escapes, leaves the rest', () => {
  const ins = setCoreCategory(CORE_XML, 'A & B <x>');
  assert.equal(ins, CORE_XML.replace('</cp:coreProperties>', '<cp:category>A &amp; B &lt;x&gt;</cp:category></cp:coreProperties>'));
  const rep = setCoreCategory(ins, MODE_LABEL.RB);
  assert.equal(rep, CORE_XML.replace('</cp:coreProperties>', `<cp:category>${MODE_LABEL.RB}</cp:category></cp:coreProperties>`));
  assert.equal(setCoreCategory(CORE_XML.replace('</cp:coreProperties>', '<cp:category/></cp:coreProperties>'), 'X').match(/cp:category/g)!.length, 2, 'an empty element is replaced, not doubled');
  assert.equal(setCoreCategory('<x/>', 'X'), '<x/>', 'a part with no root close is left as it is');
  assert.equal(setCoreCategory(CORE_XML, '$&$\'').includes('<cp:category>$&amp;$&apos;</cp:category>'), true, 'a $ pattern in the value is kept');
});

test('the one-slide deck (buildOverviewDeck): RO and RB name the label, none writes nothing, only core.xml differs, deterministic', async () => {
  const vm = standardVM();
  const opts = { logo: null, now: NOW };
  const none = await buildOverviewDeck(vm, opts, lib);
  const ro = await buildOverviewDeck(vm, { ...opts, reviewMode: 'RO' }, lib);
  const rb = await buildOverviewDeck(vm, { ...opts, reviewMode: 'RB' }, lib);
  wellFormedWith(await core(none), null);
  wellFormedWith(await core(ro), MODE_LABEL.RO);
  wellFormedWith(await core(rb), MODE_LABEL.RB);
  assert.deepEqual(Array.from(await buildOverviewDeck(vm, { ...opts, reviewMode: 'RO' }, lib)), Array.from(ro), 'byte-identical on a second build');
  const [a, b] = [await lib.JSZip.loadAsync(none), await lib.JSZip.loadAsync(ro)];
  assert.deepEqual(Object.keys(a.files).sort(), Object.keys(b.files).sort());
  for (const n of Object.keys(a.files)) {
    if (n === CORE || a.files[n]!.dir) continue;
    assert.deepEqual(Array.from(await a.file(n)!.async('uint8array')), Array.from(await b.file(n)!.async('uint8array')), `${n} is unchanged`);
  }
  assert.equal((await core(ro)).replace(`<cp:category>${MODE_LABEL.RO}</cp:category>`, ''), await core(none), 'core.xml differs by that one element only');
});

/** Every part of the package, as text. */
async function parts(bytes: Uint8Array): Promise<Record<string, string>> {
  const zip = await lib.JSZip.loadAsync(bytes);
  const out: Record<string, string> = {};
  for (const n of Object.keys(zip.files)) if (!zip.files[n]!.dir && /\.(xml|rels)$/.test(n)) out[n] = await zip.file(n)!.async('string');
  return out;
}
/** The label is in core.xml and in no slide, layout, master, notes, chart or theme part (nor the code or the option's name). */
async function namesModeInCoreOnly(bytes: Uint8Array, label: string): Promise<void> {
  const p = await parts(bytes);
  assert.deepEqual(Object.entries(p).filter(([, t]) => /Review Only|with Rebalancing|reviewMode|"(RO|RB)"/.test(t)).map(([n]) => n), [CORE]);
  wellFormedWith(p[CORE]!, label);
}

const FRAME_FACTS = {
  mode: 'RB', rendered: ['C-04', 'C-08', 'C-15', 'C-21', 'C-27', 'C-25'],
  data: { 'C-04': { present: true }, 'C-27': { present: true }, 'C-15:current': { present: true } },
} as Parameters<typeof buildDeckManifest>[0];
const IDS = ['C-01', 'C-03:market-update', 'C-03:portfolio-overview', 'C-03:analytics-overlap', 'C-03:holdings-performance', 'C-03:rebalancing', 'C-03:annexure', 'C-02', 'C-04', 'C-08', 'C-15:current', 'C-21', 'C-27', 'C-25', 'C-05', 'C-06'];
const synth: ContentRenderer = (pptx, s, ctx) => {
  addChrome(pptx.addSlide(), { title: s.title, page: 1, pages: 1, logo: ctx.logo, previewMarker: ctx.previewMarker, footnote: '' });
  return { pages: 1, charts: [] };
};
const CONTENT = Object.fromEntries(['C-04', 'C-08', 'C-21', 'C-15', 'C-27', 'C-25'].map((c) => [c, synth]));
const frameOpts = (over: Partial<FrameOptions> = {}): FrameOptions => ({
  title: 'Synthetic Family Portfolio review', logo: null, artwork: null, coverText: null, mode: 'preview', previewMarker: 'Preview build, not for client use', now: NOW, disclaimer: null, content: CONTENT, ...over,
});

test('the frame builder (the screen builder\'s core) names RO and RB, none writes nothing; RB is tested here because the store refuses it today', async () => {
  const m = buildDeckManifest(FRAME_FACTS);
  const none = await buildDeckFromIds(m, IDS, frameOpts(), lib);
  wellFormedWith(await core(none.bytes), null);
  for (const mode of ['RO', 'RB'] as const) {
    const d = await buildDeckFromIds(m, IDS, frameOpts({ reviewMode: mode }), lib);
    await namesModeInCoreOnly(d.bytes, MODE_LABEL[mode]);
    assert.deepEqual(d.built, none.built, 'the same slides');
    const a = await lib.JSZip.loadAsync(none.bytes); const b = await lib.JSZip.loadAsync(d.bytes);
    for (const n of Object.keys(a.files)) {
      if (n === CORE || a.files[n]!.dir) continue;
      assert.deepEqual(Array.from(await a.file(n)!.async('uint8array')), Array.from(await b.file(n)!.async('uint8array')), n + ' is unchanged');
    }
  }
  await assert.rejects(buildDeckFromIds(m, IDS, frameOpts({ reviewMode: 'XX' as never }), lib), /review mode must be 'RO' or 'RB'/);
});

test('every deck kind of the screen (full, a section, picked slides) names the session mode in core.xml only, and the one-slide deck too; no audit entry or manifest row for it', async () => {
  const w = nodeWiring();
  const store = createStore({ wiring: w, prefs: memoryPrefs().prefs, logos: [] });
  const f = fixtureById('syn-standard');
  store.dispatch({ type: 'file-picked', fileName: 'syn-standard.xlsx', bytes: f.bytes });
  for (const [k, v] of Object.entries(f.answers ?? {})) store.dispatch({ type: 'answer', field: k as 'xirr', choice: v as never });
  store.dispatch({ type: 'accept' });
  store.dispatch({ type: 'as-on', day: ymdToDay(2026, 9, 30) });
  acknowledgeAllCatalogue(store);
  const inputs = { ...deckInputsOf(store.get())!, irrReturns: null };
  assert.equal(inputs.mode, 'RO');
  const reqs = [{ scope: 'full' }, { scope: 'section', sectionId: 'portfolio-overview' }, { scope: 'picked', ids: ['C-08'] }] as const;
  for (const req of reqs) {
    const d = await buildScreenDeck(inputs, req as never, { logo: null, now: NOW }, lib);
    assert.ok(d.kind === 'deck', req.scope);
    await namesModeInCoreOnly(d.bytes, MODE_LABEL.RO);
  }
  // the same input in the other mode names the other label (the builder reads the input's mode)
  const rb = await buildScreenDeck({ ...inputs, mode: 'RB' }, { scope: 'picked', ids: ['C-08'] }, { logo: null, now: NOW }, lib);
  assert.ok(rb.kind === 'deck');
  await namesModeInCoreOnly(rb.bytes, MODE_LABEL.RB);
  // the one-slide deck, through the store: the page's export path passes the click's mode
  const before = store.get().exportLog.length;
  await store.exportDeck();
  assert.equal(store.get().exportLog.length, before + 1, 'one export entry, as before; no entry of its own for the property');
  await namesModeInCoreOnly(w.last.pptx!.bytes, MODE_LABEL.RO);
});
