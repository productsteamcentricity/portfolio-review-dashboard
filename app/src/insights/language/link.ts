// The link pass of page 1 (W-201; W-200's shortfall 1): when two findings on the page share a subject, the later item says
// so once and reconciles them from their own figures. No new arithmetic: only figures the linked findings carry.
//   - a fund that trails its benchmark (D1) and reads Consistent outperformer among peers (D2): behind the index, ahead of
//     funds of its kind;
//   - a fund that trails its benchmark and reads Persistent underperformer: the shortfall shows against peers too;
//     W-223: "peers" and "category" only when the reading rests on a category rank (the analyst's pack); a reading made from
//     the benchmark returns says so and never mentions peers (and a Consistent outperformer so read is not linked);
//   - the fund at the centre of the overlap (A2's hub) that reads Persistent underperformer (D2) or is the largest fund so
//     read (X1), or that trails its benchmark (D1). W-223: only a group of three or more has a centre; of two funds that
//     overlap, either one is "one of the pair".

import type { InsightFinding } from '../finding.ts';
import type { D1Figures } from '../tests/cio-d1.ts';
import type { D2Figures } from '../tests/cio-d2.ts';
import type { A2Figures } from '../tests/cio-a2.ts';
import type { X1Figures } from '../tests/cio-x1.ts';
import { fundName } from './format.ts';
import { tenorsText } from './bank/views.ts';
import { renderSentence } from './template.ts';

type Lag = { key: string; name: string; bm: string; gap: number; tenors: string };
type Facts = { lags: Lag[]; earns: Set<string>; review: Set<string>; byRank: Set<string>; hubs: Set<string>; pairs: Set<string>; largestReview: Set<string>; names: Map<string, string> };

const all = (f: InsightFinding): InsightFinding[] => [f, ...(f.children ?? [])];

function factsOf(f: InsightFinding): Facts {
  const out: Facts = { lags: [], earns: new Set(), review: new Set(), byRank: new Set(), hubs: new Set(), pairs: new Set(), largestReview: new Set(), names: new Map() };
  for (const c of all(f)) {
    for (const r of c.rows.funds) out.names.set(r.key, fundName(r.label));
    if (c.testId === 'CIO-D1') {
      for (const l of (c.figures as D1Figures).laggards) {
        const gaps = Object.values(l.gapsBps).filter((g): g is number => typeof g === 'number');
        out.lags.push({ key: l.fund, name: '', bm: l.benchmark ?? 'its benchmark', gap: Math.max(...gaps), tenors: tenorsText(['1Y', '3Y', '5Y'].filter((t) => l.lagging.includes(t as never))) });
      }
    }
    if (c.testId === 'CIO-D2') for (const r of (c.figures as D2Figures).readings) { if (r.reading === 'earns-its-place') out.earns.add(r.fund); if (r.reading === 'review') out.review.add(r.fund); if (r.basis === 'rank') out.byRank.add(r.fund); }
    if (c.testId === 'CIO-A2') {
      const x = c.figures as A2Figures;
      if (x.funds > 2) out.hubs.add(x.hub);
      else for (const r of c.rows.funds) out.pairs.add(r.key);
    }
    if (c.testId === 'CIO-X1' && (c.figures as X1Figures).pattern === 'largest-is-review') out.largestReview.add((c.figures as X1Figures).largest);
  }
  for (const l of out.lags) l.name = out.names.get(l.key) ?? fundName(l.key);
  return out;
}

export type Link = { text: string; withFinding: string; names: string[]; /** Said instead when the host already prints a figure of `text`. */ alt?: string };

const TPL = {
  earns: '{name:name} trails {name:bm} by up to {bps:gap} over {text:tenors} yet reads Consistent outperformer among peers: the shortfall is against the index, not against funds of its kind.',
  review: '{name:name} also reads Persistent underperformer against its category, so the shortfall shows against peers as well as against {name:bm}.',
  reviewReturns: '{name:name} also reads Persistent underperformer, a reading made from the same returns against {name:bm}.',
  hubReview: '{name:name} is also the fund the others overlap most, read Persistent underperformer.',
  hubLag: '{name:name} is also the fund at the centre of the overlap, trailing {name:bm} on more than one period.',
  pairReview: '{name:name} is also one of the overlapping pair, read Persistent underperformer.',
  pairLag: '{name:name} is also one of the overlapping pair, trailing {name:bm} on more than one period.',
  pairBoth: 'Both funds of the overlapping pair, {name:name} and {name:name2}, trail their benchmarks on more than one period.',
} as const;

/** The link sentences of each page-1 item (by index), each voiced once, on the later of the two items. */
export function linkPass(items: readonly InsightFinding[]): Map<number, Link[]> {
  const fs = items.map(factsOf);
  const out = new Map<number, Link[]>();
  const said = new Set<string>();
  const add = (j: number, i: number, key: string, tpl: string, view: Record<string, unknown>): void => {
    const id = `${key}|${tpl}`;
    if (said.has(id)) return;
    const names = [String(view.name), String(view.bm ?? ''), String(view.name2 ?? '')].filter((x) => x !== '' && x !== 'undefined');
    const r = renderSentence(tpl, view, { items: {}, names });
    if (!r) return;
    said.add(id);
    out.set(j, [...(out.get(j) ?? []), { text: r.text, withFinding: items[i]!.id, names }]);
  };
  for (let j = 0; j < items.length; j++) {
    for (let i = 0; i < j; i++) {
      for (const [a, b] of [[fs[i]!, fs[j]!], [fs[j]!, fs[i]!]] as const) {
        for (const l of a.lags) {
          if (b.earns.has(l.key) && b.byRank.has(l.key)) add(j, i, l.key, TPL.earns, { ...l });
          if (b.review.has(l.key)) add(j, i, l.key, b.byRank.has(l.key) ? TPL.review : TPL.reviewReturns, { ...l });
          if (b.hubs.has(l.key)) add(j, i, l.key, TPL.hubLag, { ...l });
        }
        // W-223: of the pair, one laggard is "one of the overlapping pair"; both laggards are said once, together
        const pl = a.lags.filter((l) => !b.hubs.has(l.key) && b.pairs.has(l.key));
        if (pl.length === 1) add(j, i, pl[0]!.key, TPL.pairLag, { ...pl[0]! });
        if (pl.length >= 2) add(j, i, `${pl[0]!.key}+${pl[1]!.key}`, TPL.pairBoth, { name: pl[0]!.name, name2: pl[1]!.name, bm: '' });
        for (const h of a.hubs) if (b.review.has(h) || b.largestReview.has(h)) add(j, i, h, TPL.hubReview, { name: a.names.get(h) ?? b.names.get(h) ?? fundName(h) });
        for (const h of a.pairs) if (b.review.has(h) || b.largestReview.has(h)) add(j, i, h, TPL.pairReview, { name: a.names.get(h) ?? b.names.get(h) ?? fundName(h) });
      }
    }
  }
  return out;
}
