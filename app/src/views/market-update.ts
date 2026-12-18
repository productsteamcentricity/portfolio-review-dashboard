// The month's Market Update slides (section 8 and the deck's C-04; W-171, the live page's CR-0017 / W-169 in the new app):
// the built-in slides as data (data/refdata/MARKET_UPDATE.json, the live page's MARKET_UPDATE_DATA, read from the owner's
// pagers deck by buildtools/build_market.js), the analyst's edits and exclusions over them, the number rule of a chart cell,
// the label format of a chart value and the drawing of a chart on screen. Pure: no page, no store, no library.
//
// Edits are kept per slide (a whole edited copy of the slide) beside the built-in data, so "Reset this slide" is dropping
// the copy. Everything typed is text: the screen and the deck place it as text, never as markup.

export type MarketFmt = { suffix: string; dp: number; thou: boolean; paren: boolean };
export type MarketSeries = { name: string; values: number[] };
export type MarketChart = {
  type: 'bar' | 'line';
  /** Bars: 'col' (upright) or 'bar' (lying); null for a line chart. */
  dir: 'col' | 'bar' | null;
  grouping: 'clustered' | 'stacked' | 'standard';
  title: string;
  cats: string[];
  series: MarketSeries[];
  fmt: MarketFmt;
  /** The line printed beside the chart (equity slide only). */
  note?: string;
};
export type MarketBox = { head: string; items: string[] };
export type EquitySlide = { layout: 'equity'; title: string; sector: string; top: MarketBox; bottom: MarketBox; global: MarketChart; nifty: MarketChart; sip: MarketChart };
export type FlowsSlide = { layout: 'flows'; title: string; subtitle: string; up: string; down: string; note: string; chart: MarketChart };
export type DebtSlide = { layout: 'debt'; title: string; boxes: string[][]; heading: string; xTitle: string; chart: MarketChart; notes: string[] };
export type LineSlide = { layout: 'line'; title: string; name: string; yTitle: string; chart: MarketChart };
export type OutlookSlide = { layout: 'outlook'; title: string; sections: MarketBox[] };
/** W-196 (the live page's CR-0019): a run of a rich text; a rich text is its runs, or a plain string (a bullet added on screen). */
export type MarketRun = { text: string; bold?: boolean; sup?: boolean };
export type MarketRich = MarketRun[] | string;
/** A value cell of the Recent Market Updates table: its text as typed ("7.90%", "(0.10%)") and its arrow, kept apart. */
export type MarketArrowDir = 'up' | 'down' | 'none';
export type MarketArrowColour = 'green' | 'red' | '';
export type MarketValue = { text: string; dir: MarketArrowDir; color: MarketArrowColour };
export type RecentRow = { labels: string[]; values: MarketValue[] };
export type RecentTableSlide = { layout: 'recentTable'; title: string; head: string[]; rows: RecentRow[]; bullets: MarketRich[]; sources: string[]; note: MarketRich };
export type RecentBulletsSlide = { layout: 'recentBullets'; title: string; bullets: MarketRich[] };
export type MarketSlide = EquitySlide | FlowsSlide | DebtSlide | LineSlide | OutlookSlide | RecentTableSlide | RecentBulletsSlide;
export type MarketData = { label: string | null; slides: MarketSlide[] };

/** A place in a slide: keys and list positions, for example ['boxes', 1, 0] or ['nifty', 'series', 0, 'values', 12]. */
export type MarketPath = ReadonlyArray<string | number>;

/** A picture read from a file: a PNG or JPEG data URI, its size in pixels, and the file's name (for this screen only). */
export type MarketPictureFile = { dataUri: string; widthPx: number; heightPx: number; fileName: string };
/** W-183: a picture in use: `id` is the store's serial (never used again), `excluded` left out of the deck. */
export type MarketPicture = MarketPictureFile & { id: number; excluded: boolean };

/** The analyst's changes, kept by the store: an edited copy per slide (by position) and the slides left out of the deck.
 * W-183: `pictures`, the analyst's own pictures in place of the month's slides, in deck order; absent: the month's slides are in
 * use. The edits and exclusions stay beside them, so the month's slides come back as the analyst left them. */
export type MarketState = { edited: Readonly<Record<number, MarketSlide>>; excluded: readonly number[]; pictures?: readonly MarketPicture[] };
export const NO_MARKET: MarketState = Object.freeze({ edited: Object.freeze({}), excluded: Object.freeze([]) as readonly number[] });

/** What the deck draws: the slides kept in, with their edits, in the built-in order; `numbers`, their 1-based places among the
 * built-in slides (the numbers section 8 shows, which a refusal names). W-183: with `pictures` the deck draws these pictures, one
 * slide each, and no built-in slide (`slides` is then empty). */
export type MarketDeck = { label: string | null; slides: MarketSlide[]; numbers: number[]; pictures?: readonly MarketPicture[] };

export const MARKET_NONE = 'This page carries no Market Update slides for the month';
export const MARKET_ALL_EXCLUDED = 'Every Market Update slide is left out of the deck in section 8';
export const MARKET_PICTURES_EXCLUDED = 'Every picture that replaces the Market Update slides is left out of the deck in section 8';

// ---------------------------------------------------------------------------------------------------------------
// Reading the embedded block

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string';
const strs = (v: unknown): v is string[] => Array.isArray(v) && v.every(isStr);

function chartOk(c: unknown): c is MarketChart {
  if (!isObj(c) || (c.type !== 'bar' && c.type !== 'line') || !strs(c.cats) || !Array.isArray(c.series) || c.series.length === 0 || !isStr(c.title)) return false;
  if (!isObj(c.fmt) || !isStr(c.fmt.suffix) || typeof c.fmt.dp !== 'number' || !Number.isInteger(c.fmt.dp) || c.fmt.dp < 0 || c.fmt.dp > 6) return false;
  if (typeof c.fmt.thou !== 'boolean' || typeof c.fmt.paren !== 'boolean') return false;
  const cats = c.cats as string[];
  return (c.series as unknown[]).every((s) => isObj(s) && isStr(s.name) && Array.isArray(s.values) && s.values.length === cats.length
    && s.values.every((v) => typeof v === 'number' && Number.isFinite(v)));
}
const boxOk = (b: unknown): b is MarketBox => isObj(b) && isStr(b.head) && strs(b.items);
const runOk = (r: unknown): boolean => isObj(r) && isStr(r.text) && (r.bold === undefined || typeof r.bold === 'boolean') && (r.sup === undefined || typeof r.sup === 'boolean');
const richOk = (x: unknown): x is MarketRich => isStr(x) || (Array.isArray(x) && x.every(runOk));
/** An arrow is a direction and a colour together: none has no colour, up and down have green or red (build_market.js checkRecent). */
const valueOk = (v: unknown): v is MarketValue => isObj(v) && isStr(v.text)
  && (v.dir === 'none' ? v.color === '' : (v.dir === 'up' || v.dir === 'down') && (v.color === 'green' || v.color === 'red'));
const rowOk = (r: unknown): boolean => isObj(r) && strs(r.labels) && r.labels.length === 2 && Array.isArray(r.values) && r.values.length === 4 && r.values.every(valueOk);

function slideOk(s: unknown): string | null {
  if (!isObj(s) || !isStr(s.title)) return 'a slide without a title';
  switch (s.layout) {
    case 'equity':
      return isStr(s.sector) && boxOk(s.top) && boxOk(s.bottom) && chartOk(s.global) && chartOk(s.nifty) && chartOk(s.sip) && isStr(s.nifty.note ?? '') && isStr(s.sip.note ?? '') ? null : 'an equity slide of another shape';
    case 'flows':
      return isStr(s.subtitle) && isStr(s.up) && isStr(s.down) && isStr(s.note) && chartOk(s.chart) ? null : 'an institutional-activity slide of another shape';
    case 'debt':
      return Array.isArray(s.boxes) && s.boxes.length === 3 && s.boxes.every(strs) && isStr(s.heading) && isStr(s.xTitle) && chartOk(s.chart) && strs(s.notes) ? null : 'a debt slide of another shape';
    case 'line':
      return isStr(s.name) && isStr(s.yTitle) && chartOk(s.chart) ? null : 'a commodity slide of another shape';
    case 'outlook':
      return Array.isArray(s.sections) && s.sections.length === 3 && s.sections.every(boxOk) ? null : 'an outlook slide of another shape';
    case 'recentTable':
      return strs(s.head) && s.head.length === 5 && Array.isArray(s.rows) && s.rows.every(rowOk) && Array.isArray(s.bullets) && s.bullets.every(richOk)
        && strs(s.sources) && richOk(s.note) ? null : 'a Recent Market Updates table slide of another shape';
    case 'recentBullets':
      return Array.isArray(s.bullets) && s.bullets.every(richOk) ? null : 'a Recent Market Updates bullet slide of another shape';
    default:
      return `a slide of an unknown layout (${String(s.layout)})`;
  }
}

/** The embedded block checked, or why it cannot be used (null: the page carries none). */
export function readMarketData(raw: unknown): { data: MarketData } | { why: string } | null {
  if (raw === null || raw === undefined) return null;
  if (!isObj(raw) || !Array.isArray(raw.slides)) return { why: 'the Market Update block of this page holds no slides' };
  for (const [i, s] of raw.slides.entries()) {
    const why = slideOk(s);
    if (why !== null) return { why: `the Market Update block of this page has ${why} at slide ${i + 1}` };
  }
  return { data: { label: isStr(raw.label) ? raw.label : null, slides: raw.slides as MarketSlide[] } };
}

// ---------------------------------------------------------------------------------------------------------------
// Edits

const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

/** The value at a path of a slide (undefined when the path names nothing). */
export function valueAt(slide: MarketSlide, path: MarketPath): unknown {
  let at: unknown = slide;
  for (const k of path) at = isObj(at) || Array.isArray(at) ? (at as Record<string | number, unknown>)[k] : undefined;
  return at;
}

/** A text as it is stored: a line break (a pasted one; Enter ends the edit) becomes one space, so a bullet stays one bullet and
 * the screen and the deck show the same text (V-176 F1). */
export function oneLine(text: string): string {
  return text.replace(/\r\n|\r|\n|\u2028|\u2029/g, () => ' ');
}

/** A copy of the slide with `value` at `path` (a text on one line); the slide itself unchanged. A path that names nothing changes nothing. */
export function withValue(slide: MarketSlide, path: MarketPath, value: string | number): MarketSlide {
  if (path.length === 0 || valueAt(slide, path) === undefined) return slide;
  const out = copy(slide);
  const parent = valueAt(out, path.slice(0, -1)) as Record<string | number, unknown>;
  parent[path[path.length - 1] as string | number] = typeof value === 'string' ? oneLine(value) : value;
  return out;
}

/** A copy of the slide with an empty bullet added at the end of the list at `path`. */
export function withBulletAdded(slide: MarketSlide, path: MarketPath): MarketSlide {
  if (!Array.isArray(valueAt(slide, path))) return slide;
  const out = copy(slide);
  (valueAt(out, path) as string[]).push('');
  return out;
}

/** A copy of the slide without bullet `j` of the list at `path`. */
export function withBulletRemoved(slide: MarketSlide, path: MarketPath, j: number): MarketSlide {
  const list = valueAt(slide, path);
  if (!Array.isArray(list) || !(j >= 0 && j < list.length)) return slide;
  const out = copy(slide);
  (valueAt(out, path) as string[]).splice(j, 1);
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// W-196: rich text (bold and raised runs) and the arrows of the Recent Market Updates slides, as the live page edits them

/** The runs of a rich text, without empty runs; a plain string is one run. */
export function runsOf(x: MarketRich): MarketRun[] {
  return (typeof x === 'string' ? [{ text: x }] : x).filter((r) => r.text !== '');
}
export function plainOf(x: MarketRich): string {
  return runsOf(x).map((r) => r.text).join('');
}
/** A rich text as the analyst edits it: **bold** and ^raised^ marks around the runs (the live page's muMarks). */
export function richMarks(x: MarketRich): string {
  return runsOf(x).map((r) => { const t = r.sup ? `^${r.text}^` : r.text; return r.bold ? `**${t}**` : t; }).join('');
}
/** Typed text with marks read back into runs (the live page's muUnmark): ** turns bold on and off, ^short^ is raised; anything
 * else, HTML included, stays text. */
export function richUnmark(typed: string): MarketRun[] {
  const out: MarketRun[] = [];
  let bold = false;
  const push = (t: string, sup = false): void => {
    if (!t) return;
    const p = out[out.length - 1];
    if (p && !!p.bold === bold && !!p.sup === sup) { p.text += t; return; }
    out.push({ text: t, ...(bold ? { bold: true } : {}), ...(sup ? { sup: true } : {}) });
  };
  const s = oneLine(typed);
  const re = /\*\*|\^([^^\n]{1,12})\^/g;
  let last = 0;
  for (let m = re.exec(s); m; m = re.exec(s)) {
    push(s.slice(last, m.index));
    if (m[0] === '**') bold = !bold; else push(m[1] as string, true);
    last = re.lastIndex;
  }
  push(s.slice(last));
  return out;
}

/** A copy of the slide with the rich text at `path` read from typed marks; unchanged marks change nothing (the runs stay). */
export function withRich(slide: MarketSlide, path: MarketPath, typed: string): MarketSlide {
  const old = valueAt(slide, path);
  if (path.length === 0 || old === undefined || (richOk(old) && richMarks(old) === typed)) return slide;
  const out = copy(slide);
  (valueAt(out, path.slice(0, -1)) as Record<string | number, unknown>)[path[path.length - 1] as string | number] = richUnmark(typed);
  return out;
}

/** The five arrows a value may carry (the live page's arrow control), and the words a screen reader says for each. */
export const ARROW_CHOICES = [
  { key: 'up-green', dir: 'up', color: 'green', words: 'Up, green' },
  { key: 'up-red', dir: 'up', color: 'red', words: 'Up, red' },
  { key: 'down-green', dir: 'down', color: 'green', words: 'Down, green' },
  { key: 'down-red', dir: 'down', color: 'red', words: 'Down, red' },
  { key: 'none', dir: 'none', color: '', words: 'No arrow' },
] as const satisfies ReadonlyArray<{ key: string; dir: MarketArrowDir; color: MarketArrowColour; words: string }>;
export type ArrowKey = (typeof ARROW_CHOICES)[number]['key'];
export const ARROW_GLYPH: Record<MarketArrowDir, string> = { up: '\u25B2', down: '\u25BC', none: '' };
export function arrowKeyOf(v: MarketValue): ArrowKey {
  return v.dir === 'none' ? 'none' : (`${v.dir}-${v.color === 'red' ? 'red' : 'green'}` as ArrowKey);
}
/** A copy of the slide with the arrow of the value at `path` (a path to a value cell) set to `key`. */
export function withArrow(slide: MarketSlide, path: MarketPath, key: string): MarketSlide {
  const a = ARROW_CHOICES.find((x) => x.key === key);
  const v = valueAt(slide, path);
  if (!a || !valueOk(v) || (v.dir === a.dir && v.color === a.color)) return slide;
  const out = copy(slide);
  Object.assign(valueAt(out, path) as MarketValue, { dir: a.dir, color: a.color });
  return out;
}

/** A chart cell typed by the analyst: a number (commas between digit groups allowed), or why it is not taken. */
export function parseChartNumber(typed: string, old: number): { ok: true; value: number } | { ok: false; message: string } {
  const raw = typed.trim().replace(/,/g, '');
  if (!/^-?\d+(\.\d+)?$/.test(raw)) return { ok: false, message: `“${typed}” is not a number, so it was not taken; the old value ${old} stays.` };
  return { ok: true, value: Number(raw) };
}

/** One slide as the analyst sees it: the slide with its edits, whether it was edited, whether it is left out of the deck. */
export type MarketSlideView = { index: number; slide: MarketSlide; edited: boolean; excluded: boolean };

export function marketSlidesOf(data: MarketData, state: MarketState): MarketSlideView[] {
  return data.slides.map((s, index) => {
    const ed = Object.hasOwn(state.edited, index) ? state.edited[index] : undefined;
    return { index, slide: ed ?? s, edited: ed !== undefined, excluded: state.excluded.includes(index) };
  });
}

/** What the deck's C-04 draws, or why it draws nothing. Pictures win when there are any, as on the live page. */
export function marketDeckOf(data: MarketData | null, state: MarketState): MarketDeck | { why: string } {
  if (state.pictures && state.pictures.length > 0) {
    const pictures = state.pictures.filter((p) => !p.excluded);
    return pictures.length === 0 ? { why: MARKET_PICTURES_EXCLUDED } : { label: data?.label ?? null, slides: [], numbers: [], pictures };
  }
  if (data === null || data.slides.length === 0) return { why: MARKET_NONE };
  const kept = marketSlidesOf(data, state).filter((v) => !v.excluded);
  return kept.length === 0 ? { why: MARKET_ALL_EXCLUDED } : { label: data.label, slides: kept.map((v) => v.slide), numbers: kept.map((v) => v.index + 1) };
}

// ---------------------------------------------------------------------------------------------------------------
// W-183: the analyst's own pictures in place of the month's slides (the live page's "Upload images"). They live in the store's
// memory only: never in the browser's storage; the Audit Log names their count and nothing else of them.

export const PICTURE_LIMITS = { maxBytes: 10 * 1024 * 1024, maxPictures: 30 } as const;

export type MarketPictureAction =
  | { type: 'market-pictures'; pictures: readonly MarketPictureFile[] } // replaces the pictures in use; none: the month's slides are back
  | { type: 'market-picture-exclude'; id: number; on: boolean }
  | { type: 'market-picture-move'; id: number; by: -1 | 1 }
  | { type: 'market-picture-remove'; id: number };

const withPictures = (s: MarketState, pictures: readonly MarketPicture[]): MarketState => {
  const { pictures: _old, ...rest } = s;
  return pictures.length === 0 ? rest : { ...rest, pictures };
};

/** The state after an action on the pictures; the same object when nothing changes. The month's edits are never touched. */
export function marketPicturesReduce(s: MarketState, a: MarketPictureAction, nextId: () => number): MarketState {
  const now = s.pictures ?? [];
  if (a.type === 'market-pictures') {
    if (a.pictures.length > PICTURE_LIMITS.maxPictures || (a.pictures.length === 0 && now.length === 0)) return s;
    return withPictures(s, a.pictures.map((p) => ({ dataUri: p.dataUri, widthPx: p.widthPx, heightPx: p.heightPx, fileName: p.fileName, id: nextId(), excluded: false })));
  }
  const at = now.findIndex((p) => p.id === a.id);
  if (at < 0) return s;
  const p = now[at] as MarketPicture;
  if (a.type === 'market-picture-remove') return withPictures(s, now.filter((x) => x !== p));
  if (a.type === 'market-picture-exclude') return p.excluded === a.on ? s : withPictures(s, now.map((x) => (x === p ? { ...p, excluded: a.on } : x)));
  const other = now[at + a.by];
  if (!other) return s;
  return withPictures(s, now.map((x, i) => (i === at ? other : i === at + a.by ? p : x)));
}

const pictureCount = (n: number): string => `${n} ${n === 1 ? 'picture' : 'pictures'}`;
/** What the deck picker, the slide list of a download and the Audit Log say of the pictures in the deck. */
export function replacedByText(n: number): string {
  return `the month's slides replaced by ${pictureCount(n)}`;
}

/** The source line of section 8: the month of the built-in slides, or that they are replaced and by how many pictures. */
export function marketSourceText(label: string | null, pictures: readonly MarketPicture[] | undefined): string | null {
  if (!pictures || pictures.length === 0) return label;
  const kept = pictures.filter((p) => !p.excluded).length;
  return `${label ? `${label} slides` : "The month's slides"} replaced by ${pictureCount(pictures.length)}${kept === pictures.length ? '' : `, ${kept} in the deck`}`;
}

/** A picture fills the whole slide (as on the live page): true when its shape is so far from 16:9 that this shows. */
export function pictureStretched(p: { widthPx: number; heightPx: number }): boolean {
  return Math.abs((p.widthPx / p.heightPx) / (16 / 9) - 1) > 0.02;
}

/** The image type by the file's first bytes (never by its name or the type the browser gives it); null for anything else. */
export function pictureMime(head: Uint8Array): 'image/png' | 'image/jpeg' | null {
  if ([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((x, i) => head[i] === x)) return 'image/png';
  return head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff ? 'image/jpeg' : null;
}

/** The part of a browser File the reading needs. */
export type PictureSource = { name: string; size: number; slice(start: number, end: number): { arrayBuffer(): Promise<ArrayBuffer> } };
/** The page's own means (the browser's; a test gives its own): the file as a data URI, and the picture decoded to its size. */
export type PictureReader<F> = {
  dataUri(file: F, mime: 'image/png' | 'image/jpeg'): Promise<string>;
  decode(dataUri: string): Promise<{ widthPx: number; heightPx: number }>;
};

/**
 * The pictures of a choice of files, in its order, and a sentence for every file not taken. The size, the first bytes and the
 * number of pictures are checked before any file is read into memory; a file that does not decode is refused by its name. A
 * refused file never takes a good one with it; more than 30 pictures are refused together (no guess which to keep).
 */
export async function readMarketPictures<F extends PictureSource>(files: readonly F[], reader: PictureReader<F>): Promise<{ pictures: MarketPictureFile[]; refused: string[] }> {
  const refused: string[] = [];
  const unreadable = (f: F): string => `“${f.name}” could not be read, so it was not taken. Choose it again.`;
  const good: Array<{ file: F; mime: 'image/png' | 'image/jpeg' }> = [];
  for (const file of files) {
    if (file.size > PICTURE_LIMITS.maxBytes) {
      const mb = (file.size / (1024 * 1024)).toFixed(1);
      refused.push(`“${file.name}” is ${mb === '10.0' ? 'just over 10 MB' : `${mb} MB`}, so it was not taken; the limit is 10 MB a picture.`);
      continue;
    }
    let mime: ReturnType<typeof pictureMime>;
    try {
      mime = pictureMime(new Uint8Array(await file.slice(0, 8).arrayBuffer()));
    } catch {
      refused.push(unreadable(file));
      continue;
    }
    if (mime === null) refused.push(`“${file.name}” is not a PNG or JPEG picture, so it was not taken.`);
    else good.push({ file, mime });
  }
  if (good.length > PICTURE_LIMITS.maxPictures) {
    return { pictures: [], refused: [...refused, `${good.length} pictures were chosen and the limit is ${PICTURE_LIMITS.maxPictures}, so none was taken. Choose ${PICTURE_LIMITS.maxPictures} or fewer.`] };
  }
  const pictures: MarketPictureFile[] = [];
  for (const { file, mime } of good) { // one at a time: never two files being decoded in memory at once
    let dataUri: string;
    try {
      dataUri = await reader.dataUri(file, mime);
    } catch {
      refused.push(unreadable(file));
      continue;
    }
    const size = await reader.decode(dataUri).catch(() => null);
    if (size && size.widthPx > 0 && size.heightPx > 0) pictures.push({ dataUri, widthPx: size.widthPx, heightPx: size.heightPx, fileName: file.name });
    else refused.push(`“${file.name}” could not be opened as a picture, so it was not taken; the file may be damaged.`);
  }
  return { pictures, refused };
}

// ---------------------------------------------------------------------------------------------------------------
// Numbers as the slide labels them

/** A value as its label reads (the deck's number format applied by hand): 15.2%, 32,160, (17.50). */
export function formatMarketValue(v: number, f: MarketFmt): string {
  if (!Number.isFinite(v)) return '';
  const parts = Math.abs(v).toFixed(f.dp).split('.');
  if (f.thou) parts[0] = (parts[0] as string).replace(/\B(?=(\d{3})+(?!\d))/g, () => ',');
  const t = parts.join('.') + f.suffix;
  return v < 0 && Math.abs(v).toFixed(f.dp) !== (0).toFixed(f.dp) ? (f.paren ? `(${t})` : `-${t}`) : t;
}

/** The same format as an Excel number format code, for the native chart's labels: 0.0"%", #,##0.00;(#,##0.00). */
export function formatCode(f: MarketFmt): string {
  const c = `${f.thou ? '#,##0' : '0'}${f.dp ? `.${'0'.repeat(f.dp)}` : ''}${f.suffix ? `"${f.suffix.replace(/"/g, () => '')}"` : ''}`;
  return f.paren ? `${c};(${c})` : c;
}

// ---------------------------------------------------------------------------------------------------------------
// A chart drawn on screen (an SVG of plain shapes and text; the colours are classes of shell.css: s0, s1)

export type SvgText = { x: number; y: number; text: string; anchor: 'start' | 'middle' | 'end'; size: number; rotate?: number; inBar?: boolean; bold?: boolean };
export type ChartDrawing = {
  w: number; h: number;
  rects: Array<{ x: number; y: number; w: number; h: number; series: number }>;
  lines: Array<{ x1: number; y1: number; x2: number; y2: number }>;
  polylines: Array<{ points: string; series: number; dashed: boolean }>;
  dots: Array<{ x: number; y: number; series: number }>;
  texts: SvgText[];
  legend: Array<{ x: number; y: number; name: string; series: number }>;
};

/** The month a block's label names, written out for the deck's footnote ("Dec 2026" -> "December 2026"); the label as it is
 * when it names no month; null without a label (nothing is printed then). */
export function editionMonth(label: string | null): string | null {
  if (label === null || label.trim() === '') return null;
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const m = /^\s*([A-Za-z]{3})[A-Za-z]*\.?\s+(\d{4})\s*$/.exec(label);
  const full = m ? MONTHS.find((x) => x.slice(0, 3).toLowerCase() === (m[1] as string).toLowerCase()) : undefined;
  return full ? `${full} ${m![2]}` : label.trim();
}

/** The footnote every C-04 slide carries (D201): the edition month of the block, or null without a label. */
export function marketFootnote(label: string | null): string | null {
  const month = editionMonth(label);
  return month === null ? null : `Market update as of ${month}`;
}

/** Room under a negative bar for its value label, above the category names (pixels of the drawing). */
const NEG_LABEL_ROOM = 16;

/**
 * The geometry of a chart on screen, as the live page's tab draws it. `title` false: the chart's own title is not drawn (the
 * slide prints it as a heading beside the chart, V-176 point 6).
 */
export function chartDrawing(c: MarketChart, o: { title?: boolean } = {}): ChartDrawing {
  const W = 520;
  const H = 290;
  const horiz = c.type === 'bar' && c.dir === 'bar';
  const stacked = c.grouping === 'stacked';
  const n = c.cats.length;
  const ns = c.series.length;
  const top = (c.title && o.title !== false ? 30 : 14) + (ns > 1 ? 22 : 0);
  const bot = horiz ? 14 : n > 8 ? 50 : 34;
  const side = horiz ? 62 : 12;
  let lo = Infinity;
  let hi = -Infinity;
  for (let j = 0; j < n; j++) {
    let ps = 0;
    let ng = 0;
    for (const s of c.series) {
      const v = s.values[j];
      if (typeof v !== 'number' || !Number.isFinite(v)) continue;
      if (stacked) { if (v >= 0) ps += v; else ng += v; } else { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    }
    if (stacked) { lo = Math.min(lo, ng); hi = Math.max(hi, ps); }
  }
  if (!Number.isFinite(lo)) { lo = 0; hi = 1; }
  if (c.type === 'bar') {
    if (lo > 0 && lo / hi > 5 / 6) lo -= (hi - lo) * 0.6; else lo = Math.min(lo, 0);
    hi = Math.max(hi, 0);
  } else {
    const pad = (hi - lo) * 0.12 || 1;
    lo -= pad;
    hi += pad;
  }
  if (hi === lo) hi = lo + 1;
  const L = side;
  const R = W - side;
  const T = top;
  // a negative upright bar's label sits under the bar: the bars end that much higher, so it never covers the category names
  const negRoom = c.type === 'bar' && !horiz && !stacked && lo < 0 ? NEG_LABEL_ROOM : 0;
  const B = H - bot;
  const BV = B - negRoom;
  const band = (horiz ? B - T : R - L) / Math.max(n, 1);
  const val = (v: number): number => (horiz ? L + ((v - lo) / (hi - lo)) * (R - L) : BV - ((v - lo) / (hi - lo)) * (BV - T));
  const out: ChartDrawing = { w: W, h: H, rects: [], lines: [], polylines: [], dots: [], texts: [], legend: [] };
  if (c.title && o.title !== false) out.texts.push({ x: W / 2, y: 20, text: c.title, anchor: 'middle', size: 17, bold: true });
  if (ns > 1) {
    const widthOf = (s: MarketSeries): number => s.name.length * 6.4 + 34;
    let lx = Math.max(4, (W - c.series.reduce((t, s) => t + widthOf(s), 0)) / 2);
    c.series.forEach((s, k) => { out.legend.push({ x: lx, y: top - 17, name: s.name, series: k }); lx += widthOf(s); });
  }
  if (c.type === 'bar') {
    const base = val(Math.max(lo, 0));
    out.lines.push(horiz ? { x1: base, y1: T, x2: base, y2: B } : { x1: L, y1: base, x2: R, y2: base });
  }
  const fs = n > 8 ? 11 : 12;
  c.cats.forEach((cat, k) => {
    const slot = horiz ? n - 1 - k : k;
    const mid = (horiz ? T : L) + slot * band + band / 2;
    if (horiz) out.texts.push({ x: L - 4, y: mid + 4, text: cat, anchor: 'end', size: fs });
    else if (n > 8) out.texts.push({ x: mid, y: B + 12, text: cat, anchor: 'end', size: fs, rotate: -35 });
    else out.texts.push({ x: mid, y: B + 16, text: cat, anchor: 'middle', size: fs });
  });
  if (c.type === 'bar') {
    const pos: number[] = [];
    const neg: number[] = [];
    c.series.forEach((s, k) => s.values.forEach((v, j) => {
      if (typeof v !== 'number' || !Number.isFinite(v)) return;
      const slot = horiz ? n - 1 - j : j;
      const c0 = (horiz ? T : L) + slot * band;
      const bw = stacked ? band * 0.6 : (band * 0.7) / ns;
      const off = stacked ? band * 0.2 : band * 0.15 + k * bw;
      let from = 0;
      if (stacked) {
        if (v >= 0) { from = pos[j] ?? 0; pos[j] = from + v; } else { from = neg[j] ?? 0; neg[j] = from + v; }
      }
      const a = val(Math.max(lo, from));
      const b = val(from + v);
      const p1 = Math.min(a, b);
      const len = Math.max(Math.abs(b - a), 0.5);
      const label = formatMarketValue(v, c.fmt);
      if (horiz) {
        out.rects.push({ x: p1, y: c0 + off, w: len, h: bw, series: k });
        out.texts.push({ x: Math.max(a, b) + 3, y: c0 + off + bw / 2 + 4, text: label, anchor: 'start', size: 11 });
      } else {
        out.rects.push({ x: c0 + off, y: p1, w: bw, h: len, series: k });
        out.texts.push({ x: c0 + off + bw / 2, y: stacked ? p1 + len / 2 + 4 : v >= 0 ? p1 - 3 : p1 + len + 11, text: label, anchor: 'middle', size: stacked ? 10 : 11, inBar: stacked });
      }
    }));
  } else {
    c.series.forEach((s, k) => {
      const pts: Array<[number, number, number]> = [];
      s.values.forEach((v, j) => { if (typeof v === 'number' && Number.isFinite(v)) pts.push([L + j * band + band / 2, val(v), v]); });
      out.polylines.push({ points: pts.map((p) => `${p[0]},${p[1]}`).join(' '), series: k, dashed: k > 0 });
      for (const p of pts) {
        out.dots.push({ x: p[0], y: p[1], series: k });
        out.texts.push({ x: p[0], y: p[1] - 7, text: formatMarketValue(p[2], c.fmt), anchor: 'middle', size: 11 });
      }
    });
  }
  return out;
}
