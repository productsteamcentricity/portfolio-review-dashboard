// covers: E-12 U-35 U-48 AC-19
// W-160 (the rest of KI-507; the Moderator's decision D186 under the owner's delegation of 10 Dec 2026, he can overturn
// it): no percent of a market value at or below zero on the last three places that printed one. Synthetic books, invented
// names only, through the real store; deck and workbook read as zip/XML. Hand figures (L = lakh, 1 Crore = 100 L):
// X4: Debt lines -10 L (invested given) and -20 L (invested blank): coverage 10 / 30 = 33.33% was printed; now a dash and
// the count note "the 1 of 2 holdings". N1: 0 L and -30 L, both invested: 100.00 -> dash. X1: +20 L equity (invested
// blank) and -50 L debt: Grand Total -50 / -30 = 166.67 -> the count note; Debt row -50 / -50 = 100 -> blank. N5: +100 L
// equity, -30 L debt: the Debt row (own CMV -30 L) 100 -> blank, Equity row 100 and the 142.86 share unchanged.
// Worksheet N4 (+20 L equity, -50 L debt, total -30 L): Exit 20 / -30 = -66.67%, Partial 50% 10 / -30 = -33.33%, Top-Up
// 10 / -30 = -33.33% -> "—" alone; P1 (100 L + 40 L): Top-Up 10 / 140 = 7.14% stays.
import { tickEverySlide } from '../helpers/every-slide.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore, scenarioStatusOf } from '../../app/src/ui/store.ts';
import { pctOf } from '../../app/src/engine/scenario.ts';
import { ymdToDay } from '../../app/src/engine/dates.ts';
import { STATUS } from '../../app/src/model/status.ts';
import { MISSING_MARKER } from '../../app/src/config/formats.ts';
import * as W from '../../app/src/views/worksheet-vm.ts';
import { baseWith } from '../helpers/full-review.ts';
import { bookRow } from '../helpers/lookthrough.ts';
import { memoryPrefs } from '../helpers/sample-review.ts';
import { acknowledgeAllCatalogue } from '../helpers/catalogue-ack.ts';
import { loadPptxGenJS } from '../helpers/pptxgenjs.ts';
import { slideInventory } from '../helpers/slide-inventory.ts';
import * as TF from '../helpers/two-families.ts';

const ADV = 'Vela Adviser North';
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const row = (name: string, asset: string, mv: number, o: Record<string, unknown> = {}): any =>
  bookRow({ name, asset, mv, invested: 1e6, client: 'Dev Nair', dist: ADV, amc: 'Orion Invented Mutual Fund', ...o });
const EQ = 'Orion Invented Equity Fund-Reg(G)';
const CRD = 'Orion Invented Credit Fund-Reg(G)';
const GILT = 'Orion Invented Gilt Fund-Reg(G)';
const NO_INV = { 1: { 'Invested Value (₹)': null } };
const BOOKS = {
  X4: { book: [row(CRD, 'Debt', -1e6, { folio: 'Z1', cat: 'Credit Risk Fund' }), row(GILT, 'Debt', -2e6, { client: 'Esha Pal', folio: 'Z2', cat: 'Gilt Fund' })], cells: NO_INV },
  N1: { book: [row('Orion Invented Liquid Fund-Reg(G)', 'Debt', 0, { folio: 'Z1', cat: 'Liquid Fund', invested: 1e5 }), row(CRD, 'Debt', -3e6, { client: 'Esha Pal', folio: 'Z2', cat: 'Credit Risk Fund' })] },
  X1: { book: [row(EQ, 'Equity', 2e6, { folio: 'Z1', cat: 'Large Cap Fund' }), row(CRD, 'Debt', -5e6, { client: 'Esha Pal', folio: 'Z2', cat: 'Credit Risk Fund' })], cells: { 0: { 'Invested Value (₹)': null } } },
  N5: { book: [row(TF.MF_NAME, 'Equity', 1e7, { folio: 'Z3', amc: 'Vela North Mutual Fund', cat: 'Large Cap Fund' }), row(CRD, 'Debt', -3e6, { client: 'Esha Pal', dist: 'Lyra Adviser South', folio: 'Z2', cat: 'Credit Risk Fund' })] },
  P3: { book: [row(EQ, 'Equity', 1e6, { folio: 'Z1', cat: 'Large Cap Fund' }), row(GILT, 'Debt', 2e6, { client: 'Esha Pal', folio: 'Z2', cat: 'Gilt Fund' })], cells: { 1: { 'Invested Value (₹)': null } } },
  Z9: { book: [row(EQ, 'Equity', 2e6, { folio: 'Z1', cat: 'Large Cap Fund' }), row(CRD, 'Debt', -2e6, { client: 'Esha Pal', folio: 'Z2', cat: 'Credit Risk Fund' })], cells: { 1: { 'Invested Value (₹)': null } } },
  T4: { book: [row(CRD, 'Debt', -400, { folio: 'Z1', cat: 'Credit Risk Fund' })] },
  N4: { book: [row(EQ, 'Equity', 2e6, { folio: 'Z1', cat: 'Large Cap Fund' }), row(CRD, 'Debt', -5e6, { client: 'Esha Pal', folio: 'Z2', cat: 'Credit Risk Fund' })] },
  N3: { book: [row('Orion Invented Liquid Fund-Reg(G)', 'Debt', 2e6, { folio: 'Z1', cat: 'Liquid Fund' }), row(CRD, 'Debt', -2e6, { client: 'Esha Pal', folio: 'Z2', cat: 'Credit Risk Fund' })] },
  P1: { book: [row(EQ, 'Equity', 1e7, { folio: 'Z3', cat: 'Large Cap Fund' }), row(GILT, 'Debt', 4e6, { client: 'Esha Pal', folio: 'Z4', cat: 'Gilt Fund' })] },
} as const;
// the C-09 sweep: one +10 L client and n clients of -3 L each, names padded to len characters (S40n8: total -14 L)
const sBook = (n: number, len: number): unknown[] => {
  const nm = (i: number): string => (`Longname Invented Household ${i} `).padEnd(len, 'Zeta Alpha ').slice(0, len);
  return [row(EQ, 'Equity', 1e6, { folio: 'Z1', cat: 'Large Cap Fund' }),
    ...Array.from({ length: n }, (_, i) => row(CRD, 'Debt', -3e5, { client: nm(i + 1), folio: `Q${i}`, cat: 'Credit Risk Fund' }))];
};

const clean = (x: unknown): string => String(x).replace(/\s+/g, ' ').trim();
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function storeOf(book: readonly unknown[], cells: Record<number, Record<string, unknown>> = {}): any {
  const { w, saved } = TF.familyWiring();
  const logos = TF.pageLogos();
  const store = createStore({ wiring: w, prefs: memoryPrefs().prefs, logos, screener: TF.screenerPort().port });
  store.dispatch({ type: 'logo', logo: logos[0]! });
  store.dispatch({ type: 'file-picked', fileName: 'w160.xlsx', bytes: baseWith(book as never, cells as never) });
  store.dispatch({ type: 'accept' });
  store.dispatch({ type: 'as-on', day: ymdToDay(2026, 9, 30)! });
  assert.equal(store.get().upload.stage, 'review');
  for (const m of TF.MONITORS()) store.dispatch({ type: 'monitor-picked', kind: m.kind, fileName: m.fileName, bytes: m.bytes });
  acknowledgeAllCatalogue(store);
  return Object.assign(store, { saved });
}
type Slide = { title: string; footnote: string; notes: string; texts: string[] };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function outputs(store: any): Promise<{ slides: Slide[]; book: Map<string, string> }> {
  store.saved.length = 0;
  tickEverySlide(store); // CR-0035: every slide, the analyst toggles too
  const r = await store.exportFrameDeck({ kind: 'full' });
  assert.equal(r?.kind, 'deck', 'a deck never refuses (D26)');
  await store.exportWorkbook();
  const d = store.saved.find((s: { kind: string }) => s.kind === 'pptx');
  const b = store.saved.find((s: { kind: string }) => s.kind === 'xlsx');
  const slides: Slide[] = [];
  for (const s of (await slideInventory(d.bytes, loadPptxGenJS().JSZip as never)).slides) {
    const by = (n: string): string => clean(s.shapes.find((x: { name: string }) => x.name === n)?.text ?? '');
    slides.push({ title: by('chrome title'), footnote: by('chrome footnote'), notes: clean(s.notes), texts: s.shapes.map((x: { text: string }) => clean(x.text)) });
  }
  const book = new Map<string, string>();
  for (const c of TF.bookText(b.bytes).cells) book.set(c.at, clean(c.v));
  return { slides, book };
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const covOf = (store: any): Map<string, string> => new Map(store.get().vm.allocation.rows.map((x: any) => [x.label, x.investedCoverage.display.text]));
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const noteOf = (store: any, id: string): string | undefined => store.get().vm.notes.find((n: any) => n.id === id)?.text;
/** The Portfolio Overview rows of the workbook: label (Product, else Asset Class) -> [column K, the status column L]. */
function overviewK(book: Map<string, string>): Map<string, [string | undefined, string | undefined]> {
  const out = new Map<string, [string | undefined, string | undefined]>();
  for (let r = 2; r < 40; r++) {
    const label = book.get(`Portfolio Overview!R${r}C3`) ?? book.get(`Portfolio Overview!R${r}C2`);
    if (label === undefined) continue;
    out.set(label, [book.get(`Portfolio Overview!R${r}C11`), book.get(`Portfolio Overview!R${r}C12`)]);
  }
  return out;
}
const COUNT_1_OF_2 = 'p: invested value, gain and absolute return cover the 1 of 2 holdings that has an invested value.';

test('pctOf: a base below zero gives no percent, as a base of 0 (D186 (1)); a positive base unchanged', () => {
  for (const [p, b] of [[1, -2], [20, -30], [-50, -30]] as const) {
    const v = pctOf(p, b);
    assert.equal(v.kind, 'missing');
    assert.equal(v.kind === 'missing' && v.status, STATUS.NOT_APPLICABLE);
    assert.equal(v.kind === 'missing' && v.reason, 'the base is below zero, so there is no percent');
  }
  const z = pctOf(1, 0);
  assert.equal(z.kind === 'missing' && z.reason, 'the base is zero, so there is no percent');
  const pos = pctOf(10, 70);
  assert.equal(pos.kind === 'value' && pos.v, 14.29);
});

test('X4: coverage of a total below zero is a dash; the note counts holdings; Read Me and column K follow (D186 (2))', async () => {
  const s = storeOf(BOOKS.X4.book, BOOKS.X4.cells);
  const t = s.get().review.totals;
  assert.equal(t.investedCoveragePct.kind, 'missing');
  assert.equal(t.investedCoveragePct.status, STATUS.NOT_APPLICABLE);
  assert.equal(t.investedCoveragePct.reason, 'the market value is below zero');
  for (const [, text] of covOf(s)) assert.equal(text, MISSING_MARKER);
  assert.equal(noteOf(s, 'partial-invested'), COUNT_1_OF_2);
  const { slides, book } = await outputs(s);
  const all = [...slides.flatMap((x) => [x.footnote, x.notes, ...x.texts]), ...book.values()].join('\n');
  assert.ok(!all.includes('33.33'), 'no 10 / 30 share anywhere');
  assert.ok(!all.includes('% of market value'), 'no percent form of the partial note');
  assert.ok(slides.some((x) => x.footnote.includes(COUNT_1_OF_2)));
  assert.equal([...book.values()].filter((v) => v === COUNT_1_OF_2).length, 1, 'Read Me note once');
  const k = overviewK(book);
  for (const label of ['Debt', 'Mutual Funds', 'Grand Total']) {
    const [cell, status] = k.get(label) ?? [];
    assert.ok(cell === undefined || cell === '', `${label}: column K blank (${cell})`);
    assert.match(status ?? '', /Invested Coverage: NOT APPLICABLE/, `${label}: ${status}`);
  }
});

test('N1, X1, N5: every line whose own market value is below zero has no coverage; positive lines unchanged', async () => {
  const n1 = storeOf(BOOKS.N1.book);
  for (const [, text] of covOf(n1)) assert.equal(text, MISSING_MARKER, 'N1: 100.00 before');
  const n1k = overviewK((await outputs(n1)).book);
  for (const label of ['Debt', 'Grand Total']) assert.match(n1k.get(label)?.[1] ?? '', /Invested Coverage: NOT APPLICABLE/);

  const x1 = storeOf(BOOKS.X1.book, BOOKS.X1.cells);
  const c1 = covOf(x1);
  assert.equal(c1.get('Grand Total'), MISSING_MARKER, 'X1: -50 / -30 printed before');
  assert.equal(c1.get('Debt'), MISSING_MARKER);
  assert.equal(c1.get('Equity'), '0.00%', 'X1: the +20 L equity line, no invested value: 0 / 20 stays');
  assert.equal(noteOf(x1, 'partial-invested'), COUNT_1_OF_2);
  const x1k = overviewK((await outputs(x1)).book);
  assert.match(x1k.get('Grand Total')?.[1] ?? '', /Invested Coverage: NOT APPLICABLE/);

  const n5 = storeOf(BOOKS.N5.book);
  const c5 = covOf(n5);
  assert.equal(c5.get('Debt'), MISSING_MARKER, 'N5: the Debt row of a positive family, own CMV -30 L');
  assert.equal(c5.get('Equity'), '100.00%');
  assert.equal(c5.get('Grand Total'), '100.00%');
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const eq = n5.get().vm.allocation.rows.find((x: any) => x.label === 'Equity');
  assert.equal(eq.pct.display.text, '142.86%', 'the share of the positive total is not touched (M4)');
});

test('cases: a line of exactly 0 keeps its reason; a line of -400 rupees is below zero; a positive partial line keeps its share', async () => {
  const z9 = storeOf(BOOKS.Z9.book, BOOKS.Z9.cells);
  const zt = z9.get().review.totals.investedCoveragePct;
  assert.equal(zt.kind === 'missing' && zt.reason, 'the market value is 0');
  assert.equal(noteOf(z9, 'partial-invested'), COUNT_1_OF_2);
  const t4 = storeOf(BOOKS.T4.book).get().review.totals.investedCoveragePct;
  assert.equal(t4.kind === 'missing' && t4.reason, 'the market value is below zero');
  const p3 = storeOf(BOOKS.P3.book, BOOKS.P3.cells);
  const pt = p3.get().review.totals.investedCoveragePct;
  assert.equal(pt.kind === 'value' && Math.round(pt.v * 100) / 100, 33.33, '10 / 30');
  assert.equal(covOf(p3).get('Grand Total'), '33.33%');
  assert.equal(noteOf(p3, 'partial-invested'), 'p: invested value, gain and absolute return cover 33.33% of market value; 1 holding has no invested value.');
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function wsCase(id: keyof typeof BOOKS, fund: string, action: string, q: unknown): any {
  const st = storeOf(BOOKS[id].book).get();
  const e = W.fundEntries(st.review.holdings, st.review.clients).find((x: { name: string }) => x.name === fund)!;
  const rowIn = W.addRowInput(e, 'combined', action as never, q as never)!;
  const plan = { rows: [{ ...rowIn, id: 'row:1' }], keepUnallocatedAsCash: false };
  const s2 = { ...st, scenario: { plan, nextRow: 2, audit: [] } };
  return W.worksheetVM(s2 as never, { status: scenarioStatusOf(s2 as never, null), list: null } as never);
}
const stripPct = (vm: { strip: Array<{ id: string; text: string }> }): string => vm.strip.find((x) => x.id === 'ws-strip-pct')!.text;
const boxPct = (vm: { boxes: Array<{ action: string; pctText: string }> }, a: string): string => vm.boxes.find((b) => b.action === a)!.pctText;

test('worksheet N4 (total -30 L): every percent of the portfolio is "—" alone (D186 (1)); the total stays; N3 and P1 unchanged', () => {
  const exit = wsCase('N4', EQ, 'Exit', null);
  assert.equal(exit.kind, 'review');
  assert.equal(stripPct(exit), MISSING_MARKER, '20 / -30 = -66.67% before');
  assert.equal(boxPct(exit, 'Exit'), MISSING_MARKER, 'the marker alone, no "of portfolio"');
  assert.equal(exit.strip.find((x: { id: string }) => x.id === 'ws-strip-total').text, '-30.00');
  assert.equal(exit.strip.length, 5, 'no sentence added to the strip');
  const part = wsCase('N4', EQ, 'Partial Rebalance', { basis: 'pct', bp: 5000 });
  assert.equal(stripPct(part), MISSING_MARKER, '10 / -30 = -33.33% before');
  const top = wsCase('N4', EQ, 'Top-Up', { basis: 'amount', paise: 100_000_000 });
  assert.equal(boxPct(top, 'Top-Up'), MISSING_MARKER, '10 / -30 before');
  // a refused row on the -50 L fund: its percent field (10 of -50 = -20.00 before) is empty; the refusal stays
  const neg = wsCase('N4', CRD, 'Top-Up', { basis: 'amount', paise: 100_000_000 });
  assert.equal(neg.rows[0].amount.pct, '');
  assert.match(neg.rows[0].refusal ?? '', /below zero/);
  // total exactly 0 (N3): the dash, as before; positive P1: 10 / 140 = 7.14%
  assert.equal(boxPct(wsCase('N3', 'Orion Invented Liquid Fund-Reg(G)', 'Top-Up', { basis: 'amount', paise: 100_000_000 }), 'Top-Up'), MISSING_MARKER);
  const p1 = wsCase('P1', EQ, 'Top-Up', { basis: 'amount', paise: 100_000_000 });
  assert.equal(boxPct(p1, 'Top-Up'), '7.14% of portfolio');
  assert.equal(stripPct(p1), '0.00%', 'a Top-Up releases nothing: 0 / 140');
});

const NEG_SENTENCE = 'The total market value is below zero, so each share of it is not applicable.';
const COUNT_FORM = (n: number): string => `${n} clients with a market value of 0 or less, or with a negative part, are left out of the chart; their names are in the notes under this slide.`;

test('C-09 S40n8: the names would push the dash reason off the slide, so the count form stands and the reason stays (D186 (3))', async () => {
  const { slides } = await outputs(storeOf(sBook(8, 40)));
  const c09 = slides.filter((x) => x.title.startsWith('CLIENT ALLOCATION'));
  assert.ok(c09.length >= 1);
  const first = c09[0]!;
  assert.ok(first.footnote.includes(COUNT_FORM(8)), first.footnote);
  assert.ok(first.footnote.includes(NEG_SENTENCE), first.footnote);
  assert.ok(!first.footnote.includes('Longname Invented Household 1'), 'the names left the footnote');
  assert.ok(first.notes.includes('Longname Invented Household 8 Zeta Alpha'), 'the names are in the notes, where the count points');
});

test('C-09 sweep S40/S70/S100 x 4..14 names: a slide that prints a dash for the total below zero carries its reason; no deck refuses', { timeout: 600_000 }, async () => {
  for (const len of [40, 70, 100]) {
    for (let n = 4; n <= 14; n += 2) {
      const { slides } = await outputs(storeOf(sBook(n, len)));
      const c09 = slides.filter((x) => x.title.startsWith('CLIENT ALLOCATION'));
      assert.ok(c09.length >= 1, `S${len}n${n}`);
      for (const sl of c09) {
        const dashes = sl.texts.some((t) => t.includes(MISSING_MARKER));
        if (dashes) assert.ok(sl.footnote.includes(NEG_SENTENCE), `S${len}n${n} ${sl.title}: ${sl.footnote}`);
      }
      // the names stay whole when they fit with the reason (the 4-name, 40-character page)
      if (len === 40 && n === 4) assert.ok(c09[0]!.footnote.includes('Longname Invented Household 4 Zeta Alpha'), c09[0]!.footnote);
    }
  }
});

const DASH_NA = 'A dash marks a figure that is missing: not applicable.';
test('D187 F1: the new coverage dash brings the existing sentence (screen note, one Read Me row); a positive book with full coverage has none', async () => {
  for (const id of ['X4', 'N5'] as const) {
    const s = storeOf(BOOKS[id].book, 'cells' in BOOKS[id] ? (BOOKS[id] as { cells: Record<number, Record<string, unknown>> }).cells : {});
    assert.equal(noteOf(s, 'status-not-applicable'), DASH_NA, id);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const debt = s.get().vm.allocation.rows.find((x: any) => x.label === 'Debt');
    assert.deepEqual([debt.investedCoverage.display.text, debt.investedCoverage.notes], [MISSING_MARKER, ['status-not-applicable']], id);
    const { book } = await outputs(s);
    assert.equal([...book].filter(([at, v]) => at.startsWith('Read Me and Controls!') && v === DASH_NA).length, 1, id);
  }
  const p1 = storeOf(BOOKS.P1.book);
  assert.equal(noteOf(p1, 'status-not-applicable'), undefined);
  for (const [, t] of covOf(p1)) assert.equal(t, '100.00%');
  const { book } = await outputs(p1);
  assert.ok(![...book.values()].includes(DASH_NA), 'P1: no such sentence in the workbook');
});

test('D187 F3: a refused row on a fund below zero has an empty percent at every portfolio total (N3 total 0, N4 below zero, N5 positive)', () => {
  // the -20 L fund of N3 (10 of -20 = -50.00 before), the -50 L fund of N4 (-20.00 before), the -30 L fund of N5 (-33.33 before)
  for (const id of ['N3', 'N4', 'N5'] as const) {
    const vm = wsCase(id, CRD, 'Top-Up', { basis: 'amount', paise: 100_000_000 });
    assert.equal(vm.rows[0].amount.pct, '', id);
    assert.match(vm.rows[0].refusal ?? '', /below zero/, id);
  }
  // a positive fund keeps its percent: 10 of 20 = 50.00 (N4's equity fund)
  assert.equal(wsCase('N4', EQ, 'Top-Up', { basis: 'amount', paise: 100_000_000 }).rows[0].amount.pct, '50.00');
  // D188 (2): a refused Exit row keeps "100.00" (an Exit is all of the holding by definition, not a percent worked out on
  // a value below zero); D187's empty field covers worked-out percents only. No change in W-160.
  const exitNeg = wsCase('N4', CRD, 'Exit', null);
  assert.deepEqual([exitNeg.rows[0].amount.kind, exitNeg.rows[0].amount.pct], ['exit', '100.00']);
  assert.match(exitNeg.rows[0].refusal ?? '', /below zero/);
});

// D188 (1): invested coverage is NOT APPLICABLE wherever the share falls outside 0 to 100, also on a line with a market
// value above zero. Decided at the paisa: 0 and 100 themselves stay. Hand figures (L = lakh):
// A2: Equity +100 L (invested), Debt -20 L (invested blank): Grand Total 100 / 80 = 125.00% -> dash; Equity 100.00%.
// A6: +100 L (invested), -10 L (invested), -20 L (blank): 90 / 70 = 128.57% -> dash.
// E0: +20 L (blank), +10 L and -10 L (invested): 0 / 20 = 0.00% stays. E100: +30 L (invested), +10 L and -10 L (blank):
// 30 / 30 = 100.00% stays. IN: +30 L (invested), +1,000 rupees (blank): 30 / 30.01 = 99.97% stays. OUT: +30 L
// (invested), -1,000 rupees (blank): 30 / 29.99 = 100.03% -> dash. FULL: +100 L and -20 L, both invested: 80 / 80 =
// 100.00% (all of it, never noise above 100).
const D188 = {
  A2: { book: [row(EQ, 'Equity', 1e7, { folio: 'F1', cat: 'Large Cap Fund' }), row(CRD, 'Debt', -2e6, { folio: 'F2', cat: 'Credit Risk Fund' })], cells: NO_INV },
  A6: { book: [row(EQ, 'Equity', 1e7, { folio: 'F1', cat: 'Large Cap Fund' }), row(CRD, 'Debt', -1e6, { folio: 'F2', cat: 'Credit Risk Fund', client: 'Kavi Rao' }), row(GILT, 'Debt', -2e6, { folio: 'F3', cat: 'Gilt Fund', client: 'Kavi Rao' })], cells: { 2: { 'Invested Value (₹)': null } } },
  E0: { book: [row(EQ, 'Equity', 2e6, { folio: 'F1', cat: 'Large Cap Fund' }), row(CRD, 'Debt', 1e6, { folio: 'F2', cat: 'Credit Risk Fund' }), row(GILT, 'Debt', -1e6, { folio: 'F3', cat: 'Gilt Fund' })], cells: { 0: { 'Invested Value (₹)': null } } },
  E100: { book: [row(EQ, 'Equity', 3e6, { folio: 'F1', cat: 'Large Cap Fund' }), row(CRD, 'Debt', 1e6, { folio: 'F2', cat: 'Credit Risk Fund' }), row(GILT, 'Debt', -1e6, { folio: 'F3', cat: 'Gilt Fund' })], cells: { 1: { 'Invested Value (₹)': null }, 2: { 'Invested Value (₹)': null } } },
  IN: { book: [row(EQ, 'Equity', 3e6, { folio: 'F1', cat: 'Large Cap Fund' }), row(GILT, 'Debt', 1000, { folio: 'F2', cat: 'Gilt Fund' })], cells: NO_INV },
  OUT: { book: [row(EQ, 'Equity', 3e6, { folio: 'F1', cat: 'Large Cap Fund' }), row(GILT, 'Debt', -1000, { folio: 'F2', cat: 'Gilt Fund' })], cells: NO_INV },
  FULL: { book: [row(EQ, 'Equity', 1e7, { folio: 'F1', cat: 'Large Cap Fund' }), row(CRD, 'Debt', -2e6, { folio: 'F2', cat: 'Credit Risk Fund' })], cells: {} },
} as const;
const ABOVE = 'the holdings with an invested value are worth more than the whole line, so their share is above 100';

test('D188 (1): coverage of a positive line outside 0 to 100 is not applicable (A2 125.00, A6 128.57, OUT 100.03); 0, 100 and 99.97 stay', async () => {
  for (const id of ['A2', 'A6', 'OUT'] as const) {
    const s = storeOf(D188[id].book, D188[id].cells);
    const t = s.get().review.totals.investedCoveragePct;
    assert.equal(t.kind, 'missing', id);
    assert.equal(t.kind === 'missing' && t.status, STATUS.NOT_APPLICABLE, id);
    assert.equal(t.kind === 'missing' && t.reason, ABOVE, id);
    const c = covOf(s);
    assert.equal(c.get('Grand Total'), MISSING_MARKER, id);
    assert.equal(c.get('Equity'), '100.00%', `${id}: the Equity line is all invested`);
    assert.equal(noteOf(s, 'status-not-applicable'), DASH_NA, id);
    const k = overviewK((await outputs(s)).book);
    const [cell, status] = k.get('Grand Total') ?? [];
    assert.ok(cell === undefined || cell === '', `${id}: column K blank (${cell})`);
    assert.match(status ?? '', /Invested Coverage: NOT APPLICABLE/, id);
  }
  assert.equal(noteOf(storeOf(D188.A2.book, D188.A2.cells), 'partial-invested'), COUNT_1_OF_2, 'A2: the note counts holdings, as before');
  const v = (id: keyof typeof D188): number | string => {
    const t = storeOf(D188[id].book, D188[id].cells).get().review.totals.investedCoveragePct;
    return t.kind === 'value' ? Math.round(t.v * 100) / 100 : t.reason;
  };
  assert.equal(v('E0'), 0, 'exactly 0 stays');
  assert.equal(v('E100'), 100, 'exactly 100 stays');
  assert.equal(v('IN'), 99.97, 'just inside stays');
  const full = storeOf(D188.FULL.book, D188.FULL.cells);
  const ft = full.get().review.totals.investedCoveragePct;
  assert.equal(ft.kind === 'value' && ft.v, 100, 'a fully covered line with a negative fund: exactly 100');
  assert.equal(covOf(full).get('Grand Total'), '100.00%');
  assert.equal(covOf(storeOf(D188.E100.book, D188.E100.cells)).get('Grand Total'), '100.00%');
  assert.equal(covOf(storeOf(D188.E0.book, D188.E0.cells)).get('Grand Total'), '0.00%');
});

// V-170a follow-up 1: U3 (+50 L, a +10 L fund of an asset class the page does not recognise, three clients of +10 L with a
// -1 L part, names of 112 characters): the names fit with the as-on date and the client count; only the UNPROTECTED
// "Unknown" note goes to the slide notes, so the names stay whole (no count form).
test('C-09 U3: only an unprotected note overflows: the names stay whole, the count form is not used', async () => {
  const nm = (i: number): string => (`Longname Invented Household ${i} `).padEnd(112, 'Zeta Alpha ').slice(0, 112);
  const book = [row(EQ, 'Equity', 5e6, { folio: 'Z1', cat: 'Large Cap Fund' }), row('Orion Invented Other Fund-Reg(G)', 'Invented Other', 1e6, { folio: 'Z9', cat: 'Invented Other' }),
    ...[1, 2, 3].flatMap((i) => [row(EQ, 'Equity', 1e6, { client: nm(i), folio: `P${i}`, cat: 'Large Cap Fund' }), row(CRD, 'Debt', -1e5, { client: nm(i), folio: `Q${i}`, cat: 'Credit Risk Fund' })])];
  const { slides } = await outputs(storeOf(book));
  const first = slides.find((x) => x.title.startsWith('CLIENT ALLOCATION'))!;
  for (const i of [1, 2, 3]) assert.ok(first.footnote.includes(`${nm(i).trim()},`) || first.footnote.includes(`${nm(i).trim()}.`), first.footnote);
  assert.ok(!first.footnote.includes('their names are in the notes'), first.footnote);
  assert.match(first.notes, /^Unknown: holdings whose asset class is not recognised/, 'the unprotected note is what moved');
});

// V-170b's D40n8 on C-10: +10 L and eight distributors of -3 L with 40-character names, total -14 L.
test('C-10 D40n8: the count form stands, the dash reason stays on the slide, the names go to the notes (D186 (3))', async () => {
  const nm = (i: number): string => (`Invented Distribution House ${i} `).padEnd(40, 'Quorra Basil ').slice(0, 40);
  const book = [row(EQ, 'Equity', 1e6, { folio: 'F0', cat: 'Large Cap Fund' }),
    ...Array.from({ length: 8 }, (_, i) => row(CRD, 'Debt', -3e5, { folio: `G${i}`, cat: 'Credit Risk Fund', dist: nm(i + 1) }))];
  const { slides } = await outputs(storeOf(book));
  const first = slides.find((x) => x.title.startsWith('DISTRIBUTOR ALLOCATION'))!;
  assert.ok(first.footnote.includes('8 distributors with a market value of 0 or less, or with a negative part, are left out of the chart; their names are in the notes under this slide.'), first.footnote);
  assert.ok(first.footnote.includes(NEG_SENTENCE), first.footnote);
  assert.ok(!first.footnote.includes(nm(1).trim()), first.footnote);
  assert.ok(first.notes.includes(nm(8).trim()), first.notes);
});
