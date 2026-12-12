// A35 (M5): a synthetic observation run for the C-07, C-13 and C-14 tests: made-up rules and figures, no client data. A
// Composition is built by hand in the composer's shape (observations/compose.ts) and laid out by the real view-model
// (views/observations-vm.ts observationsVM), so the stale rule and the lint are section 3's own.

import type { Observation, ObservationDriver, ObservationSeverity, SwotQuadrant } from '../../../app/src/model/observation.ts';
import type { ComposedObservation, Composition } from '../../../app/src/observations/compose.ts';
import { CARD_NOTES_FILL } from '../../../app/src/observations/rules/index.ts';
import { editKeyOf, observationsVM, type ObservationEdit, type ObservationsVM } from '../../../app/src/views/observations-vm.ts';

export type Spec = {
  ruleId: string;
  driver?: ObservationDriver;
  severity?: ObservationSeverity;
  subject?: string;
  text?: string | null;
  pointers?: Partial<Record<SwotQuadrant, string>>;
  swot?: SwotQuadrant[];
  fingerprint?: string;
  /** W-66b B2: the observation's data quality. */
  status?: Observation['dataQuality']['status'];
  notes?: string[];
  /** W-115a1: the rule's card-only lines (its CARD_NOTES_FILL fill, as div-08.ts writes it), which the deck prints. */
  cardNotes?: string[];
};

export function composed(s: Spec, k: number): ComposedObservation {
  const fp = (s.fingerprint ?? `fp1_${String(k).padStart(16, '0')}`) as Observation['fingerprint'];
  const o: Observation = {
    id: `${s.ruleId}@1:family:${fp}`, ruleId: s.ruleId, ruleVersion: 1, family: 'test', mode: 'RO', section: 'concentration',
    severity: s.severity ?? 'attention', driver: s.driver ?? 'risk', swot: s.swot ?? (s.pointers ? Object.keys(s.pointers) as SwotQuadrant[] : []),
    ...(s.subject ? { subject: s.subject } : {}), affectedShare: 0.5, evidence: [], fingerprint: fp, thresholds: { version: 1, values: {} },
    dataQuality: { status: s.status ?? 'OK', notes: s.notes ?? [] },
    ...(s.cardNotes ? { fills: { [CARD_NOTES_FILL]: s.cardNotes.join(String.fromCharCode(10)) } } : {}),
  };
  const text = s.text === null ? null : s.text ?? `Made up finding number ${k + 1} of rule ${s.ruleId} on the synthetic book.`;
  return {
    observation: o, materiality: 50 - k,
    text: text === null ? null : { parts: { evidence: '', diagnosis: text, implication: '' }, full: text },
    pointers: s.pointers ?? {}, lint: [],
  };
}

export function composition(specs: readonly Spec[], over: Partial<Composition> = {}): Composition {
  const shown = specs.map(composed);
  const QUADS: SwotQuadrant[] = ['S', 'W', 'O', 'T'];
  const swot = Object.fromEntries(QUADS.map((q) => {
    const pointers = shown.filter((c) => c.pointers[q] !== undefined).slice(0, 4).map((c) => ({ observationId: c.observation.id, text: c.pointers[q]! }));
    return [q, { pointers, empty: pointers.length === 0 }];
  })) as unknown as Composition['swot'];
  return {
    scopeKey: 'family', mode: 'RO', asOf: '2026-09-30', shown, suppressed: [],
    narrative: { slide: [], overflow: [], slideMax: 8, slideMin: 6, belowSlideMin: false },
    swot, qualifiers: shown.filter((c) => c.observation.driver === 'none'), lint: [], problems: [], notFired: [],
    ...over,
  };
}

/** An analyst edit of the k-th observation; `stale` makes it on another fingerprint than the observation's. */
export function editOf(c: Composition, k: number, text: string, stale = false): ObservationEdit {
  const o = c.shown[k]!.observation;
  return { key: editKeyOf(o, c.scopeKey), scopeKey: c.scopeKey, ruleId: o.ruleId, fingerprint: stale ? 'fp1_ffffffffffffffff' : o.fingerprint, textGenerated: c.shown[k]!.text!.full, text, editedAt: '2026-10-01T10:00:00.000Z' };
}

export function vmOf(c: Composition, edits: readonly ObservationEdit[] = []): ObservationsVM {
  return observationsVM(c, Object.fromEntries(edits.map((e) => [e.key, e])), []);
}
