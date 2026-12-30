// covers: CR-0076 CR-0020 E-46 E-134 D-029
// CR-0076 (D490, D494): the CIO pages and the AI Analyst read an arbitrage fund as Equity and Debt Analytics do, by hand, on the invented book of
// tests/helpers/arbitrage-world.ts (its head comment has the sums): Theta Arbitrage is 2.0 of 10.0 Crore, 65 of it shares and cash and 35
// debt. Its shares are in no sector, no company and no equity, before hedges or after; its debt part alone is debt; the economic look-through
// has the cash on a line of its own, so its shares add up to the equity of Equity Analytics. A fund whose record cannot be split is read as
// held. The AI Analyst says that the fund is left out of the overlap by rule, never that data is missing.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { AiaHolding, AiaInput, AiaRefs } from '../../../app/src/engine/ai-analyst/types.ts';
import type { HoldingId } from '../../../app/src/model/ids.ts';
import { hedgeOf, netEquity } from '../../../app/src/commentary/net-equity.ts';
import { aiaCompute } from '../../../app/src/engine/ai-analyst/plan.ts';
import { aiaOverlapOf } from '../../../app/src/engine/ai-analyst/inputs.ts';
import { cioStage3Sheet } from '../../../app/src/exports/xlsx/sheets/cio-stage3.ts';
import { exposures } from '../../../app/src/insights/exposure.ts';
import { CIO_B3, type B3Figures } from '../../../app/src/insights/tests/cio-b3.ts';
import { companiesAfter, cioRunOf, equityNet, NO_CIO, type CioInput } from '../../../app/src/views/cio-pages-vm.ts';
import { cioStage2Of } from '../../../app/src/views/cio-stage2-vm.ts';
import { cioStage3Of, cioStage3PageVM } from '../../../app/src/views/cio-stage3-vm.ts';
import { ARBITRAGE_WORLD, arbRow, arbRun, BOOK, BOOK_WITHOUT, CHI, DELTA, HOTEL, PAPA, QUEBEC, SIERRA, THETA, type ArbRun } from '../../helpers/arbitrage-world.ts';

const REFS = { erTable: null, fundManagers: null, stocks: ARBITRAGE_WORLD.stocks };
const pagesOf = (r: ArbRun, ipsProfile: number | null = null) => {
  const inp = {
    review: { ...r.review, asOn: { kind: 'value', v: 20757, unit: 'date', prov: { sources: [], method: 'test' } } }, lookthrough: r.result, lookthroughError: null,
    scopeKey: 'family', performance: null, irrReturns: null, ipsProfile, readings: null, refs: REFS,
  } as unknown as CioInput;
  const run = cioRunOf(inp);
  assert.ok(run && 'run' in run);
  const s3 = cioStage3Of(cioStage2Of(run, null)!, () => ({}))!;
  return { run, facts: run.facts, ex: exposures(run.facts, run.facts.detail!), s3, page: cioStage3PageVM(s3, 'lookthrough') };
};
const near = (a: number, b: number, what: string): void => assert.ok(Math.abs(a - b) < 1e-7, `${what}: ${a}, not ${b}`);
const table = (p: ReturnType<typeof pagesOf>, id: string): string[] => p.page.tables.find((t) => t.id === id)!.rows.map((r) => r.cells.map((c) => c.text).join(' | '));

const run = arbRun(BOOK), now = pagesOf(run);

describe('the economic look-through with an arbitrage fund of 20%', () => {
  test('its shares are in no company: what the family holds of each is what the other funds hold, before hedges and after', () => {
    const cr = new Map(now.ex.companies.map((c) => [c.label, c] as const));
    // HDFC Bank: 28 of 3, 50 of 1 and 25 of 1; the paper of the arbitrage fund (20 of 2) is its debt, on the same line: the issuer is
    // known as the company it is
    near(cr.get('HDFC Bank Ltd.')!.viaFundsCr, 0.84 + 0.5 + 0.25, 'HDFC Bank, shares');
    near(cr.get('HDFC Bank Ltd.')!.viaDebtCr, 0.4, 'HDFC Bank, debt');
    near(cr.get('Infosys Ltd.')!.totalCr, 0.84 + 0.4, 'Infosys');
    assert.ok(!cr.has('Theta Own Company Ltd.'));
    assert.deepEqual([now.ex.hedged, now.ex.equityNotLooked, now.ex.debtNotLooked], [[], [], []]);
  });
  test('its debt part alone is debt: 0.7 of 2, the 4.1 of Debt Analytics', () => {
    near(now.ex.debtCr, 3 + 0.4 + 0.7, 'the debt');
    near(now.ex.debtWithIssuersCr, 4.1, 'of it with issuers');
    // the cash of Delta (0.3) and the debt fund Theta holds (0.3) are no issuer; the 1.3 of cash is not here
    near(now.ex.cashCr, 0.6, 'lines that are no issuer');
    assert.deepEqual(now.ex.issuers.map((i) => i.label), ['Omega Finance Ltd.', 'Sigma Power Ltd.', 'HDFC Bank Ltd.']);
  });
  test('the sectors are shares of the 5.9 of Equity Analytics; the cash of 1.3 is a line above their total, and named under the chart', () => {
    assert.deepEqual(table(now, 'lookthrough.sectors').map((r) => r.split(' | ').slice(0, 3).join(' | ')),
      ['Bank | 45.8% | 2.70', 'IT | 22.0% | 1.30', 'Auto | 10.2% | 0.60', 'Cash & Equivalents | 22.0% | 1.30', 'All sectors given | 78.0% | 4.60']);
    const full = now.page.fullTables.find((t) => t.id === 'lookthrough.sectors')!, cash = full.rows.at(-2)!;
    assert.deepEqual([cash.kind, cash.cells.net, cash.cells.products], ['line', undefined, undefined]);
    assert.deepEqual(cash.cells.note, { t: 'the shares and the cash of arbitrage funds, counted as cash' });
    near((cash.cells.portfolio as { n: number }).n, 0.13, 'the share of the portfolio, a fraction as the other rows\'');
    assert.equal(now.page.charts[0]!.leftOut, 'the cash of arbitrage funds');
    assert.deepEqual(now.page.charts[0]!.bars.map((b) => b.label), ['Bank', 'IT', 'Auto']);
  });
  test('the sheet has the line as numbers, a share as a percent number, and a blank where it has no figure', () => {
    const rows = cioStage3Sheet(now.s3, NO_CIO, 'lookthrough', 'Family').rows.map((r) => r.map((c) => (c && 'v' in c ? c.v : null)));
    const head = rows.find((r) => r[0] === 'Header' && String(r[7]).startsWith('Sector'))!, cash = rows.find((r) => r[7] === 'Cash & Equivalents')!;
    const at = (h: RegExp): unknown => cash[head.findIndex((x) => h.test(String(x)))];
    assert.equal(cash[0], 'Line');
    near(at(/^Value \(/) as number, 1.3, 'the value');
    near(at(/^Share of equity/) as number, (1.3 / 5.9) * 100, 'the share of the equity');
    near(at(/^Share of portfolio/) as number, 13, 'the share of the portfolio');
    assert.equal(at(/^Value net of hedges/), null);
  });
  test('its sentences: the largest company with the shares of the other three funds alone, and the cash is never ranked', () => {
    const texts = now.page.sections.flatMap((s) => s.items.map((i) => i.text));
    assert.ok(texts.includes('The largest company held, HDFC Bank Ltd., is 15.9% of the portfolio, through three products.'), texts.join('\n'));
    assert.ok(!texts.some((t) => /Cash & Equivalents|Theta/.test(t)), texts.join('\n'));
  });
});

describe('the sector finding (CIO-B3), whose rule is shared with the current dashboard', () => {
  test('where the cash is larger than every sector: it is not handed to the rule, so Bank is the largest and IT the next, and no limit is read against it', () => {
    // 10 of Theta beside 4 of shares: the equity is 10.5, of it 6.5 of cash (61.90%); Bank 1.5 + 0.6 = 2.1 (20%), IT 0.9 + 0.4 = 1.3, Auto 0.6
    const r = arbRun([arbRow(PAPA, 3), arbRow(QUEBEC, 1), arbRow(THETA, 10)]), p = pagesOf(r, 0);
    assert.equal(r.family.equity.sectors.lines.at(-1)!.label, 'Cash & Equivalents');
    const eq = p.facts.detail!.equity;
    assert.ok(eq.kind === 'value');
    assert.deepEqual([eq.v.sectors.map((s) => s.label), eq.v.marketCap.map((s) => s.label)], [['Bank', 'IT', 'Auto'], ['Large Cap', 'Mid Cap', 'Small Cap']]);
    const out = CIO_B3.evaluate(p.facts);
    assert.ok(out.kind === 'findings');
    const x = out.findings[0]!.figures as unknown as B3Figures;
    near(x.pctOfEquity, 20, 'Bank, of the equity with the cash in it');
    assert.deepEqual([out.findings.length, out.findings[0]!.severity, x.sector, x.limitPct, x.next.map((n) => n.sector)], [1, 'positive', 'Bank', 35, ['IT', 'Auto']]);
    assert.ok(!JSON.stringify(p.run.run).includes('Cash & Equivalents'), 'no finding of the engine names the line');
  });
});

describe('the equity net of hedges', () => {
  test('is the net equity of the allocation, and is no share before hedges: no fund held hedges a part of the equity it counts', () => {
    // Chi hedges half its shares: as held 0.7 of its 2.0 was equity, by the rule none
    const chi = arbRun([...BOOK.slice(0, 4), arbRow(CHI, 2)]);
    for (const r of [run, chi]) {
      const n = netEquity(pagesOf(r).facts)!;
      near(n.pct, 46, 'the share');
      const net = r.family.allocation.netEquity.pctOfCmv;
      assert.ok(net.kind === 'value');
      near(n.pct, net.v, 'the allocation\'s');
      assert.deepEqual([n.hedged, n.hybrid], [false, true]);
      assert.equal(hedgeOf(pagesOf(r).facts)!.hedged, false);
    }
  });
  test('the same after a plan that moves 1.0 from the flexi cap to the arbitrage fund: 46 before, 36 after; the companies follow', () => {
    const then = arbRun([arbRow(PAPA, 2), arbRow(QUEBEC, 1), arbRow(HOTEL, 1), arbRow(DELTA, 3), arbRow(THETA, 3)]);
    const after = { outcome: { after: then.review.holdings }, postScope: then.family, postHoldings: then.result.holdings } as unknown as Parameters<typeof equityNet>[2];
    const e = equityNet(now.run, REFS, after)!;
    near(e.now.pct, 46, 'before'); near(e.then.pct, 36, 'after');
    assert.deepEqual([e.now.hedged, e.then.hedged], [false, false]);
    const of = companiesAfter(now.facts, REFS, after!), own = then.result.holdings.flatMap((h) => h.equity?.companies ?? []).find((c) => c.label === 'Theta Own Company Ltd.')!;
    assert.equal(of(own.key), null, 'a company only the arbitrage fund holds is not held');
  });
});

describe('what is not split, and what is not held', () => {
  test('a fund whose record cannot be split is read as held: its companies net of its hedge, and no line of cash', () => {
    const p = pagesOf(arbRun([...BOOK.slice(0, 4), arbRow(SIERRA, 2)]));
    assert.equal(p.ex.hedged.length, 1);
    assert.equal(p.run.arbitrageCash, undefined);
    assert.ok(!table(p, 'lookthrough.sectors').some((r) => /Cash & Equivalents/.test(r)));
  });
  test('a book without an arbitrage fund: no line, no word, and the records as the adapter gives them', () => {
    const p = pagesOf(arbRun(BOOK_WITHOUT));
    assert.ok(!JSON.stringify(p.page).includes('arbitrage funds') && !('arbitrageCash' in p.run) && !('arbitrageCash' in p.s3));
    assert.ok(!JSON.stringify(p.facts).includes('ScopeLookthrough.arbitrage'));
  });
  test('a scope of the arbitrage fund alone: the equity is its cash, whole, and no sector is given', () => {
    const p = pagesOf(arbRun([arbRow(THETA, 2)]));
    assert.deepEqual(table(p, 'lookthrough.sectors').map((r) => r.split(' | ').slice(0, 3).join(' | ')), ['Cash & Equivalents | 100.0% | 1.30', 'All sectors given | 0.0% | 0.00']);
    assert.equal(netEquity(p.facts)!.pct, 0);
  });
});

describe('the AI Analyst', () => {
  const REF: AiaRefs = {
    FUND_RANKS: {}, FUND_RANKS_META: null as never, FUND_MGR: {}, FUND_MGR_META: null, vintages: { ranks: '', fmgr: '', performance: '', analytics: '', risk: '' },
    MF_PERF: { T: { sheet: 'Arbitrage Fund', inception: '2015-04-01', r: { '3Y': 7, '5Y': 6 } }, U: { sheet: 'Arbitrage Fund', inception: '2015-04-01', r: { '3Y': 6, '5Y': 5 } } },
    MF_RISK: { T: { cat: 'Arbitrage', sharpe: 0.5, sortino: 0.5, alpha: 1 }, U: { cat: 'Arbitrage', sharpe: 0.4, sortino: 0.4, alpha: 0.5 } },
  } as unknown as AiaRefs;
  const hold = (id: string, name: string, cmv: number, key: string | null): AiaHolding => ({
    id: id as HoldingId, name, client: 'Synthetic Client', perfKey: key, cmvCr: cmv, invCr: cmv, glCr: 0, xirrFrac: 0.07, bmxirrFrac: 0.06, amcDisplay: 'Theta', amcKey: 'theta', mfBook: true,
    product: 'Mutual Funds', asset: 'Hybrid', category: 'Arbitrage Fund', pcls: 'MF',
  });
  const overlapSignal = (overlap: AiaInput['overlap']) => {
    const input: AiaInput = { holdings: [hold('t', THETA, 2, 'T'), hold('x', PAPA, 8, null)], totalCMV: 10, mfBook: 10, overlap, tax: null, unit: 'crore', packLoaded: false, amc: { rows: [], notGivenNote: null } };
    return aiaCompute(input, REF).recs.find((r) => r.name === THETA)!.signals.find((s) => s.id === 'overlap')!;
  };
  test('the input names the arbitrage funds the overlap leaves out, and nothing where none is held', () => {
    const theta = run.review.holdings.find((h) => h.instrumentName === THETA)!.id;
    assert.deepEqual(aiaOverlapOf(run.family)!.leftOut, [theta]);
    assert.ok(!('leftOut' in aiaOverlapOf(arbRun(BOOK_WITHOUT).family)!));
  });
  test('the signal has no verdict, and its reason is the rule; a fund without a company list keeps the sentence it had', () => {
    const others = { eligible: true, funds: ['A', 'B'], fundHoldings: [['a'], ['b']] as unknown as HoldingId[][], matrix: [[null, 40], [40, null]] };
    const s = overlapSignal({ ...others, leftOut: ['t' as HoldingId] });
    assert.deepEqual([s.verdict, s.text], ['na', 'Arbitrage funds are left out of the overlap: their shares are counted as cash.']);
    assert.equal(overlapSignal(others).text, 'Overlap needs look-through for at least two holdings; it is not available here.');
  });
});
