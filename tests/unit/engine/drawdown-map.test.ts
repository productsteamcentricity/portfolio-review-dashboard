// covers: E-149 M12a
// The class-to-index map of the drawdown comparison (engine/drawdown-map.ts; the owner's rulings of 3 Dec 2026) on
// synthetic series. Every figure is worked by hand:
// - all classes, month-end points 31 Jan, 28 Feb, 31 Mar 2026, weights equity 50 (large / mid / small 60 / 30 / 10, so
//   30 / 15 / 5), debt 30 (Composite), hybrid 10, gold 5, REITs and InvITs 5; February returns -20%, -40%, -60%, +10%,
//   -10%, +20%, 0%: 0.3 x 0.8 + 0.15 x 0.6 + 0.05 x 0.4 + 0.3 x 1.1 + 0.1 x 0.9 + 0.05 x 1.2 + 0.05 x 1 = 0.88, so the
//   blend falls 12% and, flat in March, has not recovered;
// - gold with no series: left out, the rest scaled by 1 / 0.95: (0.88 - 0.06) / 0.95 - 1 = -0.13 / 0.95;
// - debt Gilt Fund 1, Long Duration Fund 1, Medium to Long Duration Fund 1, Corporate Bond Fund 1: gilt 0.5, Composite
//   0.5; gilt -10%, Composite flat: -5%;
// - equity alone, market cap 6 / 3 / 1: 0.6 x 0.8 + 0.3 x 0.6 + 0.1 x 0.4 = 0.70: -30%;
// - a hole: Nifty 100 on 1 to 5 Jan at 100, 50, 80, 80, 100 and Composite on 1, 3, 4, 5 Jan at 100 (no 2 Jan), 50 / 50,
//   daily points: the blend uses 1, 3, 4, 5 Jan only (2 Jan never filled): 0.5 x 0.8 + 0.5 = 0.9, so -10%;
// - a row after the as-on date: dropped before anything is measured;
// - (W-21, owner 3 Dec 2026) equity with no market cap split, measured against the Nifty 500: weights equity 50
//   (Nifty 500), debt 30 (Composite), hybrid 10, gold 5, REITs and InvITs 5; February returns Nifty 500 -25%,
//   Composite +10%, Hybrid -10%, gold +20%, REITs 0%: 0.5 x 0.75 + 0.3 x 1.1 + 0.1 x 0.9 + 0.05 x 1.2 + 0.05 x 1
//   = 0.375 + 0.33 + 0.09 + 0.06 + 0.05 = 0.905, so the blend falls 9.5% to 28 Feb and, flat in March, has not
//   recovered. (Had the Nifty 100 been used in its place, -20% in February: 0.88 + ... would differ: 0.4 + 0.53 = 0.93.)
// - (W-21, Gate B S2) as-on 31 May, the hybrid index ends 31 Mar: the period ends 31 Mar, said in a note and flagged.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CLASS_LABEL,
  compareClassDrawdowns,
  DRAWDOWN_CLASS_MAP,
  DRAWDOWN_SERIES,
  GILT_LONG_RANKS,
  DEFAULTS_AWAITING_OWNER,
  debtRoute,
  isGiltOrLongDuration,
  mapClassWeights,
  NOTE_TEXT,
  type DrawdownClassInput,
  type DrawdownSeriesId,
} from '../../../app/src/engine/drawdown-map.ts';
import { ymdToDay } from '../../../app/src/engine/dates.ts';
import type { IndexPoint, IndexSeriesSet } from '../../../app/src/model/index-series.ts';
import config from '../../../app/src/config/performance.json' with { type: 'json' };

const day = (y: number, m: number, d: number): number => ymdToDay(y, m, d)!;
const ME = [day(2026, 1, 31), day(2026, 2, 28), day(2026, 3, 31)];
const pts = (levels: number[], days: number[] = ME): IndexPoint[] => levels.map((level, i) => ({ day: days[i]!, level }));
const AS_ON = day(2026, 3, 31);
const setOf = (series: Partial<Record<DrawdownSeriesId, readonly IndexPoint[]>>, asOn: number = AS_ON): IndexSeriesSet => ({ asOn, series });
const close = (a: number | null | undefined, b: number): void => assert.ok(a !== null && a !== undefined && Math.abs(a - b) < 1e-12, `${a} is not ${b}`);

const ALL: Partial<Record<DrawdownSeriesId, IndexPoint[]>> = {
  NIFTY_100_TRI: pts([100, 80, 80]),
  NIFTY_MIDCAP_150_TRI: pts([100, 60, 60]),
  NIFTY_SMALLCAP_250_TRI: pts([100, 40, 40]),
  CRISIL_10Y_GILT: pts([100, 90, 90]),
  CRISIL_COMPOSITE_BOND: pts([1000, 1100, 1100]),
  CRISIL_HYBRID_50_50_MODERATE: pts([1000, 900, 900]),
  GOLD: pts([100, 120, 120]),
  SILVER: pts([100, 100, 100]),
  NIFTY_REITS_INVITS: pts([1000, 1000, 1000]),
};
const NONE: DrawdownClassInput = { equity: 0, equityMarketCap: null, debt: [], hybrid: 0, gold: 0, silver: 0, reitsInvits: 0 };
const MIX: DrawdownClassInput = {
  equity: 50,
  equityMarketCap: { large: 60, mid: 30, small: 10 },
  debt: [{ category: 'Corporate Bond Fund', weight: 30 }],
  hybrid: 10,
  gold: 5,
  silver: 0,
  reitsInvits: 5,
};

describe('the map', () => {
  test('one line per sleeve, each with the owner\'s ruling and a series that exists', () => {
    const ids = new Set(DRAWDOWN_SERIES.map((s) => s.id));
    assert.equal(new Set(DRAWDOWN_CLASS_MAP.map((l) => l.sleeve)).size, DRAWDOWN_CLASS_MAP.length);
    for (const l of DRAWDOWN_CLASS_MAP) {
      assert.ok(ids.has(l.series), l.sleeve);
      assert.ok(l.ruling.length > 0, l.sleeve);
    }
    // CRISIL files fill PR only; equity and REITs and InvITs read total return like the Index TRI files
    for (const s of DRAWDOWN_SERIES) {
      if (s.publisher === 'CRISIL') assert.equal(s.file.column, 'PR Prices');
      if (s.publisher === 'NSE Indices') assert.equal(s.file.column, 'TR Prices');
      if (s.id === 'GOLD' || s.id === 'SILVER') assert.equal(s.ownRow, false);
    }
  });

  test('gilt and long duration are the category table\'s debt ranks 15 and 16, first match', () => {
    assert.deepEqual([...GILT_LONG_RANKS], [15, 16]);
    const ranks = (config as unknown as { debt: Array<{ match: string; rank: number }> }).debt.filter((m) => GILT_LONG_RANKS.has(m.rank)).map((m) => m.match);
    assert.deepEqual(ranks, ['constant', 'gilt|g ?sec', 'long ?duration']);
    for (const c of ['Gilt Fund', 'Gilt Fund with 10 year constant duration', 'Gilt Fund with 10 year constan', 'Long Duration Fund', 'Debt: Gilt']) assert.equal(isGiltOrLongDuration(c), true, c);
    for (const c of ['Medium to Long Duration Fund', 'Corporate Bond Fund', 'Dynamic Bond', 'Liquid Fund', 'Medium Duration Fund', '', null]) assert.equal(isGiltOrLongDuration(c), false, String(c));
  });
});

describe('the blend', () => {
  test('all classes: -12%, not recovered; gold has no row of its own', () => {
    const r = compareClassDrawdowns(setOf(ALL), MIX);
    const w = Object.fromEntries(r.weights.legs.map((l) => [l.series, l.weight]));
    close(w.NIFTY_100_TRI, 0.3);
    close(w.NIFTY_MIDCAP_150_TRI, 0.15);
    close(w.NIFTY_SMALLCAP_250_TRI, 0.05);
    close(w.CRISIL_COMPOSITE_BOND, 0.3);
    close(w.CRISIL_HYBRID_50_50_MODERATE, 0.1);
    close(w.GOLD, 0.05);
    close(w.NIFTY_REITS_INVITS, 0.05);
    assert.deepEqual(r.weights.leftOut, []);
    close(r.comparison!.blend!.result.maxDrawdown, -0.12);
    assert.equal(r.comparison!.blend!.result.recovered, false);
    assert.ok(!r.comparison!.indices.some((ix) => ix.id === 'GOLD' || ix.id === 'SILVER'));
    assert.equal(r.comparison!.indices.length, 6);
    assert.deepEqual(r.notes.map((n) => n.code), ['index-data-only', 'crisil-as-published']);
  });

  test('a class with no series is left out and the rest scaled to 100%, with a note', () => {
    const { GOLD: _g, ...noGold } = ALL;
    const r = compareClassDrawdowns(setOf(noGold), MIX);
    assert.deepEqual(r.weights.leftOut, [{ assetClass: 'gold', share: 0.05, reason: 'no-series-for-period' }]);
    close(r.weights.legs.reduce((s, l) => s + l.weight, 0), 1);
    close(r.comparison!.blend!.result.maxDrawdown, -0.13 / 0.95);
    assert.equal(r.notes[1]!.code, 'class-left-out');
    assert.equal(r.notes[1]!.text, 'Gold is left out of the blend because no index series covers the period; the other classes are scaled to 100%.');
    // one point in the period is no series either
    const short = compareClassDrawdowns(setOf({ ...ALL, GOLD: pts([100]) }), MIX);
    assert.equal(short.weights.leftOut[0]!.assetClass, 'gold');
  });

  test('a missing part leaves the whole class out (default awaiting the owner)', () => {
    const { NIFTY_SMALLCAP_250_TRI: _s, ...noSmall } = ALL;
    const r = compareClassDrawdowns(setOf(noSmall), MIX);
    assert.deepEqual(r.weights.leftOut.map((l) => [l.assetClass, l.reason]), [['equity', 'no-series-for-period']]);
    assert.ok(!r.weights.legs.some((l) => l.sleeve.startsWith('equity')));
    // a part weighted 0 needs no series
    const largeOnly = mapClassWeights({ ...NONE, equity: 1, equityMarketCap: { large: 1, mid: 0, small: 0 } }, (id) => id === 'NIFTY_100_TRI');
    assert.deepEqual(largeOnly.legs, [{ sleeve: 'equity-large', series: 'NIFTY_100_TRI', weight: 1 }]);
  });

  test('gilt and Composite split: -5%', () => {
    const debt = [
      { category: 'Gilt Fund', weight: 1 },
      { category: 'Long Duration Fund', weight: 1 },
      { category: 'Medium to Long Duration Fund', weight: 1 },
      { category: 'Corporate Bond Fund', weight: 1 },
    ];
    const r = compareClassDrawdowns(setOf({ ...ALL, CRISIL_COMPOSITE_BOND: pts([1000, 1000, 1000]) }), { ...NONE, debt });
    assert.deepEqual(r.weights.legs, [
      { sleeve: 'debt-gilt-long', series: 'CRISIL_10Y_GILT', weight: 0.5 },
      { sleeve: 'debt-other', series: 'CRISIL_COMPOSITE_BOND', weight: 0.5 },
    ]);
    close(r.comparison!.blend!.result.maxDrawdown, -0.05);
  });

  test('market-cap split 6 / 3 / 1: -30%', () => {
    const r = compareClassDrawdowns(setOf(ALL), { ...NONE, equity: 7, equityMarketCap: { large: 6, mid: 3, small: 1 } });
    assert.deepEqual(r.weights.legs.map((l) => [l.series, Math.round(l.weight * 1e12) / 1e12]), [['NIFTY_100_TRI', 0.6], ['NIFTY_MIDCAP_150_TRI', 0.3], ['NIFTY_SMALLCAP_250_TRI', 0.1]]);
    close(r.comparison!.blend!.result.maxDrawdown, -0.3);
    assert.deepEqual(r.notes.map((n) => n.code), ['index-data-only']);
  });

  test('a hole in one series: the blend uses common days only, never a filled one', () => {
    const jan = [1, 2, 3, 4, 5].map((d) => day(2026, 1, d));
    const series = {
      NIFTY_100_TRI: pts([100, 50, 80, 80, 100], jan),
      CRISIL_COMPOSITE_BOND: pts([100, 100, 100, 100], [jan[0]!, jan[2]!, jan[3]!, jan[4]!]),
    };
    const r = compareClassDrawdowns(setOf(series, day(2026, 1, 5)), { ...NONE, equity: 1, equityMarketCap: { large: 1, mid: 0, small: 0 }, debt: [{ category: null, weight: 1 }] }, { sampling: 'daily' });
    close(r.comparison!.blend!.result.maxDrawdown, -0.1);
    assert.equal(r.comparison!.blend!.daysDropped, 1);
  });

  test('a row after the as-on date is ignored, and a late series moves the start with a note', () => {
    const later = { ...ALL, NIFTY_100_TRI: [...ALL.NIFTY_100_TRI!, { day: day(2026, 4, 30), level: 1 }] };
    const r = compareClassDrawdowns(setOf(later), MIX);
    close(r.comparison!.blend!.result.maxDrawdown, -0.12);
    assert.equal(r.comparison!.window!.to, AS_ON);
    const late = compareClassDrawdowns(setOf({ ...ALL, NIFTY_REITS_INVITS: pts([1000, 1000], ME.slice(1)) }), MIX);
    assert.equal(late.comparison!.window!.from, ME[1]);
    assert.equal(late.notes.at(-1)!.text, 'The comparison starts on 28 Feb 2026, the first day for which every index used has data.');
  });

  test('nothing held or nothing usable: no blend, a note', () => {
    const r = compareClassDrawdowns(setOf({}), MIX);
    assert.equal(r.comparison, null);
    assert.equal(r.notes.at(-1)!.code, 'nothing-to-blend');
    assert.throws(() => mapClassWeights({ ...NONE, hybrid: -1 }, () => true), /at least 0/);
  });
});

// ---- W-21: the owner's rulings of 3 Dec 2026 ------------------------------------------------------------------

describe('the owner\'s rulings of 3 Dec 2026', () => {
  const N500 = pts([100, 75, 75]);
  test('equity with no market cap split: the Nifty 500, with a note; known answer -9.5%', () => {
    const r = compareClassDrawdowns(setOf({ ...ALL, NIFTY_500_TRI: N500 }), { ...MIX, equityMarketCap: null });
    assert.equal(r.weights.equityBasis, 'nifty-500');
    assert.deepEqual(r.weights.leftOut, []);
    const w = Object.fromEntries(r.weights.legs.map((l) => [l.series, l.weight]));
    close(w.NIFTY_500_TRI, 0.5);
    assert.equal(w.NIFTY_100_TRI, undefined);
    assert.equal(r.weights.legs.find((l) => l.series === 'NIFTY_500_TRI')!.sleeve, 'equity-whole');
    close(r.comparison!.blend!.result.maxDrawdown, -0.095);
    assert.equal(r.comparison!.blend!.result.peakDay, ME[0]);
    assert.equal(r.comparison!.blend!.result.troughDay, ME[1]);
    assert.equal(r.comparison!.blend!.result.recovered, false);
    assert.deepEqual(r.notes.map((n) => n.code), ['index-data-only', 'equity-nifty-500', 'crisil-as-published']);
    assert.equal(r.notes[1]!.text, 'Equity is measured against the Nifty 500 TRI because its large, mid and small cap split is not available.');
    assert.ok(r.comparison!.indices.some((ix) => ix.id === 'NIFTY_500_TRI'));
    // a split whose parts are all 0 is no split either
    const zero = compareClassDrawdowns(setOf({ ...ALL, NIFTY_500_TRI: N500 }), { ...MIX, equityMarketCap: { large: 0, mid: 0, small: 0 } });
    close(zero.comparison!.blend!.result.maxDrawdown, -0.095);
    // no Nifty 500 series: equity is left out, with the left-out note and not the Nifty 500 one
    const none = compareClassDrawdowns(setOf(ALL), { ...MIX, equityMarketCap: null });
    assert.deepEqual(none.weights.leftOut.map((l) => [l.assetClass, l.reason]), [['equity', 'no-series-for-period']]);
    assert.ok(!none.notes.some((n) => n.code === 'equity-nifty-500'));
    // with a split, the Nifty 500 takes no part
    const split = compareClassDrawdowns(setOf({ ...ALL, NIFTY_500_TRI: N500 }), MIX);
    assert.equal(split.weights.equityBasis, 'market-cap-split');
    close(split.comparison!.blend!.result.maxDrawdown, -0.12);
  });

  test('Dynamic Bond, Medium to Long Duration and target-maturity gilt index funds: "Composite Bond"', () => {
    for (const c of [
      'Dynamic Bond', 'Dynamic Bond Fund', 'Debt: Dynamic Bond',
      'Medium to Long Duration Fund', 'Debt: Medium to Long Duration',
      'Index Funds - G-Sec', 'Other Scheme - Index Funds', 'Index Fund', 'Target Maturity Gilt Index Fund',
      'Debt: Target Maturity G-Sec', 'Target Maturity SDL',
    ]) {
      assert.equal(isGiltOrLongDuration(c), false, c);
      const w = mapClassWeights({ ...NONE, debt: [{ category: c, weight: 1 }] }, () => true);
      assert.deepEqual(w.legs, [{ sleeve: 'debt-other', series: 'CRISIL_COMPOSITE_BOND', weight: 1 }], c);
    }
    for (const c of ['Gilt Fund', 'Gilt Fund with 10 year constant duration', 'Long Duration Fund']) {
      const w = mapClassWeights({ ...NONE, debt: [{ category: c, weight: 1 }] }, () => true);
      assert.deepEqual(w.legs, [{ sleeve: 'debt-gilt-long', series: 'CRISIL_10Y_GILT', weight: 1 }], c);
    }
  });

  test('the two bullion series are inside the blend only: no row of their own anywhere', () => {
    const r = compareClassDrawdowns(setOf(ALL), { ...MIX, silver: 5 });
    assert.ok(r.weights.legs.some((l) => l.series === 'GOLD') && r.weights.legs.some((l) => l.series === 'SILVER'));
    assert.deepEqual(r.comparison!.indices.map((ix) => ix.id).filter((id) => id === 'GOLD' || id === 'SILVER'), []);
    const text = JSON.stringify(r);
    // neither level of either series is in the result (gold 120, silver 100 are levels; 100 is also the blend base)
    assert.ok(!text.includes('120'), 'a gold level in the result');
    for (const s of DRAWDOWN_SERIES) if (s.id === 'GOLD' || s.id === 'SILVER') assert.equal(s.ownRow, false);
  });
});

// ---- W-21: Gate B S2, S4, S5 -----------------------------------------------------------------------------------

const ME5 = [...ME, day(2026, 4, 30), day(2026, 5, 31)];
const LARGE_ONLY: DrawdownClassInput = { ...NONE, equity: 1, equityMarketCap: { large: 1, mid: 0, small: 0 } };
const FLAG_NOTES = new Set(['late-start', 'early-end', 'blend-only-gap', 'no-common-period']);

/** Every reason `flagged` is true is shown: a visible row's own field, the blend's missing months, or a note. */
function explained(r: ReturnType<typeof compareClassDrawdowns>): boolean {
  if (!r.flagged) return true;
  const c = r.comparison!;
  return c.indices.some((ix) => ix.missingMonths.length > 0 || ix.startsLate || ix.endsEarly)
    || (c.blend?.missingMonths.length ?? 0) > 0
    || r.notes.some((n) => FLAG_NOTES.has(n.code));
}

describe('flags and notes (W-21)', () => {
  test('S2: a series that ends early cuts the period short: which, to what day, a note, and the flag', () => {
    const r = compareClassDrawdowns(
      setOf({ NIFTY_100_TRI: pts([100, 90, 95, 100, 101], ME5), CRISIL_HYBRID_50_50_MODERATE: pts([1000, 990, 980]) }, ME5[4]),
      { ...LARGE_ONLY, hybrid: 1 },
    );
    assert.deepEqual(r.endsEarly, { series: ['CRISIL_HYBRID_50_50_MODERATE'], to: ME[2] });
    assert.equal(r.comparison!.window!.to, ME[2]);
    assert.equal(r.flagged, true);
    assert.equal(r.comparison!.flagged, true);
    assert.equal(r.notes.find((n) => n.code === 'early-end')!.text,
      'The comparison ends on 31 Mar 2026, the last day for which every index used has data: the data for CRISIL Hybrid 50+50 - Moderate Index ends there.');
    // all series ending together: no such note
    const same = compareClassDrawdowns(setOf(ALL), MIX);
    assert.equal(same.endsEarly, null);
    assert.ok(!same.notes.some((n) => n.code === 'early-end'));
  });

  test('S5: a gap in a bullion series alone is explained without a row of its own', () => {
    // gold has no point in February; the Nifty 100 has every month
    const r = compareClassDrawdowns(setOf({ NIFTY_100_TRI: pts([100, 90, 95]), GOLD: [{ day: ME[0]!, level: 100 }, { day: ME[2]!, level: 100 }] }), { ...LARGE_ONLY, gold: 1 });
    assert.equal(r.flagged, true);
    assert.ok(!r.comparison!.indices.some((ix) => ix.id === 'GOLD'));
    assert.equal(r.notes.find((n) => n.code === 'blend-only-gap')!.text,
      'Gold, used inside the blend only, has no data on some days of the period; the blend uses only the days every series has.');
    assert.ok(explained(r));
    // a bullion series that ends early is named by its class only
    const early = compareClassDrawdowns(setOf({ NIFTY_100_TRI: pts([100, 90, 95, 96, 97], ME5), SILVER: pts([100, 101, 102]) }, ME5[4]), { ...LARGE_ONLY, silver: 1 });
    assert.match(early.notes.find((n) => n.code === 'early-end')!.text, /the data for Silver ends there\.$/);
    assert.ok(explained(early));
  });

  test('every flag shown is explained, over the cases of this file', () => {
    const jan = [1, 2, 3, 4, 5].map((d) => day(2026, 1, d));
    const cases = [
      compareClassDrawdowns(setOf(ALL), MIX),
      compareClassDrawdowns(setOf({ ...ALL, NIFTY_REITS_INVITS: pts([1000, 1000], ME.slice(1)) }), MIX),
      compareClassDrawdowns(setOf({ NIFTY_100_TRI: pts([100, 50, 80, 80, 100], jan), CRISIL_COMPOSITE_BOND: pts([100, 100, 100, 100], [jan[0]!, jan[2]!, jan[3]!, jan[4]!]) }, jan[4]), { ...LARGE_ONLY, debt: [{ category: null, weight: 1 }] }, { sampling: 'daily' }),
      // no overlap at all: said in a note
      compareClassDrawdowns(setOf({ NIFTY_100_TRI: pts([100, 90], ME.slice(0, 2)), CRISIL_HYBRID_50_50_MODERATE: pts([100, 90], [day(2026, 3, 30), ME[2]!]) }), { ...LARGE_ONLY, hybrid: 1 }),
    ];
    for (const r of cases) assert.ok(explained(r), JSON.stringify(r.notes));
    assert.ok(cases[3]!.flagged && cases[3]!.notes.some((n) => n.code === 'no-common-period'));
  });

  test('S4: every behaviour still the author\'s own is marked in code, and the list matches the marks', async () => {
    const fs = await import('node:fs');
    const marks = (rel: string): number => (fs.readFileSync(new URL(rel, import.meta.url), 'utf8').match(/DEFAULT AWAITING THE OWNER/g) ?? []).length;
    const { DEFAULTS_AWAITING_OWNER } = await import('../../../app/src/engine/drawdown-map.ts');
    const { READER_DEFAULTS_AWAITING_OWNER } = await import('../../../app/src/ingest/index-series-files.ts');
    assert.equal(marks('../../../app/src/engine/drawdown-map.ts'), DEFAULTS_AWAITING_OWNER.length);
    assert.equal(marks('../../../app/src/ingest/index-series-files.ts'), READER_DEFAULTS_AWAITING_OWNER.length);
    // the owner has ruled these: no mark on them
    const src = fs.readFileSync(new URL('../../../app/src/engine/drawdown-map.ts', import.meta.url), 'utf8');
    for (const ruled of ['"Nifty 500"', '"Inside the blend only"', '"Composite Bond"']) assert.ok(src.includes(ruled), ruled);
    for (const line of src.split('\n')) if (/DEFAULT AWAITING THE OWNER/.test(line)) assert.ok(!/Nifty 500|Inside the blend|Composite Bond|common period/i.test(line), line);
  });
});

// ---- W-35 (Gate B of the map 2 round: M1, M4, L5) -----------------------------------------------------------------------
// - M1: which index a category gets is unchanged. A gilt index fund that is not target maturity goes to Composite by the
//   author's own wider rule, now marked and carried as a note; target maturity (the owner's) and the rest carry none.
//   Known answer: debt "Index Funds - G-Sec" 1, Composite 100 / 90 / 90: -10%, with the note;
// - M4: gold 100 / 80 / 90 held alone: the blend is gold's own fall, -20% as before, and now carries a note;
// - L5: gold on 1, 15, 31 Jan and silver on 1, 10, 20 Jan, daily: one common day, so nothing is measured, said in a note.

describe('W-35: marked defaults and notes', () => {
  const COMPOSITE = { CRISIL_COMPOSITE_BOND: pts([100, 90, 90]), CRISIL_10Y_GILT: pts([100, 100, 100]) };
  const debtOnly = (category: string): DrawdownClassInput => ({ ...NONE, debt: [{ category, weight: 1 }] });

  test('M1: the route of each category is unchanged; only the wider rule is marked', () => {
    const route = (c: string | null): string => JSON.stringify(debtRoute(c));
    // the owner's: target maturity, Dynamic Bond, Medium to Long Duration go to Composite; gilt funds go to Gilt
    for (const c of ['Target Maturity Gilt Index Fund', 'Debt: Target Maturity G-Sec', 'Target Maturity SDL', 'Dynamic Bond', 'Medium to Long Duration Fund', 'Corporate Bond Fund', '', null]) {
      assert.equal(route(c), '{"gilt":false,"wideRule":false}', String(c));
    }
    for (const c of ['Gilt Fund', 'Gilt Fund with 10 year constant duration', 'Long Duration Fund', 'ETFs - G-Sec', 'G-Sec ETF', 'ETF - Gilt', 'Gilt Fund - Index']) {
      assert.equal(route(c), '{"gilt":true,"wideRule":false}', c);
    }
    // the author's wider rule: a gilt index fund that is not target maturity (still Composite, as before)
    for (const c of ['Index Funds - G-Sec', 'Gilt Index Fund', 'Gsec Index Fund']) assert.equal(route(c), '{"gilt":false,"wideRule":true}', c);
    // an index fund that the category table would not call gilt is Composite either way: nothing wider about it
    assert.equal(route('Other Scheme - Index Funds'), '{"gilt":false,"wideRule":false}');
    assert.ok(DEFAULTS_AWAITING_OWNER.some((d) => /gilt index fund/.test(d)));
  });

  test('M1: a result that used the wider rule carries the note; the figure is what it was', () => {
    const r = compareClassDrawdowns(setOf(COMPOSITE), debtOnly('Index Funds - G-Sec'));
    close(r.comparison!.blend!.result.maxDrawdown, -0.1);
    assert.deepEqual(r.defaultsUsed, ['gilt-index-fund']);
    assert.equal(r.weights.giltIndexFundDefault, true);
    assert.equal(r.notes.find((n) => n.code === 'gilt-index-fund-default')!.text, NOTE_TEXT['gilt-index-fund-default']());
    // the ruled cases and a plain gilt fund carry none
    for (const c of ['Target Maturity Gilt Index Fund', 'Gilt Fund', 'Dynamic Bond']) {
      const q = compareClassDrawdowns(setOf(COMPOSITE), debtOnly(c));
      assert.deepEqual(q.defaultsUsed, [], c);
      assert.ok(!q.notes.some((n) => n.code === 'gilt-index-fund-default'), c);
    }
    // used only when its leg is kept: no Composite series, no leg, no note
    const none = compareClassDrawdowns(setOf({ NIFTY_100_TRI: pts([100, 90, 95]) }), { ...debtOnly('Index Funds - G-Sec'), equity: 1, equityMarketCap: { large: 1, mid: 0, small: 0 } });
    assert.deepEqual(none.defaultsUsed, []);
  });

  test('M4: a portfolio whose every kept part is gold or silver: the figure is unchanged, marked and noted', () => {
    const gold = compareClassDrawdowns(setOf({ GOLD: pts([100, 80, 90]) }), { ...NONE, gold: 1 });
    close(gold.comparison!.blend!.result.maxDrawdown, -0.2);
    assert.equal(gold.flagged, false);
    assert.deepEqual(gold.defaultsUsed, ['blend-only-parts']);
    assert.deepEqual(gold.notes.map((n) => n.code), ['index-data-only', 'blend-only-default']);
    const both = compareClassDrawdowns(setOf({ GOLD: pts([100, 80, 90]), SILVER: pts([100, 100, 100]) }), { ...NONE, gold: 1, silver: 1 });
    close(both.comparison!.blend!.result.maxDrawdown, -0.1);
    assert.deepEqual(both.defaultsUsed, ['blend-only-parts']);
    // with any visible part the note is absent, and so is the mark
    const mixed = compareClassDrawdowns(setOf({ GOLD: pts([100, 80, 90]), NIFTY_100_TRI: pts([100, 90, 95]) }), { ...LARGE_ONLY, gold: 1 });
    assert.deepEqual(mixed.defaultsUsed, []);
    // a gold class left out leaves no blend-only blend either
    assert.deepEqual(compareClassDrawdowns(setOf({}), { ...NONE, gold: 1 }).defaultsUsed, []);
  });

  test('L5: a window with fewer than two common days says nothing was measured', () => {
    const jan = (ds: number[]): number[] => ds.map((d) => day(2026, 1, d));
    const series = {
      GOLD: pts([100, 110, 120], jan([1, 15, 31])),
      SILVER: pts([100, 95, 90], jan([1, 10, 20])),
    };
    const r = compareClassDrawdowns(setOf(series, day(2026, 1, 31)), { ...NONE, gold: 1, silver: 1 }, { sampling: 'daily' });
    assert.notEqual(r.comparison!.window, null);
    assert.equal(r.comparison!.blend!.result.maxDrawdown, null);
    assert.equal(r.flagged, true);
    assert.equal(r.notes.find((n) => n.code === 'blend-not-measured')!.text, 'The index series used share fewer than two days, so no fall in the blend could be measured.');
    // a measured blend carries no such note
    assert.ok(!compareClassDrawdowns(setOf(ALL), MIX).notes.some((n) => n.code === 'blend-not-measured'));
  });
});
