// The part of PptxGenJS 3.12.0 and JSZip 3 that the deck exporter uses (architecture §15). Types only, apart from
// the two name tables below. The libraries reach the exporter as arguments (deck.ts PptxLib), never as globals and
// never as a vendored import inside app/src/exports: the UI wiring passes them in, and the tests load the same
// bytes in a Node vm (tests/helpers/pptxgenjs.ts).
//
// Units: PptxGenJS takes positions and sizes in inches (units.ts converts from points); font sizes, line widths and
// table cell margins in points; colours as 'RRGGBB' without '#'.

/** Preset shape names (PptxGenJS ShapeType values). */
export const SHAPE = { rect: 'rect', roundRect: 'roundRect', ellipse: 'ellipse' } as const;
export type ShapeName = (typeof SHAPE)[keyof typeof SHAPE];

/** Chart type names (PptxGenJS ChartType values). */
export const CHART = { pie: 'pie', bar: 'bar', line: 'line', doughnut: 'doughnut', scatter: 'scatter' } as const;
export type ChartName = (typeof CHART)[keyof typeof CHART];

export type PptxFill = { color: string; transparency?: number };
export type PptxLine = { color?: string; width?: number; type?: 'none' | 'solid' };

/** Text box margins in points: [left, right, bottom, top] (PptxGenJS text order). */
export type PptxTextMargin = [number, number, number, number];
/** Table cell margins in points: [top, right, bottom, left]. Values from 1 up are read as points. */
export type PptxCellMargin = [number, number, number, number];

export type PptxRunOptions = {
  fontFace?: string;
  fontSize?: number;
  bold?: boolean;
  italic?: boolean;
  color?: string;
  superscript?: boolean;
  breakLine?: boolean;
  /** Space before the paragraph the run opens, in points. */
  paraSpaceBefore?: number;
  align?: 'left' | 'center' | 'right';
  /** A bulleted paragraph (C-04): the bullet's Unicode code point in hex and its hanging indent in points. */
  bullet?: { code: string; indent?: number };
  /** CR-0051: of one paragraph: the heading of a part. */
  underline?: { style: 'sng' };
  paraSpaceAfter?: number;
};

export type PptxTextRun = { text: string; options?: PptxRunOptions };

export type PptxTextOptions = PptxRunOptions & {
  x: number;
  y: number;
  w: number;
  h: number;
  align?: 'left' | 'center' | 'right';
  valign?: 'top' | 'middle' | 'bottom';
  margin?: PptxTextMargin;
  fill?: PptxFill;
  line?: PptxLine;
  /** Space after each paragraph, in points. */
  paraSpaceAfter?: number;
  /** Extra space between letters, in points. */
  charSpacing?: number;
  fit?: 'none' | 'shrink' | 'resize';
  wrap?: boolean;
  /** The outline of the text box itself (CR-0035: the insight line is one rounded text box). */
  shape?: ShapeName;
  /** Corner radius of a roundRect text box, in inches. */
  rectRadius?: number;
  objectName?: string;
};

export type PptxShapeOptions = {
  x: number;
  y: number;
  w: number;
  h: number;
  fill?: PptxFill;
  line?: PptxLine;
  /** Corner radius of a roundRect, in inches. */
  rectRadius?: number;
  objectName?: string;
};

export type PptxBorder = { type: 'solid' | 'none'; pt: number; color: string };

export type PptxCellOptions = PptxRunOptions & {
  fill?: PptxFill;
  align?: 'left' | 'center' | 'right';
  valign?: 'top' | 'middle' | 'bottom';
  /** Top, right, bottom, left. */
  border?: [PptxBorder, PptxBorder, PptxBorder, PptxBorder];
  margin?: PptxCellMargin;
  /** Columns the cell spans (W-196: the "Country" heading over the two label columns). */
  colspan?: number;
};

export type PptxTableCell = { text: string | PptxTextRun[]; options?: PptxCellOptions };

export type PptxTableOptions = {
  x: number;
  y: number;
  w: number;
  colW: number[];
  rowH: number[];
  fontFace?: string;
  fontSize?: number;
  margin?: PptxCellMargin;
  autoPage?: boolean;
  objectName?: string;
};

/** `labels`: the categories; a scatter's series has none (its first series holds the x values). */
export type PptxChartSeries = { name: string; labels?: string[]; values: number[] };

export type PptxChartOptions = {
  x: number;
  y: number;
  w: number;
  h: number;
  chartColors: string[];
  dataBorder?: { pt: number; color: string };
  showLabel?: boolean;
  showValue?: boolean;
  showPercent?: boolean;
  showLegend?: boolean;
  showTitle?: boolean;
  legendPos?: 'b' | 't' | 'l' | 'r' | 'tr';
  legendFontFace?: string;
  legendFontSize?: number;
  legendColor?: string;
  dataLabelFormatCode?: string;
  dataLabelColor?: string;
  dataLabelFontFace?: string;
  dataLabelFontSize?: number;
  dataLabelFontBold?: boolean;
  dataLabelPosition?: 'bestFit' | 'outEnd' | 'inEnd' | 'ctr' | 't';
  // Chart and axis titles, hidden axes, label positions and line charts (C-04, PptxGenJS 3.12 option names).
  title?: string;
  titleFontFace?: string;
  titleFontSize?: number;
  titleColor?: string;
  valAxisHidden?: boolean;
  catAxisLabelPos?: 'low' | 'high' | 'nextTo';
  showCatAxisTitle?: boolean;
  catAxisTitle?: string;
  catAxisTitleFontFace?: string;
  catAxisTitleFontSize?: number;
  showValAxisTitle?: boolean;
  valAxisTitle?: string;
  valAxisTitleFontFace?: string;
  valAxisTitleColor?: string;
  lineSize?: number;
  lineDataSymbol?: 'none' | 'circle';
  lineDataSymbolSize?: number;
  // Bar charts (stacked-bar.ts; PptxGenJS 3.12 option names). A percentStacked chart's value axis runs from 0 to 1
  // (1 is 100%), and PptxGenJS writes c:overlap 100 for any stacked grouping.
  barDir?: 'col' | 'bar';
  /** The gap between two slots, in percent of a bar's width. */
  barGapWidthPct?: number;
  /** Where a pie's or a doughnut's first slice starts, in degrees clockwise from 12 o'clock. */
  firstSliceAng?: number;
  /** The hole of a doughnut, in percent of its diameter. */
  holeSize?: number;
  barGrouping?: 'clustered' | 'stacked' | 'percentStacked';
  valAxisMinVal?: number;
  valAxisMaxVal?: number;
  valAxisLabelFormatCode?: string;
  valAxisLabelFontFace?: string;
  valAxisLabelFontSize?: number;
  valAxisLabelColor?: string;
  valAxisLineShow?: boolean;
  valAxisLineColor?: string;
  valGridLine?: { style: 'none' };
  catGridLine?: { style: 'none' };
  /** Degrees; PptxGenJS writes it as the category axis text body's rotation. */
  catAxisLabelRotate?: number;
  catAxisLabelFontFace?: string;
  catAxisLabelFontSize?: number;
  catAxisLabelColor?: string;
  /** 'maxMin' puts a bar chart's first category at the top. */
  catAxisOrientation?: 'minMax' | 'maxMin';
  catAxisLineShow?: boolean;
  catAxisLineColor?: string;
  /**
   * A manual layout of the plot area's inner box, as fractions of the chart (0 to 1): PptxGenJS writes it as
   * c:plotArea/c:layout/c:manualLayout with layoutTarget inner and edge modes.
   */
  layout?: { x: number; y: number; w: number; h: number };
  altText?: string;
  objectName?: string;
};

export type PptxImageOptions = {
  data: string;
  /** A crop, in inches: the picture is w x h, and the part of the given size from x, y is shown at the slide's x, y. */
  sizing?: { type: 'crop'; x: number; y: number; w: number; h: number };
  x: number;
  y: number;
  w: number;
  h: number;
  altText?: string;
  objectName?: string;
};

export interface PptxSlide {
  /** The slide's ground (C-04's dark slides). */
  background?: { color: string };
  addText(text: string | PptxTextRun[], options: PptxTextOptions): PptxSlide;
  addShape(shape: ShapeName, options: PptxShapeOptions): PptxSlide;
  addTable(rows: PptxTableCell[][], options: PptxTableOptions): PptxSlide;
  addChart(type: ChartName, data: PptxChartSeries[], options: PptxChartOptions): PptxSlide;
  addImage(options: PptxImageOptions): PptxSlide;
  addNotes(notes: string): PptxSlide;
}

/** CR-0022: a slide layout's ground and objects (shapes, pictures and text boxes only here). */
export type PptxMasterProps = {
  title: string;
  background?: { color: string };
  objects: Array<{ rect: PptxShapeOptions } | { image: PptxImageOptions } | { text: { text: string; options: PptxTextOptions } }>;
};

export interface PptxPresentation {
  layout: string;
  title: string;
  author: string;
  company: string;
  subject: string;
  theme: { headFontFace?: string; bodyFontFace?: string };
  /** A slide; with masterName, on that slide layout (defineSlideMaster), else on the library's default layout. */
  addSlide(options?: { masterName: string }): PptxSlide;
  /** A slide layout (PptxGenJS writes it as ppt/slideLayouts/slideLayoutN.xml): its objects lie under every slide's own. */
  defineSlideMaster(props: PptxMasterProps): void;
  write(props: { outputType: 'uint8array'; compression?: boolean }): Promise<unknown>;
}

export interface JSZipObject {
  name: string;
  dir: boolean;
  async(type: 'uint8array'): Promise<Uint8Array>;
  async(type: 'string'): Promise<string>;
}

export interface JSZipInstance {
  files: Record<string, JSZipObject>;
  file(name: string): JSZipObject | null;
  file(name: string, data: Uint8Array | string, options?: { date?: Date; binary?: boolean; createFolders?: boolean }): JSZipInstance;
  generateAsync(options: {
    type: 'uint8array';
    compression?: 'STORE' | 'DEFLATE';
    compressionOptions?: { level: number };
  }): Promise<Uint8Array>;
}

export interface JSZipStatic {
  new (): JSZipInstance;
  loadAsync(data: Uint8Array): Promise<JSZipInstance>;
}
