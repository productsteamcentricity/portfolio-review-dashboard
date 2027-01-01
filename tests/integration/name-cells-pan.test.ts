// covers: CR-0078 E-01 E-05
// A PAN beside a name in a cell of the base file or the transactions file is cut when the cell is read, by one rule, so the two files
// join. Invented books; each PAN-shaped token is assembled at run time (the repository holds no PAN-shaped literal).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore, type Store } from '../../app/src/ui/store.ts';
import { ymdToDay } from '../../app/src/engine/dates.ts';
import { bookBytes, type BookRow } from '../fixtures/make-books.ts';
import { panToken } from '../fixtures/make-cg-statements.ts';
import { BENCH_HEADER, FUND_HEADER, dateCell, fundRow, toWorkbook, type Cell } from '../fixtures/make-irr-files.ts';
import { nodeWiring } from '../helpers/node-wiring.ts';
import { memoryPrefs } from '../helpers/sample-review.ts';
import { loadSheetJS } from '../helpers/sheetjs.ts';
import { hold } from '../helpers/tax-tab-book.ts';

const xlsx = loadSheetJS();
const A = 'Sample Client A', B = 'Sample Client B', MF = 'Mutual Funds';
const FUND = 'Sample Flexi Cap Fund - Growth', BOND = 'Sample Corporate Bond Fund - Growth';
const P1 = panToken(1), P2 = panToken(2);
const tag = (name: string, pan: string): string => `${name} [PAN: ${pan}]`;

type Names = { a: string; b: string; fund: string };
const CLEAN: Names = { a: A, b: B, fund: FUND };
const book = (n: Names): BookRow[] => [
  hold(n.a, n.fund, 'Flexi Cap Fund', 'Equity', MF, 100, 150000, 210000),
  hold(n.b, BOND, 'Corporate Bond Fund', 'Debt', MF, 3000, 90000, 99000),
];
const flows = (client: string, name: string, paid: number, end: number): Cell[][] => [
  fundRow(client, name, '', 'Equity', dateCell(2024, 1, 10), 'Purchase', null, 100, -paid),
  fundRow(client, name, '', 'Equity', dateCell(2026, 9, 30), null, 'Closing', null, end),
];
const transactions = (n: Names, more: Cell[][] = []): Uint8Array => toWorkbook(xlsx, [
  { name: 'SI Xirr', rows: [FUND_HEADER, ...flows(n.a, n.fund, 150000, 210000), ...flows(n.b, BOND, 90000, 99000), ...more] },
  { name: 'SI Bmxirr', rows: [BENCH_HEADER,
    [n.a, n.fund, 'Equity', MF, dateCell(2024, 1, 10), 'Sample Index 1', -150000], [n.a, n.fund, 'Equity', MF, dateCell(2026, 9, 30), 'Sample Index 1', 198000]] },
]);

function opened(base: Names, irr: Names, more: Cell[][] = []): Store {
  const store = createStore({ wiring: nodeWiring(), prefs: memoryPrefs().prefs, logos: [] });
  store.dispatch({ type: 'file-picked', fileName: 'book.xlsx', bytes: bookBytes(xlsx, book(base)) });
  store.dispatch({ type: 'accept' });
  store.dispatch({ type: 'as-on', day: ymdToDay(2026, 9, 30) });
  store.dispatch({ type: 'irr-picked', fileName: 'flows.xlsx', bytes: transactions(irr, more) });
  store.dispatch({ type: 'irr-accept' });
  assert.equal(store.get().irr.stage, 'review', JSON.stringify(store.get().irr.error));
  return store;
}

/** What the screens, the deck and the workbook take their names and returns from. */
function read(store: Store) {
  const s = store.get(), irr = s.irr.loaded!.irr, base = s.upload.loaded!.base;
  return {
    holdings: base.holdings.map((h) => [h.clientLabel, h.instrumentName]),
    flows: [...irr.fund, ...irr.bench].map((t) => [t.clientLabel, t.clientId, t.accountLabel, t.instrumentName, t.day, t.amountRupees]),
    returns: JSON.stringify([s.irr.returns, s.irr.vm], (_k, v: unknown) => (v instanceof Map ? [...v] : v instanceof Set ? [...v] : v))
      .split(s.irr.loaded!.source.id).join('file').split(s.upload.loaded!.source.id).join('base').replace(/"bytes":\d+/g, ''),
    results: [...base.issues, ...irr.issues].filter((i) => i.ruleId.endsWith('name-pan-removed') || i.ruleId === 'irr-file.pan-removed').map((i) => [i.ruleId, i.count]),
  };
}
const everything = (store: Store): string => {
  const s = store.get();
  return JSON.stringify([s.upload.loaded!.base, s.review, s.irr.loaded!.irr, s.irr.returns, s.irr.vm, s.vm, s.performance]);
};

function same(got: ReturnType<typeof read>, clean: ReturnType<typeof read>): void {
  assert.deepEqual(got.holdings, clean.holdings);
  assert.deepEqual(got.flows, clean.flows);
  let i = 0;
  while (i < got.returns.length && got.returns[i] === clean.returns[i]) i++;
  assert.ok(got.returns === clean.returns, `returns differ at ${i}: ${got.returns.slice(i - 300, i + 100)} | ${clean.returns.slice(i - 300, i + 100)}`);
}

describe('a PAN beside a name in a cell', () => {
  const clean = read(opened(CLEAN, CLEAN));

  test('no PAN: the cells as written and no result about one', () => {
    assert.deepEqual(clean.holdings, [[A, FUND], [B, BOND]]);
    assert.deepEqual(clean.results, []);
    assert.doesNotMatch(clean.returns, /irr-only-clients/);
  });

  test('a tag in the transactions file alone: cut, counted by cell, and the client joins', () => {
    const store = opened(CLEAN, { a: tag(A, P1), b: tag(B, P2), fund: tag(FUND, P1) });
    const got = read(store);
    same(got, clean);
    // Four fund rows (client on each, scheme on the two of the first) and two benchmark rows (client and scheme).
    assert.deepEqual(got.results, [['irr-file.pan-removed', 10]]);
    assert.ok(!everything(store).includes(P1) && !everything(store).includes(P2));
  });

  test('a tag in both files: the same as files without one', () => {
    const names = { a: tag(A, P1), b: B, fund: tag(FUND, P2) };
    const store = opened(names, names);
    const got = read(store);
    same(got, clean);
    assert.deepEqual(got.results, [['base-file.name-pan-removed', 2], ['irr-file.pan-removed', 8]]);
    assert.ok(!everything(store).includes(P1) && !everything(store).includes(P2));
  });

  test('a bare token in both files: both names carry the mark, and join', () => {
    const names = { a: `${A} ${P1}`, b: B, fund: FUND };
    const store = opened(names, names);
    const got = read(store);
    assert.deepEqual(got.holdings[0], [`${A} [PAN removed]`, FUND]);
    assert.equal(got.flows[0]![0], `${A} [PAN removed]`);
    assert.doesNotMatch(got.returns, /irr-only-clients/);
    assert.ok(!everything(store).includes(P1));
  });

  test('a client without a holding, and a skipped row, are written without it', () => {
    const more = [fundRow(tag('Sample Client C', P1), FUND, '', 'Equity', dateCell(2024, 1, 10), 'Purchase', null, 100, -1000),
      fundRow(tag(A, P2), FUND, '', 'Equity', 'no date', 'Purchase', null, 100, -1000)];
    const store = opened(CLEAN, CLEAN, more);
    const s = store.get();
    assert.match(read(store).returns, /left out of every figure: Sample Client C \(1 flow\)/);
    assert.deepEqual(s.irr.loaded!.irr.skipped.map((x) => x.label), [A]);
    assert.deepEqual(read(store).results, [['irr-file.pan-removed', 2]]);
    assert.ok(!everything(store).includes(P1) && !everything(store).includes(P2));
  });
});
