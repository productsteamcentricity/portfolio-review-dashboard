// CR-0036 (item 6): a line is a laggard only when its return is behind its benchmark. The slide tests that lay out a full list
// of laggards beside a full list of contributors give the lowest lines of a hand-built book a benchmark ahead of them, the
// lowest furthest, so the five laggards are the lines the slide's budgets were measured on.
import { present } from '../../app/src/engine/value.ts';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

/** Per distributor: the lowest lines by market value x XIRR beyond the five contributors, five at most, each behind its
 *  benchmark. A line of `covered` has its figures from its transactions: it takes a place of the five by its own benchmark flows. */
export function withLaggards(holdings: Any[], covered: readonly string[] = []): Any[] {
  const groups = new Map<unknown, Any[]>();
  for (const h of holdings) groups.set(h.distributorId, [...(groups.get(h.distributorId) ?? []), h]);
  const gap = new Map<string, number>();
  for (const hs of groups.values()) {
    const ranked = hs.filter((h) => h.cmv.kind === 'value' && !covered.includes(h.id)).sort((a, b) => a.cmv.v * a.xirr.v - b.cmv.v * b.xirr.v);
    ranked.slice(0, Math.max(0, Math.min(5, hs.length - 5) - hs.filter((h) => covered.includes(h.id)).length)).forEach((h, i) => gap.set(h.id, 5 - i));
  }
  return holdings.map((h) => (gap.has(h.id) ? { ...h, bmXirr: present(h.xirr.v + gap.get(h.id)!, 'pct', { sources: [], method: 'test' }) } : h));
}
