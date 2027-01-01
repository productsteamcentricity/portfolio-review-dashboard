// The SWOT of one scope (W-185; the owner's rule of 17 Dec 2026, "not reinventing the wheel", and his ruling of 7 Dec 2026,
// item 21: the four SWOT boxes on the Observations screen in the first release). A port of the live page's SWOT rules
// (index.html, the observations block of computeReview, 07_engine.js "STRENGTHS" to "THREATS"): every rule with its
// threshold, its order, its wording and its two-decimal figures, over the figures of the new build that the caller passes
// (views/swot-vm.ts builds this input from the review, the look-through, the performance tables and the IRR returns).
//
// Pure: no globals, no state. Nothing here reads a file or the page.
//
// The Moderator's decision D211 (under the owner's delegation of 10 Dec 2026; he can overturn it), taken as given:
//   (a) the live bullet that fires for every portfolio ("Periodic rebalancing is recommended ...") is left out (N-3);
//   (b) a sentence, or the part of a live sentence, that proposes an action (introduce, consolidate, add, replace) is shown in
//       the With Rebalancing mode only: each sentence carries its Review Only text (`ro`, null when it is a proposal only) and
//       its With Rebalancing text (`rb`, the live sentence); a sentence of fact has the two the same;
//   (c) no en or em dash; "On the Performance Sheet" reads "In the performance tables";
//   (d) and (e) are the caller's (views/swot-vm.ts, the slide C-14).
// A missing input silences the rules that read it (equity look-through, overlap, liquidity, performance tables, the IRR
// file's contributions): never a zero or a guess in a sentence.

import { otherThanTrackers } from '../engine/returns/own-index.ts';
import { ASSET_LABEL } from '../model/review.ts';

export type SwotQuadrantKey = 'strengths' | 'weaknesses' | 'opportunities' | 'threats';
export const SWOT_QUADRANTS: readonly SwotQuadrantKey[] = ['strengths', 'weaknesses', 'opportunities', 'threats'];

/** One sentence: `ro` its Review Only text (null: a proposal only, not shown in Review Only); `rb` its With Rebalancing text. */
export type SwotSentence = { id: string; ro: string | null; rb: string };
export type SwotResult = Record<SwotQuadrantKey, SwotSentence[]>;

/** One included holding of the scope, as the rules read it. */
export type SwotHolding = {
  name: string;
  /** The canonical asset class, else the file's label, else "Other" (the live h.asset || "Other"). */
  asset: string;
  product: string;
  category: string;
  /** Market value, Crore. */
  cmv: number;
  /** The holding's one XIRR and benchmark XIRR (D213), percent numbers; null when missing. */
  xirr: number | null;
  bmXirr: number | null;
  /** CR-0056: the base-file rows of a holding that state different XIRRs, with no transactions to pool: each with its value. */
  lines?: ReadonlyArray<{ cmv: number; xirr: number | null; bmXirr: number | null }>;
  /** The reference table the holding is matched in (the live perfSrc): 'MF', 'PMS' or 'AIF', else null. */
  src: 'MF' | 'PMS' | 'AIF' | null;
  /** D312: an index fund or ETF: not counted as trailing a benchmark. */
  indexFund?: boolean;
  /** CR-0044: it is a fund of funds that holds index funds or ETFs (then `indexFund` too). */
  indexFof?: boolean;
  /** A listed share held directly by its product (the live heldShare / directEquity). */
  share: boolean;
  /** The stock reference gives the share an Indian company ISIN (INE..., IN9...). */
  indianIsin: boolean;
  /** A gold, silver or other commodity product (the live h.commodity). */
  commodity: boolean;
};

export type SwotWeight = { k: string; pct: number };
export type SwotShares = { mcap: readonly SwotWeight[]; sectors: readonly SwotWeight[]; stocks: readonly SwotWeight[] };
export type SwotPerfRow = { name: string; r: Partial<Record<'1Y' | '3Y' | '5Y', number>>; /** D312 */ indexFund?: true };
export type SwotPerfGroup = { funds: SwotPerfRow[]; bench: SwotPerfRow | null };
export type SwotPerfBucket = { cols: readonly string[]; groups: SwotPerfGroup[] };
/** `xirr` null: the line's holdings have different XIRRs and no transactions to pool (CR-0036). */
export type SwotDrag = { name: string; xirr: number | null; contribution: number };

export type SwotBook = {
  holdings: readonly SwotHolding[];
  /** The scope's included market value, Crore (the denominator of every share). */
  totalCmv: number;
  /** Each asset class present, in the allocation's order, with its share of the scope, percent. */
  assets: readonly SwotWeight[];
  /** The liquidity lines with their shares, percent; null when not known. */
  liquidity: readonly SwotWeight[] | null;
  /** The equity look-through (shares of the equity sleeve): market caps in their order, sectors and companies largest first;
   * null when the scope has no equity look-through, and where only the cash of arbitrage funds is left of it. `beside` (CR-0076), only
   * where such funds are held: the share of that cash, percent, and the lists on the shares alone, which every sentence that judges a size,
   * a sector or a stock reads (D527, D530); S4 lists the sizes as printed, with that cash. */
  equity: null | (SwotShares & { beside?: { cash: number; onShares: SwotShares } });
  /** The overlap pairs, percent; null when the overlap is not computed. */
  overlapPairs: readonly { a: string; b: string; pct: number }[] | null;
  /** The fund houses above the per-AMC cap, with their share of the mutual-fund book, in the engine's order. */
  amcBreaches: readonly SwotWeight[];
  /** The performance tables of the scope's funds (the Regular list); null when not computed. */
  perf: readonly SwotPerfBucket[] | null;
  /** The IRR file's lines with a negative contribution, most negative first; null without an IRR file. */
  drags: readonly SwotDrag[] | null;
  /** CR-0028 (KI-535): each asset sleeve's XIRR and benchmark XIRR by the sleeve rule (engine/returns/sleeve-xirr.ts),
   *  percent numbers, null when it gives none; `coverage` the share of the sleeve's value it rests on (null: the whole, or
   *  one holding). Absent: no sleeve sentence (S6, O9) is written; the holdings' figures are never averaged. */
  sleeves?: Readonly<Record<string, { cmv: number; xirr: number | null; bmXirr: number | null; coverage: number | null }>>;
};

/** CR-0028 round 4 (D277, the Moderator's decision of 24 Dec 2026): a sentence that ranks the asset sleeves (S6, O9) is
 *  stated only when the sleeves with the figures it compares (`has`) hold at least 90% of the scope's market value, the
 *  owner's 90% cover rule: in whole paisa, so exactly 90% counts. The sleeves without one are what is measured (at most a
 *  tenth), so with a figure on every sleeve the sentence stands whatever their values. */
export function sleevesRankable(sleeves: SwotBook['sleeves'], totalCmv: number, has: (g: { xirr: number | null; bmXirr: number | null }) => boolean): boolean {
  const paisa = (cr: number): number => Math.round(cr * 1e9);
  let without = 0;
  for (const g of Object.values(sleeves ?? {})) if (!has(g)) without += Math.abs(paisa(g.cmv));
  return without * 10 <= paisa(totalCmv);
}

/** CR-0028: the share of a sleeve's value its figure rests on, as the sentences state it below 100%. */
const onShare = (c: number | null): string | null => (c !== null && c < 1 ? `${Math.max(90, Math.min(99, Math.floor(c * 100 + 1e-9)))}%` : null); // CR-0028 round 2: a sleeve shown, so 90% to 99%

/** The live pct2: two decimals and "%". */
export function pct2(x: number): string {
  return `${(Math.round(x * 100) / 100).toFixed(2)}%`;
}

const fact = (id: string, text: string): SwotSentence => ({ id, ro: text, rb: text });
const proposal = (id: string, text: string): SwotSentence => ({ id, ro: null, rb: text });
/** A live sentence that joins a fact and a proposal: the fact alone in Review Only, the whole in With Rebalancing. */
const split = (id: string, factPart: string, joiner: '; ' | '. ' | ' and ', proposalPart: string): SwotSentence =>
  ({ id, ro: `${factPart}.`, rb: `${factPart}${joiner}${proposalPart}` });

const INTL_A3 = /(\binternat|\bglobal|\bus\b|\bu\.s\.|\bnasdaq|\bs&p|\boverseas|\bworld|\bchina|\btaiwan|\bjapan)/i;
const INTL_FUND = /(\binternat|\bintl\b|\bglobal|\bus\b|\bu\.s\.|\bnasdaq|\bnyse\b|\bs&p|\boverseas|\boff-?shore\b|\bworld|\bchina|\btaiwan|\bjapan|\basia|\basean\b|\bbrazil|\blatin america|\beurop|\bhang seng|\bfang\b|\beafe\b|\bemerging markets?\b)/i;
const INTL_NOT = /(\bfirst global\b|\bsmc global\b|\bindia domestic\b|\bs&p bse\b|\bmagnum global\b)/i;
const INTL_ETF = /(\betf\b|bees\b)/i;
const INTL_EVID = /(\bbnp paribas aqua\b|\bstrategic metal (and|&) energy\b)/i;
const PASSIVE = /index\s*funds?\b|\betfs?\b/i;
const LOW_YIELD = /arbitrage|liquid|money\s*market|overnight|low\s*duration|ultra\s*short/i;
const REIT = /reit|invit/i;
const OTHERS_SECTOR = /^others?$|unclassified|not\s*classified/i;

/** CR-0010 A4 and A5 (the live intlCMV test). */
export function isInternational(h: Pick<SwotHolding, 'name' | 'category' | 'share' | 'indianIsin'>): boolean {
  const n = h.name;
  const byName = h.share && !INTL_ETF.test(n)
    ? INTL_A3.test(n) && !h.indianIsin
    : (INTL_FUND.test(n) || INTL_EVID.test(n)) && !INTL_NOT.test(n);
  return byName || /global|international/i.test(h.category);
}

const CLASS_REASON: Readonly<Record<string, string>> = {
  'Debt': 'a stabiliser that cushions equity drawdowns',
  'Gold / Commodities': 'an uncorrelated hedge that holds up when equity and debt both come under pressure',
  'International / Global equity': 'exposure across other economies and currencies, steadying returns when Indian markets underperform',
  'Alternatives (PMS/AIF)': 'less-correlated, higher-return avenues suited to the book\'s size',
  'REITs / InvITs': 'real-asset income and diversification',
};

const sumCmv = (xs: ReadonlyArray<{ cmv: number }>): number => xs.reduce((s, h) => s + h.cmv, 0);
/** A stable sort (Array.prototype.sort is stable), as the live page's. */
const sorted = <T>(xs: readonly T[], cmp: (a: T, b: T) => number): T[] => xs.slice().sort(cmp);

export function swotOf(b: SwotBook): SwotResult {
  const out: SwotResult = { strengths: [], weaknesses: [], opportunities: [], threats: [] };
  const total = b.totalCmv;
  if (!(total > 0)) return out;
  const rows = b.holdings;
  const share = (k: string): number => b.assets.find((a) => a.k === k)?.pct ?? 0;
  const eqShare = share('Equity');
  const debtPct = share('Debt');
  const goldPct = b.assets.filter((a) => /commodit|gold/i.test(a.k)).reduce((s, a) => s + a.pct, 0);
  const intlPct = sumCmv(rows.filter(isInternational)) / total * 100;
  const altPct = sumCmv(rows.filter((h) => h.src === 'PMS' || h.src === 'AIF')) / total * 100;
  const beside = b.equity?.beside, eq = beside?.onShares ?? b.equity;
  const [ofSleeve, ofEquity] = beside ? ['of the shares held', 'of the shares held'] : ['of the equity sleeve', 'of equity'];
  const topSector = eq && eq.sectors.length ? eq.sectors[0]! : null;
  const topStock = eq && eq.stocks.length ? eq.stocks[0]! : null;
  const mcapStr = [...(b.equity?.mcap ?? []).map((m) => `${pct2(m.pct)} ${m.k.toLowerCase().replace(' cap', '-cap')}`), ...(beside ? [`${pct2(beside.cash)} cash of arbitrage funds`] : [])].join(', ');
  const mcapOf = (k: string): number => eq?.mcap.find((m) => m.k === k)?.pct ?? 0;

  // products, largest first (the live prodTot)
  const prodTot = new Map<string, number>();
  for (const h of rows) prodTot.set(h.product, (prodTot.get(h.product) ?? 0) + h.cmv);
  const prodSorted = sorted([...prodTot.keys()], (x, y) => prodTot.get(y)! - prodTot.get(x)!);
  const topProdPct = prodSorted.length ? prodTot.get(prodSorted[0]!)! / total * 100 : 0;

  // liquidity
  const liq = b.liquidity && b.liquidity.length ? b.liquidity : null;
  const liqTotal = liq ? liq.reduce((s, p) => s + p.pct, 0) : 0;
  const closeEndedPct = liq ? liq.filter((p) => /clos/i.test(p.k)).reduce((s, p) => s + p.pct, 0) : 0;
  const openEndedPct = liqTotal ? Math.max(0, liqTotal - closeEndedPct) : 0;

  // ---- STRENGTHS ----
  const classes: string[] = [];
  if (eqShare >= 2) classes.push('Equity');
  if (debtPct >= 2) classes.push('Debt');
  if (goldPct >= 2) classes.push('Gold/Commodities');
  if (intlPct >= 2) classes.push('International');
  if (altPct >= 2) classes.push('Alternatives (PMS/AIF)');
  if (classes.length >= 3 && eqShare < 85 && debtPct < 85) {
    out.strengths.push(fact('S1', `Well-diversified allocation across ${classes.join(', ')} spreads the portfolio's return drivers rather than relying on one asset class.`));
  }
  /* CR-0056: a holding listed row by row counts when every row has both figures, each row's value on its own side */
  const bmRows = (h: SwotHolding): Array<{ cmv: number; gap: number }> | null => {
    const out: Array<{ cmv: number; gap: number }> = [];
    for (const l of h.lines ?? [h]) { if (l.xirr === null || l.bmXirr === null) return null; out.push({ cmv: l.cmv, gap: l.xirr - l.bmXirr }); }
    return out;
  };
  const matched = rows.filter((h) => bmRows(h) !== null);
  const matchedCmv = sumCmv(matched);
  const overCmv = sumCmv(matched.flatMap((h) => bmRows(h)!.filter((l) => l.gap >= 0)));
  if (matchedCmv > 0 && overCmv / matchedCmv >= 0.6) {
    out.strengths.push(fact('S2', `${pct2(overCmv / matchedCmv * 100)} of CMV (across ${matched.length} holdings with return data) is in funds performing at or ahead of their benchmark XIRR, consistent performance versus benchmark.`));
  }
  if (liq && openEndedPct >= 65) {
    out.strengths.push(fact('S3', `Open-ended / readily liquid structures make up ${pct2(openEndedPct)} of the portfolio, providing adequate liquidity for short- and medium-term requirements.`));
  }
  if (eq && eq.mcap.filter((m) => /large|mid|small/i.test(m.k) && m.pct >= 5).length >= 3) {
    /* CR-0087: no risk is spread where one size is above half of the shares held (`eq`: without an arbitrage fund's cash) */
    const spread = eq.mcap.every((m) => m.pct <= 50);
    out.strengths.push(fact('S4', `The equity sleeve spans Large, Mid and Small caps (${mcapStr})${spread ? ', spreading market-cap risk rather than concentrating in one segment' : ''}.`));
  }
  const mf = rows.filter((h) => h.src === 'MF');
  const mfCmv = sumCmv(mf);
  const passivePct = mfCmv ? sumCmv(mf.filter((h) => PASSIVE.test(h.category) || PASSIVE.test(h.name))) / mfCmv * 100 : 0;
  if (mfCmv > 0 && passivePct >= 10 && passivePct <= 75) {
    out.strengths.push(fact('S5', `The mutual-fund book blends active and passive strategies (${pct2(passivePct)} in index funds/ETFs), balancing cost-efficiency with alpha-seeking mandates.`));
  }
  {
    /* CR-0028: the sleeve rule's figures (book.sleeves), never the holdings' figures averaged */
    let best: { a: string; xirr: number; bm: number; w: number; on: string | null } | null = null;
    for (const [a, g] of Object.entries(b.sleeves ?? {})) {
      if (g.xirr === null || g.bmXirr === null) continue;
      const xirr = g.xirr, bm = g.bmXirr, w = g.cmv / total * 100;
      if (w >= 10 && xirr - bm >= 0.5 && (best === null || xirr - bm > best.xirr - best.bm)) best = { a, xirr, bm, w, on: onShare(g.coverage) };
    }
    if (best && sleevesRankable(b.sleeves, total, (g) => g.xirr !== null && g.bmXirr !== null)) out.strengths.push(fact('S6', `The ${best.a} sleeve (${pct2(best.w)} of the book) is the standout performer, at ${pct2(best.xirr)} XIRR versus its blended benchmark ${pct2(best.bm)}${best.on ? `, on the ${best.on} of its value that has transactions` : ''}.`));
  }

  // ---- WEAKNESSES ----
  const conc: string[] = [];
  for (const a of b.assets) if (a.pct >= 85 && a.k !== ASSET_LABEL.Unknown) conc.push(`a single asset class (${a.k}, ${pct2(a.pct)})`); // CR-0068: what is not classified is no class
  if (topProdPct >= 85) conc.push(`a single product category (${prodSorted[0]}, ${pct2(topProdPct)})`);
  if (b.amcBreaches.length) conc.push(`${b.amcBreaches.map((x) => `${x.k} (${pct2(x.pct)})`).join(', ')} of the mutual-fund book`);
  const sec3 = eq ? eq.sectors.filter((x) => !OTHERS_SECTOR.test(x.k.trim())).slice(0, 3) : [];
  const sec3pct = sec3.reduce((t, x) => t + x.pct, 0);
  if (sec3.length >= 3 && sec3pct >= 50) {
    conc.push(`the top 3 sectors (${sec3.map((x) => `${x.k} ${pct2(x.pct)}`).join(', ')} = ${pct2(sec3pct)} ${ofSleeve}, so the book effectively behaves as a three-sector portfolio)`);
  } else if (topSector && topSector.pct >= 35) {
    conc.push(`a single equity sector (${topSector.k}, ${pct2(topSector.pct)} ${ofSleeve})`);
  }
  if (topStock && topStock.pct >= 10) conc.push(`a single stock (${topStock.k}, ${pct2(topStock.pct)} ${ofSleeve})`);
  if (conc.length) out.weaknesses.push(fact('W1', `The portfolio shows concentration in ${conc.join('; ')}; this raises manager-, sector- and house-level concentration risk.`));
  const hiPairs = sorted((b.overlapPairs ?? []).filter((p) => p.pct > 40), (x, y) => y.pct - x.pct);
  if (hiPairs.length) {
    const p0 = hiPairs[0]!;
    out.weaknesses.push(fact('W2', `Several fund pairs show elevated overlap (e.g. ${p0.a} and ${p0.b} at ${pct2(p0.pct)}), resulting in redundant underlying holdings.`));
  }
  if (eq && eq.stocks.length >= 5) {
    const n = eq.stocks.length >= 10 ? 10 : 5;
    const top = eq.stocks.slice(0, n).reduce((t, x) => t + x.pct, 0);
    if (top >= (n === 10 ? 60 : 40)) out.weaknesses.push(fact('W3', `The top ${n} stocks account for ${pct2(top)} ${ofSleeve}, concentrating returns in a narrow set of names.`));
  }
  const judged = rows.filter((h) => !h.indexFund); // D312
  /* CR-0056: such a holding trails only when every row does; it is ordered by the smallest of its shortfalls */
  const shortOf = (h: SwotHolding): number => Math.max(...bmRows(h)!.map((l) => l.gap));
  const under = sorted(judged.filter((h) => bmRows(h) !== null && shortOf(h) < 0), (x, y) => shortOf(x) - shortOf(y));
  if (under.length) {
    out.weaknesses.push(split('W4', `${under.length} of ${judged.length} holdings${otherThanTrackers(rows.length - judged.length, rows.filter((h) => h.indexFund && h.indexFof).length)} are trailing their benchmark XIRR (e.g. ${under.slice(0, 3).map((h) => h.name).join(', ')})`, '; ', 'these warrant review for possible replacement.'));
  }
  const lows = rows.filter((h) => h.cmv / total * 100 < 1.5);
  if (lows.length >= 3) out.weaknesses.push(fact('W5', `${lows.length} holdings each sit below 1.50% of the portfolio, adding complexity without materially changing exposure (over-diversification).`));
  const debtCmv = sumCmv(rows.filter((h) => h.asset === 'Debt'));
  if (debtCmv > 0 && debtCmv / total * 100 >= 10) {
    const lowY = sumCmv(rows.filter((h) => h.asset.toLowerCase() === 'debt' && LOW_YIELD.test(`${h.category} ${h.name}`)));
    const lowYPct = lowY / debtCmv * 100;
    if (lowYPct >= 50) {
      out.weaknesses.push(split('W6', `${pct2(lowYPct)} of the debt sleeve sits in low-yielding liquidity buckets (arbitrage / liquid / money-market / low-duration), capping the income the book generates`, '; ', 'absent a near-term liquidity need, this can be consolidated and redeployed into higher-yielding debt PMS, AIFs or bonds/NCDs.'));
    }
  }

  // ---- OPPORTUNITIES ----
  const reitPct = sumCmv(rows.filter((h) => REIT.test(`${h.name} ${h.category}`))) / total * 100;
  const underrep: string[] = [];
  if (eqShare < 5) underrep.push('Equity');
  if (debtPct < 5) underrep.push('Debt');
  if (goldPct < 5) underrep.push('Gold / Commodities');
  if (intlPct < 5) underrep.push('International / Global equity');
  if (altPct < 5) underrep.push('Alternatives (PMS/AIF)');
  if (reitPct < 2) underrep.push('REITs / InvITs');
  if (underrep.length) {
    out.opportunities.push(split('O1', `The portfolio has limited or no exposure to: ${underrep.map((c) => (CLASS_REASON[c] ? `${c} (${CLASS_REASON[c]})` : c)).join('; ')}`, '. ', 'Selectively adding these would broaden diversification and open less-correlated return sources.'));
  }
  if (topProdPct >= 85) {
    out.opportunities.push(proposal('O2', 'Introducing selective PMS and AIF strategies, from Centricity\'s focused list, would broaden diversification across investment styles and create additional avenues for long-term return generation.'));
  }
  if (hiPairs.length) {
    const p0 = hiPairs[0]!;
    out.opportunities.push(proposal('O3', `Consolidating overlapping schemes (e.g. ${p0.a} / ${p0.b}) into differentiated strategies would improve capital efficiency and reduce duplication.`));
  }
  if (mfCmv > 0 && passivePct > 80) {
    out.opportunities.push(split('O4', `The mutual-fund book is ${pct2(passivePct)} passive (index funds/ETFs)`, '; ', 'introducing select active strategies in segments with demonstrated alpha would diversify the return-generation approach.'));
  }
  // D211 (a): the live "Periodic rebalancing is recommended ..." (every portfolio) is left out.
  if (lows.length >= 3) {
    out.opportunities.push(proposal('O6', `Consolidating the ${lows.length} sub-1.50% holdings would simplify monitoring and reporting without materially changing exposure.`));
  }
  if (eq) {
    const lg = mcapOf('Large Cap'), mdsm = mcapOf('Mid Cap') + mcapOf('Small Cap');
    if (lg >= 55 || mdsm < 25) {
      out.opportunities.push(proposal('O7', 'In the equity sleeve, large-cap exposure can be built cost-efficiently through index funds (the Nifty has a low probability of negative returns over 5 to 7 year horizons), reserving active mandates for the mid- and small-cap segments where security selection adds more value.'));
    }
  }
  if (goldPct > 0 && goldPct < 5) {
    let cRet: number | null = null;
    for (const h of rows) if (h.commodity && h.xirr !== null && (cRet === null || h.xirr > cRet)) cRet = h.xirr;
    if (cRet !== null && cRet >= 20) {
      out.opportunities.push(split('O8', `Gold / commodities have returned ${pct2(cRet)} yet represent only ${pct2(goldPct)} of the book`, '; ', 'a more strategic allocation to this uncorrelated asset would have added materially to returns.'));
    }
  }
  {
    /* CR-0028: the sleeve rule's figures (book.sleeves), never the holdings' figures averaged */
    const slv = new Map<string, { xirr: number; w: number; on: string | null }>();
    for (const [a, g] of Object.entries(b.sleeves ?? {})) if (g.xirr !== null) slv.set(a, { xirr: g.xirr, w: g.cmv / total * 100, on: onShare(g.coverage) });
    const ks = [...slv.keys()];
    if (ks.length >= 2 && sleevesRankable(b.sleeves, total, (g) => g.xirr !== null)) {
      const big = sorted(ks, (x, y) => slv.get(y)!.w - slv.get(x)!.w)[0]!;
      const best = sorted(ks, (x, y) => slv.get(y)!.xirr - slv.get(x)!.xirr)[0]!;
      const B = slv.get(big)!, T = slv.get(best)!;
      if (B.w >= 50 && best !== big && T.xirr - B.xirr >= 3) {
        out.opportunities.push(split('O9', `About ${pct2(B.w)} of the book (the ${big} sleeve, ${pct2(B.xirr)} XIRR${B.on ? ` on ${B.on} of its value` : ''}) anchors stability but caps upside relative to the ${best} sleeve (${pct2(T.xirr)}${T.on ? ` on ${T.on} of its value` : ''})`, '; ', 'if the family\'s horizon and risk appetite allow, gradually rotating a portion toward higher-return sleeves would lift return potential without a disproportionate rise in risk.'));
      }
    }
  }

  // ---- THREATS ----
  const mkt: string[] = [];
  if (topSector && topSector.pct >= 35) mkt.push(`${topSector.k} (${pct2(topSector.pct)} ${ofEquity})`);
  if (topStock && topStock.pct >= 10) mkt.push(`${topStock.k} (${pct2(topStock.pct)} ${ofEquity})`);
  if (mkt.length) out.threats.push(fact('T1', `Concentrated exposure to ${mkt.join(' and ')} raises drawdown risk if that segment corrects.`));
  if (b.amcBreaches.length) {
    out.threats.push(fact('T2', `Concentration in ${b.amcBreaches.map((x) => x.k).join(', ')} raises AMC-specific risk: a fund-manager change or strategy drift at that house would have an outsized portfolio impact.`));
  }
  if (liq && closeEndedPct >= 20) {
    out.threats.push(fact('T3', `Close-ended / structured instruments account for ${pct2(closeEndedPct)} of the portfolio; liquidity risk should be monitored around their lock-in and redemption windows.`));
  }
  if (b.perf) {
    for (const [tenor, label, id] of [['1Y', 'trailing 1-year', 'T4'], ['3Y', 'trailing 3-year', 'T5'], ['5Y', 'trailing 5-year', 'T6']] as const) {
      const lag: { name: string; fund: number; bench: number; dev: number; benchName: string }[] = [];
      let left = false; // D312: an index fund with both figures is left out, so the count is of active funds
      for (const bk of b.perf) {
        if (!bk.cols.includes(tenor)) continue;
        for (const g of bk.groups) {
          const bv = g.bench?.r[tenor];
          if (bv === undefined || !Number.isFinite(bv)) continue;
          for (const f of g.funds) {
            const fv = f.r[tenor];
            if (f.indexFund) { if (fv !== undefined && Number.isFinite(fv)) left = true; continue; }
            if (fv !== undefined && Number.isFinite(fv) && fv < bv) lag.push({ name: f.name, fund: fv, bench: bv, dev: fv - bv, benchName: g.bench!.name });
          }
        }
      }
      if (lag.length) {
        const top = sorted(lag, (x, y) => x.dev - y.dev).slice(0, 3).map((x) => `${x.name} (${pct2(x.fund)} vs ${x.benchName} ${pct2(x.bench)})`);
        const many = lag.length > 1;
        out.threats.push(fact(id, `In the performance tables, ${lag.length}${left ? ' active' : ''} fund${many ? 's are' : ' is'} behind ${many ? 'their' : 'its'} category benchmark on ${label} returns (e.g. ${top.join(', ')}); continued relative weakness here is a further drag on the portfolio.`));
      }
    }
  }
  if (b.drags && b.drags.length) {
    const many = b.drags.length > 1;
    const top = b.drags.slice(0, 3).map((x) => `${x.name} (${x.xirr === null ? '' : `${pct2(x.xirr)} IRR, `}${pct2(x.contribution)} contribution)`);
    out.threats.push(split('T7', `On a Fund IRR basis, ${b.drags.length} holding${many ? 's are' : ' is'} making a negative weighted contribution to portfolio IRR (e.g. ${top.join(', ')}); these positions are dragging overall returns`, ' and ', 'warrant review.'));
  }
  return out;
}

export type SwotMode = 'RO' | 'RB';

/** The sentences one mode shows, and (Review Only) how many proposals are kept for With Rebalancing, per quadrant. */
export type SwotShown = Record<SwotQuadrantKey, { sentences: string[]; keptForRb: number; ids?: string[] }>;

/** The sentences that read the look-through (market caps, sectors, companies, overlap): the upload line of a slide follows them. */
export const SWOT_LOOKTHROUGH_IDS: ReadonlySet<string> = new Set(['S4', 'W1', 'W2', 'W3', 'T1', 'O3', 'O7']);

export function swotShown(r: SwotResult, mode: SwotMode): SwotShown {
  const one = (xs: readonly SwotSentence[]) => mode === 'RB'
    ? { sentences: xs.map((s) => s.rb), keptForRb: 0, ids: xs.map((s) => s.id) }
    : { sentences: xs.flatMap((s) => (s.ro === null ? [] : [s.ro])), keptForRb: xs.filter((s) => s.ro !== s.rb).length, ids: xs.filter((s) => s.ro !== null).map((s) => s.id) };
  return { strengths: one(r.strengths), weaknesses: one(r.weaknesses), opportunities: one(r.opportunities), threats: one(r.threats) };
}

export const SWOT_TITLE: Readonly<Record<SwotQuadrantKey, string>> = { strengths: 'Strengths', weaknesses: 'Weaknesses', opportunities: 'Opportunities', threats: 'Threats' };
export const SWOT_EMPTY = 'Nothing to report on the data supplied.';

/** D211 (b): the plain line of a Review Only box whose proposals are kept for the With Rebalancing mode. */
export function keptLine(n: number): string | null {
  if (n <= 0) return null;
  return `${n} ${n === 1 ? 'proposal is' : 'proposals are'} shown in the Portfolio Review with Rebalancing mode only.`;
}

/** What one box prints: its sentences, else the empty line; then the kept line. */
export function boxLines(s: SwotShown[SwotQuadrantKey]): { sentences: string[]; empty: string | null; kept: string | null } {
  return { sentences: s.sentences, empty: s.sentences.length === 0 ? SWOT_EMPTY : null, kept: keptLine(s.keptForRb) };
}

/** Whether any box has a sentence (C-14 is available then). */
export function swotHasSentence(s: SwotShown): boolean {
  return SWOT_QUADRANTS.some((q) => s[q].sentences.length > 0);
}
