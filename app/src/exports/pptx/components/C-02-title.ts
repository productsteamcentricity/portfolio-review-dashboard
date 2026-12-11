// C-02 title slide (deck-design-system.md §4 row C-02, §2.2 "Title slide"; E-138, DA-02): the slide right after the cover
// in every deck that holds the frame. Native and editable, as the divider C-03: white ground, the gold ring (C-03's ring),
// three stacked text boxes (report name 28 pt bold, family label 54 pt bold, date line 28 pt bold), a gold rule, the
// analyst's logo at the lower right (none chosen: no picture), the footer band with the preview marker.
//
// The words are decision D35, the Moderator's decision under the owner's delegation of 10 Dec 2026 (he can overturn it):
//   - the report name is "Portfolio Review", the cover's own default text (COVER_DEFAULT_TEXT, imported, not retyped). The
//     review mode is NOT printed on any slide (D7, the same delegation: the mode is a file property only); a With
//     Rebalancing deck is not built, and this slide prints the same report name whatever the mode;
//   - the family label exactly as the screen's review bar prints it (the overview's meta.familyLabel);
//   - the date line "Portfolio as on <date>", the phrase the other slides print, taken from C-13's observationLead (one
//     wording), without its full stop. The date is the analyst-set "As-on date of the review", the same date every slide
//     prints; never today's date.
//   - a missing label or date draws NO box: never a dash alone, never today's date, never a guessed value.
// Not built here: the grey circle, the black rule and band of the design row (as C-01 and C-03: default awaiting the
// owner); the legacy ordinal superscript on the date.
//
// W-118a, decisions D44, D55 and D58 (each the Moderator's decision under the owner's delegation of 10 Dec 2026, he can
// overturn it; none is the owner's ruling):
//   - D44: the family label is printed in its normalised form (checkLabel's: trimmed, inner runs of spaces collapsed);
//     when it is the review bar's default word "Family" (exactly, after normalising; typed or not: the bar cannot tell
//     them apart; "family" in lower case is printed) no label box is drawn and the date moves up;
//   - D55: at a client or adviser scope the scope's own label (the words the scope picker and the other slides print) is
//     the first paragraph of the existing date box, with no full stop and no new box; nothing new at family scope. A
//     family label that cannot fit beside it is left out (never a refused deck, D26's principle);
//   - D58: a scope label too long to fit even with no family label prints the position word of the deck's file name
//     ("Client 1" / "Adviser 2") in its place.
// A typed (non-default) label at family scope keeps the fixed layout of W-120, byte for byte; every other case flows.
// Known issue (D35 addition): with no cover artwork the placeholder cover also prints "Portfolio Review", so two
// consecutive slides show the same words until the artwork is supplied; the cover is unchanged.

import type { PptxPresentation } from '../pptxgen-types.ts';
import { colour, FONT, NO_MARGIN, typeSize, type Logo, type SizeDeclaration, type TextBoxBudget, type TypeRole } from '../chrome.ts';
import { xmlSafe } from '../postprocess.ts';
import { inchBox, type Box } from '../units.ts';
import type { Measure } from '../measure.ts';
import { checkLabel, DEFAULT_FAMILY_LABEL } from '../../../views/labels.ts';
import { COVER_DEFAULT_TEXT } from './C-01-cover.ts';
import { C03_LAYOUT } from './C-03-section-divider.ts';
import { observationLead } from './C-13-observations-narrative.ts';
import { addFooter, addPlaceholderLogo, addRing, type FrameSlideObject } from './placeholder-chrome.ts';

export const C02_ID = 'C-02';

/** The sizes drawn, declared (AC-20, decision D9's rule): tokens of tokens.json "type". */
export const C02_SIZES = {
  dense: false,
  roles: { 'C-02 report name': 'titleSlideReport', 'C-02 family label': 'titleSlideName', 'C-02 date': 'titleSlideReport' },
} as const satisfies SizeDeclaration;

/** Line height: 1.2 x the size, as every measured box of the deck (9 pt -> 10.8). */
const LINE = 1.2;
/**
 * The most lines a checkLabel-valid label (at most 40 code points, no en or em dash) can take at 54 pt bold in 767 pt,
 * measured with the committed Cambria table: 5 (for example "% % % % %%%%%%%%%% %%%%% %%%%%%%%%%%%%%%", or the same
 * with "W"). Six cannot happen: each wrap needs more than 767 pt on a line plus the next word, at least 15 code points of
 * the widest glyph (975.59/1000 em), and three disjoint such runs need 45 > 40. A 40-character "W" label in words of 9
 * takes 4.
 */
export const C02_FAMILY_LINES = 5;

/**
 * The declared layout (ticket check 12, amendment 2): x and width as C-03's title, the ring as C-03's; three boxes
 * stacked inside the content area (y 70 to 495) with declared gaps of 8 pt; each box holds its worst case at its declared
 * size (no shrink to fit, no smaller fallback size). Positions are defaults awaiting the owner, as C-03's.
 */
const X = 180;
const W = 767;
const GAP = 8;
const REPORT_H = Math.ceil(28 * LINE); // 34: one line at titleSlideReport
const FAMILY_H = C02_FAMILY_LINES * 54 * LINE; // 324: five lines at titleSlideName
const REPORT_Y = 72;
const FAMILY_Y = REPORT_Y + REPORT_H + GAP; // 114
const DATE_Y = FAMILY_Y + FAMILY_H + GAP; // 446
const RULE_Y = DATE_Y + REPORT_H + GAP; // 488
export const C02_LAYOUT = {
  ring: C03_LAYOUT.ring,
  ringWidth: C03_LAYOUT.ringWidth,
  report: { x: X, y: REPORT_Y, w: W, h: REPORT_H } as Box,
  family: { x: X, y: FAMILY_Y, w: W, h: FAMILY_H } as Box,
  date: { x: X, y: DATE_Y, w: W, h: REPORT_H } as Box,
  rule: { x: X, y: RULE_Y, w: 120, h: 3.6 } as Box,
  gap: GAP,
  lineHeight: LINE,
  familyLines: C02_FAMILY_LINES,
  /** Report name, family label, date line, preview marker (§8 item 7). */
  textBoxBudget: 4 as TextBoxBudget,
} as const;

export const C02_NAMES = { ring: 'C-02 ring', report: 'C-02 report name', family: 'C-02 family label', date: 'C-02 date', rule: 'C-02 rule' } as const;

export type C02Options = {
  /** The family label as the review bar prints it; null or empty: no family box. */
  familyLabel: string | null;
  /** The analyst-set as-on date of the review ("D Mon YYYY"); null: no date box. */
  asOnText: string | null;
  /** W-118a (D55): the deck's scope label at a client or adviser scope; null or absent at family scope (nothing printed). */
  scopeLabel?: string | null;
  /** W-118a (D58): the position word of the deck's file name ("Client 1" / "Adviser 2"), printed when the label cannot fit. */
  scopeWord?: string | null;
  logo: Logo | null;
  previewMarker: string | null;
  measure: Measure;
};

/** The date line: the other slides' "Portfolio as on <date>." (C-13 observationLead), without its full stop. */
export function c02DateLine(asOnText: string): string {
  const line = observationLead('', asOnText)[1];
  if (line === undefined || !line.endsWith('.')) throw new Error('C-02: the as-on sentence has changed its form');
  return line.slice(0, -1);
}

/**
 * The text of each box before the fit, or null where no box is drawn. A label that fails checkLabel is a caller's error
 * (throws). The family label is the normalised one (checkLabel's), and none when that is the default word "Family" (D44).
 */
export function c02Text(opts: Pick<C02Options, 'familyLabel' | 'asOnText' | 'scopeLabel'>): { report: string; family: string | null; scope: string | null; date: string | null } {
  const raw = opts.familyLabel === null ? '' : opts.familyLabel.trim();
  let family: string | null = null;
  if (raw !== '') {
    const c = checkLabel(opts.familyLabel as string);
    if (!c.ok) throw new Error(`C-02: the family label is refused: ${c.reason}`);
    family = c.label === DEFAULT_FAMILY_LABEL ? null : c.label;
  }
  const scope = opts.scopeLabel == null ? '' : opts.scopeLabel.trim();
  const asOn = opts.asOnText === null ? '' : opts.asOnText.trim();
  return { report: COVER_DEFAULT_TEXT, family, scope: scope === '' ? null : scope, date: asOn === '' ? null : c02DateLine(asOn) };
}

/** The content area's lower edge (y 70 to 495, the declared layout above): the rule ends on or above it. */
const BOTTOM = 495;
const NAME_LINE = 54 * LINE; // 64.8
const REPORT_LINE = 28 * LINE; // 33.6

export type C02Plan = {
  family: string | null;
  /** The date box's paragraphs: the scope line (if any), then the date line (if any). */
  dateLines: string[];
  boxes: { family: Box | null; date: Box | null; rule: Box };
  /** True when the boxes are the fixed W-120 layout (a typed label at family scope, or no scope and no flow needed). */
  fixed: boolean;
  /** What was left out or replaced to fit, never a refused deck: D55 and D58. */
  fallback: { familyLeftOut: boolean; scopeWord: boolean };
};

/**
 * Where each box goes (W-118a). A typed label at family scope: the fixed layout. Otherwise the boxes flow from y 114 (8 pt
 * under the report name): [family label, n lines x 64.8] then [date box: scope line(s) and date line, lines x 33.6], each
 * followed by 8 pt, then the rule. The rule must end by y 495: 114 + 64.8n + 8 + 33.6(s + d) + 8 + 3.6 <= 495. Never throws.
 */
export function c02Plan(opts: Pick<C02Options, 'familyLabel' | 'asOnText' | 'scopeLabel' | 'scopeWord'>, measure: Measure): C02Plan {
  const t = c02Text(opts);
  const lines = (text: string, size: number): number => measure.lines(xmlSafe(text), size, true, W);
  if (t.scope === null && t.family !== null) {
    return {
      family: t.family, dateLines: t.date === null ? [] : [t.date],
      boxes: { family: C02_LAYOUT.family, date: t.date === null ? null : C02_LAYOUT.date, rule: C02_LAYOUT.rule },
      fixed: true, fallback: { familyLeftOut: false, scopeWord: false },
    };
  }
  const d = t.date === null ? 0 : 1;
  const top = FAMILY_Y;
  const ends = (n: number, s: number): number => {
    let y = top;
    if (n > 0) y += n * NAME_LINE + GAP;
    if (s + d > 0) y += (s + d) * REPORT_LINE + GAP;
    return y + C02_LAYOUT.rule.h;
  };
  const room = (n: number, s: number): boolean => ends(n, s) <= BOTTOM + 1e-9;
  let scope = t.scope;
  let scopeWord = false;
  if (scope !== null && !room(0, lines(scope, 28))) {
    const word = opts.scopeWord == null ? '' : opts.scopeWord.trim();
    scope = word !== '' && room(0, lines(word, 28)) ? word : null;
    scopeWord = true;
  }
  const s = scope === null ? 0 : lines(scope, 28);
  let family = t.family;
  const n = family === null ? 0 : lines(family, 54);
  const familyLeftOut = family !== null && !room(n, s);
  if (familyLeftOut) family = null;
  let y = top;
  let familyBox: Box | null = null;
  if (family !== null) {
    familyBox = { x: X, y, w: W, h: n * NAME_LINE };
    y += familyBox.h + GAP;
  }
  const dateLines = [...(scope === null ? [] : [scope]), ...(t.date === null ? [] : [t.date])];
  let dateBox: Box | null = null;
  if (dateLines.length > 0) {
    dateBox = { x: X, y, w: W, h: (s + d) * REPORT_LINE };
    y += dateBox.h + GAP;
  }
  return { family, dateLines, boxes: { family: familyBox, date: dateBox, rule: { ...C02_LAYOUT.rule, y } }, fixed: false, fallback: { familyLeftOut, scopeWord } };
}

function addLine(slide: FrameSlideObject, text: string | string[], box: Box, size: TypeRole, name: string, valign: 'top' | 'middle' | 'bottom'): void {
  const body = typeof text === 'string' ? xmlSafe(text)
    : text.map((p, i) => ({ text: xmlSafe(p), options: i < text.length - 1 ? { breakLine: true } : {} }));
  slide.addText(body, {
    ...inchBox(box), fontFace: FONT, fontSize: typeSize(size), bold: true, color: colour('ink'),
    align: 'left', valign, margin: NO_MARGIN, wrap: true, objectName: name,
  });
}

export function renderC02(pptx: PptxPresentation, opts: C02Options): void {
  const t = c02Text(opts);
  const L = C02_LAYOUT;
  const fits = (text: string, role: TypeRole, lines: number): boolean => opts.measure.lines(xmlSafe(text), typeSize(role), true, L.report.w) <= lines;
  if (!fits(t.report, 'titleSlideReport', 1)) throw new Error('C-02: the report name does not fit its line');
  // A checkLabel-valid label in its normalised form takes at most C02_FAMILY_LINES lines (see there): this cannot fail.
  if (t.family !== null && !fits(t.family, 'titleSlideName', L.familyLines)) throw new Error(`C-02: the family label needs more than ${L.familyLines} lines`);
  if (t.date !== null && !fits(t.date, 'titleSlideReport', 1)) throw new Error('C-02: the date line does not fit its line');
  const p = c02Plan(opts, opts.measure);
  const slide = pptx.addSlide() as FrameSlideObject;
  slide.background = { color: colour('white') };
  addRing(slide, L.ring, C02_NAMES.ring, L.ringWidth);
  addLine(slide, t.report, L.report, 'titleSlideReport', C02_NAMES.report, 'bottom');
  if (p.family !== null && p.boxes.family) addLine(slide, p.family, p.boxes.family, 'titleSlideName', C02_NAMES.family, p.fixed ? 'middle' : 'top');
  if (p.boxes.date) addLine(slide, p.dateLines.length === 1 ? p.dateLines[0] as string : p.dateLines, p.boxes.date, 'titleSlideReport', C02_NAMES.date, 'top');
  slide.addShape('rect', { ...inchBox(p.boxes.rule), fill: { color: colour('gold') }, line: { type: 'none' }, objectName: C02_NAMES.rule });
  if (opts.logo) addPlaceholderLogo(slide, opts.logo);
  addFooter(slide, { previewMarker: opts.previewMarker });
}
