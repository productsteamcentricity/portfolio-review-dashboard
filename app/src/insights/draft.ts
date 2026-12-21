// One shape for the part-2 tests' findings (W-199): a DraftFinding from its subjects, value, figures and evidence, so every
// test fills the same fields the same way. A positive ("what is right") is a finding of severity 'positive' with the same
// evidence, never a default: it is only made when its test was evaluated and its figure supports it.

import type { Evidence, ObservationSeverity } from '../model/observation.ts';
import type { DraftFinding, EvidenceClass, EvidenceRows, Guard } from './finding.ts';
import { clean } from './shared.ts';

export const noRows = (): EvidenceRows => ({ funds: [], pairs: [], companies: [], holdings: [] });

export function draft<F>(p: {
  subjects: string[]; valueCr: number; bookCr: number; severity: ObservationSeverity; material: boolean;
  cls: { cls: EvidenceClass; why: string[] }; coverage: number; figures: F; evidence: Evidence[];
  rows?: Partial<EvidenceRows>; guards?: Guard[];
}): DraftFinding {
  return {
    subjects: p.subjects, affectedValueCr: clean(p.valueCr), affectedShare: clean(Math.min(1, Math.max(0, p.valueCr / p.bookCr))),
    severity: p.severity, material: p.material, evidenceClass: p.cls.cls, classWhy: p.cls.why,
    coverage: clean(Math.max(0, Math.min(1, p.coverage))), figures: p.figures as unknown as Record<string, unknown>, evidence: p.evidence,
    rows: { ...noRows(), ...p.rows }, guards: p.guards ?? [],
  };
}

/** A positive is only stated on evidence of class high or moderate. */
export const positiveAllowed = (cls: EvidenceClass): boolean => cls !== 'data-limited';
