// What the frame slides share (cover C-01, section divider C-03, closing C-06; deck-design-system.md §1, §4): the black
// foot band with the preview marker (D-039 point 7), the divider's artwork, and the two forms of the logo. CR-0037: the cover, the
// dividers and the closing slide follow the client deck's measured geometry, the logo at the upper right (cover, dividers) or under
// the closing words, on a layout of their own each (CR-0022: View > Slide Master removes or replaces the logo once). CR-0062: on
// each of them the logo stands on the white ground in its form for it, with no shape behind it.

import type { PptxSlide } from '../pptxgen-types.ts';
import { SHAPE } from '../pptxgen-types.ts';
import { CHROME, CHROME_NAMES, colour, FONT, NO_MARGIN, typeSize, type Logo } from '../chrome.ts';
import { xmlSafe } from '../postprocess.ts';
import { inchBox, type Box } from '../units.ts';

export const PLACEHOLDER_NAMES = { logo: 'placeholder logo' } as const;

/** A box given in inches, as the client deck was measured. */
export const inches = (x: number, y: number, w: number, h: number): Box => ({ x: x * 72, y: y * 72, w: w * 72, h: h * 72 });

/** The logo's form for a white ground: its dark form; an uploaded logo as given. */
export const logoOnWhite = (logo: Logo): string => logo.darkUri ?? logo.dataUri;

/** The black foot band of the cover and the dividers (y 6.60 to 7.50 in). */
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

/** On a preview build, the marker text on the layout's band. */
export function addPreviewMarker(slide: PptxSlide, previewMarker: string | null): void {
  if (previewMarker) {
    slide.addText(xmlSafe(previewMarker), {
      ...inchBox(CHROME.previewMarker), fontFace: FONT, fontSize: typeSize('footnote'), italic: true,
      color: colour('white'), align: 'left', valign: 'middle', margin: NO_MARGIN, objectName: CHROME_NAMES.previewMarker,
    });
  }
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
 * circles run off the slide's left edge (the ring off its top too) and the disc under the band, so each is drawn as its part seen.
 * CR-0062: the thin line starts under the logo (0.76 in from the top, as the cover's bar), which stands on the white ground. */
export const DIVIDER_ART = {
  circle: { x: 128.2, y: 259.2, r: 226.8 },
  ring: { x: 43.2, y: 48.2, r: 160.6, inner: 123.8 },
  line: { x: 887, y: 54.72, w: 3, h: PLACEHOLDER_BAND.y - 54.72 } as Box,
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

/** The artwork: the grey circle and the gold ring over it, as editable shapes. The thin line is the layout's, below the logo. */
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
