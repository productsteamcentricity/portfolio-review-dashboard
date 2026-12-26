// C-05 disclaimer (deck-design-system.md §4: "Approved disclaimer text, native, standard chrome"; E-73; Q-07, Q-40).
// The WORDING is the owner's (Q-07): this component writes none of its own. It takes the approved text as input (the
// app supplies config/disclaimer.json) and lays it out as native, editable text, one paragraph for each line of the
// text, in the standard chrome (header bar, title, logo on the bar, footer band). Should no text be supplied, the slide
// carries a clearly marked placeholder slot, and only a preview build may hold it: `disclaimerGuard` refuses a final (release) deck without the
// text (frame-build.ts calls it before anything is written). The text is never shrunk to fit: a text longer than the
// body box is refused, since the disclaimer appears exactly once.

import { SHAPE, type PptxPresentation } from '../pptxgen-types.ts';
import { chromeSlide, colour, FONT, NO_MARGIN, typeSize, type Logo, type SizeDeclaration } from '../chrome.ts';
import { plainDashes } from '../deck-format.ts';
import type { Measure } from '../measure.ts';
import { xmlSafe } from '../postprocess.ts';
import { inchBox, type Box } from '../units.ts';

export const C05_ID = 'C-05';
export const C05_TITLE = 'Disclaimer';

/** The approved disclaimer: its text (paragraphs split by a line break) and the source it came from (Q-07, D-023). */
export type DisclaimerText = { text: string; source: string | null };

/** The placeholder slot's marker: not disclaimer wording, a notice that the wording is missing. */
export const DISCLAIMER_PLACEHOLDER = '[DISCLAIMER TEXT NOT SUPPLIED: awaiting the approved source. Not for client use.]';

/** The client deck's slide 30, measured: a thin grey frame (0.40, 1.07, 12.64 x 3.63 in) with the text centred in it, 14 pt, and one
 * empty line after the first paragraph. */
export const C05_LAYOUT = { frame: { x: 28.8, y: 77, w: 910.1, h: 261.4 } as Box, body: { x: 35, y: 81, w: 897, h: 253 } as Box, lineFactor: 1.2 } as const;
export const C05_NAMES = { frame: 'C-05 frame', text: 'C-05 disclaimer text', placeholder: 'C-05 disclaimer placeholder' } as const;

/** The size drawn, declared (AC-20, decision D9's rule): the disclaimer's text at its own token (the live slide's size). */
export const C05_SIZES = { dense: false, roles: { [C05_NAMES.text]: 'disclaimer' } } as const satisfies SizeDeclaration;

/** The start of the placeholder notice: any text holding this (after normalising) is the placeholder, not wording. */
export const DISCLAIMER_PLACEHOLDER_MARKER = '[DISCLAIMER TEXT NOT SUPPLIED';

/** NFKC, then no whitespace, zero-width or control character, upper case: what the text shows, for comparison only. */
export function visibleForm(text: string): string {
  return text.normalize('NFKC').replace(/[\p{White_Space}\p{Cc}\p{Cf}\p{Zs}\p{Zl}\p{Zp}]/gu, () => '').toUpperCase();
}

const PLACEHOLDER_FORM = visibleForm(DISCLAIMER_PLACEHOLDER);
const MARKER_FORM = visibleForm(DISCLAIMER_PLACEHOLDER_MARKER);

/** Why this text is not approved wording; null when it may be shown as the approved disclaimer. */
export function disclaimerTextRefusal(text: unknown): string | null {
  if (typeof text !== 'string') return 'the disclaimer text is not a string';
  const form = visibleForm(text);
  if (form === '') return 'the disclaimer text has no visible character';
  if (form.includes(PLACEHOLDER_FORM) || form.includes(MARKER_FORM)) return 'the disclaimer text is, or holds, the placeholder notice';
  return null;
}

export function disclaimerFilled(d: DisclaimerText | null): d is DisclaimerText {
  return d !== null && typeof d === 'object' && disclaimerTextRefusal(d.text) === null;
}

/** The text as the slide prints it: no en or em dash (CR-0035's rule for every slide); the approved text itself is unchanged. */
const shown = (d: DisclaimerText): string => plainDashes(xmlSafe(d.text.trim()));

/** Why the deck may not be built with this disclaimer input; null when it may. */
export function disclaimerGuard(d: DisclaimerText | null, release: boolean, measure: Measure): string | null {
  if (!disclaimerFilled(d)) {
    if (!release) return null;
    const why = d !== null && typeof d === 'object' ? disclaimerTextRefusal((d as DisclaimerText).text) : null;
    return `A final deck is refused: the disclaimer text is not supplied${why ? ` (${why})` : ''}, and the placeholder may stand only in a preview build`;
  }
  const size = typeSize('disclaimer');
  const lines = measure.lines(shown(d), size, false, C05_LAYOUT.body.w);
  const need = (lines + (d.text.trim().includes('\n') ? 1 : 0)) * size * C05_LAYOUT.lineFactor;
  return need > C05_LAYOUT.body.h ? `The disclaimer text needs ${lines} lines and does not fit its one slide` : null;
}

export type DisclaimerOptions = { disclaimer: DisclaimerText | null; logo: Logo | null; previewMarker: string | null };

export function renderC05(pptx: PptxPresentation, opts: DisclaimerOptions): void {
  const filled = disclaimerFilled(opts.disclaimer);
  const footnote = filled && opts.disclaimer?.source ? xmlSafe(`Source: ${opts.disclaimer.source}`) : '';
  const slide = chromeSlide(pptx, { title: C05_TITLE, page: 1, pages: 1, logo: opts.logo, previewMarker: opts.previewMarker ? xmlSafe(opts.previewMarker) : null, footnote });
  slide.addShape(SHAPE.rect, { ...inchBox(C05_LAYOUT.frame), line: { type: 'solid', color: colour('grey85'), width: 1 }, objectName: C05_NAMES.frame });
  const text = filled ? shown(opts.disclaimer as DisclaimerText).replace('\n', () => '\n\n') : DISCLAIMER_PLACEHOLDER;
  slide.addText(text, {
    ...inchBox(C05_LAYOUT.body), fontFace: FONT, fontSize: typeSize('disclaimer'), bold: !filled, color: colour(filled ? 'textBody' : 'crit'),
    align: 'center', valign: 'top', margin: NO_MARGIN, wrap: true, objectName: filled ? C05_NAMES.text : C05_NAMES.placeholder,
  });
}
