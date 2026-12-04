// The severity gate over the catalogue's results (architecture section 16, severity table, lines 709 to 712; AC-19;
// REQ-014). One function, `severityGate`, takes the results and the analyst's acknowledgement records and returns what
// blocks producing a review, what needs the analyst's acknowledgement, and what is only a warning, with the items behind
// each. It is a separate, pure function: the existing `gateOf` (gate.ts, contract I-42) is not changed.
//
//   Blocking   (line 709) "no client deck or workbook can be exported until resolved"  -> blocks
//   High       (line 710) "export allowed only after the analyst acknowledges it"             -> blocks until acknowledged
//   Warning    (line 711) "footnoted automatically"                                           -> listed, never blocks
//   Information(line 712) "logged only"                                                       -> listed, never blocks
//
// A High result is cleared only by an explicit acknowledgement record whose fingerprint matches the result as it is now.
// The status field of a High result is never read as a clearance. If the result changes (its figures, scope or count),
// the fingerprint changes and the old record no longer clears it: a new acknowledgement is needed. The fingerprint includes the computed sums
// a result carries (`figures`), not only the printed share. A record whose result id is absent is listed (`orphanRecords`). A record holds no
// person: only the result id, the fingerprint and when it was made (the caller supplies the time; nothing here reads a
// clock). Nothing here changes or hides a result.
//
// F2 (the owner, 4 Dec 2026, 17:44 IST, "Analyst acknowledges (Recommended)"): when BOTH High checks of catalogue 1, the
// unmatched holdings and the IRR reconciliation (F2_CHECKS), did not run, the review cannot be produced until the analyst
// ticks that they know: `notRunTick`. The tick is a record over the two checks and their reasons (`acknowledgeNotRun`); a
// changed reason gives another fingerprint, so the old tick no longer counts (it is returned as `staleRecord` for the
// caller to drop). When only ONE of them did not run the ruling does not cover it: no tick is needed (default awaiting the
// owner); the check is still listed in `notRun`. A Blocking result is untouched by the tick.

import type { ValidationResult } from '../../model/validation.ts';
import type { CheckOutcome } from './catalogue-1.ts';

export type Acknowledgement = {
  resultId: string;
  /** `fingerprintOf` the result when it was acknowledged. */
  fingerprint: string;
  /** When, as an ISO 8601 text given by the caller. */
  acknowledgedAt: string;
};

export type GateState = 'blocked' | 'needs-acknowledgement' | 'warnings-only' | 'clear';

export type SeverityGate = {
  state: GateState;
  /** False while any Blocking item stands or any High item is unacknowledged. */
  canProduce: boolean;
  blocking: ValidationResult[];
  awaitingAcknowledgement: ValidationResult[];
  acknowledged: Array<{ result: ValidationResult; record: Acknowledgement }>;
  warnings: ValidationResult[];
  information: ValidationResult[];
  /** Records whose result id is present but whose result has changed since (a new acknowledgement is needed). */
  staleRecords: Acknowledgement[];
  /** Records whose result id is not among the results (the result is gone, or was never produced): listed, never dropped. */
  orphanRecords: Acknowledgement[];
  /** Checks that did not run, with the reason (never reported as passed; they do not block). */
  notRun: Array<{ ruleId: string; reason: string }>;
  /** F2: the tick that both High checks did not run. */
  notRunTick: NotRunTick;
};

/** F2: the two High checks whose not running needs the analyst's tick (unmatched holdings; IRR reconciliation). */
export const F2_CHECKS: readonly string[] = Object.freeze(['validate.unmatched-above-5pct', 'validate.irr-not-reconciled']);

/** The analyst's tick that both F2 checks did not run: which checks, over which reasons (fingerprint), and when. No person. */
export type NotRunAcknowledgement = { ruleIds: string[]; fingerprint: string; acknowledgedAt: string };

export type NotRunTick = {
  /** Both F2 checks did not run (only one: false, default awaiting the owner). */
  needed: boolean;
  /** The F2 checks that did not run, with their reasons (both when `needed`). */
  checks: Array<{ ruleId: string; reason: string }>;
  /** `notRunFingerprintOf(checks)` when needed, else null. */
  fingerprint: string | null;
  /** The record given, when it matches the checks and reasons now: the tick stands. */
  record: NotRunAcknowledgement | null;
  /** The record given, when it no longer matches (a reason changed, or no tick is needed now): it does not count. */
  staleRecord: NotRunAcknowledgement | null;
};

const NO_TICK: NotRunTick = Object.freeze({ needed: false, checks: [], fingerprint: null, record: null, staleRecord: null }) as NotRunTick;

/** FNV-1a, 64 bit, in hexadecimal: a stable text hash that needs no platform API. */
function fnv1a64(text: string): string {
  let h = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  const mask = 0xffffffffffffffffn;
  for (let i = 0; i < text.length; i += 1) {
    h ^= BigInt(text.charCodeAt(i));
    h = (h * prime) & mask;
  }
  return h.toString(16).padStart(16, '0');
}

/** Keys sorted at every level, so the same result always gives the same text. */
function canonical(x: unknown): string {
  if (Array.isArray(x)) return `[${x.map(canonical).join(',')}]`;
  if (x !== null && typeof x === 'object') {
    const o = x as Record<string, unknown>;
    return `{${Object.keys(o).sort().map((k) => `${JSON.stringify(k)}:${canonical(o[k])}`).join(',')}}`;
  }
  return JSON.stringify(x) ?? 'null';
}

/**
 * The fingerprint of a result: its id, rule, severity, scope, count, message and the computed sums it carries (`figures`,
 * whole rupees for money; absent on results that carry none). The message only shows a rounded share, so the sums are
 * what makes a change in the money need a new acknowledgement.
 */
export function fingerprintOf(r: ValidationResult & { figures?: Readonly<Record<string, string>> }): string {
  return fnv1a64(canonical({ id: r.id, ruleId: r.ruleId, severity: r.severity, scope: r.scope, count: r.count ?? null, message: r.message, figures: r.figures ?? null }));
}

/** The fingerprint of the F2 checks that did not run and their reasons, in the order of F2_CHECKS. */
export function notRunFingerprintOf(checks: ReadonlyArray<{ ruleId: string; reason: string }>): string {
  const ordered = F2_CHECKS.map((id) => checks.find((c) => c.ruleId === id)).filter((c) => c !== undefined);
  return fnv1a64(canonical({ f2: ordered.map((c) => ({ ruleId: c.ruleId, reason: c.reason })) }));
}

/** The analyst's tick over a gate that needs it, to be stored by the caller; null when no tick is needed. */
export function acknowledgeNotRun(gate: SeverityGate, at: string): NotRunAcknowledgement | null {
  const t = gate.notRunTick;
  if (!t.needed || t.fingerprint === null) return null;
  return { ruleIds: t.checks.map((c) => c.ruleId), fingerprint: t.fingerprint, acknowledgedAt: at };
}

/** The acknowledgement record for a result, to be stored by the caller. `at` is given by the caller. */
export function acknowledge(r: ValidationResult, at: string): Acknowledgement {
  return { resultId: r.id, fingerprint: fingerprintOf(r), acknowledgedAt: at };
}

export function severityGate(results: readonly ValidationResult[], records: readonly Acknowledgement[] = []): SeverityGate {
  const gate: SeverityGate = {
    state: 'clear', canProduce: true, blocking: [], awaitingAcknowledgement: [], acknowledged: [],
    warnings: [], information: [], staleRecords: [], orphanRecords: [], notRun: [], notRunTick: NO_TICK,
  };
  for (const r of results) {
    if (r.severity === 'High') {
      const fp = fingerprintOf(r);
      const record = records.find((k) => k.resultId === r.id && k.fingerprint === fp);
      if (record) gate.acknowledged.push({ result: r, record });
      else gate.awaitingAcknowledgement.push(r);
      continue;
    }
    if (r.status === 'resolved') continue;
    if (r.severity === 'Blocking') gate.blocking.push(r);
    else if (r.severity === 'Warning') gate.warnings.push(r);
    else gate.information.push(r);
  }
  for (const k of records) {
    const r = results.find((x) => x.id === k.resultId);
    if (!r) gate.orphanRecords.push(k);
    if (r && r.severity === 'High' && k.fingerprint !== fingerprintOf(r)) gate.staleRecords.push(k);
  }
  gate.canProduce = gate.blocking.length === 0 && gate.awaitingAcknowledgement.length === 0;
  gate.state = gate.blocking.length > 0 ? 'blocked'
    : gate.awaitingAcknowledgement.length > 0 ? 'needs-acknowledgement'
      : gate.warnings.length > 0 ? 'warnings-only' : 'clear';
  return gate;
}

/**
 * The gate over catalogue outcomes: their results, and the checks that did not run listed beside them. `notRunRecord` is
 * the analyst's F2 tick, if any: it counts only while both F2 checks did not run for the reasons it was made over.
 */
export function severityGateOf(outcomes: readonly CheckOutcome[], records: readonly Acknowledgement[] = [], extra: readonly ValidationResult[] = [],
  notRunRecord: NotRunAcknowledgement | null = null): SeverityGate {
  const gate = severityGate([...extra, ...outcomes.flatMap((o) => o.results)], records);
  gate.notRun = outcomes.filter((o) => o.status === 'not-run').map((o) => ({ ruleId: o.ruleId, reason: o.reason ?? 'no reason given' }));
  const checks = gate.notRun.filter((n) => F2_CHECKS.includes(n.ruleId));
  // F2: both not run. Only one not run is not covered by the ruling: no tick (default awaiting the owner).
  const needed = F2_CHECKS.every((id) => checks.some((c) => c.ruleId === id));
  const fingerprint = needed ? notRunFingerprintOf(checks) : null;
  const stands = notRunRecord !== null && needed && notRunRecord.fingerprint === fingerprint;
  gate.notRunTick = {
    needed, checks: needed ? checks : [], fingerprint,
    record: stands ? notRunRecord : null,
    staleRecord: notRunRecord !== null && !stands ? notRunRecord : null,
  };
  if (needed && !stands) {
    gate.canProduce = false;
    if (gate.state !== 'blocked') gate.state = 'needs-acknowledgement';
  }
  return gate;
}
