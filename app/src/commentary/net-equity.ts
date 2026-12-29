// CR-0058 (D425): the equity of a portfolio as its value moves with the equity market: the shares inside hybrid funds counted, less the
// part the funds hedge. It is the engine's own figure (insights/tests/cio-e1.ts, which "More equity than it seems" prints), and nothing
// here works it out again. The profile's equity row (engine/ips.ts) counts the same shares before hedges, so the two may differ.

import type { PortfolioFacts } from '../insights/facts.ts';
import type { InsightFinding } from '../insights/finding.ts';
import { detailOf, expLines, exposureOf } from '../insights/exposure.ts';
import { CIO_E1, type E1Figures } from '../insights/tests/cio-e1.ts';

/** `pct` of the value and `cr`, Crore; `hedged`: a fund held hedges a part of its shares. */
export type NetEquity = { pct: number; cr: number; hedged: boolean };
export type EquityNet = { now: NetEquity; then: NetEquity };

/** What CIO-E1 says of a portfolio whose hybrid funds add little: it lists no finding, and states how far the figure is from the asset class. */
const LITTLE = /^effective equity is (-?[\d.]+(?:e-?\d+)?) points of the book above the labelled\b/, NONE = /^no hybrid line\b/;

/** Null where the test cannot read the portfolio, or where a hybrid fund has no split on file, so that the share is not known whole. */
export function netEquity(facts: PortfolioFacts): NetEquity | null {
  const det = detailOf(facts), book = facts.totalValueCr.kind === 'value' ? facts.totalValueCr.v : 0;
  if ('missing' in det || !(book > 0)) return null;
  const lines = expLines(facts).filter((l) => l.valueCr > 0), sleeves = lines.map((l) => exposureOf(det.d, l)?.sleeves);
  if (lines.some((l, i) => (l.assetClass === 'Hybrid' || l.fund?.hybrid === true) && sleeves[i]?.kind !== 'value')) return null;
  const hedged = sleeves.some((s) => s?.kind === 'value' && s.v.equityPct > 0 && s.v.hedgedPct > 0);
  const r = CIO_E1.evaluate(facts), of = (pct: number): NetEquity => ({ pct, cr: (pct / 100) * book, hedged });
  if (r.kind === 'findings') { const x = r.findings[0]!.figures as unknown as E1Figures; return x.noSplitCr > 0 ? null : of(x.effectivePct); }
  if (r.kind !== 'silent') return null;
  const labelled = (lines.reduce((t, l) => t + (l.assetClass === 'Equity' ? l.valueCr : 0), 0) / book) * 100, above = LITTLE.exec(r.reason);
  return NONE.test(r.reason) ? of(labelled) : above ? of(labelled + Number(above[1])) : null;
}
/** The two shares CIO-E1's own finding holds, before and after hedges; null where the run has no such finding. One that states no share
 * before hedges has nothing to tell apart, and no label. */
export type HedgePair = Pick<E1Figures, 'effectivePct'> & Partial<Pick<E1Figures, 'effectiveGrossPct'>>;
export function hedgePairOf(findings: Iterable<InsightFinding>): HedgePair | null {
  const f = [...findings].flatMap((x) => [x, ...(x.children ?? [])]).find((x) => x.testId === 'CIO-E1');
  return f ? (f.figures as unknown as E1Figures) : null;
}
/** Whether the finding's two shares differ as printed: the one printed is then "net of hedges". */
export const hedges = (p: HedgePair | null | undefined): boolean => !!p && p.effectiveGrossPct !== undefined && p.effectiveGrossPct.toFixed(2) !== p.effectivePct.toFixed(2);
/** Whether `pct`, a share of equity that counts the hybrid funds, is one before hedges, beside the finding's own net one. */
export const beforeHedges = (p: HedgePair | null | undefined, pct: number): boolean => hedges(p) && p!.effectivePct.toFixed(2) !== pct.toFixed(2);
