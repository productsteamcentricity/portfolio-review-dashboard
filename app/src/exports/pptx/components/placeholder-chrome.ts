// What the placeholder slides share (cover C-01, section divider C-03; deck-design-system.md §1, §4): the black
// footer band with the preview marker (D-039 point 7), and the logo at the lower right, right edge 946.8 pt, bottom
// 520 pt, with no black plate (Q-39). The footer band and the lower-right logo are the only objects below the
// footnote line (y 495 pt) on these slides: they are chrome, as on every content slide.
//
// DEFAULT AWAITING THE OWNER (design-system contradiction, not resolved here): §1 row "Logo, placeholder slides" puts
// the logo's bottom at 520 pt, while §1 ("No object may extend below the footnote line (y 495 pt)") and §8 item 4 forbid
// any object below 495. What is built keeps the specific row (bottom 520, on dividers and the closing slide). The two
// options (keep bottom 520 and exempt the logo in §1; or move the logo up to bottom 495) are in the M9a report.

import type { PptxSlide } from '../pptxgen-types.ts';
import { SHAPE } from '../pptxgen-types.ts';
import { CHROME, CHROME_NAMES, colour, FONT, NO_MARGIN, typeSize, type Logo } from '../chrome.ts';
import { xmlSafe } from '../postprocess.ts';
import { inchBox, type Box } from '../units.ts';

/** The slide objects PptxGenJS 3.12 supports that the deck's shared type file does not declare yet. */
export type FrameSlideObject = PptxSlide & { background?: { color: string } };

/** Default awaiting the owner: bottom 520 per §1's logo row, against the footnote line at 495 (see above). */
export const PLACEHOLDER_LOGO = { rightEdge: 946.8, bottom: 520, maxW: 178.8, maxH: 38.9 } as const;

/** The logo of a placeholder slide: aspect kept inside 178.8 x 38.9 pt, right edge and bottom on the spec's lines. */
export function placeholderLogoBox(logo: { widthPx: number; heightPx: number }): Box {
  if (!(logo.widthPx > 0) || !(logo.heightPx > 0)) throw new RangeError('logo size must be positive');
  const scale = Math.min(PLACEHOLDER_LOGO.maxW / logo.widthPx, PLACEHOLDER_LOGO.maxH / logo.heightPx);
  const w = logo.widthPx * scale;
  const h = logo.heightPx * scale;
  return { x: PLACEHOLDER_LOGO.rightEdge - w, y: PLACEHOLDER_LOGO.bottom - h, w, h };
}

export const PLACEHOLDER_NAMES = { logo: 'placeholder logo' } as const;

export type FooterOptions = { previewMarker: string | null };

/** The black footer band, and on a preview build the marker text on it. */
export function addFooter(slide: PptxSlide, opts: FooterOptions): void {
  slide.addShape(SHAPE.rect, { ...inchBox(CHROME.footerBand), fill: { color: colour('ink') }, line: { type: 'none' }, objectName: CHROME_NAMES.footerBand });
  if (opts.previewMarker) {
    slide.addText(xmlSafe(opts.previewMarker), {
      ...inchBox(CHROME.previewMarker), fontFace: FONT, fontSize: typeSize('footnote'), italic: true,
      color: colour('white'), align: 'left', valign: 'middle', margin: NO_MARGIN, objectName: CHROME_NAMES.previewMarker,
    });
  }
}

export function addPlaceholderLogo(slide: PptxSlide, logo: Logo): void {
  slide.addImage({ data: logo.dataUri, ...inchBox(placeholderLogoBox(logo)), altText: 'Logo', objectName: PLACEHOLDER_NAMES.logo });
}

/** A ring with no fill: an ellipse outlined in the artwork gold (`goldRing`). */
export function addRing(slide: PptxSlide, box: Box, name: string, widthPt: number): void {
  // 'ellipse' is a PptxGenJS ShapeType value the shared SHAPE table does not list.
  slide.addShape('ellipse' as typeof SHAPE.rect, { ...inchBox(box), line: { type: 'solid', color: colour('goldRing'), width: widthPt }, objectName: name });
}
