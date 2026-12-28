// covers: CR-0037 U-17
// No risk profile chosen (the owner's brief: the analyst selects it; nothing assumes one). Over the synthetic books of
// tests/fixtures/deck-books.ts, through the real store: the state holds none, no text of the ten CIO pages, the glance, the SWOT, the
// Asset Allocation sentence or the default deck speaks of a profile, slide C-12 is unavailable with its reason even when ticked, and
// the workbook's Audit Log names none. One chosen: every one of them reads that one.
// Round 2 (review V-229; decision D302): nothing attributes a limit to a profile nobody chose. Every sentence, evidence line, basis,
// introduction, table and chart text of the pages, every slide (the default deck and every slide ticked) and every workbook cell is
// read; the limit of 15% for one issuer, the framework's own, stands on the Debt Portfolio table with its verdicts, and that slide
// has no reason mark and no empty column.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { DECK_BOOKS } from '../../fixtures/deck-books.ts';
import { deckOfBook, storeOf } from '../../helpers/deck-books-run.ts';
import { tickEverySlide } from '../../helpers/every-slide.ts';
import { loadPptxGenJS } from '../../helpers/pptxgenjs.ts';
import { loadSheetJS } from '../../helpers/sheetjs.ts';
import { slideInventory, type SlideInventory } from '../../helpers/slide-inventory.ts';
import { nodeWiring } from '../../helpers/node-wiring.ts';
import { cioRunOfState, cioStage2OfState, cioStage3OfState, cioStateOf, deckInputsOf, ipsAuditOf } from '../../../app/src/ui/store.ts';
import { cioEditOf, cioPage1Shown, cioPage2VM } from '../../../app/src/views/cio-pages-vm.ts';
import { cioStage2PageVM, STAGE2_IDS } from '../../../app/src/views/cio-stage2-vm.ts';
import { cioStage3PageVM, STAGE3_IDS } from '../../../app/src/views/cio-stage3-vm.ts';
import { deckGlanceOf, deckPlanOf, R_C12_PROFILE } from '../../../app/src/views/deck-picker-vm.ts';
import { withoutProfile } from '../../../app/src/views/profile-choice.ts';
import { tablesWithoutProfile } from '../../../app/src/views/no-profile-tables.ts';
import { datableBondsOf } from '../../../app/src/insights/tests/cio-f3.ts';
import type { EvidenceTable, TableRow } from '../../../app/src/insights/pages-stage2-tables.ts';

/** Every string of a page's data, ids and keys of objects left out. */
function texts(x: unknown, out: string[] = []): string[] {
  if (typeof x === 'string') out.push(x);
  else if (Array.isArray(x)) for (const y of x) texts(y, out);
  else if (x !== null && typeof x === 'object' && Object.getPrototypeOf(x) === Object.prototype) for (const [k, v] of Object.entries(x)) if (!/^(id|ids|findingIds|key|keys|fingerprint)$/.test(k)) texts(v, out);
  return out;
}
const SPEAKS = /profile|\b(?:aggressive|balanced|conservative|growth-oriented)\b/i;
const NOT_A_PROFILE = /\b(?:Conservative Hybrid|Balanced Advantage|Aggressive Hybrid|Balanced Hybrid)\b/gi;
/** The name of test CIO-F3: when the bonds mature, no risk profile. */
const MATURITY = /\bMaturity profile of the bonds\b/g;
const speaking = (xs: readonly string[]): string[] => [...new Set(xs.filter((t) => SPEAKS.test(t.replace(NOT_A_PROFILE, '').replace(MATURITY, ''))))];
/** The items of a page and the points of Discussion Points: what the analyst can tick into the deck. */
const itemsOf = (p: unknown): Array<{ key: string }> => {
  const q = p as { sections?: Array<{ items: Array<{ key: string }> }>; points?: Array<{ key: string }> } | null;
  return [...(q?.sections ?? []).flatMap((s) => s.items), ...(q?.points ?? [])];
};
const printedOf = (inv: SlideInventory): string[] =>
  inv.slides.flatMap((x) => [...x.shapes.map((o) => o.text), ...x.tables.flatMap((t) => t.rows.flatMap((r) => r.cells.map((c) => c.text)))]);

describe('no risk profile chosen', () => {
  for (const make of DECK_BOOKS) {
    const book = make();
    test(`${book.id}: no page, sentence or slide names one; C-12 is out with its reason`, async () => {
      const store = storeOf(book, nodeWiring());
      const s = store.get();
      assert.equal(s.ipsProfile, null);
      const run = cioRunOfState(s);
      assert.ok(run && 'run' in run);
      const s2 = cioStage2OfState(s);
      const s3 = cioStage3OfState(s);
      assert.ok(s2 && 'pages' in s2 && s3 && 'pages' in s3);
      const pages = [...texts(run.run.text), ...texts(s2.pages), ...texts(s3.pages)];
      assert.ok(pages.length > 100);
      assert.deepEqual(speaking(pages), []);
      // as shown: the introductions, the evidence panels (labels, sources, dates, basis), the tables on screen and in full
      const st = cioStateOf(s);
      const shown = [cioPage1Shown(run, st), cioPage2VM(run), ...STAGE2_IDS.map((p) => cioStage2PageVM(s2, p, st)), ...STAGE3_IDS.map((p) => cioStage3PageVM(s3, p, st))];
      const read = texts(shown);
      for (const has of ['the framework\'s own limits', 'a fixed limit, no date', 'Cap for one fund house (the framework\'s own)']) assert.ok(read.includes(has), has);
      assert.ok(read.some((t) => /^Basis: .*the framework's own (?:cap|limit)/.test(t)));
      assert.deepEqual(speaking(read), []);
      const inp = deckInputsOf(s, 'compute')!;
      assert.deepEqual(speaking(texts(deckGlanceOf(inp, 'family', new Set())!.shown.sections)), []);
      const c12 = deckPlanOf(inp).manifest.slides.find((x) => x.id === 'C-12')!;
      assert.deepEqual([c12.dataPresent, c12.reason], [false, R_C12_PROFILE]);
      assert.deepEqual(ipsAuditOf(s), []);
      const deck = await deckOfBook(book, { channel: 'release' });
      assert.ok(!deck.slideIds.includes('C-12'));
      assert.deepEqual(speaking(printedOf(deck.inv)), []);
      // every slide ticked, and every cell of the workbook
      const w = nodeWiring();
      const all = storeOf(book, w);
      for (const p of shown) for (const it of itemsOf(p)) all.dispatch({ type: 'cio-tick', key: it.key, on: true });
      tickEverySlide(all);
      all.dispatch({ type: 'ips-profile', profile: null });
      const out = await all.exportFrameDeck({ kind: 'full' });
      assert.ok(out.kind === 'deck');
      assert.deepEqual(['C-12', 'C-44', 'C-46', 'C-52', 'C-53'].filter((id) => out.slideIds.includes(id)), ['C-44', 'C-46', 'C-52', 'C-53']);
      assert.deepEqual(speaking(printedOf(await slideInventory(w.last.pptx!.bytes, loadPptxGenJS().JSZip as never))), []);
      await all.exportWorkbook();
      const wb = (loadSheetJS() as unknown as { read(b: Uint8Array, o: { type: 'array' }): { SheetNames: string[]; Sheets: Record<string, Record<string, { v?: unknown }>> } }).read(w.last.xlsx!.bytes, { type: 'array' });
      const cells = wb.SheetNames.flatMap((n) => Object.entries(wb.Sheets[n]!).filter(([a]) => !a.startsWith('!')).map(([, c]) => String(c.v ?? '')));
      assert.ok(cells.length > 1000);
      assert.deepEqual(speaking(cells), []);
    });
  }

  test('Debt Portfolio: the framework\'s limit for one issuer with its verdicts, no ceiling; the slide can go to a client', async () => {
    const book = DECK_BOOKS.map((m) => m()).find((b) => b.id === 'large')!;
    const deck = await deckOfBook(book, { channel: 'release', after: (s) => { deckInputsOf(s.get(), 'compute'); s.dispatch({ type: 'deck-pick', id: 'C-48', on: true }); } }); // CR-0047: C-48 is a tick
    const slides = deck.inv.slides.filter((_, i) => deck.ofSlide[i] === 'C-48');
    const tables = slides.flatMap((s) => s.tables.map((t) => t.rows.map((r) => r.cells.map((c) => c.text))));
    const words = slides.flatMap((s) => s.shapes.map((o) => o.text));
    assert.ok(tables.length >= 3);
    assert.deepEqual([...words, ...tables.flat(2)].filter((t) => /\[[a-z]\]|Not read:/i.test(t)), []);
    for (const t of tables) for (let c = 0; c < t[0]!.length; c++) assert.ok(t.slice(1).some((r) => (r[c] ?? '').trim() !== ''), `column ${t[0]![c]} is empty`);
    const issuers = tables.find((t) => t[0]!.includes('Single-issuer limit (%)'))!;
    // a verdict stands on a named issuer only (review V-229, M3). CR-0040 (item 4): the bonds held directly are in the table, on their
    // issuer's row, so the issuer this book holds directly for more than 15% of its debt reads above the limit
    const run = cioRunOfState(deck.store.get())!;
    assert.ok('facts' in run && run.facts.detail?.debt.kind === 'value');
    const bajaj = run.facts.detail.debt.v.issuers.filter((i) => /^Bajaj Finance\b/.test(i.label));
    const direct = datableBondsOf(run.facts).filter((h) => /^Bajaj Finance\b/.test(h.name)).reduce((n, h) => n + (h.valueCr.kind === 'value' ? h.valueCr.v : 0), 0);
    assert.ok(bajaj.length === 1 && direct > 0 && bajaj[0]!.cr >= direct && bajaj[0]!.pct > 15);
    assert.equal(issuers.slice(1).find((r) => /^Bajaj Finance\b/.test(r[0]!))![3], 'above');
    const [rest, total] = [/^\d+ smaller issuers$/, /^All issuers$/].map((re) => tables.flat().find((r) => re.test(r[0]!)));
    assert.deepEqual([rest![3], total![3]], ['not judged as a group', 'not judged as a total']);
    const verdicts = new Set(issuers.slice(1).map((r) => r[3]));
    assert.ok(issuers.length > 5 && issuers.slice(1).every((r) => r[2] === '15.00%'));
    assert.ok(verdicts.has('within') && [...verdicts].every((v) => /^(?:within|above|not judged as a (?:group|total)|sovereign: not read against the limit)$/.test(v!)));
    assert.ok(tables.some((t) => t[0]!.some((h) => /^Modified duration/.test(h))) && !tables.some((t) => t[0]!.some((h) => /ceiling/i.test(h))));
  });

  test('an issuer above the framework\'s limit reads above, as the sentence judges it; a table with no such column is left as it is', () => {
    const cell = (n: number): { n: number; text: string } => ({ n, text: `${n.toFixed(1)}%` });
    const row = (n: number): TableRow => ({ cells: { issuer: { t: 'Issuer' }, share: cell(n), limit: { gap: 'no profile chosen' }, status: { gap: 'no limit' } } });
    const rest: TableRow = { kind: 'line', cells: { issuer: { t: '9 smaller issuers' }, share: cell(12) } };
    const total: TableRow = { kind: 'total', cells: { issuer: { t: 'All issuers' }, share: cell(45.2) } };
    const t: EvidenceTable = { id: 'debt.issuers', title: 'x', rows: [row(15.2), row(15), row(3), rest, total], columns: [{ key: 'issuer', header: 'Issuer', unit: '', base: '' }, { key: 'share', header: 'Share', unit: '%', base: '' }, { key: 'limit', header: 'Limit', unit: '%', base: 'the IPS profile' }, { key: 'status', header: 'Against', unit: '', base: '' }] } as unknown as EvidenceTable;
    const other = { ...t, id: 'quality.funds' } as EvidenceTable;
    const [made, same] = tablesWithoutProfile([t, other]);
    assert.deepEqual(made!.rows.map((r) => r.cells.status), [{ t: 'above' }, { t: 'within' }, { t: 'within' }, { t: 'not judged as a group' }, { t: 'not judged as a total' }]);
    // a sovereign above the limit is not judged, and the total beside it says nothing of the limit
    const sovereign: TableRow = { cells: { ...row(40).cells, status: { t: 'sovereign: not read against the limit' } } };
    assert.deepEqual(tablesWithoutProfile([{ ...t, rows: [sovereign, row(3), total] }])[0]!.rows.map((r) => r.cells.status),
      [{ t: 'sovereign: not read against the limit' }, { t: 'within' }, { t: 'not judged as a total' }]);
    assert.equal(made!.columns[2]!.base, 'the framework\'s own limits');
    assert.equal(same, other);
  });

  test('the analyst\'s own words are never rewritten, on the page or in the sheet', async () => {
    const w = nodeWiring();
    const store = storeOf(DECK_BOOKS[0]!(), w);
    const run = cioRunOfState(store.get())!;
    assert.ok('run' in run);
    const page = cioPage1Shown(run, cioStateOf(store.get()))!;
    const words = 'He asked whether the profile\'s limit for one stock should apply.';
    store.dispatch({ type: 'cio-edit', ...cioEditOf(page.sections[1]!.items[0]!, page.scopeKey, words) });
    assert.equal(cioPage1Shown(run, cioStateOf(store.get()))!.sections[1]!.items[0]!.text, words);
    await store.exportWorkbook();
    const wb = (loadSheetJS() as unknown as { read(b: Uint8Array, o: { type: 'array' }): { Sheets: Record<string, Record<string, { v?: unknown }>> } }).read(w.last.xlsx!.bytes, { type: 'array' });
    assert.ok(Object.values(wb.Sheets['Portfolio Observations']!).some((c) => c?.v === words));
  });

  test('one chosen: the state, the IPS slide and the sentences read that one', () => {
    const store = storeOf(DECK_BOOKS[0]!(), nodeWiring());
    store.dispatch({ type: 'ips-profile', profile: 0 });
    const inp = deckInputsOf(store.get(), 'compute')!;
    assert.equal(deckPlanOf(inp).manifest.slides.find((x) => x.id === 'C-12')!.dataPresent, true);
    assert.match(deckGlanceOf(inp, 'family', new Set())!.shown.sections.asset[0]!, /reviewed against the Conservative risk profile/);
    // taken back: none again, and a value of the analyst's cannot be set without one
    store.dispatch({ type: 'ips-profile', profile: null });
    assert.equal(store.get().ipsProfile, null);
    store.dispatch({ type: 'ips-limit', key: 'effEq', band: { min: 10, max: 30 } });
    assert.deepEqual(store.get().ipsAdjust.overrides.limits, {});
  });

  test('the words a stated limit loses without a profile', () => {
    // the two phrases no book reaches today (review V-229, F2)
    assert.equal(withoutProfile('Sample Steel Ltd., beyond the profile\'s limit'), 'Sample Steel Ltd., beyond the framework\'s own limit');
    assert.equal(withoutProfile('no company is above 7.0%, a threshold of this page and no limit of the profile'), 'no company is above 7.0%, a threshold of this page and no limit');
    assert.equal(withoutProfile('Costs run at 90 basis points a year, above the profile\'s ceiling of 80.'), 'Costs run at 90 basis points a year, above the client\'s own ceiling of 80.');
    assert.equal(withoutProfile('It is above the profile\'s 7.00% limit for one stock.'), 'It is above the 7.00% limit for one stock.');
    assert.equal(withoutProfile('One scheme carries 9.00% of the portfolio, where the profile allows 7.00% for one scheme.'), 'One scheme carries 9.00% of the portfolio, against a limit of 7.00% for one scheme.');
    assert.equal(withoutProfile('The limit for one sector is 7.00% of the equity, with no profile chosen, and 2 funds carry it.'), 'The limit for one sector is 7.00% of the equity, and 2 funds carry it.');
  });
});
