// C-01 cover (deck-design-system.md §4; E-138): the brand cover. The supplied artwork is not in the repository, so
// without an image the cover is a native placeholder (ink ground, gold ring, the cover text, a gold rule): no
// full-slide picture and nothing that names a client. With an image (a PNG or JPEG data URI the caller supplies)
// the picture is the whole slide content, fitted inside the content box (x 13 to 947, y 13 to 495) with its aspect.
// The cover carries no logo (§1). The placeholder's layout and its default text are defaults awaiting the owner.

import type { PptxPresentation } from '../pptxgen-types.ts';
import { colour, FONT, NO_MARGIN } from '../chrome.ts';
import { xmlSafe } from '../postprocess.ts';
import { inchBox, type Box } from '../units.ts';
import { addFooter, addRing, type FrameSlideObject } from './placeholder-chrome.ts';

export const C01_ID = 'C-01';
/** Default cover text: awaiting the owner (the documents define no cover wording). */
export const COVER_DEFAULT_TEXT = 'Portfolio Review';
export const COVER_TEXT_PT = 54;

export const C01_LAYOUT = {
  ring: { x: 60, y: 170, w: 200, h: 200 } as Box,
  ringWidth: 5,
  text: { x: 300, y: 225, w: 647, h: 80 } as Box,
  rule: { x: 300, y: 313, w: 160, h: 3.6 } as Box,
  artwork: { x: 13, y: 13, w: 934, h: 482 } as Box,
} as const;

export const C01_NAMES = { ring: 'C-01 ring', text: 'C-01 cover text', rule: 'C-01 rule', artwork: 'C-01 cover artwork' } as const;

export type CoverArtwork = { dataUri: string; widthPx: number; heightPx: number };
export type CoverOptions = { text: string | null; artwork: CoverArtwork | null; previewMarker: string | null };

/** The artwork fitted into the artwork box: aspect kept, centred. */
export function fitArtwork(a: { widthPx: number; heightPx: number }, box: Box = C01_LAYOUT.artwork): Box {
  if (!(a.widthPx > 0) || !(a.heightPx > 0)) throw new RangeError('cover artwork size must be positive');
  const scale = Math.min(box.w / a.widthPx, box.h / a.heightPx);
  const w = a.widthPx * scale;
  const h = a.heightPx * scale;
  return { x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h };
}

export function renderC01(pptx: PptxPresentation, opts: CoverOptions): void {
  const slide = pptx.addSlide() as FrameSlideObject;
  slide.background = { color: colour('ink') };
  if (opts.artwork) {
    if (!/^data:image\/(?:png|jpeg);base64,/.test(opts.artwork.dataUri)) throw new Error('the cover artwork must be a PNG or JPEG data URI');
    slide.addImage({ data: opts.artwork.dataUri, ...inchBox(fitArtwork(opts.artwork)), altText: 'Cover artwork', objectName: C01_NAMES.artwork });
  } else {
    addRing(slide, C01_LAYOUT.ring, C01_NAMES.ring, C01_LAYOUT.ringWidth);
    slide.addText(xmlSafe(opts.text ?? COVER_DEFAULT_TEXT), {
      ...inchBox(C01_LAYOUT.text), fontFace: FONT, fontSize: COVER_TEXT_PT, bold: true, color: colour('white'),
      align: 'left', valign: 'middle', margin: NO_MARGIN, wrap: true, objectName: C01_NAMES.text,
    });
    slide.addShape('rect', { ...inchBox(C01_LAYOUT.rule), fill: { color: colour('gold') }, line: { type: 'none' }, objectName: C01_NAMES.rule });
  }
  addFooter(slide, { previewMarker: opts.previewMarker });
}
