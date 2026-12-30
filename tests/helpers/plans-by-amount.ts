// Generated plans whose proposed funds are typed as AMOUNTS (CR-0070, D507, D510): the whole of the sale, less, more, two of them, one beside
// a percent, into a fund or an ETF already held; with sales of 0.1 to 3 units of what trades on an exchange, or of a fund, held in one to three
// accounts, and in some plans an addition of its own. Seeded, so that a plan can be found again by its number. Every name, client and figure is
// invented.
// Nothing here reads the code under test.

import type { Holding } from '../../app/src/model/holding.ts';
import type { ClientId, HoldingId, SourceFileId } from '../../app/src/model/ids.ts';
import type { Destination, FundChoice, Quantity, ScenarioRow, ScenarioRowId } from '../../app/src/model/scenario.ts';

const CR = 1_000_000_000;
const SRC = 'a'.repeat(64) as SourceFileId;
const P = { sources: [SRC], method: 'test' };
const A = 'cl_a' as ClientId, B = 'cl_b' as ClientId;
export const PLAN_CLIENTS = [{ id: A, label: 'Sample Client A', displayLabel: null }, { id: B, label: 'Sample Client B', displayLabel: null }];

type Kind = 'share' | 'etf' | 'reit' | 'fund';
/** Paise of one unit, from and to, and how the matcher names the product. */
const KINDS: Readonly<Record<Kind, { from: number; to: number; productClass: 'EQUITY' | 'OTHER' | 'MF'; product: string }>> = {
  share: { from: 500, to: 30_000_000, productClass: 'EQUITY', product: 'Direct Equity' },
  etf: { from: 2_000, to: 800_000, productClass: 'MF', product: 'ETF' },
  reit: { from: 9_000, to: 60_000, productClass: 'OTHER', product: 'REIT' },
  fund: { from: 1_000, to: 900_000, productClass: 'MF', product: 'Mutual Funds' },
};

export type GeneratedPlan = {
  seed: number; holdings: Holding[]; rows: ScenarioRow[];
  /** How the proposed funds are typed. */ shape: string;
  /** Whether the holding sold goes in whole units; the units typed as sold, and the paise that is. */ whole: boolean; units: number; asked: number;
};

export const SHAPES = ['no fund', 'the whole', 'less', 'more', 'two, the whole', 'two, less', 'beside a percent', 'into a fund held', 'into an ETF held'] as const;

export function planByAmount(seed: number): GeneratedPlan {
  let s = (seed * 2_654_435_761) >>> 0;
  const rnd = (): number => { // mulberry32
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (lo: number, hi: number): number => lo + Math.floor(rnd() * (hi - lo + 1));
  const pick = <T>(xs: readonly T[]): T => xs[int(0, xs.length - 1)]!;

  const mk = (id: string, name: string, client: ClientId, kind: Kind, units: number, price: number): Holding => {
    const value = Math.max(1, Math.round(units * price)) / CR, k = KINDS[kind];
    const over = { kind: 'value' as const, provenance: P };
    return {
      id: id as HoldingId, sourceId: SRC, rows: [], instrumentName: name,
      // an ETF without a match in the fund data: the file's own product says what it is
      instrument: { productClass: k.productClass, ...(kind === 'etf' || kind === 'reit' ? {} : { vendorKey: name }), nameKey: name.toLowerCase(), resolution: { method: 'vendor-key', confidence: kind === 'etf' ? 'none' : 'exact' } } as Holding['instrument'],
      clientLabel: `Sample Client ${client.slice(3).toUpperCase()}`, clientId: client, distributorLabel: 'North', distributorId: 'di_north' as Holding['distributorId'],
      accountId: `ac_${id}` as Holding['accountId'], productLabel: k.product, product: k.product, productDefaulted: false, categoryLabel: 'Sample Category',
      assetLabel: 'Equity', assetClass: 'Equity', amcLabel: 'Sample AMC', liquidity: 'T+3', folios: [`F-${id}`], folioIds: [],
      purchaseDate: { ...over, v: 20000, unit: 'date' }, units: { ...over, v: units, unit: 'units' }, invested: { ...over, v: value * 0.8, unit: 'cr' },
      cmv: { ...over, v: value, unit: 'cr' }, fileGain: { ...over, v: value * 0.2, unit: 'cr' }, xirr: { ...over, v: 10, unit: 'pct' }, bmXirr: { ...over, v: 9, unit: 'pct' },
      holdingDays: { ...over, v: 400, unit: 'days' }, mergeGaps: [], inclusion: { status: 'included' },
    } as unknown as Holding;
  };
  const priceOf = (kind: Kind): number => { const { from, to } = KINDS[kind]; return from * Math.exp(rnd() * Math.log(to / from)); };
  const unitsOf = (kind: Kind): number => (kind === 'fund' ? int(200, 4_000_000) / 1000 : int(1, 400) + (rnd() < 0.2 ? int(1, 999) / 1000 : 0));

  // the holding sold, in one to three accounts; a fund and an ETF beside it, held by the first client, in half of the plans by both
  const kind = pick<Kind>(['share', 'share', 'etf', 'reit', 'fund']), price = priceOf(kind), etfPrice = priceOf('etf'), fundPrice = priceOf('fund'), both = rnd() < 0.5;
  const sold = pick([[A], [A], [A], [A, B], [A, A], [A, A, B]]).map((client, i) => mk(`s${i}`, 'Sample Sold Limited', client, kind, unitsOf(kind), price));
  const funds = [A, ...(both ? [B] : [])].map((client, i) => mk(`f${i}`, 'Sample Held Fund', client, 'fund', unitsOf('fund'), fundPrice));
  const etfs = [A, ...(both ? [B] : [])].map((client, i) => mk(`e${i}`, 'Sample Held ETF', client, 'etf', unitsOf('etf'), etfPrice));
  const paise = (h: Holding): number => Math.round((h.cmv as { v: number }).v * CR);
  const value = sold.reduce((sum, h) => sum + paise(h), 0), units = 0.1 + rnd() * 2.9;

  // the sale, typed as an amount, in one plan of four as a percent
  let asked = Math.max(1, Math.min(value, Math.round(units * price)));
  let redeem: Quantity = { basis: 'amount', paise: asked };
  if (rnd() < 0.25) {
    const bp = Math.max(1, Math.round((asked / value) * 10_000)); // at 0 nothing is typed yet
    redeem = { basis: 'pct', bp };
    asked = Number((BigInt(value) * BigInt(bp) * 2n + 10_000n) / 20_000n);
  }

  const amt = (p: number): Quantity => ({ basis: 'amount', paise: Math.max(0, Math.floor(p)) });
  const typed = (name: string): FundChoice => ({ kind: 'typed', name });
  const held = (hs: readonly Holding[]): FundChoice => ({ kind: 'held', holdingIds: hs.map((h) => h.id) });
  const shape = pick(SHAPES), part = 0.05 + rnd() * 0.85, first = Math.floor(asked * part), into = pick([asked, first]);
  const TYPED = typed('Sample Typed Fund'), SECOND = typed('Sample Second Fund');
  const destinations: Destination[] = {
    'no fund': [], 'the whole': [{ fund: TYPED, share: amt(asked) }], less: [{ fund: TYPED, share: amt(first) }], more: [{ fund: TYPED, share: amt(asked + int(1, asked)) }],
    'two, the whole': [{ fund: TYPED, share: amt(first) }, { fund: SECOND, share: amt(asked - first) }],
    'two, less': [{ fund: TYPED, share: amt(first / 2) }, { fund: SECOND, share: amt(first / 3) }],
    'beside a percent': [{ fund: TYPED, share: amt(first * 0.9) }, { fund: SECOND, share: { basis: 'pct' as const, bp: 1000 } }],
    'into a fund held': [{ fund: held(funds), share: amt(into) }], 'into an ETF held': [{ fund: held(etfs), share: amt(into) }],
  }[shape];
  const client = new Set(sold.map((h) => h.clientId)).size > 1 ? 'combined' as const : A;
  const rows: ScenarioRow[] = [{ id: 'r1' as ScenarioRowId, action: 'Partial Rebalance', holdingIds: sold.map((h) => h.id), client, redeem, destinations, rationale: '' }];
  // an addition of its own in one plan of three: what the funds leave, or the worth of 0.1 to 3 units of the ETF
  if (rnd() < 1 / 3) {
    const free = asked - destinations.reduce((sum, d) => sum + (d.share.basis === 'amount' ? d.share.paise : 0), 0), some = Math.round((0.1 + rnd() * 2.9) * etfPrice);
    const add = amt(Math.max(1, rnd() < 0.5 && free > 0 ? free : some)), id = 'r2' as ScenarioRowId, own = pick([etfs, funds]);
    rows.push(rnd() < 0.6 ? { id, action: 'Top-Up', holdingIds: own.map((h) => h.id), client: own.length > 1 ? 'combined' : A, add, rationale: '' }
      : { id, action: 'New Addition', fund: pick([TYPED, held(etfs)]), client: B, add, rationale: '' });
  }
  return { seed, holdings: [...sold, ...funds, ...etfs], rows, shape, whole: kind !== 'fund', units, asked };
}
