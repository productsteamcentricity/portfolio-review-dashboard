// C-03 section-divider (deck-design-system.md §4; E-74; CR-0037): the client deck's divider, redrawn as shapes to its measured
// geometry (its own dividers are pictures with the title baked in): a light grey disc and the gold ring at the upper left, the ring
// see-through, the section's title as editable text, a thin vertical line, the black foot band, and at the upper right the logo
// (the logo, the line and the band are objects of the slide's layout, CR-0022). CR-0062: the logo stands on the white ground in its
// form for it, at the cover's place and size, with no plate behind it (the client deck's black rounded box is gone: it was a filled
// text box round the logo); the thin line starts under the logo, as the cover's bar. Whether a divider is emitted is the
// manifest's rule (a section with at least one slide; never two in a row; none in a single-section download), not this component's.

import type { PptxPresentation } from '../pptxgen-types.ts';
import { CHROME_NAMES, colour, fitLogo, FONT, LAYOUT_NAMES, layoutOf, NO_MARGIN, typeSize, type Logo } from '../chrome.ts';
import { cambria } from '../measure.ts';
import { xmlSafe } from '../postprocess.ts';
import { inchBox, type Box } from '../units.ts';
import { addDividerArt, DIVIDER_ART, addPreviewMarker, logoOnWhite, PLACEHOLDER_BAND, PLACEHOLDER_NAMES } from './placeholder-chrome.ts';
import { C01_LAYOUT } from './C-01-cover.ts';

export const C03_ID = 'C-03';

const TITLE = { w: 760, h: 84 } as const;
/** The widest title set at the large size; a longer one is set at 40 pt, as the client deck's two long ones. */
const LARGE_UP_TO = 480;
/** The centre of the title's line, in points: the client deck's three short titles share one place, its two long ones have their own. */
const CENTRE = { x: 492.5, y: 248.7 } as const;
const CENTRE_OF: Readonly<Record<string, { x: number; y: number }>> = {
  'Portfolio Holdings & Analytics': { x: 486.2, y: 231.8 },
  'Rebalancing Opportunities': { x: 480.2, y: 237.4 },
};

export const C03_LAYOUT = {
  /** The cover's place and size (CR-0062). */
  logo: C01_LAYOUT.logo,
  /** The ring and the title lie partly over the grey circle, and the title's box over the ring's, as on the client's slide. Nothing lies under the logo. */
  layering: [{ under: 'C-03 circle', over: ['C-03 ring', 'C-03 divider title'], contained: false }, { under: 'C-03 ring', over: ['C-03 divider title'], contained: false }],
} as const;

export const C03_NAMES = { circle: 'C-03 circle', ring: 'C-03 ring', line: 'C-03 line', title: 'C-03 divider title' } as const;

export type DividerOptions = { title: string; logo: Logo | null; previewMarker: string | null };

/** The size token of a title and the box it is centred in. */
export function dividerTitle(title: string): { role: 'dividerTitleLarge' | 'dividerTitle'; box: Box } {
  const c = CENTRE_OF[title] ?? CENTRE;
  return {
    role: cambria.width(title, typeSize('dividerTitleLarge'), true) <= LARGE_UP_TO ? 'dividerTitleLarge' : 'dividerTitle',
    box: { x: c.x - TITLE.w / 2, y: c.y - TITLE.h / 2, ...TITLE },
  };
}

export function renderC03(pptx: PptxPresentation, opts: DividerOptions): void {
  const layout = layoutOf(pptx, LAYOUT_NAMES.divider, opts.logo, () => [
    { rect: { ...inchBox(PLACEHOLDER_BAND), fill: { color: colour('ink') }, line: { type: 'none' }, objectName: CHROME_NAMES.footerBand } },
    { rect: { ...inchBox(DIVIDER_ART.line), fill: { color: colour('ink') }, line: { type: 'none' }, objectName: C03_NAMES.line } },
    ...(opts.logo ? [{ image: { data: logoOnWhite(opts.logo), ...inchBox(fitLogo(opts.logo, C03_LAYOUT.logo)), altText: 'Logo', objectName: PLACEHOLDER_NAMES.logo } }] : []),
  ]);
  const slide = pptx.addSlide({ masterName: layout });
  addDividerArt(slide, C03_NAMES);
  const title = xmlSafe(opts.title);
  const { role, box } = dividerTitle(title);
  slide.addText(title, {
    ...inchBox(box), fontFace: FONT, fontSize: typeSize(role), bold: true, color: colour('ink'),
    align: 'center', valign: 'middle', margin: NO_MARGIN, wrap: true, objectName: C03_NAMES.title,
  });
  addPreviewMarker(slide, opts.previewMarker);
}
