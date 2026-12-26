// covers: CR-0020 D257 CIO-D3 CIO-F2 CIO-F3 CIO-G1 CIO-G3 CIO-H3 CIO-I2 CIO-X2 CIO-X4 insights stage 2 on the parity books
// The stage-2 tests through the new dashboard's adapter on the two parity books (family-a, sweep-1; synthetic), family scope
// and one client scope: the stage-1 facts from the store's own run (cioRunOfState), the stage-2 facts from the same review
// (the MF Analysis section's records, the scope's debt look-through, the tax lots of section 7). Proved here: adding the
// stage-2 facts changes nothing the pages read (runAllInsights gives the same output, byte for byte); every stage-2 test
// returns a result and none fails with an error; each finding's subjects are of its own scope; the run is deterministic.
// With STAGE2_REPORT set to a file path, what fires is written there, with figures, for a reader to check for sense.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { cioRunOfState, createStore, taxLotsOf, type Store } from '../../../app/src/ui/store.ts';
import type { CioRefs, CioRun } from '../../../app/src/views/cio-pages-vm.ts';
import { nodeWiring, FILE_BLOCK_TEXT } from '../../helpers/node-wiring.ts';
import { memoryPrefs } from '../../helpers/sample-review.ts';
import { refdataBlock } from '../../helpers/legacy-engine.ts';
import { buildStockIndex } from '../../../app/src/engine/lookthrough/company.ts';
import { bookById } from '../../parity/both-books.ts';
import type { ErTable } from '../../../app/src/engine/cost.ts';
import { mfAnalysis } from '../../../app/src/engine/mf-analysis.ts';
import { mfaSources } from '../../../app/src/data/mfa-sources.ts';
import { mfaAsOn } from '../../../app/src/views/mfa-vm.ts';
import { scopeHoldingsOf } from '../../../app/src/views/observations-vm.ts';
import { withStage2 } from '../../../app/src/insights/stage2-adapter.ts';
import { runAllInsights, runStage2Insights } from '../../../app/src/insights/run-all.ts';
import type { PortfolioFacts } from '../../../app/src/insights/facts.ts';
import type { TestResult } from '../../../app/src/insights/finding.ts';

const meta = refdataBlock('FUND_MGR_META') as { asOf?: string } | null;
const REFS: CioRefs = {
  erTable: refdataBlock('MF_ER_TABLE') as unknown as ErTable, fundManagers: refdataBlock('FUND_MGR') as Record<string, unknown>,
  ...(meta?.asOf ? { fundManagersAsOf: meta.asOf } : {}), stocks: buildStockIndex(refdataBlock('STOCK_RET') as never),
};

function storeOf(id: string): Store {
  const b = bookById(id as never);
  const store = createStore({ wiring: nodeWiring(), prefs: memoryPrefs().prefs, logos: [] });
  store.dispatch({ type: 'file-picked', fileName: `${id}.xlsx`, bytes: b.base });
  store.dispatch({ type: 'accept' }); store.dispatch({ type: 'ips-profile', profile: 1 }); /* Balanced, chosen (CR-0037: none is assumed) */
  store.dispatch({ type: 'as-on', day: b.asOn.day });
  if (b.irr) { store.dispatch({ type: 'irr-picked', fileName: `${id}-irr.xlsx`, bytes: b.irr }); store.dispatch({ type: 'irr-accept' }); }
  return store;
}

function stage2FactsOf(store: Store): { facts: PortfolioFacts; withS2: PortfolioFacts; scopeKey: string } {
  const s = store.get();
  const r = cioRunOfState(s, REFS) as CioRun;
  assert.ok(r && !('why' in r), 'the store runs the CIO engine');
  const facts = (r as Extract<CioRun, { facts: unknown }>).facts;
  const scope = s.lookthrough.result!.scopes.find((x) => x.basis.key === facts.scopeKey)!;
  const held = scopeHoldingsOf(scope, s.review!.holdings);
  const mfa = mfAnalysis({ holdings: held, ...mfaSources(mfaAsOn(s.review!), FILE_BLOCK_TEXT) });
  const lots = taxLotsOf(s);
  const withS2 = withStage2({ facts, holdings: s.review!.holdings, scope, mfa, ...(lots ? { taxLots: lots } : { noTaxWhy: 'no accepted IRR file: no tax lots' }) });
  return { facts, withS2, scopeKey: facts.scopeKey };
}

const fmt = (x: unknown): string => JSON.stringify(x, (_k, v) => (typeof v === 'number' ? Math.round(v * 1e4) / 1e4 : v));
function describeResults(label: string, rs: readonly TestResult[]): string {
  const out = [`== ${label}`];
  for (const r of rs) {
    if (r.kind === 'fired') {
      for (const f of r.findings) {
        const { caveats: _c, ...fig } = f.figures as Record<string, unknown>;
        out.push(`${r.testId} FIRED ${f.severity} class=${f.evidenceClass}${f.classWhy.length ? ` (${f.classWhy.join('; ')})` : ''} material=${f.material} value=${f.affectedValueCr.toFixed(4)} Cr share=${(f.affectedShare * 100).toFixed(2)}% subjects=${f.subjects.join(', ')}`);
        out.push(`    figures ${fmt(fig)}`);
      }
    } else out.push(`${r.testId} ${r.kind.toUpperCase()}: ${'reason' in r ? r.reason : ''}`);
  }
  return out.join('\n');
}

const report: string[] = [];
for (const id of ['family-a', 'sweep-1'] as const) {
  describe(`stage 2 on ${id}`, () => {
    const store = storeOf(id);
    const fam = stage2FactsOf(store);
    const client = store.get().lookthrough.result!.scopes.find((x) => x.basis.key.startsWith('client:'))!;
    store.dispatch({ type: 'scope-picked', key: client.basis.key });
    const cl = stage2FactsOf(store);
    for (const [scope, x] of [['family', fam], ['client', cl]] as const) {
      test(`${scope} scope: the pages' run is unchanged by the stage-2 facts; every stage-2 test returns, none errs`, () => {
        assert.equal(JSON.stringify(runAllInsights(x.withS2)), JSON.stringify(runAllInsights(x.facts)), 'runAllInsights is byte for byte the same');
        const rs = runStage2Insights(x.withS2);
        for (const r of rs) assert.notEqual(r.kind, 'error', `${r.testId}: ${'reason' in r ? r.reason : ''}`);
        assert.equal(JSON.stringify(runStage2Insights(x.withS2)), JSON.stringify(rs), 'deterministic');
        const ids = new Set(x.withS2.holdings.map((h) => h.id));
        const funds = new Set(x.withS2.funds.map((f) => f.key));
        for (const r of rs) if (r.kind === 'fired') for (const f of r.findings) for (const s of f.subjects) {
          assert.ok(ids.has(s) || funds.has(s) || s.startsWith('book') || ids.has(s.replace(/^holding:/, '')), `${r.testId} subject ${s} is of the scope`);
        }
        // D243.1: CIO-I2's duration is the figure the IPS "Interest Rate Risk" row prints for the scope
        const md = x.withS2.detail?.ips?.kind === 'value' ? x.withS2.detail.ips.v.rows.find((row) => row.key === 'modDur') : undefined;
        if (x.withS2.stage2!.duration.kind === 'value' && md && md.actual !== null) assert.ok(Math.abs(md.actual - x.withS2.stage2!.duration.v.years) < 1e-9, `I2 years ${x.withS2.stage2!.duration.v.years} against the IPS row ${md.actual}`);
        report.push(describeResults(`${id} ${scope} scope (${x.scopeKey})`, rs));
      });
    }
  });
}

test('the report (STAGE2_REPORT)', () => {
  const path = process.env.STAGE2_REPORT;
  if (path) writeFileSync(path, `${report.join('\n\n')}\n`, 'utf8');
  assert.equal(report.length, 4);
});
