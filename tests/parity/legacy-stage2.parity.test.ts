// covers: CR-0020 D257 CIO-D3 CIO-D6 CIO-F2 CIO-F3 CIO-G1 CIO-G3 CIO-H3 CIO-I2 CIO-X2 CIO-X4 insights stage 2 current page adapter
// W-208 round 5: the current page's stage-2 facts (app/src/insights/legacy-stage2-adapter.ts) against the new dashboard's,
// on the two parity books (family scope), headless: the current page run whole through tools/engine-host.js and its own UI
// script (tests/parity/both-live.ts), its stage-1 facts by feat/cio-live's adapter (a fixture pinned by content, W-217),
// the new dashboard's by its store. Each stage-2 test's result (kind, reason, and per finding its severity, materiality,
// evidence class, value, subjects by name and its figures, within the house float tolerance) is the same on both, except the differences listed in EXPECTED with their
// cause; the list is checked both ways (an expected difference that disappears fails too). Writes the comparison to the file
// named by LEGACY_STAGE2 when set.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { cioLiveAdapter, fixtureSha256, LEGACY_ADAPTER_SHA256, liveStage2 } from './legacy-stage2.ts';
import { stage2FactsOf, storeOf } from '../helpers/stage2-books.ts';
import { runAllInsights, runStage2Insights } from '../../app/src/insights/run-all.ts';
import { d6Rows } from '../../app/src/insights/tests/cio-d6.ts';
import { LEGACY_STAGE2_SOURCES } from '../../app/src/insights/legacy-stage2-adapter.ts';
import type { PortfolioFacts } from '../../app/src/insights/facts.ts';
import type { TestResult } from '../../app/src/insights/finding.ts';

/** Every difference between the two dashboards' stage-2 results, with its cause. W-217: the D6 difference of round 5 is gone
 * (feat/cio-live 6c20bd5e dates the fund returns at their table's date, as the new dashboard does). */
const F2_CAUSE = 'the current page does not carry the amount in default (debtAnalytics has no default figure: a missing value since W-217, never 0), so its quiet reason says the amount is not on file; the new dashboard, which has the figure, says no paper is in default. Everything else of the result is the same.';
const X4_CAUSE = 'the pinned copy of the current page\'s first adapter (feat/cio-live) finds a fund\'s benchmark in the former category table, which does not name the label "Index"; since CR-0036 both dashboards read the performance table\'s map (tests/parity/cio-pages.parity.test.ts compares the page as it is), so one more fund trails its benchmark and joins the lines named';
const EXPECTED: ReadonlyArray<{ book: string; test: string; cause: string }> = [
  { book: 'family-a', test: 'CIO-F2', cause: F2_CAUSE },
  { book: 'sweep-1', test: 'CIO-F2', cause: F2_CAUSE },
  { book: 'sweep-1', test: 'CIO-X4', cause: X4_CAUSE },
];

/** Equal within 1e-9 relative (plus 1e-12 absolute), the house tolerance for float noise (tests/helpers/formula-eval.ts
 * closeTo): a slab gain of 12,558,528 against 12,558,527.999999 is the same figure. */
export function sameFigures(a: unknown, b: unknown): boolean {
  if (typeof a === 'number' && typeof b === 'number') return a === b || Math.abs(a - b) <= 1e-9 * Math.max(Math.abs(a), Math.abs(b)) + 1e-12;
  if (Array.isArray(a) || Array.isArray(b)) return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => sameFigures(x, b[i]));
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    const ka = Object.keys(a).sort(), kb = Object.keys(b).sort();
    return ka.length === kb.length && ka.every((k, i) => k === kb[i] && sameFigures((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
  }
  return a === b;
}

type Norm = { t: string; k: string; why?: string; f?: Array<{ sev: string; mat: boolean; cls: string; cr: number; sub: string[]; fig: unknown }> };
function norm(f: PortfolioFacts, rs: readonly TestResult[]): Norm[] {
  const fn = new Map(f.funds.map((x) => [x.key, x.label]));
  const hn = new Map(f.holdings.map((x) => [x.id, x.name]));
  // W-217 (V-198 finding 6): the figures too, each holding id and fund key by its name (the two dashboards' ids differ)
  const named = (x: unknown): unknown => (typeof x === 'string' ? hn.get(x) ?? fn.get(x) ?? x : Array.isArray(x) ? x.map(named)
    : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, y]) => [k, named(y)])) : x);
  return rs.map((r) => ({
    t: r.testId, k: r.kind, ...('reason' in r ? { why: r.reason } : r.kind === 'not-evaluated' ? { why: JSON.stringify((r as unknown as { missing: unknown }).missing) } : {}),
    ...(r.kind === 'fired' ? { f: r.findings.map((x) => ({ sev: x.severity, mat: x.material, cls: x.evidenceClass, cr: Math.round(x.affectedValueCr * 1e4) / 1e4, sub: x.subjects.map((s) => fn.get(s) ?? hn.get(s) ?? s).sort(), fig: named(x.figures) })) } : {}),
  }));
}

const report: string[] = [];
describe('the current page\'s stage-2 facts give the new dashboard\'s stage-2 results', () => {
  test('the current page\'s stage-1 adapter is the pinned copy of feat/cio-live 6c20bd5e', () => {
    assert.equal(fixtureSha256(), LEGACY_ADAPTER_SHA256);
  });
  for (const id of ['family-a', 'sweep-1']) {
    test(`${id}: every stage-2 test the same, figures included, or a listed difference with its cause`, async () => {
      const { legacyFactsOf, sha } = await cioLiveAdapter();
      const live = await liveStage2(id, legacyFactsOf);
      const neu = stage2FactsOf(storeOf(id));
      const before = JSON.stringify(runAllInsights(live.facts));
      const a = norm(live.withS2, runStage2Insights(live.withS2));
      const b = norm(neu.withS2, runStage2Insights(neu.withS2));
      assert.equal(JSON.stringify(runAllInsights(live.facts)), before, 'stage 1 untouched');
      assert.deepEqual(a.map((x) => x.t), b.map((x) => x.t));
      const diffs: string[] = [];
      report.push(`# ${id} (family scope; current page's stage-1 adapter feat/cio-live ${sha})`);
      for (let i = 0; i < a.length; i++) {
        const same = sameFigures(a[i], b[i]);
        const x = JSON.stringify(a[i]), y = JSON.stringify(b[i]);
        report.push(same ? `${x === y ? 'SAME' : 'SAME within the float tolerance'} ${x}` : `DIFF ${a[i]!.t}\n  current page: ${x}\n  new:          ${y}`);
        if (!same) diffs.push(a[i]!.t);
      }
      assert.deepEqual(diffs, EXPECTED.filter((e) => e.book === id).map((e) => e.test), 'the differences are the listed ones');
      // the F2 difference is its reason only
      const fa = a.find((x) => x.t === 'CIO-F2')!, fb = b.find((x) => x.t === 'CIO-F2')!;
      assert.equal(fa.k, fb.k);
      if (fa.k === 'silent') assert.equal(fa.why!.replace('the amount in default is not on file', 'no paper is in default'), fb.why);
      // W-217 (fix 4): the risk records are read at the same date on both (the page's DATA_DATES.risk)
      const rl = live.withS2.stage2!.risk, rn = neu.withS2.stage2!.risk;
      assert.ok(rl.kind === 'value' && rn.kind === 'value');
      assert.equal(rl.v.asOf, rn.v.asOf);
      if (id === 'family-a') {
        assert.equal(rl.v.asOf, '2026-11-30', 'D3 reads the risk ratios of 30 Nov 2026 on both');
        // the figures check sees a changed figure (round 5's risk date of the current page), and tolerates float noise only
        // CR-0036: no finding fires on this book since the category averages are those of active funds, so the check is of one by hand
        const d3 = { t: 'CIO-D3', k: 'fired', f: [{ fig: { riskAsOf: '2026-11-30' } }] } as unknown as Norm;
        const moved = JSON.parse(JSON.stringify(d3)) as Norm; (moved.f![0]!.fig as Record<string, unknown>).riskAsOf = '2026-09-30';
        assert.equal(sameFigures(d3, moved), false);
        assert.equal(sameFigures({ slabGain: 12558528 }, { slabGain: 12558527.999999 }), true);
        assert.equal(sameFigures({ slabGain: 12558528 }, { slabGain: 12558527 }), false);
      }
      if (id === 'sweep-1') {
        // round 5's D6 difference is gone: the same funds, the same readings, at the same date
        const lr = d6Rows(live.withS2)!; const nr = d6Rows(neu.withS2)!;
        assert.ok(sameFigures(lr, nr));
        assert.ok(lr.some((r) => Object.values(r.td).some((t) => 'bp' in t)), 'a period is read');
      }
    });
  }
  test('the sources list names every fact', () => {
    assert.deepEqual(LEGACY_STAGE2_SOURCES.map((s) => s.fact), ['risk', 'debtQuality', 'duration', 'fundOfFunds', 'tax', 'PMS and AIF lines, purchase dates', 'indexReturns']);
    const p = process.env.LEGACY_STAGE2;
    if (p) writeFileSync(p, `${[...report, '', '# Expected differences', ...EXPECTED.map((e) => `${e.book} ${e.test}: ${e.cause}`)].join('\n')}\n`, 'utf8');
  });
});
