// The parity books (family-a, sweep-1; synthetic) through the store with the stage-2 facts (W-208): shared by the stage-2
// book tests. A copy of the setup of tests/unit/insights/stage2-books.test.ts, which is left as it is.

import assert from 'node:assert/strict';
import { cioRunOfState, createStore, taxLotsOf, type Store } from '../../app/src/ui/store.ts';
import type { CioRefs, CioRun } from '../../app/src/views/cio-pages-vm.ts';
import { nodeWiring, FILE_BLOCK_TEXT } from './node-wiring.ts';
import { memoryPrefs } from './sample-review.ts';
import { refdataBlock } from './legacy-engine.ts';
import { buildStockIndex } from '../../app/src/engine/lookthrough/company.ts';
import { bookById } from '../parity/both-books.ts';
import type { ErTable } from '../../app/src/engine/cost.ts';
import { mfAnalysis } from '../../app/src/engine/mf-analysis.ts';
import { mfaSources } from '../../app/src/data/mfa-sources.ts';
import { mfaAsOn } from '../../app/src/views/mfa-vm.ts';
import { scopeHoldingsOf } from '../../app/src/views/observations-vm.ts';
import { withStage2, type PeerTables } from '../../app/src/insights/stage2-adapter.ts';
import { runAllInsights, runStage2Insights } from '../../app/src/insights/run-all.ts';
import type { PortfolioFacts } from '../../app/src/insights/facts.ts';
import type { TestResult } from '../../app/src/insights/finding.ts';
import type { ScopeLookthrough } from '../../app/src/model/lookthrough.ts';
import { performanceSourcesFrom } from '../../app/src/data/performance-sources.ts';
import { dayToIso } from '../../app/src/engine/dates.ts';

const meta = refdataBlock('FUND_MGR_META') as { asOf?: string } | null;
const REFS: CioRefs = {
  erTable: refdataBlock('MF_ER_TABLE') as unknown as ErTable, fundManagers: refdataBlock('FUND_MGR') as Record<string, unknown>,
  ...(meta?.asOf ? { fundManagersAsOf: meta.asOf } : {}), stocks: buildStockIndex(refdataBlock('STOCK_RET') as never),
};

/** The index returns table and its date, as the performance tables read them (data/performance-sources.ts); W-217: with the
 * fund returns tables (Regular and Direct, their dates) and the Expense Ratio table, for CIO-D6's peers. */
export function benchRetOf(): { block: Record<string, unknown>; asOf: string | null; peers: PeerTables } {
  const src = performanceSourcesFrom(undefined, FILE_BLOCK_TEXT);
  const iso = (d: (typeof src.asOn)['BENCH'] | undefined): string | null => (d && d.kind === 'value' ? dayToIso(d.v) : null);
  return { block: src.BENCH as unknown as Record<string, unknown>, asOf: iso(src.asOn.BENCH), peers: {
    regular: src.MF as unknown as Record<string, unknown>, regularAsOf: iso(src.asOn.MF), direct: src.MF_DIRECT as unknown as Record<string, unknown> | null, directAsOf: iso(src.asOn.MF_DIRECT),
    erTable: REFS.erTable as unknown as Record<string, unknown>,
  } };
}

export function storeOf(id: string): Store {
  const b = bookById(id as never);
  const store = createStore({ wiring: nodeWiring(), prefs: memoryPrefs().prefs, logos: [] });
  store.dispatch({ type: 'file-picked', fileName: `${id}.xlsx`, bytes: b.base });
  store.dispatch({ type: 'accept' }); store.dispatch({ type: 'ips-profile', profile: 1 }); /* Balanced, chosen (CR-0037: none is assumed) */
  store.dispatch({ type: 'as-on', day: b.asOn.day });
  if (b.irr) { store.dispatch({ type: 'irr-picked', fileName: `${id}-irr.xlsx`, bytes: b.irr }); store.dispatch({ type: 'irr-accept' }); }
  return store;
}

export function stage2FactsOf(store: Store): { facts: PortfolioFacts; withS2: PortfolioFacts; scopeKey: string; scope: ScopeLookthrough } {
  const s = store.get();
  const r = cioRunOfState(s, REFS) as CioRun;
  assert.ok(r && !('why' in r), 'the store runs the CIO engine');
  const facts = (r as Extract<CioRun, { facts: unknown }>).facts;
  const scope = s.lookthrough.result!.scopes.find((x) => x.basis.key === facts.scopeKey)!;
  const held = scopeHoldingsOf(scope, s.review!.holdings);
  const mfa = mfAnalysis({ holdings: held, ...mfaSources(mfaAsOn(s.review!), FILE_BLOCK_TEXT) });
  const lots = taxLotsOf(s);
  const withS2 = withStage2({ facts, holdings: s.review!.holdings, scope, mfa, ...(lots ? { taxLots: lots } : { noTaxWhy: 'no accepted IRR file: no tax lots' }), erTable: REFS.erTable, costChoice: s.cost, mfPerf: refdataBlock('MF_PERF'), benchRet: benchRetOf() });
  return { facts, withS2, scopeKey: facts.scopeKey, scope };
}

