// covers: W-115a1
// W-115a1: the deck's plain words (app/src/exports/pptx/deck-reasons.ts), one form at a time, by hand-built results, through
// renderC07 and renderC13. The Moderator's decisions D102, D103, D106, D109, D112 and D119 under the owner's delegation of
// 10 Dec 2026 (he can overturn each) and the binding amendments of ticket check 19. Synthetic names only.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateRules } from '../../../app/src/observations/framework.ts';
import { composeRun, type Composition, type NotFired } from '../../../app/src/observations/compose.ts';
import { CON_01 } from '../../../app/src/observations/rules/con-01.ts';
import { RULES } from '../../../app/src/observations/rules/index.ts';
import { OBSERVATION_THRESHOLDS } from '../../../app/src/observations/thresholds.ts';
import { NO_COMPANY_LISTED } from '../../../app/src/engine/lookthrough/equity.ts';
import { STATUS } from '../../../app/src/model/status.ts';
import { observationsVM } from '../../../app/src/views/observations-vm.ts';
import { c07Facts, C07_TOP10_PLAIN_REASONS, renderC07 } from '../../../app/src/exports/pptx/components/C-07-review-snapshot.ts';
import { renderC13 } from '../../../app/src/exports/pptx/components/C-13-observations-narrative.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import {
  couldNotBeAssessed, DECK_REASON_ROWS, deckDataQuality, deckLeftOutSentence, deckReasonOf, deckSetAsideSentences, deckWithheldSentence,
  didNotFire, noneFiredDeckReason, plainReasons, R_BOOK_TOTAL, R_FEWER_EQUITY_FUNDS, R_LOW_COVERAGE, R_NO_COMPANY_LIST, R_NO_COMPARE, R_NO_EQUITY,
  R_NO_MF, TOP10_PLAIN_REASONS, DECK_NO_MF, DECK_NO_COMPANY_LIST, DECK_FEWER_EQUITY_FUNDS,
} from '../../../app/src/exports/pptx/deck-reasons.ts';
import { figure } from '../../helpers/observation-example-rule.ts';
import { deckOf, MARKER } from './sheet-deck.ts';
import { standardVM } from './sample-vm.ts';
import { composition, editOf, vmOf } from './obs-sample.ts';
import { scanTexts } from '../../helpers/deck-engine-text-scan.ts';

const opts = { logo: null, measure: cambria, previewMarker: MARKER, scopeLabel: 'Family', asOnText: '30 Sep 2026' };
const NA = STATUS.NOT_AVAILABLE, NAP = STATUS.NOT_APPLICABLE;
const ne = (ruleId: string, missing: Array<[string, string, string]>): NotFired => ({ kind: 'not-evaluated', ruleId, ruleVersion: 1, missing: missing.map(([path, status, reason]) => ({ key: 'k', path, status, reason })), reason: 'not evaluated: ...' } as never);
const silent = (ruleId: string, status: string, reason: string): NotFired => ({ kind: 'silent', ruleId, ruleVersion: 1, status, reason } as never);
const facts = () => c07Facts({ overview: standardVM(), scope: 'family' });
const rowsOf = async (c: Composition, extra: object = {}) => {
  const { inv } = await deckOf((pptx) => renderC07(pptx, { vm: vmOf(c), composition: c, facts: facts(), rules: RULES, ...extra }, opts));
  const s = inv.slides[0]!;
  return { s, rows: s.shapes.filter((o) => /^C-07 attention \d$/.test(o.name)).map((o) => o.text), notes: s.shapes.filter((o) => o.name === 'chrome footnote' || o.name === 'C-07 notes').map((o) => o.text).join(' ') };
};

describe('W-115a1: the allow-list (D112: one list, compared exactly)', () => {
  test('each row gives its decided clause; a pair with producers of another meaning compares the exact reason', () => {
    assert.equal(deckReasonOf('perf.byFund.vsBenchmark', NA, 'perf.byFund.vsBenchmark: no fund has a tenor where both ...'), R_NO_COMPARE);
    for (const p of ['perf.byFund', 'perf.byFund.vsBenchmark', 'quants.fundShare', 'amc.rows']) assert.equal(deckReasonOf(p, NAP, 'anything'), DECK_NO_MF, p);
    assert.equal(deckReasonOf('amc.top2Pct', NAP, 'the mutual-fund book of the scope has no positive market value'), DECK_NO_MF);
    assert.equal(deckReasonOf('amc.top2Pct', NAP, 'the mutual-fund book of the scope names no fund house'), null, 'amc.ts:141 means something else');
    assert.equal(deckReasonOf('quants.fundShare', STATUS.INVALID_SOURCE, 'x'), R_BOOK_TOTAL);
    assert.equal(deckReasonOf('overlap.pairs', NA, R_NO_COMPANY_LIST), DECK_NO_COMPANY_LIST);
    assert.equal(deckReasonOf('overlap.funds', NA, 'OverlapResult.funds, a fund\'s weight: missing'), null);
    assert.equal(deckReasonOf('overlap.pairs', NAP, R_FEWER_EQUITY_FUNDS), DECK_FEWER_EQUITY_FUNDS);
    assert.equal(deckReasonOf('overlap.pairs', NAP, 'the scope has no included holding'), null);
    assert.equal(deckReasonOf('perf.byFund.vsBenchmark', STATUS.NOT_COMPARABLE, 'x'), null);
    assert.equal(deckReasonOf('lookthrough.equity.companies', NA, 'x'), null, 'no equity path for the rules: the scope\'s exposure decides');
  });
  test('the top-10 note reads the same list: its row for the top-10 path, still exactly the engine\'s "no company listed"', () => {
    assert.deepEqual(TOP10_PLAIN_REASONS, [NO_COMPANY_LISTED]);
    assert.equal(C07_TOP10_PLAIN_REASONS, TOP10_PLAIN_REASONS);
    assert.ok(DECK_REASON_ROWS.some((r) => r.paths.includes('lookthrough.equity.top10Pct') && r.reason === NO_COMPANY_LISTED));
  });
});

describe('W-115a1: plain reasons of a rule and the family lead (ticket check 19 amendments 1, 3; D103, D109)', () => {
  test('several missing inputs, each distinct clause once; equity only from the scope\'s exposure', () => {
    const con02 = ne('CON-02', [['amc.rows', NAP, 'a'], ['amc.top2Pct', NAP, 'the mutual-fund book of the scope has no positive market value']]);
    const con04 = ne('CON-04', [['lookthrough.equity.top10Pct', NA, 'b'], ['lookthrough.equity.companies', NA, 'c']]);
    assert.deepEqual(plainReasons(con02, {}), [DECK_NO_MF]);
    assert.equal(plainReasons(con04, {}), null);
    assert.deepEqual(plainReasons(con04, { equityLookedThrough: false }), [R_NO_EQUITY]);
    assert.equal(plainReasons(con04, { equityLookedThrough: true }), null);
    assert.equal(couldNotBeAssessed('Concentration', [con02, con04], { equityLookedThrough: false }), `Concentration: could not be assessed: ${DECK_NO_MF}; ${R_NO_EQUITY}.`);
    // one rule without a plain reason: the whole-family fallback (D119 (6)), never a partial list
    assert.equal(couldNotBeAssessed('Concentration', [con02, con04], {}), 'Concentration: could not be assessed on the data supplied.');
    const p6 = ne('PERF-06', [['perf.byFund.vsBenchmark', NAP, 'x']]), p7 = ne('PERF-07', [['perf.byFund', NAP, 'y'], ['quants.fundShare', NAP, 'z']]);
    assert.equal(couldNotBeAssessed('Fund quality', [p6, p7], {}), `Fund quality: could not be assessed: ${DECK_NO_MF}.`);
  });
  test('silent for coverage or stale data is not "did not fire"; coverage of the equity look-through has its clause', () => {
    const cov = silent('CON-04', STATUS.PARTIAL, 'coverage of top10Pct is 0.3, below coverage_silent 0.5');
    assert.equal(didNotFire(cov), false);
    assert.deepEqual(plainReasons(cov, {}), [R_LOW_COVERAGE]);
    assert.equal(plainReasons(silent('PERF-10', STATUS.PARTIAL, 'coverage of de is 0.3, below coverage_silent 0.5'), {}), null, 'PERF-10 gates returns, not equity');
    const stale = silent('CON-01', STATUS.STALE, 'input houses is stale, as on 2025-01-02: 600 days before the review, beyond stale_days 90');
    assert.equal(didNotFire(stale), false);
    assert.equal(plainReasons(stale, {}), null);
    assert.equal(didNotFire(silent('CON-04', STATUS.PARTIAL, 'trigger not met')), true, 'evaluated below coverage_qualify: did not fire');
    assert.equal(didNotFire(silent('DIV-03', 'OK', 'trigger not met; no pair ...')), true);
  });
});

describe('W-115a1: E8, the deck form of the empty Observations reason (ticket check 19 amendment 4; D109; D119 (1), (2))', () => {
  const nf = [ne('CON-02', [['amc.rows', NAP, 'a']]), silent('CON-04', STATUS.PARTIAL, 'coverage of top10Pct is 0.3, below coverage_silent 0.5'), silent('PERF-07', 'OK', 'trigger not met'), ne('CON-01', [['amc.rows', NAP, 'a']])];
  test('nothing hidden; counts with zero parts dropped; coverage-silent counted as could not be assessed; "run" on the family only', () => {
    assert.equal(noneFiredDeckReason({ notFired: nf, suppressed: [] }, new Set(['CON-01'])), 'No finding for this portfolio; of the 4 tests, 2 could not be assessed on the data supplied, 1 found nothing and 1 is run on the family only');
    assert.equal(noneFiredDeckReason({ notFired: nf.slice(0, 2), suppressed: [] }, new Set()), 'No finding for this portfolio; of the 2 tests, 2 could not be assessed on the data supplied');
    assert.equal(noneFiredDeckReason({ notFired: [silent('PERF-07', 'OK', 'trigger not met')], suppressed: [] }, new Set()), null, 'the picker\'s own sentence stays');
  });
  test('hidden findings lead, singular and plural', () => {
    const one = composition([], { suppressed: [composition([{ ruleId: 'CON-04' }]).shown[0]!] });
    assert.equal(noneFiredDeckReason({ notFired: nf.slice(2, 3), suppressed: one.suppressed }, new Set()), '1 finding; its text is not in this deck; of the 1 other test, 1 found nothing');
    const two = composition([{ ruleId: 'CON-04' }, { ruleId: 'CON-06' }]).shown;
    assert.equal(noneFiredDeckReason({ notFired: nf.slice(0, 1), suppressed: two }, new Set()), '2 findings; their texts are not in this deck; of the 1 other test, 1 could not be assessed on the data supplied');
  });
});

describe('W-115a1: E6, the data-quality line (D103; ticket check 19 amendments 7, 8; D119 (5))', () => {
  // the view-model's statusNotes are the observation's own notes, then the rule's card notes (observations-vm.ts card())
  const dq = (ruleId: string, status: string, notes: string[] = [], card: string[] = []) => deckDataQuality({ ruleId, dataQuality: { status, notes } } as never, [...notes, ...card]);
  test('OK prints nothing; not OK the plain status; stale with the house date or without one; card notes without the id head', () => {
    assert.equal(dq('CON-01', 'OK', ['optional input shares not used: x (NOT AVAILABLE IN SUPPLIED DATA)']), '');
    assert.equal(dq('CON-04', STATUS.PARTIAL, ['coverage of top10Pct is 0.65, below coverage_qualify 0.8']), 'Data quality: partial coverage.');
    assert.equal(dq('CON-01', STATUS.STALE, ['input houses is stale, as on 2026-10-02']), 'Data quality: stale data, as on 2 Oct 2026.');
    assert.equal(dq('CON-01', STATUS.STALE, ['input somethingElse is stale, as on 2026-10-02']), 'Data quality: some of the data is out of date.');
    assert.equal(dq('DIV-09', 'OK', ['optional input x not used: y (NOT APPLICABLE)'], ['Basis: the category index.', 'DIV-09 on this scope: the sleeve holds 40.00%.']), 'Basis: the category index. The sleeve holds 40.00%.');
    assert.equal(dq('CON-01', STATUS.INVALID_SOURCE), 'Data quality: invalid source data.');
  });
});

describe('W-115a1: E7, E12 and the code-only forms through renderC07 and renderC13', () => {
  test('E7: a threshold table lacking a key: the rule is an error; the slide prints the fallback, no table words, no key', async () => {
    const values = { ...OBSERVATION_THRESHOLDS.values } as Record<string, number>;
    delete values.amc_cap_pct;
    const table = { ...OBSERVATION_THRESHOLDS, version: 99, values } as never;
    const metrics = { 'amc.rows': figure([{ key: 'h0', name: 'House A', pct: 18, kind: 'house' as const, breach: false }]) };
    const c = composeRun(evaluateRules([CON_01], { scopeKey: 'family', mode: 'RO', asOf: '2026-10-31', metrics } as never, table), [CON_01]);
    assert.equal(c.notFired.find((r) => r.ruleId === 'CON-01')!.kind, 'error');
    assert.match(observationsVM(c, {}, [CON_01]).notFired[0]!.line, /threshold table \(version 99\) has no value for amc_cap_pct/, 'the screen keeps the engine line');
    const { rows, s } = await rowsOf(c);
    const row = rows.find((r) => r.startsWith('Concentration'))!;
    assert.equal(row, 'Concentration: could not be assessed on the data supplied. Some tests of this kind are not yet part of this review.');
    assert.deepEqual(scanTexts(s.shapes.map((x) => ({ part: 'slide', slide: 1, c14: false, text: x.text }))).hits, []);
  });
  test('E12: a stale edit, a text failing the deck lint, a positive under "What is working": no rule id anywhere on C-07 or C-13', async () => {
    // the fixture's own texts name no rule (obs-sample's default text does), so any id found is the slide's
    const c = composition([{ ruleId: 'CON-05', severity: 'positive', text: 'A synthetic positive finding.' }, { ruleId: 'CON-01', text: 'A synthetic house finding.' }, { ruleId: 'PERF-06', driver: 'return', text: 'A fund lags \u2014 a dash the deck lint refuses.' }, { ruleId: 'DIV-03', text: 'A synthetic overlap finding.' }]);
    const vm = vmOf(c, [editOf(c, 1, 'An edit on figures since changed.', true)]);
    const { inv } = await deckOf((pptx) => renderC07(pptx, { vm, composition: c, facts: facts(), rules: RULES }, opts));
    const s = inv.slides[0]!;
    const all = s.shapes.map((x) => x.text).join(' | ');
    assert.ok(all.includes('1 analyst edit was set aside: evidence changed; the generated text is printed.'), all);
    assert.ok(all.includes('Fund quality: 1 finding; its text is left out (its text not ready to print).'), all);
    assert.ok(all.includes('1 finding is left out of this slide: 1 with its text not ready to print.'), all); // W-115d1b re-pin (amendment 6)
    assert.doesNotMatch(all, /\b[A-Z]{2,5}-\d{2}\b|deck text lint|default awaiting/, all);
    const c13 = await deckOf((pptx) => renderC13(pptx, vm, { ...opts, composition: c }));
    const t13 = c13.inv.slides.map((x) => x.shapes.map((y) => y.text).join(' | ')).join(' || ');
    assert.ok(t13.includes('1 analyst edit was set aside: evidence changed; the generated text is printed.'), t13);
    // W-115d1a re-pin (the Moderator's decision D151 under the owner's delegation of 10 Dec 2026; ticket check 27 amendment 2): C-13's count ends "its full text is not in this deck"
    assert.ok(t13.includes('1 finding is left out of this slide: 1 with its text not ready to print; its full text is not in this deck.'), t13);
    assert.doesNotMatch(t13, /\b[A-Z]{2,5}-\d{2}\b|deck text lint|default awaiting/, t13);
    // the positive under "What is working" and its family row
    const p = composition([{ ruleId: 'CON-05', severity: 'positive' }, { ruleId: 'PERF-06', driver: 'return' }]);
    const { rows } = await rowsOf(p);
    assert.ok(rows.includes('Concentration: 1 finding; it is under "What is working".'), rows.join(' | '));
  });
  test('R1, R2 and the left-out count, deck forms (D106; D119 (4))', () => {
    assert.deepEqual(deckSetAsideSentences([{ kind: 'lint' }, { kind: 'lint' }, { kind: 'stale' }]), ['1 analyst edit was set aside: evidence changed; the generated text is printed.', '2 analyst edits were set aside: their texts are not ready to print; the generated texts are printed.']);
    assert.deepEqual(deckSetAsideSentences([{ kind: 'lint' }]), ['1 analyst edit was set aside: its text is not ready to print; the generated text is printed.']);
    assert.equal(deckWithheldSentence(0), null);
    assert.equal(deckWithheldSentence(2), 'Parts of 2 findings on this slide are withheld; the other parts are printed.');
    assert.equal(deckLeftOutSentence([{ ruleId: 'PERF-06', reason: 'no text' }, { ruleId: 'CON-01', reason: 'its text does not pass the deck text lint' }], 'this slide'), '2 findings are left out of this slide: 1 with no text; 1 with its text not ready to print.');
  });
  test('the C-07 hidden row and family rows hold no engine text (hand composition)', async () => {
    const c = composition([{ ruleId: 'PERF-06', driver: 'return', text: 'A synthetic fund finding.' }], {
      suppressed: [{ ...composition([{ ruleId: 'CON-04' }]).shown[0]!, text: null, suppressedReason: 'gate failed: the diagnosis part needs the fill s2, which is not available' }, { ...composition([{ ruleId: 'CON-06' }]).shown[0]!, text: null, suppressedReason: 'suppressed by CON-04 (one rule, one sentence family)' }],
      notFired: [ne('DIV-03', [['overlap.pairs', NA, R_NO_COMPANY_LIST], ['overlap.funds', NA, R_NO_COMPANY_LIST]])],
    });
    const { rows, s } = await rowsOf(c);
    assert.ok(rows.includes('Concentration: 2 findings; their texts are not in this deck.'), rows.join(' | '));
    assert.ok(rows.includes(`Overlap: could not be assessed: ${DECK_NO_COMPANY_LIST}. Some tests of this kind are not yet part of this review.`), rows.join(' | '));
    assert.deepEqual(scanTexts(s.shapes.map((x) => ({ part: 'slide', slide: 1, c14: false, text: x.text }))).hits, []);
  });
});
