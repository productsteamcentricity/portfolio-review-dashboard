// C-04 market-update (deck-design-system.md §6 "Market update", first section after the title; W-171, the live page's
// CR-0017 / W-169 in the new app): the month's Market Update slides built natively from views/market-update.ts, with the
// analyst's edits from section 8 and without the slides left out there: text and shapes, and PowerPoint charts carrying their
// own data (editable in PowerPoint). One deck slide per Market Update slide, or one for two of them under one title (CR-0065,
// below), each with the deck's chrome (title band, logo, preview marker). CR-0037: every box stands at the client deck's measured
// place, in inches on the 13.33 x 7.5 in slide, down to the foot band; the slides carry no footnote (the client deck has none: this
// replaces D201's "Market update as of <month>").
//
// Text is never cut: a text that does not fit its box is set smaller, down to 70% of its size and never under 8 pt (§2.2
// dense); one that still does not fit refuses the deck with a sentence naming the slide and the box. Colours are the deck's
// tokens, the client deck's own among them: marketGold #B79165 beside gold #BD9568, grey50 #7F7F7F, darkGround #161616, noteGrey
// #595959. An en or em dash in the month's texts is drawn as a hyphen (CR-0035's rule for every slide); the data keeps it.
//
// W-196 (the live page's CR-0019): the two Recent Market Updates slides after the six: a native table (black heading row, grey
// bold label columns, white value cells, thin borders) whose arrows are coloured glyph runs inside their cell, bullets of bold
// and raised runs, the source lines at the lower left and the note in italics at the lower right. The owner's arrow green and
// red (00B050, FF0000) and label grey (E7E7E7) are his own, as tokens marketUp, marketDown and marketLabel (his ruling of
// 18 Dec 2026: the same colours as his slide); the heading black, borders, white cells and text are ink and white.
//
// W-183: when the analyst replaced the month's slides with pictures (section 8), each picture is one slide, full bleed, as the live
// page places it: on white, over the whole slide whatever its shape, with no title band and no logo (a picture carries its own).
// A preview build's footer band and marker are drawn over it (every slide of a preview deck must show the marker).
//
// CR-0065 (fewer slides): two of the month's slides that stand one after the other under one title share ONE deck slide where both
// read at their least sizes (c04Sheets): the two Commodity charts one above the other, each as wide as on a slide of its own, so its
// months stand as they did; and the two Recent Market Updates slides, the table and its bullets with the further bullets under
// them, in the largest type at which all of it holds: never under 70% of their own sizes, which is the least a slide of its own
// sets them in when its text grows, nor under the deck's least type of 9 pt (recentPairPlan). The bullets of the two then take ONE
// size where one holds, so that the ten read as one list. Nothing is dropped; where the texts do not hold so, or the analyst left
// one of the two out in section 8, each slide stands alone as before. Equity Update keeps its two slides: the first is full, and
// the second's chart needs the whole width of a slide for its figures. Section 8 shows the month's slides one by one, as before.

import { ARROW_GLYPH, formatCode, runsOf, type LineSlide, type MarketChart, type MarketDeck, type MarketPicture, type MarketRich, type MarketRun, type MarketSlide,
  type RecentBulletsSlide, type RecentTableSlide } from '../../../views/market-update.ts';
import type { PptxBorder, PptxChartOptions, PptxPresentation, PptxSlide, PptxTableCell, PptxTextMargin, PptxTextOptions, PptxTextRun } from '../pptxgen-types.ts';
import { CHART, SHAPE } from '../pptxgen-types.ts';
import { chromeSlide, colour, FONT, type Logo } from '../chrome.ts';
import type { Measure } from '../measure.ts';
import { plainDashes } from '../deck-format.ts';
import { xmlSafe as safeText, type MovedLabel, type PointLabels } from '../postprocess.ts';
import { inchBox, type Box } from '../units.ts';
import { stackArea } from '../fit.ts';
import type { ContentRenderer } from '../frame-build.ts';
import { addFooter, inches } from './placeholder-chrome.ts';

export const C04_ID = 'C-04';

/** The smallest size a text may be set at: 70% of its own size, never under 8 pt (deck-design-system.md §2.2 dense). */
export const C04_FLOOR_PT = 8;
const SHRINK_TO = 0.7;
const LINE = 1.2;
/** The client deck's insets: 0.04 in, 0.07 in for the bulleted boxes; its bullets hang by 0.375 in. */
const TX_MARGIN: PptxTextMargin = [3, 3, 3, 3];
const BL_MARGIN: PptxTextMargin = [5, 5, 5, 5];
const BULLET_INDENT = 27;
const PARA_AFTER = 2;
const xmlSafe = (t: string): string => plainDashes(safeText(t));

/** The refusal of a text too long for its box. */
export function tooLong(n: number, what: string, floor: number): string {
  return `Market Update slide ${n}: the text of “${what}” is too long for its box, even at ${floor} pt. Shorten it in section 8 (Market updates) and download again.`;
}

/** Its own size, or smaller in half points down to the floor, until `need` (points at a size) fits `room`; throws when it never fits. */
function shrink(size: number, room: number, need: (z: number) => number, n: number, what: string): number {
  const floor = Math.max(C04_FLOOR_PT, Math.floor(size * SHRINK_TO));
  let z = size;
  while (z > floor && need(z) > room) z -= 0.5;
  if (need(z) > room) throw new Error(tooLong(n, what, floor));
  return z;
}

/** The size a text is set at in its box: its own size, or smaller in half points down to the floor; throws when it never fits. */
export function fitSize(paras: readonly string[], box: Box, size: number, o: { bold: boolean; bullets: boolean; measure: Measure; what: string; n: number }): number {
  const m = o.bullets ? BL_MARGIN : TX_MARGIN;
  const width = box.w - m[0] - m[1] - (o.bullets ? BULLET_INDENT : 0);
  return shrink(size, box.h - m[2] - m[3], (z) => paras.reduce((t, p) => t + o.measure.lines(p, z, o.bold, width), 0) * z * LINE + (o.bullets ? paras.length * PARA_AFTER : 0), o.n, o.what);
}

/** Lines a paragraph of runs takes at a size when wrapped at word boundaries (each word measured in its own weight). */
export function richLines(runs: readonly MarketRun[], z: number, width: number, measure: Measure): number {
  let lines = 1;
  let at = 0;
  for (const r of runs) {
    for (const word of r.text.split(/(?<=\s)/)) {
      const w = measure.width(word, r.sup ? z * 0.65 : z, !!r.bold);
      const ink = measure.width(word.trimEnd(), r.sup ? z * 0.65 : z, !!r.bold);
      if (at > 0 && at + ink > width) { lines++; at = 0; }
      let end = at + ink;
      while (end > width) { lines++; end -= width; } // a word longer than the line breaks inside it
      at = end + (w - ink);
    }
  }
  return lines;
}

type Ctx = { slide: PptxSlide; n: number; measure: Measure; k: number; moved: PointLabels[] };

/** One text box, fitted; nothing when the text is empty. */
function text(c: Ctx, t: string, box: Box, size: number, what: string, o: Omit<PptxTextOptions, 'x' | 'y' | 'w' | 'h'> & { bold?: boolean } = {}): void {
  const s = xmlSafe(t);
  if (s.trim() === '') return;
  const z = fitSize([s], box, size, { bold: !!o.bold, bullets: false, measure: c.measure, what, n: c.n });
  c.slide.addText(s, { fontFace: FONT, valign: 'middle', margin: TX_MARGIN, ...o, ...inchBox(box), fontSize: z, objectName: `C-04 text ${++c.k}` });
}

/** A bullet list, fitted as one box; nothing when every bullet is empty. */
function bullets(c: Ctx, items: readonly string[], box: Box, size: number, what: string, color: string): void {
  const list = items.map(xmlSafe).filter((t) => t.trim() !== '');
  if (list.length === 0) return;
  const z = fitSize(list, box, size, { bold: false, bullets: true, measure: c.measure, what, n: c.n });
  c.slide.addText(list.map((t) => ({ text: t, options: { bullet: { code: '27A2', indent: BULLET_INDENT }, breakLine: true } })), {
    fontFace: FONT, fontSize: z, color, valign: 'middle', margin: BL_MARGIN, paraSpaceAfter: PARA_AFTER, ...inchBox(box), objectName: `C-04 bullets ${++c.k}`,
  });
}

/** Rich paragraphs (bold and raised runs) in one box, fitted as one; bulleted with a gap after each paragraph, or plain. */
function rich(c: Ctx, items: readonly MarketRich[], box: Box, size: number, what: string, o: { bullets: boolean; gap: number } & Omit<PptxTextOptions, 'x' | 'y' | 'w' | 'h'>): void {
  const { bullets: bl, gap, ...rest } = o;
  const paras = items.map((x) => runsOf(x).map((r) => ({ ...r, text: xmlSafe(r.text) }))).filter((rs) => rs.some((r) => r.text.trim() !== ''));
  if (paras.length === 0) return;
  const m = TX_MARGIN;
  const width = box.w - m[0] - m[1] - (bl ? BULLET_INDENT : 0);
  const z = shrink(size, box.h - m[2] - m[3], (s) => paras.reduce((t, p) => t + richLines(p, s, width, c.measure), 0) * s * LINE + (paras.length - 1) * gap, c.n, what);
  const runs: PptxTextRun[] = paras.flatMap((rs, k) => rs.map((r, j) => ({
    text: r.text,
    options: { bold: !!r.bold, ...(r.sup ? { superscript: true } : {}), ...(j === 0 && bl ? { bullet: { code: '2022', indent: BULLET_INDENT } } : {}), ...(j === rs.length - 1 && k < paras.length - 1 ? { breakLine: true } : {}) },
  })));
  c.slide.addText(runs, { fontFace: FONT, color: colour('ink'), valign: 'top', margin: m, paraSpaceAfter: gap, ...rest, ...inchBox(box), fontSize: z, objectName: `C-04 ${bl ? 'bullets' : 'text'} ${++c.k}` });
}

/** The table of the Recent Market Updates slide at the owner's sizes (16 pt, rows of 0.41 in), each row as tall as its longest
 * cell; the font shrinks until the table fits its room, then the slide is refused by name. Returns where the table ends. */
const RT_COLS = [2.67, 4.32, 1.535, 1.535, 1.535, 1.535]; // 13.13 in
const RT_ROOM = inches(0.1, 1.01, 13.13, 3.9);
const RT_SIZE = 16;
const RT_ROW = 0.4067 * 72;
const RT_PAD: [number, number, number, number] = [2.16, 4.32, 2.16, 4.32];
const rtText = (x: unknown): string => xmlSafe(typeof x === 'string' ? x : '');
/** The widths of the table's columns, and the heights of its rows at a type size when no row is under `least` points. */
function recentGrid(d: RecentTableSlide, measure: Measure): { colW: number[]; heights: (z: number, least?: number) => number[] } {
  const room = RT_ROOM, PAD = RT_PAD, str = rtText;
  const colW = RT_COLS.map((w) => (w / RT_COLS.reduce((t, x) => t + x, 0)) * room.w);
  const vText = (k: number, j: number): string => { const v = d.rows[k]?.values[j]; return v ? str(v.text) + ARROW_GLYPH[v.dir] : ''; };
  // the grid as measured: [text, width, bold] for every cell of every row
  const grid: Array<Array<[string, number, boolean]>> = [
    [[str(d.head[0]), (colW[0] as number) + (colW[1] as number), true], ...[1, 2, 3, 4].map((k): [string, number, boolean] => [str(d.head[k]), colW[k + 1] as number, true])],
    ...d.rows.map((r, k) => [
      ...[0, 1].map((j): [string, number, boolean] => [str(r.labels[j]), colW[j] as number, true]),
      ...[0, 1, 2, 3].map((j): [string, number, boolean] => [vText(k, j), colW[j + 2] as number, false]),
    ]),
  ];
  return { colW, heights: (z, least = RT_ROW) => grid.map((row) => Math.max(least, ...row.map(([t, w, b]) => (t.trim() ? measure.lines(t, z, b, w - PAD[1] - PAD[3]) * z * LINE + PAD[0] + PAD[2] : 0)))) };
}
/** `set` (CR-0065): the type and the least row the table has beside the bullets of the second slide; absent: fitted to its own room. */
function recentTable(c: Ctx, d: RecentTableSlide, set?: { size: number; rowMin: number }): number {
  const room = RT_ROOM, PAD = RT_PAD, str = rtText;
  const { colW, heights } = recentGrid(d, c.measure);
  const z = set ? set.size : shrink(RT_SIZE, room.h, (s) => heights(s).reduce((t, h) => t + h, 0), c.n, 'table');
  const rowH = heights(z, set?.rowMin);
  const B: PptxBorder = { type: 'solid', pt: 0.5, color: colour('ink') };
  const cell = (text: PptxTableCell['text'], o: PptxTableCell['options']): PptxTableCell => ({ text, options: { fontFace: FONT, fontSize: z, align: 'center', valign: 'middle', border: [B, B, B, B], margin: PAD, ...o } });
  const head = { fill: { color: colour('ink') }, color: colour('white'), bold: true };
  const label = { fill: { color: colour('marketLabel') }, color: colour('ink'), bold: true };
  const value = { fill: { color: colour('white') }, color: colour('ink') };
  const ARROW = { green: colour('marketUp'), red: colour('marketDown'), '': colour('ink') } as const;
  const rows: PptxTableCell[][] = [
    [cell(str(d.head[0]), { ...head, colspan: 2 }), ...[1, 2, 3, 4].map((k) => cell(str(d.head[k]), head))],
    ...d.rows.map((r) => [
      ...[0, 1].map((j) => cell(str(r.labels[j]), label)),
      ...[0, 1, 2, 3].map((j) => {
        const v = r.values[j];
        const runs: PptxTextRun[] = [];
        if (v && v.text !== '') runs.push({ text: str(v.text), options: { color: colour('ink') } });
        if (v && v.dir !== 'none') runs.push({ text: ARROW_GLYPH[v.dir], options: { color: ARROW[v.color] } }); // the arrow stays in its cell
        return cell(runs.length > 0 ? runs : '', value);
      }),
    ]),
  ];
  c.slide.addTable(rows, { ...inchBox({ ...room, h: rowH.reduce((t, h) => t + h, 0) }), colW: colW.map((w) => w / 72), rowH: rowH.map((h) => h / 72),
    fontFace: FONT, fontSize: z, autoPage: false, objectName: `C-04 table ${++c.k}` });
  return room.y + rowH.reduce((t, h) => t + h, 0);
}

function shape(c: Ctx, box: Box, fill: string): void {
  c.slide.addShape(SHAPE.roundRect, { ...inchBox(box), rectRadius: 0.12, fill: { color: fill }, line: { type: 'none' }, objectName: `C-04 box ${++c.k}` });
}

/** The size of a chart's figures, in points, and the share of a chart's height its plot takes. */
const LABEL_PT = 9;
const PLOT = 0.75;
/** CR-0043: a line's figures stand clear of it: above a peak, under a dip, and up and away from the line where it climbs or falls. */
export function lineLabels(values: readonly number[], halfWidth: number): MovedLabel[] {
  return values.map((v, i): MovedLabel => {
    const before = values[i - 1] ?? v, after = values[i + 1] ?? v;
    if (v <= before && v <= after && (v < before || v < after)) return { position: 'b' };
    if (v >= before && v >= after) return { position: 't' };
    return { position: 't', offset: { x: v > before ? -halfWidth : halfWidth, y: 0 } };
  });
}
/** CR-0043: the figure of a segment too short to hold it stands past the end of its bar, when no other segment follows it there. */
export function stackLabels(series: ReadonlyArray<readonly number[]>, heightPt: number): Array<Array<MovedLabel | null>> {
  const cats = series[0]?.map((_v, i) => series.map((s) => s[i] ?? 0)) ?? [];
  const side = (up: boolean): number => Math.max(0, ...cats.map((vs) => vs.reduce((a, v) => a + (v > 0 === up ? Math.abs(v) : 0), 0)));
  const perUnit = (heightPt * PLOT) / Math.max(1e-9, side(true) + side(false));
  return series.map((s, k) => s.map((v, i) => {
    const tall = Math.abs(v) * perUnit;
    const beyond = series.some((o, j) => j > k && (o[i] ?? 0) !== 0 && ((o[i] ?? 0) > 0) === (v > 0));
    if (v === 0 || beyond || tall >= LABEL_PT * LINE) return null;
    return { offset: { x: 0, y: ((v > 0 ? -1 : 1) * (tall + LABEL_PT * LINE)) / 2 / heightPt } };
  }));
}

/** A native chart with its data (series names, labels and values as the slide holds them) and its number format. */
function chart(c: Ctx, ch: MarketChart, box: Box, name: string, o: Partial<PptxChartOptions>): void {
  const code = formatCode(ch.fmt);
  const data = ch.series.map((s, k) => ({ name: xmlSafe(s.name || name || ch.title || `Series ${k + 1}`), labels: ch.cats.map(xmlSafe), values: [...s.values] }));
  const small = LABEL_PT;
  const named = `C-04 chart ${++c.k}`;
  const values = data.map((s) => s.values);
  const labels = ch.type === 'line' && o.showValue !== false ? values.map((v) => lineLabels(v, 0.02)) : o.barGrouping === 'stacked' ? stackLabels(values, box.h) : null;
  const own = labels?.some((s) => s.some((x) => x !== null)) ? `${named} of slide ${c.n}` : null; // one name in the deck, for the labels are moved by it
  if (labels && own) c.moved.push({ kind: 'points', objectName: own, series: labels });
  c.slide.addChart(ch.type === 'line' ? CHART.line : CHART.bar, data, {
    ...inchBox(box), chartColors: [colour('gold')], showValue: true, showLegend: ch.series.length > 1, legendPos: 'b', legendFontFace: FONT, legendFontSize: 10,
    dataLabelFormatCode: code, valAxisLabelFormatCode: code, dataLabelFontFace: FONT, dataLabelFontSize: small,
    catAxisLabelFontFace: FONT, catAxisLabelFontSize: small, valAxisLabelFontFace: FONT, valAxisLabelFontSize: small, valGridLine: { style: 'none' },
    titleFontFace: FONT, catAxisLabelPos: 'low', altText: xmlSafe(ch.title || name || 'Market Update chart'), objectName: own ?? named, ...(o.barGrouping === 'clustered' ? { barGapWidthPct: 60 } : {}), ...o,
  });
}

/** The three side notes of Debt Update where the client deck has them; fewer share the same room, with this gap between them. */
const NOTE_ROOMS: readonly Box[] = [inches(8.49, 3.28, 4.62, 1.28), inches(8.49, 4.78, 4.62, 1.04), inches(8.49, 6.04, 4.62, 1.04)];
const NOTE_GAP = 0.22 * 72;
/** CR-0049 (D364): the side notes a slide prints, with their places in the month's file: an empty one takes no room, and one that
 * repeats a sentence of a box of the same slide word for word (spaces at its ends aside) is left out. The month's file is not changed. */
export function sideNotes(d: { boxes: ReadonlyArray<readonly string[]>; notes: readonly string[] }): Array<{ text: string; k: number }> {
  const said = new Set(d.boxes.flat().map((t) => t.trim()));
  return d.notes.slice(0, NOTE_ROOMS.length).map((text, k) => ({ text, k })).filter(({ text }) => text.trim() !== '' && !said.has(text.trim()));
}

/** A line chart on the dark ground (Commodity Update): the months under it, a figure at every point, its name as the title. */
function lineChart(c: Ctx, d: LineSlide, box: Box, title: number): void {
  const GOLD = colour('gold');
  const WHITE = colour('white');
  chart(c, d.chart, box, d.name, { chartColors: [GOLD], lineSize: 2.5, lineDataSymbol: 'circle', lineDataSymbolSize: 7,
    dataLabelPosition: 't', dataLabelColor: WHITE, catAxisLabelColor: WHITE, valAxisLabelColor: WHITE, showLegend: false,
    showTitle: !!d.name, title: xmlSafe(d.name), titleColor: GOLD, titleFontSize: title,
    showValAxisTitle: !!d.yTitle, valAxisTitle: xmlSafe(d.yTitle), valAxisTitleColor: WHITE, valAxisTitleFontFace: FONT });
}

/** The source lines at the lower left and the note in italics at the lower right of a Recent Market Updates table slide. */
function recentFoot(c: Ctx, d: RecentTableSlide): void {
  const src = d.sources.map(xmlSafe).filter((t) => t.trim() !== '');
  if (src.length > 0) {
    const box = inches(0.3, 6.62, 9.4, 0.6);
    const z = fitSize(src, box, 10, { bold: false, bullets: false, measure: c.measure, what: 'source lines', n: c.n });
    c.slide.addText(src.map((t, k) => ({ text: t, options: k < src.length - 1 ? { breakLine: true } : {} })), {
      fontFace: FONT, fontSize: z, color: colour('ink'), valign: 'bottom', margin: TX_MARGIN, ...inchBox(box), objectName: `C-04 text ${++c.k}` });
  }
  rich(c, [d.note], inches(9.85, 6.86, 3.33, 0.34), 12, 'note', { bullets: false, gap: 0, italic: true, align: 'right', valign: 'middle' });
}

function drawSlide(pptx: PptxPresentation, d: MarketSlide, n: number, opts: C04Options): PointLabels[] {
  const dark = d.layout === 'flows' || d.layout === 'line';
  const slide = chromeSlide(pptx, { title: xmlSafe(d.title), page: 1, pages: 1, logo: opts.logo, previewMarker: opts.previewMarker, footnote: '' });
  if (dark) slide.background = { color: colour('darkGround') };
  const c: Ctx = { slide, n, measure: opts.measure, k: 0, moved: [] };
  const GOLD = colour('gold');
  const MARKET = colour('marketGold');
  const TAN = colour('tan');
  const GREY = colour('grey50');
  const INK = colour('ink');
  const WHITE = colour('white');
  if (opts.measure.width(xmlSafe(d.title).toUpperCase(), 22, true) > 738) throw new Error(tooLong(n, 'title', 22));
  if (d.layout === 'equity') {
    chart(c, d.global, inches(0.21, 1.05, 5.81, 3.68), '', { barDir: 'col', barGrouping: 'clustered', chartColors: [GREY, GOLD], valAxisHidden: true, catAxisLabelPos: 'low',
      showTitle: !!d.global.title, title: xmlSafe(d.global.title), titleFontSize: 14, titleColor: INK });
    text(c, d.sector, inches(0.19, 4.83, 5.83, 0.38), 13, 'sector line', { align: 'center', color: INK, line: { color: colour('grey85'), width: 0.75 } });
    ([[d.top, 0.21, 2.82], [d.bottom, 3.11, 2.91]] as const).forEach(([b, x, w]) => {
      text(c, b.head, inches(x, 5.29, w, 0.4), 14, 'sector heading', { bold: true, color: WHITE, align: 'center', fill: { color: MARKET } });
      b.items.slice(0, 3).forEach((t, j) => text(c, t, inches(x, 5.75 + j * 0.46, w, 0.4), 14, 'sector box', { color: INK, align: 'center', fill: { color: TAN } }));
    });
    chart(c, d.nifty, inches(6.2, 1.05, 6.98, 2.6), d.nifty.title, { barDir: 'col', barGrouping: 'clustered', chartColors: [MARKET], valAxisHidden: true, catAxisLabelPos: 'low',
      showTitle: !!d.nifty.title, title: xmlSafe(d.nifty.title), titleFontSize: 14, titleColor: INK, showLegend: false });
    text(c, d.nifty.note ?? '', inches(6.2, 3.66, 6.98, 0.26), 10, 'Nifty 50 note', { italic: true, color: colour('noteGrey'), align: 'right' });
    text(c, d.sip.title, inches(6.2, 3.95, 4.4, 0.32), 14, 'SIP heading', { bold: true, color: GOLD, align: 'left' });
    text(c, d.sip.note ?? '', inches(10.7, 3.95, 2.48, 0.32), 10.5, 'SIP unit', { color: INK, align: 'right' });
    chart(c, d.sip, inches(6.2, 4.3, 6.98, 2.86), d.sip.title, { barDir: 'bar', barGrouping: 'clustered', chartColors: [GOLD], valAxisHidden: true, showLegend: false, showTitle: false });
  } else if (d.layout === 'flows') {
    text(c, d.subtitle, inches(0.18, 0.95, 7, 0.42), 20, 'subtitle', { bold: true, color: WHITE, align: 'left' });
    chart(c, d.chart, inches(1.35, 1.4, 11.8, 5.25), '', { barDir: 'col', barGrouping: 'stacked', chartColors: [GREY, GOLD], dataLabelColor: WHITE,
      catAxisLabelColor: WHITE, valAxisLabelColor: WHITE, legendColor: WHITE, legendPos: 't', catAxisLabelPos: 'high' }); // the months above the plot, clear of the outflow bars
    text(c, d.up, inches(0.1, 2.3, 1.2, 1.7), 11, 'inflow label', { color: WHITE, align: 'center' });
    text(c, d.down, inches(0.1, 4.4, 1.2, 1.7), 11, 'outflow label', { color: WHITE, align: 'center' });
    text(c, d.note, inches(7.6, 6.7, 5.55, 0.44), 16, 'note', { color: WHITE, align: 'right' });
  } else if (d.layout === 'debt') {
    ([[0.26, 4.22, TAN], [4.68, 4.22, MARKET], [9.11, 3.95, TAN]] as const).forEach(([x, w, fill], k) => {
      shape(c, inches(x, 1.1, w, 1.57), fill);
      bullets(c, d.boxes[k] ?? [], inches(x + 0.1, 1.15, w - 0.2, 1.47), 14, `box ${k + 1}`, INK);
    });
    text(c, d.heading, inches(0.18, 2.76, 7.9, 0.42), 18, 'chart heading', { bold: true, color: INK, align: 'left' });
    const all = d.chart.series.flatMap((s) => s.values);
    chart(c, d.chart, inches(0.16, 3.23, 8.19, 3.9), '', { chartColors: [MARKET, GREY], lineSize: 2, lineDataSymbol: 'none', showValue: false,
      showCatAxisTitle: !!d.xTitle, catAxisTitle: xmlSafe(d.xTitle), catAxisTitleFontSize: 11, catAxisTitleFontFace: FONT,
      ...(all.length ? { valAxisMinVal: Math.floor(Math.min(...all)) - 1, valAxisMaxVal: Math.ceil(Math.max(...all)) } : {}), showLegend: true });
    const notes = sideNotes(d);
    const room = notes.length === NOTE_ROOMS.length ? NOTE_ROOMS : stackArea(inches(8.49, 3.28, 4.62, 3.8), notes.map(() => null), NOTE_GAP);
    notes.forEach(({ text: t, k }, i) => text(c, t, room[i]!, 14, `note ${k + 1}`, { color: INK, align: 'center', fill: { color: i % 2 === 0 ? MARKET : TAN } }));
  } else if (d.layout === 'line') {
    lineChart(c, d, inches(0.9, 1.05, 12.2, 6.05), 24);
  } else if (d.layout === 'recentTable') {
    const end = recentTable(c, d);
    const bl = inches(0.18, 4.74, 13, 1.84);
    const y = Math.max(bl.y, end + 4); // a table grown by a longer text pushes the bullets down
    rich(c, d.bullets, { ...bl, y, h: bl.y + bl.h - y }, RP.first, 'bullets', { bullets: true, gap: 14 });
    recentFoot(c, d);
  } else if (d.layout === 'recentBullets') {
    rich(c, d.bullets, inches(0.18, 1.12, 13.0, 6.0), 16, 'bullets', { bullets: true, gap: 16 });
  } else if (d.layout === 'outlook') {
    ([[1.0, 1.4, 2.07, TAN], [3.52, 3.87, 1.01, MARKET], [4.97, 5.29, 1.83, TAN]] as const).forEach(([hy, by, bh, fill], k) => {
      const sec = d.sections[k] ?? { head: '', items: [] };
      text(c, sec.head, inches(0.37, hy, 6, 0.36), 15, `heading ${k + 1}`, { bold: true, color: GOLD, align: 'left' });
      shape(c, inches(0.3, by, 12.74, bh), fill);
      bullets(c, sec.items, inches(0.42, by + 0.04, 12.5, bh - 0.08), k === 1 ? 11 : 11.5, sec.head.trim() || `box ${k + 1}`, INK);
    });
  }
  return c.moved;
}

// ---------------------------------------------------------------------------------------------------------------
// CR-0065: two slides of one title on one deck slide

/** The rooms of two line charts, one above the other: each as wide as on a slide of its own, so that its months stand as there. */
export const C04_LINE_PAIR: readonly Box[] = [inches(0.9, 1.05, 12.2, 2.97), inches(0.9, 4.13, 12.2, 2.97)];
const LINE_PAIR_TITLE = 18;

/** The least type of a text that shares its slide with another slide's: the deck's least type (fit.ts, 9 pt). */
export const C04_PAIR_FLOOR_PT = 9;
/** The shares of their own sizes the texts of a pair are tried at, the largest first, down to the share a text has at the least on a
 * slide of its own (SHRINK_TO): sharing a slide sets no text smaller than its own slide does when its text grows. */
export const C04_PAIR_SCALES: readonly number[] = [1, 0.95, 0.9, 0.85, 0.8, 0.75, SHRINK_TO];
/** Recent Market Updates on one slide: the gap between its table, the table's bullets and the further bullets; where the source
 * lines begin; the bullets' box; their sizes on slides of their own. */
const RP = { gap: 4, bottom: 6.58 * 72, bullets: inches(0.18, 0, 13, 0), first: 13, second: 16 } as const;
/** CR-0065: the least ONE size for all the bullets of the two slides may be: what the further bullets have at the smallest share (11 pt). */
export const C04_PAIR_ONE_LEAST = Math.max(C04_PAIR_FLOOR_PT, Math.floor(RP.second * SHRINK_TO * 2) / 2);

export type RecentPair = { table: number; rowMin: number; tableH: number; first: { size: number; gap: number; h: number }; second: { size: number; gap: number; h: number } };

/** The height rich paragraphs take as bullets in a box `w` points wide at a type size, `gap` points between two. */
function richNeed(items: readonly MarketRich[], w: number, z: number, gap: number, measure: Measure): number {
  const paras = items.map((x) => runsOf(x).map((r) => ({ ...r, text: xmlSafe(r.text) }))).filter((rs) => rs.some((r) => r.text.trim() !== ''));
  if (paras.length === 0) return 0;
  return paras.reduce((t, p) => t + richLines(p, z, w - TX_MARGIN[0] - TX_MARGIN[1] - BULLET_INDENT, measure), 0) * z * LINE + (paras.length - 1) * gap + TX_MARGIN[2] + TX_MARGIN[3];
}

/**
 * The sizes at which the table slide of Recent Market Updates and the bullets slide after it stand on ONE slide: the largest share of
 * their own sizes (never under 70%, nor under 9 pt) at which the table, its bullets and the further bullets hold over the source
 * lines, each row and each paragraph whole; null when they do not hold so (the two then keep a slide each). Room left over goes to
 * the rows of the table first, up to the row the owner's slide has for that type, then between the paragraphs.
 * CR-0065: the bullets of the two slides take ONE size wherever one holds, so that they read as one list. At the share found so, the
 * sizes between the two the bullets have there are tried, the largest first and none under C04_PAIR_ONE_LEAST; where none holds
 * there, the smaller shares are tried for one in the same way. Where the bullets hold in one size at no share, each keeps its own
 * size at the share found first, as before. The same months share a slide as before, and no table is set larger than it was.
 */
export function recentPairPlan(a: RecentTableSlide, b: RecentBulletsSlide, measure: Measure): RecentPair | null {
  const { heights } = recentGrid(a, measure);
  const w = RP.bullets.w, room = RP.bottom - RT_ROOM.y, least = (z: number): number => z * 0.35;
  const count = (items: readonly MarketRich[]): number => items.filter((x) => runsOf(x).some((r) => xmlSafe(r.text).trim() !== '')).length;
  const gaps = Math.max(0, count(a.bullets) - 1) + Math.max(0, count(b.bullets) - 1);
  let own: RecentPair | null = null; // each in its own size, at the largest share that holds them so: kept where no share holds one size
  for (const s of C04_PAIR_SCALES) {
    const at = (size: number): number => Math.max(C04_PAIR_FLOOR_PT, Math.floor(size * s * 2) / 2);
    const table = at(RT_SIZE), z1 = at(RP.first), z2 = at(RP.second), tight = table * LINE + RT_PAD[0] + RT_PAD[2];
    const tall = (rowMin: number): number => heights(table, rowMin).reduce((t, h) => t + h, 0);
    const need = (first: number, second: number): number => 2 * RP.gap + richNeed(a.bullets, w, first, least(first), measure) + richNeed(b.bullets, w, second, least(second), measure);
    const free = room - tall(tight);
    if (free - need(z1, z2) < 0) continue;
    const plan = (first: number, second: number): RecentPair => {
      const texts = need(first, second);
      const rowMin = Math.min((RT_ROW * table) / RT_SIZE, tight + (free - texts) / (a.rows.length + 1));
      const tableH = tall(rowMin), spare = Math.max(0, room - tableH - texts);
      // what is still left over goes between the paragraphs, a line of their type at the most
      const more = gaps === 0 ? 0 : spare / gaps;
      const g1 = Math.min(first, least(first) + more), g2 = Math.min(second, least(second) + more);
      return { table, rowMin, tableH, first: { size: first, gap: g1, h: richNeed(a.bullets, w, first, g1, measure) }, second: { size: second, gap: g2, h: richNeed(b.bullets, w, second, g2, measure) } };
    };
    // one size for all the bullets: the largest between their two sizes of this share at which all of it still holds
    for (let z = z2; z >= Math.max(z1, C04_PAIR_ONE_LEAST); z -= 0.5) if (free - need(z, z) >= 0) return plan(z, z);
    if (own === null) own = plan(z1, z2);
  }
  return own;
}

type Pair = { kind: 'lines'; a: LineSlide; b: LineSlide } | { kind: 'recent'; a: RecentTableSlide; b: RecentBulletsSlide; plan: RecentPair };
/** Two slides that share a deck slide: the second follows the first under the same title, and both read there. */
function pairOf(a: MarketSlide, b: MarketSlide | undefined, measure: Measure): Pair | null {
  if (!b || xmlSafe(a.title).trim().toUpperCase() !== xmlSafe(b.title).trim().toUpperCase()) return null;
  if (a.layout === 'line' && b.layout === 'line') return { kind: 'lines', a, b };
  if (a.layout === 'recentTable' && b.layout === 'recentBullets') {
    const plan = recentPairPlan(a, b, measure);
    return plan ? { kind: 'recent', a, b, plan } : null;
  }
  return null;
}
function laid(slides: readonly MarketSlide[], measure: Measure): Array<{ at: number[]; pair: Pair | null }> {
  const out: Array<{ at: number[]; pair: Pair | null }> = [];
  for (let i = 0; i < slides.length; i++) {
    const pair = pairOf(slides[i]!, slides[i + 1], measure);
    out.push(pair ? { at: [i, i + 1], pair } : { at: [i], pair: null });
    if (pair) i++;
  }
  return out;
}
/** Which of the month's slides each deck slide holds, by their places among the slides kept in the deck: one, or two of one title. */
export function c04Sheets(deck: Pick<MarketDeck, 'slides'>, measure: Measure): number[][] {
  return laid(deck.slides, measure).map((x) => x.at);
}

function drawPair(pptx: PptxPresentation, p: Pair, n: readonly [number, number], opts: C04Options): PointLabels[] {
  const slide = chromeSlide(pptx, { title: xmlSafe(p.a.title), page: 1, pages: 1, logo: opts.logo, previewMarker: opts.previewMarker, footnote: '' });
  if (p.kind === 'lines') slide.background = { color: colour('darkGround') };
  const c: Ctx = { slide, n: n[0], measure: opts.measure, k: 0, moved: [] };
  if (opts.measure.width(xmlSafe(p.a.title).toUpperCase(), 22, true) > 738) throw new Error(tooLong(n[0], 'title', 22));
  if (p.kind === 'lines') {
    lineChart(c, p.a, C04_LINE_PAIR[0]!, LINE_PAIR_TITLE);
    c.n = n[1]; // the second chart's labels are moved by its own name
    lineChart(c, p.b, C04_LINE_PAIR[1]!, LINE_PAIR_TITLE);
  } else {
    const end = recentTable(c, p.a, { size: p.plan.table, rowMin: p.plan.rowMin });
    const box = (y: number, h: number): Box => ({ x: RP.bullets.x, y, w: RP.bullets.w, h: h + 1 });
    rich(c, p.a.bullets, box(end + RP.gap, p.plan.first.h), p.plan.first.size, 'bullets', { bullets: true, gap: p.plan.first.gap });
    c.n = n[1];
    rich(c, p.b.bullets, box(end + RP.gap + p.plan.first.h + RP.gap, p.plan.second.h), p.plan.second.size, 'bullets', { bullets: true, gap: p.plan.second.gap });
    c.n = n[0];
    recentFoot(c, p.a);
  }
  return c.moved;
}

/** The whole slide: the live page's 13.333 x 7.5 in at 0, 0. Its "contain" sizing names the box itself as the picture's size, so
 * PptxGenJS crops nothing and the picture fills the slide; the same is written here without the option. */
export const C04_PICTURE: Box = { x: 0, y: 0, w: 960, h: 540 };

function drawPicture(pptx: PptxPresentation, p: MarketPicture, k: number, n: number, previewMarker: string | null): void {
  if (!/^data:image\/(?:png|jpeg);base64,/.test(p.dataUri)) throw new Error(`Market Update picture ${k} is not a PNG or JPEG picture`);
  const slide = pptx.addSlide();
  slide.background = { color: colour('white') };
  slide.addImage({ data: p.dataUri, ...inchBox(C04_PICTURE), altText: `Market Update picture ${k} of ${n}`, objectName: `C-04 picture ${k}` });
  if (previewMarker) addFooter(slide, { previewMarker });
}

export type C04Options = { logo: Logo | null; previewMarker: string | null; measure: Measure; };

/** Draws the Market Update slides kept in the deck (or the pictures in their place): one deck slide each, or two of one title on
 * one deck slide (CR-0065, c04Sheets); throws when a text does not fit (in words). */
export function renderC04(pptx: PptxPresentation, deck: MarketDeck, opts: C04Options): { pages: number; charts: PointLabels[] } {
  const pictures = deck.pictures ?? [];
  if (pictures.length > 0) {
    pictures.forEach((p, i) => drawPicture(pptx, p, i + 1, pictures.length, opts.previewMarker));
    return { pages: pictures.length, charts: [] };
  }
  if (deck.slides.length === 0) throw new Error('C-04: no Market Update slide is kept in the deck');
  const sheets = laid(deck.slides, opts.measure);
  const numberOf = (i: number): number => deck.numbers[i] ?? i + 1;
  const charts = sheets.flatMap(({ at, pair }) => (pair ? drawPair(pptx, pair, [numberOf(at[0]!), numberOf(at[1]!)], opts) : drawSlide(pptx, deck.slides[at[0]!]!, numberOf(at[0]!), opts)));
  return { pages: sheets.length, charts };
}

export function c04Renderer(deck: MarketDeck, measure: Measure): ContentRenderer {
  return (pptx, slide, ctx) => {
    if (slide.id !== C04_ID) throw new Error(`the C-04 renderer cannot draw ${slide.id}`);
    return renderC04(pptx, deck, { logo: ctx.logo, previewMarker: ctx.previewMarker, measure });
  };
}
