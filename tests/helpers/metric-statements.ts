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
    /(?:PORTFOLIO|TOTAL) WEIGHTED AVG COST \|[^|]*\|[^|]*\|(?:[^|]*\|)* ?([\d.]+)(?: bps)?$/g, /^Weighted Avg Cost(?: \(bps\))? \| ([\d.]+)/g, /^([\d.]+) bps$/g, /Cost of the portfolio \(IPS table, Portfolio Cost row\) \|(?:[^|]*\|)*? ([\d.]+) \|/g,
  ],
  stockPositions: [new RegExp(`${N} stock positions`, 'g'), new RegExp(`(?:Total Number of Stocks|^Stock positions[^|]*?) ?[|:] ${N}`, 'g'), new RegExp(`counts twice\\): ${N};`, 'g'), /Stock positions in the equity looked through \|(?:[^|]*\|)*? (\d+) \|/g],
  distinctCompanies: [new RegExp(`(?:resolve to|come to|are in) ${N} compan`, 'g'), /Different companies in the equity looked through \|(?:[^|]*\|)*? (\d+) \|/g, new RegExp(`(?:Total Unique Number of Stocks|Different companies|Unique companies)(?: \\||:) ${N}`, 'gi')],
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
