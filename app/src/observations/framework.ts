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
//   - a core input stale beyond the limit its spec names (staleLimit, a days key) makes the rule "silent" with
//     STALE DATA (§4 item 3); a stale input without a declared limit only marks the observation STALE DATA;
//   - an input guard that throws makes that rule an "error" naming the input; the other rules still run;
//   - a rule reads only the thresholds it declares: reading another key throws inside the rule (an "error"), and a
//     declared key the table lacks is an "error" before the rule is called, never a comparison against undefined;
//   - a rule that throws is an "error"; a malformed or repeated finding is named in the result's problems and the
//     rule's valid findings stand (an "error" only when no finding is valid).

import type { MissingStatus } from '../model/status.ts';
import { STATUS } from '../model/status.ts';
import type {
  Evidence, MetricPath, MissingInput, Observation, ObservationDataStatus, ObservationDriver, ObservationInput,
  ObservationMode, ObservationRun, ObservationSection, ObservationSeverity, RuleResult, SwotQuadrant,
} from '../model/observation.ts';
import type { PresentValue, Unit } from '../model/value.ts';
import type { ScopeKey, ScopeKind } from '../model/scope.ts';
import { observationFingerprint } from './fingerprint.ts';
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
  /**
   * The input's staleness limit (§4 item 3, "its role's limit"): a threshold key in days, declared in the rule's
   * thresholds. A core input whose stale date lies more than that many days before the review's date silences the rule.
   */
  staleLimit?: ThresholdKey;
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
  /** Formatted figures by placeholder name for the rule's templates (§4 item 1); '' drops an optional clause. */
  fills?: Readonly<Record<string, string>>;
};

/** The four parts of an observation's text (rule bank §1, Evidence, Diagnosis, Implication, Action), as templates. */
export type PartTemplates = { evidence: string; diagnosis: string; implication: string; action?: string };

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
  /** The lowest coverage (0 to 1) among the named inputs that are present; undefined when none carries one (whole). For
   * the §4 item 2 clause, which must take every look-through input the text rests on (review V-21 R3). */
  lowestCoverage: (...keys: (keyof S & string)[]) => number | undefined;
};

/** A rule (rule bank §1). Templates are read by the composition (compose.ts); a rule without them gives no text. */
export type RuleDefinition<S extends InputSpecs = InputSpecs, K extends ThresholdKey = ThresholdKey> = {
  id: string;
  version: number;
  family: string;
  modes: readonly ObservationMode[];
  /** The scope kinds the rule is tested on; absent = every scope. Read by a screen to tell "not tested on this scope" from
   * "silent" (review V-45 B2); the runner does not read it (the rule's own guard decides, so no result changes). */
  scopes?: readonly ScopeKind[];
  section: ObservationSection;
  driver: ObservationDriver;
  /** Quadrants, primary first, at most two (§4 item 10); [] = not in the SWOT. */
  swot: readonly SwotQuadrant[];
  inputs: S;
  thresholds: readonly K[];
  legacy?: readonly string[];
  suppresses?: readonly string[];
  houseViews?: readonly string[];
  /** Text templates by mode; RB falls back to RO (rule bank §1 Rule.templates). */
  templates?: { RO: PartTemplates; RB?: PartTemplates };
  /** One pointer template per quadrant the rule feeds (§4 item 10). */
  pointerTemplates?: Partial<Record<SwotQuadrant, string>>;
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
/** The rule bank's sections in section order (§1; the tie-break of §4 item 4). */
export const SECTIONS: readonly ObservationSection[] = [
  'construction', 'allocation', 'concentration', 'debt', 'performance', 'timing', 'data-quality', 'working',
  'rebalancing', 'synthesis',
];
const SEVERITIES: readonly ObservationSeverity[] = ['positive', 'watch', 'attention', 'action'];
const DRIVERS: readonly ObservationDriver[] = ['risk', 'return', 'both', 'none'];
const QUADRANTS: readonly SwotQuadrant[] = ['S', 'W', 'O', 'T'];
const KEY_SET: ReadonlySet<string> = new Set(THRESHOLD_KEYS);
/** Rule ids of the rule bank: a family code and two digits, for example DIV-03. */
export const RULE_ID_RE = /^[A-Z]+-\d{2}$/;

const SCOPE_KINDS: readonly ScopeKind[] = ['family', 'client', 'advisor'];
const scopesOk = (s: readonly ScopeKind[]): boolean =>
  Array.isArray(s) && s.length > 0 && new Set(s).size === s.length && s.every((x) => SCOPE_KINDS.includes(x));

/** The kind of a scope key: "family", "client:..." or "advisor:..." (model/scope.ts ScopeKey). */
export function scopeKindOf(scopeKey: ScopeKey): ScopeKind {
  return scopeKey === 'family' ? 'family' : scopeKey.startsWith('client:') ? 'client' : 'advisor';
}

/** Whether a rule is tested on a scope: true unless its definition states `scopes` without that scope's kind. */
export function ruleRunsOnScope(rule: Pick<AnyRule, 'scopes'>, scopeKey: ScopeKey): boolean {
  return rule.scopes === undefined || rule.scopes.includes(scopeKindOf(scopeKey));
}

const swotOk = (q: readonly SwotQuadrant[]): boolean => q.length <= 2 && new Set(q).size === q.length && q.every((x) => QUADRANTS.includes(x));

/** The problems of a rule's definition; [] when it may be registered. */
export function ruleProblems(rule: AnyRule): string[] {
  const p: string[] = [];
  if (!RULE_ID_RE.test(String(rule.id))) p.push(`id ${String(rule.id)} is not of the form ABC-01`);
  if (!Number.isInteger(rule.version) || rule.version < 1) p.push('version must be a positive integer');
  if (typeof rule.family !== 'string' || rule.family === '') p.push('family is missing');
  if (rule.modes.length === 0 || !rule.modes.every((m) => MODES.includes(m))) p.push('modes must be RO and/or RB');
  if (rule.scopes !== undefined && !scopesOk(rule.scopes)) p.push('scopes: one or more distinct kinds of family, client, advisor');
  if (!SECTIONS.includes(rule.section)) p.push(`unknown section ${String(rule.section)}`);
  if (!DRIVERS.includes(rule.driver)) p.push(`unknown driver ${String(rule.driver)}`);
  if (!swotOk(rule.swot)) p.push('swot: at most two distinct quadrants of S, W, O, T');
  for (const k of rule.thresholds) if (!KEY_SET.has(k)) p.push(`unknown threshold ${String(k)}`);
  const specs = Object.entries(rule.inputs as InputSpecs);
  if (specs.length === 0) p.push('a rule reads at least one input');
  for (const [k, s] of specs) {
    if (typeof s.path !== 'string' || s.path === '') p.push(`input ${k}: path is missing`);
    if (typeof s.is !== 'function') p.push(`input ${k}: shape guard is missing`);
    if (s.staleLimit !== undefined && !(rule.thresholds as readonly string[]).includes(s.staleLimit)) {
      p.push(`input ${k}: staleLimit ${String(s.staleLimit)} is not among the rule's thresholds`);
    }
  }
  for (const x of rule.suppresses ?? []) {
    if (!RULE_ID_RE.test(String(x)) || x === rule.id) p.push(`suppresses: ${String(x)} is not another rule's id`);
  }
  if (rule.templates !== undefined) {
    for (const [m, parts] of Object.entries(rule.templates)) {
      if (parts === undefined) continue;
      // The diagnosis is required; evidence and implication may be '' where the rule bank words a rule in one sentence
      // (CON-01, CON-04, CON-06): the composed text is then that sentence, word for word.
      if (typeof parts.diagnosis !== 'string' || parts.diagnosis === '') p.push(`templates.${m}.diagnosis is missing`);
      for (const f of ['evidence', 'implication'] as const) {
        if (typeof parts[f] !== 'string') p.push(`templates.${m}.${f} is missing`);
      }
    }
  }
  for (const q of Object.keys(rule.pointerTemplates ?? {})) {
    if (!rule.swot.includes(q as SwotQuadrant)) p.push(`pointer template ${q} for a quadrant the rule does not feed`);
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

/** An input guard that threw; the rule gets an error result naming the input. */
class GuardFailure extends Error {}

function guard(key: string, spec: InputSpec<unknown>, v: unknown): boolean {
  try {
    return spec.is(v) === true;
  } catch (err) {
    throw new GuardFailure(`the shape guard of input ${key} (${spec.path}) failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

/** Whole days from an ISO date to a later one, by the calendar (no time zone: the dates are read as UTC days). Null
 * when either is not a calendar date (a month 13, a day 45, 30 February: never rolled forward, review V-11 F6). */
export function daysBetween(fromIso: string, toIso: string): number | null {
  const day = (s: string): number | null => {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
    if (!m) return null;
    const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
    const ms = Date.UTC(y, mo - 1, d);
    const back = new Date(ms);
    if (back.getUTCFullYear() !== y || back.getUTCMonth() !== mo - 1 || back.getUTCDate() !== d) return null;
    return ms / 86_400_000;
  };
  const a = day(fromIso);
  const b = day(toIso);
  return a === null || b === null ? null : b - a;
}

function readInputs(specs: InputSpecs, input: ObservationInput): Read {
  const out: Read = { present: new Map(), missing: [], notes: [] };
  for (const [key, spec] of Object.entries(specs)) {
    const m = Object.hasOwn(input.metrics, spec.path) ? input.metrics[spec.path] : undefined;
    let gap: { status: MissingStatus; reason: string } | null = null;
    if (m === undefined) gap = { status: STATUS.NOT_AVAILABLE, reason: `${spec.path} is not in the review` };
    else if (m.kind === 'missing') gap = { status: m.status, reason: m.reason };
    else if (!guard(key, spec, m.v)) gap = { status: STATUS.INVALID_SOURCE, reason: `${spec.path} does not have the shape the rule reads` };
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
  let read: Read;
  try {
    read = readInputs(specs, input);
  } catch (err) {
    if (err instanceof GuardFailure) return { kind: 'error', ...head, reason: err.message };
    throw err;
  }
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
  const declared = rule.thresholds as readonly ThresholdKey[];
  const lacking = declared.filter((k) => !(typeof table.values[k] === 'number' && Number.isFinite(table.values[k])));
  if (lacking.length > 0) {
    return { kind: 'error', ...head, reason: `the threshold table (version ${table.version}) has no value for ${lacking.join(', ')}` };
  }
  for (const [k, v] of read.present) {
    if (!v.stale) continue;
    const limitKey = specs[k]!.staleLimit;
    if (limitKey !== undefined && !specs[k]!.optional) {
      const age = daysBetween(v.stale.asOf, input.asOf);
      const limit = table.values[limitKey];
      if (age === null) {
        return { kind: 'error', ...head, reason: `input ${k}: stale date ${v.stale.asOf} or review date ${input.asOf} is not an ISO date` };
      }
      if (age > limit) {
        return {
          kind: 'silent', ...head, status: 'STALE DATA',
          reason: `input ${k} is stale, as on ${v.stale.asOf}: ${age} days before the review, beyond ${limitKey} ${limit}`,
        };
      }
    }
    if (status === 'OK') status = 'STALE DATA';
    notes.push(`input ${k} is stale, as on ${v.stale.asOf}`);
  }

  const t = Object.freeze(Object.fromEntries(declared.map((k) => [k, table.values[k]])));
  // A read of a key the rule did not declare throws inside the rule, so the rule is an error, never a comparison
  // against undefined (TypeScript stops it at compile time; this stops it at run time too).
  const tGuarded = new Proxy(t, {
    get(target, prop, receiver) {
      if (typeof prop === 'string' && !Object.hasOwn(target, prop)) {
        throw new Error(`threshold ${prop} is read but not declared by the rule`);
      }
      return Reflect.get(target, prop, receiver);
    },
  });
  const values = Object.freeze(Object.fromEntries(Object.keys(specs).map((k) => [k, read.present.get(k)?.v])));
  const ctx: RuleContext<InputSpecs, ThresholdKey> = {
    values: values as InputValues<InputSpecs>,
    t: tGuarded as Thresholds,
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
    lowestCoverage: (...keys) => {
      const cs = keys.map((k) => read.present.get(k)?.coverage).filter((c): c is number => c !== undefined);
      return cs.length === 0 ? undefined : Math.min(...cs);
    },
  };

  let findings: readonly Finding[];
  try {
    findings = rule.evaluate(ctx);
  } catch (err) {
    return { kind: 'error', ...head, reason: `the rule failed: ${err instanceof Error ? err.message : String(err)}` };
  }
  if (!Array.isArray(findings)) return { kind: 'error', ...head, reason: 'the rule returned no list of findings' };
  if (findings.length === 0) return { kind: 'silent', ...head, status, reason: 'trigger not met' };

  // One malformed or repeated finding is named in `problems`; the rule's other findings stand (the rule bank does not
  // say a bad finding voids the rest). The rule is an error only when none of its findings is valid.
  const observations: Observation[] = [];
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const [i, f] of findings.entries()) {
    const why = findingProblem(f) ?? emptyTextProblem(rule, f, input.mode);
    if (why !== null) { problems.push(`finding ${i + 1}: ${why}`); continue; }
    const evidence: readonly Evidence[] = f.evidence;
    let fingerprint;
    try {
      fingerprint = observationFingerprint(evidence, f.subject);
    } catch (err) {
      problems.push(`finding ${i + 1}: ${err instanceof Error ? err.message : String(err)}`);
      continue;
    }
    if (seen.has(fingerprint)) {
      problems.push(`finding ${i + 1}: has the same evidence and subject as an earlier finding, so the same id`);
      continue;
    }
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
    if (f.fills !== undefined) o.fills = { ...f.fills };
    observations.push(o);
  }
  if (observations.length === 0) return { kind: 'error', ...head, reason: problems.join('; ') };
  return problems.length > 0 ? { kind: 'fired', ...head, observations, problems } : { kind: 'fired', ...head, observations };
}

function findingProblem(f: Finding): string | null {
  if (f === null || typeof f !== 'object') return 'not a finding';
  if (!SEVERITIES.includes(f.severity)) return `unknown severity ${String(f.severity)}`;
  if (!(typeof f.affectedShare === 'number' && f.affectedShare >= 0 && f.affectedShare <= 1)) return 'affectedShare must lie in 0 to 1';
  if (!Array.isArray(f.evidence) || f.evidence.length === 0) return 'an observation needs evidence';
  if (f.swot !== undefined && !swotOk(f.swot)) return 'swot: at most two distinct quadrants of S, W, O, T';
  if (f.subject !== undefined && (typeof f.subject !== 'string' || f.subject === '')) return 'subject must be a non-empty text';
  if (f.fills !== undefined && (f.fills === null || typeof f.fills !== 'object' || !Object.values(f.fills).every((x) => typeof x === 'string'))) {
    return 'fills must map placeholder names to texts';
  }
  return null;
}

const PLACEHOLDER_G = /\{([^{}]*)\}/g;

/** Fills a template; null with the first unfilled name when a placeholder has no fill. */
export function fillTemplate(tpl: string, fills: Readonly<Record<string, string>>): { text: string } | { unfilled: string } {
  let unfilled: string | null = null;
  const text = tpl.replace(PLACEHOLDER_G, (whole, name: string) => {
    if (Object.hasOwn(fills, name)) return fills[name]!;
    unfilled ??= name;
    return whole;
  });
  return unfilled === null ? { text } : { unfilled };
}

/**
 * An EMPTY observation (review V-21 R4): the rule has a text for the run's mode (RB falls back to RO), every placeholder
 * of its three core parts is filled, and all three fill to nothing but spaces. It would print a blank line, so the finding
 * is refused as a problem of the rule. A part with a placeholder left unfilled is not empty: the composition withholds it
 * ("gate failed"). A rule without templates gives no text by design and is not checked.
 */
function emptyTextProblem(rule: AnyRule, f: Finding, mode: ObservationMode): string | null {
  const tpl: PartTemplates | undefined = rule.templates ? (mode === 'RB' ? rule.templates.RB ?? rule.templates.RO : rule.templates.RO) : undefined;
  if (tpl === undefined) return null;
  let text = '';
  for (const part of [tpl.diagnosis, tpl.evidence, tpl.implication]) {
    const r = fillTemplate(part, f.fills ?? {});
    if ('unfilled' in r) return null;
    text += r.text;
  }
  return text.trim() === '' ? `the ${mode} text is empty: every part fills to nothing` : null;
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
