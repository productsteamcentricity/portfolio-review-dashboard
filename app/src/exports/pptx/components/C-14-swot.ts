// C-14 swot (deck-design-system.md §4 row C-14; rule bank §4 item 10, §6.10; parity row C-14; plan piece A35, M5): one slide,
// four quadrants of up to four pointers each, as the composer made them (observations/compose.ts `swot`: each quadrant's
// pointers by materiality, at most SWOT_QUADRANT_MAX). The view-model of section 3 carries no SWOT yet (it is not on screen),
// so the slide reads the composition the deck's observation run gives (the same run as section 3). Nothing here picks,
// orders or words a pointer.
//
// An empty quadrant says "None identified on the data supplied" and, on the slide, its status: what the rules that feed the
// quadrant (each rule's `swot`, rule bank §6.10) did on this run: fired with no pointer for it, did not fire, not evaluated,
// not tested on this scope. That status wording is a default awaiting the owner, as are the quadrant titles. A pointer that
// fails the deck's text lint is left out and counted; pointers beyond the four of a quadrant are counted on the slide.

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
import { FLOW_LAYOUT, MAX_NOTE_BOX, placeNotes } from './C-15-analytics-equity.ts';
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
  /** The rules of the run (their `swot`): rule bank §6.10. */
  rules: readonly Pick<AnyRule, 'id' | 'swot'>[];
};
export type C14Options = { logo: Logo | null; measure: Measure; previewMarker: string | null; scopeLabel: string; asOnText: string | null };
export type C14Result = { pages: 1; printed: Record<SwotQuadrant, string[]>; footnotes: string[]; boxes: string[][]; overflowNotes: string[]; charts: [] };

/** Whether the slide exists: a quadrant has a pointer (an all-empty SWOT is not offered; deck-picker-vm.ts says why). */
export function c14Included(c: Pick<Composition, 'swot'> | null | undefined): boolean {
  return !!c && C14_QUADRANTS.some((q) => c.swot[q].pointers.length > 0);
}

const list = (ids: readonly string[]): string => [...new Set(ids)].join(', ');

/** The status sentence of an empty quadrant: what the rules feeding it did on this run (see the header). */
export function emptyStatus(q: SwotQuadrant, input: C14Input): string {
  const feeding = input.rules.filter((r) => r.swot.includes(q)).map((r) => r.id);
  const fired = list(input.composition.shown.filter((c) => c.observation.swot.includes(q) && c.pointers[q] === undefined).map((c) => c.observation.ruleId));
  const hidden = list(input.composition.suppressed.filter((c) => c.observation.swot.includes(q)).map((c) => c.observation.ruleId));
  const silent = list(input.vm.notFired.filter((r) => r.outcome === 'silent' && feeding.includes(r.ruleId)).map((r) => r.ruleId));
  const notEval = list(input.vm.notFired.filter((r) => r.outcome !== 'silent' && feeding.includes(r.ruleId)).map((r) => r.ruleId));
  const notTested = list(input.vm.notTested.filter((r) => feeding.includes(r.ruleId)).map((r) => r.ruleId));
  const parts = [
    ...(fired ? [`fired with no pointer for it: ${fired}`] : []),
    ...(hidden ? [`fired and not shown: ${hidden}`] : []),
    ...(silent ? [`did not fire: ${silent}`] : []),
    ...(notEval ? [`not evaluated: ${notEval}`] : []),
    ...(notTested ? [`not tested on this scope: ${notTested}`] : []),
  ];
  const title = C14_QUADRANT_TITLE[q];
  return parts.length === 0 ? `${title}: no rule of this build feeds this quadrant.` : `${title}, the rules that feed it: ${parts.join('; ')}.`;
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
  const foot = placeNotes(protectedS, [], [], measure, MAX_NOTE_BOX);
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
  const L = FLOW_LAYOUT;
  const bottom = L.bottom - reserve;
  const cellH = (bottom - L.top - L.gap) / 2;
  const size = typeSize('body');
  C14_QUADRANTS.forEach((q, i) => {
    const col = L.columns[i % 2] as { x: number; w: number };
    const y = L.top + Math.floor(i / 2) * (cellH + L.gap);
    sectionLabel(slide, col.x, y, col.w - 13, { text: C14_QUADRANT_TITLE[q], name: `${C14_ID} ${q} label` });
    const boxH = cellH - L.labelH;
    const texts = printed[q].length > 0 ? printed[q].map((t) => `${BULLET} ${t}`) : [C14_EMPTY];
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
export function c14Renderer(input: C14Input, scopeLabel: string, asOnText: string | null, measure: Measure): ContentRenderer {
  return (pptx, slide, ctx) => {
    if (slide.id !== C14_ID) throw new Error(`the C-14 renderer cannot draw ${slide.id}`);
    const r = renderC14(pptx, input, { logo: ctx.logo, previewMarker: ctx.previewMarker, measure, scopeLabel, asOnText });
    return { pages: r.pages, charts: r.charts };
  };
}
