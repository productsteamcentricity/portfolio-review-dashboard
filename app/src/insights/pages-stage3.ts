// The four pages of stage 3 (W-227; the owner's Part H section 16, pages 3, 12, 14 and 15; FRAMEWORK c and d): "Economic
// look-through", "Liquidity and cash flow", "Discussion points" and "Data and methodology". Pure builders in the shape of
// the stage-2 pages (pages-stage2.ts): no screen, no slide, no view model, nothing registered in select.ts or pages.ts.
// Each page has:
//   (a) at most four sentences of its own under the house headings: the stage-3 findings that belong to it ("Needs
//       attention", "What is right", "To confirm"), then "For information", which holds what is not a finding: the page's
//       own figures, read from its evidence. A page with neither has one line, "Nothing to report", with what was read;
//   (b) its evidence tables (pages-stage3-tables.ts), with totals that are the dashboard's own section figures;
//   (c) the data of its one chart (look-through: the sector bar and the company table; liquidity: the buckets; data and
//       methodology: one table; discussion points: a numbered list, no chart).
// A supporting page carries its own evidence and never points away to another page. No figure is printed twice on a page
// in two units, and a name once. A liquidity bucket that rests on a default says so in its table's note, never in a
// sentence; page 12 says nothing of the client's needs. Every discussion point is a question for the meeting, or, when its
// evidence is data limited, what must be confirmed first; never an instruction. One page state runs through the pages, so
// a phrasing is not repeated. Deterministic: same run, same text.

import type { EvidenceClass, InsightFinding, TestResult } from './finding.ts';
import type { PortfolioFacts } from './facts.ts';
import { composeObservation, newPage, type PageState } from './language/compose.ts';
import { trimmed, type PageItem, type PageSection, type PageText } from './language/pages-text.ts';
import { renderSentence } from './language/template.ts';
import { INFERENCE_MARKERS, splitSentences } from './language/lint.ts';
import { date, fundName, joinList } from './language/format.ts';
import './language/bank/stage3-lookthrough.ts';
import './language/bank/stage3-liquidity.ts';
import { pointBase, pointParts, pointText, subjectOf, zeroAmountPoint } from './language/bank/stage3-points.ts';
import { addYears } from './stage3/liquidity.ts';
import type { Stage3Run } from './stage3/run.ts';
import type { DiscussionPoint } from './stage3/priorities.ts';
import { STAGE3_DEFAULTS } from './stage3/defaults.ts';
import type { Wrapper } from './stage3/lookthrough.ts';
import { wrapperOf } from './stage3/lookthrough.ts';
import { expLines } from './exposure.ts';
import { liquidityEvidence, lookThroughEvidence, methodologyEvidence, pointsEvidence, printedGaps, printedSources, type Stage3Display } from './pages-stage3-tables.ts';
import type { PageEvidence } from './pages-stage2-tables.ts';
import { printChart, printTable } from './pages-stage2-tables.ts';
import { printPage } from './language/pages-text.ts';

export type Stage3PageId = 'lookthrough' | 'liquidity' | 'points' | 'methodology';
export type Stage3Point = { n: number; rank: number; text: string; names: string[]; tier: 'confirmed' | 'to-confirm'; cls: EvidenceClass; findingIds: string[] };
export type Stage3Page = {
  id: Stage3PageId; text: PageText;
  evidence: PageEvidence;
  /** What the screen shows first: the page's one chart or table, or its numbered list. */
  display: Stage3Display[];
  /** Page 14 only: the numbered points, each a question or what must be confirmed first. */
  points?: Stage3Point[];
  /** Points no phrasing could word: kept as data in the points table, counted here. */
  unworded?: number;
  purpose: string;
  /** The evidence class of each finding the page prints, by finding id (for the inference lint). */
  classOf: Record<string, EvidenceClass>;
};
export type Stage3PageInput = {
  facts: PortfolioFacts; stage3: Stage3Run;
  /** The results of stages 1, 2 and 3 (the discussion points read their findings' figures). */
  results: readonly TestResult[];
};

export const STAGE3_PAGE_TITLES: Readonly<Record<Stage3PageId, string>> = {
  lookthrough: 'Economic look-through', liquidity: 'Liquidity and cash flow', points: 'Discussion points', methodology: 'Data and methodology',
};
export const STAGE3_PAGE_PURPOSE: Readonly<Record<Stage3PageId, string>> = {
  lookthrough: 'The companies and sectors the client owns once the funds are opened up, directly and through each kind of product, and what could not be opened.',
  liquidity: 'How soon each holding can become cash under its own terms, from what the files carry; nothing here speaks of the client\'s needs.',
  points: 'The matters the findings raise for the meeting, in the order of the observations, each as a question or as what must be confirmed first.',
  methodology: 'The valuation date, the sources and their dates, what each analysis could read, and the inputs not on file.',
};

/** At most this many sentences of a page's own. */
export const STAGE3_OWN_SENTENCES = 4;
const PAGE_OF: Readonly<Record<string, Stage3PageId>> = { 'CIO-B7': 'lookthrough', 'CIO-E3': 'liquidity' };

const fired = (rs: readonly TestResult[]): InsightFinding[] => rs.flatMap((r) => (r.kind === 'fired' ? r.findings : []));
const blank = (text: string, names: string[] = []): PageItem => ({ text, findingIds: [], evidence: [], links: [], names });
const marks = (f: InsightFinding, x: string): boolean => (f.evidenceClass === 'data-limited' ? /\bto be confirmed\b/i.test(x) : INFERENCE_MARKERS.some((re) => re.test(x)));
const say = (tpl: string, view: Record<string, unknown>, names: string[] = []): PageItem | null => {
  const r = renderSentence(tpl, view, { items: {}, names });
  return r ? blank(r.text, names) : null;
};

type Section = 'attention' | 'right' | 'confirm' | 'neutral';
const sectionOf = (f: InsightFinding): Section => (f.severity === 'positive' ? 'right' : f.evidenceClass === 'data-limited' ? 'confirm' : f.material ? 'attention' : 'neutral');
const order = (a: InsightFinding, b: InsightFinding): number => b.materiality - a.materiality || b.affectedValueCr - a.affectedValueCr || (a.id < b.id ? -1 : 1);

/** A finding's item: its sentences, the claim first and the class marker kept (stage 2's rule). */
function draftOf(f: InsightFinding, page: PageState): { item: PageItem; sents: string[]; keep: number } | null {
  const o = composeObservation(f, page);
  if (!o) return null;
  const { kept, dropped } = trimmed(o.sentences);
  let sents = kept.map((s) => s.text);
  const rest = dropped.map((s) => s.text);
  if (f.evidenceClass !== 'high' && !sents.some((x) => marks(f, x))) {
    const at = rest.findIndex((x) => marks(f, x));
    if (at >= 0) { const [m] = rest.splice(at, 1); if (sents.length > 1) rest.unshift(sents.pop()!); sents = [...sents, m!]; }
  }
  const mk = f.evidenceClass !== 'high' ? sents.findIndex((x) => marks(f, x)) : -1;
  return { item: { text: sents.join(' '), findingIds: [f.id], evidence: rest, links: [], names: o.names }, sents, keep: mk > 0 ? mk + 1 : 1 };
}

/** The page's sections: the findings first (at least their claim and marker), then the information lines, in the room
 * left of the four sentences; "Nothing to report" alone when there is neither. */
function assemble(findings: readonly InsightFinding[], info: ReadonlyArray<{ sec: 'neutral' | 'confirm'; item: PageItem }>, nothing: PageItem, page: PageState, classOf: Record<string, EvidenceClass>): PageSection[] {
  let room = STAGE3_OWN_SENTENCES;
  const placed: Record<Section, PageItem[]> = { attention: [], right: [], confirm: [], neutral: [] };
  const drafts = [...findings].sort(order).map((f) => ({ f, d: draftOf(f, page) })).filter((x): x is { f: InsightFinding; d: NonNullable<ReturnType<typeof draftOf>> } => x.d !== null);
  const allot = new Map<InsightFinding, number>();
  for (const { f, d } of drafts) { const need = Math.min(d.sents.length, d.keep); if (room >= need) { allot.set(f, need); room -= need; } }
  for (const { f, d } of drafts) { const a = allot.get(f); if (a === undefined) continue; const more = Math.min(room, d.sents.length - a); allot.set(f, a + more); room -= more; }
  for (const { f, d } of drafts) {
    const own = allot.get(f);
    if (own === undefined) continue;
    placed[sectionOf(f)].push({ ...d.item, text: d.sents.slice(0, own).join(' '), evidence: [...d.sents.slice(own), ...d.item.evidence] });
    classOf[f.id] = f.evidenceClass;
  }
  for (const x of info) {
    const n = splitSentences(x.item.text).length;
    if (room < n) continue;
    room -= n;
    placed[x.sec].push(x.item);
  }
  const sections: PageSection[] = [];
  if (placed.attention.length > 0) sections.push({ heading: 'Needs attention', items: placed.attention });
  if (placed.right.length > 0) sections.push({ heading: 'What is right', items: placed.right });
  if (placed.confirm.length > 0) sections.push({ heading: 'To confirm', items: placed.confirm });
  if (placed.neutral.length > 0) sections.push({ heading: 'For information', items: placed.neutral });
  if (sections.length === 0) sections.push({ heading: 'Nothing to report', items: [nothing] });
  return sections;
}

const plural = (n: number, one: string, many: string): string => (n === 1 ? one : many);

// ------------------------------------------------------------------------------------------------- page 3

function lookThroughPage(input: Stage3PageInput, page: PageState): Stage3Page {
  const { facts, stage3 } = input;
  const id = 'lookthrough' as const;
  const classOf: Record<string, EvidenceClass> = {};
  const lt = stage3.lookThrough;
  const book = facts.totalValueCr.kind === 'value' ? facts.totalValueCr.v : null;
  const mine = fired(stage3.results).filter((f) => PAGE_OF[f.testId] === id);
  if ('missing' in lt || !(lt.equity.eligibleCr > 0)) {
    const nothing = 'missing' in lt
      ? say('Nothing to report on the {money:book} portfolio\'s companies: the look-through is not on file.', { book }) ?? blank('Nothing to report: the look-through is not on file.')
      : say('Nothing to report: the {money:book} portfolio holds no line with an equity route.', { book }) ?? blank('Nothing to report: no line has an equity route.');
    return { id, text: { title: STAGE3_PAGE_TITLES[id], sections: [{ heading: 'Nothing to report', items: [nothing] }] }, evidence: { tables: [], charts: [] }, display: [], purpose: STAGE3_PAGE_PURPOSE[id], classOf };
  }
  const subjects = new Set(mine.flatMap((f) => f.subjects));
  const info: Array<{ sec: 'neutral'; item: PageItem }> = [];
  const nl = lt.equity.notLooked;
  const cov = say(`Of the {money:elig} in lines that hold equity, {share:cov} is looked through to its companies${nl.length > 0 ? '[, and {money:nl} is not, in {count:k} {text:lw} with no company list on file]' : ''}.`,
    { elig: lt.equity.eligibleCr, cov: lt.equity.coverage, nl: lt.equity.notLookedCr, k: nl.length, lw: plural(nl.length, 'line', 'lines') });
  if (cov) info.push({ sec: 'neutral', item: cov });
  const co = lt.companies[0];
  if (co && !subjects.has(`company:${co.key}`) && co.netCr > 0) {
    const it = say('The largest company held, {name:co}, is {sharepct:p} of the portfolio, through {count:k} {text:pw}[, {money:dir} of it held directly].',
      { co: co.label, p: co.pctOfPortfolio, k: co.products, pw: plural(co.products, 'product', 'products'), dir: co.byWrapper.direct > 0 ? co.byWrapper.direct : null }, [co.label]);
    if (it) info.push({ sec: 'neutral', item: it });
  }
  const sec = lt.sectors.filter((s) => !s.catchAll).sort((a, b) => b.cr - a.cr || (a.key < b.key ? -1 : 1))[0];
  if (sec && !subjects.has(`sector:${sec.key}`)) {
    const it = say('{name:s} is the largest sector, {sharepct:p} of the equity looked through, held through {count:k} {text:pw}.', { s: sec.label, p: sec.pctOfEquity, k: sec.products, pw: plural(sec.products, 'product', 'products') }, [sec.label]);
    if (it) info.push({ sec: 'neutral', item: it });
  }
  const nothing = say('Nothing to report on the {money:cov} of equity looked through.', { cov: lt.equity.coveredCr }) ?? blank('Nothing to report.');
  const sections = assemble(mine, info, nothing, page, classOf);
  const product = new Map<string, Wrapper>(expLines(facts).map((l) => [l.key, wrapperOf(l)]));
  const ev = lookThroughEvidence(lt, product);
  return { id, text: { title: STAGE3_PAGE_TITLES[id], sections }, evidence: { tables: ev.tables, charts: ev.charts }, display: ev.display, purpose: STAGE3_PAGE_PURPOSE[id], classOf };
}

// ------------------------------------------------------------------------------------------------- page 12

function liquidityPage(input: Stage3PageInput, page: PageState): Stage3Page {
  const { facts, stage3 } = input;
  const id = 'liquidity' as const;
  const classOf: Record<string, EvidenceClass> = {};
  const lq = stage3.liquidity;
  const book = facts.totalValueCr.kind === 'value' ? facts.totalValueCr.v : null;
  if ('missing' in lq) {
    const nothing = say('Nothing to report on the liquidity of the {money:book} portfolio: its holdings carry no value.', { book }) ?? blank('Nothing to report: no portfolio total is on file.');
    return { id, text: { title: STAGE3_PAGE_TITLES[id], sections: [{ heading: 'Nothing to report', items: [nothing] }] }, evidence: { tables: [], charts: [] }, display: [], purpose: STAGE3_PAGE_PURPOSE[id], classOf };
  }
  const mine = fired(stage3.results).filter((f) => PAGE_OF[f.testId] === id);
  const e3 = stage3.results.find((r) => (r.testId as string) === 'CIO-E3');
  const d = STAGE3_DEFAULTS;
  const past = date(addYears(facts.asOf, d.e3LockedYears));
  const cr = (b: string): number => lq.buckets.find((x) => x.bucket === b)?.cr ?? 0;
  const info: Array<{ sec: 'neutral' | 'confirm'; item: PageItem }> = [];
  const wk = cr('week') + cr('market');
  if (wk > 0) {
    const it = say('{share:sh} of the portfolio, {money:wk}, is in open-ended funds and listed lines that are redeemed or sold within a week.', { sh: wk / lq.bookCr, wk });
    if (it) info.push({ sec: 'neutral', item: it });
  }
  const np = lq.placements.filter((p) => p.bucket === 'not-placed').sort((a, b) => b.cr - a.cr || (a.id < b.id ? -1 : 1));
  const npCr = np.reduce((t, p) => t + p.cr, 0);
  if (e3?.kind === 'not-evaluated' && npCr > 0) {
    const it = say('Whether the money locked past {text:past} reaches {share:floor} of the portfolio is to be confirmed: {money:np} is not placed, its terms not on file.', { past, floor: d.e3LockedMinShare, np: npCr });
    if (it) info.push({ sec: 'confirm', item: it });
  } else if (npCr > 0) {
    const top = fundName(np[0]!.name);
    const it = say('{money:np}, {share:sh} of the portfolio, is not placed in a bucket: the redemption terms of {count:k} {text:hw} are not on file[, the largest {name:top}].',
      { np: npCr, sh: npCr / lq.bookCr, k: np.length, hw: plural(np.length, 'holding', 'holdings'), top: np.length > 1 ? top : null }, [top]);
    if (it) info.push({ sec: 'neutral', item: it });
  }
  if (mine.length === 0) {
    const it = lq.lockedCr > 0
      ? say('{money:locked}, {share:sh} of the portfolio, has no stated exit or a lock or maturity ending after {text:past}.', { locked: lq.lockedCr, sh: lq.lockedShare, past })
      : say('None of the {money:placed} placed in a bucket is without a stated exit or locked past {text:past}.', { placed: lq.placedCr, past });
    if (it) info.push({ sec: 'neutral', item: it });
  }
  const nothing = say('Nothing to report on the liquidity of the {money:book} portfolio.', { book: lq.bookCr }) ?? blank('Nothing to report.');
  const sections = assemble(mine, info, nothing, page, classOf);
  const ev = liquidityEvidence(lq, lq.reconcile, facts.asOf);
  return { id, text: { title: STAGE3_PAGE_TITLES[id], sections }, evidence: { tables: ev.tables, charts: ev.charts }, display: ev.display, purpose: STAGE3_PAGE_PURPOSE[id], classOf };
}

// ------------------------------------------------------------------------------------------------- page 14

function pointsPage(input: Stage3PageInput): Stage3Page {
  const { facts, stage3 } = input;
  const id = 'points' as const;
  const pr = stage3.priorities;
  const book = facts.totalValueCr.kind === 'value' ? facts.totalValueCr.v : null;
  const byId = new Map(fired(input.results).flatMap((f) => [f, ...(f.children ?? [])]).map((f) => [f.id, f]));
  const points: Stage3Point[] = [];
  let unworded = 0;
  const numbered = new Map<DiscussionPoint, number>();
  // W-232: a point whose amount is zero is not raised, in the list or in its table (stage3-points.ts zeroAmountPoint)
  const raised = pr.points.filter((p) => !zeroAmountPoint(p, byId));
  for (const p of raised) {
    const t = pointText(p, byId);
    if (!t) { unworded++; continue; }
    points.push({ n: points.length + 1, rank: p.rank, text: t.text, names: t.names, tier: p.tier, cls: p.evidenceClass, findingIds: p.findings.map((x) => x.id) });
    numbered.set(p, points.length);
  }
  const sections: PageSection[] = [];
  const items: PageItem[] = [];
  const c = points.filter((p) => p.tier === 'confirmed').length;
  const dl = points.length - c;
  if (points.length > 0) {
    // W-229 (W7): singular and plural by count
    const a = points.length === 1
      ? blank(dl > 0 ? 'One point arises from the findings, to be confirmed before it is discussed.' : 'One point arises from the findings, on figures the files settle.')
      : say(dl > 0 ? '{count:n} points arise from the findings, {count:d} of them to be confirmed before they are discussed.' : '{count:n} points arise from the findings, each on figures the files settle.', { n: points.length, d: dl });
    if (a) items.push(a);
    const { positives: pos, supporting: sup } = pr.leftOut;
    const fw = (k: number): string => plural(k, 'finding', 'findings');
    // W-238 (F9): plain words: a finding under the size that raises a point, never one "below the floors"
    // CR-0036: the same count twice on the page does not open two sentences alike
    const left = pos > 0 && sup > 0 ? say(pos === points.length ? 'Not listed: {count:pos} {text:fw} on what is right and {count:sup} under the size that raises a point.' : '{count:pos} {text:fw} on what is right and {count:sup} under the size that raises a point are not listed.', { pos, sup, fw: fw(pos) })
      : pos > 0 ? say('{count:pos} {text:fw} on what is right {text:be} not listed.', { pos, fw: fw(pos), be: plural(pos, 'is', 'are') })
        : sup > 0 ? say('{count:sup} {text:fw} under the size that raises a point {text:be} not listed.', { sup, fw: fw(sup), be: plural(sup, 'is', 'are') }) : null;
    if (left) items.push(left);
    if (unworded > 0) { const u = say('{count:u} more {text:pw} stay in the table: no question fits their figures yet.', { u: unworded, pw: plural(unworded, 'point', 'points') }); if (u) items.push(u); }
  }
  if (items.length > 0) sections.push({ heading: 'For information', items });
  else sections.push({ heading: 'Nothing to report', items: [say('Nothing to report: no finding of the {money:book} portfolio raises a point for the meeting.', { book }) ?? blank('Nothing to report.')] });
  // W-238 (F10): the table's rows are numbered as the list is; F3: a point on fund houses rests on the mutual fund money
  const ev = pointsEvidence(raised, (p) => subjectOf(p) ?? 'the portfolio', { partsOf: (p) => pointParts(p, byId), numberOf: (p) => numbered.get(p) ?? null, baseOf: (p) => pointBase(p, byId) });
  return { id, text: { title: STAGE3_PAGE_TITLES[id], sections }, evidence: { tables: ev.tables, charts: ev.charts }, display: ev.display, points, unworded, purpose: STAGE3_PAGE_PURPOSE[id], classOf: {} };
}

// ------------------------------------------------------------------------------------------------- page 15

/** W-231: what the holdings of a gap lack, as a plain noun phrase after "without" ("a company list or holdings statement");
 * an implausible return by the input that would settle it; null where the gap's words are not a plain input. */
const WITHOUT_IMPLAUSIBLE: Readonly<Record<string, string>> = {
  'sleeve-above-yield': 'the IRR file\'s cash flows for their debt', 'debt-above-yield': 'the transactions behind their returns',
  'benchmark-mismatch': 'a benchmark of their own asset class', 'short-period': 'a return over a full year',
};
function withoutOf(g: ReturnType<typeof printedGaps>[number]): string | null {
  const imp = g.from.map((r) => /^implausible: ([\w-]+);/.exec(r.input)?.[1]).find((c) => c !== undefined);
  if (imp) return WITHOUT_IMPLAUSIBLE[imp] ?? null;
  if (/,|\bon file for\b/.test(g.text) || !/^(?:a|an|the|enough)\b/.test(g.text)) return null;
  return g.text.replace(/ (?:for|of) the (?:line|holding)$/, '');
}

/** W-247 (review V-215 F2): the IPS rows the IPS section shows outside their limit while the CIO pages leave the breach out
 * for its size: the row's own test fired with a finding that is no positive and under its materiality floor (material false:
 * CIO-H2C's cost under Rs 10 lakh a year and 10 basis points of the book, D236.4). The floors are not changed; the count is
 * said. A breach the pages print anyway for information (CIO-I2's duration just over the band) is not counted. */
const IPS_ROW_TEST: Readonly<Record<string, string>> = { portCost: 'CIO-H2C', snAMC: 'CIO-B4', snScheme: 'CIO-B5', snStock: 'CIO-B1', snSector: 'CIO-B3', snIssuer: 'CIO-F1' };
export function smallIpsDifferences(facts: PortfolioFacts, results: readonly TestResult[]): number {
  const rows = facts.detail?.ips?.kind === 'value' ? facts.detail.ips.v.rows : [];
  const all = fired(results).flatMap((f) => [f, ...(f.children ?? [])]);
  return rows.filter((r) => r.breach && IPS_ROW_TEST[r.key] !== undefined).filter((r) => {
    const fs = all.filter((f) => f.testId === IPS_ROW_TEST[r.key] && f.severity !== 'positive');
    return fs.length > 0 && fs.every((f) => !f.material);
  }).length;
}

function methodologyPage(input: Stage3PageInput): Stage3Page {
  const { facts, stage3 } = input;
  const id = 'methodology' as const;
  const m = stage3.methodology;
  const book = facts.totalValueCr.kind === 'value' ? facts.totalValueCr.v : null;
  const items: PageItem[] = [];
  const src = printedSources(m).filter((s) => !s.name.startsWith('The dashboard'));
  const dated = src.flatMap((s) => s.asOfs).sort();
  // W-231 (follow-up 2): the first sentence says, in plain words, what the page rests on and the heaviest gap a result depends
  // on, with its amount; the gaps as the table prints them, never one true of every portfolio (the exit-load terms, its last line)
  const gs = printedGaps(m);
  const g = gs.find((x) => x.rupeesUnreadCr !== null && !x.universal);
  const span = dated.length > 0 && dated[0] !== dated[dated.length - 1];
  const rests = span ? 'The page rests on the holdings as valued on {text:v} and on sources dated {text:d1} to {text:d2}' : 'The page rests on the holdings as valued on {text:v}';
  const dates = { v: date(m.valuationDate), d1: span ? date(dated[0]!) : null, d2: span ? date(dated[dated.length - 1]!) : null };
  const without = g ? withoutOf(g) : null;
  const a = g && without
    ? say(`${rests}; the largest gap that a result depends on is {money:cr} of holdings without {text:w}.`, { ...dates, cr: g.rupeesUnreadCr, w: without })
    : g ? say(`${rests}; the largest gap that a result depends on is {text:input}, for {money:cr} of holdings.`, { ...dates, cr: g.rupeesUnreadCr, input: g.text })
      : gs.length > 0 ? say(`${rests}; no missing input that a result depends on is tied to the value of a holding.`, dates)
        : say(`${rests}.`, dates);
  if (a) items.push(a);
  const undated = src.filter((s) => s.asOfs.length === 0).map((s) => (/^[A-Z]{2,}\b|^Expense Ratio/.test(s.name) ? `the ${s.name}` : `the ${s.name.charAt(0).toLowerCase()}${s.name.slice(1)}`));
  if (undated.length > 0) {
    const it = say('{count:n} {text:sw} no date of their own: {text:list}.', { n: undated.length, sw: undated.length === 1 ? 'source carries' : 'sources carry', list: joinList(undated) });
    if (it) items.push(it);
  }
  // the coverage stated on its own page (the look-through, the liquidity) is not said again here
  const other = m.coverage.filter((c) => c.share !== null && !/^equity look-through|^liquidity/.test(c.analysis));
  const low = [...other].sort((x, y) => x.share! - y.share! || (x.analysis < y.analysis ? -1 : 1))[0];
  if (low && low.share! < 0.9995) {
    const it = say('Of the other analyses, {text:a} reads least: {share:sh} of {text:b}, with {money:not} not read.', { a: low.analysis, sh: low.share, b: low.base, not: low.notCoveredCr });
    if (it) items.push(it);
  } else if (other.length > 0) {
    // W-244: never the page's other opener ("The page rests on ..."), which the page lint refuses twice
    const it = say('Each of the other {count:n} analyses reads the whole of its base.', { n: other.length });
    if (it) items.push(it);
  }
  // W-229 (W6), W-231: the count of the gaps the table lists, one row an input (the heaviest is named in the first sentence).
  // W-247 (V-215 F2; round 3, V-219 F4): with it, in the same sentence, the IPS section's breaches the CIO pages leave out for
  // size (the floors are unchanged), so both facts print within the page's four sentences; neither: nothing
  const small = smallIpsDifferences(facts, input.results);
  const smallWords = small === 1 ? 'one small difference from the IPS limits is shown in the IPS section and not discussed here'
    : '{count:k} small differences from the IPS limits are shown in the IPS section and not discussed here';
  if (gs.length > 0 || small > 0) {
    const iw = gs.length === 1 ? 'input is' : 'inputs are';
    const it = gs.length > 0 && small > 0 ? say(`In all, {count:n} {text:iw} not on file, and ${smallWords}.`, { n: gs.length, iw, k: small })
      : gs.length > 1 ? say('In all, {count:n} {text:iw} not on file.', { n: gs.length, iw })
        : gs.length === 1 ? null // CR-0036: the one input is the table's one row; a count of one says nothing more
          : small === 1 ? blank('One small difference from the IPS limits is shown in the IPS section and not discussed here.')
            : say(`${smallWords.charAt(0).toUpperCase()}${smallWords.slice(1)}.`, { k: small });
    // within the page's four sentences: when the small differences are in it, it keeps the last place (as in V-215 F2)
    if (it) { if (small > 0 && items.length >= STAGE3_OWN_SENTENCES) items[STAGE3_OWN_SENTENCES - 1] = it; else items.push(it); }
  }
  const own = items.slice(0, STAGE3_OWN_SENTENCES);
  const sections: PageSection[] = own.length > 0 ? [{ heading: 'For information', items: own }]
    : [{ heading: 'Nothing to report', items: [say('Nothing to report on the sources of the {money:book} portfolio.', { book }) ?? blank('Nothing to report.')] }];
  const ev = methodologyEvidence(m, book);
  return { id, text: { title: STAGE3_PAGE_TITLES[id], sections }, evidence: { tables: ev.tables, charts: ev.charts }, display: ev.display, purpose: STAGE3_PAGE_PURPOSE[id], classOf: {} };
}

/** The four pages, in the order of the review: page 3, page 12, page 14, page 15. */
export function stage3Pages(input: Stage3PageInput, page: PageState = newPage()): Stage3Page[] {
  return [lookThroughPage(input, page), liquidityPage(input, page), pointsPage(input), methodologyPage(input)];
}

/** A page as the owner's draft prints it: what it is for, its text, its numbered points, its tables and chart data. */
export function printStage3Page(p: Stage3Page): string {
  const out = [`What the page is for: ${p.purpose}`, '', printPage(p.text).trimEnd(), ''];
  if (p.points && p.points.length > 0) {
    out.push('Points for the meeting');
    for (const x of p.points) out.push(`${x.n}. ${x.text}`);
    out.push('');
  }
  for (const t of p.evidence.tables) out.push(printTable(t), '');
  for (const c of p.evidence.charts) out.push(printChart(c), '');
  return out.join('\n').trimEnd();
}
