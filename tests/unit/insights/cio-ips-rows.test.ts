// covers: CR-0027 CR-0020 CIO-E2 OD-13 U-17 D243.1
// CR-0027 round 3 (W-237): no CIO sentence contradicts an IPS allocation row of the same scope. The CIO pages (CR-0020) read
// the IPS table's own allocation rows (engine/ips.ts ipsActuals, through the adapter's ipsFrom), so when CR-0027 moves a row
// (market value with the hybrid sleeves, OD-13; an unsplit hybrid and a holding in no IPS class on no row, D268 and R2-2) the
// sentences move with it. On every scope (the family and each client) of the two parity books and the eight representative
// books, every sentence of pages 1 and 2 that quotes an allocation row (equity, debt, REITs and InvITs, commodities) is read
// back: its percentage is the row's actual as the page prints it (one decimal), and what it says of the band (above the top,
// below or short of the bottom, none allowed, inside, on an edge) is the row's own status. CIO-E2's figures are the rows, and
// on the family scope the rows are those the IPS table prints (views/ips-vm.ts ipsVMOf, the screen and C-12). Synthetic books.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { REP_CASES } from '../../fixtures/cio-representative-books.ts';
import { scopeRunsOf } from '../../parity/cio-before-after.ts';
import { cioRunOfState, createStore } from '../../../app/src/ui/store.ts';
import { nodeWiring } from '../../helpers/node-wiring.ts';
import { memoryPrefs } from '../../helpers/sample-review.ts';
import { refdataBlock } from '../../helpers/legacy-engine.ts';
import { bookById } from '../../parity/both-books.ts';
import { ipsVMOf } from '../../../app/src/views/ips-vm.ts';
import type { ErTable } from '../../../app/src/engine/cost.ts';
import type { InsightRun } from '../../../app/src/insights/index.ts';
import type { IpsRowFact, PortfolioFacts } from '../../../app/src/insights/facts.ts';
import type { E2Figures } from '../../../app/src/insights/tests/cio-e2.ts';

const KEY: Record<string, string> = { equity: 'effEq', debt: 'effDebt', commodities: 'commodity', 'reits and invits': 'reit' };
const ROW = '(Equity|Debt|Commodities|REITs and InvITs|equity|debt|commodities)';
type Quote = { key: string; pct: number | null; side: 'above' | 'below' | 'none' | 'inside' };
/** The allocation quotes of one sentence (null when it quotes no allocation row). */
function quoteOf(s: string): Quote | null {
  const side = (rest: string): Quote['side'] => (/above the top/.test(rest) ? 'above' : /below the bottom|short of the bottom/.test(rest) ? 'below'
    : /allows none/.test(rest) ? 'none' : 'inside');
  const k = (w: string): string => KEY[w.toLowerCase()]!;
  let m = s.match(new RegExp(`^${ROW} (?:is|are) (\\d+\\.\\d)%(.*)$`));
  if (m && /^[A-Z]/.test(m[1]!)) return { key: k(m[1]!), pct: Number(m[2]), side: side(m[3]!) };
  m = s.match(new RegExp(`^At (\\d+\\.\\d)% of the portfolio, ${ROW} (?:is|are) (.*)$`));
  if (m) return { key: k(m[2]!), pct: Number(m[1]), side: side(m[3]!) };
  m = s.match(new RegExp(`^The portfolio holds (\\d+\\.\\d)% in ${ROW}, (.*)$`));
  if (m) return { key: k(m[2]!), pct: Number(m[1]), side: side(m[3]!) };
  m = s.match(new RegExp(`; ${ROW}, at (\\d+\\.\\d)%, is on the (?:top|bottom) edge`));
  if (m) return { key: k(m[1]!), pct: Number(m[2]), side: 'inside' };
  m = s.match(new RegExp(`the nearest to an edge is ${ROW} at (\\d+\\.\\d)%`));
  if (m) return { key: k(m[1]!), pct: Number(m[2]), side: 'inside' };
  m = s.match(new RegExp(`, ${ROW} coming closest at (\\d+\\.\\d)%`));
  if (m) return { key: k(m[1]!), pct: Number(m[2]), side: 'inside' };
  m = s.match(new RegExp(`with no ${ROW} at all, the portfolio is .* short of the bottom of the`));
  if (m) return { key: k(m[1]!), pct: 0, side: 'below' };
  m = s.match(new RegExp(`^With no ${ROW} at all, the portfolio is .* short of the bottom of the`));
  if (m) return { key: k(m[1]!), pct: 0, side: 'below' };
  return null;
}
const sentencesOf = (run: InsightRun): string[] => [run.text.page1, run.text.page2].filter((t) => t != null)
  .flatMap((t) => t!.sections.flatMap((s) => s.items.map((i) => i.text))).flatMap((t) => t.split(/(?<=\.)\s+(?=[A-Z0-9])/));
const rowsOf = (facts: PortfolioFacts): IpsRowFact[] | null => {
  const ips = facts.detail?.ips;
  return ips && ips.kind === 'value' ? ips.v.rows : null;
};
const sideOf = (r: IpsRowFact): Quote['side'] => (!r.breach ? 'inside' : r.max === 0 ? 'none' : r.actual! > r.max ? 'above' : 'below');

type Scope = { book: string; scope: string; run: InsightRun; facts: PortfolioFacts; screen: Map<string, string> | null };
const scopes: Scope[] = [];
for (const mk of REP_CASES) { const c = mk(); for (const r of scopeRunsOf(c)) scopes.push({ book: c.id, scope: r.scope, run: r.run, facts: r.facts, screen: null }); }
const ER = refdataBlock('MF_ER_TABLE') as unknown as ErTable;
for (const id of ['family-a', 'sweep-1'] as const) {
  const b = bookById(id);
  const store = createStore({ wiring: nodeWiring(), prefs: memoryPrefs().prefs, logos: [] });
  store.dispatch({ type: 'file-picked', fileName: `${id}.xlsx`, bytes: b.base });
  store.dispatch({ type: 'accept' });
  store.dispatch({ type: 'as-on', day: b.asOn.day });
  if (b.irr) { store.dispatch({ type: 'irr-picked', fileName: `${id}-irr.xlsx`, bytes: b.irr }); store.dispatch({ type: 'irr-accept' }); }
  const s0 = store.get();
  const vm = ipsVMOf({ review: s0.review!, lookthrough: s0.lookthrough.result, choice: s0.cost, erTable: ER, profile: s0.ipsProfile });
  const screen = new Map(vm.rows.map((r) => [r.key, r.actual] as const));
  const keys = ['family', ...s0.lookthrough.result!.scopes.map((x) => x.basis.key).filter((k) => k.startsWith('client:'))];
  for (const k of keys) {
    if (k !== 'family') store.dispatch({ type: 'scope-picked', key: k });
    const r = cioRunOfState(store.get());
    if (r && 'run' in r) scopes.push({ book: id, scope: k, run: r.run, facts: r.facts, screen: k === 'family' ? screen : null });
  }
}

describe('CR-0027 round 3: no CIO sentence contradicts an IPS allocation row of the same scope', () => {
  test('the scopes were run: the eight representative books and the two parity books, family and clients', () => {
    assert.ok(new Set(scopes.map((x) => x.book)).size === 10, [...new Set(scopes.map((x) => x.book))].join(' '));
    assert.ok(scopes.length >= 25, `${scopes.length} scopes`);
    assert.ok(scopes.filter((x) => x.screen !== null).length === 2);
  });
  test('every quoted allocation row reads the row\'s actual, one decimal, and its status', () => {
    let quoted = 0;
    const off: string[] = [];
    for (const x of scopes) {
      const rows = rowsOf(x.facts);
      for (const s of sentencesOf(x.run)) {
        const q = quoteOf(s);
        if (!q) continue;
        quoted++;
        assert.ok(rows, `${x.book} ${x.scope}: a sentence quotes an IPS row, so the scope has IPS rows`);
        const r = rows!.find((y) => y.key === q.key)!;
        const pct = r.actual === null ? null : Number(r.actual.toFixed(1));
        if (q.pct !== pct) off.push(`${x.book} ${x.scope} ${q.key}: the page ${q.pct}%, the row ${pct}%: ${s}`);
        if (q.side !== sideOf(r)) off.push(`${x.book} ${x.scope} ${q.key}: the page says ${q.side}, the row is ${sideOf(r)} (${r.actual} in ${r.band}): ${s}`);
      }
    }
    assert.deepEqual(off, []);
    assert.ok(quoted >= 30, `${quoted} sentences quote an allocation row`);
  });
  test('CIO-E2\'s figures are the IPS rows of the scope; on the family scope, the rows the IPS table prints', () => {
    let n = 0;
    for (const x of scopes) {
      const rows = rowsOf(x.facts);
      const e2 = [...x.run.selection.ranked, ...x.run.selection.supporting, ...x.run.selection.toConfirm].flatMap((f) => [f, ...(f.children ?? [])]).find((f) => f.testId === 'CIO-E2');
      if (!e2 || !rows) continue;
      for (const r of (e2.figures as E2Figures).rows) {
        const row = rows.find((y) => y.key === r.key)!;
        assert.ok(Math.abs(r.pct - row.actual!) <= 1e-6, `${x.book} ${x.scope} ${r.key}: E2 ${r.pct}, row ${row.actual}`);
        assert.equal(r.side !== null, row.breach, `${x.book} ${x.scope} ${r.key}`);
        if (x.screen) assert.equal(x.screen.get(r.key), `${row.actual!.toFixed(2)}%`, `${x.book} ${r.key}: the IPS table prints the row E2 reads`);
        n++;
      }
    }
    assert.ok(n >= 80, `${n} rows compared`);
  });
  test('the reader of the quotes is honest: it reads each form the language bank gives', () => {
    assert.deepEqual(quoteOf('Debt is 22.0%, the same amount below the bottom of its band.'), { key: 'effDebt', pct: 22, side: 'below' });
    assert.deepEqual(quoteOf('At 27.9% of the portfolio, debt is Rs 4.23 Cr below the bottom of the Balanced profile\'s 40% to 60% band.'), { key: 'effDebt', pct: 27.9, side: 'below' });
    assert.deepEqual(quoteOf('The portfolio holds 32.0% in commodities, Rs 5.50 Cr above the top of the Balanced profile\'s 0% to 10% band.'), { key: 'commodity', pct: 32, side: 'above' });
    assert.deepEqual(quoteOf('Each asset class sits inside the Aggressive profile\'s bands; equity, at 100.0%, is on the top edge of its 80% to 100% band.'), { key: 'effEq', pct: 100, side: 'inside' });
    assert.deepEqual(quoteOf('REITs and InvITs are 3.0% of the portfolio, Rs 1.00 Cr, where the Conservative profile allows none.'), { key: 'reit', pct: 3, side: 'none' });
    assert.equal(quoteOf('The equity sleeves of two hybrid funds, Rs 1.00 Cr net of hedges, account for part of the equity above its band: as labelled, equity is 55.0%.'), null);
  });
});
