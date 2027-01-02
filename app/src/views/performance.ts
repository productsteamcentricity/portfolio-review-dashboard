// View-model of section 5's performance tables (parity row U-41; the live page's renderPerf and filterPerfBuckets,
// 11_app_ui.js:952-983, 1303-1376). Selection, order and words only: engine/returns/performance.ts computes the tables.
//   - one Regular/Direct switch for the whole section (OD-10); the Direct choice exists only when the engine made a
//     Direct list;
//   - each table is captioned with its plan and the as-on date of its own data (KI-083, KI-034): "Equity MF, Direct
//     plans, as on 31 Oct 2026"; PMS, AIF, SIF and Direct Equity have no plan;
//   - the screen hides a fund with no return for any tenor, as the live page did, but names and counts it under the
//     table (the workbook keeps every row);
//   - notes under each table: benchmark series not in the data (KI-073), categories with no benchmark named (OD-7),
//     funds with no Direct plan (KI-054), ETFs shown with their single plan; under the section, the holdings not in any
//     table;
//   - the owner's returns note of 28 Nov 2026 first under every table (RETURNS_NOTE); a since-inception return shown as
//     absolute for a fund under one year old carries a mark and a note, and one not shown is a dash with a
//     note that names the funds and the reason (KI-302);
//   - E-147: the weighted average return of current holdings (mutual funds), 3Y and 5Y, the family then each client
//     (D-023 point 3). Every figure carries its coverage footnote (portfolio-returns.ts footnoteOf), one note per figure;
//     a figure with no source at all is the dash with "no source"; the switch does not change it (each fund is read
//     from its own plan's table).
//   - W-67 (M10u): with an accepted MF Screener data pack, under the weighted table: the pack as a named source with
//     the date the engine gives its table, the funds whose return comes from it, the engine's lists (names not in the
//     pack, funds without a return with the engine's reason, a refusal), each counted, five names then "and K more";
//     the Direct-plan line (default awaiting the owner). No score or rank (D-026). No pack, no line.
// Sentences never contain an en or em dash (D-029).

import type { BucketKey, FundRow, PerfBucket, PerfGroup, PerformanceResult, SinceInception, Tenor, WeightedReturnRow } from '../engine/returns/performance.ts';
import type { CellDisplay } from './format.ts';
import type { DayNumber, Value } from '../model/value.ts';
import type { HoldingId } from '../model/ids.ts';
import { displayCount, displayNumber, displayPct, formatIndian, plainText, plural } from './format.ts';
import { formatDay, ymdToDay } from '../engine/dates.ts';
import { STATUS } from '../model/status.ts';
import { WEIGHTED_TENORS } from '../engine/returns/performance.ts';
import { footnoteOf, TENOR_KEY, WEIGHTED_RETURN_LABEL } from '../engine/returns/portfolio-returns.ts';
import { missing } from '../engine/value.ts';
import { PARTIAL_MARKER } from '../config/formats.ts';
import { noted } from './note-mark.ts';
import { NOT_GIVEN } from '../engine/aggregate/entities.ts';
import type { DeckPerformance, OwnHeading, PackReturnsNote, PerformanceWithPack } from '../data/performance-sources.ts';
import type { ReturnsSource } from '../model/returns.ts';
import { cycleText } from './screener-slot.ts';
import { cleanText } from '../engine/returns/pack-sources.ts';

export type PerformancePlan = 'regular' | 'direct';
/** The owner's sentence (28 Nov 2026), under every performance table and in the workbook's Read Me. */
export const RETURNS_NOTE = 'Returns up to one year are absolute; returns over one year are annualised.';
/** The kind of note of a since-inception return shown as absolute (a fund under one year old; KI-302). */
export const ABSOLUTE_KIND = 'since-inception';

/** Why a since-inception return is not shown, as a note says it (the cell's own reason is longer and names the dates). */
export const SI_NOT_SHOWN_TEXT: Readonly<Record<Extract<SinceInception, { basis: 'not-shown' }>['why'], string>> = {
  'basis-not-stated': 'the data does not state whether its since-inception return is annualised',
  'under-30-days': 'the fund is under 30 days old on the day its data is priced to, and one day of count is a large share of so young a figure',
  'no-inception': 'the data gives no readable inception date and no return of one year or more',
  'no-price-day': 'the day the data is priced to is not known and the fund has no return of one year or more',
  'uploaded-monitor': 'the figures come from an uploaded monitor, which does not state the day they are priced to; without the uploaded monitor the page shows this return from its own monthly data, where the fund is at least 30 days old',
  'inception-not-before-price-day': 'the fund\'s inception is not before the day its data is priced to',
  'cannot-convert': 'the data\'s annualised figure is a loss of 100% or more',
};

export type PerformanceRowVM =
  | { kind: 'group'; name: string }
  | { kind: 'fund'; name: string; marker: string | null; cells: Partial<Record<Tenor, CellDisplay>>; lead: CellDisplay[]; tail: CellDisplay[];
    /** CR-0043, a deck only: every holding the row stands for (one row a fund, whoever holds it). */ holdingIds?: readonly HoldingId[] }
  | { kind: 'bench'; name: string; cells: Partial<Record<Tenor, CellDisplay>> };
/** D212 (the live Performance tab's other columns): `leadHeads` before the returns (Inception, AUM), `tailHeads` after them (the
 * scheme's market-cap split; on Debt MF its yield, maturity and duration). A column no fund of the table has a figure for is left
 * out; a benchmark row has none of them. */
export type PerformanceBucketVM = { key: BucketKey; title: string; cols: Tenor[]; leadHeads: string[]; tailHeads: string[]; rows: PerformanceRowVM[]; notes: string[];
  /** CR-0039: the notes on holdings of the bucket that have no row (not matched, or without returns), their names and the note's words
   * after "1 holding" or "3 holdings", for a slide with room for the count alone; absent when none. */
  notShown?: Array<{ note: string; names: string[]; why: string }> };
/** E-147's table: one row per scope (the family, then each client), the 3Y and 5Y columns, one note per figure. */
export type WeightedReturnsVM = { title: string; cols: string[]; rows: Array<{ name: string; cells: CellDisplay[] }>; notes: string[] };
export type PerformanceVM = {
  plan: PerformancePlan;
  directAvailable: boolean;
  buckets: PerformanceBucketVM[];
  notes: string[];
  /** CR-0039: the holdings in no table, counted without their names (a slide's short form of `notes`); absent when there is none. */
  noTable?: string[];
  empty: string | null;
  /** E-147; null when there is no mutual-fund holding or the engine was given no fund-return sources. */
  weighted: WeightedReturnsVM | null;
};

export const WEIGHTED_TITLE = `${WEIGHTED_RETURN_LABEL.charAt(0).toUpperCase()}${WEIGHTED_RETURN_LABEL.slice(1)} (mutual funds)`;

/** NB-04's coverage footnote with its ISO dates ("as on 2026-10-31") in the screen's format ("as on 31 Oct 2026"), so
 * one date reads one way across section 5 and the sheet (S5 of the follow-up's financial review). */
export function footnoteText(text: string): string {
  return plainText(text.replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (m, y: string, mo: string, d: string) => {
    const day = ymdToDay(Number(y), Number(mo), Number(d));
    return day === null ? m : formatDay(day);
  }));
}

/** The scope's name: "Family", the analyst's client label, else the file's, else "Client not given" (screen and sheet). */
export function scopeName(r: WeightedReturnRow, labels: Readonly<Record<string, string>>): string {
  if (r.clientId === null) return 'Family';
  return plainText(labels[r.clientId] ?? r.clientLabel ?? NOT_GIVEN.client.label);
}

/** The family row's note when some mutual-fund holdings have no client (screen and sheet); null when all have one.
 * "In the row's holdings", not "counted": whether a holding enters the figure is the footnote's to say (one without a
 * positive market value does not). */
export function withoutClientNote(r: WeightedReturnRow): string | null {
  const n = r.clientId === null ? r.withoutClient ?? 0 : 0;
  if (n === 0) return null;
  return `${plural(n, 'mutual-fund holding has', 'mutual-fund holdings have')} no client in the base file: ${n === 1 ? 'it is' : 'they are'} in the Family row's holdings and in no client row's.`;
}

export const PACK_NAME = 'MF Screener data pack';
/** The Direct-plan line (W-67 item 5): the engine builds no Direct table from the pack. */
export const PACK_DIRECT_LINE = `Direct plans: the ${PACK_NAME} gives no Direct-plan returns here; only Regular-plan names are joined to it.`;
const HEAD_NAME: Readonly<Record<ReturnsSource, string>> = {
  'uploaded-mf-monitor': 'uploaded MF Monitor',
  'embedded-mf-monitor': 'MF Monitor (embedded monthly data)',
  'screener-pack': PACK_NAME,
  'analyst-price-file': "analyst's price file",
};

/** A count with its digits grouped as elsewhere on the page ("1,249"; W-67b, financial F5). */
const countText = (n: number): string => formatIndian(n, 0);
const counted = (n: number, one: string, many: string): string => `${countText(n)} ${n === 1 ? one : many}`;

/** At most five items, then "and K more" (W-67). */
export function fiveThenMore(xs: readonly string[]): string {
  return xs.length <= 5 ? names(xs) : `${xs.slice(0, 5).map(plainText).join(', ')} and ${countText(xs.length - 5)} more`;
}

const TWICE = /appears twice in the pack$/;

/**
 * The pack's lines under the weighted table, in the engine's own words (W-67 items 4 and 5; W-67b). The rule sentence is
 * weightedFundReturn's chain: a plan's first table, then only later tables of that table's date; a fund absent from a
 * table goes to the next one, a fund a table lists (with or without the return) has its answer there.
 */
export function packNotes(p: PackReturnsNote): string[] {
  const head = `${PACK_NAME} (cycle ${plainText(cycleText(cleanText(p.cycle).trim()))})`;
  const out: string[] = [];
  if (p.refused !== null) out.push(`${head}: not used for fund returns: ${plainText(p.refused)}.`);
  else {
    const basis = p.asOnBasis === 'manifest' ? "the pack manifest's returns date, as the funds' own dates differ or are not given" : "the date the pack gives its funds' returns";
    const headText = p.head ? `the ${HEAD_NAME[p.head.source]} table, ${dateText(p.head.asOn)}` : null;
    const dated = p.asOn && p.asOn.kind === 'value'
      ? `as on ${formatDay(p.asOn.v)} (${basis})`
      : `with no date (${plainText(p.asOn && p.asOn.kind === 'missing' ? p.asOn.reason : 'not given')})`;
    const lead = `${head}: a source of Regular-plan fund returns after the MF Monitor, ${dated}.`;
    if (headText === null) out.push(`${lead} No earlier table of Regular-plan returns is loaded, so its table is the first: it gives each fund it lists its own answer.`);
    else if (p.asOn && p.asOn.kind === 'value') out.push(`${lead} It gives a fund its return only when its date is the date of the first source's table (${headText}) and no earlier table of that date lists the fund; a table of another date is not used.`);
    else out.push(`${lead} So it gives no fund its return: a table without a date is never read after the first source's table (${headText}).`);
    const filledAny = WEIGHTED_TENORS.some((t) => p.filled[t].length > 0);
    for (const t of WEIGHTED_TENORS) {
      const xs = p.filled[t];
      if (xs.length > 0) out.push(`${TENOR_KEY[t]} return from the ${PACK_NAME} for ${counted(xs.length, 'fund', 'funds')}: ${fiveThenMore(xs)}.`);
    }
    if (!filledAny) {
      const differs = p.asOn?.kind === 'value' && p.head?.asOn.kind === 'value' && p.asOn.v !== p.head.asOn.v;
      out.push(`No fund's 3Y or 5Y return in this table comes from the ${PACK_NAME}.${differs && headText ? ` Its date is not the date of ${headText}.` : ''}`);
    }
    for (const t of WEIGHTED_TENORS) {
      const xs = p.setAside[t];
      // W-67b F1: the engine's rule (an explicit "no return" is never overridden); default awaiting the owner
      if (xs.length > 0) out.push(`${TENOR_KEY[t]} return in the ${PACK_NAME} not used for ${counted(xs.length, 'fund', 'funds')}, as an earlier table of the same date lists ${xs.length === 1 ? 'it' : 'each of them'} without a ${TENOR_KEY[t]} return: ${fiveThenMore(xs)}.`);
    }
  }
  if (p.refused === null || p.unmapped.length > 0) {
    const twice = p.unmapped.filter((u) => TWICE.test(u.reason));
    const notIn = p.unmapped.filter((u) => !TWICE.test(u.reason));
    const listed = (xs: typeof p.unmapped): string => (xs.length > 0 ? `: ${fiveThenMore(xs.map((u) => `${u.name} (${u.reason})`))}` : '');
    const be = (n: number): string => (n === 1 ? 'is' : 'are');
    const twiceText = twice.length > 0 ? `; ${countText(twice.length)} ${be(twice.length)} left out because ${twice.length === 1 ? 'its scheme code appears' : 'their scheme codes appear'} twice in the pack${listed(twice)}` : '';
    out.push(`Joined by AMFI scheme code: ${counted(p.joined, 'Regular-plan name has', 'Regular-plan names have')} a code; ${countText(p.inPack)} ${be(p.inPack)} in the pack; ${countText(notIn.length)} ${be(notIn.length)} not${listed(notIn)}${twiceText}.`);
  }
  if (p.codesLeftOut.length > 0) {
    out.push(`${counted(p.codesLeftOut.length, 'name of the scheme-code list is', 'names of the scheme-code list are')} left out of the join: ${fiveThenMore(p.codesLeftOut.map((x) => `${x.name} (${x.reason})`))}.`);
  }
  if (p.noReturn.length > 0) {
    const reasonOf = (r: PackReturnsNote['noReturn'][number]['reasons']): string => {
      const ks = (['1y', '3y', '5y'] as const).filter((k) => r[k] !== undefined);
      const vs = ks.map((k) => r[k]!);
      return ks.length === 3 && vs.every((v) => v === vs[0]) ? vs[0]! : ks.map((k) => `${k.toUpperCase()}: ${r[k]}`).join('; ');
    };
    out.push(`The pack gives no return the table can use, at one tenor or more, for ${countText(p.noReturn.length)} of the ${counted(p.inPack, 'fund', 'funds')} in it: ${fiveThenMore(p.noReturn.map((x) => `${x.name} (${reasonOf(x.reasons)})`))}.`);
  }
  out.push(PACK_DIRECT_LINE);
  return out;
}

function weightedVM(rows: readonly WeightedReturnRow[] | null | undefined, labels: Readonly<Record<string, string>>, pack?: PackReturnsNote): WeightedReturnsVM | null {
  if (!rows || rows.length === 0) return null;
  const notes: string[] = [];
  const out = rows.map((r) => {
    const name = scopeName(r, labels);
    const cells = WEIGHTED_TENORS.map((t) => {
      const res = r.byTenor[t];
      const foot = footnoteOf(res);
      if (res.figure === null || foot === null) {
        notes.push(`${name}, ${TENOR_KEY[t]}: no source of fund returns, so no figure.`);
        return displayPct(missing(STATUS.NOT_AVAILABLE, 'no source'));
      }
      notes.push(`${name}, ${footnoteText(foot)}`);
      return displayPct(res.figure.value);
    });
    return { name, cells };
  });
  for (const r of rows) { const n = withoutClientNote(r); if (n !== null) notes.push(n); }
  if (out.some((r) => r.cells.some((c) => c.marker === PARTIAL_MARKER))) {
    notes.push(noted('Weighted returns: the marked figure covers only part of the mutual-fund value; its note gives the share and what was left out.'));
  }
  if (pack) notes.push(...packNotes(pack));
  return { title: WEIGHTED_TITLE, cols: WEIGHTED_TENORS.map((t) => TENOR_KEY[t]), rows: out, notes };
}

/** Prints nowhere (CR-0086): a part of the current dashboard's insights bundle, whose bytes this file must not change. */
export const DAGGER = String.fromCharCode(0x2020);
/** The kinds of note a fund's name can have: a scheme with only a Direct plan (or one the plan buys in it, CR-0077), and CR-0036 (item 10) a row,
 * in the Regular list, that stands for a holding of the Direct plan. */
export const DIRECT_ONLY_KIND = 'direct-only';
export const DIRECT_HOLDING_KIND = 'direct-held';

/** "as on 31 Oct 2026"; for an uploaded file whose date text could not be read, that text (S5); else "not given". */
export function dateText(v: Value<DayNumber> | null): string {
  if (v && v.kind === 'value') return `as on ${formatDay(v.v)}`;
  if (v && v.status === STATUS.INVALID_SOURCE) return plainText(v.reason);
  return 'as-on date not given in the data';
}

/** CR-0036: the note of the marked rows, without its mark (the workbook prints no mark). A table that also shows a scheme with
 * only a Direct plan, or one the plan buys in the Direct plan (CR-0077), does not say "as for every fund". */
export const AS_ALL = ', as for every fund of this table';
export const DIRECT_HOLDING_NOTE = "Held in the Direct plan: the figures shown are the Regular plan's, as for every fund of this table.";
export const directHoldingNote = (b: PerfBucket): string => (b.groups.some((g) => g.funds.some((f) => f.plan === 'single-plan' || f.plan === 'direct')) ? DIRECT_HOLDING_NOTE.replace(AS_ALL, () => '') : DIRECT_HOLDING_NOTE);

/**
 * CR-0086: the notes of the two kinds of a table (a slide with several tables prints one for all of them, C-22). With one mark, a table that has
 * both kinds has one note, which names the funds of the shorter list. `bought`: the plan buys one in the Direct plan, with the date of its
 * figures; `all`: every fund of the table shows the Regular plan's figures. `short`: the same in fewer words.
 */
export function directPlanNotes(only: readonly string[], held: readonly string[], o: { bought?: string; all: boolean }): Array<{ text: string; short: string }> {
  const end = o.bought ?? '', buys = o.bought !== undefined;
  const one = (text: string, short: string): Array<{ text: string; short: string }> => [{ text: noted(text), short: noted(short) }];
  const who = (list: readonly string[]): string => [...new Set(list)].join(', ');
  const brief = (list: readonly string[]): string => who(list.map((n) => n.replace(/(?:\(G\))? ?- ?Direct Plan(?: - Growth(?: Option)?)?$/, () => '')));
  if (only.length > 0 && held.length > 0) {
    return only.length <= held.length
      ? one(`Direct plans: the figures shown are the Regular plan's; for ${who(only)} (${buys ? 'in the Direct plan' : 'only a Direct plan'}) that plan's${end}.`, `Direct plans: the Regular plan's figures; for ${brief(only)} that plan's${end}.`)
      : one(`Direct plans: the figures shown are that plan's${end}${buys ? '' : ' (the only plan of these schemes)'}; for ${who(held)} the Regular plan's.`, `Direct plans: that plan's figures${end}; for ${brief(held)} the Regular plan's.`);
  }
  if (only.length > 0) {
    const lead = buys ? 'In the Direct plan' : 'Only a Direct plan';
    return one(`${lead}${buys ? '' : ` (${plural(only.length, 'scheme', 'schemes')})`}: the figures are that plan's${end}.`, `${lead}: that plan's figures${end}.`);
  }
  return held.length === 0 ? [] : one(`Held in the Direct plan: the figures shown are the Regular plan's${o.all ? AS_ALL : ''}.`, "Direct plan held: the Regular plan's figures.");
}

function names(list: readonly string[]): string {
  const xs = list.map(plainText);
  return xs.length <= 1 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;
}

/* a fund whose only figure is a since-inception return that is not shown keeps its row: the dash has a reason (KI-302) */
const hasReturn = (f: FundRow): boolean => Object.values(f.r).some((v) => v !== undefined && v.kind === 'value') || f.si?.basis === 'not-shown';

/** The scheme's inception as the app writes a date; the data's own text when it is no ISO date; a dash when there is none. */
function inceptionCell(text: string | null): CellDisplay {
  const t = (text ?? '').trim();
  if (t === '') return displayNumber(missing(STATUS.NOT_AVAILABLE, 'the data gives no inception date'));
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t);
  const day = m ? ymdToDay(Number(m[1]), Number(m[2]), Number(m[3])) : null;
  return { text: day === null ? plainText(t) : formatDay(day), marker: null, footnoteStatus: null, negative: false };
}

type Fact = { head: string; cell: (f: FundRow) => CellDisplay };
const none = missing(STATUS.NOT_AVAILABLE, 'not in the data');
const LEAD: readonly Fact[] = [
  { head: 'Inception', cell: (f) => inceptionCell(f.inception) },
  { head: 'AUM (Cr.)', cell: (f) => displayCount(f.aum) },
];
/** W-191 (W184-2): the market-cap heads as the current dashboard prints them, in its order (Large, Mid, Small, Others), each
 * figure at two decimals as every percent of the table. */
export const MCAP_HEADS = ['Large', 'Mid', 'Small', 'Others'] as const;
const MCAP: readonly Fact[] = MCAP_HEADS.map((k) => ({ head: k, cell: (f: FundRow) => displayPct(f.mcap[k] ?? none) }));
const DEBT: readonly Fact[] = [
  { head: 'YTM', cell: (f) => displayPct(f.debt.YTM ?? none) },
  { head: 'Avg Mat (yrs)', cell: (f) => displayNumber(f.debt.AvgMat ?? none) },
  { head: 'Mod Dur (yrs)', cell: (f) => displayNumber(f.debt.ModDur ?? none) },
];

function bucketVM(b: PerfBucket, plan: PerformancePlan, directList: boolean, deck: boolean): PerformanceBucketVM {
  const mf = b.key.endsWith(' MF');
  const planText = mf ? (directList ? ', Direct plans' : ', Regular plans') : b.directPlans ? ', Direct plans' : '';
  // A table whose data gives no date says so in its notes, not in its heading.
  const undated = b.asOn.kind === 'missing' && b.asOn.status !== STATUS.INVALID_SOURCE;
  const title = undated ? `${b.key}${planText}` : `${b.key}${planText}, ${dateText(b.asOn)}`;
  const drawn = b.groups.flatMap((g) => g.funds.filter((f) => hasReturn(f) || f.plan === 'no-direct-twin'));
  const has = (x: Fact): boolean => drawn.some((f) => x.cell(f).footnoteStatus === null);
  const lead = LEAD.filter(has);
  const tail = [...(b.mcap ? MCAP : []), ...(b.debt ? DEBT : [])].filter(has);
  const rows: PerformanceRowVM[] = [];
  const unmatched: string[] = [];
  const noReturns: string[] = [];
  const missingBench: string[] = [];
  const notNamed: string[] = [];
  const notRecognised: string[] = [];
  const notAllEquity: string[] = [];
  const indexOnly: string[] = [];
  const noTwin: string[] = [];
  const absolute: string[] = [];
  const siNotShown = new Map<string, string[]>();
  const singlePlan: string[] = [];
  const directHolding: string[] = [];
  const bought: string[] = []; // CR-0077: Direct plans the plan buys, at their own figures
  let boughtAsOn: Value<DayNumber> | null = null;
  for (const g of b.groups) {
    const shown = g.funds.filter((f) => hasReturn(f) || f.plan === 'no-direct-twin');
    /* N10: a fund with no match is not the same as a matched fund whose data has no returns */
    for (const f of g.funds) if (!shown.includes(f)) (f.key === null ? unmatched : noReturns).push(f.name);
    /* KI-480 (D63): a group left off the table still gives its benchmark reasons, as the workbook prints them */
    for (const m of g.missingBenchmarks) missingBench.push(`${m} (${g.label})`);
    if (g.noBenchmarkReason === 'not-named') notNamed.push(g.label);
    else if (g.noBenchmarkReason === 'not-recognised') notRecognised.push(g.label);
    else if (g.noBenchmarkReason === 'not-all-equity') notAllEquity.push(g.label);
    /* D84 (a), the Moderator's decision under the owner's delegation of 10 Dec 2026 (he can overturn it): a group with no
       fund row is not drawn, so no benchmark row stands alone; its reasons are already in the lists above */
    if (shown.length === 0) continue;
    rows.push({ kind: 'group', name: plainText(g.label) });
    /* CR-0047: a heading of its own (deckBuckets) that holds index funds alone has no active fund a benchmark is read for */
    if (deck && (g.label === 'Value Funds' || g.label === 'ELSS Funds') && g.benchmarks.length === 0 && shown.every((f) => f.indexFund)) indexOnly.push(g.label);
    for (const f of shown) {
      if (f.plan === 'no-direct-twin') noTwin.push(f.name);
      if (f.plan === 'single-plan') singlePlan.push(plainText(f.name));
      if (!directList && f.plan === 'direct') { bought.push(plainText(f.name)); if (f.ownAsOn) boughtAsOn = f.ownAsOn; }
      if (f.heldDirect) directHolding.push(plainText(f.name));
      const cells: Partial<Record<Tenor, CellDisplay>> = {};
      for (const c of b.cols) cells[c] = displayPct(f.r[c]!);
      if (f.si?.basis === 'absolute' && cells.SI) { cells.SI = { ...cells.SI, marker: ABSOLUTE_KIND }; absolute.push(plainText(f.name)); }
      if (f.si?.basis === 'not-shown') { const list = siNotShown.get(f.si.why) ?? []; list.push(f.name); siNotShown.set(f.si.why, list); }
      rows.push({ kind: 'fund', name: plainText(f.name), marker: f.plan === 'single-plan' || (!directList && f.plan === 'direct') ? DIRECT_ONLY_KIND : f.heldDirect ? DIRECT_HOLDING_KIND : null, cells, lead: lead.map((x) => x.cell(f)), tail: tail.map((x) => x.cell(f)), ...(deck ? { holdingIds: f.holdingIds } : {}) });
    }
    for (const bm of g.benchmarks) {
      const cells: Partial<Record<Tenor, CellDisplay>> = {};
      for (const c of b.cols) cells[c] = displayPct(bm.r[c]!);
      rows.push({ kind: 'bench', name: plainText(bm.name), cells });
    }
  }
  /* D85 (2), the Moderator's decision under the owner's delegation of 10 Dec 2026 (he can overturn it): a bucket with no
     row draws no table, so the note on how returns are stated is left out; its notes say only why no fund is shown */
  const notes: string[] = rows.length > 0 ? [RETURNS_NOTE] : [];
  if (absolute.length > 0) {
    notes.push(`${noted('Since inception: ')}${absolute.join(', ')} ${absolute.length === 1 ? 'is' : 'are'} under one year old, so ${absolute.length === 1 ? 'its' : 'their'} since-inception return is shown as an absolute return, worked from the data's annualised figure over the days from the fund's inception to the day the data is priced to.`);
  }
  for (const [why, list] of siNotShown) {
    notes.push(`Since-inception return not shown for ${plural(list.length, 'fund', 'funds')} (${names(list)}): ${SI_NOT_SHOWN_TEXT[why as keyof typeof SI_NOT_SHOWN_TEXT]}.`);
  }
  /* D84 (a): the benchmarks' date describes benchmark rows, so it prints only when one is printed */
  if (undated && rows.length > 0) notes.push('The data gives no as-on date for these returns.');
  if (b.hasBenchmarks && b.benchAsOn && rows.some((r) => r.kind === 'bench')) notes.push(b.benchAsOn.kind === 'value' ? `Benchmarks ${dateText(b.benchAsOn)}.` : `Benchmarks: ${dateText(b.benchAsOn)}.`);
  /* a slide prints one sentence for all its tables, from their rows (C-22) */
  if (directList && singlePlan.length > 0) {
    /* N8: the Direct list's single-plan rows show the Regular block's figures, which may be of another date */
    notes.push(noted(`A single plan (${plural(singlePlan.length, 'ETF', 'ETFs')}): the figures are the fund's own, from the Regular plans' data, ${dateText(b.singlePlanAsOn ?? null)}.`));
  }
  const plans = directPlanNotes([...bought, ...(directList ? [] : singlePlan)], directHolding,
    { ...(bought.length > 0 ? { bought: boughtAsOn ? `, ${dateText(boughtAsOn)}` : '' } : {}), all: bought.length + singlePlan.length === 0 });
  notes.push(...plans.map((x) => x.text));
  if (noTwin.length > 0) notes.push(`${plural(noTwin.length, 'fund has', 'funds have')} no Direct plan in the Direct data, so the row is blank: ${names(noTwin)}.`);
  /* D80: the funds left out come before the benchmark reasons, so a short footnote keeps why rows are absent */
  /* W-115c (D122 (1) and (10), D126; the Moderator's decisions under the owner's delegation of 10 Dec 2026, he can overturn
     them): ONE wording on the screen and the slide; a name listed is one of the client's holdings (a fund, a PMS strategy, an
     AIF or a share), so the sentence says "holding" and says it is the returns that are not shown */
  const notShown: NonNullable<PerformanceBucketVM['notShown']> = [];
  const left = (why: string, list: readonly string[]): void => {
    const note = `${plural(list.length, 'holding', 'holdings')} ${why}: ${names(list)}.`;
    notes.push(note);
    notShown.push({ note, names: list.map(plainText), why });
  };
  if (unmatched.length > 0) left(unmatched.length === 1 ? 'is not matched to the return data, so its returns are not shown' : 'are not matched to the return data, so their returns are not shown', unmatched);
  if (noReturns.length > 0) left(noReturns.length === 1 ? 'has no returns in the data and is not shown' : 'have no returns in the data and are not shown', noReturns);
  /* W-115c (same decisions): one wording with the workbook's Note row (exports/xlsx/sheets/performance.ts) */
  if (missingBench.length > 0) notes.push(`Benchmark returns not in the data, so not shown: ${names(missingBench)}.`);
  /* W-115c (D126 (5), amendment c2 of the ticket check TC-21; the Moderator's decision under the owner's delegation of 10 Dec
     2026, he can overturn it): a deck prints one sentence for the categories with no benchmark named and those not
     recognised (the first list's names first), keeping the word "category"; the screen keeps both reasons (the analyst
     needs them). Chosen by the caller's flag, from the two lists: never by matching words. */
  if (deck) {
    const none = [...notNamed, ...notRecognised];
    if (none.length > 0) notes.push(`No benchmark is shown for the ${none.length === 1 ? 'category' : 'categories'} ${names(none)}.`);
  }
  if (indexOnly.length > 0) notes.push(`No benchmark is shown for ${names(indexOnly)}: index funds are not compared with active funds.`);
  if (!deck && notNamed.length > 0) notes.push(`No benchmark is named yet for ${names(notNamed)}.`);
  if (!deck && notRecognised.length > 0) {
    notes.push(notRecognised.length === 1
      ? `The category ${names(notRecognised)} was not recognised, so no benchmark is shown for it.`
      : `The categories ${names(notRecognised)} were not recognised, so no benchmark is shown for them.`);
  }
  if (notAllEquity.length > 0) notes.push(`No benchmark is shown for ${names(notAllEquity)}: an equity index is used for a PMS or AIF group only when every holding in it is an equity holding.`);
  return { key: b.key, title, cols: b.cols, leadHeads: lead.map((x) => x.head), tailHeads: tail.map((x) => x.head), rows, notes, ...(notShown.length > 0 ? { notShown } : {}) };
}

/** CR-0043 (the owner's brief): the deck's form of the tables. Debt MF has the 2Y column where a held fund's return is on file; the Value and
 * the ELSS funds leave "Diversified Funds" for headings of their own after the thematic funds, each with its own category's benchmark; the
 * shares, which have no category, stand under "Shares". */
export function deckBuckets(list: readonly PerfBucket[], deck: DeckPerformance | undefined): PerfBucket[] {
  return list.map((b) => {
    if (b.key === 'Direct Equity') return { ...b, groups: b.groups.map((g) => (g.label === 'Other' ? { ...g, label: 'Shares' } : g)) };
    if (!deck) return b;
    if (b.key === 'Debt MF') {
      const { funds, benchmarks } = deck.debt2Y;
      const none = missing(STATUS.NOT_AVAILABLE, 'no 2Y return in the data');
      if (!Object.values(funds).some((v) => v.kind === 'value')) return b;
      const at = b.cols.indexOf('1Y') + 1;
      return {
        ...b, cols: [...b.cols.slice(0, at), '2Y', ...b.cols.slice(at)],
        groups: b.groups.map((g) => ({
          ...g, funds: g.funds.map((f) => ({ ...f, r: { ...f.r, '2Y': (f.key === null ? undefined : funds[f.key]) ?? none } })),
          benchmarks: g.benchmarks.map((x) => ({ ...x, r: { ...x.r, '2Y': benchmarks[x.name] ?? none } })),
        })),
      };
    }
    if (b.key !== 'Equity MF') return b;
    const headingOf = (f: FundRow): OwnHeading | undefined => deck.ownHeading[f.holdingIds[0] as string];
    const own: PerfGroup[] = [];
    const rest = b.groups.flatMap((g): PerfGroup[] => {
      if (!g.funds.some((f) => headingOf(f) !== undefined)) return [g];
      // each part keeps the benchmarks of its own funds' categories; funds with none leave the group's under the group's own heading only.
      // A benchmark with no figures in the data is named once, on the first part of the group.
      const part = (label: string, funds: FundRow[]): PerfGroup => {
        const named = new Set(funds.filter((f) => !f.indexFund).map((f) => f.bench?.name));
        const mine = g.benchmarks.filter((x) => named.has(x.name));
        return { ...g, label, funds, benchmarks: mine.length === 0 && label === g.label ? g.benchmarks : mine, missingBenchmarks: [] };
      };
      const at0 = own.length;
      for (const h of ['Value Funds', 'ELSS Funds'] as const) { const xs = g.funds.filter((f) => headingOf(f) === h); if (xs.length > 0) own.push(part(h, xs)); }
      const others = g.funds.filter((f) => headingOf(f) === undefined);
      if (others.length > 0) return [{ ...part(g.label, others), missingBenchmarks: g.missingBenchmarks }];
      own[at0] = { ...own[at0]!, missingBenchmarks: g.missingBenchmarks };
      return [];
    });
    if (own.length === 0) return b;
    const after = Math.max(rest.findIndex((g) => /^(Global Funds|Fund of Funds)$/.test(g.label)), -1);
    return { ...b, groups: after === -1 ? [...rest, ...own] : [...rest.slice(0, after), ...own, ...rest.slice(after)] };
  });
}

/** CR-0079: the sentence on the funds that have returns on file but no table; null when there is none. */
export function filedNote(res: Pick<PerformanceResult, 'leftOut'>): string | null {
  const filed = res.leftOut.filter((x) => x.onFile);
  if (filed.length === 0) return null;
  return `${plural(filed.length, 'mutual fund has', 'mutual funds have')} returns on file, but none of the tables carries ${filed.length === 1 ? 'its' : 'their'} kind: ${names(filed.map((x) => x.name))}.`;
}

export function buildPerformanceVM(res: PerformanceWithPack | null, plan: PerformancePlan = 'regular', opts: { clientLabels?: Readonly<Record<string, string>>; /** W-115c: the deck's forms (absent: the screen's) */ deck?: true; /** CR-0043: with `deck`, the deck's sentences on the tables as the engine groups them, without deckBuckets (the workbook) */ asGrouped?: true } = {}): PerformanceVM {
  if (!res) return { plan: 'regular', directAvailable: false, buckets: [], notes: [], empty: 'The performance tables appear once a base file is accepted in section 1.', weighted: null };
  const direct = plan === 'direct' && res.direct !== null;
  const list = direct ? res.direct! : opts.deck === true && opts.asGrouped !== true ? deckBuckets(res.regular, res.deck) : res.regular;
  const notes: string[] = [];
  const noTable: string[] = [];
  const other = res.leftOut.filter((x) => x.reason === 'other-class');
  const unknown = res.leftOut.filter((x) => x.reason === 'mf-class-unknown' && !x.onFile);
  const filed = res.leftOut.filter((x) => x.onFile); // CR-0079: matched, with returns, of a kind no table carries
  if (other.length > 0) {
    const labels = [...new Set(other.map((x) => x.classLabel ?? 'another class'))];
    notes.push(`${plural(other.length, 'holding is', 'holdings are')} of a class with no performance table (${names(labels)}): ${names(other.map((x) => x.name))}.`);
    noTable.push(`${plural(other.length, 'holding', 'holdings')} (${names(labels)}) ${other.length === 1 ? 'has' : 'have'} no performance table.`);
  }
  if (unknown.length > 0) {
    notes.push(`${plural(unknown.length, 'mutual fund has', 'mutual funds have')} no asset class and no reference match, so ${unknown.length === 1 ? 'it is' : 'they are'} in no table: ${names(unknown.map((x) => x.name))}.`);
  }
  if (filed.length > 0) notes.push(filedNote(res)!);
  /* one count for both, never longer than the one for the funds with no record alone */
  const counted = unknown.length + filed.length;
  if (counted > 0) {
    const what = filed.length === 0 ? ' of no known asset class' : unknown.length === 0 ? ' with returns on file' : '';
    noTable.push(`${plural(counted, 'mutual fund', 'mutual funds')}${what} ${counted === 1 ? 'is' : 'are'} in no table.`);
  }
  return {
    plan: direct ? 'direct' : 'regular',
    directAvailable: res.direct !== null,
    buckets: list.map((b) => bucketVM(b, direct ? 'direct' : 'regular', direct, opts.deck === true)),
    notes,
    ...(noTable.length > 0 ? { noTable } : {}),
    empty: list.length === 0 ? 'No holding has a performance table.' : null,
    weighted: weightedVM(res.weighted, opts.clientLabels ?? {}, res.pack),
  };
}
