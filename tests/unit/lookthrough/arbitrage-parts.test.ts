// covers: CR-0076 KI-342 E-38 E-134
// CR-0076 (D490, the owner's words of 30 Dec 2026: "For arbitrage fund, the gross equity + Cash should be counted as cash as part of
// equity analytics and rest as debt"): the one function that splits an arbitrage fund (app/src/engine/lookthrough/arbitrage.ts).
// Known answers worked by hand on the October 2026 records frozen in tests/fixtures/refdata-2026-10/ (see its README), one of each
// shape the source has (short legs listed; none listed; a negative cash line; no debt papers at all) and the two odd lines it has;
// then what is never guessed, which funds the rule is for, and what must hold for every arbitrage record of the committed month.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { Holding } from '../../../app/src/model/holding.ts';
import type { HoldingLookthrough, WeightRow } from '../../../app/src/model/lookthrough.ts';
import { arbitrageItems, arbitrageSplit, CASH_LINE, isArbitrageHolding, NO_RATING_SPLIT, NO_SHARES, NOT_A_HUNDRED, type ArbitrageSplit } from '../../../app/src/engine/lookthrough/arbitrage.ts';
import type { Item } from '../../../app/src/engine/lookthrough/block.ts';
import { isHedgedScheme } from '../../../app/src/engine/lookthrough/hybrid.ts';
import { notAnIssuer } from '../../../app/src/engine/lookthrough/issuer-lines.ts';
import { buildLookthroughContext, lookthroughOf } from '../../../app/src/engine/lookthrough/provider.ts';
import { ratingOf } from '../../../app/src/engine/lookthrough/ratings.ts';
import { bookHoldings, bookRow, committedLookthroughContext, committedLookthroughSources, committedRatingMap } from '../../helpers/lookthrough.ts';
import { committedMatchContext } from '../../helpers/match-blocks.ts';
import { loadSheetJS, REPO } from '../../helpers/sheetjs.ts';

const map = committedRatingMap();
const OCT = path.join(REPO, 'tests', 'fixtures', 'refdata-2026-10');
const json = (f: string): Record<string, unknown> => JSON.parse(fs.readFileSync(path.join(OCT, f), 'utf8')) as Record<string, unknown>;
const now = committedLookthroughSources();
const october = buildLookthroughContext({ ...now, HYBRID_ANALYTICS: json('HYBRID_ANALYTICS.json'), HYBRID_ROWS: json('HYBRID_NEGATIVE_ROWS.json') }, committedMatchContext());

const xlsx = loadSheetJS();
const held = (name: string, cat = 'Arbitrage Fund', asset = 'Hybrid', product = 'Mutual Funds'): Holding => bookHoldings(xlsx, [bookRow({ name, cat, asset, product, mv: 1e7, folio: 'A-1' })])[0]!;
const oct = (name: string): HoldingLookthrough => lookthroughOf(held(name), october);
const splitOf = (lt: Pick<HoldingLookthrough, 'equity' | 'debt' | 'sleeveSum'>): ArbitrageSplit => { const s = arbitrageSplit(lt, map); assert.ok(!('notSplit' in s), JSON.stringify(s)); return s; };
const r4 = (x: number): number => Math.round(x * 1e4) / 1e4;
const near = (a: number, b: number, what: string): void => assert.ok(Math.abs(a - b) < 1e-4, `${what}: ${a} is not ${b}`);
/** A mix as amounts of the whole fund, percent, four decimals. */
const amounts = (rows: readonly WeightRow[], part: number): Record<string, number> => Object.fromEntries(rows.map((r) => [r.label, r4((r.pct * part) / 100)]));

describe('the two parts of an arbitrage fund, by hand, on the frozen October 2026 records', () => {
  test('short legs listed: shares 68.8615, legs -69.1159, debt and cash 100.2543 of which 72.2577% is cash: 27.8129 of debt, 72.1871 of shares and cash', () => {
    const lt = oct('Axis Arbitrage Fund-Reg(G)');
    const s = splitOf(lt);
    /* 100.2543 x (15.1708 + 12.5715)% = 27.8129; the cash lines hold what stands against the legs: never 68.8615 + 72.4414 */
    near(s.debtPct, 27.81285, 'the debt part');
    near(s.cashPct, 72.18715, 'the cash part');
    near(lt.equity!.weightPct + lt.sleeveSum!.shortFuturesPct! + (100.2543 * 72.2577) / 100, s.cashPct, 'shares, legs and cash lines');
    /* the bank papers 15.1708 and the money market fund 12.5715 of 100.2543 */
    assert.deepEqual(amounts(s.debt!.ratings, s.debtPct), { 'A1+': 15.2094, 'Mutual Fund Units': 12.6035 });
    /* the clearing corporation off "Finance" (gone), the net current asset off "Others", which keeps the fund units */
    assert.deepEqual(amounts(s.debt!.sectors, s.debtPct), { Bank: 15.2094, Others: 12.6035 });
    const left = Object.keys(amounts(s.debt!.issuers, s.debtPct));
    assert.equal(left.length, 9);
    assert.ok(!left.includes('Net Current Asset') && !left.includes('Clearing Corporation of India Ltd.') && left.includes('HDFC Bank Ltd.'), left.join(', '));
  });

  test('no short legs listed: 65.0431 of shares and 10.2036% of 34.9569 in cash: 68.61 and 31.39', () => {
    const s = splitOf(oct('Aditya Birla SL Arbitrage Fund(G)'));
    near(s.cashPct, 65.0431 + 3.56686, 'the cash part');
    near(s.debtPct, 31.39004, 'the debt part');
    /* tri-party repo 8.112% off "Miscellaneous" (gone), the net current asset 2.0916% off "Others" 59.6639%: the fund units, 57.5723% */
    assert.deepEqual(amounts(s.debt!.sectors, s.debtPct), { Bank: 11.2645, Others: 20.1255 });
    assert.deepEqual(amounts(s.debt!.ratings, s.debtPct), { 'A1+': 11.2645, 'Mutual Fund Units': 20.1255 });
  });

  test('a negative cash line of -0.4313: it comes off the cash, so 74.1431 of shares and 2.6634 of cash: 76.8065 and 23.1935', () => {
    const s = splitOf(oct('Quant Arbitrage Fund-Reg(G)'));
    near(s.cashPct, 74.1431 + 3.0947 - 0.4313, 'the cash part');
    near(s.debtPct, 23.19353, 'the debt part');
    assert.deepEqual(amounts(s.debt!.ratings, s.debtPct), { SOV: 14.6166, UNRATED: 8.577 });
    assert.deepEqual(amounts(s.debt!.sectors, s.debtPct), { Bank: 8.577, 'G-Sec': 14.6166 });
    assert.ok(s.debt!.issuers.every((r) => r.pct > 0) && !s.debt!.issuers.some((r) => /repo|net current/i.test(r.label)));
  });

  test('no debt papers at all: the whole fund is shares and cash, and it has no debt part', () => {
    assert.deepEqual(splitOf(oct('Samco Arbitrage Fund-Reg(G)')), { cashPct: 100, debtPct: 0, debt: null });
  });

  test('a line named like cash that the source rates as a deposit stays in the debt part', () => {
    const s = splitOf(oct('UTI Arbitrage Fund-Reg(G)'));
    /* 4.3321% of 33.8624 is cash; the clearing corporation's 0.0193% is rated "Deposits" */
    near(s.debtPct, 33.8624 - 1.46695, 'the debt part');
    assert.equal(amounts(s.debt!.issuers, s.debtPct)['Clearing Corporation of India Ltd.'], 0.0065);
    assert.equal(amounts(s.debt!.sectors, s.debtPct).Finance, 0.0065);
    assert.equal(amounts(s.debt!.ratings, s.debtPct).Deposits, 0.0065);
    assert.ok(!('Net Current Asset' in amounts(s.debt!.issuers, s.debtPct)));
  });

  test('a derivative position the source rates as cash goes with the cash: Treasury Bills alone are left', () => {
    const s = splitOf(oct('Helios Arbitrage Fund-Reg(G)'));
    near(s.cashPct, 70.7968 + (29.2032 * 27.4566) / 100, 'the cash part');
    for (const [mix, label] of [['ratings', 'SOV'], ['sectors', 'G-Sec'], ['issuers', 'Treasury Bills']] as const) {
      assert.deepEqual(amounts(s.debt![mix], s.debtPct), { [label]: 21.185 }, mix);
    }
  });
});

/** An invented record: 60 of shares, legs against all of them, 100 of debt and cash of which 65 is cash. */
const record = (over: { equity?: number | null; legs?: number; debt?: Partial<NonNullable<HoldingLookthrough['debt']>> | null } = {}): Pick<HoldingLookthrough, 'equity' | 'debt' | 'sleeveSum'> => {
  const eq = over.equity === undefined ? 60 : over.equity;
  const legs = over.legs ?? -60;
  return {
    equity: eq === null ? null : { weightPct: eq, marketCap: [{ label: 'Large Cap', pct: 100 }], sectors: [{ label: 'Bank', pct: 100 }], companies: [], hedgedPct: 100, hedgedFrom: 'rows' },
    debt: over.debt === null ? null : {
      weightPct: 100, weightFrom: 'rows', sectors: [{ label: 'Others', pct: 65 }, { label: 'Bank', pct: 35 }],
      ratings: [{ label: 'Cash & Equivalent', pct: 65 }, { label: 'A1+', pct: 35 }], issuers: [{ label: 'Net Current Asset', pct: 65 }, { label: 'Omega Bank Ltd.', pct: 35 }], ...over.debt,
    },
    sleeveSum: legs === 0 ? null : { statedEquityPct: eq, statedDebtPct: 100, cashPct: 0, shortFuturesPct: legs, shortOptionsPct: 0, otherDerivativesPct: 0, rule: 'vendor-rows' },
  };
};
const why = (lt: Parameters<typeof arbitrageSplit>[0]): string => { const s = arbitrageSplit(lt, map); assert.ok('notSplit' in s, JSON.stringify(s)); return s.notSplit; };

describe('no guess', () => {
  test('60 of shares, legs of -60, a cash line of 65 and 35 of debt papers: the cash part is 65, never 125', () => {
    const s = splitOf(record());
    assert.deepEqual([s.cashPct, s.debtPct], [65, 35]);
    assert.deepEqual(s.debt, { weightPct: 35, weightFrom: 'rows', ratings: [{ label: 'A1+', pct: 100 }], sectors: [{ label: 'Bank', pct: 100 }], issuers: [{ label: 'Omega Bank Ltd.', pct: 100 }] });
  });
  test('a record without shares, without a rating split, or whose parts do not add up to 100 is not split, and says why', () => {
    assert.equal(why(record({ equity: null })), NO_SHARES);
    assert.equal(why(record({ debt: null })), NO_RATING_SPLIT);
    assert.equal(why(record({ debt: { ratings: [] } })), NO_RATING_SPLIT);
    assert.equal(why(record({ debt: { ratings: [{ label: 'Cash & Equivalent', pct: 60 }, { label: 'A1+', pct: 35 }] } })), NO_RATING_SPLIT);
    /* 60 - 50 + 100 = 110; without legs 60 + 100 = 160 */
    assert.equal(why(record({ legs: -50 })), NOT_A_HUNDRED);
    assert.equal(why(record({ legs: 0 })), NOT_A_HUNDRED);
    /* the source's own weight does not add up, and 100 less the shares was taken for it */
    assert.equal(why(record({ legs: 0, debt: { weightPct: 40, weightFrom: 'complement' } })), NOT_A_HUNDRED);
    /* more cash than debt and cash together: a derivative line of -5 */
    assert.equal(why(record({ debt: { ratings: [{ label: 'Cash & Equivalent', pct: 105 }, { label: 'Derivatives', pct: -5 }] } })), NOT_A_HUNDRED);
  });
  test('cash the sector lines cannot hold: the sectors of the debt part are not known; the ratings and issuers are', () => {
    /* tri-party repo of 65 is filed under "Miscellaneous", which has 10 here, and "Others" has 20: it fits neither */
    const s = splitOf(record({ debt: { sectors: [{ label: 'Miscellaneous', pct: 10 }, { label: 'Others', pct: 20 }, { label: 'Bank', pct: 70 }], issuers: [{ label: 'Tri-Party Repo (TREPS)', pct: 65 }, { label: 'Omega Bank Ltd.', pct: 35 }] } }));
    assert.deepEqual([s.debt!.sectors, s.debt!.issuers], [[], [{ label: 'Omega Bank Ltd.', pct: 100 }]]);
    /* where "Others" can hold it, it comes off "Others" */
    const o = splitOf(record({ debt: { sectors: [{ label: 'Miscellaneous', pct: 10 }, { label: 'Others', pct: 65 }, { label: 'Bank', pct: 25 }], issuers: [{ label: 'Tri-Party Repo (TREPS)', pct: 65 }, { label: 'Omega Bank Ltd.', pct: 35 }] } }));
    assert.deepEqual(amounts(o.debt!.sectors, o.debtPct), { Miscellaneous: 10, Bank: 25 });
  });
  test('cash the issuer list does not name is in what the list leaves out, or no issuer line can be told from it', () => {
    /* the list gives 35 of 100: the 65 it leaves out is the cash */
    assert.deepEqual(splitOf(record({ debt: { issuers: [{ label: 'Omega Bank Ltd.', pct: 35 }] } })).debt!.issuers, [{ label: 'Omega Bank Ltd.', pct: 100 }]);
    /* it gives 80, none of it cash by name: it leaves out only 20, so 45 of the cash is among names that do not say so */
    assert.deepEqual(splitOf(record({ debt: { issuers: [{ label: 'Omega Bank Ltd.', pct: 80 }] } })).debt!.issuers, []);
  });
});

describe('which funds', () => {
  const arb = (h: Holding, sourceKey: string | null = h.instrumentName, over: Partial<HoldingLookthrough> = {}): boolean => isArbitrageHolding({ h, lt: { ...lookthroughOf(h, october), sourceKey, ...over } } as Item);
  test('by the category or by the name (the owner, 4 Dec 2026), under any asset class', () => {
    assert.ok(arb(held('Axis Arbitrage Fund-Reg(G)')));
    assert.ok(arb(held('Axis Arbitrage Fund-Reg(G)', '')));
    assert.ok(arb(held('Axis Arbitrage Fund-Reg(G)', 'Arbitrage Fund', 'Equity')));
    assert.ok(arb(held('Omega Income Plus Fund', 'Arbitrage Fund'), null));
  });
  test('no fund of funds ("Income Plus Arbitrage"), no share held directly, no other hybrid fund', () => {
    const fof = held('Axis Income Plus Arbitrage Passive FOF-Reg(G)', 'Fund of Funds', 'Debt');
    assert.ok(isHedgedScheme(fof.categoryLabel, fof.instrumentName, ''), 'its name says arbitrage');
    assert.deepEqual(lookthroughOf(fof, october).exclusions.map((e) => e.code), ['fund-of-funds']);
    assert.equal(arb(fof), false);
    assert.equal(arb(held('HDFC Bank Ltd.', 'Arbitrage Fund', 'Equity', 'Direct Equity'), 'HDFC Bank Ltd.', { provider: 'direct-equity' }), false);
    for (const [name, cat] of [['Axis Equity Savings Fund-Reg(G)', 'Equity Savings'], ['Axis Balanced Advantage Fund-Reg(G)', 'Balanced Advantage'], ['Axis Multi Asset Allocation Fund-Reg(G)', 'Multi Asset Allocation']] as const) {
      assert.equal(arb(held(name, cat)), false, name);
    }
  });
  test('a book without one: the holdings are the very same lists, and there is nothing to say', () => {
    const h = held('Axis Balanced Advantage Fund-Reg(G)', 'Balanced Advantage');
    const items: Item[] = [{ h, lt: lookthroughOf(h, october), cmv: 1 }];
    const a = arbitrageItems(items, map);
    assert.ok(a.equityItems === items && a.debtItems === items && a.splits.size === 0 && a.parts === null);
  });
});

describe('every arbitrage record of the committed month', () => {
  const names = Object.keys(now.HYBRID_ANALYTICS!).filter((k) => isHedgedScheme(null, k, k));
  const records = new Map(bookHoldings(xlsx, names.map((name, i) => bookRow({ name, cat: 'Arbitrage Fund', asset: 'Hybrid', mv: 1e7, folio: `A-${i}` }))).map((h) => [h.instrumentName, lookthroughOf(h, committedLookthroughContext())]));
  const read = (k: string): HoldingLookthrough => records.get(k)!;
  test('each is split, its parts add up to 100, and the cash part is its shares, its legs and its cash', () => {
    assert.ok(names.length > 0 && names.every((k) => read(k).sourceKey === k), 'each name is read with its own record');
    const kept = names.flatMap((k) => { const s = arbitrageSplit(read(k), map); return 'notSplit' in s ? [`${k}: ${s.notSplit}`] : []; });
    assert.deepEqual(kept, [], 'a record of this month cannot be split: the analytics count it as held');
    for (const k of names) {
      const lt = read(k);
      const s = splitOf(lt);
      assert.ok(Math.abs(s.cashPct + s.debtPct - 100) < 1e-9 && s.cashPct >= lt.equity!.weightPct - 0.75 && s.debtPct >= 0, `${k}: ${s.cashPct} and ${s.debtPct}`);
      const legs = (lt.sleeveSum?.shortFuturesPct ?? 0) + (lt.sleeveSum?.shortOptionsPct ?? 0) + (lt.sleeveSum?.otherDerivativesPct ?? 0);
      const cash = lt.debt!.ratings.filter((r) => ratingOf(map, r.label)?.group === CASH_LINE).reduce((t, r) => t + (r.pct * lt.debt!.weightPct) / 100, 0);
      assert.ok(Math.abs(lt.equity!.weightPct + legs + cash - s.cashPct) <= 0.02, `${k}: shares, legs and cash lines give ${lt.equity!.weightPct + legs + cash}, not ${s.cashPct}`);
    }
  });
  test('the debt part has no cash and no line below 0; its ratings add up to 100, its sectors and issuers to no more', () => {
    for (const k of names) {
      const s = splitOf(read(k));
      if (s.debt === null) { assert.equal(s.debtPct, 0, k); continue; }
      const total = (rows: readonly WeightRow[]): number => rows.reduce((t, r) => t + r.pct, 0);
      assert.ok(Math.abs(total(s.debt.ratings) - 100) < 0.02, `${k}: ratings ${total(s.debt.ratings)}`);
      assert.ok(!s.debt.ratings.some((r) => ratingOf(map, r.label)?.group === CASH_LINE), k);
      for (const mix of ['sectors', 'issuers', 'ratings'] as const) {
        assert.ok(total(s.debt[mix]) < 100.02, `${k}: ${mix} ${total(s.debt[mix])}`);
        assert.ok(s.debt[mix].every((r) => r.pct > -0.005), `${k}: ${mix} ${JSON.stringify(s.debt[mix].filter((r) => r.pct <= 0))}`);
      }
      assert.ok(s.debt.sectors.length > 0, `${k}: its sectors are known`);
      /* what is left of the lines named like cash is a deposit, never above 0.05% of the fund */
      const cashNamed = s.debt.issuers.filter((r) => notAnIssuer(r.label)?.mapLabel === 'Cash & Equivalent');
      assert.ok(cashNamed.reduce((t, r) => t + (r.pct * s.debtPct) / 100, 0) < 0.05, `${k}: ${JSON.stringify(cashNamed)}`);
    }
  });
});

// the owner, 30 Dec 2026: "just apply it to arbitrage funds, leave other hybrid funds as it is, no change"
describe('every other hybrid record of the committed month', () => {
  test('none is split, also where its record lists short futures: the blocks read the very same list', () => {
    const names = Object.keys(now.HYBRID_ANALYTICS!).filter((k) => !isHedgedScheme(null, k, k));
    const items = bookHoldings(xlsx, names.map((name, i) => bookRow({ name, cat: 'Hybrid Fund', asset: 'Hybrid', mv: 1e7, folio: `B-${i}` }))).map((h): Item => ({ h, lt: lookthroughOf(h, committedLookthroughContext()), cmv: 1 }));
    const hedged = items.filter((x) => (x.lt.sleeveSum?.shortFuturesPct ?? 0) < 0).map((x) => x.h.instrumentName);
    assert.ok(hedged.some((n) => /Equity Savings/.test(n)) && hedged.some((n) => /Balanced Advantage/.test(n)) && hedged.some((n) => /Multi Asset/.test(n)), hedged.join('; '));
    const a = arbitrageItems(items, map);
    assert.ok(a.equityItems === items && a.debtItems === items && a.splits.size === 0 && a.parts === null);
  });
});
