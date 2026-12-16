// covers: E-142 KI-048 OD-4 (the guarded holdings join: order, step 4, the guard's cleaning of a name)
// The fix round of worker piece W-143 (the Moderator's decision D133; reviews V-147a and V-147b). Every name is invented.
//   - the join never depends on the order of the IRR names or of the holdings (V-147a F1);
//   - an IRR name picked by holdings of two different spellings joins none (step 4; V-147a F2);
//   - V-147b's 497 cases (TC-23's 399 among them) with the expected IRR name per holding: 0 wrong joins; the same-fund
//     shapes the guard's cleaning recovers (demat form, an old name in brackets, an ISIN, a folio number, "IDCW-P" / "-R")
//     join; the shapes D133 (3) keeps refused stay refused; two different funds beside each cleaned part never join.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { matcherJoin } from '../../../app/src/engine/returns/scope.ts';
import { normaliseLabel } from '../../../app/src/engine/ids.ts';
import { ADV, ADV_WRONG_AT_FIX_ROUND, OWN_ADVERSARIAL, ORDER_BOOKS, RECHECK_WRONG, V147A_ADV2, V147B_ADV2, joinCases, reCase, type JoinCase } from './distinct-fund-cases.ts';

type Any = any;

/** The join's answer for a book as a canonical string: each distinct IRR name -> the sorted holding ids it joins. */
function canon(hold: Any[], irr: Any[]): string {
  const j = matcherJoin(hold, irr);
  const seen = new Set<string>(); const out: string[] = [];
  for (const x of irr) {
    const k = `${x.clientId}|${normaliseLabel(x.instrumentName)}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(`${k}=${[...j(x.clientId, x.instrumentName)].sort().join(',')}`);
  }
  return out.sort().join(';');
}

/** What the join gives each holding of a case: the IRR name it joins, or null. */
function run(c: JoinCase): Record<string, string | null> {
  const H: Any[] = c.hold.map(([id, name, amc, client]) => ({ id, instrumentName: name, clientId: client, amcLabel: amc }));
  const F: Any[] = c.irr.map(([name, client]) => ({ clientId: client, instrumentName: name }));
  const j = matcherJoin(H, F);
  const got: Record<string, string | null> = {};
  for (const [id] of c.hold) got[id] = null;
  for (const [name, client] of c.irr) for (const id of j(client as Any, name)) got[id as string] = got[id as string] ? `${got[id as string]} + ${name}` : name;
  return got;
}

describe('W-143 fix round (1): the answer does not depend on order', () => {
  let s = 12345;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const pick = <T,>(a: readonly T[]): T => a[Math.floor(rnd() * a.length)]!;
  const shuffle = <T,>(a: readonly T[]): T[] => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const k = Math.floor(rnd() * (i + 1)); [b[i], b[k]] = [b[k]!, b[i]!]; } return b; };

  test('V-147a\'s smallest repro: "Large and Mid Cap - Reg - Growth" joins in both orders, "Mid Cap - Reg - Gr" never', () => {
    const H: Any[] = [{ id: 'h', instrumentName: 'Zephyr - Large and Mid Cap - Fund - Regular - Gr', clientId: 'C', amcLabel: 'Zephyr Mutual Fund' }];
    const A = 'Zephyr - Large and Mid Cap - Fund - Reg - Growth', B = 'Zephyr - Mid Cap - Fund - Reg - Gr';
    for (const names of [[A, B], [B, A]]) {
      const j = matcherJoin(H, names.map((n) => ({ clientId: 'C', instrumentName: n })) as Any);
      assert.deepEqual(j('C' as Any, A), ['h']);
      assert.deepEqual(j('C' as Any, B), []);
    }
  });

  test('10,000 shuffles (V-147a\'s three books and 2,497 random books, 4 shuffles each): 0 differences, 0 throws', (t) => {
    const houses = ['Zephyr', 'Quill Harbour', 'Meridian', 'Aster', 'Nimbus Capital'];
    const schemes = ['Large Cap', 'Large and Mid Cap', 'Mid Cap', 'Flexi Cap', 'Multi Cap', 'Nifty 50 Index', 'Nifty Next 50 Index', 'Nifty Midcap 150 Index', 'Corporate Bond', 'Banking and PSU Debt', 'Gold ETF Fund of Fund', 'Gold ETF', 'Liquid', 'Short Duration', 'Ultra Short Duration', 'Series 7 FMP 1100 Days', 'Series 8 FMP 1100 Days', 'Blue Chip', 'Bluechip', 'Gilt 2031'];
    const plans = ['Direct Plan', 'Regular Plan', 'Direct', 'Regular', 'Dir', 'Reg', 'DP', '', ''];
    const opts = ['Growth', 'Gr', 'IDCW', 'IDCW Payout', 'IDCW Reinvestment', 'IDCW-P', 'Dividend', 'Income Distribution cum Capital Withdrawal', 'Bonus', ''];
    const tails = ['', '', '', '', '(Demat)', '(Non-Demat)', 'INF000A01AB2', 'INE000A01AC9', '(Folio 12345678)', '(formerly Invented Old Name Fund)'];
    const weird = ['', 'X', '12345', '   ', '-', 'Fund', 'Direct', 'Growth'];
    const name = (h: string): string => {
      if (rnd() < 0.04) return pick(weird);
      const parts = [rnd() < 0.9 ? h : '', pick(schemes), rnd() < 0.8 ? 'Fund' : '', pick(plans), pick(opts), pick(tails)].filter(Boolean);
      const n = parts.join(rnd() < 0.5 ? ' - ' : ' ');
      return rnd() < 0.1 ? n.toUpperCase() : n;
    };
    const books: { hold: Any[]; irr: Any[] }[] = ORDER_BOOKS.map((b, i) => ({
      hold: b.h.map(([n, c, a], k) => ({ id: `o${i}_${k}`, instrumentName: n, clientId: c, amcLabel: a })),
      irr: b.f.map(([n, c]) => ({ clientId: c, instrumentName: n })),
    }));
    for (let b = books.length; b < 2500; b++) {
      const hold: Any[] = [], irr: Any[] = [];
      for (let c = 0, clients = 1 + Math.floor(rnd() * 2); c < clients; c++) {
        const house = pick(houses); const seen: string[] = [];
        for (let i = 0, nH = 1 + Math.floor(rnd() * 14); i < nH; i++) {
          const n = rnd() < 0.3 && seen.length ? pick(seen) : name(house); seen.push(n);
          hold.push({ id: `h${b}_${c}_${i}`, instrumentName: n, clientId: `C${c}`, amcLabel: rnd() < 0.9 ? `${house} Mutual Fund` : null });
          if (rnd() < 0.6) irr.push({ clientId: `C${c}`, instrumentName: rnd() < 0.5 ? n : name(house) });
        }
        for (let i = 0, k = Math.floor(rnd() * 4); i < k; i++) irr.push({ clientId: `C${c}`, instrumentName: name(house) });
      }
      books.push({ hold, irr });
    }
    let shuffles = 0, diffs = 0, joins = 0;
    for (const { hold, irr } of books) {
      const ref = canon(hold, irr);
      joins += (ref.match(/=[^;]/g) ?? []).length;
      for (let k = 0; k < 4; k++) { shuffles++; if (canon(shuffle(hold), shuffle(irr)) !== ref) diffs++; }
    }
    t.diagnostic(`books ${books.length}, shuffles ${shuffles}, differences ${diffs}, joined names ${joins}`);
    assert.equal(shuffles, 10000);
    assert.equal(diffs, 0);
  });
});

describe('W-143 fix round (2): step 4, an IRR name picked by two different spellings joins none', () => {
  test('two holdings spell one fund two ways, a third spelling in the IRR file: neither joins, both keep their base XIRR', () => {
    const H: Any[] = [
      { id: 'a', instrumentName: 'Zephyr Flexi Cap Fund - Direct Plan - Growth', clientId: 'C', amcLabel: 'Zephyr Mutual Fund' },
      { id: 'b', instrumentName: 'Zephyr Flexi Cap Fund Direct Growth', clientId: 'C', amcLabel: 'Zephyr Mutual Fund' },
    ];
    const n = 'ZEPHYR FLEXI CAP FUND - DIRECT - GROWTH OPTION';
    assert.deepEqual(matcherJoin(H, [{ clientId: 'C', instrumentName: n }] as Any)('C' as Any, n), []);
    // each spelling alone joins it: the refusal comes from step 4, not from the matcher or the guard
    for (const h of H) assert.deepEqual(matcherJoin([h], [{ clientId: 'C', instrumentName: n }] as Any)('C' as Any, n), [h.id]);
  });
});

/** Same-fund shapes refused by design: D133 (3) ("DP", a scheme code, an index provider, a plan-less name), and spellings
 * the matcher misses (old name, house abbreviation or first word dropped, "Nifty50", "Blue Chip", "Govt"), refused at the
 * base too or refused because two names tie. Each such holding keeps its base-file XIRR with its mark (D121). */
const REFUSED_BY_DESIGN = [
  'resp34 | Zephyr Government Securities Fund - Regular Plan - Growth ~ Zephyr Govt Securities Fund Regular Growth',
  'resp34 | Zephyr Bluechip Fund - Direct Plan - Growth ~ Zephyr Blue Chip Fund Direct Growth',
  'extra6 | (h) unstated plan, its own flows respelt, the other plan\'s redeemed flows earlier in the file: none joins',
  'more20 | Zephyr Flexi Cap Fund - Direct Plan - Growth ~ Zephyr Flexi Cap Fund - DP - GR [Zephyr Mutual Fund]',
  'more20 | Zephyr Flexi Cap Fund - Direct Plan - Growth ~ ZFCDG - Zephyr Flexi Cap Fund Direct Growth [Zephyr Mutual Fund]',
  'more20 | Zephyr Nifty 50 Index Fund - Direct Plan - Growth ~ Zephyr Nifty50 Index Fund Direct Growth [Zephyr Mutual Fund]',
  'more20 | Quill Harbour Large Cap Fund - Direct Plan - Growth ~ Quill Large Cap Fund - Direct Growth [QH Mutual Fund]',
  'more20 | Zephyr Large Cap Fund - Direct Plan - Growth ~ Zephyr Bluechip Fund - Direct Plan - Growth [Zephyr Mutual Fund]',
  'more20 | Zephyr Midcap 150 Index Fund - Direct Plan - Growth ~ Zephyr Nifty Midcap 150 Index Fund Direct Growth [Zephyr Mutual Fund]',
  'folio | two folios: exact Direct + plan-less spelling, one IRR name',
  // added by D198 (KI-519): a name stating no plan and a name stating Direct never join
  'more20 | Zephyr Flexi Cap Fund - Direct Plan - Growth ~ Zephyr Flexi Cap Fund - Growth [Zephyr Mutual Fund]',
  ...['shape-alone', 'shape-sibling-own-flows', 'shape-sibling-no-flows'].flatMap((g) => ['scheme code bracket', 'scheme code prefix', 'house first word dropped'].map((s) => `${g} | ${s}`)),
  // added by D141 (the demat marker and the "formerly" / "erstwhile" bracket are compared as written)
  'more20 | Zephyr Flexi Cap Fund - Direct Plan - Growth ~ Zephyr Flexi Cap Fund Direct-Growth (Non-Demat) [Zephyr Mutual Fund]',
  'more20 | Zephyr Flexi Cap Fund - Direct Plan - Growth ~ Zephyr Flexi Cap Fund (formerly Zephyr Multi Cap Fund) - Direct Plan - Growth [Zephyr Mutual Fund]',
  ...['shape-alone', 'shape-sibling-own-flows', 'shape-sibling-no-flows'].flatMap((g) => ['(Demat) suffix', '- Non Demat suffix', '(Erstwhile ...)', '(formerly ...) word-only', 'Nifty index (formerly ...) with no number'].map((s) => `${g} | ${s}`)),
  'risk | two demat spellings, plan pair, both held',
  'adv | 7 formerly X held; both names held, only renamed has flows',
  'adv | 26 Demat + ISIN differ, two IRR forms',
].sort();

describe('W-143 fix round (3): V-147b\'s 559 cases with the expected answer per case', () => {
  const cases = joinCases();
  test('559 cases: 0 wrong joins; every case right except the pinned same-fund refusals (519 right, 40 refused)', (t) => {
    const wrong: string[] = [], refused: string[] = [], tally: Record<string, [number, number, number]> = {};
    for (const c of cases) {
      const got = run(c);
      let isWrong = false, isRefused = false;
      for (const [id, want] of Object.entries(c.exp)) {
        if (want === '?' || got[id] === want) continue;
        if (got[id] === null) isRefused = true; else isWrong = true;
      }
      const key = `${c.g} | ${c.id}`;
      const row = (tally[c.g] ??= [0, 0, 0]);
      if (isWrong) { wrong.push(`${key}: ${JSON.stringify(got)}`); row[1]++; } else if (isRefused) { refused.push(key); row[2]++; } else row[0]++;
    }
    t.diagnostic(`right/wrong/refused by group: ${Object.entries(tally).map(([g, v]) => `${g} ${v.join('/')}`).join('; ')}`);
    assert.equal(cases.length, 559);
    assert.deepEqual(wrong, []);
    assert.deepEqual(refused.sort(), REFUSED_BY_DESIGN);
  });

  test('the shapes the guard\'s cleaning recovers join (ISIN, folio, IDCW-P), alone and beside a held sibling of the other plan', () => {
    const recovered = ['ISIN suffix', 'ISIN prefix', 'ISIN after slash', 'folio in name', 'Reg IDCW-P'];
    const got = cases.filter((x) => x.g.startsWith('shape-') && x.g !== 'shape-is-other-plan' && recovered.includes(x.id));
    assert.equal(got.length, 15);
    for (const c of got) assert.deepEqual(run(c), c.exp, `${c.g} | ${c.id}`);
  });

  test('D133 (3): "DP" read as a plan, a plan-less name taken as either plan, a scheme-code prefix, "Nifty Midcap 150" against "Midcap 150" stay refused', () => {
    const stay = ['Zephyr Flexi Cap Fund - DP - GR', 'ZFCDG - Zephyr Flexi Cap Fund Direct Growth', 'Zephyr Nifty Midcap 150 Index Fund Direct Growth'];
    for (const id of stay) assert.equal(run(cases.find((x) => x.g === 'more20' && x.id.includes(`~ ${id} [`))!).h, null, id);
    assert.equal(run(cases.find((x) => x.g === 'folio' && x.id.includes('plan-less'))!).u, null);
    for (const g of ['shape-alone', 'shape-sibling-own-flows', 'shape-sibling-no-flows']) assert.equal(run(cases.find((x) => x.g === g && x.id === 'scheme code prefix')!).h, null);
    // "DP" is read as no plan and stays a distinctive word: a Regular holding never takes a "DP" name either
    const H: Any[] = [{ id: 'r', instrumentName: 'Zephyr Flexi Cap Fund - Regular Plan - Growth', clientId: 'C', amcLabel: 'Zephyr Mutual Fund' }];
    const n = 'Zephyr Flexi Cap Fund - DP - GR';
    assert.deepEqual(matcherJoin(H, [{ clientId: 'C', instrumentName: n }] as Any)('C' as Any, n), []);
  });
});

/** Two DIFFERENT funds that differ only by a cleaned part or beside it: never joined (at least two per cleaning rule). */
const NEVER: [string, string, string, string][] = [
  // [rule, holding name, IRR name, why]
  ['R1 demat', 'Invented Orion Flexi Cap Fund - Direct Plan - Growth', 'Invented Orion Flexi Cap Fund - Regular Plan - Growth (Demat)', 'the other plan'],
  ['R1 demat', 'Invented Orion Flexi Cap Fund - Direct Plan - Growth', 'Invented Orion Multi Cap Fund - Direct Plan - Growth (Non-Demat)', 'another scheme'],
  ['R1 demat', 'Invented Orion Flexi Cap Fund - Direct Plan - Growth', 'Invented Orion Flexi Cap Fund - Direct Plan - IDCW (Demat)', 'the other option'],
  ['R2 old name', 'Invented Orion Multi Cap Fund - Direct Plan - Growth', 'Invented Orion Flexi Cap Fund (formerly Invented Orion Multi Cap Fund) - Direct Plan - Growth', 'the bracket names the held fund'],
  ['R2 old name', 'Invented Orion Large Cap Fund - Direct Plan - Growth', 'Invented Orion Large and Mid Cap Fund (formerly Invented Orion Large Cap Fund) - Direct Plan - Growth', 'Large Cap beside Large and Mid Cap'],
  ['R2 old name', 'Invented Orion Mid Cap Fund - Direct Plan - Growth', 'Invented Orion Large and Mid Cap Fund (Erstwhile Invented Orion Mid Cap Fund) - Direct Plan - Growth', 'Mid Cap beside Large and Mid Cap'],
  ['R3 ISIN', 'Invented Orion Flexi Cap Fund - Direct Plan - Growth INF000A01AB2', 'Invented Orion Flexi Cap Fund - Direct Plan - Growth INF000A01AC9', 'two different ISINs'],
  ['R3 ISIN', 'Invented Orion Flexi Cap Fund Growth (INF000A01AB2)', 'Invented Orion Flexi Cap Fund Growth (INF000A01ZZ1)', 'two different ISINs, no plan'],
  ['R3 ISIN', 'Invented Orion Nifty 50 Index Fund - Direct Plan - Growth', 'Invented Orion Nifty Next 50 Index Fund - Direct Plan - Growth INF000A01AB2', 'Nifty 50 beside Nifty Next 50'],
  ['R4 folio', 'Invented Orion Nifty 50 Index Fund - Direct Plan - Growth', 'Invented Orion Nifty Next 50 Index Fund - Direct Plan - Growth (Folio 50123)', 'Nifty 50 beside Nifty Next 50'],
  ['R4 folio', 'Invented Orion Fixed Maturity Plan Series 7 - Direct Plan - Growth', 'Invented Orion Fixed Maturity Plan Series 8 - Direct Plan - Growth (Folio 7)', 'another series; the folio digits are not its number'],
  ['R4 folio', 'Invented Orion Flexi Cap Fund - Direct Plan - Growth', 'Invented Orion Flexi Cap Fund - Regular Plan - Growth (Folio No. 12345678)', 'the other plan'],
  ['R5 IDCW-P / -R', 'Invented Orion Balanced Advantage Fund - Regular Plan - IDCW Reinvestment', 'Invented Orion Balanced Advantage Fund Reg IDCW-P', 'payout beside reinvestment'],
  ['R5 IDCW-P / -R', 'Invented Orion Balanced Advantage Fund - Regular Plan - IDCW Payout', 'Invented Orion Balanced Advantage Fund Reg IDCW-R', 'reinvestment beside payout'],
  ['R5 IDCW-P / -R', 'Invented Orion Value Fund - Regular Plan - IDCW Reinvestment', 'Invented Orion Value Fund Reg Div-P', 'Div-P beside reinvestment'],
];

describe('W-143 fix round (3): two different funds beside each cleaned part never join', () => {
  for (const [rule, held, irrName, why] of NEVER) {
    test(`${rule}: ${why}`, () => {
      const H: Any[] = [{ id: 'h', instrumentName: held, clientId: 'C', amcLabel: 'Invented Orion Mutual Fund' }];
      assert.deepEqual(matcherJoin(H, [{ clientId: 'C', instrumentName: irrName }] as Any)('C' as Any, irrName), []);
    });
  }
});

describe('W-143 fix 2: no cleaning rule can hide a difference between two funds', () => {
  const run1 = (held: string, irrName: string) => matcherJoin([{ id: 'h', instrumentName: held, clientId: 'C', amcLabel: 'Invented Lyra Mutual Fund' }] as Any, [{ clientId: 'C', instrumentName: irrName }] as Any)('C' as Any, irrName);
  test('the financial re-check\'s five wrong joins at the fix round\'s head are refused (ISIN-shaped word; a formerly bracket holding the only option, plan or number)', () => {
    for (const id of ADV_WRONG_AT_FIX_ROUND) {
      const [, hs, irr, exp] = ADV.find((x) => x[0] === id)!;
      const got = run({ g: 'adv', id, hold: hs.map(([i, n]) => [i, n, 'Invented Lyra Mutual Fund', 'C1']), irr: irr.map((n) => [n, 'C1']), exp });
      assert.deepEqual(got, exp, id);
    }
  });
  test('a plan-less IRR name beside the same scheme\'s Direct name joins no Regular holding (re-check case 23)', () => {
    const [, hs, irr, exp] = ADV.find((x) => x[0].startsWith('23 '))!;
    assert.deepEqual(run({ g: 'adv', id: '23', hold: hs.map(([i, n]) => [i, n, 'Invented Lyra Mutual Fund', 'C1']), irr: irr.map((n) => [n, 'C1']), exp }), exp);
  });
  for (const [why, held, irrName] of OWN_ADVERSARIAL) test(`${why}: never joined`, () => assert.deepEqual(run1(held, irrName), []));
  test('at least five own cases per cleaning rule', () => {
    for (const r of ['R1', 'R2', 'R3', 'R4', 'R5']) assert.ok(OWN_ADVERSARIAL.filter(([w]) => w.startsWith(`${r}:`)).length >= 5, r);
  });
});

describe('W-143 fix 3 (D141): no demat or "formerly" cleaning; a name stating both plans never joins', () => {
  const amcOf = (set: string): string => (set === 'v147b' ? 'Invented Vela Mutual Fund' : set === 'v147a' ? 'Zephyr Mutual Fund' : 'Invented Lyra Mutual Fund');
  const find = (set: string, id: string): JoinCase => {
    if (set === 'adv') { const [, hs, irr, exp] = ADV.find((x) => x[0] === id)!; return { g: 'adv', id, hold: hs.map(([i, n]) => [i, n, amcOf(set), 'C1']), irr: irr.map((n) => [n, 'C1']), exp }; }
    return reCase((set === 'v147b' ? V147B_ADV2 : V147A_ADV2).find((x) => x[1] === id)!, amcOf(set));
  };
  test('every wrong join both re-checks found (12) is refused', () => {
    for (const [set, id] of RECHECK_WRONG) {
      const c = find(set, id);
      for (const [h, want] of Object.entries(c.exp)) if (want !== '?') assert.equal(run(c)[h], want, `${set} | ${id} | ${h}`);
    }
  });
  test('V-147a\'s 47 cases: 0 wrong joins (45 right, 2 refused: a plan-less holding and the Direct name, beside a held Regular or alone; D198)', () => {
    let right = 0, refused = 0;
    for (const r of V147A_ADV2) {
      const c = reCase(r, 'Zephyr Mutual Fund'); const got = run(c);
      let isRefused = false;
      for (const [h, want] of Object.entries(c.exp)) { if (want === '?' || got[h] === want) continue; assert.equal(got[h], null, `${c.g} | ${c.id}: wrong join`); isRefused = true; }
      if (isRefused) refused++; else right++;
    }
    assert.deepEqual([right, refused], [45, 2]);
  });
  test('D198 (KI-519): a name stating no plan never joins one stating Direct, either way round; with Regular, and by an equal name, it joins as before', () => {
    const X = 'Zephyr Flexi Cap Fund', N = `${X} - Growth`, D = `${X} - Direct Plan - Growth`, R = `${X} - Regular Plan - Growth`;
    const one = (held: string, irrName: string) => matcherJoin([{ id: 'h', instrumentName: held, clientId: 'C', amcLabel: 'Zephyr Mutual Fund' }] as Any, [{ clientId: 'C', instrumentName: irrName }] as Any)('C' as Any, irrName);
    for (const direct of [D, `${X} Dir Gr`, `${X} (Direct) Growth`]) {
      assert.deepEqual(one(N, direct), [], `held ${N}, flows ${direct}`);
      assert.deepEqual(one(direct, N), [], `held ${direct}, flows ${N}`);
    }
    for (const [held, irrName] of [[N, R], [R, N], [N, N.toUpperCase()], [D, `${X} Direct Growth`]] as const) assert.deepEqual(one(held, irrName), ['h'], `held ${held}, flows ${irrName}`);
  });
  test('W1 and two more: a name stating both Direct and Regular never joins, whatever else it carries', () => {
    const one = (held: string, irrName: string) => matcherJoin([{ id: 'h', instrumentName: held, clientId: 'C', amcLabel: 'Zephyr Mutual Fund' }] as Any, [{ clientId: 'C', instrumentName: irrName }] as Any)('C' as Any, irrName);
    assert.deepEqual(one('Zephyr Flexi Cap Fund (Demat Regular) Direct Growth', 'Zephyr Flexi Cap Fund Direct Growth'), []);
    assert.deepEqual(one('Zephyr Flexi Cap Fund - Direct Plan - Growth', 'Zephyr Flexi Cap Fund Regular to Direct Plan Growth'), []);
    // the same name written twice JOINS since W-143c (the Moderator's decision D143: an exactly equal name always joins;
    // until then it joined nothing)
    assert.deepEqual(one('Zephyr Liquid Fund Dir Reg Growth', 'ZEPHYR LIQUID FUND DIR REG GROWTH'), ['h']);
  });
  test('the plan rule: n5 (a right join it ADDS through step 4) and n1 (a possibly right join it loses)', () => {
    // n5: the plan-less holding is refused, so the respelt Direct holding is the only one picking the Direct name and joins
    // it: the same join it gets in a book without the plan-less holding (right).
    const n5 = find('v147b', 'n5 step-4 interplay: plan-less + respelt Direct pick one IRR Direct; Regular exact held');
    assert.deepEqual(run(n5), n5.exp);
    // n1: a plan-less IRR "X - Growth" is refused for the held Regular while "X - Direct Plan - Growth" is also held (the old
    // plan-less name is often the Regular plan, so that join may have been right; refusing it is the safe failure).
    const n1 = find('v147b', 'n1 plan-less IRR, held Regular, client also holds Direct exact');
    assert.deepEqual(run(n1), n1.exp);
  });
});
