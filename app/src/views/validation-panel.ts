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
import { CATALOGUE_1 } from '../engine/validate/catalogue-1.ts';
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
  return `${checks.length === 2 ? 'Two' : String(checks.length)} High checks did not run: ${checks.map((c) => `${whatOf(c.ruleId)} (${plainText(c.reason)})`).join('; ')}. Tick that you know this in section 1, Validation.`;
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

const whatOf = (ruleId: string): string => CATALOGUE_1.find((c) => c.ruleId === ruleId)?.what ?? ruleId;
const resultsText = (n: number): string => `${n} ${n === 1 ? 'result' : 'results'}`;

/** The gate's state in words, with the number of checks that did not run. */
export function gateStateText(gate: SeverityGate): string {
  const words: Record<GateState, string> = {
    blocked: 'Blocked: a Blocking result stands, and it clears only when its cause is gone.',
    'needs-acknowledgement': 'Waiting for the analyst: the deck and workbook are blocked until each open High result is acknowledged.',
    'warnings-only': 'Nothing here blocks the deck or workbook; the warnings are footnoted.',
    clear: 'Nothing here blocks the deck or workbook.',
  };
  const n = gate.notRun.length;
  const notRun = n === 0 ? '' : ` ${n} ${n === 1 ? 'check' : 'checks'} did not run (listed below; a check that did not run has not passed).`;
  return `${words[gate.state]}${notRun}`;
}

export function buildCataloguePanel(outcomes: readonly CheckOutcome[] | null, gate: SeverityGate | null, error: string | null): CataloguePanelVM {
  const empty = (): CatalogueGroupVM[] => SEVERITIES.map((severity) => ({ severity, effect: EFFECT_TEXT[severity], items: [] }));
  if (outcomes === null || gate === null) {
    return {
      ran: false, error, state: null, groups: empty(), checks: [], notRun: [], staleRecords: [], orphanRecords: [], wordingNote: CATALOGUE_WORDING_NOTE, tick: null,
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
        id: r.id, ruleId: r.ruleId, severity: r.severity, message: plainText(r.message),
        statusText: r.severity === 'Blocking' ? `Open. ${BLOCKING_CLEARS_TEXT}` : at !== null ? `Acknowledged at ${at}` : awaiting.has(r.id) ? 'Open: acknowledge to export' : STATUS_TEXT[r.status],
        canAcknowledge: r.severity === 'High' && awaiting.has(r.id),
        acknowledgedAt: at,
      });
    }
  }
  const checks = outcomes.map((o): CatalogueCheckVM => ({
    ruleId: o.ruleId, what: whatOf(o.ruleId), status: o.status, notes: (o.notes ?? []).map(plainText),
    statusText: o.status === 'not-run' ? `Not run: ${plainText(o.reason ?? 'no reason given')}` : o.status === 'passed' ? 'Passed' : resultsText(o.results.length),
  }));
  const rec = (k: Acknowledgement, what: string): RecordVM => ({ resultId: k.resultId, text: `${k.resultId}, acknowledged at ${k.acknowledgedAt}: ${what}` });
  return {
    ran: true, error: null, state: gate.state, stateText: gateStateText(gate), groups, checks,
    notRun: gate.notRun.map((n) => ({ ruleId: n.ruleId, what: whatOf(n.ruleId), reason: plainText(n.reason) })),
    staleRecords: gate.staleRecords.map((k) => rec(k, 'the result has changed since, so it needs a new acknowledgement')),
    orphanRecords: gate.orphanRecords.map((k) => rec(k, 'the result is no longer produced')),
    wordingNote: CATALOGUE_WORDING_NOTE,
    tick: tickOf(gate),
  };
}

function tickOf(gate: SeverityGate): NotRunTickVM | null {
  const t = gate.notRunTick;
  if (!t.needed) return null;
  const at = t.record?.acknowledgedAt ?? null;
  return {
    label: 'I know that these two High checks did not run, and why:',
    checks: t.checks.map((c) => ({ ruleId: c.ruleId, text: `${whatOf(c.ruleId)}: not run, ${plainText(c.reason)}.` })),
    ticked: at !== null,
    statusText: at !== null ? `Ticked at ${at}` : 'The deck and workbook are blocked until this is ticked.',
  };
}
