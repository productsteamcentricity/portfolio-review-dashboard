// covers: E-18 E-34 E-35 E-39 CIO-B7 CIO-E3 insights stage 3 on the parity books
// W-215: stage 3 through the new dashboard's adapter on the two parity books (family-a, sweep-1; synthetic), family scope:
// the stage-1 facts from the store's own run, the stage-2 facts from the same review (tests/helpers/stage2-books.ts), the
// liquidity section's lines from the review. Proved here: running stage 3 changes nothing of stages 1 and 2 (their outputs
// byte for byte, the facts unmutated); no stage-3 test errs; the look-through reconciles to the look-through section
// (equity exposure, every company, every sector); the gaps of the methodology record are the gaps the findings carry; no
// discussion point carries an advice word or anything that is not a finding; the run is deterministic. With STAGE3_REPORT set
// to a file path, what comes out is written there, with figures, for a reader to check for sense.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { stage2FactsOf, storeOf } from '../../helpers/stage2-books.ts';
import { runAllInsights, runStage2Insights } from '../../../app/src/insights/run-all.ts';
import { runStage3Insights, type Stage3Input, type Stage3Run } from '../../../app/src/insights/stage3/run.ts';
import { ADVICE_WORDS } from '../../../app/src/insights/stage3/priorities.ts';
import { BUCKET_LABEL } from '../../../app/src/insights/stage3/liquidity.ts';
import type { PortfolioFacts } from '../../../app/src/insights/facts.ts';
import { carriedGaps, KNOWN_READINGS, listedGaps } from '../../helpers/stage3-gaps.ts';

const r4 = (x: number): string => (Math.round(x * 1e4) / 1e4).toFixed(4);
const pc = (x: number): string => `${(x * 100).toFixed(2)}%`;

function print(id: string, f: PortfolioFacts, run: Stage3Run): string {
  const out: string[] = [`######## ${id} (family scope ${f.scopeKey}, as on ${f.asOf}, portfolio ${r4(f.totalValueCr.kind === 'value' ? f.totalValueCr.v : 0)} Cr)`, ''];
  out.push('== Stage-3 tests');
  for (const r of run.results) {
    if (r.kind === 'fired') for (const x of r.findings) out.push(`${r.testId} FIRED ${x.severity} class=${x.evidenceClass} value=${r4(x.affectedValueCr)} Cr (${pc(x.affectedShare)} of the portfolio) subjects=${x.subjects.join(', ')}`);
    else out.push(`${r.testId} ${r.kind.toUpperCase()}: ${'reason' in r ? r.reason : ''}`);
  }
  out.push('', '== Page 3, economic look-through');
  const lt = run.lookThrough;
  if ('missing' in lt) out.push(`not built: ${lt.missing.join('; ')}`);
  else {
    out.push(`Equity with an equity route ${r4(lt.equity.eligibleCr)} Cr; looked through ${r4(lt.equity.coveredCr)} Cr (${pc(lt.equity.coverage)}); not looked through ${r4(lt.equity.notLookedCr)} Cr:`);
    for (const n of lt.equity.notLooked) out.push(`  - ${n.label}: ${r4(n.valueCr)} Cr (${n.reason})`);
    out.push(`Base of every share of equity: ${lt.equityBase.name}, ${r4(lt.equityBase.cr)} Cr. Sector split not given for ${r4(lt.sectorNotGivenCr)} Cr.`);
    out.push(`By wrapper (gross equity / not looked through, Cr): ${lt.wrappers.map((w) => `${w.wrapper} ${r4(w.grossCr)} / ${r4(w.notLookedCr)}`).join('; ')}`);
    out.push('Top companies (net Cr | % of portfolio | % of equity | direct | MF | ETF | SIF | PMS | AIF | products | managed share | debt of the company, Cr):');
    for (const c of lt.companies.slice(0, 12)) out.push(`  ${c.label}: ${r4(c.netCr)} | ${c.pctOfPortfolio.toFixed(2)} | ${c.pctOfEquity.toFixed(2)} | ${r4(c.byWrapper.direct)} | ${r4(c.byWrapper.MF)} | ${r4(c.byWrapper.ETF)} | ${r4(c.byWrapper.SIF)} | ${r4(c.byWrapper.PMS)} | ${r4(c.byWrapper.AIF)} | ${c.products} | ${c.managedShare.toFixed(3)} | ${r4(c.debtCr)}`);
    out.push(`  (${lt.companies.length} companies in all)`);
    out.push('Sectors (gross Cr | % of equity | % of portfolio | products | managed share):');
    for (const s of lt.sectors.slice(0, 10)) out.push(`  ${s.label}: ${r4(s.cr)} | ${s.pctOfEquity.toFixed(2)} | ${s.pctOfPortfolio.toFixed(2)} | ${s.products} | ${s.managedShare.toFixed(3)}`);
    out.push('Reconciliation with the look-through section:');
    for (const x of lt.reconcile) out.push(`  ${x.what}: ours ${r4(x.mineCr)} Cr, section ${r4(x.sectionCr)} Cr, lines differing by more than ${x.tolerance} Cr: ${x.differs.length}`);
  }
  out.push('', '== Page 12, liquidity buckets (no statement about the client\'s needs)');
  const lq = run.liquidity;
  if ('missing' in lq) out.push(`not built: ${lq.missing.join('; ')}`);
  else {
    for (const b of lq.buckets) out.push(`  ${BUCKET_LABEL[b.bucket]}: ${r4(b.cr)} Cr, ${pc(b.share)} of the portfolio, ${b.holdings} holding(s)${b.earliestEnd ? `, ends ${b.earliestEnd}${b.latestEnd !== b.earliestEnd ? ` to ${b.latestEnd}` : ''}` : ''}`);
    out.push(`  Placed ${r4(lq.placedCr)} Cr (${pc(lq.coverage)}); no stated exit or locked beyond the default years: ${r4(lq.lockedCr)} Cr (${pc(lq.lockedShare)}).`);
    for (const p of lq.placements.filter((x) => x.bucket === 'not-placed' || x.bucket === 'no-stated-exit' || x.bucket === 'month')) out.push(`    ${p.bucket}: ${p.name}, ${r4(p.cr)} Cr: ${p.rule}`);
    if (lq.reconcile) {
      out.push('  Against the liquidity section:');
      for (const l of lq.reconcile.lines) out.push(`    ${l.label}: section ${r4(l.sectionCr)} Cr, ours ${r4(l.mineCr)} Cr, by bucket ${Object.entries(l.byBucket).map(([k, v]) => `${k} ${r4(v!)}`).join(', ')}`);
      for (const d of lq.reconcile.differs) out.push(`    differs: ${d.name} (${r4(d.cr)} Cr): section "${d.section}", ours ${d.bucket}: ${d.rule}`);
    }
  }
  out.push('', '== Page 15, data and methodology');
  const m = run.methodology;
  out.push(`Valuation date ${m.valuationDate}.`, 'Sources:');
  for (const s of m.sources) out.push(`  ${s.source}: ${s.noDate ? 'NO DATE' : s.asOfs.join(', ')} (facts: ${s.facts.slice(0, 6).join(', ')}${s.facts.length > 6 ? `, and ${s.facts.length - 6} more` : ''})`);
  out.push('Coverage:');
  for (const c of m.coverage) out.push(`  ${c.analysis} (base: ${c.base}): ${c.baseCr === null ? `not computed: ${c.why}` : `${r4(c.coveredCr!)} of ${r4(c.baseCr)} Cr (${c.share === null ? 'no base' : pc(c.share)}), ${r4(c.notCoveredCr!)} Cr not covered`}`);
  out.push(`Gaps (${m.gaps.length}, heaviest first):`);
  for (const g of m.gaps) out.push(`  ${g.rupeesUnreadCr === null ? 'no rupees' : `${r4(g.rupeesUnreadCr)} Cr`} | ${g.code === 'missing' ? `missing ${g.input}: ${g.reason}` : `${g.code}: ${g.input}`} | ${g.subjects.length} subject(s)${g.unvalued ? `, ${g.unvalued} unvalued` : ''} | ${g.tests.join(' ')}`);
  out.push(`Defaults in force: ${m.defaults.length} (${[...new Set(m.defaults.map((d) => d.group))].join(', ')}); stage 3's: ${m.defaults.filter((d) => d.group === 'STAGE3_DEFAULTS').map((d) => `${d.key}=${JSON.stringify(d.value)}`).join(', ')}`);
  out.push('', '== Page 14, discussion points (records; no wording yet)');
  for (const p of run.priorities.points) {
    out.push(`  ${p.rank}. [${p.tier}, ${p.evidenceClass}, ${p.severity}] ${p.subject.labels.join('; ')}: size ${p.size.measure}${p.size.cr !== null ? ` ${r4(p.size.cr)} Cr${p.size.perYear ? ' a year' : ''} (base: ${p.size.base})` : ''}${p.atStake.subjectCr !== null ? `; subject ${r4(p.atStake.subjectCr)} Cr, ${pc(p.atStake.shareOfPortfolio!)} of the portfolio` : ''}${p.atStake.perYear.map((y) => `; ${y.measure} Rs ${Math.round(y.rupees)} a year`).join('')}${p.atStake.beyondLimitCr !== null ? `; ${r4(p.atStake.beyondLimitCr)} Cr beyond a limit` : ''}`);
    out.push(`       findings: ${p.findings.map((x) => `${x.testId} (stage ${x.stage})`).join(', ')}`);
    if (p.needed.length > 0) out.push(`       to confirm it: ${p.needed.join('; ')}`);
  }
  out.push(`  Left out: ${JSON.stringify(run.priorities.leftOut)}`);
  return out.join('\n');
}

const report: string[] = [];
for (const id of ['family-a', 'sweep-1'] as const) {
  describe(`stage 3 on ${id}`, () => {
    const store = storeOf(id);
    const x = stage2FactsOf(store);
    const rv = store.get().review!;
    const input: Stage3Input = {
      liquiditySection: rv.liquidity.lines.map((l) => ({ label: l.label, holdingIds: l.holdingIds as string[], cr: l.cmv.kind === 'value' ? l.cmv.v : 0 })),
      ...(rv.liquidity.basis === 'file-labels' ? { liquidity: { fileLabels: Object.fromEntries(rv.liquidity.lines.flatMap((l) => l.holdingIds.map((h) => [h as string, l.label]))) } } : {}),
    };
    test('stages 1 and 2 unchanged; no stage-3 test errs; deterministic', () => {
      const facts = JSON.stringify(x.withS2);
      const s1 = JSON.stringify(runAllInsights(x.withS2));
      const s2 = JSON.stringify(runStage2Insights(x.withS2));
      const run = runStage3Insights(x.withS2, input);
      assert.equal(JSON.stringify(x.withS2), facts, 'the facts are not mutated');
      assert.equal(JSON.stringify(runAllInsights(x.withS2)), s1);
      assert.equal(JSON.stringify(runStage2Insights(x.withS2)), s2);
      for (const r of run.results) assert.notEqual(r.kind, 'error', `${r.testId}: ${'reason' in r ? r.reason : ''}`);
      assert.equal(JSON.stringify(runStage3Insights(x.withS2, input)), JSON.stringify(run));
      report.push(print(id, x.withS2, run));
    });
    test('the look-through reconciles to the look-through section: exposure, every company, every sector', () => {
      const lt = runStage3Insights(x.withS2, input).lookThrough;
      assert.ok(!('missing' in lt));
      assert.deepEqual(lt.reconcile.map((r) => r.what), ['equity exposure', 'companies (gross)', 'sectors (gross)']);
      for (const r of lt.reconcile) assert.deepEqual(r.differs, [], r.what);
      // the not looked through equity is the section's: stated in rupees, line by line
      assert.ok(Math.abs(lt.equity.eligibleCr - lt.equity.coveredCr - lt.equity.notLookedCr) < 1e-6);
    });
    test('the liquidity buckets add up to the portfolio and are set beside the liquidity section', () => {
      const lq = runStage3Insights(x.withS2, input).liquidity;
      assert.ok(!('missing' in lq));
      const total = lq.buckets.reduce((t, b) => t + b.cr, 0);
      assert.ok(Math.abs(total - (x.withS2.totalValueCr.kind === 'value' ? x.withS2.totalValueCr.v : 0)) < 1e-6, `${total}`);
      assert.ok(lq.reconcile);
      for (const l of lq.reconcile!.lines) assert.ok(Math.abs(l.sectionCr - l.mineCr) < 1e-6, l.label);
    });
    test('W-225 fix 2: the discussion points follow page 1\'s order for the findings both carry; the cost point is sized by its rupees a year above the ceiling', () => {
      const run = runStage3Insights(x.withS2, input);
      const p1 = runAllInsights(x.withS2).page1!;
      const rankOf = (ids: string[]): number | null => run.priorities.points.find((p) => ids.some((id) => (p.selected ?? []).includes(id) || p.findings.some((f) => f.id === id)))?.rank ?? null;
      const seq = [...p1.attention, ...p1.toConfirm].map((it) => rankOf([it.findingId, ...it.children])).filter((r): r is number => r !== null);
      assert.ok(seq.length >= 3, `${seq.length} page-1 items found among the points`);
      assert.deepEqual(seq, [...seq].sort((a, b) => a - b));
      const cost = run.priorities.points.find((p) => p.findings.some((f) => f.testId === 'CIO-H2C'))!;
      assert.equal(cost.size.measure, 'cost above the ceiling a year');
      assert.equal(cost.atStake.subjectCr, null);
      // family-a Rs 5.06 lakh a year above the ceiling, sweep-1 Rs 15.40 lakh (V-206 finding 3; CR-0036: each fund at the plan held, on the value with a ratio): never the whole book
      assert.ok(Math.abs(cost.size.cr! - (id === 'family-a' ? 0.0506 : 0.1540)) < 1e-4, `${cost.size.cr}`);
      assert.notEqual(cost.rank, 1);
    });
    test('methodology gaps equal the gaps the findings carry; discussion points carry no advice and nothing that is not a finding', () => {
      const run = runStage3Insights(x.withS2, input);
      const all = [...runAllInsights(x.withS2).results, ...runStage2Insights(x.withS2), ...run.results];
      const carried = carriedGaps(all, { liquidity: run.liquidity, lookThrough: run.lookThrough });
      const listed = listedGaps(run.methodology);
      assert.deepEqual([...listed.keys()].sort(), [...carried.keys()].sort());
      for (const [k, s] of carried) assert.deepEqual([...listed.get(k)!].sort(), [...s].sort(), k);
      for (const r of run.methodology.readings) assert.ok(KNOWN_READINGS.has(r.code), `${r.code} is listed as a reading`);
      // W-225 fix 4: every data-limited point has its gap entry (sweep-1: the CIO-D5 items)
      for (const p of run.priorities.points.filter((x) => x.tier === 'to-confirm')) {
        assert.ok(p.findings.some((f) => run.methodology.gaps.some((g) => g.tests.includes(f.testId))), `${p.subject.key} has a gap`);
      }
      if (id === 'sweep-1') assert.ok(run.methodology.gaps.some((g) => g.code === 'data-limited' && g.tests.includes('CIO-D5' as never)), 'the CIO-D5 items are gaps');
      assert.equal(ADVICE_WORDS.test(JSON.stringify(run.priorities)), false);
      const ids = new Set(all.flatMap((r) => (r.kind === 'fired' ? r.findings.map((f) => f.id) : [])));
      for (const p of run.priorities.points) for (const f of p.findings) assert.ok(ids.has(f.id), f.id);
      const tiers = run.priorities.points.map((p) => p.tier);
      assert.deepEqual(tiers, [...tiers].sort((a, b) => (a === b ? 0 : a === 'confirmed' ? -1 : 1)), 'every confirmed point before every data-limited one');
    });
  });
}

test('the report (STAGE3_REPORT)', () => {
  const p = process.env.STAGE3_REPORT;
  if (p) writeFileSync(p, `${report.join('\n\n')}\n`, 'utf8');
  assert.equal(report.length, 2);
});
