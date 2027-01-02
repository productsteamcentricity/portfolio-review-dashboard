// W-211 (CR-0020 stage 2; D255, D257): the four supporting CIO pages of the new dashboard, "Fund quality and risk", "Cost
// efficiency", "Debt portfolio" and "PMS and AIF", as view-models for the "CIO reading" block at the top of the section each
// concerns, its slide and its workbook sheet. The words, the tables and the chart data are the shared insight engine's
// (insights/pages-stage2.ts over the stage-2 facts of insights/stage2-adapter.ts, on the same run as pages 1 and 2): this
// module picks, lays out and formats with the engine's own formatter; it computes no figure.
//
// Each item works as a page-1 item does (views/cio-pages-vm.ts): the engine's text or the analyst's edit, kept with the
// finding's ids and evidence fingerprint (stale when they move), a tick "in the deck", and the SAME evidence panel (cioEvidenceFor:
// plain labels, bases, sources, dates, the holdings behind it). Edits and ticks live in the page-1 state (store.ts
// observations.cio), keyed "s2:<page>:...", so they are cleared with the family as page 1's are.
//
// DEFAULTS AWAITING THE OWNER (the Moderator's delegation of 10 Dec on what a screen shows): the deck tick is on for the line
// behind the key observation, "Needs attention", "What is right" and "For information", off for "To confirm" and "Nothing to
// report" (D239.4); at most seven columns of a table are on screen and the rest open under "More columns"; a column the
// section's own table already prints is left out of the block, which links to that table; a chart needs three points.

import { pageWithoutProfile } from './profile-choice.ts'; // CR-0037
import { pageOnShares } from './shares-held.ts'; // CR-0076
import type { InsightFinding, TestResult } from '../insights/finding.ts';
import type { PortfolioFacts } from '../insights/facts.ts';
import type { InsightRun } from '../insights/index.ts';
import type { PageItem } from '../insights/language/pages-text.ts';
import { page1TextOf, page2PageOf } from '../insights/language/pages-text.ts';
import { newPage } from '../insights/language/compose.ts';
import { INSIGHTS_ALL_VERSION, runStage2Insights, type InsightRunAll } from '../insights/run-all.ts';
import { withStage2, type Stage2Input } from '../insights/stage2-adapter.ts';
import { printedFindings, stage2Pages, STAGE2_PAGE_PURPOSE, STAGE2_PAGE_TITLES, type Stage2Page, type Stage2PageId } from '../insights/pages-stage2.ts';
import type { Cell, ChartData, Column, EvidenceTable } from '../insights/pages-stage2-tables.ts';
import { bpsNumber, date as dateText, money, moneyUnitOf } from '../insights/language/format.ts';
import { evidenceTextLint } from '../insights/evidence-labels.ts';
import { CIO_TAG, cioEvidenceFor, profiled, type ArbitrageCash, type CioEvidenceVM, type CioItemVM, type CioState, NO_CIO } from './cio-pages-vm.ts';
import { oneNameEvidence } from './one-name.ts';
import { tablesWithoutProfile } from './no-profile-tables.ts';
import { formatIndian } from './format.ts';
import { noted } from './note-mark.ts';

export const STAGE2_IDS: readonly Stage2PageId[] = ['quality', 'cost', 'debt', 'alternates'];
/** CR-0052: the pages no deck prints: no tick on the screen, "No" in the workbook. Fund Quality and Risk, on the owner's decision of 28 Dec 2026. */
export const S2_NO_SLIDE: readonly Stage2PageId[] = ['quality'];
/** The block's heading on screen ("CIO reading: <page title>"). */
export const S2_BLOCK_WORD = 'CIO reading';
/** The most columns a table shows before "More columns" (the ticket: readable at 1366 px). */
export const S2_VISIBLE_COLUMNS = 7;
/** The most bars a chart draws; the rest are named as left out. */
export const S2_CHART_BARS = 12;
/** A chart with fewer points is not drawn (the table suffices). */
export const S2_CHART_MIN = 3;

export type S2Kind = 'support' | 'attention' | 'right' | 'confirm' | 'info' | 'nothing';
const KIND_OF: Readonly<Record<string, S2Kind>> = {
  'Behind the key observation': 'support', 'Needs attention': 'attention', 'What is right': 'right', 'To confirm': 'confirm', 'For information': 'info', 'Nothing to report': 'nothing',
};
export const S2_DECK_DEFAULT: Readonly<Record<S2Kind, boolean>> = { support: true, attention: true, right: true, confirm: false, info: true, nothing: false };

/** The stage-2 run of one scope: the four pages, the facts they were written from and every finding by id. */
export type CioStage2 = { pages: Stage2Page[]; facts: PortfolioFacts; byId: ReadonlyMap<string, InsightFinding>; pool: InsightFinding[]; scopeKey: string; asOf: string; arbitrageCash?: ArbitrageCash };
/** What the stage-2 adapter needs beyond the scope's stage-1 facts (the MF Analysis, the tax lots, the cost section's inputs). */
export type CioStage2Extra = Omit<Stage2Input, 'facts'>;

/** Pages of a review without a profile: none is named, and the tables hold the framework's own limits only. */
export const withoutProfilePages = <T extends { evidence: { tables: EvidenceTable[] } }>(ps: readonly T[]): T[] =>
  ps.map((p) => pageWithoutProfile({ ...p, evidence: { ...p.evidence, tables: tablesWithoutProfile(p.evidence.tables) } }));
/** What a page is for, without a profile: the two introductions that speak of its limits (STAGE2_PAGE_PURPOSE). */
const PURPOSE_NO_PROFILE: Readonly<Partial<Record<Stage2PageId, string>>> = {
  cost: 'What the portfolio pays for its funds, and where a fee is paid twice or above the cheaper plan.',
  debt: 'The credit, the maturities and the rate sensitivity of the debt, each issuer against the framework\'s own limit.',
};

const memo = new WeakMap<InsightRun, { key: string; out: CioStage2 }>();

const ids = new WeakMap<object, number>();
let nextId = 0;
/** A key of the identities of some inputs (the memo's key; null and undefined read as "-"). */
export function identityKey(xs: ReadonlyArray<object | null | undefined>): string {
  return xs.map((x) => {
    if (x === null || x === undefined) return '-';
    let n = ids.get(x);
    if (n === undefined) ids.set(x, (n = ++nextId));
    return String(n);
  }).join('|');
}

/** The four pages of a run, made once per run and `key` (the identity of the extra inputs, given by the caller; the extra
 * inputs are read only when the pages are made). One page state runs through page 1, page 2 and the four pages, so a
 * phrasing is not repeated (pages-stage2.ts). `peek`: only pages already made (undefined when none). */
export function cioStage2Of(r: { run: InsightRun; facts: PortfolioFacts; arbitrageCash?: ArbitrageCash }, extra: (() => CioStage2Extra) | null, key = '', peek = false): CioStage2 | undefined {
  const hit = memo.get(r.run);
  if (hit && hit.key === key) return hit.out;
  if (peek) return undefined;
  // `extra` null: the facts already carry their stage-2 block (a test's synthetic book)
  const facts = extra ? withStage2({ facts: r.facts, ...extra() }) : r.facts;
  const s2: TestResult[] = runStage2Insights(facts);
  // the run as run-all made it (the shared run carries the page texts beside it; stage 1 is unchanged by the stage-2 facts)
  const { text: _t, ...rest } = r.run;
  const core: InsightRunAll = { ...rest, version: INSIGHTS_ALL_VERSION };
  const state = newPage();
  const p1 = page1TextOf(core, state, facts);
  const p2 = page2PageOf(core, state);
  const onPage1 = printedFindings([p1, p2], core);
  const made = pageOnShares(facts, stage2Pages({ run: core, stage2: s2, facts, onPage1 }, state)); // CR-0076
  const pages = profiled(facts) ? made : withoutProfilePages(made);
  const byId = new Map<string, InsightFinding>();
  const add = (f: InsightFinding): void => { byId.set(f.id, f); for (const c of f.children ?? []) add(c); };
  for (const res of [...r.run.results, ...s2]) if (res.kind === 'fired') for (const f of res.findings) add(f);
  for (const f of [...r.run.selection.ranked, ...r.run.selection.supporting, ...r.run.selection.toConfirm]) add(f);
  const out: CioStage2 = { pages, facts, byId, pool: [...byId.values()], scopeKey: r.run.scopeKey, asOf: r.run.asOf, ...(r.arbitrageCash ? { arbitrageCash: r.arbitrageCash } : {}) };
  memo.set(r.run, { key, out });
  return out;
}

// ---------------------------------------------------------------------------------------------------------------------
// The page view-model

export type S2ItemVM = Omit<CioItemVM, 'kind'> & { kind: S2Kind };
export type S2SectionVM = { kind: S2Kind; heading: string; items: S2ItemVM[] };
/** A cell; a "not read" cell prints a dash with the mark of its note, the reason in words in `title` (hover) and once in the table's
 * `notes`; `code`: the key of its reason, never printed (W-208 round 5's reason codes; CR-0086). */
export type S2CellVM = { text: string; num: boolean; code?: string; title?: string };
export type S2TableVM = {
  id: string; title: string;
  /** Every column of the model's table, header with its unit; `visible` of them are on screen, the rest under "More columns". */
  head: string[]; keys: string[]; visible: number;
  /** The headers without their units, as the notes name a column. */
  names: string[];
  rows: Array<{ kind: 'total' | 'line' | 'row'; cells: S2CellVM[] }>;
  /** The reasons behind the dashes, each once, in the order they first appear; `who`: the columns or rows it is about. */
  notes: Array<{ code: string; text: string; who: string }>;
  /** The bases of the columns, in words. */
  bases: string;
  /** The section's own table that already prints the columns left out here; null when none is left out. */
  link: { href: string; text: string } | null;
};
export type S2BarVM = { label: string; value: number; text: string; named: boolean };
export type S2PointVM = { label: string; x: number; y: number; named: boolean };
export type S2ChartVM = {
  id: string; title: string; kind: 'scatter' | 'bars';
  x: string; y: string;
  bars: S2BarVM[]; points: S2PointVM[];
  /** The source and date line under the chart. */
  source: string;
  leftOut: string | null;
};
export type S2PageVM = {
  id: Stage2PageId; title: string; purpose: string; scopeKey: string; asOf: string;
  sections: S2SectionVM[];
  /** The tables the block draws (a table the section already shows in full is not drawn again: see `links`). */
  tables: S2TableVM[];
  /** The full tables, every column, as the workbook writes them. */
  fullTables: EvidenceTable[];
  /** Tables the section's own table shows in full: a link only. */
  links: Array<{ href: string; text: string }>;
  charts: S2ChartVM[];
  /** The model's chart data, every point (the workbook's small table). */
  chartData: ChartData[];
  /** The page has only its "Nothing to report" line: no slide (the ticket, point 4). */
  nothingOnly: boolean;
  /** W-226 (V-201 follow-up): the line that points to the tracking table when the page's sentences leave out or shorten an
   * index-fund reading (pages-stage2.ts); null when none is. Printed under the sentences on screen, on the slide and in the
   * sheet; not an item (no edit, no tick). */
  pointer: string | null;
};

const fpOf = (id: string): string => id.slice(id.lastIndexOf(':') + 1);
const unFp = (id: string): string => id.slice(0, id.lastIndexOf(':'));
const testOf = (id: string): string => id.slice(0, id.indexOf('@'));

/** Where a page's table repeats a table the section already prints: the columns left out of the block and the link to the
 * section's table; `all`: the section prints the whole table, so the block only links to it. */
type Shown = { drop: readonly string[]; all?: true; href: string; text: string };
const SHOWN: Readonly<Record<string, Shown>> = {
  'quality.funds': { drop: ['dc'], href: '#group-mf-analysis', text: 'Downside capture and the other risk ratios of each fund are in the MF Analysis table.' },
  'cost.lines': { drop: ['ratio'], href: '#group-cost', text: 'Each holding\'s expense ratio and its contribution in basis points are in the Portfolio Cost table.' },
  'debt.ratings': { drop: [], all: true, href: '#lt-debt-groups', text: 'The rating groups of the debt are in the Credit quality table of the debt look-through.' },
  'debt.issuers': { drop: ['value'], href: '#lt-debt-issuers', text: 'Each issuer\'s amount is in the Issuers table of the debt look-through.' },
};
/** The on-screen column order of a table (the first seven are shown); a column not named keeps the model's order after them. */
const ORDER: Readonly<Record<string, readonly string[]>> = {
  'quality.funds': ['fund', 'value', 'share', 'reading', 'g3y', 'alpha', 'g1y', 'g5y', 'category', 'asOf'],
  'cost.lines': ['line', 'value', 'plan', 'rupees', 'direct', 'diffRs', 'diffBp', 'note'],
  // W-226: the standing against the other funds of the index on screen; the gaps beyond the fees under "More columns"
  'quality.tracking': ['fund', 'value', 'index', 'td1y', 'td3y', 'trails', 'peers', 'ter', 'own1y', 'peer1y', 'own3y', 'peer3y', 'kind', 'share', 'factor', 'asOf'],
  // W-230 (V-207 F1): the minimum ticket and whether the line is under it in the first view, on screen and on the slide, as
  // the "below the minimum ticket" sentence rests on them; the product and the share under "More columns"
  'alternates.lines': ['line', 'value', 'ticket', 'under', 'held', 'invested', 'xirr', 'product', 'share', 'manager', 'benchmark'],
};

const PLAIN_UNIT = new Set(['name', 'text', 'label', '']);
export const headerOf = (c: Column): string => (PLAIN_UNIT.has(c.unit) ? c.header : `${c.header} (${c.unit})`);
const cap = (s: string): string => (s ? s[0]!.toUpperCase() + s.slice(1) : s);

/** A cell's text on screen and on the slide: the unit is in the header, so basis points and Crore print as numbers. */
function cellText(c: Cell | undefined, col: Column): { text: string; num: boolean; gap?: string; code?: string } {
  if (!c) return { text: '', num: false };
  if ('gap' in c) return { text: '—', num: false, gap: c.gap, ...(c.code ? { code: c.code } : {}) };
  if ('t' in c) return { text: c.t, num: false };
  if (/^basis points/.test(col.unit)) return { text: bpsNumber(c.n), num: true };
  if (col.unit === 'Rs Cr') { const m = /^Rs (.*) Cr$/.exec(c.text); return { text: m ? m[1]! : c.text, num: true }; }
  return { text: c.text, num: true };
}

/**
 * CR-0086: what each reason is about, in words: its columns, where every marked cell of them has that reason, else its rows in the same way, by
 * whichever is shorter; else its rows with their columns. The longest list of a table with other reasons is "the other marked cells", as the rest
 * are named.
 */
export function reasonsAbout(codes: readonly string[], heads: readonly string[], rows: ReadonlyArray<{ name: string; codes: ReadonlyArray<string | undefined> }>): string[] {
  const full = codes.map((code) => {
    const at = rows.flatMap((r) => r.codes.flatMap((c, j) => (c === code ? [{ r, j }] : [])));
    if (at.length === 0) return 'a column that is not shown';
    const js = [...new Set(at.map((x) => x.j))], rs = [...new Set(at.map((x) => x.r))];
    const byColumn = js.every((j) => rows.every((r) => r.codes[j] === undefined || r.codes[j] === code)) ? `${js.length === 1 ? 'column' : 'columns'} ${js.map((j) => heads[j]!).join(', ')}` : null;
    const byRow = rs.every((r) => r.codes.every((c) => c === undefined || c === code)) ? [...new Set(rs.map((r) => r.name))].join(', ') : null;
    return [byColumn, byRow].filter((x) => x !== null).sort((a, b) => a.length - b.length)[0]
      ?? rs.map((r) => `${r.name} (${js.filter((j) => r.codes[j] === code).map((j) => heads[j]!).join(', ')})`).join('; ');
  });
  const long = full.reduce((a, x, i) => (x.length > full[a]!.length ? i : a), 0);
  return full.length > 1 && full[long]!.length > LONG_LIST ? full.map((x, i) => (i === long ? 'the other marked cells' : x)) : full.length === 1 && full[0]!.length > LONG_LIST ? ['the marked cells'] : full;
}
const LONG_LIST = 60;
/** The note of a reason, on the screen and the slide. */
export const reasonNote = (n: { who: string; text: string }): string => noted(`Not read, ${n.who}: ${n.text}${/[.?!]$/.test(n.text) ? '' : '.'}`);

/** The reasons with what each is about (reasonsAbout), "the other marked cells" last. */
function aboutNotes(notes: ReadonlyArray<{ code: string; text: string }>, heads: readonly string[], rows: ReadonlyArray<{ cells: readonly S2CellVM[] }>, visible = heads.length): S2TableVM['notes'] {
  const who = reasonsAbout(notes.map((n) => n.code), heads, rows.map((r) => ({ name: r.cells.find((c) => !c.num && c.code === undefined && c.text !== '')?.text ?? '', codes: r.cells.slice(0, visible).map((c) => c.code) })));
  const all = notes.map((n, i) => ({ code: n.code, text: n.text, who: who[i]! })), rest = (n: { who: string }): boolean => n.who === 'the other marked cells';
  return [...all.filter((n) => !rest(n)), ...all.filter(rest)];
}
/** The notes of a slide's table: of the reasons with a cell in the columns the slide shows. */
export const slideNotes = (t: S2TableVM): S2TableVM['notes'] =>
  aboutNotes(t.notes.filter((n) => t.rows.some((r) => r.cells.slice(0, t.visible).some((c) => c.code === n.code))), t.names, t.rows, t.visible);

/** A table's view-model (W-232: exported, so the stage-3 pages lay out their tables the same way; `order`, the on-screen column
 * order, defaults to this page's). */
export function tableVM(t: EvidenceTable, order: readonly string[] = ORDER[t.id] ?? []): S2TableVM {
  const shown = SHOWN[t.id];
  const cols = [...order.map((k) => t.columns.find((c) => c.key === k)).filter((c): c is Column => c !== undefined), ...t.columns.filter((c) => !order.includes(c.key))]
    .filter((c) => !shown?.drop.includes(c.key));
  // the model's codes (pages-stage2-tables.ts withReasonCodes); a cell without one gets the next letter for its reason
  const notes: Array<{ code: string; text: string }> = (t.reasons ?? []).map((r) => ({ code: r.code, text: cap(r.text) }));
  const noteOf = (why: string, code?: string): string => {
    const w = cap(why);
    const hit = notes.find((x) => (code ? x.code === code : x.text === w));
    if (hit) return hit.code;
    const c = code ?? String.fromCharCode(97 + notes.length);
    notes.push({ code: c, text: w });
    return c;
  };
  const rows = t.rows.map((r) => ({
    kind: (r.kind ?? 'row') as 'total' | 'line' | 'row',
    cells: cols.map((c): S2CellVM => {
      const x = cellText(r.cells[c.key], c);
      return x.gap !== undefined ? { text: x.text, num: false, code: noteOf(x.gap, x.code), title: cap(x.gap) } : { text: x.text, num: x.num };
    }),
  }));
  return {
    id: t.id, title: t.title, head: cols.map(headerOf), names: cols.map((c) => c.header), keys: cols.map((c) => c.key), visible: Math.min(S2_VISIBLE_COLUMNS, cols.length), rows,
    // CR-0087: a reason whose cells are all in a column this table leaves out has no mark here, so no note
    notes: aboutNotes(notes.filter((n) => rows.some((r) => r.cells.some((c) => c.code === n.code))), cols.map((c) => c.header), rows),
    bases: `Read on: ${cols.filter((c) => c.base).map((c) => `${c.header}, ${c.base}`).join('; ')}.`,
    link: shown && shown.drop.length > 0 ? { href: shown.href, text: shown.text } : null,
  };
}

const SOURCE: Readonly<Record<string, string>> = {
  'quality.riskReturn': 'MF Analysis risk records (standard deviation) and the funds\' own three-year returns',
  'cost.fees': 'the cost section\'s ratios on each holding\'s value (Expense Ratio file)',
  'debt.ratings': 'the debt look-through of the funds\' rating mix',
  'debt.ladder': 'the bonds held directly, maturity year as the bond\'s name states it',
  'alternates.exposure': 'the PMS and AIF lines of the holdings, at market value',
};

/** The charts of a page (the ticket, point 3): the model's chart for each page; for the debt page the rating split (from the
 * rating table) and the maturity ladder. Fewer than three points: not drawn. A point or bar named in a sentence is labelled. */
function chartsOf(p: Stage2Page, names: ReadonlySet<string>, asOf: string, riskAsOf: string | null): S2ChartVM[] {
  const out: S2ChartVM[] = [];
  const named = (label: string): boolean => names.has(label) || [...names].some((n) => n.length > 3 && (label.includes(n) || n.includes(label)));
  const dated = (id: string): string => `Source: ${SOURCE[id] ?? 'the review\'s data'}. Data as of ${dateText(id === 'quality.riskReturn' && riskAsOf ? riskAsOf : asOf)}.`;
  const bars = (pts: Array<{ label: string; y: number }>, text: (y: number, i: number) => string): S2BarVM[] => pts.slice(0, S2_CHART_BARS).map((q, i) => ({ label: q.label, value: q.y, text: text(q.y, i), named: named(q.label) }));
  for (const c of p.evidence.charts) {
    const s0 = c.series[0];
    if (!s0) continue;
    if (c.id === 'debt.issuers') continue; // the debt page draws the rating split and the ladder (the issuer table suffices)
    if (c.kind === 'scatter') {
      const pts = s0.points.filter((q) => typeof q.x === 'number');
      if (pts.length < S2_CHART_MIN) continue;
      out.push({ id: c.id, title: c.title, kind: 'scatter', x: `${c.x.label} (${c.x.unit})`, y: `${c.y.label} (${c.y.unit})`, bars: [], points: pts.map((q) => ({ label: q.label, x: q.x!, y: q.y, named: named(q.label) })), source: dated(c.id), leftOut: c.leftOut });
      continue;
    }
    const pts = [...s0.points].sort((a, b) => (c.kind === 'ladder' ? (a.x ?? 0) - (b.x ?? 0) : b.y - a.y || (a.label < b.label ? -1 : 1)));
    if (pts.length < S2_CHART_MIN) continue;
    const more = pts.length > S2_CHART_BARS ? `${pts.length - S2_CHART_BARS} smaller` : null;
    if (c.id === 'cost.fees') {
      // W-230 (V-207 F5): one unit of money for every bar and the axis (moneyUnitOf over the bars drawn), "basis points" in full
      const bp = new Map((c.series[1]?.points ?? []).map((q) => [q.label, q.y]));
      const unit = moneyUnitOf(pts.slice(0, S2_CHART_BARS).map((q) => q.y / 1e7));
      const unitWords = unit === 'Cr' ? 'Rs Cr' : unit === 'lakh' ? 'Rs lakh' : 'Rs';
      out.push({ id: c.id, title: c.title, kind: 'bars', x: 'Fund', y: `Fee a year (${unitWords}); its expense ratio in basis points`, bars: bars(pts, (y, i) => `${money(y / 1e7, unit)}, ${bpsNumber(bp.get(pts[i]!.label) ?? 0)} basis points`), points: [], source: dated(c.id), leftOut: [c.leftOut, more ? `${more} fees` : null].filter(Boolean).join('; ') || null });
    } else if (c.id === 'alternates.exposure') {
      out.push({ id: c.id, title: `${c.title}: by strategy`, kind: 'bars', x: 'Strategy', y: 'Value (Rs Cr)', bars: bars(pts, (y) => money(y, 'Cr')), points: [], source: dated(c.id), leftOut: more ? `${more} lines` : null });
      const m = c.series[1];
      if (m && m.points.length >= S2_CHART_MIN && m.points.length < s0.points.length) {
        const mp = [...m.points].sort((a, b) => b.y - a.y || (a.label < b.label ? -1 : 1));
        out.push({ id: `${c.id}.managers`, title: `${c.title}: by manager`, kind: 'bars', x: 'Manager', y: 'Value (Rs Cr)', bars: bars(mp, (y) => money(y, 'Cr')), points: [], source: dated(c.id), leftOut: null });
      }
    } else {
      out.push({ id: c.id, title: c.title, kind: 'bars', x: `${c.x.label}`, y: `${c.y.label} (${c.y.unit})`, bars: pts.slice(0, S2_CHART_BARS).map((q) => ({ label: q.label, value: q.y, text: money(q.y, 'Cr'), named: named(q.label) })), points: [], source: dated(c.id), leftOut: c.leftOut });
    }
  }
  if (p.id === 'debt') {
    const t = p.evidence.tables.find((x) => x.id === 'debt.ratings');
    const rows = (t?.rows ?? []).filter((r) => r.kind !== 'total').map((r) => ({ label: 't' in (r.cells.group ?? {}) ? (r.cells.group as { t: string }).t : '', y: 'n' in (r.cells.share ?? {}) ? (r.cells.share as { n: number }).n : 0 })).filter((r) => r.label && r.y > 0);
    if (rows.length >= S2_CHART_MIN) {
      out.unshift({ id: 'debt.ratings', title: 'Rating split of the debt held through the funds', kind: 'bars', x: 'Rating group', y: 'Share of debt (%)', bars: rows.map((r) => ({ label: r.label, value: r.y, text: `${r.y.toFixed(1)}%`, named: named(r.label) })), points: [], source: dated('debt.ratings'), leftOut: null });
    }
  }
  return out;
}

/** The view-model of one of the four pages, with the analyst's edits and ticks. */
export function cioStage2PageVM(b: CioStage2, id: Stage2PageId, st: CioState = NO_CIO): S2PageVM {
  const p = b.pages.find((x) => x.id === id)!;
  const scope = b.scopeKey;
  const names = new Set(p.text.sections.flatMap((s) => s.items.flatMap((i) => i.names)));
  const sections: S2SectionVM[] = p.text.sections.map((s) => {
    const kind = KIND_OF[s.heading] ?? 'info';
    return {
      kind, heading: s.heading,
      items: s.items.map((it: PageItem, i): S2ItemVM => {
        const ids = it.findingIds.length > 0 ? it.findingIds : it.links;
        const fs = ids.map((x) => b.byId.get(x)).filter((f): f is InsightFinding => f !== undefined);
        const parent = fs[0];
        const key = parent ? `s2:${id}:${kind === 'support' ? 'support:' : ''}${unFp(parent.id)}:${parent.subjectKey}` : `s2:${id}:${kind}:${scope}:${i}`;
        const fingerprint = ids.length > 0 ? ids.map(fpOf).join('+') : `text:${it.text}`;
        const e = st.edits[key];
        const edit = e ? { text: e.text, editedAt: e.editedAt, stale: e.fingerprint !== fingerprint } : null;
        let ev: CioEvidenceVM | undefined;
        return {
          key, kind, generated: it.text, text: edit ? edit.text : it.text, fingerprint,
          testIds: [...new Set(ids.map(testOf))], findingIds: ids,
          tag: kind === 'confirm' || kind === 'support' || !parent ? null : CIO_TAG[parent.evidenceClass],
          edit, inDeck: st.ticks[key] ?? S2_DECK_DEFAULT[kind],
          get evidence(): CioEvidenceVM { return (ev ??= oneNameEvidence(b.facts, cioEvidenceFor(b.facts, it, fs, b.pool))); },
        };
      }),
    };
  });
  const risk = b.facts.stage2?.risk;
  const riskAsOf = risk && risk.kind === 'value' ? risk.v.asOf : null;
  const links: S2PageVM['links'] = [];
  const tables: S2TableVM[] = [];
  for (const t of p.evidence.tables) {
    const sh = SHOWN[t.id];
    if (sh?.all) { links.push({ href: sh.href, text: sh.text }); continue; }
    tables.push(tableVM(t));
  }
  return {
    id, title: STAGE2_PAGE_TITLES[id], purpose: (profiled(b.facts) ? undefined : PURPOSE_NO_PROFILE[id]) ?? STAGE2_PAGE_PURPOSE[id], scopeKey: scope, asOf: b.asOf, sections, tables, fullTables: p.evidence.tables, links,
    charts: chartsOf(p, names, b.asOf, riskAsOf), chartData: p.evidence.charts,
    nothingOnly: sections.length === 1 && sections[0]!.kind === 'nothing',
    pointer: p.pointer ?? null,
  };
}

/** Every text of a page view-model a reader sees (for the lints: no id-like text, no rank or score). */
export function s2Texts(vm: S2PageVM): string[] {
  return [
    vm.title, ...vm.sections.flatMap((s) => [s.heading, ...s.items.map((i) => i.text)]), vm.pointer ?? '',
    ...vm.tables.flatMap((t) => [t.title, ...t.head, ...t.rows.flatMap((r) => r.cells.flatMap((c) => [c.text, c.title ?? ''])), ...t.notes.map((x) => x.text), t.bases, t.link?.text ?? '']),
    ...vm.links.map((l) => l.text), ...vm.charts.flatMap((c) => [c.title, c.x, c.y, c.source, c.leftOut ?? '', ...c.bars.flatMap((x) => [x.label, x.text]), ...c.points.map((x) => x.label)]),
  ].filter((x) => x !== '');
}
/** The id-like texts of a page view-model (empty when clean). */
export const s2IdLint = (vm: S2PageVM): string[] => s2Texts(vm).map(evidenceTextLint).filter((x): x is string => x !== null);

// ---------------------------------------------------------------------------------------------------------------------
// The deck's content of a page: the ticked items, as the analyst left them (C-44's rule for an edit set aside)

export type S2DeckPage = {
  id: Stage2PageId; title: string;
  sections: Array<{ kind: S2Kind; heading: string; items: Array<{ text: string; edited: boolean }> }>;
  setAside: Array<{ kind: 'stale' | 'lint' }>;
  /** W-226: the pointer to the tracking table (S2PageVM.pointer). */
  pointer: string | null;
  tables: S2TableVM[]; charts: S2ChartVM[];
};

/** CR-0043 (KI-582): the shares the engine holds as a fraction of 1; every other percentage of the two pages is a percent number. */
const OF_ONE: ReadonlySet<string> = new Set(['debt.maturities.share', 'alternates.lines.share']);
const ONE_DECIMAL = /^-?[\d,]+\.\d%$/;
const twoDecimals = (v: number): string => `${formatIndian(v)}%`;

/**
 * CR-0043 (KI-582): the tables and the bars of the debt page (C-48) and of the PMS and AIF page (C-49) with their percentages at the
 * two decimals of the deck's other slides, from the unrounded figure. The engine prints one, and more only beside a limit that one or
 * two would misplace: a cell that has more is left as it is. The screen and the workbook keep the engine's text.
 */
export function deckShares(vm: S2PageVM): Pick<S2DeckPage, 'tables' | 'charts'> {
  if (vm.id !== 'debt' && vm.id !== 'alternates') return { tables: vm.tables, charts: vm.charts };
  const tables = vm.tables.map((t) => {
    const raw = vm.fullTables.find((x) => x.id === t.id);
    if (!raw || raw.rows.length !== t.rows.length) return t;
    return { ...t, rows: t.rows.map((r, i) => ({ ...r, cells: r.cells.map((c, k) => {
      const x = raw.rows[i]!.cells[t.keys[k]!];
      return x && 'n' in x && ONE_DECIMAL.test(c.text) ? { ...c, text: twoDecimals(OF_ONE.has(`${t.id}.${t.keys[k]}`) ? x.n * 100 : x.n) } : c;
    }) })) };
  });
  return { tables, charts: vm.charts.map((c) => (c.id === 'debt.ratings' ? { ...c, bars: c.bars.map((b) => ({ ...b, text: twoDecimals(b.value) })) } : c)) };
}

/** The slide's content of a page, or null when the page has nothing to say (only its "Nothing to report" line). */
export function s2DeckPage(vm: S2PageVM, clean: (t: string) => boolean): S2DeckPage | null {
  if (vm.nothingOnly) return null;
  const setAside: S2DeckPage['setAside'] = [];
  const sections = vm.sections.map((s) => ({
    kind: s.kind, heading: s.heading,
    items: s.items.filter((i) => i.inDeck).map((i) => {
      if (i.edit && !i.edit.stale && i.edit.text.trim() !== '' && clean(i.edit.text)) return { text: i.edit.text, edited: true };
      if (i.edit) setAside.push({ kind: i.edit.stale ? 'stale' : 'lint' });
      return { text: i.generated, edited: false };
    }),
  })).filter((s) => s.items.length > 0);
  return { id: vm.id, title: vm.title, sections, setAside, pointer: vm.pointer, ...deckShares(vm) };
}
