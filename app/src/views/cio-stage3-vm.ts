// W-232 (CR-0020 stage 3; the owner's Part H section 16, pages 3, 12, 14 and 15): the four stage-3 CIO pages of the new
// dashboard, "Economic look-through", "Liquidity and cash flow", "Discussion points" and "Data and methodology", as
// view-models for the "CIO reading" block of the section each concerns, its slide and its workbook sheet. Stage 2's pattern
// (views/cio-stage2-vm.ts), file for file. The words, the tables and the chart data are the shared insight engine's
// (insights/pages-stage3.ts over insights/stage3/run.ts, on the stage-2 facts of the same run): this module picks, lays out
// and formats with the engine's own formatter; it computes no figure and writes no sentence.
//
// Each sentence works as a stage-2 item does: the engine's text or the analyst's edit, kept with the finding's ids and evidence
// fingerprint (stale when they move), a tick "in the deck", and the same evidence panel where the page data carries evidence
// (a finding behind the sentence); a line that is the page's own figure has no "Show evidence". Each discussion point is an
// item too. Edits and ticks live in the page-1 state (store.ts observations.cio), keyed "s3:<page>:...", so they are cleared
// with the family as page 1's are.
//
// DEFAULTS AWAITING THE OWNER (the Moderator's delegation of 10 Dec on what a screen shows): the deck tick is on for a stage-3
// finding ("Needs attention", "What is right"), off for "To confirm", "For information" and every discussion point, so a
// review with no stage-3 finding keeps its deck as it was until the analyst ticks a line; on the slide of the discussion
// points, the points table holds the rows of the points ticked; the first seven columns of a table are on screen, in the order
// below, and the rest open under "More columns".

import type { EvidenceClass, InsightFinding } from '../insights/finding.ts';
import type { PortfolioFacts } from '../insights/facts.ts';
import type { PageItem } from '../insights/language/pages-text.ts';
import { runAllInsights, runStage2Insights } from '../insights/run-all.ts';
import { runStage3Insights, type Stage3Input } from '../insights/stage3/run.ts';
import { stage3Pages, STAGE3_PAGE_PURPOSE, STAGE3_PAGE_TITLES, type Stage3Page, type Stage3PageId } from '../insights/pages-stage3.ts';
import type { Stage3Display } from '../insights/pages-stage3-tables.ts';
import type { ChartData, EvidenceTable, PageEvidence, TableRow } from '../insights/pages-stage2-tables.ts';
import { date as dateText, money, sharePct } from '../insights/language/format.ts';
import { evidenceTextLint } from '../insights/evidence-labels.ts';
import { CIO_TAG, cioEvidenceFor, profiled, type ArbitrageCash, type CioEvidenceVM, type CioItemVM, type CioState, NO_CIO } from './cio-pages-vm.ts';
import { oneNameEvidence } from './one-name.ts';
import { tableVM, withoutProfilePages, type CioStage2, type S2ChartVM, type S2TableVM } from './cio-stage2-vm.ts';
import { pageOnShares } from './shares-held.ts'; // CR-0076
import type { OnShares } from '../commentary/net-equity.ts';
import { subjectCr, type GapRecord } from '../insights/stage3/methodology.ts';

export const STAGE3_IDS: readonly Stage3PageId[] = ['lookthrough', 'liquidity', 'points', 'methodology'];
/** The heading of the points on screen, on the slide and in the sheet (the page's own words, printStage3Page). */
export const S3_POINTS_HEADING = 'Points for the meeting';

export type S3Kind = 'attention' | 'right' | 'confirm' | 'info' | 'nothing' | 'point';
const KIND_OF: Readonly<Record<string, S3Kind>> = { 'Needs attention': 'attention', 'What is right': 'right', 'To confirm': 'confirm', 'For information': 'info', 'Nothing to report': 'nothing' };
export const S3_DECK_DEFAULT: Readonly<Record<S3Kind, boolean>> = { attention: true, right: true, confirm: false, info: false, nothing: false, point: false };

/** The on-screen column order of a table (the first seven are shown): what each sentence rests on first. */
const ORDER: Readonly<Record<string, readonly string[]>> = {
  // "the largest company held ... of the portfolio, through k products, ... held directly"; B7: the share through active products
  'lookthrough.companies': ['company', 'net', 'portfolio', 'equity', 'products', 'direct', 'active', 'funds', 'gross', 'debt'],
  // "the largest sector, p of the equity looked through, held through k products"; B7: net of hedges, through active products
  'lookthrough.sectors': ['sector', 'equity', 'gross', 'products', 'net', 'active', 'portfolio', 'note'],
  // the point, its size and measure, and (W-238, F3) the base the sentence rests on with the share of it; the share of the
  // portfolio and the standing (the sentence says "To be confirmed first") under "More columns"
  'points.list': ['n', 'subject', 'size', 'measure', 'base', 'share', 'beyond', 'tier', 'portfolio'],
};

/** The stage-3 run of one scope: the four pages, the facts they were written from and every finding by id. */
export type CioStage3 = { pages: Stage3Page[]; facts: PortfolioFacts; byId: ReadonlyMap<string, InsightFinding>; pool: InsightFinding[]; scopeKey: string; asOf: string; arbitrageCash?: ArbitrageCash };

const memo = new WeakMap<CioStage2, { key: string; out: CioStage3 }>();

/** CR-0076: in a scope whose shares are all those of arbitrage funds no company list is lacking: those funds are taken out of the inputs not on file, and a line of another
 * fund without a list stays. */
function gapsOnShares(facts: PortfolioFacts, gaps: GapRecord[]): GapRecord[] {
  const ours = (facts as PortfolioFacts & OnShares).asCash;
  if (!ours || facts.detail?.equity.kind !== 'missing') return gaps;
  return gaps.filter((g) => g.reason !== 'no equity line has a company list or a share identity').flatMap((g) => {
    const mine = g.code === 'not-looked-through' ? g.subjects.filter((s) => ours.includes(s)) : [], subjects = g.subjects.filter((s) => !mine.includes(s));
    if (mine.length === 0) return [g];
    return subjects.length === 0 ? [] : [{ ...g, subjects, rupeesUnreadCr: g.rupeesUnreadCr && mine.reduce((left, s) => left - (subjectCr(facts, s) ?? 0), g.rupeesUnreadCr) }];
  });
}

/** The four stage-3 pages of a scope's stage-2 run (its facts carry the stage-2 block), made once per stage-2 run and `key`
 * (the identity of `input`'s sources, given by the caller). `peek`: only pages already made. The pages are the engine's,
 * on a page state of their own (as the reviewed page texts were written). */
export function cioStage3Of(b: CioStage2, input: () => Stage3Input, key = '', peek = false): CioStage3 | undefined {
  const hit = memo.get(b);
  if (hit && hit.key === key) return hit.out;
  if (peek) return undefined;
  const f = b.facts;
  const all = runStage3Insights(f, input()), run = { ...all, methodology: { ...all.methodology, gaps: gapsOnShares(f, all.methodology.gaps) } };
  const results = [...runAllInsights(f).results, ...runStage2Insights(f), ...run.results];
  const made = pageOnShares(f, stage3Pages({ facts: f, stage3: run, results })); // CR-0076
  const pages = profiled(f) ? made : withoutProfilePages(made); // CR-0037
  const byId = new Map<string, InsightFinding>();
  const add = (x: InsightFinding): void => { byId.set(x.id, x); for (const c of x.children ?? []) add(c); };
  for (const r of results) if (r.kind === 'fired') for (const x of r.findings) add(x);
  const out: CioStage3 = { pages, facts: f, byId, pool: [...byId.values()], scopeKey: b.scopeKey, asOf: b.asOf, ...(b.arbitrageCash ? { arbitrageCash: b.arbitrageCash } : {}) };
  memo.set(b, { key, out });
  return out;
}

// ---------------------------------------------------------------------------------------------------------------------
// The page view-model

export type S3ItemVM = Omit<CioItemVM, 'kind'> & {
  kind: S3Kind;
  /** The page data carries evidence for it (a finding behind it, or sentences the item left out): "Show evidence". */
  hasEvidence: boolean;
  /** A discussion point: its number on the page and its row in the points table. */
  n?: number; rank?: number;
};
export type S3SectionVM = { kind: S3Kind; heading: string; items: S3ItemVM[] };
/** What the block draws, in order, after the sentences (the page's display first, then its other tables). */
export type S3Part = { kind: 'chart' | 'table'; id: string } | { kind: 'list' };
export type S3PageVM = {
  id: Stage3PageId; title: string; purpose: string; scopeKey: string; asOf: string;
  sections: S3SectionVM[];
  /** Page 14 only: the numbered points (empty elsewhere). */
  points: S3ItemVM[];
  /** Page 14: points no phrasing could word; they stay in the table. */
  unworded: number;
  tables: S2TableVM[];
  /** The full tables, every column, as the workbook writes them. */
  fullTables: EvidenceTable[];
  charts: S2ChartVM[];
  /** The model's chart data, every point (the workbook's small table). */
  chartData: ChartData[];
  parts: S3Part[];
  /** The page has only its "Nothing to report" line and no point. */
  nothingOnly: boolean;
};

const fpOf = (id: string): string => id.slice(id.lastIndexOf(':') + 1);
const unFp = (id: string): string => id.slice(0, id.lastIndexOf(':'));
const testOf = (id: string): string => id.slice(0, id.indexOf('@'));

/** A cell whose number is not a number (a share of a base of zero in the page data, for example) is a missing value: a dash
 * alone (D-029), never its text; the sheet leaves it blank. */
export const isNotANumber = (c: unknown): boolean => typeof c === 'object' && c !== null && 'n' in c && !Number.isFinite((c as { n: unknown }).n as number);
function notANumber(t: EvidenceTable, v: S2TableVM): S2TableVM {
  if (!t.rows.some((r) => Object.values(r.cells).some(isNotANumber))) return v;
  return { ...v, rows: v.rows.map((r, i) => ({ ...r, cells: r.cells.map((c, j) => (isNotANumber(t.rows[i]!.cells[v.keys[j]!]) ? { text: '—', num: false } : c)) })) };
}

/** W-238 (F10): a cell a row has no figure for (a total or a line with nothing to add up in that column) is a missing value: a
 * dash alone (D-029), never a blank; the sheet leaves it empty. */
function dashed(v: S2TableVM): S2TableVM {
  if (!v.rows.some((r) => r.cells.some((c) => c.text === ''))) return v;
  return { ...v, rows: v.rows.map((r) => ({ ...r, cells: r.cells.map((c) => (c.text === '' ? { ...c, text: '—', num: false } : c)) })) };
}

const SECTORS = 'lookthrough.sectors', COMPANIES = 'lookthrough.companies';
export const S3_ARBITRAGE_CASH = { note: 'the shares and the cash of arbitrage funds, counted as cash', leftOut: 'the cash of arbitrage funds' } as const;
/** CR-0076: the equity the tables of this page take a share of holds the cash of the arbitrage funds, as in Equity Analytics, and that is no
 * sector: a line of its own above the table's total, as the equity whose sector is not given has one, and named among what the chart leaves out.
 * The facts carry the shares of the shares held (D530), which the sentences name; a table and its chart print each as a share of that whole. */
function withArbitrageCash(e: PageEvidence, a: ArbitrageCash | undefined): PageEvidence {
  if (!a) return e;
  const part = 1 - a.pctOfEquity / 100;
  const scaled = (t: EvidenceTable): EvidenceTable => ({ ...t, rows: t.rows.map((r) => {
    const c = r.cells.equity;
    if (c && 'n' in c) return { ...r, cells: { ...r.cells, equity: { ...c, n: c.n * part, text: sharePct(c.n * part) } } };
    // with nothing but that cash the engine has no base for a share; this table has one, and no sector is any of it
    return t.id === SECTORS && part < 1e-9 ? { ...r, cells: { ...r.cells, equity: { n: 0, text: sharePct(0) } } } : r;
  }) });
  const row: TableRow = { kind: 'line', cells: {
    sector: { t: a.label }, gross: { n: a.cr, text: money(a.cr, 'Cr') }, equity: { n: a.pctOfEquity, text: sharePct(a.pctOfEquity) },
    portfolio: { n: a.pctOfBook / 100, text: sharePct(a.pctOfBook), of: 'fraction' }, note: { t: S3_ARBITRAGE_CASH.note },
  } };
  return {
    tables: e.tables.map((t) => (t.id === COMPANIES ? scaled(t) : t)).map((t) => {
      if (t.id !== SECTORS) return t;
      const rows = scaled(t).rows;
      return { ...t, rows: [...rows.filter((r) => r.kind !== 'total'), row, ...rows.filter((r) => r.kind === 'total')] };
    }),
    charts: e.charts.map((c) => (c.id !== SECTORS ? c : {
      ...c, series: c.series.map((s) => ({ ...s, points: s.points.map((p) => ({ ...p, y: p.y * part })) })), leftOut: [c.leftOut, S3_ARBITRAGE_CASH.leftOut].filter((x) => x !== null).join('; '),
    })),
  };
}

/** The chart of a page: the model's bars, in the model's order, each with its value in the unit of the axis; a bar the
 * sentences name in gold. The source line is the base of the chart's own table's first column, with the data's date. */
function chartsOf(p: Stage3Page, names: ReadonlySet<string>, asOf: string): S2ChartVM[] {
  const named = (label: string): boolean => names.has(label) || [...names].some((n) => n.length > 3 && (label.includes(n) || n.includes(label)));
  return p.evidence.charts.flatMap((c): S2ChartVM[] => {
    const s0 = c.series[0];
    if (!s0 || s0.points.length === 0) return [];
    const base = p.evidence.tables.find((t) => t.id === c.id)?.columns[0]?.base;
    const text = (y: number): string => (c.y.unit === '%' ? sharePct(y) : money(y, 'Cr'));
    return [{
      id: c.id, title: c.title, kind: 'bars', x: c.x.label, y: `${c.y.label} (${c.y.unit})`,
      bars: s0.points.map((q) => ({ label: q.label, value: q.y, text: text(q.y), named: named(q.label) })), points: [],
      source: `Source: ${base ?? 'the review\'s data'}. Data as of ${dateText(asOf)}.`, leftOut: c.leftOut,
    }];
  });
}

/** The view-model of one of the four pages, with the analyst's edits and ticks. */
export function cioStage3PageVM(b: CioStage3, id: Stage3PageId, st: CioState = NO_CIO): S3PageVM {
  const page = b.pages.find((x) => x.id === id)!;
  const p = { ...page, evidence: withArbitrageCash(page.evidence, b.arbitrageCash) };
  const scope = b.scopeKey;
  const findingsOf = (ids: readonly string[]): InsightFinding[] => ids.map((x) => b.byId.get(x)).filter((f): f is InsightFinding => f !== undefined);
  const itemOf = (it: PageItem, kind: S3Kind, key: string, cls: EvidenceClass | null, extra: Pick<S3ItemVM, 'n' | 'rank'> = {}): S3ItemVM => {
    const ids = it.findingIds.length > 0 ? it.findingIds : it.links;
    const fs = findingsOf(ids);
    const fingerprint = ids.length > 0 ? ids.map(fpOf).join('+') : `text:${it.text}`;
    const e = st.edits[key];
    const edit = e ? { text: e.text, editedAt: e.editedAt, stale: e.fingerprint !== fingerprint } : null;
    let ev: CioEvidenceVM | undefined;
    return {
      key, kind, generated: it.text, text: edit ? edit.text : it.text, fingerprint,
      testIds: [...new Set(ids.map(testOf))], findingIds: [...ids],
      tag: kind === 'confirm' || cls === null ? null : CIO_TAG[cls],
      edit, inDeck: st.ticks[key] ?? S3_DECK_DEFAULT[kind],
      hasEvidence: fs.length > 0 || it.evidence.length > 0, ...extra,
      get evidence(): CioEvidenceVM { return (ev ??= oneNameEvidence(b.facts, cioEvidenceFor(b.facts, it, fs, b.pool))); },
    };
  };
  const names = new Set([...p.text.sections.flatMap((s) => s.items.flatMap((i) => i.names)), ...(p.points ?? []).flatMap((x) => x.names)]);
  const sections: S3SectionVM[] = p.text.sections.map((s) => {
    const kind = KIND_OF[s.heading] ?? 'info';
    return {
      kind, heading: s.heading,
      items: s.items.map((it, i) => {
        const parent = findingsOf(it.findingIds)[0];
        const key = parent ? `s3:${id}:${unFp(parent.id)}:${parent.subjectKey}` : `s3:${id}:${kind}:${scope}:${i}`;
        return itemOf(it, kind, key, parent ? parent.evidenceClass : null);
      }),
    };
  });
  const points = (p.points ?? []).map((x) => {
    const it: PageItem = { text: x.text, findingIds: [...x.findingIds], evidence: [], links: [], names: [...x.names] };
    const key = x.findingIds.length > 0 ? `s3:points:${x.findingIds.map(unFp).join('+')}` : `s3:points:${scope}:${x.rank}`;
    return itemOf(it, 'point', key, x.tier === 'to-confirm' ? null : x.cls, { n: x.n, rank: x.rank });
  });
  const tables = p.evidence.tables.map((t) => dashed(notANumber(t, tableVM(t, ORDER[t.id] ?? []))));
  const charts = chartsOf(p, names, b.asOf);
  // the page's display first (its chart, its table, or its list), then its other tables in the model's order
  const parts: S3Part[] = p.display.map((d: Stage3Display): S3Part => (d.kind === 'list' ? { kind: 'list' } : { kind: d.kind, id: d.id }))
    .filter((d) => (d.kind === 'chart' ? charts.some((c) => c.id === d.id) : d.kind === 'table' ? tables.some((t) => t.id === d.id) : points.length > 0));
  for (const t of tables) if (!parts.some((d) => d.kind === 'table' && d.id === t.id)) parts.push({ kind: 'table', id: t.id });
  for (const c of charts) if (!parts.some((d) => d.kind === 'chart' && d.id === c.id)) parts.push({ kind: 'chart', id: c.id });
  return {
    id, title: STAGE3_PAGE_TITLES[id], purpose: STAGE3_PAGE_PURPOSE[id], scopeKey: scope, asOf: b.asOf, sections, points, unworded: p.unworded ?? 0,
    tables, fullTables: p.evidence.tables, charts, chartData: p.evidence.charts, parts,
    nothingOnly: points.length === 0 && sections.length === 1 && sections[0]!.kind === 'nothing',
  };
}

/** Every text of a page view-model a reader sees (for the lints: no id-like text, no rank or score). */
export function s3Texts(vm: S3PageVM): string[] {
  return [
    vm.title, vm.purpose, ...vm.sections.flatMap((s) => [s.heading, ...s.items.map((i) => i.text)]), ...vm.points.map((i) => i.text),
    ...vm.tables.flatMap((t) => [t.title, ...t.head, ...t.rows.flatMap((r) => r.cells.flatMap((c) => [c.text, c.title ?? ''])), ...t.notes.map((x) => x.text), t.bases]),
    ...vm.charts.flatMap((c) => [c.title, c.x, c.y, c.source, c.leftOut ?? '', ...c.bars.flatMap((x) => [x.label, x.text])]),
  ].filter((x) => x !== '');
}
/** The id-like texts of a page view-model (empty when clean). */
export const s3IdLint = (vm: S3PageVM): string[] => s3Texts(vm).map(evidenceTextLint).filter((x): x is string => x !== null);

// ---------------------------------------------------------------------------------------------------------------------
// The deck's content of a page: the ticked items, as the analyst left them (C-44's rule for an edit set aside)

export type S3DeckItem = { text: string; edited: boolean; n?: number };
export type S3DeckPage = {
  id: Stage3PageId; title: string;
  sections: Array<{ kind: string; heading: string; items: S3DeckItem[] }>;
  setAside: Array<{ kind: 'stale' | 'lint' }>;
  pointer: null;
  tables: S2TableVM[]; charts: S2ChartVM[];
};

/** The slide's content of a page, or null when nothing of it is ticked for the deck (or it has only "Nothing to report"). */
export function s3DeckPage(vm: S3PageVM, clean: (t: string) => boolean): S3DeckPage | null {
  if (vm.nothingOnly) return null;
  const setAside: S3DeckPage['setAside'] = [];
  const pick = (i: S3ItemVM): S3DeckItem => {
    const n = i.n !== undefined ? { n: i.n } : {};
    if (i.edit && !i.edit.stale && i.edit.text.trim() !== '' && clean(i.edit.text)) return { text: i.edit.text, edited: true, ...n };
    if (i.edit) setAside.push({ kind: i.edit.stale ? 'stale' : 'lint' });
    return { text: i.generated, edited: false, ...n };
  };
  const sections: S3DeckPage['sections'] = vm.sections.map((s) => ({ kind: s.kind as string, heading: s.heading, items: s.items.filter((i) => i.inDeck).map(pick) })).filter((s) => s.items.length > 0);
  const ticked = vm.points.filter((i) => i.inDeck);
  if (ticked.length > 0) sections.push({ kind: 'point', heading: S3_POINTS_HEADING, items: ticked.map(pick) });
  if (sections.length === 0) return null;
  // the points table holds the rows of the points ticked, by their number, the list's and the table's (W-238, F10); every
  // other table in full
  const ns = new Set(ticked.map((i) => String(i.n)));
  const tables = vm.tables.map((t) => (t.id !== 'points.list' ? t : { ...t, rows: t.rows.filter((r) => ns.has(r.cells[t.keys.indexOf('n')]?.text ?? '')) }));
  // the display order: the chart first when the page shows its chart first, then the tables in the screen's order
  const order = vm.parts.filter((d): d is { kind: 'table'; id: string } => d.kind === 'table').map((d) => d.id);
  return { id: vm.id, title: vm.title, sections, setAside, pointer: null, tables: order.map((x) => tables.find((t) => t.id === x)!).filter((t) => t.rows.length > 0), charts: vm.charts };
}
