// W-185 addition: "Portfolio at a glance" at the start of the Observations slide C-13: the live page's Current Portfolio
// sentences (views/swot-vm.ts glanceVM, as section 3 shows them), under its four headings, across the slide, at the deck's
// body size; a heading that does not fit continues on the next slide. No sentence is cut. Drawn before C-13's own pages,
// with C-13's title.

import type { SizeDeclaration } from '../chrome.ts';
import type { GlanceVM } from '../../../views/swot-vm.ts';
import { GLANCE_BLOCK, GLANCE_HEADINGS, GLANCE_TITLE, type GlanceHeading } from '../../../observations/glance.ts';
import type { PptxPresentation } from '../pptxgen-types.ts';
import { chromeSlide, CHROME, colour, FONT, NO_MARGIN, typeSize } from '../chrome.ts';
import { observationUploadDetails, uploadLevels, type ObservationUpload } from '../../upload-marks.ts';
import { C21_LAYOUT, noteBoxHeight } from './C-21-holdings-sheet.ts';
import { sectionLabel } from '../blocks.ts';
import type { Measure } from '../measure.ts';
import { inchBox } from '../units.ts';
import { xmlSafe } from '../postprocess.ts';
import { FIT, fitBlocks } from '../fit.ts';
import { FLOW_LAYOUT, MAX_NOTE_BOX, placeLevel } from './C-15-analytics-equity.ts';
import { C13_FIT, C13_TITLE, observationLead } from './C-13-observations-narrative.ts';

/** The glance boxes are sized to the page (CR-0049), as the narrative's: no fixed size is declared. */
export const C13_GLANCE_SIZES = { dense: false, roles: {} } as const satisfies SizeDeclaration;

const GROWS = 24;
export type GlanceSlides = { pages: number; printed: Record<GlanceHeading, string[]> };

export function glanceIncluded(vm: GlanceVM | null | undefined): boolean {
  return !!vm && GLANCE_HEADINGS.some((g) => vm.shown.sections[g].length > 0);
}

/** Draws the glance slides; returns how many and what each heading printed. */
export function renderGlance(pptx: PptxPresentation, vm: GlanceVM, opts: { logo: Parameters<typeof chromeSlide>[1]['logo']; previewMarker: string | null; measure: Measure; scopeLabel: string; asOnText: string | null; upload?: ObservationUpload }): GlanceSlides {
  const L = FLOW_LAYOUT;
  const size = typeSize('body');
  const x = L.columns[0].x, w = (L.columns[1].x + L.columns[1].w) - L.columns[0].x;
  const hOf = (t: string, z: number = size): number => opts.measure.lines(t, z, false, w - 16) * z * FIT.leading + 3;
  const protectedS = [...observationLead(opts.scopeLabel, opts.asOnText), ...(vm.familyOnly !== null ? [xmlSafe(vm.familyOnly)] : [])];
  // W-74b: the upload line when a sentence reads the look-through and the scope holds an uploaded statement
  const levels = uploadLevels(vm.readsLookthrough && opts.upload ? observationUploadDetails({ items: opts.upload.items, readsLookthrough: () => true }, ['GLANCE']) : []);
  if (levels.length > 1) levels[0] = { ...levels[0]!, maxBoxH: Number.POSITIVE_INFINITY };
  const placed = placeLevel(protectedS, [], levels[0]!, [], opts.measure, MAX_NOTE_BOX);
  const foot = placed.text;
  const reserve = noteBoxHeight(placed.box, opts.measure);
  const bottomY = L.bottom - reserve;
  type Piece = { label: string; texts: string[]; y: number; h: number };
  const pages: Piece[][] = [];
  let page: Piece[] = [];
  let y = L.top;
  const flush = () => { if (page.length) pages.push(page); page = []; y = L.top; };
  const parts: Array<{ label: string; texts: string[] }> = GLANCE_HEADINGS.filter((g) => vm.shown.sections[g].length > 0)
    .map((g) => ({ label: `${GLANCE_BLOCK}: ${GLANCE_TITLE[g]}`, texts: vm.shown.sections[g].map(xmlSafe) }));
  for (const p of parts) {
    let rest = p.texts, cont = false;
    while (rest.length) {
      const room = bottomY - y - L.labelH;
      const take: string[] = []; let used = 0;
      for (const t of rest) { const h = hOf(t); if (used + h > room + 1e-9) break; take.push(t); used += h; }
      if (!take.length) { if (!page.length) throw new Error('C-13: the glance sentences do not fit a whole slide'); flush(); continue; }
      page.push({ label: `${p.label}${cont ? ' (continued)' : ''}`, texts: take, y, h: L.labelH + used + 4 });
      y += L.labelH + used + 4 + L.gap;
      rest = rest.slice(take.length);
      if (rest.length) { cont = true; flush(); }
    }
  }
  flush();
  pages.forEach((ps, i) => {
    const slide = chromeSlide(pptx, { title: C13_TITLE, page: i + 1, pages: pages.length, logo: opts.logo, previewMarker: opts.previewMarker, footnote: foot });
    if (placed.box.length > 0) {
      const h = reserve - C21_LAYOUT.noteBoxGap;
      slide.addText(placed.box.join(' '), {
        ...inchBox({ x: CHROME.footnote.x, y: L.bottom - h, w: CHROME.footnote.w, h }), fontFace: FONT, fontSize: typeSize('footnote'), italic: true,
        color: colour('textFootnote'), align: 'left', valign: 'bottom', margin: NO_MARGIN, objectName: 'C-13 notes',
      });
    }
    // Paged at the body size; then the page's own text grows to the room it has (CR-0049).
    const fit = fitBlocks({ x, y: L.top, w, h: bottomY - L.top }, (z) => ps.map((pc) => (z === size ? pc.h : L.labelH + pc.texts.reduce((a, t) => a + hOf(t, z), 0) + 8)), { max: C13_FIT.max, min: size }, { min: L.gap, max: C13_FIT.gapMax });
    // CR-0058: a few short sentences leave room even with the widest gaps: the boxes take it, up to GROWS each, their text in the middle
    const last = fit.boxes.at(-1)!, grow = Math.max(0, Math.min(GROWS, (bottomY - last.y - last.h) / ps.length));
    ps.forEach((pc, k) => {
      const at = { ...fit.boxes[k]!, y: fit.boxes[k]!.y + k * grow, h: fit.boxes[k]!.h + grow };
      sectionLabel(slide, x, at.y, w - 13, { text: pc.label, name: `C-13 glance ${k + 1} label`, size: fit.size + C13_FIT.heading });
      slide.addText(pc.texts.map((t, j) => ({ text: t, options: j < pc.texts.length - 1 ? { breakLine: true } : {} })), {
        ...inchBox({ x, y: at.y + L.labelH, w, h: at.h - L.labelH }), fontFace: FONT, fontSize: fit.size, color: colour('textBody'),
        fill: { color: colour('sand') }, align: 'left', valign: grow > 1 ? 'middle' : 'top', margin: [8, 8, 4, 4], objectName: `C-13 glance ${k + 1} sentences`,
      });
    });
  });
  return { pages: pages.length, printed: Object.fromEntries(GLANCE_HEADINGS.map((g) => [g, vm.shown.sections[g].map(xmlSafe)])) as Record<GlanceHeading, string[]> };
}
