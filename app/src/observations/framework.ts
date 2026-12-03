// The observation framework (module M5a; docs/new-build/observation-rule-bank.md §1, §4 items 1 to 3; contract I-34):
// the shape of a rule, the registry that holds the rules, and the runner that evaluates them over one ObservationInput.
// Pure: no store, no screen, no text. Composition, ranking and the D-029 lint come later and read the run.
//
// What the runner guarantees, rule by rule, in registry order (one RuleResult each, never a silent skip):
//   - a rule outside the run's mode is "out-of-mode";
//   - a core input that is absent, a MissingValue or of the wrong shape makes the rule "not-evaluated", naming each
//     missing input with its status; the rule is never called, so no figure is ever guessed;
//   - an optional input that is not there reaches the rule as undefined (an optional clause is dropped, §4 item 1);
//   - coverage of a gating input below coverage_silent makes the rule "silent" with PARTIAL COVERAGE, below
//     coverage_qualify the observation carries PARTIAL COVERAGE (§4 item 2); a stale input marks it STALE DATA (§4 item 3);
//   - a rule reads only the thresholds it declares; a rule that throws or returns a malformed finding is an "error".

import type { MissingStatus } from '../model/status.ts';
import { STATUS } from '../model/status.ts';
import type {
  Evidence, MetricPath, MissingInput, Observation, ObservationDataStatus, ObservationDriver, ObservationInput,
  ObservationMode, ObservationRun, ObservationSection, ObservationSeverity, RuleResult, SwotQuadrant,
} from '../model/observation.ts';
import type { PresentValue, Unit } from '../model/value.ts';
import { evidenceFingerprint } from './fingerprint.ts';
import { OBSERVATION_THRESHOLDS, THRESHOLD_KEYS } from './thresholds.ts';
import type { ThresholdKey, Thresholds, ThresholdTable } from './thresholds.ts';

/** How a rule reads one metric. `is` checks the value's shape; a value that fails it is not used. */
export type InputSpec<T> = {
  path: MetricPath;
  is: (v: unknown) => v is T;
  /** The rule runs without it and gets undefined. */
  optional?: true;
  /** The input's coverage gates the rule (§4 item 2). */
  coverageGate?: true;
};

export type InputSpecs = Readonly<Record<string, InputSpec<any>>>;

/** The values a rule receives: each core input present and of its shape, each optional input possibly undefined. */
export type InputValues<S extends InputSpecs> = {
  readonly [K in keyof S]: S[K] extends InputSpec<infer T> ? (S[K] extends { optional: true } ? T | undefined : T) : never;
};

/** One firing of a rule. A rule that can fire more than once names a distinct subject for each. */
export type Finding = {
  severity: ObservationSeverity;
  evidence: readonly Evidence[];
  /** Share (0 to 1) of the book concerned. */
  affectedShare: number;
  subject?: string;
  /** Overrides the rule's quadrants where §6.10 sets them by severity. */
  swot?: readonly SwotQuadrant[];
};

export type RuleContext<S extends InputSpecs, K extends ThresholdKey> = {
  values: InputValues<S>;
  t: Readonly<Pick<Thresholds, K>>;
  mode: ObservationMode;
  scopeKey: ObservationInput['scopeKey'];
  asOf: string;
  /** Evidence from an input, with its source, date and coverage; `pick` names a figure inside it (a pair of a list). */
  evidence: (key: keyof S & string, pick?: { metric?: MetricPath; value?: number | string; unit?: Unit }) => Evidence;
  /** Evidence the rule derived from its inputs (source 'engine', the review's date). */
  derived: (metric: MetricPath, value: number | string, unit: Unit) => Evidence;
};

/** A rule (rule bank §1). Text templates and pointers are added by the composition piece. */
export type RuleDefinition<S extends InputSpecs = InputSpecs, K extends ThresholdKey = ThresholdKey> = {
  id: string;
  version: number;
  family: string;
  modes: readonly ObservationMode[];
  section: ObservationSection;
  driver: ObservationDriver;
  /** Quadrants, primary first, at most two (§4 item 10); [] = not in the SWOT. */
  swot: readonly SwotQuadrant[];
  inputs: S;
  thresholds: readonly K[];
  legacy?: readonly string[];
  suppresses?: readonly string[];
  houseViews?: readonly string[];
  /** Returns the findings; [] when the trigger is not met. Called only with every core input present. */
  evaluate(ctx: RuleContext<S, K>): readonly Finding[];
};

export type AnyRule = RuleDefinition<any, any>;

/** Types a rule file's definition (identity at run time). */
export function defineRule<S extends InputSpecs, K extends ThresholdKey>(rule: RuleDefinition<S, K>): RuleDefinition<S, K> {
  return rule;
}

// Shape guards for InputSpec.is.
export const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
export const isString = (v: unknown): v is string => typeof v === 'string';
export const isArrayOf = <T>(g: (x: unknown) => x is T) => (v: unknown): v is readonly T[] => Array.isArray(v) && v.every(g);

const MODES: readonly ObservationMode[] = ['RO', 'RB'];
const SECTIONS: readonly ObservationSection[] = [
  'construction', 'allocation', 'concentration', 'debt', 'performance', 'timing', 'data-quality', 'working',
  'rebalancing', 'synthesis',
];
const SEVERITIES: readonly ObservationSeverity[] = ['positive', 'watch', 'attention', 'action'];
const DRIVERS: readonly ObservationDriver[] = ['risk', 'return', 'both', 'none'];
const QUADRANTS: readonly SwotQuadrant[] = ['S', 'W', 'O', 'T'];
const KEY_SET: ReadonlySet<string> = new Set(THRESHOLD_KEYS);
/** Rule ids of the rule bank: a family code and two digits, for example DIV-03. */
export const RULE_ID_RE = /^[A-Z]+-\d{2}$/;

const swotOk = (q: readonly SwotQuadrant[]): boolean => q.length <= 2 && new Set(q).size === q.length && q.every((x) => QUADRANTS.includes(x));

/** The problems of a rule's definition; [] when it may be registered. */
export function ruleProblems(rule: AnyRule): string[] {
  const p: string[] = [];
  if (!RULE_ID_RE.test(String(rule.id))) p.push(`id ${String(rule.id)} is not of the form ABC-01`);
  if (!Number.isInteger(rule.version) || rule.version < 1) p.push('version must be a positive integer');
  if (typeof rule.family !== 'string' || rule.family === '') p.push('family is missing');
  if (rule.modes.length === 0 || !rule.modes.every((m) => MODES.includes(m))) p.push('modes must be RO and/or RB');
  if (!SECTIONS.includes(rule.section)) p.push(`unknown section ${String(rule.section)}`);
  if (!DRIVERS.includes(rule.driver)) p.push(`unknown driver ${String(rule.driver)}`);
  if (!swotOk(rule.swot)) p.push('swot: at most two distinct quadrants of S, W, O, T');
  for (const k of rule.thresholds) if (!KEY_SET.has(k)) p.push(`unknown threshold ${String(k)}`);
  const specs = Object.entries(rule.inputs as InputSpecs);
  if (specs.length === 0) p.push('a rule reads at least one input');
  for (const [k, s] of specs) {
    if (typeof s.path !== 'string' || s.path === '') p.push(`input ${k}: path is missing`);
    if (typeof s.is !== 'function') p.push(`input ${k}: shape guard is missing`);
  }
  if (typeof rule.evaluate !== 'function') p.push('evaluate is missing');
  return p;
}

export type RuleRegistry = {
  /** Adds a rule; throws on a malformed definition or an id already registered. */
  register: (rule: AnyRule) => void;
  get: (id: string) => AnyRule | undefined;
  /** The rules in registration order. */
  list: () => readonly AnyRule[];
};

export function createRegistry(rules: readonly AnyRule[] = []): RuleRegistry {
  const byId = new Map<string, AnyRule>();
  const register = (rule: AnyRule): void => {
    const p = ruleProblems(rule);
    if (p.length > 0) throw new Error(`rule ${String(rule.id)}: ${p.join('; ')}`);
    if (byId.has(rule.id)) throw new Error(`rule ${rule.id} is already registered`);
    byId.set(rule.id, rule);
  };
  for (const r of rules) register(r);
  return { register, get: (id) => byId.get(id), list: () => [...byId.values()] };
}

type Read = { present: Map<string, PresentValue<unknown>>; missing: MissingInput[]; notes: string[] };

function readInputs(specs: InputSpecs, input: ObservationInput): Read {
  const out: Read = { present: new Map(), missing: [], notes: [] };
  for (const [key, spec] of Object.entries(specs)) {
    const m = Object.hasOwn(input.metrics, spec.path) ? input.metrics[spec.path] : undefined;
    let gap: { status: MissingStatus; reason: string } | null = null;
    if (m === undefined) gap = { status: STATUS.NOT_AVAILABLE, reason: `${spec.path} is not in the review` };
    else if (m.kind === 'missing') gap = { status: m.status, reason: m.reason };
    else if (!spec.is(m.v)) gap = { status: STATUS.INVALID_SOURCE, reason: `${spec.path} does not have the shape the rule reads` };
    else out.present.set(key, m);
    if (gap === null) continue;
    if (spec.optional) out.notes.push(`optional input ${key} not used: ${gap.reason} (${gap.status})`);
    else out.missing.push({ key, path: spec.path, ...gap });
  }
  return out;
}

function evaluateOne(rule: AnyRule, input: ObservationInput, table: ThresholdTable): RuleResult {
  const head = { ruleId: rule.id as string, ruleVersion: rule.version as number };
  if (!rule.modes.includes(input.mode)) {
    return { kind: 'out-of-mode', ...head, reason: `the rule runs in ${rule.modes.join(' and ')}, the run is ${input.mode}` };
  }
  const specs = rule.inputs as InputSpecs;
  const read = readInputs(specs, input);
  if (read.missing.length > 0) {
    return {
      kind: 'not-evaluated', ...head, missing: read.missing,
      reason: `not evaluated: missing input ${read.missing.map((x) => `${x.key} (${x.path}: ${x.status})`).join(', ')}`,
    };
  }
  const notes = [...read.notes];
  let status: ObservationDataStatus = 'OK';
  const gated = Object.entries(specs).filter(([k, s]) => s.coverageGate && read.present.has(k))
    .map(([k]) => ({ key: k, c: read.present.get(k)!.coverage ?? 1 }));
  if (gated.length > 0) {
    const low = gated.reduce((a, b) => (b.c < a.c ? b : a));
    if (low.c < table.values.coverage_silent) {
      return {
        kind: 'silent', ...head, status: 'PARTIAL COVERAGE',
        reason: `coverage of ${low.key} is ${low.c}, below coverage_silent ${table.values.coverage_silent}`,
      };
    }
    if (low.c < table.values.coverage_qualify) {
      status = 'PARTIAL COVERAGE';
      notes.push(`coverage of ${low.key} is ${low.c}, below coverage_qualify ${table.values.coverage_qualify}`);
    }
  }
  for (const [k, v] of read.present) {
    if (v.stale) {
      if (status === 'OK') status = 'STALE DATA';
      notes.push(`input ${k} is stale, as on ${v.stale.asOf}`);
    }
  }

  const t = Object.freeze(Object.fromEntries((rule.thresholds as readonly ThresholdKey[]).map((k) => [k, table.values[k]])));
  const values = Object.freeze(Object.fromEntries(Object.keys(specs).map((k) => [k, read.present.get(k)?.v])));
  const ctx: RuleContext<InputSpecs, ThresholdKey> = {
    values: values as InputValues<InputSpecs>,
    t: t as Thresholds,
    mode: input.mode,
    scopeKey: input.scopeKey,
    asOf: input.asOf,
    evidence: (key, pick) => {
      const p = read.present.get(key);
      if (!p) throw new Error(`evidence: input ${key} is not present`);
      const value = pick?.value ?? p.v;
      if (typeof value !== 'number' && typeof value !== 'string') throw new Error(`evidence: input ${key} is not a figure; pick one`);
      const e: Evidence = {
        metric: pick?.metric ?? specs[key]!.path, value, unit: pick?.unit ?? p.unit,
        source: p.prov.sources.length > 0 ? p.prov.sources.join(' ') : 'engine',
        asOf: p.stale?.asOf ?? p.prov.asOf ?? input.asOf,
      };
      if (p.coverage !== undefined) e.coverage = p.coverage;
      return e;
    },
    derived: (metric, value, unit) => ({ metric, value, unit, source: 'engine', asOf: input.asOf }),
  };

  let findings: readonly Finding[];
  try {
    findings = rule.evaluate(ctx);
  } catch (err) {
    return { kind: 'error', ...head, reason: `the rule failed: ${err instanceof Error ? err.message : String(err)}` };
  }
  if (!Array.isArray(findings)) return { kind: 'error', ...head, reason: 'the rule returned no list of findings' };
  if (findings.length === 0) return { kind: 'silent', ...head, status, reason: 'trigger not met' };

  const observations: Observation[] = [];
  const seen = new Set<string>();
  for (const [i, f] of findings.entries()) {
    const bad = (why: string): RuleResult => ({ kind: 'error', ...head, reason: `finding ${i + 1}: ${why}` });
    if (!SEVERITIES.includes(f.severity)) return bad(`unknown severity ${String(f.severity)}`);
    if (!(typeof f.affectedShare === 'number' && f.affectedShare >= 0 && f.affectedShare <= 1)) return bad('affectedShare must lie in 0 to 1');
    if (!Array.isArray(f.evidence) || f.evidence.length === 0) return bad('an observation needs evidence');
    if (f.swot !== undefined && !swotOk(f.swot)) return bad('swot: at most two distinct quadrants of S, W, O, T');
    const evidence: readonly Evidence[] = f.evidence;
    let fingerprint;
    try {
      fingerprint = evidenceFingerprint(evidence);
    } catch (err) {
      return bad(err instanceof Error ? err.message : String(err));
    }
    if (seen.has(fingerprint)) return bad('has the same evidence as an earlier finding, so the same id');
    seen.add(fingerprint);
    const o: Observation = {
      id: `${rule.id}@${rule.version}:${input.scopeKey}:${fingerprint}`,
      ruleId: rule.id, ruleVersion: rule.version, family: rule.family, mode: input.mode, section: rule.section,
      severity: f.severity, driver: rule.driver, swot: [...(f.swot ?? rule.swot)],
      affectedShare: f.affectedShare,
      evidence: evidence.map((e) => ({ ...e })),
      fingerprint,
      thresholds: { version: table.version, values: t },
      dataQuality: { status, notes: [...notes] },
    };
    if (f.subject !== undefined) o.subject = f.subject;
    observations.push(o);
  }
  return { kind: 'fired', ...head, observations };
}

/** Evaluates every rule over one input. One result per rule, in the order given. */
export function evaluateRules(
  rules: RuleRegistry | readonly AnyRule[],
  input: ObservationInput,
  table: ThresholdTable = OBSERVATION_THRESHOLDS,
): ObservationRun {
  const list = Array.isArray(rules) ? createRegistry(rules).list() : (rules as RuleRegistry).list();
  return {
    scopeKey: input.scopeKey, mode: input.mode, asOf: input.asOf, thresholdsVersion: table.version,
    results: list.map((r) => evaluateOne(r, input, table)),
  };
}
