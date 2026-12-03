// C-06 closing (deck-design-system.md §4: "Thank-you slide, native, logo lower right"; §5 "Placeholder slides
// editable, logo lower right"; E-73). Native and editable: white ground, the gold ring artwork, the closing text,
// a gold rule, the logo at the lower right with no black plate (§1 row "Logo, placeholder slides"), the footer band.
// No picture except the logo. The documents give no layout and no wording for it beyond "Thank You" as the legacy
// slide's name (E-73): the layout (the divider's, C-03) and the text are DEFAULTS AWAITING THE OWNER.

import type { PptxPresentation } from '../pptxgen-types.ts';
import { colour, FONT, NO_MARGIN, type Logo } from '../chrome.ts';
import { xmlSafe } from '../postprocess.ts';
import { inchBox } from '../units.ts';
import { C03_LAYOUT, DIVIDER_TITLE_PT } from './C-03-section-divider.ts';
import { addFooter, addPlaceholderLogo, addRing, type FrameSlideObject } from './placeholder-chrome.ts';

export const C06_ID = 'C-06';
/** Default closing text: awaiting the owner (E-73 names the legacy slide "Thank You"). */
export const CLOSING_DEFAULT_TEXT = 'Thank You';

export const C06_NAMES = { ring: 'C-06 ring', text: 'C-06 closing text', rule: 'C-06 rule' } as const;

export type ClosingOptions = { text: string | null; logo: Logo | null; previewMarker: string | null };

export function renderC06(pptx: PptxPresentation, opts: ClosingOptions): void {
  const slide = pptx.addSlide() as FrameSlideObject;
  slide.background = { color: colour('white') };
  addRing(slide, C03_LAYOUT.ring, C06_NAMES.ring, C03_LAYOUT.ringWidth);
  slide.addText(xmlSafe(opts.text ?? CLOSING_DEFAULT_TEXT), {
    ...inchBox(C03_LAYOUT.title), fontFace: FONT, fontSize: DIVIDER_TITLE_PT, bold: true, color: colour('ink'),
    align: 'left', valign: 'middle', margin: NO_MARGIN, wrap: true, objectName: C06_NAMES.text,
  });
  slide.addShape('rect', { ...inchBox(C03_LAYOUT.rule), fill: { color: colour('gold') }, line: { type: 'none' }, objectName: C06_NAMES.rule });
  if (opts.logo) addPlaceholderLogo(slide, opts.logo);
  addFooter(slide, { previewMarker: opts.previewMarker });
}
