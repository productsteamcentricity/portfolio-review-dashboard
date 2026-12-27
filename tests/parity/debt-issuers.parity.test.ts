// covers: A-21 KI-129 KI-542 KI-576 KI-577
// CR-0040: the debt look-through's rules are the same on both dashboards. The current page's side is the committed index.html
// (07_engine.js, its debtRules and computeReview); the new dashboard's is app/src/engine/lookthrough. One synthetic book on one
// reference set, with two made-up scheme records, and every name of data/refdata through both sides' rules.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { bookBytes, loadLegacyHost } from '../fixtures/make-books.ts';
import { bookRow, committedLookthroughContext, committedRatingMap, committedRatingMapRaw, holdingsOf } from '../helpers/lookthrough.ts';
import { lookthroughOf, type LookthroughContext } from '../../app/src/engine/lookthrough/provider.ts';
import { itemsOf } from '../../app/src/engine/lookthrough/block.ts';
import { computeDebt } from '../../app/src/engine/lookthrough/debt.ts';
import { computeEquity } from '../../app/src/engine/lookthrough/equity.ts';
import { bondIssuer, notAnIssuer } from '../../app/src/engine/lookthrough/issuer-lines.ts';
import { cashLine, isSovereignGold, metalOf, nameForMetal } from '../../app/src/engine/classify/line-words.ts';
import { partlyPaidOf } from '../../app/src/engine/lookthrough/company.ts';
import { NOT_RATINGS, ratingOf, UNMAPPED_GROUP } from '../../app/src/engine/lookthrough/ratings.ts';
import { ipsDeviation } from '../../app/src/engine/ips.ts';
import { liveSide, liveText, newRun, newStore } from './cio-both.ts';
import { printPage } from '../../app/src/insights/index.ts';
import { present } from '../../app/src/engine/value.ts';
import type { LookthroughSeries } from '../../app/src/model/lookthrough.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const host = loadLegacyHost() as Any;
const E = host.E as Any, REF = host.REF as Any;
const R = (): Any => { assert.ok(E.debtRules, 'the current page has no rules of CR-0040'); return E.debtRules; };
const map = committedRatingMap();
const CR = 1e7;

/** Sovereign gold bonds as base files name them. */
const GOLD_BONDS = ['SGB 2031 Series II', 'RBI Gold Bond', 'GOI Gold Bond', '2.50% Gold Bonds 2028'];
/** Every name the reference data's look-through records use: rating labels, issuers, companies. */
const names = (() => {
  const ratings = new Set<string>(), issuers = new Set<string>(), companies = new Set<string>();
  const debt = (d: Any): void => { for (const k of Object.keys(d?.rating ?? {})) ratings.add(k); for (const k of Object.keys(d?.issuer ?? {})) issuers.add(k); };
  const eq = (e: Any): void => { for (const s of e?.stocks ?? []) companies.add(String(s[0])); };
  for (const r of Object.values(REF.DEBT_ANALYTICS)) debt(r);
  for (const r of Object.values(REF.EQUITY_ANALYTICS)) eq(r);
  for (const r of Object.values(REF.HYBRID_ANALYTICS) as Any[]) { debt(r.db); eq(r.eq); }
  return { ratings: [...ratings], issuers: [...issuers], companies: [...companies] };
})();

describe('CR-0040: one rule for a label on both dashboards', () => {
  test('the rating groups of the current page are the house rating map', () => {
    const raw = committedRatingMapRaw() as { suffixes: string[]; grades: Array<{ label: string; group: string }>; labels: Array<{ label: string; group: string }> };
    const by = (xs: Array<{ label: string; group: string }>): Record<string, string[]> => { const o: Record<string, string[]> = {}; for (const x of xs) (o[x.group === 'Others' ? NOT_RATINGS : x.group] ??= []).push(x.label); return o; };
    assert.deepEqual({ ...R().ratingGroups }, { grades: by(raw.grades), labels: by(raw.labels), suffixes: raw.suffixes });
    const said = [...names.ratings, ...raw.grades.flatMap((g) => [g.label, ` ${g.label.toLowerCase()} (ce)`, `CRISIL ${g.label}/Stable`]), 'No Such Label', 'Default Swap', '', 'BHARAT'];
    for (const l of said) { const g = ratingOf(map, l)?.group ?? UNMAPPED_GROUP; assert.equal(R().ratingGroup(l), g === 'Others' ? NOT_RATINGS : g, `rating label "${l}"`); }
    assert.equal(R().ratingGroup('Derivatives'), 'Non-credit items');
  });
  test('the lines that are no issuer, over every issuer name of the reference data', () => {
    assert.ok(names.issuers.length > 400, `${names.issuers.length} names`);
    let none = 0;
    for (const l of names.issuers) { const n = notAnIssuer(l)?.mapLabel ?? null; if (n) none++; assert.equal(R().notAnIssuer(l), n, `issuer "${l}"`); if (n) assert.ok(ratingOf(map, n), `${n} is a label of the rating map`); }
    assert.ok(none >= 20, `${none} lines that are no issuer`);
  });
  test('the words for metal and for overnight money, over every name of the reference data and made-up companies', () => {
    const words = /treps|tri.?party\s*repo|cblo|ccil|net\s*(?:receivable|current)|reverse\s*repo|liquid\s*bees|overnight/i;
    const made = ['Omega Gold Ltd', 'Omega Gold NCD 2029', 'Omega Silver Private Limited', 'Omega Bullion Pvt. Ltd.', 'Omega Commodities Equity', 'Overnight Couriers Ltd.', 'Overnight Couriers', 'Overnight', 'Omega Overnight Fund', 'Omega Repo Clearing Ltd.',
      'Gold', 'Gold 995', 'Silver Mini', '2.50% Sovereign Gold Bond 2031', 'Omega Gold ETF', 'Omega Gold Bond', ...GOLD_BONDS, 'Government of India Gold Bond', 'Gold Bond Omega Ltd NCD', 'Kengold (India) Ltd.', 'Omega Gold Ltd. - (Rights Entitlements (REs))', ''];
    const listed = Object.values(REF.STOCK_RET as Record<string, { n?: string }>).map((r) => r.n ?? '');
    for (const n of [...names.issuers, ...names.companies, ...listed, ...made]) {
      assert.equal(R().metalOf(n), metalOf(n), `metal "${n}"`); assert.equal(R().cashLine(n, words), cashLine(n, words), `cash "${n}"`); assert.equal(R().notAnIssuer(n), notAnIssuer(n)?.mapLabel ?? null, `issuer "${n}"`);
      assert.equal(R().isSovereignGold(n), isSovereignGold(n), `gold bond "${n}"`);
      for (const product of ['Bonds', 'Mutual Fund', 'NCD', 'Unlisted Equity']) assert.equal(R().nameForMetal({ name: n, product }), nameForMetal(n, product), `${product} "${n}"`);
    }
    assert.deepEqual(made.filter((n) => metalOf(n) !== null), ['Gold', 'Gold 995', 'Silver Mini', '2.50% Sovereign Gold Bond 2031', 'Omega Gold ETF', ...GOLD_BONDS, 'Government of India Gold Bond']);
    assert.deepEqual(made.filter(isSovereignGold), ['2.50% Sovereign Gold Bond 2031', ...GOLD_BONDS, 'Government of India Gold Bond']);
    assert.deepEqual([...names.issuers, ...names.companies, ...listed].filter(isSovereignGold), []);
    assert.deepEqual(made.filter((n) => cashLine(n, words)), ['Overnight', 'Omega Overnight Fund', 'Omega Repo Clearing Ltd.']);
  });
  test('the issuer of a bond held directly, over bond names and every issuer name', () => {
    for (const n of ['Omega Finance NCD 2029', '8.80% Omega Finance NCD 2029', 'Omega Finance Limited 8.37% NCD 2028', 'Sigma Bank 7.79% Perp Bond', '7.13% GOI 2033', '7.12% Maharashtra SDL 2034',
      'OMEGA FINANCE LTD SR-XXV 8.10% 12-Jan-2030 NCD', 'Omega Finance Ltd. Secured Redeemable Non-Convertible Debentures 2031', 'NCD 2029', 'Omega Tier 2 Bonds - 2031', ...names.issuers]) assert.equal(R().bondIssuer(n), bondIssuer(n), n);
  });
  test('the company of a partly paid line, over every company name', () => {
    let hit = 0;
    for (const n of [...names.companies, ...names.issuers, 'Omega Steel Ltd partly paid up', 'Omega Steel Ltd. - (OMEGASTLPP)', 'Partly Paid Shares']) { const c = partlyPaidOf(n); if (c) hit++; assert.equal(R().partlyPaidOf(n), c, n); }
    assert.ok(hit >= 5, `${hit} partly paid lines`);
  });
});

describe('CR-0040: "Other Assets" is no issuer, by the source\'s own ratings', () => {
  // The decision rests on each month's data: a month in which a scheme rates the line otherwise fails here, and it is decided again.
  test('every scheme with the line rates it as cash, or as units of funds and metal: the source\'s rating equals those issuer lines only with "Other Assets" among them', () => {
    const recs = [...Object.values(REF.DEBT_ANALYTICS as Record<string, Any>), ...Object.values(REF.HYBRID_ANALYTICS as Record<string, Any>).map((r) => r.db)].filter((d) => d?.issuer?.['Other Assets'] !== undefined);
    assert.ok(recs.length > 0, 'the line is still in the data');
    const sum = (o: Record<string, number>, of: (k: string) => boolean): number => Object.keys(o).filter(of).reduce((t, k) => t + o[k]!, 0);
    const CASH = ['Cash & Equivalent'], UNITS = ['Mutual Fund Units', 'Gold', 'Silver'];
    for (const d of recs) {
      const line = d.issuer['Other Assets'] as number;
      const gapOf = (labels: string[]): number => Math.abs(sum(d.rating, (k) => labels.includes(k)) - sum(d.issuer, (k) => k === 'Other Assets' || (k !== 'Other Assets' && labels.includes(notAnIssuer(k)?.mapLabel ?? ''))));
      const best = Math.min(gapOf(CASH), gapOf(UNITS));
      // the source rounds each line to four decimals; a line smaller than the rounding decides nothing and moves nothing
      assert.ok(best < 0.002 || Math.abs(line) < 0.02, `Other Assets ${line}: neither its cash rating nor its fund units hold it (${best} apart)`);
    }
  });
});

const debtKey = Object.keys(REF.DEBT_ANALYTICS)[0]!;
const equityKeys = Object.keys(REF.EQUITY_ANALYTICS).filter((k) => REF.MF_PERF[k]).slice(0, 2);
const DEBT = { sector: { Finance: 100 }, rating: { AAA: 50, 'AA+': 10, Derivatives: 25, 'Mutual Fund Units': 10, 'ADR/GDR': 5 },
  issuer: { 'Omega Finance Ltd.': 40, 'Tri-Party Repo (TREPS)': 30, 'Treasury Bills': 10, 'Nippon India Silver ETF': 5, 'Government of India': 10 } };
const PP = 'Bharti Airtel Ltd. - (Partly Paid up Equity Shares (Rights Issue))';
const equity = (stocks: unknown[]): unknown => ({ mcap: { 'Large Cap': 100 }, sector: { Telecom: 100 }, stocks });
const RECORDS = { DEBT_ANALYTICS: { ...REF.DEBT_ANALYTICS, [debtKey]: DEBT }, EQUITY_ANALYTICS: { ...REF.EQUITY_ANALYTICS,
  [equityKeys[0]!]: equity([['Bharti Airtel Ltd.', 60, 'Large Cap'], ['Infosys Ltd.', 30, 'Large Cap'], [PP, 10, 'Large Cap']]), [equityKeys[1]!]: equity([['Bharti Airtel Ltd.', 80, 'Large Cap'], ['ITC Ltd.', 20, 'Large Cap']]) } };

/** The book on both sides. */
function both(rows: Array<[name: string, asset: string, product: string, cr: number]>, records = RECORDS) {
  const bytes = bookBytes(host.XLSX, rows.map(([name, asset, product, cr], i) => bookRow({ name, asset, product, mv: cr * CR, folio: `F${i}` })));
  const wb = host.XLSX.read(bytes, { type: 'array', cellDates: true });
  const own = new Set(rows.map((r) => r[0]));
  const parsed = E.parseBaseRows(host.XLSX.utils.sheet_to_json(wb.Sheets['Base File'], { header: 1, raw: true })).filter((r: Any) => own.has(r.name));
  const live = E.computeReview(parsed, { ...REF, ...records }, { familyName: 'Sample Family', asOnDate: '30 Sep 2026' }) as Any;
  const c = committedLookthroughContext();
  const ctx = { ...c, sources: { ...c.sources, ...records } } as LookthroughContext;
  const hs = holdingsOf(bytes, host.XLSX).filter((h) => own.has(h.instrumentName));
  const items = itemsOf(hs, new Map(hs.map((h) => [h.id, lookthroughOf(h, ctx)] as const)));
  return { live, debt: computeDebt(items, map, ctx.sources.MF_PERF), equity: computeEquity(items, present(rows.reduce((t, r) => t + r[3], 0), 'cr', { sources: [], method: 'test' })), items, ctx, hs };
}
const lines = (s: LookthroughSeries): Map<string, number> => new Map(s.lines.filter((l) => l.kind === 'component').map((l) => [l.label, (l.pct as { v: number }).v]));
const same = (a: Array<{ k: string; pct: number }>, s: LookthroughSeries, what: string): void => {
  const m = lines(s);
  assert.deepEqual(a.map((x) => x.k).sort(), [...m.keys()].sort(), what);
  for (const x of a) assert.ok(Math.abs(x.pct - m.get(x.k)!) < 1e-9, `${what} ${x.k}: current ${x.pct}, new ${m.get(x.k)}`);
};
const asLines = (o: Record<string, number>): Array<{ k: string; pct: number }> => Object.keys(o).map((k) => ({ k, pct: o[k]! }));

describe('CR-0040: one book, the same rows on both dashboards', () => {
  const x = both([[debtKey, 'Debt', 'Mutual Fund', 10], ['9.10% Omega Finance NCD 2029', 'Debt', 'Bonds', 6], ['Kappa Power Ltd NCD 2030', 'Debt', 'NCD', 4], [equityKeys[0]!, 'Equity', 'Mutual Fund', 8], [equityKeys[1]!, 'Equity', 'Mutual Fund', 2],
    ['HDFC Gold ETF', 'Commodity', 'Mutual Fund', 5]]);
  test('item 1: the rating groups: derivatives and ADR/GDR outside the credit ratings, 50, 10 and 40 of the debt', () => {
    same(x.live.debtAnalytics.ratings, x.debt.ratingGroups, 'rating group');
    assert.deepEqual(x.live.debtAnalytics.ratings.map((r: Any) => [r.k, Math.round(r.pct * 1e6) / 1e6]), [['AAA/A1+', 50], ['AA+', 10], [NOT_RATINGS, 40]]);
  });
  test('items 4 and 5: the issuer rows hold the bonds held directly and no line that is no issuer: 10 of 20 Cr, 50%', () => {
    same(x.live.debtAnalytics.issuers, x.debt.issuers, 'issuer');
    same(asLines(x.live.debtAnalytics.allPct.notIssuers), x.debt.notIssuers, 'not an issuer');
    assert.deepEqual(x.live.debtAnalytics.issuers.map((r: Any) => [r.k, Math.round(r.pct * 1e6) / 1e6]), [['Omega Finance Ltd.', 50], ['Kappa Power Ltd', 20], ['Treasury Bills', 5], ['Government of India', 5]]);
    assert.equal(x.live.debtAnalytics.exposureCr, 10, 'the debt looked through keeps its base');
  });
  test('a word in a company\'s name is no class (V-234 F1): a bond of "Omega Gold Ltd" at half of the debt is its issuer\'s row on both, and so are an exchange with "Commodity" and a company with "Overnight" in the name; a gold and a silver ETF stay out', () => {
    const rec = { ...DEBT, issuer: { 'Omega Finance Ltd.': 30, 'Omega Commodity Exchange Ltd.': 20, 'Overnight Couriers Ltd.': 16, 'Omega Gold ETF': 14, 'Omega Silver ETF': 10, 'Other Assets': 10 } };
    const y = both([[debtKey, 'Debt', 'Mutual Fund', 10], ['Omega Gold Ltd NCD', 'Debt', 'Bonds', 10], ['HDFC Gold ETF', 'Commodity', 'Mutual Fund', 5]], { ...RECORDS, DEBT_ANALYTICS: { ...REF.DEBT_ANALYTICS, [debtKey]: rec } } as typeof RECORDS);
    const rows = (a: Array<{ k: string; pct: number }>): Array<[string, number]> => a.map((r) => [r.k, Math.round(r.pct * 1e6) / 1e6]);
    // 10 Cr of the bond and 10 Cr looked through: each scheme line is half its weight
    assert.deepEqual(rows(y.live.debtAnalytics.issuers), [['Omega Gold Ltd', 50], ['Omega Finance Ltd.', 15], ['Omega Commodity Exchange Ltd.', 10], ['Overnight Couriers Ltd.', 8]]);
    same(y.live.debtAnalytics.issuers, y.debt.issuers, 'issuer');
    assert.deepEqual(rows(asLines(y.live.debtAnalytics.allPct.notIssuers)).sort(), [['Omega Gold ETF', 7], ['Omega Silver ETF', 5], ['Other Assets', 5]]);
    same(asLines(y.live.debtAnalytics.allPct.notIssuers), y.debt.notIssuers, 'not an issuer');
  });
  for (const name of GOLD_BONDS) test(`V-234 D1: a sovereign gold bond held directly, "${name}", beside a debt fund of equal size: no issuer and in no issuer's base, on both`, () => {
    const rec = { ...DEBT, issuer: { 'Sigma Bank Ltd.': 80, 'Omega Finance Ltd.': 20 } };
    const y = both([[debtKey, 'Debt', 'Mutual Fund', 10], [name, 'Debt', 'Bonds', 10]], { ...RECORDS, DEBT_ANALYTICS: { ...REF.DEBT_ANALYTICS, [debtKey]: rec } } as typeof RECORDS);
    assert.deepEqual(y.live.debtAnalytics.issuers.map((r: Any) => [r.k, Math.round(r.pct * 1e6) / 1e6]), [['Sigma Bank Ltd.', 80], ['Omega Finance Ltd.', 20]]);
    same(y.live.debtAnalytics.issuers, y.debt.issuers, 'issuer');
    assert.deepEqual([...Object.keys(y.live.debtAnalytics.allPct.notIssuers), ...lines(y.debt.notIssuers).keys()], []);
  });
  test('KI-577: government debt is an issuer until the owner rules: Treasury Bills at 40% of the debt lead the rows, over the 15% limit, on both; a TREPS line of the same size is no issuer', () => {
    const rec = { ...DEBT, issuer: { 'Treasury Bills': 40, 'Tri-Party Repo (TREPS)': 40, 'Omega Finance Ltd.': 20 } };
    const y = both([[debtKey, 'Debt', 'Mutual Fund', 10]], { ...RECORDS, DEBT_ANALYTICS: { ...REF.DEBT_ANALYTICS, [debtKey]: rec } } as typeof RECORDS);
    assert.deepEqual(y.live.debtAnalytics.issuers.map((r: Any) => [r.k, Math.round(r.pct * 1e6) / 1e6]), [['Treasury Bills', 40], ['Omega Finance Ltd.', 20]]);
    same(y.live.debtAnalytics.issuers, y.debt.issuers, 'issuer');
    // the IPS row reads the first issuer line, on both
    for (const top of [y.live.debtAnalytics.issuers[0].pct as number, (y.debt.issuers.lines[0]!.pct as { v: number }).v]) assert.ok(Math.abs(ipsDeviation(top / 100, '0-15%', 'pct')! - 25) < 1e-9);
    assert.deepEqual([Object.keys(y.live.debtAnalytics.allPct.notIssuers), [...lines(y.debt.notIssuers).keys()]], [['Tri-Party Repo (TREPS)'], ['Tri-Party Repo (TREPS)']]);
  });
  test('the same in the equity look-through: a company with "Overnight" in its name is a company in the rows, the counts and the overlap', () => {
    const e = equity([['Overnight Couriers Ltd.', 40, 'Small Cap'], ['ITC Ltd.', 60, 'Large Cap']]);
    const y = both([[equityKeys[0]!, 'Equity', 'Mutual Fund', 6], [equityKeys[1]!, 'Equity', 'Mutual Fund', 4]], { ...RECORDS, EQUITY_ANALYTICS: { ...REF.EQUITY_ANALYTICS, [equityKeys[0]!]: e, [equityKeys[1]!]: e } } as typeof RECORDS);
    same(y.live.equityAnalytics.stocks, y.equity.companies, 'company');
    assert.equal(y.live.equityAnalytics.uniqueStockCount, 2);
    assert.equal((y.equity.positions.unique as { v: number }).v, 2);
    assert.equal(y.live.overlap.matrix[0][1], 100);
  });
  test('item 2: gold is left out of both sleeves and marked, so no coverage counts it', () => {
    assert.deepEqual(x.live.equityAnalytics.excluded.map((e: Any) => [e.name, e.commodity]), [['HDFC Gold ETF', true]]);
    assert.ok(x.equity.exclusions.length === 0 || x.equity.exclusions.every((e: Any) => e.code === 'commodity'));
    assert.equal((x.equity.coverage.share as { v: number }).v, 1);
  });
  test('item 6: ordinary and partly paid shares are one stock in the rows, the counts and the overlap', () => {
    same(x.live.equityAnalytics.stocks, x.equity.companies, 'company');
    assert.ok(Math.abs(x.live.equityAnalytics.stocks[0].pct - 72) < 1e-9, '(8 x 70% + 2 x 80%) of 10');
    assert.deepEqual([x.live.equityAnalytics.totalStockCount, x.live.equityAnalytics.uniqueStockCount], [4, 3]);
    assert.deepEqual([x.equity.positions.total, x.equity.positions.unique].map((n) => (n as { v: number }).v), [4, 3]);
    assert.equal(x.live.overlap.matrix[0][1], 70);
  });
  test('item 6: the market cap of the company is its ordinary share\'s, whichever fund comes first; a partly paid line\'s own is not used', () => {
    const lone = equity([[PP, 25, 'Small Cap'], ['ITC Ltd.', 75, 'Large Cap']]);
    const own = equity([['Bharti Airtel Ltd.', 40, 'Large Cap'], ['Infosys Ltd.', 60, 'Large Cap']]);
    for (const [first, second] of [[lone, own], [own, lone]]) {
      const y = both([[equityKeys[0]!, 'Equity', 'Mutual Fund', 6], [equityKeys[1]!, 'Equity', 'Mutual Fund', 4]],
        { ...RECORDS, EQUITY_ANALYTICS: { ...REF.EQUITY_ANALYTICS, [equityKeys[0]!]: first, [equityKeys[1]!]: second } } as typeof RECORDS);
      same(y.live.equityAnalytics.stocks, y.equity.companies, 'company');
      assert.equal(y.live.equityAnalytics.stocks.find((r: Any) => r.k === 'Bharti Airtel Ltd.').mcap, 'Large Cap');
      assert.equal(y.equity.companyMarketCap[y.equity.companies.lines.find((l) => l.label === 'Bharti Airtel Ltd.')!.key], 'Large Cap');
    }
  });
});

describe('KI-577: family-a, Client B, whose Treasury Bills are 17.87% of the debt', () => {
  test('the IPS single-issuer row is outside its band and the CIO page names the Treasury Bills, on both dashboards', async () => {
    const live = await liveSide('family-a');
    const cur = liveText(live, 'family-a', 'Sample Client B');
    const store = newStore('family-a');
    const nw = newRun(store, store.get().lookthrough.result!.scopes.find((s) => s.basis.label === 'Sample Client B')!.basis.key);
    const row = (f: Any): Any => f.detail.ips.v.rows.find((r: Any) => r.key === 'snIssuer');
    for (const [text, r] of [[cur.text, row(cur.run.facts)], [[nw.run.text.page1, nw.run.text.page2].map((p) => (p ? printPage(p) : '')).join('\n'), row(nw.facts)]] as const) {
      assert.deepEqual([r.actual.toFixed(2), r.breach], ['17.87', true]);
      assert.match(text, /Treasury Bills paper is 17\.9% of the debt, above the 15\.0% the IPS table allows one issuer/);
    }
  });
});
