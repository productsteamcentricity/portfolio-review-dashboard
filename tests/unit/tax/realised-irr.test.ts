// covers: E-141 E-42 AC-18 OD-2 OD-16 Q-49
// Realised gains derived from the IRR file (app/src/engine/tax/realised-irr.ts, NB-M7a S5): FIFO on the units ledger,
// per client and instrument, with "derived from transactions" as the source. Each case is a synthetic IRR file
// (tests/fixtures/make-irr-files.ts rows) and, for the term, a synthetic base file (make-books.ts bookBytes), read by the
// real readers. The working of each answer is in the comments; no figure is taken from the engine. Money in rupees.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readWorkbook } from '../../../app/src/ingest/workbook.ts';
import { parseBaseFile } from '../../../app/src/ingest/base-file.ts';
import { deriveRealisedGains, DERIVED_SOURCE, UNITS_TOLERANCE } from '../../../app/src/engine/tax/realised-irr.ts';
// Round 2c's window helpers through the namespace, so the file still loads on an older engine (the revert proof).
import * as realisedIrr from '../../../app/src/engine/tax/realised-irr.ts';
import type { DerivedLot, DerivedRealised, DeriveOptions } from '../../../app/src/engine/tax/realised-irr.ts';
import { consumeFifo } from '../../../app/src/engine/tax/lots.ts';
// Round 3 J1's oracle test reads subsetsFitting through the namespace.
import * as lotsMod from '../../../app/src/engine/tax/lots.ts';
import { realisedForYear } from '../../../app/src/engine/tax/reconcile.ts';
import { INST } from '../../../app/src/engine/tax/classify.ts';
import { ymdToDay } from '../../../app/src/engine/dates.ts';
import { STATUS } from '../../../app/src/model/status.ts';
import type { SourceFileId } from '../../../app/src/model/ids.ts';
import type { DayNumber, Value } from '../../../app/src/model/value.ts';
import type { TaxInputs } from '../../../app/src/model/tax.ts';
import { loadSheetJS } from '../../helpers/sheetjs.ts';
import { bookBytes } from '../../fixtures/make-books.ts';
import type { BookRow } from '../../fixtures/make-books.ts';
import type { Cell } from '../../fixtures/make-irr-files.ts';
import { SCHEME, flow, irrImport } from '../../fixtures/make-realised-reconcile.ts';

const xlsx = loadSheetJS();
const NOW = (): string => '2026-11-26T00:00:00.000Z';
const day = (y: number, m: number, d: number): DayNumber => ymdToDay(y, m, d)!;
const A = 'Sample Client A';
const B = 'Sample Client B';
/** An en or em dash (built from code points, so this file holds none, D-029). */
const DASH = new RegExp(`[${String.fromCharCode(0x2013)}${String.fromCharCode(0x2014)}]`);

function hold(client: string, name: string, cat: string, units: number, invested: number, mv: number): BookRow {
  return { client, name, cat, asset: 'Equity', folio: '', amc: 'Sample Mutual Fund', product: 'Mutual Funds', dist: 'Sample Distributor 1', units, invested, mv,
    xirr: 10, bmxirr: 9, days: 300, purchase: [2024, 1, 1] };
}

function run(rows: Cell[][], book: BookRow[] = [], opts: Omit<DeriveOptions, 'holdings'> = {}): DerivedRealised {
  const irr = irrImport(rows, xlsx);
  const holdings = book.length
    ? parseBaseFile(readWorkbook(xlsx, bookBytes(xlsx, book)), { sourceId: 'b'.repeat(64) as SourceFileId, now: NOW }).holdings : [];
  return deriveRealisedGains(irr.fund, { holdings, ...opts });
}

const v = (x: Value<number> | Value<DayNumber>): number | null => (x.kind === 'value' ? x.v : null);
const near = (a: number | null, b: number, msg = ''): void => {
  assert.ok(a !== null && Math.abs(a - b) <= 0.01, `${msg}: ${a} != ${b}`);
};
const lotsOf = (r: DerivedRealised, name: string): DerivedLot[] => r.lots.filter((l) => l.instrumentName === name);

describe('consumeFifo (lots.ts, the S4a ledger step exported for S5)', () => {
  test('takes oldest first, in place, and returns each take and the shortfall', () => {
    // Lots 100, 80; need 120: 100 from lot 0, 20 from lot 1 (60 left); nothing short.
    const lots = [{ u: 100 }, { u: 80 }];
    const r = consumeFifo(lots, 120);
    assert.deepEqual(r.takes, [{ index: 0, take: 100 }, { index: 1, take: 20 }]);
    assert.equal(r.short, 0);
    assert.deepEqual(lots.map((l) => l.u), [0, 60]);
    // Need 70 more: 60 from lot 1, 10 short.
    const r2 = consumeFifo(lots, 70);
    assert.deepEqual(r2.takes, [{ index: 1, take: 60 }]);
    assert.ok(Math.abs(r2.short - 10) < 1e-9);
  });
});

describe('FIFO derivations (hand-worked)', () => {
  test('a SIP with two buys and a partial redemption', () => {
    // SIP 10 Jan 2024 100 u at 100 (10,000); SIP 10 Jun 2024 80 u at 125 (10,000). Redemption 15 Mar 2025: 15,840 at
    // 132 = 120 u, oldest first:
    //   lot 1: 100 u, cost 100 x 100 = 10,000, sale 15,840 x 100/120 = 13,200, realised 3,200; anniversary 10 Jan 2025
    //          (12 months, equity MF), 15 Mar 2025 is after it: long;
    //   lot 2:  20 u, cost 20 x 125 = 2,500, sale 15,840 x 20/120 = 2,640, realised 140; anniversary 10 Jun 2025: short.
    // FY 2024-25: realised 3,340; long 3,200, short 140. 60 u stay (the base file's holding).
    const r = run([
      flow(A, SCHEME.BLUE, [2024, 1, 10], 'SIP', 100, -10000),
      flow(A, SCHEME.BLUE, [2024, 6, 10], 'SIP', 125, -10000),
      flow(A, SCHEME.BLUE, [2025, 3, 15], 'Redemption', 132, 15840),
    ], [hold(A, SCHEME.BLUE, 'Large Cap Fund', 60, 7500, 8400)]);
    assert.equal(r.source, DERIVED_SOURCE);
    const l = lotsOf(r, SCHEME.BLUE);
    assert.equal(l.length, 2);
    for (const x of l) {
      assert.equal(x.source, 'derived from transactions');
      assert.equal(x.gap, null);
      assert.equal(x.financialYear, 2024);
      assert.equal(x.financialYearLabel, 'FY 2024-25');
      assert.equal(x.saleKind, 'redemption');
      assert.equal(x.i21, INST.equityMf);
      // contracts-4 (C4-5): a derived lot carries no tax in this build ('tax-class-not-set' before the contract held it).
      assert.equal(x.notComputed, 'derived-not-taxed');
      // C4-7: no lot index of the statement (-1), no sale event, no tag text; of the review (its client holds the scheme).
      assert.deepEqual([x.lotIndex, x.eventId, x.tagAssetText, x.inReview], [-1, null, null, true]);
    }
    near(v(l[0]!.units), 100, 'units 1'); near(v(l[0]!.purchaseValue), 10000, 'cost 1'); near(v(l[0]!.saleValue), 13200, 'sale 1'); near(v(l[0]!.realised), 3200, 'realised 1');
    assert.equal(v(l[0]!.purchaseDate), day(2024, 1, 10));
    assert.deepEqual(l[0]!.term.kind === 'value' ? l[0]!.term.v : null, 'long');
    near(v(l[1]!.units), 20, 'units 2'); near(v(l[1]!.purchaseValue), 2500, 'cost 2'); near(v(l[1]!.saleValue), 2640, 'sale 2'); near(v(l[1]!.realised), 140, 'realised 2');
    assert.deepEqual(l[1]!.term.kind === 'value' ? l[1]!.term.v : null, 'short');
    assert.equal(r.schemeYears.length, 1);
    const sy = r.schemeYears[0]!;
    near(v(sy.realised), 3340, 'scheme-year'); near(sy.lt, 3200, 'lt'); near(sy.st, 140, 'st'); near(sy.unknownTerm, 0, 'unknown');
    assert.equal(sy.gapLots, 0);
    assert.equal(sy.realised.kind === 'value' ? sy.realised.coverage : 'x', undefined);
  });

  test('a switch out is a sale; the term is not known without a joined holding', () => {
    // Purchase 1 Apr 2023 200 u at 50 (10,000); Switch Out 1 Aug 2025 4,000 at 80 = 50 u: cost 50 x 50 = 2,500,
    // realised 1,500, FY 2025-26. No base file: the term is NOT AVAILABLE, the realised gain is in `unknownTerm`.
    const r = run([
      flow(A, SCHEME.FLEXI, [2023, 4, 1], 'Purchase', 50, -10000),
      flow(A, SCHEME.FLEXI, [2025, 8, 1], 'Switch Out', 80, 4000),
    ]);
    const [x] = lotsOf(r, SCHEME.FLEXI);
    assert.equal(x!.saleKind, 'switch-out');
    near(v(x!.realised), 1500, 'realised');
    assert.equal(x!.term.kind, 'missing');
    assert.equal(x!.i21, null);
    const sy = r.schemeYears[0]!;
    assert.equal(sy.fy, 2025);
    near(sy.unknownTerm, 1500, 'unknown term'); near(sy.lt + sy.st, 0, 'no term');
    assert.equal(r.counts.instrumentsTermUnknown, 1);
    assert.ok(r.issues.some((i) => i.ruleId === 'tax.derived-term-unknown' && i.severity === 'Information' && i.count === 1));
  });

  test('a redemption without a price is stated as not computed, and so is every later sale of the scheme', () => {
    // Purchase 1 May 2024 100 u at 100. Redemption 1 Sep 2025 of 5,000 with no price: the units sold are not known, so
    // the lot is a gap 'sale-without-price' (sale value 5,000 kept, units, cost and realised missing). A later
    // redemption (1 Dec 2025, 2,400 at 120 = 20 u) cannot tell which units remain: 'after-earlier-gap'. FY 2025-26:
    // 2 lots, both gaps, realised NOT AVAILABLE (never 0, never a guess).
    const r = run([
      flow(A, SCHEME.MID, [2024, 5, 1], 'Purchase', 100, -10000),
      flow(A, SCHEME.MID, [2025, 9, 1], 'Redemption', null, 5000),
      flow(A, SCHEME.MID, [2025, 12, 1], 'Redemption', 120, 2400),
    ]);
    const l = lotsOf(r, SCHEME.MID);
    assert.deepEqual(l.map((x) => x.gap), ['sale-without-price', 'after-earlier-gap']);
    assert.equal(l[0]!.units.kind, 'missing');
    near(v(l[0]!.saleValue), 5000, 'sale value kept');
    assert.equal(l[0]!.realised.kind, 'missing');
    assert.equal(l[0]!.purchaseValue.kind, 'missing');
    near(v(l[1]!.units), 20, 'units known from the price');
    assert.equal(l[1]!.realised.kind, 'missing');
    const sy = r.schemeYears[0]!;
    assert.equal(sy.gapLots, 2);
    assert.deepEqual(sy.gaps, { 'sale-without-price': 1, 'after-earlier-gap': 1 });
    assert.equal(sy.realised.kind, 'missing');
    assert.equal(sy.realised.kind === 'missing' ? sy.realised.status : '', STATUS.NOT_AVAILABLE);
    assert.equal(r.counts.salesWithoutPrice, 1);
    const w = r.issues.find((i) => i.ruleId === 'tax.derived-gaps');
    assert.ok(w && w.severity === 'Warning' && w.count === 2);
    assert.doesNotMatch(w.message, /\d{4,}|Rs/);
  });

  test('an oversell: the units held are computed, the excess is a gap with its sale value', () => {
    // Purchase 1 Jun 2024 100 u at 20 (2,000). Redemption 1 Jul 2025 3,750 at 25 = 150 u: 100 u from the purchase
    // (cost 2,000, sale 3,750 x 100/150 = 2,500, realised 500), 50 u beyond what the file holds: a gap lot
    // 'units-beyond-held' with 50 u and sale 1,250, cost and realised missing. FY 2025-26: realised 500, PARTIAL
    // COVERAGE (1 of 2 lots not computed: coverage 0.5).
    const r = run([
      flow(A, SCHEME.FOCUSED, [2024, 6, 1], 'Purchase', 20, -2000),
      flow(A, SCHEME.FOCUSED, [2025, 7, 1], 'Redemption', 25, 3750),
    ]);
    const l = lotsOf(r, SCHEME.FOCUSED);
    assert.equal(l.length, 2);
    near(v(l[0]!.realised), 500, 'computed part');
    assert.equal(l[1]!.gap, 'units-beyond-held');
    near(v(l[1]!.units), 50, 'excess units'); near(v(l[1]!.saleValue), 1250, 'excess sale value');
    assert.equal(l[1]!.realised.kind, 'missing');
    const sy = r.schemeYears[0]!;
    assert.equal(sy.realised.kind, 'value');
    near(v(sy.realised), 500, 'partial realised');
    assert.ok(sy.realised.kind === 'value' && sy.realised.coverage === 0.5);
    assert.match(sy.realised.kind === 'value' ? sy.realised.prov.method : '', /PARTIAL/);
  });

  test('an oversell within the units tolerance is rounding, not a gap', () => {
    // Purchase 100 u at 10 (1,000). Redemption of 1,200.0036 at 12 = 100.0003 u: 0.0003 u beyond the 100 held, within
    // UNITS_TOLERANCE (0.0005): one computed lot, the whole sale value on it, realised 200.0036.
    assert.equal(UNITS_TOLERANCE, 0.0005);
    const r = run([
      flow(A, SCHEME.FOCUSED, [2024, 6, 1], 'Purchase', 10, -1000),
      flow(A, SCHEME.FOCUSED, [2025, 7, 1], 'Redemption', 12, 1200.0036),
    ]);
    const l = lotsOf(r, SCHEME.FOCUSED);
    assert.equal(l.length, 1);
    assert.equal(l[0]!.gap, null);
    near(v(l[0]!.saleValue), 1200.0036, 'whole sale value');
    near(v(l[0]!.realised), 200.0036, 'realised');
  });

  test('a sale reaching a purchase without a price is a gap; earlier priced lots are still computed', () => {
    // Purchase 1 Jan 2024 10 u at 100 (1,000); Switch In 1 Jan 2025 of 5,000 with no price (units not known).
    // Redemption 1 Feb 2026 1,800 at 120 = 15 u: 10 u from the priced lot (cost 1,000, sale 1,200, realised 200),
    // then 5 u reach the priceless switch in: a gap 'purchase-without-price' (5 u, sale 600), purchase date known.
    const r = run([
      flow(A, SCHEME.NEW, [2024, 1, 1], 'Purchase', 100, -1000),
      flow(A, SCHEME.NEW, [2025, 1, 1], 'Switch In', null, -5000),
      flow(A, SCHEME.NEW, [2026, 2, 1], 'Redemption', 120, 1800),
    ]);
    const l = lotsOf(r, SCHEME.NEW);
    assert.deepEqual(l.map((x) => x.gap), [null, 'purchase-without-price']);
    near(v(l[0]!.realised), 200, 'priced part');
    near(v(l[1]!.units), 5, 'gap units'); near(v(l[1]!.saleValue), 600, 'gap sale');
    assert.equal(v(l[1]!.purchaseDate), day(2025, 1, 1));
    assert.equal(l[1]!.buyKind, 'switch-in');
    assert.equal(r.counts.purchasesWithoutPrice, 1);
  });

  test('OD-16: untyped, unrecognised and closing rows move no lot and are counted; trades after the as-on date are left out', () => {
    // Purchase 1 Jan 2024 10 u at 100; an untyped row; an unrecognised "Dividend Payout" row; a closing value row; a
    // redemption 1 Feb 2025 of 5 u at 110 (550: cost 500, realised 50); a redemption after the as-on date (1 Oct 2026),
    // left out. One computed lot only.
    const r = run([
      flow(B, SCHEME.BLUE, [2024, 1, 1], 'Purchase', 100, -1000),
      flow(B, SCHEME.BLUE, [2024, 3, 1], null, 100, 100),
      flow(B, SCHEME.BLUE, [2024, 4, 1], 'Dividend Payout', null, 20),
      flow(B, SCHEME.BLUE, [2024, 9, 30], null, null, 1100, { rowType: 'Closing' }),
      flow(B, SCHEME.BLUE, [2025, 2, 1], 'Redemption', 110, 550),
      flow(B, SCHEME.BLUE, [2026, 10, 1], 'Redemption', 120, 600),
    ], [], { asOn: day(2026, 9, 30) });
    assert.equal(r.lots.length, 1);
    near(v(r.lots[0]!.realised), 50, 'realised');
    assert.equal(r.counts.untyped, 1);
    assert.deepEqual(r.counts.unrecognised, [{ label: 'Dividend Payout', rows: 1 }]);
    assert.equal(r.counts.valuation, 1);
    assert.equal(r.counts.later, 1);
    const i = r.issues.find((x) => x.ruleId === 'tax.derived-unused-rows');
    assert.ok(i && i.count === 2 && /Dividend Payout/.test(i.message));
  });

  test('clients are kept apart: one scheme name under two clients is two ledgers', () => {
    // A buys 10 u at 100; B buys 10 u at 50. B sells 10 u at 60 (600): B's own lot, realised 100 (never A's cost).
    const r = run([
      flow(A, SCHEME.BLUE, [2024, 1, 1], 'Purchase', 100, -1000),
      flow(B, SCHEME.BLUE, [2024, 2, 1], 'Purchase', 50, -500),
      flow(B, SCHEME.BLUE, [2025, 2, 1], 'Redemption', 60, 600),
    ]);
    assert.equal(r.lots.length, 1);
    assert.equal(r.lots[0]!.clientLabel, B);
    near(v(r.lots[0]!.realised), 100, 'B realised');
    assert.equal(r.instruments.length, 2);
  });

  test('messages carry no amount, folio or client name; no en or em dash', () => {
    const r = run([
      flow(A, SCHEME.MID, [2024, 5, 1], 'Purchase', 100, -10000, { folio: '91699999' }),
      flow(A, SCHEME.MID, [2025, 9, 1], 'Redemption', null, 5000, { folio: '91699999' }),
      flow(A, SCHEME.MID, [2025, 10, 1], 'Bogus Type', null, 5),
    ]);
    assert.ok(r.issues.length >= 2);
    for (const i of r.issues) {
      assert.doesNotMatch(i.message, /91699999|5,?000|Sample Client/);
      assert.ok(!DASH.test(i.message));
      assert.equal(i.decision, 'E-141');
    }
  });
});

describe('R2 B-1: an oversell breaks the ledger (financial review round 2, R2-F1)', () => {
  test('a later purchase and sale after an oversell are a gap, never computed on a guess', () => {
    // Purchase 1 Jun 2024 100 u at 20 (2,000). Redemption 1 Jul 2025 3,750 at 25 = 150 u: 100 u from the purchase
    // (cost 2,000, sale 3,750 x 100/150 = 2,500, realised 500) and 50 u beyond the purchases in the file (a gap
    // 'units-beyond-held'). The oversell shows purchases missing from the file; under FIFO their remaining units would
    // be sold before the purchase of 1 Aug 2025 (100 u at 30), and how many remain is not known. So the redemption of
    // 1 Dec 2025 (2,000 at 40 = 50 u) is 'after-earlier-gap': cost and realised NOT AVAILABLE (the old code took them
    // from the 1 Aug 2025 lot: 50 x (40 - 30) = 500). FY 2025-26 (both sales): 3 lots, 2 gaps: realised 500 from the
    // one computed lot, PARTIAL COVERAGE 1/3 (not 1,000 at 2/3).
    const r = run([
      flow(A, SCHEME.FOCUSED, [2024, 6, 1], 'Purchase', 20, -2000),
      flow(A, SCHEME.FOCUSED, [2025, 7, 1], 'Redemption', 25, 3750),
      flow(A, SCHEME.FOCUSED, [2025, 8, 1], 'Purchase', 30, -3000),
      flow(A, SCHEME.FOCUSED, [2025, 12, 1], 'Redemption', 40, 2000),
    ]);
    const l = lotsOf(r, SCHEME.FOCUSED);
    assert.deepEqual(l.map((x) => x.gap), [null, 'units-beyond-held', 'after-earlier-gap']);
    near(v(l[0]!.realised), 500, 'computed lot');
    near(v(l[2]!.units), 50, 'units known from the price');
    near(v(l[2]!.saleValue), 2000, 'sale value kept');
    assert.equal(l[2]!.realised.kind, 'missing');
    assert.equal(l[2]!.purchaseValue.kind, 'missing');
    assert.equal(l[2]!.purchaseDate.kind, 'missing');
    assert.equal(r.schemeYears.length, 1);
    const sy = r.schemeYears[0]!;
    assert.equal(sy.fy, 2025);
    assert.equal(sy.lots, 3);
    assert.equal(sy.gapLots, 2);
    assert.deepEqual(sy.gaps, { 'units-beyond-held': 1, 'after-earlier-gap': 1 });
    near(v(sy.realised), 500, 'FY 2025-26');
    assert.ok(sy.realised.kind === 'value' && Math.abs(sy.realised.coverage! - 1 / 3) < 1e-9, 'coverage 1/3');
  });

  test('when the later sale falls in a later financial year, that year is not shown complete', () => {
    // The same file with the last redemption on 1 May 2026 (Tax year 2026-27): that year's only lot is a gap, so its
    // realised figure is NOT AVAILABLE, never 500 shown as complete.
    const r = run([
      flow(A, SCHEME.FOCUSED, [2024, 6, 1], 'Purchase', 20, -2000),
      flow(A, SCHEME.FOCUSED, [2025, 7, 1], 'Redemption', 25, 3750),
      flow(A, SCHEME.FOCUSED, [2025, 8, 1], 'Purchase', 30, -3000),
      flow(A, SCHEME.FOCUSED, [2026, 5, 1], 'Redemption', 40, 2000),
    ]);
    const later = r.schemeYears.find((s) => s.fy === 2026)!;
    assert.equal(later.gapLots, 1);
    assert.equal(later.realised.kind, 'missing');
  });
});

describe('R2 B-2: a derived lot takes the law at its sale date (table v1), not today\'s I-21 periods', () => {
  const holdAt = (name: string, cat: string, o: Partial<BookRow> = {}): BookRow => ({ ...hold(A, name, cat, 500, 5000, 6000), ...o });
  const BOND = 'Sample Corporate Bond Fund - Regular Plan - Growth';
  const GOLD = 'Sample Gold Exchange Traded Fund';
  const SHARE = 'Sample Industries Limited';
  const termOf = (x: DerivedLot): string | null => (x.term.kind === 'value' ? x.term.v : null);

  test('R2-F2: a debt fund bought 1 Jan 2021 and sold 1 Jun 2023 is short term (36 months then)', () => {
    // Purchase 1 Jan 2021 10,000 at 10 = 1,000 u; Redemption 1 Jun 2023 6,000 at 12 = 500 u: cost 5,000, realised
    // 1,000, FY 2023-24. Class: Debt MF (I-21), table v1 fund type debt-funds: Specified, bought before 1 Apr 2023, so
    // the NE rows for the sale date: a sale from 2014-07-11 to 2024-07-22 is long only strictly after 36 months
    // (anniversary 1 Jan 2024). Held 29 months: SHORT, row NE-ST-2. (Today's I-21 row, 24 months, said long.)
    const r = run([
      flow(A, BOND, [2021, 1, 1], 'Purchase', 10, -10000),
      flow(A, BOND, [2023, 6, 1], 'Redemption', 12, 6000),
    ], [holdAt(BOND, 'Corporate Bond Fund', { asset: 'Debt' })]);
    const [x] = lotsOf(r, BOND);
    near(v(x!.realised), 1000, 'realised');
    assert.equal(x!.financialYearLabel, 'FY 2023-24');
    assert.equal(x!.i21, INST.debtMf);
    assert.equal(termOf(x!), 'short');
    assert.equal(x!.termRule, 'NE-ST-2');
    const sy = r.schemeYears[0]!;
    near(sy.st, 1000, 'short'); near(sy.lt, 0, 'long'); near(sy.unknownTerm, 0, 'unknown');
  });

  test('R2-F3: a gold ETF bought 1 Jan 2022 and sold 1 Sep 2023 is short term (36 months then)', () => {
    // Purchase 1 Jan 2022 10,000 at 500 = 20 u; Redemption 1 Sep 2023 6,000 at 600 = 10 u: cost 5,000, realised 1,000.
    // Class: Commodity ETF (I-21), table v1 fund type gold-silver-etf: bought before 1 Apr 2023, so other non-equity
    // (the Specified window needs units bought from 1 Apr 2023); sale before 2024-07-23: 36 months (anniversary 1 Jan
    // 2025). Held 20 months: SHORT, NE-ST-2. (Today's I-21 row, 12 months for a listed ETF, said long.)
    const r = run([
      flow(A, GOLD, [2022, 1, 1], 'Purchase', 500, -10000),
      flow(A, GOLD, [2023, 9, 1], 'Redemption', 600, 6000),
    ], [holdAt(GOLD, 'Gold ETF', { asset: 'Commodity', product: 'ETF' })]);
    const [x] = lotsOf(r, GOLD);
    near(v(x!.realised), 1000, 'realised');
    assert.equal(x!.i21, INST.commodityEtf);
    assert.equal(termOf(x!), 'short');
    assert.equal(x!.termRule, 'NE-ST-2');
  });

  test('a gold ETF bought from 1 Apr 2023 and sold before 1 Apr 2025 was Specified: deemed short term', () => {
    // Purchase 1 Jun 2023 10,000 at 500 = 20 u; Redemption 1 Mar 2025 6,000 at 600 = 10 u (realised 1,000, held 21
    // months). Table v1 gold-silver-etf: units bought from 2023-04-01 and sold from 2023-04-01 to 2025-03-31 are
    // Specified (the 35% test), deemed short term whatever the holding (NE-50AA-1). Today's I-21 row (12 months) would
    // say long; table v1's other non-equity row for a listed unit after 2024-07-23 would too.
    const r = run([
      flow(A, GOLD, [2023, 6, 1], 'Purchase', 500, -10000),
      flow(A, GOLD, [2025, 3, 1], 'Redemption', 600, 6000),
    ], [holdAt(GOLD, 'Gold ETF', { asset: 'Commodity', product: 'ETF' })]);
    const [x] = lotsOf(r, GOLD);
    assert.equal(termOf(x!), 'short');
    assert.equal(x!.termRule, 'NE-50AA-1');
  });

  test('an equity fund keeps the 12-month rule: short on the anniversary, long the day after', () => {
    // Purchase 1 Feb 2023 10,000 at 100 = 100 u. Redemption 1 Feb 2024 6,000 at 120 = 50 u (cost 5,000, realised
    // 1,000): on the 12-month anniversary, so short (EQ-ST-2). Redemption 2 Feb 2024 6,000 at 120 = 50 u (realised
    // 1,000): strictly after it, long (EQ-LT-3, bought from 2018-02-01). Equity-oriented rows are 12 months in every
    // window, as I-21 says.
    const r = run([
      flow(A, SCHEME.BLUE, [2023, 2, 1], 'Purchase', 100, -10000),
      flow(A, SCHEME.BLUE, [2024, 2, 1], 'Redemption', 120, 6000),
      flow(A, SCHEME.BLUE, [2024, 2, 2], 'Redemption', 120, 6000),
    ], [hold(A, SCHEME.BLUE, 'Large Cap Fund', 10, 1000, 1200)]);
    const l = lotsOf(r, SCHEME.BLUE);
    assert.deepEqual(l.map(termOf), ['short', 'long']);
    assert.deepEqual(l.map((x) => x.termRule), ['EQ-ST-2', 'EQ-LT-3']);
    const sy = r.schemeYears[0]!;
    near(sy.st, 1000, 'short'); near(sy.lt, 1000, 'long');
  });

  test('a class table v1 does not cover (a share held directly) has its term NOT KNOWN, counted in unknownTerm', () => {
    // Buy 1 Nov 2023 40,000 at 1,000 = 40 shares; Sell 1 Dec 2024 12,000 at 1,200 = 10 shares: cost 10,000, realised
    // 2,000. I-21 class Listed Equity Shares: not a mutual-fund unit, outside table v1, so the term is NOT AVAILABLE
    // (never a guess), the 2,000 in unknownTerm, and the scheme is counted with an Information result.
    const r = run([
      flow(A, SHARE, [2023, 11, 1], 'Buy', 1000, -40000),
      flow(A, SHARE, [2024, 12, 1], 'Sell', 1200, 12000),
    ], [holdAt(SHARE, 'Direct Equity', { product: 'Equity', amc: '' })]);
    const [x] = lotsOf(r, SHARE);
    assert.equal(x!.i21, INST.listedShares);
    near(v(x!.realised), 2000, 'realised');
    assert.equal(x!.term.kind, 'missing');
    assert.match(x!.term.kind === 'missing' ? x!.term.reason : '', /table v1 covers mutual-fund units only/);
    assert.equal(x!.termRule, null);
    const sy = r.schemeYears[0]!;
    near(sy.unknownTerm, 2000, 'unknown term'); near(sy.lt + sy.st, 0, 'no term');
    assert.equal(r.counts.instrumentsOutsideTable, 1);
    assert.equal(r.counts.instrumentsTermUnknown, 0);
    const i = r.issues.find((y) => y.ruleId === 'tax.derived-term-outside-table');
    assert.ok(i && i.severity === 'Information' && i.count === 1);
    assert.ok(!DASH.test(i.message));
  });
});

describe('Gate B of aa67a45 (ARC-03): transfer, bonus and zero-amount rows are named gaps, never figures (Q-49)', () => {
  const termOf = (x: DerivedLot): string | null => (x.term.kind === 'value' ? x.term.v : null);
  const gapsOf = (r: DerivedRealised, name: string): Array<string | null> => lotsOf(r, name).map((x) => x.gap);

  test('B1, ARC-03 case: a transfer out is not a sale (bought 2019, transferred out 2025: no realised 3,000)', () => {
    // Purchase 1 Apr 2019 5,000 at 50 = 100 u; Transfer Out 1 May 2025 8,000 at 80 = 100 u. The old code sold the 100 u:
    // sale 8,000 less cost 5,000 = a derived realised gain of 3,000, long term. A change of folio or account, or a gift
    // (s.47(iii)), is not a sale, and what carries over is not known: one lot, gap 'transfer-row', cost, sale value and
    // realised missing; FY 2025-26 realised NOT AVAILABLE; the review's derived figure for the year is not 3,000.
    const r = run([
      flow(A, SCHEME.BLUE, [2019, 4, 1], 'Purchase', 50, -5000),
      flow(A, SCHEME.BLUE, [2025, 5, 1], 'Transfer Out', 80, 8000),
    ], [hold(A, SCHEME.BLUE, 'Large Cap Fund', 1, 50, 60)]);
    const l = lotsOf(r, SCHEME.BLUE);
    assert.equal(l.length, 1);
    assert.equal(l[0]!.gap, 'transfer-row');
    assert.equal(l[0]!.saleKind, 'transfer-out');
    assert.equal(l[0]!.realised.kind, 'missing');
    assert.equal(l[0]!.purchaseValue.kind, 'missing');
    assert.equal(l[0]!.saleValue.kind, 'missing');
    assert.equal(l[0]!.term.kind, 'missing');
    near(v(l[0]!.units), 100, 'units known from the price');
    const sy = r.schemeYears[0]!;
    assert.equal(sy.fyLabel, 'FY 2025-26');
    assert.deepEqual(sy.gaps, { 'transfer-row': 1 });
    assert.equal(sy.realised.kind, 'missing');
    const fy = realisedForYear(2025, r, null);
    assert.equal(fy.total.kind, 'missing');
    assert.equal(fy.lt.kind, 'missing');
    const w = r.issues.find((i) => i.ruleId === 'tax.derived-gaps')!;
    assert.match(w.message, /a transfer out of a folio or account, or a gift, is not a sale/);
    assert.ok(!DASH.test(w.message));
  });

  test('B1: a transfer out breaks the ledger: a later sale is a gap', () => {
    // Purchase 1 Apr 2023 200 u at 50; Transfer Out 1 Jun 2024 of 100 u at 60 (6,000); Redemption 1 Jun 2025 3,500 at
    // 70 = 50 u. Which units the transfer moved is not known, so the redemption is 'after-earlier-gap'.
    const r = run([
      flow(A, SCHEME.FLEXI, [2023, 4, 1], 'Purchase', 50, -10000),
      flow(A, SCHEME.FLEXI, [2024, 6, 1], 'Transfer Out', 60, 6000),
      flow(A, SCHEME.FLEXI, [2025, 6, 1], 'Redemption', 70, 3500),
    ]);
    assert.deepEqual(gapsOf(r, SCHEME.FLEXI), ['transfer-row', 'after-earlier-gap']);
    assert.ok(lotsOf(r, SCHEME.FLEXI).every((x) => x.realised.kind === 'missing'));
  });

  test('B1, N-1: every sale after a transfer in is a gap, whole, even one the earlier purchase could meet', () => {
    // Purchase 1 Apr 2023 50 u at 100 (5,000); Transfer In 1 Jun 2024 12,000 at 120 = 100 u (dated and valued by the
    // transfer: the transferred units' original acquisition date is not known, so neither is the FIFO order).
    // Redemption 1 Aug 2025 13,500 at 150 = 90 u, and 1 Sep 2025 1,500 at 150 = 10 u: both 'transfer-row', units and
    // sale value kept, cost and realised missing (fa88c2b computed 50 u of the purchase: realised 2,500, long). FY
    // 2025-26 realised NOT AVAILABLE.
    const r = run([
      flow(A, SCHEME.MID, [2023, 4, 1], 'Purchase', 100, -5000),
      flow(A, SCHEME.MID, [2024, 6, 1], 'Transfer In', 120, -12000),
      flow(A, SCHEME.MID, [2025, 8, 1], 'Redemption', 150, 13500),
      flow(A, SCHEME.MID, [2025, 9, 1], 'Redemption', 150, 1500),
    ], [hold(A, SCHEME.MID, 'Mid Cap Fund', 50, 5000, 7500)]);
    const l = lotsOf(r, SCHEME.MID);
    assert.deepEqual(l.map((x) => x.gap), ['transfer-row', 'transfer-row']);
    near(v(l[0]!.units), 90, 'units'); near(v(l[0]!.saleValue), 13500, 'sale value');
    assert.ok(l.every((x) => x.realised.kind === 'missing' && x.purchaseDate.kind === 'missing' && x.purchaseValue.kind === 'missing'));
    assert.equal(r.schemeYears[0]!.realised.kind, 'missing');
  });

  test('N-1, the review case R-XFER-IN-BEFORE-SALE: a sale after a transfer in is not LT 1,500', () => {
    // Purchase 1 Apr 2023 50 u at 100 (5,000); Transfer In 1 Jun 2024 100 u at 120 (12,000); Redemption 1 Sep 2024
    // 6,500 at 130 = 50 u. fa88c2b met it from the purchase: 50 x (130 - 100) = 1,500, long. If the transferred units
    // were bought earlier, FIFO sells them first: the figure is not known. Now 'transfer-row'.
    const r = run([
      flow(A, SCHEME.MID, [2023, 4, 1], 'Purchase', 100, -5000),
      flow(A, SCHEME.MID, [2024, 6, 1], 'Transfer In', 120, -12000),
      flow(A, SCHEME.MID, [2024, 9, 1], 'Redemption', 130, 6500),
    ], [hold(A, SCHEME.MID, 'Mid Cap Fund', 100, 12000, 13000)]);
    assert.deepEqual(gapsOf(r, SCHEME.MID), ['transfer-row']);
    assert.equal(r.schemeYears[0]!.realised.kind, 'missing');
  });

  test('B1, N-1: stock in and demerger in are lots not known too; sales before them stay computed, sales after are gaps', () => {
    // Focused (B): Purchase 1 Jan 2024 100 u at 100; Redemption 15 Jan 2024 2,200 at 110 = 20 u (before the stock in:
    // cost 2,000, realised 200, computed); Stock In 1 Feb 2024 50 u at 110; Redemption 1 Jun 2025 7,200 at 120 = 60 u:
    // 'transfer-row' (fa88c2b computed it from the purchase, realised 1,200). Value (B): Purchase 1 Jan 2024 100 u at
    // 100; Demerger In 1 Mar 2024 20 u at 10; Redemption 1 Jun 2025 1,200 at 120 = 10 u: 'transfer-row'.
    const r = run([
      flow(B, SCHEME.FOCUSED, [2024, 1, 1], 'Purchase', 100, -10000),
      flow(B, SCHEME.FOCUSED, [2024, 1, 15], 'Redemption', 110, 2200),
      flow(B, SCHEME.FOCUSED, [2024, 2, 1], 'Stock In', 110, -5500),
      flow(B, SCHEME.FOCUSED, [2025, 6, 1], 'Redemption', 120, 7200),
      flow(B, SCHEME.VALUE, [2024, 1, 1], 'Purchase', 100, -10000),
      flow(B, SCHEME.VALUE, [2024, 3, 1], 'Demerger In', 10, -200),
      flow(B, SCHEME.VALUE, [2025, 6, 1], 'Redemption', 120, 1200),
    ]);
    const l = lotsOf(r, SCHEME.FOCUSED);
    assert.deepEqual(l.map((x) => x.gap), [null, 'transfer-row']);
    near(v(l[0]!.realised), 200, 'sale before the stock in');
    near(v(l[1]!.units), 60, 'gap units');
    assert.deepEqual(gapsOf(r, SCHEME.VALUE), ['transfer-row']);
  });

  test('B2, ARC-03 case: a bonus row with an amount is never costed at it (old total 0; the bonus part is a gap)', () => {
    // Purchase 1 Apr 2024 5,000 at 50 = 100 u; Bonus 1 Jun 2025 100 u written at 40 (-4,000); Redemption 1 Sep 2025
    // 9,000 at 45 = 200 u. The old code costed the bonus at 4,000: LT -500 (100 u: 4,500 less 5,000) and ST +500 (100 u:
    // 4,500 less 4,000), total 0. By law bonus units have nil cost (the design's rule table): LT -500, ST +4,500, total
    // 4,000; how the export writes the row is not confirmed, so the bonus part is a gap 'bonus-row' (100 u, sale
    // 4,500), never +500. FY 2025-26: realised -500 from the computed lot, PARTIAL (coverage 0.5).
    const r = run([
      flow(A, SCHEME.BLUE, [2024, 4, 1], 'Purchase', 50, -5000),
      flow(A, SCHEME.BLUE, [2025, 6, 1], 'Bonus', 40, -4000),
      flow(A, SCHEME.BLUE, [2025, 9, 1], 'Redemption', 45, 9000),
    ], [hold(A, SCHEME.BLUE, 'Large Cap Fund', 1, 50, 60)]);
    const l = lotsOf(r, SCHEME.BLUE);
    assert.deepEqual(l.map((x) => x.gap), [null, 'bonus-row']);
    near(v(l[0]!.realised), -500, 'purchase lot'); assert.equal(termOf(l[0]!), 'long');
    near(v(l[1]!.units), 100, 'bonus units'); near(v(l[1]!.saleValue), 4500, 'bonus sale value');
    assert.equal(l[1]!.buyKind, 'bonus');
    assert.equal(l[1]!.purchaseValue.kind, 'missing');
    assert.equal(l[1]!.realised.kind, 'missing');
    const sy = r.schemeYears[0]!;
    near(v(sy.realised), -500, 'realised'); near(sy.st, 0, 'no short-term figure from the bonus'); near(sy.lt, -500, 'long');
    assert.ok(sy.realised.kind === 'value' && sy.realised.coverage === 0.5);
    assert.deepEqual(sy.gaps, { 'bonus-row': 1 });
    assert.match(r.issues.find((i) => i.ruleId === 'tax.derived-gaps')!.message, /bonus units have nil cost by law/);
  });

  test('B2: a bonus row with an amount of 0 is the same gap (not units beyond those held)', () => {
    // The same file with the bonus written at 40 for 0: the bonus lot's units are not known. The sale of 200 u takes
    // 100 u of the purchase (realised -500) and reaches the bonus lot: 'bonus-row' (100 u, sale 4,500).
    const r = run([
      flow(A, SCHEME.BLUE, [2024, 4, 1], 'Purchase', 50, -5000),
      flow(A, SCHEME.BLUE, [2025, 6, 1], 'Bonus', 40, 0),
      flow(A, SCHEME.BLUE, [2025, 9, 1], 'Redemption', 45, 9000),
    ], [hold(A, SCHEME.BLUE, 'Large Cap Fund', 1, 50, 60)]);
    const l = lotsOf(r, SCHEME.BLUE);
    assert.deepEqual(l.map((x) => x.gap), [null, 'bonus-row']);
    near(v(l[0]!.realised), -500, 'purchase lot');
    near(v(l[1]!.units), 100, 'units beyond the purchase');
  });

  test('item 7: a sale row with an amount of 0 is a gap sale-without-amount and breaks the ledger', () => {
    // Purchase 1 Jan 2024 100 u at 100; Redemption 1 Jan 2025 written at 110 for 0 (units sold not known); Redemption
    // 1 Jun 2025 6,000 at 120 = 50 u. The old code moved no units and computed the second sale from the purchase
    // (realised 1,000) with no flag. Now: 'sale-without-amount', then 'after-earlier-gap'; FY 2024-25 and 2025-26 NOT
    // AVAILABLE.
    const r = run([
      flow(A, SCHEME.VALUE, [2024, 1, 1], 'Purchase', 100, -10000),
      flow(A, SCHEME.VALUE, [2025, 1, 1], 'Redemption', 110, 0),
      flow(A, SCHEME.VALUE, [2025, 6, 1], 'Redemption', 120, 6000),
    ]);
    const l = lotsOf(r, SCHEME.VALUE);
    assert.deepEqual(l.map((x) => x.gap), ['sale-without-amount', 'after-earlier-gap']);
    assert.equal(l[0]!.units.kind, 'missing');
    assert.equal(l[0]!.saleValue.kind, 'missing');
    assert.ok(l.every((x) => x.realised.kind === 'missing'));
    assert.ok(r.schemeYears.every((s) => s.realised.kind === 'missing'));
    assert.match(r.issues.find((i) => i.ruleId === 'tax.derived-gaps')!.message, /a sale row with an amount of 0/);
  });

  test('B4: the units tolerance is pinned: an oversell of 0.0004 u is absorbed, 0.0006 u is a gap', () => {
    // Purchase 1 Apr 2024 5,000 at 50 = 100 u. Redemption 1 Jun 2025 at 60 of 6,000.024 = 100.0004 u: 0.0004 u beyond,
    // within UNITS_TOLERANCE (0.0005): one computed lot with the whole sale value, realised 1,000.024. Of 6,000.036 =
    // 100.0006 u: 0.0006 u beyond, a gap 'units-beyond-held' (0.0006 u, sale 0.036); the 100 u lot takes 6,000 (sale
    // shared over the units sold), realised 1,000.
    assert.equal(UNITS_TOLERANCE, 0.0005);
    const inside = run([
      flow(A, SCHEME.BLUE, [2024, 4, 1], 'Purchase', 50, -5000),
      flow(A, SCHEME.BLUE, [2025, 6, 1], 'Redemption', 60, 6000.024),
    ]);
    const li = lotsOf(inside, SCHEME.BLUE);
    assert.deepEqual(li.map((x) => x.gap), [null]);
    near(v(li[0]!.saleValue), 6000.024, 'whole sale'); near(v(li[0]!.realised), 1000.024, 'realised');
    const outside = run([
      flow(A, SCHEME.BLUE, [2024, 4, 1], 'Purchase', 50, -5000),
      flow(A, SCHEME.BLUE, [2025, 6, 1], 'Redemption', 60, 6000.036),
    ]);
    const lo = lotsOf(outside, SCHEME.BLUE);
    assert.deepEqual(lo.map((x) => x.gap), [null, 'units-beyond-held']);
    assert.ok(Math.abs(v(lo[1]!.units)! - 0.0006) < 1e-9, 'gap units');
    near(v(lo[0]!.realised), 1000, 'computed part');
    assert.ok(outside.schemeYears[0]!.realised.kind === 'value' && outside.schemeYears[0]!.realised.coverage === 0.5);
  });
});

describe('delta review N-3: TR-21 bonus-stripping candidates on derived lots (design section 10.4)', () => {
  const termOf = (x: DerivedLot): string | null => (x.term.kind === 'value' ? x.term.v : null);
  test('R-TR21: a short-held loss of a scheme with a bonus row is computed and flagged stripping-candidate (Warning)', () => {
    // Purchase 1 Apr 2025 100 u at 100 (10,000); Bonus 1 Jun 2025 100 u written at 50; Redemption 1 Sep 2025 9,500 at
    // 95 = 100 u, all from the purchase (cost 10,000): realised -500, held 5 months, short; the bonus units are still
    // held. Without record-date data the loss is computed normally and flagged, as the statement side does
    // (realised.ts finish). A gain, and a loss held more than 12 months, are not flagged.
    const r = run([
      flow(A, SCHEME.BLUE, [2025, 4, 1], 'Purchase', 100, -10000),
      flow(A, SCHEME.BLUE, [2025, 6, 1], 'Bonus', 50, -5000),
      flow(A, SCHEME.BLUE, [2025, 9, 1], 'Redemption', 95, 9500),
      flow(A, SCHEME.FLEXI, [2024, 1, 1], 'Purchase', 100, -10000),
      flow(A, SCHEME.FLEXI, [2024, 3, 1], 'Bonus', 50, 0),
      flow(A, SCHEME.FLEXI, [2025, 6, 1], 'Redemption', 90, 4500),
      flow(A, SCHEME.FLEXI, [2025, 7, 1], 'Redemption', 120, 1200),
    ], [hold(A, SCHEME.BLUE, 'Large Cap Fund', 100, 1, 1)]);
    const [x] = lotsOf(r, SCHEME.BLUE);
    assert.equal(x!.gap, null);
    near(v(x!.realised), -500, 'computed normally');
    assert.equal(termOf(x!), 'short');
    assert.deepEqual(x!.flags, ['stripping-candidate']);
    // Flexi Cap: 50 u sold at a loss after 17 months (-500) and 10 u at a gain (+200): neither flagged.
    const f = lotsOf(r, SCHEME.FLEXI);
    assert.deepEqual(f.map((y) => v(y.realised)), [-500, 200]);
    assert.ok(f.every((y) => !y.flags.includes('stripping-candidate')));
    const w = r.issues.find((i) => i.ruleId === 'tax.stripping-candidate')!;
    assert.ok(w && w.severity === 'Warning' && w.count === 1);
    assert.match(w.message, /may fall under bonus stripping; without record-date data it is computed normally/);
    assert.ok(!DASH.test(w.message));
  });
});

describe('round 2c, F2 (Gate B of 5c9ae0a): the TR-21 flag only inside the s.94(8) window around the bonus row', () => {
  // Each instrument: a Purchase of 100 u at 100 (10,000), a Bonus row of 50 u written at 90 (-4,500) on b, and a
  // Redemption of 100 u from the purchase (FIFO: the purchase lot comes first). A loss sells at 90 (9,000: -1,000), a
  // gain at 110 (+1,000), nil at 100 (0). The window: b minus 3 months <= purchase <= b < sale <= b plus 9 months,
  // calendar months clamped to the month end; b = 31 May 2025: from 28 Feb 2025, to 28 Feb 2026.
  type Ymd = readonly [number, number, number];
  type Case = { name: string; buy: Ymd; sale: Ymd; px?: number; bonus?: Ymd | null; flag: boolean; why: string };
  const B31: Ymd = [2025, 5, 31];
  const cases: Case[] = [
    { name: 'W1', buy: [2025, 2, 28], sale: [2025, 9, 1], flag: true, why: 'bought on b minus 3 months (28 Feb, clamped)' },
    { name: 'W2', buy: [2025, 2, 27], sale: [2025, 9, 1], flag: false, why: 'bought a day before the window' },
    { name: 'W3', buy: [2025, 5, 31], sale: [2025, 9, 1], flag: true, why: 'bought on b' },
    { name: 'W4', buy: [2025, 4, 1], sale: [2025, 5, 31], flag: false, why: 'sold on b, not after it' },
    { name: 'W5', buy: [2025, 4, 1], sale: [2026, 2, 28], flag: true, why: 'sold on b plus 9 months (28 Feb 2026, clamped)' },
    { name: 'W6', buy: [2025, 4, 1], sale: [2026, 3, 1], flag: false, why: 'sold a day after the window' },
    // A purchase after b cannot give a computed loss here: FIFO reaches the earlier bonus lot first, a 'bonus-row' gap
    // (B2), which breaks the ledger. The bound purchase <= b is pinned by W3 and on the window itself (next test).
    { name: 'G', buy: [2025, 4, 1], sale: [2025, 9, 1], px: 110, flag: false, why: 'a gain inside the window (D-1)' },
    { name: 'Z', buy: [2025, 4, 1], sale: [2025, 9, 1], px: 100, flag: false, why: 'a realised gain of 0 is not a loss (M14)' },
    { name: 'N', buy: [2025, 4, 1], sale: [2025, 9, 1], bonus: null, flag: false, why: 'no bonus row (M12)' },
    // CHAT-012's F2 case: a bonus after the sale (buy 1 Jan 2025, loss sale 1 Mar 2025, bonus 1 Jun 2025).
    { name: 'AFTER', buy: [2025, 1, 1], sale: [2025, 3, 1], bonus: [2025, 6, 1], flag: false, why: 'the bonus comes after the sale' },
  ];
  const nameOf = (c: Case): string => `Sample Window ${c.name} Fund - Growth`;
  const r = run(cases.flatMap((c) => {
    const bonus = c.bonus === undefined ? B31 : c.bonus;
    const px = c.px ?? 90;
    return [
      flow(A, nameOf(c), c.buy, 'Purchase', 100, -10000),
      ...(bonus ? [flow(A, nameOf(c), bonus, 'Bonus', 90, -4500)] : []),
      flow(A, nameOf(c), c.sale, 'Redemption', px, px * 100),
    ];
  }));

  for (const c of cases) {
    test(`${c.name}: ${c.flag ? 'flagged' : 'not flagged'}, ${c.why}`, () => {
      const l = lotsOf(r, nameOf(c));
      assert.equal(l.length, 1);
      assert.equal(l[0]!.gap, null);
      near(v(l[0]!.realised), ((c.px ?? 90) - 100) * 100, 'computed normally');
      assert.equal(l[0]!.flags.includes('stripping-candidate'), c.flag);
    });
  }

  test('the window itself: month ends clamped both ways; a purchase after b, or a bonus years before it, is outside', () => {
    // b = 31 May 2025: 3 months before is 28 Feb 2025 (no 31 Feb), 9 months after 28 Feb 2026. b = 31 Aug 2024: 3 months
    // before is 31 May 2024; 9 months after 31 May 2025. Leap year: b = 31 May 2024: 29 Feb 2024 and 28 Feb 2025.
    const { monthsBefore, inStrippingWindow, STRIPPING_MONTHS_BEFORE, STRIPPING_MONTHS_AFTER } = realisedIrr;
    assert.equal(monthsBefore(day(2025, 5, 31), 3), day(2025, 2, 28));
    assert.equal(monthsBefore(day(2024, 8, 31), 3), day(2024, 5, 31));
    assert.equal(monthsBefore(day(2024, 5, 31), 3), day(2024, 2, 29));
    assert.equal(monthsBefore(day(2025, 2, 15), 3), day(2024, 11, 15));
    const b = day(2025, 5, 31);
    assert.equal(inStrippingWindow(day(2025, 2, 28), b, day(2026, 2, 28)), true);
    assert.equal(inStrippingWindow(day(2025, 6, 1), b, day(2025, 9, 1)), false, 'bought after b');
    assert.equal(inStrippingWindow(day(2025, 1, 1), day(2023, 6, 1), day(2025, 3, 1)), false, 'bonus years before the purchase');
    assert.equal(inStrippingWindow(day(2025, 1, 1), day(2025, 6, 1), day(2025, 3, 1)), false, 'bonus after the sale');
    assert.equal(STRIPPING_MONTHS_BEFORE, 3);
    assert.equal(STRIPPING_MONTHS_AFTER, 9);
  });

  test('the Warning counts the flagged lots and says the bonus row\'s date stands for the record date', () => {
    const w = r.issues.find((i) => i.ruleId === 'tax.stripping-candidate')!;
    assert.equal(w.count, cases.filter((c) => c.flag).length);
    assert.match(w.message, /^3 losses derived from the IRR file, on units bought within 3 months before a bonus row and sold within 9 months after it \(s\.94\(8\)\), may fall under bonus stripping; without record-date data they are computed normally, and the bonus row's date stands for the record date\.$/);
    assert.ok(!DASH.test(w.message));
  });
});

describe('round 2c, the merger condition (MOD-05): merger candidates on the realised side', () => {
  const OLD = 'Sample Contra Fund - Regular Plan - Growth';
  const NEW = 'Sample Small Cap Fund - Regular Plan - Growth';
  const THIRD = 'Sample Focused Fund - Regular Plan - Growth';
  /** A: OLD bought 1 Jul 2019 100 u at 100; on 10 Nov 2023 a Switch Out of OLD and Switch Ins as given. */
  const pair = (out: number, ins: Array<[string, number]>, extra: Cell[][] = []): DerivedRealised => run([
    flow(A, OLD, [2019, 7, 1], 'Purchase', 100, -10000),
    flow(A, OLD, [2023, 11, 10], 'Switch Out', 150, out),
    ...ins.map(([name, amt]) => flow(A, name, [2023, 11, 10], 'Switch In', 150, -amt)),
    ...extra,
  ]);
  const oldGap = (r: DerivedRealised): string | null => lotsOf(r, OLD)[0]!.gap;

  test('the whole holding into one other scheme for the same amount is a candidate; within the amount tolerance too', () => {
    // 15,000 = 100 u at 150, all of OLD; one Switch In of 15,000: candidate. 15,001 (within Rs 1.50 = 0.01% of
    // 15,001): candidate; 15,002: an ordinary switch, computed 5,000.
    assert.equal(oldGap(pair(15000, [[NEW, 15000]])), 'merger-candidate');
    assert.equal(oldGap(pair(15000, [[NEW, 15001]])), 'merger-candidate');
    const r = pair(15000, [[NEW, 15002]]);
    assert.equal(oldGap(r), null);
    near(v(lotsOf(r, OLD)[0]!.realised), 5000, 'ordinary switch');
    assert.equal(r.counts.mergerCandidates, 0);
    assert.ok(!r.issues.some((i) => i.ruleId === 'tax.derived-merger-candidates'));
  });

  test('the whole holding within UNITS_TOLERANCE: 0.0004 u short of 100 u is still the whole holding', () => {
    // Switch Out of 14,999.94 at 150 = 99.9996 u: 0.0004 u left, within 0.0005: a candidate (with a switch in of the same
    // amount). Of 14,999.91 = 99.9994 u: 0.0006 u left, A is kept: an ordinary switch, computed.
    assert.equal(oldGap(pair(14999.94, [[NEW, 14999.94]])), 'merger-candidate');
    assert.equal(oldGap(pair(14999.91, [[NEW, 14999.91]])), null);
  });

  test('what stays computed: a partial switch, A traded later, several partners, another client, a redemption', () => {
    // Partial: 7,500 = 50 of 100 u (A kept) with a Switch In of 7,500: computed 2,500.
    const partial = pair(7500, [[NEW, 7500]]);
    assert.equal(oldGap(partial), null);
    near(v(lotsOf(partial, OLD)[0]!.realised), 2500, 'partial');
    // A later Purchase of OLD (1 Dec 2023): A is not left empty, computed.
    assert.equal(oldGap(pair(15000, [[NEW, 15000]], [flow(A, OLD, [2023, 12, 1], 'Purchase', 150, -1500)])), null);
    // Two Switch Ins of 15,000 the same day (NEW and THIRD): several possible partners, computed; neither switch in is
    // a candidate's (a later sale of NEW stays computed).
    const two = pair(15000, [[NEW, 15000], [THIRD, 15000]], [flow(A, NEW, [2026, 5, 4], 'Redemption', 180, 18000)]);
    assert.equal(oldGap(two), null);
    assert.deepEqual(lotsOf(two, NEW).map((x) => x.gap), [null]);
    // Two Switch Outs of 15,000 that day (OLD and THIRD, THIRD kept) and one Switch In: the switch in has two possible
    // partners, computed.
    const rivals = run([
      flow(A, OLD, [2019, 7, 1], 'Purchase', 100, -10000), flow(A, THIRD, [2019, 7, 1], 'Purchase', 100, -20000),
      flow(A, OLD, [2023, 11, 10], 'Switch Out', 150, 15000), flow(A, THIRD, [2023, 11, 10], 'Switch Out', 150, 15000),
      flow(A, NEW, [2023, 11, 10], 'Switch In', 150, -15000),
    ]);
    assert.equal(oldGap(rivals), null);
    // The switch in is another client's: not one client, computed.
    const other = run([
      flow(A, OLD, [2019, 7, 1], 'Purchase', 100, -10000), flow(A, OLD, [2023, 11, 10], 'Switch Out', 150, 15000),
      flow(B, NEW, [2023, 11, 10], 'Switch In', 150, -15000),
    ]);
    assert.equal(oldGap(other), null);
    // A redemption (not a switch out) of the whole holding with a switch in of the same amount: computed.
    const redemption = run([
      flow(A, OLD, [2019, 7, 1], 'Purchase', 100, -10000), flow(A, OLD, [2023, 11, 10], 'Redemption', 150, 15000),
      flow(A, NEW, [2023, 11, 10], 'Switch In', 150, -15000),
    ]);
    assert.equal(oldGap(redemption), null);
  });

  test('the scheme switched into: sales before the candidate stay computed, sales after are the gap', () => {
    // NEW: Purchase 1 Jan 2023 100 u at 100; Redemption 1 Mar 2023 20 u at 120 (2,400: realised 400, before the switch
    // in, computed); the candidate's Switch In 10 Nov 2023 (100 u at 150); Redemption 1 Jun 2025 50 u at 200 (10,000):
    // FIFO would take the 2023 purchase (cost 5,000, realised 5,000), but it comes after the switch in: one
    // 'merger-candidate' gap lot, sale value 10,000, no cost, no realised gain, the ordinary-switch lot kept.
    const r = run([
      flow(A, NEW, [2023, 1, 1], 'Purchase', 100, -10000),
      flow(A, NEW, [2023, 3, 1], 'Redemption', 120, 2400),
      flow(A, OLD, [2019, 7, 1], 'Purchase', 100, -10000),
      flow(A, OLD, [2023, 11, 10], 'Switch Out', 150, 15000),
      flow(A, NEW, [2023, 11, 10], 'Switch In', 150, -15000),
      flow(A, NEW, [2025, 6, 1], 'Redemption', 200, 10000),
    ]);
    const l = lotsOf(r, NEW);
    assert.deepEqual(l.map((x) => x.gap), [null, 'merger-candidate']);
    near(v(l[0]!.realised), 400, 'before the switch in');
    // The marker carries scheme A's instrument key (financial review V3).
    assert.deepEqual(l[1]!.mergerCandidate, { role: 'successor', day: day(2023, 11, 10), partnerKeys: [lotsOf(r, OLD)[0]!.instrumentKey] });
    near(v(l[1]!.saleValue), 10000, 'sale value'); near(v(l[1]!.units), 50, 'units');
    assert.equal(l[1]!.realised.kind, 'missing'); assert.equal(l[1]!.purchaseDate.kind, 'missing');
    assert.deepEqual(l[1]!.asSwitch!.map((x) => v(x.realised)), [5000]);
    // contracts-4 (NB-03's ruling on C4-7): a lot mark at index 0 never reaches a derived lot: every derived lot, the
    // ordinary-switch lots kept on a gap lot included, has lotIndex -1 (lotMarks apply to statement lots only).
    const marks: TaxInputs['lotMarks'] = [{ lotIndex: 0, giftOrInheritance: true }];
    const every = [...r.lots, ...r.lots.flatMap((x) => x.asSwitch ?? [])];
    assert.ok(every.length > r.lots.length, 'an ordinary-switch lot is among them');
    for (const x of every) {
      assert.equal(x.lotIndex, -1);
      assert.equal(marks.find((m) => m.lotIndex === x.lotIndex), undefined);
    }
    // An empty list of base-file holdings is given here: no client of the IRR file holds a scheme in the base file, so no
    // lot is of the review (the rule of reconcile.ts outsideReview).
    assert.ok(every.every((x) => x.inReview === false));
    const sy = r.schemeYears.find((s) => s.instrumentName === NEW && s.fy === 2025)!;
    assert.equal(sy.realised.kind, 'missing');
    assert.deepEqual(sy.gaps, { 'merger-candidate': 1 });
    assert.match(r.issues.find((i) => i.ruleId === 'tax.derived-gaps')!.message, /looks like a scheme merger/);
    // N3 (financial review): the file does not say whether the pair was a merger.
    assert.match(r.issues.find((i) => i.ruleId === 'tax.derived-gaps')!.message, /the IRR file does not say whether it was a merger/);
  });
});

describe('round 2c financial review V1, V2: a merger written as several rows, and a merger out of a scheme whose units are not known', () => {
  const OLD = 'Sample Contra Fund - Regular Plan - Growth';
  const NEW = 'Sample Small Cap Fund - Regular Plan - Growth';
  /** Small Cap redeemed 4 May 2026, 100 u at 180 (18,000): after the switch in, so a candidate's successor. */
  const sellNew = flow(A, NEW, [2026, 5, 4], 'Redemption', 180, 18000, { folio: 'F9' });
  const noComputedOld = (r: DerivedRealised): void => {
    const l = lotsOf(r, OLD);
    assert.ok(l.length > 0 && l.every((x) => x.gap === 'merger-candidate' && x.realised.kind === 'missing' && x.saleValue.kind === 'missing'),
      JSON.stringify(l.map((x) => [x.gap, x.realised.kind])));
  };
  const newIsGap = (r: DerivedRealised): void => {
    assert.deepEqual(lotsOf(r, NEW).map((x) => [x.gap, x.mergerCandidate?.role]), [['merger-candidate', 'successor']]);
  };

  test('M1a: Contra in two folios (60 u and 40 u) switched out in two rows, two matching switch ins: no computed gain on A', () => {
    // Folio F1: Purchase 1 Jul 2019 60 u at 100; F2: 40 u at 100. 10 Nov 2023: Switch Outs of 9,000 (60 u at 150) and
    // 6,000 (40 u at 150), Contra's last trades, leaving 0 u after the day's switch outs; Small Cap Switch Ins of 9,000
    // and 6,000 the same day. The day's sums: out of Contra 15,000, in to Small Cap 15,000, one partner each way: one
    // candidate. 0e860c3 computed the 60 u row (realised 3,000): only the 40 u row emptied Contra by itself.
    const r = run([
      flow(A, OLD, [2019, 7, 1], 'Purchase', 100, -6000, { folio: 'F1' }), flow(A, OLD, [2019, 7, 1], 'Purchase', 100, -4000, { folio: 'F2' }),
      flow(A, OLD, [2023, 11, 10], 'Switch Out', 150, 9000, { folio: 'F1' }), flow(A, OLD, [2023, 11, 10], 'Switch Out', 150, 6000, { folio: 'F2' }),
      flow(A, NEW, [2023, 11, 10], 'Switch In', 150, -9000, { folio: 'F9' }), flow(A, NEW, [2023, 11, 10], 'Switch In', 150, -6000, { folio: 'F9' }),
      sellNew,
    ]);
    noComputedOld(r);
    assert.equal(lotsOf(r, OLD).length, 2);
    newIsGap(r);
    assert.equal(r.counts.mergerCandidates, 1);
  });

  test('M1b: the same two switch outs against one switch in of 15,000: a candidate, and Small Cap\'s later sale a gap', () => {
    // 0e860c3: nothing paired; both switch outs computed (3,000 and 2,000) and the Small Cap sale computed at 3,000 on
    // the merger-day cost.
    const r = run([
      flow(A, OLD, [2019, 7, 1], 'Purchase', 100, -6000, { folio: 'F1' }), flow(A, OLD, [2019, 7, 1], 'Purchase', 100, -4000, { folio: 'F2' }),
      flow(A, OLD, [2023, 11, 10], 'Switch Out', 150, 9000, { folio: 'F1' }), flow(A, OLD, [2023, 11, 10], 'Switch Out', 150, 6000, { folio: 'F2' }),
      flow(A, NEW, [2023, 11, 10], 'Switch In', 150, -15000, { folio: 'F9' }),
      sellNew,
    ]);
    noComputedOld(r);
    newIsGap(r);
    assert.equal(r.counts.mergerCandidates, 1);
    // A partial switch in two rows (60 u of the 100 u, Contra kept) stays computed.
    const partial = run([
      flow(A, OLD, [2019, 7, 1], 'Purchase', 100, -10000),
      flow(A, OLD, [2023, 11, 10], 'Switch Out', 150, 4500), flow(A, OLD, [2023, 11, 10], 'Switch Out', 150, 4500),
      flow(A, NEW, [2023, 11, 10], 'Switch In', 150, -9000),
    ]);
    assert.deepEqual(lotsOf(partial, OLD).map((x) => x.gap), [null, null]);
    assert.equal(partial.counts.mergerCandidates, 0);
  });

  test('M2: Contra with an unpriced purchase (units not known), switched out whole as its last trade: a candidate (V2)', () => {
    // Purchase 1 Jul 2019 100 u at 100; Purchase 1 Jan 2020 of 5,000 with no price (units not known); Switch Out
    // 10 Nov 2023 of 22,500 at 150, Contra's last trade; Small Cap Switch In of 22,500 the same day, the one partner.
    // 0e860c3: realised 5,000 on the priced lot (PARTIAL, beside a purchase-without-price gap) and the Small Cap sale
    // computed at 3,000. Now the whole switch out is one 'merger-candidate' gap and the Small Cap sale too.
    const r = run([
      flow(A, OLD, [2019, 7, 1], 'Purchase', 100, -10000), flow(A, OLD, [2020, 1, 1], 'Purchase', null, -5000),
      flow(A, OLD, [2023, 11, 10], 'Switch Out', 150, 22500), flow(A, NEW, [2023, 11, 10], 'Switch In', 150, -22500),
      sellNew,
    ]);
    noComputedOld(r);
    assert.equal(lotsOf(r, OLD).length, 1);
    newIsGap(r);
    // Units not known but a later trade of Contra: not its last trade, so an ordinary switch (the existing gaps apply).
    const later = run([
      flow(A, OLD, [2019, 7, 1], 'Purchase', 100, -10000), flow(A, OLD, [2020, 1, 1], 'Purchase', null, -5000),
      flow(A, OLD, [2023, 11, 10], 'Switch Out', 150, 22500), flow(A, NEW, [2023, 11, 10], 'Switch In', 150, -22500),
      flow(A, OLD, [2024, 1, 1], 'Purchase', 150, -1500),
    ]);
    assert.equal(later.counts.mergerCandidates, 0);
  });
});

describe('Gate B of 4001f8f: many-into-one mergers (B1), a provably partial switch (D1), the successor reset', () => {
  const OLD = 'Sample Contra Fund - Regular Plan - Growth';
  const OLD2 = 'Sample Value Fund - Regular Plan - Growth';
  const NEW = 'Sample Small Cap Fund - Regular Plan - Growth';
  /** Contra 100 u at 100 and Value 100 u at 40, both switched out whole on 10 Nov 2023 (15,000 and 5,000). */
  const twoIntoOne = (ins: number[], o: { valueOut?: number } = {}): DerivedRealised => run([
    flow(A, OLD, [2019, 7, 1], 'Purchase', 100, -10000), flow(A, OLD2, [2019, 7, 1], 'Purchase', 40, -4000),
    flow(A, OLD, [2023, 11, 10], 'Switch Out', 150, 15000), flow(A, OLD2, [2023, 11, 10], 'Switch Out', 50, o.valueOut ?? 5000),
    ...ins.map((amt) => flow(A, NEW, [2023, 11, 10], 'Switch In', 150, -amt)),
    flow(A, NEW, [2026, 5, 4], 'Redemption', 180, 24000),
  ]);

  for (const ins of [[20000], [15000, 5000]]) {
    test(`B1: Contra and Value merged into Small Cap (switch in written as ${ins.length} row${ins.length > 1 ? 's' : ''}): no computed gain`, () => {
      // CHAT-012's case. Every scheme switched out that day is emptied (its last trade), every switch in goes to Small
      // Cap, and out 20,000 equals in 20,000: a candidate (2 sources). 4001f8f computed Contra 5,000 and Value 1,000 in
      // FY 2023-24 and Small Cap 4,000 (or 3,000 + 1,000) in FY 2026-27 on the merger-day cost; under a merger FY 2023-24
      // is 0 and Small Cap's gain 24,000 - 14,000 = 10,000. Now every one of them is a 'merger-candidate' gap and both
      // years are NOT AVAILABLE without a statement.
      const r = twoIntoOne(ins);
      for (const name of [OLD, OLD2]) {
        assert.deepEqual(lotsOf(r, name).map((x) => [x.gap, x.mergerCandidate?.role, x.realised.kind]), [['merger-candidate', 'switch-out', 'missing']], name);
      }
      const nw = lotsOf(r, NEW);
      assert.deepEqual(nw.map((x) => [x.gap, x.mergerCandidate?.role]), [['merger-candidate', 'successor']]);
      assert.deepEqual([...nw[0]!.mergerCandidate!.partnerKeys].sort(), [lotsOf(r, OLD)[0]!.instrumentKey, lotsOf(r, OLD2)[0]!.instrumentKey].sort());
      assert.equal(r.counts.mergerCandidates, 2);
      assert.ok(r.schemeYears.every((s) => s.realised.kind === 'missing'));
      // The review's figure from the IRR side alone (no base file here, so no client is left out as outside the review).
      const all = { ...r, baseClients: null };
      assert.equal(realisedForYear(2023, all, null).total.kind, 'missing');
      assert.equal(realisedForYear(2026, all, null).total.kind, 'missing');
      assert.match(r.issues.find((i) => i.ruleId === 'tax.derived-merger-candidates')!.message, /^2 switch pairs look like a scheme merger/);
    });
  }

  test('B1, what stays computed: a source kept, or the totals unequal', () => {
    // Value switched out 2,500 of its 5,000 (kept): not every source is emptied. Contra's 15,000 alone does not match
    // the 17,500 in, so there is no one-into-one candidate either: all computed (Contra 5,000; Value 2,500 - 2,000 =
    // 500). Totals unequal: Value whole but Small Cap in 19,000: computed.
    const kept = twoIntoOne([17500], { valueOut: 2500 });
    assert.equal(kept.counts.mergerCandidates, 0);
    near(v(lotsOf(kept, OLD)[0]!.realised), 5000, 'Contra'); near(v(lotsOf(kept, OLD2)[0]!.realised), 500, 'Value');
    const unequal = twoIntoOne([19000]);
    assert.equal(unequal.counts.mergerCandidates, 0);
    assert.ok(lotsOf(unequal, OLD).every((x) => x.gap === null));
  });

  test('D1: a switch that the priced lots prove partial stays computed even when A\'s units are not known', () => {
    // The delta review's case: Contra 100 u at 100, then a purchase of 5,000 with no price (units not known, but only
    // added); 30 u switched out for 4,500 on 10 Nov 2023 (Contra's last trade); Small Cap in for 4,500; Small Cap's 30 u
    // redeemed 4 May 2026 at 180 (5,400). At least 70 u of Contra stay, so it is a partial switch: Contra 4,500 - 3,000
    // = 1,500 and Small Cap 5,400 - 4,500 = 900, computed (4001f8f: both gaps).
    const r = run([
      flow(A, OLD, [2019, 7, 1], 'Purchase', 100, -10000), flow(A, OLD, [2020, 1, 1], 'Purchase', null, -5000),
      flow(A, OLD, [2023, 11, 10], 'Switch Out', 150, 4500), flow(A, NEW, [2023, 11, 10], 'Switch In', 150, -4500),
      flow(A, NEW, [2026, 5, 4], 'Redemption', 180, 5400),
    ]);
    assert.equal(r.counts.mergerCandidates, 0);
    assert.deepEqual(lotsOf(r, OLD).map((x) => [x.gap, v(x.realised)]), [[null, 1500]]);
    assert.deepEqual(lotsOf(r, NEW).map((x) => [x.gap, v(x.realised)]), [[null, 900]]);
  });

  test('the successor marker ends once the scheme switched into is back to 0 units: a later fresh purchase and sale is computed', () => {
    // The fixture merger (Contra into Small Cap, 100 u at 150), then Small Cap's 100 u redeemed 1 Jun 2024 at 160 (a
    // successor gap), a fresh Purchase 1 Jan 2025 of 50 u at 200 and its Redemption 1 Jun 2025 at 220: 11,000 - 10,000 =
    // 1,000, true under either reading, computed (4001f8f: still a gap).
    const r = run([
      flow(A, OLD, [2019, 7, 1], 'Purchase', 100, -10000), flow(A, OLD, [2023, 11, 10], 'Switch Out', 150, 15000),
      flow(A, NEW, [2023, 11, 10], 'Switch In', 150, -15000), flow(A, NEW, [2024, 6, 1], 'Redemption', 160, 16000),
      flow(A, NEW, [2025, 1, 1], 'Purchase', 200, -10000), flow(A, NEW, [2025, 6, 1], 'Redemption', 220, 11000),
    ]);
    assert.deepEqual(lotsOf(r, NEW).map((x) => [x.gap, x.mergerCandidate?.role ?? null]), [['merger-candidate', 'successor'], [null, null]]);
    near(v(lotsOf(r, NEW)[1]!.realised), 1000, 'fresh purchase sold');
  });

  test('D1: a sale of A whose units are not known ends the lower bound, so a later switch out of the rest is a candidate (mutant D1b)', () => {
    // Contra 100 u at 100; a Redemption of 7,000 with no price (units not known: it may have sold any number); then a
    // Switch Out of 30 u at 150 (4,500), Contra's last trade, into Small Cap for 4,500. After the unknown sale no lower
    // bound of Contra's units is left, so the switch out may have emptied it: a candidate, and Small Cap's later sale
    // (30 u at 180, 5,400) a successor gap. Keeping the priced bound (100 - 30 = 70 u) would call it partial and compute
    // it: the unsafe direction.
    const r = run([
      flow(A, OLD, [2019, 7, 1], 'Purchase', 100, -10000), flow(A, OLD, [2022, 1, 1], 'Redemption', null, 7000),
      flow(A, OLD, [2023, 11, 10], 'Switch Out', 150, 4500), flow(A, NEW, [2023, 11, 10], 'Switch In', 150, -4500),
      flow(A, NEW, [2026, 5, 4], 'Redemption', 180, 5400),
    ]);
    assert.equal(r.counts.mergerCandidates, 1);
    assert.deepEqual(lotsOf(r, OLD).map((x) => x.gap), ['sale-without-price', 'merger-candidate']);
    assert.deepEqual(lotsOf(r, NEW).map((x) => [x.gap, x.mergerCandidate?.role]), [['merger-candidate', 'successor']]);
  });
});

describe('E1 (delta review of 8ed1dc7): same-day merger chains', () => {
  const OLD = 'Sample Contra Fund - Regular Plan - Growth';
  const OLD2 = 'Sample Value Fund - Regular Plan - Growth';
  const NEW = 'Sample Small Cap Fund - Regular Plan - Growth';
  const LAST = 'Sample Focused Fund - Regular Plan - Growth';
  /** Contra 100 u at 100 and Value 100 u at 40 switched out whole on 10 Nov 2023 into Small Cap (20,000). */
  const intoNew = (extra: Cell[][]): DerivedRealised => run([
    flow(A, OLD, [2019, 7, 1], 'Purchase', 100, -10000), flow(A, OLD2, [2019, 7, 1], 'Purchase', 40, -4000),
    flow(A, OLD, [2023, 11, 10], 'Switch Out', 150, 15000), flow(A, OLD2, [2023, 11, 10], 'Switch Out', 50, 5000),
    flow(A, NEW, [2023, 11, 10], 'Switch In', 150, -20000),
    ...extra,
  ]);
  const gapsOf = (r: DerivedRealised, name: string): Array<[string | null, string | null]> =>
    lotsOf(r, name).map((x) => [x.gap, x.mergerCandidate?.role ?? null]);

  test('(a) Small Cap itself switched out whole the same day: Contra, Value and Small Cap\'s switch out are all gaps', () => {
    // Small Cap's 20,000 (133.33 u at 150) is switched out whole the same day. Small Cap both receives a switch in and is
    // switched out whole: a pass-through; with no other recipient it is the chain's end. Contra and Value are emptied and
    // their 20,000 equals Small Cap's 20,000 in: a candidate. 8ed1dc7 computed Contra 5,000 and Value 1,000 (B1d guard).
    const r = intoNew([flow(A, NEW, [2023, 11, 10], 'Switch Out', 150, 20000)]);
    assert.deepEqual(gapsOf(r, OLD), [['merger-candidate', 'switch-out']]);
    assert.deepEqual(gapsOf(r, OLD2), [['merger-candidate', 'switch-out']]);
    assert.deepEqual(gapsOf(r, NEW), [['merger-candidate', 'switch-out']]);
    assert.equal(r.counts.mergerCandidates, 2);
    assert.ok(r.schemeYears.every((s) => s.realised.kind === 'missing'));
  });

  test('(b) the chain Contra and Value into Small Cap into Focused the same day: every switch a gap, Focused\'s later sale too', () => {
    // Small Cap switched out whole (20,000) into Focused (20,000) the same day; Focused redeemed 4 May 2026 for 24,000.
    // Followed through Small Cap, the chain ends in Focused, whose 20,000 in equals Contra and Value's 20,000 out: Contra,
    // Value and Small Cap's switch outs are gaps, and Focused's sale is a successor gap (its lots are not known). 8ed1dc7
    // computed Contra 5,000 and Value 1,000 (the Small Cap to Focused pair hid them) and Focused's sale was a gap.
    const r = intoNew([
      flow(A, NEW, [2023, 11, 10], 'Switch Out', 150, 20000), flow(A, LAST, [2023, 11, 10], 'Switch In', 150, -20000),
      flow(A, LAST, [2026, 5, 4], 'Redemption', 180, 24000),
    ]);
    assert.deepEqual(gapsOf(r, OLD), [['merger-candidate', 'switch-out']]);
    assert.deepEqual(gapsOf(r, OLD2), [['merger-candidate', 'switch-out']]);
    assert.deepEqual(gapsOf(r, NEW), [['merger-candidate', 'switch-out']]);
    assert.deepEqual(gapsOf(r, LAST), [['merger-candidate', 'successor']]);
    assert.equal(r.counts.mergerCandidates, 3);
    assert.ok(r.schemeYears.every((s) => s.realised.kind === 'missing'));
  });

  test('a same-day chain whose ends do not agree: the first link still fits many into one (M7b B2); a chain that fits no link stays computed', () => {
    // As (b) but Focused receives 19,000: the chain's ends do not agree (20,000 out against 19,000 in), so it is no chain
    // candidate. Since M7b B2 (KI-340) many into one is tested per receiving scheme: Contra and Value's 20,000 equals
    // Small Cap's 20,000 in, so they are candidates and Small Cap's onward switch out is a successor gap (ef5e80b
    // computed Contra 5,000 and Value 1,000 here). When Small Cap itself receives 19,000 (and passes it to Focused), no
    // link of Contra and Value fits: Contra 5,000 and Value 1,000 stay computed.
    const r = intoNew([
      flow(A, NEW, [2023, 11, 10], 'Switch Out', 150, 20000), flow(A, LAST, [2023, 11, 10], 'Switch In', 150, -19000),
    ]);
    assert.deepEqual(gapsOf(r, OLD), [['merger-candidate', 'switch-out']]);
    assert.deepEqual(gapsOf(r, OLD2), [['merger-candidate', 'switch-out']]);
    assert.deepEqual(gapsOf(r, NEW), [['merger-candidate', 'successor']]);
    const none = run([
      flow(A, OLD, [2019, 7, 1], 'Purchase', 100, -10000), flow(A, OLD2, [2019, 7, 1], 'Purchase', 40, -4000),
      flow(A, OLD, [2023, 11, 10], 'Switch Out', 150, 15000), flow(A, OLD2, [2023, 11, 10], 'Switch Out', 50, 5000),
      flow(A, NEW, [2023, 11, 10], 'Switch In', 150, -19000),
      flow(A, NEW, [2023, 11, 10], 'Switch Out', 150, 19000), flow(A, LAST, [2023, 11, 10], 'Switch In', 150, -19000),
    ]);
    assert.deepEqual(lotsOf(none, OLD).map((x) => [x.gap, v(x.realised)]), [[null, 5000]]);
    assert.deepEqual(lotsOf(none, OLD2).map((x) => [x.gap, v(x.realised)]), [[null, 1000]]);
  });

  test('a pass-through that held units before sells some the same day: that sale is a successor gap (mutant E1h)', () => {
    // The delta review's G1 case. Small Cap held 50 u bought 1 Jan 2022 at 100. On 10 Nov 2023 Contra (100 u at 100) is
    // switched out whole into Small Cap (15,000 = 100 u at 150); Small Cap redeems 50 u (7,500); then Small Cap is
    // switched out whole (15,000) into Focused (15,000). The starts' 15,000 equals Focused's 15,000: a chain through
    // Small Cap. The redemption comes after Small Cap's candidate switch in, so it is a successor gap: under a merger
    // Contra's carried 2019 lots could be the ones sold, so its figure is not known. Leaving the pass-through's switch in
    // unmarked would compute it at 7,500 - 5,000 = 2,500 on the ordinary FIFO reading (the unsafe direction).
    const r = run([
      flow(A, OLD, [2019, 7, 1], 'Purchase', 100, -10000), flow(A, NEW, [2022, 1, 1], 'Purchase', 100, -5000),
      flow(A, OLD, [2023, 11, 10], 'Switch Out', 150, 15000), flow(A, NEW, [2023, 11, 10], 'Switch In', 150, -15000),
      flow(A, NEW, [2023, 11, 10], 'Redemption', 150, 7500), flow(A, NEW, [2023, 11, 10], 'Switch Out', 150, 15000),
      flow(A, LAST, [2023, 11, 10], 'Switch In', 150, -15000),
    ]);
    assert.deepEqual(gapsOf(r, NEW), [['merger-candidate', 'successor'], ['merger-candidate', 'switch-out']]);
    assert.equal(lotsOf(r, NEW)[0]!.realised.kind, 'missing');
    assert.deepEqual(lotsOf(r, NEW)[0]!.asSwitch!.map((x) => v(x.realised)), [2500]);
    assert.deepEqual(gapsOf(r, OLD), [['merger-candidate', 'switch-out']]);
  });
});

describe('M7b B2 (KI-340): compound merger days, many into one per receiving scheme', () => {
  const OLD = 'Sample Contra Fund - Regular Plan - Growth';
  const OLD2 = 'Sample Value Fund - Regular Plan - Growth';
  const NEW = 'Sample Small Cap Fund - Regular Plan - Growth';
  const FLEXI = 'Sample Flexi Cap Fund - Regular Plan - Growth';
  const MID = 'Sample Midcap Fund - Regular Plan - Growth';
  const LARGE = 'Sample Large Cap Fund - Regular Plan - Growth';
  const M = [2023, 11, 10] as const;
  /**
   * CHAT-012's known answer (probes-taxr2c/b2/kat.ts): Contra 100 u at 100 (cost 10,000) and Value 40 u at 100 (cost
   * 4,000), both switched out whole into Small Cap for 15,000 and 5,000 on 10 Nov 2023 (Small Cap in 20,000 = 133.3333 u at
   * 150); Small Cap held 50 u bought 1 Jul 2019 at 100 before the day.
   */
  const day = (extra: Cell[][], priorNew = true): DerivedRealised => run([
    flow(A, OLD, [2019, 7, 1], 'Purchase', 100, -10000), flow(A, OLD2, [2019, 7, 1], 'Purchase', 100, -4000),
    ...(priorNew ? [flow(A, NEW, [2019, 7, 1], 'Purchase', 100, -5000)] : []),
    flow(A, OLD, M, 'Switch Out', 150, 15000), flow(A, OLD2, M, 'Switch Out', 125, 5000), flow(A, NEW, M, 'Switch In', 150, -20000),
    ...extra,
  ]);
  const gapsOf = (r: DerivedRealised, name: string): Array<[string | null, string | null]> =>
    lotsOf(r, name).map((x) => [x.gap, x.mergerCandidate?.role ?? null]);
  /** The review's figure from the IRR side alone (no base file here, so no client is left out). */
  const fyTotal = (r: DerivedRealised, fy: number): Value<number> => realisedForYear(fy, { ...r, baseClients: null }, null).total;

  test('B1d(ii), CHAT-012\'s case: Small Cap partly switched into Flexi Cap the same day: computed 8,500 with a Warning (round 7b)', () => {
    // Small Cap switches 50 u (7,500 at 150) into Flexi Cap the same day. Round 7b, the owner's ruling on B1d ("Compute,
    // with a warning"): ordinary switches (expected values changed; before: Contra, Value and Small Cap gaps, FY 2023-24
    // NOT AVAILABLE). Contra 15,000 - 10,000 = 5,000; Value 5,000 - 4,000 = 1,000; Small Cap, in the file's row order
    // (switch in, then switch out), 50 u FIFO from the 2019 lot: 7,500 - 5,000 = 2,500. FY 2023-24: 8,500.
    const r = day([flow(A, NEW, M, 'Switch Out', 150, 7500), flow(A, FLEXI, M, 'Switch In', 150, -7500)]);
    assert.deepEqual(gapsOf(r, OLD), [[null, null]]);
    assert.deepEqual(gapsOf(r, OLD2), [[null, null]]);
    assert.deepEqual(gapsOf(r, NEW), [[null, null]]);
    near(v(lotsOf(r, OLD)[0]!.realised), 5000, 'Contra'); near(v(lotsOf(r, OLD2)[0]!.realised), 1000, 'Value');
    near(v(lotsOf(r, NEW)[0]!.realised), 2500, 'Small Cap');
    assert.equal(r.counts.mergerCandidates, 0);
    near(v(fyTotal(r, 2023)), 8500, 'FY 2023-24');
    const w = r.issues.find((i) => i.ruleId === 'tax.derived-switch-chain')!;
    assert.equal(w.severity, 'Warning'); assert.equal(w.count, 1);
    assert.equal(w.message, '1 same-day chain of switches is computed as ordinary switches, not as a merger (the owner\'s ruling on B1d): on 10 Nov 2023, "Sample Contra Fund - Regular Plan - Growth" and "Sample Value Fund - Regular Plan - Growth" switched into "Sample Small Cap Fund - Regular Plan - Growth", which was itself switched out in part the same day. The IRR file gives no time of day, so the order of the day\'s rows cannot be established from the data: the file\'s row order is used (a default awaiting the owner), and the scheme switched into sells its units first in, first out in that order.');
    assert.ok(!r.issues.some((i) => i.ruleId === 'tax.derived-merger-candidates'));
  });

  test('B1d, round 7b: the file\'s row order: Small Cap\'s switch out written first still takes the 2019 lot (2,500)', () => {
    const r = run([
      flow(A, OLD, [2019, 7, 1], 'Purchase', 100, -10000), flow(A, OLD2, [2019, 7, 1], 'Purchase', 100, -4000),
      flow(A, NEW, [2019, 7, 1], 'Purchase', 100, -5000),
      flow(A, NEW, M, 'Switch Out', 150, 7500), flow(A, FLEXI, M, 'Switch In', 150, -7500),
      flow(A, OLD, M, 'Switch Out', 150, 15000), flow(A, OLD2, M, 'Switch Out', 125, 5000), flow(A, NEW, M, 'Switch In', 150, -20000),
    ]);
    near(v(lotsOf(r, NEW)[0]!.realised), 2500, 'Small Cap');
    near(v(fyTotal(r, 2023)), 8500, 'FY 2023-24');
    assert.equal(r.issues.filter((i) => i.ruleId === 'tax.derived-switch-chain').length, 1);
  });

  test('B1d(i): Small Cap (held before) switched out whole into Flexi Cap the same day: Contra and Value gaps', () => {
    // Small Cap's 183.3333 u (27,500 at 150) all go into Flexi Cap for 27,500. a2870e2 paired Small Cap with Flexi Cap one
    // into one and stopped there: Contra 5,000 and Value 1,000 computed (FY 2023-24 6,000, partial). Now Contra and Value
    // are candidates into Small Cap too, and Small Cap's switch out is a gap (the one-into-one pair).
    const r = day([flow(A, NEW, M, 'Switch Out', 150, 27500), flow(A, FLEXI, M, 'Switch In', 150, -27500)]);
    assert.deepEqual(gapsOf(r, OLD), [['merger-candidate', 'switch-out']]);
    assert.deepEqual(gapsOf(r, OLD2), [['merger-candidate', 'switch-out']]);
    assert.deepEqual(lotsOf(r, NEW).map((x) => x.gap), ['merger-candidate']);
    assert.equal(r.counts.mergerCandidates, 3);
    assert.equal(fyTotal(r, 2023).kind, 'missing');
  });

  test('two mergers the same day (Midcap into Large Cap one into one, Contra and Value into Small Cap): all gaps', () => {
    // Midcap 30 u at 100 switched out whole (4,500 at 150) into Large Cap (4,500) the same day. a2870e2 paired Midcap with
    // Large Cap and so skipped the many-into-one test: Contra 5,000 and Value 1,000 computed.
    const r = day([
      flow(A, MID, [2019, 7, 1], 'Purchase', 100, -3000), flow(A, MID, M, 'Switch Out', 150, 4500), flow(A, LARGE, M, 'Switch In', 150, -4500),
    ], false);
    assert.deepEqual(gapsOf(r, OLD), [['merger-candidate', 'switch-out']]);
    assert.deepEqual(gapsOf(r, OLD2), [['merger-candidate', 'switch-out']]);
    assert.deepEqual(gapsOf(r, MID), [['merger-candidate', 'switch-out']]);
    assert.equal(r.counts.mergerCandidates, 3);
  });

  test('when more than one subset fits, every source of them is a gap (never one picked); over 16 sources, only when a fit is still possible', () => {
    // Contra 15,000, Value 5,000 and Midcap 5,000 (30 u at 100 written at 166.6667) all emptied into Small Cap for 20,000:
    // {Contra, Value} and {Contra, Midcap} both fit. All three are gaps.
    const r = day([flow(A, MID, [2019, 7, 1], 'Purchase', 100, -3000), flow(A, MID, M, 'Switch Out', 5000 / 30, 5000)], false);
    for (const name of [OLD, OLD2, MID]) assert.deepEqual(gapsOf(r, name), [['merger-candidate', 'switch-out']], name);
    // n schemes of 1,000 each (8 u bought for 800), all emptied the same day, into receiving schemes as given.
    const names = (n: number): string[] => Array.from({ length: n }, (_, i) => `Sample Many ${i + 1} Fund - Growth`);
    const many = (n: number, ins: Array<[string, number]>): DerivedRealised => run([
      ...names(n).flatMap((k) => [flow(A, k, [2019, 7, 1], 'Purchase', 100, -800), flow(A, k, M, 'Switch Out', 125, 1000)]),
      ...ins.map(([k, amt]) => flow(A, k, M, 'Switch In', 150, -amt)),
    ]);
    const allGaps = (r: DerivedRealised, n: number): boolean => names(n).every((k) => lotsOf(r, k).every((x) => x.gap === 'merger-candidate'));
    const allComputed = (r: DerivedRealised, n: number): boolean =>
      names(n).every((k) => lotsOf(r, k).every((x) => x.gap === null && Math.abs(v(x.realised)! - 200) < 0.01));
    // Nine into 2,000: two of them fit (many ways): all nine gaps, counted 9. Nine into 2,000 and 3,000 at once: still
    // counted once each, 9 (5054576 counted 18: review H1).
    const r9 = many(9, [[NEW, 2000]]);
    assert.equal(r9.counts.mergerCandidates, 9);
    assert.ok(allGaps(r9, 9));
    assert.equal(many(9, [[NEW, 2000], [MID, 3000]]).counts.mergerCandidates, 9);
    // Nine, and sixteen (at MANY_INTO_ONE_SOURCES), into 2,500: searched, no subset fits: all computed, 200 each
    // (5054576 made the nine gaps, over its cap of 8: review H1).
    for (const n of [9, 16]) {
      const r = many(n, [[NEW, 2500]]);
      assert.equal(r.counts.mergerCandidates, 0, `${n}`);
      assert.ok(allComputed(r, n), `${n}`);
    }
    // Seventeen (over the plain search) into 2,500: the bounds cannot rule a fit out (total 17,000, the two smallest
    // 2,000); round 3 J1 searches it exactly by meet in the middle: no sum of 1,000s is 2,500, so all seventeen are
    // computed, 0 counted (5b9028c: not decidable, all gaps, 17). Thirty-three (over MANY_INTO_ONE_SOURCES_SPLIT, 32)
    // into 2,500: still not decidable: all gaps, counted 33. Seventeen into 50,000: the total is short, nothing can fit:
    // all computed.
    const r17 = many(17, [[NEW, 2500]]);
    assert.equal(r17.counts.mergerCandidates, 0);
    assert.ok(allComputed(r17, 17));
    const r33 = many(33, [[NEW, 2500]]);
    assert.equal(r33.counts.mergerCandidates, 33);
    assert.ok(allGaps(r33, 33));
    const r17b = many(17, [[NEW, 50000]]);
    assert.equal(r17b.counts.mergerCandidates, 0);
    assert.ok(allComputed(r17b, 17));
  });

  test('review H1: nine schemes into 50,000 and 58,000, where no subset can fit, stay computed (18,000)', () => {
    // The review's case: nine schemes, each 100 u bought for 10,000 and emptied for 12,000 (realised 2,000 each), switched
    // into two schemes for 50,000 and 58,000 the same day. Sums of 12,000s are 48,000 or 60,000, never 50,000 or 58,000:
    // an ordinary rebalancing. 5054576 made all nine gaps over its cap and counted 18.
    const nine = Array.from({ length: 9 }, (_, i) => `Sample Legacy ${i + 1} Fund - Growth`);
    const r = run([
      ...nine.flatMap((k) => [flow(A, k, [2019, 7, 1], 'Purchase', 100, -10000), flow(A, k, M, 'Switch Out', 120, 12000)]),
      flow(A, NEW, M, 'Switch In', 100, -50000), flow(A, FLEXI, M, 'Switch In', 100, -58000),
    ]);
    assert.equal(r.counts.mergerCandidates, 0);
    const total = nine.reduce((t, k) => t + lotsOf(r, k).reduce((s, x) => s + (v(x.realised) ?? NaN), 0), 0);
    near(total, 18000, 'nine gains');
  });

  test('review H2: on an ambiguous day, a receiving scheme one of the ambiguous sources could have made is a gap too', () => {
    // The review's case: Contra, Value and Midcap, each 100 u bought for 8,000 and emptied for 10,000 on 10 Nov 2023, into
    // Small Cap (20,000) and Flexi Cap (10,000). Any two fit Small Cap: all three sources are gaps (ambiguous). Flexi
    // Cap's 10,000 can be any one of them, merged into it: its switch in is a lot not known, so its later sale (100 u at
    // 120, 12,000 on 4 May 2026) is a successor gap. 5054576 computed it at 2,000.
    const r = run([
      ...[OLD, OLD2, MID].flatMap((k) => [flow(A, k, [2019, 7, 1], 'Purchase', 100, -8000), flow(A, k, M, 'Switch Out', 125, 10000)]),
      flow(A, NEW, M, 'Switch In', 100, -20000), flow(A, FLEXI, M, 'Switch In', 100, -10000),
      flow(A, FLEXI, [2026, 5, 4], 'Redemption', 120, 12000),
    ]);
    for (const k of [OLD, OLD2, MID]) assert.deepEqual(gapsOf(r, k), [['merger-candidate', 'switch-out']], k);
    assert.deepEqual(gapsOf(r, FLEXI), [['merger-candidate', 'successor']]);
    assert.equal(r.counts.mergerCandidates, 3);
  });

  test('review H2 on a not-decidable day: thirty-three sources into Small Cap 2,500 and Flexi Cap 1,000 (mutant H2c)', () => {
    // Thirty-three schemes, each 8 u bought for 800 and emptied for 1,000 on 10 Nov 2023, into Small Cap (2,500) and
    // Flexi Cap (1,000 = 10 u at 100). Over MANY_INTO_ONE_SOURCES_SPLIT (32; round 3 J1 searches up to it exactly, so the
    // case of 5b9028c, seventeen sources, is now decided: no fit) the bounds cannot rule a fit into Small Cap out, so its
    // sources are not decidable: ambiguous. Flexi Cap's 1,000 can be any one of them merged into it: its switch in is a
    // lot not known, and its later sale (10 u at 120, 1,200 on 4 May 2026) is a successor gap. Treating the not-decidable
    // fit as unambiguous would compute that sale at 200.
    const names = Array.from({ length: 33 }, (_, i) => `Sample Many ${i + 1} Fund - Growth`);
    const r = run([
      ...names.flatMap((k) => [flow(A, k, [2019, 7, 1], 'Purchase', 100, -800), flow(A, k, M, 'Switch Out', 125, 1000)]),
      flow(A, NEW, M, 'Switch In', 150, -2500), flow(A, FLEXI, M, 'Switch In', 100, -1000),
      flow(A, FLEXI, [2026, 5, 4], 'Redemption', 120, 1200),
    ]);
    assert.ok(names.every((k) => lotsOf(r, k).every((x) => x.gap === 'merger-candidate')));
    assert.deepEqual(gapsOf(r, FLEXI), [['merger-candidate', 'successor']]);
    assert.equal(r.counts.mergerCandidates, 33);
  });

  test('a subset is two or more sources: two emptied schemes of the same amount into one switch in stay computed', () => {
    // Contra and Value (100 u at 100 each) both switched out whole for 15,000 (at 150) on 10 Nov 2023, and Small Cap in
    // for 15,000. One into one fails (two possible partners), and no subset
    // of two or more sums to 15,000: an ordinary switch each, computed at 5,000 (a single source is never a subset).
    const r = run([
      flow(A, OLD, [2019, 7, 1], 'Purchase', 100, -10000), flow(A, OLD2, [2019, 7, 1], 'Purchase', 100, -10000),
      flow(A, OLD, M, 'Switch Out', 150, 15000), flow(A, OLD2, M, 'Switch Out', 150, 15000), flow(A, NEW, M, 'Switch In', 150, -15000),
    ]);
    assert.equal(r.counts.mergerCandidates, 0);
    assert.deepEqual([...lotsOf(r, OLD), ...lotsOf(r, OLD2)].map((x) => [x.gap, v(x.realised)]), [[null, 5000], [null, 5000]]);
  });
});

describe('tax round 3 (CHAT-012\'s Gate B of M7b and of round 2c): the merger search on the realised side', () => {
  const X = 'Sample Contra Fund - Regular Plan - Growth';
  const Y = 'Sample Value Fund - Regular Plan - Growth';
  const B = 'Sample Small Cap Fund - Regular Plan - Growth';
  const C = 'Sample Focused Fund - Regular Plan - Growth';
  const M = [2023, 11, 10] as const;
  const gapsOf = (r: DerivedRealised, name: string): Array<[string | null, string | null]> =>
    lotsOf(r, name).map((x) => [x.gap, x.mergerCandidate?.role ?? null]);

  test('P3: a source already paired one into one never joins a many-into-one subset (CHAT-012\'s mutant P3)', () => {
    // On 10 Nov 2023: Contra (100 u bought at 80, cost 8,000) switched out whole for 10,000 (at 100), and Focused in for
    // 10,000, the only switch in of that sum and Contra the only switch out of it: a one-into-one candidate. Value (50 u at
    // 80, cost 4,000) switched out whole for 5,000, and Small Cap in for 15,000 (100 u at 150), redeemed 4 May 2026 at
    // 180 (18,000). Contra is paired, so Small Cap's only possible source is Value, one scheme: no subset of two, and
    // no one-into-one pair either (5,000 against 15,000). Value is an ordinary switch, 5,000 - 4,000 = 1,000; Small Cap's
    // sale 18,000 - 15,000 = 3,000; one candidate (Contra). With the paired source let in (mutant P3) Contra and Value
    // would fit Small Cap's 15,000: Value and Small Cap's sale gaps, and 3 counted.
    const r = run([
      flow(A, X, [2019, 7, 1], 'Purchase', 80, -8000), flow(A, Y, [2019, 7, 1], 'Purchase', 80, -4000),
      flow(A, X, M, 'Switch Out', 100, 10000), flow(A, C, M, 'Switch In', 100, -10000),
      flow(A, Y, M, 'Switch Out', 100, 5000), flow(A, B, M, 'Switch In', 150, -15000),
      flow(A, B, [2026, 5, 4], 'Redemption', 180, 18000),
    ]);
    assert.deepEqual(gapsOf(r, X), [['merger-candidate', 'switch-out']]);
    // Contra's partner is Focused (one key), never Small Cap.
    const partners = lotsOf(r, X)[0]!.mergerCandidate!.partnerKeys;
    assert.equal(partners.length, 1);
    assert.notEqual(partners[0], lotsOf(r, B)[0]!.instrumentKey);
    assert.deepEqual(lotsOf(r, Y).map((x) => [x.gap, v(x.realised)]), [[null, 1000]]);
    assert.deepEqual(lotsOf(r, B).map((x) => [x.gap, v(x.realised)]), [[null, 3000]]);
    assert.equal(r.counts.mergerCandidates, 1);
  });

  const names = (n: number): string[] => Array.from({ length: n }, (_, i) => `Sample Legacy ${i + 1} Fund - Growth`);
  test('J1, the financial review\'s case: 17 schemes of 12,000 into 1,00,000 and 1,04,000 stay computed at 34,000', () => {
    // Seventeen schemes, each 100 u bought 1 Jul 2019 for 10,000 and emptied on 10 Nov 2023 for 12,000 (realised 2,000
    // each), into Small Cap (1,00,000) and Focused (1,04,000). Sums of 12,000s are multiples of 12,000: 1,00,000 is 8.33
    // and 1,04,000 8.67 of them, so no subset fits either; an ordinary rebalancing. Over 16 sources 5b9028c could not
    // decide it (both bounds pass) and made all seventeen gaps, hiding 34,000; the exact search computes 17 x 2,000.
    const r = run([
      ...names(17).flatMap((k) => [flow(A, k, [2019, 7, 1], 'Purchase', 100, -10000), flow(A, k, M, 'Switch Out', 120, 12000)]),
      flow(A, B, M, 'Switch In', 100, -100000), flow(A, C, M, 'Switch In', 100, -104000),
    ]);
    assert.equal(r.counts.mergerCandidates, 0);
    assert.ok(names(17).every((k) => lotsOf(r, k).every((x) => x.gap === null)));
    near(names(17).reduce((t, k) => t + lotsOf(r, k).reduce((s, x) => s + (v(x.realised) ?? NaN), 0), 0), 34000, 'seventeen gains');
  });

  test('J1: over 16 sources a fit is still found exactly: a unique pair is a candidate alone; many fits stay all gaps', () => {
    // Sixteen schemes of 1,000 (8 u bought for 800) plus Contra emptied for 3,333 and Value for 4,444 (each 10 u bought for
    // 2,000), all on 10 Nov 2023, into Small Cap for 7,777. The only subset that sums to 7,777 within Rs 1 is Contra and
    // Value (3,333 + 4 x 1,000 = 7,333; 4,444 + 3 x 1,000 = 7,444): those two are the candidate's, 2 counted, and the
    // sixteen stay computed at 200 each (5b9028c: not decidable, all eighteen gaps).
    const r = run([
      ...names(16).flatMap((k) => [flow(A, k, [2019, 7, 1], 'Purchase', 100, -800), flow(A, k, M, 'Switch Out', 125, 1000)]),
      flow(A, X, [2019, 7, 1], 'Purchase', 200, -2000), flow(A, X, M, 'Switch Out', 333.3, 3333),
      flow(A, Y, [2019, 7, 1], 'Purchase', 200, -2000), flow(A, Y, M, 'Switch Out', 444.4, 4444),
      flow(A, B, M, 'Switch In', 100, -7777),
    ]);
    assert.equal(r.counts.mergerCandidates, 2);
    assert.deepEqual(gapsOf(r, X), [['merger-candidate', 'switch-out']]);
    assert.deepEqual(gapsOf(r, Y), [['merger-candidate', 'switch-out']]);
    assert.ok(names(16).every((k) => lotsOf(r, k).every((x) => x.gap === null && Math.abs(v(x.realised)! - 200) < 0.01)));
    // Eighteen schemes of 1,000 into 2,000: any two fit (153 ways): ambiguous, all eighteen gaps, 18 counted.
    const many = run([
      ...names(18).flatMap((k) => [flow(A, k, [2019, 7, 1], 'Purchase', 100, -800), flow(A, k, M, 'Switch Out', 125, 1000)]),
      flow(A, B, M, 'Switch In', 100, -2000),
    ]);
    assert.equal(many.counts.mergerCandidates, 18);
    assert.ok(names(18).every((k) => lotsOf(many, k).every((x) => x.gap === 'merger-candidate')));
  });

  test('J1: the exact search over 16 sources agrees with every subset tried one by one (synthetic oracle)', () => {
    // An independent oracle: every subset of the sources left (those not above the target), one by one, with the reader's
    // tolerance (Rs 1 or 0.01%, the larger). Deterministic pseudo-random cases of 17 and 18 sources, targets made from two
    // or three of the amounts (with and without a half-rupee step) or arbitrary.
    const same = (x: number, y: number): boolean => Math.abs(x - y) <= Math.max(1, Math.max(x, y) * 0.0001);
    let seed = 11;
    const rnd = (): number => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
    const oracle = (avail: Array<[string, number]>, target: number, minSize: number): { chosen: string; ambiguous: boolean } => {
      const left = avail.filter(([, x]) => x <= target || same(x, target));
      const chosen = new Set<string>(); let fits = 0;
      for (let mask = 1; mask < 1 << left.length; mask++) {
        let n = 0; let s = 0;
        for (let i = 0; i < left.length; i++) if (mask & (1 << i)) { n++; s += left[i]![1]; }
        if (n >= minSize && same(s, target)) { fits++; for (let i = 0; i < left.length; i++) if (mask & (1 << i)) chosen.add(left[i]![0]); }
      }
      return { chosen: [...chosen].sort().join(','), ambiguous: fits > 1 };
    };
    const subsetsFitting = (lotsMod as { subsetsFitting?: typeof import('../../../app/src/engine/tax/lots.ts').subsetsFitting }).subsetsFitting!;
    let withFit = 0; let unique = 0;
    for (let c = 0; c < 16; c++) {
      const n = 17 + (c % 2);
      const pool = [1000, 1500, 2000, 2500, 777, 4321];
      const avail = Array.from({ length: n }, (_, i): [string, number] => [`s${i}`, rnd() < 0.6 ? pool[Math.floor(rnd() * pool.length)]! : Math.round(rnd() * 20000 + 100)]);
      const pick = (): number => avail[Math.floor(rnd() * n)]![1];
      const target = rnd() < 0.75 ? pick() + pick() + (rnd() < 0.4 ? pick() : 0) + (rnd() < 0.3 ? 0.5 : 0) : Math.round(rnd() * 40000);
      for (const minSize of [1, 2]) {
        const want = oracle(avail, target, minSize);
        const got = subsetsFitting(avail, target, minSize, same);
        assert.equal([...got.chosen].sort().join(','), want.chosen, `case ${c} minSize ${minSize} target ${target}`);
        assert.equal(got.ambiguous, want.ambiguous, `case ${c} minSize ${minSize} ambiguous`);
        if (want.chosen) withFit++;
        if (want.chosen && !want.ambiguous) unique++;
      }
    }
    // The cases exercise both answers (a fit and none) as well as a unique fit.
    assert.ok(withFit > 4 && withFit < 32 && unique > 0, `${withFit} with a fit, ${unique} unique`);
  });

  test('round 2c L2: at the successor reset the rounding left in the ledger is cleared, so no dust lot is computed', () => {
    // Contra (100 u at 100) merged into Small Cap on 10 Nov 2023 (15,000 at 150 = 100 u, a one-into-one candidate). Small
    // Cap redeemed 1 Jun 2024 for 16,000 at 160.0000333: 99.9999792 u, leaving 0.0000208 u, within UNITS_TOLERANCE, so the
    // successor mark ends (a gap lot). A fresh Purchase 1 Jan 2025 of 50 u at 200 and its Redemption 1 Jun 2025 of 50 u at
    // 220 (11,000): one lot of 50 u, realised 1,000, bought 1 Jan 2025. Before round 3 the 0.0000208 u of the switch in
    // (at 150) were sold first: a dust lot of about Rs 0.0015, computed, beside a lot of 49.9999792 u.
    const r = run([
      flow(A, X, [2019, 7, 1], 'Purchase', 100, -10000), flow(A, X, M, 'Switch Out', 150, 15000),
      flow(A, B, M, 'Switch In', 150, -15000), flow(A, B, [2024, 6, 1], 'Redemption', 16000 / 99.9999792, 16000),
      flow(A, B, [2025, 1, 1], 'Purchase', 200, -10000), flow(A, B, [2025, 6, 1], 'Redemption', 220, 11000),
    ]);
    const nb = lotsOf(r, B);
    assert.deepEqual(nb.map((x) => [x.gap, x.mergerCandidate?.role ?? null]), [['merger-candidate', 'successor'], [null, null]]);
    near(v(nb[1]!.units), 50, 'units'); near(v(nb[1]!.realised), 1000, 'realised');
    assert.equal(v(nb[1]!.purchaseDate), day(2025, 1, 1));
  });
});

// Round 7b, the owner's answer of 3 Dec 2026 on Q-T5 ("Yes to all three": the export writes a merger on the same day, one
// row per folio, price and amount always filled). A one-into-one candidate whose rows meet all three is computed as a
// merger: no lot on the switch out, the source's lots carried into the scheme switched into with their purchase dates
// and cost. One or two of the three: a gap as before.
describe('round 7b Q-T5: a merger written as the export writes one is computed, cost and purchase dates carried over', () => {
  const OLD = 'Sample Contra Fund - Regular Plan - Growth';
  const NEW = 'Sample Small Cap Fund - Regular Plan - Growth';
  const BOOK = [hold(A, OLD, 'Contra Fund', 0.0001, 0.01, 0.01), hold(A, NEW, 'Small Cap Fund', 200, 10000, 18000)];
  // Round 7b fix (B-1): the merger computation is reached only by the analyst's answer "merger" for the candidate; every
  // case below answers "merger" to each candidate in the pattern (before the fix: no answer was needed).
  const asMerger = (rows: Cell[][], book: BookRow[] = []): DerivedRealised => {
    const qs = run(rows, book).switchQuestions;
    return run(rows, book, { switchAnswers: qs.map((q) => ({ candidateKey: q.candidateKey, answer: 'merger' as const })) });
  };
  /**
   * Contra: Purchase 1 Jul 2019 100 u at 100 (cost 10,000), folio F1. 10 Nov 2023: Switch Out 15,000 at 150 (100 u),
   * Small Cap Switch In 15,000 at 75 (200 u), both folio F1. 4 May 2026: Small Cap Redemption of `sold` units at 90.
   * Carried: 200 u at 10,000 / 200 = 50 a unit, dated 1 Jul 2019.
   */
  const book = (o: { bought?: [number, number, number]; outFolio?: string; inPx?: number | null; when?: [number, number, number]; sold?: number; extra?: Cell[][] } = {}): Cell[][] => {
    const when = o.when ?? [2023, 11, 10];
    const sold = o.sold ?? 200;
    return [
      flow(A, OLD, o.bought ?? [2019, 7, 1], 'Purchase', 100, -10000, { folio: 'F1' }),
      flow(A, OLD, when, 'Switch Out', 150, 15000, { folio: o.outFolio ?? 'F1' }),
      flow(A, NEW, when, 'Switch In', o.inPx === undefined ? 75 : o.inPx, -15000, { folio: 'F1' }),
      ...(o.extra ?? []),
      flow(A, NEW, [2026, 5, 4], 'Redemption', 90, sold * 90, { folio: 'F1' }),
    ];
  };
  test('all three met: no lot on the switch out; the sale of 200 u gains 18,000 - 10,000 = 8,000, long term from 1 Jul 2019', () => {
    const r = asMerger(book(), BOOK);
    assert.deepEqual(lotsOf(r, OLD), [], 'the switch out is not a sale');
    const l = lotsOf(r, NEW);
    assert.equal(l.length, 1);
    assert.equal(l[0]!.gap, null);
    near(v(l[0]!.units), 200, 'units'); near(v(l[0]!.saleValue), 18000, 'sale'); near(v(l[0]!.purchaseValue), 10000, 'cost carried');
    near(v(l[0]!.realised), 8000, 'gain');
    assert.equal(v(l[0]!.purchaseDate), day(2019, 7, 1));
    assert.ok(l[0]!.term.kind === 'value' && l[0]!.term.v === 'long', JSON.stringify(l[0]!.term));
    assert.equal(r.counts.mergerCandidates, 1); assert.equal(r.counts.mergersComputed, 1);
    assert.match(r.issues.find((i) => i.ruleId === 'tax.derived-mergers-computed')!.message, /^1 switch pair that looks like a scheme merger is computed as a merger, as the analyst answered/);
    assert.ok(!r.issues.some((i) => i.ruleId === 'tax.derived-merger-candidates' || i.ruleId === 'tax.derived-gaps'));
  });
  test('a part sold: 50 u at 90 = 4,500 against 50 u x 50 = 2,500 carried: gain 2,000', () => {
    const l = lotsOf(asMerger(book({ sold: 50 }), BOOK), NEW);
    assert.equal(l.length, 1);
    near(v(l[0]!.purchaseValue), 2500, 'cost'); near(v(l[0]!.realised), 2000, 'gain');
  });
  test('one or two of the three, or outside the conditions: the gap as before', () => {
    const gapOld = (r: DerivedRealised, w: string): void => {
      const o = lotsOf(r, OLD);
      assert.ok(o.length > 0 && o.every((x) => x.gap === 'merger-candidate'), w);
      assert.deepEqual(lotsOf(r, NEW).map((x) => [x.gap, x.mergerCandidate?.role]), [['merger-candidate', 'successor']], w);
      assert.equal(r.counts.mergersComputed, 0, w);
    };
    // No folio on the switch out (one row per folio not shown).
    gapOld(asMerger(book({ outFolio: '' }), BOOK), 'blank folio');
    // The switch out written as two rows of one folio (9,000 and 6,000, both F1): one row per folio not met.
    gapOld(asMerger([
      flow(A, OLD, [2019, 7, 1], 'Purchase', 100, -10000, { folio: 'F1' }),
      flow(A, OLD, [2023, 11, 10], 'Switch Out', 150, 9000, { folio: 'F1' }), flow(A, OLD, [2023, 11, 10], 'Switch Out', 150, 6000, { folio: 'F1' }),
      flow(A, NEW, [2023, 11, 10], 'Switch In', 75, -15000, { folio: 'F1' }),
      flow(A, NEW, [2026, 5, 4], 'Redemption', 90, 18000, { folio: 'F1' }),
    ], BOOK), 'two rows in one folio');
    // Before the TR-5 (b) date gate (1 Apr 2016): 10 Nov 2015.
    gapOld(asMerger(book({ bought: [2014, 7, 1], when: [2015, 11, 10] }), BOOK), 'before 1 Apr 2016');
    // Control: the same book bought 2014 and merged 1 Apr 2016 (on the gate) is computed.
    assert.equal(asMerger(book({ bought: [2014, 7, 1], when: [2016, 4, 1] }), BOOK).counts.mergersComputed, 1, 'on the gate');
    // The scheme's class not known (no base-file holding): not computed.
    gapOld(asMerger(book()), 'class not known');
    // Small Cap held units before the merger day: not computed.
    gapOld(asMerger(book({ extra: [] }).toSpliced(1, 0, flow(A, NEW, [2022, 1, 3], 'Purchase', 60, -600, { folio: 'F1' })), BOOK), 'successor held units');
  });
  test('mergerExportPattern reads each of the three facts on its own', () => {
    const rows = (cells: Cell[][]) => irrImport(cells, xlsx).fund;
    const ok = rows([flow(A, OLD, [2023, 11, 10], 'Switch Out', 150, 15000, { folio: 'F1' }), flow(A, NEW, [2023, 11, 10], 'Switch In', 75, -15000, { folio: 'F1' })]);
    assert.deepEqual(realisedIrr.mergerExportPattern(ok), { sameDay: true, onePerFolio: true, filled: true });
    const nextDay = rows([flow(A, OLD, [2023, 11, 10], 'Switch Out', 150, 15000, { folio: 'F1' }), flow(A, NEW, [2023, 11, 11], 'Switch In', 75, -15000, { folio: 'F1' })]);
    assert.deepEqual(realisedIrr.mergerExportPattern(nextDay), { sameDay: false, onePerFolio: true, filled: true });
    const noPrice = rows([flow(A, OLD, [2023, 11, 10], 'Switch Out', 150, 15000, { folio: 'F1' }), flow(A, NEW, [2023, 11, 10], 'Switch In', null, -15000, { folio: 'F1' })]);
    assert.deepEqual(realisedIrr.mergerExportPattern(noPrice), { sameDay: true, onePerFolio: true, filled: false });
    const twoFolios = rows([flow(A, OLD, [2023, 11, 10], 'Switch Out', 150, 9000, { folio: 'F1' }), flow(A, OLD, [2023, 11, 10], 'Switch Out', 150, 6000, { folio: 'F2' })]);
    assert.equal(realisedIrr.mergerExportPattern(twoFolios).onePerFolio, true);
  });
});

// Round 7b fix (the Gate B review of 8a423cf, B-1): the owner's answer to Q-T5 says how the IRR export WRITES a merger,
// not that every switch written that way is one: an ordinary full switch of one fund into another on one day matches the
// same pattern. Without the analyst's answer for that candidate (TaxInputs.switchAnswers, contracts-4 C4-6), its lots are
// not computed and the year is not complete, with a reason naming the pattern; "merger" carries cost and dates over
// (TR-5), "switch" computes ordinary switches.
describe('round 7b fix: a candidate in the merger pattern is computed only by the analyst\'s answer (merger or switch)', () => {
  const OLD = 'Sample Contra Fund - Regular Plan - Growth';
  const NEW = 'Sample Small Cap Fund - Regular Plan - Growth';
  const LARGE = 'Sample Large Cap Fund - Regular Plan - Growth';
  const BOOK = [hold(A, OLD, 'Contra Fund', 0.0001, 0.01, 0.01), hold(A, NEW, 'Small Cap Fund', 200, 10000, 18000), hold(A, LARGE, 'Large Cap Fund', 0.0001, 0.01, 0.01)];
  /**
   * The reviewer's case. Contra 100 u at 100 (1 Jul 2019, cost 10,000), folio F1; 10 Nov 2023 Switch Out 15,000 at 150
   * (100 u) into Small Cap 15,000 at 75 (200 u), folio F1. Large Cap 100 u bought 1 Jul 2019 at 100, redeemed
   * 15 Jan 2024 at 120: 12,000 - 10,000 = 2,000. FY 2023-24: merger 2,000 (the switch out is no sale); switch
   * 15,000 - 10,000 = 5,000 on the Contra switch out, plus 2,000 = 7,000; unanswered: Contra not computed, so 2,000 PARTIAL.
   */
  const ROWS: Cell[][] = [
    flow(A, OLD, [2019, 7, 1], 'Purchase', 100, -10000, { folio: 'F1' }),
    flow(A, LARGE, [2019, 7, 1], 'Purchase', 100, -10000, { folio: 'F2' }),
    flow(A, OLD, [2023, 11, 10], 'Switch Out', 150, 15000, { folio: 'F1' }),
    flow(A, NEW, [2023, 11, 10], 'Switch In', 75, -15000, { folio: 'F1' }),
    flow(A, LARGE, [2024, 1, 15], 'Redemption', 120, 12000, { folio: 'F2' }),
  ];
  const fyTotal = (r: DerivedRealised, fy: number): Value<number> => realisedForYear(fy, { ...r, baseClients: null }, null).total;
  const keyOf = (r: DerivedRealised): string => {
    assert.equal(r.switchQuestions.length, 1, 'one question');
    return r.switchQuestions[0]!.candidateKey;
  };
  const answered = (answer: 'merger' | 'switch'): DerivedRealised => {
    const key = keyOf(run(ROWS, BOOK));
    return run(ROWS, BOOK, { switchAnswers: [{ candidateKey: key, answer }] });
  };
  test('unanswered: the Contra switch out not computed, FY 2023-24 not complete (2,000 PARTIAL), the reason names the pattern', () => {
    const r = run(ROWS, BOOK);
    const t = fyTotal(r, 2023);
    assert.ok(t.kind === 'value' && t.v === 2000 && t.coverage !== undefined && t.coverage < 1, JSON.stringify(t));
    const o = lotsOf(r, OLD);
    assert.equal(o.length, 1);
    assert.equal(o[0]!.gap, 'merger-candidate');
    assert.ok(o[0]!.realised.kind === 'missing');
    assert.match((o[0]!.realised as { reason: string }).reason, /match the pattern the IRR export uses for a merger.*cannot be told from an ordinary switch.*the dashboard has not chosen/);
    assert.equal(r.counts.mergersComputed, 0);
    assert.deepEqual(r.switchQuestions.map((q) => [q.answer, q.applied, q.schemeNames.length]), [[null, false, 2]]);
    const w = r.issues.find((i) => i.ruleId === 'tax.derived-merger-or-switch')!;
    assert.equal(w.severity, 'Warning'); assert.equal(w.count, 1);
    assert.match(w.message, /cannot be told from an ordinary switch/);
    assert.doesNotMatch(w.message, /Sample|\d{3,}/);
    assert.ok(!r.issues.some((i) => i.ruleId === 'tax.derived-mergers-computed'));
  });
  test('answered "merger": no lot on the switch out, cost and date carried; FY 2023-24 complete 2,000', () => {
    const r = answered('merger');
    assert.deepEqual(lotsOf(r, OLD), []);
    const t = fyTotal(r, 2023);
    assert.ok(t.kind === 'value' && t.v === 2000 && t.coverage === undefined, JSON.stringify(t));
    assert.equal(r.counts.mergersComputed, 1);
    assert.deepEqual(r.switchQuestions.map((q) => [q.answer, q.applied]), [['merger', true]]);
    assert.ok(r.issues.some((i) => i.ruleId === 'tax.derived-mergers-computed'));
    assert.ok(!r.issues.some((i) => i.ruleId === 'tax.derived-merger-or-switch' || i.ruleId === 'tax.derived-gaps'));
  });
  test('answered "switch": the Contra switch out is a sale, 15,000 - 10,000 = 5,000; FY 2023-24 complete 7,000', () => {
    const r = answered('switch');
    const o = lotsOf(r, OLD);
    assert.deepEqual(o.map((x) => [x.gap, v(x.realised)]), [[null, 5000]]);
    const t = fyTotal(r, 2023);
    assert.ok(t.kind === 'value' && t.v === 7000 && t.coverage === undefined, JSON.stringify(t));
    assert.equal(r.counts.mergersComputed, 0);
    assert.deepEqual(r.switchQuestions.map((q) => [q.answer, q.applied]), [['switch', true]]);
    assert.ok(!r.issues.some((i) => i.ruleId === 'tax.derived-merger-or-switch' || i.ruleId === 'tax.derived-gaps'));
  });
  test('an answer for another candidate key is never applied: unanswered as before, and a Warning in counts', () => {
    const r = run(ROWS, BOOK, { switchAnswers: [{ candidateKey: 'not a candidate', answer: 'switch' }] });
    assert.equal(lotsOf(r, OLD)[0]!.gap, 'merger-candidate');
    const w = r.issues.find((i) => i.ruleId === 'tax.switch-answer-unmatched')!;
    assert.equal(w.count, 1);
  });
  // Round 7c (follow-up 1 of the Gate B review of 97aa40a): an answer value that is neither "merger" nor "switch"
  // (here "Switch", a different capital) is never applied; it is counted under switch-answer-not-applied, with its Warning.
  test('a misspelt answer value ("Switch") is not applied: a gap as unanswered, counted under switch-answer-not-applied', () => {
    const key = keyOf(run(ROWS, BOOK));
    const bad = [{ candidateKey: key, answer: 'Switch' }] as unknown as Array<{ candidateKey: string; answer: 'merger' | 'switch' }>;
    const r = run(ROWS, BOOK, { switchAnswers: bad });
    assert.equal(lotsOf(r, OLD)[0]!.gap, 'merger-candidate');
    const t = fyTotal(r, 2023);
    assert.ok(t.kind === 'value' && t.v === 2000 && t.coverage !== undefined && t.coverage < 1, JSON.stringify(t));
    assert.equal(r.counts.switchAnswersNotApplied, 1);
    assert.equal(r.counts.switchAnswersUnmatched, 0);
    assert.deepEqual(r.switchQuestions.map((q) => [q.answer, q.applied]), [[null, false]]);
    const w = r.issues.find((i) => i.ruleId === 'tax.switch-answer-not-applied')!;
    assert.equal(w.severity, 'Warning'); assert.equal(w.count, 1);
    assert.match(w.message, /an answer value other than "merger" or "switch"/);
    // A misspelt value next to a valid one for the same key: neither is applied (one count).
    const both = run(ROWS, BOOK, { switchAnswers: [...bad, { candidateKey: key, answer: 'switch' }] });
    assert.equal(lotsOf(both, OLD)[0]!.gap, 'merger-candidate');
    assert.equal(both.counts.switchAnswersNotApplied, 1);
  });
  test('the candidate key holds the client, the day and the scheme names only (no amount, no folio)', () => {
    const k = keyOf(run(ROWS, BOOK));
    assert.equal(k, realisedIrr.switchCandidateKey(r0ClientId(), day(2023, 11, 10), [NEW, OLD]));
    assert.doesNotMatch(k, /15000|F1/);
  });
  const r0ClientId = () => run(ROWS, BOOK).lots[0]!.clientId!;
});

// Round 8a (W-41): the owner's merger-or-switch rule of 4 Dec 2026 decides a candidate in the export's merger pattern
// from the scheme facts the caller passes (DeriveOptions.schemeFactsOf, by scheme key): a name change of one scheme, plan
// and option is a merger (a); another plan or option of the same scheme is a switch (b); the same fund house and exactly
// the same category, not a many-fund category, is a merger (c); the same house and a many-fund or a different category is
// a switch (d); two fund houses: a merger only with the analyst's takeover mark (answer "merger"), else a switch (e);
// anything the facts cannot classify is not computed, with the reason naming what is missing (f). The reviewer's family:
// a merger 2,000 complete, a switch 7,000 complete, not computed 2,000 PARTIAL.
describe('round 8a: the owner\'s merger-or-switch rule decides a candidate in the merger pattern from the scheme facts', () => {
  const OLD = 'Sample Contra Fund - Regular Plan - Growth';
  const NEW = 'Sample Small Cap Fund - Regular Plan - Growth';
  const LARGE = 'Sample Large Cap Fund - Regular Plan - Growth';
  const BOOK = [hold(A, OLD, 'Contra Fund', 0.0001, 0.01, 0.01), hold(A, NEW, 'Small Cap Fund', 200, 10000, 18000), hold(A, LARGE, 'Large Cap Fund', 0.0001, 0.01, 0.01)];
  const ROWS: Cell[][] = [
    flow(A, OLD, [2019, 7, 1], 'Purchase', 100, -10000, { folio: 'F1' }),
    flow(A, LARGE, [2019, 7, 1], 'Purchase', 100, -10000, { folio: 'F2' }),
    flow(A, OLD, [2023, 11, 10], 'Switch Out', 150, 15000, { folio: 'F1' }),
    flow(A, NEW, [2023, 11, 10], 'Switch In', 75, -15000, { folio: 'F1' }),
    flow(A, LARGE, [2024, 1, 15], 'Redemption', 120, 12000, { folio: 'F2' }),
  ];
  type Facts = NonNullable<ReturnType<NonNullable<DeriveOptions['schemeFactsOf']>>>;
  // Round 8a fix (B-1): `manyFund` is the caller's fact (false here unless a test says otherwise).
  const F = (fundHouse: string | null, category: string | null, schemeId: string | null, plan: string | null = 'Regular', option: string | null = 'Growth',
    manyFund: boolean | null = false): Facts => ({ fundHouse, category, schemeId, plan, option, manyFund });
  /** A lookup by scheme key (the normalised scheme name) over the two schemes of the candidate. */
  const facts = (old: Facts | null, nw: Facts | null): DeriveOptions['schemeFactsOf'] => {
    const m = new Map<string, Facts | null>([[OLD.toLowerCase(), old], [NEW.toLowerCase(), nw]]);
    return (k: string) => m.get(k) ?? null;
  };
  const fyTotal = (r: DerivedRealised): Value<number> => realisedForYear(2023, { ...r, baseClients: null }, null).total;
  const complete = (r: DerivedRealised, want: number): void => {
    const t = fyTotal(r);
    assert.ok(t.kind === 'value' && t.v === want && t.coverage === undefined, JSON.stringify(t));
  };
  const partial = (r: DerivedRealised, want: number): void => {
    const t = fyTotal(r);
    assert.ok(t.kind === 'value' && t.v === want && t.coverage !== undefined && t.coverage < 1, JSON.stringify(t));
  };
  const ruleOf = (r: DerivedRealised) => {
    assert.equal(r.switchQuestions.length, 1, 'one question');
    const q = r.switchQuestions[0]!;
    assert.ok(q.rule !== undefined, 'the rule decision is on the question');
    return q.rule!;
  };
  const KEY = (): string => run(ROWS, BOOK).switchQuestions[0]!.candidateKey;
  const withRule = (old: Facts | null, nw: Facts | null, answer?: 'merger' | 'switch'): DerivedRealised =>
    run(ROWS, BOOK, { schemeFactsOf: facts(old, nw), switchAnswers: answer ? [{ candidateKey: KEY(), answer }] : [] });

  test('a: the same scheme, plan and option under two names (a name change): MERGER, 2,000 complete', () => {
    const r = withRule(F('Sample', 'Contra', 'S-1'), F('Sample', 'Contra', 'S-1'));
    complete(r, 2000);
    assert.deepEqual(lotsOf(r, OLD), []);
    const d = ruleOf(r);
    assert.deepEqual([d.decision, d.ruleCase, d.analystMarkUsed, d.answerOverrode], ['merger', 'a', false, false]);
    assert.deepEqual(d.sources.map((s) => [s.fundHouse, s.category]), [['Sample', 'Contra']]);
    assert.deepEqual([d.into.fundHouse, d.into.category], ['Sample', 'Contra']);
    assert.equal(r.counts.mergersComputed, 1);
    assert.equal(r.counts.mergersByRule, 1);
    assert.deepEqual(r.switchQuestions.map((q) => [q.answer, q.applied]), [[null, true]]);
    assert.ok(r.issues.some((i) => i.ruleId === 'tax.derived-mergers-by-rule'));
    assert.ok(!r.issues.some((i) => i.ruleId === 'tax.derived-mergers-computed' || i.ruleId === 'tax.derived-merger-or-switch'));
  });
  test('b: the same scheme, another plan (regular to direct) or option (IDCW to growth): SWITCH, 7,000 complete', () => {
    for (const [p, o] of [['Direct', 'Growth'], ['Regular', 'IDCW']] as const) {
      const r = withRule(F('Sample', 'Contra', 'S-1'), F('Sample', 'Contra', 'S-1', p, o));
      complete(r, 7000);
      assert.deepEqual(lotsOf(r, OLD).map((x) => [x.gap, v(x.realised)]), [[null, 5000]]);
      const d = ruleOf(r);
      assert.deepEqual([d.decision, d.ruleCase], ['switch', 'b']);
      assert.equal(r.counts.switchesByRule, 1);
      assert.equal(r.counts.switchesAnswered, 0);
      assert.ok(r.issues.some((i) => i.ruleId === 'tax.derived-switches-by-rule'));
    }
  });
  test('c: the same fund house, another scheme, exactly the same category: MERGER, 2,000 complete', () => {
    const r = withRule(F('Sample', 'Large Cap Fund', 'S-1'), F('Sample', 'Large Cap Fund', 'S-2'));
    complete(r, 2000);
    const d = ruleOf(r);
    assert.deepEqual([d.decision, d.ruleCase], ['merger', 'c']);
    // Round 8b (ruling A): the many-fund kinds are the owner's, so no default mark.
    assert.deepEqual(d.defaultsUsed, []);
  });
  // Round 8a fix (B-2) left this not computed; round 8b (the owner's ruling "Treat it as a switch (Recommended)"): a plan
  // or option change is always a sale, also when the scheme changes with it: SWITCH (case b), 7,000 complete.
  test('b, 8b: another scheme of the same house and category, and the plan or option changes too: SWITCH, 7,000 complete', () => {
    for (const [p, o] of [['Direct', 'Growth'], ['Regular', 'IDCW']] as const) {
      const r = withRule(F('Sample', 'Large Cap Fund', 'S-1'), F('Sample', 'Large Cap Fund', 'S-2', p, o));
      complete(r, 7000);
      const d = ruleOf(r);
      assert.deepEqual([d.decision, d.ruleCase, d.reason], ['switch', 'b', null], `${p} ${o}`);
    }
    // Plan or option not known on a pair of two schemes: not computed too (never a merger by default).
    const n = withRule(F('Sample', 'Large Cap Fund', 'S-1', null), F('Sample', 'Large Cap Fund', 'S-2'));
    assert.deepEqual([ruleOf(n).decision, ruleOf(n).ruleCase], ['not-computed', 'f']);
    assert.match(ruleOf(n).reason ?? '', /plan or option not known for "Sample Contra Fund/);
    partial(n, 2000);
    // A many-fund scheme whose plan changes too: a switch (round 8b: the plan change decides it first, case b).
    const m = withRule(F('Sample', 'Index', 'S-1', 'Regular', 'Growth', true), F('Sample', 'Index', 'S-2', 'Direct'));
    assert.deepEqual([ruleOf(m).decision, ruleOf(m).ruleCase], ['switch', 'b']);
    complete(m, 7000);
  });
  // Round 8a fix (F-1): cases a and b also need the same fund house; never a merger by the scheme identity alone.
  test('f, F-1: one scheme identity under two fund houses, or the fund house not known: NOT COMPUTED, 2,000 PARTIAL', () => {
    const two = withRule(F('Sample', 'Contra', 'S-1'), F('Other', 'Contra', 'S-1'));
    assert.deepEqual([ruleOf(two).decision, ruleOf(two).ruleCase], ['not-computed', 'f']);
    assert.match(ruleOf(two).reason ?? '', /scheme identity .*two fund houses/);
    partial(two, 2000);
    const unknown = withRule(F(null, 'Contra', 'S-1'), F('Sample', 'Contra', 'S-1'));
    assert.deepEqual([ruleOf(unknown).decision, ruleOf(unknown).ruleCase], ['not-computed', 'f']);
    assert.match(ruleOf(unknown).reason ?? '', /fund house not known for "Sample Contra Fund/);
    partial(unknown, 2000);
  });
  test('c, spelling: a category differing only in case and spaces is the same; any other difference is another category (d)', () => {
    const same = withRule(F('Sample', 'Small cap Fund', 'S-1'), F('Sample', ' Small  Cap Fund', 'S-2'));
    assert.deepEqual([ruleOf(same).decision, ruleOf(same).ruleCase], ['merger', 'c']);
    complete(same, 2000);
    const other = withRule(F('Sample', 'Large Cap', 'S-1'), F('Sample', 'Large Cap Fund', 'S-2'));
    assert.deepEqual([ruleOf(other).decision, ruleOf(other).ruleCase], ['switch', 'd']);
    complete(other, 7000);
    // Round 8a fix (F-2): "another category as written" is a default awaiting the owner, marked on the decision.
    assert.ok(ruleOf(other).defaultsUsed.includes('category-as-written'));
    assert.ok(!ruleOf(same).defaultsUsed.includes('category-as-written'));
  });
  test('d: the same fund house and a different category (Large Cap into Flexi Cap): SWITCH, 7,000 complete', () => {
    const r = withRule(F('Sample', 'Large Cap Fund', 'S-1'), F('Sample', 'Flexi Cap Fund', 'S-2'));
    complete(r, 7000);
    assert.deepEqual([ruleOf(r).decision, ruleOf(r).ruleCase], ['switch', 'd']);
  });
  // Round 8a fix (B-1, the Gate B review of 40e047a): the many-fund test is the caller's fact `manyFund`, never a list of
  // category labels (the reviewer's case: same house, both "Debt Oriented34", index funds, came out a merger).
  test('d, B-1: either side flagged many-fund (manyFund true): SWITCH, 7,000 complete, whatever the category label', () => {
    for (const cat of ['Debt Oriented34', 'Debt', 'Gold', 'Large Cap Fund']) {
      for (const [mo, mn] of [[true, true], [true, false], [false, true], [true, null], [null, true]] as const) {
        const r = withRule(F('Sample', cat, 'S-1', 'Regular', 'Growth', mo), F('Sample', cat, 'S-2', 'Regular', 'Growth', mn));
        complete(r, 7000);
        const d = ruleOf(r);
        assert.deepEqual([d.decision, d.ruleCase], ['switch', 'd'], `${cat} ${mo} ${mn}`);
        assert.deepEqual(d.defaultsUsed, [], cat); // round 8b (ruling A): no default mark
      }
    }
    // No label list in the engine: a "Sector" label with both sides false is a merger (c).
    const r = withRule(F('Sample', 'Sector', 'S-1'), F('Sample', 'Sector', 'S-2'));
    assert.deepEqual([ruleOf(r).decision, ruleOf(r).ruleCase], ['merger', 'c']);
    complete(r, 2000);
    assert.equal((realisedIrr as Record<string, unknown>)['MANY_FUND_CATEGORIES_DEFAULT'], undefined);
  });
  test('f, B-1: the many-fund fact not given for either side (null or absent), neither true: NOT COMPUTED, 2,000 PARTIAL', () => {
    const absent = (f: Facts): Facts => { const { manyFund: _m, ...rest } = f; return rest as Facts; };
    const cases: Array<[Facts, Facts, RegExp]> = [
      [F('Sample', 'Contra', 'S-1', 'Regular', 'Growth', null), F('Sample', 'Contra', 'S-2'), /many-fund fact not given for "Sample Contra Fund/],
      [F('Sample', 'Contra', 'S-1'), F('Sample', 'Contra', 'S-2', 'Regular', 'Growth', null), /many-fund fact not given for "Sample Small Cap Fund/],
      [F('Sample', 'Contra', 'S-1'), absent(F('Sample', 'Contra', 'S-2')), /many-fund fact not given for "Sample Small Cap Fund/],
    ];
    for (const [o, n, why] of cases) {
      const r = withRule(o, n);
      partial(r, 2000);
      const d = ruleOf(r);
      assert.deepEqual([d.decision, d.ruleCase], ['not-computed', 'f'], String(why));
      assert.match(d.reason ?? '', why);
      assert.match((lotsOf(r, OLD)[0]!.realised as { reason: string }).reason, why);
    }
  });
  test('e: two fund houses without the analyst\'s takeover mark: SWITCH, 7,000 complete', () => {
    const r = withRule(F('Sample', 'Contra', 'S-1'), F('Other', 'Contra', 'S-2'));
    complete(r, 7000);
    const d = ruleOf(r);
    assert.deepEqual([d.decision, d.ruleCase, d.analystMarkUsed], ['switch', 'e', false]);
    assert.deepEqual([d.sources[0]!.fundHouse, d.into.fundHouse], ['Sample', 'Other']);
  });
  test('e: two fund houses with the takeover mark (the answer "merger"): MERGER, 2,000 complete; "switch": SWITCH', () => {
    const m = withRule(F('Sample', 'Contra', 'S-1'), F('Other', 'Contra', 'S-2'), 'merger');
    complete(m, 2000);
    assert.deepEqual([ruleOf(m).decision, ruleOf(m).ruleCase, ruleOf(m).analystMarkUsed], ['merger', 'e', true]);
    assert.deepEqual(m.switchQuestions.map((q) => [q.answer, q.applied]), [['merger', true]]);
    assert.ok(m.issues.some((i) => i.ruleId === 'tax.derived-mergers-computed'), 'the merger is the analyst\'s mark');
    const s = withRule(F('Sample', 'Contra', 'S-1'), F('Other', 'Contra', 'S-2'), 'switch');
    complete(s, 7000);
    assert.deepEqual([ruleOf(s).decision, ruleOf(s).ruleCase, ruleOf(s).answerOverrode], ['switch', 'e', false]);
  });
  test('f: no facts for a scheme, or a fund house, category or scheme identity missing: NOT COMPUTED, 2,000 PARTIAL, reason names it', () => {
    const cases: Array<[Facts | null, Facts | null, RegExp]> = [
      [F('Sample', 'Contra', 'S-1'), null, /no scheme facts for "Sample Small Cap Fund/],
      [F('Sample', 'Contra', null), F('Sample', 'Contra', 'S-2'), /scheme identity not known for "Sample Contra Fund/],
      [F('Sample', 'Contra', 'S-1'), F(null, 'Contra', 'S-2'), /fund house not known for "Sample Small Cap Fund/],
      [F('Sample', null, 'S-1'), F('Sample', 'Contra', 'S-2'), /category not known for "Sample Contra Fund/],
      [F('Sample', 'Contra', 'S-1'), F('Sample', 'Contra', 'S-1', null), /plan or option not known for "Sample Small Cap Fund/],
    ];
    for (const [o, n, why] of cases) {
      const r = withRule(o, n);
      partial(r, 2000);
      const d = ruleOf(r);
      assert.deepEqual([d.decision, d.ruleCase], ['not-computed', 'f'], String(why));
      assert.match(d.reason ?? '', why);
      const lot = lotsOf(r, OLD)[0]!;
      assert.equal(lot.gap, 'merger-candidate');
      assert.match((lot.realised as { reason: string }).reason, why);
      assert.ok(r.issues.some((i) => i.ruleId === 'tax.derived-merger-or-switch'));
    }
  });
  test('f, default awaiting the owner: the analyst\'s answer on a candidate the rule cannot decide is applied as round 7b', () => {
    const m = withRule(F('Sample', 'Contra', 'S-1'), null, 'merger');
    complete(m, 2000);
    assert.deepEqual([ruleOf(m).decision, ruleOf(m).ruleCase, ruleOf(m).analystMarkUsed], ['merger', 'f', true]);
    assert.ok(ruleOf(m).defaultsUsed.includes('answer-on-undecided'));
    const s = withRule(F('Sample', 'Contra', 'S-1'), null, 'switch');
    complete(s, 7000);
    assert.deepEqual([ruleOf(s).decision, ruleOf(s).ruleCase], ['switch', 'f']);
  });
  // Round 8a applied the rule over the answer (a default awaiting the owner); round 8b (the owner's ruling "The analyst's
  // answer wins"): the answer overrides it, logged.
  test('8b (was: overruled): an answer the rule decides the other way is applied, with a Warning naming the candidate', () => {
    // d (same house, different category) answered "merger": the answer applies, 2,000.
    const r = withRule(F('Sample', 'Contra', 'S-1'), F('Sample', 'Small Cap Fund', 'S-2'), 'merger');
    complete(r, 2000);
    const d = ruleOf(r);
    assert.deepEqual([d.decision, d.ruleCase, d.answerOverrode], ['switch', 'd', true]);
    assert.deepEqual(d.defaultsUsed, ['category-as-written']); // 'answer-overruled' gone (round 8b)
    assert.deepEqual(r.switchQuestions.map((q) => [q.answer, q.applied]), [['merger', true]]);
    assert.equal(r.counts.switchAnswersOverrodeRule, 1);
    assert.equal(r.counts.switchAnswersNotApplied, 0);
    const w = r.issues.find((i) => i.ruleId === 'tax.switch-answer-overrode-rule')!;
    assert.equal(w.severity, 'Warning'); assert.equal(w.count, 1);
    assert.match(w.message, /10 Nov 2023/);
    assert.match(w.message, /Sample Contra Fund - Regular Plan - Growth/);
    assert.doesNotMatch(w.message, /default awaiting the owner/);
    assert.doesNotMatch(w.message, /15,?000|F1|Sample Client/);
    // c answered "switch": the answer applies, 7,000.
    const c = withRule(F('Sample', 'Contra', 'S-1'), F('Sample', 'Contra', 'S-2'), 'switch');
    complete(c, 7000);
    assert.deepEqual([ruleOf(c).decision, ruleOf(c).answerOverrode], ['merger', true]);
  });
  test('without the lookup: today\'s results exactly (no rule on the questions, no new counts)', () => {
    const r = run(ROWS, BOOK);
    assert.equal(r.switchQuestions[0]!.rule, undefined);
    assert.ok(!('rule' in r.switchQuestions[0]!));
    for (const k of ['mergersByRule', 'switchesByRule', 'switchAnswersOverrodeRule', 'mergersByRuleNotCarried']) assert.ok(!(k in r.counts), k);
    assert.equal(JSON.stringify(run(ROWS, BOOK, { schemeFactsOf: undefined })), JSON.stringify(r));
    partial(r, 2000);
  });
  test('a merger the carry conditions do not allow stays as round 7b leaves it: not computed (here B held units before)', () => {
    const rows = [flow(A, NEW, [2020, 1, 1], 'Purchase', 50, -5000, { folio: 'F1' }), ...ROWS];
    const r = run(rows, BOOK, { schemeFactsOf: facts(F('Sample', 'Contra', 'S-1'), F('Sample', 'Contra', 'S-2')) });
    assert.deepEqual([ruleOf(r).decision, ruleOf(r).ruleCase], ['merger', 'c']);
    assert.equal(r.counts.mergersComputed, 0);
    assert.equal(lotsOf(r, OLD)[0]!.gap, 'merger-candidate');
    assert.deepEqual(r.switchQuestions.map((q) => [q.answer, q.applied]), [[null, false]]);
    // Round 8a fix (F-3): the lot says the rule decided a merger and why it is not carried; the Warning is the rule's,
    // not the question to the analyst.
    partial(r, 2000);
    assert.match((lotsOf(r, OLD)[0]!.realised as { reason: string }).reason,
      /merger-or-switch rule decides a merger \(case c\); not carried because the scheme switched into held units before that day/);
    assert.equal(r.counts.mergersByRuleNotCarried, 1);
    const w = r.issues.find((i) => i.ruleId === 'tax.derived-mergers-by-rule-not-carried');
    assert.ok(w !== undefined && w.severity === 'Warning' && w.count === 1);
    assert.ok(!r.issues.some((i) => i.ruleId === 'tax.derived-merger-candidates'));
  });
  test('F-3: a rule merger whose carry fails while the ledgers run (the source\'s lots not known) says why', () => {
    const rows: Cell[][] = [flow(A, OLD, [2019, 7, 1], 'Transfer In', 100, -10000, { folio: 'F1' }), ...ROWS.slice(1)];
    const r = run(rows, BOOK, { schemeFactsOf: facts(F('Sample', 'Contra', 'S-1'), F('Sample', 'Contra', 'S-2')) });
    assert.deepEqual([ruleOf(r).decision, ruleOf(r).ruleCase], ['merger', 'c']);
    assert.equal(r.counts.mergersComputed, 0);
    assert.equal(r.counts.mergersByRuleNotCarried, 1);
    assert.match((lotsOf(r, OLD)[0]!.realised as { reason: string }).reason,
      /merger-or-switch rule decides a merger \(case c\); not carried because the units of "Sample Contra Fund[^"]*" switched out are not all of known cost and date/);
  });
  test('F-3 (8b): unusable answers are not applied (the rule decides); the rule-switch text covers the answer "switch" on e', () => {
    const key = KEY();
    const u = run(ROWS, BOOK, { schemeFactsOf: facts(F('Sample', 'Contra', 'S-1'), F('Sample', 'Small Cap Fund', 'S-2')),
      switchAnswers: [{ candidateKey: key, answer: 'merger' }, { candidateKey: key, answer: 'switch' }] });
    complete(u, 7000);
    // Round 8b: no longer the overruled Warning; counted and warned under not applied, saying the rule's decision applies.
    const w = u.issues.find((i) => i.ruleId === 'tax.switch-answer-not-applied')!;
    assert.match(w.message, /two different answers/);
    assert.match(w.message, /the rule's decision applies/);
    const o = withRule(F('Sample', 'Contra', 'S-1'), F('Sample', 'Small Cap Fund', 'S-2'), 'merger');
    assert.match(o.issues.find((i) => i.ruleId === 'tax.switch-answer-overrode-rule')!.message, /the analyst answered "merger"; the rule had decided a switch \(case d\)/);
    const e = withRule(F('Sample', 'Contra', 'S-1'), F('Other', 'Contra', 'S-2'), 'switch');
    const s = e.issues.find((i) => i.ruleId === 'tax.derived-switches-by-rule')!.message;
    assert.doesNotMatch(s, /without the analyst's takeover mark/);
    assert.match(s, /not marked a takeover by the analyst \(no mark, or the answer "switch"\)/);
  });

  // Round 8b: the owner's rulings of 4 Dec 2026. A: the many-fund kinds are the owner's ("Add solution-oriented too"): no
  // default mark. B: "Treat it as a switch (Recommended)": a plan or option change is always a sale, also when the scheme
  // changes with it. C: "The analyst's answer wins": a valid answer overrides the rule case by case, logged.
  test('8b A: a pair with manyFund true is a switch (7,000) with no default mark; case c carries no many-fund mark either', () => {
    const r = withRule(F('Sample', 'Sector', 'S-1', 'Regular', 'Growth', true), F('Sample', 'Sector', 'S-2'));
    complete(r, 7000);
    assert.deepEqual([ruleOf(r).decision, ruleOf(r).ruleCase, ruleOf(r).defaultsUsed], ['switch', 'd', []]);
    const c = withRule(F('Sample', 'Contra', 'S-1'), F('Sample', 'Contra', 'S-2'));
    complete(c, 2000);
    assert.deepEqual([ruleOf(c).decision, ruleOf(c).ruleCase, ruleOf(c).defaultsUsed], ['merger', 'c', []]);
    // manyFund null stays not computed.
    partial(withRule(F('Sample', 'Contra', 'S-1', 'Regular', 'Growth', null), F('Sample', 'Contra', 'S-2')), 2000);
  });
  test('8b B: Regular of X into Direct of Y (same house and category) is a switch, 7,000; an option change only, 7,000; plan missing, 2,000 PARTIAL', () => {
    const plan = withRule(F('Sample', 'Contra', 'S-1'), F('Sample', 'Contra', 'S-2', 'Direct', 'Growth'));
    complete(plan, 7000);
    assert.deepEqual(lotsOf(plan, OLD).map((x) => [x.gap, v(x.realised)]), [[null, 5000]]);
    assert.deepEqual([ruleOf(plan).decision, ruleOf(plan).ruleCase, ruleOf(plan).reason, ruleOf(plan).defaultsUsed], ['switch', 'b', null, []]);
    assert.equal(plan.counts.switchesByRule, 1);
    const option = withRule(F('Sample', 'Contra', 'S-1'), F('Sample', 'Contra', 'S-2', 'Regular', 'IDCW'));
    complete(option, 7000);
    assert.deepEqual([ruleOf(option).decision, ruleOf(option).ruleCase], ['switch', 'b']);
    // Whatever the category and whatever manyFund says.
    for (const [o, n] of [[F('Sample', 'Contra', 'S-1', 'Regular', 'Growth', null), F('Sample', 'Contra', 'S-2', 'Direct')],
      [F('Sample', null, 'S-1'), F('Sample', 'Contra', 'S-2', 'Direct')], [F('Sample', 'Contra', 'S-1'), F('Sample', 'Flexi Cap', 'S-2', 'Direct')]] as const) {
      const r = withRule(o, n);
      complete(r, 7000);
      assert.deepEqual([ruleOf(r).decision, ruleOf(r).ruleCase], ['switch', 'b']);
    }
    const missingPlan = withRule(F('Sample', 'Contra', 'S-1'), F('Sample', 'Contra', 'S-2', null, 'Growth'));
    partial(missingPlan, 2000);
    assert.deepEqual([ruleOf(missingPlan).decision, ruleOf(missingPlan).ruleCase], ['not-computed', 'f']);
    assert.match(ruleOf(missingPlan).reason ?? '', /plan or option not known for "Sample Small Cap Fund/);
  });
  test('8b C: the analyst\'s answer overrides the rule (d answered "merger" = 2,000; c answered "switch" = 7,000), with a Warning', () => {
    const m = withRule(F('Sample', 'Contra', 'S-1'), F('Sample', 'Small Cap Fund', 'S-2'), 'merger');
    complete(m, 2000);
    const dm = ruleOf(m);
    // The decision keeps what the rule decided; the answer overrode it.
    // No override mark among the defaults (the override is the owner's ruling); the category one is round 8a's F-2.
    assert.deepEqual([dm.decision, dm.ruleCase, dm.answerOverrode, dm.analystMarkUsed, dm.defaultsUsed], ['switch', 'd', true, true, ['category-as-written']]);
    assert.deepEqual(m.switchQuestions.map((q) => [q.answer, q.applied]), [['merger', true]]);
    assert.equal(m.counts.switchAnswersOverrodeRule, 1);
    assert.equal(m.counts.switchAnswersNotApplied, 0);
    assert.equal(m.counts.mergersComputed, 1);
    assert.ok(!m.issues.some((i) => i.ruleId === 'tax.switch-answer-overruled'));
    const w = m.issues.find((i) => i.ruleId === 'tax.switch-answer-overrode-rule')!;
    assert.equal(w.severity, 'Warning'); assert.equal(w.count, 1);
    assert.match(w.message, /on 10 Nov 2023, "Sample Contra Fund - Regular Plan - Growth" into "Sample Small Cap Fund - Regular Plan - Growth": the analyst answered "merger"; the rule had decided a switch \(case d\)/);
    assert.doesNotMatch(w.message, /15,?000|F1|Sample Client|default awaiting the owner/);
    const s = withRule(F('Sample', 'Contra', 'S-1'), F('Sample', 'Contra', 'S-2'), 'switch');
    complete(s, 7000);
    assert.deepEqual([ruleOf(s).decision, ruleOf(s).ruleCase, ruleOf(s).answerOverrode], ['merger', 'c', true]);
    assert.equal(s.counts.switchesAnswered, 1);
    assert.match(s.issues.find((i) => i.ruleId === 'tax.switch-answer-overrode-rule')!.message, /the analyst answered "switch"; the rule had decided a merger \(case c\)/);
    // B's case (Regular of X into Direct of Y) answered "merger": 2,000.
    const b = withRule(F('Sample', 'Contra', 'S-1'), F('Sample', 'Contra', 'S-2', 'Direct'), 'merger');
    complete(b, 2000);
    assert.deepEqual([ruleOf(b).decision, ruleOf(b).ruleCase, ruleOf(b).answerOverrode], ['switch', 'b', true]);
    // An answer that agrees with the rule is no override.
    const agree = withRule(F('Sample', 'Contra', 'S-1'), F('Sample', 'Contra', 'S-2'), 'merger');
    complete(agree, 2000);
    assert.equal(ruleOf(agree).answerOverrode, false);
    assert.ok(!agree.issues.some((i) => i.ruleId === 'tax.switch-answer-overrode-rule'));
  });
  test('8b C: an invalid answer (misspelt; two different) does not override: the rule decides, counted under not applied', () => {
    const key = KEY();
    const bad = [[{ candidateKey: key, answer: 'Merger' as 'merger' }], [{ candidateKey: key, answer: 'merger' as const }, { candidateKey: key, answer: 'switch' as const }]];
    for (const answers of bad) {
      const d = run(ROWS, BOOK, { schemeFactsOf: facts(F('Sample', 'Contra', 'S-1'), F('Sample', 'Small Cap Fund', 'S-2')), switchAnswers: answers });
      complete(d, 7000);
      assert.deepEqual([ruleOf(d).decision, ruleOf(d).answerOverrode], ['switch', false]);
      assert.equal(d.counts.switchAnswersNotApplied, 1);
      assert.equal(d.counts.switchAnswersOverrodeRule, 0);
      assert.ok(d.issues.some((i) => i.ruleId === 'tax.switch-answer-not-applied'));
      assert.ok(!d.issues.some((i) => i.ruleId === 'tax.switch-answer-overrode-rule'));
      const c = run(ROWS, BOOK, { schemeFactsOf: facts(F('Sample', 'Contra', 'S-1'), F('Sample', 'Contra', 'S-2')), switchAnswers: answers });
      complete(c, 2000);
      assert.equal(ruleOf(c).answerOverrode, false);
    }
  });
  test('8b C: an answer "merger" overriding a switch the carry conditions do not allow: not computed, saying the analyst answered merger and why', () => {
    const rows = [flow(A, NEW, [2020, 1, 1], 'Purchase', 50, -5000, { folio: 'F1' }), ...ROWS];
    const r = run(rows, BOOK, { schemeFactsOf: facts(F('Sample', 'Contra', 'S-1'), F('Sample', 'Small Cap Fund', 'S-2')),
      switchAnswers: [{ candidateKey: KEY(), answer: 'merger' }] });
    assert.deepEqual([ruleOf(r).decision, ruleOf(r).ruleCase, ruleOf(r).answerOverrode], ['switch', 'd', true]);
    assert.equal(r.counts.mergersComputed, 0);
    partial(r, 2000);
    assert.match((lotsOf(r, OLD)[0]!.realised as { reason: string }).reason,
      /the analyst answered "merger", overriding the owner's merger-or-switch rule \(which decides a switch, case d\); not carried because the scheme switched into held units before that day/);
  });

  // Many into one: Contra 100 u at 100 (10,000) and Value 50 u at 100 (5,000), both switched out on 10 Nov 2023 at 150
  // (15,000 and 7,500) into Small Cap 22,500 at 75 (300 u). As switches: 5,000 + 2,500 + 2,000 = 9,500.
  const VALUE = 'Sample Value Fund - Regular Plan - Growth';
  const MANY: Cell[][] = [
    flow(A, OLD, [2019, 7, 1], 'Purchase', 100, -10000, { folio: 'F1' }),
    flow(A, VALUE, [2019, 7, 1], 'Purchase', 100, -5000, { folio: 'F3' }),
    flow(A, LARGE, [2019, 7, 1], 'Purchase', 100, -10000, { folio: 'F2' }),
    flow(A, OLD, [2023, 11, 10], 'Switch Out', 150, 15000, { folio: 'F1' }),
    flow(A, VALUE, [2023, 11, 10], 'Switch Out', 150, 7500, { folio: 'F3' }),
    flow(A, NEW, [2023, 11, 10], 'Switch In', 75, -22500, { folio: 'F1' }),
    flow(A, LARGE, [2024, 1, 15], 'Redemption', 120, 12000, { folio: 'F2' }),
  ];
  const MANY_BOOK = [...BOOK, hold(A, VALUE, 'Value Fund', 0.0001, 0.01, 0.01)];
  const manyFacts = (old: Facts, value: Facts, nw: Facts): DeriveOptions['schemeFactsOf'] => {
    const m = new Map<string, Facts>([[OLD.toLowerCase(), old], [VALUE.toLowerCase(), value], [NEW.toLowerCase(), nw]]);
    return (k: string) => m.get(k) ?? null;
  };
  test('many into one: sources of one class are decided together (switch: 9,500); sources that differ in class: NOT COMPUTED', () => {
    const sw = run(MANY, MANY_BOOK, { schemeFactsOf: manyFacts(F('Sample', 'Contra', 'S-1'), F('Sample', 'Value Fund', 'S-3'), F('Sample', 'Small Cap Fund', 'S-2')) });
    assert.deepEqual([ruleOf(sw).decision, ruleOf(sw).ruleCase, ruleOf(sw).sources.length], ['switch', 'd', 2]);
    complete(sw, 9500);
    assert.equal(sw.counts.switchesByRule, 2);
    const mixed = run(MANY, MANY_BOOK, { schemeFactsOf: manyFacts(F('Sample', 'Small Cap Fund', 'S-1'), F('Sample', 'Value Fund', 'S-3'), F('Sample', 'Small Cap Fund', 'S-2')) });
    assert.deepEqual([ruleOf(mixed).decision, ruleOf(mixed).ruleCase], ['not-computed', 'f']);
    assert.match(ruleOf(mixed).reason ?? '', /sources .*differ/);
    partial(mixed, 2000);
    // Many into one decided a merger: the carry is not built for many into one (round 7b), so it stays not computed.
    const mg = run(MANY, MANY_BOOK, { schemeFactsOf: manyFacts(F('Sample', 'Contra', 'S-1'), F('Sample', 'Contra', 'S-3'), F('Sample', 'Contra', 'S-2')) });
    assert.deepEqual([ruleOf(mg).decision, ruleOf(mg).ruleCase], ['merger', 'c']);
    partial(mg, 2000);
    assert.equal(mg.counts.mergersComputed, 0);
    // Round 8a fix (F-3): the reason says the rule decided a merger and the carry is not built for many into one.
    assert.equal(mg.counts.mergersByRuleNotCarried, 2);
    for (const n of [OLD, VALUE]) {
      assert.match((lotsOf(mg, n)[0]!.realised as { reason: string }).reason, /rule decides a merger \(case c\); not carried because .*many schemes into one/);
    }
  });
  test('decideMergerOrSwitch, the pure rule: the order a to f', () => {
    const d = realisedIrr.decideMergerOrSwitch;
    const s = (f: Facts | null, name = 'X') => ({ schemeName: name, facts: f });
    assert.equal(d([s(F('H', 'Contra', 'S'))], s(F('H', 'Contra', 'S')), null).ruleCase, 'a');
    assert.equal(d([s(F('H', 'Contra', 'S'))], s(F('H', 'Contra', 'S', 'Direct')), null).ruleCase, 'b');
    assert.equal(d([s(F('H', 'Contra', 'S'))], s(F('H', 'Contra', 'T')), null).ruleCase, 'c');
    assert.equal(d([s(F('H', 'Index', 'S', 'Regular', 'Growth', true))], s(F('H', 'Index', 'T')), null).decision, 'switch');
    assert.equal(d([s(F('H', 'Contra', 'S'))], s(F('K', 'Contra', 'T')), 'merger').decision, 'merger');
    assert.equal(d([s(F('H', 'Contra', 'S'))], s(F('K', 'Contra', 'T')), null).decision, 'switch');
    assert.equal(d([s(F('H', 'Contra', 'S'))], s(null), null).decision, 'not-computed');
  });
});

// Round 7b fix (the Gate B review of 8a423cf, F-1): a same-day chain (B1d) whose figure depends on the order of the
// day's rows. The IRR file gives no time of day; the coverage must not change with the file's row order, so the more
// cautious order is used (the switch outs of the scheme switched into before its switch ins), and the Warning says so.
describe('round 7b fix: a same-day chain whose figure depends on the order of the day\'s rows (B1d, F-1)', () => {
  const OLD = 'Sample Contra Fund - Regular Plan - Growth';
  const OLD2 = 'Sample Value Fund - Regular Plan - Growth';
  const NEW = 'Sample Small Cap Fund - Regular Plan - Growth';
  const FLEXI = 'Sample Flexi Cap Fund - Regular Plan - Growth';
  const M = [2023, 11, 10] as const;
  /**
   * Small Cap held 20 u bought 1 Jul 2019 at 100 (cost 2,000). On 10 Nov 2023 Contra 100 u (cost 10,000) switched out
   * 15,000 and Value 100 u (cost 4,000) switched out 5,000 into Small Cap (20,000 at 150), and Small Cap switched out 50 u
   * (7,500 at 150) into Flexi Cap. Contra 5,000; Value 1,000. Switch ins first: Small Cap 20 u x (150 - 100) + 30 u x 0 =
   * 1,000, FY 2023-24 7,000 complete. Switch outs first: Small Cap sells only the 20 u held (1,000), 30 u not computed:
   * 7,000 PARTIAL (3 of 4 lots). The cautious result, whatever the file's order: 7,000 PARTIAL.
   */
  const pre: Cell[][] = [
    flow(A, OLD, [2019, 7, 1], 'Purchase', 100, -10000), flow(A, OLD2, [2019, 7, 1], 'Purchase', 40, -4000),
    flow(A, NEW, [2019, 7, 1], 'Purchase', 100, -2000),
  ];
  const ins: Cell[][] = [flow(A, OLD, M, 'Switch Out', 150, 15000), flow(A, OLD2, M, 'Switch Out', 50, 5000), flow(A, NEW, M, 'Switch In', 150, -20000)];
  const outs: Cell[][] = [flow(A, NEW, M, 'Switch Out', 150, 7500), flow(A, FLEXI, M, 'Switch In', 150, -7500)];
  const fyTotal = (r: DerivedRealised, fy: number): Value<number> => realisedForYear(fy, { ...r, baseClients: null }, null).total;
  test('switch ins written first and switch outs written first give the same figure and the same coverage', () => {
    const a = run([...pre, ...ins, ...outs]);
    const b = run([...pre, ...outs, ...ins]);
    const ta = fyTotal(a, 2023); const tb = fyTotal(b, 2023);
    assert.ok(ta.kind === 'value' && tb.kind === 'value', JSON.stringify([ta, tb]));
    near(ta.v, 7000, 'ins first'); near(tb.v, 7000, 'outs first');
    assert.ok(ta.coverage !== undefined && Math.abs(ta.coverage - 0.75) < 1e-9, JSON.stringify(ta));
    assert.equal(ta.coverage, tb.coverage);
    const gap = lotsOf(a, NEW).find((l) => l.gap !== null)!;
    near(v(gap.units), 30, 'units not computed');
    assert.match((gap.realised as { reason: string }).reason, /depends on the order of that day's rows/);
  });
  test('the Warning says the figure depends on the order of that day\'s rows and which order was used', () => {
    for (const r of [run([...pre, ...ins, ...outs]), run([...pre, ...outs, ...ins])]) {
      const w = r.issues.find((i) => i.ruleId === 'tax.derived-switch-chain-order')!;
      assert.equal(w.severity, 'Warning'); assert.equal(w.count, 1);
      assert.match(w.message, /depends on the order of that day's rows/);
      assert.match(w.message, /switch outs of "Sample Small Cap Fund - Regular Plan - Growth" are taken before its switch ins/);
      assert.ok(!r.issues.some((i) => i.ruleId === 'tax.derived-switch-chain'), 'not also the order-free Warning');
    }
  });
});
