// What the frame slides share (cover C-01, title C-02, section divider C-03, closing C-06; deck-design-system.md §1, §4): the black
// foot band with the preview marker (D-039 point 7), the divider's artwork, and the two forms of the logo. CR-0037: the cover, the
// dividers and the closing slide follow the client deck's measured geometry, the logo at the upper right (cover, dividers) or under
// the closing words, on a layout of their own each (CR-0022: View > Slide Master removes or replaces the logo once).
// C-02, off by default, keeps the layout "Divider, dark foot band" (footBandSlide): the band y 475 to 540 and the logo on it, right
// edge 946.8 pt, bottom 520 pt, in its light form.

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

/** A box given in inches, as the client deck was measured. */
export const inches = (x: number, y: number, w: number, h: number): Box => ({ x: x * 72, y: y * 72, w: w * 72, h: h * 72 });

/** The logo's form for a white ground: its dark form; an uploaded logo as given. */
export const logoOnWhite = (logo: Logo): string => logo.darkUri ?? logo.dataUri;

/** The black foot band of the cover, the dividers and C-02 (y 6.60 to 7.50 in). */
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

/** The title slide (C-02) on the "Divider, dark foot band" layout: the foot band and the logo. */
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

/** The divider's artwork in points, measured on the client deck's (CR-0037): the circles' centres and radii, and the thin line. The
 * circles run off the slide's left edge (the ring off its top too) and the disc under the band, so each is drawn as its part seen. */
export const DIVIDER_ART = {
  circle: { x: 128.2, y: 259.2, r: 226.8 },
  ring: { x: 43.2, y: 48.2, r: 160.6, inner: 123.8 },
  line: { x: 887, y: 0, w: 3, h: PLACEHOLDER_BAND.y } as Box,
} as const;

/** The box round a circle's part on the slide above the foot band (x and y at least 0). */
const onSlide = (c: { x: number; y: number; r: number }): Box => {
  const x = Math.max(0, c.x - c.r);
  const y = Math.max(0, c.y - c.r);
  return { x, y, w: c.x + c.r - x, h: Math.min(PLACEHOLDER_BAND.y, c.y + c.r) - y };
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

/** The artwork: the grey circle and the gold ring over it, as editable shapes. The thin line is the layout's, under the logo. */
export function addDividerArt(slide: PptxSlide, names: { circle: string; ring: string }): void {
  const { circle: g, ring: o } = DIVIDER_ART;
  const edge = Math.acos(-g.x / g.r); // where the grey disc meets the left edge, below and above its centre
  const foot = Math.asin((PLACEHOLDER_BAND.y - g.y) / g.r); // and the foot band, right of its centre
  const at = (c: Pt, r: number, a: number): PathPoint => ({ x: c.x + r * Math.cos(a), y: c.y + r * Math.sin(a) });
  addPath(slide, onSlide(g), [
    { ...(at(g, g.r, -edge) as Pt), moveTo: true }, ...arc(g, g.r, -edge, foot), at(g, g.r, Math.PI - foot), ...arc(g, g.r, Math.PI - foot, edge), { close: true },
  ], colour('dividerGrey'), names.circle);
  const top = (r: number): number => -Math.asin(o.y / r); // where a circle of the ring meets the top edge
  const left = (r: number): number => Math.acos(-o.x / r); // and the left edge
  addPath(slide, onSlide(o), [
    { ...(at(o, o.r, top(o.r)) as Pt), moveTo: true }, ...arc(o, o.r, top(o.r), left(o.r)),
    at(o, o.inner, left(o.inner)), ...arc(o, o.inner, left(o.inner), top(o.inner)), { close: true },
  ], colour('goldRing'), names.ring);
}
