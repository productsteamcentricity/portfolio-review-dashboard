// covers: CR-0020 D257 CIO-D6 CIO-F2 CIO-D3 CIO-X4 insights stage 2 review fixes round 6
// W-217 (review V-198): the fixes of stage 2's round 6, each on a small synthetic book read by hand. Every test here failed
// before its fix and passes after it.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { book, type FundSpec } from '../../helpers/insight-facts.ts';
import { withStage2Facts } from '../../helpers/insight-stage2.ts';
import { CIO_D6 } from '../../../app/src/insights/tests/cio-d6.ts';
import { runStage2Insights, runAllInsights } from '../../../app/src/insights/run-all.ts';
import { stage2Pages } from '../../../app/src/insights/pages-stage2.ts';
import type { PortfolioFacts } from '../../../app/src/insights/facts.ts';
import type { InsightFinding } from '../../../app/src/insights/finding.ts';

const IX: Array<[string, number | null, number | null]> = [['NIFTY 50 - TRI', 10.0, 12.0], ['Nifty Smallcap 250 - TRI', 10.0, 12.0]];
const fund = (key: string, cr: number, ter: [number, number] | null, r1y?: number, r3y?: number, extra: Partial<FundSpec> = {}): FundSpec => ({
  key, cr, cat: 'Index Funds', passive: true, ...(ter ? { ter } : {}), perf: { bench: null, ...(r1y === undefined ? {} : { r1y }), ...(r3y === undefined ? {} : { r3y }) }, ...extra,
});
type Peer = [string, 'regular' | 'direct', number | null, number | null, number | null];
const bookOf = (funds: FundSpec[], total = 100, peers?: Peer[]): PortfolioFacts => withStage2Facts(book([...funds, { key: 'Active', cr: total - funds.reduce((t, f) => t + f.cr, 0), cat: 'Flexi Cap' }]),
  { indexReturns: { indexes: IX, ...(peers ? { peers } : {}) } });
// three Regular index funds on NIFTY 50 within their fees: 1Y 9.7 and 3Y 11.7 against 10.0 and 12.0, ratio 20 bp: each 10 bp
// beyond its fee on both periods (median 10)
const NIFTY_PEERS: Peer[] = [['A Nifty 50 Index Fund-Reg(G)', 'regular', 9.7, 11.7, 20], ['B Nifty 50 Index Fund-Reg(G)', 'regular', 9.7, 11.7, 20], ['C Nifty 50 Index Fund-Reg(G)', 'regular', 9.7, 11.7, 20]];
const d6 = (f: PortfolioFacts): InsightFinding | null => {
  const r = runStage2Insights(f).find((x) => x.testId === 'CIO-D6');
  return r && r.kind === 'fired' ? r.findings[0]! : null;
};
const sectionOf = (f: PortfolioFacts, id: string): string | null => {
  const pages = stage2Pages({ run: runAllInsights(f), stage2: runStage2Insights(f), facts: f });
  for (const p of pages) for (const s of p.text.sections) if (s.items.some((i) => i.findingIds.includes(id))) return s.heading;
  return null;
};

describe('fix 1: CIO-D6 materiality from the rupee test', () => {
  test('a 1% fund 30 basis points beyond its fee (Rs 30,000 a year, 0.3 bp of the book): not material, "For information"', () => {
    // 1 Cr of 100; ratio 50 bp; 1Y 9.2 against 10.0 = -80 bp, 3Y 11.2 against 12.0 = -80 bp; both beyond 50 + 25 = 75
    // rupees: 1 Cr x (80 - 50) bp = Rs 30,000 a year, under Rs 1 lakh and under 2 bp of the book
    const f = bookOf([fund('UTI Nifty 50 Index', 1, [50, 20], 9.2, 11.2)]);
    const x = d6(f);
    assert.ok(x, 'a finding');
    assert.equal(x.material, false);
    assert.equal(sectionOf(f, x.id), 'For information');
  });
  test('above the floor (5 Cr, Rs 3,50,000 a year), its peers within their fees: still information, never material (D312)', () => {
    const f = bookOf([fund('UTI Nifty 50 Index', 5, [50, 20], 9.0, 10.8)], 100, NIFTY_PEERS);
    assert.equal(d6(f)!.material, false);
    assert.equal(sectionOf(f, d6(f)!.id), 'For information');
  });
});

import { withLegacyStage2 } from '../../../app/src/insights/legacy-stage2-adapter.ts';
import { CIO_F2 } from '../../../app/src/insights/tests/cio-f2.ts';
import { printPage } from '../../../app/src/insights/language/pages-text.ts';

describe('fix 3: the current page\'s debt facts it does not carry are missing, never 0', () => {
  // the current page's debt analytics: 10 Cr of debt in three of its rating groups, no default figure, no house buckets
  const model = { holdings: [], debtAnalytics: { hasData: true, exposureCr: 10, ratings: [{ k: 'SOV', pct: 50 }, { k: 'AAA/A1+', pct: 45 }, { k: 'AA & Below', pct: 5 }] } };
  const facts = book([{ key: 'Debt Fund', cr: 16, cls: 'Debt', cat: 'Corporate Bond' }, { key: 'Equity Fund', cr: 24, cat: 'Flexi Cap' }]);
  const s2 = withLegacyStage2({ model, facts, ref: {}, asOnText: '30 Nov 2026' });
  test('the default amount and the house map\'s buckets are null (not on the page), the groups as the page gives them', () => {
    const dq = s2.stage2!.debtQuality;
    assert.equal(dq.kind, 'value');
    const v = (dq as { v: Record<string, unknown> }).v;
    for (const k of ['inDefaultCr', 'highGradeCr', 'lowerGradeCr', 'unmappedCr', 'notRatedCr']) assert.equal(v[k], null, k);
    assert.deepEqual((v.notOnFile as string[]).slice().sort(), ['highGradeCr', 'inDefaultCr', 'lowerGradeCr', 'notRatedCr', 'unmappedCr']);
  });
  test('CIO-F2 quiet: its reason and the debt page\'s quiet line do not say "none in default" when the default is unknown', () => {
    const r = CIO_F2.evaluate(s2);
    assert.equal(r.kind, 'silent');
    assert.doesNotMatch((r as { reason: string }).reason, /no paper is in default/);
    const pages = stage2Pages({ run: runAllInsights(s2), stage2: runStage2Insights(s2), facts: s2 });
    const debt = printPage(pages.find((p) => p.id === 'debt')!.text);
    assert.match(debt, /paper rated AA or below is under a tenth of the debt held through funds/);
    assert.doesNotMatch(debt, /none in default/);
  });
  test('the new dashboard, with the figure: unchanged ("with none in default")', () => {
    const f = withStage2Facts(facts, { debtQuality: { exposureCr: 10, inDefaultCr: 0, groups: [['SOV', 5, 50], ['AAA/A1+', 4.5, 45], ['AA & Below', 0.5, 5]] } });
    const pages = stage2Pages({ run: runAllInsights(f), stage2: runStage2Insights(f), facts: f });
    assert.match(printPage(pages.find((p) => p.id === 'debt')!.text), /under a tenth of the debt held through funds, with none in default/);
  });
});

describe('fix 4: the current page\'s risk date is its own DATA_DATES.risk, else a named gap, never the review date', () => {
  const model = { holdings: [{ name: 'Alpha Flexi Cap Fund-Reg(G)', cmvCr: 5, asset: 'Equity', product: 'MF', category: 'Flexi Cap' }] };
  const base = book([{ key: 'Alpha Flexi Cap', cr: 5, cat: 'Flexi Cap' }]);
  const facts: PortfolioFacts = { ...base, funds: base.funds.map((f) => ({ ...f, holdingIds: ['h1'] })) };
  const MF_RISK = { 'Alpha Flexi Cap Fund-Reg(G)': { cat: 'Flexi Cap', alpha: 1, dc: 90, sharpe: 1 } };
  test('DATA_DATES.risk 30 Nov 2026 on a review of 30 Sep 2026: the risk records are of 30 Nov 2026', () => {
    const s2 = withLegacyStage2({ model, facts, ref: { MF_RISK, DATA_DATES: { risk: '30 Nov 2026', performance: '15 Dec 2026' } }, asOnText: '30 Sep 2026' });
    const r = s2.stage2!.risk;
    assert.equal(r.kind, 'value');
    assert.equal((r as { v: { asOf: string | null } }).v.asOf, '2026-11-30');
  });
  test('no DATA_DATES.risk on the page: the risk facts are a named gap, not read at the review date', () => {
    const s2 = withLegacyStage2({ model, facts, ref: { MF_RISK, VINTAGE: { legacyDataDates: {} } }, asOnText: '30 Sep 2026' });
    const r = s2.stage2!.risk;
    assert.equal(r.kind, 'missing');
    assert.match((r as { reason: string }).reason, /DATA_DATES\.risk/);
  });
});

import { d6Rows, type D6Figures } from '../../../app/src/insights/tests/cio-d6.ts';
import { evidenceRowsOf } from '../../../app/src/insights/language/bank/stage2-common.ts';

describe('fix 2: CIO-D6 reads a fund against the other funds of its index (D259)', () => {
  test('beyond its peers: "For information" (D312); the peers\' count and median gap beyond fee in the evidence rows', () => {
    // UTI: 1Y -100 bp, 3Y -120 bp, ratio 50: 50 and 70 beyond its fee; the peers' median 10: 40 and 60 more, both > 25
    const f = bookOf([fund('UTI Nifty 50 Index', 5, [50, 20], 9.0, 10.8)], 100, NIFTY_PEERS);
    const row = d6Rows(f)![0]!;
    assert.deepEqual(row.peers, { '1Y': { n: 3, medianBp: 10 }, '3Y': { n: 3, medianBp: 10 } });
    assert.deepEqual(row.beyondFeeBp, { '1Y': 50, '3Y': 70 });
    assert.equal(row.peerStatus, 'beyond-peers');
    const x = d6(f)!;
    assert.equal(x.material, false); assert.equal(x.evidenceClass, 'high');
    assert.equal(sectionOf(f, x.id), 'For information');
    const ev = evidenceRowsOf(x).map((e) => `${e.label}: ${e.value}`);
    assert.ok(ev.includes('UTI Nifty 50 Index: other funds of its index read, three years: 3'), ev.join(' | '));
    assert.ok(ev.some((e) => /^UTI Nifty 50 Index: those funds' median gap beyond their fees, three years: 10 basis points/.test(e)), ev.join(' | '));
  });
  test('with its peers (they trail alike, the Smallcap 250 case): "For information", the cost of tracking that index, never "more than its fee explains"', () => {
    // the peers trail alike: 1Y 9.1, 3Y 10.9 at ratio 40: 50 and 70 beyond their fees, the same as UTI's 50 and 70
    const alike: Peer[] = NIFTY_PEERS.map(([n, t]) => [n, t, 9.1, 10.9, 40]);
    const f = bookOf([fund('UTI Nifty 50 Index', 5, [50, 20], 9.0, 10.8)], 100, alike);
    assert.equal(d6Rows(f)![0]!.peerStatus, 'with-peers');
    const x = d6(f)!;
    assert.equal(x.material, false); assert.equal(x.severity, 'watch');
    assert.equal(sectionOf(f, x.id), 'For information');
    const q = printPage(stage2Pages({ run: runAllInsights(f), stage2: runStage2Insights(f), facts: f }).find((p) => p.id === 'quality')!.text);
    assert.match(q, /UTI Nifty 50 Index trails NIFTY 50 - TRI by 120 basis points a year over three years as the other funds on that index do: 70 basis points beyond its fee against their median of 70 basis points, the cost of tracking that index\./);
    assert.doesNotMatch(q, /more than its fee explains/);
  });
  test('fewer than three peers: at most "watch", moderate, the missing peers named; never "Needs attention"', () => {
    const f = bookOf([fund('UTI Nifty 50 Index', 5, [50, 20], 9.0, 10.8)], 100, NIFTY_PEERS.slice(0, 2));
    const x = d6(f)!;
    assert.equal(d6Rows(f)![0]!.peerStatus, 'too-few-peers');
    assert.equal(x.severity, 'watch'); assert.equal(x.material, false); assert.equal(x.evidenceClass, 'moderate');
    assert.ok((x.figures as unknown as D6Figures).caveats.some((c) => c.code === 'peers-too-few'));
    assert.notEqual(sectionOf(f, x.id), 'Needs attention');
  });
  test('a peer counts only of the same plan kind, date and index, with a ratio, never the fund itself', () => {
    const peers: Peer[] = [...NIFTY_PEERS.slice(0, 2),
      ['D Nifty 50 Index Fund(G)-Direct Plan', 'direct', 9.9, 11.9, 5], // a Direct plan: not a Regular fund's peer
      ['E Nifty 50 ETF', 'regular', 9.9, 11.9, 5], // an ETF: its own kind
      ['F Nifty 50 Index Fund-Reg(G)', 'regular', 9.9, 11.9, null], // no ratio on file
      ['G Nifty Smallcap 250 Index Fund-Reg(G)', 'regular', 9.9, 11.9, 20], // another index
      ['UTI Nifty 50 Index', 'regular', 9.0, 10.8, 50]]; // the fund itself
    const row = d6Rows(bookOf([fund('UTI Nifty 50 Index', 5, [50, 20], 9.0, 10.8)], 100, peers))![0]!;
    assert.deepEqual(row.peers['3Y'], { n: 2, medianBp: 10 });
    assert.equal(row.peerStatus, 'too-few-peers');
  });
});

import { CIO_X4, type X4Figures } from '../../../app/src/insights/tests/cio-x4.ts';
import { x4Line } from '../../../app/src/insights/language/bank/stage2-tax.ts';

describe('fix 8: CIO-X4 with the lots only partly split names the part they split', () => {
  // book D of the known answers, Alpha held in two lines: 8 Cr whose lots split (LT Rs 2 Cr, ST Rs 50 lakh) and 2 Cr whose
  // lots do not (gain in neither term). By hand: upper (2 Cr x 12.5% + 50 lakh x 20%) x 1.15 x 1.04 = Rs 41,86,000, all of it
  // on the 8 Cr; coverage 8 / 10 = 0.8: moderate, the claim says "up to" of the 8 Cr only and names the 2 Cr left out
  const specs: FundSpec[] = [
    { key: 'Alpha', cr: 10, cat: 'Flexi Cap', holdings: [{ cr: 8, plan: 'regular' }, { cr: 2, plan: 'regular' }] }, { key: 'Beta', cr: 8, cat: 'Large Cap' }, { key: 'Gamma', cr: 6, cat: 'Mid Cap' },
    { key: 'Index', cr: 12, cat: 'Index Funds', passive: true }, { key: 'Small', cr: 1.5, cat: 'Small Cap' }, { key: 'Debt', cr: 62.5, cls: 'Debt', cat: 'Corporate Bond' },
  ];
  const risk = { asOf: '2026-11-30', funds: { Alpha: [-1.5, 104, 1.05], Beta: [2.0, 88], Gamma: [1.0, 99], Index: [-0.8, 101], Small: [-3.0, 110] } } as const;
  const f = withStage2Facts(book(specs), { risk: risk as never, tax: { 'Alpha#1': { ltGain: 2e7, stGain: 5e6 }, 'Alpha#2': { ltGain: null, stGain: null, unclassifiedGain: 3e6 } } });
  test('known answer: coverage 0.8, upper Rs 41,86,000, moderate', () => {
    const r = CIO_X4.evaluate(f);
    assert.equal(r.kind, 'findings');
    const x = (r as { findings: Array<{ figures: X4Figures; cls?: string }> }).findings[0]!;
    assert.equal(x.figures.coverage, 0.8);
    assert.ok(Math.abs(x.figures.upperTax - 4_186_000) < 1e-6);
    assert.equal(x.figures.unsplitCr, 2);
  });
  test('the claim, the one sentence a page always keeps, says "up to" of the 8 Cr split and names the 2 Cr not priced', () => {
    const x4 = runStage2Insights(f).find((r) => r.testId === 'CIO-X4')!;
    assert.equal(x4.kind, 'fired');
    const g = (x4 as { findings: InsightFinding[] }).findings[0]!;
    assert.equal(g.evidenceClass, 'moderate');
    for (const inItem of [false, true]) {
      const claim = x4Line(g, 0, inItem).sentences[0]!;
      assert.match(claim, /up to Rs 0\.42 Cr on the Rs 8\.00 Cr (of it )?whose lots the IRR file splits; the other Rs 2\.00 Cr is not priced\./, claim);
    }
  });
});

import { lintStage2Pages } from '../../helpers/stage2-pages-lint.ts';
describe('fix 8 on the page', () => {
  test('the partly split X4 line on the quality page: the claim kept, lint clean', () => {
    const specs: FundSpec[] = [
      { key: 'Alpha', cr: 10, cat: 'Flexi Cap', holdings: [{ cr: 8, plan: 'regular' }, { cr: 2, plan: 'regular' }] }, { key: 'Beta', cr: 8, cat: 'Large Cap' }, { key: 'Gamma', cr: 6, cat: 'Mid Cap' },
      { key: 'Index', cr: 12, cat: 'Index Funds', passive: true }, { key: 'Small', cr: 1.5, cat: 'Small Cap' }, { key: 'Debt', cr: 62.5, cls: 'Debt', cat: 'Corporate Bond' },
    ];
    const risk = { asOf: '2026-11-30', funds: { Alpha: [-1.5, 104, 1.05], Beta: [2.0, 88], Gamma: [1.0, 99], Index: [-0.8, 101], Small: [-3.0, 110] } };
    const f = withStage2Facts(book(specs), { risk: risk as never, tax: { 'Alpha#1': { ltGain: 2e7, stGain: 5e6 }, 'Alpha#2': { ltGain: null, stGain: null, unclassifiedGain: 3e6 } } });
    const s2 = runStage2Insights(f);
    const pages = stage2Pages({ run: runAllInsights(f), stage2: s2, facts: f });
    const q = printPage(pages.find((p) => p.id === 'quality')!.text);
    assert.match(q, /whose lots the IRR file splits; the other Rs 2\.00 Cr is not priced\./, q);
    assert.deepEqual(lintStage2Pages(pages, s2.flatMap((r) => (r.kind === 'fired' ? r.findings : []))).map((l) => `${l.finding.rule}: ${l.finding.message}`), []);
  });
});

import { indexOfScheme, factorWordsOf } from '../../../app/src/insights/tests/cio-d6.ts';
import { D6_GAP_TEXT, trackingTable } from '../../../app/src/insights/pages-stage2-tables.ts';
import type { IndexReturnLine } from '../../../app/src/insights/facts.ts';
import { readFileSync } from 'node:fs';
import { REPO } from '../../helpers/sheetjs.ts';
import path from 'node:path';

describe('fix 7: CIO-D6 identification', () => {
  // the real index returns table (data/refdata/BENCH_RET.json, public reference data)
  const bench = JSON.parse(readFileSync(path.join(REPO, 'data', 'refdata', 'BENCH_RET.json'), 'utf8')) as Record<string, { name: string; r: Record<string, number | null> }>;
  const real: IndexReturnLine[] = Object.entries(bench).map(([key, x]) => ({ key, name: x.name, totalReturn: /\btri\b/i.test(x.name), r1y: x.r['1Y'] ?? null, r3y: x.r['3Y'] ?? null }));
  const at = (n: string): string => { const r = indexOfScheme(n, real); return 'index' in r ? r.index.name : r.why; };
  test('the factor and strategy words come from the table\'s own index names (an index that extends a broader one)', () => {
    const w = factorWordsOf(real);
    for (const x of ['value', 'momentum', 'quality', 'alpha', 'low', 'volatility', 'equal', 'weight', 'ex']) assert.ok(w.has(x), x);
    for (const x of ['nifty', 'bse', 'fund', 'reg', '50', 'index']) assert.ok(!w.has(x), x);
  });
  test('a factor scheme whose factor index the table lacks is a named gap, never read against the parent index (probe P1)', () => {
    assert.equal(at('Motilal Oswal Nifty Midcap150 Value 50 Index Fund-Reg(G)'), 'index-factor-not-in-table');
    assert.equal(at('Kotak Nifty100 Alpha 30 Index Fund-Reg(G)'), 'index-factor-not-in-table');
    assert.equal(at('Kotak Nifty Bank Ex-PSU Index Fund-Reg(G)'), 'index-factor-not-in-table');
    // the factor index on file is read as before; a plain fund keeps its index
    assert.equal(at('DSP Nifty Midcap 150 Quality 50 Index Fund-Reg(G)'), 'NIFTY Midcap150 Quality 50 - TRI');
    assert.equal(at('SBI Nifty Smallcap 250 Index Fund-Reg(G)'), 'Nifty Smallcap 250 - TRI');
    assert.equal(at('HDFC NIFTY Bank ETF'), 'NIFTY BANK - TRI');
    assert.ok(D6_GAP_TEXT['index-factor-not-in-table']);
  });
  test('"not marked as a total return index", not "a price index only"', () => {
    assert.equal(D6_GAP_TEXT['index-price-only'], 'the table does not mark the index as a total return index');
    assert.doesNotMatch(Object.values(D6_GAP_TEXT).join(' '), /price index only/);
  });
  test('gold, silver and debt index funds do not sit on the equity quality page\'s D6 rows', () => {
    const f = withStage2Facts(book([
      fund('UTI Nifty 50 Index', 5, [50, 20], 9.0, 10.8), fund('Some Silver ETF', 2, [40, 40], 5.0, 6.0, { product: 'ETF', cls: 'Commodity' }),
      fund('Some CRISIL-IBX Gilt Index', 2, [30, 10], 7.0, 7.0, { cls: 'Debt' }), { key: 'Active', cr: 91, cat: 'Flexi Cap' },
    ]), { indexReturns: { indexes: IX } });
    assert.deepEqual(d6Rows(f)!.map((r) => r.fund), ['UTI Nifty 50 Index']);
    assert.deepEqual(trackingTable(f)!.rows.filter((r) => r.kind !== 'total').length, 1);
  });
});

describe('fix 7: a change of index', () => {
  test('the data record no change of index: the tracking table says so in its three-year column (a caveat, no rule)', () => {
    const f = bookOf([fund('UTI Nifty 50 Index', 5, [50, 20], 9.0, 10.8)]);
    const col = trackingTable(f)!.columns.find((c) => c.key === 'td3y')!;
    assert.match(col.base, /the data record no change of index/);
  });
});

import { withDetail, BALANCED } from '../../helpers/insight-detail.ts';
import { costEvidence, debtEvidence, qualityEvidence, nonIssuerOf } from '../../../app/src/insights/pages-stage2-tables.ts';
import { LEGACY_STAGE2_SOURCES } from '../../../app/src/insights/legacy-stage2-adapter.ts';

describe('fix 9: the tables', () => {
  test('every "not read" cell carries its reason (the risk record\'s date included)', () => {
    const f = withStage2Facts(book([{ key: 'Alpha Flexi', cr: 10, cat: 'Flexi Cap' }]), {});
    const t = qualityEvidence(f).tables.find((x) => x.id === 'quality.funds')!;
    // W-240: a reason is the reason alone (the slide and the screen print "Not read" once before it)
    for (const r of t.rows) for (const c of Object.values(r.cells)) if ('gap' in c) assert.match(c.gap, /^(?!not read)\S/, c.gap);
    assert.match((t.rows[0]!.cells.asOf as { gap: string }).gap, /^no MF Analysis/);
  });
  test('the debt issuer table: cash and repo, gold and silver apart and never read against the limit; the government and a REIT are issuers (CR-0046); totals add up', () => {
    const base = withDetail(book([{ key: 'Debt Fund', cr: 20, cls: 'Debt', cat: 'Corporate Bond' }, { key: 'Eq', cr: 80 }]), { debt: { exposureCr: 20, coverage: 1 }, profile: BALANCED });
    const L = (label: string, pct: number) => ({ key: label, label, pct, cr: (20 * pct) / 100 });
    const issuers = [L('Government of India', 40), L('HDFC Bank Ltd.', 13), L('Tri-Party Repo (TREPS)', 13), L('Muthoot Finance Ltd.', 12), L('Reverse Repo', 5), L('ONE Gold ETF', 4),
      L('Embassy Office Parks REIT', 3), L('ICICI Pru Silver ETF', 2), L('Net Current Asset', 8)];
    const debt = base.detail!.debt as { kind: 'value'; v: Record<string, unknown> };
    const f: PortfolioFacts = { ...base, detail: { ...base.detail!, debt: { ...debt, v: { ...debt.v, issuers } } as never } };
    const ev = debtEvidence(f);
    const it = ev.tables.find((t) => t.id === 'debt.issuers')!; const ot = ev.tables.find((t) => t.id === 'debt.nonIssuers')!;
    const names = (t: typeof it, k: string) => t.rows.filter((r) => r.kind !== 'total').map((r) => (r.cells[k] as { t: string }).t);
    assert.deepEqual(names(it, 'issuer'), ['Government of India', 'HDFC Bank Ltd.', 'Muthoot Finance Ltd.', 'Embassy Office Parks REIT']);
    assert.deepEqual(it.rows.slice(0, 4).map((r) => (r.cells.status as { t: string }).t), ['above', 'within', 'within', 'within']);
    assert.deepEqual(names(ot, 'line'), ['Tri-Party Repo (TREPS)', 'Net Current Asset', 'Reverse Repo', 'ONE Gold ETF', 'ICICI Pru Silver ETF']);
    assert.ok(!ot.columns.some((c) => c.key === 'status' || c.key === 'limit'), 'not read against the limit');
    const tot = (t: typeof it) => (t.rows.find((r) => r.kind === 'total')!.cells.share as { n: number }).n;
    assert.ok(Math.abs(tot(it) + tot(ot) - 100) < 1e-9, 'the two totals add up to the issuer list');
    assert.equal(nonIssuerOf('GoldMan Sachs (India) Finance Pvt. Ltd.'), null);
  });
  test('one unit per money column; the cost chart\'s rupees and basis points on two named axes', () => {
    const base = book([{ key: 'Big Fund', cr: 1.5815, cat: 'Large Cap', ter: [134, 79] }, { key: 'Small Fund', cr: 0.5, cat: 'Flexi Cap', ter: [20, 10] }]);
    const lines = [{ name: 'Big Fund Regular', group: 'MF', cr: 1.5815, er: 0.0134, source: 'er-file', rupeesPerYear: 1.5815 * 1e7 * 0.0134, edited: false },
      { name: 'Small Fund Regular', group: 'MF', cr: 0.5, er: 0.002, source: 'er-file', rupeesPerYear: 0.5 * 1e7 * 0.002, edited: false }];
    const f: PortfolioFacts = { ...base, stage2: { ...withStage2Facts(base, {}).stage2!, cost: { kind: 'value', v: { plan: 'regular', bookCr: 2.0815, pricedCr: 2.0815, totalBp: 106.6, lines }, unit: 'inr', prov: { sources: [], method: 'test' } } } };
    const ev = costEvidence(f);
    const t = ev.tables[0]!;
    for (const k of ['rupees', 'diffRs']) {
      const units = new Set(t.rows.map((r) => r.cells[k]).filter((c) => c && 'n' in c).map((c) => (c as { text: string }).text.replace(/[\d.,]+/g, '#')));
      assert.equal(units.size, 1, `${k}: ${[...units].join(' | ')}`);
    }
    const ch = ev.charts[0]!;
    assert.deepEqual(ch.y, { label: 'Fee a year', unit: 'Rs a year' });
    assert.deepEqual(ch.y2, { label: 'Expense ratio', unit: 'basis points of its own value' });
    assert.deepEqual(ch.series.map((s) => s.axis), ['y', 'y2']);
  });
  test('LEGACY_STAGE2_SOURCES says the page keeps both records of a split holding', () => {
    const tax = LEGACY_STAGE2_SOURCES.find((s) => s.fact === 'tax')!;
    assert.doesNotMatch(tax.missing!, /one record per holding/);
    assert.match(tax.missing!, /keeps both records of a split holding/);
  });
});

import { composeObservation } from '../../../app/src/insights/language/compose.ts';
describe('fix 10: the wording', () => {
  test('"dates differ" and "too young" are said under their own reason, not as "not identified or total return not on file"', () => {
    // UTI trails (the finding); Late's returns are of another date; Young has no return for either period; Nameless has no index
    const f = withStage2Facts(book([
      fund('UTI Nifty 50 Index', 5, [50, 20], 9.0, 10.8), fund('Young Nifty 50 Index', 2, [50, 20]), fund('Nameless Index', 2, [50, 20], 9.0, 10.0),
      { key: 'Active', cr: 91, cat: 'Flexi Cap' },
    ]), { indexReturns: { indexes: IX } });
    const x = d6(f)!;
    const text = composeObservation(x)!.sentences.map((s) => s.text).join(' ');
    assert.match(text, /One other index fund or ETF is not read: the index is not identified from the scheme name\./);
    assert.match(text, /One other index fund or ETF is not read: the fund's own return for the period is not on file, as for a fund younger than the period\./);
    assert.doesNotMatch(text, /or its total return is not on file/);
  });
  test('several funds beyond their peers: the gap is the cost and tracking difference, no verdict (D312)', () => {
    const peers: Peer[] = [...NIFTY_PEERS, ['A Nifty Smallcap 250 Index Fund-Reg(G)', 'regular', 9.7, 11.7, 20], ['B Nifty Smallcap 250 Index Fund-Reg(G)', 'regular', 9.7, 11.7, 20], ['C Nifty Smallcap 250 Index Fund-Reg(G)', 'regular', 9.7, 11.7, 20]];
    const f = bookOf([fund('UTI Nifty 50 Index', 5, [50, 20], 9.0, 10.8), fund('SBI Nifty Smallcap 250 Index', 5, [50, 20], 9.0, 10.8)], 100, peers);
    const text = composeObservation(d6(f)!)!.sentences.map((s) => s.text).join(' ');
    assert.match(text, /the gaps are the funds' cost and tracking difference; they are wider than the other funds on those indexes show/);
    assert.doesNotMatch(text, /the fund bought|give back more/);
  });
});
