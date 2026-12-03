// The metric adapter (module M5b; docs/new-build/observation-rule-bank.md §2, "Paths are the contract between engine/
// and observations/"): one scope's engine results, copied into the metric paths the registered rules read. NOT wired:
// no screen calls it yet.
//
// What it does, and only that:
//   - COPIES figures: every number below is the engine's own Value, unrounded, with its provenance; nothing is summed,
//     divided, ranked or rounded here (a rule reads figures and never computes a new one; nor does its adapter);
//   - copies COVERAGE: a look-through figure carries the coverage of its sleeve (LookthroughCoverage.share), so the
//     framework's §4 item 2 gate and the rules' coverage clause see it;
//   - keeps a gap a gap: a figure the engine gives as missing stays missing with the engine's status and reason; a list
//     with one missing figure is missing as a whole (never a partial list read as whole); a figure NO engine produces is
//     a MissingValue NOT AVAILABLE naming the request to the engine's owner (ENGINE_REQUESTS), so the rule that needs it
//     is "not evaluated" with that reason, never silent and never fed a figure made here.
//
// Paths filled from the engines (model/lookthrough.ts ScopeLookthrough):
//   amc.rows                               AmcConcentration.houses (kind 'house') and .notGiven (kind 'not-given')
//   lookthrough.equity.positions.unique    EquityLookthrough.positions.unique, with the equity coverage
//   lookthrough.equity.companies           EquityLookthrough.companies.lines (full detail, not the folded `shown`)
//   lookthrough.equity.sectors             EquityLookthrough.sectors.lines
//   overlap.pairs                          OverlapResult.pairs (or OverlapResult.unavailable, as it is)
//   amc.top2Pct                            AmcConcentration.top2.pct (W-38: the two largest houses over the mutual-fund book)
//   lookthrough.equity.top10Pct            EquityLookthrough.top10.pct, with the equity coverage (W-38)
//   lookthrough.equity.sectorTop2Pct       EquityLookthrough.sectorTop2.pct, with the equity coverage (W-38)
//   lookthrough.equity.sectorTop3Pct       EquityLookthrough.sectorTop3.pct, with the equity coverage (W-38)
// A top share over fewer lines than its name (one house; fewer than 10 companies; two sectors) is the engine's figure over
// the lines there are (TopShare.n): the rules never print it as more (CON-02 needs a second house, CON-04 prints the top N
// from the company count, CON-06 names a third sector only when there is one).
// Path no engine produces (request below): overlap.funds (each fund's weight, `weightPct`: the rule bank's "fund weights"
// of DIV-03 name no base, so it is not built; an owner question of W-38).

import type { ObservationInput, ObservationMode } from '../model/observation.ts';
import type { LookthroughLine, ScopeLookthrough } from '../model/lookthrough.ts';
import { STATUS } from '../model/status.ts';
import type { MissingValue, PresentValue, Provenance, Unit, Value } from '../model/value.ts';

/** The figures the rules need that no engine produces yet: path -> the request to the engine's owner. */
export const ENGINE_REQUESTS: Readonly<Record<string, string>> = Object.freeze({
  'overlap.funds': 'the overlap engine (engine/overlap.ts) gives no fund weight (OverlapFund.weightPct): the rule bank\'s "fund weights" (DIV-03) name no base, an owner question',
});

const METHOD = 'observations adapter: copied from';

const requested = (path: string): MissingValue => ({
  kind: 'missing', status: STATUS.NOT_AVAILABLE,
  reason: `not produced by any engine yet: ${ENGINE_REQUESTS[path]} (requested of the engine's owner)`,
});

/** A whole list built of several engine Values: its sources are theirs, in first-seen order. */
function listProv(values: readonly Value<unknown>[], from: string): Provenance {
  const sources: string[] = [];
  for (const v of values) for (const s of v.prov?.sources ?? []) if (!sources.includes(s)) sources.push(s);
  return { sources, method: `${METHOD} ${from}` };
}

/** The first missing Value of a list, as the whole list's gap, naming what it is. */
function firstGap(values: readonly Value<unknown>[], what: string): MissingValue | null {
  const m = values.find((v): v is MissingValue => v.kind === 'missing');
  return m ? { kind: 'missing', status: m.status, reason: `${what}: ${m.reason}` } : null;
}

/** Carries the sleeve's coverage onto a figure; the lower one when the figure has its own. A sleeve whose coverage is
 * missing gives the figure as missing: a figure of unknown coverage is never read as whole. */
function withCoverage<T>(v: Value<T>, share: Value<number>): Value<T> {
  if (v.kind === 'missing') return v;
  if (share.kind === 'missing') return { kind: 'missing', status: share.status, reason: `the look-through coverage is not known: ${share.reason}` };
  const coverage = v.coverage === undefined ? share.v : Math.min(v.coverage, share.v);
  return { ...v, coverage };
}

function present<T>(v: T, unit: Unit, prov: Provenance): PresentValue<T> {
  return { kind: 'value', v, unit, prov };
}

/** A look-through series as the rules read it (rules/shared.ts SeriesLine), each pct the engine's. */
function seriesOf(lines: readonly LookthroughLine[], exposure: Value<number>, from: string): Value<unknown> {
  if (exposure.kind === 'missing') return { kind: 'missing', status: exposure.status, reason: `${from}: ${exposure.reason}` };
  const gap = firstGap(lines.map((l) => l.pct), `${from}, a line's share`);
  if (gap) return gap;
  const rows = lines.map((l) => ({ key: l.key, label: l.label, kind: l.kind, pct: (l.pct as PresentValue<number>).v }));
  return present(rows, 'pct', listProv(lines.map((l) => l.pct), from));
}

/** amc.rows: the houses, largest first as the engine orders them, then the holdings with no house given. */
function amcRows(s: ScopeLookthrough): Value<unknown> {
  const a = s.amc;
  if (a.book.kind === 'missing') return { kind: 'missing', status: a.book.status, reason: `AmcConcentration.book: ${a.book.reason}` };
  const pcts = [...a.houses.map((h) => h.pct), ...(a.notGiven ? [a.notGiven.pct] : [])];
  const gap = firstGap(pcts, 'AmcConcentration, a share');
  if (gap) return gap;
  const v = (x: Value<number>): number => (x as PresentValue<number>).v;
  const rows = [
    ...a.houses.map((h) => ({ key: h.key, name: h.name, pct: v(h.pct), kind: 'house' as const })),
    ...(a.notGiven ? [{ key: 'not-given', name: 'House not given', pct: v(a.notGiven.pct), kind: 'not-given' as const }] : []),
  ];
  return present(rows, 'pct', listProv(pcts, 'AmcConcentration.houses and .notGiven'));
}

function overlapPairs(s: ScopeLookthrough): Value<unknown> {
  const o = s.overlap;
  if (o.unavailable !== null) return o.unavailable;
  const gap = firstGap(o.pairs.map((p) => p.pct), 'OverlapResult.pairs, a pair\'s figure');
  if (gap) return gap;
  const rows = o.pairs.map((p) => ({ a: p.a, b: p.b, pct: (p.pct as PresentValue<number>).v, commonCompanies: p.commonCompanies }));
  return present(rows, 'pct', listProv(o.pairs.map((p) => p.pct), 'OverlapResult.pairs'));
}

/**
 * The ObservationInput of one scope. `asOf` is the review's as-on date as an ISO date (the caller's: the engine keeps it
 * as a DayNumber). Pure: the same scope gives the same input.
 */
export function observationInputOf(scope: ScopeLookthrough, mode: ObservationMode, asOf: string): ObservationInput {
  const eq = scope.equity;
  const share = eq.coverage.share;
  const metrics: Record<string, Value<unknown>> = {
    'amc.rows': amcRows(scope),
    'lookthrough.equity.positions.unique': withCoverage(eq.positions.unique, share),
    'lookthrough.equity.companies': withCoverage(seriesOf(eq.companies.lines, eq.exposure, 'EquityLookthrough.companies.lines'), share),
    'lookthrough.equity.sectors': withCoverage(seriesOf(eq.sectors.lines, eq.exposure, 'EquityLookthrough.sectors.lines'), share),
    'overlap.pairs': overlapPairs(scope),
    'amc.top2Pct': scope.amc.top2.pct,
    'lookthrough.equity.top10Pct': withCoverage(eq.top10.pct, share),
    'lookthrough.equity.sectorTop2Pct': withCoverage(eq.sectorTop2.pct, share),
    'lookthrough.equity.sectorTop3Pct': withCoverage(eq.sectorTop3.pct, share),
  };
  for (const path of Object.keys(ENGINE_REQUESTS)) metrics[path] = requested(path);
  return { scopeKey: scope.basis.key, mode, asOf, metrics };
}
