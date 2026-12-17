// W-185 addition: "Portfolio at a glance" at the start of the Observations slide C-13: the live page's Current Portfolio
// sentences (views/swot-vm.ts glanceVM, as section 3 shows them), under its four headings, across the slide, at the deck's
// body size; a heading that does not fit continues on the next slide. No sentence is cut. Drawn before C-13's own pages,
// with C-13's title.

import type { GlanceVM } from '../../../views/swot-vm.ts';
import { GLANCE_BLOCK, GLANCE_HEADINGS, GLANCE_TITLE, type GlanceHeading } from '../../../observations/glance.ts';
import { keptLine } from '../../../observations/swot.ts';
import type { PptxPresentation } from '../pptxgen-types.ts';
import { addChrome, colour, FONT, typeSize } from '../chrome.ts';
import { sectionLabel } from '../blocks.ts';
import type { Measure } from '../measure.ts';
import { inchBox } from '../units.ts';
import { xmlSafe } from '../postprocess.ts';
import { FLOW_LAYOUT } from './C-15-analytics-equity.ts';
import { C13_TITLE, observationLead } from './C-13-observations-narrative.ts';

export type GlanceSlides = { pages: number; printed: Record<GlanceHeading, string[]> };

export function glanceIncluded(vm: GlanceVM | null | undefined): boolean {
  return !!vm && GLANCE_HEADINGS.some((g) => vm.shown.sections[g].length > 0);
}

/** Draws the glance slides; returns how many and what each heading printed. */
export function renderGlance(pptx: PptxPresentation, vm: GlanceVM, opts: { logo: Parameters<typeof addChrome>[1]['logo']; previewMarker: string | null; measure: Measure; scopeLabel: string; asOnText: string | null }): GlanceSlides {
  const L = FLOW_LAYOUT;
  const size = typeSize('body');
  const x = L.columns[0].x, w = (L.columns[1].x + L.columns[1].w) - L.columns[0].x;
  const hOf = (t: string): number => opts.measure.lines(t, size, false, w - 16) * 10.8 + 3;
  const foot = [...observationLead(opts.scopeLabel, opts.asOnText), ...(vm.familyOnly !== null ? [xmlSafe(vm.familyOnly)] : [])].join(' ');
  type Piece = { label: string; texts: string[]; y: number; h: number };
  const pages: Piece[][] = [];
  let page: Piece[] = [];
  let y = L.top;
  const flush = () => { if (page.length) pages.push(page); page = []; y = L.top; };
  const parts: Array<{ label: string; texts: string[] }> = GLANCE_HEADINGS.filter((g) => vm.shown.sections[g].length > 0)
    .map((g) => ({ label: `${GLANCE_BLOCK}: ${GLANCE_TITLE[g]}`, texts: vm.shown.sections[g].map(xmlSafe) }));
  const kept = keptLine(vm.shown.keptForRb);
  if (kept !== null) parts[parts.length - 1]!.texts.push(kept);
  for (const p of parts) {
    let rest = p.texts, cont = false;
    while (rest.length) {
      const room = L.bottom - y - L.labelH;
      const take: string[] = []; let used = 0;
      for (const t of rest) { const h = hOf(t); if (used + h > room + 1e-9) break; take.push(t); used += h; }
      if (!take.length) { if (!page.length) throw new Error('C-13: a glance sentence does not fit a whole slide'); flush(); continue; }
      page.push({ label: `${p.label}${cont ? ' (continued)' : ''}`, texts: take, y, h: L.labelH + used + 4 });
      y += L.labelH + used + 4 + L.gap;
      rest = rest.slice(take.length);
      if (rest.length) { cont = true; flush(); }
    }
  }
  flush();
  pages.forEach((ps, i) => {
    const slide = pptx.addSlide();
    addChrome(slide, { title: C13_TITLE, page: i + 1, pages: pages.length, logo: opts.logo, previewMarker: opts.previewMarker, footnote: foot });
    ps.forEach((pc, k) => {
      sectionLabel(slide, x, pc.y, w - 13, { text: pc.label, name: `C-13 glance ${k + 1} label` });
      slide.addText(pc.texts.map((t, j) => ({ text: t, options: j < pc.texts.length - 1 ? { breakLine: true } : {} })), {
        ...inchBox({ x, y: pc.y + L.labelH, w, h: pc.h - L.labelH }), fontFace: FONT, fontSize: size, color: colour('textBody'),
        fill: { color: colour('sand') }, align: 'left', valign: 'top', margin: [8, 8, 4, 4], objectName: `C-13 glance ${k + 1} sentences`,
      });
    });
  });
  return { pages: pages.length, printed: Object.fromEntries(GLANCE_HEADINGS.map((g) => [g, vm.shown.sections[g].map(xmlSafe)])) as Record<GlanceHeading, string[]> };
}
