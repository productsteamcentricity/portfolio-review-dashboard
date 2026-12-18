// C-03 section-divider (deck-design-system.md §4; E-74): a native, editable divider with the live deck's artwork (D207; the
// owner, 17 Dec 2026: the new dashboard carries the live one over): a grey circle and the gold ring at the upper left, the
// section's title in 40 pt bold black (§2.2 "Divider title") centred where the live title stands, a thin vertical line, and the
// black band with the logo at its right. No picture except the logo. Whether a divider is emitted is the manifest's rule (a
// section with at least one slide; never two in a row; none in a single-section download), not this component's.

import type { PptxPresentation } from '../pptxgen-types.ts';
import { colour, FONT, NO_MARGIN, typeSize, type Logo } from '../chrome.ts';
import { xmlSafe } from '../postprocess.ts';
import { inchBox, type Box } from '../units.ts';
import { addDividerArt, addFooter, addPlaceholderLogo, PLACEHOLDER_BAND, type FrameSlideObject } from './placeholder-chrome.ts';

export const C03_ID = 'C-03';

export const C03_LAYOUT = {
  /** Centred on x 492, as the live title; clear of the ring (its lowest point is y 208.5). */
  title: { x: 112, y: 212, w: 760, h: 84 } as Box,
  /** The ring and the title lie partly over the grey circle, as on the live slide. */
  layering: [{ under: 'C-03 circle', over: ['C-03 ring', 'C-03 divider title'], contained: false }],
} as const;

export const C03_NAMES = { circle: 'C-03 circle', ring: 'C-03 ring', line: 'C-03 line', title: 'C-03 divider title' } as const;

export type DividerOptions = { title: string; logo: Logo | null; previewMarker: string | null };

export function renderC03(pptx: PptxPresentation, opts: DividerOptions): void {
  const slide = pptx.addSlide() as FrameSlideObject;
  slide.background = { color: colour('white') };
  addDividerArt(slide, C03_NAMES);
  slide.addText(xmlSafe(opts.title), {
    ...inchBox(C03_LAYOUT.title), fontFace: FONT, fontSize: typeSize('dividerTitle'), bold: true, color: colour('ink'),
    align: 'center', valign: 'middle', margin: NO_MARGIN, wrap: true, objectName: C03_NAMES.title,
  });
  addFooter(slide, { previewMarker: opts.previewMarker, band: PLACEHOLDER_BAND });
  if (opts.logo) addPlaceholderLogo(slide, opts.logo);
}
