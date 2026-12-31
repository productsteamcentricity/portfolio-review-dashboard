// covers: E-13 E-19 E-25 U-47 CR-0075
// A misspelt fund name the analyst confirms in section 1, through the store: an invented book of two clients with public scheme names
// and a transactions file, the slip in both files, in the base file alone and in the transactions file alone. Confirmed, the review is
// the one of files that spell the name right, in every part a screen or a file reads; taken back, it is the one before the click.
// Refresh-proof: a name that left today's data is reported, not failed.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore, deckSourceCheck, deckSourceOf, workbookSourceCheck, type AppState, type Store } from '../../app/src/ui/store.ts';
import { acceptedCg } from '../../app/src/ui/cg-state.ts';
import { capitalGainsOf } from '../../app/src/ui/cg-views.ts';
import { statementBytes, toLotSpec } from '../fixtures/make-cg-tax-lots.ts';
import { lotMaker } from '../fixtures/make-cg-sales.ts';
import { buildImportReport } from '../../app/src/views/import-report.ts';
import { buildMatchContext, matchLoaded } from '../../app/src/engine/match/resolve-holdings.ts';
import { nearContext, withNearNames } from '../../app/src/engine/match/near-names.ts';
import { ymdToDay } from '../../app/src/engine/dates.ts';
import { bookBytes, type BookRow } from '../fixtures/make-books.ts';
import { BENCH_HEADER, FUND_HEADER, dateCell, fundRow, toWorkbook, type Cell } from '../fixtures/make-irr-files.ts';
import { nodeWiring, type NodeWiring } from '../helpers/node-wiring.ts';
import { refdataBlock } from '../helpers/legacy-engine.ts';
import { memoryPrefs } from '../helpers/sample-review.ts';
import { loadSheetJS } from '../helpers/sheetjs.ts';
import { hold } from '../helpers/tax-tab-book.ts';

const xlsx = loadSheetJS();
const A = 'Sample Client A', B = 'Sample Client B', MF = 'Mutual Funds', DIST = 'Sample Distributor 1';
const RIGHT = 'HDFC Flexi Cap Fund - Regular Plan - Growth', SLIP = 'HDFC Felxi Cap Fund - Regular Plan - Growth', KEY = 'HDFC Flexi Cap Fund(G)';
const CONTRA = 'SBI Contra Fund - Regular Plan - Growth', BOND = 'HDFC Corporate Bond Fund - Regular Plan - Growth', STRANGER = 'Quibble Opportunities Fund - Growth';

/** Two clients hold the fund (`name`); one holds a fund no list knows. */
const book = (name: string): BookRow[] => [
  hold(A, name, 'Flexi Cap Fund', 'Equity', MF, 100, 150000, 210000, { amc: 'HDFC Mutual Fund' }),
  hold(A, CONTRA, 'Contra Fund', 'Equity', MF, 500, 160000, 190000, { amc: 'SBI Mutual Fund' }),
  hold(A, STRANGER, 'Thematic Fund', 'Equity', MF, 900, 20000, 26000, { amc: 'Quibble Mutual Fund' }),
  hold(B, name, 'Flexi Cap Fund', 'Equity', MF, 40, 64000, 84000, { amc: 'HDFC Mutual Fund' }),
  hold(B, BOND, 'Corporate Bond Fund', 'Debt', MF, 3000, 90000, 99000, { amc: 'HDFC Mutual Fund' }),
];
const buy = (client: string, name: string, ymd: [number, number, number], price: number, amount: number, end: number): Cell[][] => [
  fundRow(client, name, '', 'Equity', dateCell(...ymd), 'Purchase', null, price, -amount, DIST),
  fundRow(client, name, '', 'Equity', dateCell(2026, 9, 30), null, 'Closing', null, end, DIST),
];
const bench = (client: string, name: string, ymd: [number, number, number], amount: number, end: number): Cell[][] => [
  [client, name, 'Equity', MF, dateCell(...ymd), 'Sample Index 1', -amount],
  [client, name, 'Equity', MF, dateCell(2026, 9, 30), 'Sample Index 1', end],
];
const transactions = (name: string): Uint8Array => toWorkbook(xlsx, [
  { name: 'SI Xirr', rows: [FUND_HEADER, ...buy(A, name, [2024, 1, 10], 1500, 150000, 210000), ...buy(A, CONTRA, [2024, 3, 1], 320, 160000, 190000), ...buy(B, name, [2024, 6, 3], 1600, 64000, 84000), ...buy(B, BOND, [2024, 2, 1], 30, 90000, 99000)] },
  { name: 'SI Bmxirr', rows: [BENCH_HEADER, ...bench(A, name, [2024, 1, 10], 150000, 198000), ...bench(A, CONTRA, [2024, 3, 1], 160000, 185000), ...bench(B, name, [2024, 6, 3], 64000, 79000)] },
]);

/** The store with both files accepted. */
function opened(base: string, irr: string | null, w: NodeWiring = nodeWiring()): Store {
  const store = createStore({ wiring: w, prefs: memoryPrefs().prefs, logos: [] });
  store.dispatch({ type: 'file-picked', fileName: 'book.xlsx', bytes: bookBytes(xlsx, book(base)) });
  store.dispatch({ type: 'accept' });
  store.dispatch({ type: 'as-on', day: ymdToDay(2026, 9, 30) });
  if (irr !== null) {
    store.dispatch({ type: 'irr-picked', fileName: 'flows.xlsx', bytes: transactions(irr) });
    store.dispatch({ type: 'irr-accept' });
    assert.equal(store.get().irr.stage, 'review', JSON.stringify(store.get().irr.error));
  }
  assert.equal(store.get().upload.stage, 'review');
  return store;
}
const near = (s: AppState) => s.match!.near ?? [];
/** The click on the first name offered for the misspelt fund. */
function confirm(store: Store): string {
  const n = near(store.get()).find((x) => x.file === SLIP)!;
  store.dispatch({ type: 'fund-name', id: n.id, key: n.offers[0]!.key });
  return n.id;
}

/** Every part of a state that a screen, the deck or the workbook reads, as text. A holding stands by its place in the file, for its id is
 * made of the name the file gives it; a file and the review by what they are, for their ids are made of the file's bytes, slip and all. */
function reads(s: AppState): Record<string, string> {
  const review = s.review!, at = new Map<string, string>(s.upload.loaded!.base.holdings.map((h, i) => [h.id, `holding-${i}`]));
  const text = (x: unknown): string => {
    let t = JSON.stringify(x, (_k, v: unknown) => (v instanceof Map ? [...v] : v instanceof Set ? [...v] : v)) ?? 'none';
    for (const [id, place] of at) t = t.split(id).join(place);
    for (const [src, name] of [[s.upload.loaded!.source, 'base file'], [s.irr.loaded?.source, 'transactions file']] as const) if (src) t = t.split(src.id).join(name).split(src.sha256).join(name);
    return t.split(review.fingerprint).join('review');
  };
  const { audit: _audit, sources: _sources, fingerprint: _fingerprint, base, ...figures } = review;
  return {
    ...Object.fromEntries(Object.entries(figures).map(([k, v]) => [`review.${k}`, text(v)])), 'review.base.holdings': text(base.holdings),
    overview: text(s.vm), performance: text(s.performance), lookthrough: text(s.lookthrough), transactions: text(s.irr.loaded?.irr), returns: text(s.irr.returns), returnsShown: text(s.irr.vm),
    analyst: text(s.aiAnalyst), catalogue: text(s.catalogue.outcomes),
  };
}
const inData = (t: { diagnostic(m: string): void }): boolean => {
  if (refdataBlock('MF_PERF')[KEY]) return true;
  t.diagnostic('REPORT ONLY: the fund left MF_PERF');
  return false;
};

describe('the click on a near name', () => {
  test('before it nothing is matched by it, whatever the number of accounts: one name asked, one name without an offer', (t) => {
    if (!inData(t)) return;
    const s = opened(SLIP, SLIP).get(), hs = s.review!.holdings;
    assert.deepEqual(hs.map((h) => h.instrument?.vendorKey ?? null), [null, 'SBI Contra Fund-Reg(G)', null, null, 'HDFC Corp Bond Fund(G)']);
    assert.deepEqual(near(s).map((n) => [n.file, n.holdingIds.length, n.offers.map((o) => o.key)]), [[SLIP, 2, [KEY]], [STRANGER, 1, []]]);
    assert.deepEqual(s.names, {});
  });

  test('the slip in both files, confirmed: the review of files that spell the name right, in every part', (t) => {
    if (!inData(t)) return;
    const store = opened(SLIP, SLIP);
    const before = reads(store.get());
    confirm(store);
    const s = store.get(), after = reads(s), right = reads(opened(RIGHT, RIGHT).get());
    assert.deepEqual(s.review!.holdings.map((h) => h.instrumentName), [RIGHT, CONTRA, STRANGER, RIGHT, BOND]);
    for (const k of Object.keys(right)) assert.equal(after[k], right[k], k);
    for (const k of ['performance', 'lookthrough', 'returns']) assert.notEqual(before[k], right[k], `${k} was the poorer for the slip`);
    assert.deepEqual(near(s).map((n) => n.file), [STRANGER]);
  });

  test('the slip in the base file alone, confirmed: the same; its transactions join only then', (t) => {
    if (!inData(t)) return;
    const store = opened(SLIP, RIGHT), right = reads(opened(RIGHT, RIGHT).get());
    assert.notEqual(reads(store.get())['returns'], right['returns']);
    confirm(store);
    const after = reads(store.get());
    for (const k of Object.keys(right)) assert.equal(after[k], right[k], k);
  });

  test('the slip in the transactions file alone: the holding is matched, no name is asked, and nothing of the review moves', (t) => {
    if (!inData(t)) return;
    const s = opened(RIGHT, SLIP).get();
    assert.deepEqual(near(s).map((n) => n.file), [STRANGER]);
    assert.equal(s.review!.holdings[0]!.instrument?.vendorKey, KEY);
    assert.deepEqual(s.irr.loaded!.irr.fund.filter((x) => x.instrumentName === SLIP).length, 4, 'the file\'s own names');
  });

  test('a transactions file opened after the click takes the confirmed name too', (t) => {
    if (!inData(t)) return;
    const store = opened(SLIP, null);
    confirm(store);
    store.dispatch({ type: 'irr-picked', fileName: 'flows.xlsx', bytes: transactions(SLIP) });
    store.dispatch({ type: 'irr-accept' });
    const after = reads(store.get()), right = reads(opened(RIGHT, RIGHT).get());
    for (const k of Object.keys(right)) assert.equal(after[k], right[k], k);
  });

  test('the capital gains report takes the confirmed name too, and gives it back (W-319)', (t) => {
    if (!inData(t)) return;
    const withReport = (name: string): Store => {
      const s = opened(name, name);
      s.dispatch({ type: 'cg-picked', fileName: 'report.xlsx', bytes: statementBytes([toLotSpec(lotMaker()(name, [2026, 6, 15], 10, [2024, 1, 10], 1500, 2000, { category: 'Flexi Cap Funds', client: A }))], xlsx) });
      s.dispatch({ type: 'cg-accept' });
      assert.equal(s.get().cg.error, null);
      return s;
    };
    // a file's id is made of its bytes, slip and all
    const views = (s: Store): string => JSON.stringify(capitalGainsOf(s.get(), null), (k, v: unknown) => (k === 'sources' ? 'the files' : v));
    const store = withReport(SLIP), first = acceptedCg(store.get()), before = views(store), right = views(withReport(RIGHT)), id = confirm(store);
    assert.ok(right.includes(RIGHT) && before.includes(SLIP));
    assert.equal(views(store), right, 'the realised gains and the check of the sales are those of files that spell it right');
    store.dispatch({ type: 'fund-name-back', id });
    assert.equal(views(store), before);
    assert.equal(acceptedCg(store.get()), first, 'the report as it was read');
  });

  test('taken back: the review, the transactions and the question as they were', (t) => {
    if (!inData(t)) return;
    const store = opened(SLIP, SLIP), first = store.get(), before = reads(first), id = confirm(store);
    store.dispatch({ type: 'fund-name-back', id });
    const s = store.get();
    assert.deepEqual(reads(s), before);
    assert.deepEqual(s.match, first.match);
    assert.deepEqual(s.names, {});
    assert.equal(s.irr.loaded, first.irr.loaded, 'the file as it was read');
  });

  test('a key that is not offered, a name that is not asked about and a second taking back change nothing', (t) => {
    if (!inData(t)) return;
    const store = opened(SLIP, null), s = store.get(), id = near(s)[0]!.id;
    store.dispatch({ type: 'fund-name', id, key: 'SBI Contra Fund-Reg(G)' });
    store.dispatch({ type: 'fund-name', id: 'constructor', key: KEY });
    store.dispatch({ type: 'fund-name-back', id });
    store.dispatch({ type: 'fund-name-back', id: 'constructor' });
    assert.equal(store.get(), s);
  });
});

describe('what stays with the click', () => {
  test('the import report says the analyst confirmed it, with the file\'s own name, and offers to take it back', (t) => {
    if (!inData(t)) return;
    const store = opened(SLIP, null);
    const vm = (s: AppState) => buildImportReport(s.upload.loaded!.source, s.upload.loaded!.base, s.match, s.names).matching;
    const count = (s: AppState, id: string): number | undefined => vm(s).counts.find((c) => c.id === id)?.value;
    assert.deepEqual(vm(store.get()).unmatched.map((u) => [u.holding, u.count, u.offers.map((o) => `${o.name}: ${o.file} for ${o.list}`)]), [[SLIP, 2, [`${KEY}: Felxi for Flexi`]], [STRANGER, 1, []]]);
    assert.deepEqual([count(store.get(), 'none'), count(store.get(), 'confirmed')], [3, undefined]);
    const id = confirm(store), m = vm(store.get());
    assert.deepEqual(m.confirmed, [{ id, holding: SLIP, file: 'Felxi', list: 'Flexi', by: 'list', count: 2, matchedTo: KEY }]);
    assert.deepEqual(m.unmatched.map((u) => u.holding), [STRANGER]);
    assert.deepEqual([count(store.get(), 'none'), count(store.get(), 'confirmed')], [1, 2]);
    assert.match(m.summary, /^4 holdings are matched to reference data and 1 is unmatched\.$/);
  });

  test('an as-on date, a monitor and an answer keep it; a new base file and Remove do not', (t) => {
    if (!inData(t)) return;
    const store = opened(SLIP, SLIP), id = confirm(store), named = (): string => store.get().review!.holdings[0]!.instrumentName;
    store.dispatch({ type: 'as-on', day: ymdToDay(2026, 8, 31) });
    assert.equal(named(), RIGHT);
    store.dispatch({ type: 'monitor-remove', kind: 'mf-regular' });
    assert.equal(named(), RIGHT);
    store.dispatch({ type: 'answer', field: 'xirr', choice: 'percent' as never });
    assert.equal(store.get().upload.loaded!.base.holdings[0]!.instrumentName, RIGHT);
    assert.deepEqual(Object.keys(store.get().names), [id]);
    store.dispatch({ type: 'fund-name-back', id });
    assert.equal(store.get().upload.loaded!.base.holdings[0]!.instrumentName, SLIP, 'back to the file as read, through all of these');

    confirm(store);
    store.dispatch({ type: 'file-picked', fileName: 'next.xlsx', bytes: bookBytes(xlsx, book(SLIP)) });
    assert.deepEqual(store.get().names, {}, 'another file: its names are asked about again');
    assert.equal(store.get().upload.loaded!.base.holdings[0]!.instrumentName, SLIP);
    confirm(store);
    store.dispatch({ type: 'remove' });
    assert.deepEqual(store.get().names, {});
  });

  test('a later list that spells the fund another way: no second question on the confirmed name; taken back, the file\'s name is asked about', () => {
    const lists = (fund: string) => {
      const match = buildMatchContext({ MF_PERF: { [fund]: { r: {} }, 'Zeta Midcap Fund-Reg(G)': { r: {} } }, SIF_PERF: null, AIF_PERF: null, PMS_PERF: null, STOCK_RET: null, FUND_RANKS_CODES: null, PRODUCT_CLASS_RULES: null, OWNER_FUND_ALIASES: null });
      return { match, near: nearContext(match, {}) };
    };
    let use = lists('Zeta Strategic Bond Fund-Reg(G)');
    const w = nodeWiring(), file = 'Zeta Stategic Bond Fund - Growth';
    w.matchHoldings = (loaded) => withNearNames(matchLoaded(loaded, use.match), () => use.near);
    const store = createStore({ wiring: w, prefs: memoryPrefs().prefs, logos: [] });
    store.dispatch({ type: 'file-picked', fileName: 'book.xlsx', bytes: bookBytes(xlsx, [hold(A, file, 'Dynamic Bond Fund', 'Debt', MF, 100, 50000, 60000, { amc: 'Zeta Mutual Fund' })]) });
    const asked = () => near(store.get()).map((n) => [n.file, n.offers.map((o) => o.key)]), taken = () => store.get().upload.loaded!.base.holdings.map((h) => [h.instrumentName, h.instrument?.vendorKey ?? null]);
    assert.deepEqual(asked(), [[file, ['Zeta Strategic Bond Fund-Reg(G)']]]);
    const id = near(store.get())[0]!.id;
    store.dispatch({ type: 'fund-name', id, key: 'Zeta Strategic Bond Fund-Reg(G)' });
    assert.deepEqual([asked(), taken()], [[], [['Zeta Strategic Bond Fund - Growth', 'Zeta Strategic Bond Fund-Reg(G)']]]);

    use = lists('Zeta Strategik Bond Fund-Reg(G)');
    store.dispatch({ type: 'monitor-remove', kind: 'mf-regular' });
    assert.deepEqual([asked(), taken()], [[], [['Zeta Strategic Bond Fund - Growth', null]]]);
    const s = store.get(), m = buildImportReport(s.upload.loaded!.source, s.upload.loaded!.base, s.match, s.names).matching;
    assert.deepEqual([m.unmatched.map((u) => u.offers.length), m.confirmed.map((c) => [c.holding, c.matchedTo])], [[0], [[file, null]]]);
    store.dispatch({ type: 'fund-name-back', id });
    assert.deepEqual([asked(), taken()], [[[file, ['Zeta Strategik Bond Fund-Reg(G)']]], [[file, null]]]);
  });

  test('the audit log says what was done and to how many holdings, never the name', (t) => {
    if (!inData(t)) return;
    const store = opened(SLIP, null), id = confirm(store);
    store.dispatch({ type: 'fund-name-back', id });
    const log = store.get().exportLog;
    assert.deepEqual(log.map((e) => [e.kind, e.summary]), [['edit', 'The analyst confirmed the fund of a misspelt name (2 holdings).'], ['edit', 'The analyst took back a confirmed fund name (2 holdings).']]);
    assert.equal(new Set(log.map((e) => e.id)).size, 2);
    assert.doesNotMatch(JSON.stringify(log), /HDFC|Felxi|Flexi/i);
  });

  test('an expense ratio typed for the misspelt name goes with its holdings, and comes back with them', (t) => {
    if (!inData(t)) return;
    const store = opened(SLIP, null);
    store.dispatch({ type: 'cost-er', name: SLIP, bps: 85 });
    store.dispatch({ type: 'cost-er', name: CONTRA, bps: 120 });
    const id = confirm(store);
    assert.deepEqual(store.get().cost.overrides, { [CONTRA]: 0.012, [RIGHT]: 0.0085 });
    store.dispatch({ type: 'fund-name-back', id });
    assert.deepEqual(store.get().cost.overrides, { [CONTRA]: 0.012, [SLIP]: 0.0085 });
  });

  test('a deck or a workbook being prepared at the click is not saved: it is made from the names before it', (t) => {
    if (!inData(t)) return;
    const store = opened(SLIP, null), s = store.get(), deck = deckSourceCheck(deckSourceOf(s, { kind: 'full' })!), sheet = workbookSourceCheck(s);
    assert.equal(deck(deckSourceOf(s, { kind: 'full' })), true);
    assert.equal(sheet(s), true);
    confirm(store);
    assert.equal(deck(deckSourceOf(store.get(), { kind: 'full' })), false);
    assert.equal(sheet(store.get()), false);
  });

  test('a list that cannot be read leaves the file matched as before, with no name offered', () => {
    const w = nodeWiring(), whole = w.matchHoldings!;
    w.matchHoldings = (loaded, overrides) => { const m = whole(loaded, overrides), { near: _near, ...report } = m.report!; return { ...m, report }; };
    const s = opened(SLIP, null, w).get();
    assert.equal(s.review!.holdings.length, 5);
    assert.deepEqual(buildImportReport(s.upload.loaded!.source, s.upload.loaded!.base, s.match, s.names).matching.unmatched.map((u) => [u.holding, u.offers.length]), [[SLIP, 0], [STRANGER, 0]]);
  });
});
