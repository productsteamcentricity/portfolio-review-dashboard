// covers: E-148 D-023 (direct-equity returns against the legacy page's STOCK_RET block)
// The legacy page computes no direct-equity return from prices: it shows the vendor block STOCK_RET (class P), percent
// numbers per stock at 3M, 6M, 1Y, 2Y, 3Y and 5Y. So parity here means: same unit and basis. For each stock with a
// figure r at a tenor of n years, the two prices that the figure implies are P0 = 100 and P1 = 100 x (1 + r/100)^n, n
// years apart; the new stockCagr must return r, because
//   CAGR = (P1 / P0)^(1/n) - 1 = ((1 + r/100)^n)^(1/n) - 1 = r/100, shown as a percent number: r.
// The legacy tenors with no counterpart (3M, 6M, 2Y) are ledgered (direct-equity-ledger.json, field-not-carried). A
// legacy null is never read as 0: for such a stock a series too short for the tenor gives INSUFFICIENT EVIDENCE.
// NOT DONE here, and why: the comparison of the legacy figures with figures from real prices; the price pack is private
// (D-026) and cannot be read in this test. The unit known answers are in tests/unit/returns/stock-cagr.test.ts.
// The legacy block is read through tests/helpers/legacy-engine.ts (the shipped engine host, read only).

import { before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { loadLegacyEngine } from '../helpers/legacy-engine.ts';
import { REPO } from '../helpers/sheetjs.ts';
import { anniversary, stockCagr, TENOR_YEARS, type PricePoint } from '../../app/src/engine/returns/stock-cagr.ts';
import { STATUS } from '../../app/src/model/status.ts';
import type { ReturnTenor } from '../../app/src/model/returns.ts';
import { ymdToDay } from '../../app/src/engine/dates.ts';

type Entry = { id: string; kind: string; field: string; class: string; reference: string; description: string };
const ledger = JSON.parse(fs.readFileSync(path.join(REPO, 'tests', 'parity', 'direct-equity-ledger.json'), 'utf8')) as { entries: Entry[] };

type Legacy = Record<string, { n: string; r: Record<string, number | null> }>;
let stocks: Legacy;
const AS_ON = ymdToDay(2026, 10, 31)!;
const TENORS: ReadonlyArray<[string, ReturnTenor]> = [['1Y', '1y'], ['3Y', '3y'], ['5Y', '5y']];

/** The two prices that a percent figure r at n years implies, n anniversary years apart (daily series: true days). */
const pricesFor = (r: number, n: number): PricePoint[] => [
  { day: anniversary(AS_ON, n), price: 100 },
  { day: AS_ON, price: 100 * Math.pow(1 + r / 100, n) },
];

before(() => {
  stocks = loadLegacyEngine().REF.STOCK_RET as Legacy;
});

describe('E-148 parity: same unit and basis as the legacy STOCK_RET', () => {
  test('hand-worked anchor: a legacy 3Y figure of -50 implies 100 and 12.5, and comes back as -50', () => {
    // 100 x (1 - 50/100)^3 = 100 x 0.5^3 = 100 x 0.125 = 12.5; (12.5 / 100)^(1/3) = 0.125^(1/3) = 0.5; 0.5 - 1 = -0.5; x 100 = -50.
    const p = pricesFor(-50, 3);
    assert.equal(p[1]!.price, 12.5);
    const got = stockCagr(p, AS_ON, '3y', [], 'daily');
    assert.ok(got.kind === 'value');
    assert.ok(Math.abs(got.v - -50) < 1e-9, `${got.v}`);
  });
  test('the block is the vendor block of the legacy page: stocks with the six tenors', () => {
    const names = Object.keys(stocks);
    assert.ok(names.length > 1000, `${names.length} stocks`);
    for (const k of names.slice(0, 50)) assert.deepEqual(Object.keys(stocks[k]!.r), ['3M', '6M', '1Y', '2Y', '3Y', '5Y']);
  });
  test('every legacy 1Y, 3Y and 5Y figure comes back from the two prices it implies (to 1e-9)', () => {
    let compared = 0;
    const off: string[] = [];
    for (const [key, s] of Object.entries(stocks)) {
      for (const [legacyTenor, tenor] of TENORS) {
        const r = s.r[legacyTenor];
        if (typeof r !== 'number') continue;
        const got = stockCagr(pricesFor(r, TENOR_YEARS[tenor]), AS_ON, tenor, [], 'daily');
        compared++;
        if (got.kind !== 'value' || !(Math.abs(got.v - r) < 1e-9)) off.push(`${key} ${legacyTenor}`);
      }
    }
    assert.ok(compared > 3000, `${compared} figures compared`);
    assert.deepEqual(off, []);
  });
  test('the legacy tenors with no counterpart are exactly the ledgered field-not-carried entries', () => {
    const legacyTenors = Object.keys(Object.values(stocks)[0]!.r);
    const newTenors = TENORS.map(([t]) => t);
    const notCarried = legacyTenors.filter((t) => !newTenors.includes(t)).sort();
    assert.deepEqual(notCarried, ['2Y', '3M', '6M']);
    assert.deepEqual(ledger.entries.map((e) => e.field).sort(), notCarried);
    for (const e of ledger.entries) {
      assert.equal(e.kind, 'field-not-carried', e.id);
      assert.equal(e.class, 'improvement', e.id);
      assert.equal(e.reference, 'D-023', e.id);
      assert.ok(e.description.length > 20 && !/[–—]/.test(e.description), e.id);
    }
    assert.equal(new Set(ledger.entries.map((e) => e.id)).size, ledger.entries.length);
  });
  test('a legacy null is never 0: a series too short for the tenor gives INSUFFICIENT EVIDENCE', () => {
    // A stock with no legacy figure at a tenor of n years, given prices that begin 30 days after the start date (n years before the as-on), has no
    // price within 7 days of the start date and its series starts after it: the status is INSUFFICIENT EVIDENCE and there is no number.
    let checked = 0;
    for (const s of Object.values(stocks)) {
      for (const [legacyTenor, tenor] of TENORS) {
        if (s.r[legacyTenor] !== null) continue;
        const n = TENOR_YEARS[tenor];
        const short: PricePoint[] = [{ day: anniversary(AS_ON, n) + 30, price: 100 }, { day: AS_ON, price: 110 }];
        const got = stockCagr(short, AS_ON, tenor, [], 'daily');
        assert.equal(got.kind, 'missing', `${s.n} ${legacyTenor}`);
        assert.ok(got.kind === 'missing' && got.status === STATUS.INSUFFICIENT_EVIDENCE, `${s.n} ${legacyTenor}`);
        checked++;
      }
    }
    assert.ok(checked > 3000, `${checked} legacy nulls checked`);
  });
});
