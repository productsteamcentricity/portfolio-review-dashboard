// C-44 portfolio-observations (CR-0020, decision D239.5): page 1 of the CIO pages, "Portfolio Observations", as section 3
// shows it: the overall view, "Needs attention" (numbered), "What is right", and "To confirm" and "Nothing to report" when
// the analyst ticks them; each item the engine's text or the analyst's edit exactly (views/cio-pages-vm.ts cioDeckPage1).
// Nothing here composes or re-words a sentence. Editable text boxes in C-13's house style (a section label per part, the
// body size); a slide holds at most C44_PER_SLIDE "Needs attention" and "What is right" items and only what fits above its
// notes, and the rest continues on the next slide ("(n/N)" in the title, the part's label "(continued)"); the type is never
// made smaller. An item longer than one empty slide continues at its sentences (C-13's splitter). The scope, the as-on date
// and the set-aside sentence are protected notes.

import type { PptxPresentation, PptxTextRun } from '../pptxgen-types.ts';
import { addChrome, CHROME, colour, FONT, NO_MARGIN, typeSize, type Logo, type SizeDeclaration } from '../chrome.ts';
import { sectionLabel } from '../blocks.ts';
import type { Measure } from '../measure.ts';
import { inchBox } from '../units.ts';
import { xmlSafe } from '../postprocess.ts';
import type { ContentRenderer } from '../frame-build.ts';
import { addOverflow, C21_LAYOUT, noteBoxHeight } from './C-21-holdings-sheet.ts';
import { FLOW_LAYOUT, MAX_NOTE_BOX, placeLevel } from './C-15-analytics-equity.ts';
import { uploadLevels, uploadPageDetails, type UploadItem } from '../../upload-marks.ts';
import { observationLead, sentenceUnits } from './C-13-observations-narrative.ts';
import { deckSetAsideSentences } from '../deck-reasons.ts';
import { CIO_PAGE1_TITLE, type CioDeckPage1, type CioKind } from '../../../views/cio-pages-vm.ts';

export const C44_ID = 'C-44';
export const C44_TITLE = CIO_PAGE1_TITLE;
/** D239.5: "Needs attention" items a slide at most, and "What is right" items. */
export const C44_PER_SLIDE: Readonly<Partial<Record<CioKind, number>>> = { attention: 6, right: 4 };
export const C44_LAYOUT = { x: 13, w: 934, indent: 10, lineHeight: 10.8, itemGap: 8, partGap: 12, textBoxBudget: 9 } as const;
export const C44_SIZES = {
  dense: false,
  roles: { 'C-44 overall text': 'body', 'C-44 attention text': 'body', 'C-44 right text': 'body', 'C-44 confirm text': 'body', 'C-44 nothing text': 'body' },
} as const satisfies SizeDeclaration;
const BULLET = String.fromCharCode(0x2022);

type Entry = { kind: CioKind; heading: string; text: string; n: number | null; first: boolean };
export type C44Options = { logo: Logo | null; measure: Measure; previewMarker: string | null; scopeLabel: string; asOnText: string | null;
  /** W-205 round 3 (W-74c): the scope's holdings read from an uploaded statement (upload-marks.ts scopeUploadItems). */
  upload?: readonly UploadItem[] };
export type C44Result = { pages: number; printed: Array<Array<{ kind: CioKind; text: string }>>; footnotes: string[]; overflowNotes: string[]; charts: [] };

export function c44Included(page: CioDeckPage1 | null | undefined): boolean {
  return !!page && page.sections.some((s) => s.items.length > 0);
}

export function renderC44(pptx: PptxPresentation, page: CioDeckPage1, opts: C44Options): C44Result {
  if (!c44Included(page)) throw new Error('C-44: no part of the page is ticked for the deck');
  const { measure } = opts;
  const L = C44_LAYOUT;
  const size = typeSize('body');
  const textW = L.w - L.indent;
  const notes = [...observationLead(opts.scopeLabel, opts.asOnText), ...deckSetAsideSentences(page.setAside)];
  // W-205 round 3 (W-74c): a slide that prints a figure read from an uploaded statement carries the line on the slide itself;
  // the CIO pages read the look-through throughout, so the line prints whenever the scope has such a holding (DEFAULT AWAITING
  // THE OWNER). The forms of uploadLevels in order, the first whose box fits the notes' room.
  const levels = uploadLevels(opts.upload && opts.upload.length > 0 ? uploadPageDetails('observations', opts.upload) : []);
  let foot = placeLevel(notes, [], levels[0]!, [], measure, MAX_NOTE_BOX);
  for (const next of levels.slice(1)) {
    if (noteBoxHeight(foot.box, measure) <= MAX_NOTE_BOX + 1e-9) break;
    foot = placeLevel(notes, [], next, [], measure, MAX_NOTE_BOX);
  }
  const reserve = noteBoxHeight(foot.box, measure);
  const bottom = FLOW_LAYOUT.bottom - reserve;
  const top = FLOW_LAYOUT.top;
  const mark = (e: Entry): string => (!e.first ? e.text : e.n !== null ? `${e.n}. ${e.text}` : e.kind === 'overall' ? e.text : `${BULLET} ${e.text}`);
  const itemH = (e: Entry): number => measure.lines(mark(e), size, false, textW) * L.lineHeight + L.itemGap;
  const heightOf = (es: readonly Entry[]): number => es.reduce((y, e, i) => y + (i === 0 ? FLOW_LAYOUT.labelH : e.kind !== es[i - 1]!.kind ? L.partGap + FLOW_LAYOUT.labelH : 0) + itemH(e), 0);
  const fits = (es: readonly Entry[]): boolean => top + heightOf(es) <= bottom + 1e-9;

  // The entries, XML-safe; an item longer than one empty slide is cut at its sentences (the later pieces unnumbered).
  const entries: Entry[] = [];
  for (const s of page.sections) {
    s.items.forEach((it, i) => {
      const e: Entry = { kind: s.kind, heading: s.heading, text: xmlSafe(it.text), n: s.kind === 'attention' ? i + 1 : null, first: true };
      if (fits([e])) { entries.push(e); return; }
      let cur: string[] = [];
      const pieces: string[][] = [];
      for (const u of sentenceUnits(e.text)) {
        if (cur.length > 0 && !fits([{ ...e, text: [...cur, u].join(' '), first: pieces.length === 0 }])) { pieces.push(cur); cur = []; }
        cur.push(u);
      }
      if (cur.length > 0) pieces.push(cur);
      pieces.forEach((p, k) => entries.push({ ...e, text: p.join(' '), first: k === 0 }));
    });
  }
  // Pages: what fits above the notes, with at most C44_PER_SLIDE items of a capped part a slide.
  const pages: Entry[][] = [];
  let cur: Entry[] = [];
  const over = (es: readonly Entry[], e: Entry): boolean => {
    const cap = C44_PER_SLIDE[e.kind];
    return cap !== undefined && es.filter((x) => x.kind === e.kind && x.first).length + (e.first ? 1 : 0) > cap;
  };
  for (const e of entries) {
    if (cur.length > 0 && (over(cur, e) || !fits([...cur, e]))) { pages.push(cur); cur = []; }
    cur.push(e);
  }
  if (cur.length > 0) pages.push(cur);

  const footnotes: string[] = [];
  const overflowNotes: string[] = [];
  const seen = new Set<CioKind>();
  pages.forEach((es, p) => {
    const slide = pptx.addSlide();
    addChrome(slide, { title: C44_TITLE, page: p + 1, pages: pages.length, logo: opts.logo, previewMarker: opts.previewMarker, footnote: foot.text });
    addOverflow(slide, foot.overflow, overflowNotes);
    footnotes.push(foot.text);
    if (foot.box.length > 0) {
      const h = reserve - C21_LAYOUT.noteBoxGap;
      slide.addText(foot.box.join(' '), {
        ...inchBox({ x: CHROME.footnote.x, y: FLOW_LAYOUT.bottom - h, w: CHROME.footnote.w, h }), fontFace: FONT, fontSize: typeSize('footnote'), italic: true,
        color: colour('textFootnote'), align: 'left', valign: 'bottom', margin: NO_MARGIN, objectName: `${C44_ID} notes`,
      });
    }
    const parts: Array<{ kind: CioKind; heading: string; items: Entry[] }> = [];
    for (const e of es) {
      const last = parts[parts.length - 1];
      if (last && last.kind === e.kind) last.items.push(e); else parts.push({ kind: e.kind, heading: e.heading, items: [e] });
    }
    let y = top;
    parts.forEach((part, k) => {
      if (k > 0) y += L.partGap;
      sectionLabel(slide, L.x, y, L.w - 13, { text: seen.has(part.kind) ? `${part.heading} (continued)` : part.heading, name: `${C44_ID} ${part.kind} heading` });
      seen.add(part.kind);
      y += FLOW_LAYOUT.labelH;
      const h = part.items.reduce((a, e) => a + itemH(e), 0);
      const runs: PptxTextRun[] = part.items.map((e, i) => ({ text: mark(e), options: { ...(i < part.items.length - 1 ? { breakLine: true } : {}) } }));
      slide.addText(runs, {
        ...inchBox({ x: L.x, y, w: L.w, h }), fontFace: FONT, fontSize: size, color: colour('textBody'),
        align: 'left', valign: 'top', paraSpaceAfter: L.itemGap, margin: [L.indent, 0, 0, 0], objectName: `${C44_ID} ${part.kind} text`,
      });
      y += h;
    });
  });
  return { pages: pages.length, printed: pages.map((es) => es.map((e) => ({ kind: e.kind, text: e.text }))), footnotes, overflowNotes, charts: [] };
}

/** C-44 for one scope's deck page, as a content renderer of the frame builder. */
export function c44Renderer(page: CioDeckPage1, scopeLabel: string, asOnText: string | null, measure: Measure, upload?: readonly UploadItem[]): ContentRenderer {
  return (pptx, slide, ctx) => {
    if (slide.id !== C44_ID) throw new Error(`the C-44 renderer cannot draw ${slide.id}`);
    const r = renderC44(pptx, page, { logo: ctx.logo, previewMarker: ctx.previewMarker, measure, scopeLabel, asOnText, ...(upload ? { upload } : {}) });
    return { pages: r.pages, charts: r.charts };
  };
}
