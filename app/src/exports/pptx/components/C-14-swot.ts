// C-14 swot (deck-design-system.md §4 row C-14; rule bank §4 item 10, §6.10; parity row C-14; plan piece A35, M5): one slide,
// four quadrants of up to four pointers each, as the composer made them (observations/compose.ts `swot`: each quadrant's
// pointers by materiality, at most SWOT_QUADRANT_MAX). The view-model of section 3 carries no SWOT yet (it is not on screen),
// so the slide reads the composition the deck's observation run gives (the same run as section 3). Nothing here picks,
// orders or words a pointer.
//
// A quadrant with no pointer says "None identified on the data supplied" only when no fired observation feeds it; when
// fired observations feed it with no SWOT wording yet, the box counts and names them and says where they are (W-66b B4).
// Under the slide's footnote: what the other rules that feed it did (each outcome under its own name, W-66b C-F2). That
// wording is a default awaiting the owner, as are the quadrant titles. A pointer that fails the deck's text lint is left out
// and counted; pointers beyond the four of a quadrant are counted on the slide.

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
import { observationLead } from './C-13-observations-narrative.ts';

export const C14_ID = 'C-14';
/** The slide title (the deck plan's "SWOT"): a default awaiting the owner. */
export const C14_TITLE = 'SWOT';
/** Rule bank §4 item 10. */
export const C14_EMPTY = 'None identified on the data supplied';
export const C14_QUADRANTS: readonly SwotQuadrant[] = ['S', 'W', 'O', 'T'];
/** Default awaiting the owner: the quadrant titles. */
export const C14_QUADRANT_TITLE: Readonly<Record<SwotQuadrant, string>> = { S: 'Strengths', W: 'Weaknesses', O: 'Opportunities', T: 'Threats' };
export const C14_STATUS_NOTE = 'The status of an empty quadrant and the quadrant titles are defaults awaiting the owner.';
const BULLET = String.fromCharCode(0x2022);

export type C14Input = {
  composition: Pick<Composition, 'swot' | 'shown' | 'suppressed'>;
  vm: Pick<ObservationsVM, 'notFired' | 'notTested'>;
  /** The ids of the observations printed on the Observations slide (C-13), so an empty quadrant can point to them. */
  narrativeIds?: ReadonlySet<string>;
  /** W-66c N2: whether THIS deck holds the Observations slide; default true. */
  observationsInDeck?: boolean;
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

const list = (ids: readonly string[]): string => [...new Set(ids)].join(', ');

/**
 * W-66b B4: the box of a quadrant with no pointer printed. "None identified on the data supplied" ONLY when no fired
 * observation feeds the quadrant; a fired observation that feeds it with no SWOT wording yet is said so, counted and named
 * (default awaiting the owner, the wording).
 */
export function emptyBoxText(q: SwotQuadrant, input: C14Input, narrativeKeys?: ReadonlySet<string>): string {
  const feeding = input.composition.shown.filter((c) => c.observation.swot.includes(q));
  const noWording = feeding.filter((c) => c.pointers[q] === undefined);
  const failing = feeding.filter((c) => c.pointers[q] !== undefined);
  const hidden = input.composition.suppressed.filter((c) => c.observation.swot.includes(q));
  const out: string[] = [];
  if (noWording.length > 0) {
    const n = noWording.length;
    const inDeck = input.observationsInDeck !== false;
    const onC13 = inDeck && narrativeKeys ? noWording.every((c) => narrativeKeys.has(c.observation.id)) : false;
    const it = n === 1 ? 'It is' : 'They are';
    const where = onC13 ? `${it} on the Observations slide.` : inDeck ? `${it} listed in section 3 of the screen.` : `${it} in section 3 of the review, not in this deck.`;
    out.push(`${n} fired ${n === 1 ? 'observation belongs' : 'observations belong'} here (${list(noWording.map((c) => c.observation.ruleId))}); ${n === 1 ? 'its' : 'their'} SWOT wording is not written yet (default awaiting the owner). ${where}`);
  }
  if (failing.length > 0) out.push(`${failing.length} fired ${failing.length === 1 ? 'observation has its pointer' : 'observations have their pointers'} here left out: not passing the deck text lint (${list(failing.map((c) => c.observation.ruleId))}).`);
  if (hidden.length > 0) out.push(`${hidden.length} fired ${hidden.length === 1 ? 'observation of this quadrant is' : 'observations of this quadrant are'} not shown (${list(hidden.map((c) => c.observation.ruleId))}); section 3 gives the reason.`);
  return out.length > 0 ? out.join(' ') : C14_EMPTY;
}

/**
 * The status sentence of an empty quadrant: what the rules feeding it that did not fire did on this run. W-66b C-F2: each
 * outcome under its own name, as the view-model gives it ("silent" reads "did not fire"); an outcome this code does not know
 * is printed as it is, never under another outcome's label.
 */
export function emptyStatus(q: SwotQuadrant, input: C14Input): string {
  const feeding = input.rules.filter((r) => r.swot.includes(q)).map((r) => r.id);
  const byOutcome = new Map<string, string[]>();
  for (const r of input.vm.notFired) {
    if (!feeding.includes(r.ruleId)) continue;
    const label = String(r.outcome) === 'silent' ? 'did not fire' : String(r.outcome);
    byOutcome.set(label, [...(byOutcome.get(label) ?? []), r.ruleId]);
  }
  const notTested = list(input.vm.notTested.filter((r) => feeding.includes(r.ruleId)).map((r) => r.ruleId));
  const parts = [
    ...[...byOutcome].map(([label, ids]) => `${label}: ${list(ids)}`),
    ...(notTested ? [`not tested on this scope: ${notTested}`] : []),
  ];
  const title = C14_QUADRANT_TITLE[q];
  const fired = input.composition.shown.some((c) => c.observation.swot.includes(q)) || input.composition.suppressed.some((c) => c.observation.swot.includes(q));
  if (parts.length === 0) return fired ? `${title}: every other rule of this build that feeds it fired.` : `${title}: no rule of this build feeds this quadrant.`;
  return `${title}, the rules that feed it and did not fire: ${parts.join('; ')}.`;
}

export function renderC14(pptx: PptxPresentation, input: C14Input, opts: C14Options): C14Result {
  if (!c14Included(input.composition)) throw new Error('C-14: no quadrant has a pointer');
  const { measure } = opts;
  const printed = { S: [], W: [], O: [], T: [] } as Record<SwotQuadrant, string[]>;
  const notes: string[] = [];
  let leftOut = 0;
  for (const q of C14_QUADRANTS) {
    for (const p of input.composition.swot[q].pointers) {
      const t = xmlSafe(p.text);
      if (lintText([{ text: t, context: 'text' }]).length > 0 || t.trim() === '') { leftOut += 1; continue; }
      printed[q].push(t);
    }
    // The pointers the composer did not take (four a quadrant), counted from the same shown observations it read.
    const offered = input.composition.shown.filter((c) => c.observation.swot.includes(q) && c.pointers[q] !== undefined).length;
    const more = offered - input.composition.swot[q].pointers.length;
    if (more > 0) notes.push(`${C14_QUADRANT_TITLE[q]}: ${more} further ${more === 1 ? 'pointer is' : 'pointers are'} not on the slide (four a quadrant, by materiality).`);
  }
  const empties = C14_QUADRANTS.filter((q) => printed[q].length === 0);
  const protectedS = [
    ...observationLead(opts.scopeLabel, opts.asOnText),
    ...empties.map((q) => emptyStatus(q, input)),
    ...(empties.length > 0 ? [C14_STATUS_NOTE] : []),
    ...notes,
    ...(leftOut > 0 ? [`${leftOut} ${leftOut === 1 ? 'pointer is' : 'pointers are'} left out: not passing the deck text lint.`] : []),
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
