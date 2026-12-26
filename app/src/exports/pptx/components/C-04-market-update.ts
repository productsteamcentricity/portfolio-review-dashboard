// C-04 market-update (deck-design-system.md §6 "Market update", first section after the title; W-171, the live page's
// CR-0017 / W-169 in the new app): the month's Market Update slides built natively from views/market-update.ts, with the
// analyst's edits from section 8 and without the slides left out there: text and shapes, and PowerPoint charts carrying their
// own data (editable in PowerPoint). One slide per Market Update slide, each with the deck's chrome (title band, logo, preview
// marker); the layout is the live page's (the owner's pagers deck), placed inside the content area of §1.
//
// Text is never cut: a text that does not fit its box is set smaller, down to 70% of its size and never under 8 pt (§2.2
// dense); one that still does not fit refuses the deck with a sentence naming the slide and the box. Colours are the deck's
// tokens (the owner's deck's brown #B79165 is drawn as gold, its grey #7F7F7F as commodity, its dark ground #161616 as darkGround, CR-0035).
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

import { ARROW_GLYPH, formatCode, marketFootnote, runsOf, type MarketChart, type MarketDeck, type MarketPicture, type MarketRich, type MarketRun, type MarketSlide,
  type RecentTableSlide } from '../../../views/market-update.ts';
import type { PptxBorder, PptxChartOptions, PptxPresentation, PptxSlide, PptxTableCell, PptxTextMargin, PptxTextOptions, PptxTextRun } from '../pptxgen-types.ts';
import { CHART, SHAPE } from '../pptxgen-types.ts';
import { chromeSlide, colour, FONT, type Logo } from '../chrome.ts';
import type { Measure } from '../measure.ts';
import { xmlSafe } from '../postprocess.ts';
import { inchBox, type Box } from '../units.ts';
import type { ContentRenderer } from '../frame-build.ts';
import { addFooter } from './placeholder-chrome.ts';

export const C04_ID = 'C-04';

/** The smallest size a text may be set at: 70% of its own size, never under 8 pt (deck-design-system.md §2.2 dense). */
export const C04_FLOOR_PT = 8;
const SHRINK_TO = 0.7;
const LINE = 1.2;
const TX_MARGIN: PptxTextMargin = [4, 4, 2, 2];
const BL_MARGIN: PptxTextMargin = [6, 6, 3, 3];
const BULLET_INDENT = 14;
const PARA_AFTER = 2;

/**
 * The live page's layout is in inches on the owner's 13.33 x 7.5 in slide, its content from x 0.1 to 13.18 in and y 0.95 to
 * 7.16 in. Placed linearly into the content area of §1 (x 13 to 947 pt, y 70 to 495 pt), so nothing reaches the footnote line.
 */
const SX = 934 / 941.8;
const SY = 425 / 447.2;
export function place(x: number, y: number, w: number, h: number): Box {
  return { x: 13 + (x * 72 - 7.2) * SX, y: 70 + (y * 72 - 68.4) * SY, w: w * 72 * SX, h: h * 72 * SY };
}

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

type Ctx = { slide: PptxSlide; n: number; measure: Measure; k: number };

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
  const m = bl ? BL_MARGIN : TX_MARGIN;
  const width = box.w - m[0] - m[1] - (bl ? BULLET_INDENT : 0);
  const z = shrink(size, box.h - m[2] - m[3], (s) => paras.reduce((t, p) => t + richLines(p, s, width, c.measure), 0) * s * LINE + paras.length * gap, c.n, what);
  const runs: PptxTextRun[] = paras.flatMap((rs, k) => rs.map((r, j) => ({
    text: r.text,
    options: { bold: !!r.bold, ...(r.sup ? { superscript: true } : {}), ...(j === 0 && bl ? { bullet: { code: '2022', indent: BULLET_INDENT } } : {}), ...(j === rs.length - 1 && k < paras.length - 1 ? { breakLine: true } : {}) },
  })));
  c.slide.addText(runs, { fontFace: FONT, color: colour('ink'), valign: 'top', margin: m, paraSpaceAfter: gap, ...rest, ...inchBox(box), fontSize: z, objectName: `C-04 ${bl ? 'bullets' : 'text'} ${++c.k}` });
}

/** The table of the Recent Market Updates slide at the owner's sizes (16 pt, rows of 0.41 in), each row as tall as its longest
 * cell; the font shrinks until the table fits its room, then the slide is refused by name. Returns where the table ends. */
const RT_COLS = [2.67, 4.32, 1.535, 1.535, 1.535, 1.535];
function recentTable(c: Ctx, d: RecentTableSlide): number {
  const room = place(0.1, 1.01, 13.08, 3.9);
  const colW = RT_COLS.map((w) => (w / RT_COLS.reduce((t, x) => t + x, 0)) * room.w);
  const minRow = place(0, 1, 0, 0.407).h;
  const PAD: [number, number, number, number] = [2, 4, 2, 4];
  const str = (x: unknown): string => xmlSafe(typeof x === 'string' ? x : '');
  const vText = (k: number, j: number): string => { const v = d.rows[k]?.values[j]; return v ? str(v.text) + ARROW_GLYPH[v.dir] : ''; };
  // the grid as measured: [text, width, bold] for every cell of every row
  const grid: Array<Array<[string, number, boolean]>> = [
    [[str(d.head[0]), (colW[0] as number) + (colW[1] as number), true], ...[1, 2, 3, 4].map((k): [string, number, boolean] => [str(d.head[k]), colW[k + 1] as number, true])],
    ...d.rows.map((r, k) => [
      ...[0, 1].map((j): [string, number, boolean] => [str(r.labels[j]), colW[j] as number, true]),
      ...[0, 1, 2, 3].map((j): [string, number, boolean] => [vText(k, j), colW[j + 2] as number, false]),
    ]),
  ];
  const heights = (z: number): number[] => grid.map((row) => Math.max(minRow, ...row.map(([t, w, b]) => (t.trim() ? c.measure.lines(t, z, b, w - PAD[1] - PAD[3]) * z * LINE + PAD[0] + PAD[2] : 0))));
  const z = shrink(16, room.h, (s) => heights(s).reduce((t, h) => t + h, 0), c.n, 'table');
  const rowH = heights(z);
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

/** A native chart with its data (series names, labels and values as the slide holds them) and its number format. */
function chart(c: Ctx, ch: MarketChart, box: Box, name: string, o: Partial<PptxChartOptions>): void {
  const code = formatCode(ch.fmt);
  const data = ch.series.map((s, k) => ({ name: xmlSafe(s.name || name || ch.title || `Series ${k + 1}`), labels: ch.cats.map(xmlSafe), values: [...s.values] }));
  const small = 9;
  c.slide.addChart(ch.type === 'line' ? CHART.line : CHART.bar, data, {
    ...inchBox(box), chartColors: [colour('gold')], showValue: true, showLegend: ch.series.length > 1, legendPos: 'b', legendFontFace: FONT, legendFontSize: 10,
    dataLabelFormatCode: code, valAxisLabelFormatCode: code, dataLabelFontFace: FONT, dataLabelFontSize: small,
    catAxisLabelFontFace: FONT, catAxisLabelFontSize: small, valAxisLabelFontFace: FONT, valAxisLabelFontSize: small, valGridLine: { style: 'none' },
    titleFontFace: FONT, catAxisLabelPos: 'low', altText: xmlSafe(ch.title || name || 'Market Update chart'), objectName: `C-04 chart ${++c.k}`, ...o,
  });
}

function drawSlide(pptx: PptxPresentation, d: MarketSlide, n: number, opts: C04Options): void {
  const dark = d.layout === 'flows' || d.layout === 'line';
  // D201: the edition month in the slide's footnote place (below the content area, so no text box moves)
  const slide = chromeSlide(pptx, { title: xmlSafe(d.title), page: 1, pages: 1, logo: opts.logo, previewMarker: opts.previewMarker, footnote: xmlSafe(opts.footnote ?? '') });
  if (dark) slide.background = { color: colour('darkGround') };
  const c: Ctx = { slide, n, measure: opts.measure, k: 0 };
  const GOLD = colour('gold');
  const TAN = colour('tan');
  const GREY = colour('commodity');
  const INK = colour('ink');
  const WHITE = colour('white');
  if (opts.measure.width(xmlSafe(d.title).toUpperCase(), 22, true) > 738) throw new Error(tooLong(n, 'title', 22));
  if (d.layout === 'equity') {
    chart(c, d.global, place(0.21, 1.05, 5.81, 3.68), '', { barDir: 'col', barGrouping: 'clustered', chartColors: [GREY, GOLD], valAxisHidden: true, catAxisLabelPos: 'low',
      showTitle: !!d.global.title, title: xmlSafe(d.global.title), titleFontSize: 14, titleColor: INK });
    text(c, d.sector, place(0.19, 4.83, 5.83, 0.38), 13, 'sector line', { align: 'center', color: INK, line: { color: colour('grey85'), width: 0.75 } });
    ([[d.top, 0.21, 2.82], [d.bottom, 3.11, 2.91]] as const).forEach(([b, x, w]) => {
      text(c, b.head, place(x, 5.29, w, 0.4), 14, 'sector heading', { bold: true, color: WHITE, align: 'center', fill: { color: GOLD } });
      b.items.slice(0, 3).forEach((t, j) => text(c, t, place(x, 5.75 + j * 0.46, w, 0.4), 14, 'sector box', { color: INK, align: 'center', fill: { color: TAN } }));
    });
    chart(c, d.nifty, place(6.2, 1.05, 6.98, 2.6), d.nifty.title, { barDir: 'col', barGrouping: 'clustered', chartColors: [GOLD], valAxisHidden: true, catAxisLabelPos: 'low',
      showTitle: !!d.nifty.title, title: xmlSafe(d.nifty.title), titleFontSize: 14, titleColor: INK, showLegend: false });
    text(c, d.nifty.note ?? '', place(6.2, 3.66, 6.98, 0.26), 10, 'Nifty 50 note', { italic: true, color: colour('textLabel'), align: 'right' });
    text(c, d.sip.title, place(6.2, 3.95, 4.4, 0.32), 14, 'SIP heading', { bold: true, color: GOLD, align: 'left' });
    text(c, d.sip.note ?? '', place(10.7, 3.95, 2.48, 0.32), 10.5, 'SIP unit', { color: INK, align: 'right' });
    chart(c, d.sip, place(6.2, 4.3, 6.98, 2.86), d.sip.title, { barDir: 'bar', barGrouping: 'clustered', chartColors: [GOLD], valAxisHidden: true, showLegend: false, showTitle: false });
  } else if (d.layout === 'flows') {
    text(c, d.subtitle, place(0.18, 0.95, 7, 0.42), 20, 'subtitle', { bold: true, color: WHITE, align: 'left' });
    chart(c, d.chart, place(1.35, 1.4, 11.8, 5.25), '', { barDir: 'col', barGrouping: 'stacked', chartColors: [GREY, GOLD], dataLabelColor: WHITE,
      catAxisLabelColor: WHITE, valAxisLabelColor: WHITE, legendColor: WHITE, legendPos: 't' });
    text(c, d.up, place(0.1, 2.3, 1.2, 1.7), 11, 'inflow label', { color: WHITE, align: 'center' });
    text(c, d.down, place(0.1, 4.4, 1.2, 1.7), 11, 'outflow label', { color: WHITE, align: 'center' });
    text(c, d.note, place(7.6, 6.7, 5.55, 0.44), 16, 'note', { color: WHITE, align: 'right' });
  } else if (d.layout === 'debt') {
    ([[0.26, 4.22, TAN], [4.68, 4.22, GOLD], [9.11, 3.95, TAN]] as const).forEach(([x, w, fill], k) => {
      shape(c, place(x, 1.1, w, 1.57), fill);
      bullets(c, d.boxes[k] ?? [], place(x + 0.1, 1.15, w - 0.2, 1.47), 14, `box ${k + 1}`, INK);
    });
    text(c, d.heading, place(0.18, 2.76, 7.9, 0.42), 18, 'chart heading', { bold: true, color: INK, align: 'left' });
    const all = d.chart.series.flatMap((s) => s.values);
    chart(c, d.chart, place(0.16, 3.23, 8.19, 3.9), '', { chartColors: [GOLD, GREY], lineSize: 2, lineDataSymbol: 'none', showValue: false,
      showCatAxisTitle: !!d.xTitle, catAxisTitle: xmlSafe(d.xTitle), catAxisTitleFontSize: 11, catAxisTitleFontFace: FONT,
      ...(all.length ? { valAxisMinVal: Math.floor(Math.min(...all)) - 1, valAxisMaxVal: Math.ceil(Math.max(...all)) } : {}), showLegend: true });
    ([[3.28, 1.28, GOLD], [4.78, 1.04, TAN], [6.04, 1.04, GOLD]] as const).forEach(([y, h, fill], k) => {
      text(c, d.notes[k] ?? '', place(8.49, y, 4.62, h), 14, `note ${k + 1}`, { color: INK, align: 'center', fill: { color: fill } });
    });
  } else if (d.layout === 'line') {
    chart(c, d.chart, place(0.9, 1.05, 12.2, 6.05), d.name, { chartColors: [GOLD], lineSize: 2.5, lineDataSymbol: 'circle', lineDataSymbolSize: 7,
      dataLabelPosition: 't', dataLabelColor: WHITE, catAxisLabelColor: WHITE, valAxisLabelColor: WHITE, showLegend: false,
      showTitle: !!d.name, title: xmlSafe(d.name), titleColor: GOLD, titleFontSize: 24,
      showValAxisTitle: !!d.yTitle, valAxisTitle: xmlSafe(d.yTitle), valAxisTitleColor: WHITE, valAxisTitleFontFace: FONT });
  } else if (d.layout === 'recentTable') {
    const end = recentTable(c, d);
    const top = place(0, 6.55, 0, 0).y; // the bullets end above the source lines
    rich(c, d.bullets, { x: place(0.18, 0, 0, 0).x, y: end + 5, w: place(0, 0, 13.0, 0).w, h: top - end - 7 }, 14, 'bullets', { bullets: true, gap: 6 });
    const src = d.sources.map(xmlSafe).filter((t) => t.trim() !== '');
    if (src.length > 0) {
      const box = place(0.3, 6.55, 9.4, 0.6);
      const z = fitSize(src, box, 10, { bold: false, bullets: false, measure: c.measure, what: 'source lines', n });
      c.slide.addText(src.map((t, k) => ({ text: t, options: k < src.length - 1 ? { breakLine: true } : {} })), {
        fontFace: FONT, fontSize: z, color: INK, valign: 'bottom', margin: TX_MARGIN, ...inchBox(box), objectName: `C-04 text ${++c.k}` });
    }
    rich(c, [d.note], place(9.85, 6.84, 3.33, 0.3), 12, 'note', { bullets: false, gap: 0, italic: true, align: 'right', valign: 'middle' });
  } else if (d.layout === 'recentBullets') {
    rich(c, d.bullets, place(0.18, 1.12, 13.0, 6.0), 16, 'bullets', { bullets: true, gap: 14 });
  } else if (d.layout === 'outlook') {
    ([[1.0, 1.4, 2.07, TAN], [3.52, 3.87, 1.01, GOLD], [4.97, 5.29, 1.83, TAN]] as const).forEach(([hy, by, bh, fill], k) => {
      const sec = d.sections[k] ?? { head: '', items: [] };
      text(c, sec.head, place(0.37, hy, 6, 0.36), 15, `heading ${k + 1}`, { bold: true, color: GOLD, align: 'left' });
      shape(c, place(0.3, by, 12.74, bh), fill);
      bullets(c, sec.items, place(0.42, by + 0.04, 12.5, bh - 0.08), 12, sec.head.trim() || `box ${k + 1}`, INK);
    });
  }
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

export type C04Options = { logo: Logo | null; previewMarker: string | null; measure: Measure; /** "Market update as of <month>", null for none. */ footnote?: string | null };

/** Draws the Market Update slides kept in the deck (or the pictures in their place), one deck slide each; throws when a text does
 * not fit (in words). */
export function renderC04(pptx: PptxPresentation, deck: MarketDeck, opts: C04Options): { pages: number } {
  const pictures = deck.pictures ?? [];
  if (pictures.length > 0) {
    pictures.forEach((p, i) => drawPicture(pptx, p, i + 1, pictures.length, opts.previewMarker));
    return { pages: pictures.length };
  }
  if (deck.slides.length === 0) throw new Error('C-04: no Market Update slide is kept in the deck');
  const footnote = opts.footnote !== undefined ? opts.footnote : marketFootnote(deck.label);
  deck.slides.forEach((d, i) => drawSlide(pptx, d, deck.numbers[i] ?? i + 1, { ...opts, footnote }));
  return { pages: deck.slides.length };
}

export function c04Renderer(deck: MarketDeck, measure: Measure): ContentRenderer {
  return (pptx, slide, ctx) => {
    if (slide.id !== C04_ID) throw new Error(`the C-04 renderer cannot draw ${slide.id}`);
    return { pages: renderC04(pptx, deck, { logo: ctx.logo, previewMarker: ctx.previewMarker, measure }).pages, charts: [] };
  };
}
