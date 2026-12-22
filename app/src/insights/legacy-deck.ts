// The current dashboard's slides of page 2 of the CIO pages ("Mutual Funds: how many funds do the same job"), laid out
// (W-221, review V-203 item 2). Pure: the page's deck code (block 08, tools/patches/2026-12-21-cr0020-cio-pages.js) draws
// exactly this plan. The new dashboard's C-45 rule (exports/pptx/components/C-45-funds-same-job.ts): every category and
// every fund prints, what does not fit continues on the next slide, the type is never made smaller; the closest pairs and
// the companies held across funds print their first C45_TOP rows (6), and here a line under the table says how many of
// how many and that all are on the screen, so nothing is cut without a word. Every row's height is measured with the
// repository's Cambria width table (exports/pptx/measure.ts), the same in Node and in the browser, so a slide never runs
// into its foot band.

import { cambria } from '../exports/pptx/measure.ts';
import type { CioPage2VM } from '../views/cio-pages-vm.ts';

/** The first rows of the closest pairs and of the companies (C-45's C45_TOP; a regression test pins the two equal). */
export const DECK2_TOP = 6;
/** The slide's frame on the current dashboard's deck, inches: the content box under the title band and above the foot. */
export const DECK2_FRAME = { x: 0.35, w: 12.63, top: 1.08, textTop: 1.06, bottom: 6.85, gap: 0.15 } as const;
const COLS = { left: { x: 0.35, w: 6.1 }, right: { x: 6.7, w: 6.28 } } as const;
const TABLE = { pt: 8.5, margin: 0.04, minRow: 0.24, lineEm: 1.2 } as const;
const TEXT = { openingPt: 9.5, linePt: 9, lineEm: 1.2, openingAfter: 6, lineAfter: 4, margin: 0.04 } as const;
const NOTE = { pt: 8, lineEm: 1.2, pad: 0.04 } as const;

export type Deck2Table = { block: 'categories' | 'pairs' | 'companies' | 'funds'; x: number; y: number; w: number; colW: number[];
  head: string[]; rows: string[][]; align: Array<'left' | 'right'>; rowH: number[]; continued: boolean };
export type Deck2Note = { x: number; y: number; w: number; h: number; text: string };
export type Deck2Slide = { tables: Deck2Table[]; notes: Deck2Note[]; text: { y: number; h: number } | null; overlapLine: boolean; bottom: number };
export type Deck2Plan = { mode: 'line'; text: string } | { mode: 'page'; opening: string; lines: Array<{ heading: string; text: string }>; slides: Deck2Slide[] };

const IN = 72;
const lineH = (pt: number, em: number): number => (pt * em) / IN;

/** A table row's height, inches: the tallest cell's wrapped lines at the table's size, with the cell margins; never under
 * the house minimum. */
export function deck2RowHeight(cells: readonly string[], colW: readonly number[], bold = false): number {
  let lines = 1;
  cells.forEach((c, i) => { lines = Math.max(lines, cambria.lines(String(c ?? ''), TABLE.pt, bold, (colW[i]! - 2 * TABLE.margin) * IN)); });
  return Math.max(TABLE.minRow, lines * lineH(TABLE.pt, TABLE.lineEm) + 2 * TABLE.margin);
}
/** The text box of the opening and the lines, inches (the headings are measured bold, to be safe). */
export function deck2TextHeight(opening: string, lines: ReadonlyArray<{ heading: string; text: string }>, w: number = DECK2_FRAME.w): number {
  const box = (w - 2 * TEXT.margin) * IN;
  let h = opening ? cambria.lines(opening, TEXT.openingPt, false, box) * TEXT.openingPt * TEXT.lineEm + TEXT.openingAfter : 0;
  for (const l of lines) h += cambria.lines(`${l.heading}. ${l.text}`, TEXT.linePt, true, box) * TEXT.linePt * TEXT.lineEm + TEXT.lineAfter;
  return h / IN + 2 * TEXT.margin;
}
const noteHeight = (text: string, w: number): number => cambria.lines(text, NOTE.pt, false, (w - 2 * NOTE.pad) * IN) * lineH(NOTE.pt, NOTE.lineEm) + 2 * NOTE.pad;

type Block = { block: Deck2Table['block']; col: 'left' | 'right' | 'full'; head: string[]; rows: string[][]; colW: number[]; align: Array<'left' | 'right'>; note: string | null };

/** "The 6 closest of 15 pairs ..." when the table prints the first rows only; null when it prints them all. */
export function deck2CutNote(what: 'pairs' | 'companies', shown: number, of: number): string | null {
  if (of <= shown) return null;
  return what === 'pairs'
    ? `The ${shown} closest of ${of} pairs are shown; every pair is on the screen and on the Overlap Matrix slide.`
    : `The ${shown} companies held through the most funds, of ${of}, are shown; all ${of} are on the screen.`;
}

/** The slides of page 2. A column's blocks flow down it; a block whose next row does not fit continues at the top of the next
 * slide, its header repeated; the funds table follows on slides of its own, as many rows to a slide as fit. */
export function deck2Plan(vm: CioPage2VM): Deck2Plan {
  if (vm.mode === 'line') return { mode: 'line', text: vm.text };
  const F = DECK2_FRAME;
  const blocks: Block[] = [];
  if (vm.categories.length) blocks.push({ block: 'categories', col: 'left', head: ['Category', 'Funds', 'Value', 'Share of equity funds'], colW: [2.9, 0.7, 1.1, 1.4], align: ['left', 'right', 'right', 'right'],
    rows: vm.categories.map((c) => [c.category, c.funds, c.value, c.share]), note: null });
  if (vm.pairs.length) blocks.push({ block: 'pairs', col: 'right', head: ['Fund', 'Fund', 'Overlap', 'Common'], colW: [2.45, 2.45, 0.68, 0.7], align: ['left', 'left', 'right', 'right'],
    rows: vm.pairs.slice(0, DECK2_TOP).map((p) => [p.a, p.b, p.overlap, p.common]), note: deck2CutNote('pairs', Math.min(DECK2_TOP, vm.pairs.length), vm.pairs.length) });
  if (vm.companies.length) blocks.push({ block: 'companies', col: 'right', head: ['Company held across funds', 'Funds', 'Exposure'], colW: [3.9, 0.9, 1.48], align: ['left', 'right', 'right'],
    rows: vm.companies.slice(0, DECK2_TOP).map((c) => [c.label, c.funds, c.value]), note: deck2CutNote('companies', Math.min(DECK2_TOP, vm.companies.length), vm.companies.length) });
  const textH = deck2TextHeight(vm.opening, vm.lines);
  const slides: Deck2Slide[] = [];
  const slideAt = (i: number): Deck2Slide => { while (slides.length <= i) slides.push({ tables: [], notes: [], text: null, overlapLine: false, bottom: F.top }); return slides[i]!; };
  const first = slideAt(0);
  first.text = { y: F.textTop, h: textH };
  first.overlapLine = true;
  const startY = F.textTop + textH + F.gap;
  // a block that cannot place its header and one row (or its note) under the text starts on the next slide
  const flow = (bs: Block[], x: number, w: number, from: { slide: number; y: number }): { slide: number; y: number } => {
    let at = { ...from };
    for (const b of bs) {
      const headH = deck2RowHeight(b.head, b.colW, true);
      const hs = b.rows.map((r) => deck2RowHeight(r, b.colW));
      let i = 0, continued = false;
      while (i < b.rows.length) {
        if (at.y + headH + hs[i]! > F.bottom + 1e-9) {
          if (at.y === F.top && at.slide > 0) throw new Error('a page-2 table row is taller than a slide');
          at = { slide: at.slide + 1, y: F.top };
          continue;
        }
        const t: Deck2Table = { block: b.block, x, y: at.y, w, colW: b.colW, head: b.head, rows: [], align: b.align, rowH: [headH], continued };
        let y = at.y + headH;
        while (i < b.rows.length && y + hs[i]! <= F.bottom + 1e-9) { t.rows.push(b.rows[i]!); t.rowH.push(hs[i]!); y += hs[i]!; i++; }
        const s = slideAt(at.slide);
        s.tables.push(t); s.bottom = Math.max(s.bottom, y);
        continued = true;
        at = i < b.rows.length ? { slide: at.slide + 1, y: F.top } : { slide: at.slide, y: y + F.gap };
      }
      if (b.note) {
        const nh = noteHeight(b.note, w);
        if (at.y + nh > F.bottom + 1e-9) at = { slide: at.slide + 1, y: F.top };
        const s = slideAt(at.slide);
        s.notes.push({ x, y: at.y - F.gap + 0.04, w, h: nh, text: b.note }); s.bottom = Math.max(s.bottom, at.y - F.gap + 0.04 + nh);
        at = { slide: at.slide, y: at.y + nh + F.gap };
      }
    }
    return at;
  };
  const top0 = { slide: 0, y: startY };
  const left = flow(blocks.filter((b) => b.col === 'left'), COLS.left.x, COLS.left.w, top0);
  const right = flow(blocks.filter((b) => b.col === 'right'), COLS.right.x, COLS.right.w, top0);
  first.bottom = Math.max(first.bottom, startY - F.gap);
  // the funds: slides of their own after the tables
  if (vm.funds.length) {
    const fund: Block = { block: 'funds', col: 'full', head: ['Fund', 'Category', 'Value', 'Share of portfolio', 'Reading'], colW: [4.6, 2.4, 1.25, 1.35, 3.03], align: ['left', 'left', 'right', 'right', 'left'],
      rows: vm.funds.map((f) => [f.label, f.category, f.value, f.share, f.reading]), note: null };
    flow([fund], F.x, F.w, { slide: Math.max(left.slide, right.slide) + 1, y: F.top });
  }
  return { mode: 'page', opening: vm.opening, lines: vm.lines, slides };
}
