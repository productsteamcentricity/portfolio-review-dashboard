// CR-0055: the checks of the Cost Efficiency slide (C-47), read from the slide's own objects: its tiles, chart, table and first line say
// the same figures to the printed digit, the table adds up, and (where given) the workbook's Cost Efficiency sheet has the same fees.

import type { Slide } from './slide-inventory.ts';

export type CostSheet = { /** Fee a year in rupees and value in Crore by the holding's printed name; the total under "total". */ fees: ReadonlyArray<{ name: string; valueCr: number; rupees: number | null }>; total: { valueCr: number; rupees: number } };
const num = (t: string): number => Number(t.replace(/[^\d.-]/g, ''));
const paise = (v: number): number => Math.round(v * 100);
export const C47_TABLE = 'C-47 cost.lines table';
export const tilesOf = (s: Slide): string[] => s.tables.find((t) => /kpi strip/.test(t.name))!.rows.flatMap((r) => r.cells.map((c) => c.text)).filter((t) => t !== '');
export const linesOf = (s: Slide): string[][] => s.tables.find((t) => t.name === C47_TABLE)!.rows.slice(1).map((r) => r.cells.map((c) => c.text));
export const textNamed = (s: Slide, name: string): string => s.shapes.find((x) => x.name === name)?.text ?? '';

export function costSlideFaults(s: Slide, sheet?: CostSheet): string[] {
  const out: string[] = [];
  const say = (ok: boolean, what: string): void => { if (!ok) out.push(what); };
  const rows = linesOf(s), total = rows.at(-1)!, parts = rows.slice(0, -1);
  const fees = parts.filter((r) => !/^Holdings with no fund fee /.test(r[0]!));
  const others = fees.filter((r) => /^All other holdings \(\d+\)$/.test(r[0]!)), own = fees.filter((r) => !others.includes(r));
  for (const [c, what] of [[1, 'values'], [3, 'fees']] as const) say(parts.reduce((t, r) => t + paise(num(r[c]!)), 0) === paise(num(total[c]!)), `the ${what} do not add up to the total`);
  say(own.length <= 5 && others.length <= 1 && (others.length === 0 || own.length === 5), 'five fees and one line for the others');
  say(own.every((r, i) => i === 0 || num(own[i - 1]![3]!) >= num(r[3]!) - 0.02001), 'the fees are not from the largest');
  const chart = s.charts[0];
  say(s.charts.length === 1 && chart!.type === 'barChart', 'one native bar chart');
  if (chart) {
    say(JSON.stringify(chart.values.map((v) => paise(Number(v)))) === JSON.stringify(fees.map((r) => paise(num(r[3]!)))), 'the bars are not the table\'s fees');
    say(chart.categories.length === fees.length && chart.categories.every((c, i) => c.endsWith(`, ${fees[i]![2]!.replace(/ \(assumed\)$/, '')}`)), 'the bars\' ratios are not the table\'s');
  }
  const tiles = tilesOf(s), tile = (re: RegExp): string | undefined => tiles.find((t) => re.test(t))?.split('\n')[0];
  say(paise(num(tile(/Total cost a year/) ?? 'x')) === paise(num(total[3]!)), 'the cost tile is not the table\'s total');
  say(num(tile(/Cost a year[;,]/) ?? 'x') === num(total[2]!), 'the ratio tile is not the table\'s');
  const both = tile(/isclosed/)?.split(' + ').map(num) ?? [];
  say(both.length > 0 && both.reduce((t, v) => t + paise(v), 0) === paise(num(total[3]!)), 'disclosed and assumed do not add up to the total');
  const lead = textNamed(s, 'C-47 lead');
  say(lead.includes(`\u20b9${total[3]!} L a year`) && lead.includes(total[2]!), 'the first line has another cost');
  // a sentence on named fees prints the sum of their rows as printed
  const said = /([^\n]*?)\. They cost \u20b9([\d,.]+) L a year between them|([^\n]*?) costs \u20b9([\d,.]+) L a year/.exec(textNamed(s, 'C-47 text'));
  if (said) {
    const names = said[1] !== undefined ? said[1].slice(said[1].lastIndexOf(': ') + 2) : said[3]!;
    const named = own.filter((r) => said[1] === undefined ? names === r[0]! : names.split(/, | and /).includes(r[0]!) || names.includes(r[0]!));
    say(named.length > 0 && named.reduce((t, r) => t + paise(num(r[3]!)), 0) === paise(num((said[2] ?? said[4])!)), 'the sentence has another fee than its row');
  }
  if (sheet) {
    const lakh = (rs: number): number => rs / 1e5;
    say(Math.abs(lakh(sheet.total.rupees) - num(total[3]!)) <= 0.00501 && Math.abs(sheet.total.valueCr * 100 - num(total[1]!)) <= 0.00501, 'the workbook has another total');
    const top = [...sheet.fees].filter((f) => (f.rupees ?? 0) > 0).sort((a, b) => b.rupees! - a.rupees!);
    own.forEach((r, i) => say(top[i] !== undefined && Math.abs(lakh(top[i]!.rupees!) - num(r[3]!)) <= (num(r[3]!) >= Math.max(...fees.map((f) => num(f[3]!))) - 0.03 ? 0.03501 : 0.00501), // the largest row takes what the roundings miss
       `the workbook has another fee in place ${i + 1}`));
    // a fund's own value is never moved where a row gathers holdings
    if (parts.length > own.length) own.forEach((r, i) => say(top.filter((f) => f.rupees === top[i]?.rupees).length > 1 || Math.abs((top[i]?.valueCr ?? 0) * 100 - num(r[1]!)) <= 0.00501, `the workbook has another value in place ${i + 1}`));
    say((others[0] ? num(/\((\d+)\)$/.exec(others[0][0]!)![1]!) : 0) === Math.max(0, top.length - 5), 'the workbook has another number of fees');
    const unknown = sheet.fees.filter((f) => f.rupees === null);
    const foot = s.shapes.find((x) => x.name === 'chrome footnote')!.text;
    const m = /Not in the total: ([\d,]+) holdings? of \u20b9([\d,.]+) L with no disclosed fee(?: \([^.]*\)|: see the workbook's Cost Efficiency sheet)?\./.exec(foot);
    say(unknown.length === 0 ? m === null : m !== null && num(m[1]!) === unknown.length && Math.abs(num(m[2]!) - unknown.reduce((t, f) => t + f.valueCr * 100, 0)) <= 0.00501, 'the footnote does not say what has no disclosed fee');
  }
  return out;
}
