// C-03 section-divider (deck-design-system.md §4; E-74): a native, editable divider. White ground, the section's
// title in 40 pt bold black (§2.2 "Divider title"), the gold ring artwork, a gold rule, the logo at the lower right
// with no black plate. No picture except the logo. Whether a divider is emitted is the manifest's rule (a section
// with at least one slide; never two in a row; none in a single-section download), not this component's.
// The artwork layout (ring and rule positions) is a default awaiting the owner: the documents name its colours only.

import type { PptxPresentation } from '../pptxgen-types.ts';
import { colour, FONT, NO_MARGIN, type Logo } from '../chrome.ts';
import { xmlSafe } from '../postprocess.ts';
import { inchBox, type Box } from '../units.ts';
import { addFooter, addPlaceholderLogo, addRing, type FrameSlideObject } from './placeholder-chrome.ts';

export const C03_ID = 'C-03';
/** Divider title size in points (deck-design-system.md §2.2). */
export const DIVIDER_TITLE_PT = 40;

export const C03_LAYOUT = {
  ring: { x: 40, y: 190, w: 110, h: 110 } as Box,
  ringWidth: 4,
  title: { x: 180, y: 210, w: 767, h: 70 } as Box,
  rule: { x: 180, y: 288, w: 120, h: 3.6 } as Box,
} as const;

export const C03_NAMES = { ring: 'C-03 ring', title: 'C-03 divider title', rule: 'C-03 rule' } as const;

export type DividerOptions = { title: string; logo: Logo | null; previewMarker: string | null };

export function renderC03(pptx: PptxPresentation, opts: DividerOptions): void {
  const slide = pptx.addSlide() as FrameSlideObject;
  slide.background = { color: colour('white') };
  addRing(slide, C03_LAYOUT.ring, C03_NAMES.ring, C03_LAYOUT.ringWidth);
  slide.addText(xmlSafe(opts.title), {
    ...inchBox(C03_LAYOUT.title), fontFace: FONT, fontSize: DIVIDER_TITLE_PT, bold: true, color: colour('ink'),
    align: 'left', valign: 'middle', margin: NO_MARGIN, wrap: true, objectName: C03_NAMES.title,
  });
  slide.addShape('rect', { ...inchBox(C03_LAYOUT.rule), fill: { color: colour('gold') }, line: { type: 'none' }, objectName: C03_NAMES.rule });
  if (opts.logo) addPlaceholderLogo(slide, opts.logo);
  addFooter(slide, { previewMarker: opts.previewMarker });
}
