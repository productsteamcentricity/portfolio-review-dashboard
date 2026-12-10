// covers: E-23 U-21 OD-1 OD-33 OD-34 KI-424 AC-03 D-039
// W-114: the Fund Houses sheet (app/src/exports/xlsx/sheets/fund-houses.ts), the fund houses of section 2 for the family as
// values, fed by the screen's own view-model (views/amc.ts buildAmcVM). The Moderator's decision D8 under the owner's delegation
// of 10 Dec 2026 (he can overturn it): a values sheet, the same figures, labels and cap sentence as the screen. Synthetic data.
//
// Hand example (Crore, cap 20 on the family): House A 4.50, House B 3.00, House C 1.50, House D 1.00 of a book of 10.00 in 4
// holdings: 45.00, 30.00, 15.00, 10.00, Total 100.00; A and B above the cap, C and D within; "Above the 20.00% cap: House A,
// House B."; "4 mutual-fund holdings in the book: 10.00 Crore." A share of 20.004 prints "20.004%" (three decimals, above); exactly
// 20 prints "20.00%" (within).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { AmcConcentration, AmcLine, ReviewLookthrough, ScopeLookthrough } from '../../../app/src/model/lookthrough.ts';
import type { CellSpec, SheetSpec } from '../../../app/src/exports/xlsx/spec.ts';
import type { DisplayUnit } from '../../../app/src/model/review.ts';
import { fundHousesSheet, fundHousesRows } from '../../../app/src/exports/xlsx/sheets/fund-houses.ts';
import { SCOPE_NOTE } from '../../../app/src/exports/xlsx/sheets/equity-analytics.ts';
import { FUND_HOUSES_READ_ME } from '../../../app/src/exports/xlsx/sheets/read-me.ts';
import { SHEETS } from '../../../app/src/exports/xlsx/sheet-names.ts';
import { buildOverviewWorkbook, workbookInputFrom } from '../../../app/src/exports/xlsx/overview-workbook.ts';
import {
  AMC_EMPTY, AMC_EXCLUDED_TITLE, AMC_NOT_GIVEN_LABEL, AMC_RULING, amcBookLine, amcCaption, amcExactRule, amcLineText, amcOutsideLine, buildAmcVM,
} from '../../../app/src/views/amc.ts';
import { present } from '../../../app/src/engine/value.ts';
import { STATUS } from '../../../app/src/model/status.ts';
import { buildHoldingsVM } from '../../../app/src/views/holdings.ts';
import { lookthroughForReview } from '../../../app/src/engine/lookthrough/review-lookthrough.ts';
import { checkWorkbookBytes } from '../../../scripts/office/run-acceptance.ts';
import { readXlsx, sheetByName, sheetTable } from '../../helpers/xlsx-read.ts';
import { committedLookthroughContext, committedRatingMap } from '../../helpers/lookthrough.ts';
import { fixtureById, nodeWiring, reviewOf } from '../../helpers/node-wiring.ts';
import { sample } from './analytics-sample.ts';

const prov = { sources: ['synthetic'], method: 'by hand' };
const house = (name: string, cr: number, pct: number, cap: number | null = 20): AmcLine => ({
  key: name.toLowerCase(), name, holdingIds: [`h-${name}` as never], cr: present(cr, 'cr', prov), pct: present(pct, 'pct', prov),
  breach: cap === null ? null : pct > cap + 1e-9,
});
const conc = (houses: AmcLine[], over: Partial<AmcConcentration> = {}): AmcConcentration => {
  const book = houses.reduce((s, h) => s + (h.cr.kind === 'value' ? h.cr.v : 0), 0);
  return {
    book: present(book, 'cr', prov), bookHoldings: houses.length, capPct: 20, houses, notGiven: null, pctTotal: present(100, 'pct', prov),
    breaches: houses.filter((h) => h.breach === true).map((h) => h.key), excluded: [], outsideBook: { holdings: 0, cmv: present(0, 'cr', prov) },
    top2: { kind: 'missing', status: STATUS.NOT_AVAILABLE, reason: 'not used here' } as never,
    ...over,
  };
};
const HAND = (): AmcConcentration => conc([house('House A', 4.5, 45), house('House B', 3, 30), house('House C', 1.5, 15), house('House D', 1, 10)]);

const S = sample();
/** The sample's look-through with the family's fund-house concentration replaced. */
const withAmc = (amc: AmcConcentration): ReviewLookthrough => ({
  ...S.lt, scopes: S.lt.scopes.map((s): ScopeLookthrough => (s.basis.scope.kind === 'family' ? { ...s, amc } : s)),
});
const sheetFor = (amc: AmcConcentration, unit: DisplayUnit = 'crore', holdings = [] as Array<{ id: never; instrumentName: string }>): SheetSpec =>
  fundHousesSheet({ result: withAmc(amc), error: null }, holdings, unit);

type Cell = string | number | null;
const v = (c: CellSpec): Cell => (c === null ? null : c.kind === 'fx' ? c.cached : c.v);
const table = (sh: SheetSpec): Cell[][] => [sh.columns.map((c) => c.header), ...sh.rows.map((r) => r.map(v))];
const notes = (sh: SheetSpec): string[] => sh.rows.filter((r) => v(r[0]!) === 'Note').map((r) => String(v(r[r.length - 1]!)));

describe('W-114: the Fund Houses sheet, the hand example', () => {
  const sh = sheetFor(HAND());
  const vm = buildAmcVM({ amc: HAND(), holdings: [], unit: 'crore' });

  test('every cell: the header, the Note rows before the table, the houses, Total, the book and outside sentences, the notes', () => {
    assert.deepEqual(table(sh), [
      ['Fund house', 'Holdings', 'Value (Cr.)', 'Share of the book (%)', 'Against the 20.00% cap', 'Status', 'Note'],
      ['Scope: Family', null, null, null, null, null, SCOPE_NOTE],
      ['Note', null, null, null, null, null, 'Above the 20.00% cap: House A, House B.'],
      ['Note', null, null, null, null, null, AMC_RULING],
      ['Note', null, null, null, null, null, amcExactRule('20.00%')],
      ['Note', null, null, null, null, null, 'Share of the mutual-fund book per fund house, Family'],
      ['House A', 1, 4.5, 45, 'Above the cap', null, null],
      ['House B', 1, 3, 30, 'Above the cap', null, null],
      ['House C', 1, 1.5, 15, 'Within the cap', null, null],
      ['House D', 1, 1, 10, 'Within the cap', null, null],
      ['Total', 4, 10, 100, null, null, null],
      ['Note', null, null, null, null, null, '4 mutual-fund holdings in the book: 10.00 Crore.'],
      ['Note', null, null, null, null, null, 'No holding of this scope is outside the mutual-fund book.'],
      ['Note', null, null, null, null, null, 'Shares are of the mutual-fund book (mutual funds, index funds, ETFs and funds of funds), not of the total value.'],
    ]);
  });

  test('cross-output: each cell is the view-model figure (shown for money, value for the share), each sentence the screen\'s', () => {
    for (const r of [...vm.rows, vm.total!]) {
      const row = sh.rows.find((x) => v(x[0]!) === r.name)!;
      assert.equal(v(row[1]!), r.holdingCount);
      assert.equal(v(row[2]!), r.cr.shown.kind === 'value' ? r.cr.shown.v : null);
      assert.equal(v(row[3]!), r.pct.value.kind === 'value' ? r.pct.value.v : null);
      assert.equal(v(row[4]!), r.capText);
    }
    const ns = notes(sh);
    assert.equal(ns[0], vm.capSentence);
    assert.ok(ns.includes(amcCaption('Family')));
    assert.ok(ns.includes(amcLineText(amcBookLine(vm))) && ns.includes(amcLineText(amcOutsideLine(vm))));
    for (const n of vm.notes) assert.ok(ns.includes(n.text), n.text);
  });

  test('the share column is formatted as the other sheets\' shares (two decimals and "%"); the value column money', () => {
    const share = sh.columns[3]!;
    assert.equal(share.style?.fmt, 'pct');
    assert.equal(sh.columns[2]!.style?.fmt, 'money');
  });
});

describe('W-114: the truth table', () => {
  test('a share of 20.004 is printed with three decimals and is above the cap; exactly 20.00 is within, at two (amendment 4)', () => {
    const amc = conc([house('One House', 20.004, 20.004), house('Two House', 20, 20), house('Three House', 59.996, 59.996)]);
    const sh = sheetFor(amc);
    const one = sh.rows.find((r) => v(r[0]!) === 'One House')!;
    const two = sh.rows.find((r) => v(r[0]!) === 'Two House')!;
    assert.equal(v(one[3]!), 20.004);
    assert.equal(one[3]!.kind === 'num' && one[3]!.style?.fmt, 'pct3');
    assert.equal(v(one[4]!), 'Above the cap');
    assert.equal(v(two[3]!), 20);
    assert.equal(two[3]!.kind === 'num' && two[3]!.style?.fmt, 'pct');
    assert.equal(v(two[4]!), 'Within the cap');
    // in the workbook: the cell's number format has three decimals, so Excel shows 20.004%, as the screen
    const bytes = buildOverviewWorkbook({ ...base(), lookthrough: { result: withAmc(amc), error: null } });
    const wb = readXlsx(bytes);
    const cell = [...sheetByName(wb, SHEETS.fundHouses).cells.values()].find((c) => /^D\d+$/.test(c.ref) && c.v === 20.004)!;
    assert.equal(wb.styles!.numFmts.get(wb.styles!.xfs[cell.s]!.numFmtId), '#,##0.000"%"');
  });

  // W-114 fix 1 (code review F3): for every wider format (pct3 to pct9) the text Excel shows equals the screen's text
  test('near the cap, pct3 to pct9: the cell as Excel shows it (value in its number format) reads as the screen prints it', () => {
    const shares = [20.004, 19.996, 20.0004, 19.9996, 20.00004, 20.000004, 20.0000004, 20.00000004, 20.000000004, 19.999999996];
    const houses = shares.map((p, i) => house(`Near ${i + 1}`, 1, p));
    const amc = conc([...houses, house('Rest', 1, 100 - shares.reduce((a, b) => a + b, 0) / 10)]);
    const vm = buildAmcVM({ amc, holdings: [], unit: 'crore' });
    const wb = readXlsx(buildOverviewWorkbook({ ...base(), lookthrough: { result: withAmc(amc), error: null } }));
    const t = sheetTable(sheetByName(wb, SHEETS.fundHouses));
    const cells = [...sheetByName(wb, SHEETS.fundHouses).cells.values()];
    /* Excel's display of '#,##0.<n zeros>"%"': the value to n decimals, thousands grouped, then "%" */
    const shown = (v: number, code: string): string => {
      const m = /^#,##0(?:\.(0+))?"%"$/.exec(code);
      assert.ok(m, `a share format: ${code}`);
      const [i, f] = v.toFixed(m[1]?.length ?? 0).split('.');
      return `${i!.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}${f ? `.${f}` : ''}%`;
    };
    const seen = new Set<number>();
    for (const r of vm.rows.filter((x) => x.name.startsWith('Near '))) {
      const row = t.findIndex((x) => x[0] === r.name);
      const c = cells.find((x) => x.ref === `D${row + 1}`)!;
      const id = wb.styles!.xfs[c.s]!.numFmtId;
      seen.add(id);
      assert.equal(shown(c.v as number, wb.styles!.numFmts.get(id)!), r.pct.display.text, r.name);
      assert.equal(t[row]![4], r.capText, r.name);
    }
    assert.deepEqual([...seen].sort((a, b) => a - b), [168, 169, 170, 171, 172, 173, 174], 'pct3 to pct9 each used');
  });

  test('one fund: House A 100.00%, above the cap', () => {
    const sh = sheetFor(conc([house('House A', 5, 100)]));
    assert.deepEqual(sh.rows.find((r) => v(r[0]!) === 'House A')!.map(v), ['House A', 1, 5, 100, 'Above the cap', null, null]);
    assert.equal(notes(sh)[0], 'Above the 20.00% cap: House A.');
  });

  test('no fund: no house rows, the screen\'s sentence in place of the table, the book sentence with the screen\'s dash, never 0', () => {
    const miss = { kind: 'missing', status: STATUS.NOT_AVAILABLE, reason: 'the scope holds no mutual fund' } as const;
    const sh = sheetFor(conc([], { book: miss, bookHoldings: 0, pctTotal: miss, breaches: [] }));
    assert.ok(!sh.rows.some((r) => typeof v(r[1]!) === 'number' || typeof v(r[2]!) === 'number' || typeof v(r[3]!) === 'number'), 'no figure, no 0');
    const ns = notes(sh);
    assert.ok(ns.includes(AMC_EMPTY));
    assert.equal(AMC_EMPTY, 'This scope holds no mutual fund, so there is no fund-house share.');
    const vm = buildAmcVM({ amc: conc([], { book: miss, bookHoldings: 0, pctTotal: miss, breaches: [] }), holdings: [] });
    assert.ok(ns.includes(amcLineText(amcBookLine(vm))), amcLineText(amcBookLine(vm)));
    assert.ok(!ns.some((n) => n.startsWith('Share of the mutual-fund book per fund house')), 'no caption without a table');
  });

  test('a missing share: a blank cell, its status in Status, its reason in Note; "AMC not given" on its own line', () => {
    const missPct = { kind: 'missing', status: STATUS.NOT_AVAILABLE, reason: 'the share could not be worked out' } as const;
    const odd: AmcLine = { ...house('House M', 2, 0), pct: missPct, breach: null };
    /* the engine gives no share without a total (the view-model's rounding note reads the printed shares): both missing */
    const amc = conc([house('House A', 6, 60), odd], { pctTotal: missPct, notGiven: { holdingIds: ['h-ng' as never], cr: present(2, 'cr', prov), pct: present(20, 'pct', prov), capSafe: false } });
    const sh = sheetFor(amc);
    const m = sh.rows.find((r) => v(r[0]!) === 'House M')!.map(v);
    assert.deepEqual(m, ['House M', 1, 2, null, null, STATUS.NOT_AVAILABLE, 'The share could not be worked out.']);
    const ng = sh.rows.find((r) => v(r[0]!) === AMC_NOT_GIVEN_LABEL)!.map(v);
    assert.deepEqual(ng, [AMC_NOT_GIVEN_LABEL, 1, 2, 20, null, null, null]);
    assert.deepEqual(sh.rows.find((r) => v(r[0]!) === 'Total')!.map(v), ['Total', 2, 8, null, null, STATUS.NOT_AVAILABLE, 'The share could not be worked out.']);
  });

  test('negative-value rows: listed after the book sentences, each "<label>: <value> <unit>. <reason>.", in no share', () => {
    const amc = conc([house('House A', 4, 100)], {
      excluded: [{ holdingId: 'h-neg' as never, code: 'value-not-positive', reason: 'its market value is below zero', cmv: present(-0.5, 'cr', prov) } as never],
      outsideBook: { holdings: 2, cmv: present(3, 'cr', prov) },
    });
    const sh = sheetFor(amc, 'crore', [{ id: 'h-neg' as never, instrumentName: 'Synthetic Negative Fund' }]);
    const ns = notes(sh);
    const at = ns.indexOf(AMC_EXCLUDED_TITLE);
    assert.ok(at > ns.indexOf('1 mutual-fund holding in the book: 4.00 Crore.'));
    assert.equal(ns[at + 1], 'Synthetic Negative Fund: -0.50 Crore. its market value is below zero.');
    assert.ok(ns.includes('Outside the mutual-fund book, in no share and outside the cap: 2 holdings, 3.00 Crore.'));
    assert.ok(!sh.rows.some((r) => v(r[0]!) === 'Synthetic Negative Fund'), 'no table row for it');
  });

  test('display unit Lakh: the header (L), money in Lakh (the figure\'s shown), the share unchanged', () => {
    const sh = sheetFor(HAND(), 'lakh');
    assert.equal(sh.columns[2]!.header, 'Value (L)');
    assert.equal(v(sh.rows.find((r) => v(r[0]!) === 'House A')![2]!), 450);
    assert.equal(v(sh.rows.find((r) => v(r[0]!) === 'House A')![3]!), 45);
    assert.ok(notes(sh).includes('4 mutual-fund holdings in the book: 1,000.00 Lakh.') || notes(sh).some((n) => n.startsWith('4 mutual-fund holdings in the book: ') && n.endsWith(' Lakh.')));
  });

  test('not tested (a scope without a cap): no cap column, the screen\'s sentence', () => {
    const amc = conc([house('X', 3, 60, null), house('Y', 2, 40, null)], { capPct: null, breaches: null });
    const vm = buildAmcVM({ amc, holdings: [] });
    const rows = fundHousesRows(vm, 'Family');
    assert.ok(!rows.some((r) => r.cap !== undefined));
    assert.equal(String(v(rows[1]!.note!)), 'The fund-house cap is tested on the family only: this scope shows shares with no cap test.');
    assert.ok(!sheetFor(amc).columns.some((c) => c.header.startsWith('Against the')));
  });

  test('hostile and many house names: plain text as on screen, one row each, no cut (60 houses)', () => {
    const many = Array.from({ length: 60 }, (_x, i) => house(`House ${String(i + 1).padStart(2, '0')}`, 1, 100 / 60));
    const hostile = house('=HYPERLINK("x") <b>House</b>', 1, 1);
    const sh = sheetFor(conc([...many, hostile]));
    assert.equal(sh.rows.filter((r) => /^House \d\d$/.test(String(v(r[0]!)))).length, 60);
    const vm = buildAmcVM({ amc: conc([...many, hostile]), holdings: [] });
    assert.ok(sh.rows.some((r) => v(r[0]!) === vm.rows.find((x) => x.key === `amc.house.${hostile.key}`)!.name));
  });

  test('no look-through, or a failed one: one row with the reason, NOT AVAILABLE, no house row', () => {
    for (const lt of [{ result: null, error: null }, { result: null, error: 'synthetic failure' }]) {
      const sh = fundHousesSheet(lt, [], 'crore');
      assert.equal(sh.rows.length, 1);
      assert.equal(v(sh.rows[0]![0]!), 'Fund houses: not computed');
      assert.equal(v(sh.rows[0]![sh.columns.findIndex((c) => c.header === 'Status')]!), STATUS.NOT_AVAILABLE);
    }
    const failed = fundHousesSheet({ result: null, error: 'synthetic failure' }, [], 'crore');
    assert.equal(v(failed.rows[0]![failed.columns.length - 1]!), 'The look-through could not be computed: synthetic failure.');
  });
});

function base() {
  const W = nodeWiring();
  const run = reviewOf(W, fixtureById('family-a'));
  return { ...workbookInputFrom(run.review, run.vm), clientHoldings: buildHoldingsVM(run.review), _run: run } as ReturnType<typeof workbookInputFrom> & { _run: typeof run };
}

describe('W-114: in the workbook (family-a through the engine)', () => {
  const b = base();
  const run = b._run;
  const { _run: _r, ...input } = b;
  const lt = lookthroughForReview(run.review, committedLookthroughContext(), { ratingMap: committedRatingMap(), amcCapPct: 20 });
  const bytes = buildOverviewWorkbook({ ...input, lookthrough: { result: lt, error: null } });

  test('right after Overlap; §14 sheets 7, 8, 9 keep their order; the Read Me line and list; the evaluator check passes', () => {
    const wb = readXlsx(bytes);
    const names = wb.sheets.map((s) => s.name);
    const at = names.indexOf('Equity Analytics');
    assert.deepEqual(names.slice(at, at + 4), ['Equity Analytics', 'Debt Analytics', 'Overlap', 'Fund Houses']);
    const readMe = sheetTable(sheetByName(wb, SHEETS.readMe));
    assert.deepEqual(readMe.find((r) => r[0] === 'Fund Houses sheet')?.slice(0, 2), ['Fund Houses sheet', FUND_HOUSES_READ_ME]);
    assert.equal(readMe.findIndex((r) => r[0] === 'Fund Houses sheet'), readMe.findIndex((r) => r[0] === 'Overlap sheet') + 1);
    assert.ok(String(readMe.find((r) => r[0] === 'Sheets in this workbook')![1]).includes('Overlap, Fund Houses'));
    const r = checkWorkbookBytes(bytes);
    assert.ok(r.pass, JSON.stringify(r.checks.filter((c) => !c.ok)));
  });

  test('each figure cell equals the screen\'s view-model of the family (buildAmcVM in the review\'s display unit); no formula', () => {
    const wb = readXlsx(bytes);
    const t = sheetTable(sheetByName(wb, SHEETS.fundHouses));
    const fam = lt.scopes.find((s) => s.basis.scope.kind === 'family')!;
    const vm = buildAmcVM({ amc: fam.amc, holdings: run.review.holdings, unit: run.review.displayUnit });
    assert.ok(vm.rows.length >= 1);
    for (const r of [...vm.rows, vm.total!]) {
      const row = t.find((x) => x[0] === r.name)!;
      assert.equal(row[2], r.cr.shown.kind === 'value' ? r.cr.shown.v : null);
      assert.equal(row[3], r.pct.value.kind === 'value' ? r.pct.value.v : null);
    }
    assert.ok(t.some((x) => x[0] === 'Note' && x[x.length - 1] === vm.capSentence));
    assert.ok(![...sheetByName(wb, SHEETS.fundHouses).cells.values()].some((c) => c.f !== null), 'no formula');
  });

  test('no look-through input: no Fund Houses sheet, and no Read Me line', () => {
    const wb = readXlsx(buildOverviewWorkbook(input));
    assert.ok(!wb.sheets.some((s) => s.name === SHEETS.fundHouses));
    assert.ok(!sheetTable(sheetByName(wb, SHEETS.readMe)).some((r) => r[0] === 'Fund Houses sheet'));
  });

  test('determinism: two builds give the same bytes', () => {
    assert.deepEqual(buildOverviewWorkbook({ ...input, lookthrough: { result: lt, error: null } }), bytes);
  });

  test('a time zone does not change a cell (the sheet prints no date)', () => {
    const t = sheetTable(sheetByName(readXlsx(bytes), SHEETS.fundHouses));
    assert.ok(t.length > 3);
    assert.ok(!t.flat().some((x) => typeof x === 'string' && /\b\d{1,2} [A-Z][a-z]{2} \d{4}\b/.test(x)), 'no date text');
  });
});
