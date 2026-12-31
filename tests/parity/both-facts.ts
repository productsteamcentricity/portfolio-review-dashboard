// What a reader sees in a deck and a workbook, as facts with a meaning (W-184): subject, what the row is about, which column,
// and the text printed. Both dashboards' files go through the same reader, so two facts with one key are the same figure
// whatever slide, page, row or column order they were printed in. Files are read as zip/XML only.

import { chartDetail, slideInventory, type Slide } from '../helpers/slide-inventory.ts';
import { loadPptxGenJS } from '../helpers/pptxgenjs.ts';
import { readXlsx, sheetTable } from '../helpers/xlsx-read.ts';

export type Fact = { file: 'deck' | 'workbook'; subject: string; key: string; field: string; text: string };
export type Sentence = { file: 'deck' | 'workbook'; subject: string; text: string };
export type Side = { facts: Map<string, Fact>; sentences: Sentence[]; subjects: Map<string, number>; titles: string[]; text: string; clashes: string[] };
export type ReadOptions = { names: readonly string[]; clients: readonly string[] };

/** A label without its punctuation, case, marks and page numbers. */
export const canon = (s: string): string => s.replace(/[⬚*]/g, ' ').replace(/\(existing\)/gi, ' ').toLowerCase().replace(/[^a-z0-9%.()&/+]+/g, ' ').replace(/\s+/g, ' ').replace(/\bnifty (?=\d)/g, 'nifty').replace(/\binvestements\b/g, 'investments').replace(/\bcash & equivalent\b/g, 'cash & equivalents').trim();
const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const iso = (y: number, m: number, d: number): string => `${y < 100 ? 2000 + y : y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const serialIso = (n: number): string => new Date(Date.UTC(1899, 11, 30) + Math.round(n) * 86400000).toISOString().slice(0, 10);
export function dateOf(s: string): string | null {
  let m = /^(\d{1,2})[- ]([A-Za-z]{3})[a-z]*[- ](\d{2,4})$/.exec(s.trim());
  if (m) return iso(Number(m[3]), MON.indexOf(m[2]!.toLowerCase()) + 1, Number(m[1]));
  m = /^(\d{2})-(\d{2})-(\d{4})$/.exec(s.trim());
  if (m) return iso(Number(m[3]), Number(m[2]), Number(m[1]));
  return /^\d{4}-\d{2}-\d{2}$/.test(s.trim()) ? s.trim() : null;
}

const CLASSES = ['equity', 'debt', 'hybrid', 'commodity', 'commodities', 'reits/invits', 'reits / invits', 'alternates', 'alternatives', 'others', 'other', 'cash', 'real estate', 'gold', 'not classified'];
const GROUPS: Readonly<Record<string, string>> = { 'thematic / sectoral funds': 'thematic and sectoral funds' };

/** Column names that mean the same in the two files. */
const FIELD: ReadonlyArray<readonly [RegExp, string]> = [
  [/^share of equity funds$/, '% of mf book'], // CR-0043 names the base of the share
  [/^(investment amount|invested value|invested|total invested value)$/, 'invested'], [/^(current market value|market value|cmv|value|total cmv)$/, 'cmv'],
  [/^(total gain\/loss|gain\/loss|unrealised gain\/loss)$/, 'gain'], [/^(% cmv|% allocation|allocation|allocation %|allocation \(% cmv\)|% alloc|weight|wt%|wt %|wt% in category|share|% eq|% debt|% of equity|% of debt|% of mutual fund book|share of the book|%)$/, 'share'],
  [/^(xirr|xirr %|fund xirr|fund irr)$/, 'xirr'], [/^(bmxirr|bmxirr %|benchmark irr|benchmark xirr)$/, 'bmxirr'], [/^(total|grand total)$/, 'total'],
  [/^(rebalanced % alloc.|% allocation after the plan)$/, 'share after'], [/^(total rebalanced cmv|market value after the plan)$/, 'cmv after'], [/^(deviation|change in % allocation)$/, 'deviation'],
  [/^(curr. alloc%|current alloc %)$/, 'current alloc'], [/^(curr. irr%|current exp. return %)$/, 'current return'], [/^(prop. alloc%|sample alloc %)$/, 'sample alloc'], [/^(prop. irr%|sample exp. return %)$/, 'sample return'],
  [/^(post %|post rebal %)$/, 'post'], [/^current %$/, 'current'], [/^(contribution|contribution %)$/, 'contribution'], [/^(avg mat|avg maturity)$/, 'avg maturity'], [/^(mod dur|mod duration)$/, 'mod duration'],
  [/^(unclass.|unclassified)$/, 'unclassified'], [/^(distributor name)$/, 'distributor'], [/^(asset name|asset name \(as given\)|asset name \(as given)$/, 'asset'], [/^product name$/, 'product'], [/^category name$/, 'category'], [/^(avg. holding days|holding days|average holding days)$/, 'days'],
  [/^(client name)$/, 'client'], [/^(breach \( ?20%\)|against the 20.00% cap|cap)$/, 'cap'], [/^(actioanables|action)$/, 'actionables'], [/^% of holding$/, 'share'], [/^absolute return %$/, 'absolute return'],
];
export function fieldOf(h: string): string {
  const c = canon(h.replace(/\((?:₹\s*)?(?:Cr|Crore|L|Lakhs?)\)/g, '')).replace(/\( ?(cr.|%|crore|yrs|bps|pp|l|lakhs?|₹| )\)/g, '').replace(/\(\s*\)/g, '').trim();
  return FIELD.find(([re]) => re.test(c))?.[1] ?? c;
}

/** A line the two files print in different places or under different names: [subject, what the row says] to the one name used here. */
const LINES: ReadonlyArray<readonly [RegExp, string]> = [
  [/^(total number of stocks|stock positions.*)$/, 'total number of stocks'], [/^(total unique number of stocks|different companies|unique companies)$/, 'total unique number of stocks'],
  // CR-0036 (item 12): both dashboards print the two averages with their basis
  [/^(avg modified duration|modified duration( \(years\)| in years)?( \(debt funds[^)]*\))?|weighted modified duration)$/, 'avg modified duration'], [/^(avg ytm|yield to maturity( \(debt funds[^)]*\))?|weighted yield to maturity)$/, 'avg ytm'],
];
const lineOf = (c: string): string | null => LINES.find(([re]) => re.test(c))?.[1] ?? null;

type Put = (subject: string, key: string, field: string, text: string | null | undefined) => void;
type Table = string[][];
/** A cell with no value: the client-ready deck prints "NA" or "-" where the live one prints a dash (CR-0039). */
const cellText = (s: string): string => (/^(NA|-)$/.test(s.trim()) ? '—' : s);
/** The same where "-" is a value of nothing, not a figure that is missing. */
const naText = (s: string): string => (s.trim() === 'NA' ? '—' : s);
/** CR-0043: a difference under 1% is in basis points in the new deck; the live one has it in %, to two decimals. */
export const changeText = (s: string): string => s.trim().replace(/^([+-]?\d+) bps$/, (_all, n: string) => `${n.startsWith('-') ? '-' : '+'}${(Math.abs(Number(n)) / 100).toFixed(2)}`);
/** CR-0054: the legend of the ratings chart has the share in the category's name ("SOV 29.79%"); it comes off where it is the slice's own value. */
export const legendName = (name: string, value: number): string => { const m = /^(.+?) (\d+\.\d\d)%$/.exec(name); return m !== null && Math.abs(Number(m[2]) - value) <= 0.00501 ? m[1]! : name; };
/** CR-0052: a holding sold whole has its amount once in the new deck; the live one adds "of" the same amount. A part sold has both amounts in both. */
export const soldWhole = (s: string): string => s.replace(/^([^\n]+)\nof \1$/, (_all, amount: string) => amount);
/** CR-0043: the new deck gives a holding's proposed funds a row each, its own cells joined over them; the live one has them line by line in one cell. */
export const oneRowEach = (t: Table): Table => t.reduce<Table>((out, r) => {
  const last = out.at(-1);
  if (out.length > 1 && last && r[1]!.trim() === '' && !blankRow(r)) last.forEach((c, i) => { if (r[i]!.trim() !== '') last[i] = `${c}\n${r[i]}`; });
  else out.push([...r]);
  return out;
}, []);
const blankRow = (r: readonly string[]): boolean => r.slice(1).every((c) => c.trim() === '');
const isClass = (label: string): boolean => CLASSES.includes(canon(label));

/** A row's own name: the longest instrument of the book that the cell begins with, else its first line. */
function nameOf(cell: string, names: readonly string[]): string {
  const t = cell.trim().replace(/^(\d+)\. /, '');
  let best = '';
  const dash = (x: string): string => x.replace(/[–—]/g, '-');
  for (const n of names) if (n.length > best.length && dash(t).startsWith(dash(n))) best = n;
  return canon(best || t.split('\n')[0]!.replace(/ \([\d.]+% in named companies\)$/, '').replace(/\s*[—:]\s*\d+ (holdings?|funds? rebalanced)(\s*\(continue[sd]\))?$/, '').replace(/ \(as on [^)]*\)$/, ''));
}

/** Rows of class, product and instrument (allocation tables, holdings, the rebalancing holding sheet). */
function tree(rows: Table, subject: string, put: Put, o: { label: number; names: readonly string[]; skip?: readonly string[]; client?: number }): void {
  const head = rows[0]!;
  let cls = ''; let prod = ''; let client = '';
  const seen = new Map<string, number>();
  for (const r of rows.slice(1)) {
    if (r.every((c, i) => c === head[i])) continue;
    const label = r[o.label]!;
    if (o.client !== undefined && r[o.client]!.trim()) client = canon(r[o.client]!);
    const c = canon(label);
    if (!c) continue;
    let key: string;
    const held = o.names.some((n) => canon(n) === nameOf(label, o.names));
    if (held) { key = `${nameOf(label, o.names)}`; const k = `${client}|${cls}|${prod}|${key}`; const n = (seen.get(k) ?? 0) + 1; seen.set(k, n); key = n > 1 ? `${key} #${n}` : key; }
    else if (/^(grand total|% of total cmv|total)$/.test(c)) { key = c; client = ''; }
    else if (isClass(label)) { cls = c; prod = ''; key = c; }
    else { prod = c; key = `${cls} > ${c}`; }
    r.forEach((v, i) => { if (i !== o.label && i !== o.client && !(o.skip ?? []).includes(fieldOf(head[i]!))) put(subject, client ? `${client} > ${key}` : key, fieldOf(head[i]!), v); });
  }
}

/** A plain table: one row, one thing; a row with only a label is the group of the rows under it. */
function plain(rows: Table, subject: string, put: Put, o: { names: readonly string[]; prefix?: string; group?: (g: string, name: string, held: boolean) => string; label?: number; from?: string }): string {
  const head = rows[0]!;
  const at = o.label ?? 0;
  let group = o.from ?? '';
  for (const r of rows.slice(1)) {
    const name = nameOf(r[at]!, o.names);
    if (!name || /^page total/.test(name)) continue;
    if (blankRow(r)) { group = GROUPS[name] ?? name; continue; }
    const held = o.names.some((n) => canon(n) === name);
    const key = `${o.prefix ? `${o.prefix} > ` : ''}${o.group ? o.group(group, name, held) : name}`;
    r.forEach((v, i) => { if (i !== at && head[i]!.trim()) put(subject, key, head.indexOf(head[i]!) < i ? `${fieldOf(head[i]!)} (second)` : fieldOf(head[i]!), v); });
  }
  return group;
}

const TITLES: ReadonlyArray<readonly [RegExp, string]> = [
  [/^IPS PROFILE/, 'ips'], [/^(ASSET ALLOCATION: DISTRIBUTOR|DISTRIBUTOR ALLOCATION)/, 'distributors'], [/^(ASSET ALLOCATION: CLIENT|CLIENT ALLOCATION)/, 'clients'], [/^ASSET ALLOCATION/, 'allocation'],
  [/^AMC ALLOCATION/, 'fund houses'], [/^(PORTFOLIO )?OBSERVATIONS/, 'observations'], [/^SWOT/, 'swot'], [/^REVIEW SNAPSHOT/, 'snapshot'], [/^(PORTFOLIO )?HOLDINGS\b/, 'holdings'],
  [/^(POST-REBALANCING ANALYTICS: EQUITY|EQUITY ANALYTICS \(PROPOSED\))/, 'post equity'], [/^(POST-REBALANCING ANALYTICS: DEBT|DEBT ANALYTICS \(PROPOSED\))/, 'post debt'],
  [/^(POST-REBALANCING OVERLAP|OVERLAP MATRIX \(PROPOSED\))/, 'post overlap'],
  [/^(PORTFOLIO ANALYTICS: EQUITY|EQUITY ANALYTICS)/, 'equity'], [/^(PORTFOLIO ANALYTICS: DEBT|DEBT ANALYTICS)/, 'debt'], [/^OVERLAP/, 'overlap'], [/^PORTFOLIO COST/, 'cost'],
  [/^(FUND IRR|CONTRIBUTORS)/, 'contributors'], [/^CURRENT VS SAMPLE/, 'current vs sample'], [/^MUTUAL FUND ANALYSIS/, 'mf analysis'], [/^PORTFOLIO QUANTS/, 'quants'],
  [/^PORTFOLIO (REBALANCING|ACTIONS)/, 'rebalancing'], [/^REBALANCING HOLDING/, 'holding sheet'], [/^REBALANCING IMPACT/, 'impact'], [/^CENTRICITY AI/, 'ai analyst'],
  [/^TAXATION: LONG/, 'tax classes'], [/^TAXATION: TOTALS/, 'tax totals'], [/^TAXATION: HOLDING/, 'tax holdings'], [/^TAX HARVEST/, 'tax harvesting'], [/^TAX(ATION)?\b.*LOSS/, 'tax losses'],
  [/^PERFORMANCE( SHEET)?: PROPOSED/, 'proposed funds'], [/^PERFORMANCE/, 'performance'], [/^(EQUITY|DEBT|COMMODITY|OVERALL MARKET) UPDATE/, 'market update'], [/^(DISCLAIMER|THANK YOU)/, 'closing'],
];
export const titleOf = (s: Slide): string => (s.shapes.find((x) => x.kind === 'shape' && x.text.trim())?.text ?? '').replace(/\s*[—–]\s*/g, ': ').trim();
const subjectOf = (title: string): string => TITLES.find(([re]) => re.test(title.toUpperCase()))?.[1] ?? 'other';
const TILE = /^[-−+]?(₹|Rs)? ?[-−]?[\d,]+(\.\d+)?%?[p*]?( (Cr|L|Lakh|Crore|bps|yrs))?$|^—$|^\d+ of \d+$/;
const tileLabel = (s: string): string => canon(s.replace(/\(Cr\.\)|\(Lakhs?\)|\(L\)|\(yrs\)/g, '').replace(/\(on .*$/, '').replace(/\(unclassified .*$/, '').replace(/ · .*$/, '').replace(/^Unrealised Gain\/Loss/, 'Total Gain / Loss').replace(/ \/ /g, '/')).replace(' / ', '/');

/** The cells of a KPI strip (CR-0035: one table of one row, each cell the figure over its label); none for any other table. */
const kpisOf = (t: { rows: ReadonlyArray<{ cells: ReadonlyArray<{ text: string }> }> }): Array<[string, string]> => {
  if (t.rows.length !== 1) return [];
  const cells = t.rows[0]!.cells.map((c) => c.text.trim()).filter((c) => c !== '').map((c) => c.split('\n'));
  return cells.length > 0 && cells.every((c) => c.length === 2 && TILE.test(c[0]!)) ? cells.map((c) => [c[0]!, c[1]!]) : [];
};

/** CR-0042: on C-09 and C-10 a cell may carry its share in brackets after the amount; the share is compared from the chart's values. */
const amountOnly = (c: string): string => c.replace(/ \(<?\d+\.\d\d%\)$/, '');

const merge = (tables: Table[]): Table[] => {
  const by = new Map<string, Table>();
  for (const t of tables) { const k = t[0]!.join('|'); const x = by.get(k); if (x) x.push(...t.slice(1)); else by.set(k, t.map((r) => [...r])); }
  return [...by.values()];
};

/** A strip of tiles drawn as one table: each cell a figure over its label (CR-0035). */
const KPIS = / kpi strip$/;
const isStrip = (t: { name: string } & Parameters<typeof kpisOf>[0]): boolean => KPIS.test(t.name) || kpisOf(t).length > 0;

/** The performance bucket a slide or sheet block is about. */
const bucketOf = (s: string): string => canon(/(Equity MF|Hybrid MF|Debt MF|Direct Equity|PMS|AIF|SIF|Other)/i.exec(s)?.[1] ?? '?');
const perfKey = (g: string, name: string, held: boolean): string => (held ? name : `${g.replace(/ funds$/, '')} > ${name}`);

/** `holdingsOf`: the deck of one client's scope, of which only the holdings slides are read. */
export async function readDeck(bytes: Uint8Array, o: ReadOptions, side: Side = newSide(), holdingsOf: string | null = null): Promise<Side> {
  const inv = await slideInventory(bytes, loadPptxGenJS().JSZip as never);
  const put = putter(side, 'deck');
  const bySubject = new Map<string, Array<{ s: Slide; title: string }>>(), marketCharts = new Map<string, number>();
  for (const s of inv.slides) {
    const title = titleOf(s);
    const sub = subjectOf(title);
    if (holdingsOf !== null && sub !== 'holdings') continue;
    side.titles.push(title);
    side.subjects.set(sub, (side.subjects.get(sub) ?? 0) + 1);
    (bySubject.get(sub) ?? bySubject.set(sub, []).get(sub)!).push({ s, title });
    for (const x of s.shapes) if (x.kind === 'shape' && x.text.trim()) {
      side.text += `\n${x.text}`;
      if (x.text.length > 60 && /\d/.test(x.text)) side.sentences.push({ file: 'deck', subject: sub, text: x.text });
    }
    for (const t of s.tables) for (const r of t.rows) side.text += `\n${r.cells.map((c) => c.text).join(' | ')}`;
    const texts = s.shapes.filter((x) => x.kind === 'shape' && x.text.trim()).map((x) => x.text.trim());
    if (sub !== 'market update' && sub !== 'mf analysis') for (let i = 0; i + 1 < texts.length; i++) if (TILE.test(texts[i]!) && !TILE.test(texts[i + 1]!) && texts[i + 1]!.length < 90) put(sub, 'tile', tileLabel(texts[i + 1]!), texts[i]!);
    if (sub !== 'market update' && sub !== 'mf analysis') for (const t of s.tables) if (isStrip(t)) for (const r of t.rows) for (const c of r.cells) { const [v, l] = c.text.split('\n'); if (l) put(sub, 'tile', tileLabel(l), v); }
    // CR-0065: two of the month's slides under one title may share a deck slide, so a chart is known by its title and its place among that title's charts
    if (sub === 'market update') for (const c of s.charts) { const t = canon(title), n = (marketCharts.get(t) ?? 0) + 1; marketCharts.set(t, n); c.categories.forEach((k, j) => put(sub, `${t} chart ${n}`, k, String(c.values[j]))); }
  }
  const tables = (sub: string, pick: (title: string) => boolean = () => true): Table[] => merge((bySubject.get(sub) ?? []).filter((x) => pick(x.title)).flatMap((x) => x.s.tables.filter((t) => !isStrip(t)).map((t) => t.rows.map((r) => r.cells.map((c) => naText(c.text))))));
  const charts = (sub: string) => (bySubject.get(sub) ?? []).flatMap((x) => x.s.charts);
  const pct = (v: number): string => v.toFixed(2);
  for (const t of tables('ips')) { let type = ''; for (const r of t.slice(1)) { type = canon(r[1]!) || type; const k = `${type} > ${canon(r[2]!)}`; put('ips', k, 'range', r[3]); put('ips', k, 'actual', r[4]); put('ips', k, 'status', r[5]); } } // a merged cell names its type once
  for (const sub of ['allocation', 'distributors', 'clients']) for (const t of tables(sub)) tree(t.map((r) => r.map(amountOnly)), sub, put, { label: 0, names: [] });
  for (const c of charts('allocation')) c.categories.forEach((k, i) => put('allocation', `pie > ${canon(k)}`, 'share', pct(c.values[i]!)));
  for (const sub of ['distributors', 'clients']) for (const c of charts(sub)) for (const s of chartDetail(c.xml).series) s.categories.forEach((k, i) => put(sub, `bar > ${canon(k)}`, canon(s.name), pct(s.values[i]!)));
  for (const t of tables('fund houses')) plain(t, 'fund houses', put, { names: [] });
  for (const c of charts('fund houses')) c.categories.forEach((k, i) => put('fund houses', canon(k), 'share', pct(c.values[i]!)));
  for (const cl of holdingsOf === null ? o.clients : [holdingsOf]) for (const t of tables('holdings', (x) => holdingsOf !== null || canon(x).includes(canon(cl)))) if (t[0]!.length > 5) tree(t, 'holdings', (s, k, f, v) => put(s, `${canon(cl)} > ${k}`, f, v), { label: 0, names: o.names });
  for (const p of ['', 'post ']) {
    for (const sub of ['equity', 'debt']) {
      for (const c of charts(p + sub)) c.categories.forEach((k, i) => put(p + sub, canon(legendName(k, c.values[i]!)), 'share', pct(c.values[i]!)));
      for (const t of tables(p + sub)) plain(t, p + sub, put, { names: [], ...(canon(t[0]![0]!) === 'bucket' ? { prefix: 'of credit' } : {}) });
    }
    for (const t of tables(`${p}overlap`)) overlap(t, `${p}overlap`, put);
  }
  // CR-0068 (D466): the total's label says how much of the value the cost covers; its figures are compared as before
  for (const t of tables('cost')) plain(t.map((r) => [r[0]!.replace(/ \(COVERS [\d.]+% OF THE VALUE\)$/i, ''), ...r.slice(1)]), 'cost', put, { names: o.names });
  for (const x of bySubject.get('contributors') ?? []) x.s.tables.forEach((t, i) => {
    // a difference under 1% is in basis points (CR-0035, deckDifference)
    const rows = t.rows.map((r) => r.cells.map((c) => cellText(c.text).replace(/^(-?\d+) bps(?= \(|$)/, (_all, n: string) => `${(Number(n) / 100).toFixed(2)}%`)));
    const body = /^TOP/.test(rows[0]![0]!) ? rows.slice(1) : rows;
    plain(body, 'contributors', put, { names: o.names, prefix: ['contributors', 'laggards', 'drags'][i] });
  });
  for (const t of tables('current vs sample')) { let g = ''; for (const r of t.slice(1)) { const l = canon(r[0]!).replace(/ nominal$/, ''); if (/^real /.test(l)) continue; if (['debt', 'equity', 'commodity', 'reits / invits'].includes(l) && g !== l) { g = l; continue; } r.forEach((v, i) => { if (i && v.trim()) put('current vs sample', /total|valuation|inflation/.test(l) ? l : `${g} > ${l}`, /^valuation/.test(l) ? (['', 'current', 'sample', 'delta'][t[0]!.length === 6 ? [0, 1, 0, 2, 0, 3][i]! : i] || 'x') : fieldOf(t[0]![i]!), v); }); } }
  // a benchmark is one thing whatever category it stands under: the client-ready deck prints each once (CR-0039)
  const mfa: Put = (s, k, field, v) => put(s, / tri$/.test(k) ? `benchmark > ${k.split(' > ').at(-1)}` : k, field, v);
  for (const x of bySubject.get('mf analysis') ?? []) for (const t of x.s.tables) if (isStrip(t)) continue; else if (t.rows[0]!.cells[1]?.text === 'Category') oneTable(t.rows.map((r) => r.cells.map((c) => c.text)), mfa, o.names); else plain(t.rows.map((r) => r.cells.map((c) => c.text.replace(/Universe Avg \(.*/, 'Universe Avg'))), 'mf analysis', mfa, { names: o.names, prefix: canon(x.title.split(': ').slice(1).join(' ')).replace(/ \(\d.*$/, '') });
  for (const t of tables('rebalancing')) plain(oneRowEach(t.map((r) => r.map(soldWhole))), 'rebalancing', put, { names: o.names, label: 1 });
  for (const t of tables('holding sheet')) tree(t, 'holding sheet', put, { label: 1, client: 0, names: o.names });
  for (const x of bySubject.get('impact') ?? []) {
    const debt = /DEBT/i.test(x.title);
    const kinds = debt ? ['rating', 'sector', 'issuer'] : ['market cap', 'sector', 'company'];
    const heads = x.s.tables.map((t) => canon(t.rows[0]!.cells[0]!.text));
    x.s.tables.forEach((t, i) => plain(t.rows.map((r) => r.cells.map((c) => c.text)), 'impact', put, { names: [], prefix: `${debt ? 'debt' : 'equity'} ${kinds[heads[0] === '' ? i : /cap|rating/.test(heads[i]!) ? 0 : /sector/.test(heads[i]!) ? 1 : 2]}` }));
  }
  for (const t of tables('ai analyst')) if (canon(t[0]![0]!) !== 'holding and action') plain(t, 'ai analyst', put, { names: o.names });
  for (const sub of ['tax classes', 'tax totals', 'tax harvesting', 'tax losses']) for (const t of tables(sub)) plain(t.map((r, i) => (sub === 'tax harvesting' && i ? [`${r[0]} ${r[1]}`, ...r.slice(1)] : r)), sub, put, { names: o.names });
  for (const t of tables('tax holdings')) { const n = new Map<string, number>(); for (const r of t.slice(1)) { const k = `${nameOf(r[0]!, o.names)}${r[1]!.trim() ? ` > ${canon(r[1]!)}` : ''}`; const c = (n.get(k) ?? 0) + 1; if (r[1]!.trim()) n.set(k, c); r.forEach((v, i) => { if (i > 1) put('tax holdings', c > 1 ? `${k} #${c}` : k, fieldOf(t[0]![i]!), v); }); } }
  // a table that goes on on the next slide keeps its group: a benchmark row can be the first line there
  let last = { b: '', group: '' };
  for (const sub of ['performance', 'proposed funds']) for (const x of bySubject.get(sub) ?? []) {
    const b = bucketOf(sub === 'performance' && /PERFORMANCE SHEET/.test(x.title) ? x.title.split(': ')[1]! : sub === 'proposed funds' && /·/.test(x.title) ? x.title.split('·')[1]! : x.s.shapes.filter((y) => y.kind === 'shape' && y.text.trim())[1]!.text);
    for (const t of x.s.tables) {
      // several asset groups on one slide: each table's first heading names its own (CR-0039)
      const own = x.s.tables.length > 1 || / AND /.test(x.title) ? bucketOf(t.rows[0]!.cells[0]!.text) : b;
      last = { b: own, group: plain(t.rows.map((r) => r.cells.map((c) => cellText(c.text))), sub, put, { names: o.names, prefix: own, group: perfKey, from: last.b === own ? last.group : '' }) };
    }
  }
  return side;
}

/** The mutual fund analysis as one table (CR-0039): the category in a column, the benchmarks in a block at the bottom, once each. */
function oneTable(t: Table, put: Put, names: readonly string[]): void {
  for (const r of t.slice(1)) r.forEach((v, i) => { if (i > 1) put('mf analysis', `${canon(r[1]!)} > ${nameOf(r[0]!, names)}`, fieldOf(t[0]![i]!), canon(r[1]!) === 'benchmark' && v === 'NA' ? v : cellText(v)); }); // a benchmark's missing figure is NA on both (CR-0036)
}

function overlap(t: Table, sub: string, put: Put): void {
  const body = t.filter((r) => /^\d+\. /.test(r[0]!));
  const names = new Map(body.map((r) => [Number(/^(\d+)/.exec(r[0]!)![1]), nameOf(r[0]!, [])] as const));
  const cols = t.find((r) => r[1] === '1');
  for (const r of body) r.forEach((v, i) => { const a = names.get(Number(/^(\d+)/.exec(r[0]!)![1]))!; const b = cols && names.get(Number(cols[i])); if (i && b && a < b) put(sub, `${a} & ${b}`, 'overlap', v); });
}

export function newSide(): Side { return { facts: new Map(), sentences: [], subjects: new Map(), titles: [], text: '', clashes: [] }; }
function putter(side: Side, file: Fact['file']): Put {
  return (subject, key, field, text) => {
    if (text === null || text === undefined || !field) return;
    if (/equity|debt/.test(subject)) { const l = lineOf(key === 'tile' ? field : key); if (l !== null) { key = 'tile'; field = l; } }
    const cap = field === 'cap' ? { yes: 'above the cap', no: 'within the cap' }[canon(text)] : undefined;
    const f: Fact = { file, subject, key, field, text: cap ?? (/^(change|delta)/.test(field) ? changeText(text) : text.trim()) };
    const id = `${file}|${subject}|${key}|${field}`;
    const old = side.facts.get(id);
    if (old && old.text !== f.text) { if (old.text === '') side.facts.set(id, f); else side.clashes.push(`${id}: ${old.text} / ${f.text}`); return; }
    side.facts.set(id, f);
  };
}

export function readBook(bytes: Uint8Array, o: ReadOptions, side: Side = newSide()): Side {
  const put = putter(side, 'workbook');
  const wb = readXlsx(bytes);
  const cell = (v: unknown): string => (v === null || v === undefined ? '' : String(v));
  for (const s of wb.sheets) {
    const raw = sheetTable(s).map((r) => r.map(cell));
    if (!raw.length || /^(_manifest|Audit Log)$/.test(s.name)) { side.titles.push(s.name); continue; }
    side.titles.push(s.name);
    side.text += `\n${raw.map((r) => r.join(' | ')).join('\n')}`;
    const head = raw[0]!;
    const col = (n: string): number => head.indexOf(n);
    const rec = (rows: Table, sub: string, key: (r: string[]) => string | null, skip: RegExp = /status|^key$|key$/): void => {
      const seen = new Map<string, number>();
      for (const r of rows) { let k = key(r); if (k === null) continue; const n = (seen.get(k) ?? 0) + 1; seen.set(k, n); if (n > 1) k = `${k} #${n}`; r.forEach((v, i) => { const f = fieldOf(head[i] ?? ''); if (f && !skip.test(f) && !/₹/.test(head[i]!)) put(sub, k!, f, /purchase date|as on|inception/.test(f) && /^\d{5}(\.\d+)?$/.test(v) ? serialIso(Number(v)) : v); }); }
    };
    const body = raw.slice(1);
    if (s.name === 'Base File' || s.name === 'Holdings (as loaded)') {
      const [n, c] = s.name === 'Base File' ? [col('Instrument Name'), col('Client Name')] : [col('Instrument Name'), col('Client')];
      rec(body, 'base file', (r) => (r[n] ? `${canon(r[c]!)} > ${canon(r[n]!)}` : null), /status|key$|rupee|₹|^(instrument name|client)$/);
    } else if (s.name === 'Asset Allocation') {
      const at = body.findIndex((r) => r[0] === 'Liquidity / Structure');
      tree([head, ...body.slice(0, at < 0 ? undefined : at)], 'allocation', put, { label: 0, names: [] });
      if (at >= 0) for (const r of body.slice(at + 1)) if (r[0]) put('allocation', `liquidity > ${canon(r[0])}`, 'share', r[1]);
    } else if (s.name === 'Portfolio Overview') {
      for (const r of body) { const k = r[0] === 'Liquidity' ? `liquidity > ${canon(r[3]!)}` : r[0] === 'Total' ? 'grand total' : r[2] ? `${canon(r[1]!)} > ${canon(r[2])}` : canon(r[1]!); if (r[0]) r.forEach((v, i) => { if (i > 4 && !/Status/.test(head[i]!)) put('allocation', k, fieldOf(head[i]!), v); }); }
    } else if (s.name === 'Distributor Allocation' || s.name === 'Client Allocation') {
      const sub = s.name[0] === 'D' ? 'distributors' : 'clients';
      if (head[1] === 'Product') { const keep = head.map((h, i) => [h, i] as const).filter(([h]) => !/^(Product|Key|Status)$/.test(h)); for (const r of body) if (r[0] && !/^Share/.test(r[0])) for (const [h, i] of keep) if (i) put(sub, r[1] ? `${canon(r[0])} > ${canon(r[1])}` : canon(r[0]), fieldOf(h), r[i]); }
      else tree(raw, sub, put, { label: 0, names: [] });
    } else if (s.name === 'AMC Allocation') plain(raw, 'fund houses', put, { names: [] });
    else if (s.name === 'Fund Houses') plain([head, ...body.filter((r) => r[0] && r[0] !== 'Note' && !/^Scope/.test(r[0]))], 'fund houses', put, { names: [] });
    else if (s.name === 'Performance') {
      if (head[0] === 'Plan') rec(body.filter((r) => r[0] !== 'Direct' && /^(Fund|Benchmark)$/.test(r[5]!)), 'performance', (r) => { const held = r[5] === 'Fund'; const g = canon(r[4]!); const name = nameOf(r[6]!, o.names); return `${canon(r[1]!)} > ${perfKey(GROUPS[g] ?? g, name, held)}`; }, /status|^(plan|bucket|as on|tenors|group|row|name|matched to|note)$/);
      else { let b = ''; let t: Table = []; const flush = (): void => { if (t.length > 1) plain(t, /^proposed/.test(b) ? 'proposed funds' : 'performance', put, { names: o.names, prefix: b.replace('proposed ', ''), group: perfKey }); t = []; }; for (const r of raw) { if (/^━━/.test(r[0]!)) { flush(); b = `${/proposed/i.test(r[0]!) ? 'proposed ' : ''}${bucketOf(r[0]!)}`; } else if (b && r[0]) t.push(r); } flush(); }
    } else if (s.name === 'Proposed Funds') {
      // W-191: the new workbook's proposed funds' tables, one row per fund and benchmark, keyed as the live block of its Performance sheet
      rec(body.filter((r) => /^(Fund|Benchmark)$/.test(r[2]!)), 'proposed funds', (r) => { const g = canon(r[1]!); const name = nameOf(r[3]!, o.names); const b = bucketOf(r[0]!); return `${b ? `${b} > ` : ''}${perfKey(GROUPS[g] ?? g, name, r[2] === 'Fund' && o.names.some((n) => canon(n) === name))}`; }, /status|^(table|group|row|name)$/);
    } else if (s.name === 'Fund IRR') {
      const path: string[] = []; const L = ['total portfolio', 'client', 'asset', 'product', 'instrument'];
      for (const r of body) {
        const isNew = head[0] === 'Scope'; const lv = isNew ? (r[0] === 'Family' && r[1] === 'Tree' ? canon(r[2]!).replace('portfolio', 'total portfolio').replace('asset class', 'asset') : '') : canon(r[0]!);
        const d = L.indexOf(lv); if (d < 0) continue; const lab = canon(isNew ? r[3]! : r[1]!); path.length = d; path[d] = lab; const k = path.slice(d ? 1 : 0).join(' > ');
        put('fund irr', k, 'xirr', isNew ? r[4] : r[3]); put('fund irr', k, 'bmxirr', isNew ? r[6] : r[4]); put('fund irr', k, 'benchmark', isNew ? r[8] : r[2]);
      }
    } else if (/Analytics$/.test(s.name)) {
      const sub = s.name[0] === 'E' ? 'equity' : 'debt';
      if (head[0] === 'Block') for (const r of body) { if (/^(Market cap|Sector|Company|Issuer|Rating group)$/.test(r[0]!)) put(sub, canon(r[1]!), 'share', r[4]); else if (r[6]) put(sub, 'tile', canon(r[1]!), r[6]); }
      else for (const r of body) if (r[0] && r[1]) { if (/Duration|YTM|Number|^Yield/i.test(r[0])) put(sub, 'tile', canon(r[0]), r[1]); else put(sub, canon(r[0]), 'share', r[1]); }
    } else if (s.name === 'Overlap Matrix') overlap(raw, 'overlap', put);
    else if (s.name === 'Overlap') { for (const r of body) if (r[0] === 'Pair') { const [a, b] = [canon(r[2]!), canon(r[4]!)].sort(); put('overlap', `${a} & ${b}`, 'overlap', r[5]); } }
    else if (s.name === 'Portfolio Rebalancing') {
      let k = ''; let j = 0;
      for (const r of body) if (/^Total|^Amount|^%|^Proposed|^Unalloc/.test(r[0]!) && r[2] && !r[5]) put('rebalancing', 'totals', canon(r[0]!.replace(/ \((Cr\.|Crore|Lakhs?|L)\)/, '').replace('Amount Proposed for', 'Proposed for')), r[2]);
        else if (r[5] && !/^Total/.test(r[5])) { if (r[1]) { k = canon(r[1]); j = 0; put('rebalancing', k, 'amount', r[2]); put('rebalancing', k, 'share', r[3]); put('rebalancing', k, 'actionables', r[4]); put('rebalancing', k, 'rationale', r[8]); } j++; put('rebalancing', `${k} to ${canon(r[5])}`, 'amount', r[6]); put('rebalancing', `${k} to ${canon(r[5])}`, 'share', r[7]); }
    } else if (s.name === 'AI Analyst') rec(body.filter((r) => r[1]), 'ai analyst', (r) => canon(r[0]!));
    else if (s.name === 'Observations') { for (const r of body) for (const v of r) if (v.length > 60 && /\d/.test(v)) side.sentences.push({ file: 'workbook', subject: 'observations', text: v }); }
    else { const cl = o.clients.find((c) => canon(c).startsWith(canon(s.name))); if (cl) {
      // CR-0086: "XIRR by category" is a table of its own under the holdings
      const cut = raw.findIndex((r) => r[0] === 'XIRR by category'), own = cut < 0 ? raw : raw.slice(0, cut);
      if (cut >= 0) for (const r of raw.slice(cut + 2)) if (r[1] && r[2] && r[0] !== 'Note') ['cmv', 'xirr', 'bmxirr'].forEach((f, i) => put('xirr by category', `${canon(cl)} > ${canon(r[0]!)} > ${canon(r[1]!.replace(/\*$/, ''))}`, f, r[i + 2]));
      const t = own.filter((r) => !/^Note/.test(r[0]!)); const lab = t[0]!.indexOf('Instrument Name'); tree(t.map((r) => r.map((v, i) => (/Purchase Date/.test(t[0]![i]!) && /^\d{5}$/.test(v) ? serialIso(Number(v)) : v))), 'holdings', (a, k, f, v) => { if (!/status|marker|level|basis/.test(f)) put(a, `${canon(cl)} > ${k}`, f, v); }, { label: lab, names: o.names }); } else side.subjects.set(`sheet ${s.name}`, 1); }
  }
  return side;
}
