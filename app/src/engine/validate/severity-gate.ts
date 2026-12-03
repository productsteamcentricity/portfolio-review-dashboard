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
};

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

/** The acknowledgement record for a result, to be stored by the caller. `at` is given by the caller. */
export function acknowledge(r: ValidationResult, at: string): Acknowledgement {
  return { resultId: r.id, fingerprint: fingerprintOf(r), acknowledgedAt: at };
}

export function severityGate(results: readonly ValidationResult[], records: readonly Acknowledgement[] = []): SeverityGate {
  const gate: SeverityGate = {
    state: 'clear', canProduce: true, blocking: [], awaitingAcknowledgement: [], acknowledged: [],
    warnings: [], information: [], staleRecords: [], orphanRecords: [], notRun: [],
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

/** The gate over catalogue outcomes: their results, and the checks that did not run listed beside them. */
export function severityGateOf(outcomes: readonly CheckOutcome[], records: readonly Acknowledgement[] = [], extra: readonly ValidationResult[] = []): SeverityGate {
  const gate = severityGate([...extra, ...outcomes.flatMap((o) => o.results)], records);
  gate.notRun = outcomes.filter((o) => o.status === 'not-run').map((o) => ({ ruleId: o.ruleId, reason: o.reason ?? 'no reason given' }));
  return gate;
}
