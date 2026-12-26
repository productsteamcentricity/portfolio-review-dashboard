// covers: CR-0020 D243.1 CIO-B1 CIO-B4 CIO-B5 CIO-E2 CIO-F1 CIO-H2C CIO-A2 insights agreement with the dashboard's sections
// W-205 (D243.1): a figure on page 1 or page 2 that has a counterpart in a dashboard section is the same number on the same
// base, and a limit is the IPS profile row. Read through the store on both parity books, in the family scope and in one
// client scope: the IPS table (ipsVMOf, the section the screen and the deck print), the cost section (portfolioCost on the
// plan chosen there), the overlap matrix (the scope's OverlapResult) and the look-through (the scope's equity companies).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { cioRunOfState, createStore, type Store } from '../../../app/src/ui/store.ts';
import type { CioRefs, CioRun } from '../../../app/src/views/cio-pages-vm.ts';
import { nodeWiring } from '../../helpers/node-wiring.ts';
import { memoryPrefs } from '../../helpers/sample-review.ts';
import { refdataBlock } from '../../helpers/legacy-engine.ts';
import { buildStockIndex } from '../../../app/src/engine/lookthrough/company.ts';
import { bookById } from '../../parity/both-books.ts';
import { portfolioCost, type ErTable } from '../../../app/src/engine/cost.ts';
import { ipsVMOf, type IpsRowVM } from '../../../app/src/views/ips-vm.ts';
import { detailOf, profileOf } from '../../../app/src/insights/exposure.ts';
import type { IpsLimits } from '../../../app/src/insights/facts.ts';
import type { InsightFinding } from '../../../app/src/insights/finding.ts';
import type { B1Figures, B1PositiveFigures } from '../../../app/src/insights/tests/cio-b1.ts';
import type { B4HouseFigures, B4PositiveFigures } from '../../../app/src/insights/tests/cio-b4.ts';
import type { B5Figures } from '../../../app/src/insights/tests/cio-b5.ts';
import type { E2Figures } from '../../../app/src/insights/tests/cio-e2.ts';
import type { H2CFigures } from '../../../app/src/insights/tests/cio-h2c.ts';
import type { A2Figures } from '../../../app/src/insights/tests/cio-a2.ts';
import { lintBases, lintMarkers, lintParagraph, lintRepeatedFigures, lintSentence, OWNER_LABELS, splitSentences } from '../../../app/src/insights/language/index.ts';
import { PAGE1_DEFAULTS } from '../../../app/src/insights/defaults.ts';
import { breachesLimit, excessCrOf } from '../../../app/src/insights/select.ts';
import { planOf } from '../../../app/src/insights/next-adapter.ts';
import { rep1, rep4, rep5 } from '../../fixtures/cio-representative-books.ts';
import { scopeRunsOf } from '../../parity/cio-before-after.ts';
import type { F1Figures } from '../../../app/src/insights/tests/cio-f1.ts';

const meta = refdataBlock('FUND_MGR_META') as { asOf?: string } | null;
const ER = refdataBlock('MF_ER_TABLE') as unknown as ErTable;
const REFS: CioRefs = {
  erTable: ER, fundManagers: refdataBlock('FUND_MGR') as Record<string, unknown>,
  ...(meta?.asOf ? { fundManagersAsOf: meta.asOf } : {}), stocks: buildStockIndex(refdataBlock('STOCK_RET') as never),
};

function storeOf(id: string): Store {
  const b = bookById(id as never);
  const store = createStore({ wiring: nodeWiring(), prefs: memoryPrefs().prefs, logos: [] });
  store.dispatch({ type: 'file-picked', fileName: `${id}.xlsx`, bytes: b.base });
  store.dispatch({ type: 'accept' }); store.dispatch({ type: 'ips-profile', profile: 1 }); /* Balanced, chosen (CR-0037: none is assumed) */
  store.dispatch({ type: 'as-on', day: b.asOn.day });
  if (b.irr) { store.dispatch({ type: 'irr-picked', fileName: `${id}-irr.xlsx`, bytes: b.irr }); store.dispatch({ type: 'irr-accept' }); }
  assert.equal(store.get().upload.stage, 'review');
  return store;
}
function ran(r: CioRun | null | undefined): Extract<CioRun, { run: unknown }> {
  assert.ok(r && !('why' in r), `no run: ${JSON.stringify(r && 'why' in r ? r.why : r)}`);
  return r as Extract<CioRun, { run: unknown }>;
}
/** The IPS row's actual as the section prints it, as a number in the row's own unit (percent, basis points, years). */
const actualOf = (row: IpsRowVM): number => Number(row.actual.replace(/[^0-9.\-]/g, ''));
const close = (a: number, b: number, tol: number, what: string): void => assert.ok(Math.abs(a - b) <= tol, `${what}: page ${a}, section ${b}`);
const all = (r: Extract<CioRun, { run: unknown }>): InsightFinding[] => {
  const s = r.run.selection;
  return [...s.ranked, ...s.supporting, ...s.toConfirm].flatMap((f) => [f, ...(f.children ?? [])]);
};
const onPage1 = (r: Extract<CioRun, { run: unknown }>): Set<string> => {
  const p = r.run.page1!;
  return new Set([...p.attention, ...p.positives, ...p.toConfirm, ...(p.folded ?? [])].flatMap((i) => [i.findingId, ...i.children]));
};
const page1Words = (r: Extract<CioRun, { run: unknown }>): string => r.run.text.page1!.sections.flatMap((s) => s.items.map((i) => i.text)).join('\n');

for (const id of ['family-a', 'sweep-1'] as const) {
  describe(`D243.1 agreement, ${id}: the pages and the dashboard's sections print the same figure on the same base`, () => {
    const store = storeOf(id);
    const s0 = store.get();
    const ips = ipsVMOf({ review: s0.review!, lookthrough: s0.lookthrough.result, choice: s0.cost, erTable: ER, profile: s0.ipsProfile });
    const row = (k: string): IpsRowVM => ips.rows.find((r) => r.key === k)!;
    const famRun = ran(cioRunOfState(s0, REFS));
    const det = detailOf(famRun.facts);
    const pr = 'd' in det ? profileOf(det.d) : null;
    assert.ok(pr && 'p' in pr, 'a profile is chosen');
    const prof: IpsLimits = (pr as { p: IpsLimits }).p;
    const scopes = s0.lookthrough.result!.scopes;
    const client = scopes.find((x) => x.basis.key.startsWith('client:'))!;
    store.dispatch({ type: 'scope-picked', key: client.basis.key });
    const clRun = ran(cioRunOfState(store.get(), REFS));
    const runs: Array<[string, Extract<CioRun, { run: unknown }>, (typeof scopes)[number]]> = [
      ['family', famRun, scopes.find((x) => x.basis.scope.kind === 'family')!], ['client', clRun, client],
    ];

    test('family scope: the IPS rows (allocation, single scheme, single stock, single AMC, cost) are the section\'s figures', () => {
      const fs = all(famRun);
      const words = page1Words(famRun);
      // CIO-E2: every allocation row the test reads is the IPS row's actual, and its band the row's band
      const e2 = fs.find((f) => f.testId === 'CIO-E2')!;
      for (const r of (e2.figures as E2Figures).rows) {
        close(Number(r.pct.toFixed(2)), actualOf(row(r.key)), 0.005, `E2 ${r.key}`);
        assert.ok(row(r.key).band.replace(/\s/g, '').includes(`${r.minPct}`), `${r.key} band ${row(r.key).band}`);
      }
      for (const r of (e2.figures as E2Figures).out) assert.ok(words.includes(`${r.pct.toFixed(1)}%`), `the page prints ${r.key} ${r.pct.toFixed(1)}%`);
      // CIO-B5: the IPS single-scheme row's own figure is carried and, where the line is a sum of holdings, named on the page
      const b5 = fs.find((f) => f.testId === 'CIO-B5')!;
      const x5 = b5.figures as B5Figures;
      close(x5.ipsRowPct!, actualOf(row('snScheme')), 0.005, 'B5 IPS row');
      assert.equal(x5.limitPct, prof.singleSchemePct ?? x5.limitPct);
      if (x5.topHoldings > 1 && x5.rule === 'line' && onPage1(famRun).has(b5.id)) assert.ok(words.includes(`${x5.ipsRowPct!.toFixed(1)}%`), 'the IPS figure named beside the sum');
      // CIO-B1: the single-stock base is the scope's equity exposure; the largest company's share is the IPS row's
      // (a company finding reads one company; the positive names the largest, which is the IPS row's company)
      for (const f of fs.filter((x) => x.testId === 'CIO-B1')) {
        const x = f.figures as B1Figures & B1PositiveFigures;
        if (x.largest) close(x.largest.pctOfEquity, actualOf(row('snStock')), 0.005, 'B1 largest company');
        else assert.ok(Number(x.pctOfEquity.toFixed(2)) <= actualOf(row('snStock')), `B1 ${x.company.label} is no larger than the IPS row's company`);
      }
      // CIO-B4: the cap is the profile's single-AMC row; the largest house is that row's actual
      const b4 = fs.filter((f) => f.testId === 'CIO-B4' && (f.figures as { kind: string }).kind !== 'manager');
      for (const f of b4) assert.equal((f.figures as B4HouseFigures).capPct, prof.singleAmcPct);
      const largest = Math.max(...b4.map((f) => { const x = f.figures as B4HouseFigures & B4PositiveFigures; return x.kind === 'house' ? x.pctOfMfBook : x.largest?.pct ?? 0; }));
      close(largest, actualOf(row('snAMC')), 0.005, 'B4 largest house');
      // CIO-H2C: the IPS Portfolio Cost row (plan chosen in the cost section, PMS and AIF at the assumed fees), split into
      // the disclosed fund cost and the assumed fee, which add up to the row
      const h2c = fs.find((f) => f.testId === 'CIO-H2C')!;
      const xc = h2c.figures as H2CFigures;
      close(Math.round(xc.ips!.bp), actualOf(row('portCost')), 0, 'H2C bp');
      close(xc.ips!.disclosed.bp + xc.ips!.assumedBp, xc.ips!.bp, 1e-6, 'disclosed + assumed');
      const cost = portfolioCost(s0.review!.holdings, { ...s0.cost, distributor: null }, ER);
      close(xc.ips!.bp, cost.fullWtdSum * 1e4, 1e-6, 'the cost section\'s weighted cost');
      if (xc.ips!.assumedBp > 0) assert.equal(h2c.evidenceClass, 'moderate', 'a finding resting on an assumed fee is partial data');
      if (onPage1(famRun).has(h2c.id)) assert.ok(words.includes(`${Math.round(xc.ips!.bp)} basis points`), 'the page prints the IPS row\'s cost');
    });

    for (const [scope, r, sc] of runs) {
      test(`${scope} scope: the closest pair and the top pairs are the overlap matrix's, on equity funds only (hybrid pairs named as left out)`, () => {
        const label = new Map(r.facts.funds.map((f) => [f.key, f.label]));
        const matrix = new Map<string, number>();
        for (const p of sc.overlap.pairs) if (p.pct.kind === 'value') {
          const a = sc.overlap.funds[p.a]!.label; const b = sc.overlap.funds[p.b]!.label;
          matrix.set(`${a}|${b}`, p.pct.v); matrix.set(`${b}|${a}`, p.pct.v);
        }
        const p2 = r.run.page2;
        if (p2) for (const p of p2.topPairs) {
          const v = matrix.get(`${label.get(p.a)}|${label.get(p.b)}`);
          assert.ok(v !== undefined, `${p.a} x ${p.b} is a pair of the matrix`);
          close(p.pct, v!, 0.005, `page 2 pair ${p.a} x ${p.b}`);
        }
        for (const f of all(r).filter((x) => x.testId === 'CIO-A2')) {
          const x = f.figures as A2Figures;
          assert.ok(p2 !== null && p2 !== undefined);
          close(x.maxPairPct, p2!.topPairs[0]!.pct, 0.005, 'A2 closest pair = page 2 closest pair');
        }
        if (p2 && (p2.hybridsLeftOut ?? 0) > 0) {
          const t = r.run.text.page2!.sections.flatMap((s2) => s2.items.map((i) => i.text)).join('\n');
          assert.match(t, /hybrid funds? with a company list,? are left out here, as on page 1\./);
          assert.doesNotMatch(t, /any of the one hybrid/);
        }
      });
      test(`${scope} scope: the single-stock base is the look-through's equity exposure, the company shares its lines`, () => {
        const eq = sc.equity;
        assert.equal(eq.exposure.kind, 'value');
        const exp = (eq.exposure as { v: number }).v;
        const lines = new Map(eq.companies.lines.map((l) => [l.label, (l.pct as { v: number }).v]));
        for (const f of all(r).filter((x) => x.testId === 'CIO-B1')) {
          const x = f.figures as B1Figures & B1PositiveFigures;
          close(x.equityCr, exp, 1e-6, 'B1 base');
          const c = x.largest ?? { label: x.company.label, pctOfEquity: x.pctOfEquity };
          if (lines.has(c.label)) close(c.pctOfEquity, lines.get(c.label)!, 0.005, `B1 ${c.label}`);
        }
      });
      test(`${scope} scope: the limits are the profile's rows, and pages 1 and 2 agree on the equity funds counted`, () => {
        for (const f of all(r)) {
          const x = f.figures as { limitPct?: number; capPct?: number };
          if (f.testId === 'CIO-B1' && x.limitPct !== undefined && x.limitPct !== null) assert.equal(x.limitPct, prof.singleStockPct);
          if (f.testId === 'CIO-B4' && x.capPct !== undefined) assert.equal(x.capPct, prof.singleAmcPct);
          if (f.testId === 'CIO-F1' && x.limitPct !== undefined) assert.equal(x.limitPct, prof.singleIssuerDebtPct);
        }
        const p2 = r.run.page2;
        if (p2 && p2.pairsTotal > 1 && p2.equityFunds.withList < p2.equityFunds.count) {
          const t = r.run.text.page2!.sections.flatMap((s2) => s2.items.map((i) => i.text)).join('\n');
          assert.match(t, /, on the \w+ funds with a holdings list\./, 'page 2 names how many of its funds the pairs are of');
        }
      });
    }
    test('every scope of the book: every page-1 and page-2 paragraph passes the page lints (caps, bases, repeated figures, sentences, markers)', () => {
      for (const sc of scopes) {
        store.dispatch({ type: 'scope-picked', key: sc.basis.key });
        const r = cioRunOfState(store.get(), REFS);
        if (!r || 'why' in r) continue;
        for (const [page, p] of [[1, r.run.text.page1], [2, r.run.text.page2]] as const) {
          if (!p) continue;
          const texts: string[] = [];
          for (const sec of p.sections) for (const it of sec.items) {
            const where = `${sc.basis.key} p${page}: ${it.text}`;
            if (it.label !== undefined) { for (const l of it.label.split('; ')) assert.ok((OWNER_LABELS as readonly string[]).includes(l), where); continue; }
            texts.push(it.text);
            const overall = sec.heading === 'Overall view';
            const limits = overall ? { sentences: PAGE1_DEFAULTS.overallSentences, words: PAGE1_DEFAULTS.page1HardWords } : page === 1 ? { sentences: PAGE1_DEFAULTS.page1Sentences, words: PAGE1_DEFAULTS.page1HardWords } : { sentences: 4, words: 90 };
            assert.deepEqual(lintParagraph(it.text, limits), [], where);
            assert.deepEqual(lintBases(it.text), [], where);
            if (page === 1) assert.deepEqual(lintRepeatedFigures(it.text), [], where);
            for (const sen of splitSentences(it.text)) assert.deepEqual(lintSentence(sen, { names: it.names }), [], `${where} | ${sen}`);
          }
          assert.deepEqual(lintMarkers(texts), [], `${sc.basis.key} p${page}`);
        }
        // W-205 round 2 (D246 N2, N3): item 1 is what the overall view leads on; breaches by rupees beyond, larger first;
        // no holding is the subject of two items
        const p1 = r.run.page1!;
        if (p1.attention.length > 0) {
          assert.equal(p1.overall.restsOn[0], p1.attention[0]!.findingId, `${sc.basis.key}: the overall view leads on item 1`);
          const byId = new Map(all(r).map((f) => [f.id, f]));
          const ex = p1.attention.map((a) => byId.get(a.findingId)!).filter(breachesLimit).map(excessCrOf);
          for (let i = 1; i < ex.length; i++) assert.ok(ex[i - 1]! >= ex[i]!, `${sc.basis.key}: breaches out of order ${ex.join(', ')}`);
        }
        const att = r.run.text.page1?.sections.find((x) => x.heading === 'Needs attention')?.items ?? [];
        const seen = new Map<string, number>();
        att.forEach((it, i) => { for (const m of it.text.match(/\d[\d.]*% of the portfolio/g) ?? []) { assert.ok(!seen.has(m) || seen.get(m) === i, `${sc.basis.key}: ${m} in two items`); seen.set(m, i); } });
      }
      store.dispatch({ type: 'scope-picked', key: 'family' });
    });
    test('D246 N1: the cost item names every rupee: the disclosed part\'s money for what it is, funds with no ratio left out', () => {
      const t = famRun.run.text.page1!.sections.slice(1).flatMap((x) => x.items.map((i) => i.text)).find((x) => /Disclosed ratios on/.test(x)) ?? '';
      const xc = all(famRun).find((f) => f.testId === 'CIO-H2C')!.figures as H2CFigures;
      assert.ok(t, 'the cost item is on page 1');
      // CR-0036 (item 7): the figure is on the money with a ratio, and says so when a line has none
      assert.match(t, (xc.ips!.notCounted ?? []).length > 0 || (xc.ips!.nilFundCr ?? 0) > 0 ? /Cr (?:of the portfolio )?with a ratio/ : /basis points of the portfolio/);
      if ((xc.ips!.disclosedGroups ?? []).includes('SIFs')) assert.match(t, /of mutual funds and SIFs give/);
      if ((xc.ips!.nilFundCr ?? 0) > 0) assert.match(t, /in funds with no ratio is left out/);
      if (id === 'sweep-1') assert.match(t, /Rs 1\.09 Cr in funds with no ratio is left out/);
    });
    if (id === 'sweep-1') test('D246 N2, the reviewer\'s case: the sweep-1 client leads on equity above its band, not on a scheme 0.1 point over', () => {
      const p1 = clRun.run.page1!;
      assert.equal(p1.attention[0]!.testId, 'CIO-E2', p1.attention.map((a) => a.testId).join(','));
      const b5 = p1.attention.findIndex((a) => a.testId === 'CIO-B5');
      if (b5 >= 0) assert.ok(b5 > 0);
    });
  });
}

// W-205 round 3 (review V-195, open question 1): a fund of funds whose name also says "ETF" is a mutual fund with a plan read
// from its own name; only a real ETF has one plan. Failing at c0dcc9f6 (no plan: left out of H1), passing after.
describe('a fund of funds named "... ETF FOF" takes its plan from its name; a real ETF has one plan', () => {
  const MF = { kind: 'value', v: 'MF', unit: 'label', prov: { sources: [], method: 'test' } } as const;
  test('the plan of each name', () => {
    const plan = (n: string): string => { const p = planOf({ instrumentName: n }, MF as never); return p.kind === 'value' ? p.v : p.status; };
    assert.equal(plan('Quantum Nifty 50 ETF FOF-Reg(G)'), 'regular');
    assert.equal(plan('Groww Gold ETF FOF-Reg(G)'), 'regular');
    assert.equal(plan('Some Gold ETF Fund of Funds - Direct Plan - Growth'), 'direct');
    assert.equal(plan('Kotak Nifty200 Quality 30 ETF'), 'NOT APPLICABLE');
    assert.equal(plan('Nippon India ETF Gold BeES'), 'NOT APPLICABLE');
  });
  test('sweep-1: both FoFs are in H1 and its rupees are the cost section\'s Regular-over-Direct ratios on H1\'s holdings', () => {
    const store = storeOf('sweep-1');
    const r = ran(cioRunOfState(store.get(), REFS));
    const h1 = all(r).find((f) => f.testId === 'CIO-H1')!;
    const names = h1.rows.holdings.map((h) => h.name);
    for (const n of ['Quantum Nifty 50 ETF FOF-Reg(G)', 'Groww Gold ETF FOF-Reg(G)']) assert.ok(names.includes(n), n);
    for (const n of ['Kotak Nifty200 Quality 30 ETF', 'HDFC NIFTY Bank ETF']) assert.ok(!names.includes(n), `${n}: one plan, not counted`);
    const hs = store.get().review!.holdings.filter((h) => h.inclusion.status === 'included');
    // CR-0036: the cost section prices each holding at the plan held, Regular here; the Direct ratio is the file's
    const reg = portfolioCost(hs, { plan: 'regular', distributor: null, overrides: {} }, ER);
    const file = ER as unknown as Record<string, { r: number; d: number }>;
    const gapOf = (n: string): number => { const a = reg.schemes.find((x) => x.name === n)!; assert.equal(a.er, file[n]!.r, n); return a.cmv * 1e7 * (a.er! - file[n]!.d); };
    // the two FoFs add Rs 8,769 and Rs 18,963 a year (the cost section's ratios), Rs 27,732 in all
    close(gapOf('Quantum Nifty 50 ETF FOF-Reg(G)') + gapOf('Groww Gold ETF FOF-Reg(G)'), 27732, 1, 'the two FoFs');
    const f = h1.figures as { rupeesPerYear: number };
    // H1 prices the Regular holdings whose fund has both ratios; the same schemes priced by the cost section's ratios
    const funds = new Map(r.facts.funds.map((x) => [x.key, x]));
    const priced = [...new Set(r.facts.holdings.filter((h) => h.plan.kind === 'value' && h.plan.v === 'regular' && h.fundKey !== null
      && funds.get(h.fundKey)?.ter.regular.kind === 'value' && funds.get(h.fundKey)?.ter.direct.kind === 'value').map((h) => h.name))];
    close(f.rupeesPerYear, priced.reduce((t, n) => t + gapOf(n), 0), 1, 'H1 against the cost section');
  });
});

// W-223 (W-218's probe): A2, B1 and F1 do not fire, or fire only as a watch, on the parity books' scopes above, so the checks
// there could pass with the rule silent; on the representative books where each fires, the same agreement is required
describe('D243.1 agreement where A2, B1 and F1 fire (representative books 1, 4 and 5)', () => {
  const fam = (mk: () => import('../../fixtures/cio-representative-books.ts').RepCase) => scopeRunsOf(mk()).find((r) => r.scope === 'family')!;
  const every = (r: { run: { selection: { ranked: InsightFinding[]; supporting: InsightFinding[]; toConfirm: InsightFinding[] } } }): InsightFinding[] =>
    [...r.run.selection.ranked, ...r.run.selection.supporting, ...r.run.selection.toConfirm].flatMap((f) => [f, ...(f.children ?? [])]);
  const limits = (r: { facts: import('../../../app/src/insights/facts.ts').PortfolioFacts }): IpsLimits => { const d = detailOf(r.facts); const p = 'd' in d ? profileOf(d.d) : null; assert.ok(p && 'p' in p); return (p as { p: IpsLimits }).p; };
  // book 1's closest pair overall (page 2) is an index fund beside an active one, which the A2 group leaves out (W-201 item
  // 12); the group's closest pair is the closest of page 2's pairs whose two funds are both in the group
  test('book 1: CIO-A2\'s closest pair is the closest of page 2\'s pairs inside its group', () => {
    const r = fam(rep1);
    const a2 = every(r).filter((f) => f.testId === 'CIO-A2');
    assert.ok(a2.length > 0, 'A2 fires');
    for (const f of a2) {
      const members = new Set(f.rows.funds.map((x) => x.key));
      const inside = r.run.page2!.topPairs.filter((p) => members.has(p.a) && members.has(p.b));
      assert.ok(inside.length > 0, 'page 2 lists a pair of the group');
      close((f.figures as A2Figures).maxPairPct, Math.max(...inside.map((p) => p.pct)), 0.005, 'A2 closest pair = the group\'s closest pair on page 2');
    }
  });
  test('book 4: CIO-B1 reads the profile\'s single-stock limit on the scope\'s equity looked through', () => {
    const r = fam(rep4);
    const b1 = every(r).filter((f) => f.testId === 'CIO-B1' && f.severity !== 'positive');
    assert.ok(b1.length > 0, 'B1 fires');
    const eq = r.facts.detail!.equity;
    assert.equal(eq.kind, 'value');
    for (const f of b1) { const x = f.figures as B1Figures; assert.equal(x.limitPct, limits(r).singleStockPct); close(x.equityCr, (eq as { v: { exposureCr: number } }).v.exposureCr, 1e-6, 'B1 base'); }
  });
  test('book 5: CIO-F1 reads the profile\'s single-issuer limit', () => {
    const r = fam(rep5);
    const f1 = every(r).filter((f) => f.testId === 'CIO-F1' && f.severity !== 'positive');
    assert.ok(f1.length > 0, 'F1 fires');
    for (const f of f1) assert.equal((f.figures as F1Figures).limitPct, limits(r).singleIssuerDebtPct);
  });
});
