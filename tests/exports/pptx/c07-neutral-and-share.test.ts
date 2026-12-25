// covers: E-121 U-60 U-61 M5b DIV-03 CON-01 PERF-06 AC-03
// W-107a-fix (financial review V-130b F1 and F2; decisions D76 to D79 of the Moderator under the owner's delegation of 10 Dec
// 2026, he can overturn them): see the last four describe blocks.
// W-107a: the Review Snapshot (C-07) after W-107a, through the REAL rules (DIV-03, CON-01, PERF-06, PERF-07), framework,
// composer, outcome notes (views/observations-vm.ts withOutcomeNotes), view-model and renderC07. Synthetic names only.
//   F10: the share of the pairs of the ticked funds at or above the approved 35% (observations/thresholds.json, D-030) ends
//        the F10 note in the rule bank's words ("{pairs_high} of the {pairs_total} pairs share {pair_high_pct} or more.");
//        "0 of the 1 pair shares 35.00% or more." for one pair is the Moderator's grammar default (ticket check 8, amendment 1).
//   The neutral fact lines: a family whose built rules were all evaluated and found nothing prints each rule's own silent
//   line when it carries an outcome note: DIV-03's (existing), CON-01's (the rule bank's §4 item 9 words) and PERF-06's
//   (decision D5 REVISED (R2, R3), the Moderator's decision under the owner's delegation of 10 Dec 2026; he can overturn
//   it). A line prints only for reason "trigger not met"; never for a rule not evaluated or silent for another reason.
// Every expected figure is worked out by hand from the synthetic inputs in the comments; none is copied from output.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateRules, type AnyRule } from '../../../app/src/observations/framework.ts';
import { composeRun, type Composition } from '../../../app/src/observations/compose.ts';
import { DIV_03 } from '../../../app/src/observations/rules/div-03.ts';
import { CON_01 } from '../../../app/src/observations/rules/con-01.ts';
import { PERF_06, PERF_06_NEUTRAL_TEXT, perf06BookCoverage, perf06CoverageClause, perf06OutcomeNote, perfReadings } from '../../../app/src/observations/rules/perf-06.ts';
import { PERF_07 } from '../../../app/src/observations/rules/perf-07.ts';
import { con01OutcomeNote, OUTCOME_NOTES, RULES } from '../../../app/src/observations/rules/index.ts';
import { OBSERVATION_THRESHOLDS } from '../../../app/src/observations/thresholds.ts';
import { compositionFor, observationsVM, withOutcomeNotes } from '../../../app/src/views/observations-vm.ts';
import { buildAmcVM } from '../../../app/src/views/amc.ts';
import { present } from '../../../app/src/engine/value.ts';
import { c07Facts, c07OverlapHigh, c07OverlapShareSentence, NEUTRAL_NOT_BUILT, renderC07, type C07Facts } from '../../../app/src/exports/pptx/components/C-07-review-snapshot.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import type { Value } from '../../../app/src/model/value.ts';
import type { AmcConcentration, OverlapResult } from '../../../app/src/model/lookthrough.ts';
import { figure } from '../../helpers/observation-example-rule.ts';
import { assertContentArea, deckOf, MARKER } from './sheet-deck.ts';
import { standardVM } from './sample-vm.ts';
import { composition } from './obs-sample.ts';
import type { BookRow } from '../../fixtures/make-books.ts';
import { bookRow, committedRatingMap } from '../../helpers/lookthrough.ts';
import { reviewOf, WORLD } from '../../helpers/lookthrough-world.ts';
import { AMC_CAP_PCT, amcHouseNames, computeAmc } from '../../../app/src/engine/aggregate/amc.ts';
import { lookthroughForReview } from '../../../app/src/engine/lookthrough/review-lookthrough.ts';
import { itemsOf } from '../../../app/src/engine/lookthrough/block.ts';
import { lookthroughOf } from '../../../app/src/engine/lookthrough/provider.ts';
import { computeEquity } from '../../../app/src/engine/lookthrough/equity.ts';
import { equityVM } from '../../../app/src/views/lookthrough.ts';

const opts = { logo: null, measure: cambria, previewMarker: MARKER, scopeLabel: 'Family', asOnText: '31 Oct 2026' };
const PROV = { sources: ['test'], method: 'set by hand for the case' };
const val = <T>(v: T): Value<T> => ({ kind: 'value', v, unit: 'pct', prov: { sources: ['MF_PERF', 'BENCH_RET'], method: 'test', asOf: '2026-10-31' } });
const missing = (reason: string): Value<never> => ({ kind: 'missing', status: 'NOT AVAILABLE IN SUPPLIED DATA', reason } as never);

/** The run as compositionFor builds it (framework, composer, then the outcome notes), on synthetic metrics. */
function compose(rules: AnyRule[], metrics: Record<string, Value<unknown>>, scopeKey = 'family', amc: AmcConcentration | null = null): Composition {
  return withOutcomeNotes(composeRun(evaluateRules(rules, { scopeKey, mode: 'RO', asOf: '2026-10-31', metrics } as never), rules), metrics, amc);
}
async function rowsOf(c: Composition, facts: C07Facts = c07Facts({ overview: standardVM(), scope: 'family' })) {
  const vm = observationsVM(c, {});
  const { inv, result } = await deckOf((pptx) => renderC07(pptx, { vm, composition: c, facts, rules: RULES }, opts));
  const s = inv.slides[0]!;
  const rows = s.shapes.filter((o) => /^C-07 attention \d$/.test(o.name)).map((o) => o.text);
  const notes = s.shapes.filter((o) => o.name === 'chrome footnote' || o.name === 'C-07 notes').map((o) => o.text).join(' ');
  return { vm, rows, notes, inv, result, slide: s, row: (t: string) => rows.find((r) => r.startsWith(`${t}:`)) };
}

// ---- F10: the share of pairs ----------------------------------------------------------------------------------------------
/** A synthetic overlap of Alpha (0), Beta (1), Gamma (2): the pairs' figures by hand (null = no figure). */
function overlapOf(ab: number | null, ag: number | null, bg: number | null): OverlapResult {
  const p = (a: number, b: number, v: number | null) => ({ a, b, pct: v === null ? missing('no company list') : present(v, 'pct', PROV), commonCompanies: 1 });
  return { funds: [{ index: 0 }, { index: 1 }, { index: 2 }], pairs: [p(0, 1, ab), p(0, 2, ag), p(1, 2, bg)], unavailable: null, notCovered: null } as never;
}

describe('W-107a F10: the share of the ticked pairs at or above 35.00%', () => {
  test('the approved threshold is 35 (D-030): the share never reads the analyst\'s threshold', () => {
    assert.equal(OBSERVATION_THRESHOLDS.values.overlap_pair_high_pct, 35);
  });
  // CR-0036 (item 11): the pairs counted are the equity funds compared, one count for the book whatever is ticked on the screen
  test('hand-worked counts over the funds compared', () => {
    const s = (r: OverlapResult, _ticked?: number[]) => c07OverlapShareSentence(c07OverlapHigh(r));
    // 41.20, 36.00, 5.00: two at or above 35 of three
    assert.equal(s(overlapOf(41.2, 36, 5), [0, 1, 2]), '2 of the 3 pairs share 35.00% or more.');
    // 30.00, 12.00, 5.00: none
    assert.equal(s(overlapOf(30, 12, 5), [0, 1, 2]), '0 of the 3 pairs share 35.00% or more.');
    // a pair at exactly 35.00 is counted (the engine's figures are rounded to two decimals)
    // W-107a-fix (D79): exactly 1 of N takes the singular verb (pin moved from "share")
    assert.equal(s(overlapOf(35, 12, 5), [0, 1, 2]), '1 of the 3 pairs shares 35.00% or more.');
    // 34.99 is not
    assert.equal(s(overlapOf(34.99, 12, 5), [0, 1, 2]), '0 of the 3 pairs share 35.00% or more.');
    // Alpha and Beta ticked: still the book's three pairs (27.36, 36.00, 5.00)
    assert.equal(s(overlapOf(27.36, 36, 5), [0, 1]), '1 of the 3 pairs shares 35.00% or more.');
    // one pair with a figure: the singular (grammar default)
    assert.equal(s(overlapOf(27.36, null, null), [0, 1, 2]), '0 of the 1 pair shares 35.00% or more.');
    // a pair with no figure is out of both counts: 41.20 and 5.00 of the two with a figure
    assert.equal(s(overlapOf(41.2, null, 5), [0, 1, 2]), '1 of the 2 pairs shares 35.00% or more.');
    // no pair with a figure: no sentence (never "0 of the 0")
    assert.equal(s(overlapOf(null, null, null), [0, 1]), null);
  });
  test('the F10 note ends with the sentence; without the counts the note is as before', () => {
    const ol = (t: string) => ({ pairs: [{ labelA: 'Alpha Fund', labelB: 'Beta Fund', figure: { display: { text: '41.20%', marker: null, footnoteStatus: null, negative: false }, notes: [] }, a: 0, b: 1 }], matrix: { fundIndexes: [0, 1, 2] }, meta: { thresholdPct: Number.parseFloat(t), thresholdText: t }, asOn: 'Company lists as on 30 Sep 2026' }) as never;
    const f = c07Facts({ overview: standardVM(), scope: 'family', overlap: ol('0.00%'), overlapHigh: c07OverlapHigh(overlapOf(41.2, 36, 5)) });
    // W-115d1a re-pin (the Moderator's decisions D148 (6) and D151 under the owner's delegation of 10 Dec 2026; ticket item A1):
    // "of the selected funds", no pointer to the screen's section
    // W-163 fix round (the Moderator's decision D193 under the same delegation): the sentence names the 3 funds compared (ticked)
    assert.ok(f.notes.includes('Overlap: the highest pair of the 3 funds compared is Alpha Fund and Beta Fund, 41.20%. 2 of the 3 pairs share 35.00% or more.'), f.notes.join(' | '));
    // the analyst's threshold 100 leaves the count at 35 (the highest-pair sentence keeps the analyst's threshold)
    const g = c07Facts({ overview: standardVM(), scope: 'family', overlap: ol('100.00%'), overlapHigh: c07OverlapHigh(overlapOf(41.2, 36, 5)) });
    assert.ok(g.notes.some((n) => n.endsWith('at or above 100.00%. 2 of the 3 pairs share 35.00% or more.')), g.notes.join(' | '));
    const h = c07Facts({ overview: standardVM(), scope: 'family', overlap: ol('0.00%') });
    assert.ok(h.notes.includes('Overlap: the highest pair of the 3 funds compared is Alpha Fund and Beta Fund, 41.20%.'));
    // no overlap view-model (F10 dash): no sentence, the dash reason stays
    const d = c07Facts({ overview: standardVM(), scope: 'family', overlap: null, overlapWhy: 'fewer than two funds are selected for the overlap', overlapHigh: c07OverlapHigh(overlapOf(41.2, 36, 5)) });
    assert.ok(!d.notes.some((n) => /pairs? shares? 35\.00%/.test(n)));
  });
});

// ---- the overlap family ---------------------------------------------------------------------------------------------------
const pairMetrics = (pct: number, coverage?: number) => ({
  'overlap.pairs': figure([{ a: 0, b: 1, pct, commonCompanies: 20 }], coverage === undefined ? {} : { coverage }),
  'overlap.funds': figure([{ index: 0, sourceKey: 's-a', label: 'Alpha Fund', weightPct: 15, passive: false }, { index: 1, sourceKey: 's-b', label: 'Beta Fund', weightPct: 10, passive: false }]),
});

describe('W-107a: the overlap family\'s neutral fact line (DIV-03)', () => {
  test('DIV-03 silent (27.36 below 35): the row carries DIV-03\'s own silent line (the ticket\'s exact output)', async () => {
    const x = await rowsOf(compose([DIV_03], pairMetrics(27.36)));
    const line = x.vm.notFired.find((n) => n.ruleId === 'DIV-03')!.line;
    assert.equal(line, 'DIV-03, silent: trigger not met; no pair of the 2 funds with a company list is at or above 35.00%; the number of holdings of funds without a company list is not available');
    // W-115a1 re-pin (D103 E4, D109, ticket check 19 amendment 6): the neutral line's words unchanged, printed as its own sentence (first letter upper-case), no rule id, no "silent: trigger not met", "(evaluated: ...)" or "Not built: <ids>"
    assert.equal(x.row('Overlap'), 'Overlap: no finding on the data supplied. No pair of the 2 funds with a company list is at or above 35.00%; the number of holdings of funds without a company list is not available. Some tests of this kind are not yet part of this review.');
  });
  test('a DIV-03 silent for another reason (coverage; DIV-03 has no coverage gate today, so the result is synthetic): its note is added as before, but NO neutral line on the slide; today\'s row', async () => {
    const c = withOutcomeNotes(composition([{ ruleId: 'CON-01' }], { notFired: [{ kind: 'silent', ruleId: 'DIV-03', reason: 'coverage of pairs is 0.4, below coverage_silent 0.5', status: 'PARTIAL COVERAGE' }] as never }), pairMetrics(27.36), null);
    const x = await rowsOf(c);
    const r = x.vm.notFired.find((n) => n.ruleId === 'DIV-03')!;
    assert.ok(r.reason.startsWith('coverage of pairs is 0.4, below coverage_silent 0.5; no pair of'), r.reason);
    // W-107a-fix (D76, revising D67): pin moved: the row ends at "(evaluated: ...)." and keeps its "Not built" tail
    // W-115a1 re-pin (ticket check 19 amendment 3, D109): a rule silent for coverage could not be assessed, never "did not fire";
    // no plain reason for DIV-03's coverage, so the fallback; still NO neutral line
    assert.equal(x.row('Overlap'), 'Overlap: could not be assessed on the data supplied. Some tests of this kind are not yet part of this review.');
    assert.ok(!x.row('Overlap')!.includes(NEUTRAL_NOT_BUILT));
  });
  test('CR-0036: the share and DIV-03 count the same pairs, whatever is ticked in section 4 (it replaces ticket check 8 amendment 6)', async () => {
    // three funds with a company list, pairs 27.36, 12.00 and 5.00; Alpha and Beta ticked in section 4
    const m = {
      'overlap.pairs': figure([{ a: 0, b: 1, pct: 27.36, commonCompanies: 20 }, { a: 0, b: 2, pct: 12, commonCompanies: 5 }, { a: 1, b: 2, pct: 5, commonCompanies: 2 }]),
      'overlap.funds': figure(['Alpha Fund', 'Beta Fund', 'Gamma Fund'].map((label, index) => ({ index, sourceKey: `s-${index}`, label, weightPct: 10, passive: false }))),
    };
    const x = await rowsOf(compose([DIV_03], m));
    // W-115a1 re-pin (D103 E4): the note alone, upper-case first letter
    assert.ok(x.row('Overlap')!.includes('No pair of the 3 funds with a company list is at or above 35.00%;'), x.row('Overlap'));
    assert.equal(c07OverlapShareSentence(c07OverlapHigh(overlapOf(27.36, 12, 5))), '0 of the 3 pairs share 35.00% or more.');
  });
  test('DIV-03 fired (41.20): the card, never the neutral line', async () => {
    const x = await rowsOf(compose([DIV_03], pairMetrics(41.2)));
    assert.ok(!x.rows.some((r) => r.includes('no pair of the')), x.rows.join(' | '));
    assert.ok(x.rows.some((r) => r.includes('share 41.20% of their holdings')), x.rows.join(' | '));
  });
});

// ---- the concentration family ---------------------------------------------------------------------------------------------
const housesM = (hs: Array<[string, number]>) => ({ 'amc.rows': figure(hs.map(([name, pct], i) => ({ key: `h${i}`, name, pct, kind: 'house' as const, breach: pct > 20 }))) });
/** The same houses as the engine gives them to the fund-house view-model (shares of a 100.00 Crore book). */
function amcOf(hs: Array<[string, number]>): AmcConcentration {
  return {
    book: present(100, 'money', PROV), bookHoldings: hs.length, capPct: 20, notGiven: null, breaches: hs.filter(([, p]) => p > 20).map((_h, i) => `h${i}`),
    houses: hs.map(([name, pct], i) => ({ key: `h${i}`, name, holdingIds: [`x${i}`], cr: present(pct, 'money', PROV), pct: present(pct, 'pct', PROV), breach: pct > 20 })),
    pctTotal: present(hs.reduce((a, [, p]) => a + p, 0), 'pct', PROV), excluded: [], outsideBook: { holdings: 0, cmv: present(0, 'money', PROV) },
  } as never;
}
const concRow = async (hs: Array<[string, number]>) => {
  const facts = c07Facts({ overview: standardVM(), scope: 'family', amc: buildAmcVM({ amc: amcOf(hs), holdings: [] }) });
  return rowsOf(compose([CON_01], housesM(hs), 'family', amcOf(hs)), facts);
};

describe('W-107a: the concentration family\'s neutral fact line (CON-01)', () => {
  test('House A 18.00, House B 12.50, cap 20: "the largest is House A at 18.00%", equal to the F9 note', async () => {
    const x = await concRow([['House A', 18], ['House B', 12.5]]);
    const row = x.row('Concentration')!;
    // W-115a1 re-pin (D103 E4, D109, ticket check 19 amendment 6): the neutral line's words unchanged, printed as its own sentence (first letter upper-case), no rule id, no "silent: trigger not met", "(evaluated: ...)" or "Not built: <ids>"
    assert.equal(row, 'Concentration: no finding on the data supplied. No fund house exceeds the cap; the largest is House A at 18.00%. Some tests of this kind are not yet part of this review.');
    assert.ok(x.notes.includes('Concentration: the largest fund house is House A, 18.00% of the mutual fund book.'), x.notes);
  });
  test('a house at exactly 20.00 is within the cap: silent, "House A at 20.00%"', async () => {
    const x = await concRow([['House A', 20], ['House B', 12.5]]);
    assert.ok(x.row('Concentration')!.includes('; the largest is House A at 20.00%.'), x.row('Concentration'));
  });
  test('19.996 prints "19.996%", as the F9 note and the fund-house table print it', async () => {
    const x = await concRow([['House A', 19.996], ['House B', 12.5]]);
    assert.ok(x.row('Concentration')!.includes('; the largest is House A at 19.996%.'), x.row('Concentration'));
    assert.ok(x.notes.includes('Concentration: the largest fund house is House A, 19.996% of the mutual fund book.'), x.notes);
  });
  test('a tie (18.00 and 18.00): the first house in the engine\'s order, as F9', async () => {
    const x = await concRow([['House B', 18], ['House A', 18]]);
    assert.ok(x.row('Concentration')!.includes('; the largest is House B at 18.00%.'), x.row('Concentration'));
    assert.ok(x.notes.includes('Concentration: the largest fund house is House B, 18.00% of the mutual fund book.'), x.notes);
  });
  test('a house above the cap: CON-01 fires, its card prints, no neutral line', async () => {
    const x = await concRow([['House A', 25], ['House B', 12.5]]);
    assert.ok(x.rows.some((r) => r.includes('House A runs 25.00% of the mutual fund book, past the 20% per-house cap.')), x.rows.join(' | '));
    assert.ok(!x.rows.some((r) => r.includes('no fund house exceeds the cap')));
  });
  test('a client scope: CON-01 is not tested there (family only): no neutral claim', async () => {
    const x = await rowsOf(compose([CON_01], housesM([['House A', 18]]), 'client:c1', amcOf([['House A', 18]])));
    const row = x.row('Concentration')!;
    // W-115a1 re-pin (D119 (2), (3)): the count in one voice, "run", no rule id
    assert.equal(row, 'Concentration: 1 test is run on the family only. Some tests of this kind are not yet part of this review.');
    assert.ok(!row.includes('no fund house exceeds'), row);
  });
  test('no house in amc.rows: no note (null)', () => {
    assert.equal(con01OutcomeNote(housesM([])), null);
  });
});

// ---- fund quality (D5) ----------------------------------------------------------------------------------------------------
const BENCH = 'Sample Total Return Index';
type F = { key: string; name: string; r: [number, number, number]; bm: [number, number, number] };
const fundRow = (f: F) => ({ key: f.key, name: f.name, category: 'Flexi Cap Fund', bench: BENCH, r1y: f.r[0], r3y: f.r[1], r5y: f.r[2], bm1y: f.bm[0], bm3y: f.bm[1], bm5y: f.bm[2] });
const AHEAD: [number, number, number] = [12, 14, 15];
const BM: [number, number, number] = [11, 13, 14];
const ALPHA: F = { key: 'a', name: 'Alpha Fund', r: AHEAD, bm: BM };
const BETA: F = { key: 'b', name: 'Beta Fund', r: AHEAD, bm: BM };
const GAMMA: F = { key: 'c', name: 'Gamma Fund', r: AHEAD, bm: BM };
const SHARES = [{ key: 'a', pct: 50 }, { key: 'b', pct: 30 }, { key: 'c', pct: 20 }];
const perfM = (funds: F[], shares: typeof SHARES | null = SHARES) => ({
  'perf.byFund.vsBenchmark': val(funds.map(fundRow)),
  'quants.fundShare': shares === null ? missing('quants.fundShare: a fund\'s share is not available') : val(shares),
});
// W-115a1 re-pin (D103 E4, D109, ticket check 19 amendment 6): the row head without "(evaluated: ...)", the line as its own
// sentence (words unchanged), "Some tests of this kind are not yet part of this review." for the ids not built (FQ_TAIL)
const FQ_HEAD = 'Fund quality: no finding on the data supplied.';
const FQ_TAIL = 'Some tests of this kind are not yet part of this review.';
const fqLine = (pct: string) => `No fund lags its benchmark on two or more readings; funds making up ${pct} of the mutual fund book could be compared with their benchmarks on at least one reading.`;

describe('W-107a: the fund-quality neutral fact line (D5 REVISED (R2, R3))', () => {
  test('the words are D5 REVISED\'s, in ONE constant, and the coverage clause ticket check 9 R1\'s', () => {
    assert.equal(PERF_06_NEUTRAL_TEXT, 'no fund lags its benchmark on two or more readings');
    assert.equal(perf06CoverageClause(85), 'funds making up 85.00% of the mutual fund book could be compared with their benchmarks on at least one reading');
  });
  test('shares 50/30/20, all compared, none lagging: the line with 100.00% (50 + 30 + 20)', async () => {
    const m = perfM([ALPHA, BETA, GAMMA]);
    assert.equal(perf06BookCoverage(m), 100);
    const x = await rowsOf(compose([PERF_06], m));
    assert.equal(x.row('Fund quality'), `${FQ_HEAD} ${fqLine('100.00%')} ${FQ_TAIL}`);
    // section 3 prints the same line (the view-model's)
    // the SCREEN keeps its technical line, unchanged (D102): the view-model's line is the deck's sentence behind its rule head
    assert.equal(`${x.vm.notFired.find((n) => n.ruleId === 'PERF-06')!.line}.`, `PERF-06, silent: trigger not met; n${fqLine('100.00%').slice(1)}`);
  });
  test('Gamma (20%) has no benchmark row: 80.00% (50 + 30)', async () => {
    const x = await rowsOf(compose([PERF_06], perfM([ALPHA, BETA])));
    assert.equal(x.row('Fund quality'), `${FQ_HEAD} ${fqLine('80.00%')} ${FQ_TAIL}`);
  });
  test('one fund lagging on 3Y only: PERF-06 fires (watch), the card row, no neutral line', async () => {
    const lag3: F = { ...ALPHA, r: [12, 12.5, 15] }; // 3Y 12.50 against 13.00: 0.50 pp, lagging
    assert.deepEqual(perfReadings(fundRow(lag3)).lagging, ['3Y']);
    const x = await rowsOf(compose([PERF_06], perfM([lag3, BETA, GAMMA])));
    assert.ok(!x.rows.some((r) => r.includes(PERF_06_NEUTRAL_TEXT)), x.rows.join(' | '));
    assert.ok(x.rows.some((r) => r.includes('Alpha Fund lags on the 3Y reading only, so it warrants continued monitoring.')), x.rows.join(' | '));
  });
  test('all three readings 0.05 pp behind ("in line" in the app\'s words, not lagging): silent, and the line prints and is true', async () => {
    const inLine: F = { ...ALPHA, r: [10.95, 12.95, 13.95] };
    assert.deepEqual(perfReadings(fundRow(inLine)), { lagging: [], inLine: ['1Y', '3Y', '5Y'] });
    const x = await rowsOf(compose([PERF_06], perfM([inLine, BETA, GAMMA])));
    assert.equal(x.row('Fund quality'), `${FQ_HEAD} ${fqLine('100.00%')} ${FQ_TAIL}`);
  });
  test('shares missing: no line; the row ends at "(evaluated: ...)." and keeps its "Not built" tail (D76, revising D67)', async () => {
    const m = perfM([ALPHA, BETA, GAMMA], null);
    assert.equal(perf06BookCoverage(m), null);
    const x = await rowsOf(compose([PERF_06], m));
    // pin moved (W-107a-fix, D76): was FQ_HEAD alone (D67's literal reading)
    assert.equal(x.row('Fund quality'), `${FQ_HEAD} ${FQ_TAIL}`);
  });
  test('no returns: PERF-06 not evaluated, the existing status line, no neutral line', async () => {
    const x = await rowsOf(compose([PERF_06], { 'perf.byFund.vsBenchmark': missing('perf.byFund.vsBenchmark: no fund has a tenor where both its return and its benchmark\'s are present') }));
    const row = x.row('Fund quality')!;
    // W-115a1 re-pin (D103: the allow-list row of perf.byFund.vsBenchmark NOT AVAILABLE)
    assert.equal(row, `Fund quality: could not be assessed: no fund could be compared with its benchmark on any reading. ${FQ_TAIL}`);
    assert.ok(!row.includes(PERF_06_NEUTRAL_TEXT), row);
  });
  test('PERF-06 silent beside PERF-07 not evaluated (ticket check 9, amendment 6): the line follows "Evaluated and did not fire"', async () => {
    const x = await rowsOf(compose([PERF_06, PERF_07], perfM([ALPHA, BETA, GAMMA])));
    const row = x.row('Fund quality')!;
    // W-115a1 re-pin (D109; ticket check 19 amendments 1, 6): PERF-07's missing input is not on the allow-list (the fallback);
    // PERF-06 counted, its line follows as its own sentence. Re-pin (W-156, D163 (4)(a)): the counted fallback carries its
    // count ("1 test"), so "1 other test" refers to it
    assert.equal(row, `Fund quality: 1 test could not be assessed on the data supplied. 1 other test found nothing. ${fqLine('100.00%')} ${FQ_TAIL}`);
  });
  test('client and adviser scopes: PERF-06 has no scope limit, each scope its own line', async () => {
    for (const k of ['client:c1', 'advisor:d1']) {
      const x = await rowsOf(compose([PERF_06], perfM([ALPHA, BETA])), c07Facts({ overview: standardVM(), scope: k.startsWith('client') ? 'client' : 'advisor' }));
      assert.equal(x.row('Fund quality'), `${FQ_HEAD} ${fqLine('80.00%')} ${FQ_TAIL}`, k);
    }
  });
  test('no Screener score or rank anywhere on the slide', async () => {
    const x = await rowsOf(compose([PERF_06], perfM([ALPHA, BETA, GAMMA])));
    assert.doesNotMatch(x.slide.shapes.map((o) => o.text).join(' | '), /screener|\bscore\b|\brank(?:ed|ing)?\b/i);
  });
});

describe('W-107a: the guard (ticket check 8 and 9, amendment 4): a neutral line only for "trigger not met"', () => {
  test('a CON-01 or PERF-06 silent for another reason gets no note; DIV-03 keeps its note as before', () => {
    const m = { ...housesM([['House A', 18]]), ...perfM([ALPHA]), ...pairMetrics(27.36) };
    const c = { notFired: ['CON-01', 'PERF-06', 'DIV-03'].map((ruleId) => ({ kind: 'silent', ruleId, reason: 'coverage of x is 0.1, below coverage_silent 0.5', status: 'PARTIAL COVERAGE' })) } as never as Composition;
    const out = withOutcomeNotes(c, m, amcOf([['House A', 18]])).notFired.map((r) => [r.ruleId, r.reason]);
    assert.deepEqual(out.slice(0, 2), [['CON-01', 'coverage of x is 0.1, below coverage_silent 0.5'], ['PERF-06', 'coverage of x is 0.1, below coverage_silent 0.5']]);
    assert.ok(out[2]![1]!.startsWith('coverage of x is 0.1, below coverage_silent 0.5; no pair of'), out[2]![1]);
    assert.ok(OUTCOME_NOTES['CON-01'] && OUTCOME_NOTES['PERF-06']);
  });
});

describe('W-107a: the room rule with the neutral lines (status rows are never cut)', () => {
  test('worst case: three silent families with their lines, PERF-07 not evaluated, F9 and F10 notes with the share: it renders', async () => {
    const hs: Array<[string, number]> = [['House A Synthetic Mutual Fund With A Long Name', 19.996], ['House B Synthetic Mutual Fund', 18]];
    const c = compose([DIV_03, CON_01, PERF_06, PERF_07], { ...pairMetrics(27.36), ...housesM(hs), ...perfM([ALPHA, BETA]) }, 'family', amcOf(hs));
    const ol = { pairs: [{ labelA: 'Alpha Fund', labelB: 'Beta Fund', figure: { display: { text: '27.36%', marker: null, footnoteStatus: null, negative: false }, notes: [] }, a: 0, b: 1 }], matrix: { fundIndexes: [0, 1] }, meta: { thresholdText: '0.00%' }, asOn: 'Company lists as on 30 Sep 2026' } as never;
    const facts = c07Facts({ overview: standardVM(), scope: 'family', amc: buildAmcVM({ amc: amcOf(hs), holdings: [] }), overlap: ol, overlapHigh: c07OverlapHigh(overlapOf(27.36, null, null)) });
    const x = await rowsOf(c, facts);
    assert.equal(x.inv.slides.length, 1);
    // W-115a1 re-pin (D103 E4): the note alone
    assert.ok(x.row('Overlap')!.includes('No pair of the 2 funds'), x.rows.join(' | '));
    assert.ok(x.row('Concentration')!.includes('the largest is House A Synthetic Mutual Fund With A Long Name at 19.996%.'), x.rows.join(' | '));
    // W-115a1 re-pin (D109; ticket check 19 amendment 6): the count in place of "Evaluated and did not fire: PERF-06."
    assert.ok(x.row('Fund quality')!.endsWith(`1 other test found nothing. ${fqLine('80.00%')} ${FQ_TAIL}`), x.rows.join(' | '));
    assert.ok(x.notes.includes('0 of the 1 pair shares 35.00% or more.'), x.notes);
    assertContentArea(x.slide);
  });
  // W-107b (decision D4, the Moderator's decision under the owner's delegation of 10 Dec 2026, he can overturn it; addendum D4
  // item 7): the same worst case with the longest top 10 note: partial coverage (the equity look-through notes) and company
  // lines all unranked, so "not available" (the engine's reason is not printed: D105). c07-list-room and c07-part-cut unchanged.
  test('worst case with the longest top 10 note (W-107b): it still renders on one slide inside the content area', async () => {
    const hs: Array<[string, number]> = [['House A Synthetic Mutual Fund With A Long Name', 19.996], ['House B Synthetic Mutual Fund', 18]];
    const c = compose([DIV_03, CON_01, PERF_06, PERF_07], { ...pairMetrics(27.36), ...housesM(hs), ...perfM([ALPHA, BETA]) }, 'family', amcOf(hs));
    const ol = { pairs: [{ labelA: 'Alpha Fund', labelB: 'Beta Fund', figure: { display: { text: '27.36%', marker: null, footnoteStatus: null, negative: false }, notes: [] }, a: 0, b: 1 }], matrix: { fundIndexes: [0, 1] }, meta: { thresholdText: '0.00%' }, asOn: 'Company lists as on 30 Sep 2026' } as never;
    const book = [bookRow({ name: 'Papa Flexi Cap Fund-Reg(G)', asset: 'Equity', mv: 9 * 1e6, folio: 'WB1', cat: 'Flexi Cap Fund' }), bookRow({ name: 'Tango Overseas Fund of Fund', asset: 'Equity', mv: 1e6, folio: 'WB2', cat: 'FoF' })];
    const review = reviewOf(book);
    const fam = lookthroughForReview(review, WORLD, { ratingMap: committedRatingMap(), amcCapPct: 20 }).scopes.find((s) => s.basis.scope.kind === 'family')!;
    const lines = [{ key: 'name:others', label: 'Others', pct: 30, marketCap: null },
      { key: 'name:short ltd.', label: 'Shorted Synthetic Steel Company Ltd.', pct: -5, marketCap: null }];
    const included = review.holdings.filter((h) => h.inclusion.status === 'included');
    const items = itemsOf(included, new Map(included.map((h) => [h.id, lookthroughOf(h, WORLD)] as const)))
      .map((it) => (it.lt.equity ? { ...it, lt: { ...it.lt, equity: { ...it.lt.equity, companies: lines } } } : it));
    const scope = { ...fam, equity: computeEquity(items, present(items.reduce((sum, it) => sum + it.cmv, 0), 'cr', PROV)) };
    const eq = equityVM(scope, { unit: 'crore', holdingLabel: () => 'Synthetic holding' } as never);
    assert.equal(eq.topTen.figure.value.kind, 'missing');
    const facts = c07Facts({ overview: standardVM(), scope: 'family', equity: eq, amc: buildAmcVM({ amc: amcOf(hs), holdings: [] }), overlap: ol, overlapHigh: c07OverlapHigh(overlapOf(27.36, null, null)) });
    const x = await rowsOf(c, facts);
    assert.equal(x.inv.slides.length, 1);
    assert.ok(x.notes.includes('The share of the 10 largest companies is not available.'), x.notes); // words: D113
    // W-107b-fix (D105 item 4): the engine's reason carries a working mark, so the slide stops at "is not available."
    assert.ok(!x.notes.includes('awaiting the owner'), x.notes);
    assert.ok(x.notes.includes('0 of the 1 pair shares 35.00% or more.'), x.notes);
    assert.ok(x.row('Fund quality')!.includes(fqLine('80.00%')), x.rows.join(' | '));
    assertContentArea(x.slide);
  });
});

// ---- W-107a-fix -----------------------------------------------------------------------------------------------------------
const CR = 1e7;
let fno = 0;
const mfRow = (amc: string, cr: number): BookRow => bookRow({ name: `Invented Equity Fund ${++fno}`, asset: 'Equity', amc, mv: Math.round(cr * CR), folio: `W${fno}` });
/** The engine's fund houses of a synthetic family book (cap 20). */
function realAmc(book: BookRow[]): AmcConcentration {
  const hs = reviewOf(book).holdings.filter((h) => h.inclusion.status === 'included');
  return computeAmc(hs, AMC_CAP_PCT, amcHouseNames(hs));
}
/** amc.rows as the adapter gives them (adapter.ts amcRows): the houses with the engine's verdict, then "House not given". */
const amcMetrics = (a: AmcConcentration) => ({
  'amc.rows': figure([
    ...a.houses.map((h) => ({ key: h.key, name: h.name, pct: (h.pct as { v: number }).v, kind: 'house' as const, breach: h.breach })),
    ...(a.notGiven ? [{ key: 'not-given', name: 'House not given', pct: (a.notGiven.pct as { v: number }).v, kind: 'not-given' as const }] : []),
  ]),
});
/** Section 2's sentence as the fund-house view-model gives it (the note the fund-house table prints). */
const unsafeNote = (a: AmcConcentration) => buildAmcVM({ amc: a, holdings: [] }).notes.find((n) => n.id === 'not-given-unsafe')?.text;
const SECTION_2_UNSAFE = 'A house could be above the cap if the funds with no fund house given belong to it.';
// W-115a1 re-pin (D103 E4, D109, ticket check 19 amendment 6): see FQ_HEAD
const CONC_HEAD = 'Concentration: no finding on the data supplied.';
/** The reviewer's family D2 with invented names: five houses at 11.00 Crore each and 45.00 Crore with no house, book 100.00. */
const D2 = (): BookRow[] => [...['Alder', 'Birch', 'Cedar', 'Dogwood', 'Elm'].map((h) => mfRow(`${h} Mutual Fund`, 11)), mfRow('', 45)];

describe('W-107a-fix D77: CON-01\'s neutral line only when the cap test is safe (the engine\'s capSafe)', () => {
  test('five houses at 11.00% and 45.00% with no house: 11 + 45 = 56 > 20, capSafe false: section 2\'s sentence, not "no fund house exceeds"', async () => {
    const a = realAmc(D2());
    assert.equal(a.notGiven?.capSafe, false);
    assert.equal(unsafeNote(a), SECTION_2_UNSAFE);
    const x = await rowsOf(compose([CON_01], amcMetrics(a), 'family', a));
    assert.equal(x.vm.notFired.find((n) => n.ruleId === 'CON-01')!.line, `CON-01, silent: trigger not met; ${SECTION_2_UNSAFE}`);
    assert.equal(x.row('Concentration'), `${CONC_HEAD} ${SECTION_2_UNSAFE} ${FQ_TAIL}`);
    assert.ok(!x.rows.some((r) => r.includes('no fund house exceeds')), x.rows.join(' | '));
  });
  test('the boundary: largest 11.00 + not given 9.00 = 20.00, exactly the cap, is not above it: capSafe true, the line prints', async () => {
    // eight houses at 11.00, one at 3.00, 9.00 not given: book 100.00
    const a = realAmc([...['Alder', 'Birch', 'Cedar', 'Dogwood', 'Elm', 'Fir', 'Gorse', 'Hazel'].map((h) => mfRow(`${h} Mutual Fund`, 11)), mfRow('Ivy Mutual Fund', 3), mfRow('', 9)]);
    assert.equal(a.notGiven?.capSafe, true);
    const x = await rowsOf(compose([CON_01], amcMetrics(a), 'family', a));
    assert.equal(x.row('Concentration'), `${CONC_HEAD} No fund house exceeds the cap; the largest is ${a.houses[0]!.name} at 11.00%. ${FQ_TAIL}`);
  });
  test('just past the boundary: 11.00 + 9.01 = 20.01 > 20: capSafe false, section 2\'s sentence', async () => {
    const a = realAmc([...['Alder', 'Birch', 'Cedar', 'Dogwood', 'Elm', 'Fir', 'Gorse', 'Hazel'].map((h) => mfRow(`${h} Mutual Fund`, 11)), mfRow('Ivy Mutual Fund', 2.99), mfRow('', 9.01)]);
    assert.equal(a.notGiven?.capSafe, false);
    const x = await rowsOf(compose([CON_01], amcMetrics(a), 'family', a));
    assert.equal(x.row('Concentration'), `${CONC_HEAD} ${SECTION_2_UNSAFE} ${FQ_TAIL}`);
  });
  test('without the engine\'s fund houses (null): no neutral line; the row keeps its tail', async () => {
    const x = await rowsOf(compose([CON_01], housesM([['House A', 18]]), 'family', null));
    assert.equal(x.row('Concentration'), `${CONC_HEAD} ${FQ_TAIL}`);
  });
  test('the real path (look-through, adapter, compositionFor): the reviewer\'s family D2 gives section 2\'s sentence in section 3\'s CON-01 line', () => {
    const review = reviewOf(D2());
    const lt = lookthroughForReview(review, WORLD, { ratingMap: committedRatingMap(), amcCapPct: 20 });
    const fam = lt.scopes.find((s) => s.basis.scope.kind === 'family')!;
    assert.equal(fam.amc.notGiven?.capSafe, false);
    const vm = observationsVM(compositionFor({ result: lt, error: null }, 'family', 'RO', '2026-09-30').composition, {});
    assert.equal(vm.notFired.find((n) => n.ruleId === 'CON-01')!.line, `CON-01, silent: trigger not met; ${SECTION_2_UNSAFE}`);
  });
});

describe('W-107a-fix D78: PERF-06\'s neutral line only at 50.00% of the mutual fund book or more (coverage_silent 0.50)', () => {
  const cov = (pct: number) => perfM([ALPHA], [{ key: 'a', pct }, { key: 'b', pct: 100 - pct }] as typeof SHARES);
  test('the floor is the rule bank\'s coverage_silent (thresholds.json 0.5, D-030)', () => {
    assert.equal(OBSERVATION_THRESHOLDS.values.coverage_silent, 0.5);
  });
  test('15.00% and 49.99%: no line; the rule\'s own result is unchanged (silent, "trigger not met"); the row keeps its tail', async () => {
    for (const p of [15, 49.99]) {
      assert.equal(perf06BookCoverage(cov(p)), p);
      assert.equal(perf06OutcomeNote(cov(p)), null);
      const x = await rowsOf(compose([PERF_06], cov(p)));
      const r = x.vm.notFired.find((n) => n.ruleId === 'PERF-06')!;
      assert.deepEqual([r.outcome, r.reason, r.line], ['silent', 'trigger not met', 'PERF-06, silent: trigger not met'], String(p));
      assert.equal(x.row('Fund quality'), `${FQ_HEAD} ${FQ_TAIL}`, String(p));
    }
  });
  test('50.00% and 70.00%: the line with its coverage', async () => {
    for (const [p, t] of [[50, '50.00%'], [70, '70.00%']] as const) {
      const x = await rowsOf(compose([PERF_06], cov(p)));
      assert.equal(x.row('Fund quality'), `${FQ_HEAD} ${fqLine(t)} ${FQ_TAIL}`, t);
    }
  });
  test('the reviewer\'s C2 (one fund of 15.00% compared, PERF-07 beside it): no "no fund lags" anywhere on the slide', async () => {
    const x = await rowsOf(compose([PERF_06, PERF_07], cov(15)));
    assert.ok(!x.rows.some((r) => r.includes(PERF_06_NEUTRAL_TEXT)), x.rows.join(' | '));
  });
});

describe('W-107a-fix D79: "1 of the N pairs shares"', () => {
  test('the reviewer\'s six pairs 100, 30, 25, 25, 20, 20: one at or above 35, the singular verb', () => {
    const P = [[0, 1, 100], [0, 2, 30], [0, 3, 25], [1, 2, 25], [1, 3, 20], [2, 3, 20]] as const;
    const r = { funds: [0, 1, 2, 3].map((index) => ({ index })), pairs: P.map(([a, b, v]) => ({ a, b, pct: present(v, 'pct', PROV), commonCompanies: 1 })), unavailable: null, notCovered: null } as never as OverlapResult;
    assert.equal(c07OverlapShareSentence(c07OverlapHigh(r)), '1 of the 6 pairs shares 35.00% or more.');
    // 0 and 2 or more keep "share"; the one-pair form is unchanged
    assert.equal(c07OverlapShareSentence({ high: 0, total: 6, thresholdText: '35.00%' }), '0 of the 6 pairs share 35.00% or more.');
    assert.equal(c07OverlapShareSentence({ high: 2, total: 6, thresholdText: '35.00%' }), '2 of the 6 pairs share 35.00% or more.');
    assert.equal(c07OverlapShareSentence({ high: 1, total: 1, thresholdText: '35.00%' }), '1 of the 1 pair shares 35.00% or more.');
  });
});
