// covers: E-142 KI-048 OD-4 (the guarded holdings join)
// Worker piece W-143; the Moderator's decisions D121 and D127; ticket check TC-20.
// Two different funds of one client never share one IRR instrument's flows: where the join is not certain the holding
// keeps its base-file XIRR (marked "b", listed in the D11 note), never another fund's. Every name is invented.
// Known answers (closed form, 365-day year): flows A -1,00,000 on day 0 and +1,12,000 on day 365 give 12.00%; flows B
// -1,00,000 and +95,000 give -5.00%. Base-file XIRRs: A 11.11, B 22.22, so every figure says where it came from.
// Plan pair (A 2 Cr, B 1 Cr, both with flows): the tree has each plan, 12.00% and -5.00%; the lists have one line for the scheme (CR-0072) at the
// XIRR of both plans' flows, as the client's holdings Grand Total: -2,00,000 on day 0, +2,07,000 on day 365 = 3.50%, so 100% x 3.50% = 3.50 pp.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { computeScopeReturns, exactNameJoin, matcherJoin } from '../../../app/src/engine/returns/scope.ts';
import { returnsForReview } from '../../../app/src/engine/returns/review-returns.ts';
import { irrAggregateFor } from '../../../app/src/engine/returns/irr-aggregate.ts';
import { buildReturnsVM, holdingsWithoutFlowsNames } from '../../../app/src/views/returns.ts';
import { fundIrrSheet } from '../../../app/src/exports/xlsx/sheets/fund-irr.ts';
import { C24_NAMES, renderC24 } from '../../../app/src/exports/pptx/components/C-24-fund-irr.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { normaliseLabel } from '../../../app/src/engine/ids.ts';
import { schemeName } from '../../../app/src/engine/match/scheme-key.ts';
import { missing, present } from '../../../app/src/engine/value.ts';
import { STATUS } from '../../../app/src/model/status.ts';
import { ymdToDay } from '../../../app/src/engine/dates.ts';
import { deckOf } from '../../exports/pptx/sheet-deck.ts';
import { EXTRA, HOUSES, OPEN, PAIRS, RESP, Z, openName, respell } from './distinct-fund-cases.ts';

type Any = any;
const SRC = 'c'.repeat(64);
const P = { sources: [], method: 'test' };
const D0 = ymdToDay(2023, 4, 3)!;
const MERIDIAN = 'Invented Meridian Mutual Fund';

function holding(id: string, name: string, cmv: number, x: number, client: string, amc: string | null = MERIDIAN): Any {
  return {
    id, sourceId: SRC, rows: [], instrumentName: name, instrument: null, clientLabel: `Invented Client ${client}`, clientId: client,
    distributorLabel: null, distributorId: null, accountId: `ac_${client}`, productLabel: 'Mutual Funds', product: 'Mutual Funds',
    productDefaulted: false, categoryLabel: null, assetLabel: 'Equity', assetClass: 'Equity', amcLabel: amc, liquidity: null, folios: [], folioIds: [],
    purchaseDate: missing(STATUS.NOT_AVAILABLE, 'n'), units: missing(STATUS.NOT_AVAILABLE, 'n'), invested: missing(STATUS.NOT_AVAILABLE, 'n'),
    cmv: present(cmv, 'cr', P), fileGain: missing(STATUS.NOT_AVAILABLE, 'n'), xirr: present(x, 'pct', P), bmXirr: missing(STATUS.NOT_AVAILABLE, 'n'),
    holdingDays: missing(STATUS.NOT_AVAILABLE, 'n'), mergeGaps: [], inclusion: { status: 'included' },
  };
}
let row = 1;
function tx(name: string, days: number, amount: number, client: string): Any {
  row += 1;
  return {
    side: 'fund', at: { sourceId: SRC, sheet: 'fund', row }, clientLabel: `Invented Client ${client}`, clientId: client, accountLabel: null,
    instrumentName: name, instrument: null, folio: null, folioId: null, assetLabel: 'Equity', productLabel: 'Mutual Funds', categoryLabel: null,
    benchmarkLabel: null, distributorLabel: null, distributorId: null, day: D0 + days, dayForm: 'excel-serial', amountRupees: amount,
    price: missing(STATUS.NOT_AVAILABLE, 'n'), typeLabel: null, rowTypeLabel: null, kind: 'untyped', direction: 'unknown',
  };
}
const flowsA = (n: string, c: string): Any[] => [tx(n, 0, -100000, c), tx(n, 365, 112000, c)];
const flowsB = (n: string, c: string): Any[] => [tx(n, 0, -100000, c), tx(n, 365, 95000, c)];
const irrOf = (fund: Any[]): Any => ({ sourceId: SRC, fund, bench: [], hasDistributor: false });
const reviewOf = (holdings: Any[]): Any => ({
  clients: [...new Set(holdings.map((h) => h.clientId))].map((id) => ({ id, label: `Invented Client ${id}`, displayLabel: null })),
  distributors: [], holdings, asOn: { kind: 'value', v: D0 + 365 },
});
const r2 = (v: Any): number | null => (v && v.kind === 'value' ? Math.round(v.v * 100) / 100 : null);
const FAMILY: Any = { kind: 'family' };

// ---- (a) T-24's 44 pairs: 11 kinds x 4 lengths (the investigation's generator) -------------------------------------
const PLACEMENTS = ['one-client-both-flows', 'one-client-B-first-in-file', 'one-client-B-without-flows', 'one-client-irr-respelt', 'two-clients-both-flows', 'two-clients-B-without-flows'] as const;

function placement(s: (typeof PLACEMENTS)[number], A: string, B: string) {
  const cA = 'cl_1', cB = s.startsWith('two') ? 'cl_2' : 'cl_1';
  const holdings = [holding('hA', A, 2, 11.11, cA), holding('hB', B, 1, 22.22, cB)];
  const fund = s === 'one-client-B-first-in-file' ? [...flowsB(B, cB), ...flowsA(A, cA)]
    : s === 'one-client-irr-respelt' ? [...flowsA(respell(A), cA), ...flowsB(respell(B), cB)]
      : s.endsWith('without-flows') ? [...flowsA(A, cA), ...(cB !== cA ? flowsA('Invented Other House Gold Fund', cB) : [])]
        : [...flowsA(A, cA), ...flowsB(B, cB)];
  const review = reviewOf(holdings);
  const rr = returnsForReview(review, irrOf(fund));
  const vm = buildReturnsVM(rr, review);
  const fam = rr.scopes.find((x: Any) => x.scope.kind === 'family')!.result;
  const famVM: Any = vm.scopes.find((x: Any) => x.kind === 'family');
  const line = (n: string) => r2(fam.contributions.rows.find((x: Any) => x.label === n)?.xirr);
  const source = (n: string) => { for (const l of famVM.lists) { const r = l.rows.find((x: Any) => x.label === n); if (r) return r.xirrSource; } return null; };
  // CR-0072: two plans or options of one scheme are one line of the lists: at the XIRR of both flows together, 3.50%, or where B has none with both figures
  const at = (id: string): Any => fam.contributions.rows.find((x: Any) => x.holdingIds.includes(id)), one = at('hA') === at('hB');
  const node = (id: string): number | null => r2(fam.tree.find((x: Any) => x.level === 'instrument' && x.holdingIds.includes(id))?.fund.xirr);
  const withoutFlows = s.endsWith('without-flows');
  const own = new Set([A, B, respell(A), respell(B)].map(normaliseLabel));
  const heldAndRedeemed = fam.reconciliation.redeemed.filter((r: Any) => own.has(normaliseLabel(r.instrumentName)));
  // the headline (family and every client) is computed from all flows: it never depends on the join
  const ref = computeScopeReturns(FAMILY, irrOf(fund), holdings, { join: exactNameJoin(holdings) });
  const headlineSame = r2(fam.fund) === r2(ref.fund) && rr.scopes.every((x: Any) =>
    r2(x.result.fund) === r2(computeScopeReturns(x.scope, irrOf(fund), holdings, { join: exactNameJoin(holdings) }).fund));
  const right = node('hA') === 12 && node('hB') === (withoutFlows ? null : -5)
    && (one ? (withoutFlows ? at('hA').xirrText === '12.00% / 22.22%' && source(at('hA').label) === 'mixed' : r2(at('hA').xirr) === 3.5 && source(at('hA').label) === 'irr')
      : line(A) === 12 && line(B) === (withoutFlows ? 22.22 : -5) && source(A) === 'irr' && source(B) === (withoutFlows ? 'base' : 'irr'))
    && fam.reconciliation.holdingsWithoutFlows.includes('hB') === withoutFlows && heldAndRedeemed.length === 0;
  return { right, headlineSame, one, detail: `A ${node('hA')} ${line(A)} ${source(A)}, B ${node('hB')} ${line(B)} ${source(B)}, one line ${one} ${at('hA')?.xirrText ?? r2(at('hA')?.xirr)}, redeemed ${heldAndRedeemed.length}` };
}

describe('W-143 (a): T-24\'s 44 pairs in all 6 placements through returnsForReview and buildReturnsVM', () => {
  test('264 of 264 placements right: A 12.00% from its flows, B -5.00% from its own or its base 22.22% marked base; plans and options of one scheme on one line', (t) => {
    const wrong: string[] = [], pooled = new Set<string>(); let headlineChanged = 0;
    for (const p of PAIRS) for (const s of PLACEMENTS) {
      const r = placement(s, p.ab[0], p.ab[1]);
      if (!r.right) wrong.push(`${p.kind} ${p.L} ${s}: ${r.detail}`);
      if (!r.headlineSame) headlineChanged++;
      if (r.one) pooled.add(p.kind);
    }
    t.diagnostic(`placements right ${PAIRS.length * PLACEMENTS.length - wrong.length} of ${PAIRS.length * PLACEMENTS.length}; headline XIRRs changed by the join ${headlineChanged}`);
    assert.equal(PAIRS.length, 44);
    assert.deepEqual(wrong, []);
    assert.equal(headlineChanged, 0);
    assert.deepEqual([...pooled], ['plan Direct/Regular', 'option Growth/IDCW', 'IDCW payout/reinvestment', 'Direct Growth/Regular IDCW']); // one scheme each, by the scheme's key (CR-0064)
  });
});

// ---- (g) the open case: held B without flows, the IRR file holds only a similar fund A the client no longer holds ----

describe('W-143 (g): a held fund without flows never takes a redeemed similar fund\'s flows (72 pairs, one- and two-word houses)', () => {
  test('none of 72 joins: the holding keeps its base 22.22%, is listed without flows, the other fund stays redeemed', (t) => {
    const wrong: string[] = []; let refusedCount = 0;
    for (const [house, amc] of HOUSES) for (const [held, gone] of OPEN) {
      const B = openName(house, held), A = openName(house, gone);
      const H = [holding('hB', B, 1, 22.22, 'c', amc)];
      const r = computeScopeReturns(FAMILY, irrOf(flowsA(A, 'c')), H);
      // W-152 (re-pinned): the join is unchanged (no join, base 22.22%); the other fund is "Redeemed" when it is no candidate
      // of the holding, else the join refused it: it is "not matched to a holding" and the holding is listed as refused.
      const refused = r.reconciliation.refusedJoins.some((x: Any) => x.holdingId === 'hB' && x.irrNames.includes(A));
      const ok = r2(r.contributions.rows[0]!.xirr) === 22.22 && r.reconciliation.holdingsWithoutFlows.includes('hB' as Any)
        && (refused ? r.reconciliation.notMatched.some((x: Any) => x.instrumentName === A) && r.reconciliation.redeemed.length === 0
          : r.reconciliation.redeemed.some((x: Any) => x.instrumentName === A) && r.reconciliation.notMatched.length === 0);
      if (refused) refusedCount++;
      if (!ok) wrong.push(`${house}: ${held} <- ${gone}`);
    }
    t.diagnostic(`open case: wrong joins ${wrong.length} of ${OPEN.length * HOUSES.length}; refused (a different fund, not matched to a holding) ${refusedCount}`);
    // CR-0021: two pairs of different funds are no longer offered to one another by the matcher, so there is no join, as
    // before, and the gone fund is "Redeemed" instead of a refused join (45 -> 43):
    // - round 5, "Zephyr Gold ETF Fund of Fund" (held) and "Zephyr Silver ETF Fund of Fund" (gone): the word ETF is no
    //   longer evidence of the same scheme;
    // - round 6, "Quill Harbour Retirement Fund Pure Equity Plan" (held) and "... Hybrid Aggressive Plan" (gone): a
    //   retirement fund takes only a record of the same plan.
    assert.equal(refusedCount, 43);
    assert.equal(OPEN.length * HOUSES.length, 72);
    assert.deepEqual(wrong, []);
  });
});

// ---- (c), (m) one fund respelt in the IRR file still joins: the D9 name, T-24's three and TC-20's 30 ----------------
/** Refused by the legacy join and by this one alike (the matcher misses them; TC-20 item 2): the holding keeps its base. */
const STILL_REFUSED = new Set(['Zephyr Blue Chip Fund Direct Growth', 'Zephyr Govt Securities Fund Regular Growth']);

describe('W-143 (c), (m): one fund respelt in the IRR file still joins (34 respellings, each beside a sibling with its own flows)', () => {
  test('32 of 34 join their holding through the engine (12.00%, source irr); "Blue Chip" and "Govt Securities" stay refused, as today', (t) => {
    const wrong: string[] = []; let joined = 0;
    for (const [base, irrName, amc] of RESP) {
      const sib = `${amc.split(' Mutual')[0]} Liquid Overnight Plus Fund - Direct Plan - Growth`;
      const H = [holding('h', base, 1, 22.22, 'c', amc), holding('s', sib, 1, 1, 'c', amc)];
      const fund = [...flowsA(irrName, 'c'), ...flowsB(sib, 'c')];
      const ids = matcherJoin(H, fund)('c' as Any, irrName);
      const r = computeScopeReturns(FAMILY, irrOf(fund), H);
      const x = r2(r.contributions.rows.find((l: Any) => l.label === base)!.xirr);
      const isJoined = ids.length === 1 && ids[0] === 'h' && x === 12;
      if (isJoined) joined++;
      if (isJoined === STILL_REFUSED.has(irrName)) wrong.push(`${irrName}: joined ${isJoined}, XIRR ${x}`);
      if (!isJoined) assert.equal(x, 22.22, `${irrName} keeps its base XIRR`);
    }
    t.diagnostic(`respellings joined ${joined} of ${RESP.length}`);
    assert.equal(RESP.length, 34);
    assert.deepEqual(wrong, []);
    assert.equal(joined, 32);
  });
});

// ---- (h) to (l) TC-20's six extra cases, and the ticket's rule-4 case (d) ----------------------------------------------

describe('W-143 (d), (h) to (l): the extra cases through matcherJoin and computeScopeReturns', () => {
  for (const [what, hs, fs, expected] of EXTRA) {
    test(what, () => {
      const H = hs.map(([id, n]) => holding(id, n, 1, 22.22, 'c', Z));
      const fund = fs.flatMap(([n, k]) => (k === 'A' ? flowsA(n, 'c') : flowsB(n, 'c')));
      const j = matcherJoin(H, fund);
      for (const [n, ids] of Object.entries(expected)) assert.deepEqual([...j('c' as Any, n)].sort(), [...ids].sort(), n);
      const joined = new Set(Object.values(expected).flat());
      const r = computeScopeReturns(FAMILY, irrOf(fund), H);
      assert.deepEqual([...r.reconciliation.holdingsWithoutFlows].sort(), H.map((h) => h.id).filter((id) => !joined.has(id)).sort());
      // CR-0072: beside a joined plan of its scheme the holding stands on the scheme's one line, which states each holding's XIRR
      for (const h of H) if (!joined.has(h.id)) {
        const l = r.contributions.rows.find((x: Any) => x.holdingIds.includes(h.id))!;
        if (l.holdingIds.length === 1 || l.holdingIds.every((id: Any) => !joined.has(id))) assert.equal(r2(l.xirr), 22.22);
        else assert.equal(l.xirrText!.split(' / ')[l.holdingIds.indexOf(h.id)], '22.22%');
      }
    });
  }
});

// ---- (b) the reviewers' two cases: every holding without flows keeps its base XIRR and the D11 note counts them all ----
describe('W-143 (b): the reviewers\' long-name families', () => {
  const check = (holdings: Any[], fund: Any[], expectWithout: string[]) => {
    const review = reviewOf(holdings);
    const rr = returnsForReview(review, irrOf(fund));
    const vm: Any = buildReturnsVM(rr, review);
    const fam = rr.scopes.find((x: Any) => x.scope.kind === 'family')!.result;
    assert.deepEqual([...fam.reconciliation.holdingsWithoutFlows].sort(), [...expectWithout].sort());
    for (const id of expectWithout) {
      const h = holdings.find((x) => x.id === id)!;
      const line = fam.contributions.rows.find((l: Any) => l.holdingIds.includes(id))!;
      assert.equal(r2(line.xirr), h.xirr.v, `${h.instrumentName} keeps its base XIRR`);
    }
    const famVM = vm.scopes.find((x: Any) => x.kind === 'family');
    const baseKeys = new Set(fam.contributions.rows.filter((l: Any) => l.holdingIds.every((id: string) => expectWithout.includes(id))).map((l: Any) => l.key));
    for (const l of famVM.lists) for (const r of l.rows) assert.equal(r.xirrSource, baseKeys.has(r.key) ? 'base' : 'irr', r.label);
    const names = famVM.notes.map((n: Any) => holdingsWithoutFlowsNames(n)).find((x: Any) => x !== null);
    assert.ok(names, 'the D11 note is shown');
    assert.equal(names.length, expectWithout.length);
  };
  test('V-139b shape: Quartz with flows, Beryl and Agate without (long "Lantern ... Harbour Collection" names, no AMC label)', () => {
    const nm = (w: string) => `Invented ${w} Lantern ${w} Harbour Collection - Series ${w} - Variant ${w} Accumulating`;
    const H = [holding('q', nm('Quartz'), 3, 8.5, 'cl_1', null), holding('b', nm('Beryl'), 1, 8.75, 'cl_1', null), holding('a', nm('Agate'), 1, 27.3, 'cl_1', null)];
    check(H, flowsA(nm('Quartz'), 'cl_1'), ['b', 'a']);
  });
  test('V-137b shape: 15 ~97-character names, one covered, 14 without flows', () => {
    const W = ['Alder', 'Birch', 'Cedar', 'Holly', 'Larch', 'Maple', 'Olive', 'Hazel', 'Rowan', 'Aspen', 'Ebony', 'Lotus', 'Mango', 'Peach', 'Lemon'];
    const nm = (w: string) => `Sample ${w} Opportunities Fund - Regular Plan - Growth - Institutional Series Two Long Name Extra`;
    const H = W.map((w, i) => holding(`h${i}`, nm(w), 1, 10 + i, 'cl_A', null));
    check(H, [tx(nm('Alder'), 0, -100000, 'cl_A'), tx(nm('Alder'), 365, 105000, 'cl_A')], H.slice(1).map((h) => h.id));
  });
});

// ---- (e), (f) the plan pair on the screen's VM, the Contributors slide, the Fund IRR sheet and the holdings Grand Total ----
const PA = 'Invented Meridian Flexi Cap Long Horizon Equity Savings Strategy Scheme Quantitative Fund - Direct Plan - Growth Option';
const PB = 'Invented Meridian Flexi Cap Long Horizon Equity Savings Strategy Scheme Quantitative Fund - Regular Plan - Growth Option';

describe('W-143 (e), (f): the plan pair (Direct 2 Cr, Regular 1 Cr) on every output the join reaches', () => {
  const holdings = [holding('hA', PA, 2, 11.11, 'cl_1'), holding('hB', PB, 1, 22.22, 'cl_1')];
  const both = [...flowsA(PA, 'cl_1'), ...flowsB(PB, 'cl_1')];
  const review = reviewOf(holdings);
  const rr = returnsForReview(review, irrOf(both));
  const vm: Any = buildReturnsVM(rr, review);
  const fam = vm.scopes.find((s: Any) => s.kind === 'family');
  test('screen VM: the tree has Direct 12.00% and Regular -5.00%, both from the IRR file; the lists have the scheme once, at 3.50% (3.50 pp)', () => {
    const rows = fam.lists.flatMap((l: Any) => l.rows);
    assert.deepEqual(rows.map((r: Any) => [r.label, r.xirrSource]), [[schemeName(PA), 'irr']]);
    const res = rr.scopes.find((x: Any) => x.scope.kind === 'family')!.result;
    const node = (n: string) => res.tree.find((x: Any) => x.level === 'instrument' && x.label === n)!;
    assert.equal(r2(node(PA).fund.xirr), 12); assert.equal(r2(node(PB).fund.xirr), -5);
    const line = res.contributions.rows[0]!;
    assert.deepEqual([res.contributions.rows.length, [...line.holdingIds].sort(), r2(line.xirr), r2(line.contributionPp)], [1, ['hA', 'hB'], 3.5, 3.5]);
    assert.deepEqual(res.reconciliation.redeemed, []);
  });
  test('Contributors and laggards slide (renderC24): the scheme\'s one row prints 3.50% and 3.50%', async () => {
    const { inv } = await deckOf((p) => renderC24(p, fam, { logo: null, measure: cambria, previewMarker: null, sourceSentence: true, asOnText: '30 Sep 2026' }));
    const lines: string[] = [];
    for (const s of inv.slides) for (const id of ['contributors', 'laggards', 'drags'] as const) {
      const tb = s.tables.find((x: Any) => x.name === C24_NAMES.table(id));
      if (tb) for (const r of tb.rows.slice(1)) lines.push(r.cells.map((c: Any) => c.text).join(' | '));
    }
    const own = lines.filter((l) => l.startsWith(schemeName(PA)));
    assert.equal(own.length, 1, lines.join('\n'));
    assert.match(own[0]!, / \| 100\.00% \| 3\.50% \| 3\.50%$/);
  });
  test('Fund IRR sheet: each instrument node has Holdings 1 and nothing is "Redeemed"', () => {
    const sheet: Any = fundIrrSheet({ record() {} } as Any, vm);
    const col = (h: string) => sheet.columns.findIndex((c: Any) => c.header === h);
    const tree = sheet.rows.filter((r: Any) => r[col('Part')]?.v === 'Tree' && r[col('Level')]?.v === 'Instrument');
    assert.deepEqual(tree.map((r: Any) => [r[col('Label')].v, r[col('Holdings')]?.v, r[col('Redeemed')]]).sort(),
      [[PA, 1, null], [PA, 1, null], [PB, 1, null], [PB, 1, null]]);
    const res = rr.scopes.find((x: Any) => x.scope.kind === 'family')!.result;
    const nodes = res.tree.filter((n: Any) => n.level === 'instrument');
    assert.deepEqual(nodes.map((n: Any) => [n.label, n.holdingIds.length, n.redeemed === true]).sort(), [[PA, 1, false], [PB, 1, false]]);
  });
  test('holdings table Grand Total (irrAggregateFor): both with flows 3.50%; Regular without flows: the partial-coverage dash', () => {
    const g = irrAggregateFor(rr, 'cl_1' as Any, { holdingIds: ['hA', 'hB'] as Any })!;
    assert.equal(r2(g.fund), 3.5);
    const rr2 = returnsForReview(review, irrOf(flowsA(PA, 'cl_1')));
    const g2 = irrAggregateFor(rr2, 'cl_1' as Any, { holdingIds: ['hA', 'hB'] as Any })!;
    assert.equal(g2.fund.kind, 'missing');
    assert.match(String((g2.fund as Any).reason), /covers 1 of 2 holdings/);
  });
});
