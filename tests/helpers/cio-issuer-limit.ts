// CR-0040 (KI-577): what every scope of a book says about the single-issuer limit, on both dashboards, beside the IPS row of the
// same scope. The current page is run whole (tests/parity/both-live.ts): its two CIO pages, on the family's model, each client's and
// each adviser's. The new dashboard's store: pages 1 and 2 and the eight further pages at every scope. Synthetic books only.

import { createStore } from '../../app/src/ui/store.ts';
import { printPage } from '../../app/src/insights/index.ts';
import { nodeWiring } from './node-wiring.ts';
import { memoryPrefs } from './sample-review.ts';
import { eightPagesOf } from './cio-ten-outputs.ts';
import { newRun, REFS } from '../parity/cio-both.ts';
import { bookById } from '../parity/both-books.ts';
import { runLive, type BookInput } from '../parity/both-live.ts';
import { deckDataInput } from '../fixtures/deck-data-book.ts';
import { secondInput } from '../fixtures/deck-data-book-2.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any -- the live page is untyped JavaScript
export const LIMIT_BOOKS = ['two-irr', 'two-base', 'two-partial', 'deck-data-irr', 'deck-data-base', 'deck-data-partial', 'family-a', 'family-b', 'sweep-1', 'sweep-7', 'sweep-12', 'real-names', 'folios-more'] as const;
export type LimitScope = { book: string; side: 'page' | 'new'; scope: string; actual: number | null; within: boolean; positive: string[]; above: string[]; facts: Any; texts: string[] };

const inputOf = (id: string): BookInput => (id.startsWith('two-') ? secondInput(id.slice(4) as never) : id.startsWith('deck-data-') ? deckDataInput(id.slice(10) as never) : bookById(id as never)) as BookInput;
const sentences = (t: string): string[] => t.split('\n').map((l) => l.replace(/^(- |\d+\. )/, '')).flatMap((l) => l.split(/(?<=\.)\s+(?=[A-Z0-9])/)).filter((s) => s !== '');
/** A sentence that says no issuer is above the limit. */
export const saysWithin = (s: string): boolean => /\bno issuer (?:passes|is above)\b|\bdebt is spread: the largest issuer\b/i.test(s);
/** A sentence that says an issuer is above the limit. */
export const saysAbove = (s: string): boolean => /\babove the [\d.]+% (?:the IPS table allows one issuer|(?:single-)?issuer limit|limit for one issuer)|\bpast the [\d.]+% single-issuer limit/i.test(s);

const scopeOf = (book: string, side: 'page' | 'new', scope: string, facts: Any, texts: string[]): LimitScope => {
  const ips = facts.detail.ips, row = ips.kind === 'value' ? ips.v.rows.find((r: Any) => r.key === 'snIssuer') : null;
  const all = [...new Set(texts.flatMap(sentences))];
  return { book, side, scope, actual: row?.actual ?? null, within: !!row && row.actual !== null && !row.breach, positive: all.filter(saysWithin), above: all.filter(saysAbove), facts, texts: all };
};
const strings = (x: unknown): string[] => (typeof x === 'string' ? [x] : x && typeof x === 'object' ? Object.values(x).flatMap(strings) : []);

async function pageScopes(id: string): Promise<LimitScope[]> {
  const b = inputOf(id), iso = (d: number): string => new Date(d * 86400000).toISOString().slice(0, 10);
  const live = await runLive({ ...b, plan: [] });
  const g = globalThis as Any, E = g.ENGINE, X = g.XLSX;
  const cost = g.__COST_DATA ? { ...g.__COST_DATA, fullWtdSum: g.__PORT_COST_FULL ?? null, overrides: { ...(g.COST_OVERRIDES ?? {}) } } : null;
  let ref = g.REFDATA;
  if (b.irr) { const iw = X.read(b.irr, { type: 'array', cellDates: true }); ref = { ...ref, IRR: E.parsers.parseIRR(iw.SheetNames, (n: string) => X.utils.sheet_to_json(iw.Sheets[n], { header: 1, raw: true })) }; }
  const wb = X.read(b.base, { type: 'array', cellDates: true });
  const rows = (): Any[] => E.parseBaseRows(X.utils.sheet_to_json(wb.Sheets['Base File'] || wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true }));
  const of = (h: Any, k: string): string => String(h[k] ?? '').trim();
  const at = (scope: string, m: Any): LimitScope => {
    const ips = g.getIPSData(m);
    const r = E.insights.run({ model: m, familyModel: scope === 'family' ? null : live.model, scopeKey: scope === 'family' ? scope : `client:${scope}`, asOf: iso(b.asOn.day), ref: g.REFDATA, stocks: REFS.stocks!, erTable: g.MF_ER_TABLE ?? null,
      ips: { profileIdx: 2, profs: ips.profs, rows: ips.rows, actuals: ips.actuals, schemeLine: ips.snSchemeOf ?? null }, cost });
    return scopeOf(id, 'page', scope, r.facts, [E.insights.pagesText(r)]);
  };
  const out = [at('family', live.model)];
  for (const k of ['client', 'distributor']) for (const v of new Set(rows().map((h) => of(h, k)))) {
    out.push(at(`${k === 'client' ? 'client' : 'adviser'} ${v}`, E.computeReview(rows().filter((h) => of(h, k) === v), ref, { familyName: v, asOnDate: b.asOn.text })));
  }
  return out;
}

function newScopes(id: string): LimitScope[] {
  const b = inputOf(id);
  const store = createStore({ wiring: nodeWiring(), prefs: memoryPrefs().prefs, logos: [] });
  store.dispatch({ type: 'file-picked', fileName: `${id}.xlsx`, bytes: b.base }); store.dispatch({ type: 'accept' });
  store.dispatch({ type: 'ips-profile', profile: 1 }); store.dispatch({ type: 'as-on', day: b.asOn.day });
  if (b.irr) { store.dispatch({ type: 'irr-picked', fileName: `${id}-irr.xlsx`, bytes: b.irr }); store.dispatch({ type: 'irr-accept' }); }
  return store.get().lookthrough.result!.scopes.map((sc) => {
    const n = newRun(store, sc.basis.key);
    if (store.get().scopeKey !== sc.basis.key) throw new Error(`${id}: scope ${sc.basis.key} not taken`);
    const e = eightPagesOf(store.get(), id, REFS);
    const kind = sc.basis.key.split(':')[0]!;
    return scopeOf(id, 'new', kind === 'family' ? kind : `${kind === 'client' ? 'client' : 'adviser'} ${sc.basis.label}`, n.facts, [...[n.run.text.page1, n.run.text.page2].map((p) => (p ? printPage(p) : '')), ...strings([e.s2, e.s3])]);
  });
}

export async function limitScopes(id: string): Promise<LimitScope[]> { return [...await pageScopes(id), ...newScopes(id)]; }
