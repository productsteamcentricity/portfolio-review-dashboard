// The plain words of the client deck (W-115a1): ONE place for every reason, count and data-quality line that a slide of the
// client deck or its speaker notes prints about the observation rules. THE PRINCIPLE (the Moderator's decision D102 under the
// owner's delegation of 10 Dec 2026; he can overturn it): a slide and its speaker notes print no engine key, no status in
// capitals, no rule id, no decision id, no composer reason and no working mark. The screen (views/observations-vm.ts) and the
// workbook (exports/xlsx) keep every technical line, unchanged: nothing here is read by them.
//
// D112 (the Moderator's decision, same delegation): a reason reaches a slide ONLY through the allow-list below, compared
// exactly (a path, a status and, where the path has several producers of that status, the engine's exact reason); nothing is
// detected by matching words or patterns in a reason. A reason not on the list prints the decided bare sentence. The top-10
// share of the Review Snapshot (C-07 c07TopTenNotes) reads the same list (DECK_REASON_ROWS, its row for the top-10 path).
//
// The words: D103, D106 and D109 (Sets 34 to 36, the Moderator's decisions, same delegation) and the binding amendments of
// ticket check 19 (W-115a 1 to 7). The producers each row was checked against are named on the row.

import type { Composition, NotFired } from '../../observations/compose.ts';
import type { Observation } from '../../model/observation.ts';
import type { DayNumber } from '../../model/value.ts';
import { STATUS } from '../../model/status.ts';
import { STATUS_PHRASE } from '../../views/format.ts';
import { NO_COMPANY_LISTED, ONLY_ARBITRAGE_LOOKED_THROUGH, ONLY_ARBITRAGE_SHARES } from '../../engine/lookthrough/equity.ts';
import { deckScopeReason } from '../../views/lookthrough.ts';
import { RULES, TRIGGER_NOT_MET } from '../../observations/rules/index.ts';
import { formatDay, ymdToDay } from '../../engine/dates.ts';
import { CATEGORY_INDEX_DEFAULT, PROXY_DEFAULT } from '../../observations/rules/div-08.ts';
import { diagnosisWithheldLine, fundWeightsLine, passiveOf } from '../../observations/rules/div-03.ts';
import { WORDING_AWAITING_OWNER } from '../../observations/compose.ts';
import { NO_PAIR_ARBITRAGE } from '../../engine/overlap.ts';

/** D103: no fund compared (perf-06.ts's own clause "compared with their benchmarks on at least one reading"). */
export const R_NO_COMPARE = 'no fund could be compared with its benchmark on any reading';
/** D109 (ticket check 19 amendment 2): true for amc.ts:78, :106-107, :118 and adapter.ts:298-302. */
export const R_NO_MF = 'this scope holds no mutual fund of positive value';
/** D103 (the engine's own reason, quants.ts:229). */
export const R_BOOK_TOTAL = 'the mutual-fund book\'s total is not known';
/** D103 (engine/overlap.ts:156, word for word). */
export const R_NO_COMPANY_LIST = 'fewer than two funds of the scope have a company list';
/** D103 E3 (engine/overlap.ts:157, word for word). */
export const R_FEWER_EQUITY_FUNDS = 'the scope holds fewer than two funds with equity';
/** D103 (C-07's own F5/F6 dash reason); W-163 (D189 U8): "portfolio" for "scope". */
export const R_NO_EQUITY = 'this portfolio has no equity looked through';
/** Ticket check 19 amendment 3 (binding): a rule silent because too little equity is looked through (coverage_silent); W-163 (D189 U8). */
export const R_LOW_COVERAGE = 'too little of the portfolio\'s equity is looked through';
/**
 * W-163 (the Moderator's decision D189 (2) U8 under the owner's delegation of 10 Dec 2026; he can overturn it): the deck's words
 * for the clauses above that say "scope" (R_NO_MF stays the screen's, views/quants-vm.ts; the two engine reasons stay the keys
 * the rows compare exactly).
 */
export const DECK_NO_MF = 'this portfolio holds no mutual fund of positive value';
export const DECK_NO_COMPANY_LIST = 'fewer than two funds of the portfolio have a company list';
export const DECK_FEWER_EQUITY_FUNDS = 'the portfolio holds fewer than two funds with equity';
export const DECK_NO_COMPANY_LISTED = 'no holding of the portfolio lists a company: each has no company list, or one whose only lines name no company (cash, the source\'s own "Others") or give no weight';
/** W-163: an engine reason in the deck's words, by exact comparison (D112); W-163 fix round (D193): every other engine reason
 * with "scope" through the look-through's deck list (views/lookthrough.ts deckScopeReason); any other reason as it is. */
export function deckPlainReason(reason: string): string {
  return reason === R_NO_COMPANY_LIST ? DECK_NO_COMPANY_LIST : reason === R_FEWER_EQUITY_FUNDS ? DECK_FEWER_EQUITY_FUNDS : deckScopeReason(reason);
}

/**
 * One row of the allow-list: a missing input's path and status (and, when that pair has producers of different meaning, the
 * engine's exact reason), and the plain clause printed for it. Producers (grepped, W-115a1):
 *  - perf.byFund.vsBenchmark NOT AVAILABLE: adapter.ts:286 (no returns at all), :303 (no fund with a comparable tenor);
 *    framework.ts:251 (path absent) is not reached: returnsMetricsOf always supplies RETURNS_PATHS. Each: no fund compared.
 *  - perf.byFund, perf.byFund.vsBenchmark, quants.fundShare NOT APPLICABLE: adapter.ts:298-302 (no mutual fund in quants),
 *    quants.ts:231 through firstGap (the book has no positive value). Each: no mutual fund of positive value.
 *  - amc.rows NOT APPLICABLE: amc.ts:106-107 (book), :78 and :118 (a share) through amcRows/firstGap. Same.
 *  - amc.top2Pct NOT APPLICABLE: amc.ts:140 (no positive value) ONLY: :141 ("names no fund house") means something else, so
 *    the row compares the reason exactly.
 *  - quants.fundShare INVALID SOURCE DATA: quants.ts:229 (the book's total missing; sumValues, quants.ts:86, makes the book
 *    missing whenever a fund's value is, so :230 is not reached first); the framework's shape guard does not fail on the
 *    adapter's own rows.
 *  - overlap.pairs, overlap.funds: the engine's three reasons of noPair (engine/overlap.ts), compared exactly; a missing
 *    pair figure or fund weight (adapter.ts firstGap) gives the fallback.
 *  - lookthrough.equity.top10Pct NOT AVAILABLE with NO_COMPANY_LISTED: the top-10 note's one plain reason (D112), printed as
 *    the engine words it (C-07). For the rules, lookthrough.equity.* is NOT on this list: those paths have producers that do
 *    not mean "no equity" (equity.ts:50, :120-125); C-07 prints R_NO_EQUITY only from the scope's own equity exposure (the
 *    F5/F6 test), passed in as `equityLookedThrough`.
 */
export type DeckReasonRow = { paths: readonly string[]; status: string; reason?: string; plain: string };
export const DECK_REASON_ROWS: readonly DeckReasonRow[] = Object.freeze([
  { paths: ['perf.byFund.vsBenchmark'], status: STATUS.NOT_AVAILABLE, plain: R_NO_COMPARE },
  { paths: ['perf.byFund', 'perf.byFund.vsBenchmark', 'quants.fundShare', 'amc.rows'], status: STATUS.NOT_APPLICABLE, plain: DECK_NO_MF },
  { paths: ['amc.top2Pct'], status: STATUS.NOT_APPLICABLE, reason: 'the mutual-fund book of the scope has no positive market value', plain: DECK_NO_MF },
  { paths: ['quants.fundShare'], status: STATUS.INVALID_SOURCE, plain: R_BOOK_TOTAL },
  { paths: ['overlap.pairs', 'overlap.funds'], status: STATUS.NOT_AVAILABLE, reason: R_NO_COMPANY_LIST, plain: DECK_NO_COMPANY_LIST },
  { paths: ['overlap.pairs', 'overlap.funds'], status: STATUS.NOT_APPLICABLE, reason: R_FEWER_EQUITY_FUNDS, plain: DECK_FEWER_EQUITY_FUNDS },
  { paths: ['lookthrough.equity.top10Pct'], status: STATUS.NOT_AVAILABLE, reason: NO_COMPANY_LISTED, plain: DECK_NO_COMPANY_LISTED },
]);

/** CR-0076: the engine's two reasons where the only shares looked through are those of arbitrage funds (exact comparison, D112). */
const onlyArbitrageShares = (reason: string): boolean => reason === ONLY_ARBITRAGE_SHARES || reason === ONLY_ARBITRAGE_LOOKED_THROUGH;
/** The plain clause of one missing input, or null (not on the allow-list). Exact comparison only (D112).
 * CR-0076: the overlap's reason where the arbitrage funds are left out is printed as the engine words it, and so is the equity's where
 * those funds have its only shares (they stand here and not in the list above, which the current page's bundle carries). */
export function deckReasonOf(path: string, status: string, reason: string): string | null {
  if (reason === NO_PAIR_ARBITRAGE && status === STATUS.NOT_APPLICABLE && (path === 'overlap.pairs' || path === 'overlap.funds')) return NO_PAIR_ARBITRAGE;
  if (path.startsWith('lookthrough.equity.') && onlyArbitrageShares(reason)) return deckScopeReason(reason);
  const row = DECK_REASON_ROWS.find((r) => r.paths.includes(path) && r.status === status && (r.reason === undefined || r.reason === reason));
  return row ? row.plain : null;
}

/** The engine reasons the top-10 note of the Review Snapshot may print (D112), in their plain words (W-163): this list's row for its path. */
export const TOP10_PLAIN_REASONS: readonly string[] = DECK_REASON_ROWS
  .filter((r) => r.paths.includes('lookthrough.equity.top10Pct') && r.reason !== undefined).map((r) => r.reason!);
/** W-163: the plain words of a top-10 reason on that list, or null (exact comparison, D112); CR-0076: or of the arbitrage funds' reason. */
export function top10PlainReason(reason: string): string | null {
  if (onlyArbitrageShares(reason)) return deckScopeReason(reason);
  return DECK_REASON_ROWS.find((r) => r.paths.includes('lookthrough.equity.top10Pct') && r.reason === reason)?.plain ?? null;
}

/** What the deck knows about the scope beyond the composition: whether its equity is looked through (C-07's F5/F6 test);
 * absent = not known (the fallback is printed). */
export type DeckReasonContext = { equityLookedThrough?: boolean; directDateGap?: DirectDateGap };
/** W-156 (the Moderator's decisions D163 (4)(b), D179 (1) and D181 (2) under the owner's delegation of 10 Dec 2026; he can
 * overturn them): set by the caller (screen-deck.ts) ONLY when every fund of the scope not compared is a Direct-plan fund
 * whose benchmark was refused for the date gap (quants.ts BENCH_DATES_DIFFER, compared exactly) and has a figure of a
 * compared tenor, and both dates are values that differ: the Direct table's as-on, the benchmarks' as-on, and the number of
 * funds not compared (the plural). */
export type DirectDateGap = { directAsOn: DayNumber; benchAsOn: DayNumber; funds: number };
/** The cause after R_NO_COMPARE (D163 (4)(b); D179 (1) for the plural). */
export function dateGapCause(g: DirectDateGap): string {
  return `, because the ${g.funds > 1 ? 'Direct plans\'' : 'Direct plan\'s'} figures (as on ${formatDay(g.directAsOn)}) are of another date than the benchmarks (as on ${formatDay(g.benchAsOn)})`;
}

const ruleOf = (id: string) => RULES.find((r) => r.id === id);

/** A silent result where the rule was evaluated and found nothing: "did not fire". A rule silent because coverage is too low
 * or the data is stale (framework.ts:282-287 and :303-307: status PARTIAL COVERAGE or STALE DATA and a reason other than the
 * framework's TRIGGER_NOT_MET, alone or with the outcome note withOutcomeNotes adds after "; ") could not be assessed (ticket
 * check 19 amendment 3; D109). The status and the exact constant are compared, never words of the reason. */
const triggerNotMet = (reason: string): boolean => reason === TRIGGER_NOT_MET || reason.startsWith(`${TRIGGER_NOT_MET}; `);
export const didNotFire = (r: NotFired): boolean => r.kind === 'silent' && !((r.status === STATUS.PARTIAL || r.status === STATUS.STALE) && !triggerNotMet(r.reason));
/** The rule's outcome note of a "did not fire" result (the text after "trigger not met; "), or null. */
export const outcomeNoteOf = (r: NotFired): string | null => (didNotFire(r) && r.reason.startsWith(`${TRIGGER_NOT_MET}; `) ? r.reason.slice(TRIGGER_NOT_MET.length + 2) : null);

/**
 * The plain reasons why one rule could not be assessed (each distinct clause once), or null for the fallback. A rule with
 * several missing inputs is blocked by each one, so every input on the allow-list is a true reason; when none is, null.
 */
export function plainReasons(r: NotFired, ctx: DeckReasonContext): string[] | null {
  if (r.kind === 'not-evaluated') {
    const out: string[] = [];
    for (const m of r.missing) {
      const q = deckReasonOf(m.path, m.status, m.reason)
        ?? (m.path.startsWith('lookthrough.equity.') && ctx.equityLookedThrough === false ? R_NO_EQUITY : null);
      // W-156 (D163 (4)(b)): the date gap's cause, from the caller's data only (never the reason's words)
      const p = q === R_NO_COMPARE && ctx.directDateGap ? `${q}${dateGapCause(ctx.directDateGap)}` : q;
      if (p !== null && !out.includes(p)) out.push(p);
    }
    return out.length > 0 ? out : null;
  }
  if (r.kind === 'silent' && !didNotFire(r) && r.status === STATUS.PARTIAL) {
    // every coverage-gated input of the rule (the registry) is of the equity look-through
    const gated = Object.values(ruleOf(r.ruleId)?.inputs ?? {}).filter((s) => (s as { coverageGate?: boolean }).coverageGate);
    if (gated.length > 0 && gated.every((s) => (s as { path: string }).path.startsWith('lookthrough.equity.'))) return [R_LOW_COVERAGE];
  }
  return null;
}

/** D103, D109: the lead of a family that could not be assessed: "<Family>: could not be assessed: <r1>; <r2>." (ticket check
 * 19 amendment 1), or the fallback "<Family>: could not be assessed on the data supplied." when any rule has no plain reason. */
export function couldNotBeAssessed(title: string, rows: readonly NotFired[], ctx: DeckReasonContext): string {
  const all: string[] = [];
  for (const r of rows) {
    const p = plainReasons(r, ctx);
    if (p === null) return `${title}: could not be assessed on the data supplied.`;
    for (const x of p) if (!all.includes(x)) all.push(x);
  }
  return `${title}: could not be assessed: ${all.join('; ')}.`;
}
/** W-115d1b (the Moderator's decision D150 (M1) under the owner's delegation of 10 Dec 2026; he can overturn it; ticket item
 * B2): when another test of the family's row is counted (found nothing, or run on the family only), the lead opens with the
 * count of the tests that could not be assessed: "<Family>: 1 test could not be assessed: <r1>; <r2>." ("N tests ..."). With
 * no plain reason for a rule, the fallback sentence above stays unchanged (no count: its words are D109's). */
export function couldNotBeAssessedCounted(title: string, rows: readonly NotFired[], ctx: DeckReasonContext): string {
  const all: string[] = [];
  const count = rows.length === 1 ? '1 test' : `${rows.length} tests`;
  for (const r of rows) {
    const p = plainReasons(r, ctx);
    // W-156 (the Moderator's decision D163 (4)(a) under the owner's delegation of 10 Dec 2026; he can overturn it): the counted
    // fallback carries the count, so the "1 other test ..." sentence after it refers to something
    if (p === null) return `${title}: ${count} could not be assessed on the data supplied.`;
    for (const x of p) if (!all.includes(x)) all.push(x);
  }
  return `${title}: ${count} could not be assessed: ${all.join('; ')}.`;
}

/** D109 / ticket check 19 amendment 6: the count sentences of a status row. */
// W-115d1b (the Moderator's decisions D151 (2) and D148 (2) under the owner's delegation of 10 Dec 2026; he can overturn them;
// ticket check 27 amendment 2, ticket item B1): the fact stays, the program's word "built" goes; "found nothing", never "fire"
export const SOME_NOT_BUILT = 'Some tests of this kind are not yet part of this review.';
/** W-115d1b (D151 (2); ticket check 27 amendment 2): the row of a family none of whose tests is part of this review. */
export const noTestOfKindRow = (title: string): string => `${title}: no test of this kind is part of this review yet.`;
export const otherDidNotFire = (n: number): string => (n === 1 ? '1 other test found nothing.' : `${n} other tests found nothing.`);
export const runOnFamilyOnly = (n: number): string => (n === 1 ? '1 test is run on the family only.' : `${n} tests are run on the family only.`);
/** D109 / amendment 6 (WFM-3 with D103's E9 words): the row of a family evaluated with nothing found. */
export const noFindingRow = (title: string): string => `${title}: no finding on the data supplied.`;
/** D109 / amendment 6: a family's finding printed under "What is working". W-115d1b (the Moderator's decisions D150 (M2) and
 * D148 (1) under the owner's delegation of 10 Dec 2026; he can overturn them; ticket item B3): "1 finding", never "fired". */
export const underWorkingRow = (title: string, working: string): string => `${title}: 1 finding; it is under "${working}".`;
/** D109 / amendments 5, 6: hidden findings (suppressed, gate failed, wording withheld); W-115d1b (D150 (M2), B3). */
export const hiddenRow = (title: string, n: number): string => (n === 1 ? `${title}: 1 finding; its text is not in this deck.` : `${title}: ${n} findings; their texts are not in this deck.`);
/** W-115d1b (D150 (M2), B3): a family's finding whose card the slide leaves out, with the deck's reason. */
export const leftOutRow = (title: string, reason: string): string => `${title}: 1 finding; its text is left out (${reason}).`;

/** A rule's outcome note as its own sentence (E4): the first letter upper-case, a full stop at the end. */
export function noteSentence(note: string): string {
  const t = note.trim();
  if (t === '') return '';
  const s = t.charAt(0).toUpperCase() + t.slice(1);
  return /[.!?]$/.test(s) ? s : `${s}.`;
}

/**
 * E8, the deck form of the picker's noneFiredReason (D103, D106, D109; ticket check 19 amendment 4): "No observation of this
 * scope fired" only when nothing is hidden, else "<n> findings fired; their texts are not printed"; then the counts of the
 * other tests: could not be assessed (not evaluated, not applicable, error, silent for coverage or stale data), did not fire,
 * run on the family only (D119 (2)); a zero part is dropped; no pointer to a section. The picker keeps its own line.
 */
export function noneFiredDeckReason(c: Pick<Composition, 'notFired' | 'suppressed'>, notTestedIds: ReadonlySet<string>): string | null {
  const rows = c.notFired.filter((r) => !notTestedIds.has(r.ruleId));
  const couldNot = rows.filter((r) => !didNotFire(r)).length;
  const didNot = rows.filter(didNotFire).length;
  const tested = c.notFired.filter((r) => notTestedIds.has(r.ruleId)).length;
  const n = c.suppressed.length;
  // every test evaluated and found nothing, nothing hidden: null; the deck then prints NO_FINDING_DECK (screen-deck.ts), the
  // picker keeps its own sentence (R_OBS_NONE)
  if (n === 0 && couldNot === 0 && tested === 0) return null;
  // W-115d1b (the Moderator's decisions D148 (1), (2) and D123 (4) under the owner's delegation of 10 Dec 2026; he can overturn
  // them; ticket item B4): "finding", "found nothing"; the tests counted are the ones without a finding, so "other" when one is
  const lead = n === 0 ? 'No finding for this portfolio' : n === 1 ? '1 finding; its text is not in this deck' : `${n} findings; their texts are not in this deck`;
  const parts = [
    ...(couldNot > 0 ? [`${couldNot} could not be assessed on the data supplied`] : []),
    ...(didNot > 0 ? [`${didNot} found nothing`] : []),
    // D119 (2): one voice, "run"
    ...(tested > 0 ? [`${tested} ${tested === 1 ? 'is' : 'are'} run on the family only`] : []),
  ];
  if (parts.length === 0) return lead;
  const list = parts.length === 1 ? parts[0]! : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]!}`;
  const total = couldNot + didNot + tested;
  return `${lead}; of the ${total}${n > 0 ? ' other' : ''} ${total === 1 ? 'test' : 'tests'}, ${list}`;
}
/** W-115d1b (ticket check 27 amendment 1; D148 (6), D151 (3)): the Review Snapshot's line when the scope shows no finding and
 * noneFiredDeckReason is null (every test evaluated, nothing found, nothing hidden), in place of the picker's words. */
export const NO_FINDING_DECK = 'No finding on the data supplied.';
/** W-115d1b (amendment 1): the Review Snapshot's line in every other deck without an Observations slide, alone. */
export const NO_C13_DECK = 'This deck has no Observations slide.';

/**
 * E6, the deck's data-quality line of a fired finding (D103; ticket check 19 amendment 8): the status read from the
 * COMPOSITION's observation; OK prints nothing (an empty string, no line); a status not OK prints "Data quality: <plain
 * status>." (STALE DATA: "..., as on <date>." from the framework's own stale note, rebuilt exactly as framework.ts words it
 * for one of the rule's input keys; with no date to give, D119 (5): "Data quality: some of the data is out of date."). The
 * framework's notes (optional inputs, coverage ratios) are not printed; the rule's card notes are, without a "<rule id> on
 * this scope: " head (D109; amendment 7). The card notes are the view-model's statusNotes after the observation's own
 * dataQuality.notes (observations-vm.ts card(): [...o.dataQuality.notes, ...card notes]): split by the observation's count,
 * never by text, and without reading an observation's fills in an export (the W-64 L2 guard).
 */
export function deckDataQuality(o: Pick<Observation, 'ruleId' | 'dataQuality'> & { evidence?: Observation['evidence'] }, statusNotes: readonly string[]): string {
  const out: string[] = [];
  const st = o.dataQuality.status;
  if (st === STATUS.STALE) {
    const keys = Object.keys(ruleOf(o.ruleId)?.inputs ?? {});
    const days = o.dataQuality.notes.flatMap((n) => keys.flatMap((k) => {
      const head = `input ${k} is stale, as on `;
      const iso = n.startsWith(head) ? n.slice(head.length) : null;
      const m = iso !== null ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso) : null;
      const d = m ? ymdToDay(Number(m[1]), Number(m[2]), Number(m[3])) : null;
      return d === null ? [] : [d];
    }));
    // D119 (5): with no date to give, "Data quality: some of the data is out of date."
    out.push(days.length > 0 ? `Data quality: ${STATUS_PHRASE[STATUS.STALE]}, as on ${formatDay(Math.min(...days) as never)}.` : 'Data quality: some of the data is out of date.');
  } else if (st !== 'OK') {
    out.push(`Data quality: ${STATUS_PHRASE[st as keyof typeof STATUS_PHRASE] ?? 'not known'}.`);
  }
  const head = `${o.ruleId} on this scope: `;
  const cardNotes = statusNotes.length >= o.dataQuality.notes.length ? statusNotes.slice(o.dataQuality.notes.length) : [];
  for (const line of cardNotes) {
    if (line === '') continue;
    const form = deckCardNoteForm(o, line);
    if (form === null) continue;
    out.push(noteSentence(form.startsWith(head) ? form.slice(head.length) : form));
  }
  return out.join(' ');
}

/**
 * W-115b: the deck forms of the rules' card notes that carry a working mark (the Moderator's decisions D102, D27 a REVISED,
 * D27 b, D122 (3) and D126 (1) under the owner's delegation of 10 Dec 2026; he can overturn each): ONE list of [exported engine
 * constant, deck form or null = not printed], compared by EQUALITY with a whole card-note line, never by matching words (D112).
 * The screen and the workbook keep the engine's line; nothing here is read by them.
 */
export const DECK_NOTE_FORMS: ReadonlyArray<readonly [string, string | null]> = Object.freeze([
  [CATEGORY_INDEX_DEFAULT, 'The category index is the index of the category\'s documented benchmark.'],
  // D27a REVISED (the proxy is picked among the month's fund records)
  [PROXY_DEFAULT, 'The proxy fund is the index fund or ETF of that index with the largest AUM in the month\'s fund data.'],
]);

/** The pair's two funds as DIV-03's evidence lists them (labels, weights, passive flags), or null when the list is not whole. */
function div03FundsOf(evidence: Observation['evidence']): [{ label: string; weightPct: number; passive: boolean | null }, { label: string; weightPct: number; passive: boolean | null }] | null {
  const pair = evidence.map((e) => /^overlap\.pairs\[(\d+),(\d+)\]\.pct$/.exec(e.metric)).find((m) => m !== null);
  if (!pair) return null;
  const fund = (i: string) => {
    const at = (k: string) => evidence.find((e) => e.metric === `overlap.funds[${i}].${k}`)?.value;
    const label = at('label'), weightPct = at('weightPct');
    return typeof label === 'string' && typeof weightPct === 'number' ? { label, weightPct, passive: passiveOf(at('passive')) } : null;
  };
  const a = fund(pair[1]!), b = fund(pair[2]!);
  return a && b ? [a, b] : null;
}

/** One card-note line in its deck form: the line itself when no deck form is listed; null when it is not printed. DIV-03's two
 * lines with names and figures are rebuilt from the observation's evidence through the rule's own builders and compared by
 * equality (ticket check 21 amendment 2): the weights line without its mark; the withheld diagnosis never (D126 (1)). */
export function deckCardNoteForm(o: Pick<Observation, 'ruleId'> & { evidence?: Observation['evidence'] }, line: string): string | null {
  const listed = DECK_NOTE_FORMS.find(([engine]) => engine === line);
  if (listed) return listed[1];
  if (o.ruleId === 'DIV-03' && o.evidence) {
    const f = div03FundsOf(o.evidence);
    if (f && line === fundWeightsLine(f[0], f[1], 'card')) return fundWeightsLine(f[0], f[1], 'deck');
    if (f && line === diagnosisWithheldLine(f[0], f[1])) return null;
  }
  return line;
}

/** E12 (D106, ticket check 19 amendment 7): the deck's words for a card left out (no rule id). */
export const LINT_NOT_READY = 'its text not ready to print';
/** W-115d1b (the Moderator's decision D145 (1) under the owner's delegation of 10 Dec 2026; he can overturn it; ticket item B9):
 * a card with every part withheld, the deck's own word for parts held back. */
export const EVERY_PART_WITHHELD = 'every part withheld';
export function deckLeftOutReason(reason: string): string {
  // W-115b (D123 (1), the Moderator's decision under the owner's delegation of 10 Dec 2026; he can overturn it): a card with
  // no part left to print (every part withheld, the composer's WORDING_AWAITING_OWNER) loses the working mark; the words are
  // D119's for a text not ready to print (listed to the owner as new words on this line, D122 (2))
  // W-115d1b (D145 (1)): the composer's WORDING_AWAITING_OWNER (every part withheld) reads EVERY_PART_WITHHELD
  return reason === WORDING_AWAITING_OWNER ? EVERY_PART_WITHHELD : reason === 'its text does not pass the deck text lint' ? LINT_NOT_READY : reason;
}
/** C-13's count of cards left out, deck form: the counts by reason, no rule id (D106). */
export function deckLeftOutSentence(left: readonly { ruleId: string; reason: string }[], where: string): string | null {
  if (left.length === 0) return null;
  const byReason = new Map<string, number>();
  for (const l of left) { const r = deckLeftOutReason(l.reason); byReason.set(r, (byReason.get(r) ?? 0) + 1); }
  const parts = [...byReason].map(([r, n]) => `${n} with ${r}`);
  // W-115d1b (D151 (3); ticket check 27 amendment 6): "finding", one voice on the slide
  return `${left.length} ${left.length === 1 ? 'finding is' : 'findings are'} left out of ${where}: ${parts.join('; ')}.`;
}
/** R1 (D106): the set-aside sentences, deck form: no rule id, no mark. */
export function deckSetAsideSentences(list: readonly { kind: 'stale' | 'lint' }[]): string[] {
  const out: string[] = [];
  for (const [kind, lead] of [['stale', 'evidence changed'], ['lint', 'its text is not ready to print']] as const) {
    const n = list.filter((x) => x.kind === kind).length;
    if (n === 0) continue;
    // D119 (4): the plural "their texts are not ready to print; the generated texts are printed."
    if (n === 1) out.push(`1 analyst edit was set aside: ${lead}; the generated text is printed.`);
    else out.push(`${n} analyst edits were set aside: ${kind === 'lint' ? 'their texts are not ready to print' : lead}; the generated texts are printed.`);
  }
  return out;
}
/** R2 (D106): the withheld sentence, deck form, by the number of findings with a withheld part. */
export function deckWithheldSentence(n: number): string | null {
  if (n <= 0) return null;
  return n === 1 ? 'A part of a finding on this slide is withheld; the other parts are printed.' : `Parts of ${n} findings on this slide are withheld; the other parts are printed.`;
}

// ---- W-115a2: the SWOT slide (C-14), deck form. The words: D103 (E9), D106 (the corrected sentence where D103's would be
// untrue), D109 (coverage or stale silence counted as "could not be assessed"; no section pointer; "its text is not in this
// deck."), D119 ("run on the family only"; "its text is not ready to print") and ticket check 19 amendments 3, 5, 7 and 9 (a
// zero part dropped). All are the Moderator's decisions under the owner's delegation of 10 Dec 2026 (he can overturn each).
// Producers: the composer's notFired results (observations/framework.ts: not-evaluated :274-277, error :270/:299/:308, silent
// :282-287/:303-307 through didNotFire above) and the view-model's notTested list (observations-vm.ts: rules not run on the
// scope). Nothing here reads a reason's words: each rule is counted by its kind and status only.

/** The counts of the tests behind one quadrant that did not fire: could not be assessed, did not fire, run on the family only. */
export type SwotCounts = { couldNot: number; didNot: number; familyOnly: number };
export function swotCounts(feeding: readonly string[], notFired: readonly NotFired[], notTestedIds: ReadonlySet<string>): SwotCounts {
  const rows = notFired.filter((r) => feeding.includes(r.ruleId) && !notTestedIds.has(r.ruleId));
  return {
    couldNot: rows.filter((r) => !didNotFire(r)).length,
    didNot: rows.filter(didNotFire).length,
    familyOnly: [...notTestedIds].filter((id) => feeding.includes(id)).length,
  };
}
const andList = (parts: readonly string[]): string => (parts.length === 1 ? parts[0]! : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]!}`);

/**
 * E9, the status sentence of an empty SWOT quadrant (D103, D106, D109, D119; ticket check 19 amendment 9):
 *  - no test feeds it: "<Q>: no test of this review feeds this quadrant." (D103);
 *  - every test that feeds it fired: "<Q>: every other test of this review that feeds it fired." (D103);
 *  - a fired finding feeds it (D103's sentence would be untrue there): "<Q>, the other tests behind it: <n> could not be
 *    assessed and <m> did not fire." (D106), a zero part dropped (amendment 9), "<k> are run on the family only" (D119 (2));
 *  - no fired finding feeds it: "<Q>: no finding on the data supplied; <n> of the tests behind it could not be assessed."
 *    (D103); with more than one kind of count, "...; of the tests behind it, <n> could not be assessed and <m> did not fire."
 *    (D140 (2): no total, which could undercount when a feeding test fired outside the quadrant).
 */
// W-115d1b (the Moderator's decisions D148 (2), (3), (4) and D150 (M6) under the owner's delegation of 10 Dec 2026; he can
// overturn them; ticket check 27 amendment 3; ticket item B7): "looks at this quadrant", "found nothing"; "the test behind it" /
// "all N tests behind it" only when the count is every test that feeds the quadrant (a feeding rule can fire into another
// quadrant), else "<n> of the tests behind it"; with nothing counted, a finding of this quadrant counted (`fired`) gives "every
// other test of this review that looks at it has a finding", none gives "no finding for this quadrant on the data supplied".
export function swotDeckStatus(title: string, feeding: readonly string[], counts: SwotCounts, fired: boolean): string {
  if (feeding.length === 0) return `${title}: no test of this review looks at this quadrant.`;
  const { couldNot, didNot, familyOnly } = counts;
  const total = couldNot + didNot + familyOnly;
  if (total === 0) return fired ? `${title}: every other test of this review that looks at it has a finding.` : `${title}: no finding for this quadrant on the data supplied.`;
  const verb = (n: number, many: string, one: string): string => (n === 1 ? one : many);
  const parts = [
    ...(couldNot > 0 ? [`${couldNot} could not be assessed`] : []),
    ...(didNot > 0 ? [`${didNot} found nothing`] : []),
    ...(familyOnly > 0 ? [`${familyOnly} ${verb(familyOnly, 'are', 'is')} run on the family only`] : []),
  ];
  if (fired) return `${title}, the other tests behind it: ${andList(parts)}.`;
  if (parts.length === 1) {
    const n = couldNot || didNot || familyOnly;
    const rest = couldNot > 0 ? 'could not be assessed' : didNot > 0 ? 'found nothing' : `${verb(n, 'are', 'is')} run on the family only`;
    const who = n !== feeding.length ? `${n} of the tests behind it` : n === 1 ? 'the test behind it' : `all ${n} tests behind it`;
    return `${title}: no finding on the data supplied; ${who} ${rest}.`;
  }
  return `${title}: no finding on the data supplied; of the tests behind it, ${andList(parts)}.`;
}

/** Where the quadrant's findings can be read (D140 (1)): the printed title of the ONE slide of this deck that holds them
 * all, 'not-in-deck' when none of them is printed in this deck, or null (mixed or not known): then no where-sentence. */
export type SwotWhere = { slide: string } | 'not-in-deck' | null;
/** The box of an empty quadrant, deck form (the ticket's E9 box; R10's mark dropped; D109; D119; D140 (1)): no rule id, no
 * pointer to a screen section, no composer reason; the where-sentence only when it is true for every finding counted.
 * W-115d1b (the Moderator's decisions D148 (1), (5) under the owner's delegation of 10 Dec 2026; he can overturn them; ticket
 * item B5): "finding"; the program's "SWOT wording is not written yet" is not printed. */
export function swotNoWordingSentence(n: number, where: SwotWhere): string {
  const lead = n === 1 ? '1 finding belongs here.' : `${n} findings belong here.`;
  const w = whereSentence(n, where);
  return w === null ? lead : `${lead} ${w}`;
}
/** D140 (1)'s where-sentence alone, for n findings (one source for the SWOT box and, W-115d1a, the Review Snapshot's
 * "further ..." lines: the Moderator's decisions D150 (M4) and D151 under the owner's delegation of 10 Dec 2026, he can
 * overturn them; ticket check 27 amendment 3). Null when not known to be true for all of them (mixed). */
export function whereSentence(n: number, where: SwotWhere): string | null {
  if (where === null) return null;
  return where === 'not-in-deck' ? (n === 1 ? 'Its text is not in this deck.' : 'Their texts are not in this deck.')
    : n === 1 ? `It is on the ${where.slide} slide.` : `They are on the ${where.slide} slide.`;
}

/** W-115d1a (the Moderator's decision D151 (1) under the owner's delegation of 10 Dec 2026, he can overturn it; ticket check
 * 27 amendment 1, its words): the mutual-fund holdings of negative market value the engine leaves out of the fund-house
 * figures (engine/aggregate/amc.ts `excluded`), each with its name and figure as the AMC view-model gives them, the unit once
 * at the end. True on the Review Snapshot: such a holding IS counted in the current market value and the asset allocation.
 * Null when there is none. */
export function negativeMfSentence(rows: readonly { label: string; figure: string }[], unit: string, scope: 'family' | 'client' | 'advisor' = 'family'): string | null {
  if (rows.length === 0) return null;
  const list = rows.map((r) => `${r.label} ${r.figure}`).join('; ');
  // W-115d1a fix (the Moderator's decision D155 (F1) under the owner's delegation of 10 Dec 2026; he can overturn it): the second
  // sentence names only what the deck's scope shows, chosen by the scope kind: a client's Review Snapshot shows its current market
  // value but no asset allocation; an adviser's shows neither
  const what = scope === 'family' ? 'counted in the current market value and the asset allocation, and left out of the fund-house shares'
    : scope === 'client' ? 'counted in the current market value, and left out of the fund-house shares' : 'left out of the fund-house shares';
  return rows.length === 1
    ? `1 mutual-fund holding has a negative market value: ${list} ${unit}. It is ${what}.`
    : `${rows.length} mutual-fund holdings have a negative market value: ${list} ${unit}. They are ${what}.`;
}
/** A fired observation whose SWOT pointer failed the deck's text check (D140 (4)). */
export function swotNotReadySentence(n: number): string {
  // W-115d1b (D148 (1), ticket item B6): "finding"
  return n === 1 ? '1 finding belongs here; its line for this quadrant is not ready to print.' : `${n} findings belong here; their lines for this quadrant are not ready to print.`;
}
/** A fired observation of the quadrant that the composer did not show (D109: "its text is not in this deck."). */
export function swotHiddenSentence(n: number): string {
  // W-115d1b (D148 (1), ticket item B6): "finding"
  return n === 1 ? '1 finding belongs here; its text is not in this deck.' : `${n} findings belong here; their texts are not in this deck.`;
}
/** The slide's count of lines left out by the text check (D140 (4)). */
export function swotLeftOutSentence(n: number): string {
  return n === 1 ? '1 line is left out of this slide: its text is not ready to print.' : `${n} lines are left out of this slide: their texts are not ready to print.`;
}
