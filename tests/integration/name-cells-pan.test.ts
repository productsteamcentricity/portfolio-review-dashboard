// covers: CR-0078 E-01 E-05
// A PAN beside a name in a cell of the base file or the transactions file is cut when the cell is read, by one rule, so the two files
// join. Invented books; each PAN-shaped token is assembled at run time (the repository holds no PAN-shaped literal).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore, type Store } from '../../app/src/ui/store.ts';
import { joinPlan, planReviewOf, readPlanFile } from '../../app/src/views/plan-file.ts';
import { addRowInput } from '../../app/src/views/worksheet-vm.ts';
import { ymdToDay } from '../../app/src/engine/dates.ts';
import { bookBytes, type BookRow } from '../fixtures/make-books.ts';
import { panToken } from '../fixtures/make-cg-statements.ts';
import { BENCH_HEADER, FUND_HEADER, dateCell, fundRow, toWorkbook, type Cell } from '../fixtures/make-irr-files.ts';
import { nodeWiring, type NodeWiring } from '../helpers/node-wiring.ts';
import { entries } from '../helpers/rebalancing-plan.ts';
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

function opened(base: Names, irr: Names, more: Cell[][] = [], w: NodeWiring = nodeWiring(), rows: BookRow[] = book(base), sheets: Uint8Array = transactions(irr, more)): Store {
  const store = createStore({ wiring: w, prefs: memoryPrefs().prefs, logos: [] });
  store.dispatch({ type: 'file-picked', fileName: 'book.xlsx', bytes: bookBytes(xlsx, rows) });
  store.dispatch({ type: 'accept' });
  store.dispatch({ type: 'as-on', day: ymdToDay(2026, 9, 30) });
  store.dispatch({ type: 'irr-picked', fileName: 'flows.xlsx', bytes: sheets });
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

/** Two people of one name, told apart only by the PAN in the cell (D557): father and son by initials. */
const NAME = 'Sample Ab', ONE = tag(NAME, P1), TWO = tag(NAME, P2);
const rowOf = (client: string, fund: string, units: number, invested: number, value: number): BookRow =>
  hold(client, fund, 'Flexi Cap Fund', 'Equity', MF, units, invested, value);
const pairRows = (x: string, y: string, fundY = FUND): BookRow[] => [rowOf(x, FUND, 100, 1000000, 1400000), rowOf(y, fundY, 300, 3000000, 2700000)];
const pairFlows = (x: string, y: string | null, fundY = FUND, reversed = false): Uint8Array => {
  const blocks = [flows(x, FUND, 1000000, 1400000), ...(y === null ? [] : [flows(y, fundY, 3000000, 2700000)])];
  return toWorkbook(xlsx, [{ name: 'SI Xirr', rows: [FUND_HEADER, ...(reversed ? blocks.reverse() : blocks).flat()] }]);
};
const pair = (rows: BookRow[], sheets: Uint8Array, w: NodeWiring = nodeWiring()): Store => opened(CLEAN, CLEAN, [], w, rows, sheets);
/** Each client's label, with its fund XIRR of the returns. */
function people(store: Store) {
  const s = store.get(), base = s.upload.loaded!.base;
  const flowsOf = (id: string): number[] => s.irr.loaded!.irr.fund.filter((t) => t.clientId === id).map((t) => t.amountRupees).sort((x, y) => x - y);
  return {
    clients: base.clients.map((c) => [c.label, flowsOf(c.id)] as const).sort((x, y) => x[0].localeCompare(y[0])),
    holdings: base.holdings.map((h) => [h.clientLabel, h.instrumentName, h.folios]),
  };
}
const noPan = (store: Store): void => { const text = everything(store); assert.ok(!text.includes(P1) && !text.includes(P2)); };
const MINE = [-1000000, 1400000], THEIRS = [-3000000, 2700000];

describe('two PANs under one name are two clients (D557)', () => {
  for (const [what, fundY] of [['the same fund', FUND], ['two funds', BOND]] as const) {
    test(`${what}: two clients, each with its own holding and transactions, in any order of rows`, () => {
      const first = pair(pairRows(ONE, TWO, fundY), pairFlows(ONE, TWO, fundY));
      const got = people(first);
      assert.equal(got.holdings.length, 2);
      assert.deepEqual(got.clients.map((c) => c[0]), ['Sample Ab (1)', 'Sample Ab (2)']);
      assert.deepEqual(got.clients.map((c) => c[1]).sort((x, y) => x[0]! - y[0]!), [THEIRS, MINE]);
      // The number follows the PAN: the rows of either file the other way round give every client the same label and flows.
      for (const other of [pair(pairRows(ONE, TWO, fundY), pairFlows(ONE, TWO, fundY, true)), pair(pairRows(ONE, TWO, fundY).reverse(), pairFlows(ONE, TWO, fundY))]) {
        assert.deepEqual(people(other).clients, got.clients);
      }
      const results = [...first.get().upload.loaded!.base.issues, ...first.get().irr.loaded!.irr.issues].filter((i) => i.ruleId.endsWith('shared-names'));
      assert.deepEqual(results.map((i) => [i.ruleId, i.count]), [['base-file.shared-names', 2], ['irr-file.shared-names', 2]]);
      noPan(first);
    });
  }

  test('a name without a PAN in one file joins only where it stands for one person', () => {
    // One person: tag in one file only, either one.
    for (const store of [pair([rowOf(ONE, FUND, 100, 1000000, 1400000)], pairFlows(NAME, null)), pair([rowOf(NAME, FUND, 100, 1000000, 1400000)], pairFlows(ONE, null))]) {
      assert.deepEqual(people(store).clients, [[NAME, MINE]]);
    }
    // Two people in the base file, no PAN in the transactions file: its rows join neither.
    const blind = pair(pairRows(ONE, TWO, BOND), pairFlows(NAME, NAME, BOND));
    assert.deepEqual(people(blind).clients, [['Sample Ab (1)', []], ['Sample Ab (2)', []]]);
    assert.match(read(blind).returns, /left out of every figure: Sample Ab \(not said which\) \(4 flows\)/);
    // Two in the transactions file, none said in the base file: the base file's one client takes neither.
    const unsaid = pair([rowOf(NAME, FUND, 100, 1000000, 1400000)], pairFlows(ONE, TWO));
    assert.deepEqual(people(unsaid).clients, [[NAME, []]]);
    // One said in the base file, another in the transactions file: the second is not the first.
    const other = pair([rowOf(ONE, FUND, 100, 1000000, 1400000)], pairFlows(ONE, TWO));
    assert.deepEqual(people(other).clients, [[NAME, MINE]]);
    assert.match(read(other).returns, /left out of every figure: Sample Ab \(2\) \(2 flows\)/);
    noPan(blind); noPan(unsaid); noPan(other);
  });

  test('a name without a PAN in the base file and two PANs in the transactions file: the result on shared names says so', () => {
    const extra = flows(tag(A, P2), FUND, 1000, 1100);
    const irr = opened(CLEAN, { ...CLEAN, a: tag(A, P1) }, extra).get().irr.loaded!.irr;
    assert.deepEqual(irr.issues.filter((i) => i.ruleId === 'irr-file.shared-names').map((i) => i.count), [2]);
    assert.ok(irr.fund.every((t) => t.clientLabel !== A), 'neither of the two takes the plain name');
  });

  test('cells that are nothing but a PAN: a numbered client each, the same in both files; the file is not refused', () => {
    const store = pair(pairRows(`[PAN: ${P1}]`, `[PAN: ${P2}]`), pairFlows(`[PAN: ${P2}]`, P1));
    const got = people(store);
    assert.deepEqual(got.clients.map((c) => c[0]), ['Client 1 (no name on file)', 'Client 2 (no name on file)']);
    assert.deepEqual(got.clients.map((c) => c[1].length), [2, 2]);
    noPan(store);
  });

  test('a joint holder is still his own client', () => {
    const rows = pairRows(ONE, tag('Sample Cd', P2));
    const plainBytes = bookBytes(xlsx, rows), book2 = xlsx.read(plainBytes, { type: 'array' });
    const sheet = book2.Sheets[book2.SheetNames[0]!]!;
    const grid = xlsx.utils.sheet_to_json(sheet, { header: 1, raw: true }) as unknown[][];
    const head = grid.findIndex((r) => r.includes('Client Name')), col = grid[head]!.length;
    grid[head]![col] = 'Second Holder';
    grid[head + 1]![col] = tag('Sample Cd', P2);
    grid[head + 2]![col] = ONE;
    const out = xlsx.utils.book_new();
    xlsx.utils.book_append_sheet(out, xlsx.utils.aoa_to_sheet(grid), book2.SheetNames[0]!);
    const store = createStore({ wiring: nodeWiring(), prefs: memoryPrefs().prefs, logos: [] });
    store.dispatch({ type: 'file-picked', fileName: 'book.xlsx', bytes: new Uint8Array(xlsx.write(out, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer) });
    const base = store.get().upload.loaded!.base;
    assert.deepEqual(base.clients.map((c) => c.label), [NAME, 'Sample Cd']);
    assert.deepEqual(base.ownership.map((o) => (o.jointHolders.kind === 'value' ? o.jointHolders.v.map((j) => base.clients.find((c) => c.id === j.clientId)!.label) : [])), [['Sample Cd'], [NAME]]);
  });

  test('two instruments that differ only by the PAN in their name stay two holdings', () => {
    const rows = [rowOf(A, tag(FUND, P1), 100, 1000000, 1400000), rowOf(A, tag(FUND, P2), 300, 3000000, 2700000)];
    const store = pair(rows, pairFlows(A, null));
    assert.deepEqual(store.get().upload.loaded!.base.holdings.map((h) => h.instrumentName), [`${FUND} (1)`, `${FUND} (2)`]);
    noPan(store);
  });

  test('a plan saved on such a book loads on it again', () => {
    const w = nodeWiring(), open = (x: NodeWiring): Store => pair(pairRows(ONE, TWO), pairFlows(ONE, TWO), x);
    const store = open(w);
    const held = entries(store).find((e) => e.holdingIds.length === 2)!;
    for (const c of held.clients) store.dispatch({ type: 'plan-row-add', row: addRowInput(held, c.client as string, 'Exit', null)! });
    assert.equal(store.get().scenario.plan.rows.length, 2);
    assert.ok(store.savePlan());
    assert.ok(!w.last.plan!.text.includes(P1) && !w.last.plan!.text.includes(P2));
    const again = open(nodeWiring()), file = readPlanFile(w.last.plan!.text);
    assert.ok(!('refused' in file));
    const load = joinPlan(file, planReviewOf(again.get().review!), again.fundList());
    // CR-0078 (V-295b, F2): the load says once that the numbers can change with another file.
    assert.deepEqual(load.notes.filter((n) => n.startsWith('Clients who share a name are numbered by their file')).length, 1);
    again.loadPlan(load);
    assert.deepEqual(again.get().scenario.plan.rows.map((r) => ({ ...r, id: '' })), store.get().scenario.plan.rows.map((r) => ({ ...r, id: '' })));
  });
});

/** The Warnings on rows with and without a PAN, by file. */
const mixed = (store: Store) => [...store.get().upload.loaded!.base.issues, ...store.get().irr.loaded!.irr.issues]
  .filter((i) => i.ruleId.endsWith('mixed-names')).map((i) => [i.ruleId, i.severity, i.count, i.message.startsWith('1 client name stands on some rows with a PAN')]);

describe('the three silent cases of clients who share a name (V-295b)', () => {
  test('F1: rows with and without a PAN read as one client: one Warning a file, with the count alone', () => {
    const rows = [rowOf(ONE, FUND, 100, 1000000, 1400000), rowOf(NAME, BOND, 300, 3000000, 2700000)];
    const store = pair(rows, pairFlows(ONE, NAME, BOND));
    assert.deepEqual(people(store).clients.map((c) => c[0]), [NAME]);
    assert.deepEqual(mixed(store), [['base-file.mixed-names', 'Warning', 1, true], ['irr-file.mixed-names', 'Warning', 1, true]]);
    noPan(store);
    // Every row with the PAN, none with it, a PAN in one file only, and two PANs (the plain rows then join neither): no Warning.
    for (const quiet of [pair(pairRows(ONE, ONE, BOND), pairFlows(ONE, ONE, BOND)), pair(pairRows(NAME, NAME, BOND), pairFlows(NAME, NAME, BOND)),
      pair(pairRows(ONE, ONE, BOND), pairFlows(NAME, NAME, BOND)), pair(pairRows(ONE, TWO, BOND), pairFlows(ONE, TWO, BOND))]) assert.deepEqual(mixed(quiet), []);
  });

  test('F3: a number that a cell carries as a name of its own is passed over, whatever the order of rows', () => {
    const THIRD = `${NAME} (1)`;
    const rows = [...pairRows(ONE, TWO, BOND), rowOf(THIRD, FUND, 50, 500000, 600000)];
    const sheets = (reversed: boolean): Uint8Array => {
      const blocks = [flows(ONE, FUND, 1000000, 1400000), flows(TWO, BOND, 3000000, 2700000), flows(THIRD, FUND, 500000, 600000)];
      return toWorkbook(xlsx, [{ name: 'SI Xirr', rows: [FUND_HEADER, ...(reversed ? blocks.reverse() : blocks).flat()] }]);
    };
    const got = people(pair(rows, sheets(false))).clients;
    assert.deepEqual(got.map((c) => c[0]), [THIRD, `${NAME} (2)`, `${NAME} (3)`]);
    assert.deepEqual(got[0]![1], [-500000, 600000]);
    assert.deepEqual(got.slice(1).map((c) => c[1]).sort((x, y) => x[0]! - y[0]!), [THEIRS, MINE]);
    assert.deepEqual(people(pair([...rows].reverse(), sheets(true))).clients, got);
    // A name of the transactions file alone that is a label the base file made joins nobody.
    const typed = pair(pairRows(ONE, TWO, BOND), pairFlows(THIRD, null));
    assert.deepEqual(people(typed).clients.map((c) => c[1]), [[], []]);
    assert.match(read(typed).returns, /left out of every figure: Sample Ab \(1\) \(not said which\) \(2 flows\)/);
    // A PAN of the transactions file alone does not take a number the base file has as a name.
    const later = pair([rowOf(ONE, FUND, 100, 1000000, 1400000), rowOf(`${NAME} (2)`, BOND, 300, 3000000, 2700000)], pairFlows(ONE, TWO, BOND));
    assert.deepEqual(people(later).clients, [[NAME, MINE], [`${NAME} (2)`, []]]);
    assert.match(read(later).returns, /left out of every figure: Sample Ab \(3\) \(2 flows\)/);
  });

  test('F2: a plan of a book without shared names loads without the note on numbers', () => {
    const w = nodeWiring(), open = (x: NodeWiring): Store => pair(pairRows(ONE, tag('Sample Cd', P2), BOND), pairFlows(ONE, tag('Sample Cd', P2), BOND), x);
    const store = open(w), held = entries(store)[0]!;
    store.dispatch({ type: 'plan-row-add', row: addRowInput(held, held.clients[0]!.client as string, 'Exit', null)! });
    assert.ok(store.savePlan());
    const again = open(nodeWiring()), file = readPlanFile(w.last.plan!.text);
    assert.ok(!('refused' in file));
    const load = joinPlan(file, planReviewOf(again.get().review!), again.fundList());
    assert.deepEqual([load.rows.length, load.notes], [1, []]);
  });
});
