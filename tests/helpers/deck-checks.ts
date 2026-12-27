// CR-0035: the checks every exported deck must pass (the owner's rules of 26 Dec 2026 for the client deck). Each check reads
// the file itself (tests/helpers/slide-inventory.ts), never the code that wrote it, and gives one finding per slide it fails.
// tests/acceptance/deck-client-ready.test.ts runs them on the synthetic books and holds the list of known gaps.
//
//   footnote   the footnote of a slide takes at most two lines at 8 pt in its box. Method: every text box of the slide whose text
//              is wholly in the footnote style (italic, #6B6B6B), or named a footnote, or placed in the footnote's band is wrapped with the committed Cambria width table at its own size
//              (never under 8 pt) and the lines are added up. Error margin: the table holds the upright widths; italic Cambria
//              measured 1.7% to 3.5% narrower on the decks' real footnotes, so the count errs only towards one line too many.
//   dash       no em dash or en dash in a slide's text, table, chart (series names too) or notes.
//   difference no "pp", "p.p.", "percentage point(s)", "<number> points" or "<number> pts" for a difference.
//   outside    no object outside the slide, but the artwork of the cover, the dividers and the closing slide.
//   internal   no internal wording: BANNED below (the preview marker too: the checks read a deck of the release channel), and no
//              superscript "p", the program's own mark of a partial figure.
//   notes      the speaker notes are empty.
//   objects    no more objects than the ceiling of the slide's type.
//
// `count` of a finding is the number of places on the slide that fail (texts with a dash, lines too many, objects too many).

import { cambria } from '../../app/src/exports/pptx/measure.ts';
import { chartDetail, type Shape, type Slide } from './slide-inventory.ts';

export type CheckId = 'footnote' | 'dash' | 'difference' | 'outside' | 'internal' | 'notes' | 'objects';
export type Finding = { id: string; page: number; check: CheckId; detail: string; count: number };

export const SLIDE_W = 960;
export const SLIDE_H = 540;
export const FOOTNOTE_LINES = 2;
const FOOTNOTE_PT = 8;
const FOOTNOTE_COLOUR = '6B6B6B';
/** The band of the footnote: from 6.9 in to the foot band at 7.23 in. */
const FOOTNOTE_BAND = { top: 496.8, bottom: 520.56 };
/** Half a point: EMU rounding, not a placement. */
const EDGE = 0.5;

/** Slides whose declared artwork may cross the slide's edge: the cover, the title, the dividers and the closing slide. */
const ARTWORK_SLIDES: ReadonlySet<string> = new Set(['C-01', 'C-03', 'C-06']);
const isArtwork = (component: string, s: Shape): boolean => ARTWORK_SLIDES.has(component) && s.kind !== 'table' && s.kind !== 'chart' && s.text.trim() === '';

/** Wording that is for the analyst or the program, never for a client: a name for the finding and its pattern. */
export const BANNED: ReadonlyArray<readonly [string, RegExp]> = [
  ['a "Reading" label', /(?:^|\n)\s*Reading\s*(?:$|\n|:)/],
  ['"More notes in the slide notes"', /more notes in|slide notes/i],
  ['a pointer to what the deck lacks', /not in this deck|no Observations slide|this deck has no/i],
  ['a pointer to what the review does not test', /not yet part of this review/i], // CR-0041, brief 3.6 and C4 (decision D332)
  ['a file name', /\b[\w-]+\.(?:xlsx?|xlsm|csv|json|pptx|pdf|zip)\b/i],
  ['"Family." as a scope label', /(?:^|[\n.]\s*)Family\.(?:\s|$)/],
  ['coverage diagnostics', /partial coverage|in named companies|sub-?scale|coverage of the look-?through|look-?through coverage/i],
  ['the labels of a finding', /(?:^|\n)\s*(?:Diagnosis|Evidence|Implication)\s*(?:$|\n|:)/],
  ['a system label', /Consistent (?:out|under)performer|Overlapping exposure/],
  ['the preview marker', /preview build|not for client use/i],
];

/** "0.5pp", "ppt", "p.p", "%-pts", "pct points", "2.5-point", "1 pt": a difference in points. */
export const DIFFERENCE = /(?:\b|\d)pp[ts]?\b|\bp\.\s?p\b|%[\s-]*(?:points?|pts?)\b|\b(?:percentage|percent|pct)[\s-]*(?:points?|pts?)\b|\d[\s-]*(?:points?|pts?)\b/i;
const DASH = /[–—]/;

/** Every text of a slide: text boxes, table cells, chart series names, categories and labels, then the notes. */
export function textsOf(s: Slide): string[] {
  return [
    ...s.shapes.map((x) => x.text),
    ...s.tables.flatMap((t) => t.rows.flatMap((r) => r.cells.map((c) => c.text))),
    ...s.charts.flatMap((c) => chartDetail(c.xml).series.flatMap((x) => [x.name, ...x.categories, ...x.labels.map((l) => l.text ?? '')])),
    s.notes,
  ].filter((t) => t.trim() !== '');
}

const isFootnote = (x: Shape, runs: Shape['runs']): boolean => x.kind === 'shape' && x.layer !== 'layout' && runs.length > 0
  && (runs.every((r) => r.italic && r.colour === FOOTNOTE_COLOUR) || /foot\s?note/i.test(x.name) || (x.y >= FOOTNOTE_BAND.top - EDGE && x.y < FOOTNOTE_BAND.bottom - EDGE));

/** Lines the slide's footnote takes, all its footnote boxes together. */
export function footnoteLines(s: Slide): number {
  let n = 0;
  for (const x of s.shapes) {
    const runs = x.runs.filter((r) => r.text.trim() !== '');
    if (!isFootnote(x, runs)) continue;
    const size = Math.max(FOOTNOTE_PT, ...runs.map((r) => r.size ?? FOOTNOTE_PT));
    const [left, , right] = x.insets ? [x.insets[0], 0, x.insets[2]] : [7.2, 0, 7.2];
    n += x.text.split('\n').reduce((t, line) => t + cambria.lines(line, size, false, x.w - left - right), 0);
  }
  return n;
}

export const objectCount = (s: Slide): number => s.shapes.length;

const quote = (t: string, re: RegExp): string => {
  const m = re.exec(t)!;
  return JSON.stringify(t.slice(Math.max(0, m.index - 25), m.index + m[0].length + 15));
};

/** The findings of one slide; `id` is its id in the deck plan, `ceiling` the most objects its type may have. */
export function checkSlide(s: Slide, id: string, ceiling: number): Finding[] {
  const component = id.split(':')[0]!;
  const out: Finding[] = [];
  const add = (check: CheckId, detail: string, count = 1): void => { out.push({ id, page: s.index, check, detail, count }); };
  const texts = textsOf(s);
  const lines = footnoteLines(s);
  if (lines > FOOTNOTE_LINES) add('footnote', `${lines} lines`, lines - FOOTNOTE_LINES);
  const dashes = texts.filter((t) => DASH.test(t));
  if (dashes.length > 0) add('dash', quote(dashes[0]!, DASH), dashes.length);
  const diffs = texts.filter((t) => DIFFERENCE.test(t));
  if (diffs.length > 0) add('difference', quote(diffs[0]!, DIFFERENCE), diffs.length);
  const off = s.shapes.filter((x) => !isArtwork(component, x) && (x.x < -EDGE || x.y < -EDGE || x.x + x.w > SLIDE_W + EDGE || x.y + x.h > SLIDE_H + EDGE));
  if (off.length > 0) add('outside', `${off[0]!.name} at ${off[0]!.x}, ${off[0]!.y}, ${off[0]!.w} x ${off[0]!.h}`, off.length);
  const internal = BANNED.flatMap(([what, re]) => texts.filter((t) => re.test(t)).map((t) => `${what}: ${quote(t, re)}`));
  const runs = [...s.shapes.flatMap((x) => x.runs), ...s.tables.flatMap((t) => t.rows.flatMap((r) => r.cells.flatMap((c) => c.runs)))];
  internal.push(...runs.filter((r) => r.superscript && r.text.trim() === 'p').map(() => 'a superscript "p"'));
  if (internal.length > 0) add('internal', internal[0]!, internal.length);
  if (s.notes.trim() !== '') add('notes', JSON.stringify(s.notes.slice(0, 60)));
  if (objectCount(s) > ceiling) add('objects', `${objectCount(s)} objects, at most ${ceiling}`, objectCount(s) - ceiling);
  return out;
}
