// The evidence fingerprint of an observation (contract I-34; rule bank §1: an observation's id ends with it, and an
// analyst's edit goes stale when it changes). Pure and synchronous, the same in the browser and in Node.
//
// The fingerprint is FNV-1a 64-bit (engine/ids.ts) of a canonical text of the evidence list, in the rule's order: each
// line as [metric, value, unit, source, asOf, coverage or null], written by JSON.stringify, which writes a number the
// same way on every platform and in every time zone (no date is ever parsed here: asOf stays the ISO text it came as).
// A number keeps its type ("1" is not 1), -0 reads as 0, and a number that is not finite is refused.

import type { Evidence, EvidenceFingerprint } from '../model/observation.ts';
import { fnv1a64 } from '../engine/ids.ts';

/** The version prefix: a change of the canonical text or of the hash gets a new one. */
export const FINGERPRINT_PREFIX = 'fp1_';

/** The canonical text of an evidence list. Throws on a number that is not finite or a coverage outside 0 to 1. */
export function canonicalEvidence(evidence: readonly Evidence[]): string {
  return JSON.stringify(evidence.map((e) => {
    if (typeof e.value === 'number' && !Number.isFinite(e.value)) {
      throw new RangeError(`evidence ${e.metric}: a number must be finite (got ${String(e.value)})`);
    }
    if (e.coverage !== undefined && !(e.coverage >= 0 && e.coverage <= 1)) {
      throw new RangeError(`evidence ${e.metric}: coverage must lie in 0 to 1 (got ${String(e.coverage)})`);
    }
    return [e.metric, e.value, e.unit, e.source, e.asOf, e.coverage ?? null];
  }));
}

/** The fingerprint of an evidence list: 'fp1_' and 16 hex digits. */
export function evidenceFingerprint(evidence: readonly Evidence[]): EvidenceFingerprint {
  return `${FINGERPRINT_PREFIX}${fnv1a64(canonicalEvidence(evidence))}`;
}

/**
 * The fingerprint of one observation: its evidence's alone without a subject; with a subject, the canonical evidence
 * text and the subject hashed together (a two-element line, which no six-element evidence line can equal).
 */
export function observationFingerprint(evidence: readonly Evidence[], subject?: string): EvidenceFingerprint {
  if (subject === undefined) return evidenceFingerprint(evidence);
  const lines = JSON.parse(canonicalEvidence(evidence)) as unknown[];
  return `${FINGERPRINT_PREFIX}${fnv1a64(JSON.stringify([...lines, ['subject', subject]]))}`;
}
