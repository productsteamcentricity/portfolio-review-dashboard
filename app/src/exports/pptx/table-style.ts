// The one table style of the client-ready deck (CR-0035): every table's header, borders, margins, alignment and row colours as
// constants here, and one function that makes a cell of a kind. A slide says what a row IS (an asset class, a benchmark, an exit),
// never which colour it has.

import type { PptxBorder, PptxCellMargin, PptxCellOptions, PptxTableCell, PptxTextRun } from './pptxgen-types.ts';
import { colour, type ColourToken } from './chrome.ts';
import { FIT } from './fit.ts';

/** The three border variants: 0.5 pt grey on data tables; 0.5 pt black on the market update and portfolio actions tables; 1 pt grey on Asset Allocation. */
export const TABLE_BORDER = {
  data: { pt: 0.5, colour: 'grey85' },
  ink: { pt: 0.5, colour: 'ink' },
  allocation: { pt: 1, colour: 'grey85' },
} as const satisfies Record<string, { pt: number; colour: ColourToken }>;
export type TableBorder = keyof typeof TABLE_BORDER;

/** 0.05 in above and below, 0.10 in left and right: the margins the fit helper measures with. */
export const TABLE_MARGIN: PptxCellMargin = /* @__PURE__ */ (() => FIT.margin)();

type RowLook = { fill: ColourToken; text: ColourToken; bold: boolean; italic: boolean };

export const TABLE_ROW = {
  header: { fill: 'ink', text: 'white', bold: true, italic: false },
  assetClass: { fill: 'grey75', text: 'ink', bold: true, italic: false },
  product: { fill: 'grey85', text: 'ink', bold: true, italic: false },
  grandTotal: { fill: 'ink', text: 'white', bold: true, italic: false },
  category: { fill: 'grey85', text: 'ink', bold: true, italic: false },
  benchmark: { fill: 'honey', text: 'brown', bold: false, italic: true },
  // The exit tint of the performance tables as measured in the reference deck (theme accent 2, 20% tint: #FBE5D6). The
  // portfolio actions table there has a slightly different one, #FDE9D9: exitAction.
  exit: { fill: 'exitRow', text: 'ink', bold: false, italic: false },
  exitAction: { fill: 'exitAction', text: 'ink', bold: false, italic: false },
  body: { fill: 'white', text: 'ink', bold: false, italic: false },
  // CR-0052: an asset class over its categories, and the funds a plan reduces, adds to or adds
  sleeve: { fill: 'tan', text: 'ink', bold: true, italic: false },
  reduced: { fill: 'honey', text: 'ink', bold: false, italic: false },
  toppedUp: { fill: 'topup', text: 'ink', bold: false, italic: false },
  added: { fill: 'new', text: 'ink', bold: false, italic: false },
  band: { fill: 'sand', text: 'ink', bold: false, italic: false },
} as const satisfies Record<string, RowLook>;
export type TableRowKind = keyof typeof TABLE_ROW;

/** The four borders of a cell. */
export function cellBorders(variant: TableBorder = 'data'): [PptxBorder, PptxBorder, PptxBorder, PptxBorder] {
  const b: PptxBorder = { type: 'solid', pt: TABLE_BORDER[variant].pt, color: colour(TABLE_BORDER[variant].colour) };
  return [b, b, b, b];
}

export type TableCellOptions = {
  border?: TableBorder;
  /** A name: left aligned. Anything else is centred, as the header is. */
  name?: boolean;
  /** Extra left indent of a name, in points. */
  indent?: number;
  /** A negative return or difference: red, but on a black row, where its minus sign shows it. */
  negative?: boolean;
  colspan?: number;
  /** The margins a fitted table was measured with (fit.ts FitTable.margin), when they are the tighter ones (CR-0038). */
  margin?: PptxCellMargin;
};

/** One cell of a table: a row kind, its text, and whether it is a name or a negative figure. */
export function tableCell(kind: TableRowKind, text: string | PptxTextRun[], o: TableCellOptions = {}): PptxTableCell {
  const look: RowLook = TABLE_ROW[kind];
  const red = o.negative === true && look.fill !== 'ink';
  const [top, right, bottom, left] = o.margin ?? TABLE_MARGIN;
  const options: PptxCellOptions = {
    bold: look.bold, italic: look.italic, color: colour(red ? 'negative' : look.text), fill: { color: colour(look.fill) },
    align: o.name === true && kind !== 'header' ? 'left' : 'center', valign: 'middle', border: cellBorders(o.border), margin: [top, right, bottom, left + (o.indent ?? 0)],
    ...(o.colspan !== undefined ? { colspan: o.colspan } : {}),
  };
  return { text, options };
}
