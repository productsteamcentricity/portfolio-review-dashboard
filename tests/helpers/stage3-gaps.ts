// The gaps and reading notes the findings and the stage-3 pages carry, read independently of insights/stage3/methodology.ts
// and of its code lists (W-215; W-225, review V-206 item 7): EVERY code on a fired finding's guards or caveats with its
// subjects (gap or reading alike: the page must list each under one of the two), the input each data-limited finding's
// class names, every missing fact of a test not evaluated that is not NOT APPLICABLE to the scope, and, whatever their
// test's result, the caveats of page 12's placements and the lines page 3 does not look through.

import type { TestResult } from '../../app/src/insights/finding.ts';

/** The codes the reviewers have read as notes on how a figure was read (not a lacking input): the page may list these, and
 * only these, as readings rather than gaps. Written here, not imported, so the test does not lean on the page's own list. */
export const KNOWN_READINGS: ReadonlySet<string> = new Set([
  'alpha-is-approximate', 'alpha-not-category-relative', 'benchmark-choice', 'category-as-written', 'contribution-not-attribution', 'distributions-in-xirr',
  'etf-read-on-nav', 'exemption-not-applied', 'gold-bond-excluded', 'hedged-net', 'hybrid-equity-pair', 'hybrid-excluded', 'index-active-pair', 'index-inflates',
  'joint-holders', 'liquid-at-top', 'name-rule', 'not-diversified', 'own-layer-in-h2', 'parallel-shift', 'perpetual-no-maturity', 'plan-from-name',
  'rating-map-default', 'return-checked-by-d5', 'satellite-not-clutter', 'sector-label-match', 'smart-beta-own-index', 'sovereign-excluded', 'unrated-not-junk',
  'window-three-years', 'young-fund-masked',
  // W-229 (V-206 recheck at 2943c7f1, W6): CIO-D6's two readings against the other funds of the same index
  'peers-trail-alike', 'peers-beyond-one-period',
]);

type Pages = {
  liquidity?: { placements: ReadonlyArray<{ id: string; caveats: readonly string[] }> } | { missing: string[] };
  lookThrough?: { equity: { notLooked: ReadonlyArray<{ line: string }> } } | { missing: string[] };
};

export function carriedGaps(results: readonly TestResult[], pages: Pages = {}): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  const put = (k: string, subjects: readonly string[]): void => { const s = out.get(k) ?? new Set(); subjects.forEach((x) => s.add(x)); out.set(k, s); };
  for (const r of results) {
    if (r.kind === 'not-evaluated') for (const m of r.missing) if (m.status !== 'NOT APPLICABLE') put(`missing|${m.fact}|${m.reason}`, []);
    if (r.kind === 'fired') for (const f of r.findings) {
      const cav = Array.isArray((f.figures as { caveats?: unknown }).caveats) ? (f.figures as { caveats: Array<{ code: string; subjects: string[] }> }).caveats : [];
      for (const g of [...f.guards, ...cav]) put(g.code, g.subjects);
      if (f.evidenceClass === 'data-limited') for (const w of f.classWhy) put(`data-limited|${w}`, f.subjects);
    }
  }
  const lq = pages.liquidity;
  if (lq && 'placements' in lq) for (const p of lq.placements) for (const c of p.caveats) put(c, [p.id]);
  const lt = pages.lookThrough;
  if (lt && 'equity' in lt && lt.equity.notLooked.length > 0) put('not-looked-through', lt.equity.notLooked.map((n) => n.line));
  return out;
}

/** The page's gaps and readings under the keys carriedGaps uses. */
export function listedGaps(m: { gaps: ReadonlyArray<{ code: string; input: string; reason: string | null; subjects: readonly string[] }>; readings: ReadonlyArray<{ code: string; subjects: readonly string[] }> }): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  for (const g of m.gaps) out.set(g.code === 'missing' ? `missing|${g.input}|${g.reason}` : g.code === 'data-limited' ? `data-limited|${g.input}` : g.code, new Set(g.subjects));
  for (const r of m.readings) out.set(r.code, new Set(r.subjects));
  return out;
}
