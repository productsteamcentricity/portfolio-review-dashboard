// Observation evidence input and fingerprint (contract I-34; docs/new-build/observation-rule-bank.md §1, §2).
// Types only: the observation framework (app/src/observations/) evaluates rules over an ObservationInput and returns
// one RuleResult per rule. Composition into text, the D-029 lint and the analyst's edits extend these types later.
//
// The input is the review's metrics keyed by the rule bank's metric paths (§2), each a Value<unknown> (value.ts): a
// metric the engine could not give is a MissingValue with its status, never a guessed figure, and a rule that needs it
// is reported as not evaluated. Evidence values are unrounded; asOf dates are ISO strings, so no result depends on the
// time zone.

import type { MissingStatus } from './status.ts';
import type { ScopeKey } from './scope.ts';
import type { Unit, Value } from './value.ts';

/** Portfolio Review Only, or Portfolio Review with Rebalancing (the rule bank's modes). */
export type ObservationMode = 'RO' | 'RB';

/** The section a rule belongs to (rule bank §1), in section order. */
export type ObservationSection =
  | 'construction' | 'allocation' | 'concentration' | 'debt' | 'performance' | 'timing' | 'data-quality' | 'working'
  | 'rebalancing' | 'synthesis';

/** How strongly an observation speaks (rule bank §1, §4 item 4). */
export type ObservationSeverity = 'positive' | 'watch' | 'attention' | 'action';

/** Which root question a rule answers (rule bank §1.1). */
export type ObservationDriver = 'risk' | 'return' | 'both' | 'none';

/** SWOT quadrants (rule bank §4 item 10). */
export type SwotQuadrant = 'S' | 'W' | 'O' | 'T';

/** The data-quality status an observation carries (rule bank §1). */
export type ObservationDataStatus =
  | 'OK' | 'PARTIAL COVERAGE' | 'STALE DATA' | 'INSUFFICIENT EVIDENCE' | 'NOT AVAILABLE IN SUPPLIED DATA';

/** A metric path of the rule bank §2, for example 'overlap.pairs' or 'lookthrough.equity.positions.total'. */
export type MetricPath = string;

/** What the framework reads: one scope of one review, in one mode. */
export type ObservationInput = {
  scopeKey: ScopeKey;
  mode: ObservationMode;
  /** ISO date of the review's as-on date; an evidence line without a date of its own takes it. */
  asOf: string;
  /** The metrics by path. A path that is absent and a MissingValue both stop the rules that need it. */
  metrics: Readonly<Record<MetricPath, Value<unknown>>>;
};

/** One figure an observation rests on (rule bank §1 Evidence). */
export type Evidence = {
  metric: MetricPath;
  /** Unrounded number, or a label. A number is always finite. */
  value: number | string;
  unit: Unit;
  /** Source register id(s), space separated, or 'engine' for a figure the rule derived. */
  source: string;
  /** ISO date of the data used. */
  asOf: string;
  /** Share (0 to 1) of the relevant base the metric covers; absent means complete. */
  coverage?: number;
};

/**
 * 'fp1_' and 16 lower-case hex digits: FNV-1a 64-bit of the canonical evidence list (observations/fingerprint.ts). When
 * the observation names a subject, the subject is hashed with the evidence, so two findings of one rule on the same
 * figures about different subjects keep distinct ids; without a subject the fingerprint is the evidence's alone.
 */
export type EvidenceFingerprint = `fp1_${string}`;

/** One fired observation, before composition. */
export type Observation = {
  /** `${ruleId}@${ruleVersion}:${scopeKey}:${fingerprint}` (rule bank §1). */
  id: string;
  ruleId: string;
  ruleVersion: number;
  family: string;
  mode: ObservationMode;
  section: ObservationSection;
  severity: ObservationSeverity;
  driver: ObservationDriver;
  /** Quadrants it feeds, primary first; [] = not in the SWOT. */
  swot: readonly SwotQuadrant[];
  /** What the observation is about when a rule can fire more than once (a fund pair, a house); absent otherwise. */
  subject?: string;
  /** Share (0 to 1) of the book the observation concerns (rule bank §4 item 4). */
  affectedShare: number;
  evidence: readonly Evidence[];
  fingerprint: EvidenceFingerprint;
  /** The rule's formatted figures by placeholder name, for its text templates (rule bank §4 item 1); '' drops a clause. */
  fills?: Readonly<Record<string, string>>;
  /** The thresholds the rule read, by key, with the version of the table they came from. */
  thresholds: { version: number; values: Readonly<Record<string, number>> };
  dataQuality: { status: ObservationDataStatus; notes: readonly string[] };
};

/** An input a rule needs and did not get. */
export type MissingInput = {
  /** The rule's own name for the input. */
  key: string;
  path: MetricPath;
  status: MissingStatus;
  reason: string;
};

/** The outcome of one rule over one input. Every rule gives exactly one; none is skipped in silence. */
export type RuleResult =
  | {
    kind: 'fired'; ruleId: string; ruleVersion: number; observations: readonly Observation[];
    /** Findings refused as malformed or repeated, each named; the rule's valid findings above still stand. */
    problems?: readonly string[];
  }
  | { kind: 'silent'; ruleId: string; ruleVersion: number; status: ObservationDataStatus; reason: string }
  | { kind: 'not-evaluated'; ruleId: string; ruleVersion: number; missing: readonly MissingInput[]; reason: string }
  | { kind: 'out-of-mode'; ruleId: string; ruleVersion: number; reason: string }
  | { kind: 'error'; ruleId: string; ruleVersion: number; reason: string };

/** One run of the rules over one input, results in registry order. */
export type ObservationRun = {
  scopeKey: ScopeKey;
  mode: ObservationMode;
  asOf: string;
  thresholdsVersion: number;
  results: readonly RuleResult[];
};
