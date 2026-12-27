// The four supporting pages of stage 2 (W-208 rounds 3 and 4; D255, D257): "Fund quality and risk", "Cost efficiency", "Debt
// portfolio" and "PMS and AIF". Pure builders: no screen, no slide, no view model, and nothing registered in the shared
// index, select.ts or pages.ts. The owner's section 12: page 1 highlights the conclusions; these pages carry the
// calculations and the detailed evidence. Each page has three parts:
//   (a) at most four sentences of its own (the stage-2 findings that belong to it, in the owner's sections "Needs
//       attention", "What is right", "To confirm" and "For information"), and ONE line on the page-1 conclusion the page
//       supports, in other words and with the detail page 1 has no room for (never a pointer, never the same sentence);
//   (b) its evidence tables (pages-stage2-tables.ts): typed rows, every cell a number or a named gap, totals that are the
//       dashboard's own figures;
//   (c) the data of the chart the owner's table names for it.
// No finding prints on two pages. The tax of acting (CIO-X4) is a line attached to a finding that is itself material and
// printed here, never an item. "Nothing to report" is one line with what was read, for a page with nothing to say;
// supporting information that is not a finding is "For information". One page state runs through the pages, so a
// phrasing or an opening word is not repeated. Deterministic: same findings, same text.

import type { EvidenceClass, InsightFinding, TestResult } from './finding.ts';
import type { InsightRunAll } from './run-all.ts';
import type { PortfolioFacts } from './facts.ts';
import { composeObservation, newPage, type PageState } from './language/compose.ts';
import { trimmed, type PageItem, type PageSection, type PageText } from './language/pages-text.ts';
import { renderSentence } from './language/template.ts';
import { INFERENCE_MARKERS } from './language/lint.ts';
import './language/bank/stage2-quality.ts';
import './language/bank/stage2-tracking.ts';
import './language/bank/stage2-cost.ts';
import './language/bank/stage2-debt.ts';
import './language/bank/stage2-alternates.ts';
import { x4Line } from './language/bank/stage2-tax.ts';
import { i2View, I2_CLAUSES } from './language/bank/stage2-debt.ts';
import { singleIssuerWithin } from './exposure.ts';
import { fundCr, isEquityFund, val } from './shared.ts';
import { fundName } from './language/format.ts';
import { houseCr } from './language/bank/stage2-common.ts';
import { readingsOf } from './readings.ts';
import type { F1Figures } from './tests/cio-f1.ts';
import { alternatesEvidence, costEvidence, debtEvidence, fundOfLine, qualityEvidence, type PageEvidence } from './pages-stage2-tables.ts';
import type { X4Figures } from './tests/cio-x4.ts';
import type { I2Figures } from './tests/cio-i2.ts';
import type { D3Figures } from './tests/cio-d3.ts';
import { OR_HOLDER } from './tests/cio-c3.ts';
import { isTrackerFundOfFunds } from '../engine/returns/own-index.ts';

export type Stage2PageId = 'quality' | 'cost' | 'debt' | 'alternates';
export type Stage2Page = {
  id: Stage2PageId; text: PageText;
  /** The page's evidence tables and chart data (D257 1b, 1c). */
  evidence: PageEvidence;
  /** The page-1 finding its supporting line is on (none, or one). */
  supports: string[];
  /** What the page is for, in one line (for the owner's draft). */
  purpose: string;
  /** The evidence class of each finding the page prints, by finding id (for the inference lint). */
  classOf: Record<string, EvidenceClass>;
  /** W-226 (V-201 follow-up): when the page's four sentences leave out or shorten an index-fund reading (CIO-D6), the line
   * that points to the tracking table, where each fund has its own row, figures and standing against its peers. Not one of
   * the four sentences and not an item: it carries no reading of its own. Absent when every index-fund reading is whole. */
  pointer?: string;
};
export type Stage2PageInput = {
  run: InsightRunAll; stage2: readonly TestResult[]; facts?: PortfolioFacts;
  /** Finding ids page 1 or page 2 already prints: such a finding is not written again here; the page gives one line of
   * detail on it, in other words (D257 1a). */
  onPage1?: ReadonlySet<string>;
};

export const STAGE2_PAGE_TITLES: Readonly<Record<Stage2PageId, string>> = {
  quality: 'Fund quality and risk', cost: 'Cost efficiency', debt: 'Debt portfolio', alternates: 'PMS and AIF',
};
export const STAGE2_PAGE_PURPOSE: Readonly<Record<Stage2PageId, string>> = {
  quality: 'Whether the equity funds are paid for the risk they take, which lines carry the result, and how the funds read against their peers and benchmarks.',
  cost: 'What the portfolio pays for its funds, against the profile\'s ceiling, and where a fee is paid twice or above the cheaper plan.',
  debt: 'The credit, the maturities and the rate sensitivity of the debt, against the profile\'s limits.',
  alternates: 'Whether the PMS strategies and AIFs are few and large enough to matter, and how the closed funds stand against the money put in.',
};

const LIMITS = { attention: 3, right: 2, confirm: 2, neutral: 3 } as const;
const PAGE_OF: Readonly<Record<string, Stage2PageId>> = {
  'CIO-D3': 'quality', 'CIO-D6': 'quality', 'CIO-D4': 'quality', 'CIO-C2': 'quality', 'CIO-C3': 'quality', 'CIO-D1': 'quality', 'CIO-D2': 'quality',
  'CIO-H1': 'cost', 'CIO-H2': 'cost', 'CIO-H2C': 'cost', 'CIO-H3': 'cost',
  'CIO-F1': 'debt', 'CIO-F2': 'debt', 'CIO-F3': 'debt', 'CIO-I2': 'debt',
  'CIO-G1': 'alternates', 'CIO-G3': 'alternates',
};

const fired = (rs: readonly TestResult[]): InsightFinding[] => rs.flatMap((r) => (r.kind === 'fired' ? r.findings : []));
/** A finding about PMS or AIF lines only (stage 1's word on them goes to the PMS and AIF page). */
const onAlternatesOnly = (f: InsightFinding): boolean => f.rows.funds.length > 0 && f.rows.funds.every((r) => r.product === 'PMS' || r.product === 'AIF');

/** The page a finding prints on, or null (the selection of stage 1 and page 1 keep theirs). */
export function pageOf(f: InsightFinding, all: readonly InsightFinding[]): Stage2PageId | null {
  const p = PAGE_OF[f.testId];
  if (!p) return null;
  // the total disclosed cost is said by the cost against the ceiling when that fires; never twice
  if (f.testId === 'CIO-H2' && all.some((x) => x.testId === 'CIO-H2C')) return null;
  if (p === 'quality' && onAlternatesOnly(f)) return 'alternates';
  return p;
}

type Section = 'attention' | 'right' | 'confirm' | 'neutral';
const neutralStatement = (f: InsightFinding): boolean => f.testId === 'CIO-D3' && (f.figures as unknown as D3Figures).statement === 'neutral';
const STAGE2 = new Set(['CIO-D3', 'CIO-D6', 'CIO-F2', 'CIO-F3', 'CIO-G1', 'CIO-G3', 'CIO-H3', 'CIO-I2', 'CIO-X2', 'CIO-X4']);
/** The section of a finding, or null: a stage-1 finding below its own floors (material false, neither favourable nor to be
 * confirmed) is supporting information stage 1 keeps off its pages, and these pages keep it off too. */
function sectionOf(f: InsightFinding): Section | null {
  if (f.severity === 'positive') return 'right';
  if (f.evidenceClass === 'data-limited') return 'confirm';
  if (neutralStatement(f)) return 'neutral';
  if (!f.material) return STAGE2.has(f.testId) ? 'neutral' : null;
  return 'attention';
}
const order = (a: InsightFinding, b: InsightFinding): number => {
  const w = (f: InsightFinding): number => (f.severity === 'action' ? 3 : f.severity === 'attention' ? 2 : 1);
  return w(b) - w(a) || b.materiality - a.materiality || b.affectedValueCr - a.affectedValueCr || (a.id < b.id ? -1 : 1);
};

/** The X4 finding's named lines by test: an item prices the action when its test named one of its subjects. */
function pricedBy(item: InsightFinding, x4: InsightFinding | null): boolean {
  if (!x4) return false;
  const named = (x4.figures as unknown as X4Figures).named;
  return named.some((n) => n.testId === item.testId && n.subjects.some((s) => item.subjects.includes(s)));
}

const marks = (f: InsightFinding, x: string): boolean => (f.evidenceClass === 'data-limited' ? /\bto be confirmed\b/i.test(x) : INFERENCE_MARKERS.some((re) => re.test(x)));

/** A finding's item as sentences, the claim first, its class marker kept in the first sentences (the reader's warning);
 * `keep` the sentences it cannot do without (the claim, and the marker when it is a sentence of its own). */
function itemOf(f: InsightFinding, page: PageState): { item: PageItem; sents: string[]; keep: number } | null {
  const o = composeObservation(f, page);
  if (!o) return null;
  const guard = o.sentences.map((s) => (f.evidenceClass !== 'high' && s.role === 'class' ? { ...s, role: 'claim' } : s));
  const t = trimmed(guard);
  const back = (xs: typeof o.sentences): typeof o.sentences => xs.map((s) => (s.role === 'claim' && o.sentences.find((x) => x.text === s.text)?.role === 'class' ? { ...s, role: 'class' } : s));
  const kept = back(t.kept); const dropped = back(t.dropped);
  if (f.evidenceClass !== 'high' && !kept.some((x) => marks(f, x.text))) {
    const at = dropped.findIndex((x) => marks(f, x.text));
    if (at >= 0 && kept.length > 1) { const [m] = dropped.splice(at, 1); dropped.unshift(kept.pop()!); kept.push(m!); }
  }
  const sents = kept.map((s) => s.text);
  const mk = f.evidenceClass !== 'high' ? sents.findIndex((x) => marks(f, x)) : -1;
  return { item: { text: sents.join(' '), findingIds: [f.id], evidence: dropped.map((s) => s.text), links: [], names: o.names }, sents, keep: mk > 0 ? 2 : 1 };
}

const blank = (text: string, names: string[] = []): PageItem => ({ text, findingIds: [], evidence: [], links: [], names });

/** The one line of a page on the page-1 conclusion it supports (D257 1a): it names that conclusion in other words and
 * gives the detail page 1 has no room for, read from the page's own evidence (the facts its tables print). Never a
 * pointer and never page 1's sentence. Null when no page-1 finding belongs to the page, or none has a line here. */
const SUPPORT_ORDER = ['CIO-H2C', 'CIO-H2', 'CIO-H1', 'CIO-D2', 'CIO-D1', 'CIO-C3', 'CIO-D4', 'CIO-C2', 'CIO-F1'];
function supportLine(refs: readonly InsightFinding[], facts: PortfolioFacts | undefined): { item: PageItem; finding: InsightFinding } | null {
  if (!facts) return null;
  const ctx = (names: string[]) => ({ items: {}, names });
  const sorted = [...refs].sort((a, b) => SUPPORT_ORDER.indexOf(a.testId) - SUPPORT_ORDER.indexOf(b.testId) || order(a, b));
  for (const f of sorted) {
    let r: { text: string } | null = null; let names: string[] = [];
    if (f.testId === 'CIO-H2C' || f.testId === 'CIO-H2') {
      const ips = facts.detail?.ips;
      const c = ips && ips.kind === 'value' ? ips.v.cost : null;
      if (c && c.bp > 0) {
        const ass = c.assumed.reduce((t, x) => t + x.bp, 0);
        // W-251 (KI-546, KI-539's rule): the total, read against the ceiling, prints on the side the IPS cost row's verdict takes
        // (75.2 above Max 75 bps: "75.2 basis points"); with no assumed fee the disclosed part is that total and prints the same
        const row = ips && ips.kind === 'value' ? ips.v.rows.find((x) => x.key === 'portCost') ?? null : null;
        const vs = row ? { limit: row.max, above: row.breach } : null;
        r = renderSentence(`On the cost against the profile's ceiling, ${ass > 0 ? '{bps:disc}' : '{bps:disc:vs}'} of the portfolio's {bps:total:vs} a year is the fee its funds disclose${ass > 0 ? ' and {bps:ass} the fee assumed for PMS and AIF, which disclose none' : ', with no PMS or AIF fee assumed'}.`,
          { disc: c.disclosed.bp, total: c.bp, ass, vs }, ctx([]));
      }
    } else if (f.testId === 'CIO-H1') {
      const cost = facts.stage2?.cost;
      const byLabel = fundOfLine(facts);
      const regular = new Set(facts.holdings.filter((h) => h.plan.kind === 'value' && h.plan.v === 'regular').map((h) => h.name));
      const gaps = cost && cost.kind === 'value' ? cost.v.lines.flatMap((l) => {
        const d = byLabel.get(l.name)?.ter.direct;
        return regular.has(l.name) && l.er !== null && d && d.kind === 'value' && l.source === 'er-file' ? [{ name: fundName(l.name), rs: (l.cr * 1e7 * (l.er * 1e4 - d.v)) / 1e4, bp: l.er * 1e4 - d.v }] : [];
      }).filter((g) => g.rs > 0).sort((a, b) => b.rs - a.rs || (a.name < b.name ? -1 : 1)) : [];
      if (gaps.length > 0) {
        const g = gaps[0]!; names = [g.name];
        r = renderSentence('On the Regular plans\' cost above Direct, {name:top} pays the most: about {money:rs} a year more than its Direct plan, {bps:bp} on its value.', { top: g.name, rs: houseCr(g.rs / 1e7), bp: g.bp }, ctx(names));
      }
    } else if (f.testId === 'CIO-D2') {
      const book = facts.totalValueCr.kind === 'value' ? facts.totalValueCr.v : 0;
      const rows = book > 0 ? readingsOf(facts, book) : [];
      const n = (k: string): number => rows.filter((x) => x.reading === k).length;
      const fof = rows.some((x) => x.reading === 'role' && facts.funds.some((y) => y.key === x.fund && isTrackerFundOfFunds(y.category, y.label))); // CR-0044
      const parts = ([
        [n('earns-its-place'), 'reads as a consistent outperformer', 'read as consistent outperformers'], [n('average'), 'reads in line with peers', 'read in line with peers'],
        [n('review'), 'reads as a persistent underperformer', 'read as persistent underperformers'], [n('role'), fof ? 'is a fund of funds that holds index funds, held for its role' : 'is an index fund held for its role', fof ? 'are index funds, or funds of funds that hold them, held for their role' : 'are index funds held for their role'],
        [n('unscored'), 'has too short a history to read', 'have too short a history to read'],
      ] as Array<[number, string, string]>).filter((x) => x[0] > 0);
      // at most four numbers in the sentence: the total is left out when five groups are counted
      if (rows.length > 1 && parts.length > 0) {
        const view: Record<string, number> = { n: rows.length };
        const segs = parts.map(([k, one, many], i) => { view[`k${i}`] = k; return `{count:k${i}} ${k === 1 ? one : many}`; });
        const list = segs.length === 1 ? segs[0] : `${segs.slice(0, -1).join(', ')} and ${segs[segs.length - 1]}`;
        r = renderSentence(parts.length >= 4 ? `On the funds' standing against their peers, ${list}.` : `On the funds' standing against their peers, of the {count:n} equity funds ${list}.`, view, ctx([]));
      }
    } else if (f.testId === 'CIO-C2') {
      const x = f.figures as unknown as { largest: { label: string; directCr: number; viaFundsCr: number; funds: number } | null };
      if (x.largest && x.largest.viaFundsCr > 0) {
        names = [x.largest.label];
        r = renderSentence('On the shares held both directly and through the funds, the largest overlap is {name:co}: {money:d} held directly and {money:v} more through {count:k} {text:fw}.',
          { co: x.largest.label, d: x.largest.directCr, v: x.largest.viaFundsCr, k: x.largest.funds, fw: x.largest.funds === 1 ? 'fund' : 'funds' }, ctx(names));
      }
    } else if (f.testId === 'CIO-D1') {
      const eq = facts.funds.filter((x) => f.subjects.includes(x.key) && x.perf.kind === 'value' && typeof x.perf.v.r3y === 'number' && typeof x.perf.v.bm3y === 'number')
        .map((x) => { const p = (x.perf as { v: { r3y: number; bm3y: number } }).v; return { name: fundName(x.label), gap: (p.r3y - p.bm3y) * 100, cr: fundCr(x) }; })
        .filter((g) => g.gap < 0).sort((a, b) => a.gap - b.gap || (a.name < b.name ? -1 : 1));
      if (eq.length > 0) {
        names = [eq[0]!.name];
        r = renderSentence('Among the funds behind their benchmarks, {name:w} trails by the most over three years, {bps:gap} a year on {money:cr}.', { w: eq[0]!.name, gap: -eq[0]!.gap, cr: eq[0]!.cr }, ctx(names));
      }
    } else if (f.testId === 'CIO-F1' && (f.figures as { issuer?: unknown }).issuer) { // W-211: the positive F1 (no issuer over the limit) has no issuer
      const x = f.figures as unknown as F1Figures;
      names = [x.issuer.label];
      // CR-0040 (V-234 D3): "the largest issuer" only of the first row of the issuer table
      const lead = x.notLargestRow ? 'On an issuer above the limit' : 'On the largest issuer';
      r = renderSentence(x.directCr > 0 ? `${lead}, {name:i} is held for {money:direct} directly and {money:via} through the funds, across {count:lines} {text:lw}.`
        : `${lead}, {name:i} is held only through the funds, {money:via} across {count:lines} {text:lw}.`,
        { i: x.issuer.label, direct: x.directCr, via: x.viaFundsCr, lines: x.lines, lw: x.lines === 1 ? 'line' : 'lines' }, ctx(names));
    }
    if (r) return { item: { text: r.text, findingIds: [], evidence: [], links: [f.id], names }, finding: f };
  }
  return null;
}

/** W-217: the source does not carry the amount in default (the current page): the quiet line says nothing of a default. */
const defaultUnknown = (facts: PortfolioFacts | undefined): boolean => { const q = facts?.stage2?.debtQuality; return !!q && q.kind === 'value' && q.v.inDefaultCr === null; };

/** The neutral line of a page with nothing to report: the money it read (the facts' own values, summed) and, test by test,
 * what was found quiet or could not be read. A clause is said only for a result that supports it. */
function emptyLine(id: Stage2PageId, facts: PortfolioFacts | undefined, results: readonly TestResult[]): PageItem {
  const sum = (xs: number[]): number => xs.reduce((t, x) => t + x, 0);
  const res = (t: string): TestResult | undefined => results.find((x) => x.testId === t);
  const quiet = (t: string): boolean => res(t)?.kind === 'silent';
  const reason = (t: string): string => { const r = res(t); return r && 'reason' in r ? r.reason : ''; };
  const parts: string[] = [];
  const book = facts && facts.totalValueCr.kind === 'value' ? facts.totalValueCr.v : null;
  let lead = ''; let view: Record<string, unknown> = { book };
  if (id === 'quality') {
    const cr = facts ? sum(facts.funds.filter(isEquityFund).map(fundCr)) : 0;
    if (quiet('CIO-D3')) parts.push(/no active diversified/.test(reason('CIO-D3')) ? 'no actively managed diversified fund is large enough to read on its risk' : 'no fund of size is behind its category on alpha while taking its benchmark\'s full falls');
    else if (res('CIO-D3')?.kind === 'not-evaluated') parts.push('the funds\' three-year risk records are not on file');
    if (quiet('CIO-D4')) parts.push('no one line carries the gain');
    if (quiet('CIO-C3')) parts.push(`no large line${reason('CIO-C3').includes(OR_HOLDER) ? ` other than ${OR_HOLDER}` : /index fund/.test(reason('CIO-C3')) ? ' other than an index fund or ETF' : ''} trails its benchmark on the client's cash flows`);
    lead = cr > 0 ? 'Nothing to report on the {money:cr} in equity funds' : 'Nothing to report on fund quality: the {money:book} portfolio holds no equity fund';
    view = { cr, book };
  } else if (id === 'cost') {
    if (quiet('CIO-H2C')) parts.push('the cost is within the profile\'s ceiling');
    if (quiet('CIO-H1')) parts.push('no Regular plan of size has a cheaper Direct plan on file');
    if (quiet('CIO-H3')) parts.push(/no fund of funds$/.test(reason('CIO-H3')) ? 'no fund of funds is held' : 'no fund of funds is large enough to matter');
    lead = book !== null ? 'Nothing to report on the cost of the {money:book} portfolio' : 'Nothing to report on cost';
  } else if (id === 'debt') {
    const cr = facts ? sum(facts.holdings.filter((h) => h.assetClass === 'Debt').map((h) => val(h.valueCr) ?? 0)) : 0;
    if (cr > 0) {
      if (quiet('CIO-F2')) parts.push(/under \d+% of the book/.test(reason('CIO-F2')) ? 'the debt held through funds is too slight a part of the portfolio for a credit reading' : `paper rated AA or below is under a tenth of the debt held through funds${defaultUnknown(facts) ? '' : ', with none in default'}`);
      if (quiet('CIO-F1') && facts?.detail && singleIssuerWithin(facts.detail)) parts.push('no issuer is above the single-issuer limit');
      if (quiet('CIO-I2')) parts.push('the modified duration is inside the profile\'s band');
      if (/no bond directly/.test(reason('CIO-F3'))) parts.push('no bond is held directly');
    }
    lead = cr > 0 ? 'Nothing to report on the {money:cr} in debt holdings' : 'Nothing to report on debt: the {money:book} portfolio holds none';
    view = { cr, book };
  } else {
    const alts = facts ? facts.holdings.filter((h) => h.product.kind === 'value' && (h.product.v === 'PMS' || h.product.v === 'AIF') && (val(h.valueCr) ?? 0) > 0) : [];
    if (alts.length > 0) {
      if (quiet('CIO-G1')) parts.push(/under \d+$/.test(reason('CIO-G1')) ? (alts.length === 1 ? 'a single line cannot fragment the sleeve' : 'the lines are too few to fragment the sleeve') : (alts.length === 1 ? 'the line is a slight part of the portfolio' : 'the lines are a slight part of the portfolio'));
      if (quiet('CIO-G3')) parts.push(/holds no AIF/.test(reason('CIO-G3')) ? 'no AIF is held' : 'no AIF held three years is below the money put in');
    }
    lead = alts.length > 0 ? 'Nothing to report on the {money:cr} in {count:n} PMS and AIF {text:lines}' : 'Nothing to report: the {money:book} portfolio holds no PMS strategy or AIF';
    view = { cr: sum(alts.map((h) => val(h.valueCr)!)), n: alts.length, lines: alts.length === 1 ? 'line' : 'lines', book };
  }
  const tail = parts.length === 0 ? '' : `: ${parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`}`;
  const r = renderSentence(`${lead}${tail}.`, view, { items: {}, names: [] });
  return blank(r?.text ?? `${lead}.`);
}

/** The ids of the findings a page prints, a merged finding's children included (select.ts merges them for page 1). */
export function printedFindings(pages: ReadonlyArray<PageText | null>, run: InsightRunAll): Set<string> {
  const ids = new Set(pages.flatMap((p) => (p ? p.sections.flatMap((s) => s.items.flatMap((i) => i.findingIds)) : [])));
  const pool = [...run.selection.ranked, ...run.selection.supporting, ...run.selection.toConfirm];
  for (const f of pool) if (ids.has(f.id)) for (const c of f.children ?? []) ids.add(c.id);
  return ids;
}

/** The title of the tracking table (pages-stage2-tables.ts trackingTable), as the pointer names it. */
export const TRACKING_TABLE_TITLE = 'Index funds and ETFs against their own index';
const COUNT_WORD = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
const countWord = (n: number): string => COUNT_WORD[n] ?? String(n);

/** W-226 (V-201 follow-up): the quality page's pointer to the tracking table when its sentences leave out index-fund
 * readings (no room, or past a section's limit) or shorten one (its later sentences moved to its evidence); null when every
 * index-fund reading is printed whole. */
function trackingPointer(by: Record<Section, InsightFinding[]>, drafts: Record<Section, Draft[]>, allot: ReadonlyMap<Draft, number>): string | null {
  const d6 = (['attention', 'confirm', 'right', 'neutral'] as const).flatMap((sec) => by[sec].filter((f) => f.testId === 'CIO-D6'));
  if (d6.length === 0) return null;
  const ds = (['attention', 'confirm', 'right', 'neutral'] as const).flatMap((sec) => drafts[sec].filter((d) => d.f?.testId === 'CIO-D6'));
  const printed = ds.filter((d) => allot.has(d));
  const left = d6.length - printed.length;
  const short = printed.filter((d) => allot.get(d)! < d.sents.length).length;
  if (left <= 0 && short === 0) return null;
  const where = `the table below, ${TRACKING_TABLE_TITLE}, gives each fund's own figures and its standing against the other funds of its index`;
  const leftPart = left > 0 ? `${countWord(left)} more index-fund reading${left === 1 ? ' is' : 's are'} not printed here` : '';
  const shortPart = short > 0 ? `${left > 0 ? countWord(short) : short === 1 ? 'the' : countWord(short)} index-fund reading${short === 1 ? '' : 's'} above ${short === 1 ? 'is' : 'are'} shortened to fit` : '';
  const lead = [leftPart, shortPart].filter((x) => x !== '').join(' and ');
  return `${lead[0]!.toUpperCase()}${lead.slice(1)}: ${where}.`;
}

/** At most this many sentences of a page's own (D257 1a), the line on the page-1 conclusion aside. */
export const STAGE2_OWN_SENTENCES = 4;

type Draft = { item: PageItem; sents: string[]; keep: number; f: InsightFinding | null; tax: string[] };

/** The four pages. */
export function stage2Pages(input: Stage2PageInput, page: PageState = newPage()): Stage2Page[] {
  const all = [...fired(input.run.results), ...fired(input.stage2)];
  const results = [...input.run.results, ...input.stage2];
  const x4 = all.find((f) => f.testId === 'CIO-X4') ?? null;
  const out: Stage2Page[] = [];
  let x4Placed = false;
  for (const id of ['quality', 'cost', 'debt', 'alternates'] as const) {
    const mine = all.filter((f) => pageOf(f, all) === id).sort(order);
    const classOf: Record<string, EvidenceClass> = {};
    const by: Record<Section, InsightFinding[]> = { attention: [], right: [], confirm: [], neutral: [] };
    const refs = mine.filter((f) => input.onPage1?.has(f.id));
    // a rate breach under the floor is information: one sentence under "For information", never an item (D255, D257 2)
    const support = mine.filter((f) => f.testId === 'CIO-I2' && (f.figures as unknown as I2Figures).supportingOnly);
    for (const f of mine) { const sec = sectionOf(f); if (!support.includes(f) && !refs.includes(f) && sec) by[sec].push(f); }
    const drafts: Record<Section, Draft[]> = { attention: [], right: [], confirm: [], neutral: [] };
    for (const sec of ['attention', 'confirm', 'right', 'neutral'] as const) {
      for (const f of by[sec].slice(0, LIMITS[sec])) {
        const o = itemOf(f, page);
        if (!o) continue;
        // the tax of acting is priced only beside a finding that is itself material and printed (D257 4)
        const inItem = x4 !== null && x4.rows.holdings.length > 0 && x4.rows.holdings.every((h) => (h.fundKey !== null && f.subjects.includes(h.fundKey)) || f.subjects.includes(h.id));
        const tax = !x4Placed && sec === 'attention' && f.material && pricedBy(f, x4) ? x4Line(x4!, 0, inItem).sentences : [];
        if (tax.length > 0) x4Placed = true;
        drafts[sec].push({ ...o, f, tax });
      }
    }
    for (const f of support) {
      const v = i2View(f);
      const t = renderSentence(I2_CLAUSES.claim.find((p) => p.id === 'i2.c.just')!.sentences[0]!, v, { items: {}, names: [v.profile] })?.text;
      if (t) drafts.neutral.push({ item: { ...blank(t, [v.profile]), findingIds: [f.id] }, sents: [t], keep: 1, f, tax: [] });
    }
    // the page's own sentences, at most four: the warnings first, then what is right, then information; an item keeps at
    // least its claim (and its class marker); what does not fit goes to its evidence rows; an item with no room is left to
    // the evidence table
    let room = STAGE2_OWN_SENTENCES;
    const sections: PageSection[] = [];
    const placed: Record<Section, PageItem[]> = { attention: [], right: [], confirm: [], neutral: [] };
    const SECS = ['attention', 'confirm', 'right', 'neutral'] as const;
    // first what each item cannot do without, in that order; then the rest of the room, in the same order
    const allot = new Map<Draft, number>();
    for (const sec of SECS) for (const d of drafts[sec]) { const need = Math.min(d.sents.length, Math.max(1, d.keep)); if (room >= need) { allot.set(d, need); room -= need; } }
    for (const sec of SECS) for (const d of drafts[sec]) { const a = allot.get(d); if (a === undefined) continue; const more = Math.min(room, d.sents.length - a); allot.set(d, a + more); room -= more; }
    for (const sec of SECS) {
      for (const d of drafts[sec]) {
        const own = allot.get(d);
        if (own === undefined) continue;
        let text = d.sents.slice(0, own);
        let rest = d.sents.slice(own);
        // a class marker that falls outside the room replaces the last sentence kept
        const mk = d.f && d.f.evidenceClass !== 'high' ? d.sents.findIndex((x) => marks(d.f!, x)) : -1;
        if (mk >= own && own > 1) { rest = [text[own - 1]!, ...rest.filter((x) => x !== d.sents[mk])]; text = [...text.slice(0, own - 1), d.sents[mk]!]; }
        const tax = d.tax.slice(0, Math.max(0, Math.min(2, room)));
        room -= tax.length;
        const it: PageItem = { ...d.item, text: [...text, ...tax].join(' '), evidence: [...rest, ...d.item.evidence, ...d.tax.slice(tax.length)] };
        if (d.tax.length > 0 && tax.length > 0) { it.findingIds.push(x4!.id); classOf[x4!.id] = x4!.evidenceClass; }
        else if (d.tax.length > 0) x4Placed = false;
        for (const fid of it.findingIds) { const g = all.find((x) => x.id === fid); if (g) classOf[fid] = g.evidenceClass; }
        placed[sec].push(it);
      }
    }
    const pointer = id === 'quality' ? trackingPointer(by, drafts, allot) : null;
    const sl = supportLine(refs, input.facts);
    if (sl) sections.push({ heading: 'Behind the key observation', items: [sl.item] });
    if (placed.attention.length > 0) sections.push({ heading: 'Needs attention', items: placed.attention });
    if (placed.right.length > 0) sections.push({ heading: 'What is right', items: placed.right });
    if (placed.confirm.length > 0) sections.push({ heading: 'To confirm', items: placed.confirm });
    if (placed.neutral.length > 0) sections.push({ heading: 'For information', items: placed.neutral });
    if (sections.length === 0) sections.push({ heading: 'Nothing to report', items: [emptyLine(id, input.facts, results)] });
    const evidence = !input.facts ? { tables: [], charts: [] } : id === 'quality' ? qualityEvidence(input.facts) : id === 'cost' ? costEvidence(input.facts) : id === 'debt' ? debtEvidence(input.facts) : alternatesEvidence(input.facts);
    out.push({ id, text: { title: STAGE2_PAGE_TITLES[id], sections }, purpose: STAGE2_PAGE_PURPOSE[id], classOf, evidence, supports: sl ? [sl.finding.id] : [], ...(pointer ? { pointer } : {}) });
  }
  return out;
}
