// C-06 closing (deck-design-system.md §4: "Thank-you slide, native, logo lower right"; §5 "Placeholder slides
// editable, logo lower right"; E-73). The live deck's closing slide carried over (D207): its photograph at the left (the live
// slide's left part, under a thin black line), the closing text as editable text at the right, and the black band with the
// chosen logo. The photograph is the one picture besides the logo; it covers about six tenths of the slide, never all of it.

import type { PptxPresentation } from '../pptxgen-types.ts';
import { colour, FONT, NO_MARGIN, typeSize, type Logo } from '../chrome.ts';
import { xmlSafe } from '../postprocess.ts';
import { inchBox, type Box } from '../units.ts';
import { addFooter, addPlaceholderLogo, PLACEHOLDER_BAND, type FrameSlideObject } from './placeholder-chrome.ts';
import closing from '../../../config/closing-picture.json' with { type: 'json' };

export const C06_ID = 'C-06';
/** The live closing slide's words. */
export const CLOSING_DEFAULT_TEXT = 'THANK YOU';

export const C06_LAYOUT = {
  topLine: { x: 0, y: 0, w: 960, h: 16 } as Box,
  picture: { x: 0, y: 16, w: 600, h: 459 } as Box,
  text: { x: 620, y: 150, w: 310, h: 130 } as Box,
} as const;
export const C06_NAMES = { topLine: 'C-06 top line', picture: 'C-06 photograph', text: 'C-06 closing text' } as const;

export type ClosingOptions = { text: string | null; logo: Logo | null; previewMarker: string | null };

export function renderC06(pptx: PptxPresentation, opts: ClosingOptions): void {
  const slide = pptx.addSlide() as FrameSlideObject;
  slide.background = { color: colour('white') };
  slide.addImage({ data: closing.dataUri, ...inchBox(C06_LAYOUT.picture), altText: 'Two hands clasped', objectName: C06_NAMES.picture });
  slide.addShape('rect', { ...inchBox(C06_LAYOUT.topLine), fill: { color: colour('ink') }, line: { type: 'none' }, objectName: C06_NAMES.topLine });
  slide.addText(xmlSafe(opts.text ?? CLOSING_DEFAULT_TEXT), {
    ...inchBox(C06_LAYOUT.text), fontFace: FONT, fontSize: typeSize('dividerTitle'), bold: true, color: colour('ink'),
    align: 'center', valign: 'middle', margin: NO_MARGIN, wrap: true, objectName: C06_NAMES.text,
  });
  addFooter(slide, { previewMarker: opts.previewMarker, band: PLACEHOLDER_BAND });
  if (opts.logo) addPlaceholderLogo(slide, opts.logo);
}
