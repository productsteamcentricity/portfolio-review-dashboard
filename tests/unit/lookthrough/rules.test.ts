// covers: E-34 E-37 E-38 E-115 E-116 AC-07 AC-08 KI-041 KI-129 Q-46 Q-47 M4
// The rules under the look-through: the rating map (every label of the committed data, the seven groups against the live
// page's own words), the "under 2%" fold with and without small components (AC-07, AC-08 at engine level), the company
// key and the sleeve split. Expected figures are written out by hand.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { refdataBlock } from '../../helpers/legacy-engine.ts';
import { committedRatingMap, committedRatingMapRaw } from '../../helpers/lookthrough.ts';
import { groupAmounts, parseRatingMap, ratingBuckets, ratingOf, UNMAPPED_GROUP } from '../../../app/src/engine/lookthrough/ratings.ts';
import { buildSeries, DEBT_OTHERS_THRESHOLD_PCT, underLabel, type Amount } from '../../../app/src/engine/lookthrough/others-rule.ts';
import { buildStockIndex, companyIdentity, isOverseasName, namesNoCompany } from '../../../app/src/engine/lookthrough/company.ts';
import { debtSleeveWeight, isHedgedScheme } from '../../../app/src/engine/lookthrough/hybrid.ts';

const prov = { sources: ['test'], method: 'test' };
const map = committedRatingMap();
const amounts = (o: Record<string, number>): Amount[] => Object.entries(o).map(([k, cr]) => ({ key: k, label: k, cr }));
const num = (x: { kind: string; v?: number }): number => (x.kind === 'value' ? Math.round(x.v! * 1e9) / 1e9 : NaN);

describe('rating map (Q-46, the Moderator\'s default, pending the owner)', () => {
  /** Every rating label of the committed analytics. */
  const labels = new Set<string>();
  for (const e of Object.values(refdataBlock('DEBT_ANALYTICS')) as Array<{ rating: object }>) for (const k of Object.keys(e.rating)) labels.add(k);
  for (const e of Object.values(refdataBlock('HYBRID_ANALYTICS')) as Array<{ db?: { rating: object } }>) for (const k of Object.keys(e.db?.rating ?? {})) labels.add(k);

  test('covers every label present in the reference data', () => {
    assert.ok(labels.size >= 30, `${labels.size} labels`);
    assert.deepEqual([...labels].filter((l) => ratingOf(map, l) === null), []);
  });

  test('each label sits where a credit analyst would put it, not where its first letter points', () => {
    const at = (l: string): string => { const m = ratingOf(map, l)!; return `${m.place}|${m.group}${m.inDefault ? '|default' : ''}`; };
    assert.deepEqual(Object.fromEntries(['SOV', 'AAA', 'AAA(CE)', 'A1+', 'Cash & Equivalent', 'UNRATED', 'AA+', 'AA+(SO)', 'AA-(IND)', 'A2+(SO)', 'BBB+', 'D',
      'Derivatives', 'ADR/GDR', 'Mutual Fund Units', 'REITs & InvITs', 'Deposits', 'Equity', 'Gold', 'Silver', 'Rights'].map((l) => [l, at(l)])), {
      SOV: 'high-grade|SOV', AAA: 'high-grade|AAA/A1+', 'AAA(CE)': 'high-grade|AAA/A1+', 'A1+': 'high-grade|AAA/A1+',
      'Cash & Equivalent': 'high-grade|Cash & Equivalents', UNRATED: 'unrated|UNRATED', 'AA+': 'lower-grade|AA+', 'AA+(SO)': 'lower-grade|AA+',
      'AA-(IND)': 'lower-grade|AA & Below', 'A2+(SO)': 'lower-grade|AA & Below', 'BBB+': 'lower-grade|AA & Below', D: 'lower-grade|AA & Below|default',
      Derivatives: 'derivatives|Others', 'ADR/GDR': 'non-credit|Others', 'Mutual Fund Units': 'non-credit|Others', 'REITs & InvITs': 'non-credit|Others',
      Deposits: 'non-credit|Others', Equity: 'non-credit|Others', Gold: 'non-credit|Others', Silver: 'non-credit|Others', Rights: 'non-credit|Others',
    });
    assert.equal(ratingOf(map, ' aa+ (so) ')!.group, 'AA+');
  });

  test('a label the map does not carry gets its own line and is never placed by guess', () => {
    const b = ratingBuckets(amounts({ SOV: 6, 'Brand New Label': 4 }), 10, map, prov);
    assert.deepEqual([b.unmapped!.ratings, num(b.unmapped!.pct), num(b.buckets[0]!.pct), num(b.creditExposure)], [['Brand New Label'], 40, 60, 6]);
    assert.deepEqual(groupAmounts(amounts({ SOV: 6, 'Brand New Label': 4 }), map).map((g) => g.key), ['SOV', UNMAPPED_GROUP]);
  });

  test('F6: exposure without a rating line is said apart: 30 of 100 not rated, the buckets do not stand for it', () => {
    const b = ratingBuckets(amounts({ SOV: 60, 'AA+': 10 }), 100, map, prov);
    assert.deepEqual([num(b.notRated!.cr), num(b.notRated!.pct)], [30, 30]);
    assert.equal(num(b.notRated!.pct) + b.buckets.reduce((s, x) => s + num(x.pct), 0), 100);
    assert.equal(ratingBuckets(amounts({ SOV: 90, 'AA+': 10 }), 100, map, prov).notRated, null);
  });

  test('a malformed file is refused whole', () => {
    const raw = committedRatingMapRaw() as { labels: object[]; version: string; places: object[] };
    assert.throws(() => parseRatingMap({ ...raw, places: raw.places.slice(1) }), /places/);
    assert.throws(() => parseRatingMap({ ...raw, version: '' }), /version/);
    assert.throws(() => parseRatingMap({ ...raw, labels: [...raw.labels, { label: 'aaa', place: 'unrated', group: 'SOV' }] }), /twice/);
    assert.throws(() => parseRatingMap({ ...raw, labels: [{ label: 'X', place: 'bucket-9', group: 'SOV' }] }), /bad row/);
  });
});

describe('the "under 2%" fold of the debt charts (E-116, Q-47)', () => {
  const fold = (o: Record<string, number>, exposure = 100) => buildSeries({
    dimension: 'issuer', basis: 'debt-exposure', exposure, amounts: amounts(o), rule: { kind: 'under', thresholdPct: DEBT_OTHERS_THRESHOLD_PCT },
    foldedLabel: underLabel('issuers', DEBT_OTHERS_THRESHOLD_PCT), restLabel: 'Issuers the source does not list', prov,
  });

  test('AC-07: components under 2% become one named line; 2% itself stays; the full detail is kept', () => {
    const s = fold({ A: 50, B: 40, C: 2, D: 1.9999, E: 1, F: 0.5 }); /* 4.5001 not listed */
    assert.deepEqual(s.shown.map((l) => [l.label, l.kind, num(l.pct)]), [
      ['A', 'component', 50], ['B', 'component', 40], ['C', 'component', 2], ['Other issuers under 2%', 'folded', 3.4999],
      ['Issuers the source does not list', 'not-itemised', 4.5001]]);
    assert.deepEqual([s.folded!.count, num(s.folded!.pct), s.folded!.keys], [3, 3.4999, ['D', 'E', 'F']]);
    assert.equal(s.lines.length, 7);
    for (const ls of [s.lines, s.shown]) assert.ok(Math.abs(ls.reduce((t, l) => t + num(l.pct), 0) - 100) < 1e-6);
  });

  test('AC-08: no component under 2%: no "Others" line and nothing to note', () => {
    const s = fold({ A: 60, B: 38, C: 2 });
    assert.equal(s.folded, null);
    assert.deepEqual(s.shown.map((l) => l.label), ['A', 'B', 'C']);
  });

  test('a small line of what the source does not list is never folded, and one that only rounds is not drawn', () => {
    assert.deepEqual(fold({ A: 99 }).shown.map((l) => [l.kind, num(l.pct)]), [['component', 99], ['not-itemised', 1]]);
    assert.deepEqual(fold({ A: 99.9999 }).lines.map((l) => l.kind), ['component']);
    assert.deepEqual(fold({ A: 102.5 }).lines.map((l) => [l.kind, num(l.pct)]), [['component', 102.5], ['not-itemised', -2.5]]);
  });

  test('a top list keeps its length and folds the rest; no exposure gives no line', () => {
    const top = buildSeries({ dimension: 'equity-sector', basis: 'equity-exposure', exposure: 10, amounts: amounts({ A: 5, B: 3, C: 1, D: 1 }), rule: { kind: 'top', limit: 2 }, foldedLabel: 'Other sectors', restLabel: 'r', prov });
    assert.deepEqual(top.shown.map((l) => [l.label, num(l.pct)]), [['A', 50], ['B', 30], ['Other sectors', 20]]);
    assert.deepEqual(fold({}, 0).lines, []);
  });

  test('a negative component is never folded: a hedge of -8% stays its own line; 1.5 + 1.5 = 3 fold; shown sums to 100', () => {
    const s = fold({ SOV: 60, AAA: 30, 'AA+': 15, 'A1+': 1.5, Cash: 1.5, Derivatives: -8 });
    assert.deepEqual(s.shown.map((l) => [l.label, l.kind, num(l.pct)]), [
      ['SOV', 'component', 60], ['AAA', 'component', 30], ['AA+', 'component', 15], ['Derivatives', 'component', -8], ['Other issuers under 2%', 'folded', 3]]);
    assert.deepEqual([s.folded!.count, num(s.folded!.pct), s.folded!.keys], [2, 3, ['A1+', 'Cash']]);
    assert.ok(Math.abs(s.shown.reduce((t, l) => t + num(l.pct), 0) - 100) < 1e-6);
    /* the same in a top list: A 5, B 3, C 1, D -1 of 8; the first two stay, C folds, D stays */
    const top = buildSeries({ dimension: 'equity-sector', basis: 'equity-exposure', exposure: 8, amounts: amounts({ A: 5, B: 3, C: 1, D: -1 }), rule: { kind: 'top', limit: 2 }, foldedLabel: 'Other sectors', restLabel: 'r', prov });
    assert.deepEqual(top.shown.map((l) => [l.label, num(l.pct)]), [['A', 62.5], ['B', 37.5], ['D', -12.5], ['Other sectors', 12.5]]);
    assert.deepEqual(top.folded!.keys, ['C']);
  });
});

describe('company identity (KI-041)', () => {
  const ret = refdataBlock('STOCK_RET');
  const stocks = buildStockIndex(ret);
  test('spellings of one company share its ISIN', () => {
    const k = (s: string): string => companyIdentity(s, stocks).key;
    assert.match(k('HDFC Bank Ltd.'), /^isin:INE/);
    for (const s of ['HDFC Bank', 'HDFC BANK LIMITED', 'Hdfc Bank Ltd']) assert.equal(k(s), k('HDFC Bank Ltd.'));
  });
  test('an overseas company never takes the ISIN of its Indian namesake: the five of the committed data', () => {
    const names = new Set<string>();
    const add = (st: unknown): void => { for (const [n] of (st ?? []) as Array<[string]>) names.add(n); };
    for (const e of Object.values(refdataBlock('EQUITY_ANALYTICS')) as Array<{ stocks: unknown }>) add(e.stocks);
    for (const e of Object.values(refdataBlock('HYBRID_ANALYTICS')) as Array<{ eq?: { stocks: unknown } }>) add(e.eq?.stocks);
    const twins = [...names].filter((n) => isOverseasName(n) && stocks.has(companyIdentity(n, stocks).key.replace(/^name:| [(]overseas[)]$/g, '')));
    for (const n of ['Cummins Inc', 'Pfizer INC']) assert.ok(twins.includes(n), n);
    for (const n of twins) assert.match(companyIdentity(n, stocks).key, /^name:.* [(]overseas[)]$/);
    assert.notEqual(companyIdentity('Cummins India Ltd.', stocks).key, companyIdentity('Cummins Inc', stocks).key);
  });
  test('cash lines and "Others" name no company', () => {
    for (const s of ['Tri-Party Repo (TREPS)', 'Net Current Asset', 'Cash & Cash Equivalent', 'Others', 'Reverse Repo', '']) assert.equal(namesNoCompany(s), true, s);
    for (const s of ['HDFC Bank Ltd.', 'Reporto Ltd.', 'Otherside Ltd.']) assert.equal(namesNoCompany(s), false, s);
  });
});

describe('hybrid sleeves (E-38)', () => {
  test('the stored debt weight up to a sum of 105, else what the equity weight leaves', () => {
    const w = (e: number | null, d: number | null): unknown => { const x = debtSleeveWeight(e, d); return x && [Math.round(x.weightPct * 1e6) / 1e6, x.weightFrom]; };
    assert.deepEqual([w(60, 45), w(60, 45.01), w(68.8615, 100.2543), w(null, 100), w(60, null), w(null, null)],
      [[45, 'source'], [40, 'complement'], [31.1385, 'complement'], [100, 'source'], [40, 'complement'], null]);
  });
  test('only an arbitrage scheme is hedged (Q-50, the Moderator\'s default, pending the owner)', () => {
    assert.equal(isHedgedScheme('Arbitrage Fund', 'X', 'X'), true);
    assert.equal(isHedgedScheme(null, 'Kotak Equity Arbitrage Fund', 'Kotak Arbitrage Fund(G)'), true);
    assert.equal(isHedgedScheme('Equity Savings', 'X Equity Savings Fund', 'X Equity Savings Fund'), false);
    assert.equal(isHedgedScheme('Balanced Advantage', 'X', 'X'), false);
  });
});
