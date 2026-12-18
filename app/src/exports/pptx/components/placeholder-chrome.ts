// What the placeholder slides share (cover C-01, title C-02, section divider C-03, closing C-06; deck-design-system.md §1,
// §4): the black footer band with the preview marker (D-039 point 7), and the logo at the lower right, right edge 946.8 pt,
// bottom 520 pt, with no black plate (Q-39). The footer band and the lower-right logo are the only objects below the
// footnote line (y 495 pt) on these slides: they are chrome, as on every content slide.
// D207 (carry-over of the live deck's divider artwork): on C-02, C-03 and C-06 the band is the live divider's, y 475 to 540, so
// the logo, which is white, stands on black; and C-03 draws the live artwork (grey circle, gold ring, thin vertical line).
// CR-0022: that band and the logo are objects of the slide layout "Divider, dark foot band" (footBandSlide), never of the
// slide: View > Slide Master removes or replaces the logo once. The logo stands on black: its light form.
//
// DEFAULT AWAITING THE OWNER (design-system contradiction, not resolved here): §1 row "Logo, placeholder slides" puts
// the logo's bottom at 520 pt, while §1 ("No object may extend below the footnote line (y 495 pt)") and §8 item 4 forbid
// any object below 495. What is built keeps the specific row (bottom 520, on dividers and the closing slide). The two
// options (keep bottom 520 and exempt the logo in §1; or move the logo up to bottom 495) are in the M9a report.

import type { PptxPresentation, PptxSlide } from '../pptxgen-types.ts';
import { SHAPE } from '../pptxgen-types.ts';
import { CHROME, CHROME_NAMES, colour, FONT, LAYOUT_NAMES, layoutOf, NO_MARGIN, typeSize, type Logo } from '../chrome.ts';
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

/** The live divider's black band (measured on its 960 pt picture), behind the lower-right logo. */
export const PLACEHOLDER_BAND: Box = { x: 0, y: 475, w: 960, h: 65 };

export type FooterOptions = { previewMarker: string | null; /** The band drawn; the content slides' 19.4 pt band when absent. */ band?: Box };

/** The black footer band, and on a preview build the marker text on it. */
export function addFooter(slide: PptxSlide, opts: FooterOptions): void {
  slide.addShape(SHAPE.rect, { ...inchBox(opts.band ?? CHROME.footerBand), fill: { color: colour('ink') }, line: { type: 'none' }, objectName: CHROME_NAMES.footerBand });
  if (opts.previewMarker) {
    slide.addText(xmlSafe(opts.previewMarker), {
      ...inchBox(CHROME.previewMarker), fontFace: FONT, fontSize: typeSize('footnote'), italic: true,
      color: colour('white'), align: 'left', valign: 'middle', margin: NO_MARGIN, objectName: CHROME_NAMES.previewMarker,
    });
  }
}

/** A placeholder slide (C-02, C-03, C-06) on the "Divider, dark foot band" layout: the live divider's band and the logo. */
export function footBandSlide(pptx: PptxPresentation, logo: Logo | null): FrameSlideObject {
  const name = layoutOf(pptx, LAYOUT_NAMES.footBand, logo, () => [
    { rect: { ...inchBox(PLACEHOLDER_BAND), fill: { color: colour('ink') }, line: { type: 'none' }, objectName: CHROME_NAMES.footerBand } },
    ...(logo ? [{ image: { data: logo.dataUri, ...inchBox(placeholderLogoBox(logo)), altText: 'Logo', objectName: PLACEHOLDER_NAMES.logo } }] : []),
  ]);
  return pptx.addSlide({ masterName: name }) as FrameSlideObject;
}

/** On a preview build, the marker text on the layout's band (footBandSlide). */
export function addPreviewMarker(slide: PptxSlide, previewMarker: string | null): void {
  if (previewMarker) {
    slide.addText(xmlSafe(previewMarker), {
      ...inchBox(CHROME.previewMarker), fontFace: FONT, fontSize: typeSize('footnote'), italic: true,
      color: colour('white'), align: 'left', valign: 'middle', margin: NO_MARGIN, objectName: CHROME_NAMES.previewMarker,
    });
  }
}

/** A ring with no fill: an ellipse outlined in the artwork gold (`goldRing`). */
export function addRing(slide: PptxSlide, box: Box, name: string, widthPt: number): void {
  // 'ellipse' is a PptxGenJS ShapeType value the shared SHAPE table does not list.
  slide.addShape('ellipse' as typeof SHAPE.rect, { ...inchBox(box), line: { type: 'solid', color: colour('goldRing'), width: widthPt }, objectName: name });
}

type Pt = { x: number; y: number };
type PathPoint = { x: number; y: number; moveTo?: boolean; curve?: { type: 'cubic'; x1: number; y1: number; x2: number; y2: number } } | { close: true };

/** An arc round `c` from angle `a` to `b` (radians, y downward) as cubic curves of at most 30 degrees; the start point is not given. */
function arc(c: Pt, r: number, a: number, b: number): PathPoint[] {
  const n = Math.max(1, Math.ceil(Math.abs(b - a) / (Math.PI / 6)));
  const d = (b - a) / n;
  const k = (4 / 3) * Math.tan(d / 4) * r;
  return Array.from({ length: n }, (_, i) => {
    const p = a + i * d;
    const q = p + d;
    return {
      x: c.x + r * Math.cos(q), y: c.y + r * Math.sin(q),
      curve: { type: 'cubic' as const, x1: c.x + r * Math.cos(p) - k * Math.sin(p), y1: c.y + r * Math.sin(p) + k * Math.cos(p), x2: c.x + r * Math.cos(q) + k * Math.sin(q), y2: c.y + r * Math.sin(q) - k * Math.cos(q) },
    };
  });
}

/** The live divider's artwork in points, measured on its picture: the circles' centres and radii, and the thin line. Both
 * circles run off the slide's left edge (the ring off its top too), so each is drawn as the part on the slide. */
export const DIVIDER_ART = {
  circle: { x: 143.5, y: 245.5, r: 213 },
  ring: { x: 41.8, y: 47.3, r: 161.2, inner: 125.5 },
  line: { x: 887.4, y: 0, w: 1.6, h: 475 } as Box,
} as const;

/** The box round a circle's part on the slide (x and y at least 0). */
const onSlide = (c: { x: number; y: number; r: number }): Box => {
  const x = Math.max(0, c.x - c.r);
  const y = Math.max(0, c.y - c.r);
  return { x, y, w: c.x + c.r - x, h: c.y + c.r - y };
};

function addPath(slide: PptxSlide, box: Box, points: PathPoint[], fill: string, name: string): void {
  const rel = (v: number, o: number): number => (v - o) / 72;
  slide.addShape('custGeom' as typeof SHAPE.rect, {
    ...inchBox(box), fill: { color: fill }, line: { type: 'none' }, objectName: name,
    points: points.map((p) => ('close' in p ? p : {
      ...p, x: rel(p.x, box.x), y: rel(p.y, box.y),
      ...(p.curve ? { curve: { type: 'cubic', x1: rel(p.curve.x1, box.x), y1: rel(p.curve.y1, box.y), x2: rel(p.curve.x2, box.x), y2: rel(p.curve.y2, box.y) } } : {}),
    })),
  } as never);
}

/** The artwork: the grey circle, the gold ring over it and the thin line, as editable shapes. */
export function addDividerArt(slide: PptxSlide, names: { circle: string; ring: string; line: string }): void {
  const { circle: g, ring: o, line } = DIVIDER_ART;
  const down = Math.acos(-g.x / g.r); // where the grey circle meets the left edge, below and above its centre
  const at = (c: Pt, r: number, a: number): PathPoint => ({ x: c.x + r * Math.cos(a), y: c.y + r * Math.sin(a) });
  addPath(slide, onSlide(g), [{ ...(at(g, g.r, -down) as Pt), moveTo: true }, ...arc(g, g.r, -down, down), { close: true }], colour('stone'), names.circle);
  const top = (r: number): number => -Math.asin(o.y / r); // where a circle of the ring meets the top edge
  const left = (r: number): number => Math.acos(-o.x / r); // and the left edge
  addPath(slide, onSlide(o), [
    { ...(at(o, o.r, top(o.r)) as Pt), moveTo: true }, ...arc(o, o.r, top(o.r), left(o.r)),
    at(o, o.inner, left(o.inner)), ...arc(o, o.inner, left(o.inner), top(o.inner)), { close: true },
  ], colour('goldRing'), names.ring);
  slide.addShape(SHAPE.rect, { ...inchBox(line), fill: { color: colour('ink') }, line: { type: 'none' }, objectName: names.line });
}
