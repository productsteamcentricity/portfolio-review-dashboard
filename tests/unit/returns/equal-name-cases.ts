// W-143c: adversarial cases of the rule "an exactly equal name always joins" (the Moderator's decision D143, under the
// owner's delegation of 10 Dec 2026; he can overturn it), designed BEFORE the rule (D141's lesson). Every name is invented.
// "Equal": the holding's name and the IRR name are the same after normaliseLabel (case and runs of spaces) and nothing
// else: no guard cleaning, no punctuation folding. `exp` is the answer at the head; `base` is the answer at main 239351b
// where it differs (only an equal name that states both plan words may differ).

import type { JoinCase } from './distinct-fund-cases.ts';

const A = 'Invented Cetus Mutual Fund';
const S = 'Invented Cetus Regular Savings Fund - Direct Plan - Growth'; // the scheme's own name holds "Regular"
const SR = 'Invented Cetus Regular Savings Fund - Regular Plan - Growth';
const SNP = 'Invented Cetus Regular Savings Fund - Growth'; // no plan stated beyond the scheme's word
const SIDCW = 'Invented Cetus Regular Savings Fund - Direct Plan - IDCW';
const SI = 'Invented Cetus Regular Income Fund - Direct Plan - IDCW Payout';
const N50 = 'Invented Cetus Regular Nifty 50 Index Fund - Direct Plan - Growth';
const NN50 = 'Invented Cetus Regular Nifty Next 50 Index Fund - Direct Plan - Growth';
const P = 'Invented Cetus Flexi Cap Fund - Direct Plan - Growth';
const PR = 'Invented Cetus Flexi Cap Fund - Regular Plan - Growth';
const BAL = 'Invented Cetus Balanced Advantage Fund - Direct Plan - IDCW';

export type EqualCase = JoinCase & { base?: Record<string, string | null> };
const c = (id: string, hold: [string, string, string?][], irr: (string | [string, string])[], exp: Record<string, string | null>, base?: Record<string, string | null>): EqualCase => ({
  g: 'w143c', id,
  hold: hold.map(([i, n, cl]) => [i, n, A, cl ?? 'C1']),
  irr: irr.map((x) => (typeof x === 'string' ? [x, 'C1'] : x)),
  exp, ...(base ? { base } : {}),
});

export const EQUAL_CASES: EqualCase[] = [
  // the target: a Direct plan of a scheme whose own name holds "Regular", the same name on both sides
  c('E01 equal both-words name joins', [['h', S]], [S], { h: S }, { h: null }),
  c('E02 equal up to case and spaces joins', [['h', S]], [S.toUpperCase().replace(/ - /g, '  -  ')], { h: S.toUpperCase().replace(/ - /g, '  -  ') }, { h: null }),
  c('E03 Regular Income, IDCW Payout, equal', [['h', SI]], [SI], { h: SI }, { h: null }),
  c('E04 Dir Reg written twice (was refused by design, now D143)', [['h', 'Invented Cetus Liquid Fund Dir Reg Growth']], ['INVENTED CETUS LIQUID FUND DIR REG GROWTH'], { h: 'INVENTED CETUS LIQUID FUND DIR REG GROWTH' }, { h: null }),
  // two IRR spellings of one name (two folios): one key, both spellings, at base as for a plain name
  c('E05 two IRR rows of the equal name (case differs)', [['h', S]], [S, S.toUpperCase()], { h: `${S} + ${S.toUpperCase()}` }, { h: null }),
  c('E06 same, plain name (no change)', [['h', P]], [P, P.toUpperCase()], { h: `${P} + ${P.toUpperCase()}` }),
  // an equal name and a second candidate the guard also accepts: the equal one wins, the other takes no holding
  c('E07 equal wins over a respelt candidate', [['h', S]], ['Invented Cetus Regular Savings Fund Direct Growth', S], { h: S }, { h: null }),
  c('E08 equal wins, plain name (no change)', [['h', P]], ['Invented Cetus Flexi Cap Fund Direct Growth', P], { h: P }),
  c('E09 equal wins over a demat spelling', [['h', S]], [S, `${S} (Demat)`], { h: S }, { h: null }),
  // two holdings of the same name (two folios in the base file) join it together
  c('E10 two holdings, one name', [['h1', S], ['h2', S]], [S], { h1: S, h2: S }, { h1: null, h2: null }),
  c('E11 two holdings, case differs', [['h1', S], ['h2', S.toLowerCase()]], [S], { h1: S, h2: S }, { h1: null, h2: null }),
  // the other plan / no plan / another option of the same scheme is also held: it neither gains nor loses a join
  c('E12 Direct equal + Regular equal', [['d', S], ['r', SR]], [S, SR], { d: S, r: SR }, { d: null, r: SR }),
  c('E13 Direct equal, Regular held without flows', [['d', S], ['r', SR]], [S], { d: S, r: null }, { d: null, r: null }),
  c('E14 Regular held, only the Direct name in the IRR file', [['r', SR]], [S], { r: null }),
  c('E15 Direct held, only the Regular name in the IRR file', [['d', S]], [SR], { d: null }),
  c('E16 Direct equal + plan-less held without flows', [['d', S], ['n', SNP]], [S], { d: S, n: null }, { d: null, n: null }),
  c('E17 Direct equal + plan-less equal', [['d', S], ['n', SNP]], [S, SNP], { d: S, n: SNP }, { d: null, n: SNP }),
  c('E18 Direct held, only the plan-less name', [['d', S]], [SNP], { d: null }),
  c('E19 Direct equal + respelt Direct held (both words): the respelt one stays refused', [['d', S], ['x', 'Invented Cetus Regular Savings Fund Direct Growth']], [S], { d: S, x: null }, { d: null, x: null }),
  c('E20 Growth equal, IDCW held without flows', [['g', S], ['i', SIDCW]], [S], { g: S, i: null }, { g: null, i: null }),
  c('E21 IDCW held, only the Growth name', [['i', SIDCW]], [S], { i: null }),
  c('E22 Growth and IDCW both equal', [['g', S], ['i', SIDCW]], [S, SIDCW], { g: S, i: SIDCW }, { g: null, i: null }),
  c('E23 Regular and Growth-plan-less held, no Direct held, Direct name only', [['r', SR], ['n', SNP]], [S], { r: null, n: null }),
  c('E24 plain Direct equal + Regular held without flows (no change)', [['d', P], ['r', PR]], [P], { d: P, r: null }),
  // names equal except a trailing folio, an ISIN, a plan word, an option suffix, punctuation: NOT equal (base decides)
  c('E25 folio suffix is not equal', [['h', S]], [`${S} (Folio 12345678)`], { h: null }),
  c('E26 ISIN suffix is not equal', [['h', S]], [`${S} INF000A01AB2`], { h: null }),
  c('E27 plan word dropped is not equal', [['h', S]], ['Invented Cetus Regular Savings Fund - Plan - Growth'], { h: null }),
  c('E28 IDCW against IDCW-P is not equal', [['h', 'Invented Cetus Regular Income Fund - Direct Plan - IDCW']], ['Invented Cetus Regular Income Fund - Direct Plan - IDCW-P'], { h: null }),
  c('E29 dashes without spaces are not equal', [['h', 'Invented Cetus Regular Savings Fund-Direct Plan-Growth']], [S], { h: null }),
  // (not equal: the guard's rules join an unstated payout to "-P" at the base already; unchanged by this rule)
  c('E30 plain IDCW against IDCW-P (no change)', [['h', BAL]], [`${BAL}-P`], { h: `${BAL}-P` }),
  // numbers: an equal name joins only its own index
  c('E31 Nifty 50 held, only Nifty Next 50 equal-shaped name', [['h', N50]], [NN50], { h: null }),
  c('E32 Nifty 50 and Next 50 both held and equal', [['a', N50], ['b', NN50]], [N50, NN50], { a: N50, b: NN50 }, { a: null, b: null }),
  c('E33 Nifty 50 equal, Next 50 held without flows', [['a', N50], ['b', NN50]], [N50], { a: N50, b: null }, { a: null, b: null }),
  // clients: equal names of another client never join
  c('E34 equal name of another client', [['h', S, 'C1']], [[S, 'C2']], { h: null }),
  c('E35 two clients hold it, flows of one', [['h1', S, 'C1'], ['h2', S, 'C2']], [[S, 'C1']], { h1: S, h2: null }, { h1: null, h2: null }),
  c('E36 a plan-less "Regular" scheme name joins as at base', [['h', 'Invented Cetus Regular Savings Fund']], ['Invented Cetus Regular Savings Fund'], { h: 'Invented Cetus Regular Savings Fund' }),
];
