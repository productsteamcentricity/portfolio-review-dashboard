// An analyst's edit of an observation (FRAMEWORK c item 7; the owner's section 14): it replaces the paragraph and keeps
// the finding ids and the evidence fingerprint. The record is the observation framework's own (views/observations-vm.ts
// ObservationEdit: key, scope, rule, the fingerprint it was made on, the text it replaced, the text, when). An edit whose
// evidence has changed since is kept and marked stale, never dropped; its text is linted and reported, never set aside.

import type { ObservationEdit } from '../../views/observations-vm.ts';
import type { Observation } from './compose.ts';
import { lintSentence, sentencesOf, type LanguageLintFinding } from './lint.ts';

export type EditedObservation = Observation & {
  edit: { text: string; textGenerated: string; editedAt: string; stale: boolean; lint: LanguageLintFinding[] } | null;
};

/** The edit record for a new text on an observation (the caller supplies the time: no clock here). */
export function makeEdit(o: Observation, scopeKey: string, text: string, editedAt: string): ObservationEdit {
  return { key: o.key, scopeKey, ruleId: o.testId, fingerprint: o.fingerprint, textGenerated: o.paragraphs.join('\n\n'), text, editedAt };
}

/** The observation with its edit applied, if one is kept under its key. Stale when the evidence fingerprint differs now. */
export function applyEdit(o: Observation, edits: Readonly<Record<string, ObservationEdit>>): EditedObservation {
  const e = edits[o.key];
  if (!e) return { ...o, edit: null };
  const lint = sentencesOf(e.text).flatMap((s) => lintSentence(s, { names: o.names }));
  return {
    ...o, paragraphs: [e.text],
    edit: { text: e.text, textGenerated: e.textGenerated, editedAt: e.editedAt, stale: e.fingerprint !== o.fingerprint, lint },
  };
}
