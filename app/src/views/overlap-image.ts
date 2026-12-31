// W-192: the fund overlap of section 4 as a PNG picture (live overlapCanvas and downloadOvImage), drawn from the same
// view-model as the screen (views/overlap-vm.ts): the title, the scope, the data date, the threshold, the matrix of the funds
// ticked with each cell's text and heat colour, the legend, and on the preview channel the preview marker (as the decks print
// it; absent on the release channel). Pure: this file lays the picture out as a list of rectangles and texts, given a text
// measure; ui/components/overlap-download.tsx draws the list on a canvas at twice the size and saves it. No arithmetic on a
// figure: every text is the view-model's. A fund's name longer than its column wraps onto more lines, never cut off.

import type { HeatBand, OverlapVM } from './overlap-vm.ts';
import { HEAT_LEGEND } from './overlap.ts';
import { colourToken } from './colours.ts';
import { withMark } from './note-mark.ts';

/** Width of `text` in CSS pixels in `font` (a canvas font string). */
export type Measure = (text: string, font: string) => number;

export type ImageOp =
  | { kind: 'rect'; x: number; y: number; w: number; h: number; fill: string }
  | { kind: 'text'; x: number; y: number; text: string; font: string; colour: string; align: 'left' | 'center'; role: TextRole };
/** What a text is, for the tests' text list. */
export type TextRole = 'title' | 'scope' | 'caption' | 'as-on' | 'threshold' | 'header' | 'name' | 'cell' | 'common' | 'legend' | 'marker';
export type ImageLayout = { width: number; height: number; background: string; ops: ImageOp[] };

/** The picture's title (the screen's group title). */
export const IMAGE_TITLE = 'Fund overlap';
/** The matrix's caption, as the screen's table caption. */
export const IMAGE_CAPTION = 'Overlap of each pair of funds ticked, share of the fund\'s whole portfolio';
/** The pixel ratio of the saved picture (the brief: twice the size). */
export const IMAGE_SCALE = 2;

const FAMILY = 'Cambria, Georgia, \'Times New Roman\', serif';
const font = (px: number, weight: '' | 'bold ' | 'italic ' = ''): string => `${weight}${px}px ${FAMILY}`;
const F = {
  title: font(20, 'bold '), line: font(13), small: font(12), header: font(12, 'bold '), name: font(12), cell: font(12, 'bold '),
  common: font(10), legend: font(12), marker: font(12, 'italic '),
} as const;
const PAD = 24;
const NAME_W = 300;
const CELL_W = 76;
const LINE = 16;
const HEAD_H = 28;
const MIN_ROW = 28;
const MIN_WIDTH = 640;

/** The heat colours of the screen (ui/shell.css .heat-*): fill and text, from the page's palette. */
export const HEAT_COLOURS: Readonly<Record<HeatBand, { fill: string; text: string }>> = {
  self: { fill: colourToken('ink'), text: colourToken('white') },
  'very-high': { fill: colourToken('goldDeep'), text: colourToken('white') },
  high: { fill: colourToken('gold'), text: colourToken('ink') },
  medium: { fill: colourToken('tan'), text: colourToken('ink') },
  low: { fill: colourToken('sand'), text: colourToken('textBody') },
  none: { fill: colourToken('white'), text: colourToken('textBody') },
  'no-figure': { fill: colourToken('stone'), text: colourToken('textLabel') },
};

/** Splits `text` into lines no wider than `width`: at spaces, and inside a word only when the word alone is wider. Nothing is
 * dropped: the lines joined by spaces give the text back (a split word joined without one). */
export function wrapText(text: string, width: number, fnt: string, measure: Measure): string[] {
  const words = text.split(/\s+/).filter((w) => w !== '');
  const lines: string[] = [];
  let cur = '';
  const pushWord = (w: string): void => {
    // a word wider than the line is broken by characters
    let rest = w;
    while (measure(rest, fnt) > width && [...rest].length > 1) {
      const chars = [...rest];
      let n = 1;
      while (n < chars.length && measure(chars.slice(0, n + 1).join(''), fnt) <= width) n += 1;
      lines.push(chars.slice(0, n).join(''));
      rest = chars.slice(n).join('');
    }
    cur = rest;
  };
  for (const w of words) {
    if (cur === '') { pushWord(w); continue; }
    const next = `${cur} ${w}`;
    if (measure(next, fnt) <= width) cur = next;
    else { lines.push(cur); cur = ''; pushWord(w); }
  }
  if (cur !== '' || lines.length === 0) lines.push(cur);
  return lines;
}

/** Why there is no picture, or null when there is one: fewer than two funds ticked, the view-model's own reason, or no pair
 * at or above the threshold (live downloadOvImage: "no funds with overlap at or above the threshold"). */
export function overlapImageUnavailable(vm: OverlapVM): string | null {
  if (vm.unavailable) return vm.unavailable.text;
  if (vm.counts.selected < 2 || vm.matrix.fundIndexes.length < 2) return 'Tick at least two funds to download the overlap.';
  if (vm.meta.thresholdPct > 0 && vm.counts.pairsShown === 0) return `No pair of the funds ticked is at or above ${vm.meta.thresholdText}: lower the threshold to download the overlap.`;
  return null;
}

/** The fund's row label as the screen prints it: "<number>. <label>", with its "in named companies" mark when it has one. */
export function fundRowLabel(vm: OverlapVM, index: number): string {
  const f = vm.funds[index]!;
  return f.listedMark !== null ? `${f.number}. ${f.label} (${f.listedMark})` : `${f.number}. ${f.label}`;
}

/** A cell's text as the screen prints it: the figure's display and the mark of its note, or "100.00%" on the diagonal. */
export function cellText(c: OverlapVM['matrix']['cells'][number][number]): string {
  if (!c.figure) return c.text;
  return withMark(c.figure.display.text, c.figure.display.marker);
}

/** The picture of the overlap as rectangles and texts, in CSS pixels (drawn at IMAGE_SCALE); null when there is none. */
export function overlapImageLayout(vm: OverlapVM, opts: { scopeLabel: string; marker: string | null }, measure: Measure): ImageLayout | null {
  if (overlapImageUnavailable(vm) !== null) return null;
  const idx = vm.matrix.fundIndexes;
  const k = idx.length;
  const ink = colourToken('ink');
  const body = colourToken('textBody');
  const label = colourToken('textLabel');
  const border = colourToken('warmBorder');
  const width = Math.max(MIN_WIDTH, PAD * 2 + NAME_W + k * CELL_W);
  const inner = width - PAD * 2;
  const ops: ImageOp[] = [];
  let y = PAD;
  const block = (text: string, fnt: string, colour: string, role: TextRole, lineH: number): void => {
    for (const l of wrapText(text, inner, fnt, measure)) {
      ops.push({ kind: 'text', x: PAD, y: y + lineH / 2, text: l, font: fnt, colour, align: 'left', role });
      y += lineH;
    }
  };
  block(IMAGE_TITLE, F.title, ink, 'title', 28);
  block(opts.scopeLabel, F.line, body, 'scope', 20);
  block(IMAGE_CAPTION, F.small, label, 'caption', LINE);
  block(vm.asOn, F.small, label, 'as-on', LINE);
  block(`Pairs at or above ${vm.meta.thresholdText}`, F.small, label, 'threshold', LINE);
  y += 10;

  // the header row: "Fund" and the column numbers
  const ox = PAD + NAME_W;
  ops.push({ kind: 'rect', x: PAD, y, w: NAME_W + k * CELL_W, h: HEAD_H, fill: colourToken('stone') });
  ops.push({ kind: 'text', x: PAD + 6, y: y + HEAD_H / 2, text: 'Fund', font: F.header, colour: ink, align: 'left', role: 'header' });
  idx.forEach((i, c) => ops.push({ kind: 'text', x: ox + c * CELL_W + CELL_W / 2, y: y + HEAD_H / 2, text: String(vm.funds[i]!.number), font: F.header, colour: ink, align: 'center', role: 'header' }));
  y += HEAD_H;

  vm.matrix.cells.forEach((row, r) => {
    const names = wrapText(fundRowLabel(vm, idx[r]!), NAME_W - 12, F.name, measure);
    const cells = row.map((c) => ({ c, text: cellText(c), common: c.commonShown && c.commonText !== null ? wrapText(c.commonText, CELL_W - 8, F.common, measure) : [] }));
    const cellLines = Math.max(...cells.map((x) => 1 + x.common.length));
    const h = Math.max(MIN_ROW, names.length * LINE + 10, cellLines * LINE + 10);
    ops.push({ kind: 'rect', x: PAD, y: y + h - 1, w: NAME_W, h: 1, fill: border });
    names.forEach((l, j) => ops.push({ kind: 'text', x: PAD + 6, y: y + 5 + j * LINE + LINE / 2, text: l, font: F.name, colour: body, align: 'left', role: 'name' }));
    cells.forEach(({ c, text, common }, col) => {
      const x = ox + col * CELL_W;
      const colours = HEAT_COLOURS[c.heat];
      ops.push({ kind: 'rect', x, y, w: CELL_W - 1, h: h - 1, fill: colours.fill });
      const top = y + (h - (1 + common.length) * LINE) / 2;
      ops.push({ kind: 'text', x: x + CELL_W / 2, y: top + LINE / 2, text, font: F.cell, colour: colours.text, align: 'center', role: 'cell' });
      common.forEach((l, j) => ops.push({ kind: 'text', x: x + CELL_W / 2, y: top + (j + 1) * LINE + LINE / 2, text: l, font: F.common, colour: colours.text, align: 'center', role: 'common' }));
    });
    y += h;
  });

  // the legend, wrapped across lines when it is wider than the picture
  y += 14;
  let lx = PAD;
  for (const e of HEAT_LEGEND) {
    const w = 16 + 6 + measure(e.label, F.legend) + 22;
    if (lx > PAD && lx + w > width - PAD) { lx = PAD; y += 22; }
    const colours = HEAT_COLOURS[e.band];
    ops.push({ kind: 'rect', x: lx, y: y - 1, w: 16, h: 16, fill: border });
    ops.push({ kind: 'rect', x: lx + 1, y, w: 14, h: 14, fill: colours.fill });
    ops.push({ kind: 'text', x: lx + 22, y: y + 7, text: e.label, font: F.legend, colour: body, align: 'left', role: 'legend' });
    lx += w;
  }
  y += 22;
  if (opts.marker) {
    y += 6;
    block(opts.marker, F.marker, colourToken('negative'), 'marker', LINE);
  }
  return { width, height: y + PAD, background: colourToken('white'), ops };
}

/** The texts of a picture in drawing order, with what each is (for the tests and for a check against the view-model). */
export function imageTexts(layout: ImageLayout): { role: TextRole; text: string }[] {
  return layout.ops.flatMap((o) => (o.kind === 'text' ? [{ role: o.role, text: o.text }] : []));
}

/** The largest canvas the picture is drawn on: browsers refuse a side or an area above their limits. */
export const MAX_CANVAS_SIDE = 32_000;
export const MAX_CANVAS_AREA = 250_000_000;
/** The ratio the picture is drawn at: IMAGE_SCALE, less when the picture would pass the canvas limits; null when even the
 * picture's own size passes them. */
export function imageScale(layout: ImageLayout): number | null {
  const s = Math.min(IMAGE_SCALE, MAX_CANVAS_SIDE / layout.width, MAX_CANVAS_SIDE / layout.height, Math.sqrt(MAX_CANVAS_AREA / (layout.width * layout.height)));
  return s >= 1 ? s : null;
}
/** Why a picture too large for a canvas is not drawn. */
export const IMAGE_TOO_LARGE = 'Too many funds are ticked for one picture: tick fewer funds to download the overlap.';
