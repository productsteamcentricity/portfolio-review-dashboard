// The equity look-through of one scope (parity rows E-34, E-35, E-134; KI-041, KI-055; contract I-33 EquityLookthrough).
// Pure: the holdings of the scope and their look-through records come in.
//
// Each holding's exposure is its market value times the equity weight of its record (100 for an equity scheme or a share,
// as on the live page: an equity scheme's cash counts as equity exposure in the market-cap and sector mixes, which the
// source gives for the stocks only). A company's exposure is its weight in the whole holding times the market value, so
// the company list leaves that cash, and what the source does not list, on a line of its own.
//
// CR-0076 (D490): an arbitrage fund split in its two parts (arbitrage.ts; `splits`) is here with its cash part alone. It is one line,
// "Cash & Equivalents", in the market caps and in the sectors, inside the 100%; in the companies it is in the line for cash. Its
// shares are no market cap, no sector, no company and no stock position, and it has no gross, hedged or net equity.

import type { EffectiveEquity, EquityAmount, EquityLookthrough, EquityTopShare, LookthroughLine, LookthroughSeries, RatingGroupId } from '../../model/lookthrough.ts';
import type { HoldingId } from '../../model/ids.ts';
import type { Provenance, Value } from '../../model/value.ts';
import type { ArbitrageSplit } from './arbitrage.ts';
import { STATUS } from '../../model/status.ts';
import { missing, present } from '../value.ts';
import { blockOf, exposureOf, publicBlock, type BlockBase, type Item } from './block.ts';
// W-38: `top10`, `sectorTop2` and `sectorTop3` (topShare, below) are additive figures for the observation rules; no screen reads them.
import { notRankedWhy, topLines, topShare, type NotRanked } from './figures.ts';
import { holdingNet } from './net.ts';
import { addAmount, buildSeries, TOP_COMPANIES, TOP_EQUITY_SECTORS, type Amount } from './others-rule.ts';

export const MARKET_CAP_ORDER: readonly string[] = ['Large Cap', 'Mid Cap', 'Small Cap', 'Others'];
export const REST_COMPANIES = 'Cash and other assets the source does not list by company';
/** The same line when it is negative: the source lists companies above 100% of a scheme (110 of the 1,161 equity
 * records of the October 2026 data), so the line is no cash; its figure is unchanged. */
export const REST_COMPANIES_NEGATIVE = 'The source\'s company weights add up to more than the equity exposure';
export const REST_SECTORS = 'Not classified by the source';
/** CR-0076: the line of the arbitrage funds' shares and cash in the market caps and in the sectors, by the name of the house rating
 * map's group; its key in a series is "beside:cash" (others-rule.ts `beside`: never folded, never ranked). */
export const ARBITRAGE_CASH: { key: string; label: RatingGroupId } = { key: 'cash', label: 'Cash & Equivalents' };
/** W-42 (review V-36 F5): the reason of a company figure when no holding of the scope lists a company: a holding whose list
 * holds only lines that name no company (cash, the source's own "Others", which the provider keeps off the list) has a list
 * but no company in it, so the reason says both, never only "no company list". No figure changes. */
/** W-163 (D193): the fixed lead of the reason "the scope's only <label> are never ranked: ..." (`label` is "sector lines" or
 * "company lines"), exported so that the deck's form (views/lookthrough.ts deckScopeReason) compares the engine's own lead. */
export const neverRankedLead = (label: string): string => `the scope's only ${label} are never ranked: `;
export const NO_COMPANY_LISTED = 'no holding of the scope lists a company: each has no company list, or one whose only lines name no company (cash, the source\'s own "Others") or give no weight';

/** The equity block of a scope. `splits`: the arbitrage funds counted by their cash part, whose items carry that part as their equity
 * (arbitrage.ts arbitrageItems); without it every holding counts as held. */
export function computeEquity(items: readonly Item[], scopeCmv: Value<number>, splits?: ReadonlyMap<HoldingId, ArbitrageSplit>): EquityLookthrough {
  const b = blockOf(items, 'equity');
  let cash = 0;
  const mcap = new Map<string, Amount>();
  const sector = new Map<string, Amount>();
  const company = new Map<string, Amount>();
  const companyMarketCap: Record<string, string> = {};
  let positions = 0;
  for (const x of b.members) {
    const s = x.lt.equity!;
    const exp = exposureOf(x, 'equity');
    if (splits?.has(x.h.id)) { cash += exp; continue; }
    for (const r of s.marketCap) addAmount(mcap, r.label, r.label, (r.pct / 100) * exp);
    for (const r of s.sectors) addAmount(sector, r.label, r.label, (r.pct / 100) * exp);
    for (const c of s.companies) {
      addAmount(company, c.key, c.label, (c.pct / 100) * x.cmv);
      if (c.marketCap !== null && companyMarketCap[c.key] === undefined) companyMarketCap[c.key] = c.marketCap;
      positions++;
    }
  }
  const count = (n: number, what: string): Value<number> => (company.size > 0
    ? present(n, 'count', { ...b.prov, method: `engine: ${what}` })
    : missing(STATUS.NOT_AVAILABLE, NO_COMPANY_LISTED, b.prov));
  const common = { basis: 'equity-exposure' as const, exposure: b.total, prov: b.prov };
  const beside: Amount[] = cash > 0 ? [{ ...ARBITRAGE_CASH, cr: cash }] : [];
  const sectors = buildSeries({ ...common, dimension: 'equity-sector', amounts: [...sector.values()], beside, rule: { kind: 'top', limit: TOP_EQUITY_SECTORS }, foldedLabel: 'Other sectors', restLabel: REST_SECTORS });
  const companies = buildSeries({ ...common, dimension: 'company', amounts: [...company.values()], rule: { kind: 'top', limit: TOP_COMPANIES }, foldedLabel: 'Other companies', restLabel: REST_COMPANIES, negativeRestLabel: REST_COMPANIES_NEGATIVE });
  return {
    ...publicBlock(b),
    marketCap: buildSeries({ ...common, dimension: 'market-cap', amounts: [...mcap.values()], beside, order: MARKET_CAP_ORDER, rule: { kind: 'none' }, restLabel: REST_SECTORS }),
    sectors,
    companies,
    companyMarketCap,
    positions: {
      total: count(positions, 'company lines over the contributing holdings, a company in two schemes counted twice'),
      unique: count(company.size, 'distinct companies over the contributing holdings'),
      byName: count([...company.keys()].filter((k) => k.startsWith('name:')).length, 'distinct companies without an ISIN in the reference data'),
    },
    effective: effectiveEquity(b, scopeCmv, items.some((x) => x.cmv < 0), splits),
    top10: topOf(b, companies, TOP_N_COMPANIES, 'company', NO_COMPANY_LISTED),
    sectorTop2: topOf(b, sectors, 2, 'sector', 'no holding of the scope has a sector split'),
    sectorTop3: topOf(b, sectors, 3, 'sector', 'no holding of the scope has a sector split'),
  };
}

/** Rule bank line 392 (CON-04): "top 10 ... of equity; when the look-through lists fewer than 10 stocks, the top N". */
const TOP_N_COMPANIES = 10;

/**
 * W-38 (rule bank §2 `lookthrough.equity.top10Pct`, CON-04 line 392 "of equity"; CON-06 line 401 sectors): the `n` largest
 * COMPONENT lines of a series together, over the equity exposure, the base of every line of the series. The 'not-itemised'
 * line (cash and what the source does not list; sectors the source does not classify) stays in the base and out of the
 * figure. Fewer components than `n` give all of them, with their number. The figure carries the sleeve's coverage when it
 * is below 1 (the partial mark of every look-through figure); with no exposure it is missing with the exposure's own reason.
 * W-38b (review V-34): the sum is figures.ts topShare, the screen's own (the figure equals the sum of the shown shares to the
 * last digit). A line figures.ts notRankedWhy leaves out (the source's catch-all sectors, a sector not given and a line of 0 or below, the owner's rulings of 4 Dec 2026;
 * a company line that names no company, a default awaiting the owner) stays in the
 * base and is never ranked, and the method names each with its share; `n` counts the ranked lines only. W-42 (review V-35):
 * `notRanked` returns those lines, so a screen reads the rule's result and never applies the rule again. The method also
 * carries the base's two defaults: the GROSS equity exposure, and an equity scheme counted whole. Defaults awaiting the owner,
 * never the owner's ruling. Still a default here: the company line that names no company.
 */
function topOf(b: BlockBase, series: LookthroughSeries, n: number, what: 'company' | 'sector', noLine: string): EquityTopShare {
  const whyOf = (l: LookthroughLine) => notRankedWhy(series.dimension, l.label, l.pct.kind === 'value' ? l.pct.v : l.cr.kind === 'value' ? l.cr.v : null);
  const ranked = (l: LookthroughLine): boolean => whyOf(l) === null;
  const lines = topLines(series, n, ranked);
  const left = series.lines.filter((l) => l.kind === 'component' && !ranked(l));
  const notRanked = left.map((l) => ({ key: l.key, why: whyOf(l)! }));
  const named = (why: NotRanked): string => left.filter((l) => whyOf(l) === why)
    .map((l) => `${l.label} (${l.pct.kind === 'value' ? `${l.pct.v.toFixed(2)}%` : 'share not available'})`).join(', ');
  const catchAll = named('catch-all');
  const notGiven = named('not-given');
  const notPositive = named('not-positive');
  const label = `${what} lines`;
  const rule = what === 'company'
    ? 'a line that names no company in the base and never ranked; '
      + 'lines of 0 or below in the base and never ranked'
    : 'the source\'s catch-all sector lines ("Others", "Miscellaneous") in the base and never ranked; '
      + 'the line for shares whose sector the source does not give, and lines of 0 or below, in the base and never ranked';
  const prov: Provenance = {
    ...b.prov,
    method: `engine: the ${lines.length < n && lines.length > 0 ? `${lines.length} ${label} the scope has (fewer than ${n})` : `${n} largest ${label}`} together, `
      + `over the gross equity exposure, not net of hedges; an equity scheme counted whole, its cash included`
      + `; the line for what the source does not ${what === 'company' ? 'list by company' : 'classify by sector'} in the base and out of the figure; `
      + rule
      + (catchAll ? `; not ranked as ${what === 'company' ? 'a company' : 'a sector'}: ${catchAll}` : '')
      + (notGiven ? `; not ranked, sector not given: ${notGiven}` : '')
      + (notPositive ? `; not ranked, short or zero: ${notPositive}` : ''),
  };
  if (b.exposure.kind === 'missing') return { n: 0, keys: [], pct: missing(b.exposure.status, b.exposure.reason, prov), notRanked };
  /* W-39 (review V-34b FU3): a scope whose component lines are all unranked has lines; its reason says so (no figure changes).
     W-42: each kind is said with its standing (the owner's ruling, except the company line that names no company: a default). */
  const kinds = what === 'company'
    ? [catchAll ? `lines that name no company, not ranked: ${catchAll}` : '']
    : [catchAll ? `the source's catch-all sectors, never ranked: ${catchAll}` : '',
      notGiven ? `the line for shares whose sector the source does not give, never ranked: ${notGiven}` : ''];
  kinds.push(notPositive ? `lines of 0 or below, never ranked: ${notPositive}` : '');
  const why = left.length === 0 ? noLine : `${neverRankedLead(label)}${kinds.filter((x) => x !== '').join('; ')}`;
  if (lines.length === 0) return { n: 0, keys: [], pct: missing(STATUS.NOT_AVAILABLE, why, prov), notRanked };
  const sum = topShare(series, n, ranked);
  if (sum.kind === 'missing') return { n: 0, keys: [], pct: missing(sum.status, sum.reason, prov), notRanked };
  const share = b.coverage.share;
  const extra = share.kind === 'value' && share.v < 1 ? { coverage: share.v } : undefined;
  return { n: lines.length, keys: lines.map((l) => l.key), pct: present(sum.v, 'pct', prov, extra), notRanked };
}

/**
 * Effective equity, gross, hedged and net, as a share of the scope's market value (E-134, Q-50). Each holding's figures come from
 * net.ts holdingNet, the one source the allocation uses too. A hybrid scheme whose vendor rows were read is hedged by its own
 * short futures legs and sold options (the owner's rulings of 3 Dec 2026, "Show gross and net" and "Net them like futures");
 * an arbitrage scheme's net below 0 is taken as 0 (the owner's ruling of 3 Dec 2026), so its hedged equity is its gross equity,
 * and `netUnfloored` keeps the figure before the floor. An equity scheme counts whole, its cash and any bonds included, as on
 * the live page: the figure is the value held in equity schemes, shares and equity sleeves, not the value of the stocks. Every
 * value says so in its method. The Moderator's default, pending the owner. CR-0076: an arbitrage fund of `splits` is in none of
 * the figures; its shares and cash are cash.
 */
export function effectiveEquity(b: BlockBase, scopeCmv: Value<number>, negativeValue = false, splits?: ReadonlyMap<HoldingId, ArbitrageSplit>): EffectiveEquity {
  const nets = b.members.filter((x) => !splits?.has(x.h.id)).map((x) => ({ x, n: holdingNet(x) }));
  let gross = 0;
  let net = 0;
  let unfloored = 0;
  for (const { n } of nets) { gross += n.gross; net += n.net; unfloored += n.netUnfloored; }
  const hedgedItems = nets.filter(({ x, n }) => x.lt.equity!.hedgedPct > 0 || n.net !== n.gross).map(({ x }) => x);
  const prov = (m: string): Provenance => ({ ...b.prov, method: `engine: ${m}; an equity scheme counted whole, its cash included` });
  const share = b.coverage.share;
  const extra = share.kind === 'value' && share.v < 1 ? { coverage: share.v } : undefined;
  const nothingCovered = b.coverage.excluded > 0 && b.members.length === 0;
  const amount = (cr: number, what: string): EquityAmount => {
    const p = prov(what);
    if (nothingCovered) {
      const m = missing(STATUS.NOT_AVAILABLE, 'no holding of the scope that belongs to the equity look-through has data', p);
      return { cr: m, pctOfCmv: m };
    }
    return {
      cr: present(cr, 'cr', p, extra),
      pctOfCmv: negativeValue ? missing(STATUS.INSUFFICIENT_EVIDENCE, 'a holding of the scope has a negative market value, so the market value is not a base for a share', p)
        : scopeCmv.kind === 'value' && scopeCmv.v > 0 ? present((cr / scopeCmv.v) * 100, 'pct', p, extra)
        : missing(STATUS.NOT_APPLICABLE, 'the scope has no market value', p),
    };
  };
  return {
    gross: amount(gross, 'look-through equity over the market value of the scope'),
    hedged: { ...amount(gross - net, 'equity matched by short futures and sold options: the legs the vendor lists for a hybrid scheme, else the whole equity of an arbitrage scheme; for an arbitrage scheme at most its gross equity (net floored at 0)'), holdingIds: hedgedItems.map((x) => x.h.id) },
    net: amount(net, `look-through equity less the equity matched by short futures and sold options; an arbitrage scheme's net below 0 taken as 0`),
    netUnfloored: amount(unfloored, 'look-through equity less the equity matched by short futures and sold options, before the floor of arbitrage schemes'),
  };
}
