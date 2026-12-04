// The basic validation panel of section 1 (D-039 point 9; U-67 in full arrives in M13): the review's results grouped
// by severity, with the effect of each severity on publication (architecture §16), and the acknowledgement a High
// result needs before the files can be exported.

import type { Severity, ValidationResult, ValidationStatus } from '../model/validation.ts';
import { SEVERITIES } from '../model/validation.ts';
import { plainText } from './format.ts';
import type { ReviewGate } from '../model/review.ts';
import type { SectionErrorRecord } from './error-card.ts';
import { sectionErrorReason } from './error-card.ts';
import type { CheckOutcome } from '../engine/validate/catalogue-1.ts';
import type { Holding } from '../model/holding.ts';
import type { Value } from '../model/value.ts';
import type { DisplayUnit } from '../model/review.ts';
import { displayMoney, displayPct } from './format.ts';
import { present } from '../engine/value.ts';
import type { Acknowledgement, GateState, SeverityGate } from '../engine/validate/severity-gate.ts';

export const EFFECT_TEXT: Readonly<Record<Severity, string>> = {
  Blocking: 'Blocks export until resolved',
  High: 'Export after acknowledgement',
  Warning: 'Footnoted',
  Information: 'Logged',
};

export const STATUS_TEXT: Readonly<Record<ValidationStatus, string>> = {
  open: 'Open',
  acknowledged: 'Acknowledged',
  resolved: 'Resolved',
};

export type ValidationItemVM = {
  id: string;
  ruleId: string;
  severity: Severity;
  message: string;
  status: ValidationStatus;
  statusText: string;
  count: number | null;
  decision: string | null;
  /** True only for an open High result: the analyst may acknowledge it (an audit entry). */
  canAcknowledge: boolean;
};

export type ValidationGroupVM = { severity: Severity; effect: string; items: ValidationItemVM[]; open: number };

export type ValidationPanelVM = {
  /** Blocking, High, Warning, Information, always all four, in that order. */
  groups: ValidationGroupVM[];
  blockingOpen: number;
  highOpen: number;
  total: number;
};

/** The panel of a list of results, in the order given within each severity. */
export function buildValidationPanel(issues: readonly ValidationResult[]): ValidationPanelVM {
  const groups: ValidationGroupVM[] = SEVERITIES.map((severity) => {
    const items = issues.filter((r) => r.severity === severity).map((r): ValidationItemVM => ({
      id: r.id,
      ruleId: r.ruleId,
      severity: r.severity,
      message: plainText(r.message),
      status: r.status,
      statusText: STATUS_TEXT[r.status],
      count: r.count ?? null,
      decision: r.decision ?? null,
      canAcknowledge: r.severity === 'High' && r.status === 'open',
    }));
    return { severity, effect: EFFECT_TEXT[severity], items, open: items.filter((i) => i.status === 'open').length };
  });
  const open = (s: Severity): number => groups.find((g) => g.severity === s)?.open ?? 0;
  return { groups, blockingOpen: open('Blocking'), highOpen: open('High'), total: issues.length };
}

// ---------------------------------------------------------------------------------------------------------------
// M13: the export gate of the downloads (U-56, E-124). The review's own gate (`gateOf`, contract I-42) is taken as it is
// and never loosened: its "no" stands whatever else holds. The sections in error and the catalogue's gate (severity-gate.ts,
// with the F2 tick) can only add refusals; the review's gate never clears theirs, nor they its. The reasons, in order
// (ticket order: Blocking, the not-run tick, unacknowledged High): the review's and the catalogue's Blocking results (and the
// catalogue failing to run), the sections in error, the F2 tick, then the review's and the catalogue's open High results.

export type ExportGateInput = {
  /** The review's results, from which the Blocking and High reasons are read in the gate's own way. */
  issues: readonly ValidationResult[];
  /** The review's gate: gateOf(issues). */
  gate: ReviewGate;
  sectionErrors: readonly SectionErrorRecord[];
  /** The catalogue's gate over its outcomes (null: the catalogue did not run, which refuses the files). */
  catalogue: SeverityGate | null;
  /** Why the catalogue did not run, when it threw. */
  catalogueError: string | null;
};

/** The F2 reason on the downloads while the tick is needed and not given. Default awaiting the owner. */
export function notRunTickReason(checks: ReadonlyArray<{ ruleId: string; reason: string }>): string {
  return `${checks.length === 2 ? 'Two' : String(checks.length)} High checks did not run: ${checks.map((c) => `${nameOf(c.ruleId)} (${plainText(c.reason)})`).join(' and ')}. Tick that you know this in section 1, Validation.`;
}

/** The reason while the catalogue has not run (default awaiting the owner: the documents do not say; the cautious choice). */
export function catalogueMissingReason(error: string | null): string {
  return error !== null ? `The validation catalogue could not run: ${plainText(error)}` : 'The validation catalogue has not run.';
}

export function exportGate(input: ExportGateInput): ReviewGate {
  const open = (sev: Severity): string[] => input.issues.filter((r) => r.severity === sev && r.status === 'open').map((r) => r.message);
  const blocking = open('Blocking');
  const high = open('High');
  // Should the review's gate refuse for a reason not read here, its own reasons come first: nothing of it is dropped.
  const own = !input.gate.canExport && blocking.length + high.length === 0 ? input.gate.reasons : [];
  const cat = input.catalogue;
  const tick = cat !== null && cat.notRunTick.needed && cat.notRunTick.record === null ? [notRunTickReason(cat.notRunTick.checks)] : [];
  const reasons = [
    ...own, ...blocking, ...(cat ? cat.blocking.map((r) => r.message) : [catalogueMissingReason(input.catalogueError)]),
    ...input.sectionErrors.map(sectionErrorReason), ...tick,
    ...high, ...(cat ? cat.awaitingAcknowledgement.map((r) => r.message) : []),
  ];
  return {
    blocking: input.gate.blocking + (cat ? cat.blocking.length : 1),
    highOpen: input.gate.highOpen + (cat ? cat.awaitingAcknowledgement.length : 0),
    canExport: input.gate.canExport && input.sectionErrors.length === 0 && cat !== null && cat.canProduce,
    reasons,
  };
}

// ---------------------------------------------------------------------------------------------------------------
// E-124, U-67 (M13): the validation catalogue's results in the Validation group, beside the review's own results: cards
// grouped by severity with the effect of each (architecture §16), every check that did not run with its reason (never
// "passed"), the gate's state in words, the High results to acknowledge, and the stale and orphan records. The checks'
// messages are the engine's (each a default awaiting the owner, CATALOGUE_1 `wording`); the sentences written here are
// defaults awaiting the owner too (CATALOGUE_PANEL_WORDING).

export const CATALOGUE_PANEL_WORDING = 'default awaiting the owner' as const;

/** The line shown under the catalogue's results, so the default wording stays visible on screen. */
export const CATALOGUE_WORDING_NOTE = 'The wording of these checks is a default awaiting the owner.';

/**
 * W-51b (V-55 finding 1): no file prints the catalogue's results yet (no export reads them), so the screen never says they
 * are footnoted: it says what is true. Default awaiting the owner (owner question: wire the footnote of architecture §16).
 */
export const CATALOGUE_FILES_NOTE = 'These results show on this screen and gate the downloads; they are not yet printed in the deck or the workbook.';

/** The effect of each severity in the catalogue (the review's own EFFECT_TEXT stays: the workbook lists the review's results). */
export const CATALOGUE_EFFECT_TEXT: Readonly<Record<Severity, string>> = {
  Blocking: 'Blocks the downloads until its cause is gone',
  High: 'Export after acknowledgement',
  Warning: 'Does not block the downloads',
  Information: 'Does not block the downloads',
};

/**
 * W-51b (V-55 finding 2): each check by a neutral name, never by its failure sentence (CATALOGUE_1 `what`) and never with an
 * internal code. One constant each; defaults awaiting the owner.
 */
export const UNMATCHED_CHECK_NAME = 'the unmatched-holdings check';
export const IRR_CHECK_NAME = 'the IRR reconciliation check';
export const CHECK_NAMES: Readonly<Record<string, string>> = {
  'validate.unmatched-above-5pct': UNMATCHED_CHECK_NAME,
  'validate.irr-not-reconciled': IRR_CHECK_NAME,
  'validate.lookthrough-partial': 'the look-through coverage check',
  'validate.young-holding-xirr': 'the young-holding XIRR check',
  'validate.weighted-return-coverage': 'the weighted-return coverage check',
};
const nameOf = (ruleId: string): string => CHECK_NAMES[ruleId] ?? 'a check of the catalogue';
const capital = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;
/**
 * W-51b (V-55 finding 4): a time of the injected clock (ISO 8601, UTC) in the page's date form (engine/dates.ts formatDay,
 * "4 Dec 2026") with the time of day in UTC: "4 Dec 2026 at 10:05 UTC". Any other text is returned as it is.
 */
export function timeText(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(iso);
  if (!m || !iso.endsWith('Z')) return iso;
  const month = MONTHS[Number(m[2]) - 1];
  return month ? `${Number(m[3])} ${month} ${m[1]} at ${m[4]}:${m[5]} UTC` : iso;
}

/** What the catalogue panel needs of the review to name holdings and scopes (W-51b, V-55 findings 4 and 5). */
export type CatalogueContext = {
  holdings: readonly Holding[];
  /** The review's total market value (the unmatched check's denominator). */
  totalCmv: Value<number>;
  unit: DisplayUnit;
  /** Scope key ("family", "client:<id>", "advisor:<id>") to the picker's label (views/scope-options.ts). */
  scopeLabels: ReadonlyMap<string, string>;
};

/** "the scope <key>" in an engine message becomes "the scope "<label>"" (longest keys first). */
function withScopeLabels(message: string, labels: ReadonlyMap<string, string> | undefined): string {
  if (!labels) return message;
  let out = message;
  for (const [key, label] of [...labels].sort((a, b) => b[0].length - a[0].length)) {
    out = out.split(`the scope ${key}`).join(`the scope "${plainText(label)}"`);
  }
  return out;
}

/** The holdings an unmatched-holdings result counted (its scope, in the engine's order): name as loaded, value, share. */
function countedHoldings(r: ValidationResult, ctx: CatalogueContext | undefined): string[] | null {
  if (r.ruleId !== 'validate.unmatched-above-5pct' || r.scope.kind !== 'holdings' || !ctx) return null;
  const total = ctx.totalCmv;
  return r.scope.holdingIds.map((id) => {
    const h = ctx.holdings.find((x) => x.id === id);
    if (!h) return `${id}: not found in the review`;
    const value = displayMoney(h.cmv, ctx.unit).text;
    const share = h.cmv.kind === 'value' && total.kind === 'value' && total.v > 0
      ? displayPct(present((h.cmv.v / total.v) * 100, 'pct', { sources: [], method: 'view: holding CMV over the review total CMV' })).text
      : 'share not available';
    return `${plainText(h.instrumentName)}: ${value} ${ctx.unit === 'crore' ? 'Cr' : 'L'}, ${share} of the market value`;
  });
}

/** F5 (owner, 4 Dec 2026, "Only the dashboard (Recommended)"): a Blocking result of the catalogue has no control. */
export const BLOCKING_CLEARS_TEXT = 'Clears only when its cause is gone';

export type CatalogueItemVM = {
  id: string;
  ruleId: string;
  severity: Severity;
  message: string;
  statusText: string;
  /** True only for a High result awaiting acknowledgement. Never for a Blocking result (F5). */
  canAcknowledge: boolean;
  /** When the analyst acknowledged it (the record's time), or null. */
  acknowledgedAt: string | null;
  /** The unmatched-holdings result only: each holding it counted, as text; null otherwise. */
  holdings: string[] | null;
};
export type CatalogueGroupVM = { severity: Severity; effect: string; items: CatalogueItemVM[] };
export type CatalogueCheckVM = { ruleId: string; what: string; status: CheckOutcome['status']; statusText: string; notes: string[] };
export type RecordVM = { resultId: string; text: string };

export type CataloguePanelVM = {
  /** The catalogue's outcomes exist (a review is accepted and the catalogue ran). */
  ran: boolean;
  /** The catalogue threw: what it said. */
  error: string | null;
  state: GateState | null;
  stateText: string;
  /** Blocking, High, Warning, Information, always all four, in that order. */
  groups: CatalogueGroupVM[];
  checks: CatalogueCheckVM[];
  notRun: Array<{ ruleId: string; what: string; reason: string }>;
  staleRecords: RecordVM[];
  orphanRecords: RecordVM[];
  wordingNote: string;
  /** W-51b: the results are not yet in the files (CATALOGUE_FILES_NOTE). */
  filesNote: string;
  /** F2: the tick box, shown while both High checks did not run (null otherwise: no tick needed, none shown as standing). */
  tick: NotRunTickVM | null;
};

/** F2 (the owner, 4 Dec 2026, "Analyst acknowledges (Recommended)"): one tick box naming both checks and why each did not run. */
export type NotRunTickVM = {
  label: string;
  checks: Array<{ ruleId: string; text: string }>;
  ticked: boolean;
  /** "Ticked at <time>" once ticked, else the effect of not ticking. */
  statusText: string;
};

const resultsText = (n: number): string => `${n} ${n === 1 ? 'result' : 'results'}`;

/** The gate's state in words, with the number of checks that did not run. */
export function gateStateText(gate: SeverityGate): string {
  const tick = gate.notRunTick.needed && gate.notRunTick.record === null;
  const high = gate.awaitingAcknowledgement.length > 0;
  const waiting = high && tick ? 'Waiting for the analyst: the deck and workbook are blocked until each open High result is acknowledged and the tick below is given.'
    : tick ? `Waiting for the analyst: ${gate.notRunTick.checks.map((c) => nameOf(c.ruleId)).join(' and ')} did not run, so the deck and workbook are blocked until the tick below is given.`
      : 'Waiting for the analyst: the deck and workbook are blocked until each open High result is acknowledged.';
  const words: Record<GateState, string> = {
    blocked: 'Blocked: a Blocking result stands, and it clears only when its cause is gone.',
    'needs-acknowledgement': waiting,
    'warnings-only': 'Nothing here blocks the deck or workbook.',
    clear: 'Nothing here blocks the deck or workbook.',
  };
  const n = gate.notRun.length;
  const notRun = n === 0 ? '' : ` ${n} ${n === 1 ? 'check' : 'checks'} did not run (listed below; a check that did not run has not passed).`;
  return `${words[gate.state]}${notRun}`;
}

export function buildCataloguePanel(outcomes: readonly CheckOutcome[] | null, gate: SeverityGate | null, error: string | null, ctx?: CatalogueContext): CataloguePanelVM {
  const empty = (): CatalogueGroupVM[] => SEVERITIES.map((severity) => ({ severity, effect: CATALOGUE_EFFECT_TEXT[severity], items: [] }));
  if (outcomes === null || gate === null) {
    return {
      ran: false, error, state: null, groups: empty(), checks: [], notRun: [], staleRecords: [], orphanRecords: [], wordingNote: CATALOGUE_WORDING_NOTE, filesNote: CATALOGUE_FILES_NOTE, tick: null,
      stateText: error !== null ? `The checks could not run: ${plainText(error)}` : 'The checks run once a review is accepted.',
    };
  }
  const acknowledgedAt = new Map(gate.acknowledged.map((a) => [a.result.id, a.record.acknowledgedAt]));
  const awaiting = new Set(gate.awaitingAcknowledgement.map((r) => r.id));
  const groups = empty();
  for (const o of outcomes) {
    for (const r of o.results) {
      const g = groups.find((x) => x.severity === r.severity)!;
      const at = acknowledgedAt.get(r.id) ?? null;
      g.items.push({
        id: r.id, ruleId: r.ruleId, severity: r.severity, message: plainText(withScopeLabels(r.message, ctx?.scopeLabels)),
        statusText: r.severity === 'Blocking' ? `Open. ${BLOCKING_CLEARS_TEXT}` : at !== null ? `Acknowledged on ${timeText(at)}` : awaiting.has(r.id) ? 'Open: acknowledge to export' : STATUS_TEXT[r.status],
        canAcknowledge: r.severity === 'High' && awaiting.has(r.id),
        acknowledgedAt: at,
        holdings: countedHoldings(r, ctx),
      });
    }
  }
  const checks = outcomes.map((o): CatalogueCheckVM => ({
    ruleId: o.ruleId, what: capital(nameOf(o.ruleId)), status: o.status, notes: (o.notes ?? []).map(plainText),
    statusText: o.status === 'not-run' ? `Not run: ${plainText(o.reason ?? 'no reason given')}` : o.status === 'passed' ? 'Passed' : resultsText(o.results.length),
  }));
  const rec = (k: Acknowledgement, what: string): RecordVM => ({ resultId: k.resultId, text: `A result of ${nameOf(k.resultId.split(':')[0] ?? '')}, acknowledged on ${timeText(k.acknowledgedAt)}: ${what}` });
  return {
    ran: true, error: null, state: gate.state, stateText: gateStateText(gate), groups, checks,
    notRun: gate.notRun.map((n) => ({ ruleId: n.ruleId, what: capital(nameOf(n.ruleId)), reason: plainText(n.reason) })),
    staleRecords: gate.staleRecords.map((k) => rec(k, 'the result has changed since, so it needs a new acknowledgement')),
    orphanRecords: gate.orphanRecords.map((k) => rec(k, 'the result is no longer produced')),
    wordingNote: CATALOGUE_WORDING_NOTE,
    filesNote: CATALOGUE_FILES_NOTE,
    tick: tickOf(gate),
  };
}

function tickOf(gate: SeverityGate): NotRunTickVM | null {
  const t = gate.notRunTick;
  if (!t.needed) return null;
  const at = t.record?.acknowledgedAt ?? null;
  return {
    label: 'I know that these two High checks did not run, and why:',
    checks: t.checks.map((c) => ({ ruleId: c.ruleId, text: `${capital(nameOf(c.ruleId))} did not run: ${plainText(c.reason)}.` })),
    ticked: at !== null,
    statusText: at !== null ? `Ticked on ${timeText(at)}` : 'The deck and workbook are blocked until this is ticked.',
  };
}
