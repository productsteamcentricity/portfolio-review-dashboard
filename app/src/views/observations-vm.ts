// Section 3's view-model (plan piece A28, M5; parity rows U-22, U-59, U-61, E-121; architecture §10 "Editing", §11 modes;
// rule bank docs/new-build/observation-rule-bank.md §1, §1.1, §4 items 1, 2, 5, 6, 9, 10).
//
// The run is pure: the scope's look-through -> observationInputOf -> evaluateRules(shippedRules()) -> composeRun. This module
// runs it once per scope result, mode and date, and lays the Composition out for the screen. It prints ONLY the composer's
// and the engine's strings: no arithmetic, no new sentence about a figure. The headings are the documents' (§1.1).
//
// Edits (architecture §10; rule bank §1 textEdited, editedAt, editStale): an edit is keyed by rule, version, scope and
// subject (editKeyOf), never by the evidence fingerprint, and keeps the fingerprint it was made on. When the observation's
// fingerprint differs now, the edit is kept and flagged "evidence changed, please re-check"; when the observation is no
// longer shown for its scope, the edit is kept and listed apart with the same flag. Default awaiting the owner: what counts
// as "evidence changed" is any change of the fingerprint (observations/fingerprint.ts: the evidence's metric, value, unit,
// source, as-on date and coverage, and the subject).

import type { Observation, ObservationDriver, ObservationMode, ObservationSeverity, SwotQuadrant } from '../model/observation.ts';
import type { ReviewLookthrough, ScopeLookthrough } from '../model/lookthrough.ts';
import type { ScopeKey } from '../model/scope.ts';
import type { Value } from '../model/value.ts';
import { STATUS } from '../model/status.ts';
import { observationInputOf } from '../observations/adapter.ts';
import { evaluateRules } from '../observations/framework.ts';
import { composeRun, NARRATIVE_DRIVERS, type ComposedObservation, type Composition } from '../observations/compose.ts';
import { lintObservationText } from '../observations/lint.ts';
import { RULES, shippedRules } from '../observations/rules/index.ts';

export const MODE_LABEL: Readonly<Record<ObservationMode, string>> = Object.freeze({
  RO: 'Portfolio Review Only', RB: 'Portfolio Review with Rebalancing',
});

/** Rule bank §1.1 and architecture §10: the two root questions; row 3 of §1.1 for driver "both". */
export const DRIVER_HEADING: Readonly<Record<Exclude<ObservationDriver, 'none'>, string>> = Object.freeze({
  risk: 'What drives portfolio risk?', return: 'What drives portfolio return?', both: 'Both, as rebalancing considerations',
});
export const BOTH_HEADING_NOTE = 'This heading is the rule bank\'s third row (section 1.1), a default awaiting the owner.';
export const EVIDENCE_CHANGED = 'evidence changed, please re-check';
export const OBSERVATIONS_EMPTY = 'Nothing to show yet: upload and accept a base file in section 1.';
export const NO_LOOKTHROUGH_LEAD = 'The observation rules are not evaluated: this page carries no look-through data.';
export const LOOKTHROUGH_FAILED_LEAD = 'The observation rules are not evaluated: the look-through could not be computed:';
export const NO_AS_ON_LEAD = 'The observation rules are not run: the review has no as-on date';
export const SWOT_EMPTY = 'None identified on the data supplied';
const NO_LOOKTHROUGH_REASON = 'this page carries no look-through data';

/** Architecture §11: the With Rebalancing mode needs a valid scenario. None exists before the analyst's plan (M8). */
export const RB_CHECKS: readonly string[] = Object.freeze([
  'the amounts of a rebalancing scenario reconcile',
  'every released amount has a destination or an explicit "cash" line',
  'the review after the scenario is computed without blocking errors',
]);
export function rebalancingRefusal(): { check: string; reason: string }[] {
  return RB_CHECKS.map((check) => ({ check, reason: 'not met: there is no rebalancing scenario (the analyst\'s plan arrives in M8)' }));
}

/** An analyst's edit of one observation's text (rule bank §1 textEdited, editedAt). */
export type ObservationEdit = {
  key: string;
  scopeKey: string;
  ruleId: string;
  /** The evidence fingerprint of the observation when it was edited. */
  fingerprint: string;
  /** The composer's text the edit replaced. */
  textGenerated: string;
  text: string;
  editedAt: string;
};

/** The key an edit is kept under: `${ruleId}@${ruleVersion}:${scopeKey}:${subject}`, the observation id without its fingerprint. */
export function editKeyOf(o: Pick<Observation, 'ruleId' | 'ruleVersion' | 'subject'>, scopeKey: string): string {
  return `${o.ruleId}@${o.ruleVersion}:${scopeKey}:${o.subject ?? ''}`;
}

// ---------------------------------------------------------------------------------------------------------------
// The run

const memo = new WeakMap<object, Map<string, Composition>>();
const NO_SCOPE = {};

/** The composition of one scope in one mode on one date, computed once per look-through result. Without look-through data
 * every rule is run on an input whose metrics are all missing with that reason, so each says why it is "not evaluated". */
export function compositionFor(
  lt: { result: ReviewLookthrough | null; error: string | null }, scopeKey: string, mode: ObservationMode, asOf: string,
): { composition: Composition; lead: string | null } {
  const scope: ScopeLookthrough | null = lt.result?.scopes.find((s) => s.basis.key === scopeKey) ?? lt.result?.scopes[0] ?? null;
  const lead = scope ? null : lt.error !== null ? `${LOOKTHROUGH_FAILED_LEAD} ${lt.error}` : NO_LOOKTHROUGH_LEAD;
  const holder: object = scope ?? NO_SCOPE;
  const key = `${mode}|${asOf}|${lt.error ?? ''}`;
  let byKey = memo.get(holder);
  if (!byKey) memo.set(holder, (byKey = new Map()));
  let composition = byKey.get(key);
  if (!composition) {
    const input = scope ? observationInputOf(scope, mode, asOf) : { scopeKey: 'family' as ScopeKey, mode, asOf, metrics: noData(lt.error) };
    composition = composeRun(evaluateRules(shippedRules(), input), RULES);
    byKey.set(key, composition);
  }
  return { composition, lead };
}

function noData(error: string | null): Record<string, Value<unknown>> {
  const reason = error === null ? NO_LOOKTHROUGH_REASON : `the look-through could not be computed (${error})`;
  const out: Record<string, Value<unknown>> = {};
  for (const r of RULES) for (const spec of Object.values(r.inputs as Record<string, { path: string }>)) out[spec.path] = { kind: 'missing', status: STATUS.NOT_AVAILABLE, reason };
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// The view-model

export type ObservationCard = {
  key: string;
  id: string;
  ruleId: string;
  severity: ObservationSeverity;
  /** The four parts in the rule bank's order (§1: Evidence, Diagnosis, Implication, Action), the composer's strings. */
  parts: { label: 'Evidence' | 'Diagnosis' | 'Implication' | 'Action'; text: string }[];
  /** The composer's full text (textGenerated); null when the rule has no templates. */
  text: string | null;
  fingerprint: string;
  status: string;
  statusNotes: readonly string[];
  /** The composer's lint findings on the text and pointers. */
  lint: string[];
  edit: { text: string; editedAt: string; stale: boolean; note: string | null; lint: string[] } | null;
};

export type ObservationsVM = {
  scopeKey: string;
  groups: { driver: Exclude<ObservationDriver, 'none'>; heading: string; note: string | null; items: ObservationCard[] }[];
  qualifiers: ObservationCard[];
  suppressed: { ruleId: string; reason: string }[];
  /** `line`: the rule, its outcome and the framework's reason (whose own leading outcome is not repeated). */
  notFired: { ruleId: string; outcome: 'silent' | 'not evaluated' | 'error'; reason: string; line: string; missing: string[] }[];
  problems: string[];
  orphanEdits: { key: string; ruleId: string; text: string; editedAt: string; note: string }[];
  /** The composition's own lint (sentences repeated across it included). */
  lint: string[];
  swot: { quadrant: SwotQuadrant; title: string; pointers: string[]; empty: string | null }[];
};

const SWOT_TITLE: Readonly<Record<SwotQuadrant, string>> = { S: 'Strengths', W: 'Weaknesses', O: 'Opportunities', T: 'Threats' };
const lintLines = (fs: readonly { rule: string; message: string }[]): string[] => fs.map((f) => `${f.rule}: ${f.message}`);

function card(c: ComposedObservation, scopeKey: string, edits: Readonly<Record<string, ObservationEdit>>): ObservationCard {
  const o = c.observation;
  const key = editKeyOf(o, scopeKey);
  const p = c.text?.parts;
  // A part whose template is empty (CON-01 words its figure in the diagnosis) is left out, never printed as an empty line.
  const parts = (p
    ? [{ label: 'Evidence', text: p.evidence }, { label: 'Diagnosis', text: p.diagnosis }, { label: 'Implication', text: p.implication }, { label: 'Action', text: p.action ?? '' }]
    : []).filter((x) => x.text.trim() !== '') as ObservationCard['parts'];
  const e = edits[key];
  const stale = e !== undefined && e.fingerprint !== o.fingerprint;
  return {
    key, id: o.id, ruleId: o.ruleId, severity: o.severity, parts, text: c.text?.full ?? null, fingerprint: o.fingerprint,
    status: o.dataQuality.status, statusNotes: o.dataQuality.notes, lint: lintLines(c.lint),
    edit: e ? { text: e.text, editedAt: e.editedAt, stale, note: stale ? EVIDENCE_CHANGED : null, lint: lintLines(lintObservationText(e.text)) } : null,
  };
}

export function observationsVM(c: Composition, edits: Readonly<Record<string, ObservationEdit>>): ObservationsVM {
  const scopeKey = c.scopeKey;
  const groups = NARRATIVE_DRIVERS.filter((d): d is Exclude<ObservationDriver, 'none'> => d !== 'none')
    .map((driver) => ({
      driver, heading: DRIVER_HEADING[driver], note: driver === 'both' ? BOTH_HEADING_NOTE : null,
      items: c.shown.filter((x) => x.observation.driver === driver).map((x) => card(x, scopeKey, edits)),
    }))
    .filter((g) => g.items.length > 0);
  const qualifiers = c.qualifiers.map((x) => card(x, scopeKey, edits));
  const shownKeys = new Set([...groups.flatMap((g) => g.items), ...qualifiers].map((x) => x.key));
  const orphanEdits = Object.values(edits)
    .filter((e) => e.scopeKey === scopeKey && !shownKeys.has(e.key))
    .map((e) => ({ key: e.key, ruleId: e.ruleId, text: e.text, editedAt: e.editedAt, note: EVIDENCE_CHANGED }));
  return {
    scopeKey,
    groups,
    qualifiers,
    suppressed: c.suppressed.map((x) => ({ ruleId: x.observation.ruleId, reason: x.suppressedReason ?? '' })),
    notFired: c.notFired.map((r) => {
      const outcome = r.kind === 'not-evaluated' ? 'not evaluated' as const : r.kind;
      return {
      ruleId: r.ruleId,
      outcome,
      reason: r.reason,
      line: r.reason.startsWith(`${outcome}: `) ? `${r.ruleId}, ${r.reason}` : `${r.ruleId}, ${outcome}: ${r.reason}`,
      missing: r.kind === 'not-evaluated' ? r.missing.map((m) => `${m.path}: ${m.status}: ${m.reason}`) : [],
      };
    }),
    problems: c.problems.map((p) => `${p.ruleId}: ${p.problem}`),
    orphanEdits,
    lint: lintLines(c.lint),
    swot: (['S', 'W', 'O', 'T'] as const).map((q) => ({
      quadrant: q, title: SWOT_TITLE[q], pointers: c.swot[q].pointers.map((x) => x.text), empty: c.swot[q].empty ? SWOT_EMPTY : null,
    })),
  };
}
