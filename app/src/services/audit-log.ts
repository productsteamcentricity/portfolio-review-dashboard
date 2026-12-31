// The audit log (architecture §16; DATA_DICTIONARY §5.14; parity row E-135): entries for validation decisions, edits,
// exports and the build. Entries carry counts, hashes and decisions only, never client or family names, instrument
// names, folio numbers, amounts or sheet names. The log is exported in the workbook's Audit Log sheet and never sent
// anywhere. Pure functions: the time comes from the injected clock.

import type { AuditEntry } from '../model/audit.ts';
import type { ValidationResult } from '../model/validation.ts';
import type { BuildStamp } from '../model/review.ts';
import type { Clock } from './clock.ts';
import type { ObservationMode } from '../model/observation.ts';
import type { ScenarioAction } from '../model/scenario.ts';
import { formatDay } from '../engine/dates.ts';
import { fnv1a64 } from '../engine/ids.ts';

/** What an exported file name records in place of the family label (D-039). */
export const FAMILY_LABEL_PLACEHOLDER = '<family label>';

/** The log with one entry appended, numbered after the last one. The input is not changed. */
export function appendAudit(log: readonly AuditEntry[], e: Omit<AuditEntry, 'id'>): AuditEntry[] {
  return [...log, { ...e, id: `audit:${log.length + 1}` }];
}

/** Copies of the entries numbered audit:1, audit:2 and so on, in order (as the base-file reader numbers them). */
export function renumberAudit(entries: ReadonlyArray<Omit<AuditEntry, 'id'> & { id?: string }>): AuditEntry[] {
  return entries.map((e, i) => ({ ...e, id: `audit:${i + 1}` }));
}

/** The analyst acknowledged a High result: its rule, id, severity and count, never its message text. */
export function auditValidationDecision(now: Clock, r: ValidationResult, decision: 'acknowledged'): Omit<AuditEntry, 'id'> {
  const out: Omit<AuditEntry, 'id'> = {
    at: now(),
    kind: 'validation-decision',
    summary: `The analyst acknowledged a ${r.severity} result${r.decision ? ` (${r.decision})` : ''}.`,
    detail: {
      ruleId: r.ruleId,
      resultId: r.id,
      severity: r.severity,
      decision,
      reference: r.decision ?? null,
      count: r.count ?? null,
    },
  };
  if (r.scope.kind !== 'holdings') out.sourceId = r.scope.sourceId;
  return out;
}

/**
 * M13, F2 (the owner, 4 Dec 2026, "Analyst acknowledges"): the analyst ticked that both High checks of catalogue 1 did not
 * run. The rule ids, how many, and the fingerprint over the checks' reasons; never a person, an instrument or a message.
 */
export function auditNotRunAcknowledged(now: Clock, rec: { ruleIds: readonly string[]; fingerprint: string }): Omit<AuditEntry, 'id'> {
  return {
    at: now(),
    kind: 'validation-decision',
    summary: `The analyst acknowledged that ${rec.ruleIds.length} High checks did not run.`,
    detail: { decision: 'acknowledged-not-run', ruleIds: rec.ruleIds.join(' '), count: rec.ruleIds.length, fingerprint: rec.fingerprint },
  };
}

/**
 * CR-0056: the valuation date behind the figures computed from the base file's purchase rows, where the file states none. It speaks of the
 * holdings on several rows that state different returns or benchmark returns; each is in exactly one count: given one figure with the date
 * inferred from the rows (`toInferred`) or the as-on date (`toAsOn`), or its rows listed one by one (`listed`). Null when there is none.
 */
export function auditRowsDate(now: Clock, e: { implied: number | 'several' | null; computed: number; listed: number; sourceId: string }): Omit<AuditEntry, 'id'> | null {
  const holdings = e.computed + e.listed;
  if (holdings === 0) return null;
  const inferred = typeof e.implied === 'number';
  const was = (k: number): string => `${k} ${k === 1 ? 'was' : 'were'}`;
  const date = inferred ? `The valuation date ${formatDay(e.implied as number)} was inferred from the base file's purchase rows.`
    : `The valuation date could not be inferred from the base file's purchase rows${e.implied === 'several' ? ', which imply more than one' : ''}.`;
  const what = [
    e.computed > 0 ? `${was(e.computed)} given one figure, computed to ${inferred ? 'that date' : 'the as-on date'} where the rows differ` : '', e.listed > 0 ? `${was(e.listed)} listed row by row` : '',
  ].filter((x) => x !== '').join(' and ');
  return {
    at: now(), kind: 'validation-decision',
    summary: `${date} Of ${holdings} ${holdings === 1 ? 'holding' : 'holdings'} on several rows with different returns or benchmark returns, ${what}. An IRR file's transactions come first where a holding has them.`,
    detail: { decision: 'rows-valuation-date', impliedDay: e.implied, holdings, toInferred: inferred ? e.computed : 0, toAsOn: inferred ? 0 : e.computed, listed: e.listed },
    sourceId: e.sourceId,
  };
}

const EDIT_SUMMARY: Record<'family-label' | 'client-labels' | 'as-on', (n: number) => string> = {
  'family-label': () => 'The analyst set the family label.',
  'client-labels': (n) => `The analyst set ${n} client ${n === 1 ? 'label' : 'labels'}.`,
  'as-on': () => 'The as-on date was set (filled in on accepting the file, or typed by the analyst).',
};

/** An edit by the analyst: which field and how many values, never the values themselves. */
export function auditEdit(now: Clock, field: 'family-label' | 'client-labels' | 'as-on', count: number): Omit<AuditEntry, 'id'> {
  return { at: now(), kind: 'edit', summary: EDIT_SUMMARY[field](count), detail: { field, count } };
}

/** CR-0075: a misspelt fund name of the file confirmed as a fund of the lists, or taken back: how many holdings it names, never the name. */
export function auditFundName(now: Clock, e: { action: 'confirmed' | 'taken-back'; holdings: number }): Omit<AuditEntry, 'id'> {
  const of = `${e.holdings} ${e.holdings === 1 ? 'holding' : 'holdings'}`;
  return {
    at: now(), kind: 'edit',
    summary: e.action === 'confirmed' ? `The analyst confirmed the fund of a misspelt name (${of}).` : `The analyst took back a confirmed fund name (${of}).`,
    detail: { field: 'fund-name', action: e.action, count: e.holdings },
  };
}

/** W-132: a committed change of the analyst's rebalancing plan; CR-0073: the plan saved to a file, and a saved plan loaded. */
export type PlanEditAction = 'row-added' | 'row-changed' | 'row-removed' | 'cash-on' | 'cash-off' | 'saved' | 'loaded';

/**
 * W-132: the summaries of a plan edit. The ticket's words, a default awaiting the Moderator's wording (they are in no
 * decision yet).
 */
const PLAN_SUMMARY: Record<PlanEditAction, (row: number | null, word: ScenarioAction | null) => string> = {
  'row-added': (n, w) => `Rebalancing plan: row ${n} added${w ? ` (${w})` : ''}.`,
  'row-changed': (n) => `Rebalancing plan: row ${n} changed.`,
  'row-removed': (n) => `Rebalancing plan: row ${n} removed.`,
  'cash-on': () => 'Rebalancing plan: the unallocated balance is kept as cash.',
  'cash-off': () => 'Rebalancing plan: the unallocated balance is no longer kept as cash.',
  saved: () => 'Rebalancing plan: saved to a file on the analyst\'s computer.',
  loaded: () => 'Rebalancing plan: a saved plan loaded in place of the rows before.',
};

/**
 * W-132: an edit of the analyst's rebalancing plan: what was done, the row's position (1 = first, at the time of the edit;
 * null for the cash tick), how many rows the plan has after it, and the row's action word. Positions and counts only:
 * never a fund name, a client name or an amount (model/audit.ts). These entries are kept apart from the review's audit
 * and reach an exported file only in the With Rebalancing mode: the Moderator's decision under the owner's delegation of
 * 10 Dec 2026, he can overturn it (D68 M7). W-136 (D94 (4), same form; V-134b F4): a row's entry also carries the row's
 * own id `rowId` ('row:<n>', never reused; neither a name nor an amount), so "row 1 changed" after "row 1 removed" can be
 * told apart; the summaries stay as D90. A cash entry has none.
 */
export function auditPlanEdit(
  now: Clock, e: { action: PlanEditAction; row?: number; rows: number; actionWord?: ScenarioAction; rowId?: string },
): Omit<AuditEntry, 'id'> {
  const row = e.row ?? null;
  const word = e.actionWord ?? null;
  return {
    at: now(),
    kind: 'edit',
    summary: PLAN_SUMMARY[e.action](row, word),
    detail: { field: 'rebalancing-plan', action: e.action, row, rows: e.rows, actionWord: word, ...(e.rowId !== undefined ? { rowId: e.rowId } : {}) },
  };
}

const MODE_TEXT: Record<ObservationMode, string> = { RO: 'Portfolio Review Only', RB: 'Portfolio Review with Rebalancing' };

/** A switch of the review mode (architecture §11 "Switching": recorded in the audit log; it never changes the review). */
export function auditModeSwitch(now: Clock, from: ObservationMode, to: ObservationMode): Omit<AuditEntry, 'id'> {
  return { at: now(), kind: 'mode-switch', summary: `The review mode was switched from ${MODE_TEXT[from]} to ${MODE_TEXT[to]}.`, detail: { from, to } };
}

/**
 * An analyst's edit of an observation's text (architecture §10 "Every edit is an audit entry"; A28): the rule, edited or
 * reverted, and the text before and after as FNV-1a 64-bit hashes with their lengths. Never the text itself: an observation
 * names funds, houses and companies, which an entry never carries; and never a person.
 */
export function auditObservationEdit(
  now: Clock, e: { ruleId: string; action: 'edited' | 'reverted'; before: string; after: string },
): Omit<AuditEntry, 'id'> {
  return {
    at: now(),
    kind: 'edit',
    summary: `The analyst ${e.action === 'edited' ? 'edited' : 'reverted'} the text of a ${e.ruleId} observation.`,
    detail: {
      field: 'observation-text', ruleId: e.ruleId, action: e.action,
      beforeHash: fnv1a64(e.before), afterHash: fnv1a64(e.after), beforeChars: e.before.length, afterChars: e.after.length,
    },
  };
}

/**
 * The file name with the family label taken out. File names start with a slug of the label (views/labels.ts), so
 * the label and its usual slug forms are replaced where the name starts with them; elsewhere the label is replaced
 * as written, as a whole word. Matching ignores letter case.
 */
export function redactFamilyLabel(fileName: string, familyLabel: string): string {
  const label = familyLabel.trim();
  if (label === '') return fileName;
  const forms = new Set<string>([
    label,
    label.replace(/\s+/g, '_'),
    label.replace(/\s+/g, '-'),
    label.replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, ''),
    label.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, ''),
    label.replace(/[^A-Za-z0-9]+/g, ''),
  ]);
  const sorted = [...forms].filter((f) => f !== '').sort((a, b) => b.length - a.length);
  const lower = fileName.toLowerCase();
  const word = (c: string | undefined): boolean => c !== undefined && /[\p{L}\p{N}]/u.test(c);
  for (const f of sorted) {
    if (lower.startsWith(f.toLowerCase()) && !word(fileName[f.length])) return FAMILY_LABEL_PLACEHOLDER + fileName.slice(f.length);
  }
  const target = label.toLowerCase();
  for (let at = lower.indexOf(target); at >= 0; at = lower.indexOf(target, at + 1)) {
    if (!word(fileName[at - 1]) && !word(fileName[at + label.length])) {
      return fileName.slice(0, at) + FAMILY_LABEL_PLACEHOLDER + fileName.slice(at + label.length);
    }
  }
  return fileName;
}

/** An exported deck or workbook: its kind, SHA-256 and size, and its file name with the family label taken out. */
export function auditExport(
  now: Clock,
  e: { kind: 'pptx' | 'xlsx'; fileName: string; familyLabel: string; sha256: string; bytes: number },
): Omit<AuditEntry, 'id'> {
  return {
    at: now(),
    kind: 'export',
    summary: `A ${e.kind === 'pptx' ? 'PowerPoint deck' : 'workbook'} was exported.`,
    detail: { kind: e.kind, fileName: redactFamilyLabel(e.fileName, e.familyLabel), sha256: e.sha256, bytes: e.bytes },
  };
}

/** The build the review was computed by: its id, channel and the vendored libraries with their hashes. */
export function auditBuild(now: Clock, b: BuildStamp): Omit<AuditEntry, 'id'> {
  const detail: AuditEntry['detail'] = { buildId: b.buildId, channel: b.channel, libraries: b.libraries.length };
  for (const lib of b.libraries) detail[`library ${lib.name}`] = `${lib.version} ${lib.sha256 ?? 'no hash'}`;
  return { at: now(), kind: 'build', summary: `Computed by build ${b.buildId} (${b.channel} channel).`, detail };
}

/**
 * Which entries contain one of the forbidden texts (client and family labels, instrument names, folio numbers),
 * ignoring letter case: one line per hit, "audit:3 holds \"...\"". Empty when nothing leaks.
 */
export function auditNameLeaks(entries: readonly AuditEntry[], forbidden: readonly string[]): string[] {
  const terms = forbidden.map((t) => t.trim()).filter((t) => t !== '');
  const hits: string[] = [];
  for (const e of entries) {
    const parts = [e.summary, e.sourceId ?? ''];
    for (const [k, v] of Object.entries(e.detail)) parts.push(k, String(v));
    const text = parts.join('\n').toLowerCase();
    for (const t of terms) if (text.includes(t.toLowerCase())) hits.push(`${e.id} holds "${t}"`);
  }
  return hits;
}
