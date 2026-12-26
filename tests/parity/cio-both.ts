// W-206 (CR-0020 part B): the two CIO pages of both dashboards on one parity book, headless. The current page is run whole
// (tests/parity/both-live.ts: its engine through tools/engine-host.js and its own UI script, so the IPS table and the cost
// section are the page's), and its facts are made by the legacy adapter; the new dashboard's run is its store's
// (cioRunOfState). Test code only: synthetic books.

import { createStore, cioRunOfState, type Store } from '../../app/src/ui/store.ts';
import type { CioRefs } from '../../app/src/views/cio-pages-vm.ts';
import { nodeWiring } from '../helpers/node-wiring.ts';
import { memoryPrefs } from '../helpers/sample-review.ts';
import { refdataBlock } from '../helpers/legacy-engine.ts';
import { buildStockIndex } from '../../app/src/engine/lookthrough/company.ts';
import type { ErTable } from '../../app/src/engine/cost.ts';
import { bookById } from './both-books.ts';
import { runLive, type BookInput } from './both-live.ts';
import { legacyFactsOf, type LegacyFactsInput } from '../../app/src/insights/legacy-adapter.ts';
import { runInsights, type InsightRun } from '../../app/src/insights/index.ts';
import type { PortfolioFacts } from '../../app/src/insights/facts.ts';

const meta = refdataBlock('FUND_MGR_META') as { asOf?: string } | null;
export const ER = refdataBlock('MF_ER_TABLE') as unknown as ErTable;
export const REFS: CioRefs = {
  erTable: ER, fundManagers: refdataBlock('FUND_MGR') as Record<string, unknown>,
  ...(meta?.asOf ? { fundManagersAsOf: meta.asOf } : {}), stocks: buildStockIndex(refdataBlock('STOCK_RET') as never),
};

/** The new dashboard's store on a book, as section 3 has it (Balanced profile, Regular plan, no pack). */
export function newStore(id: string): Store {
  const b = bookById(id as never);
  const store = createStore({ wiring: nodeWiring(), prefs: memoryPrefs().prefs, logos: [] });
  store.dispatch({ type: 'file-picked', fileName: `${id}.xlsx`, bytes: b.base });
  store.dispatch({ type: 'accept' }); store.dispatch({ type: 'ips-profile', profile: 1 }); /* Balanced, chosen (CR-0037: none is assumed) */
  store.dispatch({ type: 'as-on', day: b.asOn.day });
  if (b.irr) { store.dispatch({ type: 'irr-picked', fileName: `${id}-irr.xlsx`, bytes: b.irr }); store.dispatch({ type: 'irr-accept' }); }
  return store;
}
export function newRun(store: Store, scopeKey = 'family'): { run: InsightRun; facts: PortfolioFacts } {
  store.dispatch({ type: 'scope-picked', key: scopeKey });
  const r = cioRunOfState(store.get(), REFS);
  if (!r || 'why' in r) throw new Error(`no new-dashboard run: ${JSON.stringify(r)}`);
  return r;
}

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any -- the live page is untyped JavaScript
export type LiveSide = { model: Any; g: Any; input: (model: Any, scopeKey: string) => LegacyFactsInput };

/** The current page run on a book: its model, and the adapter's input for a scope (the family's model, or a client's model
 * computed on that client's rows as the page's look-through scope switch does). */
export async function liveSide(id: string): Promise<LiveSide> {
  const b = bookById(id as never) as BookInput;
  const live = await runLive({ ...b, plan: [] });
  const g = globalThis as Any;
  const iso = (d: number): string => new Date(d * 86400000).toISOString().slice(0, 10);
  // the page's state as this book left it, kept: a later book's run replaces the page's globals
  const cost = g.__COST_DATA ? { ...g.__COST_DATA, fullWtdSum: g.__PORT_COST_FULL ?? null, overrides: { ...(g.COST_OVERRIDES ?? {}) } } : null;
  const full = g.__PORT_COST_FULL, getIps = g.getIPSData, ref = g.REFDATA, er = g.MF_ER_TABLE ?? null;
  const input = (model: Any, scopeKey: string): LegacyFactsInput => {
    const keep = g.__PORT_COST_FULL;
    g.__PORT_COST_FULL = full;
    const ips = getIps(model);
    g.__PORT_COST_FULL = keep;
    // W-235: at a client scope the page hands the adapter the family's model too (its performance sheet, as the new dashboard)
    return { model, familyModel: scopeKey === 'family' ? null : live.model, scopeKey, asOf: iso(b.asOn.day), ref, stocks: REFS.stocks!, erTable: er, ips: { profileIdx: 2, profs: ips.profs, rows: ips.rows, actuals: ips.actuals, schemeLine: ips.snSchemeOf ?? null }, cost };
  };
  return { model: live.model, g, input };
}

/** The current page's own engine (ENGINE.insights of the patched index.html, loaded by tools/engine-host.js through
 * runLive) on a scope of a book: the family's model, or a client's model as the page's look-through scope switch makes
 * it (07_engine.js computeReview on that client's rows, 11_app_ui.js analyticsSrc). */
export function liveScopeModel(live: LiveSide, id: string, client: string | null): Any {
  if (client === null) return live.model;
  const g = live.g;
  const b = bookById(id as never) as BookInput;
  const XLSX = g.XLSX, E = g.ENGINE;
  const wb = XLSX.read(b.base, { type: 'array', cellDates: true });
  const rows = E.parseBaseRows(XLSX.utils.sheet_to_json(wb.Sheets['Base File'] || wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true }));
  let ref = g.REFDATA;
  if (b.irr) {
    const iw = XLSX.read(b.irr, { type: 'array', cellDates: true });
    ref = { ...ref, IRR: E.parsers.parseIRR(iw.SheetNames, (n: string) => XLSX.utils.sheet_to_json(iw.Sheets[n], { header: 1, raw: true })) };
  }
  return E.computeReview(rows.filter((h: Any) => String(h.client || '').trim() === client), ref, { familyName: client, asOnDate: b.asOn.text });
}

/** Both pages' text from the current page's ENGINE.insights on one scope. */
export function liveText(live: LiveSide, id: string, client: string | null): { text: string; run: Any } {
  const m = liveScopeModel(live, id, client);
  const inp = live.input(m, client === null ? 'family' : `client:${client}`);
  const ins = live.g.ENGINE.insights;
  const r = ins.run(inp);
  return { text: ins.pagesText(r), run: r };
}

/** The lines of two texts outside their longest common subsequence, in page order. A line both print at the same place is no
 * difference; W-221 (review V-203 item 7): a line both print in a different ORDER is a difference on both sides (`moved`
 * lists it), so the comparison sees the order of items as well as their text. */
export function lineDiff(a: string, b: string): { onlyLive: string[]; onlyNew: string[]; moved: string[] } {
  const A = a.split('\n'), B = b.split('\n');
  const n = A.length, m = B.length;
  const L: Uint16Array[] = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i]![j] = A[i] === B[j] ? L[i + 1]![j + 1]! + 1 : Math.max(L[i + 1]![j]!, L[i]![j + 1]!);
  const onlyLive: string[] = [], onlyNew: string[] = [];
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (A[i] === B[j]) { i++; j++; } else if (L[i + 1]![j]! >= L[i]![j + 1]!) onlyLive.push(A[i++]!); else onlyNew.push(B[j++]!);
  }
  while (i < n) onlyLive.push(A[i++]!);
  while (j < m) onlyNew.push(B[j++]!);
  const moved = onlyLive.filter((x) => onlyNew.includes(x));
  return { onlyLive, onlyNew, moved };
}
