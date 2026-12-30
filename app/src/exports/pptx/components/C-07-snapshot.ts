// C-07 Review Snapshot (CR-0050: the owner's design of 28 Dec 2026, in every deck): "Our view" across the page, "What is working" as
// cards at the left, "What needs attention" as rows at the right with what the plan does or the next step beside each, and the strip at
// the foot: what the plan changes, or where the portfolio stands. Every box is a native shape with its own text; what it says is
// commentary/snapshot-design.ts'. Fewer cards or rows are taller, with larger type, so the page is always full.
// It replaces the slide of one text box (CR-0041) and the Snapshot (Proposed) (CR-0047); C-07-review-snapshot.ts is drawn by no deck.

import { SHAPE, type PptxPresentation, type PptxSlide, type PptxTextRun } from '../pptxgen-types.ts';
import { chromeSlide, colour, FONT, NO_MARGIN, typeSize, type Logo } from '../chrome.ts';
import type { Measure } from '../measure.ts';
import { xmlSafe } from '../postprocess.ts';
import { deckFootnote, type FootSentence } from '../deck-notes.ts';
import { inchBox, type Box } from '../units.ts';
import type { SnapshotDesign, SnapshotMeasure } from '../../../commentary/snapshot-design.ts';
import type { SnapshotRow } from '../../../commentary/snapshot-rows.ts';
import { C07_ID, C07_TITLE } from './C-07-review-snapshot.ts';

export { C07_ID, C07_TITLE };
/** Printed where the engine found nothing to change, and where it could not read the portfolio. */
export const C07_NO_ROWS = 'No finding of this review calls for a change.';
export const C07_NOTHING = 'The findings are not available for this portfolio.';
export const C07_HEADS = { view: 'OUR VIEW', working: 'What is working', attention: 'What needs attention', plan: 'WHAT THE PLAN CHANGES', stands: 'WHERE THE PORTFOLIO STANDS', next: 'NEXT STEPS', inPlan: 'IN THE PLAN', nextStep: 'NEXT STEP' } as const;

/** Points on the 960 x 540 page, measured on the owner's slide. */
export const C07_LAYOUT = {
  view: { x: 13, y: 74.9, w: 932.4, h: 36 }, bar: 6.5,
  headY: 121, headH: 21.6, mark: { w: 8.6, h: 17.3 },
  body: { y: 148.3, h: 285.2 },
  cards: { x: 13, w: 295.2, gap: 5.7, bar: 5 },
  rows: { x: 320.4, w: 625, gap: 4, figure: 108, text: 118, textW: 358.6, rule: 482.4, tag: 491, tagW: 128 },
  strip: { x: 13, y: 439.2, w: 932.4, h: 47.5, label: 116, measures: 123.1, measuresW: 466.4, steps: 597.6, stepsW: 327.6 },
  /** Title, footnote and marker; our view; two headings; four cards; six rows of text, figure and tag; the strip's heading, four measures and the steps. */
  textBoxBudget: 34,
} as const;
const LINE = 1.2;
/** PowerPoint and LibreOffice set a line a little wider than the table of widths: a text is fitted to a little less than its box. */
const TIGHT = 0.96;

export type SnapshotOptions = { logo: Logo | null; measure: Measure; previewMarker: string | null; footnote: readonly FootSentence[]; /** Whether the engine read the portfolio. */ read: boolean };
export type SnapshotResult = { pages: 1; footnote: string; dropped: string[]; objects: number; charts: [] };

type Run = { text: string; size: number; bold?: boolean; color: Parameters<typeof colour>[0]; /** Ends the line, with this much space after it. */ end?: number };
const runsOf = (runs: readonly Run[]): PptxTextRun[] => runs.map((r) => ({ text: xmlSafe(r.text), options: { fontSize: r.size, bold: r.bold === true, color: colour(r.color), ...(r.end === undefined ? {} : { breakLine: true, paraSpaceAfter: r.end }) } }));

/** The largest size, by halves of a point, whose text fits; the smallest where none does. */
function largest(from: number, to: number, fits: (size: number) => boolean): number {
  for (let s = from; s > to; s -= 0.5) if (fits(s)) return s;
  return to;
}

export function renderSnapshot(pptx: PptxPresentation, d: SnapshotDesign, opts: SnapshotOptions): SnapshotResult {
  const { measure } = opts, L = C07_LAYOUT;
  const foot = deckFootnote(opts.footnote, measure);
  const slide: PptxSlide = chromeSlide(pptx, { title: C07_TITLE, page: 1, pages: 1, logo: opts.logo, previewMarker: opts.previewMarker, footnote: foot.text });
  let objects = 0;
  const rect = (box: Box, name: string, fill: Parameters<typeof colour>[0], line: Parameters<typeof colour>[0] | null): void => {
    objects++;
    slide.addShape(SHAPE.rect, { ...inchBox(box), fill: { color: colour(fill) }, line: line === null ? { type: 'none' } : { color: colour(line), width: 0.75 }, objectName: `C-07 ${name}` });
  };
  const text = (box: Box, name: string, runs: readonly Run[], o: { fill?: Parameters<typeof colour>[0]; line?: Parameters<typeof colour>[0]; align?: 'left' | 'center'; pad?: readonly [number, number, number, number] } = {}): void => {
    objects++;
    slide.addText(runsOf(runs), {
      ...inchBox(box), shape: SHAPE.rect, fontFace: FONT, align: o.align ?? 'left', valign: 'middle', margin: o.pad ? [...o.pad] as [number, number, number, number] : NO_MARGIN,
      ...(o.fill ? { fill: { color: colour(o.fill) } } : {}), ...(o.line ? { line: { type: 'solid' as const, color: colour(o.line), width: 0.75 } } : {}), objectName: `C-07 ${name}`,
    });
  };
  const lines = (t: string, size: number, bold: boolean, w: number): number => measure.lines(t, size, bold, w * TIGHT);

  // our view
  const V = L.view, viewW = V.w - 24;
  // one line at the size of the design; two only where the sentences do not fit it
  const label = measure.width(`${C07_HEADS.view}    `, 8.5, true);
  const one = label + measure.width(`${d.view.verdict} `, 11.5, true) + measure.width(d.view.reason, 10.5, false) <= viewW * TIGHT;
  const reason = one ? 10.5 : largest(10.5, 8.5, (s) => lines(d.view.reason, s, false, viewW) === 1);
  const verdict = one ? 11.5 : largest(12.5, 9.5, (s) => label + measure.width(d.view.verdict, s, true) <= viewW * TIGHT);
  text(V, 'view', [
    { text: `${C07_HEADS.view}    `, size: 8.5, bold: true, color: 'gold' }, { text: one ? `${d.view.verdict} ` : d.view.verdict, size: verdict, bold: true, color: 'ink', ...(one ? {} : { end: 1 }) }, { text: d.view.reason, size: reason, color: 'textBody' },
  ], { fill: 'sand', line: 'gold', pad: [17, 7, 2, 2] });
  rect({ x: V.x, y: V.y, w: L.bar, h: V.h }, 'view bar', 'gold', null);

  // the two headings
  const heading = (x: number, w: number, t: string, name: string): void => {
    rect({ x, y: L.headY + 2.1, ...L.mark }, `${name} mark`, 'gold', null);
    text({ x: x + 14.4, y: L.headY, w: w - 14.4, h: L.headH }, `${name} heading`, [{ text: t, size: typeSize('panelHeading'), bold: true, color: 'ink' }]);
  };
  if (d.cards.length > 0) heading(L.cards.x, L.cards.w, C07_HEADS.working, 'working');
  heading(L.rows.x, L.rows.w, C07_HEADS.attention, 'attention');

  // the cards: one text size for all of them
  const n = d.cards.length, cardH = n === 0 ? 0 : (L.body.h - L.cards.gap * (n - 1)) / n, cardW = L.cards.w - 24;
  const cardFig = largest(n >= 4 ? 15 : 18, 11, (s) => d.cards.every((c) => measure.width(c.figure, s, true) <= cardW * TIGHT));
  const cardText = largest(n >= 4 ? 10 : 12, 8.5, (s) => d.cards.every((c) => (cardFig + lines(c.text, s, false, cardW) * s) * LINE + 8 <= cardH));
  d.cards.forEach((c, i) => {
    const y = L.body.y + i * (cardH + L.cards.gap);
    text({ x: L.cards.x, y, w: L.cards.w, h: cardH }, `card ${i + 1}`, [{ text: c.figure, size: cardFig, bold: true, color: 'ink', end: 2 }, { text: c.text, size: cardText, color: 'textBody' }], { fill: 'cream', line: 'grey85', pad: [15.8, 7, 3, 3] });
    rect({ x: L.cards.x, y, w: L.cards.bar, h: cardH }, `card ${i + 1} bar`, 'gold', null);
  });

  // the rows
  const m = d.rows.length, R = L.rows, rowH = m === 0 ? L.body.h : (L.body.h - R.gap * (m - 1)) / m;
  const more = m <= 3 ? 3 : m <= 5 ? 1.5 : 0;
  /** The height a row needs with its first `keep` sentences. */
  const high = (r: SnapshotRow, s: number, keep: number): number => (lines(r.headline, s + 1.5, true, R.textW) * (s + 1.5) + lines(r.sentences.slice(0, keep).join(' '), s, false, R.textW) * s) * LINE + 5;
  const body = largest(8.5 + more, 8.5, (s) => d.rows.every((r) => high(r, s, r.sentences.length) <= rowH));
  const dropped: string[] = [];
  const figW = R.figure - 7.2;
  const figOf = (r: SnapshotRow): number => largest(15 + more, 9.5, (s) => measure.width(r.figure, s, true) + (r.versus ? measure.width(` ${r.versus}`, s * 0.62, false) : 0) <= figW * TIGHT);
  if (m === 0) text({ x: R.x, y: L.body.y, w: R.w, h: rowH }, 'row none', [{ text: opts.read ? C07_NO_ROWS : C07_NOTHING, size: 14, color: 'textBody' }], { fill: 'cream', line: 'grey85', align: 'center', pad: [14, 14, 4, 4] });
  d.rows.forEach((r, i) => {
    // CR-0061 (the review's delta, 2): a row too high for its place drops one sentence at a time, from its end; its first always stays.
    // A row writes what must be read before what explains it (commentary/snapshot-rows.ts), so a fact is not lost for one line of room
    const y = L.body.y + i * (rowH + R.gap), name = `row ${i + 1}`;
    let keep = r.sentences.length;
    while (keep > 1 && high(r, body, keep) > rowH) keep--;
    dropped.push(...r.sentences.slice(keep));
    text({ x: R.x, y, w: R.w, h: rowH }, name, [
      { text: r.headline, size: body + 1.5, bold: true, color: 'ink', end: 1 }, { text: r.sentences.slice(0, keep).join(' '), size: body, color: 'textBody' },
    ], { fill: 'white', line: 'grey85', pad: [R.text, R.w - R.text - R.textW, 2, 2] });
    const fig = figOf(r);
    text({ x: R.x, y, w: R.figure, h: rowH }, `${name} figure`, [
      { text: r.figure, size: fig, bold: true, color: r.negative ? 'negative' : 'ink', ...(r.versus ? {} : { end: 1 }) },
      ...(r.versus ? [{ text: ` ${r.versus}`, size: Math.max(8, Math.round(fig * 1.24) / 2), color: 'textFootnote' as const, end: 1 }] : []),
      { text: r.caption, size: 7.5 + Math.min(more, 1.5), color: 'textFootnote' },
    ], { fill: 'sand', align: 'center', pad: [3, 3, 2, 2] });
    rect({ x: R.x + R.rule, y: y + 5.8, w: 2.5, h: rowH - 11.6 }, `${name} rule`, 'gold', null);
    text({ x: R.x + R.tag, y: y + 2, w: R.tagW, h: rowH - 4 }, `${name} tag`, [
      { text: r.tag.inPlan ? C07_HEADS.inPlan : C07_HEADS.nextStep, size: 7.5, bold: true, color: 'gold', end: 1 },
      { text: r.tag.text, size: largest(9 + Math.min(more, 1.5), 8, (s) => (lines(r.tag.text, s, true, R.tagW) * s + 7.5) * LINE + 5 <= rowH), bold: true, color: 'ink' },
    ]);
  });

  // the strip at the foot: four measures of one width (with the asset mix, a long figure: each by its own width), and the next steps at theirs
  const S = L.strip;
  const wide = (x: SnapshotMeasure, s: number): number => Math.max(measure.width(x.label, 7.5, false), measure.width(x.before, x.after === null ? s + 1.5 : s, x.after === null) + (x.after === null ? 0 : measure.width('  \u2192  ', s, true) + measure.width(x.after, s + 1.5, true))) / TIGHT + 14;
  const shown = d.strip.measures.slice(0, 4), even = S.measuresW / Math.max(1, shown.length), own = shown.some((x) => x.id === 'mix');
  const need = (s: number): number => shown.reduce((t, x) => t + wide(x, s), 0);
  const size = largest(11, 8.5, (s) => (own ? need(s) <= S.measuresW : shown.every((x) => wide(x, s) <= even)));
  const slots = shown.map((x) => (own ? wide(x, size) + (S.measuresW - need(size)) / shown.length : even));
  dropped.push(...d.strip.measures.slice(shown.length).map((x) => x.label));
  rect(S, 'strip', 'sand', 'gold');
  rect({ x: S.x, y: S.y, w: L.bar, h: S.h }, 'strip bar', 'gold', null);
  text({ x: S.x + 15.8, y: S.y + 3.6, w: S.label - 15.8, h: S.h - 7.2 }, 'strip heading', [{ text: d.strip.plan ? C07_HEADS.plan : C07_HEADS.stands, size: 8.5, bold: true, color: 'gold' }]);
  shown.forEach((k, i) => {
    const x = S.x + S.measures + slots.slice(0, i).reduce((a, b) => a + b, 0);
    if (i > 0) rect({ x: x - 7.4, y: S.y + 10, w: 0.7, h: 27.4 }, `measure ${i + 1} rule`, 'gold', null);
    text({ x, y: S.y + 3.6, w: slots[i]! - 8, h: S.h - 7.2 }, `measure ${i + 1}`, [
      { text: k.label, size: 7.5, color: 'textFootnote', end: 2 },
      ...(k.after === null ? [{ text: k.before, size: size + 1.5, bold: true, color: 'ink' as const }] : [
        { text: k.before, size, color: 'textFootnote' as const }, { text: '  \u2192  ', size, bold: true, color: 'gold' as const }, { text: k.after, size: size + 1.5, bold: true, color: 'ink' as const },
      ]),
    ]);
  });
  rect({ x: S.x + S.steps - 11.5, y: S.y + 7.2, w: 1.4, h: 33.1 }, 'steps rule', 'gold', null);
  const stepsW = S.stepsW;
  const fits = (t: string, s: number): boolean => (7.5 + lines(t, s, false, stepsW) * s) * LINE + 2 <= S.h - 5;
  const steps = d.strip.next.split(/(?<=\.) (?=[A-Z])/);
  while (steps.length > 1 && !fits(steps.join(' '), 8)) dropped.push(steps.pop()!);
  text({ x: S.x + S.steps, y: S.y + 2.5, w: stepsW, h: S.h - 5 }, 'steps', [
    { text: C07_HEADS.next, size: 7.5, bold: true, color: 'gold', end: 1 },
    { text: steps.join(' '), size: largest(10, 8, (s) => fits(steps.join(' '), s)), color: 'textBody' },
  ]);
  return { pages: 1, footnote: foot.text, dropped, objects, charts: [] };
}
