// CR-0047: the lines of the Review Snapshot (Proposed) slide: the portfolio now and after the adviser's plan, side by side, in the order of
// the Review Snapshot. Each figure is one a view-model of the review already has: the "now" of the current slides, the "after" of the
// proposed ones (views/rebalancing-after-screen.ts), the totals of the plan (engine/scenario.ts), where the value after the plan is the
// value now plus the new money, less what is kept as cash. A line whose figures are not known is left out, never a dash.

import { NOT_CLASSIFIED } from '../engine/scenario.ts';
import type { AssetAllocation, AssetBlock, DisplayUnit } from '../model/review.ts';
import type { ScenarioTotals } from '../model/scenario.ts';
import type { LookthroughSeries, ScopeLookthrough } from '../model/lookthrough.ts';
import type { Value } from '../model/value.ts';
import type { AmcVM, OverlapVM } from '../views/overlap-vm.ts';
import type { DebtVM, EquityVM, LtTable } from '../views/lookthrough-vm.ts';
import { highestPair } from '../views/insights.ts';
import { checked, companyName, joinList, Said } from './say.ts';
import type { SnapshotFact } from './snapshot.ts';

export type Side = {
  assets: AssetAllocation; equity: EquityVM | null; /** Every line of its equity tables, the ones a table adds up in its "Other" row too. */ whole: ScopeLookthrough['equity'] | null; debt: DebtVM | null; amc: AmcVM | null;
  /** The funds of the side's Overlap Matrix slide (C-17 c17Shown). */
  overlap: OverlapVM | null;
  /** The mutual funds held, each scheme once; null when not known. */
  funds: number | null;
};
export type ProposedSources = { unit: DisplayUnit; totals: ScenarioTotals; now: Side; after: Side; /** The title of the slide of this deck that shows the plan; null: none does. */ planSlide: string | null };

const num = (v: Value<number> | undefined): number | null => (v && v.kind === 'value' ? v.v : null);
const lower = (t: string): string => (/^[A-Z][a-z]+(?: [A-Z][a-z]+)*$/.test(t) ? t.toLowerCase() : t);
const upper = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);
const PAISE_IN_CRORE = 1e9;
/** A class or a size whose name is a plural. */
const MANY = (label: string): boolean => /(?:s|InvITs)$/.test(label);
type Move = { label: string; from: number; to: number };

/** The class as the slides of the plan name it (views/rebalancing-after.ts holdSheetVM): a holding without one, such as a PMS or an AIF bought
 * from the list, is "Not classified", never the engine's own word for it. */
const className = (b: AssetBlock): string => (b.asset === 'Unknown' ? NOT_CLASSIFIED : b.line.label);

/** "Equity goes from a% to b%, debt from c% to d% and gold stays at e%". A share that prints the same stays. */
function moves(s: Said, rows: readonly Move[], source: string, many: (label: string) => boolean = () => false): string {
  const moved = rows.filter((r) => r.from.toFixed(2) !== r.to.toFixed(2)), same = rows.filter((r) => !moved.includes(r));
  return joinList([
    ...moved.map((r, i) => `${s.name(r.label)} ${i === 0 ? (many(r.label) ? 'go ' : 'goes ') : ''}from ${s.pct(r.from, source)} to ${s.pct(r.to, source)}`),
    ...same.map((r, i) => `${s.name(r.label)} ${i === 0 ? (many(r.label) ? 'stay at' : 'stays at') : 'at'} ${s.pct(r.to, source)}`),
  ]);
}
/** The first rows of the table after the plan with their share now; one that is no line of the portfolio now had none. */
function pairUp(now: LookthroughSeries, after: LtTable, keep: (r: LtTable['rows'][number]) => boolean, most: number): Move[] | null {
  const out: Move[] = [];
  for (const r of after.rows.filter((x) => x.kind !== 'total' && x.kind !== 'folded' && keep(x)).slice(0, most)) {
    const to = num(r.pct.value), was = now.lines.find((x) => x.label === r.label), from = was ? num(was.pct) : 0;
    if (to === null || from === null) return null;
    out.push({ label: r.label, from, to });
  }
  return out.length > 0 ? out : null;
}

export function proposedFacts(src: ProposedSources): SnapshotFact[] {
  const { now, after, totals } = src;
  const out: SnapshotFact[] = [];
  const add = (id: string, label: string, write: (s: Said) => string | null): void => {
    const said = new Said(src.unit);
    const t = write(said);
    const ok = t === null ? null : checked(t, said);
    if (ok !== null) out.push({ id, label, text: ok, figures: said.facts.filter((f) => f.source !== 'name').map((f) => f.text) });
  };
  const cr = (paise: number): number => paise / PAISE_IN_CRORE;

  add('value', 'Value.', (s) => {
    const kept = totals.portfolio + totals.freshMoney - totals.portfolioAfter;
    const why = [
      totals.freshMoney > 0 ? `${s.money(cr(totals.freshMoney), 'new money')} of new money is added` : 'no new money is added',
      ...(kept > 0 ? [`${s.money(cr(kept), 'kept as cash')} is taken out and kept as cash`] : []),
    ];
    return `The portfolio is worth ${s.money(cr(totals.portfolio), 'cmv')} now and ${s.money(cr(totals.portfolioAfter), 'cmv after')} after the plan: ${joinList(why)}.`;
  });
  add('moved', 'Money moved.', (s) => (totals.released <= 0 ? null
    : `${s.money(cr(totals.released), 'released')}, ${s.pct((totals.released / totals.portfolio) * 100, 'released')} of the value now, comes out of holdings that are exited or reduced, and ${s.money(cr(totals.deployed), 'deployed')} goes into others.`));

  add('assets', 'Asset allocation.', (s) => {
    const rows = new Map<string, Move>();
    for (const [side, a] of [['from', now.assets], ['to', after.assets]] as const) for (const b of a.assets) {
      const v = num(b.line.pct);
      if (v === null) return null;
      const r = rows.get(b.line.key) ?? { label: className(b), from: 0, to: 0 };
      r[side] = v;
      rows.set(b.line.key, r);
    }
    return rows.size === 0 ? null : `${upper(moves(s, [...rows.values()].map((r) => ({ ...r, label: lower(r.label) })), 'allocation', MANY))} of the value.`;
  });

  const eq = after.equity;
  if (eq && now.whole && now.equity) {
    const cur = now.whole;
    const table = (id: string, label: string, rows: Move[] | null, own: (l: string) => string = (l) => l): void => add(id, label, (s) => (rows === null ? null : `${upper(moves(s, rows.map((r) => ({ ...r, label: own(r.label) })), id, id === 'caps' ? MANY : undefined))} of the equity.`));
    table('caps', 'Market caps.', pairUp(cur.marketCap, eq.marketCap, (r) => (num(r.pct.value) ?? 0) !== 0, 9), (l) => lower(l).replace(/^others$/i, () => 'other stocks'));
    table('sectors', 'Largest sectors after the plan.', pairUp(cur.sectors, eq.sectors, (r) => eq.topThreeLabel.includes(r.label), 3));
    table('stocks', 'Largest stocks after the plan.', pairUp(cur.companies, eq.companies, (r) => eq.companyMarketCap[r.key] !== undefined, 3), companyName);
  }

  if (after.amc && now.amc) {
    const [a, b] = [now.amc, after.amc];
    add('houses', 'Fund houses.', (s) => {
      const was = (key: string): number | null => { const r = a.rows.find((q) => q.key === key); return r ? num(r.pct.value) : 0; };
      const rows = b.rows.filter((r) => r.kind === 'house' && num(r.pct.value) !== null).slice(0, 3).map((r) => ({ label: r.name, from: was(r.key), to: num(r.pct.value)! }));
      if (rows.length === 0 || !rows.every((r): r is Move => r.from !== null)) return null;
      const above = (x: AmcVM): number => x.rows.filter((r) => r.kind === 'house' && r.capStatus === 'above').length;
      const cap = b.cap.tested && b.cap.pct !== null ? `; ${above(b) === 0 ? 'none is' : `${s.count(above(b), 'houses above the cap')} ${above(b) === 1 ? 'is' : 'are'}`} above the cap of ${s.limit(b.cap.pct, 'limit')} for one house after it, against ${above(a) === 0 ? 'none' : s.count(above(a), 'houses above the cap')} now` : '';
      return `${moves(s, rows, 'houses')} of the mutual fund book, the largest after the plan${cap}.`;
    });
  }
  add('funds', 'Number of funds.', (s) => (now.funds === null || after.funds === null ? null
    : now.funds === after.funds ? `The mutual funds stay at ${s.digits(now.funds, 'funds')}, each scheme counted once.`
      : `The mutual funds go from ${s.digits(now.funds, 'funds')} to ${s.digits(after.funds, 'funds')}, each scheme counted once.`));

  const [p, q] = [now.overlap && highestPair(now.overlap), after.overlap && highestPair(after.overlap)];
  if (p && q) add('overlap', 'Highest overlap.', (s) => {
    const shown = (x: { text: string }): string => s.printed(x.text.replace(/ \([ps]\)$/, () => ''), 'overlap');
    return new Set([p.a, p.b, q.a, q.b]).size === 2 ? `${s.fund(q.a)} and ${s.fund(q.b)} are the closest pair now${p.text === q.text ? `, with ${shown(p)} in common, and the plan does not change that` : ` and after the plan, with ${shown(p)} in common now and ${shown(q)} after it`}.`
      : `${s.fund(p.a)} and ${s.fund(p.b)} are the closest pair now, with ${shown(p)} in common; after the plan it is ${s.fund(q.a)} and ${s.fund(q.b)}, with ${shown(q)}.`;
  });

  const [d, e] = [now.debt, after.debt];
  if (d && e) add('debt', 'Debt funds.', (s) => {
    const change = (a: Value<number>, b: Value<number>, say: (v: number) => string): string | null => {
      const [x, y] = [num(a), num(b)];
      return x === null || y === null ? null : say(x) === say(y) ? `stays at ${say(y)}` : `goes from ${say(x)} to ${say(y)}`;
    };
    const ytm = change(d.ytm.figure.value, e.ytm.figure.value, (v) => s.pct(v, 'ytm')), dur = change(d.modifiedDuration.figure.value, e.modifiedDuration.figure.value, (v) => s.years(v, 'duration'));
    return ytm === null && dur === null ? null : `${joinList([...(ytm ? [`the yield to maturity ${ytm}`] : []), ...(dur ? [`the modified duration ${dur}`] : [])]).replace(/^./, (c) => c.toUpperCase())}.`;
  });
  // the slide that shows the plan stands further on in the deck
  const { planSlide } = src;
  if (planSlide !== null) add('plan', 'The plan', (s) => `is set out under ${s.name(planSlide)}.`);
  return out;
}
