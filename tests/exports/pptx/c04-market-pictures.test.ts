// covers: U-14 DA-26 E-50 BR-3.8 AC-20 KI-009
// W-183: the analyst's own pictures in place of the month's Market Update slides: the store, the deck's C-04, the picker's words
// and the Audit Log (the live page's "Upload images", #up-mkt). The screen is tests/unit/ui/s8-market-pictures.test.ts.
//
// Known answers: the live page's deck (08_exporters.js, ALWAYS()||only==='market') places each picture at 0, 0 over W = 13.333
// by Hh = 7.5 in on a white slide, with no logo, and draws no built-in slide then; its "contain" sizing names that same box as
// the picture's size. Test 2 makes that very call with the same PptxGenJS and compares the place and the crop.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { RAW, bytesOf, jpeg, pic, png, reviewedStore } from '../../helpers/market-pictures.ts';
import { deckInputsOf, deckSourceCheck, deckSourceOf, type Store } from '../../../app/src/ui/store.ts';
import { deckPickerScreen, deckPlanOf } from '../../../app/src/views/deck-picker-vm.ts';
import { MARKET_PICTURES_EXCLUDED, marketDeckOf, marketPicturesReduce, marketSourceText, NO_MARKET, replacedByText, withValue, type MarketDeck } from '../../../app/src/views/market-update.ts';
import { renderC04 } from '../../../app/src/exports/pptx/components/C-04-market-update.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { assertLint, deckOf, lib, MARKER } from './sheet-deck.ts';
import { fixtureById, type NodeWiring } from '../../helpers/node-wiring.ts';
import { slideInventory, type Slide } from '../../helpers/slide-inventory.ts';
import { faultLines, packageFaults, readPackage, typeOf } from '../../helpers/pptx-package.ts';
import { readXlsx, sheetByName, sheetTable } from '../../helpers/xlsx-read.ts';

const A = pic('a.png', png(160, 90));
const B = pic('b.jpg', jpeg(320, 180), 'image/jpeg');
const C = pic('c.png', png(100, 100));

const sha = (b: Uint8Array): string => createHash('sha256').update(b).digest('hex');
async function full(store: Store, w: NodeWiring): Promise<{ bytes: Uint8Array; slides: Slide[]; ids: string[] }> {
  const out = await store.exportFrameDeck({ kind: 'full' });
  assert.equal(out.kind, 'deck');
  const bytes = w.last.pptx!.bytes;
  return { bytes, slides: (await slideInventory(bytes, lib.JSZip)).slides, ids: w.last.pptx!.slideIds! };
}
const picturesOf = (slides: Slide[]): Slide[] => slides.filter((s) => s.shapes.some((o) => /^C-04 picture/.test(o.name)));
const BUILT_IN = /<a:t>(EQUITY UPDATE|DEBT UPDATE|COMMODITY UPDATE|OVERALL MARKET UPDATE|RECENT MARKET UPDATES)<\/a:t>/; // W-196: eight built-in slides

test('1. the full deck: one slide for each picture, in order, in place of the month\'s slides; a valid file', async () => {
  const { store, w } = reviewedStore();
  const before = await full(store, w);
  store.dispatch({ type: 'market-pictures', pictures: [A, B, C] });
  const { bytes, slides, ids } = await full(store, w);
  assert.deepEqual(ids, before.ids, 'the same plan slides: the pictures are C-04, after its divider');
  // CR-0065: the month's eight slides stand on six deck slides (two pairs of one title share a slide), so three pictures are three fewer
  assert.equal(before.slides.length - slides.length, 3, 'three pictures for the six deck slides of the eight built-in ones (W-196, CR-0065)');
  assert.ok(!slides.some((s) => BUILT_IN.test(s.xml)), 'no built-in slide');
  assert.deepEqual(picturesOf(slides).map((s) => s.index), [3, 4, 5]);
  assert.equal(slides[1]!.shapes.find((o) => o.name === 'C-03 divider title')?.text, 'Market Update', 'the divider keeps its title');
  const pkg = readPackage(bytes);
  for (const [i, p] of [A, B, C].entries()) {
    const s = slides[2 + i]!;
    const own = s.shapes.filter((o) => o.kind === 'picture');
    assert.deepEqual(own.map((o) => [o.name, o.descr, o.x, o.y, o.w, o.h]), [[`C-04 picture ${i + 1}`, `Market Update picture ${i + 1} of 3`, 0, 0, 960, 540]], 'full bleed; no logo');
    assert.equal(s.shapes[0]!.kind, 'picture', 'the picture lies under the marker');
    assert.equal(s.xml.split(MARKER).length - 1, 1, 'the preview marker once');
    assert.deepEqual(s.shapes.slice(1).map((o) => o.name), ['chrome footer band', 'chrome preview marker']);
    assert.ok(!s.xml.includes(p.fileName), 'the file name is not in the deck');
    const media = pkg.rels.get(`ppt/slides/slide${s.index}.xml`)!.filter((r) => /\/image$/.test(r.type)).map((r) => r.part!);
    assert.equal(media.length, 1);
    assert.equal(Buffer.compare(Buffer.from(pkg.z.files.get(media[0]!)!), bytesOf(p.dataUri)), 0, `${p.fileName}: byte for byte`);
    assert.equal(typeOf(pkg, media[0]!), p.dataUri.slice(5, p.dataUri.indexOf(';')), 'its content type');
    assertLint(s);
  }
  assert.deepEqual(faultLines(packageFaults(pkg)), faultLines(packageFaults(readPackage(before.bytes))), 'no package fault that the deck without pictures has not');
  assert.equal(sha((await full(store, w)).bytes), sha(bytes), 'two builds are byte-identical');
  const own = await store.exportFrameDeck({ kind: 'section', sectionId: 'market-update' });
  assert.ok(own.kind === 'deck');
  assert.equal(picturesOf((await slideInventory(w.last.pptx!.bytes, lib.JSZip)).slides).length, 3, 'the section alone carries them too');
});

test('2. the same place and fit as the live page\'s own call, for a wide, a square and a tall picture', async () => {
  for (const p of [A, C, pic('tall.png', png(50, 200))]) {
    const deck = marketDeckOf(null, marketPicturesReduce(NO_MARKET, { type: 'market-pictures', pictures: [p] }, () => 1)) as MarketDeck;
    const mine = await deckOf((pptx) => renderC04(pptx, deck, { logo: { dataUri: A.dataUri, widthPx: 160, heightPx: 90 }, previewMarker: null, measure: cambria }));
    const live = await deckOf((pptx) => {
      const s = pptx.addSlide();
      s.background = { color: 'FFFFFF' };
      s.addImage({ data: p.dataUri, x: 0, y: 0, w: 13.333, h: 7.5, sizing: { type: 'contain', w: 13.333, h: 7.5 } } as never);
    });
    const [m, l] = [mine.inv.slides[0]!, live.inv.slides[0]!];
    assert.deepEqual([m.shapes.length, l.shapes.length], [1, 1], 'without the preview marker: the picture and nothing else, no logo');
    for (const k of ['x', 'y', 'w', 'h'] as const) assert.ok(Math.abs(m.shapes[0]![k] - l.shapes[0]![k]) < 0.05, `${p.fileName} ${k}: ${m.shapes[0]![k]} against ${l.shapes[0]![k]}`);
    const crop = /<a:srcRect l="(-?\d+)" r="(-?\d+)" t="(-?\d+)" b="(-?\d+)"\/>/.exec(l.xml);
    assert.ok(crop, l.xml);
    assert.deepEqual(crop.slice(1).map(Number), [0, 0, 0, 0], 'the live page crops nothing: the picture fills the slide');
    assert.ok(!m.xml.includes('<a:srcRect'), 'nor does this one');
    assert.ok(m.xml.includes('<a:stretch>'));
    const bg = (x: string): string => /<p:bg>[\s\S]*?<\/p:bg>/.exec(x)![0];
    assert.equal(bg(m.xml), bg(l.xml), 'on white');
  }
  const svg = { ...A, id: 1, excluded: false, dataUri: 'data:image/svg+xml;base64,PHN2Zy8+' };
  await assert.rejects(deckOf((pptx) => renderC04(pptx, { label: null, slides: [], numbers: [], pictures: [svg] }, { logo: null, previewMarker: null, measure: cambria })), /Market Update picture 1 is not a PNG or JPEG picture/);
});

test('3. left out, moved, removed; back to the month\'s slides with the edits still there', async () => {
  const edits = ({ store }: { store: Store }): void => {
    store.dispatch({ type: 'market-slide', index: 5, slide: withValue(RAW.slides[5]!, ['sections', 0, 'items', 1], 'W183 edited bullet') });
    store.dispatch({ type: 'market-exclude', index: 1, on: true });
  };
  const one = reviewedStore();
  const { store, w } = one;
  edits(one);
  const edited = await full(store, w);
  const kept = store.get().market;
  store.dispatch({ type: 'market-pictures', pictures: [A, B, C] });
  const ids = (): number[] => store.get().market.pictures!.map((p) => p.id);
  const [a, b, c] = ids() as [number, number, number];
  store.dispatch({ type: 'market-picture-move', id: c, by: -1 });
  assert.deepEqual(ids(), [a, c, b]);
  const same = store.get();
  store.dispatch({ type: 'market-picture-move', id: a, by: -1 });
  store.dispatch({ type: 'market-picture-move', id: b, by: 1 });
  store.dispatch({ type: 'market-picture-remove', id: 999 });
  assert.equal(store.get(), same, 'past the ends, or a picture that is not there: nothing moves');
  store.dispatch({ type: 'market-picture-exclude', id: a, on: true });
  const d = await full(store, w);
  const pkg = readPackage(d.bytes);
  const media = (s: Slide): string => sha(pkg.z.files.get(pkg.rels.get(`ppt/slides/slide${s.index}.xml`)!.find((r) => /\/image$/.test(r.type))!.part!)!);
  assert.deepEqual(picturesOf(d.slides).map(media), [C, B].map((p) => sha(bytesOf(p.dataUri))), 'the picture left out is not in the deck, the others in their new order');
  store.dispatch({ type: 'market-picture-remove', id: c });
  store.dispatch({ type: 'market-picture-exclude', id: b, on: true });
  const c04 = deckPlanOf(deckInputsOf(store.get())!).manifest.slides.find((s) => s.id === 'C-04')!;
  assert.deepEqual([c04.dataPresent, c04.reason, c04.title], [false, MARKET_PICTURES_EXCLUDED, 'Market update'], 'every picture left out: no slide, with its reason');
  // another family and Remove keep the pictures (they are not family data); a new page has none
  const inUse = store.get().market;
  store.dispatch({ type: 'file-picked', fileName: 'family-a.xlsx', bytes: fixtureById('family-a').bytes });
  assert.equal(store.get().market, inUse, 'another family');
  store.dispatch({ type: 'remove' });
  assert.equal(store.get().market, inUse, 'Remove');
  const two = reviewedStore();
  assert.equal(two.store.get().market, NO_MARKET, 'a new page (a reload) starts without pictures');
  // back: the same state and the same deck as before the pictures, byte for byte
  edits(two);
  two.store.dispatch({ type: 'market-pictures', pictures: [A] });
  two.store.dispatch({ type: 'market-pictures', pictures: [] });
  assert.deepEqual(two.store.get().market, kept);
  const back = await full(two.store, two.w);
  assert.equal(sha(back.bytes), sha(edited.bytes));
  assert.ok(back.slides.some((s) => s.xml.includes('W183 edited bullet')));
  // removing the last picture also brings the month's slides back
  two.store.dispatch({ type: 'market-pictures', pictures: [A] });
  two.store.dispatch({ type: 'market-picture-remove', id: two.store.get().market.pictures![0]!.id });
  assert.deepEqual(two.store.get().market, kept);
});

test('4. the picker, the slide list, the source line and the Audit Log say it, with the count only', async () => {
  const { store, w } = reviewedStore();
  store.dispatch({ type: 'market-pictures', pictures: [A, B, C] });
  store.dispatch({ type: 'market-picture-exclude', id: store.get().market.pictures![2]!.id, on: true });
  const s = store.get();
  const vm = deckPickerScreen(deckPlanOf(deckInputsOf(s)!), { overview: s.vm!, picks: s.deckPicks, gate: { canExport: true, reasons: [] } as never });
  const said = 'Market update (the month\'s slides replaced by 2 pictures)';
  assert.equal(vm.sections.find((x) => x.sectionId === 'market-update')!.rows.find((r) => r.id === 'C-04')!.title, said);
  for (const id of ['full', 'picked', 'section:market-update']) assert.ok(vm.downloads.find((d) => d.id === id)!.slidesText.includes(said), id);
  assert.deepEqual([marketSourceText('Dec 2026', undefined), marketSourceText('Dec 2026', s.market.pictures), marketSourceText(null, s.market.pictures!.slice(0, 1))],
    ['Dec 2026', 'Dec 2026 slides replaced by 3 pictures, 2 in the deck', "The month's slides replaced by 1 picture"]);
  const slidesNow = (): string => String(store.get().exportLog.at(-1)!.detail['slides']);
  await full(store, w);
  assert.ok(slidesNow().includes(`C-03:market-update C-04 (${replacedByText(2)}) `), slidesNow());
  await store.exportWorkbook();
  const rows = sheetTable(sheetByName(readXlsx(w.last.xlsx!.bytes), 'Audit Log')).map((r) => r.map(String).join(' | '));
  assert.equal(rows.filter((r) => r.includes("C-04 (the month's slides replaced by 2 pictures)")).length, 1, 'the workbook\'s Audit Log');
  for (const p of [A, B, C]) assert.ok(!JSON.stringify(store.get().exportLog).includes(p.fileName) && !rows.some((r) => r.includes(p.fileName) || r.includes('base64')), 'never a file name or a picture');
  store.dispatch({ type: 'market-pictures', pictures: [] });
  await full(store, w);
  assert.match(slidesNow(), / C-04 C-/, 'the month\'s slides back: the words are gone');
});

test('5. a deck being prepared is not saved when the pictures changed meanwhile, also to others of the same name', () => {
  const { store } = reviewedStore();
  const at = () => deckSourceOf(store.get(), { kind: 'full' });
  store.dispatch({ type: 'market-pictures', pictures: [A, C] });
  const same = deckSourceCheck(at()!);
  assert.ok(same(at()));
  const a = store.get().market.pictures![0]!;
  store.dispatch({ type: 'market-picture-move', id: a.id, by: 1 });
  assert.ok(!same(at()), 'another order');
  store.dispatch({ type: 'market-picture-move', id: a.id, by: -1 });
  assert.ok(same(at()), 'back in order');
  store.dispatch({ type: 'market-picture-exclude', id: a.id, on: true });
  assert.ok(!same(at()), 'one left out');
  store.dispatch({ type: 'market-pictures', pictures: [{ ...C, fileName: A.fileName }, C] });
  assert.ok(!same(at()), 'other pictures');
  store.dispatch({ type: 'market-pictures', pictures: [] });
  assert.ok(!same(at()), 'the month\'s slides');
});
