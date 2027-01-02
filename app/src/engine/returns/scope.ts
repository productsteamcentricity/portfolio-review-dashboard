// Returns per scope (milestone M3a, NB-M3a; parity row E-142; contracts I-31 ScopeReturns, I-45 Scope; architecture
// §6.5; Q-57; OD-4; KI-048, KI-100). One function serves the family, client and advisor scopes:
//   - the scope's fund flows: the flows of base-file clients only (OD-4: a client with flows and no holding in the base
//     file is left out of every figure and listed); a scope takes whole instruments (client and instrument), never single
//     rows: a client scope its clients' instruments; an advisor scope the instruments whose fund rows all carry one of
//     its distributors (E-142), and of one whose rows carry several its own distributor's part, where the rule of CR-0080 tells
//     them apart (own-distributor.ts shareOfView, CR-0089); an advisor scope with one that is not told apart does not reconcile;
//   - the benchmark flows of the same instruments as the scope's fund flows, so both sides cover the same money (KI-048:
//     joined by client and instrument);
//   - OD-4, invalid benchmark: an instrument whose benchmark flows give no rate is excluded from both sides and listed
//     (PLAN-02 D14, the default reading of "invalid benchmark series");
//   - OD-4, redeemed: an instrument of a base-file client with flows and no current holding stays in the
//     since-inception totals, listed;
//   - the unassigned line (flows without a distributor) on the family and advisor scopes when the file has a
//     DISTRIBUTOR column, never spread across distributors (Q-57; its share: PLAN-02 D15); family-wide, the same in
//     every view;
//   - a scope whose flows do not reconcile to its holdings: every XIRR missing with the gap 'not-reconciled'
//     (INSUFFICIENT EVIDENCE). The rule that decides it is injected (`reconcile`): no rule is defined yet (PLAN-02 D13);
//   - contributions over the scope's included holdings: a holding joined to an instrument of the IRR file takes that
//     instrument's transaction XIRR, blank when it gives no rate (KI-100, never the base-file figure in its place);
//     otherwise its base-file XIRR (PLAN-02 D11).
// The join of an IRR instrument to the holdings (PLAN-02 D9, switched by MOD-04 on 25 Nov 2026 once M2.1 S1 reached
// main): as the legacy irrKey (07_engine.js, KI-048), each holding's name and AMC matched by engine/match matchInstrument
// against the IRR instrument names of the same client; the client by its per-review id, never a fuzzy client match
// (KI-032, KI-111; the legacy resolveClient matched on two shared words). Guarded since W-143 (D121, D127): the same name
// first, and two different funds never share one instrument (see matcherJoin); here the new build differs from the
// legacy irrKey on purpose. Pure: no globals.

import type { Scope } from '../../model/scope.ts';
import { holdingInScope, scopeKeyOf } from '../scope.ts';
import type { IrrFileImport, Transaction } from '../../model/transactions.ts';
import type { Holding } from '../../model/holding.ts';
import type { ClientId, DistributorId, HoldingId } from '../../model/ids.ts';
import type { CashFlow, IrrNode, IrrReconciliation, ScopeReturns, UnassignedFlows, XirrResult } from '../../model/returns.ts';
import type { MissingValue, Value } from '../../model/value.ts';
import { STATUS } from '../../model/status.ts';
import { BLANK_LABEL, buildIrrTree } from './irr-tree.ts';
import type { HoldingJoin } from './irr-tree.ts';
import { computeContributions, isParked } from './contributions.ts';
import type { ContributionInput } from './contributions.ts';
import { solveXirr, xirr, xirrGap } from './xirr.ts';
import { keyOf, normaliseLabel } from '../ids.ts';
import { fundLineKey } from '../match/fund-key.ts';
import { schemeName } from '../match/scheme-key.ts';
import { matchInstrument, optionOf } from '../match/instrument.ts';
import type { TokenCache } from '../match/instrument.ts';
import { normalize } from '../match/normalize.ts';
import { wordsOf } from '../match/owner-aliases.ts';
import { missing, present } from '../value.ts';
import { asLoadedReturns, flowsByHolding, holdingBenchXirr, holdingFlowIndexOf, holdingFundXirr, joinedInstruments, partKey } from './holding-returns.ts';
import { isIndexHolding } from './index-holding.ts';
import { isTrackerFundOfFunds } from './own-index.ts';
import { distributorKey, distributorsOf, shareOfView, type ViewShare } from './own-distributor.ts';
import type { RowsOn } from './rows-xirr.ts';
import { sleeveCover, sleeveXirr, withoutFlowsOf, type HoldingFlowIndex } from './sleeve-xirr.ts';

// The scope key and membership come from engine/scope.ts (I-45; MOD-04 decision D8), re-exported for this module's callers.
export { scopeKeyOf, holdingInScope } from '../scope.ts';

const instrumentKey = (clientId: ClientId | null, name: string | null): string => keyOf([clientId, normaliseLabel(name)]);

// The guard of the join (W-143; the Moderator's decisions D121 and D127, ticket check TC-20): two different funds of one
// client never share one IRR instrument's flows. Small pure helpers over a name's words; the normaliser and the matcher
// are called, never changed (CLAUDE.md rule 4).

/** The plan a name states: Direct ("dir" reads as Direct) or Regular ("reg" as Regular); null when neither or both.
 * "DP" / "RP" are not read as a plan (in registrar codes "DP" is also Dividend Payout: D133 (3)). */
function statedPlan(name: string): 'direct' | 'regular' | null {
  const w = ` ${wordsOf(name)} `;
  const d = w.includes(' direct ') || w.includes(' dir ');
  const r = w.includes(' regular ') || w.includes(' reg ');
  return d === r ? null : d ? 'direct' : 'regular';
}

/** The IDCW choice a name states: payout or reinvestment; null when neither or both. */
function statedPayout(name: string): 'payout' | 'reinvest' | null {
  const w = ` ${wordsOf(name)} `;
  const p = w.includes(' payout ');
  const r = / reinvest(ment)? /.test(w);
  return p === r ? null : p ? 'payout' : 'reinvest';
}

/** The numbers of a name in order (series, year, index size, coupon with its decimals). */
const numbersOf = (name: string): string => (name.match(/\d+(?:\.\d+)?/g) ?? []).join(' ');
const isFundOfFunds = (name: string): boolean => / fund of funds? | fof /.test(` ${wordsOf(name)} `);

// The guard's own reading of a name (W-143; the Moderator's decisions D133 and D141): for the guard ONLY, never for the
// normaliser or the matcher's input, both names are cleaned of what cannot tell one scheme from another:
//   R3 an ISIN of the Indian layout (IN, E or F, issuer 4, security type 2 digits, serial 2, check digit); where BOTH
//      names carry one, they must be equal, else no join;
//   R4 a folio number of at least 5 digits after the word "folio" (a shorter number may be the fund's own: an index
//      size, a series, a year);
//   R5 "-P" / "-R" right after IDCW or Div read as payout / reinvestment (after any other word they stay).
// Nothing else is cleaned (D141: the demat marker and the "formerly" / "erstwhile" bracket are compared as written, so
// those spellings are refused; they are a later piece). Also refused (D133 (3)): "DP" / "RP" as a plan, a scheme-code
// prefix, an index provider ("Nifty Midcap 150" against "Midcap 150"); a name stating BOTH plans never joins a name it does not equal (W-143c, D143: an equal name always joins).
const ISIN = /\bIN[EF][A-Z0-9]{4}[0-9]{2}[A-Z0-9]{2}[0-9]\b/gi;
function guardClean(name: string): string {
  return name
    .replace(ISIN, ' ')
    .replace(/\bfolio(?:\s*no\.?)?\s*[:#]?\s*\d{5,}(?:\/\d+)?\b/gi, ' ')
    .replace(/\b(idcw|div)\s*-\s*p\b/gi, '$1 payout')
    .replace(/\b(idcw|div)\s*-\s*r\b/gi, '$1 reinvestment');
}

/** What the guard reads of one name (on its cleaned form; the ISINs on the name as written). `bothPlans`: the name states
 * Direct AND Regular (its plan then reads null for the tie checks, but the name itself joins only an equal name: step 1, W-143c, D143). */
type Stated = { clean: string; isins: string; plan: 'direct' | 'regular' | null; bothPlans: boolean; payout: 'payout' | 'reinvest' | null; option: string; numbers: string; fof: boolean };
function statedOf(name: string): Stated {
  const clean = guardClean(name);
  const w = ` ${wordsOf(clean)} `;
  return {
    clean, isins: (name.match(ISIN) ?? []).map((x) => x.toUpperCase()).sort().join(' '),
    plan: statedPlan(clean), bothPlans: (w.includes(' direct ') || w.includes(' dir ')) && (w.includes(' regular ') || w.includes(' reg ')),
    payout: statedPayout(clean), option: optionOf(clean), numbers: numbersOf(clean), fof: isFundOfFunds(clean),
  };
}

/** The stated features of two names agree: the plan and the payout / reinvestment where both state one (unstated agrees
 * with either), the option (optionOf), the numbers and Fund of Fund(s) equal; ISINs equal where both carry one. */
function statedFeaturesAgree(a: Stated, b: Stated): boolean {
  if (a.isins !== '' && b.isins !== '' && a.isins !== b.isins) return false;
  if (a.plan !== null && b.plan !== null && a.plan !== b.plan) return false;
  if (a.payout !== null && b.payout !== null && a.payout !== b.payout) return false;
  return a.option === b.option && a.numbers === b.numbers && a.fof === b.fof;
}

/** The stated features of two names are equal ("agree" is not enough: an unstated plan equals only an unstated one). */
const statedFeaturesEqual = (a: Stated, b: Stated): boolean => statedFeaturesAgree(a, b) && a.plan === b.plan && a.payout === b.payout;

const LONG_IDCW = /income\s+distribution\s+cum\s+capital\s+withdrawal/gi;
const NOT_DISTINCTIVE: ReadonlySet<string> = new Set(['fund', 'mutual', 'dir', 'gr']);

/** The distinctive words of a (cleaned) name: the set of the matcher's normalised tokens without the long IDCW phrase
 * (the option is compared by optionOf), the tokens of the holding's house (AMC label) and the words fund, mutual, dir, gr. */
function distinctiveWords(clean: string, amc: string): string {
  const house = new Set(normalize(amc));
  return [...new Set(normalize(clean.replace(LONG_IDCW, ' ')))].filter((t) => !house.has(t) && !NOT_DISTINCTIVE.has(t)).sort().join(' ');
}

const legacyKey = (name: string): string => normalize(name).join(' ');

/**
 * The holdings join (D9, guarded by W-143), per client over the IRR instrument names of that client (the fund flows'):
 *   1. a holding whose name equals an IRR name up to spacing and case (normaliseLabel) joins it; several holdings of that
 *      name join it together (one fund in two folios or distributors);
 *   2. an IRR name claimed in 1 is no candidate for another holding, except for a holding whose stated features EQUAL
 *      the claimer's and whose distinctive words are the same (one fund spelt two ways): it joins with the claimer;
 *   3. every other holding: each open IRR name whose stated features agree with the holding's is tried ON ITS OWN by
 *      engine/match matchInstrument (legacy path, unchanged) and kept when the matcher takes it and its distinctive words
 *      are the holding's; the holding joins only when exactly one name (one normaliseLabel) remains and no other agreeing
 *      name has its legacy key or the same distinctive words (no tie is broken; the answer never depends on the order of
 *      the IRR names or of the holdings: D133 (1));
 *      A name stating no plan never joins one stating Direct (KI-519, D198); it joins one stating Regular only when no
 *      name of the client with the same distinctive words states Direct;
 *   4. an IRR name picked in 3 by holdings of two or more different normaliseLabels joins none of them.
 * The stated features and distinctive words are read on the guard's cleaned names (guardClean, D133 (2), D141); a name
 * stating both Direct and Regular joins only an equal name (step 1; W-143c, the Moderator's decision D143).
 * A holding that joins nothing is "without flows" (its base-file XIRR, D11), and an IRR instrument no holding joins is
 * redeemed (OD-4): where the join is not certain the holding keeps its base-file figure, never another fund's (D121).
 */
export function matcherJoin(holdings: readonly Holding[], fund: readonly Transaction[]): HoldingJoin {
  const namesOf = new Map<ClientId, string[]>();
  for (const t of fund) {
    if (t.instrumentName === null) continue;
    const l = namesOf.get(t.clientId) ?? [];
    if (!l.includes(t.instrumentName)) l.push(t.instrumentName);
    namesOf.set(t.clientId, l);
  }
  const statedMemo = new Map<string, Stated>();
  const stated = (n: string): Stated => { let s = statedMemo.get(n); if (!s) { s = statedOf(n); statedMemo.set(n, s); } return s; };
  const wordsMemo = new Map<string, string>();
  const words = (n: string, amc: string): string => {
    const k = keyOf([n, amc]);
    let w = wordsMemo.get(k);
    if (w === undefined) { w = distinctiveWords(stated(n).clean, amc); wordsMemo.set(k, w); }
    return w;
  };
  const heldNamesOf = new Map<ClientId, string[]>();
  for (const h of holdings) if (h.clientId !== null) heldNamesOf.set(h.clientId, [...(heldNamesOf.get(h.clientId) ?? []), h.instrumentName]);
  const m = new Map<string, HoldingId[]>();
  const claimers = new Map<string, Holding[]>();
  const rest: Holding[] = [];
  for (const h of holdings) {
    if (h.clientId === null) continue;
    const names = namesOf.get(h.clientId);
    if (!names) continue;
    const own = normaliseLabel(h.instrumentName);
    const hit = names.find((n) => normaliseLabel(n) === own);
    if (hit === undefined) { rest.push(h); continue; }
    const k = instrumentKey(h.clientId, hit);
    const c = claimers.get(k);
    if (c) c.push(h); else claimers.set(k, [h]);
    // An equal name always joins (W-143c; the Moderator's decision D143): none of the guard's refusals applies to this
    // pair, a name stating both plan words included ("Regular Savings Fund - Direct Plan"). Such a claimed name stays
    // closed to every holding of another name (step 2 below), so this adds only joins of equal names.
    const l = m.get(k);
    if (l) l.push(h.id); else m.set(k, [h.id]);
  }
  const cache: TokenCache = new Map();
  const picks = new Map<string, { labels: Set<string>; ids: HoldingId[] }>();
  for (const h of rest) {
    const clientId = h.clientId as ClientId;
    const amc = h.amcLabel ?? '';
    const me = stated(h.instrumentName);
    const mine = words(h.instrumentName, amc);
    const open = (n: string): boolean => {
      const by = claimers.get(instrumentKey(clientId, n));
      return !by || by.some((o) => !me.bothPlans && !stated(o.instrumentName).bothPlans && statedFeaturesEqual(stated(o.instrumentName), me) && words(o.instrumentName, amc) === mine);
    };
    const cands = namesOf.get(clientId)!.filter((n) => open(n) && statedFeaturesAgree(me, stated(n)));
    // a name stating both plans joins only an equal name (step 1): such a holding keeps nothing, such a name is never kept (both stay in `cands`
    // for the tie checks below, so this can only refuse)
    const kept = me.bothPlans ? [] : cands.filter((c) => !stated(c).bothPlans && words(c, amc) === mine && matchInstrument(h.instrumentName, amc, [c], cache) === c);
    if (new Set(kept.map((c) => normaliseLabel(c))).size !== 1) continue;
    const hit = kept[0]!;
    const label = normaliseLabel(hit);
    const key = legacyKey(hit);
    if (cands.some((c) => normaliseLabel(c) !== label && (legacyKey(c) === key || words(c, amc) === mine))) continue;
    // A name that states no plan is never read as either plan where the client has a name of the same scheme stating the
    // other plan (D133 (3)): "X - Growth" beside "X - Direct Plan - Growth" may be either plan, so it joins no Regular.
    // It is never read as Direct, whatever else the files hold (KI-519, D198): a Direct plan says so in its name, so the
    // one Direct name in the file may belong to another holding than the one whose plan is not written.
    const plan = me.plan ?? stated(hit).plan;
    if ((me.plan === null) !== (stated(hit).plan === null) && (plan === 'direct'
      || [...namesOf.get(clientId)!, ...(heldNamesOf.get(clientId) ?? [])].some((n) => { const q = stated(n).plan; return q !== null && q !== plan && words(n, amc) === mine; }))) continue;
    const k = instrumentKey(clientId, hit);
    const p = picks.get(k) ?? { labels: new Set<string>(), ids: [] };
    p.labels.add(normaliseLabel(h.instrumentName));
    p.ids.push(h.id);
    picks.set(k, p);
  }
  for (const [k, p] of picks) if (p.labels.size === 1) m.set(k, [...(m.get(k) ?? []), ...p.ids]);
  return (clientId, name) => m.get(instrumentKey(clientId, name)) ?? [];
}

/** The earlier interim join (client id plus the exact normalised instrument name), kept for tests and comparisons. */
export function exactNameJoin(holdings: readonly Holding[]): HoldingJoin {
  const m = new Map<string, HoldingId[]>();
  for (const h of holdings) {
    const k = instrumentKey(h.clientId, h.instrumentName);
    const l = m.get(k);
    if (l) l.push(h.id); else m.set(k, [h.id]);
  }
  return (clientId, name) => m.get(instrumentKey(clientId, name)) ?? [];
}

/** The reconciliation rule (PLAN-02 D13): reasons the scope's flows do not reconcile to its holdings; empty when they do. */
export type ReconcileRule = (input: { scope: Scope; fund: readonly Transaction[]; holdings: readonly Holding[] }) => string[];

export type ScopeReturnsOptions = {
  /** The analyst's display label of a client (defaults to the label the flows carry). */
  clientLabel?: (clientId: ClientId, labelAsWritten: string) => string;
  /** The holdings join; defaults to the engine/match join over the review's holdings and the IRR fund flows (D9). */
  join?: HoldingJoin;
  /** CR-0036: each holding's 3Y (else 1Y) return less its category benchmark's (excessByHolding), for the laggards. */
  excess?: ReadonlyMap<HoldingId, NonNullable<ContributionInput['excess']>>;
  /** D312: the holdings the returns table files as index funds (index-holding.ts indexFundIds), beside the rule on the name. */
  indexFunds?: ReadonlySet<HoldingId>;
  /** CR-0036: the review's holding flow index, for a line of several holdings (built here when not given). */
  flows?: HoldingFlowIndex;
  /** CR-0056: the day an XIRR computed from the base file's rows runs to (rowsOnOf), used when there is no IRR file; and the day the base file is
   *  valued on, for the flows of a holding's own distributor (CR-0080). */
  rowsOn?: RowsOn;
  /** No rule is defined yet (D13): without one every scope counts as reconciled. */
  reconcile?: ReconcileRule;
  /** False: the pooled XIRRs without the 90% cover rule, for a test of the pooling alone. No screen or file passes it. */
  cover?: false;
};

const flowsOf = (ts: readonly Transaction[]): CashFlow[] => ts.map((t) => ({ day: t.day, amount: t.amountRupees }));
const paidIn = (ts: readonly Transaction[]): number => ts.reduce((s, t) => s + (t.amountRupees < 0 ? -t.amountRupees : 0), 0);

/** The returns of one scope of a review. `holdings` are every holding of the review (any inclusion). */
export function computeScopeReturns(scope: Scope, irr: IrrFileImport | null, holdings: readonly Holding[], opts: ScopeReturnsOptions = {}): ScopeReturns {
  const key = scopeKeyOf(scope);
  const inScope = holdings.filter((h) => holdingInScope(h, scope));
  const join = opts.join ?? matcherJoin(holdings, irr ? irr.fund : []);
  const inScopeIds = new Set(inScope.map((h) => h.id));
  const scopedJoin: HoldingJoin = (c, n) => join(c, n).filter((id) => inScopeIds.has(id));

  if (!irr || irr.fund.length === 0) {
    const gap = irr ? 'no-flows' : 'no-irr-file';
    return {
      scope: key, fund: xirrGap(gap), bench: xirrGap(irr ? 'no-benchmark' : 'no-irr-file'), tree: [],
      reconciliation: { reconciled: true, reasons: [], irrOnlyClients: [], redeemed: [], invalidBenchmark: [], holdingsWithoutFlows: [], refusedJoins: [], notMatched: [] },
      unassigned: null,
      contributions: computeContributions(inScope.map((h) => contributionInput(h, asLoadedReturns(h), opts)), [h0(holdings)].filter(Boolean) as string[], undefined, opts.rowsOn),
    };
  }

  // 1. Base-file clients only (OD-4); IRR-only clients listed.
  const baseClients = new Set(holdings.map((h) => h.clientId).filter((x): x is ClientId => x !== null));
  const irrOnly = new Map<ClientId, { clientLabel: string; flows: number }>();
  for (const t of irr.fund) {
    if (baseClients.has(t.clientId)) continue;
    const e = irrOnly.get(t.clientId);
    if (e) e.flows++; else irrOnly.set(t.clientId, { clientLabel: t.clientLabel, flows: 1 });
  }
  const familyFund = irr.fund.filter((t) => baseClients.has(t.clientId));
  const kOf = (t: Transaction): string => instrumentKey(t.clientId, t.instrumentName);
  const familyByInstr = groupByKey(familyFund, kOf);
  const benchByInstr = groupByKey(irr.bench, kOf);

  // 2. A scope takes whole instruments (client and instrument), never single rows, so its fund side and its benchmark
  // side cover the same money (Gate B of 1bbca77, B1). An advisor scope takes an instrument whose fund rows all carry
  // one of its distributors, and its own distributors' part (fund and benchmark rows) of one whose rows carry others too, where
  // each distributor is a whole account (CR-0080, CR-0089). Where the file does not tell them apart the scope does not
  // reconcile: every figure missing with the reason, never a figure over part of a position. (`split`, family-wide: rows
  // under more than one distributor, a blank counting as one; for the unassigned line.)
  const distsOf = new Map<string, Set<DistributorId | null>>();
  for (const [k, ts] of familyByInstr) distsOf.set(k, new Set(ts.map((t) => t.distributorId)));
  const split = new Set([...distsOf].filter(([, ds]) => ds.size > 1).map(([k]) => k));
  const joined = scope.kind === 'advisor' ? joinedInstruments(holdings, irr, join, opts.rowsOn?.day ?? null) : [];
  const shares = new Map<string, ViewShare>();
  const partRows = new Map<string, Set<Transaction>>(); // the rows of an instrument the view has a part of
  const paidInOfParts: Record<string, number> = {};
  if (scope.kind === 'advisor') {
    const ownerOf = distributorsOf(holdings, [...irr.fund, ...irr.bench]);
    for (const x of joined) {
      const s = shareOfView(x, (d) => scope.distributorIds.includes(d), ownerOf);
      shares.set(x.key, s);
      if (!Array.isArray(s)) continue;
      partRows.set(x.key, new Set(s.flatMap((p) => [...p.fund, ...p.bench])));
      paidInOfParts[x.key] = paidIn(s.flatMap((p) => p.fund));
    }
  }
  const inScopeKey = (k: string): boolean => {
    const clientId = familyByInstr.get(k)![0]!.clientId;
    if (scope.kind === 'family') return true;
    if (scope.kind === 'client') return scope.clientIds.includes(clientId);
    const s = shares.get(k)!;
    return s === 'whole' || Array.isArray(s);
  };
  const scopeKeys = new Set([...familyByInstr.keys()].filter(inScopeKey));
  const inPart = (k: string, t: Transaction): boolean => partRows.get(k)?.has(t) ?? true;
  const splitReasons = [...shares].flatMap(([k, s]) => {
    const t = familyByInstr.get(k)![0]!;
    return typeof s === 'object' && 'untold' in s ? [`${t.instrumentName ?? BLANK_LABEL} (${t.clientLabel}): ${s.untold}`] : [];
  });

  // 3. Invalid benchmark (OD-4; D14): an instrument whose benchmark flows give no rate leaves both sides. Decided per
  // instrument over the family's flows, so the same instrument is invalid in every scope and on the unassigned line.
  const invalid = new Map<string, { clientId: ClientId; instrumentName: string; reason: string }>();
  for (const [k, fts] of familyByInstr) {
    const bts = benchByInstr.get(k);
    if (!bts) continue;
    const o = solveXirr(flowsOf(bts));
    // Named as the fund sheet spells the instrument (the name the analyst sees in the tree).
    if ('gap' in o) invalid.set(k, { clientId: fts[0]!.clientId, instrumentName: fts[0]!.instrumentName ?? '', reason: `the benchmark flows give no rate (${o.gap})` });
  }
  const keepKey = (k: string): boolean => !invalid.has(k);
  // CR-0089: of a part, by the part's own benchmark rows.
  const invalidHere = new Map(invalid);
  for (const k of partRows.keys()) {
    const bts = (benchByInstr.get(k) ?? []).filter((t) => inPart(k, t)), o = bts.length > 0 ? solveXirr(flowsOf(bts)) : null, t = familyByInstr.get(k)![0]!;
    invalidHere.delete(k);
    if (o && 'gap' in o) invalidHere.set(k, { clientId: t.clientId, instrumentName: t.instrumentName ?? '', reason: `the benchmark flows give no rate (${o.gap})` });
  }
  const isHere = (t: Transaction): boolean => { const k = kOf(t); return scopeKeys.has(k) && !invalidHere.has(k) && inPart(k, t); };
  const fund = familyFund.filter(isHere);
  const bench = irr.bench.filter(isHere);

  // 4. The tree, redeemed instruments and holdings without flows. W-152: an instrument no holding joins whose name is a
  // similar name of a refused holding of its client (over the whole review, in the scope or not) is "not matched to a
  // holding", never redeemed; the join itself is unchanged (read only).
  const refused = opts.join ? new Map<HoldingId, string[]>() : refusedCandidates(holdings, irr.fund, join);
  const refusedForName = new Map<string, HoldingId[]>();
  for (const [id, names] of refused) {
    const clientId = holdings.find((h) => h.id === id)!.clientId as ClientId;
    for (const n of names) { const k = instrumentKey(clientId, n); refusedForName.set(k, [...(refusedForName.get(k) ?? []), id]); }
  }
  const tree = buildIrrTree(fund, bench, { holdingsFor: scopedJoin, clientLabel: opts.clientLabel }).map((n) => {
    const by = n.level === 'instrument' && n.redeemed ? refusedForName.get(instrumentKey(n.clientId, n.label)) : undefined;
    if (by) return { ...n, redeemed: false, refusedFor: by };
    return n.level === 'instrument' && n.redeemed && join(n.clientId!, n.label).length > 0 ? { ...n, heldElsewhere: true as const } : n;
  });
  const instrumentNodes = tree.filter((n) => n.level === 'instrument');
  const redeemed = instrumentNodes.filter((n) => n.redeemed).map((n) => ({
    clientId: n.clientId!, instrumentName: n.label, flows: n.fund.flows, ...(n.heldElsewhere ? { heldElsewhere: true as const } : {}),
  }));
  const notMatched = instrumentNodes.filter((n) => n.refusedFor !== undefined).map((n) => ({
    clientId: n.clientId!, instrumentName: n.label, flows: n.fund.flows,
  }));
  // A holding's own flows are those of its instrument across the whole family (base-file clients), before the
  // invalid-benchmark exclusion and whatever the distributors (financial review of 058a94c, finding 1): an instrument
  // left out of the scope's aggregates for its benchmark, or held through another distributor, still has the holding's
  // transaction XIRR, and the holding is not "without flows". CR-0080: a fund held through several distributors is one line of the
  // contributors, with the fund's own figure over all of them, as its line of the tree; a view of one distributor shows the holding's own.
  const flowsOfHolding = new Map<HoldingId, Transaction[]>();
  const benchOfHolding = new Map<HoldingId, Transaction[]>();
  for (const ts of familyByInstr.values()) {
    for (const id of scopedJoin(ts[0]!.clientId, ts[0]!.instrumentName)) {
      const l = flowsOfHolding.get(id);
      if (l) l.push(...ts); else flowsOfHolding.set(id, [...ts]);
      const bs = benchByInstr.get(kOf(ts[0]!)) ?? [];
      const bl = benchOfHolding.get(id);
      if (bl) bl.push(...bs); else benchOfHolding.set(id, [...bs]);
    }
  }
  const holdingsWithoutFlows = inScope.filter((h) => !flowsOfHolding.has(h.id)).map((h) => h.id);
  const refusedJoins = inScope.filter((h) => refused.has(h.id) && !flowsOfHolding.has(h.id))
    .map((h) => ({ holdingId: h.id, clientId: h.clientId as ClientId, irrNames: refused.get(h.id)! }));

  let ownIndex: HoldingFlowIndex | undefined;
  // CR-0089: a holding of the view whose fund is not in it counts as one without transactions.
  const isIn = new Set(joined.filter((x) => scopeKeys.has(x.key)).flatMap((x) => x.held.map((h) => h.id)));
  const notInView = scope.kind === 'advisor' ? inScope.filter((h) => flowsOfHolding.has(h.id) && !isIn.has(h.id)).map((h) => h.id) : [];
  const flowIndex = (): HoldingFlowIndex => opts.flows ?? (ownIndex ??= holdingFlowIndexOf(holdings, irr, join, opts.rowsOn?.day ?? null));
  // CR-0080: the flows of a fund still held under a distributor that none of its holdings is with: in the fund's line and the totals, in no holding's figure.
  const wholeOf = flowIndex().wholeOf ?? {};
  const byDistributor = new Set(Object.values(wholeOf));
  const ofAHolding = new Set(Object.values(flowIndex().byHolding).flat());
  const otherDistributors = [...scopeKeys].filter((k) => byDistributor.has(k) && keepKey(k) && !partRows.has(k))
    .flatMap((k) => [...groupByKey(familyByInstr.get(k)!, (t) => distributorKey(t.distributorLabel))].filter(([d]) => !ofAHolding.has(partKey(k, d)))
      .map(([, ts]) => ({ clientId: ts[0]!.clientId, instrumentName: ts[0]!.instrumentName ?? BLANK_LABEL, distributorLabel: ts[0]!.distributorLabel!, flows: ts.length })));

  // 5. Reconciliation: the split instruments of an advisor scope (step 2), then the injected rule (D13; none defined).
  const reasons = [...splitReasons, ...(opts.reconcile ? opts.reconcile({ scope, fund, holdings: inScope }) : [])];
  const reconciliation: IrrReconciliation = {
    reconciled: reasons.length === 0, reasons, irrOnlyClients: [...irrOnly.values()], redeemed,
    invalidBenchmark: [...invalidHere].filter(([k]) => scopeKeys.has(k)).map(([, x]) => x), holdingsWithoutFlows,
    refusedJoins, notMatched, ...(notInView.length > 0 ? { notInView } : {}), ...(otherDistributors.length > 0 ? { otherDistributors } : {}),
  };
  const guard = (r: XirrResult, flows: readonly Transaction[]): XirrResult => (reconciliation.reconciled ? r : xirrGap('not-reconciled', flowsOf(flows)));
  // CR-0036 (item 8): a total (portfolio, client, asset, product) of a node whose holdings have transactions for under 90% of
  // their market value has no XIRR, as the client sheet's rows. Its holdings: those its instruments join, and those with no
  // transactions that the base file files under the same label; the root's are the scope's.
  const counted = inScope.filter((h) => h.inclusion.status === 'included');
  const withNode = new Map(tree.map((n) => [n.key, n]));
  const membersOf = (n: IrrNode): Holding[] => {
    if (n.level === 'portfolio') return counted;
    if (n.level === 'client') return counted.filter((h) => h.clientId === n.clientId);
    const under = new Set(n.holdingIds);
    const asset = n.level === 'asset' ? n : withNode.get(n.parentKey!)!;
    const filed = (h: Holding): boolean => [h.assetClass, h.assetLabel].some((l) => normaliseLabel(l) === normaliseLabel(asset.label))
      && (n.level === 'asset' || normaliseLabel(h.productLabel) === normaliseLabel(n.label));
    return counted.filter((h) => h.clientId === n.clientId && (under.has(h.id) || ((!flowsOfHolding.has(h.id) || notInView.includes(h.id)) && filed(h))));
  };
  const viewIndex = withoutFlowsOf(flowIndex(), notInView);
  const covered = (n: IrrNode): IrrNode => {
    if (n.level === 'instrument') return n;
    const c = sleeveCover(membersOf(n), viewIndex);
    const on = (r: XirrResult, why: MissingValue | null): XirrResult => (why && r.xirr.kind === 'value' ? { ...r, xirr: why, gap: 'under-coverage' } : r);
    return { ...n, fund: on(n.fund, c.fund), bench: on(n.bench, c.bench) };
  };
  if (reconciliation.reconciled && opts.cover !== false) for (let i = 0; i < tree.length; i++) tree[i] = covered(tree[i]!);
  const root = tree[0]!;
  const guardedTree: IrrNode[] = reconciliation.reconciled ? tree
    : tree.map((n) => ({ ...n, fund: xirrGap('not-reconciled'), bench: xirrGap('not-reconciled') }));

  // 6. The unassigned line (E-142; D15: its share of the family's money paid in). A family-wide line, the same in every
  // view (B1 (c)): its counts and share over the family's rows without a distributor; its XIRRs over the instruments
  // wholly without one, fund and benchmark alike, and missing when a split instrument has rows without one; guarded by
  // the family scope's rule, not the viewed scope's.
  let unassigned: UnassignedFlows | null = null;
  if (scope.kind !== 'client' && irr.hasDistributor) {
    const uf = familyFund.filter((t) => t.distributorId === null && keepKey(kOf(t)));
    const total = paidIn(familyFund.filter((t) => keepKey(kOf(t))));
    const wholly = (k: string): boolean => keepKey(k) && !split.has(k) && distsOf.get(k)!.has(null);
    const uw = familyFund.filter((t) => wholly(kOf(t)));
    const ub = irr.bench.filter((t) => familyByInstr.has(kOf(t)) && wholly(kOf(t)));
    const splitUnassigned = [...split].filter((k) => keepKey(k) && distsOf.get(k)!.has(null));
    const familyReasons = opts.reconcile
      ? opts.reconcile({ scope: { kind: 'family' }, fund: familyFund.filter((t) => keepKey(kOf(t))), holdings: holdings.filter((h) => holdingInScope(h, { kind: 'family' })) })
      : [];
    const ug = (r: XirrResult, flows: readonly Transaction[]): XirrResult => (
      splitUnassigned.length ? xirrGap('not-reconciled', flowsOf(flows), `${splitUnassigned.length} instrument(s) have flows both with and without a distributor; how to share them is not decided`)
        : familyReasons.length ? xirrGap('not-reconciled', flowsOf(flows)) : r);
    unassigned = {
      flows: uf.length,
      instruments: new Set(uf.map(kOf)).size,
      sharePct: total > 0 ? present((paidIn(uf) / total) * 100, 'pct', { sources: [irr.sourceId], method: 'share of the family\'s money paid in (unassigned money paid in over the family\'s, D15)' })
        : missing(STATUS.NOT_AVAILABLE, 'no money paid in'),
      fund: uf.length ? ug(uw.length ? xirr(flowsOf(uw), 'unassigned fund XIRR', [irr.sourceId]) : xirrGap('no-flows'), uw) : xirrGap('no-flows'),
      bench: ub.length || splitUnassigned.length ? ug(ub.length ? xirr(flowsOf(ub), 'unassigned benchmark XIRR', [irr.sourceId]) : xirrGap('no-benchmark'), ub) : xirrGap('no-benchmark'),
    };
  }

  // 6. Contributions (D11; KI-100): the transaction XIRR of the holding's own instrument flows (family-wide, above),
  // blank when they give no rate, never the base-file figure in its place; a holding with no flows keeps its base XIRR. A scope that
  // does not reconcile blanks its own totals, not its holdings' figures, which are the same on every screen (D220).
  const ownFlows = scope.kind === 'advisor' ? flowsByHolding(joined) : null; // CR-0080
  const contributions = computeContributions(inScope.map((h) => {
    const own = ownFlows ? ownFlows.get(h.id)?.fund : flowsOfHolding.get(h.id);
    if (!own) return contributionInput(h, asLoadedReturns(h), opts);
    const bench = (ownFlows ? ownFlows.get(h.id)?.bench : benchOfHolding.get(h.id)) ?? [];
    return contributionInput(h, { xirr: holdingFundXirr(own, irr.sourceId), bmXirr: holdingBenchXirr(bench, irr.sourceId) }, opts, true); // W-186: the holding's own figure, one rule (holding-returns.ts)
  }), [irr.sourceId], (ids) => {
    const at = new Map(inScope.map((h) => [h.id, h]));
    return sleeveXirr(ids.map((id) => at.get(id)!), flowIndex(), { whole: scope.kind !== 'advisor' });
  });

  return {
    scope: key,
    fund: guard(root.fund, fund),
    bench: guard(root.bench, bench),
    tree: guardedTree,
    reconciliation,
    unassigned,
    contributions,
    ...(partRows.size > 0 ? { paidInOfParts } : {}),
  };
}

/**
 * W-152 (D141, D143 and D147, the Moderator's decisions under the owner's delegation of 10 Dec 2026; he can overturn
 * them): the holdings the join refused, each with its candidate IRR names (the client's names in the file's order, one
 * per normalised spelling). A holding is refused when `join` joins it to no name of the file and a name of its client is
 * a candidate: the same normalised name, or a name whose stated features agree with the holding's and that the matcher
 * (engine/match, unchanged) takes on its own. A candidate may be a different fund: a refusal never says the two are one
 * fund. Reads the join and the guard's helpers; changes neither.
 */
export function refusedCandidates(holdings: readonly Holding[], fund: readonly Transaction[], join: HoldingJoin): Map<HoldingId, string[]> {
  const namesOf = new Map<ClientId, string[]>();
  for (const t of fund) {
    if (t.instrumentName === null) continue;
    const l = namesOf.get(t.clientId) ?? [];
    if (!l.some((n) => normaliseLabel(n) === normaliseLabel(t.instrumentName))) l.push(t.instrumentName);
    namesOf.set(t.clientId, l);
  }
  const joined = new Set<HoldingId>();
  for (const [c, ns] of namesOf) for (const n of ns) for (const id of join(c, n)) joined.add(id);
  const out = new Map<HoldingId, string[]>();
  const cache: TokenCache = new Map();
  // Each name's stated features read once (statedOf is a function of the name alone; code review F3, D158 (3)).
  const statedMemo = new Map<string, Stated>();
  const stated = (n: string): Stated => { let x = statedMemo.get(n); if (!x) { x = statedOf(n); statedMemo.set(n, x); } return x; };
  for (const h of holdings) {
    if (h.clientId === null || joined.has(h.id)) continue;
    const me = stated(h.instrumentName);
    const c = (namesOf.get(h.clientId) ?? []).filter((n) => normaliseLabel(n) === normaliseLabel(h.instrumentName)
      || (statedFeaturesAgree(me, stated(n)) && matchInstrument(h.instrumentName, h.amcLabel ?? '', [n], cache) === n));
    if (c.length > 0) out.set(h.id, c);
  }
  return out;
}

function contributionInput(h: Holding, r: { xirr: Value<number>; bmXirr: Value<number> }, opts: ScopeReturnsOptions, fromFlows = false): ContributionInput {
  return {
    holdingId: h.id, lineKey: fundLineKey(h), label: h.instrumentName, fundLabel: schemeName(h.instrumentName), cmvCr: h.cmv, xirrPct: r.xirr, bmXirrPct: r.bmXirr, // CR-0072
    ...(!fromFlows && h.contributionRate ? { ratePct: h.contributionRate } : {}),
    ...(fromFlows ? {} : { rows: h.folioLines ?? [h], rowsKind: h.fromRows?.kind ?? null }), // CR-0056
    excess: opts.excess?.get(h.id) ?? null, parked: isParked(h.categoryLabel, h.instrumentName),
    indexFund: isIndexHolding(h) || !!opts.indexFunds?.has(h.id),
    ...(isIndexHolding(h) && isTrackerFundOfFunds(h.categoryLabel, h.instrumentName) ? { indexFof: true } : {}), // CR-0044
  };
}

function groupByKey(ts: readonly Transaction[], key: (t: Transaction) => string): Map<string, Transaction[]> {
  const m = new Map<string, Transaction[]>();
  for (const t of ts) { const k = key(t); const l = m.get(k); if (l) l.push(t); else m.set(k, [t]); }
  return m;
}

function h0(holdings: readonly Holding[]): string | null {
  return holdings[0] ? (holdings[0].sourceId as string) : null;
}
