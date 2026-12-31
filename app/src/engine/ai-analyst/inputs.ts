// What the AI Analyst reads, from the new app's own engines (the live page reads its model and REFDATA): the review's
// included holdings with their match, the family's overlap matrix (the look-through), the fund houses of the mutual-fund
// book (engine/aggregate/amc.ts, OD-1), the embedded fund data, and the Centricity ranks of the MF Screener data pack the
// analyst loaded (D-026: never embedded). Pure.

import type { Review } from '../../model/review.ts';
import type { Holding } from '../../model/holding.ts';
import type { ScopeLookthrough } from '../../model/lookthrough.ts';
import type { AcceptedPack } from '../../ingest/screener-pack/types.ts';
import type { AiaHolding, AiaInput, AiaOverlap, AiaRank, AiaRefs, AiaTax } from './types.ts';
import type { TaxLotsResult } from '../tax/lots.ts';
import { RUPEES_PER } from '../units.ts';
import { readDirectEquity } from '../classify/direct-equity.ts';
import { isIncluded } from '../aggregate/totals.ts';
import { sleeveXirr, type HoldingFlowIndex } from '../returns/sleeve-xirr.ts';
import { AMC_CAP_PCT, amcHouseNames, computeAmc, inMfBook } from '../aggregate/amc.ts';
import { amcDisplay, amcKey } from '../match/amc.ts';
import { holdingClass, parseProductClassRules } from '../match/product-class.ts';
import rawRules from '../../../../data/refdata/PRODUCT_CLASS_RULES.json' with { type: 'json' };
import { FUNDS_FILE } from '../returns/pack-sources.ts';
import { formatAmount } from './text.ts';
import { aiaNoUnitOf } from './apply.ts';
import { riskOnFile } from '../risk-on-file.ts';

const RULES = parseProductClassRules(rawRules);

/** W-182: the family's lot records of the Taxation section (engine/tax, the section's own result) as the Tax signal reads
 * them: the live position's fields, rupees to Crore, the not-split kinds by their live names. */
export function aiaTaxOf(lots: TaxLotsResult | null): AiaTax | null {
  if (!lots) return null;
  const NS = { 'fund-level': 'fundLevel', 'pass-through': 'passThrough', 'per-security': 'pms' } as const;
  const crOf = (r: number): number => r / RUPEES_PER.crore;
  const crN = (r: number | null): number | null => (r === null ? null : r / RUPEES_PER.crore);
  return {
    positions: lots.positions.map((p) => ({
      holdingId: p.holdingId, splitPart: p.splitPart === 'pre-2023', notSplit: p.notSplit ? NS[p.notSplit] : null,
      usual: p.usual, catAssumed: p.catAssumed, catRuled: p.catRuled, gfLots: p.gfLots,
      ltCmv: crOf(p.lt.cmv), stCmv: crOf(p.st.cmv), lockedCmv: crOf(p.locked?.cmv ?? 0), ltGain: crN(p.lt.gain), stGain: crN(p.st.gain), cls: p.taxRule ?? '',
    })),
    unmapped: lots.unmapped.map((p) => ({ holdingId: p.holdingId, reason: p.reason })),
    unreconciled: lots.unreconciled.map((p) => ({ holdingId: p.holdingId })),
  };
}

const cr = (v: Holding['cmv']): number | null => (v.kind === 'value' ? v.v : null);

/** One included holding as the engine reads it. */
export function aiaHoldingOf(h: Holding, client: string, houseNames: ReadonlyMap<string, string>): AiaHolding {
  const key = amcKey(h.amcLabel);
  const cls = holdingClass(h.product, RULES, h.instrumentName);
  const xirr = h.xirr.kind === 'value' ? h.xirr.v / 100 : null;
  const bm = h.bmXirr.kind === 'value' ? h.bmXirr.v / 100 : null;
  const cmv = cr(h.cmv) ?? 0;
  const inv = cr(h.invested);
  return {
    id: h.id, name: h.instrumentName, client, perfKey: h.instrument?.vendorKey ?? null, cmvCr: cmv, invCr: inv,
    glCr: inv === null ? 0 : cmv - inv, xirrFrac: xirr, bmxirrFrac: bm,
    ...(h.folioRates ? { folioRates: h.folioRates.map((r) => ({ x: r.xirr === null ? null : r.xirr / 100, b: r.bmXirr === null ? null : r.bmXirr / 100 })) } : {}),
    amcDisplay: (key && houseNames.get(key)) || amcDisplay(h.amcLabel ?? ''), amcKey: key, mfBook: inMfBook(h),
    product: h.product, asset: h.assetClass ?? h.assetLabel ?? '', category: h.categoryLabel ?? '',
    // M1 (V-185): a share held directly is its own class, never a destination for a fund's money (the live page leaves it
    // without a class, so it never matches a fund)
    pcls: readDirectEquity(h.product, h.isin).directEquity ? 'Direct Equity' : cls.kind === 'fund' ? cls.productClass : cls.label,
  };
}

/** The family's overlap as a matrix of percent figures (the pairs' common weight), indexed like its funds. */
export function aiaOverlapOf(scope: ScopeLookthrough | null): AiaOverlap | null {
  if (!scope) return null;
  const ov = scope.overlap;
  const n = ov.funds.length;
  const matrix: (number | null)[][] = Array.from({ length: n }, () => Array.from({ length: n }, () => null));
  for (const p of ov.pairs) {
    const v = p.pct.kind === 'value' ? p.pct.v : null;
    matrix[p.a]![p.b] = v;
    matrix[p.b]![p.a] = v;
  }
  const leftOut = ov.notCovered.filter((e) => e.code === 'arbitrage-fund').map((e) => e.holdingId);
  return {
    eligible: n >= 2 && ov.unavailable === null, funds: ov.funds.map((f) => f.label), fundHoldings: ov.funds.map((f) => f.holdingIds), matrix,
    ...(leftOut.length > 0 ? { leftOut } : {}),
  };
}

export function aiaInputOf(review: Review, family: ScopeLookthrough | null, tax: AiaTax | null, packLoaded: boolean, flows: HoldingFlowIndex | null = null): AiaInput {
  const included = review.holdings.filter((h) => isIncluded(h) && h.cmv.kind === 'value');
  const names = amcHouseNames(review.holdings);
  const clientName = new Map(review.clients.map((c) => [c.id as string, c.displayLabel ?? c.label] as const));
  const holdings = included.map((h) => aiaHoldingOf(h, (h.clientId && clientName.get(h.clientId)) || h.clientLabel || '', names));
  const amc = computeAmc(included, AMC_CAP_PCT, names);
  const rows = amc.houses.map((x) => ({ key: x.key, amc: x.name, pct: x.pct.kind === 'value' ? x.pct.v : 0, cmv: x.cr.kind === 'value' ? x.cr.v : 0 }));
  const ng = amc.notGiven;
  const ngNote = ng && ng.holdingIds.length > 0 && ng.cr.kind === 'value' && amc.book.kind === 'value'
    ? `${ng.holdingIds.length} mutual-fund holding${ng.holdingIds.length === 1 ? '' : 's'} (${formatAmount(ng.cr.v, review.displayUnit)}) ${ng.holdingIds.length === 1 ? 'has' : 'have'} no AMC in the base file.`
    : null;
  const pooled: NonNullable<AiaInput['pooled']> = {};
  if (flows) {
    const by = new Map<string, Holding[]>();
    included.forEach((h, i) => { const k = holdings[i]!.perfKey || holdings[i]!.name; const g = by.get(k); if (g) g.push(h); else by.set(k, [h]); });
    const frac = (v: Holding['xirr']): number | null => (v.kind === 'value' ? v.v / 100 : null);
    for (const [k, hs] of by) if (hs.length > 1) { const r = sleeveXirr(hs, flows); pooled[k] = { fund: frac(r.fund), bench: frac(r.bench) }; }
  }
  return {
    ...(Object.keys(pooled).length > 0 ? { pooled } : {}),
    holdings,
    totalCMV: holdings.reduce((s, h) => s + h.cmvCr, 0),
    mfBook: amc.book.kind === 'value' ? amc.book.v : 0,
    overlap: aiaOverlapOf(family),
    amc: { rows, notGivenNote: ngNote },
    tax,
    unit: review.displayUnit,
    packLoaded,
    noUnit: aiaNoUnitOf(review), // D514
    // W-186 (D213): the holdings' XIRR and BMXIRR are the review's (holding-returns.ts); this says whether any is the IRR file's
    ...(included.some((h) => h.returnsAsLoaded !== undefined) ? { xirrFromIrr: true } : {}),
  };
}

type Json = Record<string, unknown>;
const isObj = (x: unknown): x is Json => typeof x === 'object' && x !== null && !Array.isArray(x);

/** The pack's Centricity ranks by vendor name, joined by the exact AMFI code (FUND_RANKS_CODES), never by a similar name.
 * The score is the pack's fraction as a number out of 100 (the live page's scale). Null when the pack has no readable
 * funds.json. */
export function aiaRanksFromPack(pack: AcceptedPack, codesByName: Readonly<Record<string, string>>): { ranks: Record<string, AiaRank>; listed: number; ranked: number } | null {
  const f = pack.files.find((x) => x.name === FUNDS_FILE);
  if (!f) return null;
  let records: unknown;
  try {
    const doc: unknown = JSON.parse(new TextDecoder('utf-8').decode(f.bytes));
    records = isObj(doc) ? doc.records : null;
  } catch {
    return null;
  }
  if (!Array.isArray(records)) return null;
  const byCode = new Map<string, Json>();
  const dup = new Set<string>();
  for (const r of records) {
    if (!isObj(r) || (typeof r.scheme_code !== 'number' && typeof r.scheme_code !== 'string')) continue;
    const c = String(r.scheme_code);
    if (byCode.has(c)) dup.add(c); else byCode.set(c, r);
  }
  const ranks: Record<string, AiaRank> = {};
  let listed = 0, ranked = 0;
  for (const name of Object.keys(codesByName)) {
    const code = codesByName[name]!;
    const r = byCode.get(code);
    if (!r || dup.has(code)) continue;
    const x: AiaRank = {};
    if (typeof r.centricity_category === 'string' && r.centricity_category) x.cat = r.centricity_category;
    const rank = r.centricity_rank_in_category, of = r.rank_of_count, frac = r.centricity_score_frac;
    if (typeof rank === 'number' && typeof of === 'number') { x.rank = rank; x.of = of; }
    if (typeof frac === 'number' && Number.isFinite(frac)) x.score = frac * 100;
    const st = typeof r.centricity_score_status === 'string' ? r.centricity_score_status : typeof r.status_in_cycle === 'string' ? r.status_in_cycle : '';
    if (st) x.status = st;
    ranks[name] = x;
    listed++;
    if (x.rank !== undefined) ranked++;
  }
  return { ranks, listed, ranked };
}

/** The reference data the engine reads; `ranks` null without a pack. */
export function aiaRefsOf(blocks: { MF_PERF: unknown; MF_RISK: unknown; FUND_MGR: unknown; FUND_MGR_META: unknown }, ranks: { ranks: Record<string, AiaRank>; listed: number; ranked: number; cycle: string } | null,
  vintages: AiaRefs['vintages']): AiaRefs {
  const obj = <T>(x: unknown): T => (isObj(x) ? x : {}) as T;
  return {
    FUND_RANKS: ranks?.ranks ?? {},
    FUND_RANKS_META: ranks ? { cycle: ranks.cycle, listed: ranks.listed, ranked: ranks.ranked } : null,
    MF_PERF: obj(blocks.MF_PERF), MF_RISK: riskOnFile(obj(blocks.MF_RISK)) as AiaRefs['MF_RISK'], FUND_MGR: obj(blocks.FUND_MGR),
    FUND_MGR_META: isObj(blocks.FUND_MGR_META) ? (blocks.FUND_MGR_META as { asOf?: string }) : null,
    vintages,
  };
}
