// C-14 swot (deck-design-system.md §4 row C-14; rule bank §4 item 10, §6.10; parity row C-14; plan piece A35, M5): one slide,
// four quadrants of up to four pointers each, as the composer made them (observations/compose.ts `swot`: each quadrant's
// pointers by materiality, at most SWOT_QUADRANT_MAX). The view-model of section 3 carries no SWOT yet (it is not on screen),
// so the slide reads the composition the deck's observation run gives (the same run as section 3). Nothing here picks,
// orders or words a pointer.
//
// A quadrant with no pointer says "None identified on the data supplied" only when no fired observation feeds it; when
// fired observations feed it with no SWOT wording yet, the box counts them and says where they are (W-66b B4).
// Under the slide's footnote: what the other tests that feed it did, as counts. W-115a2 (the Moderator's decisions D102, D103,
// D106, D109 and D119 under the owner's delegation of 10 Dec 2026; he can overturn each): the slide prints no rule id, no
// engine status, no composer reason, no working mark and no pointer to a screen section; every sentence comes from
// deck-reasons.ts. A pointer that fails the deck's text check is left out and counted; pointers beyond the four of a quadrant
// are counted on the slide.

import type { SwotQuadrant } from '../../../model/observation.ts';
import type { Composition } from '../../../observations/compose.ts';
import type { AnyRule } from '../../../observations/framework.ts';
import type { ObservationsVM } from '../../../views/observations-vm.ts';
import type { PptxPresentation, PptxTextRun } from '../pptxgen-types.ts';
import { addChrome, CHROME, colour, FONT, NO_MARGIN, typeSize, type Logo } from '../chrome.ts';
import { sectionLabel } from '../blocks.ts';
import type { Measure } from '../measure.ts';
import { inchBox } from '../units.ts';
import { lintText } from '../text-lint.ts';
import { xmlSafe } from '../postprocess.ts';
import type { ContentRenderer } from '../frame-build.ts';
import { addOverflow, C21_LAYOUT, noteBoxHeight } from './C-21-holdings-sheet.ts';
import { FLOW_LAYOUT, MAX_NOTE_BOX, placeLevel } from './C-15-analytics-equity.ts';
import { observationUploadDetails, uploadLevels, type ObservationUpload } from '../../upload-marks.ts';
import { C13_TITLE, observationLead } from './C-13-observations-narrative.ts';
import { C07_TITLE } from './C-07-review-snapshot.ts';
import { swotCounts, swotDeckStatus, swotHiddenSentence, swotLeftOutSentence, swotNoWordingSentence, swotNotReadySentence, type SwotWhere, whereSentence } from '../deck-reasons.ts';

export const C14_ID = 'C-14';
/** The slide title (the deck plan's "SWOT"): a default awaiting the owner. */
export const C14_TITLE = 'SWOT';
/** Rule bank §4 item 10. */
export const C14_EMPTY = 'None identified on the data supplied';
export const C14_QUADRANTS: readonly SwotQuadrant[] = ['S', 'W', 'O', 'T'];
/** Default awaiting the owner: the quadrant titles. */
export const C14_QUADRANT_TITLE: Readonly<Record<SwotQuadrant, string>> = { S: 'Strengths', W: 'Weaknesses', O: 'Opportunities', T: 'Threats' };
/** A working mark (D27 (d)): no longer printed on the deck (W-115a2, ticket row R11; D102); kept for the analyst's record. */
export const C14_STATUS_NOTE = 'The status of an empty quadrant and the quadrant titles are defaults awaiting the owner.';
const BULLET = String.fromCharCode(0x2022);

export type C14Input = {
  composition: Pick<Composition, 'swot' | 'shown' | 'suppressed' | 'notFired'>;
  vm: Pick<ObservationsVM, 'notFired' | 'notTested'>;
  /** The ids of the observations printed on the Observations slide (C-13), so an empty quadrant can point to them. */
  narrativeIds?: ReadonlySet<string>;
  /** W-66c N2: whether THIS deck holds the Observations slide; default true. */
  observationsInDeck?: boolean;
  /** W-115a2 fix (D140 (1)): the observation ids the Review Snapshot slide of THIS deck prints (under "What is working" or
   * "What needs attention"); an empty set when the deck has no Review Snapshot; absent = not known (no where-sentence then,
   * unless every finding is on the Observations slide). */
  snapshotIds?: ReadonlySet<string>;
  /** The rules of the run (their `swot`): rule bank §6.10. */
  rules: readonly Pick<AnyRule, 'id' | 'swot'>[];
};
export type C14Options = {
  logo: Logo | null; measure: Measure; previewMarker: string | null; scopeLabel: string; asOnText: string | null;
  /** W-74b: the scope's holdings read from an uploaded statement and which rules read the look-through (upload-marks.ts). */
  upload?: ObservationUpload;
};
export type C14Result = { pages: 1; printed: Record<SwotQuadrant, string[]>; footnotes: string[]; boxes: string[][]; overflowNotes: string[]; charts: [] };

/** Whether the slide exists: a quadrant has a pointer (an all-empty SWOT is not offered; deck-picker-vm.ts says why). */
export function c14Included(c: Pick<Composition, 'swot'> | null | undefined): boolean {
  return !!c && C14_QUADRANTS.some((q) => c.swot[q].pointers.length > 0);
}

/**
 * D140 (1) (the Moderator's decision under the owner's delegation of 10 Dec 2026; he can overturn it): the slide of THIS deck
 * that prints every one of these findings, by observation id (never by words): all on the Observations slide; else all on the
 * Review Snapshot; 'not-in-deck' when each is known to be on neither; otherwise (mixed, or not known) null.
 */
export function whereOf(ids: readonly string[], input: Pick<C14Input, 'observationsInDeck' | 'snapshotIds'>, narrativeKeys?: ReadonlySet<string>): SwotWhere {
  const inDeck = input.observationsInDeck !== false;
  // on C-13: known only with the deck's narrative ids; known false when the deck has no Observations slide
  const onC13 = (id: string): boolean | null => (!inDeck ? false : narrativeKeys ? narrativeKeys.has(id) : null);
  const onC07 = (id: string): boolean | null => (input.snapshotIds ? input.snapshotIds.has(id) : null);
  if (ids.every((id) => onC13(id) === true)) return { slide: C13_TITLE };
  if (ids.every((id) => onC13(id) === false && onC07(id) === true)) return { slide: C07_TITLE };
  if (ids.every((id) => onC13(id) === false && onC07(id) === false)) return 'not-in-deck';
  return null;
}

/**
 * W-66b B4: the box of a quadrant with no pointer printed. "None identified on the data supplied" ONLY when no fired
 * observation feeds the quadrant; a fired observation that feeds it with no SWOT wording yet is said so and counted (W-115a2:
 * without its rule id or a mark; where it is not on the Observations slide, "not in this deck", D109).
 */
export function emptyBoxText(q: SwotQuadrant, input: C14Input, narrativeKeys?: ReadonlySet<string>): string {
  const feeding = input.composition.shown.filter((c) => c.observation.swot.includes(q));
  const noWording = feeding.filter((c) => c.pointers[q] === undefined);
  const failing = feeding.filter((c) => c.pointers[q] !== undefined);
  const hidden = input.composition.suppressed.filter((c) => c.observation.swot.includes(q));
  const out: string[] = [];
  if (noWording.length > 0) {
    const n = noWording.length;
    out.push(swotNoWordingSentence(n, whereOf(noWording.map((c) => c.observation.id), input, narrativeKeys)));
  }
  if (failing.length > 0) out.push(swotNotReadySentence(failing.length));
  if (hidden.length > 0) out.push(swotHiddenSentence(hidden.length));
  return out.length > 0 ? out.join(' ') : C14_EMPTY;
}

/**
 * The status sentence of an empty quadrant: what the tests feeding it that did not fire did on this run, as counts
 * (deck-reasons.ts swotDeckStatus: D103, D106, D109, D119). Each test is counted from the composer's own result (its kind and
 * status, never its words): could not be assessed (not evaluated, not applicable, error, silent for coverage or stale data),
 * did not fire, run on the family only (the view-model's notTested). W-66b C-F2's "never under another outcome's label"
 * holds: an outcome is counted only where the composer's kind puts it.
 */
export function emptyStatus(q: SwotQuadrant, input: C14Input): string {
  const feeding = input.rules.filter((r) => r.swot.includes(q)).map((r) => r.id);
  const notTestedIds = new Set(input.vm.notTested.map((r) => r.ruleId));
  const counts = swotCounts(feeding, input.composition.notFired, notTestedIds);
  const fired = input.composition.shown.some((c) => c.observation.swot.includes(q)) || input.composition.suppressed.some((c) => c.observation.swot.includes(q));
  return swotDeckStatus(C14_QUADRANT_TITLE[q], feeding, counts, fired);
}

export function renderC14(pptx: PptxPresentation, input: C14Input, opts: C14Options): C14Result {
  if (!c14Included(input.composition)) throw new Error('C-14: no quadrant has a pointer');
  const { measure } = opts;
  const printed = { S: [], W: [], O: [], T: [] } as Record<SwotQuadrant, string[]>;
  const notes: string[] = [];
  const failedOf = { S: 0, W: 0, O: 0, T: 0 } as Record<SwotQuadrant, number>;
  for (const q of C14_QUADRANTS) {
    for (const p of input.composition.swot[q].pointers) {
      const t = xmlSafe(p.text);
      if (lintText([{ text: t, context: 'text' }]).length > 0 || t.trim() === '') { failedOf[q] += 1; continue; }
      printed[q].push(t);
    }
    // The pointers the composer did not take (four a quadrant), counted from the same shown observations it read.
    // W-115d1b (the Moderator's decisions D150 (M4), D148 (1) and D140 (1) under the owner's delegation of 10 Dec 2026; he can
    // overturn them; ticket item B8): "finding", no method note, then D140's where-sentence for the findings not taken (by id)
    const taken = new Set(input.composition.swot[q].pointers.map((p) => p.observationId));
    const offered = input.composition.shown.filter((c) => c.observation.swot.includes(q) && c.pointers[q] !== undefined);
    const more = offered.length - input.composition.swot[q].pointers.length;
    if (more > 0) {
      const w = whereSentence(more, whereOf(offered.filter((c) => !taken.has(c.observation.id)).map((c) => c.observation.id), input, input.narrativeIds));
      notes.push(`${C14_QUADRANT_TITLE[q]}: ${more} further ${more === 1 ? 'finding is' : 'findings are'} not on this slide.${w === null ? '' : ` ${w}`}`);
    }
  }
  // W-115d1b (B8): the slide's line counts only the lines not already stated in an empty quadrant's box (emptyBoxText counts a
  // quadrant's failed lines there)
  const leftOut = C14_QUADRANTS.reduce((a, q) => a + (printed[q].length > 0 ? failedOf[q] : 0), 0);
  const empties = C14_QUADRANTS.filter((q) => printed[q].length === 0);
  const protectedS = [
    ...observationLead(opts.scopeLabel, opts.asOnText),
    ...empties.map((q) => emptyStatus(q, input)),
    ...notes,
    ...(leftOut > 0 ? [swotLeftOutSentence(leftOut)] : []),
  ];
  // W-74b: the upload line when a printed pointer comes from a rule that reads the look-through: five names, or the count when
  // the quadrants would not fit with them; the count line is required (W-74c): if even it does not fit, the existing refusal decides
  const L = FLOW_LAYOUT;
  const size = typeSize('body');
  const printedRules = C14_QUADRANTS.flatMap((q) => input.composition.swot[q].pointers.filter((p) => printed[q].includes(xmlSafe(p.text)))
    .map((p) => input.composition.shown.find((c) => c.observation.id === p.observationId)?.observation.ruleId ?? ''));
  const details = observationUploadDetails(opts.upload, printedRules);
  const textsOf = (q: SwotQuadrant): string[] => (printed[q].length > 0 ? printed[q].map((t) => `${BULLET} ${t}`) : [xmlSafe(emptyBoxText(q, input, input.narrativeIds))]);
  const fits = (reserve: number): boolean => C14_QUADRANTS.every((q, i) => {
    const col = L.columns[i % 2] as { x: number; w: number };
    const boxH = (L.bottom - reserve - L.top - L.gap) / 2 - L.labelH;
    return textsOf(q).reduce((a, t) => a + measure.lines(t, size, false, col.w - 16) * 10.8 + 3, 0) <= boxH + 1e-9;
  });
  const levels = uploadLevels(details);
  if (levels.length > 1) levels[0] = { ...levels[0]!, maxBoxH: Number.POSITIVE_INFINITY };
  let foot = placeLevel(protectedS, [], levels[0]!, [], measure, MAX_NOTE_BOX);
  for (const next of levels.slice(1)) {
    if (fits(noteBoxHeight(foot.box, measure))) break;
    foot = placeLevel(protectedS, [], next, [], measure, MAX_NOTE_BOX);
  }
  const reserve = noteBoxHeight(foot.box, measure);
  const slide = pptx.addSlide();
  addChrome(slide, { title: C14_TITLE, page: 1, pages: 1, logo: opts.logo, previewMarker: opts.previewMarker, footnote: foot.text });
  const overflowNotes: string[] = [];
  addOverflow(slide, foot.overflow, overflowNotes);
  if (foot.box.length > 0) {
    const h = reserve - C21_LAYOUT.noteBoxGap;
    slide.addText(foot.box.join(' '), {
      ...inchBox({ x: CHROME.footnote.x, y: FLOW_LAYOUT.bottom - h, w: CHROME.footnote.w, h }), fontFace: FONT, fontSize: typeSize('footnote'), italic: true,
      color: colour('textFootnote'), align: 'left', valign: 'bottom', margin: NO_MARGIN, objectName: `${C14_ID} notes`,
    });
  }
  const bottom = L.bottom - reserve;
  const cellH = (bottom - L.top - L.gap) / 2;
  C14_QUADRANTS.forEach((q, i) => {
    const col = L.columns[i % 2] as { x: number; w: number };
    const y = L.top + Math.floor(i / 2) * (cellH + L.gap);
    sectionLabel(slide, col.x, y, col.w - 13, { text: C14_QUADRANT_TITLE[q], name: `${C14_ID} ${q} label` });
    const boxH = cellH - L.labelH;
    const texts = textsOf(q);
    const need = texts.reduce((a, t) => a + measure.lines(t, size, false, col.w - 16) * 10.8 + 3, 0);
    if (need > boxH + 1e-9) throw new Error(`C-14: the ${C14_QUADRANT_TITLE[q]} pointers do not fit their quadrant`);
    const runs: PptxTextRun[] = texts.map((t, k) => ({ text: t, options: { ...(k < texts.length - 1 ? { breakLine: true } : {}), ...(printed[q].length === 0 ? { italic: true } : {}) } }));
    slide.addText(runs, {
      ...inchBox({ x: col.x, y: y + L.labelH, w: col.w, h: boxH }), fontFace: FONT, fontSize: size, color: colour('textBody'),
      fill: { color: colour('sand') }, align: 'left', valign: 'top', margin: [8, 8, 4, 4], objectName: `${C14_ID} ${q} pointers`,
    });
  });
  return { pages: 1, printed, footnotes: [foot.text], boxes: [foot.box], overflowNotes, charts: [] };
}

/** C-14 for one scope's run, as a content renderer of the frame builder. */
export function c14Renderer(input: C14Input, scopeLabel: string, asOnText: string | null, measure: Measure, upload?: ObservationUpload): ContentRenderer {
  return (pptx, slide, ctx) => {
    if (slide.id !== C14_ID) throw new Error(`the C-14 renderer cannot draw ${slide.id}`);
    const r = renderC14(pptx, input, { logo: ctx.logo, previewMarker: ctx.previewMarker, measure, scopeLabel, asOnText, ...(upload ? { upload } : {}) });
    return { pages: r.pages, charts: r.charts };
  };
}
