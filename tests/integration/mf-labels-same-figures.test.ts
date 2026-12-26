// covers: E-23 E-41 E-132 E-147 PERF-06 PERF-07 KI-513 E-13 E-15
// W-165 (the owner's ruling of 16 Dec 2026; D195): the same holdings written "Mutual Funds", or written "MF", "M.F.",
// "Liquid Fund", give the same figures everywhere: the screen's state, the full deck and the workbook, the tax
// classes included. Only the product text itself may differ. Through the REAL store (base file, MF Monitor, the rules,
// the composer, the deck and the workbook). Invented names; reference-data scheme names only where a match is wanted.
//   Family: Alpha 6 Cr (a fund the monitor compares), Beta Liquid 2 Cr (category "Liquid Fund"), Alpha 1 Cr of a second
//   client, and a government security 1 Cr outside the book. Book 9 Cr in every variant: Alpha 7 / 9 = 77.78% (one fund
//   row, two holdings), Beta 2 / 9 = 22.22%; before W-165 the "MF", "M.F.", "Liquid Fund" rows were outside the book.
//   W-167 (was the EXPECTED GAP of W-165): a fund written "SIP" is matched to its fund (a product that is a share only
//   through "SIP" is decided by the holding, engine/match/resolve-holdings.ts isShareHolding), so its returns, weights,
//   look-through, overlap and tax are those of the same fund written "Mutual Funds".

import { tickEverySlide } from '../helpers/every-slide.ts';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { baseWith } from '../helpers/full-review.ts';
import { bookRow } from '../helpers/lookthrough.ts';
import * as TF from '../helpers/two-families.ts';
import { createStore } from '../../app/src/ui/store.ts';
import { memoryPrefs } from '../helpers/sample-review.ts';
import { acknowledgeAllCatalogue } from '../helpers/catalogue-ack.ts';
import { loadPptxGenJS } from '../helpers/pptxgenjs.ts';
import { slideInventory } from '../helpers/slide-inventory.ts';
import { ymdToDay } from '../../app/src/engine/dates.ts';
import { portfolioQuants } from '../../app/src/engine/returns/quants.ts';
import { classifyHolding } from '../../app/src/engine/tax/classify.ts';
import type { Holding } from '../../app/src/model/holding.ts';

const C1 = 'Vela Client One';
const C2 = 'Vela Client Two';
const ADV = 'Vela Adviser North';
type Opt = Record<string, unknown>;
const row = (name: string, asset: string, mv: number, o: Opt = {}) => bookRow({ name, asset, mv, invested: mv * 0.8, client: C1, dist: ADV, ...o } as never);
const AF = 'Alpha Flexi Cap Fund-Reg(G)';

/** One family; `p` gives each fund row's product. */
const family = (p: { alpha: string; liquid: string; alpha2: string }) => [
  row(AF, 'Equity', 6e7, { amc: 'Vela South Mutual Fund', folio: 'M3', cat: 'Index Fund / ETF', product: p.alpha }),
  row('Beta Liquid Fund-Reg(G)', 'Debt', 2e7, { amc: 'Vela West Mutual Fund', folio: 'L2', cat: 'Liquid Fund', product: p.liquid }),
  row(AF, 'Equity', 1e7, { amc: 'Vela South Mutual Fund', folio: 'M4', cat: 'Index Fund / ETF', product: p.alpha2, client: C2 }),
  row('Orion Invented GOI 7.10% 2034', 'Debt', 1e7, { product: 'Government Securities', folio: 'G9', cat: 'Gilt', amc: '' }),
];
const BASE = { alpha: 'Mutual Funds', liquid: 'Mutual Funds', alpha2: 'Mutual Funds' };
const VARIANTS: Record<string, typeof BASE> = {
  'MF, Liquid Fund, M.F.': { alpha: 'MF', liquid: 'Liquid Fund', alpha2: 'M.F.' },
  'MFs, Liquid MF, Mutual Fund': { alpha: 'MFs', liquid: 'Liquid MF', alpha2: 'Mutual Fund' },
  // W-167: a way of buying
  'Mutual Funds, Mutual Funds, SIP': { alpha: 'Mutual Funds', liquid: 'Mutual Funds', alpha2: 'SIP' },
};
/** The sheets that record the input file and the export (its hash, size, cell addresses), not a figure. */
const RECORD_SHEETS = /^(_manifest|Audit Log|Source Register|Read Me and Controls)!/;
const LABELS = new Set(['Mutual Funds', ...Object.values(VARIANTS).flatMap((v) => Object.values(v))]);

async function run(p: typeof BASE) {
  const { w, saved } = TF.familyWiring();
  const scr = TF.screenerPort();
  const logos = TF.pageLogos();
  const store = createStore({ wiring: w, prefs: memoryPrefs().prefs, logos, screener: scr.port });
  store.dispatch({ type: 'logo', logo: logos[0]! });
  store.dispatch({ type: 'file-picked', fileName: 'labels.xlsx', bytes: baseWith(family(p) as never) });
  store.dispatch({ type: 'accept' });
  store.dispatch({ type: 'as-on', day: ymdToDay(2026, 9, 30)! });
  assert.equal(store.get().upload.stage, 'review');
  for (const m of TF.MONITORS()) store.dispatch({ type: 'monitor-picked', kind: m.kind, fileName: m.fileName, bytes: m.bytes });
  acknowledgeAllCatalogue(store);
  const st = store.get();
  tickEverySlide(store); // CR-0035: every slide, the analyst toggles too
  await store.exportFrameDeck({ kind: 'full' });
  await store.exportWorkbook();
  const d = saved.find((s: { kind: string }) => s.kind === 'pptx')!;
  const x = saved.find((s: { kind: string }) => s.kind === 'xlsx')!;
  const inv = await slideInventory(d.bytes, loadPptxGenJS().JSZip as never);
  /* the product text itself may differ, and so may a breakdown BY product text (one row per label): a line, a table row or a
     sheet row that holds a product label is left out of the comparison, and so is a field that is one */
  const deck = inv.slides.flatMap((s) => [...s.shapes.map((y) => y.text), ...s.tables.flatMap((t) => t.rows.map((r) => r.cells.map((c) => c.text).join('\t'))), s.notes])
    .flatMap((t) => t.split('\n')).filter((line) => !line.split('\t').some((c) => LABELS.has(c.trim())));
  const cells = TF.bookText(x.bytes).cells;
  const rowOf = (at: string): string => at.replace(/C\d+$/, '');
  const labelRows = new Set(cells.filter((c) => typeof c.v === 'string' && LABELS.has(c.v)).map((c) => rowOf(c.at)));
  /* rows compared as sets per sheet (a breakdown by product moves the rows below it); the file's own hash and size, and the
     product codes numbered by label (P02, P04), name the input file, not a figure */
  const rows = new Map<string, string[]>();
  for (const c of cells) {
    const r = rowOf(c.at);
    if (labelRows.has(r)) continue;
    const v = String(c.v).replace(/\b[0-9a-f]{64}\b/g, '<hash>').replace(/^P\d{2}$/, '<P>');
    rows.set(r, [...(rows.get(r) ?? []), `${c.at.slice(r.length)}=${v}`]);
  }
  const book = [...rows].map(([r, vs]) => `${r.replace(/R\d+$/, '')} ${vs.join(' ')}`).filter((t) => !RECORD_SHEETS.test(t)).sort();
  const holdings = st.review!.holdings as Holding[];
  const inc = holdings.filter((h) => h.inclusion.status === 'included');
  const q = portfolioQuants(inc, st.performance!, { scope: 'family' as never, risk: null, perfCoversMore: true });
  const tax = holdings.map((h) => classifyHolding(h));
  const sourceId = String(holdings[0]!.sourceId);
  /* the screen's figures that read the book: performance (fund quality, weighted returns) and the look-through; the review
     itself carries the breakdown by product text, compared through the deck and the workbook above */
  const state = TF.walk({ performance: st.performance, lookthrough: st.lookthrough })
    .filter((e) => !LABELS.has(e.text) && !/\.(product|productLabel)$/.test(e.path))
    .map((e) => `${e.path}=${e.text}`.split(sourceId).join('<source>'))
    /* a holding's id hashes its labels, the product among them: each id is read as its holding's place in the file */
    .map((t) => holdings.reduce((acc, hh, i) => acc.split(String(hh.id)).join(`<holding ${i}>`), t));
  return { deck, book, q, tax, state, sourceId };
}

/** W-185: the at-a-glance and SWOT sentences (and their sheet rows) that break the book down BY the file's product text, as the live page's. */
const noProductWords = (lines: readonly string[]): string[] => lines
  .filter((l) => !/By product, the portfolio is invested|The book is predominantly \(/.test(l))
  .map((l) => l.replace(/a single product category \([^)]*\); /, ''));

describe('W-165: the same holdings under another mutual fund label give the same figures everywhere', () => {
  for (const [name, p] of Object.entries(VARIANTS)) {
    test(`"Mutual Funds" against ${name}: screen state, deck, workbook and tax classes agree (product text aside)`, async () => {
      const a = await run(BASE);
      const b = await run(p);
      // hand figures: book 9 Cr, Alpha 7 / 9, Beta 2 / 9
      for (const r of [a, b]) {
        const v = (x: { kind: string; v?: number }) => (x.kind === 'value' ? x.v! : NaN);
        assert.ok(Math.abs(v(r.q.total.valueCr) - 9) < 1e-9);
        assert.deepEqual(r.q.funds.map((f) => Math.round(v(f.sharePct) * 100) / 100), [77.78, 22.22]);
      }
      assert.deepEqual(b.tax, a.tax, 'the tax classes');
      assert.deepEqual(noProductWords(b.deck), noProductWords(a.deck), 'the deck');
      assert.deepEqual(noProductWords(b.book), noProductWords(a.book), 'the workbook');
      const diff = b.state.filter((x, i) => x !== a.state[i]);
      assert.equal(b.state.length, a.state.length, 'the screen state has the same shape');
      assert.deepEqual(diff, [], 'the screen state');
    });
  }
});

describe('W-167: a fund written "SIP" is the fund it is, with its returns (was the EXPECTED GAP of W-165)', () => {
  test('one fund row of 7 Cr: Alpha 7 / 9 = 77.78%, Beta 2 / 9 = 22.22%; the SIP folio matched to Alpha, with Alpha\'s returns', async () => {
    const a = await run(BASE);
    const r = await run({ alpha: 'Mutual Funds', liquid: 'Mutual Funds', alpha2: 'SIP' });
    const v = (x: { kind: string; v?: number }) => (x.kind === 'value' ? x.v! : NaN);
    assert.ok(Math.abs(v(r.q.total.valueCr) - 9) < 1e-9);
    assert.deepEqual(r.q.funds.map((f) => Math.round(v(f.sharePct) * 100) / 100), [77.78, 22.22]);
    assert.equal(r.q.funds[0]!.r['3Y'].kind, 'value');
    assert.deepEqual(r.q.funds[0]!.r, a.q.funds[0]!.r, 'the same 3Y and 5Y returns');
    assert.deepEqual(r.tax, a.tax, 'the same tax classes');
  });
});
