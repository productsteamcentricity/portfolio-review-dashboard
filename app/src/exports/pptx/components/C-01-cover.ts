// C-01 cover (CR-0037; brief C1): the client deck's cover, redrawn as shapes to its measured geometry: a white ground, a gold, a tan
// and a white circle at the upper left, a thin black bar at the right, the black foot band, and the logo at the upper right in its
// form for a white ground (an object of the slide's layout, CR-0022). One text box, centred on the slide's height, holds everything:
// "PORTFOLIO REVIEW" (44 pt bold), the name chosen for the review (28 pt bold, capitals) and the review's as-on date (16 pt bold
// italic, right: "5 March, 2031").
//
// No name chosen: no name line, the date only. No date set: no date line. Never a guessed name, never "Family", never today's date.
// The box here is taller than the client file's (0.90 in, which its text overflows evenly above and below); it has the same centre,
// so the words stand at the same places and inside their box.
// CR-0037 replaces the black placeholder cover and its optional picture (E-138, "awaiting the owner").

import type { PptxPresentation, PptxTextRun } from '../pptxgen-types.ts';
import { SHAPE } from '../pptxgen-types.ts';
import { CHROME_NAMES, colour, fitLogo, FONT, LAYOUT_NAMES, layoutOf, typeSize, type Logo } from '../chrome.ts';
import type { Measure } from '../measure.ts';
import { deckLongDate } from '../deck-format.ts';
import { xmlSafe } from '../postprocess.ts';
import { inchBox, type Box } from '../units.ts';
import { addPreviewMarker, inches, logoOnWhite, PLACEHOLDER_BAND, PLACEHOLDER_NAMES } from './placeholder-chrome.ts';

export const C01_ID = 'C-01';
/** The report's name, on the cover (in capitals) and on the title slide C-02. */
export const COVER_DEFAULT_TEXT = 'Portfolio Review';

/** Measured on the client deck's slide 1, in inches; the logo's box is a little taller than the client's, whose logo is trimmed closer. */
export const C01_LAYOUT = {
  gold: inches(-1.35, 0.45, 6.31, 6.31),
  tan: inches(-1.63, -1.56, 4.46, 4.46),
  white: inches(-0.63, -0.56, 2.46, 2.46),
  bar: inches(13.01, 0.76, 0.06, 5.84),
  logo: inches(11.21, 0.215, 2.02, 0.44),
  text: inches(5.1, 1.4, 7.5, 4.7),
  /** The circles lie over one another, the foot band over the gold one, and the bar ends on the band, as on the client's slide. */
  layering: [{ under: 'C-01 gold circle', over: ['C-01 tan circle', 'C-01 white circle', 'chrome footer band'], contained: false }, { under: 'chrome footer band', over: ['C-01 bar'], contained: false }],
} as const;

export const C01_NAMES = { gold: 'C-01 gold circle', tan: 'C-01 tan circle', white: 'C-01 white circle', bar: 'C-01 bar', text: 'C-01 cover text' } as const;

/** The name is set smaller only when it takes more than three lines, and never under 16 pt. */
const NAME_LINES = 3;
const NAME_FLOOR = 16;
/** PptxGenJS' own insets of a text box, as the client's (0.1 in left and right). */
const INSET = 7.2;

export type CoverOptions = { name: string | null; asOnDay: number | null; logo: Logo | null; previewMarker: string | null; measure: Measure };

/** The size the cover's name is set at. */
export function coverNameSize(name: string, measure: Measure): number {
  let z = typeSize('coverName');
  while (z > NAME_FLOOR && measure.lines(name, z, true, C01_LAYOUT.text.w - 2 * INSET) > NAME_LINES) z -= 1;
  return z;
}

export function renderC01(pptx: PptxPresentation, opts: CoverOptions): void {
  const layout = layoutOf(pptx, LAYOUT_NAMES.cover, opts.logo, () => [
    ...(opts.logo ? [{ image: { data: logoOnWhite(opts.logo), ...inchBox(fitLogo(opts.logo, C01_LAYOUT.logo)), altText: 'Logo', objectName: PLACEHOLDER_NAMES.logo } }] : []),
  ]);
  const slide = pptx.addSlide({ masterName: layout });
  const circle = (box: Box, fill: string, name: string): void => { slide.addShape(SHAPE.ellipse, { ...inchBox(box), fill: { color: fill }, line: { type: 'none' }, objectName: name }); };
  circle(C01_LAYOUT.gold, colour('gold'), C01_NAMES.gold);
  circle(C01_LAYOUT.tan, colour('tan'), C01_NAMES.tan);
  circle(C01_LAYOUT.white, colour('white'), C01_NAMES.white);
  // the band is the slide's own here: the gold circle runs under it, and a layout's objects lie under the slide's
  slide.addShape(SHAPE.rect, { ...inchBox(PLACEHOLDER_BAND), fill: { color: colour('ink') }, line: { type: 'none' }, objectName: CHROME_NAMES.footerBand });
  slide.addShape(SHAPE.rect, { ...inchBox(C01_LAYOUT.bar), fill: { color: colour('ink') }, line: { type: 'none' }, objectName: C01_NAMES.bar });

  const title = typeSize('coverTitle');
  const name = xmlSafe(opts.name ?? '').trim().toUpperCase();
  const blank = (): PptxTextRun => ({ text: ' ', options: { fontSize: title, breakLine: true, align: 'center' } });
  const runs: PptxTextRun[] = [
    { text: COVER_DEFAULT_TEXT.toUpperCase(), options: { fontSize: title, bold: true, breakLine: true, align: 'center' } },
    ...(name === '' ? [] : [blank(), { text: name, options: { fontSize: coverNameSize(name, opts.measure), bold: true, breakLine: true, align: 'center' as const } }]),
    ...(opts.asOnDay === null ? [] : [blank(), blank(), { text: deckLongDate(opts.asOnDay), options: { fontSize: typeSize('coverDate'), bold: true, italic: true, align: 'right' as const } }]),
  ];
  delete (runs[runs.length - 1]!.options as { breakLine?: boolean }).breakLine;
  slide.addText(runs, { ...inchBox(C01_LAYOUT.text), fontFace: FONT, color: colour('ink'), valign: 'middle', margin: [INSET, INSET, 3.6, 3.6], wrap: true, objectName: C01_NAMES.text });
  addPreviewMarker(slide, opts.previewMarker);
}
