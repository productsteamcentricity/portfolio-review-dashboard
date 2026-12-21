// The finding of a CIO test and the runner (W-198; FRAMEWORK sections a and b). Built on the observation framework's
// parts (observations/framework.ts, compose.ts, fingerprint.ts): the framework's Evidence lines with source, date and
// coverage, its fingerprint, its severity scale and materiality formula, its result kinds (fired, silent, not
// evaluated, error: one result per test, never a silent skip). A CIO test reads PortfolioFacts, not the flat metric
// paths, because its drill-down rows (funds, pairs, companies) do not fit an Evidence line; and CIO ids (CIO-A1) are
// kept off the observation registry so the shipped cards do not change.
//
// No text: a finding carries typed figures and evidence rows; the language layer (a later ticket) composes from them.

import type { Evidence, ObservationSeverity } from '../model/observation.ts';
import type { MissingStatus } from '../model/status.ts';
import { observationFingerprint } from '../observations/fingerprint.ts';
import { materialityOf } from '../observations/compose.ts';
import { daysBetween } from '../observations/framework.ts';
import type { PortfolioFacts } from './facts.ts';
import { INSIGHT_DEFAULTS } from './defaults.ts';

export type CioTestId =
  | 'CIO-A1' | 'CIO-A2' | 'CIO-A3' | 'CIO-A4' | 'CIO-A5' | 'CIO-A7' | 'CIO-D1' | 'CIO-D2' | 'CIO-H1' | 'CIO-H2' | 'CIO-X1' | Part2TestId | Stage2TestId;

/** FRAMEWORK b item 6: section order of the ranking tie-break. */
export type InsightSection = 'risk' | 'return' | 'cost' | 'construction' | 'data';
export const SECTION_ORDER: readonly InsightSection[] = ['risk', 'return', 'cost', 'construction', 'data'];

/** FRAMEWORK a, "Evidence class". */
export type EvidenceClass = 'high' | 'moderate' | 'data-limited';

/** A "could mislead" guard of the test table that applied to this finding, with what it changed. */
export type Guard = {
  code: 'index-active-pair' | 'hybrid-equity-pair' | 'index-inflates' | 'hybrid-excluded' | 'satellite-not-clutter'
    | 'unscored-not-weak' | 'category-as-written' | 'plan-from-name' | 'joint-holders' | 'benchmark-choice'
    | 'rank-date' | 'no-fee-on-file' | Part2GuardCode;
  /** The funds or holdings it concerns (keys or ids). */
  subjects: string[];
  effect: 'noted' | 'excluded' | 'downgraded';
};

/** Drill-down rows (FRAMEWORK c, the evidence a drill-down needs). Money in Crore, shares percent numbers of the book. */
export type FundRow = {
  key: string; label: string; valueCr: number; shareOfBookPct: number;
  category: string | null; fundHouse: string | null; passive: boolean | null; hybrid: boolean;
  /** W-201 (D237.6): the product, so a PMS or AIF is written as a strategy, never a fund. */
  product: string | null;
};
export type PairRow = {
  a: string; b: string; pct: number; commonCompanies: number; sameHouse: boolean;
  /** 'active' two active funds; 'index-active' an index fund with an active one (same market, not two active fees);
   * 'index-index'; 'hybrid-equity' a hybrid against an equity fund on whole-fund weights. */
  kind: 'active' | 'index-active' | 'index-index' | 'hybrid-equity' | 'unknown';
};
/** A company held through several funds: each fund's weight in it and the rupees that weight is of the fund's value. */
export type CompanyRow = {
  key: string; label: string;
  via: Array<{ fund: string; weightPct: number; valueCr: number }>;
  totalCr: number;
};
export type HoldingRow = {
  id: string; name: string; fundKey: string | null; valueCr: number; shareOfBookPct: number;
  plan: string | null; distributor: string | null; client: string | null;
};
export type EvidenceRows = { funds: FundRow[]; pairs: PairRow[]; companies: CompanyRow[]; holdings: HoldingRow[] };

/** A finding before selection. `figures` are the test's own typed numbers (insights/tests/*.ts), unrounded. */
export type InsightFinding<F = Record<string, unknown>> = {
  /** `${testId}@${version}:${scopeKey}:${fingerprint}`. */
  id: string;
  testId: CioTestId;
  version: number;
  section: InsightSection;
  /** The subject: the sorted fund keys (or holding ids, or 'book') the finding is about; the merge key. */
  subjectKey: string;
  subjects: string[];
  affectedValueCr: number;
  /** 0 to 1 of the book. */
  affectedShare: number;
  severity: ObservationSeverity;
  /** affectedShare x severity weight x 100 (the rule bank's formula, compose.ts materialityOf). */
  materiality: number;
  /** False: below the rupee and share floors, supporting information only (FRAMEWORK b item 3). */
  material: boolean;
  evidenceClass: EvidenceClass;
  /** Why the class is not high, one line each. */
  classWhy: string[];
  /** Share (0 to 1) of the affected value the core input covers. */
  coverage: number;
  figures: F;
  /** The printable figures as framework Evidence lines (metric, value, unit, source, as-on date, coverage). */
  evidence: Evidence[];
  rows: EvidenceRows;
  guards: Guard[];
  fingerprint: string;
  /** A merged finding (select.ts) keeps every child whole. */
  children?: InsightFinding[];
};

export type MissingFact = { fact: string; status: MissingStatus; reason: string };

export type TestResult =
  | { kind: 'fired'; testId: CioTestId; findings: InsightFinding[] }
  | { kind: 'silent'; testId: CioTestId; reason: string }
  | { kind: 'not-evaluated'; testId: CioTestId; missing: MissingFact[]; reason: string }
  | { kind: 'error'; testId: CioTestId; reason: string };

/** What a test's evaluate returns: findings (each without the parts the runner adds), silence, or what it lacked. */
export type TestOutcome =
  | { kind: 'findings'; findings: DraftFinding[] }
  | { kind: 'silent'; reason: string }
  | { kind: 'missing'; missing: MissingFact[] };

export type DraftFinding = Omit<InsightFinding, 'id' | 'testId' | 'version' | 'section' | 'materiality' | 'fingerprint' | 'subjectKey'>;

export type CioTest = {
  id: CioTestId;
  version: number;
  section: InsightSection;
  /** The family of FRAMEWORK b item 7 (no more than two from one family on page 1). */
  family: 'same-job' | 'cost' | 'performance' | 'quality' | Part2Family | Stage2Family;
  evaluate: (facts: PortfolioFacts) => TestOutcome;
};

const subjectKeyOf = (subjects: readonly string[]): string => [...subjects].sort().join('|') || 'book';

/** Runs every test over one PortfolioFacts, in the order given. Deterministic: no clock, no randomness. */
export function runTests(tests: readonly CioTest[], facts: PortfolioFacts): TestResult[] {
  return tests.map((t) => runOne(t, facts));
}

function runOne(t: CioTest, facts: PortfolioFacts): TestResult {
  let out: TestOutcome;
  try {
    out = t.evaluate(facts);
  } catch (err) {
    return { kind: 'error', testId: t.id, reason: `the test failed: ${err instanceof Error ? err.message : String(err)}` };
  }
  if (out.kind === 'silent') return { kind: 'silent', testId: t.id, reason: out.reason };
  if (out.kind === 'missing') {
    return {
      kind: 'not-evaluated', testId: t.id, missing: out.missing,
      reason: `not evaluated: ${out.missing.map((m) => `${m.fact} (${m.status}: ${m.reason})`).join('; ')}`,
    };
  }
  if (out.findings.length === 0) return { kind: 'silent', testId: t.id, reason: 'trigger not met' };
  const findings = out.findings.map((d) => {
    const subjectKey = subjectKeyOf(d.subjects);
    const fingerprint = observationFingerprint(d.evidence, subjectKey);
    const f: InsightFinding = {
      ...d, id: `${t.id}@${t.version}:${facts.scopeKey}:${fingerprint}`, testId: t.id, version: t.version, section: t.section,
      subjectKey, fingerprint, materiality: materialityOf({ affectedShare: d.affectedShare, severity: d.severity }),
    };
    return f;
  });
  return { kind: 'fired', testId: t.id, findings };
}

/**
 * FRAMEWORK a, "Evidence class": high when the core input covers at least 90% of the affected value, every input is of one
 * as-on month and none is a proxy or older than a quarter; moderate at 60% to 90%, one stale input or a proxy; data limited
 * under 60% or with a core input implausible.
 */
export function evidenceClassOf(p: { coverage: number; asOfs: readonly string[]; reviewAsOf: string; proxies?: readonly string[]; implausible?: readonly string[] }): { cls: EvidenceClass; why: string[] } {
  const d = INSIGHT_DEFAULTS;
  const why: string[] = [];
  if (p.implausible && p.implausible.length > 0) return { cls: 'data-limited', why: p.implausible.map((x) => `implausible: ${x}`) };
  if (p.coverage < d.classModerateCoverage) return { cls: 'data-limited', why: [`coverage ${round4(p.coverage)} is under ${d.classModerateCoverage}`] };
  if (p.coverage < d.classHighCoverage) why.push(`coverage ${round4(p.coverage)} is under ${d.classHighCoverage}`);
  const months = new Set(p.asOfs.map((x) => x.slice(0, 7)));
  if (months.size > 1) why.push(`inputs of ${months.size} as-on months: ${[...months].sort().join(', ')}`);
  for (const a of [...new Set(p.asOfs)].sort()) {
    const age = daysBetween(a, p.reviewAsOf);
    if (age !== null && age > d.staleDays) why.push(`an input as on ${a} is ${age} days before the review`);
  }
  for (const x of p.proxies ?? []) why.push(`proxy: ${x}`);
  return { cls: why.length === 0 ? 'high' : 'moderate', why };
}

const round4 = (x: number): number => Math.round(x * 1e4) / 1e4;

// ---------------------------------------------------------------------------------------------------------------------
// W-199 (part 2): the ids, families and guards of the part-2 tests. CIO-H2C is H2 read against the IPS profile's cost
// ceiling; CIO-D1P the performance family's "what is right" (laggards a small share of fund money).
export type Part2TestId =
  | 'CIO-B1' | 'CIO-B3' | 'CIO-B4' | 'CIO-B5' | 'CIO-C2' | 'CIO-C3' | 'CIO-D1P' | 'CIO-D4' | 'CIO-D5' | 'CIO-E1' | 'CIO-F1'
  | 'CIO-H2C' | 'CIO-X3'
  // W-205 (D243.3): the asset allocation against the profile's bands
  | 'CIO-E2';
export type Part2Family = 'concentration' | 'direct-equity' | 'allocation' | 'debt' | 'data';
export type Part2GuardCode =
  | 'not-looked-through' | 'liquid-at-top' | 'manager-not-lead' | 'sovereign-excluded' | 'sector-label-match'
  | 'return-data-to-confirm' | 'hybrid-no-split' | 'contribution-not-attribution' | 'name-rule'
  // W-201 (review item 7): company weights of a hedged fund counted net of the hedge
  | 'hedged-net';

// ---------------------------------------------------------------------------------------------------------------------
// W-208 (stage 2): the ids, families and guards of the stage-2 tests (insights/tests/stage2.ts). Registered so that the
// runner can run them (run-all.ts runStage2Insights); not selected for page 1 or page 2.
export type Stage2TestId = 'CIO-D3' | 'CIO-D6' | 'CIO-F2' | 'CIO-F3' | 'CIO-G1' | 'CIO-G3' | 'CIO-H3' | 'CIO-I2' | 'CIO-X2' | 'CIO-X4';
export type Stage2Family = 'alternates' | 'timing' | 'tax';
export type Stage2GuardCode =
  | 'index-not-read' | 'young-fund-masked' | 'window-three-years' | 'alpha-is-approximate'
  | 'not-diversified' | 'alpha-not-category-relative' | 'perpetual-no-maturity' | 'call-date-not-maturity' | 'duration-not-on-file'
  | 'unrated-not-junk' | 'return-checked-by-d5' | 'rating-map-default'
  | 'maturity-from-name' | 'name-ambiguous' | 'gold-bond-excluded'
  | 'commitment-not-drawn' | 'vintage-from-purchase' | 'distributions-in-xirr' | 'cat3-open-ended'
  | 'own-layer-in-h2' | 'underlying-fee-not-on-file'
  | 'direct-bonds-no-duration' | 'parallel-shift'
  | 'purchase-first-row' | 'top-ups-unseen'
  | 'exemption-not-applied' | 'slab-rate-not-on-file' | 'lots-not-split'
  // W-208 round 5: index tracking (CIO-D6)
  | 'etf-read-on-nav' | 'smart-beta-own-index' | 'index-not-identified' | 'index-return-not-on-file'
  // W-217 (D259): the funds of the same index
  | 'peers-too-few' | 'peers-trail-alike'
  // W-222 (V-201 finding A): beyond the funds of the same index on one period only
  | 'peers-beyond-one-period';
/** A stage-2 "could mislead" guard. Carried in the finding's figures (`caveats`), not in `guards`, until the language layer
 * has a clause for each code (its guard table covers exactly Guard['code']): a later piece moves them. */
export type Stage2Caveat = { code: Stage2GuardCode; subjects: string[]; effect: Guard['effect'] };
