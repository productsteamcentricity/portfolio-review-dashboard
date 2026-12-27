// CR-0041: the facts of the Review Snapshot slide, each one sentence of figures under a bold label, in the owner's order: value and
// gain, asset allocation, market caps, sectors, largest stocks, fund houses, the highest overlap, the return against the benchmark,
// the lines furthest behind their benchmarks, the debt. Every figure is the view-model's that the figure's own slide prints; a fact
// whose figure is not known is left out, never a dash. Nothing here computes a portfolio figure.

import { DECK_EMPTY } from '../exports/pptx/deck-format.ts';
import { plainFigure } from '../exports/pptx/deck-notes.ts';
import type { AmcVM, OverlapVM } from '../views/overlap-vm.ts';
import type { DebtVM, EquityVM } from '../views/lookthrough-vm.ts';
import type { HoldingsClientVM } from '../views/holdings.ts';
import type { Figure, OverviewVM } from '../views/overview-vm.ts';
import type { ReturnsScopeVM } from '../views/returns-vm.ts';
import type { AssetAllocation, DisplayUnit } from '../model/review.ts';
import type { Value } from '../model/value.ts';
import { highestPair } from '../views/insights.ts';
import { checked, companyName, joinList, Said } from './say.ts';

/** The footnote of a slide whose shares of the equity leave out the holdings nobody lists. */
export const PART_KNOWN = 'Shares of the equity are of the part whose holdings are known.';

export type SnapshotSources = {
  scope: 'family' | 'client' | 'advisor';
  unit: DisplayUnit;
  overview: Pick<OverviewVM, 'kpis'> & { allocation: { rows: ReadonlyArray<Pick<OverviewVM['allocation']['rows'][number], 'kind' | 'label'> & { pct: { value: Value<number> } }> } };
  /** The client's holdings sheet, in a deck of one client. */
  client: HoldingsClientVM | null;
  equity: EquityVM | null;
  debt: DebtVM | null;
  amc: AmcVM | null;
  /** The funds of the Overlap Matrix slide (C-17 c17Shown): its highest pair is the one named here (D306). */
  overlap: OverlapVM | null;
  /** The scope's returns: the headline and the laggards of the Contributors and Laggards slide. */
  returns: ReturnsScopeVM | null;
};
export type SnapshotFact = { id: string; label: string; text: string; figures: string[] };

const num = (v: Value<number> | undefined): number | null => (v && v.kind === 'value' ? v.v : null);
const known = (f: Figure): string | null => { const t = plainFigure(f); return t === DECK_EMPTY.unknown ? null : t; };
const lower = (t: string): string => (/^[A-Z][a-z]+(?: [A-Z][a-z]+)*$/.test(t) ? t.toLowerCase() : t);

export function snapshotFacts(src: SnapshotSources): SnapshotFact[] {
  const out: SnapshotFact[] = [];
  /** One fact; `write` gives null when a figure it needs is not known. */
  const add = (id: string, label: string, write: (s: Said) => string | null): void => {
    const said = new Said(src.unit);
    const t = write(said);
    const ok = t === null ? null : checked(t, said);
    if (ok !== null) out.push({ id, label, text: ok, figures: said.facts.filter((f) => f.source !== 'name').map((f) => f.text) });
  };
  /** A view-model figure as its slide prints it; the fact is dropped when it is not known. */
  const fig = (s: Said, f: Figure): string => s.printed(known(f) ?? DECK_EMPTY.unknown, f.key);

  add('value', 'Value and gain.', (s) => {
    const grand = src.client?.sheet.rows.find((r) => r.level === 'grand') ?? null;
    const kpi = (id: string): number | null => num(src.overview.kpis.find((k) => k.id === id)?.figure.value);
    const [cmv, invested, gain, abs] = src.scope === 'family' ? [kpi('cmv'), kpi('invested'), kpi('gain'), kpi('absReturn')]
      : grand ? [num(grand.cmv), num(grand.invested), num(grand.gain), num(grand.absReturnPct)] : [null, null, null, null];
    if (cmv === null) return null;
    const worth = `The portfolio is worth ${s.money(cmv, 'cmv')}`;
    if (invested === null || gain === null) return `${worth}.`;
    const change = gain < 0 ? 'a loss' : 'a gain';
    return `${worth}, ${change} of ${s.money(Math.abs(gain), 'gain')}${abs === null ? '' : ` (${s.pct(Math.abs(abs), 'absReturn')})`} on the ${s.money(invested, 'invested')} invested.`;
  });

  add('assets', 'Asset allocation.', (s) => {
    const rows = src.scope === 'family' ? src.overview.allocation.rows.filter((r) => r.kind === 'asset').map((r) => ({ label: r.label, v: num(r.pct.value) }))
      : (src.client?.sheet.rows ?? []).filter((r) => r.level === 'asset').map((r) => ({ label: r.label, v: num(r.allocationPct) }));
    if (rows.length === 0 || rows.some((r) => r.v === null)) return null;
    return `${joinList(rows.map((r, i) => `${s.name(i === 0 ? r.label : lower(r.label))} is ${s.pct(r.v!, 'allocation')}`))} of the value.`;
  });

  const eq = src.equity && (num(src.equity.exposure.value) ?? 0) > 0 ? src.equity : null;
  if (eq) {
    add('caps', 'Market caps.', (s) => {
      const rows = eq.marketCap.rows.filter((r) => (num(r.pct.value) ?? 0) !== 0);
      if (rows.length === 0 || rows.some((r) => known(r.pct) === null)) return null;
      const own = (l: string): string => lower(l).replace(/^others$/i, () => 'other stocks');
      return `${joinList(rows.map((r, i) => `${s.name(i === 0 ? own(r.label).replace(/^./, (c) => c.toUpperCase()) : own(r.label))} ${i === 0 ? 'is ' : ''}${fig(s, r.pct)}`))} of the equity.`;
    });
    const top = (rows: typeof eq.sectors.rows, ranked: ReadonlySet<string> | null): typeof eq.sectors.rows => rows.filter((r) => known(r.pct) !== null && (ranked === null || ranked.has(r.key))).slice(0, 3);
    add('sectors', 'Largest sectors.', (s) => {
      // the source's catch-all lines are never ranked (the engine's sectorTop3): the view-model names the ones it adds up
      const names = eq.sectors.rows.filter((r) => r.kind !== 'total' && eq.topThreeLabel.includes(r.label));
      const rows = top(names, null);
      return rows.length === 0 ? null : `${joinList(rows.map((r, i) => `${s.name(r.label)} ${i === 0 ? 'is ' : ''}${fig(s, r.pct)}`))} of the equity.`;
    });
    add('stocks', 'Largest stocks.', (s) => {
      const rows = top(eq.companies.rows.filter((r) => r.kind !== 'total' && eq.companyMarketCap[r.key] !== undefined), null);
      if (rows.length === 0) return null;
      const ten = eq.topTen.count >= 10 && known(eq.topTen.figure) !== null ? `; the ten largest together are ${fig(s, eq.topTen.figure)}` : '';
      return `${joinList(rows.map((r, i) => `${s.company(r.label)} ${i === 0 ? 'is ' : ''}${fig(s, r.pct)}`))} of the equity${ten}.`;
    });
  }

  if (src.amc) {
    const amc = src.amc;
    add('houses', 'Fund houses.', (s) => {
      const houses = amc.rows.filter((r) => r.kind === 'house' && known(r.pct) !== null);
      if (houses.length === 0) return null;
      const cap = amc.cap.tested && amc.cap.pct !== null ? s.limit(amc.cap.pct, 'the cap for one house') : null;
      const above = houses.filter((h) => h.capStatus === 'above');
      if (cap !== null && above.length > 0) {
        const list = above.slice(0, 3).map((h, i) => `${s.name(h.name)} ${i === 0 ? 'runs ' : ''}${fig(s, h.pct)}`);
        const more = above.length - list.length;
        return `${joinList(list)} of the mutual fund book, above the cap of ${cap} for one house${more > 0 ? `; ${s.count(more, 'houses above the cap')} more ${more === 1 ? 'is' : 'are'} above it` : ''}.`;
      }
      const h = houses[0]!;
      return `${s.name(h.name)} is the largest of ${s.count(houses.length, 'houses')}, with ${fig(s, h.pct)} of the mutual fund book${cap !== null && h.capStatus !== 'above' ? `, inside the cap of ${cap} for one house` : ''}.`;
    });
  }

  if (src.overlap) {
    const pair = highestPair(src.overlap);
    add('overlap', 'Highest overlap.', (s) => (pair ? `${s.fund(pair.a)} and ${s.fund(pair.b)} hold ${s.printed(pair.text.replace(/ \([ps]\)$/, () => ''), 'overlap')} in common, the most of the equity funds compared.` : null));
  }

  const r = src.returns;
  if (r) {
    const fund = num(r.headline.fund.value), bench = num(r.headline.bench.value);
    add('return', 'Return.', (s) => (fund === null ? null
      : `The portfolio has earned ${s.pct(fund, 'xirr')} a year (XIRR)${bench === null ? '' : `, against ${s.pct(bench, 'benchmark xirr')} a year had the same money gone into the benchmarks`}.`));
    add('laggards', 'Furthest behind their benchmarks.', (s) => {
      const rows = (r.lists.find((l) => l.id === 'laggards')?.rows ?? []).flatMap((x) => {
        const v = num(x.against?.value);
        const tenor = / \((1Y|3Y|5Y)\)$/.exec(x.against?.display.text ?? '')?.[1] ?? null;
        return v !== null && v < 0 ? [{ label: x.label, v, tenor }] : [];
      }).slice(0, 3);
      if (rows.length === 0) return null;
      const over = { '1Y': ' over one year', '3Y': ' a year over three years', '5Y': ' a year over five years' } as const;
      return `${joinList(rows.map((x) => `${s.name(companyName(s.fund(x.label)))} by ${s.gap(x.v, 'laggard')}${x.tenor ? over[x.tenor as keyof typeof over] : ' a year'}`))}.`;
    });
  }

  if (src.debt) {
    const d = src.debt;
    add('debt', 'Debt funds.', (s) => {
      const ytm = known(d.ytm.figure), dur = known(d.modifiedDuration.figure);
      if (ytm === null && dur === null) return null;
      return `The debt funds yield ${ytm === null ? '' : `${fig(s, d.ytm.figure)} to maturity`}${ytm !== null && dur !== null ? ', with ' : ''}${dur === null ? '' : `a modified duration of ${fig(s, d.modifiedDuration.figure)} years`}.`.replace('yield a modified', 'have a modified');
    });
  }
  return out;
}

/** CR-0043: the label over the facts of the portfolio after the plan. */
export const AFTER_PLAN = 'After the proposed changes.';
/** The facts the plan changes, each in the words of the fact it replaces: a fact whose text stays as it is, is not said again. */
export function afterFacts(now: readonly SnapshotFact[], src: Omit<SnapshotSources, 'scope' | 'overview' | 'client' | 'returns'> & { assets: AssetAllocation }): SnapshotFact[] {
  const { assets, ...rest } = src;
  const rows = assets.assets.map((b) => ({ kind: 'asset' as const, label: b.line.label, pct: { value: b.line.pct } }));
  const after = snapshotFacts({ ...rest, scope: 'family', overview: { kpis: [], allocation: { rows } }, client: null, returns: null });
  return after.filter((f) => !now.some((x) => x.id === f.id && x.text === f.text)).map((f) => ({ ...f, id: `${f.id}:post` }));
}
