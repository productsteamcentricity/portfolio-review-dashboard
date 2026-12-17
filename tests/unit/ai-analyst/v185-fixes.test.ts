// covers: E-46 E-47 E-48
// V-185 fix round: the must-fix points of the independent review of the AI Analyst engine, each on a book worked by hand
// (M1 a directly held share is its own product class; M2 an Exit the final 20% cut leaves with nothing is retained; M3 every
// cut is stated as unplaced, released = placed + unplaced over generated books; M4 the five-year gate of section 5; M6 no
// Exit for a holding worth nothing), and the expected weight after the plan's own amount. Synthetic data only.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { AiaHolding, AiaInput, AiaRefs, AiaResult } from '../../../app/src/engine/ai-analyst/types.ts';
import type { HoldingId } from '../../../app/src/model/ids.ts';
import { aiaCompute } from '../../../app/src/engine/ai-analyst/plan.ts';
import { aiaHoldingOf } from '../../../app/src/engine/ai-analyst/inputs.ts';
import type { Holding } from '../../../app/src/model/holding.ts';

const BAD = { rank: 9, score: 20, x: 0.05, r: 5, risk: { sharpe: 0.1, sortino: 0.1, alpha: -2 } };
const GOOD = { rank: 1, score: 95, x: 0.15, r: 20, risk: { sharpe: 1.5, sortino: 1.5, alpha: 3 } };
type Spec = { name: string; house: string; cmv: number; q: typeof BAD | null; asset?: string; pcls?: string; inception?: string };

/** A book from specs; each asset class has its own category and a peer fund (not held) at the good figures, offered as a
 * new fund unless `peersOffered` is false. */
function build(specs: Spec[], extra: Spec[] = [], peersOffered = true): { input: AiaInput; refs: AiaRefs } {
  const riskDate = '30 Nov 2026';
  const cat = (a: string) => (a === 'Debt' ? 'Corporate Bond' : 'Flexi Cap');
  const holdings: AiaHolding[] = specs.map((s, i) => ({
    id: `h${i}` as HoldingId, name: s.name, client: 'Synthetic Client', perfKey: s.q ? s.name : null, cmvCr: s.cmv, invCr: s.cmv * 0.8, glCr: s.cmv * 0.2,
    xirrFrac: s.q ? s.q.x : null, bmxirrFrac: s.q ? 0.1 : null, amcDisplay: s.house, amcKey: s.house.toLowerCase(), mfBook: (s.pcls ?? 'MF') === 'MF',
    product: s.pcls === 'Direct Equity' ? 'Equity' : 'Mutual Funds', asset: s.asset ?? 'Equity', category: cat(s.asset ?? 'Equity'), pcls: s.pcls ?? 'MF',
  }));
  const refs: AiaRefs = { FUND_RANKS: {}, FUND_RANKS_META: { cycle: '2026-11-15', listed: 0, ranked: 0 }, MF_PERF: {}, MF_RISK: {}, FUND_MGR: {}, FUND_MGR_META: { asOf: '2026-08-31' },
    vintages: { ranks: '15 Nov 2026', fmgr: '31 Aug 2026', performance: '15 Dec 2026', analytics: '30 Nov 2026', risk: riskDate } };
  const R = refs as { -readonly [K in keyof AiaRefs]: AiaRefs[K] } & { FUND_RANKS: Record<string, unknown>; MF_PERF: Record<string, unknown>; MF_RISK: Record<string, unknown> };
  for (const s of [...specs, ...extra, ...['Equity', 'Debt'].map((a) => ({ name: `Peer ${a} Fund`, house: 'Peer', cmv: 0, q: GOOD, asset: a }))]) {
    if (!s.q) continue;
    const c = cat(s.asset ?? 'Equity');
    if (peersOffered || !s.name.startsWith('Peer ')) R.FUND_RANKS[s.name] = { cat: c, rank: s.q.rank, of: 10, score: s.q.score, status: 'Ranked' };
    R.MF_PERF[s.name] = { sheet: c, inception: s.inception ?? '2015-04-01', r: { '3Y': s.q.r, '5Y': s.q.r } };
    R.MF_RISK[s.name] = { cat: c, r3y: 12, ...s.q.risk };
  }
  const total = holdings.reduce((a, h) => a + h.cmvCr, 0);
  const mf = holdings.filter((h) => h.mfBook);
  const book = mf.reduce((a, h) => a + h.cmvCr, 0);
  const houses = new Map<string, number>();
  for (const h of mf) houses.set(h.amcKey, (houses.get(h.amcKey) ?? 0) + h.cmvCr);
  const input: AiaInput = {
    holdings, totalCMV: total, mfBook: book, overlap: null, tax: null, unit: 'crore', packLoaded: true,
    amc: { rows: [...houses].map(([k, v]) => ({ key: k, amc: mf.find((h) => h.amcKey === k)!.amcDisplay, pct: (v / book) * 100, cmv: v })), notGivenNote: null },
  };
  return { input, refs };
}
const fill = (n: number, each: number): Spec[] => Array.from({ length: n }, (_, i) => ({ name: `Filler ${i + 1}`, house: `House ${Math.floor(i / 2) + 1}`, cmv: each, q: null }));
const rec = (P: AiaResult, name: string) => P.recs.find((r) => r.name === name)!;
const crore = (v: number): number => Math.round(v * 1e9) / 1e9;

describe('V-185 must-fix points', () => {
  test('M1: a share held directly is its own class: a fund\'s Exit is never placed in shares', () => {
    const h = { id: 'x', instrumentName: 'Synthetic Industries Limited', product: 'Equity', cmv: { kind: 'value', v: 1 }, invested: { kind: 'value', v: 1 },
      xirr: { kind: 'missing' }, bmXirr: { kind: 'missing' }, amcLabel: null, assetClass: 'Equity', categoryLabel: 'Direct Equity', inclusion: { status: 'included' } } as unknown as Holding;
    assert.equal(aiaHoldingOf(h, 'C', new Map()).pcls, 'Direct Equity');
    // two strong shares (rated, 2 Cr each) and a weak equity fund: the fund's 2 Cr goes to the fund peer, never to a share
    const { input, refs } = build([
      { name: 'Weak Equity Fund', house: 'W', cmv: 2, q: BAD }, { name: 'Good Fund', house: 'G', cmv: 2, q: GOOD },
      { name: 'Share One Limited', house: 'S1', cmv: 2, q: GOOD, pcls: 'Direct Equity' }, { name: 'Share Two Limited', house: 'S2', cmv: 2, q: GOOD, pcls: 'Direct Equity' },
      ...fill(12, 1),
    ]);
    const P = aiaCompute(input, refs);
    const w = rec(P, 'Weak Equity Fund');
    assert.equal(w.action, 'Exit');
    assert.ok(w.destinations.length > 0);
    assert.ok(w.destinations.every((d) => !/Limited$/.test(d.name)), w.destinations.map((d) => d.name).join(', '));
  });

  test('M2: house X sells debt fund WA 16 Cr (no debt destination: retained) and holds SC 6 Cr; WB 4 Cr exits into SC; the 20% cut leaves WB with nothing: Retain, with the note', () => {
    // book 100 Cr; X = 16 + 6 + 4 = 26 Cr; no new fund is offered, so SC is the only destination. The fill counts X at 6 (both sellers out) and puts WB's 4 Cr into SC (to its 10%).
    // WA is retained (OD-14), so X is 22 Cr after the plan with the top-up: over the 20 Cr cap by 2, so the cut takes all 4
    const { input, refs } = build([
      { name: 'WA Bond Fund', house: 'X', cmv: 16, q: BAD, asset: 'Debt' }, { name: 'SC Equity Fund', house: 'X', cmv: 6, q: GOOD },
      { name: 'WB Equity Fund', house: 'X', cmv: 4, q: BAD }, ...fill(8, 9.25),
    ], [], false);
    const P = aiaCompute(input, refs);
    for (const n of ['WA Bond Fund', 'WB Equity Fund']) {
      const r = rec(P, n);
      assert.deepEqual([r.action, r.release, r.unfunded, r.destinations.length], ['Retain', 0, 0, 0], n);
      assert.match(r.degraded!, /so the holding is retained\.$/);
    }
    assert.deepEqual([P.summary!.exits, P.summary!.released, P.summary!.sources], [0, 0, 0]);
    // the house figures after the plan are recomputed: X stays at 26%
    assert.equal(P.summary!.amcAfter, 26);
  });

  test('M3: every cut is unplaced, however small: released = placed + unplaced to the paisa, and no receiving house over 20% (V-186 N1), over 300 generated books', () => {
    let seed = 7;
    const rnd = (): number => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
    let cuts = 0;
    const over: string[] = [];
    for (let b = 0; b < 300; b++) {
      const specs: Spec[] = Array.from({ length: 6 + Math.floor(rnd() * 8) }, (_, i) => ({
        name: `Fund ${i}`, house: `H${Math.floor(rnd() * 4)}`, cmv: Math.round((0.05 + rnd() * 12) * 1e5) / 1e5, q: rnd() < 0.45 ? BAD : GOOD, asset: rnd() < 0.25 ? 'Debt' : 'Equity',
      }));
      const P = aiaCompute(build(specs).input, build(specs).refs);
      assert.ok(P.ok);
      for (const r of P.recs) {
        const placed = r.destinations.reduce((a, d) => a + d.amount, 0);
        assert.equal(Math.round((placed + r.unfunded) * 1e9), Math.round(r.release * 1e9), `book ${b}, ${r.name}`);
        assert.ok(r.destinations.every((d) => d.amount > 0), `book ${b}: a destination with nothing`);
        if (r.action === 'Exit') assert.ok(r.destinations.length > 0, `book ${b}: an Exit with no destination`);
        if (r.unfunded > 0) cuts++;
      }
      const s = P.summary!;
      // V-186 N1: recount each receiving house from the finished plan
      const book = specs.reduce((a, x) => a + x.cmv, 0);
      const at = new Map<string, number>();
      for (const x of specs) at.set(x.house, (at.get(x.house) ?? 0) + x.cmv);
      const got = new Set<string>();
      for (const r of P.recs) {
        if (r.action !== 'Retain') at.set(r.amc, (at.get(r.amc) ?? 0) - r.release);
        for (const d of r.destinations) { const h = specs.find((x) => x.name === d.name)?.house ?? 'Peer'; got.add(h); at.set(h, (at.get(h) ?? 0) + d.amount); }
      }
      for (const h of got) if (at.get(h)! > 0.2 * book + 1e-6) over.push(`book ${b}, ${h}`);
      assert.equal(Math.round((s.deployed + s.unfunded) * 1e9), Math.round(s.released * 1e9), `book ${b}: the summary`);
    }
    assert.ok(cuts > 0, 'some books leave money unplaced');
    assert.deepEqual(over, [], 'no house that receives money ends above 20% of the book');
  });

  test('M4: a fund under five years old at the risk date (section 5\'s gate): no risk ratio used or quoted; peers unchanged', () => {
    const specs: Spec[] = [{ name: 'Young Fund', house: 'Y', cmv: 1, q: BAD, inception: '2023-06-30' }, { name: 'Old Fund', house: 'O', cmv: 1, q: BAD }, ...fill(8, 1)];
    const P = aiaCompute(build(specs).input, build(specs).refs);
    const y = rec(P, 'Young Fund').signals.find((s) => s.id === 'risk')!;
    assert.deepEqual([y.verdict, y.text], ['na', "This scheme is less than five years old at the risk ratios' date (30 Nov 2026), so its risk ratios are not used."]);
    // the old fund is still judged against the same category medians: the young fund's 0.1 stays in the peer set, so the
    // median of (0.1, 0.1, 1.5) is 0.1 and the old fund is not below it (without it: 0.8, and red)
    const o = rec(P, 'Old Fund').signals.find((s) => s.id === 'risk')!;
    assert.deepEqual([o.verdict, (o.evidence as { sharpePeer: number }).sharpePeer], ['green', 0.1]);
    // a destination under five years old is described without its ratios
    const d = build([{ name: 'Weak', house: 'W', cmv: 2, q: BAD }, ...fill(8, 1)], [{ name: 'New Star Fund', house: 'N', cmv: 0, q: GOOD, inception: '2024-01-01' }]);
    const D = aiaCompute(d.input, d.refs);
    const to = rec(D, 'Weak').destinations.find((x) => x.name === 'New Star Fund')!;
    assert.ok(to && to.desc && to.desc.sharpe === undefined && to.desc.alpha === undefined);
    assert.equal(rec(D, 'Weak').destinations.find((x) => x.name === 'Peer Equity Fund')!.desc!.sharpe, 1.5);
  });

  test('M6: a holding worth nothing is never an Exit', () => {
    const specs: Spec[] = [{ name: 'Empty Fund', house: 'E', cmv: 0, q: BAD }, ...fill(8, 1)];
    const r = rec(aiaCompute(build(specs).input, build(specs).refs), 'Empty Fund');
    assert.notEqual(r?.action ?? 'Retain', 'Exit');
  });

  test('the expected weight is the weight after the plan\'s own amount, as the head of the rationale says', () => {
    // Good at 18% of a 10 Cr book (its composite gives a 6% target): "taking it from 18.00% to 6.00%", then weight 18 -> 6
    const specs: Spec[] = [{ name: 'Big Good Fund', house: 'B', cmv: 1.8, q: GOOD }, ...fill(8, 1.025)];
    const r = rec(aiaCompute(build(specs).input, build(specs).refs), 'Big Good Fund');
    assert.equal(r.action, 'Partial Rebalance');
    const to = /to (\d+\.\d\d)% of the portfolio\)/.exec(r.rationale[0]!.text)![1];
    assert.match(r.rationale.at(-1)!.text, new RegExp(`^Expected effect: weight 18\\.00% → ${to!.replace('.', '\\.')}%`));
    assert.equal(crore(r.cmv - r.release) / 10 * 100 > 0, true);
  });
});
