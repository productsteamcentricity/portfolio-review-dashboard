// C-06 closing (deck-design-system.md §4 and §5; E-73; CR-0037): the client deck's last slide, redrawn to its measured layout: a thin
// black band at the top and the foot, the photograph at the left, "THANK YOU" on two lines at the right as editable text, and under it
// the logo in its form for a white ground (the owner's ruling: the "Centricity, Invictus Private Wealth" logo, not the old tagline).
// The bands and the logo are the layout's (CR-0022). The photograph is the one the repository holds (config/closing-picture.json);
// it is less tall than the client picture's, so its empty left edge is cropped and it stands about a tenth larger in the same frame.

import type { PptxPresentation } from '../pptxgen-types.ts';
import { colour, CHROME_NAMES, FONT, LAYOUT_NAMES, layoutOf, NO_MARGIN, typeSize, type Logo } from '../chrome.ts';
import { xmlSafe } from '../postprocess.ts';
import { inchBox, type Box } from '../units.ts';
import { addPreviewMarker, inches, logoOnWhite, PLACEHOLDER_NAMES } from './placeholder-chrome.ts';
import closing from '../../../config/closing-picture.json' with { type: 'json' };

export const C06_ID = 'C-06';
export const CLOSING_DEFAULT_TEXT = 'THANK\nYOU';

/** The photograph file's size in pixels. */
const PHOTO = { w: 1200, h: 918 } as const;

export const C06_LAYOUT = {
  topLine: inches(0, 0, 13.3334, 0.225),
  footBand: inches(0, 7.305, 13.3334, 0.195),
  picture: inches(0, 0.215, 8.34, 7.09),
  text: { x: 610.7, y: 126.2, w: 288, h: 174 } as Box,
  logo: inches(8.47, 4.344, 4.045, 0.88),
  /** The photograph touches the top band; a preview build's marker is a little taller than the thin foot band. */
  layering: [{ under: 'C-06 top line', over: ['C-06 photograph'], contained: false }, { under: 'C-06 photograph', over: ['chrome preview marker'], contained: false }, { under: 'chrome footer band', over: ['chrome preview marker'], contained: false }],
} as const;
export const C06_NAMES = { topLine: 'C-06 top line', picture: 'C-06 photograph', text: 'C-06 closing text' } as const;

export type ClosingOptions = { text: string | null; logo: Logo | null; previewMarker: string | null };

/** The largest box of the logo's shape in the place under the words, centred in it. */
function closingLogo(logo: Logo): Box {
  const b = C06_LAYOUT.logo;
  if (!(logo.widthPx > 0) || !(logo.heightPx > 0)) throw new RangeError('logo size must be positive');
  const k = Math.min(b.w / logo.widthPx, b.h / logo.heightPx);
  const [w, h] = [logo.widthPx * k, logo.heightPx * k];
  return { x: b.x + (b.w - w) / 2, y: b.y + (b.h - h) / 2, w, h };
}

export function renderC06(pptx: PptxPresentation, opts: ClosingOptions): void {
  const band = (box: Box, objectName: string) => ({ rect: { ...inchBox(box), fill: { color: colour('ink') }, line: { type: 'none' as const }, objectName } });
  const layout = layoutOf(pptx, LAYOUT_NAMES.closing, opts.logo, () => [
    band(C06_LAYOUT.topLine, C06_NAMES.topLine), band(C06_LAYOUT.footBand, CHROME_NAMES.footerBand),
    ...(opts.logo ? [{ image: { data: logoOnWhite(opts.logo), ...inchBox(closingLogo(opts.logo)), altText: 'Logo', objectName: PLACEHOLDER_NAMES.logo } }] : []),
  ]);
  const slide = pptx.addSlide({ masterName: layout });
  const p = C06_LAYOUT.picture;
  const full = (p.h / PHOTO.h) * PHOTO.w; // the whole photograph's width at the frame's height
  slide.addImage({
    data: closing.dataUri, x: p.x / 72, y: p.y / 72, w: full / 72, h: p.h / 72, sizing: { type: 'crop', x: (full - p.w) / 72, y: 0, w: p.w / 72, h: p.h / 72 },
    altText: 'Two hands clasped', objectName: C06_NAMES.picture,
  });
  slide.addText(xmlSafe(opts.text ?? CLOSING_DEFAULT_TEXT), {
    ...inchBox(C06_LAYOUT.text), fontFace: FONT, fontSize: typeSize('closingText'), bold: true, color: colour('ink'), charSpacing: 1.5,
    align: 'center', valign: 'middle', margin: NO_MARGIN, wrap: true, objectName: C06_NAMES.text,
  });
  addPreviewMarker(slide, opts.previewMarker);
}
