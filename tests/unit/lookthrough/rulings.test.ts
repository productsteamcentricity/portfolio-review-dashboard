// covers: KI-342 E-38 E-134
// The owner's rulings of 3 Dec 2026 (W-23): an arbitrage scheme's net equity floored at 0 (engine/lookthrough/net.ts), the
// equity the arbitrage flag hedges shown as debt and cash (figures.ts scopeAllocation; known answers on a family in
// tests/unit/views/lookthrough-vm.test.ts), and negative lines of a debt breakdown netted into its cash line
// (hybrid.ts netIntoCash). Known answers by hand; then the counts on the October 2026 reference data, read only, from the
// files frozen in tests/fixtures/refdata-2026-10/ (see its README), so they never move with the monthly refresh; the two
// properties that must hold in any month (none below 0 that is not arbitrage; no breakdown netted) also run on the
// committed month.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { cashLineOf, hybridSleeves, isHedgedScheme, netIntoCash, readNegativeRows, reduceMix, type NegativeCashRow } from '../../../app/src/engine/lookthrough/hybrid.ts';
import { refdataBlock } from '../../helpers/legacy-engine.ts';
import fs from 'node:fs';
import path from 'node:path';
import { REPO } from '../../helpers/sheetjs.ts';

const sum = (m: ReadonlyArray<{ pct: number }>): number => m.reduce((s, x) => s + x.pct, 0);
const cashRow = (pct: number, rating: string | null, sector: string | null = 'Others', issuer: string | null = 'Net Current Asset'): NegativeCashRow => ({ pct, sector, rating, issuer });

describe('"Net into the cash line": a negative line of a debt breakdown comes off its cash line', () => {
  test('rating mix AAA 80, SOV 15, Cash & Equivalent 9, A1+ -4: cash 9 - 4 = 5, the A1+ line gone, total 100 before and after', () => {
    const mix = [{ label: 'AAA', pct: 80 }, { label: 'SOV', pct: 15 }, { label: 'Cash & Equivalent', pct: 9 }, { label: 'A1+', pct: -4 }];
    const r = netIntoCash(mix, 'Cash & Equivalent');
    assert.equal(r.result, 'netted');
    assert.deepEqual(r.mix, [{ label: 'AAA', pct: 80 }, { label: 'SOV', pct: 15 }, { label: 'Cash & Equivalent', pct: 5 }]);
    assert.equal(sum(mix), 100);
    assert.equal(sum(r.mix), 100);
  });

  test('nothing is netted, the true values stay: no cash line; the cash line would go below 0; the cash line is itself the negative line', () => {
    const noCash = [{ label: 'Finance', pct: 110 }, { label: 'Power', pct: -10 }];
    assert.deepEqual(netIntoCash(noCash, null), { mix: noCash, result: 'no-cash-line' });
    assert.deepEqual(netIntoCash(noCash, 'Others'), { mix: noCash, result: 'no-cash-line' });
    const short = [{ label: 'Finance', pct: 105 }, { label: 'Others', pct: 3 }, { label: 'Power', pct: -8 }];
    assert.deepEqual(netIntoCash(short, 'Others'), { mix: short, result: 'cash-line-below-zero' });
    const itself = [{ label: 'Finance', pct: 121.1 }, { label: 'Others', pct: -21.1 }];
    assert.deepEqual(netIntoCash(itself, 'Others'), { mix: itself, result: 'cash-line-below-zero' });
    assert.equal(netIntoCash([{ label: 'AAA', pct: 100 }], 'Cash & Equivalent').result, 'no-negative-line');
  });

  test('the cash line is the one line the negative cash rows name; none when they name none or two', () => {
    assert.equal(cashLineOf([cashRow(-1, 'Cash & Equivalent'), cashRow(-2, 'Cash & Equivalent')], (r) => r.rating), 'Cash & Equivalent');
    assert.equal(cashLineOf([cashRow(-1, null)], (r) => r.rating), null);
    assert.equal(cashLineOf([cashRow(-1, 'Cash & Equivalent', 'Others', 'Net Current Asset'), cashRow(-1, 'Cash & Equivalent', 'Others', 'Cash & Cash Equivalent')], (r) => r.issuer), null);
  });
});

type Hy = Record<string, { eq?: { weight: number }; db?: { weight: number; sector: Record<string, number>; rating: Record<string, number>; issuer: Record<string, number> } }>;
const OCT = path.join(REPO, 'tests', 'fixtures', 'refdata-2026-10');
const H_OCT = JSON.parse(fs.readFileSync(path.join(OCT, 'HYBRID_ANALYTICS.json'), 'utf8')) as Hy;
const R_OCT = JSON.parse(fs.readFileSync(path.join(OCT, 'HYBRID_NEGATIVE_ROWS.json'), 'utf8')) as Record<string, unknown>;
const H_NOW = refdataBlock('HYBRID_ANALYTICS') as Hy;
const R_NOW = JSON.parse(fs.readFileSync(path.join(REPO, 'data', 'refdata', 'vendor-rows', 'HYBRID_NEGATIVE_ROWS.json'), 'utf8')) as Record<string, unknown>;

const arbitrage = (H: Hy, R: Record<string, unknown>) => {
  let floored = 0; let otherBelow = 0; let flag = 0;
  for (const [k, e] of Object.entries(H)) {
    const s = hybridSleeves(e.eq ? e.eq.weight : null, e.db ? e.db.weight : null, Object.hasOwn(R, k) ? readNegativeRows(R[k]) : null);
    const arb = isHedgedScheme(null, k, k);
    const legs = s.sleeveSum?.rule === 'vendor-rows' && (s.shortFuturesPct ?? 0) + (s.shortOptionsPct ?? 0) < 0 && (s.equityPct ?? 0) > 0;
    if (legs && s.equityPct! + s.shortFuturesPct! + s.shortOptionsPct! < 0) { if (arb) floored++; else otherBelow++; }
    if (!legs && arb && (s.equityPct ?? 0) > 0) flag++;
  }
  return { floored, otherBelow, flag };
};
const negativeCash = (H: Hy, R: Record<string, unknown>) => {
  const out: Record<string, Record<string, number>> = { sector: {}, rating: {}, issuer: {} };
  for (const [k, e] of Object.entries(H)) {
    const nr = Object.hasOwn(R, k) ? readNegativeRows(R[k]) : null;
    const s = hybridSleeves(e.eq ? e.eq.weight : null, e.db ? e.db.weight : null, nr);
    if (!e.db || !nr || nr.cash.length === 0 || s.debt?.weightFrom !== 'rows') continue;
    for (const m of ['sector', 'rating', 'issuer'] as const) {
      const line = (r: NegativeCashRow): string | null => r[m];
      const mix = reduceMix(Object.entries(e.db[m]).map(([label, pct]) => ({ label, pct })), e.db.weight, s.debt.weightPct, nr.cash, line);
      const r = netIntoCash(mix, cashLineOf(nr.cash, line)).result;
      out[m]![r] = (out[m]![r] ?? 0) + 1;
    }
  }
  return out;
};

describe('counts on the committed reference data (October 2026), read only', () => {
  test('12 arbitrage records with legs, all 12 net below 0 and floored; none below 0 that is not arbitrage; 28 arbitrage records without legs move to debt and cash', () => {
    assert.deepEqual(arbitrage(H_OCT, R_OCT), { floored: 12, otherBelow: 0, flag: 28 });
  });
  test('46 records with negative cash: no breakdown netted; 22 sector and 46 issuer breakdowns keep their negative cash line, flagged', () => {
    assert.deepEqual(negativeCash(H_OCT, R_OCT), {
      sector: { 'cash-line-below-zero': 22, 'no-negative-line': 24 }, rating: { 'no-negative-line': 46 }, issuer: { 'cash-line-below-zero': 46 },
    });
  });
});

describe('the same rules on the committed month, read only', () => {
  test('none below 0 that is not arbitrage', () => {
    assert.equal(arbitrage(H_NOW, R_NOW).otherBelow, 0);
  });
  test('no breakdown of a record with negative cash is netted', () => {
    const out = negativeCash(H_NOW, R_NOW);
    assert.ok(Object.keys(out.sector!).length > 0, 'some record has negative cash');
    for (const m of ['sector', 'rating', 'issuer']) assert.equal(out[m]!.netted, undefined, m);
  });
});
