// CR-0045: the acceptance checks of a whole client deck that tests/helpers/deck-checks.ts (one slide at a time) does not hold.
// Two parts, both on the file as written (tests/helpers/slide-inventory.ts), never on the code that wrote it:
//
//   layoutFindings   what a reader sees on one slide: objects that cover each other, text taller than its box, a table that runs
//                    past the content area, a page of which half or the lower third is empty, a card that says only "NA", words of two paragraphs run
//                    together, a chart drawn with shapes, a picture that is not artwork.
//   deckFacts        every figure the deck says in more than one place, by what it is a figure of; `disagreements` holds each
//                    against the others, `totalFindings` each printed total against the sum of its printed parts.
//
// A figure the reader does not find is no finding: the test counts how many places of each kind were compared.

import { unconnected } from '../../app/src/commentary/argument.ts';
import { cambria } from '../../app/src/exports/pptx/measure.ts';
import { fundName } from '../../app/src/insights/language/format.ts';
import type { Shape, Slide, SlideInventory, Table } from '../helpers/slide-inventory.ts';

export type Deck = { name: string; inv: SlideInventory; ofSlide: readonly string[] };
export type LayoutCheck = 'cover' | 'tall' | 'area' | 'half' | 'blank' | 'card' | 'joined' | 'drawn' | 'picture' | 'units';
export type Place = { id: string; page: number; check: LayoutCheck; detail: string };

export const component = (id: string): string => id.split(':')[0]!;
/** Slides with artwork of their own: the cover, the dividers, the monthly market slides and the closing slide. */
export const ARTWORK: ReadonlySet<string> = new Set(['C-56', 'C-01', 'C-03', 'C-04', 'C-06']); // CR-0062: the logo page
/** The content area in points: 1.00 to 6.88 in. */
export const AREA = { top: 72, bottom: 495.4 };
const HALF = AREA.top + (AREA.bottom - AREA.top) / 2;
/** Cambria's line is 1.17 of its size; a point of play for the width table. */
const LINE = 1.17;
const PLAY = 3;

const own = (s: Slide): Shape[] => s.shapes.filter((x) => x.layer !== 'layout');
export const content = (s: Slide): Shape[] => own(s).filter((x) => !/^(?:chrome|placeholder) /.test(x.name));

/** The height a text needs: each paragraph wrapped at the largest size it holds. */
function textHeight(text: string, size: number, bold: boolean, width: number): number {
  return text.split('\n').reduce((n, line) => n + Math.max(1, cambria.lines(line, size, bold, width)), 0) * size * LINE;
}
const sizeOf = (runs: Shape['runs']): number => Math.max(0, ...runs.map((r) => r.size ?? 0));

/** The height of a cell's text, each line at its own type (a card has a figure at 13.5 pt over two lines at 7.5); runs that do not make up the text: all at the largest. */
function cellTextHeight(c: Table['rows'][number]['cells'][number], width: number): number {
  const flat = (t: string): string => t.replace(/\n/g, '');
  const bold = c.runs.every((x) => x.bold);
  if (c.runs.map((r) => flat(r.text)).join('') !== flat(c.text)) return textHeight(c.text, sizeOf(c.runs), bold, width);
  let i = 0, left = flat(c.runs[0]!.text).length;
  return c.text.split('\n').reduce((sum, line) => {
    const own: Shape['runs'] = [];
    for (let n = line.length; n > 0;) {
      while (left === 0) left = flat(c.runs[++i]!.text).length;
      own.push(c.runs[i]!);
      const take = Math.min(n, left);
      n -= take; left -= take;
    }
    return sum + textHeight(line, sizeOf(own.length > 0 ? own : c.runs), bold, width);
  }, 0);
}

/** The height PowerPoint gives a table: a row grows to its tallest cell. A cell without text beside a merged one counts nothing. */
export function tableHeight(t: Table): number {
  return t.rows.reduce((sum, r) => {
    let need = r.h;
    r.cells.forEach((c, i) => {
      const size = sizeOf(c.runs);
      if (size === 0 || c.text.trim() === '') return;
      const spans = r.cells.slice(i + 1).findIndex((x) => x.text !== ''); // a merged heading runs on over the empty cells beside it
      const over = spans < 0 ? r.cells.length - i : spans + 1;
      const width = t.colW.slice(i, i + over).reduce((a, b) => a + b, 0) - c.margins[1] - c.margins[3];
      need = Math.max(need, cellTextHeight(c, width) + c.margins[0] + c.margins[2] - PLAY);
    });
    return sum + need;
  }, 0);
}

/** A page is held to filling this share of its content area: what stands blank under the last line may not be more than the rest. */
export const BLANK = 0.3;
/** Exempt by name from the blank foot, and from nothing else: the Disclaimer. Its frame is the one measured on the client's deck, which ends there (D361, CR-0049). */
const CLIENT_FRAME: ReadonlySet<string> = new Set(['C-05']);
const attr = (xml: string, name: string): number | null => { const m = new RegExp(`\\b${name}="(-?\\d+)"`).exec(xml); return m ? Number(m[1]) : null; };
/** Lines of a paragraph whose words are bold or not, wrapped at the words. */
function linesOf(runs: ReadonlyArray<{ text: string; bold: boolean }>, size: number, width: number): number {
  const words: Array<{ w: number; space: number }> = [];
  let open = false; // the last run ended inside a word
  for (const r of runs) r.text.split(' ').forEach((word, i) => {
    const w = cambria.width(word, size, r.bold);
    if (i === 0 && open) words.at(-1)!.w += w; else words.push({ w, space: cambria.width(' ', size, r.bold) });
    open = true;
  });
  let lines = 1;
  let used = 0;
  for (const { w, space } of words) if (used === 0) used = w; else if (used + space + w <= width) used += space + w; else { lines++; used = w; }
  return lines;
}
/**
 * Where the text of a text box ends, not the box. Assumes: Cambria's committed widths, a line of 1.17 of the largest size in the paragraph,
 * words wrapped whole, the paragraph's own indent and its spacing before and after (none before the first, none after the last).
 * PowerPoint's own wrap can differ by a line; that is about 4% of the content area.
 */
export function textEnd(s: Slide, x: Shape): number {
  const [, t, , b] = x.insets ?? [7.2, 3.6, 7.2, 3.6], need = needOf(s, x);
  if (x.anchor === 'b') return x.y + x.h - b;
  if (x.anchor === 'ctr') return x.y + x.h / 2 + need / 2;
  return x.y + t + need;
}
/** The height of the text of a box, each paragraph at its own largest size, without the box's insets. */
function needOf(s: Slide, x: Shape): number {
  const [l, , r] = x.insets ?? [7.2, 3.6, 7.2, 3.6];
  const sp = [...s.xml.matchAll(/<p:sp>.*?<\/p:sp>/gs)].map((m) => m[0]).find((m) => m.includes(` id="${x.id}" name="${x.name}"`));
  let need = 0;
  if (sp) {
    const paras = [...sp.matchAll(/<a:p>(.*?)<\/a:p>/gs)].map((m) => m[1]!);
    let after = 0;
    paras.forEach((p, i) => {
      const runs = [...p.matchAll(/<a:r>(.*?)<\/a:r>/gs)].map((m) => ({ text: (/<a:t>(.*?)<\/a:t>/s.exec(m[1]!)?.[1] ?? '').replace(/&amp;/g, '&').replace(/&#39;|&apos;/g, "'"), bold: / b="1"/.test(m[1]!), size: (attr(m[1]!, 'sz') ?? 1800) / 100 }));
      const size = runs.length > 0 ? Math.max(...runs.map((y) => y.size)) : (attr(p, 'sz') ?? 0) / 100;
      const space = (kind: string): number => Number(new RegExp(`<a:spc${kind}><a:spcPts val="(\\d+)"`).exec(p)?.[1] ?? 0) / 100;
      need += (i === 0 ? 0 : after + space('Bef')) + linesOf(runs, size, x.w - l - r - (attr(p, 'marL') ?? 0) / 12700) * size * LINE;
      after = space('Aft');
    });
  } else need = textHeight(x.text, sizeOf(x.runs), x.runs.every((y) => y.bold), x.w - l - r);
  return need;
}

const inside = (a: Shape, b: Shape): boolean => a.x >= b.x - 1 && a.y >= b.y - 1 && a.x + a.w <= b.x + b.w + 1 && a.y + a.h <= b.y + b.h + 1;
const filled = (x: Shape): boolean => x.kind !== 'shape' || x.text.trim() !== '';
/** Two results of one paragraph printed with no space between them: "8.88of 9.99", "Fund(G)Equity". */
const JOINT = /[\p{L}\p{N})%]$/u;
const START = /^[\p{L}\p{N}]/u;

export function layoutFindings(s: Slide, id: string): Place[] {
  const comp = component(id);
  if (ARTWORK.has(comp)) return [];
  const out: Place[] = [];
  const add = (check: LayoutCheck, detail: string): void => { out.push({ id, page: s.index, check, detail }); };
  const mine = own(s);
  const heightOf = (x: Shape): number => { const t = x.kind === 'table' ? s.tables.find((y) => y.name === x.name && y.y === x.y && y.x === x.x) : undefined; return t ? Math.max(x.h, tableHeight(t)) : x.h; };
  const boxes = mine.filter(filled).map((x) => ({ ...x, h: heightOf(x) }));
  boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => {
    const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
    const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
    if (w > 2 && h > 4 && !inside(a, b) && !inside(b, a)) add('cover', `${a.name} and ${b.name}`);
  }));
  for (const x of mine) {
    if (x.kind !== 'shape' || x.text.trim() === '' || /title$/.test(x.name)) continue;
    const [l, t, r, b] = x.insets ?? [7.2, 3.6, 7.2, 3.6];
    // CR-0050: a box whose paragraphs have sizes of their own (a figure over its sentence) needs the sum of them, not all at the largest
    const need = (new Set(x.runs.map((y) => y.size)).size > 1 ? needOf(s, x) : textHeight(x.text, sizeOf(x.runs), x.runs.every((y) => y.bold), x.w - l - r)) + t + b;
    if (need > x.h + sizeOf(x.runs) * 0.6) add('tall', `${x.name}: needs ${need.toFixed(0)} pt of ${x.h.toFixed(0)}`);
  }
  for (const x of boxes) if (x.kind !== 'shape' && x.y + x.h > AREA.bottom + PLAY) add('area', `${x.name} ends at ${((x.y + x.h) / 72).toFixed(2)} in`);
  const body = boxes.filter((x) => !/^(?:chrome|placeholder) /.test(x.name));
  const end = Math.max(0, ...body.map((x) => x.y + x.h));
  if (end < HALF) add('half', `the content ends at ${(end / 72).toFixed(2)} in`);
  else {
    // the same by the text a box holds: a box that runs to the foot of the page says nothing of the lines in it
    const last = Math.max(0, ...body.map((x) => (x.kind === 'shape' ? textEnd(s, x) : x.y + x.h)));
    const share = (AREA.bottom - last) / (AREA.bottom - AREA.top);
    if (share > BLANK && !CLIENT_FRAME.has(comp)) add('blank', `${Math.round(share * 100)}% of the content area is blank under the last line, which ends at ${(last / 72).toFixed(2)} in`);
  }
  for (const t of s.tables.filter((x) => /kpi strip/.test(x.name))) for (const c of t.rows[0]!.cells) if (/^(?:NA|-|\u2014|\u2013)?\n/.test(c.text)) add('card', c.text.replace(/\n/g, ' '));
  for (const x of mine) if (/ kpi .*value$| tile .*value$/.test(x.name) && /^(?:NA|-|\u2014|\u2013)$/.test(x.text.trim())) add('card', x.name);
  if (comp === 'C-07') for (const x of mine) if (/ (?:card|row|measure) /.test(x.name) && x.kind === 'shape' && !/ (?:bar|rule)$/.test(x.name) && !/\S\n\S/.test(x.text)) add('card', x.name);
  const paras = [...mine.map((x) => ({ at: x.name, text: x.text, runs: x.runs })), ...s.tables.flatMap((t) => t.rows.flatMap((r) => r.cells.map((c) => ({ at: t.name, text: c.text, runs: c.runs }))))];
  for (const p of paras) for (let i = 1; i < p.runs.length; i++) {
    const [a, b] = [p.runs[i - 1]!, p.runs[i]!];
    if (a.size !== b.size && !b.superscript && JOINT.test(a.text) && START.test(b.text) && p.text.includes(a.text + b.text)) add('joined', `${p.at}: ${JSON.stringify(a.text.slice(-14) + b.text.slice(0, 14))}`);
  }
  // Paragraphs of equal type written as runs: a table cell whose run ends a word and the next begins one, with neither space nor break.
  for (const t of s.tables) for (const r of t.rows) for (const c of r.cells) for (let i = 1; i < c.runs.length; i++) {
    const [a, b] = [c.runs[i - 1]!, c.runs[i]!];
    if (a.size === b.size && JOINT.test(a.text) && START.test(b.text) && c.text.includes(a.text + b.text)) add('joined', `${t.name}: ${JSON.stringify(a.text.slice(-14) + b.text.slice(0, 14))}`);
  }
  if (mine.some((x) => / chart (?:bar|point|axis)/.test(x.name))) add('drawn', `${mine.filter((x) => / chart /.test(x.name)).length} shapes for one chart`);
  const said = [...mine.map((x) => x.text), ...s.tables.flatMap((t) => t.rows.flatMap((r) => r.cells.map((c) => c.text)))].join('\n');
  if (/\b(?:Crore|Cr)\b/.test(said) && /\b(?:Lakh|lakh)\b|\d L\b|\(\u20B9 L\)/.test(said) && comp !== 'C-22') add('units', 'Crore and Lakh on one slide');
  for (const x of mine) if (x.kind === 'picture' && !/logo/.test(x.name)) add('picture', x.name);
  for (const c of s.charts) if (!c.embedding || c.embeddingParts.length === 0) add('picture', `${c.name} has no workbook to edit`);
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// The figures

/** One figure as printed: what it is of, its number and decimals, its unit, and where it stands. */
export type Fact = { of: string; value: number; decimals: number; unit: string; at: string };

export function printed(text: string): { value: number; decimals: number } | null {
  const m = /-?[\d,]*\.?\d+/.exec(text.replace(/\u20B9|Rs /g, ''));
  if (!m) return null;
  const n = m[0].replace(/,/g, '');
  return { value: Number(n), decimals: n.includes('.') ? n.length - n.indexOf('.') - 1 : 0 };
}

const text = (t: Table, r: number, c: number): string => t.rows[r]?.cells[c]?.text ?? '';
const columnOf = (t: Table, re: RegExp): number => t.rows[0]!.cells.findIndex((c) => re.test(c.text.replace(/\n/g, ' ')));
export const fund = (name: string): string => fundName(name.replace(/^\d+\. /, '').trim()).toLowerCase().replace(/[^a-z0-9&]+/g, ' ').trim();
/** A company as one name: "ICICI Bank Ltd." and "ICICI Bank". */
const company = (name: string): string => name.replace(/[\s,]+(?:Ltd|Limited)\.?$/i, '').replace(/^the /i, '').trim().toLowerCase();
/** A gap below the benchmark, unsigned and in %, whether printed in bps or in %. */
const inPercent = (s: string): string => { const v = Number(/[\d.]+/.exec(s)?.[0] ?? NaN); return `${(/bps/.test(s) ? v / 100 : v).toFixed(2)}%`; };
const unitOf = (s: string): string => (/\bCr(?:ore)?\b/.test(s) ? 'Crore' : /\bL(?:akh)?\b/.test(s) ? 'Lakh' : '');

export type Page = { s: Slide; id: string };
export const pagesOf = (d: Deck, id: string): Page[] => d.inv.slides.map((s, i) => ({ s, id: d.ofSlide[i]! })).filter((p) => p.id === id || component(p.id) === id);
/** The table of a slide type over all its pages: the header once, the rows in order. */
export function wholeTable(d: Deck, id: string, name: RegExp): Table | null {
  const ts = pagesOf(d, id).flatMap((p) => p.s.tables.filter((t) => name.test(t.name)));
  return ts.length === 0 ? null : { ...ts[0]!, rows: [ts[0]!.rows[0]!, ...ts.flatMap((t) => t.rows.slice(1))] };
}

/** Every figure read, in the order of the slides. */
export function deckFacts(d: Deck): Fact[] {
  const out: Fact[] = [];
  const put = (of: string, s: string, at: string, unit: string): void => { const p = printed(s); if (p) out.push({ of, ...p, unit, at }); };
  const each = (id: string, table: RegExp, f: (row: string[], header: string[], t: Table) => void): void => {
    const t = wholeTable(d, id, table);
    if (!t) return;
    const header = t.rows[0]!.cells.map((c) => c.text.replace(/\n/g, ' '));
    for (const r of t.rows.slice(1)) f(r.cells.map((c) => c.text), header, t);
  };
  const strip = (id: string, name: string): string[][] => pagesOf(d, id).flatMap((p) => p.s.tables.filter((t) => t.name === name).flatMap((t) => t.rows[0]!.cells.filter((c) => c.text !== '').map((c) => c.text.split('\n'))));
  const chart = (id: string, name: RegExp): Array<[string, number]> => pagesOf(d, id).flatMap((p) => p.s.charts.filter((c) => name.test(c.name)).flatMap((c) => c.categories.map((k, i): [string, number] => [k, c.values[i]!])));

  // the whole portfolio
  for (const [v, label] of strip('C-08', 'C-08 kpi strip')) put({ 'Invested Value': 'invested', 'Current Market Value': 'portfolio value' }[label!] ?? 'gain', v!, 'C-08 cards', unitOf(v!));
  each('C-08', /C-08 table/, (r, h) => {
    const u = unitOf(h[2]!);
    if (r[0] === 'Grand Total') { put('invested', r[1]!, 'C-08', u); put('portfolio value', r[2]!, 'C-08', u); }
  });
  let cls = '';
  const classes = new Set<string>();
  const body = wholeTable(d, 'C-08', /C-08 table/);
  body?.rows.slice(1).forEach((r) => {
    const name = r.cells[0]!.text;
    if (name === 'Grand Total') return;
    const head = r.cells[0]!.runs.some((x) => x.bold);
    if (head) { cls = name; classes.add(name); }
    const u = unitOf(text(body, 0, 2));
    put(head ? `value of ${name}` : `value of ${cls} / ${name}`, r.cells[2]!.text, 'C-08', u);
    if (head) put(`share of ${name}`, r.cells[3]!.text, 'C-08', '%');
  });
  for (const id of ['C-09', 'C-10']) {
    const t = wholeTable(d, id, new RegExp(`${id} table`));
    let c = '';
    t?.rows.slice(1).forEach((r) => {
      const name = r.cells[0]!.text;
      const last = r.cells.at(-1)!.text;
      const u = unitOf(text(t, 0, 0));
      if (name === 'Grand Total') return put('portfolio value', last, id, u);
      if (/^%/.test(name)) return;
      if (classes.has(name) && r.cells[0]!.runs.some((x) => x.bold)) { c = name; put(`value of ${name}`, last, id, u); } else put(`value of ${c} / ${name}`, last, id, u);
    });
  }
  // the holdings of each member, added up fund by fund
  const held = new Map<string, { v: number; n: number }>();
  let invested = { v: 0, n: 0 };
  let whole = { v: 0, n: 0 };
  const holdings = pagesOf(d, 'C-21');
  const unit21 = unitOf(text(holdings[0]?.s.tables[0] ?? { rows: [] } as unknown as Table, 0, 4));
  const seenTotals = new Set<string>();
  for (const p of holdings) for (const t of p.s.tables) for (const r of t.rows.slice(1)) {
    const name = r.cells[0]!.text;
    const v = printed(r.cells[4]!.text);
    if (name === 'Grand Total') {
      const who = p.s.shapes.find((x) => x.name === 'chrome title')!.text.replace(/ \(\d+\/\d+\)$/, '');
      if (seenTotals.has(who)) continue;
      seenTotals.add(who);
      whole = { v: whole.v + v!.value, n: whole.n + 1 };
      invested = { v: invested.v + printed(r.cells[3]!.text)!.value, n: invested.n + 1 };
    } else if (r.cells[1]!.text !== '') { // a holding has a purchase date; a heading has none
      const had = held.get(fund(name)) ?? { v: 0, n: 0 };
      held.set(fund(name), { v: had.v + v!.value, n: had.n + 1 });
      put(`xirr of ${fund(name)}`, r.cells[7]!.text, 'C-21', '%');
    }
  }
  const sum = (of: string, x: { v: number; n: number }): void => { if (x.n > 0) out.push({ of, value: x.v, decimals: 2, unit: unit21, at: x.n > 1 ? `C-21, ${x.n} lines added up` : 'C-21' }); };
  sum('portfolio value', whole);
  sum('invested', invested);
  for (const [name, x] of held) sum(`value of ${name}`, x);
  // the other slides that print a holding's value, weight or return
  const value = (id: string, table: RegExp, name: RegExp, cmv: RegExp, weight: RegExp | null, skip: RegExp): void => each(id, table, (r, h) => {
    const at = h.findIndex((x) => name.test(x));
    const c = h.findIndex((x) => cmv.test(x));
    if (at < 0 || c < 0 || skip.test(r[at]!) || printed(r[c]!) === null) return;
    put(`value of ${fund(r[at]!)}`, r[c]!, id, unitOf(h[c]!));
    if (weight) { const w = h.findIndex((x) => weight.test(x)); if (w >= 0) put(`weight of ${fund(r[at]!)}`, r[w]!, id, '%'); }
  });
  const totals = /^(?:TOTAL|Total|Grand Total|All |.* Subtotal$|Portfolio cost)|^(?:MF|SIF|PMS|AIF|Other)$/;
  value('C-19', /C-19 table/, /^Fund$/, /^CMV/, null, totals);
  const nameOf = (cell: string): string => cell.split('\n')[0]!; // CR-0072: a laggard's cell may say under the name why it is in both lists
  for (const which of ['contributors', 'laggards']) {
    const t = wholeTable(d, 'C-24', new RegExp(which));
    if (!t || t.rows.length < 3) continue;
    const head = t.rows[1]!.cells.map((c) => c.text);
    for (const r of t.rows.slice(2)) {
      const c = r.cells.map((x, i) => (i === 0 ? nameOf(x.text) : x.text));
      put(`value of ${fund(c[0]!)}`, c[1]!, 'C-24', unitOf(head[1]!));
      put(`weight of ${fund(c[0]!)}`, c[2]!, 'C-24', '%');
      put(`xirr of ${fund(c[0]!)}`, c[3]!, 'C-24', '%');
    }
    const first = t.rows[2]!.cells[4]?.text ?? '';
    if (which === 'laggards') for (const r of t.rows.slice(2)) if (r.cells[4]) put(`behind its benchmark ${company(fund(nameOf(r.cells[0]!.text)))}`, inPercent(r.cells[4].text), 'C-24', '%');
    if (which === 'laggards' && /%$/.test(first)) put('furthest behind its benchmark', first.replace(/^\D+/, ''), 'C-24', '%');
  }
  value('C-25', /C-25 table/, /^Instrument$/, /^CMV/, /^Weight$/, totals);
  // CR-0052: the classes and the total of the weighted analytics, now
  const c54 = wholeTable(d, d.ofSlide.includes('C-54') ? 'C-54' : 'C-54:pre', /categories table/);
  if (c54) for (const r of c54.rows.slice(1).filter((x) => x.cells[0]!.runs.some((y) => y.bold))) {
    const total = r.cells[0]!.text === 'Total portfolio', u = unitOf(text(c54, 0, 2));
    put(total ? 'portfolio value' : `value of ${r.cells[0]!.text}`, r.cells[2]!.text, 'C-54', u);
    if (!total) put(`share of ${r.cells[0]!.text}`, r.cells[3]!.text, 'C-54', '%');
  }
  value('C-47', /cost\.lines table/, /^Holding$/, /^Value/, null, totals);
  value('C-49', /alternates\.lines table/, /^Strategy$/, /^Value/, null, totals);
  // the funds: categories, counts, the houses, the pairs
  each('C-18', /C-18 table/, (r, h) => {
    if (r[0] === 'Total') { put('number of equity funds', r[1]!, 'C-18', 'funds'); return put('value of the equity funds', r[2]!, 'C-18', unitOf(h[2]!)); }
    put(`funds in ${r[0]!.toLowerCase()}`, r[1]!, 'C-18', 'funds');
    put(`value of category ${r[0]!.toLowerCase()}`, r[2]!, 'C-18', unitOf(h[2]!));
    put(`share of the equity funds in ${r[0]!.toLowerCase()}`, r[3]!, 'C-18', '%');
  });
  for (const [v, label] of strip('C-18', 'C-18 kpi strip')) if (/CMV/.test(label!)) put('value of the equity funds', v!, 'C-18 cards', unitOf(v!)); else if (/Categories/.test(label!)) put('categories of the equity funds', v!, 'C-18 cards', 'categories'); else if (/Funds/.test(label!)) put('number of equity funds', v!, 'C-18 cards', 'funds');
  for (const [k, v] of chart('C-18', /C-18 chart/)) out.push({ of: `value of category ${k.toLowerCase()}`, value: v, decimals: 2, unit: unitOf(text(wholeTable(d, 'C-18', /C-18 table/)!, 0, 2)), at: 'C-18 chart' });
  const kinds = (id: string, table: RegExp): void => { const n = wholeTable(d, id, table)?.rows.slice(1).filter((r) => r.cells[0]!.text !== 'Total').length ?? 0; if (n > 0) out.push({ of: 'categories of the equity funds', value: n, decimals: 0, unit: 'categories', at: `${id}, the rows` }); };
  kinds('C-18', /C-18 table/);
  kinds('C-45', /C-45 table/);
  let same = 0;
  each('C-45', /C-45 table/, (r, h) => {
    same += Number(r[1]);
    put(`funds in ${r[0]!.toLowerCase()}`, r[1]!, 'C-45', 'funds');
    put(`value of category ${r[0]!.toLowerCase()}`, r[3]!, 'C-45', unitOf(h[3]!));
    put(`share of the equity funds in ${r[0]!.toLowerCase()}`, r[4]!, 'C-45', '%');
  });
  if (same > 0) out.push({ of: 'number of equity funds', value: same, decimals: 0, unit: 'funds', at: 'C-45' });
  const risk = wholeTable(d, 'C-19', /C-19 table/)?.rows.slice(1).filter((r) => r.cells[1]!.text !== 'Benchmark') ?? [];
  if (risk.length > 0) out.push({ of: 'number of equity funds', value: risk.length, decimals: 0, unit: 'funds', at: 'C-19' });
  let quant = 0;
  each('C-20', /C-20 table/, (r) => { if (r[0] !== 'Total') { quant += Number(r[1]); put(`funds in ${r[0]!.toLowerCase()}`, r[1]!, 'C-20', 'funds'); } else put('number of mutual funds', r[1]!, 'C-20', 'funds'); });
  for (const [v, label] of strip('C-20', 'C-20 kpis kpi strip')) if (label === 'Funds') put('number of mutual funds', v!, 'C-20 cards', 'funds');
  if (quant > 0) out.push({ of: 'number of mutual funds', value: quant, decimals: 0, unit: 'funds', at: 'C-20, added up' });
  const pair = pagesOf(d, 'C-17:current')[0]?.s;
  if (pair) {
    const cells = pair.tables[0]!.rows.slice(1).flatMap((r, i) => r.cells.slice(1).map((c, j) => ({ i, j, p: printed(c.text) }))).filter((x) => x.i !== x.j && x.p);
    if (cells.length > 0) out.push({ of: 'highest overlap', value: Math.max(...cells.map((x) => x.p!.value)), decimals: 2, unit: '%', at: 'C-17 matrix' });
    const said = / at ([\d.]+%)/.exec(pair.shapes.find((x) => x.name === 'chrome footnote')?.text ?? '');
    if (said) put('highest overlap', said[1]!, 'C-17 footnote', '%');
  }
  const houses = chart('C-11', /C-11 chart/);
  for (const [k, v] of houses) out.push({ of: `fund house ${k.toLowerCase()}`, value: Number(v.toFixed(2)), decimals: 2, unit: '%', at: 'C-11' });
  if (houses.length > 0) out.push({ of: 'largest fund house', value: Number(Math.max(...houses.map((x) => x[1])).toFixed(2)), decimals: 2, unit: '%', at: 'C-11' });
  // looked through: equity, debt, cost, and the rows of the profile table on the same figures
  const equity = pagesOf(d, 'C-15:current')[0]?.s;
  const debt = pagesOf(d, 'C-16:current')[0]?.s;
  const caps = new Map(chart('C-15:current', /marketCap/));
  for (const [k, v] of caps) out.push({ of: `market cap ${k}`, value: Number(v.toFixed(2)), decimals: 2, unit: '%', at: 'C-15' });
  // CR-0076 (D528, D530): C-15 counts the cash of arbitrage funds among the equity, on a line of its own; a limit and a finding are read on the shares alone. Two
  // measures, so two names; C-15's lines carried over to the second are held against the slides that print it
  const cash = caps.get('Cash & Equivalents') ?? 0, ofHeld = cash > 0 ? ' of the shares held' : '';
  const alone15 = (of: string, v: number): void => { if (ofHeld && cash < 100) out.push({ of: `${of}${ofHeld}`, value: v / (1 - cash / 100), decimals: 2, unit: '%', at: `C-15 without its cash, ${Math.ceil(2 / (1 - cash / 100))} lines added up` }); };
  for (const [k, v] of caps) if (k !== 'Cash & Equivalents') alone15(`market cap ${k}`, v);
  const sector = chart('C-15:current', /sectors/)[0];
  if (sector) { out.push({ of: 'largest sector', value: Number(sector[1].toFixed(2)), decimals: 2, unit: '%', at: 'C-15' }); alone15('largest sector', sector[1]); }
  const stock = equity?.tables.find((t) => /companies/.test(t.name))?.rows[1];
  if (stock) { put('largest stock', stock.cells[1]!.text, 'C-15', '%'); alone15('largest stock', printed(stock.cells[1]!.text)!.value); }
  // each sector and stock by its name, so that the second and the third are held too
  for (const [k, v] of chart('C-15:current', /sectors/)) { out.push({ of: `sector ${k.toLowerCase()}`, value: Number(v.toFixed(2)), decimals: 2, unit: '%', at: 'C-15' }); if (k !== 'Cash & Equivalents') alone15(`sector ${k.toLowerCase()}`, v); }
  for (const r of equity?.tables.find((t) => /companies/.test(t.name))?.rows.slice(1) ?? []) put(`stock ${company(r.cells[0]!.text)}`, r.cells[1]!.text, 'C-15', '%');
  for (const [v, label] of strip('C-15:current', 'C-15 kpi strip')) put(/Unique/.test(label!) ? 'companies' : 'stock positions', v!, 'C-15 cards', 'stocks');
  const lines = equity?.tables.find((t) => /companies/.test(t.name))?.rows.slice(1, 11) ?? [];
  if (lines.length === 10) out.push({ of: 'ten largest stocks', value: lines.reduce((n, r) => n + printed(r.cells[1]!.text)!.value, 0), decimals: 2, unit: '%', at: 'C-15, ten lines added up' });
  for (const [v, label] of strip('C-16:current', 'C-16 kpi strip')) if (/Duration/.test(label!)) put('modified duration', v!, 'C-16', 'years'); else if (/YTM/.test(label!)) put('yield to maturity', v!, 'C-16', '%');
  const issuer = debt?.tables.find((t) => /issuers/.test(t.name))?.rows[1];
  if (issuer) put('largest issuer', issuer.cells[1]!.text, 'C-16', '%');
  for (const r of debt?.tables.find((t) => /issuers/.test(t.name))?.rows.slice(1) ?? []) put(`issuer ${company(r.cells[0]!.text)}`, r.cells[1]!.text, 'C-16', '%');
  const against = wholeTable(d, 'C-48', /debt\.issuers table/)?.rows.slice(1).filter((r) => !/^All issuers$|smaller issuers?$/.test(r.cells[0]!.text)) ?? [];
  if (against[0]) put('largest issuer', against[0].cells[1]!.text, 'C-48', '%');
  for (const r of against) put(`issuer ${company(r.cells[0]!.text)}`, r.cells[1]!.text, 'C-48', '%');
  const rows: ReadonlyArray<readonly [RegExp, string, string]> = [
    [/^Large Cap$/, `market cap Large Cap${ofHeld}`, '%'], [/^Mid Cap$/, `market cap Mid Cap${ofHeld}`, '%'], [/^Small Cap$/, `market cap Small Cap${ofHeld}`, '%'],
    [/^Modified duration/, 'modified duration', 'years'], [/^Single Issuer/, 'largest issuer', '%'], [/^Single Sector/, `largest sector${ofHeld}`, '%'],
    [/^Single Stock/, `largest stock${ofHeld}`, '%'], [/^Single AMC/, 'largest fund house', '%'], [/^Portfolio Cost$/, 'weighted cost', 'bps'],
  ];
  each('C-12', /C-12 table/, (r) => { for (const [re, of, u] of rows) if (re.test(r[2]!)) put(of, r[4]!, 'C-12', u); });
  for (const [v, label] of strip('C-25', 'C-25 kpis kpi strip')) if (/Weighted/.test(label!)) put('weighted cost', v!, 'C-25 cards', 'bps');
  each('C-25', /C-25 table/, (r, h) => { if (/^TOTAL/.test(r[0]!)) { put('weighted cost', r[4]!, 'C-25', 'bps'); put('portfolio value', r[1]!, 'C-25', unitOf(h[1]!)); } });
  // a fund's returns: the performance sheet, the proposed funds, and the category of Portfolio Quants that holds that fund alone
  const alone = new Map<string, string>();
  each('C-45', /C-45 table/, (r) => { if (r[1] === '1') alone.set(r[0]!, fund(r[2]!)); });
  for (const id of ['C-22', 'C-23']) for (const p of pagesOf(d, id)) for (const t of p.s.tables) {
    const h = t.rows[0]!.cells.map((c) => c.text);
    if (!/^(?:Instrument Name|Equity MF)$/.test(h[0]!) || !h.includes('10Y')) continue;
    for (const r of t.rows.slice(1)) for (const y of ['1Y', '3Y', '5Y']) if ((r.cells[1]?.text ?? '') !== '' && r.cells[1]!.text !== '-') put(`${y} return of ${fund(r.cells[0]!.text)}`, r.cells[h.indexOf(y)]!.text, id, '%');
  }
  each('C-20', /C-20 table/, (r, h) => { const f = alone.get(r[0]!); if (f) h.forEach((x, i) => { const y = /^([135]Y) \(%\)$/.exec(x)?.[1]; if (y) put(`${y} return of ${f}`, r[i]!, 'C-20', '%'); }); });
  // the snapshot (CR-0050): the cards, the rows by their headline, and the strip at the foot
  const shot = pagesOf(d, 'C-07')[0]?.s, shotText = (n: string): string => shot?.shapes.find((x) => x.name === n)?.text ?? '';
  const take = (t: string, re: RegExp, of: string, unit?: string): void => { const m = re.exec(t); if (m) put(of, m[1]!, 'C-07', unit ?? unitOf(m[1]!)); };
  for (const x of shot?.shapes ?? []) {
    const t = x.text, [figure, ...rest] = t.split('\n'), body = rest.join(' '), parts = figure!.split(' / ');
    if (/^C-07 card \d+$/.test(x.name)) {
      take(body, /now worth (\u20B9[\d.,]+ \w+)/, 'portfolio value');
      take(body, /(?:invested: |a gain of )(\u20B9[\d.,]+ \w+)/, 'gain');
      take(body, /(?:Cr|L) on (\u20B9[\d.,]+ \w+)/, 'invested');
      take(body, /The (\u20B9[\d.,]+ \w+) invested is/, 'invested');
      if (/^The yield to maturity of the debt/.test(body)) { put('yield to maturity', figure!, 'C-07', '%'); take(body, /modified duration of ([\d.]+) years/, 'modified duration', 'years'); }
      if (/^The value of the portfolio today/.test(body)) put('portfolio value', figure!, 'C-07', unitOf(figure!));
      const names = /^([A-Z][a-z]+(?:(?:, | and )[a-z]+)*?)(?: cap share of the equity| share of the value)?(?: today)?(?:\.|, with |, beside )/.exec(body)?.[1]?.split(/, | and /) ?? [];
      if (/cap share of the equity/.test(body)) names.forEach((n, i) => put(`market cap ${n.charAt(0).toUpperCase()}${n.slice(1)} Cap`, parts[i]!, 'C-07', '%'));
      else if (names.length === parts.length) names.forEach((n, i) => { const c = [...classes].find((k) => k.toLowerCase() === n.toLowerCase()); if (c) put(`share of ${c}`, parts[i]!, 'C-07', '%'); });
    }
    if (/^C-07 row \d+$/.test(x.name)) {
      const f = shotText(`${x.name} figure`).split('\n')[0]!;
      if (figure === 'One sector above its limit') { put(`largest sector${ofHeld}`, f, 'C-07', '%'); take(`${body} ${f}`, /([\d.]+%)$/, `sector ${/^(.+?) is over/.exec(body)![1]!.toLowerCase()}${ofHeld}`, '%'); }
      if (figure === 'One fund house above the cap') { put(`fund house ${/^(.+?) runs/.exec(body)![1]!.toLowerCase()}`, f, 'C-07', '%'); put('largest fund house', f, 'C-07', '%'); }
      if (figure === 'Funds that own the same shares') put('highest overlap', f, 'C-07', '%');
      if (figure === 'More funds than separate ideas') { put('number of equity funds', f, 'C-07', 'funds'); take(body, /behind the ([\d,]+) stock positions/, 'stock positions', 'stocks'); take(body, /^Only ([\d,]+) different companies/, 'companies', 'stocks'); }
    }
    if (/^C-07 measure \d+$/.test(x.name)) {
      const now = body.split(/\s+\u2192/)[0]!, of = ({ 'Value today': 'portfolio value', Value: 'portfolio value', 'Highest overlap': 'highest overlap', 'Largest fund house': 'largest fund house', 'Large cap share': 'market cap Large Cap', 'Large caps, of the shares held': 'market cap Large Cap of the shares held', 'Debt yield to maturity': 'yield to maturity', 'Debt modified duration, years': 'modified duration' } as Record<string, string>)[figure!];
      // the asset mix, where a class is outside its range (CR-0058)
      const kinds = figure!.replace(/ share of the value$/, '').split(/, | and /).map((n) => [...classes].find((k) => k.toLowerCase() === n.toLowerCase())), mix = now.split(' / ');
      if (kinds.length === mix.length) kinds.forEach((k, i) => { if (k) put(`share of ${k}`, mix[i]!, 'C-07', '%'); });
      if (of) put(of, now, 'C-07', of === 'modified duration' ? 'years' : /%$/.test(now) ? '%' : unitOf(now));
    }
  }
  // the observations: the figures of their sentences that a slide prints or a slide's lines add up to; the others are named in CR-0045
  const say = (re: RegExp, f: (m: RegExpExecArray) => void): void => { for (const p of pagesOf(d, 'C-44').flatMap((q) => (q.s.shapes.find((x) => x.name === 'C-44 text')?.text ?? '').split('\n')).map(unconnected)) { const m = re.exec(p); if (m) f(m); } };
  const says = (of: string, x: string, unit?: string): void => put(of, x, 'C-44', unit ?? unitOf(x));
  const M = '(\\u20B9[\\d.,]+ (?:Cr|L))';
  const N = '([\\d,]+)';
  say(new RegExp(`by approximately ${M}, against ${M} held in debt`), (m) => {
    says('a tenth of the equity', m[1]!);
    says('value of Debt', m[2]!);
    const e = out.find((x) => x.of === 'value of Equity' && x.at === 'C-08');
    if (e) out.push({ ...e, of: 'a tenth of the equity', value: e.value / 10, at: 'C-08, a tenth added up' });
  });
  say(/^Fund-house concentration exceeds policy limits\. [^,.]+ and [^,.]+ are each above the single-AMC cap of [\d.]+% and together account for ([\d.]+%)/, (m) => {
    says('the two largest fund houses', m[1]!, '%');
    const two = houses.map((x) => x[1]).sort((a, b) => b - a).slice(0, 2);
    if (two.length === 2) out.push({ of: 'the two largest fund houses', value: two[0]! + two[1]!, decimals: 2, unit: '%', at: 'C-11, 2 lines added up' });
  });
  say(new RegExp(`^(.+?) exceeds the limit for one scheme\\. It is ([\\d.]+%) of the portfolio \\(${M}\\)`), (m) => { says(`weight of ${fund(m[1]!)}`, m[2]!, '%'); says(`value of ${fund(m[1]!)}`, m[3]!); });
  say(/^(.+?) has underperformed its benchmark over more than one period\. It is ([\d.]+%) of the portfolio/, (m) => says(`weight of ${fund(m[1]!)}`, m[2]!, '%'));
  say(new RegExp(`^(.+?) is behind its (?:category peers|benchmark).*? It holds ${M}`), (m) => says(`value of ${fund(m[1]!)}`, m[2]!));
  say(/^Exposure to (.+?) is higher than any single position indicates\..* It is also ([\d.]+%) of the debt/, (m) => says(`issuer ${company(m[1]!)}`, m[2]!, '%'));
  say(new RegExp(`hold ${N} stock positions between them, but only ${N} different companies`), (m) => { says('stock positions', m[1]!, 'stocks'); says('companies', m[2]!, 'stocks'); });
  say(/^Fund count overstates the diversification achieved\. The (\d+) equity funds hold /, (m) => says('number of equity funds', m[1]!, 'funds'));
  say(new RegExp(`\\w+ of the funds \\(${M}\\) are all in ([^.]+)\\.`), (m) => says(`value of category ${m[2]!.toLowerCase()} fund`, m[1]!));
  say(new RegExp(`(?:None of the ${M} held in shares|The entire value of the direct shares, ${M}, is in)`), (m) => says('value of Equity / Direct Equity', (m[1] ?? m[2])!));
  say(/the (.+?), the largest issuer, is ([\d.]+%) of the debt/, (m) => says(`issuer ${company(m[1]!)}`, m[2]!, '%'));
  say(/equity is ([\d.]+%) of the portfolio.* and debt is ([\d.]+%)/, (m) => { says('equity with hybrid funds split', m[1]!, '%'); says('debt with hybrid funds split', m[2]!, '%'); });
  say(new RegExp(`It is (\\d+) bps a year above the ceiling of [\\d.]+%, on the ${M} whose fee`), (m) => { says('cost above the ceiling', m[1]!, 'bps'); says('value with a known fee', m[2]!); });
  each('C-12', /C-12 table/, (r) => {
    if (r[2] === 'Equity' || r[2] === 'Debt') put(`${r[2].toLowerCase()} with hybrid funds split`, r[4]!, 'C-12', '%');
    const over = /^\+([\d.]+) bps$/.exec(r[5] ?? '');
    if (r[2] === 'Portfolio Cost' && over) out.push({ of: 'cost above the ceiling', value: Math.round(Number(over[1])), decimals: 0, unit: 'bps', at: 'C-12' });
  });
  each('C-26', /allocation table/, (r) => { if (r[0] === 'Equity' || r[0] === 'Debt') put(`${r[0].toLowerCase()} with hybrid funds split`, r[1]!, 'C-26', '%'); });
  const fees = wholeTable(d, 'C-47', /cost\.lines table/);
  if (fees) put('value with a known fee', fees.rows.at(-1)!.cells[1]!.text, 'C-47', unitOf(text(fees, 0, 1)));
  // Allocation % of a member's class on the holdings, against the share in brackets beside it on the client slide
  const byClient = wholeTable(d, 'C-09', /C-09 table/);
  for (const p of holdings) for (const t of p.s.tables) for (const r of t.rows.slice(1)) {
    const name = r.cells[0]!.text;
    if (!classes.has(name) || r.cells[1]!.text !== '') continue;
    const who = p.s.shapes.find((x) => x.name === 'chrome title')!.text.replace(/ \(\d+\/\d+\)$/, '').replace(/^PORTFOLIO HOLDINGS:? ?/i, '');
    if (who === '') { put(`share of ${name}`, r.cells[6]!.text, 'C-21', '%'); continue; }
    const c = byClient?.rows[0]!.cells.findIndex((x) => x.text.toUpperCase() === who.toUpperCase()) ?? -1;
    const beside = c < 0 ? undefined : /\(([\d.]+%)\)/.exec(byClient!.rows.find((x) => x.cells[0]!.text === name)?.cells[c]!.text ?? '')?.[1];
    if (beside) { put(`share of ${name} of ${who.toLowerCase()}`, r.cells[6]!.text, 'C-21', '%'); put(`share of ${name} of ${who.toLowerCase()}`, beside, 'C-09', '%'); }
  }
  // the adviser's plan, fund by fund: Portfolio Actions, the proposed funds, the holding sheet
  const plan = wholeTable(d, 'C-27', /C-27 table/);
  if (plan) {
    const unit = unitOf(text(plan, 0, 2));
    const [bought, sold, at28] = [new Map<string, number>(), new Map<string, number>(), new Map<string, number>()];
    const more = (m: Map<string, number>, k: string, x: string): void => { const v = printed(x.split('\n')[0]!.split(' / ')[0]!); if (v && v.value !== 0) m.set(k, (m.get(k) ?? 0) + v.value); };
    for (const r of plan.rows.slice(1, -1).map((x) => x.cells.map((c) => c.text))) {
      if (/\d/.test(r[5]!)) more(bought, fund(r[4]!), r[5]!);
      if (/\d/.test(r[2]!)) more(sold, fund(r[1]!.split('\n')[0]!), r[2]!);
    }
    for (const [k, v] of bought) out.push({ of: `plan buys ${k}`, value: v, decimals: 2, unit, at: 'C-27' });
    for (const [k, v] of sold) out.push({ of: `plan sells ${k}`, value: v, decimals: 2, unit, at: 'C-27' });
    for (const p of pagesOf(d, 'C-23')) for (const t of p.s.tables) { const c = columnOf(t, /^Proposed/); if (c >= 0) for (const r of t.rows.slice(1)) if (/\d/.test(r.cells[c]!.text)) put(`plan buys ${fund(r.cells[0]!.text)}`, r.cells[c]!.text, 'C-23', unitOf(r.cells[c]!.text) || unitOf(text(t, 0, c))); }
    for (const r of wholeTable(d, 'C-28', /C-28 table/)?.rows.slice(1) ?? []) if (r.cells[1]!.text !== 'Grand Total' && !r.cells[1]!.runs.some((x) => x.bold)) more(at28, fund(r.cells[1]!.text), r.cells[5]!.text);
    for (const [k, v] of at28) out.push({ of: `plan ${v > 0 ? 'buys' : 'sells'} ${k}`, value: Math.abs(v), decimals: 2, unit, at: 'C-28' });
  }
  // the plan: the same values before it, and the same mix after it as on the proposed slides
  each('C-28', /C-28 table/, (r) => { if (r[1] === 'Grand Total') { put('invested', r[2]!, 'C-28', unit21); put('portfolio value', r[3]!, 'C-28', unit21); } });
  for (const [table, of, slide, name] of [['mcap', 'market cap', 'C-15', /marketCap/], ['sectors', 'sector', 'C-15', /sectors/], ['ratings', 'rating', 'C-16', /ratings/]] as const) {
    for (const [col, view] of [[1, 'current'], [2, 'post']] as const) {
      const of2 = (k: string): string => `${view} ${of} ${k}`;
      for (const [k, v] of chart(`${slide}:${view}`, name)) out.push({ of: of2(k.replace(/ \(each under 2%\)$/, ' under 2%').replace(/ - -?[\d.]+%$/, '')) /* CR-0054: the ring's legend carries the share */, value: Number(v.toFixed(2)), decimals: 2, unit: '%', at: `${slide} ${view}` });
      each('C-29', new RegExp(`rb-impact-${table} `), (r) => put(of2(r[0]!), r[col]!, 'C-29', '%'));
    }
  }
  return out.map((f) => ({ ...f, value: Number(f.value.toFixed(4)) }));
}

/** What the slides say differently: the value beyond the rounding of the coarser print, the unit, the decimals. */
export function disagreements(facts: readonly Fact[]): Array<{ kind: 'value' | 'unit' | 'decimals'; text: string }> {
  const by = new Map<string, Fact[]>();
  for (const f of facts) by.set(f.of, [...(by.get(f.of) ?? []), f]);
  const out: Array<{ kind: 'value' | 'unit' | 'decimals'; text: string }> = [];
  const say = (f: Fact): string => `${f.value.toFixed(f.decimals)} ${f.unit} on ${f.at}`;
  for (const [of, fs] of by) {
    const a = fs[0]!;
    for (const b of fs.slice(1)) {
      const scale = (f: Fact): number => (f.unit === 'Crore' ? 100 : 1); // to Lakh
      const half = (f: Fact): number => 0.5 * 10 ** -f.decimals * scale(f) * Math.max(1, Number(/(\d+) (?:lines|ten)/.exec(f.at)?.[1] ?? (/ten lines/.test(f.at) ? 10 : 1)));
      const exact = a.decimals === b.decimals && a.unit === b.unit && half(a) === half(b) && !/added up/.test(a.at + b.at);
      if (Math.abs(a.value * scale(a) - b.value * scale(b)) > (exact ? 0 : half(a) + half(b)) + 1e-6) out.push({ kind: 'value', text: `${of}: ${say(a)}, ${say(b)}` });
      // CR-0048 (D356): the Cost Efficiency slide is in Lakh, its values too, beside slides in Crore: the same amount, compared above
      // across the two units to the printed precision; there the unit alone is no finding.
      if (a.unit !== b.unit && (a.at === 'C-47') !== (b.at === 'C-47') && [a.unit, b.unit].every((u) => u === 'Crore' || u === 'Lakh')) continue;
      if (a.unit !== b.unit) out.push({ kind: 'unit', text: `${of}: ${say(a)}, ${say(b)}` });
      else if (a.decimals !== b.decimals) out.push({ kind: 'decimals', text: `${of}: ${say(a)}, ${say(b)}` });
    }
  }
  return out;
}

/** Printed totals that are not the sum of their printed parts, each part and the total rounded to its own last digit. */
export function totalFindings(d: Deck): { checked: number; wrong: string[] } {
  const wrong: string[] = [];
  let checked = 0;
  const hold = (at: string, parts: readonly string[], total: string): void => {
    const ps = parts.map(printed).filter((x) => x !== null);
    const t = printed(total);
    if (ps.length === 0 || !t) return;
    checked++;
    const room = 0.5 * (ps.reduce((n, p) => n + 10 ** -p.decimals, 0) + 10 ** -t.decimals) + 1e-6;
    const sum = ps.reduce((n, p) => n + p.value, 0);
    if (Math.abs(sum - t.value) > room) wrong.push(`${at}: the parts make ${sum.toFixed(t.decimals)}, the total says ${total}`);
  };
  const col = (rows: Table['rows'], c: number): string[] => rows.map((r) => r.cells[c]!.text.replace(/ \(.*$/, ''));
  /** Classes and their products under a grand total: the classes make the total, the products their class. */
  const nested = (t: Table, at: string, cols: readonly number[], name = 0, head = (r: Table['rows'][number]): boolean => r.cells[name]!.runs.some((x) => x.bold)): void => {
    const rows = t.rows.slice(1).filter((r) => !/^%/.test(r.cells[name]!.text));
    const total = rows.find((r) => r.cells[name]!.text === 'Grand Total');
    const body = rows.filter((r) => r.cells[name]!.text !== 'Grand Total');
    const heads = body.filter(head);
    for (const c of cols) {
      if (total) hold(`${at} ${text(t, 0, c).replace(/\n/g, ' ')}`, col(heads, c), text({ ...t, rows: [total] }, 0, c));
      heads.forEach((h, i) => { const from = body.indexOf(h) + 1; const to = heads[i + 1] ? body.indexOf(heads[i + 1]!) : body.length; if (to > from) hold(`${at} ${h.cells[name]!.text}`, col(body.slice(from, to), c), col([h], c)[0]!); });
    }
  };
  const flat = (id: string, table: RegExp, total: RegExp, cols: readonly number[]): void => {
    const t = wholeTable(d, id, table);
    const row = t?.rows.slice(1).findLast((r) => total.test(r.cells[0]!.text));
    if (!t || !row) return;
    for (const c of cols) hold(`${id} ${text(t, 0, c).replace(/\n/g, ' ')}`, col(t.rows.slice(1).filter((r) => !total.test(r.cells[0]!.text) && !/Subtotal$/.test(r.cells[0]!.text)), c), col([row], c)[0]!);
  };
  const c08 = wholeTable(d, 'C-08', /C-08 table/);
  if (c08) nested(c08, 'C-08', [1, 2, 3]);
  for (const id of ['C-09', 'C-10']) {
    const t = wholeTable(d, id, new RegExp(`${id} table`));
    if (!t) continue;
    const n = t.rows[0]!.cells.length;
    nested(t, id, Array.from({ length: n - 1 }, (_x, i) => i + 1));
    for (const r of t.rows.slice(1)) hold(`${id} ${r.cells[0]!.text} across`, r.cells.slice(1, -1).map((c) => c.text.replace(/ \(.*$/, '')), r.cells.at(-1)!.text.replace(/ \(.*$/, ''));
  }
  flat('C-18', /C-18 table/, /^Total$/, [1, 2, 3]);
  flat('C-20', /C-20 table/, /^Total$/, [1, 2]);
  flat('C-25', /C-25 table/, /^TOTAL/, [1, 2, 4]);
  flat('C-49', /alternates\.lines table/, /^All /, [1]);
  // CR-0052: the weighted analytics: the classes and the categories under them, and every line of the fund table
  for (const id of ['C-54', 'C-54:pre', 'C-54:post'].filter((x) => d.ofSlide.includes(x))) {
    const t = wholeTable(d, id, /categories table/);
    if (!t) continue;
    const rows = t.rows.slice(1).map((r) => ({ c: r.cells.map((x) => x.text), head: r.cells[0]!.runs.some((x) => x.bold) }));
    const eq = rows.findIndex((r) => r.c[0] === 'Equity');
    for (const c of [2, 3]) {
      hold(`${id} classes ${c}`, rows.slice(0, -1).filter((r) => r.head).map((r) => r.c[c]!), rows.at(-1)!.c[c]!);
      if (eq >= 0) { const end = rows.findIndex((r, i) => i > eq && r.head); hold(`${id} equity ${c}`, rows.slice(eq + 1, end).map((r) => r.c[c]!), rows[eq]!.c[c]!); }
    }
    const lines = pagesOf(d, id).flatMap((p) => p.s.tables.filter((x) => /funds table/.test(x.name)).flatMap((x) => x.rows.slice(1).map((r) => r.cells.map((y) => y.text))));
    hold(`${id} funds`, lines.slice(0, -1).map((r) => r[1]!), lines.at(-1)![1]!);
  }
  const cost = wholeTable(d, 'C-47', /cost\.lines table/);
  // a fee starts with its sign or its number, whatever its unit; a mark such as "[c]" is no fee
  const fee = cost ? columnOf(cost, /^Fee/) : -1;
  if (cost && fee >= 0) hold('C-47 fee a year', cost.rows.slice(1, -1).map((r) => r.cells[fee]!.text).filter((x) => /^(?:\u20B9|Rs\.?)?\s*-?\d/.test(x)), cost.rows.at(-1)!.cells[fee]!.text);
  // each member's holdings: a holding has a purchase date, a class or product has none
  const members = new Map<string, Table[]>();
  for (const p of pagesOf(d, 'C-21')) { const who = p.s.shapes.find((x) => x.name === 'chrome title')!.text.replace(/ \(\d+\/\d+\)$/, ''); members.set(who, [...(members.get(who) ?? []), ...p.s.tables]); }
  for (const [who, ts] of members) {
    const rows = ts.flatMap((t) => t.rows.slice(1));
    const total = rows.find((r) => r.cells[0]!.text === 'Grand Total')!;
    for (const c of [3, 4, 5, 6]) hold(`C-21 ${who} ${text(ts[0]!, 0, c).replace(/\n/g, ' ')}`, col(rows.filter((r) => r.cells[1]!.text !== ''), c), total.cells[c]!.text);
    // Allocation %: each line's value over the member's total, within the rounding of the two values and of the share
    const whole = printed(total.cells[4]!.text)!.value;
    for (const r of rows) {
      const [v, share] = [printed(r.cells[4]!.text), printed(r.cells[6]!.text)];
      if (!v || !share || r === total || whole === 0) continue;
      checked++;
      const made = (v.value / whole) * 100;
      if (Math.abs(made - share.value) > 0.005 + (0.5 * (1 + v.value / whole)) / whole + 1e-6) wrong.push(`C-21 ${who} ${r.cells[0]!.text}: ${v.value.toFixed(2)} of ${whole.toFixed(2)} is ${made.toFixed(2)}%, the slide says ${share.value.toFixed(2)}%`);
    }
  }
  const sheet = wholeTable(d, 'C-28', /C-28 table/);
  if (sheet) {
    const lines = sheet.rows.slice(1).filter((r) => r.cells[1]!.text !== 'Grand Total' && !r.cells[1]!.runs.some((x) => x.bold));
    for (const c of [2, 3, 4, 5, 6, 7]) hold(`C-28 ${text(sheet, 0, c).replace(/\n/g, ' ')}`, col(lines, c), sheet.rows.at(-1)!.cells[c]!.text);
  }
  // the adviser's plan: what leaves the holdings, what is bought, and the two totals under them
  const actions = wholeTable(d, 'C-27', /C-27 table/);
  if (actions) {
    const last = actions.rows.at(-1)!.cells.map((c) => c.text);
    const lines = actions.rows.slice(1, -1).map((r) => r.cells.map((c) => c.text));
    const first = (x: string): string => x.split('\n')[0]!.split(' / ')[0]!;
    hold('C-27 being rebalanced', lines.map((r) => first(r[2]!)).filter((x) => /\d/.test(x)), last[2]!);
    hold('C-27 for redeployment', lines.map((r) => first(r[5]!)).filter((x) => /\d/.test(x)), last[5]!);
    const left = /Balance: (-?[\d.,]+)/.exec(last[3]!)?.[1];
    if (left) hold('C-27 unallocated balance', [last[2]!, `-${last[5]!}`], left);
  }
  const issuers = wholeTable(d, 'C-48', /debt\.issuers table/);
  if (issuers) hold('C-48 all issuers', col(issuers.rows.slice(1, -1), 1), issuers.rows.at(-1)!.cells[1]!.text);
  // The stocks and issuers of C-29 print their largest lines only, as its footnote says: no total to hold.
  for (const name of ['mcap', 'sectors', 'ratings', 'dsectors']) for (const c of [1, 2]) {
    const t = wholeTable(d, 'C-29', new RegExp(`rb-impact-${name} `));
    if (t) hold(`C-29 ${name} ${text(t, 0, c)}`, col(t.rows.slice(1), c), '100.00');
  }
  for (const [i, s] of d.inv.slides.entries()) for (const c of s.charts) if (/pie|doughnut/i.test(c.type ?? '')) hold(`${d.ofSlide[i]} ${c.name}`, c.values.map((v) => v.toFixed(2)), '100.00');
  return { checked, wrong };
}

// ---------------------------------------------------------------------------------------------------------------
// Sentences that may not stand on a deck, in more than one wording. A wording none of these words fits is not seen.

/** Advice to take new money, or the money released, to other fund houses. */
export const saysOtherHouses = (words: string): boolean => /\b(?:new money|fresh (?:money|purchases?|inflows?)|redeploy\w*|invest(?:ments?)?|instalments?|purchases?)\b[^.\n]{0,60}\b(?:other|different) (?:quality |fund )*(?:houses|AMCs)\b/i.test(words);
/** Government paper not read against the single-issuer limit: by its own line of the issuers' table, or in a sentence. */
export const sovereignApart = (rows: readonly string[][], words: string): boolean =>
  rows.some((r) => r.length === 4 && /^(?:Government of India|Treasury Bills?)\b/i.test(r[0]!) && !/^(?:within|above|at)\b/i.test(r[3]!)) || /\b(?:sovereign|government (?:paper|bonds?))\b[^.\n]{0,40}\bnot (?:read|counted|judged|tested|held) /i.test(words);
/** A REIT or an InvIT among the lines that are no issuer: a line with a note where an issuer has its share. */
export const unitsApart = (rows: readonly string[][]): boolean => rows.some((r) => /\b(?:REITs?|InvITs?|Infra(?:structure)? Trust)\b/i.test(r[0]!) && !/^[\d.]+%$/.test(r[1] ?? ''));
