// Where a metric of app/src/metrics/metrics.ts is stated in a line of text (a paragraph, a table row as "cell | cell", a tile),
// read back from what a user sees: the deck, the workbook and the screens of either dashboard. Test code only.

import { slideInventory } from './slide-inventory.ts';
import { loadPptxGenJS } from './pptxgenjs.ts';
import { readXlsx, sheetTable } from './xlsx-read.ts';
import type { Line } from './screen-text.ts';
import type { MetricId } from '../../app/src/metrics/metrics.ts';

export type Statement = { metric: MetricId; place: string; printed: string; text: string };

const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const N = String.raw`(\d[\d,]*(?:\.\d+)?)`;
const COUNT = `(\\d[\\d,]*|${WORDS.join('|')})`;

/** Each pattern's first group is the figure. A pattern names the metric's own words, so another figure of the same unit (one
 * scheme's 10% limit, one fund's cost) is never read as it. */
const STATED: Readonly<Record<MetricId, readonly RegExp[]>> = {
  fundHouseCap: [
    new RegExp(`${N}% (?:per-AMC|per-house|house) cap`, 'gi'), new RegExp(`\\b(?:above the|marks the|toward the) ${N}% cap`, 'gi'), new RegExp(`mutual fund (?:book|money)\\b[^.]*?[^]*?(?:against a|above its) ${N}% cap`, 'gi'),
    /Single AMC exposure \| 0-(\d+(?:\.\d+)?)%/g, /Cap for one fund house \(IPS profile\) \|(?: \|)* ([\d.]+)/g,
  ],
  largestFundHouse: [/Single AMC exposure \| [^|]*\| ([\d.]+)%/g, new RegExp(`the largest fund house is [^,.]*(?:\\.[^,]*)?, ${N}% of the mutual fund book`, 'g')],
  portfolioCost: [
    new RegExp(`costs ${N} basis points a year on (?:its|the)`, 'g'), new RegExp(`the portfolio's ${N} basis points a year`, 'g'), /Portfolio Cost \| Portfolio Cost \| [^|]*\| ([\d.]+) bps/g,
    /(?:PORTFOLIO|TOTAL) WEIGHTED AVG COST(?: \(COVERS [\d.]+% OF THE VALUE\))? \|[^|]*\|[^|]*\|(?:[^|]*\|)* ?([\d.]+)(?: bps)?$/g, /^Weighted Avg Cost(?: \(bps\))? \| ([\d.]+)/g, /^([\d.]+) bps$/g, /Cost of the portfolio \(IPS table, Portfolio Cost row\) \|(?:[^|]*\|)*? ([\d.]+) \|/g,
  ],
  stockPositions: [new RegExp(`${N} stock positions`, 'g'), new RegExp(`(?:Total Number of Stocks|^Stock positions[^|]*?) ?[|:] ${N}`, 'g'), new RegExp(`counts twice\\): ${N};`, 'g'), /Stock positions in the equity looked through \|(?:[^|]*\|)*? (\d+) \|/g],
  distinctCompanies: [new RegExp(`(?:resolve to|come to|come down to|are in|but only|Only) ${N} (?:different )?compan`, 'g'), /Different companies in the equity looked through \|(?:[^|]*\|)*? (\d+) \|/g, new RegExp(`(?:Total Unique Number of Stocks|Different companies|Unique companies)(?: \\||:) ${N}`, 'gi')],
  fundPairs: [new RegExp(`funds form ${COUNT} pairs?`, 'g'), new RegExp(`of (?:the|their) ${COUNT} (?:fund )?pairs`, 'gi'), new RegExp(`of ${COUNT} pairs among the \\d+ selected`, 'g')],
  debtDuration: [new RegExp(`modified duration of ${N} years`, 'g'), new RegExp(`^Modified duration in years \\([^)]*\\) \\| ${N}`, 'g'), /Modified duration \(years\) \| [^|]*\| ([\d.]+) yrs/g],
  equityShare: [new RegExp(`(?:holds|with) ${N}%(?: in)? equity`, 'g'), new RegExp(`^Equity is ${N}% of the portfolio`, 'g'), new RegExp(`^\\d+\\. Equity is ${N}% of the portfolio`, 'g')],
  debtYield: [new RegExp(`yield to maturity of ${N}%`, 'g'), new RegExp(`^Yield to maturity \\([^)]*\\) \\| ${N}%`, 'g')],
};

const figure = (s: string): string => { const i = WORDS.indexOf(s.toLowerCase()); return i < 0 ? s.replace(/,/g, '') : String(i); };

export function statementsOf(lines: readonly Line[]): Statement[] {
  const out: Statement[] = [];
  for (const { place, text } of lines) {
    for (const [metric, res] of Object.entries(STATED) as Array<[MetricId, readonly RegExp[]]>) {
      const seen = new Set<string>();
      for (const re of res) for (const m of text.matchAll(re)) { const printed = figure(m[1]!); if (!seen.has(printed)) { seen.add(printed); out.push({ metric, place, printed, text: text.slice(0, 200) }); } }
    }
  }
  return out;
}

/** A printed figure states a value when it is the value at the number of decimals printed. */
export const states = (printed: string, value: number): boolean => { const dp = /\.(\d+)/.exec(printed)?.[1]!.length ?? 0; return Math.abs(Number(printed) - value) <= 0.5 * 10 ** -dp + 1e-9; };

type Keyed = { key: string; value: string; place: string };
const dp2 = (s: string | undefined): string => { const x = Number((s ?? '').replace(/%$/, '')); return s && Number.isFinite(x) ? x.toFixed(2) : 'NA'; };

/** The XIRR of each scope and of each asset class of a client, from the client sheets and slides' Grand Total and asset rows, the
 * Fund IRR sheet and the Analytics screen: 'NA' when none is printed. An average by market value (CR-0085) is not this figure and
 * reads 'NA' too: the current dashboard's sheet marks the row's name, "Equity*", the new one's says so in words in its Note column (CR-0086). */
export function totalsStated(lines: readonly Line[]): Keyed[] {
  const out: Keyed[] = [];
  let client = '';
  for (const { place, text } of lines) {
    const c = text.split(' | ').map((x) => x.trim());
    if (place === 'sheet Fund IRR' || (/^screen/.test(place) && /^(?:Portfolio|Client|Asset class) \| /.test(text) && c.length >= 6)) {
      const tree = c[1] === 'Tree' && c[0] === 'Family', live = place === 'sheet Fund IRR' && /^(?:Total Portfolio|Client|Asset)$/.test(c[0]!);
      if (place === 'sheet Fund IRR' && !tree && !live) continue;
      const [level, name, x] = tree ? [c[2]!, c[3]!, c[4]] : live ? [c[0]!, c[1]!, c[3]] : [c[0]!, c[1]!, c[2]];
      if (/^(?:Portfolio|Total Portfolio)$/.test(level) && name === 'Total Portfolio') { client = ''; out.push({ key: 'family', value: dp2(x), place }); }
      else if (level === 'Client') { client = name; if (tree || live) out.push({ key: client, value: dp2(x), place }); }
      else if (/^Asset/.test(level) && client && (tree || live)) out.push({ key: `${client}, ${name}`, value: dp2(x), place });
      else if (/^screen/.test(place) && level === 'Client') out.push({ key: name, value: dp2(x), place });
      continue;
    }
    const sheet = /^sheet (Sample Client \w)$/.exec(place);
    if (!sheet) continue;
    // the new sheet: "Asset class | Equity | ..." and "Grand Total | Grand Total | ...", its XIRR in the 14th column; the live one its 8th
    if (c[0] === 'Asset class' || (c[0] === 'Grand Total' && c[1] === 'Grand Total')) out.push({ key: c[0] === 'Asset class' ? `${sheet[1]}, ${c[1]}` : sheet[1]!, value: /(?:^|; )(?:Average|XIRR is an average) weighted/.test(c[2]!) ? 'NA' : dp2(c[13]), place });
    else if (/^(?:Equity|Debt|Hybrid|Grand Total)$/.test(c[0]!) && c[1] === '' && c.length <= 9) out.push({ key: c[0] === 'Grand Total' ? sheet[1]! : `${sheet[1]}, ${c[0]}`, value: dp2(c[7]), place });
  }
  return out;
}

const plainFund = (s: string): string => s.replace(/^.*?(?:e\.g\. |Evidence: |; |\), |• )/, '').replace(/-Reg\(G\)$|\(G\)$|\(G\)-Direct Plan$/, '').replace(/ Fund$/, '').trim();
/** The index a fund's return is set against, and the gap in basis points, from the findings, the SWOT and the tracking table. */
export function benchmarksStated(lines: readonly Line[]): Array<Keyed & { kind: 'index' | 'gap' | 'behind' }> {
  const out: Array<Keyed & { kind: 'index' | 'gap' | 'behind' }> = [];
  const add = (fund: string, period: string, index: string, gap: number | null, place: string): void => {
    out.push({ kind: 'index', key: plainFund(fund), value: index.toLowerCase().replace(/\btri\b|[^a-z0-9]/g, ''), place });
    if (gap !== null) out.push({ kind: 'gap', key: `${plainFund(fund)} ${period}`, value: String(gap), place });
  };
  const bp = (a: string, b: string): number => Math.round((Number(a) - Number(b)) * 100);
  for (const { place, text } of lines) {
    for (const m of text.matchAll(/([A-Z][^:;•]*?) ([135]Y): (-?[\d.]+)% against (.+?) (-?[\d.]+)%,/g)) add(m[1]!, m[2]!, m[4]!, bp(m[3]!, m[5]!), place);
    const over = /trailing ([135])-year/.exec(text)?.[1];
    const behind = /(\d+) (?:active )?funds? (?:are|is) behind (?:their|its) category benchmark/.exec(text)?.[1];
    if (over && behind) out.push({ kind: 'behind', key: `behind ${over}Y`, value: behind, place });
    for (const m of text.matchAll(/(?:e\.g\. |\), )(.+?) \((-?[\d.]+)% vs (.+?) (-?[\d.]+)%(?=\))/g)) add(m[1]!, `${over ?? '?'}Y`, m[3]!, over ? bp(m[2]!, m[4]!) : null, place);
    const t = /^(.+?) \| [\d.]+ \| ([^|]+ - TRI) \| (-?\d+) \| (-?\d+) \| /.exec(text);
    if (t) { add(t[1]!, '1Y', t[2]!, Number(t[3]), place); add(t[1]!, '3Y', t[2]!, Number(t[4]), place); }
  }
  return out;
}

/** The average of each category's active funds, metric by metric, and the number of funds behind it: from the average row of the
 * screen and of the slides, and from the rebalancing sentences that quote it. */
export function averagesStated(lines: readonly Line[]): Keyed[] {
  const out: Keyed[] = [];
  const COLS = { screen: ['beta', 'sd', 'alpha', 'sortino', 'sharpe', 'corr', 'ir', 'dc', 'r3y'], slide: ['beta', 'sd', 'alpha', 'sortino', 'sharpe', 'dc', 'r3y'] };
  for (const { place, text } of lines) {
    const row = /Universe Avg \|?\s*\(((?:\d+ active|no active) (.+?) funds?(?:; [^)]*)?)\)/.exec(text);
    if (row) {
      const c = text.slice(row.index + row[0].length).split('|').map((x) => x.trim()).filter((x) => /^(?:—|-?[\d.]+%?)$/.test(x)).slice(2);
      const cols = c.length >= 9 ? COLS.screen : COLS.slide;
      out.push({ key: `${row[2]} count`, value: row[1]!, place });
      cols.forEach((m, i) => out.push({ key: `${row[2]} ${m}`, value: c[i] ?? 'missing', place }));
    }
    for (const m of text.matchAll(/Sharpe -?[\d.]+ vs (.+?) universe average (-?[\d.]+)/g)) out.push({ key: `${m[1]} sharpe`, value: m[2]!, place });
  }
  return out;
}

/** The portfolio's cost in basis points (to a whole one) and in rupees a year, or 'NA', in each place that has a line for it. */
export function costStated(lines: readonly Line[]): Array<Keyed & { unit: 'bps' | 'rupees' }> {
  const out: Array<Keyed & { unit: 'bps' | 'rupees' }> = [];
  for (const { place, text } of lines) {
    const c = text.split('|').map((x) => x.trim());
    const bps = (key: string, s: string | undefined): void => { const x = Number((s ?? '').replace(/ bps$/, '').replace(/,/g, '')); out.push({ unit: 'bps', key, value: s && /\d/.test(s) && Number.isFinite(x) ? String(Math.round(x)) : 'NA', place }); };
    const ips = c.findIndex((x, i) => x === 'Portfolio Cost' && c[i + 1] === 'Portfolio Cost');
    if (ips >= 0 && /^Max/.test(c[ips + 2] ?? '')) bps('IPS Portfolio Cost', c[ips + 3]);
    if (/^(?:PORTFOLIO|TOTAL) WEIGHTED AVG COST(?: \(COVERS [\d.]+% OF THE VALUE\))?$/.test(c[0]!)) bps('TOTAL WEIGHTED AVG COST', c.filter((x) => x !== '').at(-1));
    const spent = /costs ([\d.,]+) basis points a year on (?:its|the)/.exec(text);
    if (spent) bps('the sentence', spent[1]);
    // the disclosed cost of the funds is the portfolio cost where no PMS or AIF fee is assumed
    const disclosed = /Disclosed fund costs come to about [^,]*(?:,\d+)* a year on the funds priced, ([\d,]+) basis points of the value priced\./.exec(text);
    if (disclosed) bps('the disclosed cost', disclosed[1]);
    const rs = c.find((x) => /^Rs [\d,.]+( (?:Cr|lakh))?$/.test(x));
    if (/^Portfolio cost \(the IPS Portfolio Cost row\)$/.test(c[0]!) && rs) out.push({ unit: 'rupees', key: 'the cost page', value: rs, place });
  }
  return out;
}

/** Each paragraph, table row and tile of a deck, with its slide's number and title. */
export async function deckLines(bytes: Uint8Array): Promise<Line[]> {
  const inv = await slideInventory(bytes, loadPptxGenJS().JSZip as never);
  return inv.slides.flatMap((s) => {
    const texts = s.shapes.filter((x) => x.kind === 'shape' && x.text.trim()).map((x) => x.text.trim());
    const place = `slide ${s.index}: ${(texts[0] ?? '').split('\n')[0]!.slice(0, 60)}`;
    const cost = /PORTFOLIO COST/i.test(place);
    const tiles = texts.flatMap((t, i) => (i + 1 < texts.length && /^[\d,.]+%?$/.test(t) ? [`${texts[i + 1]!} | ${t}`] : []));
    return [...texts.flatMap((t) => t.split('\n')).filter((t) => cost || !/^[\d.]+ bps$/.test(t)), ...tiles, ...s.tables.flatMap((t) => t.rows.map((r) => r.cells.map((c) => c.text.trim()).join(' | ')))].map((text) => ({ place, text }));
  });
}

export const bookLines = (bytes: Uint8Array): Line[] => readXlsx(bytes).sheets.filter((s) => !/^(_manifest|Audit Log)$/.test(s.name))
  .flatMap((s) => sheetTable(s).map((r) => ({ place: `sheet ${s.name}`, text: r.map((c) => (c === null || c === undefined ? '' : String(c))).join(' | ') })));
