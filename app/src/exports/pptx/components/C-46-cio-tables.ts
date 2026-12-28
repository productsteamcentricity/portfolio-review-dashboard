// CR-0048: the client-ready layout of the four additional tables, C-46 Fund Quality and Risk, C-47 Cost Efficiency, C-48 Debt
// Portfolio and C-49 PMS and AIF: the page's sentences in one text box; its chart as ONE native chart in a panel, its unit in the
// title; its tables sized to the page by fit.ts, one style (table-style.ts). The risk and return chart numbers its points in the
// order of the funds' values and a small table beside it says which fund each number is, so no name lies on another. The tables
// keep their order; where they go is the arrangement with the fewest slides of which none is blank in its lower part. Display only: every text
// and figure is the view-model's (C-46-cio-reading.ts), a chart value the figure its label prints.

import type { PptxPresentation, PptxSlide, PptxTextRun } from '../pptxgen-types.ts';
import { chromeSlide, colour, FONT, NO_MARGIN, typeSize, type Logo } from '../chrome.ts';
import { addFittedTable, fittedCell, pageHeights } from '../client-table.ts';
import { CONTENT_AREA, FIT, fitChart, fitTable, sizesDown, type FitTable, type FitTablePage } from '../fit.ts';
import type { Measure } from '../measure.ts';
import { addChartPanel, addHeading, addKpiStrip, addNativeChart, addNativeScatter, HEADING_H, KPI_STRIP_LAYOUT, paletteColour, PANEL_TITLE_H, type KpiStripItem } from '../native-objects.ts';
import { creditColour } from '../../../views/credit-colours.ts';
import type { PostprocessSpec } from '../postprocess.ts';
import { inchBox, type Box } from '../units.ts';
import { displayRounded } from '../../../views/format.ts';
import type { S2CellVM, S2ChartVM, S2TableVM } from '../../../views/cio-stage2-vm.ts';

const A = CONTENT_AREA;
export const TABLES_LAYOUT = {
  /** A page is held to filling this share of its area. */ full: 0.72,
  gap: 8, /** Between two paragraphs, and before a part's heading. */ paraGap: 3, partGap: 7,
  textMax: 14, /** The text takes a larger type while it stays under this height. */ textRoom: 92,
  rowMax: 34, chart: { /** The least height of a scatter: this and 4 pt a point, 190 at the most. */ scatterMin: 140, scatterMax: 330, barsMin: 13.5, barsMax: 42, bars: 40 },
  /** The most funds whose shares are drawn where the risk and return chart is absent. */ shareBars: 5,
  key: { no: 26, max: 330, /** From this many points on, the key runs in two columns. */ split: 13 },
} as const;

type Page = { title: string; sections: ReadonlyArray<{ kind: string; heading: string; items: ReadonlyArray<{ text: string; n?: number }> }>; pointer: string | null; tables: S2TableVM[]; charts: S2ChartVM[] };
export type TablesResult = { pages: number; tables: string[]; charts: Array<PostprocessSpec['charts'][number]>; drawn: string[]; footnotes: string[] };
export type TablesOptions = { logo: Logo | null; measure: Measure; previewMarker: string | null; footOf: (chart: S2ChartVM | null) => string; cellOf: (c: S2CellVM) => string };

type Para = { text: string; bold?: boolean; italic?: boolean; part?: boolean };
type Row = S2TableVM['rows'][number];
type Placed = { t: S2TableVM; fit: FitTable<Row>; page: number; note: number };
type Sheet = { lead: boolean; parts: Placed[] };

const sum = (xs: readonly number[]): number => xs.reduce((a, x) => a + x, 0);

/** The sentences, a part's heading in bold before its items, the pointer to the tracking table last. */
function parasOf(page: Page): Para[] {
  const out = page.sections.flatMap((s, si): Para[] => [
    { text: s.heading, bold: true, ...(si > 0 ? { part: true } : {}) },
    ...s.items.map((it, i) => ({ text: `${it.n !== undefined ? `${it.n}. ` : s.kind === 'attention' ? `${i + 1}. ` : ''}${it.text}` })),
  ]);
  if (page.pointer && out.length > 0) out.push({ text: page.pointer, italic: true, part: true });
  return out;
}
const spaceBefore = (p: Para, i: number): number => (i === 0 ? 0 : p.part ? TABLES_LAYOUT.partGap : TABLES_LAYOUT.paraGap);
const textHeight = (ps: readonly Para[], size: number, m: Measure): number => (ps.length === 0 ? 0 : sum(ps.map((p, i) => m.lines(p.text, size, p.bold === true, A.w - FIT.slack) * size * FIT.leading + spaceBefore(p, i))) + 2);

/** The figure a bar's label prints and the words beside it: "₹7.77 L, 7.7%" is 7.77 and "7.7%"; "8.88%" is 8.88. */
export function barFigure(text: string): { value: number; percent: boolean; beside: string } {
  const [figure, ...beside] = text.split(', ') as [string, ...string[]];
  const m = /-?[\d,]*\.?\d+/.exec(figure);
  if (!m) throw new Error(`no figure in the bar's label ${JSON.stringify(text)}`);
  const v = Number(m[0].replace(/,/g, () => ''));
  return { value: /^-\u20b9/.test(figure) ? -v : v, percent: figure.endsWith('%'), beside: beside.join(', ') };
}
const lowerFirst = (t: string): string => `${t.slice(0, 1).toLowerCase()}${t.slice(1)}`;
const chartTitle = (c: S2ChartVM): string => (c.kind === 'scatter' ? c.title : `${c.title}, ${lowerFirst(c.y)}`);

/** The funds' shares of the portfolio as bars, from the table's own cells: the chart of a book too small for the risk and return one. */
export function shareChart(t: S2TableVM | undefined): S2ChartVM | null {
  const at = t ? t.keys.indexOf('share') : -1;
  const rows = t && at >= 0 && at < t.visible ? t.rows.filter((r) => r.kind !== 'total' && /^-?[\d.,]+%$/.test(r.cells[at]!.text)) : [];
  if (rows.length < 2 || rows.length > TABLES_LAYOUT.shareBars) return null;
  return {
    id: 'quality.share', title: 'Equity funds', kind: 'bars', x: 'Fund', y: t!.head[at]!, points: [], source: '', leftOut: null,
    bars: rows.map((r) => ({ label: r.cells[0]!.text, text: r.cells[at]!.text, value: Number(r.cells[at]!.text.replace(/[%,]/g, () => '')), named: false })),
  };
}
/** The strip of that small book: the total row's value and share, as the table prints them. */
function totalStrip(t: S2TableVM): KpiStripItem[] {
  const row = t.rows.find((r) => r.kind === 'total');
  return !row ? [] : ['value', 'share'].map((k) => t.keys.indexOf(k)).filter((i) => i > 0 && i < t.visible && row.cells[i]!.text !== '').map((i) => {
    const unit = /\(\u20b9 (Crore|Lakh)\)/.exec(t.head[i]!)?.[1];
    return { value: unit ? `\u20b9${row.cells[i]!.text} ${unit === 'Crore' ? 'Cr' : 'L'}` : row.cells[i]!.text, label: `${row.cells[0]!.text}, ${lowerFirst(t.head[i]!.replace(/ \([^)]*\)$/, () => ''))}` };
  });
}

export function renderTables(pptx: PptxPresentation, id: string, page: Page, opts: TablesOptions): TablesResult {
  const { measure, cellOf } = opts;
  const L = TABLES_LAYOUT;
  const headOf = (t: S2TableVM): string[] => t.head.slice(0, t.visible).map((h) => h.replace(/\u20b9 /g, () => '\u20b9\u00a0'));
  const textsOf = (t: S2TableVM, r: Row): string[] => r.cells.slice(0, t.visible).map(cellOf);
  const noteOf = (t: S2TableVM): string => (t.notes.length > 0 ? `Not read: ${t.notes.map((x) => `[${x.code}] ${x.text}`).join('; ')}.` : '');
  const noteH = (t: S2TableVM): number => (t.notes.length > 0 ? measure.lines(noteOf(t), typeSize('footnote'), false, A.w) * typeSize('footnote') * FIT.leading + 6 : 0);

  /** The reasons stand under every page that prints one of their marks, and under the table's last page in any case. */
  const hasNote = (t: S2TableVM, rows: readonly Row[]): boolean => t.notes.length > 0 && (rows.includes(t.rows[t.rows.length - 1]!) || rows.some((r) => r.cells.slice(0, t.visible).some((c) => c.code !== undefined)));

  /** A table sized to `h` points, its heading and its note included; `keep`: the room its first and its last page leave free. */
  const fitted = (t: S2TableVM, h: number, keep = { first: 0, last: 0 }): FitTable<Row> => {
    const note = noteH(t);
    const words = Array.from({ length: t.visible }, (_x, i) => i).filter((i) => t.rows.every((r) => !r.cells[i]!.num));
    const longest = (i: number): number => Math.max(...t.rows.map((r) => measure.width(cellOf(r.cells[i]!), 10, false)));
    return fitTable<Row>({
      joined: true, dense: true, ownLevel: true, box: { ...A, h: h - HEADING_H }, header: headOf(t), rows: t.rows, measure, rowMax: L.rowMax,
      wrap: words.sort((a, b) => longest(b) - longest(a)), shares: headOf(t).map((_h, i) => (i === 0 ? (t.visible <= 4 ? 0.34 : 0.26) : (1 - (t.visible <= 4 ? 0.34 : 0.26)) / (t.visible - 1))),
      cells: (r) => ({ texts: textsOf(t, r), bold: r.kind === 'total' }),
      // the total stands once, under the last row, not on every page
      kinds: { isTotal: () => false, isGroupHeader: () => false, groupDepth: () => 0 },
      reserve: (rows) => (hasNote(t, rows) ? note : 0) + (rows.includes(t.rows[0]!) ? keep.first : 0) + (rows.includes(t.rows[t.rows.length - 1]!) ? keep.last : 0),
    });
  };
  const heightOf = (t: S2TableVM, p: FitTablePage<Row>): number => HEADING_H + sum(pageHeights(p)) + (hasNote(t, p.rows) ? noteH(t) : 0);
  const onOne = (f: FitTable<Row>): boolean => f.pages.length === 1 && f.fits;
  /** The least and the greatest height of a table on one page; null when it needs more than one. */
  const spans = new Map<S2TableVM, { least: number; most: number } | null>();
  const spanOf = (t: S2TableVM): { least: number; most: number } | null => {
    if (spans.has(t)) return spans.get(t)!;
    const whole = fitted(t, A.h);
    let out: { least: number; most: number } | null = null;
    if (onOne(whole)) {
      let lo = HEADING_H; let hi = A.h;
      for (let i = 0; i < 9; i++) { const mid = (lo + hi) / 2; if (onOne(fitted(t, mid))) hi = mid; else lo = mid; }
      out = { least: hi, most: Math.max(hi, heightOf(t, whole.pages[0]!)) };
    }
    spans.set(t, out);
    return out;
  };

  // The sentences: 14 pt down to 12 while they leave the page to the chart and the tables; more than a page of them runs on.
  let paras = parasOf(page);
  const before: Para[][] = [];
  let size = sizesDown(L.textMax, FIT.text.min).find((z) => textHeight(paras, z, measure) <= L.textRoom) ?? FIT.text.min;
  if (textHeight(paras, size, measure) > A.h) {
    const pages: Para[][] = [[]];
    for (const p of paras) {
      const cur = pages[pages.length - 1]!;
      if (cur.length > 0 && textHeight([...cur, p], FIT.text.min, measure) > A.h) pages.push([p]); else cur.push(p);
    }
    paras = pages.pop()!;
    before.push(...pages);
    size = FIT.text.min;
  }
  const textH = textHeight(paras, size, measure);

  const funds = page.tables.find((t) => t.id === 'quality.funds');
  const given = page.charts[0] ?? null;
  const chart = given ?? shareChart(funds);
  const strip = !given && funds ? totalStrip(funds) : [];
  const n = chart ? (chart.kind === 'bars' ? chart.bars.length : chart.points.length) : 0;
  const chartLeast = !chart ? 0 : chart.kind === 'bars' ? Math.max(90, L.chart.bars + n * L.chart.barsMin) : Math.min(190, L.chart.scatterMin + 4 * n);
  const chartMost = !chart ? 0 : chart.kind === 'bars' ? L.chart.bars + n * L.chart.barsMax : L.chart.scatterMax;
  const above = (textH > 0 ? textH + L.gap : 0) + (strip.length > 0 ? KPI_STRIP_LAYOUT.h + L.gap : 0);

  // Where the tables go: every way to cut their row of them into slides is tried, the first slide with the sentences and the chart.
  type Way = { sheets: Sheet[]; short: number };
  const hasLead = above > 0 || chart !== null;
  const least = (ts: readonly S2TableVM[]): number | null => { const s = ts.map(spanOf); return s.some((x) => x === null) ? null : sum(s.map((x) => x!.least)) + L.gap * Math.max(0, ts.length - 1); };
  const share = (ts: readonly S2TableVM[], room: number): Placed[] => {
    const s = ts.map((t) => spanOf(t)!);
    const free = room - least(ts)!;
    const grow = sum(s.map((x) => x.most - x.least));
    return ts.map((t, i) => { const x = s[i]!; const fit = fitted(t, x.least + (grow > 0 ? Math.min(1, free / grow) * (x.most - x.least) : 0)); return { t, fit, page: 0, note: noteH(t) }; });
  };
  const FULL = A.h * L.full;
  const leadRoom = above + (chart ? chartLeast + L.gap : 0);
  const groupsOf = (ts: readonly S2TableVM[]): S2TableVM[][][] => (ts.length === 0 ? [[]] : Array.from({ length: ts.length }, (_x, i) => i + 1).flatMap((k) => groupsOf(ts.slice(k)).map((rest) => [ts.slice(0, k), ...rest])));
  const place = (group: S2TableVM[], first: number): { sheets: Placed[][]; used: number } | null => {
    const l = least(group);
    if (l !== null && l + first <= A.h) { const parts = share(group, A.h - first); return { sheets: [parts], used: first + sum(parts.map((p) => heightOf(p.t, p.fit.pages[0]!))) + L.gap * (parts.length - 1) }; }
    // The first table over several slides, the small ones after it under its last rows.
    const [t, ...rest] = group as [S2TableVM, ...S2TableVM[]];
    const tail = least(rest);
    if (tail === null || tail > A.h * 0.6) return null;
    const keep = rest.length > 0 ? tail + L.gap : 0;
    const fit = fitted(t, A.h, { first, last: keep });
    if (!fit.fits) return null;
    const last = heightOf(t, fit.pages[fit.pages.length - 1]!);
    const parts = rest.length > 0 ? share(rest, A.h - last - L.gap) : [];
    const sheets = fit.pages.map((_p, i): Placed[] => [{ t, fit, page: i, note: noteH(t) }, ...(i === fit.pages.length - 1 ? parts : [])]);
    return { sheets, used: last + sum(parts.map((p) => heightOf(p.t, p.fit.pages[0]!) + L.gap)) };
  };
  const ways: Way[] = [];
  const cuts = groupsOf(page.tables);
  for (const own of hasLead ? [true, false] : [false]) for (const cut of cuts) {
    // `own`: the first group stands on the slide of the sentences and the chart; else that slide has no table.
    if (own && (cut.length === 0 || (chart !== null && (least(cut[0]!) ?? A.h) + leadRoom > A.h))) continue;
    const sheets: Sheet[] = hasLead && !own ? [{ lead: true, parts: [] }] : [];
    let short = hasLead && !own && above + chartMost < FULL ? 1 : 0;
    let good = true;
    for (const [i, g] of cut.entries()) {
      const lead = own && i === 0;
      const got = place(g, lead ? leadRoom : 0);
      if (!got) { good = false; break; }
      if (got.used + (lead ? chartMost - chartLeast : 0) < FULL) short++;
      sheets.push(...got.sheets.map((parts, k) => ({ lead: lead && k === 0, parts })));
    }
    if (good) ways.push({ sheets, short });
  }
  if (ways.length === 0) throw new Error(`${id}: the tables do not fit a slide`);
  const best = ways.reduce((a, w) => (w.short < a.short || (w.short === a.short && w.sheets.length < a.sheets.length) ? w : a));

  const total = before.length + best.sheets.length;
  const out: TablesResult = { pages: total, tables: [], charts: [], drawn: [], footnotes: [] };
  const slideOf = (p: number, drawn: S2ChartVM | null): PptxSlide => {
    const footnote = opts.footOf(drawn);
    out.footnotes.push(footnote);
    return chromeSlide(pptx, { title: page.title, page: p + 1, pages: total, logo: opts.logo, previewMarker: opts.previewMarker, footnote });
  };
  const write = (slide: PptxSlide, ps: readonly Para[], h: number): void => {
    const runs: PptxTextRun[] = ps.map((p, i) => ({ text: p.text, options: { bold: p.bold === true, italic: p.italic === true, breakLine: i < ps.length - 1, ...(i > 0 ? { paraSpaceBefore: spaceBefore(p, i) } : {}) } }));
    slide.addText(runs, { ...inchBox({ ...A, h }), fontFace: FONT, fontSize: size, color: colour('textBody'), align: 'left', valign: 'top', margin: NO_MARGIN, objectName: `${id} text` });
  };
  before.forEach((ps, p) => write(slideOf(p, null), ps, A.h));

  best.sheets.forEach((sheet, k) => {
    const slide = slideOf(before.length + k, sheet.lead ? given : null);
    let y = A.y;
    if (sheet.lead) {
      if (textH > 0) { write(slide, paras, textH); y += textH + L.gap; }
      if (strip.length > 0) { addKpiStrip(slide, { ...A, y, h: KPI_STRIP_LAYOUT.h }, strip, id, true); y += KPI_STRIP_LAYOUT.h + L.gap; }
      if (chart) {
        const below = sum(sheet.parts.map((p) => heightOf(p.t, p.fit.pages[p.page]!) + L.gap));
        const h = Math.max(chartLeast, Math.min(chartMost, A.y + A.h - y - below));
        out.charts.push(...drawChart(slide, id, chart, { ...A, y, h }, measure));
        out.drawn.push(chart.id);
        y += h + L.gap;
      }
    }
    for (const { t, fit, page: at, note } of sheet.parts) {
      const p = fit.pages[at]!;
      addHeading(slide, { ...A, y, h: HEADING_H }, at > 0 ? `${t.title} (continued)` : t.title, `${id} ${t.id} label`);
      addFittedTable(slide, fit, { x: A.x, y: y + HEADING_H, name: `${id} ${t.id} table` }, [
        headOf(t).map((h) => fittedCell(fit, 'header', h)),
        ...p.rows.map((r) => textsOf(t, r).map((text, c) => fittedCell(fit, r.kind === 'total' ? 'grandTotal' : 'body', text, { name: c === 0, negative: r.cells[c]!.num && /^-/.test(text) }))),
      ], pageHeights(p));
      out.tables.push(t.id);
      const end = y + HEADING_H + sum(pageHeights(p));
      if (hasNote(t, p.rows)) {
        slide.addText(noteOf(t), { ...inchBox({ ...A, y: end + 2, h: note - 2 }), fontFace: FONT, fontSize: typeSize('footnote'), italic: true, color: colour('textFootnote'), align: 'left', valign: 'top', margin: NO_MARGIN, objectName: `${id} ${t.id} reasons` });
      }
      y += heightOf(t, p) + L.gap;
    }
  });
  return out;
}

/** The chart in its panel, the panel's title naming it and its unit; for a scatter the numbered funds beside it. */
function drawChart(slide: PptxSlide, id: string, c: S2ChartVM, box: Box, measure: Measure): TablesResult['charts'] {
  const L = TABLES_LAYOUT;
  const names = { panel: `${id} panel`, chart: `${id} chart`, key: `${id} key` };
  const scatter = c.kind === 'scatter';
  const two = c.points.length >= L.key.split;
  const longest = Math.max(0, ...c.points.map((p) => measure.width(p.label, FIT.table.denseMin + 1, false)));
  const pair = L.key.no + Math.min(L.key.max, longest + 18);
  const keyW = scatter ? (two ? 2 : 1) * pair : 0;
  const panel: Box = { ...box, w: box.w - (scatter ? keyW + L.gap : 0) };
  addChartPanel(slide, panel, 'outlined', names.panel, chartTitle(c));
  const inner: Box = { x: panel.x + 6, y: panel.y + PANEL_TITLE_H, w: panel.w - 12, h: panel.h - PANEL_TITLE_H - 5 };
  if (!scatter) {
    const figures = c.bars.map((b) => barFigure(b.text));
    const categories = c.bars.map((b, i) => (figures[i]!.beside ? `${b.label}, ${figures[i]!.beside}` : b.label));
    const percent = figures.every((f) => f.percent);
    const { labelSize } = fitChart({ direction: 'bar', categories, dataLabels: c.bars.map((b) => b.text) }, inner, measure);
    // CR-0054: a rating in its category's own colour, as on C-16 and on the screen
    const partColours = c.id === 'debt.ratings' ? c.bars.map((b) => creditColour(b.label) ?? paletteColour(0)) : undefined;
    const drawn = addNativeChart(slide, {
      kind: 'bar', objectName: names.chart, altText: `${chartTitle(c)}, ${c.bars.length} bars`, box: inner, categories, series: [{ name: c.y, values: figures.map((f) => f.value) }],
      alerts: figures.flatMap((f, i) => (f.value < 0 ? [i] : [])), labelSize, headRoom: true, ...(partColours ? { partColours } : {}), ...(percent ? {} : { labelFormat: '#,##0.00' }),
    });
    return ['kind' in drawn && drawn.kind === 'repair' ? { ...drawn, oneLine: true } : drawn];
  }
  const rows = Math.ceil(c.points.length / (two ? 2 : 1));
  const entry = (i: number): string[] => (c.points[i] ? [String(i + 1), c.points[i]!.label] : ['', '']);
  const lines = Array.from({ length: rows }, (_x, i) => [...entry(i), ...(two ? entry(i + rows) : [])]);
  const head = two ? ['No.', 'Fund', 'No.', 'Fund'] : ['No.', 'Fund'];
  const kinds = { isTotal: () => false, isGroupHeader: () => false, groupDepth: () => 0 };
  const key = fitTable<string[]>({ dense: true, onePage: true, box: { ...box, w: keyW }, header: head, rows: lines, cells: (r) => ({ texts: r }), wrap: two ? [1, 3] : [1], shares: two ? [1, 6, 1, 6] : [1, 6], kinds, rowMax: 26, measure });
  const page = key.pages[0]!;
  addFittedTable(slide, key, { x: box.x + box.w - keyW, y: box.y, name: names.key }, [head.map((h) => fittedCell(key, 'header', h)), ...page.rows.map((r) => r.map((t, i) => fittedCell(key, 'body', t, { name: i % 2 === 1 })))], pageHeights(page));
  return [addNativeScatter(slide, { objectName: names.chart, altText: `${c.title}, ${c.points.length} funds, numbered as in the table beside it`, box: inner, x: c.x, y: c.y, points: c.points.map((p) => ({ name: p.label, x: displayRounded(p.x), y: displayRounded(p.y) })) })];
}
