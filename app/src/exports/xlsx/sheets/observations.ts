// Observations (architecture §14 sheet 6, "rule id, evidence values, generated text, edited text"; rule bank §1.1; parity row
// E-86; ticket W-89): the observations of section 3 for the FAMILY scope, with the text slide C-13 prints for that scope. One
// table, no merged cells, every cell a string (an inline string, never a formula; the writer adds quotePrefix to a text that
// starts with = + - @), frozen header row, autofilter.
//
// Nothing here composes, re-words or judges a text: every sentence is the slide's or the screen's own function's
// (C-13-observations-narrative.ts deckTextOf, setAsideSentences, withheldSentence, leftOutSentence, dataQualityText,
// observationLead; views/observations-vm.ts noObservationLine, DRIVER_HEADING; upload-marks.ts), run on the same view-model
// the deck and section 3 run (deck-picker-vm.ts deckObservationsOf: compositionFor, then observationsVM with the store's mode
// and edits), made XML-safe once as renderC13 does (xmlSafeCopy), so the sheet, the slide and the screen cannot disagree:
//   - a current analyst edit (not stale, lint clean) is the Slide Text; a stale or lint-failing edit is set aside, the
//     generated text is the Slide Text, and the row's Note is the slide's set-aside sentence;
//   - a withheld part (the no-advice guard) is never in the text; the Evidence cell shows it as the screen does, and when the
//     edit does not print, the Note is the slide's withheld sentence;
//   - a card the slide leaves out (no text, or a text failing the deck lint) is no row; one closing Note row counts it.
//
// DEFAULTS AWAITING THE OWNER (ticket W-89 and its check; none of these is a ruling of the owner):
//   - the columns beyond the document's four (Rule ID, Evidence, Generated Text, Edited Text): Row, Subject, Group, Severity,
//     Data Quality, Slide Text, Note; the label of a Note row (scope, upload) in the Subject column;
//   - the scope: W-118b2 (D19: the Moderator's decision under the owner's delegation of 10 Dec 2026, he can overturn it; it
//     carries out the owner's ruling of 7 Dec 2026 that exports follow the scope picked on screen): the scope picked on the page
//     (DeckInputs.scopeKey); the family's sheet is as before. At another scope the composition is the scope's own or none:
//     compositionFor falls back to the first scope for a key the look-through lacks, so that case is the scope's Note row
//     (equity-analytics.ts scopeOf), never another scope's observations (ticket check 10, W-118b2 amendment 1);
//   - qualifiers (driver none) are left out, as C-13 leaves them out, and counted in the closing Note row with the reason
//     QUALIFIER_LEFT_OUT; suppressed observations and edits whose observation is not shown (section 3's "Suppressed" and
//     "Edits whose observation is not shown now") are not on the sheet;
//   - the rules that could not be evaluated (outcome 'not evaluated' or 'error', the ones noObservationLine counts) are listed as
//     "Not evaluated" rows, so the screen's empty sentence ("listed below") stays true here; silent, not applicable and not
//     tested rules are not listed;
//   - the word "this sheet" in the left-out sentence; the sentence naming a text cut at Excel's cell limit (CUT_NOTE).

import type { CellSpec, SheetSpec, StyleSpec } from '../spec.ts';
import type { ObservationCard, ObservationsVM } from '../../../views/observations-vm.ts';
import type { DeckInputs } from '../../../views/deck-picker-vm.ts';
import type { LookthroughExport } from './equity-analytics.ts';
import { strCell } from '../spec.ts';
import { SHEETS } from '../sheet-names.ts';
import { MAX_CELL_TEXT } from '../xml.ts';
import { FAMILY_SCOPE_KEY, scopeNoteOf, scopeOf, type LtLine } from './equity-analytics.ts';
import { compositionFor, indexStateOf, noObservationLine } from '../../../views/observations-vm.ts';
import { deckGlanceOf, deckObservationsOf, deckScopeOf, deckSwotOf } from '../../../views/deck-picker-vm.ts';
import type { GlanceVM, SwotVM } from '../../../views/swot-vm.ts';
import { boxLines, SWOT_QUADRANTS, SWOT_TITLE } from '../../../observations/swot.ts';
import { GLANCE_BLOCK, GLANCE_HEADINGS, GLANCE_TITLE } from '../../../observations/glance.ts';
import { dayToIso } from '../../../engine/dates.ts';
import {
  dataQualityText, deckTextOf, hasWithheld, leftOutSentence, observationLead, setAsideSentences, withheldSentence,
} from '../../pptx/components/C-13-observations-narrative.ts';
import { xmlSafeCopy } from '../../pptx/components/C-21-holdings-sheet.ts';
import { observationUploadDetails, readsLookthrough, scopeUploadItems, UPLOAD_NOTE_ROW, uploadNotes } from '../../upload-marks.ts';
import { RULES } from '../../../observations/rules/index.ts';
import { formatIndian } from '../../../views/format.ts';
import { deckWords, withoutRepeats } from '../../../commentary/observations.ts'; // CR-0041

/**
 * What the workbook writes the sheet from: the family scope's view-model as section 3 and the deck run it, the screen's own lead
 * when the look-through is missing or failed (compositionFor's `lead`, which deckObservationsOf drops), and the scope's words;
 * or why the rules are not run (no as-on date).
 */
export type ObservationsExport = { scopeLabel: string } & ({ vm: ObservationsVM; lead: string | null; swot?: SwotVM | null; glance?: GlanceVM | null } | { why: string });

/** The scope of the family's sheet. */
export const OBSERVATIONS_SCOPE_KEY = FAMILY_SCOPE_KEY;

/** The sheet's input from the store's deck inputs (ui/store.ts deckInputsOf), for the scope picked on the page (W-118b2). */
export function workbookObservationsOf(inp: DeckInputs): ObservationsExport {
  const key = inp.scopeKey;
  const scopeLabel = deckScopeOf({ ...inp, scopeKey: key }).label;
  if (key !== OBSERVATIONS_SCOPE_KEY) {
    // amendment 1: the scope's own look-through or the reason there is none, never compositionFor's fall-back to scopes[0]
    const got = scopeOf({ result: inp.lookthrough, error: inp.lookthroughError }, key, 'Observations');
    if ('note' in got) return { scopeLabel, why: whyOf(got.note) };
  }
  const o = deckObservationsOf(inp, key);
  if ('why' in o) return { scopeLabel, why: o.why };
  const asOn = inp.review.asOn;
  // The same arguments as deckObservationsOf (deck-picker-vm.ts); compositionFor is memoised, so this is the same run.
  const { lead } = asOn.kind === 'value'
    ? compositionFor(
      { result: inp.lookthrough, error: inp.lookthroughError }, key, 'RO', dayToIso(asOn.v), // W-177: ruling 32, facts only
      { performance: inp.performance, holdings: inp.review.holdings }, indexStateOf(inp.indexProxies, inp.review.holdings),
    )
    : { lead: null };
  return { scopeLabel, vm: o.vm, lead, swot: deckSwotOf(inp, key), glance: deckGlanceOf(inp, key, new Set(o.composition.shown.map((c) => c.observation.ruleId))) }; // W-185: the SWOT block under the observations
}

const whyOf = (l: LtLine): string => (l.notes ?? []).join(' ');

export const OBSERVATIONS_HEADERS = {
  row: 'Row', ruleId: 'Rule ID', subject: 'Subject', group: 'Group', severity: 'Severity', quality: 'Data Quality',
  evidence: 'Evidence', generated: 'Generated Text', edited: 'Edited Text', slide: 'Slide Text', note: 'Note',
} as const;
type Col = keyof typeof OBSERVATIONS_HEADERS;
const COLS: readonly Col[] = ['row', 'ruleId', 'subject', 'group', 'severity', 'quality', 'evidence', 'generated', 'edited', 'slide', 'note'];

/** The Row column's words. */
export const ROW_NOTE = 'Note';
export const ROW_OBSERVATION = 'Observation';
export const ROW_NOT_EVALUATED = 'Not evaluated';
/** W-185: the Row column of the SWOT block (default awaiting the owner). */
export const ROW_SWOT = 'SWOT analysis';
/** W-185 addition: the Row column of the glance block at the top (default awaiting the owner). */
export const ROW_GLANCE = GLANCE_BLOCK;
/** Where the left-out sentence says the cards are left out of (default awaiting the owner). */
export const LEFT_OUT_WHERE = 'this sheet';
/** The reason a qualifier is counted as left out (default awaiting the owner, ticket check W-89 amendment 2). */
export const QUALIFIER_LEFT_OUT = 'a qualifier, which the slide does not print';

/** Default awaiting the owner: the sentence naming the cells of a row cut at Excel's limit of one cell. */
export function cutNote(columns: readonly string[]): string {
  const n = formatIndian(MAX_CELL_TEXT, 0);
  return `${columns.join(' and ')} ${columns.length === 1 ? 'is' : 'are'} cut to the first ${n} characters, the most one Excel cell holds; section 3 shows the whole text.`;
}

const WRAP: StyleSpec = { wrap: true };
type Row = Partial<Record<Col, CellSpec>>;
const text = (s: string | null | undefined): CellSpec => (s === null || s === undefined || s === '' ? null : strCell(s));
const noteRow = (note: string, subject: string | null = null): Row => ({ row: strCell(ROW_NOTE), subject: text(subject), note: strCell(note) });

/** What the sheet needs beside the observations: the as-on date as the screen words it, and the look-through for the upload row. */
export type ObservationsSheetOptions = {
  asOnText: string | null;
  lookthrough?: LookthroughExport;
  /** A holding's name as Holdings (as loaded) gives it. */
  label: (id: string) => string;
  /** W-118b2: the I-45 key of the scope the observations are of (the family when absent). */
  scopeKey?: string;
};

export function observationsSheet(obs: ObservationsExport, opts: ObservationsSheetOptions): SheetSpec {
  const key = opts.scopeKey ?? FAMILY_SCOPE_KEY;
  const rows: Row[] = [noteRow(scopeNoteOf(key), `Scope: ${obs.scopeLabel}`)];
  // No as-on date: the rules are not run (the export gate refuses a download without one, so this is a guard).
  if ('why' in obs) {
    rows.push(noteRow(obs.why));
    return sheetOf(rows);
  }
  // Made XML-safe once, as renderC13 does, so the deck's lint judges the same string here.
  const vm = xmlSafeCopy(obs.vm);
  const asOn = observationLead(obs.scopeLabel, opts.asOnText)[1];
  if (asOn !== undefined) rows.push(noteRow(asOn));
  if (obs.glance) rows.push(...glanceRows(obs.glance));

  // CR-0041: the Slide Text is what the slide prints, in the deck's words; the other columns keep the working forms
  const onSlide = withoutRepeats(deckWords(vm));
  const left: { ruleId: string; reason: string }[] = [];
  const cardRows: Row[] = [];
  const printed: string[] = [];
  for (const [gi, g] of vm.groups.entries()) {
    for (const [i, card] of g.items.entries()) {
      const t = deckTextOf(onSlide.groups[gi]!.items[i]!);
      if ('leftOut' in t) { left.push({ ruleId: card.ruleId, reason: t.leftOut }); continue; }
      printed.push(card.ruleId);
      cardRows.push(cardRow(card, g.heading, g.note, t));
    }
  }
  for (const q of vm.qualifiers) left.push({ ruleId: q.ruleId, reason: QUALIFIER_LEFT_OUT });

  // The slide's upload line (W-74b): when the scope has a holding read from an uploaded statement and a printed observation
  // comes from a rule that reads the look-through; the line is the sheet's (uploadNotes 'sheet'), as the Overlap sheet's row.
  const fam = opts.lookthrough ? scopeOf(opts.lookthrough, key, 'Observations') : null;
  if (fam && 'scope' in fam) {
    const items = scopeUploadItems(fam.scope, opts.label);
    const upload = { items, readsLookthrough: (id: string) => RULES.some((r) => r.id === id && readsLookthrough(r)) };
    if (observationUploadDetails(upload, printed).length > 0) {
      const notes = uploadNotes('sheet', items);
      if (notes.length > 0) rows.push(noteRow(notes.join(' '), UPLOAD_NOTE_ROW));
    }
  }

  // The screen's own sentence when nothing is shown: its lead when the look-through is missing or failed, else the empty line.
  if (obs.lead !== null) rows.push(noteRow(obs.lead));
  else {
    const none = noObservationLine(vm);
    if (none !== null) rows.push(noteRow(none));
  }
  rows.push(...cardRows);
  for (const r of vm.notFired) {
    if (r.outcome !== 'not evaluated' && r.outcome !== 'error') continue;
    rows.push({ row: strCell(ROW_NOT_EVALUATED), ruleId: strCell(r.ruleId), note: strCell(r.line) });
  }
  const leftLine = leftOutSentence(left, LEFT_OUT_WHERE);
  if (leftLine !== null) rows.push(noteRow(leftLine));
  if (obs.swot) rows.push(...swotRows(obs.swot));
  return sheetOf(rows);
}

/** W-185: the SWOT block under the observations: the four boxes of section 3, a row per sentence (Subject: the box), the empty
 * line of a box with none as a Note (how many proposals wait for the rebalancing mode is on the screen only), then what the boxes rest on. */
export function swotRows(vm: SwotVM): Row[] {
  const rows: Row[] = [{ row: strCell(ROW_SWOT), note: vm.familyOnly !== null ? strCell(vm.familyOnly) : null }];
  for (const q of SWOT_QUADRANTS) {
    const b = boxLines(vm.shown[q]);
    for (const t of b.sentences) rows.push({ row: strCell(ROW_SWOT), subject: strCell(SWOT_TITLE[q]), slide: strCell(t) });
    if (b.empty !== null) rows.push({ row: strCell(ROW_SWOT), subject: strCell(SWOT_TITLE[q]), note: strCell(b.empty) });
  }
  rows.push({ row: strCell(ROW_SWOT), note: strCell(vm.footnote) });
  return rows;
}

/** W-185 addition: the glance block at the top: a row per sentence (Subject: its heading). */
export function glanceRows(vm: GlanceVM): Row[] {
  const rows: Row[] = [];
  if (vm.familyOnly !== null) rows.push({ row: strCell(ROW_GLANCE), note: strCell(vm.familyOnly) });
  for (const g of GLANCE_HEADINGS) for (const t of vm.shown.sections[g]) rows.push({ row: strCell(ROW_GLANCE), subject: strCell(GLANCE_TITLE[g]), slide: strCell(t) });
  return rows;
}

function cardRow(card: ObservationCard, heading: string, groupNote: string | null, t: { text: string; edited: boolean; setAside: 'stale' | 'lint' | null }): Row {
  const notes: string[] = [];
  if (groupNote) notes.push(groupNote);
  notes.push(...setAsideSentences(t.setAside ? [{ kind: t.setAside, card }] : []));
  const withheld = !t.edited && hasWithheld(card) ? withheldSentence([card.ruleId]) : null;
  if (withheld) notes.push(withheld);
  const edited = card.edit?.text ?? null;
  const cut = [
    ...(card.text !== null && card.text.length > MAX_CELL_TEXT ? [OBSERVATIONS_HEADERS.generated] : []),
    ...(edited !== null && edited.length > MAX_CELL_TEXT ? [OBSERVATIONS_HEADERS.edited] : []),
    ...(t.text.length > MAX_CELL_TEXT ? [OBSERVATIONS_HEADERS.slide] : []),
  ];
  if (cut.length > 0) notes.push(cutNote(cut));
  return {
    row: strCell(ROW_OBSERVATION),
    ruleId: strCell(card.ruleId),
    subject: text(card.subject),
    group: strCell(heading),
    severity: strCell(card.severity),
    quality: strCell(dataQualityText(card)),
    evidence: text(card.parts.find((p) => p.label === 'Evidence')?.text),
    generated: text(card.text),
    edited: text(edited),
    slide: strCell(t.text),
    note: notes.length > 0 ? strCell(notes.join(' ')) : null,
  };
}

function sheetOf(rows: readonly Row[]): SheetSpec {
  const H = OBSERVATIONS_HEADERS;
  return {
    name: SHEETS.observations,
    columns: [
      { header: H.row, key: 'row', width: 14 },
      { header: H.ruleId, key: 'ruleId', width: 10 },
      { header: H.subject, key: 'subject', width: 24 },
      { header: H.group, key: 'group', width: 30 },
      { header: H.severity, key: 'severity', width: 10 },
      { header: H.quality, key: 'quality', width: 40, style: WRAP },
      { header: H.evidence, key: 'evidence', width: 50, style: WRAP },
      { header: H.generated, key: 'generated', width: 70, style: WRAP },
      { header: H.edited, key: 'edited', width: 70, style: WRAP },
      { header: H.slide, key: 'slide', width: 70, style: WRAP },
      { header: H.note, key: 'note', width: 70, style: WRAP },
    ],
    rows: rows.map((r) => COLS.map((c) => r[c] ?? null)),
    freeze: { rows: 1, cols: 0 },
    filter: true,
  };
}
