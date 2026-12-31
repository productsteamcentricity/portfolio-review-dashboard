// Comparison of the overlap and the fund houses with the legacy computeReview() (index.html 07_engine.js, "OVERLAP MATRIX"
// and "AMC ALLOCATION", through tools/engine-host.js). Test code only, used by lookthrough.parity.test.ts beside the
// look-through comparison and its ledger.
//
// The overlap is compared with the legacy's own records on both sides, as the maths of the look-through are, so that only the
// overlap's rules differ. Funds are paired by their record, pairs of funds by both records.

import type { BookRow } from '../fixtures/make-books.ts';
import type { Holding } from '../../app/src/model/holding.ts';
import type { OverlapResult } from '../../app/src/model/lookthrough.ts';
import { AMC_CAP_PCT, amcHouseNames, computeAmc } from '../../app/src/engine/aggregate/amc.ts';
import { AMC_ALIAS, AMC_DISPLAY, AMC_RENAMED } from '../../app/src/engine/match/amc.ts';
import { computeOverlap } from '../../app/src/engine/overlap.ts';
import { itemsOf } from '../../app/src/engine/lookthrough/block.ts';
import { lookthroughOf, readRecord, type LookthroughContext } from '../../app/src/engine/lookthrough/provider.ts';
import { companyKey } from '../../app/src/engine/match/resolve-holdings.ts';
import { bookRow, committedLookthroughSources } from '../helpers/lookthrough.ts';
import { legacyRecord, near, type LegacyModel, type LegacyRow, type LtDiff, type pairRows } from './lookthrough-compare.ts';

type Pairs = ReturnType<typeof pairRows>;
const FOF = /\bfofs?\b|fund of funds?/i;
const norm = (s: string): string => s.replace(/\s+/g, ' ').trim().toLowerCase();

/** The legacy matrix's records in its order: the first row of each, over the rows it does not leave out. A row the legacy
 * calls a commodity fund for the look-through is left out by its flag (ltCommodity, CR-0019); the fund count then tells whether this reading is the legacy's. */
function legacyFunds(pairs: Pairs, rows: readonly LegacyRow[], ctx: LookthroughContext): string[] {
  const category = new Map(pairs.map(({ h, row }) => [row, h.categoryLabel]));
  const out: string[] = [];
  for (const row of rows) {
    if (FOF.test(`${row.name} ${category.get(row) ?? ''}`) || (row as { ltCommodity?: boolean }).ltCommodity) continue;
    const hy = row.hyKey ? (ctx.sources.HYBRID_ANALYTICS?.[row.hyKey] as { eq?: unknown } | undefined) : undefined;
    const key = row.eqKey || (hy?.eq ? row.hyKey : null);
    if (key && !out.includes(key)) out.push(key);
  }
  return out;
}

/** A fund's stock lines as the source gives them, added up by the legacy's normalised name. */
function rawLines(key: string, ctx: LookthroughContext): Map<string, { label: string; pct: number }> {
  type Rec = { stocks?: Array<[string, number]>; eq?: { stocks?: Array<[string, number]> } };
  const e = (ctx.sources.EQUITY_ANALYTICS?.[key] ?? ctx.sources.HYBRID_ANALYTICS?.[key]) as Rec;
  const out = new Map<string, { label: string; pct: number }>();
  for (const [label, pct] of e.stocks ?? e.eq?.stocks ?? []) {
    const k = companyKey(label);
    out.set(k, { label, pct: pct + (out.get(k)?.pct ?? 0) });
  }
  return out;
}

/**
 * Why a pair differs, worked out from the two source lists and not from the engine: the names the legacy takes for one company
 * that are not one, the source's line "Others" in both or an overseas company and its Indian namesake, at the smaller weight.
 * Their sum has to be the whole difference (to the rounding of two figures); else the pair is 'overlap-unexplained', which no
 * ledger entry has.
 */
function cause(a: string, b: string, gap: number, ctx: LookthroughContext): string {
  const B = rawLines(b, ctx);
  let others = 0;
  let overseas = 0;
  for (const [k, x] of rawLines(a, ctx)) {
    const y = B.get(k);
    if (!y) continue;
    if (/^others?$/i.test(x.label.trim())) others += Math.min(x.pct, y.pct);
    else if (/\b(inc|co|corp|plc)\b/i.test(x.label) !== /\b(inc|co|corp|plc)\b/i.test(y.label)) overseas += Math.min(x.pct, y.pct);
  }
  if (others > 0 && Math.abs(gap - others) < 0.0101) return 'overlap-others';
  return overseas > 0 && Math.abs(gap - overseas) < 0.0101 ? 'overlap-overseas' : 'overlap-unexplained';
}

/** `arbitragePairs`: the pairs of the legacy matrix with a fund that is left out of the new one as an arbitrage fund (CR-0076). */
export type OverlapStats = { funds: number; pairs: number; arbitragePairs: number };

export function compareOverlap(fixture: string, pairs: Pairs, rows: readonly LegacyRow[], model: LegacyModel, ctx: LookthroughContext): { diffs: LtDiff[]; stats: OverlapStats; legacyKeys: string[] } {
  const diffs: LtDiff[] = [];
  const push = (kind: string, label: string, legacy: unknown, n: unknown): void => { diffs.push({ kind, fixture, label, legacy, new: n }); };
  const items = itemsOf(pairs.map((p) => p.h), new Map(pairs.map(({ h, row }) => {
    const own = lookthroughOf(h, ctx);
    const rec = legacyRecord(row, h.categoryLabel);
    return [h.id, rec === null || rec === 'stock' || !(h.cmv.kind === 'value' && h.cmv.v > 0) ? own : readRecord(h, own, rec, ctx)] as const;
  })));
  const now: OverlapResult = computeOverlap(items);
  const L = model.overlap;
  const keys = legacyFunds(pairs, rows, ctx);
  if (keys.length !== L.funds.length) throw new Error(`${fixture}: the test reads ${keys.length} legacy funds, the legacy has ${L.funds.length}`);
  const at = new Map(now.funds.map((f) => [f.sourceKey, f]));
  const holder = new Map(pairs.map(({ h }) => [h.id, h]));
  /* CR-0076 (D491): a kind of its own for an arbitrage fund, by the name of its record and by the reason the engine gives; a fund that is
     missing for any other reason is an 'overlap-fund', as before */
  const byRule = new Set(now.notCovered.filter((e) => e.code === 'arbitrage-fund').map((e) => e.holdingId));
  const left = new Set(pairs.flatMap(({ h, row }) => (byRule.has(h.id) ? [row.eqKey || row.hyKey] : [])).filter((k) => /arbitrage/i.test(k ?? '')));
  keys.forEach((k, i) => {
    const f = at.get(k);
    if (!f) { push(left.has(k) ? 'overlap-arbitrage' : 'overlap-fund', k, 'in the matrix', 'not in the matrix'); return; }
    const set = (xs: Array<string | null>): string => [...new Set(xs.filter((x): x is string => x !== null).map(norm).filter((x) => x !== '' && x !== '—'))].sort().join('|');
    const hs = f.holdingIds.map((id) => holder.get(id)!);
    const legacy = `${set(L.meta[i]!.clients)} / ${set(L.meta[i]!.distributors)}`;
    const mine = `${set(hs.map((h) => h.clientLabel))} / ${set(hs.map((h) => h.distributorLabel))}`;
    if (legacy !== mine) push('overlap-holders', k, legacy, mine);
    if (hs[0]!.instrumentName !== L.funds[i]) push('overlap-label', k, L.funds[i], hs[0]!.instrumentName);
  });
  const known = new Set(keys);
  for (const f of now.funds) if (!known.has(f.sourceKey)) push('overlap-fund', f.sourceKey, 'not in the matrix', 'in the matrix');
  const shared = keys.filter((k) => at.has(k));
  const figure = new Map(now.pairs.map((p) => [`${p.a}|${p.b}`, p.pct.kind === 'value' ? p.pct.v : NaN]));
  let n = 0;
  for (let i = 0; i < shared.length; i++) {
    for (let j = i + 1; j < shared.length; j++) {
      const a = at.get(shared[i]!)!.index;
      const b = at.get(shared[j]!)!.index;
      const mine = figure.get(a < b ? `${a}|${b}` : `${b}|${a}`)!;
      const row = L.matrix[keys.indexOf(shared[i]!)]!;
      const legacy = row[keys.indexOf(shared[j]!)]!;
      n++;
      if (legacy === mine) continue;
      push(legacy > 100 && mine === 100 ? 'overlap-above-100' : cause(shared[i]!, shared[j]!, legacy - mine, ctx), `${shared[i]} x ${shared[j]}`, legacy, mine);
    }
  }
  const all = keys.length, others = keys.filter((k) => !left.has(k)).length;
  return { diffs, stats: { funds: now.funds.length, pairs: n, arbitragePairs: (all * (all - 1) - others * (others - 1)) / 2 }, legacyKeys: keys };
}

/** E-23: each house's value, share, name and breach, and the holdings with no house given, at the live page's cap of 20%. */
export function compareAmc(fixture: string, holdings: readonly Holding[], model: LegacyModel): LtDiff[] {
  const out: LtDiff[] = [];
  const push = (kind: string, label: string, legacy: unknown, n: unknown): void => { out.push({ kind, fixture, label, legacy, new: n }); };
  const now = computeAmc(holdings, AMC_CAP_PCT, amcHouseNames(holdings));
  const val = (v: { kind: string; v?: number }): number => (v.kind === 'value' ? v.v! : NaN);
  const L = new Map(model.amc.rows.map((r) => [r.key, r]));
  for (const h of now.houses) {
    const r = L.get(h.key);
    if (!r) { push('amc-house', h.key, null, h.name); continue; }
    L.delete(h.key);
    if (!near(r.cmv, val(h.cr)) || !near(r.pct, val(h.pct))) push('amc-figure', h.key, [r.cmv, r.pct], [val(h.cr), val(h.pct)]);
    if (r.breach !== h.breach) push('amc-breach', h.key, r.breach, h.breach);
    if (r.amc !== h.name) push('amc-name', h.key, r.amc, h.name);
  }
  for (const r of L.values()) push('amc-house', r.key, r.amc, null);
  const a = model.amc.notGiven;
  const b = now.notGiven;
  if (a && b) {
    if (a.count !== b.holdingIds.length || !near(a.cmv, val(b.cr)) || !near(a.pct, val(b.pct)) || a.capSafe !== b.capSafe) push('amc-not-given', '*', a, b);
  } else if ((a === null) !== (b === null)) push('amc-not-given', '*', a, b);
  return out;
}

/**
 * Two books for what the other fixtures do not meet: fund pairs where the legacy takes an overseas company for its Indian
 * namesake, and every spelling of a fund house the two builds know, with blanks, former names and products outside the book.
 */
export function overlapBooks(): Array<{ id: string; description: string; book: BookRow[] }> {
  const EQ = (committedLookthroughSources().EQUITY_ANALYTICS ?? {}) as Record<string, { pcls?: string; stocks: Array<[string, number]> }>;
  const funds = Object.keys(EQ).sort().filter((k) => EQ[k]!.pcls === undefined);
  const holds = (k: string, re: RegExp): boolean => EQ[k]!.stocks.some(([label]) => re.test(label));
  const abroad = funds.filter((k) => holds(k, /^cummins inc/i)).slice(0, 1);
  const home = funds.filter((k) => holds(k, /^cummins india/i)).slice(0, 3);
  if (abroad.length !== 1 || home.length !== 3) throw new Error('overlapBooks: the reference data no longer has Cummins Inc beside Cummins India');
  let n = 0;
  const row = (name: string, amc: string, cr: number, product = 'Mutual Funds'): BookRow => bookRow({ name, asset: 'Equity', amc, product, mv: Math.round(cr * 1e7), folio: `OV-${++n}` });
  const labels = [...AMC_DISPLAY.values(), ...[...AMC_DISPLAY.keys()].slice(0, 12), ...AMC_ALIAS.keys(), ...AMC_RENAMED.keys(), 'HDFC Mutual Fund', 'HDFC MF', 'Zenith Fund',
    'Zenith Mutual Fund', 'Yonder AMC', '', 'N/A', 'Others', '-'];
  return [
    { id: 'edge-overlap-overseas', description: 'a fund that holds Cummins Inc beside funds that hold Cummins India', book: [...abroad, ...home].map((k) => row(k, '', 1)) },
    { id: 'edge-houses', description: 'every spelling of a fund house', book: [
      ...labels.map((a, i) => row(`Made Up Fund ${i}`, a, 1 + (i % 7) / 10)), row('Made Up Large Fund', 'SBI', 40),
      row('Made Up PMS', 'HDFC', 30, 'PMS'), row('Made Up ETF', 'Kotak', 5, 'ETF'), row('Made Up Share Ltd.', 'ICICI Prudential', 9, 'Direct Equity'),
    ] },
  ];
}
