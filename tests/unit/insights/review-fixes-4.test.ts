// covers: I-34 CR-0020 CIO-D5 insights review fixes, fourth pass (ticket W218, review V-199 and trace W216)
// Known answers worked by hand on synthetic books, each failing before ticket W218 and passing after:
//  1  CIO-D5 never gives one holding the money of several: book D has two debt funds far above the debt yield of 7.5%,
//     D1 (Rs 1.00 Cr, 20.0%, 1,250 bp above) and D2 (Rs 50 lakh, 25.0%, 1,750 bp above). The item names both: two
//     holdings, Rs 1.50 Cr together; the furthest above is D2 at its own Rs 50.0 lakh. One issue alone keeps its own money.
//  1  (W-216) a sleeve is one client's node of the IRR tree: at family scope Client A's Debt sleeve (12.0% on Rs 1.00 Cr,
//     450 bp above 7.5%) and Client B's (15.0% on Rs 50 lakh, 750 bp above) are two items, each with its own return and
//     money, named by the client's label; at Client A's own scope the sentence is the one it was.
//  2  the evidence panel reads a sector's share on its base: book S looks through Rs 6.00 Cr of equity, Bank Rs 1.20 Cr
//     (20.0%); the share's base is "of the equity the holdings lists reach, Rs 6.00 Cr", never the sector's Rs 1.20 Cr.
//  3  the cost item's panel: with the IPS cost row (case-2) it shows the row's own parts, each amount as the item's text prints
//     it, and none of H2's figures (on another base); without the row (book H: a fund of Rs 6.00 Cr at 150 bp, a PMS of
//     Rs 4.00 Cr with no fee on file) H2's 150 bp reads "on the Rs 6.00 Cr priced", never "on the portfolio".
//  5  CIO-B5's rows are the five lines its figure counts: book L (Rs 10.00 Cr) holds a liquid fund of Rs 2.00 Cr at the top,
//     then F1 1.50 (above the 10% limit), F2, F3, F4 at 1.00 and F5 at 0.80; "the five largest lines hold 65.0%" counts the
//     liquid fund and F1 to F4 (2 + 1.5 + 3 = 6.5), so those are the rows (adding up to 65.0%), never F5.
//  6  D260: a fund of funds that names an index, an ETF, gold or silver is read against its own ratio plus 25 bp. Alpha Nifty
//     50 ETF FoF (ratio 10 bp, gaps 20/18/19) trails by its cost only: not a laggard (it was one under the active rule).
//     CR-0044 (the owner's ruling of 27 Dec 2026): a fund of funds that holds index funds or ETFs is read like an index fund, so
//     Beta Gold ETF FoF (ratio 30, gaps 80/75/70), a laggard before, is none. The rule stays for one that names an ETF and is
//     none of those: Delta Gold ETF Omni FoF (the same figures) trails beyond 55 on all three: a laggard. Gamma Global FoF (no
//     tracking word, gaps 20/18/19) is read by the active rule: a laggard. The ratio set against a fund of funds' gap is carried with
//     the open question (whether it includes the underlying scheme's own ratio), never an assumed underlying ratio.
//  8  no raw key in a label: the sleeve figure of book D at family scope is "Client A's debt holdings: pooled XIRR above
//     the debt funds' yield", on the yield (never "sleeve:c1:Debt", never "against the benchmark").
//  7  dates and sources: book M (two House One funds run by M One, a House Two fund, returns on file, no pack): the manager
//     figure is dated by the manager history ("manager records as at 30 Nov 2026"); the readings' amounts are sourced to the
//     fund and benchmark returns they were read on (no pack is loaded); E2's actual shares to the holdings in the base file.
//  9  CIO-A1's panel carries the money its text prints: book A has E1 and E2 (Rs 3.00 Cr each, holdings lists) and E3
//     (Rs 1.00 Cr, no list); the text's Rs 6.00 Cr is in the panel as the funds with a list, beside the Rs 7.00 Cr of all
//     three, which says that it counts them all.
// 11  the minor points: CIO-D1P's panel holds the count and the money its text prints (book R: F1 Rs 6.00 Cr and F2
//     Rs 3.00 Cr read against their benchmarks, F3 Rs 1.00 Cr with no benchmark figure); the "Nothing to report" line on F3
//     names the test whose reading it reports, never "no test found anything"; a fund house's "funds behind" are its mutual
//     funds only (book M with a House One PMS: the PMS is not listed).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { book } from '../../helpers/insight-facts.ts';
import { BALANCED, withDetail } from '../../helpers/insight-detail.ts';
import { runInsights, type InsightRun } from '../../../app/src/insights/index.ts';
import type { PortfolioFacts, SleeveReturn } from '../../../app/src/insights/facts.ts';
import { cioEvidenceOfFindings, cioPage1VM, type CioItemVM } from '../../../app/src/views/cio-pages-vm.ts';
import { case2 } from '../../fixtures/insight-books.ts';
import { isCostTracked, lagOf } from '../../../app/src/insights/tests/cio-d1.ts';
import { runTests } from '../../../app/src/insights/finding.ts';
import { CIO_D1 } from '../../../app/src/insights/tests/cio-d1.ts';
import { evidenceTextLint, figureLabelOf } from '../../../app/src/insights/evidence-labels.ts';
import { bookFacts } from '../../helpers/insight-books-run.ts';

const itemsOf = (r: InsightRun, testId: string): string[] =>
  (r.text.page1?.sections ?? []).flatMap((s) => s.items).filter((i) => i.findingIds.some((id) => id.startsWith(`${testId}@`))).map((i) => i.text);

/** The page-1 items of a hand book (the screen's view-model) whose tests include `testId`. */
const vmItemsOf = (facts: PortfolioFacts, testId: string): CioItemVM[] =>
  (cioPage1VM({ run: runInsights(facts), facts })?.sections ?? []).flatMap((s) => s.items).filter((i) => i.testIds.includes(testId) || i.evidence.ids.tests.includes(testId));
const figure = (it: CioItemVM, label: RegExp) => it.evidence.figures.find((f) => label.test(f.label));

/** Book D: equity Rs 8.5 Cr, debt funds D1 Rs 1.00 Cr (Client A) and D2 Rs 0.50 Cr (Client B); debt yield 7.5%. */
function bookD(opts: { xirr?: boolean; sleeves?: SleeveReturn[]; scopeKey?: string } = {}): PortfolioFacts {
  const f = book([
    { key: 'EQ', cr: 8.5, companies: [['A', 50], ['B', 50]] },
    { key: 'D1', cr: 1, cls: 'Debt', companies: null, holdings: [{ cr: 1, plan: 'regular', client: 'Client A' }] },
    { key: 'D2', cr: 0.5, cls: 'Debt', companies: null, holdings: [{ cr: 0.5, plan: 'regular', client: 'Client B' }] },
  ]);
  const ret = opts.xirr === false ? { 'D1#1': { ret: { bench: 'CRISIL Composite Bond Index' } }, 'D2#1': { ret: { bench: 'CRISIL Composite Bond Index' } } } : { 'D1#1': { ret: { x: 20, bm: 7, days: 900 } }, 'D2#1': { ret: { x: 25, bm: 7, days: 900 } } };
  const out = withDetail(f, { holdings: ret, debt: { exposureCr: 1.5, coverage: 1, ytm: 7.5 }, sleeveReturns: opts.sleeves ?? null });
  return opts.scopeKey ? { ...out, scopeKey: opts.scopeKey } : out;
}
const sleeve = (clientId: string, client: string, xirr: number, ids: string[]): SleeveReturn => ({
  sleeve: 'Debt', xirr, bmXirr: null, benchmarkName: null, firstDay: '2024-01-01', lastDay: '2026-11-30', holdingIds: ids, clientId, client,
});

describe('fix 1: CIO-D5 gives each holding and each client its own money', () => {
  test('two holdings above the debt yield: the count and the total, and the furthest above with its own value', () => {
    const [t, ...rest] = itemsOf(runInsights(bookD()), 'CIO-D5');
    assert.equal(rest.length, 0);
    assert.match(t!, /^Two debt holdings, Rs 1\.50 Cr together, /, t);
    assert.match(t!, /The furthest above is D2[^,]*, Rs 50\.0 lakh, at 25\.0% XIRR, 1,750 basis points above\./, t);
    assert.ok(!/D[12][^,.]*, Rs 1\.50 Cr/.test(t!), `no holding is given the total: ${t}`);
  });

  test('one holding above the debt yield keeps its own sentence and its own money', () => {
    const f = bookD();
    const one = withDetail(f, { holdings: { 'D1#1': { ret: { x: 20, bm: 7, days: 900 } } }, debt: { exposureCr: 1.5, coverage: 1, ytm: 7.5 } });
    const [t] = itemsOf(runInsights(one), 'CIO-D5');
    assert.match(t!, /^The 20\.0% XIRR reported for D1[^,]*, Rs 1\.00 Cr, is 1,250 basis points above /, t);
  });

  test('family scope: two clients\' Debt sleeves are two items, each with its own return and money, named by the client', () => {
    const r = runInsights(bookD({ xirr: false, sleeves: [sleeve('c1', 'Client A', 12, ['D1#1']), sleeve('c2', 'Client B', 15, ['D2#1'])] }));
    const ts = itemsOf(r, 'CIO-D5').sort();
    assert.equal(ts.length, 2, ts.join(' | '));
    assert.match(ts[0]!, /^Client A's debt holdings returned 12\.0% XIRR on their pooled flows, 450 basis points above the debt funds' yield of 7\.5%, .*Rs 1\.00 Cr in all\.$/, ts[0]);
    assert.match(ts[1]!, /^Client B's debt holdings returned 15\.0% XIRR on their pooled flows, 750 basis points above the debt funds' yield of 7\.5%, .*Rs 50\.0 lakh in all\.$/, ts[1]);
    for (const t of ts) assert.ok(!/Rs 1\.50 Cr/.test(t) && !/debt sleeve/.test(t), t);
  });

  test('client scope: the sleeve sentence is the one it was', () => {
    const r = runInsights(bookD({ xirr: false, scopeKey: 'client:c1', sleeves: [sleeve('c1', 'Client A', 12, ['D1#1'])] }));
    assert.deepEqual(itemsOf(r, 'CIO-D5'), ['The debt sleeve\'s return of 12.0% sits 450 basis points above the yields it could earn, so it is to be confirmed against the debt flows of the IRR file, Rs 1.00 Cr in all.']);
  });
});

describe('fix 2: the evidence panel reads a sector\'s share on its own base', () => {
  test('book S: Bank 20.0% of Rs 6.00 Cr looked through; the base is Rs 6.00 Cr, never the sector\'s Rs 1.20 Cr', () => {
    const f = withDetail(book([{ key: 'EQ', cr: 8, companies: [['A', 50], ['B', 50]] }, { key: 'DB', cr: 2, cls: 'Debt', companies: null }]), {
      equity: { exposureCr: 6, coverage: 0.75, sectors: [['Bank', 1.2, 20], ['Healthcare', 0.9, 15], ['Energy', 0.6, 10]] }, profile: BALANCED,
    });
    const [it] = vmItemsOf(f, 'CIO-B3');
    assert.ok(it, 'a B3 item');
    const share = figure(it!, /^Share of the equity looked through in that sector$/);
    assert.equal(share?.value, '20.0%');
    assert.equal(share?.base, 'of the equity the holdings lists reach, Rs 6.00 Cr');
  });
});

describe('fix 3: the cost item\'s panel holds the figures on the bases its text uses', () => {
  test('case-2, with the IPS cost row: the row\'s own parts at the amounts the text prints; no H2 figure', () => {
    const c = case2();
    const items = vmItemsOf(bookFacts(c.id, c.book, c.bonds), 'CIO-H2C');
    assert.ok(items.length > 0);
    for (const it of items) {
      const labels = it.evidence.figures.map((f) => f.label);
      assert.ok(!labels.some((l) => /^Disclosed cost of the funds|^Amount with no fee on file|^Amount priced at a disclosed ratio$/.test(l)), labels.join(' | '));
      const parts = it.evidence.figures.filter((f) => /^Amount priced at (disclosed ratios|the fee the cost section assumes)/.test(f.label));
      assert.equal(parts.length, 2, labels.join(' | '));
      if (it.kind !== 'overall') for (const p of parts) assert.ok(it.text.includes(p.value), `${p.label} ${p.value} in: ${it.text}`);
    }
  });

  test('book H, without the IPS cost row: H2\'s figure is read on the Rs 6.00 Cr priced', () => {
    const f = withDetail(book([{ key: 'F1', cr: 6, ter: [150, 50], companies: [['A', 100]] }, { key: 'P1', cr: 4, product: 'PMS', companies: null }]), { profile: BALANCED });
    const [it] = vmItemsOf(f, 'CIO-H2C').filter((i) => i.kind !== 'overall');
    assert.ok(it, 'an H2C item');
    const bp = figure(it!, /^Disclosed cost of the funds, on /);
    assert.equal(bp?.value, '150 basis points');
    assert.equal(bp?.base, 'basis points a year, on the Rs 6.00 Cr priced');
  });
});

describe('fix 5: CIO-B5 lists the five lines its figure counts', () => {
  test('book L: a liquid fund at the top is among the five the figure counts, and among the rows; F5 is not', () => {
    const f = withDetail(book([
      { key: 'Alpha Liquid', cr: 2, cls: 'Debt', companies: null }, { key: 'F1', cr: 1.5 }, { key: 'F2', cr: 1 }, { key: 'F3', cr: 1 }, { key: 'F4', cr: 1 },
      { key: 'F5', cr: 0.8 }, { key: 'F6', cr: 0.7 }, { key: 'F7', cr: 0.6 }, { key: 'F8', cr: 0.4 }, { key: 'F9', cr: 0.5 }, { key: 'F10', cr: 0.5 },
    ]), { profile: BALANCED });
    const it = vmItemsOf(f, 'CIO-B5').find((i) => i.kind === 'attention');
    assert.ok(it, 'a B5 item under Needs attention');
    assert.match(it!.text, /five largest lines hold 65\.0% of the portfolio/, it!.text);
    const top5 = figure(it!, /^Five largest lines' share/);
    assert.equal(top5?.value, '65.0%');
    const names = it!.evidence.holdings.map((h) => h.name);
    assert.deepEqual([...names].sort(), ['Alpha Liquid Regular', 'F1 Regular', 'F2 Regular', 'F3 Regular', 'F4 Regular'], names.join(' | '));
    const sum = it!.evidence.holdings.reduce((t, h) => t + Number(h.share.replace('%', '')), 0);
    assert.ok(Math.abs(sum - 65) < 0.05, `rows add up to ${sum}%`);
  });
});

describe('fix 6 (D260): a fund of funds of index, ETF, gold or silver funds is read against its own cost', () => {
  const gaps = (a: number, b: number, c: number) => ({ r1y: 10 - a / 100, bm1y: 10, r3y: 10 - b / 100, bm3y: 10, r5y: 10 - c / 100, bm5y: 10 });
  const f = book([
    { key: 'Alpha Nifty 50 ETF FoF', cr: 3, cat: 'FoF Domestic', passive: null, ter: [10, 5], perf: gaps(20, 18, 19), companies: null },
    { key: 'Beta Gold ETF FoF', cr: 3, cls: 'Commodity', cat: 'FoF Domestic', passive: null, ter: [30, 10], perf: gaps(80, 75, 70), companies: null },
    { key: 'Delta Gold ETF Omni FoF', cr: 3, cls: 'Commodity', cat: 'FoF Domestic', passive: null, ter: [30, 10], perf: gaps(80, 75, 70), companies: null },
    { key: 'Gamma Global FoF', cr: 4, cat: 'FoF Overseas', passive: null, ter: [100, 50], perf: gaps(20, 18, 19), companies: null },
  ]);
  const fund = (k: string) => f.funds.find((x) => x.key === k)!;
  test('cost-tracked or not, and the laggards', () => {
    assert.deepEqual(['Alpha Nifty 50 ETF FoF', 'Beta Gold ETF FoF', 'Delta Gold ETF Omni FoF', 'Gamma Global FoF'].map((k) => isCostTracked(fund(k))), [true, true, true, false]);
    for (const k of ['Alpha Nifty 50 ETF FoF', 'Beta Gold ETF FoF']) assert.equal(lagOf(fund(k), f), null, `${k}: read like an index fund`);
    assert.deepEqual(lagOf(fund('Delta Gold ETF Omni FoF'), f)?.lagging, ['1Y', '3Y', '5Y']);
    assert.deepEqual(lagOf(fund('Gamma Global FoF'), f)?.lagging, ['1Y', '3Y', '5Y']);
  });
  test('the ratio set against a fund of funds\' gap is carried with the open question', () => {
    const [r] = runTests([CIO_D1], f);
    assert.equal(r!.kind, 'fired');
    const ev = r!.kind === 'fired' ? r!.findings.flatMap((x) => x.evidence) : [];
    const fof = ev.filter((e) => /fofRatio/.test(e.metric));
    assert.deepEqual(fof.map((e) => e.value), [30], 'the fund the ratio is set against, not the two read like index funds');
    const l = figureLabelOf(fof[0]!.metric, (k) => k);
    assert.match(l!.label, /whether it includes the underlying scheme's own ratio is not known/);
  });
});

describe('fix 8: no raw key in a label', () => {
  test('book D, family scope: each sleeve figure is named by its client and asset class, on the debt funds\' yield', () => {
    const f = bookD({ xirr: false, sleeves: [sleeve('c1', 'Client A', 12, ['D1#1']), sleeve('c2', 'Client B', 15, ['D2#1'])] });
    const its = vmItemsOf(f, 'CIO-D5');
    assert.equal(its.length, 2);
    const figs = its.flatMap((i) => i.evidence.figures).filter((x) => /pooled XIRR/.test(x.label));
    assert.deepEqual(figs.map((x) => `${x.label} | ${x.value} | ${x.base}`).sort(), [
      'Client A\'s debt holdings: pooled XIRR above the debt funds\' yield | 450 basis points | basis points a year, above the debt funds\' yield',
      'Client B\'s debt holdings: pooled XIRR above the debt funds\' yield | 750 basis points | basis points a year, above the debt funds\' yield',
    ]);
    for (const it of its) for (const x of it.evidence.figures) assert.equal(evidenceTextLint([x.label, x.value, x.base, x.source, x.asOf].join(' | ')), null);
  });
});

describe('fix 7: dates and sources in the panel', () => {
  const f = withDetail(book([
    { key: 'H1 Alpha', cr: 3, house: 'House One', companies: [['A', 50], ['B', 50]], perf: { r1y: 9, bm1y: 12, r3y: 10, bm3y: 13, r5y: 11, bm5y: 13 } },
    { key: 'H1 Beta', cr: 3, house: 'House One', companies: [['C', 50], ['D', 50]], perf: { r1y: 14, bm1y: 12, r3y: 15, bm3y: 13, r5y: 15, bm5y: 13 } },
    { key: 'H2 Gamma', cr: 4, house: 'House Two', companies: [['E', 50], ['F', 50]], perf: { r1y: 12, bm1y: 12, r3y: 13.2, bm3y: 13, r5y: 13, bm5y: 13 } },
  ]), { profile: BALANCED, funds: { 'H1 Alpha': { managers: ['M One'] }, 'H1 Beta': { managers: ['M One'] }, 'H2 Gamma': { managers: ['M Two'] } },
    fundHouses: { capPct: 25, bookCr: 10, houses: [['House One', 6, 60, true], ['House Two', 4, 40, true]] } });
  const run = runInsights(f);
  const all = [...run.selection.ranked, ...run.selection.supporting, ...run.selection.toConfirm].flatMap((x) => [x, ...(x.children ?? [])]);
  const panel = (testId: string, kind?: string) => {
    const g = all.find((x) => x.testId === testId && (kind === undefined || (x.figures as { kind?: string }).kind === kind));
    assert.ok(g, `a ${testId} finding`);
    return cioEvidenceOfFindings({ run, facts: f }, [g!.id]).figures;
  };
  test('the manager figure is dated by the manager history', () => {
    const m = panel('CIO-B4', 'manager').find((x) => /same manager/.test(x.label));
    assert.equal(m?.source, 'fund manager records');
    assert.equal(m?.asOf, 'manager records as at 30 Nov 2026');
  });
  test('the readings\' amounts are sourced to the returns they were read on, with their date', () => {
    const d2 = panel('CIO-D2').filter((x) => /^Amount in /.test(x.label));
    assert.ok(d2.length > 0);
    for (const x of d2) { assert.equal(x.source, 'fund and benchmark returns', x.label); assert.equal(x.asOf, 'returns as at 30 Nov 2026'); }
  });
  test('E2: the actual share is the holdings\', only the band the profile\'s', () => {
    const e = withDetail(book([{ key: 'E', cr: 9, companies: [['A', 100]] }, { key: 'D', cr: 1, cls: 'Debt', companies: null }]), { profile: BALANCED });
    const row = (key: string, particulars: string, actual: number, min: number, max: number) => ({ key, particulars, band: `${min}% - ${max}%`, min, max, unit: 'pct' as const, actual, why: null, breach: actual > max || actual < min, deviation: actual > max ? actual - max : actual < min ? actual - min : 0 });
    const ips = { profile: 'Balanced', cost: null, rows: [row('effEq', 'Equity', 90, 40, 60), row('effDebt', 'Debt', 10, 40, 60)] };
    const facts = { ...e, detail: { ...e.detail!, ips: { kind: 'value' as const, v: ips, unit: 'pct' as const, prov: { sources: ['test'], method: 'test' } } } } as PortfolioFacts;
    const r = runInsights(facts);
    const g = [...r.selection.ranked, ...r.selection.supporting].flatMap((x) => [x, ...(x.children ?? [])]).find((x) => x.testId === 'CIO-E2');
    assert.ok(g, 'an E2 finding');
    const shares = cioEvidenceOfFindings({ run: r, facts }, [g!.id]).figures.filter((x) => /^Share of the portfolio in /.test(x.label));
    assert.ok(shares.length >= 2);
    for (const x of shares) { assert.equal(x.source, 'holdings in the base file'); assert.equal(x.asOf, 'valuation date 30 Nov 2026'); }
  });
});

describe('fix 9: CIO-A1\'s amount in the panel is the text\'s', () => {
  test('book A: Rs 6.00 Cr in the two funds with a list, as the text says; Rs 7.00 Cr labelled as every equity fund', () => {
    const f = book([
      { key: 'E1', cr: 3, companies: [['A', 40], ['B', 30], ['C', 30]] }, { key: 'E2', cr: 3, companies: [['A', 40], ['B', 30], ['C', 30]] },
      { key: 'E3', cr: 1, companies: null }, { key: 'DB', cr: 3, cls: 'Debt', companies: null },
    ]);
    const it = vmItemsOf(f, 'CIO-A1')[0];
    assert.ok(it, 'an A1 item');
    assert.match(it!.text, /Rs 6\.00 Cr/, it!.text);
    assert.equal(figure(it!, /^Amount in the equity funds with a holdings list/)?.value, 'Rs 6.00 Cr');
    assert.equal(figure(it!, /^Equity funds with a holdings list$/)?.value, '2');
    assert.equal(figure(it!, /^Amount in every equity fund, with a holdings list or not$/)?.value, 'Rs 7.00 Cr');
  });
});

describe('fix 11: the minor points', () => {
  const R = book([
    { key: 'F1', cr: 6, perf: { r1y: 13, bm1y: 12, r3y: 14, bm3y: 13, r5y: 15, bm5y: 14 }, companies: [['A', 50], ['B', 50]] },
    { key: 'F2', cr: 3, perf: { r1y: 13, bm1y: 12, r3y: 14, bm3y: 13, r5y: 15, bm5y: 14 }, companies: [['C', 50], ['D', 50]] },
    { key: 'F3', cr: 1, perf: { bench: null, r1y: 9, r3y: 11, r5y: 12 }, companies: [['E', 50], ['F', 50]] },
  ]);
  const vm = cioPage1VM({ run: runInsights(R), facts: R })!;
  const items = vm.sections.flatMap((s) => s.items);
  test('D1P: the count and the money the text prints', () => {
    const it = items.find((i) => i.testIds.includes('CIO-D1P'));
    assert.ok(it, 'a D1P item');
    assert.match(it!.text, /two funds read against their benchmarks, Rs 9\.00 Cr/, it!.text);
    assert.equal(figure(it!, /^Funds read against their benchmarks$/)?.value, '2');
    assert.equal(figure(it!, /^Amount in the funds read against their benchmarks$/)?.value, 'Rs 9.00 Cr');
  });
  // W-223: the line on returns that could not be read is under "To confirm" (a gap in the data), with the same basis
  test('a page-1 line with no finding (returns that could not be read, now under To confirm) names the test whose reading it reports', () => {
    const it = items.find((i) => i.kind === 'confirm' && /could not be read against a benchmark/.test(i.text));
    assert.ok(it, items.map((i) => i.text).join(' | '));
    assert.match(it!.evidence.basis, /^Basis: Funds that trail their benchmarks: /);
    assert.ok(!/no test found anything/.test(it!.evidence.basis));
  });
  test('B4: a fund house\'s funds behind its share are its mutual funds only', () => {
    const f = withDetail(book([
      { key: 'H1 Alpha', cr: 3, house: 'House One', companies: [['A', 50], ['B', 50]] }, { key: 'H1 Beta', cr: 3, house: 'House One', companies: [['C', 50], ['D', 50]] },
      { key: 'H1 Strategy PMS', cr: 2, house: 'House One', product: 'PMS', companies: null }, { key: 'H2 Gamma', cr: 2, house: 'House Two', companies: [['E', 50], ['F', 50]] },
    ]), { profile: BALANCED, fundHouses: { capPct: 25, bookCr: 8, houses: [['House One', 6, 75, true], ['House Two', 2, 25, false]] } });
    const it = vmItemsOf(f, 'CIO-B4').find((i) => i.kind === 'attention');
    assert.ok(it, 'a B4 item');
    const names = it!.evidence.funds.map((x) => x.label);
    assert.ok(names.some((n) => /H1 Alpha/.test(n)) && names.some((n) => /H1 Beta/.test(n)), names.join(' | '));
    assert.ok(!names.some((n) => /Strategy PMS/.test(n)), names.join(' | '));
  });
});
