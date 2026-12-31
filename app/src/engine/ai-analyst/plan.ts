// The Centricity AI Analyst: the live page's rules-driven rebalancing draft (aiaCompute and its helpers, 07_engine.js),
// ported rule for rule (parity rows E-46 signals, E-47 plan and caps, E-48 rationale). Deterministic engines compute, a
// composition layer narrates: every sentence is filled only from a populated evidence field; the same portfolio gives the
// same plan. Pure: no globals, no network.
//
// Accepted corrections built here (docs/audits/2026-10-19-decisions.md), each a departure from the live page:
//   OD-1  every fund-house share, its move and the 20% cap are on the mutual-fund book (the live page moves the AMC tab's
//         book share by an amount over the whole portfolio: KI-004);
//   OD-14 an Exit with no funded destination falls back to Retain with a note (the live page reduces it to a partial);
//   OD-19 amounts are kept in full (the live page rounds them to 0.01 Cr and floors each take), and the thresholds the live
//         page states as 0.004 Cr are a share of the portfolio (EPS_SHARE, a default awaiting the owner);
//   OD-35 (with OD-19) the rationale's amounts are in the review's unit.
//   D-026 Fund Score and rank come only from the MF Screener data pack the analyst loaded (AiaRefs.FUND_RANKS).

import { aboveFundHouseCap, FUND_HOUSE_CAP_PCT } from '../../config/fund-house-cap.ts';
import type {
  AiaAction, AiaDesc, AiaDestination, AiaHolding, FolioRate, AiaInput, AiaMember, AiaNotAssessed, AiaRec, AiaRefs, AiaResult, RationaleClause,
  AiaNoUnit, AiaTax, Signal, SignalId, Verdict,
} from './types.ts';
import { AMC_DISPLAY, amcDisplay, amcKey } from '../match/amc.ts';
import { formatAmount, noUnitClause } from './text.ts';
import { ageStatus, type AgeStatus, type InceptionTable, type MfRiskTable, type RiskRecord } from '../mf-analysis.ts';
import { activePeers } from '../risk-on-file.ts';
import { HOLDS_TRACKERS, isIndexFund, isTrackerFundOfFunds } from '../returns/own-index.ts';
import type { Holding } from '../../model/holding.ts';

/** The Centricity house cap per fund house, percent of the mutual-fund book (OD-1; the AMC tab's AMC_CAP_PCT). */
export const AIA_AMC_CAP = FUND_HOUSE_CAP_PCT;
/** The per-fund permitted band, percent of the portfolio. */
export const AIA_WT_MIN = 2;
export const AIA_WT_MAX = 10;
/** Overlap bands: <15 Low, 15-30 Moderate, 30-50 High, >50 Very High (the Overlap tab's). */
export const AIA_OV_BANDS = [15, 30, 50] as const;
/** OD-19: an amount below this share of the portfolio is nothing (the live page's 0.004 Cr on a 40 Cr book). Default
 * awaiting the owner. */
export const EPS_SHARE = 0.0001;

/** Signal weights in the rules document's order: a proposal awaiting the Products Team's sign-off (the live page's words). */
export const AIA_WEIGHTS: Readonly<Record<SignalId, number>> = Object.freeze({
  score: 22, perf: 18, risk: 15, overlap: 13, mgr: 10, weight: 10, tax: 7, impact: 5,
});
const AIA_TARGET_BANDS = [{ min: 70, target: 10 }, { min: 50, target: 6 }, { min: 0, target: 3 }];
const AIA_FAULT_SIGNALS: readonly SignalId[] = ['score', 'perf', 'risk', 'overlap', 'mgr'];
const AIA_VERDICT_VALUE: Record<'green' | 'amber' | 'red', number> = { green: 100, amber: 50, red: 0 };

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
/** Percents and ratios are shown to two decimals, as the live page rounds them (amounts are not rounded: OD-19). */
export const r2 = (v: number): number => Math.round(v * 100) / 100;
/** Floating noise below a hundredth of a paisa is nothing. */
const clean = (v: number): number => (Math.abs(v) < 1e-11 ? 0 : v);

/** Money in the review's unit, the live page's U.m (OD-35). */
export const aiaMoney = formatAmount;

export function aiaOvBand(v: number | null): string {
  if (v === null || Number.isNaN(v)) return '';
  if (v < AIA_OV_BANDS[0]) return 'Low';
  if (v < AIA_OV_BANDS[1]) return 'Moderate';
  if (v < AIA_OV_BANDS[2]) return 'High';
  return 'Very High';
}

/** An exit is 100% of the holding; anything else the ratio, clamped, to two decimals. */
export function aiaReleasePct(action: AiaAction, release: number, cmv: number): number {
  if (action === 'Exit') return 100;
  if (!(cmv > 0)) return 0;
  return r2(Math.max(0, Math.min(100, ((release || 0) / cmv) * 100)));
}
function aiaTargetWeight(comp: number): number {
  for (const b of AIA_TARGET_BANDS) if (comp >= b.min) return b.target;
  return AIA_TARGET_BANDS[AIA_TARGET_BANDS.length - 1]!.target;
}
function median(a: number[]): number | null {
  if (!a.length) return null;
  const s = a.slice().sort((x, y) => x - y);
  const n = s.length, h = Math.floor(n / 2);
  return n % 2 ? s[h]! : (s[h - 1]! + s[h]!) / 2;
}

type Peers = { risk: Record<string, Record<string, number | null>>; perf: Record<string, Record<string, number | null>> };
function peerTables(REF: AiaRefs): Peers {
  const risk: Record<string, Record<string, number[]>> = {};
  const perf: Record<string, Record<string, number[]>> = {};
  // CR-0036 (KI-569, D313): the medians are of active funds; index funds and ETFs are left out
  const active = activePeers(REF.MF_RISK as MfRiskTable, REF.MF_PERF) as AiaRefs['MF_RISK'];
  for (const k of Object.keys(active)) {
    const o = active[k];
    const c = o && typeof o.cat === 'string' ? o.cat : '';
    if (!c) continue;
    const b = risk[c] ?? (risk[c] = { sharpe: [], sortino: [], alpha: [], sd: [] });
    for (const f of ['sharpe', 'sortino', 'alpha', 'sd']) { const v = num(o![f]); if (v !== null) b[f]!.push(v); }
  }
  for (const k of Object.keys(REF.MF_PERF)) {
    const o = REF.MF_PERF[k], s = o?.sheet;
    if (!s || !o.r || o.bm === true || isIndexFund(null, k, s)) continue; // D313: the return medians are of active funds only as well; a benchmark row is not a fund
    const b = perf[s] ?? (perf[s] = { '3Y': [], '5Y': [] });
    for (const f of ['3Y', '5Y']) { const v = num(o.r[f]); if (v !== null) b[f]!.push(v); }
  }
  const out: Peers = { risk: {}, perf: {} };
  for (const c of Object.keys(risk)) {
    const b = risk[c]!;
    out.risk[c] = { sharpe: median(b.sharpe!), sortino: median(b.sortino!), alpha: median(b.alpha!), sd: median(b.sd!), n: b.sharpe!.length };
  }
  for (const s of Object.keys(perf)) {
    const b = perf[s]!;
    out.perf[s] = { '3Y': median(b['3Y']!), '5Y': median(b['5Y']!), n: b['3Y']!.length };
  }
  return out;
}

/** A position: one scheme, merging the plans and clients it is held by (Changes.docx: one rebalancing decision). */
export type Position = Omit<AiaHolding, 'id' | 'client' | 'name'> & {
  key: string; name: string; client: string; clients: string[]; plans: string[]; merged: boolean; members: AiaMember[];
  holdingIds: AiaHolding['id'][]; /** every folio's own XIRR and benchmark XIRR */ rates: FolioRate[];
};
function planOf(name: string): string {
  if (/\bdirect\b/i.test(name)) return 'Direct';
  if (/\bregular\b|-reg\(/i.test(name)) return 'Regular';
  return '';
}
export function aiaPositions(holdings: readonly AiaHolding[], pooled?: AiaInput['pooled']): Position[] {
  type G = { key: string; h: AiaHolding; members: AiaMember[]; cmvCr: number; invCr: number | null; glCr: number; clients: Set<string>; plans: Set<string>; ids: AiaHolding['id'][]; x: Array<number | null>; b: Array<number | null>; rates: FolioRate[] };
  /* CR-0036 (item 8): a position of several holdings has the XIRR of their pooled transactions, or the one rate they all
     state, else none; never an average */
  const one = (xs: ReadonlyArray<number | null>): number | null => (xs[0] != null && xs.every((x) => x !== null && Math.abs(x - xs[0]!) <= 1e-8) ? xs[0]! : null);
  const byKey = new Map<string, G>();
  const order: G[] = [];
  for (const h of holdings) {
    const k = h.perfKey || h.name;
    let g = byKey.get(k);
    if (!g) {
      g = { key: k, h, members: [], cmvCr: 0, invCr: 0, glCr: 0, clients: new Set(), plans: new Set(), ids: [], x: [], b: [], rates: [] };
      byKey.set(k, g);
      order.push(g);
    }
    const pl = planOf(h.name);
    g.members.push({ id: h.id, name: h.name, client: h.client, cmv: h.cmvCr || 0, plan: pl, xirr: h.xirrFrac === null ? null : r2(h.xirrFrac * 100) });
    g.ids.push(h.id);
    g.cmvCr += h.cmvCr || 0;
    g.glCr += h.glCr || 0;
    g.invCr = g.invCr === null || h.invCr === null ? null : g.invCr + h.invCr; // KI-007: blank stays blank
    if (h.client) g.clients.add(h.client);
    if (pl) g.plans.add(pl);
    g.x.push(h.xirrFrac); g.b.push(h.bmxirrFrac);
    g.rates.push(...(h.xirrFrac !== null && h.bmxirrFrac !== null ? [{ x: h.xirrFrac, b: h.bmxirrFrac }] : h.folioRates ?? [{ x: null, b: null }]));
    if ((h.cmvCr || 0) > (g.h.cmvCr || 0)) g.h = h; // the largest member represents the group
  }
  return order.map((g) => {
    const h = g.h;
    const merged = g.members.length > 1;
    const clients = [...g.clients].sort();
    return {
      key: g.key, name: merged ? g.key : h.name, client: clients.join(', '), clients, plans: [...g.plans].sort(), merged,
      members: g.members.slice().sort((a, b) => b.cmv - a.cmv), holdingIds: g.ids, rates: g.rates,
      perfKey: h.perfKey, cmvCr: g.cmvCr, invCr: g.invCr, glCr: g.glCr,
      xirrFrac: (merged ? pooled?.[g.key]?.fund : undefined) ?? one(g.x), bmxirrFrac: (merged ? pooled?.[g.key]?.bench : undefined) ?? one(g.b),
      amcDisplay: h.amcDisplay, amcKey: h.amcKey, mfBook: h.mfBook, product: h.product, asset: h.asset, category: h.category, pcls: h.pcls,
    };
  });
}

/** M4 (V-185): section 5's five-year gate (engine/mf-analysis.ts ageStatus, KI-053 / E-12) on a fund by its MF_PERF key, at
 * the risk ratios' date: a fund younger than five years, or whose age cannot be told, has no risk ratio used or quoted.
 * The live AI Analyst has no gate (a difference, named in the parity test); the peer medians are left as they are. */
function riskAge(key: string | null, REF: AiaRefs): AgeStatus {
  const rd = key ? (REF.MF_RISK[key] as RiskRecord | undefined) : undefined;
  if (!key || !rd) return 'unresolved';
  const fund = { instrument: { productClass: 'MF', vendorKey: key, resolution: { confidence: 'exact' } } } as unknown as Holding;
  return ageStatus(fund, rd, REF.MF_PERF as unknown as InceptionTable, REF.vintages.risk ?? '');
}

function describe(key: string, REF: AiaRefs, peers: Peers): AiaDesc {
  const d: AiaDesc = { key };
  const r = REF.FUND_RANKS[key], mp = REF.MF_PERF[key], mr = riskAge(key, REF) === 'ok' ? REF.MF_RISK[key] : undefined;
  if (r) {
    if (r.cat) d.cat = r.cat;
    if (r.rank != null && r.of != null) { d.rank = r.rank; d.of = r.of; }
    if (r.score != null) d.score = r.score;
    if (r.status) d.status = r.status;
  }
  if (mp && mp.r) {
    const pk = (mp.sheet && !isIndexFund(null, key, mp.sheet) && peers.perf[mp.sheet]) || null;
    for (const f of ['3Y', '5Y'] as const) {
      const v = num(mp.r[f]); if (v === null) continue;
      (d as Record<string, unknown>)[`r${f}`] = r2(v);
      const med = pk ? num(pk[f]) : null;
      if (med !== null) (d as Record<string, unknown>)[`r${f}Peer`] = r2(med);
    }
    if (num(mp.aum) !== null) d.aum = r2(mp.aum!);
  }
  if (mr) {
    const pr = (!isIndexFund(null, key, mp?.sheet) && typeof mr.cat === 'string' && peers.risk[mr.cat]) || null;
    for (const f of ['sharpe', 'alpha', 'sd'] as const) {
      const v = num(mr[f]); if (v === null) continue;
      d[f] = r2(v);
      const med = pr ? num(pr[f]) : null;
      if (med !== null) (d as Record<string, unknown>)[`${f}Peer`] = r2(med);
    }
  }
  return d;
}
export function aiaDescribeText(d: AiaDesc | null): string {
  if (!d) return '';
  const bits: string[] = [];
  if (d.rank != null && d.of != null) {
    bits.push(`ranks ${d.rank} of ${d.of}${d.cat ? ` in ${d.cat}` : ''}${d.score != null ? ` on a Centricity score of ${d.score.toFixed(2)}/100` : ''}`);
  } else if (d.score != null) bits.push(`carries a Centricity score of ${d.score.toFixed(2)}/100`);
  if (d.r3Y != null) bits.push(`has returned ${d.r3Y.toFixed(2)}% over three years${d.r3YPeer != null ? ` against a category median of ${d.r3YPeer.toFixed(2)}%` : ''}`);
  if (d.r5Y != null) bits.push(`${d.r5Y.toFixed(2)}% over five${d.r5YPeer != null ? ` against ${d.r5YPeer.toFixed(2)}%` : ''}`);
  if (d.sharpe != null) bits.push(`runs a Sharpe of ${d.sharpe.toFixed(2)}${d.sharpePeer != null ? ` against a category median of ${d.sharpePeer.toFixed(2)}` : ''}`);
  if (d.alpha != null) bits.push(`alpha ${d.alpha.toFixed(2)}${d.alphaPeer != null ? ` against ${d.alphaPeer.toFixed(2)}` : ''}`);
  return bits.length ? `${bits.join('; ')}.` : '';
}

const sig = (id: SignalId, label: string, verdict: Verdict, evidence: Record<string, unknown>, text: string): Signal =>
  ({ id, label, verdict, weight: AIA_WEIGHTS[id], evidence: evidence || {}, text: text || '' });

/** The D-026 reason a holding has no Fund Score when no pack is loaded. */
export const NO_PACK_SCORE = 'No MF Screener data pack is loaded, so no Centricity score or rank is read for this scheme.';

/** An index fund, an ETF, or a fund of funds that holds them (own-index.ts, the one rule), by the position's category and scheme. */
const isTracker = (h: Position, REF: AiaRefs): boolean => (h.pcls === 'MF' || h.pcls === 'ETF')
  && isIndexFund(h.category || null, h.perfKey || h.name, h.perfKey ? REF.MF_PERF[h.perfKey]?.sheet : undefined);
/** A tracker's sentence, in the words of its kind (CR-0044). */
const inWords = (h: Position, text: string): string =>
  (isTrackerFundOfFunds(h.category || null, h.perfKey || h.name) ? text.replace('An index fund or ETF', `A${HOLDS_TRACKERS.slice(1)}`).replace('an index fund or ETF', HOLDS_TRACKERS) : text);

// RULE 1: Fund Score / rank in category. Unscored is never a negative signal.
function sigScore(h: Position, REF: AiaRefs, packLoaded: boolean): Signal {
  if (!packLoaded) return sig('score', 'Fund Score', 'na', {}, NO_PACK_SCORE);
  const r = h.perfKey ? REF.FUND_RANKS[h.perfKey] : undefined;
  if (!r) return sig('score', 'Fund Score', 'na', {}, 'No Centricity score for this scheme this cycle.');
  // CR-0044: the score is built for active funds, so it is no verdict on an index fund or ETF; the rank on file is stated
  if (isTracker(h, REF)) {
    return sig('score', 'Fund Score', 'na', { status: r.status, cat: r.cat, ...(r.rank != null && r.of != null ? { rank: r.rank, of: r.of, score: r.score } : {}) },
      `${r.rank != null && r.of != null ? `Ranked ${r.rank} of ${r.of} in ${r.cat}` : r.status || 'Not ranked this cycle'}. ${inWords(h, PASSIVE_SCORE)}`);
  }
  if (r.rank == null || r.of == null) {
    const st = r.status || 'Not ranked this cycle';
    const warn = /warning/i.test(st);
    return sig('score', 'Fund Score', warn ? 'amber' : 'na', { status: st, cat: r.cat },
      warn ? `Carries the Centricity status “${st}”; not ranked this cycle.` : `Not ranked this cycle (${st}).`);
  }
  const pctile = r.rank / r.of;
  const v: Verdict = pctile <= 0.25 ? 'green' : pctile >= 0.75 ? 'red' : 'amber';
  return sig('score', 'Fund Score', v, { rank: r.rank, of: r.of, score: r.score, cat: r.cat, pctile: r2(pctile * 100), status: r.status },
    `Ranked ${r.rank} of ${r.of} in ${r.cat}${r.score != null ? `, Centricity score ${r.score.toFixed(2)}/100` : ''}.`);
}

const gapVote = (g: number): number => (g < -2 ? 0 : g > 1 ? 100 : 50);
function folioText(gaps: readonly number[], v0: number): string {
  const s = (g: number): string => (g >= 0 ? '+' : '') + g.toFixed(2);
  const lo = gaps[0]!, hi = gaps[gaps.length - 1]!;
  return `Each of its ${gaps.length} folios has its own XIRR, every one ${v0 === 100 ? 'more than 1pp above' : v0 === 0 ? 'more than 2pp below' : 'between 2pp below and 1pp above'} its own benchmark (${lo === hi ? `a gap of ${s(lo)}pp` : `gaps of ${s(lo)}pp to ${s(hi)}pp`})`;
}

// RULE 2: the realised XIRR against the benchmark XIRR, then trailing 3Y and 5Y against the category.
function sigPerf(h: Position, REF: AiaRefs, peers: Peers): Signal {
  const ev: Record<string, unknown> = {}, bits: string[] = [], votes: number[] = [];
  const x = num(h.xirrFrac), b = num(h.bmxirrFrac);
  if (isTracker(h, REF)) {
    if (x === null || b === null) return sig('perf', 'Performance', 'na', ev, inWords(h, PASSIVE_PERF));
    ev.xirr = r2(x * 100); ev.bmxirr = r2(b * 100); ev.gap = r2((x - b) * 100);
    return sig('perf', 'Performance', 'na', ev, `Realised XIRR ${r2(x * 100).toFixed(2)}% against ${r2(b * 100).toFixed(2)}% for the benchmark on file, a gap of ${x >= b ? '+' : ''}${r2((x - b) * 100).toFixed(2)}pp. ${inWords(h, PASSIVE_PERF)}`);
  }
  if (x !== null && b !== null) {
    const gap = (x - b) * 100;
    const xi = r2(x * 100), bi = r2(b * 100), g = r2(gap);
    ev.xirr = xi; ev.bmxirr = bi; ev.gap = g;
    votes.push(gapVote(g)); // CR-0036: on the gap as printed, two decimals: exactly 1.00 is not above 1
    bits.push(`Realised XIRR ${xi.toFixed(2)}% against benchmark ${bi.toFixed(2)}% — a gap of ${gap >= 0 ? '+' : ''}${g.toFixed(2)}pp`);
  } else if (h.rates.length > 1 && h.rates.every((r) => num(r.x) !== null && num(r.b) !== null)) {
    /* CR-0036: folios with no one XIRR and no transactions to pool: evidence only when every folio passes the same test against
       its own benchmark; mixed, or a folio without its figures: none */
    const gaps = h.rates.map((r) => r2((r.x! - r.b!) * 100)).sort((p, q) => p - q), v0 = gapVote(gaps[0]!);
    if (gaps.every((g) => gapVote(g) === v0)) {
      ev.folios = gaps.length; ev.gapLow = gaps[0]!; ev.gapHigh = gaps[gaps.length - 1]!;
      votes.push(v0);
      bits.push(folioText(gaps, v0));
    }
  }
  const mp = h.perfKey ? REF.MF_PERF[h.perfKey] : undefined;
  if (mp && mp.r && mp.sheet && peers.perf[mp.sheet]) {
    const pk = peers.perf[mp.sheet]!;
    for (const f of ['3Y', '5Y']) {
      const v = num(mp.r[f]), med = num(pk[f]);
      if (v === null || med === null) continue;
      ev[f] = r2(v); ev[`${f}Peer`] = r2(med);
      votes.push(v < med - 1 ? 0 : v > med + 1 ? 100 : 50);
      bits.push(`${f} ${r2(v).toFixed(2)}% against a category median of ${r2(med).toFixed(2)}%`);
    }
    ev.peerCat = mp.sheet; ev.peerN = pk.n;
  }
  if (!votes.length) return sig('perf', 'Performance', 'na', ev, 'No return history is available for this holding.');
  const mean = votes.reduce((a, c) => a + c, 0) / votes.length;
  return sig('perf', 'Performance', mean <= 25 ? 'red' : mean >= 70 ? 'green' : 'amber', ev, `${bits.join('; ')}.`);
}

/** D312, D313: nor a performance verdict: no gap to a benchmark and no median of active funds is a reason to act on it. */
const PASSIVE_PERF = 'An index fund or ETF is read against its own index, where its gap is its cost and tracking difference, not against the active funds of its category.';
/** CR-0044: nor a verdict from the Fund Score, which is built for active funds. */
const PASSIVE_SCORE = 'The Centricity score is built for active funds, so it gives no verdict on an index fund or ETF.';
/** CR-0036 (KI-569): an index fund or ETF has no risk-reward verdict. */
const PASSIVE_RISK = 'An index fund or ETF is read against its own index, not against the active funds of its category.';

// RULE 3: risk-reward ratios against category peers; volatility counts only when returns are already behind.
function sigRisk(h: Position, REF: AiaRefs, peers: Peers): Signal {
  const o = h.perfKey ? REF.MF_RISK[h.perfKey] : undefined;
  if (!o) return sig('risk', 'Risk-reward', 'na', {}, 'No risk ratios published for this scheme.');
  if (isIndexFund(h.category ?? null, h.perfKey!, REF.MF_PERF[h.perfKey!]?.sheet)) return sig('risk', 'Risk-reward', 'na', { cat: o.cat }, inWords(h, PASSIVE_RISK));
  const age = riskAge(h.perfKey, REF);
  if (age !== 'ok') {
    return sig('risk', 'Risk-reward', 'na', { age }, age === 'young'
      ? `This scheme is less than five years old at the risk ratios' date${REF.vintages.risk ? ` (${REF.vintages.risk})` : ''}, so its risk ratios are not used.`
      : 'The age of this scheme cannot be told from the data, so its risk ratios are not used: they need a fund of five years or more.');
  }
  const cat = typeof o.cat === 'string' ? o.cat : '';
  const pk = peers.risk[cat] ?? null;
  const ev: Record<string, unknown> = { cat: o.cat }, bits: string[] = [], votes: number[] = [];
  for (const [f, lab] of [['sharpe', 'Sharpe'], ['sortino', 'Sortino'], ['alpha', 'Alpha']] as const) {
    const v = num(o[f]); if (v === null) continue;
    ev[f] = r2(v);
    const med = pk ? num(pk[f]) : null;
    if (med === null) { bits.push(`${lab} ${r2(v)}`); continue; }
    ev[`${f}Peer`] = r2(med);
    votes.push(v < med ? 0 : 100);
    bits.push(`${lab} ${r2(v)} against a category median of ${r2(med)}`);
  }
  const sd = num(o.sd), sdMed = pk ? num(pk.sd) : null;
  if (sd !== null) { ev.sd = r2(sd); if (sdMed !== null) { ev.sdPeer = r2(sdMed); bits.push(`standard deviation ${r2(sd)} against ${r2(sdMed)}`); } }
  if (num(o.dc) !== null) ev.dc = r2(o.dc as number);
  if (num(o.beta) !== null) ev.beta = r2(o.beta as number);
  if (!votes.length) {
    return sig('risk', 'Risk-reward', 'na', ev, bits.length ? `Ratios published but no category peer set to compare against: ${bits.join(', ')}.`
      : 'No comparable risk ratios for this scheme.');
  }
  const mean = votes.reduce((a, c) => a + c, 0) / votes.length;
  const below = sd !== null && sdMed !== null && sd > sdMed;
  const vd: Verdict = mean <= 34 ? (below || mean === 0 ? 'red' : 'amber') : mean >= 67 ? 'green' : 'amber';
  if (below) ev.higherVol = true;
  return sig('risk', 'Risk-reward', vd, ev, `${bits.join('; ')}${below ? ', on higher volatility than the category' : ''}.`);
}

// RULE 4: overlap, the pair always named and the weaker of the two called out. CR-0076 (D491): an arbitrage fund is in no overlap by
// rule, and that is the reason the signal gives, not a want of data (`leftOut`: its word is "left out", and it is among no missing data).
function sigOverlap(ov: AiaInput['overlap'], idxs: number[], comps: (number | null | undefined)[], ids: readonly string[]): Signal {
  if (ov?.leftOut?.some((id) => ids.includes(id))) return sig('overlap', 'Overlap', 'na', { leftOut: true }, 'Arbitrage funds are left out of the overlap: their shares are counted as cash.');
  idxs = idxs.filter((i) => i >= 0);
  if (!ov || !ov.eligible || !ov.matrix || !idxs.length) {
    return sig('overlap', 'Overlap', 'na', {}, 'Overlap needs look-through for at least two holdings; it is not available here.');
  }
  const mine = new Set(idxs);
  let best = -1, bj = -1;
  const idx = idxs[0]!;
  for (const i of idxs) {
    const row = ov.matrix[i]; if (!row) continue;
    for (let j = 0; j < row.length; j++) {
      if (mine.has(j)) continue;
      const v = num(row[j]); if (v === null) continue;
      if (v > best) { best = v; bj = j; }
    }
  }
  if (bj < 0) return sig('overlap', 'Overlap', 'na', {}, 'No comparable holding to measure overlap against.');
  const withName = ov.funds[bj]!;
  const band = aiaOvBand(best);
  const ev: Record<string, unknown> = { max: r2(best), band, withIdx: bj, withName };
  const mineC = comps[idx], theirs = comps[bj];
  if (mineC != null && theirs != null) {
    ev.myComposite = r2(mineC); ev.theirComposite = r2(theirs);
    ev.weaker = mineC < theirs ? 'this' : mineC > theirs ? 'other' : 'equal';
  }
  let vd: Verdict = best >= AIA_OV_BANDS[2] ? 'red' : best >= AIA_OV_BANDS[1] ? 'amber' : 'green';
  if (vd === 'red' && ev.weaker === 'other') vd = 'amber';
  // D317 (CR-0036, for the owner to overturn): either fund without a verdict of Fund Score, Performance and Risk-reward leaves no
  // comparison. The overlap is reported, and is red only for a fund whose own quality score is under 50.
  if (vd === 'red' && (mineC == null || theirs == null) && !(mineC != null && mineC < 50)) vd = 'amber';
  return sig('overlap', 'Overlap', vd, ev, `${band} overlap of ${r2(best).toFixed(2)}% with ${withName}${
    ev.weaker === 'this' ? ', and this is the weaker of the two' : ev.weaker === 'other' ? ', though this is the stronger of the two' : ''}.`);
}

// RULE 5: a recent manager change is a watch flag, never a sell flag.
function sigMgr(h: Position, REF: AiaRefs, asOn: string | null): Signal {
  const g = h.perfKey ? REF.FUND_MGR[h.perfKey] : undefined;
  if (!g || !g.stints || !g.stints.length) return sig('mgr', 'Manager', 'na', {}, 'No fund-manager history is held for this scheme.');
  const cur = g.stints.filter((s) => s.cur);
  if (!cur.length) return sig('mgr', 'Manager', 'na', { stints: g.stints.length }, 'Manager history is present but no current tenure is marked.');
  const start = cur.map((s) => s.from).sort()[0]!;
  const names = cur.map((s) => s.m).sort();
  let months: number | null = null;
  if (asOn && start) {
    const d1 = Date.parse(`${start}T00:00:00Z`), d2 = Date.parse(`${asOn}T00:00:00Z`);
    if (!Number.isNaN(d1) && !Number.isNaN(d2)) months = Math.max(0, Math.round((d2 - d1) / 2629800000));
  }
  const ev: Record<string, unknown> = { managers: names, since: start, stints: g.stints.length };
  if (g.inc) ev.inception = g.inc;
  if (months !== null) ev.months = months;
  const who = names.length === 1 ? names[0]! : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]!}`;
  if (months === null) return sig('mgr', 'Manager', 'na', ev, `Managed by ${who} since ${start}.`);
  if (months < 12) {
    return sig('mgr', 'Manager', 'amber', ev, `Managed by ${who} for only ${months} month${months === 1 ? '' : 's'} (since ${start}). Too recent for the change to have shown up in the fund’s record — a watch item, not a reason to act.`);
  }
  return sig('mgr', 'Manager', 'green', ev, `Managed by ${who} for ${months} months (since ${start}); the record reflects this team.`);
}

// RULE 6: weight against the 2%-10% band; below the floor is consolidation, not exit.
function sigWeight(wt: number): Signal {
  const ev = { weight: r2(wt), min: AIA_WT_MIN, max: AIA_WT_MAX };
  if (wt > AIA_WT_MAX) return sig('weight', 'Weight', 'red', ev, `At ${r2(wt).toFixed(2)}% of the portfolio this is above the ${AIA_WT_MAX}% per-fund cap by ${r2(wt - AIA_WT_MAX).toFixed(2)}pp.`);
  if (wt < AIA_WT_MIN) return sig('weight', 'Weight', 'amber', ev, `At ${r2(wt).toFixed(2)}% this sits below the ${AIA_WT_MIN}% floor — too small to matter to the portfolio, a candidate for consolidation rather than exit.`);
  return sig('weight', 'Weight', 'green', ev, `At ${r2(wt).toFixed(2)}% the holding sits inside the ${AIA_WT_MIN}–${AIA_WT_MAX}% band.`);
}

// RULE 7: LTCG and exit load. Exit load is held nowhere (an em dash); the split comes from the Taxation section.
/** The live page's words when no IRR transactions file is loaded. */
export const TAX_NO_IRR = 'No IRR transaction history is loaded, so the long- and short-term split of this holding is not known.';
const NS_TEXT: Readonly<Record<string, string>> = {
  fundLevel: 'A Category III AIF is taxed inside the fund: the investor receives a post-tax amount that is not taxed again, so there is no investor-level long- or short-term gain (Tax Reckoner TY 2026-27, #25).',
  passThrough: "A Category I or II AIF passes its income through to the investor, with the holding period counted at the AIF's level for each underlying asset, as its annual statement (Form 64C) reports; that statement is not loaded, so the gain is not split into long and short term (Tax Reckoner TY 2026-27, #24).",
  pms: "A PMS holds securities in the investor's own demat account, each taxed as if held directly from its own purchase date (Tax Reckoner TY 2026-27, #23); the IRR sheet holds only the capital put in and taken out, so the gain is not split into long and short term.",
};

// RULE 7 (W-182): the live aiaSigTax on the Taxation section's family lot records. A merged position sums the lot history of
// every plan it holds (joined by holding id; the live page joins by name). Green when a sale can be funded almost entirely
// from the long-term parcel, amber when it cannot; never red. Amounts in the review's unit (OD-35).
function sigTax(h: Position, T: AiaTax | null, unit: AiaInput['unit']): Signal {
  const ev: Record<string, unknown> = { exitLoad: null };
  if (!T || !(T.positions.length || T.unmapped.length || T.unreconciled.length)) return sig('tax', 'Tax', 'na', ev, TAX_NO_IRR);
  const ids = new Set<string>(h.holdingIds);
  const acc = { ltCmv: 0, stCmv: 0, ltGain: null as number | null, stGain: null as number | null, cls: '', n: 0, lockCmv: 0, gf: 0, nsN: 0, ns: '', usual: false, catAs: false, catRu: false };
  for (const p of T.positions) {
    if (!ids.has(p.holdingId)) continue;
    if (!p.splitPart) acc.n++;
    if (p.notSplit && !p.splitPart) { acc.nsN++; acc.ns = p.notSplit; }
    if (p.usual) acc.usual = true;
    if (p.catAssumed) acc.catAs = true;
    if (p.catRuled) acc.catRu = true;
    acc.gf += p.gfLots;
    acc.ltCmv += p.ltCmv; acc.stCmv += p.stCmv; acc.lockCmv += p.lockedCmv;
    if (p.ltGain !== null) acc.ltGain = (acc.ltGain ?? 0) + p.ltGain;
    if (p.stGain !== null) acc.stGain = (acc.stGain ?? 0) + p.stGain;
    if (!acc.cls && !p.splitPart) acc.cls = p.cls;
  }
  if (!acc.n) {
    const um = T.unmapped.find((r) => ids.has(r.holdingId));
    if (um) return sig('tax', 'Tax', 'na', ev, `No tax class is applied to this holding, so its long- and short-term split is not shown.${um.reason ? ` ${um.reason}` : ''}`);
    return sig('tax', 'Tax', 'na', ev, 'This holding could not be reconciled to a lot history, so its long- and short-term split is not known.');
  }
  if (acc.nsN && acc.nsN === acc.n) {
    ev.cls = acc.cls;
    const lead = acc.catAs && acc.ns === 'passThrough'
      ? "The file does not state Category I, II or III for this AIF, so it is treated as Category I or II; confirm the category against the AIF's statement. "
      : acc.catRu && acc.ns === 'fundLevel' ? "This AIF is called a Listed AIF, so it is treated as Category III; confirm the category against the AIF's statement. " : '';
    return sig('tax', 'Tax', 'na', ev, lead + (NS_TEXT[acc.ns] ?? 'This holding is not split into long and short term.'));
  }
  ev.ltCmv = r2(acc.ltCmv); ev.stCmv = r2(acc.stCmv);
  ev.ltGain = acc.ltGain === null ? null : r2(acc.ltGain);
  ev.stGain = acc.stGain === null ? null : r2(acc.stGain);
  ev.cls = acc.cls;
  if (acc.n > 1) ev.lots = acc.n;
  const total = acc.ltCmv + acc.stCmv + acc.lockCmv; // locked ELSS units cannot fund a sale
  const ltShare = total > 0 ? (acc.ltCmv / total) * 100 : null;
  if (ltShare !== null) ev.ltShare = r2(ltShare);
  const bits = [`${formatAmount(acc.ltCmv, unit)} of this holding is long term and ${formatAmount(acc.stCmv, unit)} short term`];
  if (acc.stGain !== null && acc.stCmv > 0) bits.push(`selling the short-term portion would crystallise ${formatAmount(acc.stGain, unit)} at short-term rates`);
  if (acc.lockCmv > 1e-12) { ev.lockedCmv = r2(acc.lockCmv); bits.push(`${formatAmount(acc.lockCmv, unit)} is ELSS still inside its lock-in and cannot be sold yet`); }
  if (acc.gf) { ev.pre2018Lots = acc.gf; bits.push('lots bought before 1 Feb 2018 are measured on actual cost, without the 31 Jan 2018 grandfathered cost, so the long-term gain and tax may be overstated'); }
  if (acc.usual) { ev.usualBucket = true; bits.push('its tax class is the usual bucket per the tax reckoner; confirm with the fund house'); }
  const vd: Verdict = ltShare === null ? 'na' : ltShare >= 75 ? 'green' : 'amber';
  return sig('tax', 'Tax', vd, ev, `${bits.join('; ')}.`);
}

/** KI-589: the limit the plan applied, in words. Without a plan item (the signal is written before the plan) or where the cap is the
 * limit, the cap. The live page's words (aiaWeightReason). */
function weightReason(wt: number, it?: Item): string {
  const from = `${r2(wt).toFixed(2)}%`;
  if (it?.action === 'Exit') return `removes a holding of ${from}, above the ${AIA_WT_MAX}% cap`;
  if (it?.action === 'Partial Rebalance' && it.scoreTarget !== undefined) return `brings the holding from ${from} to the ${it.scoreTarget}% target weight set by its composite score`;
  return `brings the holding from ${from} back to the ${AIA_WT_MAX}% cap`;
}

// RULE 8: would acting here improve the portfolio's construction? OD-1: the house figure moves on the mutual-fund book.
function sigImpact(h: Position, wt: number, ovSig: Signal, amcPct: number | null, book: number): Signal {
  const ev: Record<string, unknown> = {}, gains: string[] = [];
  if (amcPct !== null && amcPct !== undefined) {
    ev.amcBefore = r2(amcPct);
    ev.amcAfter = r2(Math.max(0, amcPct - (book > 0 ? (h.cmvCr / book) * 100 : 0)));
    ev.amcCap = AIA_AMC_CAP;
    if (aboveFundHouseCap(amcPct)) gains.push(`relieves ${h.amcDisplay} concentration of ${r2(amcPct).toFixed(2)}%, above the ${AIA_AMC_CAP}% house cap`);
  }
  if (wt > AIA_WT_MAX) { ev.weightBefore = r2(wt); ev.weightAfter = AIA_WT_MAX; gains.push(weightReason(wt)); }
  const oe = ovSig.evidence as { max?: number; band?: string; withName?: string };
  if (oe && oe.max != null && oe.max >= AIA_OV_BANDS[1]) {
    ev.overlapBefore = oe.max; ev.overlapWith = oe.withName;
    gains.push(`removes ${String(oe.band).toLowerCase()} overlap of ${oe.max.toFixed(2)}% with ${oe.withName}`);
  }
  if (!gains.length) return sig('impact', 'Post-rebalance impact', 'green', ev, 'Acting on this holding would not change the portfolio’s concentration, weights or overlap.');
  ev.gains = gains.length;
  return sig('impact', 'Post-rebalance impact', 'red', ev, `Acting here ${gains.join('; ')}.`);
}

/** The composite over AVAILABLE signals only: 'na' leaves numerator and denominator. */
/** D316 (CR-0036, the Moderator's decision of 27 Dec 2026, for the owner to overturn): no verdict from Fund Score, Performance or
 * Risk-reward. The composite then says nothing of whether the fund is good, so the holding is no top-up destination. */
export const aiaUnjudged = (signals: readonly Signal[]): boolean => signals.every((s) => !['score', 'perf', 'risk'].includes(s.id) || s.verdict === 'na');

export function aiaComposite(signals: readonly Signal[]): { value: number | null; assessed: number; of: number } {
  let n = 0, d = 0, c = 0;
  for (const s of signals) {
    if (s.verdict === 'na') continue;
    const w = AIA_WEIGHTS[s.id] || 0;
    n += AIA_VERDICT_VALUE[s.verdict] * w; d += w; c++;
  }
  return { value: d ? n / d : null, assessed: c, of: signals.length };
}

type Item = {
  h: Position; wt: number; ovIdxs: number[]; signals: Signal[]; composite: number | null; assessed: number; ofSignals: number;
  faults: Signal[]; priorityReds: Signal[]; conviction: number;
  /** CR-0044, D336: under three signals, so no view of the fund, but above the 10% cap: trimmed to the cap and nothing else. */
  capOnly?: true;
  /** KI-589: the target weight below the cap that the composite score set, noted where a partial cut applies it. */
  scoreTarget?: number;
  action?: AiaAction; release: number; targetWt?: number; destinations?: Pick_[]; unfunded?: number; degraded?: string; amcCapped?: boolean;
  rationale?: RationaleClause[];
  /** D514: its own cut, or a purchase beside it, that comes to no unit. */
  noUnits?: AiaNoUnit[];
};
type Cand = {
  kind: 'Top-Up' | 'New Addition'; name: string; amc: string; amcKey: string; mfBook: boolean; amcFrom?: string; product: string; asset: string; pcls: string;
  quality: number; rank?: number; of?: number; cat?: string; headroom: number; cmv: number; desc: AiaDesc; why: string; holdingIds: AiaHolding['id'][];
};
type Pick_ = AiaDestination & { cand?: Cand };

/** The house of a scheme the portfolio may not hold, read off its name (KI-061: whole leading words). */
function amcOfName(name: string, positions: readonly Position[], known: Record<string, string>): { amc: string; key: string; from: string } {
  for (const h of positions) if (h.name === name || h.perfKey === name) return { amc: h.amcDisplay, key: h.amcKey, from: 'holding' };
  const w = String(name || '').split(/[^A-Za-z0-9]+/).filter((t) => !!t);
  for (let n = Math.min(w.length, 6); n >= 1; n--) {
    const ck = amcKey(w.slice(0, n).join(' '));
    if (ck && Object.prototype.hasOwnProperty.call(known, ck)) return { amc: known[ck]!, key: ck, from: 'portfolio' };
  }
  for (let n = Math.min(w.length, 6); n >= 1; n--) {
    const ck = amcKey(w.slice(0, n).join(' '));
    if (ck && AMC_DISPLAY.has(ck)) return { amc: AMC_DISPLAY.get(ck)!, key: ck, from: 'name' };
  }
  const tok = String(name || '').split(/[\s-]+/)[0] || '';
  return { amc: amcDisplay(tok), key: amcKey(tok), from: 'name' };
}

/** The whole draft plan. */
export function aiaCompute(input: AiaInput, REF: AiaRefs): AiaResult {
  const out: AiaResult = {
    ok: false, recs: [], notAssessed: [], caveats: [], weights: AIA_WEIGHTS, amcCap: AIA_AMC_CAP, band: [AIA_WT_MIN, AIA_WT_MAX],
    vintages: REF.vintages, packLoaded: input.packLoaded, ...(input.xirrFromIrr ? { xirrFromIrr: true as const } : {}),
  };
  if (!input.holdings.length) { out.reason = 'No portfolio is loaded.'; return out; }
  const total = input.totalCMV || 0;
  if (!(total > 0)) { out.reason = 'Portfolio has no market value.'; return out; }
  const eps = total * EPS_SHARE; // OD-19
  const book = input.mfBook > 0 ? input.mfBook : 0; // OD-1
  const unit = input.unit;
  out.eps = eps;
  if (REF.FUND_RANKS_META) out.ranksMeta = REF.FUND_RANKS_META;

  const peers = peerTables(REF);
  const ov = input.overlap;
  const amcPctOf = new Map<string, number>(), amcCmvOf = new Map<string, number>(), amcNameOf: Record<string, string> = {};
  for (const r of input.amc.rows) {
    if (!r.key) continue; // OD-34
    amcPctOf.set(r.key, r.pct); amcCmvOf.set(r.key, r.cmv || 0); amcNameOf[r.key] = r.amc;
  }
  const asOn = REF.FUND_MGR_META?.asOf ?? null;

  const positions = aiaPositions(input.holdings, input.pooled);
  out.merged = positions.filter((g) => g.merged).length;
  const pre = positions.map((h) => ({ h, wt: (h.cmvCr / total) * 100, sScore: sigScore(h, REF, input.packLoaded), sPerf: sigPerf(h, REF, peers), sRisk: sigRisk(h, REF, peers) }));
  const provisional = pre.map((p) => aiaComposite([p.sScore, p.sPerf, p.sRisk]).value);
  // the overlap rows a position occupies: the funds that hold any of its holdings
  const ovIdxOf = (g: Position): number[] => {
    if (!ov) return [];
    const ids = new Set(g.holdingIds as string[]);
    const o: number[] = [];
    ov.fundHoldings.forEach((hs, i) => { if (hs.some((id) => ids.has(id))) o.push(i); });
    return o;
  };
  const compByOv: (number | null)[] = [];
  pre.forEach((p, i) => { for (const oi of ovIdxOf(p.h)) compByOv[oi] = provisional[i] ?? null; });

  const items: Item[] = pre.map((p) => {
    const { h, wt } = p;
    const oi = ovIdxOf(h);
    const sOv = sigOverlap(ov, oi, compByOv, h.holdingIds);
    const sMgr = sigMgr(h, REF, asOn);
    const sWt = sigWeight(wt);
    const sTax = sigTax(h, input.tax, input.unit);
    const sImp = sigImpact(h, wt, sOv, h.mfBook ? amcPctOf.get(h.amcKey) ?? null : null, book);
    const signals = [p.sScore, p.sPerf, p.sRisk, sOv, sMgr, sWt, sTax, sImp];
    const comp = aiaComposite(signals);
    const reds = signals.filter((s) => s.verdict === 'red');
    const faults = reds.filter((s) => AIA_FAULT_SIGNALS.includes(s.id));
    const priorityReds = faults.filter((s) => ['score', 'perf', 'risk', 'overlap'].includes(s.id));
    return { h, wt, ovIdxs: oi, signals, composite: comp.value, assessed: comp.assessed, ofSignals: comp.of, faults, priorityReds, conviction: faults.length, release: 0 };
  });

  const assessable: Item[] = [];
  for (const it of items) {
    if (it.composite === null || it.assessed < 3) {
      // CR-0044 (D336): the 10% cap holds for an index fund, an ETF or a fund of funds that holds them without a view of it
      if (isTracker(it.h, REF) && it.h.cmvCr - (AIA_WT_MAX / 100) * total > eps) { it.capOnly = true; it.composite = null; assessable.push(it); continue; }
      const why = it.signals.filter((s) => s.verdict === 'na').map((s) => s.label);
      out.notAssessed.push({
        name: it.h.name, client: it.h.client, product: it.h.product, amc: it.h.amcDisplay, cmv: it.h.cmvCr, wt: r2(it.wt),
        merged: it.h.merged, plans: it.h.plans, assessed: it.assessed, of: it.ofSignals, missing: why, holdingIds: it.h.holdingIds,
        reason: `Assessed on only ${it.assessed} of ${it.ofSignals} signals — no ${why.slice(0, 3).join(', ').toLowerCase()} data.`,
      } satisfies AiaNotAssessed);
      continue;
    }
    assessable.push(it);
  }

  /** D514: what of an item's cut comes to no unit, as the plan the draft becomes works it. */
  const noUnitOf = (it: Item) => input.noUnit?.({ action: it.action!, members: it.h.members, release: it.release, destinations: it.destinations ?? [] }) ?? null;

  // HARD RULE: no single metric triggers a full redemption.
  for (const it of assessable) {
    const comp = it.composite!, wt = it.wt;
    // CR-0044 (the owner's ruling of 27 Dec 2026): an index fund, an ETF or a fund of funds that holds them is never cut on a
    // score. The composite of its remaining signals sizes nothing; the 10% weight cap, a rule for every holding, still does.
    const target = isTracker(it.h, REF) ? AIA_WT_MAX : aiaTargetWeight(comp);
    const canExit = !it.capOnly && it.faults.length >= 2 && it.priorityReds.length >= 1 && comp < 50 && it.h.cmvCr > 0; // M6: nothing to sell at 0
    if (canExit) { it.action = 'Exit'; it.release = it.h.cmvCr; it.targetWt = 0; }
    else if (wt > AIA_WT_MAX || wt > target) {
      const keep = (Math.min(wt, target) / 100) * total;
      const rel = it.h.cmvCr - keep;
      if (rel > eps) { it.action = 'Partial Rebalance'; it.release = rel; it.targetWt = Math.min(wt, target); if (target < AIA_WT_MAX) it.scoreTarget = target; }
      else { it.action = 'Retain'; it.release = 0; }
    } else { it.action = 'Retain'; it.release = 0; }
    const none = it.action === 'Partial Rebalance' ? noUnitOf(it) : null;
    if (none) { it.noUnits = [{ side: 'sale', name: it.h.name, cr: it.release, unit: none }]; it.action = 'Retain'; it.release = 0; it.targetWt = undefined; } // D514
    it.release = Math.max(0, clean(it.release || 0));
  }

  let sources = assessable.filter((it) => it.release > 0);
  const amcAfter = new Map(amcPctOf);
  const bookPct = (cr: number): number => (book > 0 ? (cr / book) * 100 : 0); // OD-1
  for (const s of sources) {
    const k = s.h.amcKey;
    if (s.h.mfBook && amcAfter.has(k)) amcAfter.set(k, amcAfter.get(k)! - bookPct(s.release));
  }
  const heldNames = new Set(positions.map((g) => g.key));

  // Pool A: strong existing holdings with headroom.
  const poolA: Cand[] = assessable.filter((it) => it.action === 'Retain' && it.composite !== null && it.composite >= 70 && it.wt < AIA_WT_MAX && !aiaUnjudged(it.signals)).map((it) => ({
    kind: 'Top-Up', name: it.h.name, amc: it.h.amcDisplay, amcKey: it.h.mfBook ? it.h.amcKey : '', mfBook: it.h.mfBook,
    product: it.h.product, asset: it.h.asset, pcls: it.h.pcls, quality: it.composite!, cmv: it.h.cmvCr,
    headroom: ((AIA_WT_MAX - it.wt) / 100) * total, desc: describe(it.h.perfKey || it.h.name, REF, peers),
    why: `already held, composite ${r2(it.composite!).toFixed(0)}/100 with headroom to the ${AIA_WT_MAX}% cap`, holdingIds: it.h.holdingIds,
  }));
  // Pool B: top-of-category funds of the categories the sources leave, present in MF_PERF (needs the pack's ranks: D-026).
  const wantCats: Record<string, { asset: string; product: string; pcls: string }> = {};
  for (const s of sources) {
    const r = s.h.perfKey ? REF.FUND_RANKS[s.h.perfKey] : undefined;
    if (r && r.cat) wantCats[r.cat] = { asset: s.h.asset, product: s.h.product, pcls: s.h.pcls };
  }
  const poolB: Cand[] = [];
  for (const k of Object.keys(REF.FUND_RANKS)) {
    const r = REF.FUND_RANKS[k]!;
    if (r.rank == null || r.of == null || r.score == null) continue;
    if (!r.cat || !wantCats[r.cat]) continue;
    if (heldNames.has(k)) continue;
    if (!REF.MF_PERF[k]) continue;
    if (r.rank > 3) continue;
    const ctx = wantCats[r.cat]!;
    const da = amcOfName(k, positions, amcNameOf);
    poolB.push({
      kind: 'New Addition', name: k, amc: da.amc, amcKey: da.key, mfBook: true, amcFrom: da.from, product: ctx.product, asset: ctx.asset, pcls: ctx.pcls,
      quality: r.score, rank: r.rank, of: r.of, cat: r.cat, headroom: (AIA_WT_MAX / 100) * total, cmv: 0, desc: describe(k, REF, peers),
      why: `ranked ${r.rank} of ${r.of} in ${r.cat}, Centricity score ${r.score.toFixed(2)}`, holdingIds: [],
    });
  }
  const cand = poolA.concat(poolB).sort((a, b) => (b.quality !== a.quality ? b.quality - a.quality : a.name < b.name ? -1 : a.name > b.name ? 1 : 0));

  // Greedy fill per source, within its own product class and asset class.
  const minTicket = (AIA_WT_MIN / 100) * total;
  const amcRoomOf = (now: number): number => Math.max(0, ((AIA_AMC_CAP - now) / 100) * book); // OD-1
  for (const s of sources) {
    let left = s.release;
    const picks: Pick_[] = [];
    for (let i = 0; i < cand.length && left > eps; i++) {
      const d = cand[i]!;
      if (d.pcls !== s.h.pcls || d.asset !== s.h.asset || d.name === s.h.name || d.headroom <= eps) continue;
      const amc = d.amcKey || '';
      const amcNow = d.mfBook && amcAfter.has(amc) ? amcAfter.get(amc)! : 0;
      const take = Math.min(left, d.headroom, d.mfBook && amc ? amcRoomOf(amcNow) : Number.POSITIVE_INFINITY);
      if (!(take > 0)) continue;
      if (take < minTicket - eps) continue; // a new position clears the 2% floor outright
      picks.push({
        kind: d.kind, name: d.name, amount: take, why: d.why, amc: d.amc || '', amcKey: amc, amcFrom: d.amcFrom || '', quality: r2(d.quality),
        cat: d.cat || '', ...(d.rank !== undefined ? { rank: d.rank, of: d.of } : {}), heldCmv: d.cmv || 0, desc: d.desc || null, holdingIds: d.holdingIds, cand: d,
      });
      d.headroom -= take;
      if (amc) amcAfter.set(amc, amcNow + bookPct(take));
      left = clean(left - take);
    }
    if (picks.length) {
      // the tail too small to open a position goes to a chosen destination with room, largest first
      let rem = clean(s.release - picks.reduce((a, c) => a + c.amount, 0));
      if (rem > 0) {
        const order = picks.slice().sort((a, b) => b.amount - a.amount);
        for (let q = 0; q < order.length && rem > eps; q++) {
          const pk = order[q]!, dd = pk.cand;
          const amcNow2 = dd && dd.mfBook && amcAfter.has(pk.amcKey) ? amcAfter.get(pk.amcKey)! : 0;
          const room = Math.min(dd ? dd.headroom : 0, dd && dd.mfBook && pk.amcKey ? amcRoomOf(amcNow2) : Number.POSITIVE_INFINITY);
          const add = Math.min(rem, room);
          if (!(add > 0)) continue;
          pk.amount += add;
          if (dd) dd.headroom -= add;
          if (pk.amcKey) amcAfter.set(pk.amcKey, amcNow2 + bookPct(add));
          rem = clean(rem - add);
        }
      }
      s.destinations = picks;
      s.unfunded = Math.max(0, rem);
    } else {
      s.destinations = [];
      s.unfunded = s.release;
    }
  }

  // HARD RULE 2, OD-14: an Exit with no funded destination falls back to Retain, with a note.
  const retain = (s: Item): void => {
    s.degraded = 'Exit requires a funded destination; none could be found within the allocation, concentration and product-class constraints, so the holding is retained.';
    s.action = 'Retain'; s.release = 0; s.targetWt = s.wt; s.destinations = []; s.unfunded = 0; s.amcCapped = false;
  };
  for (const s of sources) {
    if (s.action === 'Exit' && (!s.destinations || !s.destinations.length)) {
      const was = s.release;
      retain(s);
      const dk = s.h.amcKey;
      if (s.h.mfBook && amcAfter.has(dk)) amcAfter.set(dk, amcAfter.get(dk)! + bookPct(was));
    }
  }
  sources = sources.filter((s) => s.release > 0);

  // FINAL CAP ENFORCEMENT on the finished plan, source order then pick order (OD-1: on the mutual-fund book).
  // Repeated while an Exit falls back to Retain: its value returns to its house, so the money placed there is cut again (V-186 N1).
  const capCr = (AIA_AMC_CAP / 100) * book;
  let amcLive = new Map(amcCmvOf);
  for (let again = true; again;) {
    again = false;
    amcLive = new Map(amcCmvOf);
    for (const s of sources) { const k = s.h.amcKey; if (s.h.mfBook && amcLive.has(k)) amcLive.set(k, amcLive.get(k)! - s.release); }
    for (const s of sources) {
      const kept: Pick_[] = [];
      let cut = 0;
      for (const d of s.destinations ?? []) {
        const a = d.amcKey || '';
        if (!a) { kept.push(d); continue; }
        const now = amcLive.get(a) ?? 0;
        const room = capCr - now;
        if (room >= d.amount - 1e-9) { amcLive.set(a, now + d.amount); kept.push(d); continue; }
        const allow = Math.max(0, room);
        if (allow > eps) { cut += d.amount - allow; d.amount = allow; d.capped = true; amcLive.set(a, now + allow); kept.push(d); }
        else cut += d.amount;
      }
      // M3 (V-185): every cut is stated as unplaced, however small; a destination left with nothing is dropped
      if (cut > 0) { s.destinations = kept.filter((d) => d.amount > 0); s.unfunded = (s.unfunded || 0) + cut; s.amcCapped = true; }
      // D514: money that buys no unit of a fund does not go into it: it is unplaced
      for (let none = noUnitOf(s); none?.fund; none = noUnitOf(s)) {
        const d = s.destinations!.splice(none.fund.at, 1)[0]!;
        if (d.amcKey) amcLive.set(d.amcKey, amcLive.get(d.amcKey)! - d.amount);
        s.unfunded = (s.unfunded || 0) + d.amount;
        s.noUnits = [...(s.noUnits ?? []), { side: 'purchase', name: d.name, cr: d.amount, unit: none }];
      }
    }
    // M2 (V-185, OD-14, KI-102): an Exit the cut left with no destination falls back to Retain too; its house gets it back
    for (const s of sources) {
      if (s.action === 'Exit' && !(s.destinations ?? []).length) {
        retain(s);
        again = true;
      }
    }
  }
  sources = sources.filter((s) => s.release > 0);
  const into = new Map<Cand, number>();
  for (const s of sources) for (const d of s.destinations ?? []) into.set(d.cand!, (into.get(d.cand!) ?? 0) + d.amount);
  for (const s of sources) for (const d of s.destinations ?? []) {
    const c = d.cand!;
    d.room = Math.min((AIA_WT_MAX / 100) * total - c.cmv - into.get(c)!, c.amcKey ? capCr - amcLive.get(c.amcKey)! : Number.POSITIVE_INFINITY);
    delete d.cand;
  }

  for (const it of assessable) for (const s of it.signals) if (s.id === 'impact') s.text = s.text.replace(weightReason(it.wt), weightReason(it.wt, it)); // KI-589
  for (const it of assessable) it.rationale = rationale(it, unit, eps, total, book);

  // portfolio-level before and after
  let maxOvBefore: number | null = null, maxOvAfter: number | null = null;
  if (ov && ov.eligible && ov.matrix) {
    const exiting = new Set<number>();
    for (const it of assessable) if (it.action === 'Exit') for (const ix of it.ovIdxs) if (ix >= 0) exiting.add(ix);
    const M = ov.matrix;
    for (let a = 0; a < M.length; a++) for (let b = 0; b < M[a]!.length; b++) {
      if (a === b) continue;
      const v = num(M[a]![b]); if (v === null) continue;
      if (maxOvBefore === null || v > maxOvBefore) maxOvBefore = v;
      if (!exiting.has(a) && !exiting.has(b) && (maxOvAfter === null || v > maxOvAfter)) maxOvAfter = v;
    }
  }
  let maxAmcBefore: number | null = null, maxAmcAfter: number | null = null, beforeWho = '', afterWho = '';
  const destName: Record<string, string> = {};
  for (const s of sources) for (const d of s.destinations ?? []) if (d.amcKey && !(d.amcKey in destName)) destName[d.amcKey] = d.amc;
  const who = (k: string): string => (k in amcNameOf ? amcNameOf[k]! : k in destName ? destName[k]! : k);
  const byWho = (a: string, b: string): number => { const x = who(a), y = who(b); return x < y ? -1 : x > y ? 1 : 0; };
  for (const k of [...amcPctOf.keys()].sort(byWho)) {
    const v = amcPctOf.get(k)!;
    if (maxAmcBefore === null || v > maxAmcBefore) { maxAmcBefore = v; beforeWho = who(k); }
  }
  for (const k of [...amcLive.keys()].sort(byWho)) {
    const v = (amcPctOf.get(k) ?? 0) + bookPct(amcLive.get(k)! - (amcCmvOf.get(k) ?? 0));
    if (maxAmcAfter === null || v > maxAmcAfter) { maxAmcAfter = v; afterWho = who(k); }
  }

  const released = sources.reduce((a, s) => a + s.release, 0);
  const deployed = sources.reduce((a, s) => a + (s.destinations ?? []).reduce((x, d) => x + d.amount, 0), 0);
  const unfunded = sources.reduce((a, s) => a + (s.unfunded || 0), 0);
  const newFunds = new Set<string>();
  for (const s of sources) for (const d of s.destinations ?? []) if (d.kind === 'New Addition') newFunds.add(d.name);
  const exits = assessable.filter((it) => it.action === 'Exit').length;
  out.summary = {
    holdings: positions.length, baseRows: input.holdings.length, merged: out.merged, assessed: assessable.filter((it) => !it.capOnly).length, notAssessed: out.notAssessed.length,
    released: clean(released), deployed: clean(deployed), unfunded: clean(unfunded), sources: sources.length, destinations: newFunds.size, exits,
    overlapBefore: maxOvBefore === null ? null : r2(maxOvBefore), overlapAfter: maxOvAfter === null ? null : r2(maxOvAfter),
    amcBefore: maxAmcBefore === null ? null : r2(maxAmcBefore), amcAfter: maxAmcAfter === null ? null : r2(maxAmcAfter),
    amcBeforeWho: beforeWho, amcAfterWho: afterWho, fundsBefore: positions.length, fundsAfter: positions.length - exits + newFunds.size,
  };

  // by conviction, then by the amount at stake, then by name
  out.recs = assessable.sort((a, b) => (b.conviction !== a.conviction ? b.conviction - a.conviction
    : b.release !== a.release ? (b.release || 0) - (a.release || 0) : a.h.name < b.h.name ? -1 : a.h.name > b.h.name ? 1 : 0)).map((it): AiaRec => ({
    name: it.h.name, client: it.h.client, amc: it.h.amcDisplay, product: it.h.product, category: it.h.category, asset: it.h.asset,
    perfKey: it.h.perfKey, pcls: it.h.pcls, merged: it.h.merged, plans: it.h.plans, members: it.h.members,
    inv: it.h.invCr, gl: it.h.glCr, cmv: it.h.cmvCr, wt: r2(it.wt), composite: it.composite === null ? null : r2(it.composite),
    assessed: it.assessed, of: it.ofSignals, conviction: it.conviction, action: it.action!, release: it.release || 0, unfunded: it.unfunded || 0,
    releasePct: aiaReleasePct(it.action!, it.release, it.h.cmvCr), targetWt: it.targetWt === undefined ? null : r2(it.targetWt),
    degraded: it.degraded ?? null, signals: it.signals, destinations: (it.destinations ?? []) as AiaDestination[], rationale: it.rationale ?? [],
    ...(it.amcCapped ? { amcCapped: true } : {}), ...(it.noUnits ? { noUnits: it.noUnits } : {}),
  }));

  out.caveats.push('Exit load is not held in the dashboard’s reference data; confirm against the scheme document before transacting.');
  out.caveats.push('A minimum-investment constraint is coded but inactive — no minimum-investment figure exists in this build, so it is not applied.');
  if (REF.FUND_RANKS_META) {
    out.caveats.push(`${REF.FUND_RANKS_META.ranked} of ${REF.FUND_RANKS_META.listed} schemes carry a Centricity score this cycle; a fund without one is assessed on the remaining signals and is not penalised.`);
  } else {
    out.caveats.push('MF Screener data pack not loaded: no holding is assessed on the Fund Score, and no new fund can be proposed, because both need the pack’s scores and ranks. Top-ups of funds already held are still proposed.');
  }
  if (maxAmcBefore !== null && maxAmcAfter !== null && maxAmcAfter > maxAmcBefore + 0.005) {
    out.caveats.push(`This plan RAISES the largest AMC concentration, from ${r2(maxAmcBefore).toFixed(2)}% (${beforeWho}) to ${r2(maxAmcAfter).toFixed(2)}% (${afterWho}). That is inside the ${AIA_AMC_CAP}% house cap and is not a breach, but concentration is one of the rebalancing triggers in its own right: the plan is trading concentration for the other improvements shown, and the trade-off is the adviser's to accept.`);
  }
  if (input.amc.notGivenNote) out.caveats.push(`${input.amc.notGivenNote} The plan neither tests nor books them against any fund house, and the largest-AMC figures leave them out.`);
  out.caveats.push('This is a draft for the adviser to review, not an instruction. Every figure is computed in the browser from the loaded portfolio and the embedded reference data.');
  out.ok = true;
  return out;
}

/** Every clause carries its own number; a clause whose evidence is absent is not written. Amounts in the review's unit. */
function rationale(it: Item, unit: AiaInput['unit'], eps: number, total: number, book: number): RationaleClause[] {
  const m = (v: number): string => aiaMoney(v, unit);
  const o: RationaleClause[] = [];
  const action = it.action!, noUnits = it.noUnits ?? [];
  const unpaid = noUnits.reduce((a, x) => a + (x.side === 'purchase' ? x.cr : 0), 0); // D514
  let head = action === 'Exit' ? 'Redeem 100%' : action === 'Partial Rebalance' ? `Reduce by ${m(it.release)}` : 'Retain';
  if (action !== 'Retain' && it.h.cmvCr > 0) head += ` (${aiaReleasePct(action, it.release, it.h.cmvCr).toFixed(1)}% of the holding`;
  if (action === 'Partial Rebalance' && it.targetWt !== undefined) head += `, taking it from ${r2(it.wt).toFixed(2)}% to ${r2(it.targetWt).toFixed(2)}% of the portfolio)`;
  else if (action !== 'Retain') head += ')';
  o.push({ kind: 'recommendation', text: `${head}.` });
  for (const s of it.signals) {
    if (s.verdict === 'na' || !s.text) continue;
    if (s.verdict === 'green' && action !== 'Retain') continue;
    o.push({ kind: 'reason', id: s.id, label: s.label, verdict: s.verdict, text: s.text });
  }
  if (action === 'Retain' && !o.some((x) => x.kind === 'reason')) o.push({ kind: 'reason', id: '', label: '', verdict: 'green', text: 'No signal argues for action on this holding.' });
  if (aiaUnjudged(it.signals)) o.push({ kind: 'constraint', text: 'It is not scored against active peers: none of Fund Score, Performance and Risk-reward gives it a verdict, so released money does not go to it.' });
  if (it.capOnly) o.push({ kind: 'constraint', text: inWords(it.h, `Only ${it.assessed} of ${it.ofSignals} signals have data, too few to form a view. The ${AIA_WT_MAX}% weight cap applies to an index fund or ETF all the same${action === 'Retain' ? '' : ', so the holding is trimmed to the cap'}.`) });
  if (it.degraded) o.push({ kind: 'constraint', text: it.degraded });
  for (const d of it.destinations ?? []) {
    const lead = `${m(d.amount)} ${d.kind === 'Top-Up' ? 'tops up ' : 'opens a position in '}${d.name}${
      d.kind === 'Top-Up' && d.heldCmv > 0 ? `, taking it from ${m(d.heldCmv)} to ${m(d.heldCmv + d.amount)}` : ''}. `;
    const body = aiaDescribeText(d.desc);
    o.push({ kind: 'destination', text: lead + (body ? `That fund ${body}` : d.why ? `It is ${d.why}.` : '') });
  }
  for (const x of noUnits) o.push({ kind: 'constraint', text: noUnitClause(x, it.scoreTarget === undefined ? `the ${AIA_WT_MAX}% cap` : `its target weight of ${it.scoreTarget}%`) });
  if (action !== 'Retain' && (!it.destinations || !it.destinations.length) && !it.degraded && unpaid === 0) {
    o.push({ kind: 'destination', text: 'No destination could be funded for this release within the allocation, concentration and product-class constraints.' });
  }
  if ((it.unfunded ?? 0) - unpaid > eps && (unpaid > 0 || (it.destinations && it.destinations.length))) {
    o.push({ kind: 'constraint', text: `${m(it.unfunded! - unpaid)} of this release could not be placed: every eligible destination is at its ${AIA_WT_MAX}% fund cap${
      it.amcCapped ? `, and the ${AIA_AMC_CAP}% AMC cap cut a destination back` : ` or its AMC is at the ${AIA_AMC_CAP}% cap`}. It is left uninvested rather than forced past a limit.` });
  }
  const imp = it.signals.find((s) => s.id === 'impact');
  if (imp && imp.evidence) {
    const e = imp.evidence as { weightBefore?: number; weightAfter?: number; amcBefore?: number; amcAfter?: number; overlapBefore?: number; overlapWith?: string };
    const gains: string[] = [];
    // after the plan's own amount (the head's figure), not the 10% cap or the whole holding as the live page writes it
    const wtAfter = total > 0 ? r2(((it.h.cmvCr - it.release) / total) * 100) : 0;
    const amcAfter = e.amcBefore != null ? r2(Math.max(0, e.amcBefore - (it.h.mfBook && book > 0 ? (it.release / book) * 100 : 0))) : null;
    if (e.weightBefore != null && action !== 'Retain') gains.push(`weight ${e.weightBefore.toFixed(2)}% → ${(action === 'Partial Rebalance' && it.targetWt !== undefined ? r2(it.targetWt) : wtAfter).toFixed(2)}%`);
    if (e.amcBefore != null && amcAfter !== null && action !== 'Retain' && aboveFundHouseCap(e.amcBefore)) gains.push(`AMC concentration ${e.amcBefore.toFixed(2)}% → ${amcAfter.toFixed(2)}%`);
    if (e.overlapBefore != null && action === 'Exit') gains.push(`overlap of ${e.overlapBefore.toFixed(2)}% with ${e.overlapWith} removed`);
    if (gains.length) o.push({ kind: 'improvement', text: `Expected effect: ${gains.join('; ')}.` });
  }
  return o;
}
