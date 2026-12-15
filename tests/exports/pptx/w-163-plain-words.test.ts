// covers: KI-487 (the W163 wording piece, D189 and D191)
// W-163 (the Moderator's decision D189 (2) under the owner's delegation of 10 Dec 2026; he can overturn it): the plainer words of
// the client slides (U1 to U9) and the permanent scan's forms for the words they retire. The screen and the workbook keep their
// words: each deck form is tested beside the screen's, which stays as it was.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { ASSERTED_W163, HONEST_PHRASES, scanTexts, type ScanText } from '../../helpers/deck-engine-text-scan.ts';
import { C07_WORDS, c07Facts, c07NoPairText, c07PairOf } from '../../../app/src/exports/pptx/components/C-07-review-snapshot.ts';
import { C17_LEGEND_LEAD, C17_MATRIX_LABEL } from '../../../app/src/exports/pptx/components/C-17-overlap-matrix.ts';
import { C24_SOURCE_BASE, C24_SOURCE_IRR, C24_SOURCE_MIXED, C24_SOURCE_MIXED_REFUSED } from '../../../app/src/exports/pptx/components/C-24-fund-irr.ts';
import {
  DECK_FEWER_EQUITY_FUNDS, DECK_NO_COMPANY_LIST, DECK_NO_COMPANY_LISTED, DECK_NO_MF, deckPlainReason, deckReasonOf, noneFiredDeckReason, R_FEWER_EQUITY_FUNDS,
  R_LOW_COVERAGE, R_NO_COMPANY_LIST, R_NO_EQUITY, R_NO_MF, top10PlainReason,
} from '../../../app/src/exports/pptx/deck-reasons.ts';
import { NO_COMPANY_LISTED } from '../../../app/src/engine/lookthrough/equity.ts';
import { STATUS } from '../../../app/src/model/status.ts';
import { CAP_SENTENCE, CAP_SENTENCE_DECK, deckCapSentence } from '../../../app/src/views/amc.ts';
import { overlapCountSentence } from '../../../app/src/views/overlap.ts';
import { LT_DEBT_AVERAGE_BASIS, LT_DEBT_AVERAGE_BASIS_DECK, LT_DECK_REASONS, topThreeLabel } from '../../../app/src/views/lookthrough.ts';
import { deckOverviewNotes } from '../../../app/src/views/notes.ts';
import { buildHoldingsVM, irrHookFrom, XIRR_CAPTION, XIRR_CAPTION_DECK } from '../../../app/src/views/holdings.ts';
import { holdingsWithoutFlowsText, refusedJoinsText } from '../../../app/src/views/returns.ts';
import { fundWeightsLine } from '../../../app/src/observations/rules/div-03.ts';
import { returnsForReview } from '../../../app/src/engine/returns/review-returns.ts';
import { missing } from '../../../app/src/engine/value.ts';
import { fixtureById, nodeWiring, reviewOf } from '../../helpers/node-wiring.ts';
import { irrFixtures } from '../../fixtures/make-irr-files.ts';
import { sampleReview } from '../../helpers/sample-review.ts';
import { standardVM } from './sample-vm.ts';
import { bookRow, committedRatingMap } from '../../helpers/lookthrough.ts';
import { reviewOf as ltReviewOf, WORLD } from '../../helpers/lookthrough-world.ts';
import { lookthroughForReview } from '../../../app/src/engine/lookthrough/review-lookthrough.ts';
import { debtVM, equityVM } from '../../../app/src/views/lookthrough.ts';
import { standardSheets, toWorkbook } from '../../fixtures/make-irr-files.ts';
import { loadSheetJS } from '../../helpers/sheetjs.ts';

const textsOf = (s: string): ScanText[] => [
  { part: 'ppt/slides/slide4.xml', slide: 4, c14: false, text: s },
  { part: 'ppt/notesSlides/notesSlide4.xml', slide: 4, c14: false, text: s },
];
const formsOf = (s: string, names: readonly string[] = []): string[] => scanTexts(textsOf(s), names).hits.filter((h) => ASSERTED_W163.some((f) => f.id === h.form)).map((h) => h.form);

/** Each W-163 form with strings it must catch (the old slide words) and honest phrases it must not raise. */
const CASES: Readonly<Record<string, { must: readonly string[]; honest: readonly string[] }>> = {
  'holdings sheet': { must: ["Dev Nair: the totals of the client's holdings sheet.", "the client's holdings sheet has no total row"], honest: ["Dev Nair: the totals of the client's holdings.", 'the Holdings slide'] },
  'base file': { must: ["each holding's row is the base file's figure", 'as given in the base file.'], honest: ["the portfolio file's figure", 'the database file'] },
  'IRR file': { must: ["computed from the IRR file's transactions", 'Grand Total: XIRR and BMXIRR from the IRR file are blank.'], honest: ['the transactions file', 'XIRR files'] },
  BMXIRR: { must: ['XIRR and BMXIRR: each holding', 'Debt: BMXIRR from the IRR file is blank.', '2 without BMXIRR (40.00%).'], honest: ['BMXIRR %', 'XIRR and benchmark XIRR (BMXIRR): each holding', 'benchmark XIRR'] },
  'Asset Name': { must: ['Unknown: holdings whose Asset Name is blank.'], honest: ['Unknown: holdings whose asset class is blank.', 'Asset Class'] },
  'selected funds': { must: ['Overlap of the selected funds', 'of the selected funds at or above 0.00%', '1 of 1 pair among the 2 selected funds is at or above 20.00%'], honest: ['Overlap of these funds', 'among these 3 funds'] },
  'Fills of': { must: ['Fills of this slide:'], honest: ['Colours on this slide:', 'refills of'] },
  scope: { must: ['this scope has no equity looked through', "of the scope's market value", 'No finding for this scope; of the 10 tests', 'the scope has one', 'SCOPE'], honest: ['this portfolio has no equity looked through', 'Microscope Ltd.', 'Telescopic Industries Ltd.'] },
};

describe('W-163: the permanent scan gains the retired words (D189)', () => {
  test('each form catches every string of its must-catch list on a slide AND on its notes page; no honest phrase raises it', () => {
    assert.deepEqual(ASSERTED_W163.map((f) => f.id).sort(), Object.keys(CASES).sort());
    for (const [id, c] of Object.entries(CASES)) {
      for (const m of c.must) {
        const hits = scanTexts(textsOf(m)).hits.filter((h) => h.form === id);
        assert.deepEqual([...new Set(hits.map((h) => h.part))].length, 2, `${id} misses "${m}"`);
      }
      for (const h of c.honest) assert.deepEqual(formsOf(h), [], `${id} raises "${h}"`);
    }
    assert.deepEqual(HONEST_PHRASES.flatMap((s) => formsOf(s).map((f) => `${f}: ${s}`)), []);
  });

  test('"scope" inside a holding name of the review is a name, not a hit; the header "BMXIRR %" is legal, a bare BMXIRR is not', () => {
    assert.deepEqual(formsOf('Orion Scope Fund-Reg(G) 12.00%', ['Orion Scope Fund-Reg(G)']), []);
    assert.deepEqual(formsOf('Orion Scope Fund-Reg(G) 12.00%'), ['scope', 'scope']);
    assert.deepEqual(formsOf('BMXIRR %'), []);
    assert.deepEqual(formsOf('BMXIRR'), ['BMXIRR', 'BMXIRR']);
  });
});

describe('W-163: the decided words, each beside the screen\'s', () => {
  test('U1, U3, U8: the Review Snapshot\'s own words', () => {
    assert.equal(C07_WORDS.totals, "the totals of the client's holdings.");
    assert.equal(C07_WORDS.noTotal, "the client's holdings have no total");
    assert.equal(C07_WORDS.noEquity, 'this portfolio has no equity looked through');
    assert.equal(R_NO_EQUITY, C07_WORDS.noEquity);
    assert.equal(C07_WORDS.noHouse, 'this portfolio has no fund house share');
    assert.equal(C07_WORDS.noOverlap, 'the overlap of this portfolio is not available');
    assert.equal(c07NoPairText('99.00%'), 'no pair of these funds is at or above 99.00%');
  });

  test('U2: "of the selected funds at or above 0.00%" goes at a threshold of 0; otherwise "of these funds"', () => {
    assert.equal(c07PairOf(0, '0.00%'), '');
    assert.equal(c07PairOf(20, '20.00%'), ', of these funds at or above 20.00%');
    const vm = { counts: { pairsAmongSelected: 3, pairsShown: 1, selected: 3 }, meta: { thresholdPct: 45, thresholdText: '45.00%' } } as never;
    assert.equal(overlapCountSentence(vm), '1 of 3 pairs among the 3 selected funds is at or above 45.00%');
    assert.equal(overlapCountSentence(vm, true), '1 of 3 pairs among these 3 funds is at or above 45.00%');
    // D191 (2): at a threshold of 0 the slide says how many pairs the funds form; the screen keeps its sentence
    const zero = (k: number, n: number) => ({ counts: { pairsAmongSelected: n, pairsShown: n, selected: k }, meta: { thresholdPct: 0, thresholdText: '0.00%' } }) as never;
    assert.equal(overlapCountSentence(zero(2, 1), true), 'The 2 funds form 1 pair');
    assert.equal(overlapCountSentence(zero(3, 3), true), 'The 3 funds form 3 pairs');
    assert.equal(overlapCountSentence(zero(3, 3)), '3 of 3 pairs among the 3 selected funds are at or above 0.00%');
    assert.equal(C17_MATRIX_LABEL, 'Overlap of these funds');
  });

  test('U4: no "largest fund house" sentence when its share is missing; the cap sentence stays (deck form)', () => {
    const dash = { text: '—', marker: null, footnoteStatus: STATUS.NOT_APPLICABLE, negative: false };
    const value = missing(STATUS.NOT_APPLICABLE, 'the mutual-fund book of the scope has no positive market value');
    const amc = { rows: [{ kind: 'house', name: 'Orion Invented Mutual Fund', pct: { key: 'k', value, shown: value, display: dash, notes: [] } }], capSentence: CAP_SENTENCE.noBook, notes: [], excluded: [] };
    const notes = c07Facts({ overview: standardVM(), scope: 'family', amc: amc as never }).notes;
    assert.ok(!notes.some((n) => n.includes('largest fund house')), notes.join(' | '));
    assert.ok(notes.includes(CAP_SENTENCE_DECK.noBook), notes.join(' | '));
    const shown = { ...amc, rows: [{ ...amc.rows[0]!, pct: { key: 'k', value: { kind: 'value', v: 40, unit: 'pct', prov: { sources: [], method: 'm' } }, shown: null, display: { ...dash, text: '40.00%', footnoteStatus: null }, notes: [] } }], capSentence: CAP_SENTENCE.familyOnly };
    const n2 = c07Facts({ overview: standardVM(), scope: 'family', amc: shown as never }).notes;
    assert.ok(n2.includes(`Concentration: the largest fund house is Orion Invented Mutual Fund, 40.00% of the mutual fund book. ${CAP_SENTENCE_DECK.familyOnly}`), n2.join(' | '));
  });

  test('U8: the cap sentences, the reasons, the fund weights, the sector label, the debt basis and the look-through reasons', () => {
    assert.equal(deckCapSentence(CAP_SENTENCE.familyOnly), 'The fund-house cap is tested on the family only: this portfolio shows shares with no cap test.');
    assert.equal(deckCapSentence(CAP_SENTENCE.noBook), 'The fund-house cap could not be tested: the mutual-fund book of this portfolio has no positive value.');
    assert.equal(deckCapSentence('No fund house is above the 20.00% cap.'), 'No fund house is above the 20.00% cap.');
    assert.equal(R_NO_MF, 'this scope holds no mutual fund of positive value', 'the screen keeps its words (views/quants-vm.ts)');
    assert.equal(deckReasonOf('amc.rows', STATUS.NOT_APPLICABLE, 'x'), DECK_NO_MF);
    assert.equal(deckReasonOf('overlap.pairs', STATUS.NOT_AVAILABLE, R_NO_COMPANY_LIST), DECK_NO_COMPANY_LIST);
    assert.equal(deckReasonOf('overlap.pairs', STATUS.NOT_APPLICABLE, R_FEWER_EQUITY_FUNDS), DECK_FEWER_EQUITY_FUNDS);
    assert.equal(deckPlainReason(R_NO_COMPANY_LIST), 'fewer than two funds of the portfolio have a company list');
    assert.equal(deckPlainReason(R_FEWER_EQUITY_FUNDS), 'the portfolio holds fewer than two funds with equity');
    assert.equal(deckPlainReason('anything else'), 'anything else');
    assert.equal(top10PlainReason(NO_COMPANY_LISTED), DECK_NO_COMPANY_LISTED);
    assert.equal(R_LOW_COVERAGE, "too little of the portfolio's equity is looked through");
    assert.match(noneFiredDeckReason({ notFired: [{ ruleId: 'A', outcome: 'not-evaluated', missing: [], message: '' }], suppressed: [] } as never, new Set()) ?? '', /^No finding for this portfolio;/);
    const f = { label: 'Alpha Fund', weightPct: 12.5 } as never;
    assert.equal(fundWeightsLine(f, f, 'deck'), "Fund weights: Alpha Fund 12.50%, Alpha Fund 12.50% of the portfolio's market value.");
    assert.equal(fundWeightsLine(f, f, 'card'), "Fund weights: Alpha Fund 12.50%, Alpha Fund 12.50% of the scope's market value (the base a default awaiting the owner).");
    assert.equal(topThreeLabel(1, 0, ['Bank'], true), 'The one sector (Bank; the portfolio has one)');
    assert.equal(topThreeLabel(1, 0, ['Bank']), 'The one sector (Bank; the scope has one)');
    assert.equal(topThreeLabel(2, 1, [], true), 'The two sectors together (only two sector lines of the portfolio are ranked)');
    assert.equal(topThreeLabel(0, 0, [], true), 'Top sectors (the portfolio has no sector line)');
    assert.equal(LT_DEBT_AVERAGE_BASIS_DECK, LT_DEBT_AVERAGE_BASIS.replace("the scope's", "the portfolio's"));
    for (const [engine, deck] of Object.entries(LT_DECK_REASONS)) {
      assert.match(engine, /\bscope\b/);
      assert.deepEqual(formsOf(deck), [], deck);
      assert.equal(deck, engine.replace(/\bscope\b/, 'portfolio'));
    }
  });

  test('U5, U7: the holdings table\'s caption and blank notes; the Unknown note (deck form by id)', () => {
    assert.equal(XIRR_CAPTION_DECK.base, "XIRR and benchmark XIRR (BMXIRR): each holding's row is the portfolio file's figure; the asset, product and Grand Total rows are the portfolio file's figures, weighted by market value.");
    for (const k of ['base', 'irr', 'mixed'] as const) assert.deepEqual(formsOf(XIRR_CAPTION_DECK[k]), [], k);
    const w = nodeWiring();
    const run = reviewOf(w, fixtureById('syn-standard'));
    const loaded = w.loadIrrFile!(irrFixtures().find((x) => x.id === 'irr-standard')!.bytes, 'irr.xlsx');
    if (!('irr' in loaded)) throw new Error(loaded.kind);
    const returns = returnsForReview(run.review, loaded.irr);
    const screen = buildHoldingsVM(run.review, { irr: irrHookFrom(returns) }).clients[0]!;
    const deck = buildHoldingsVM(run.review, { irr: irrHookFrom(returns, { deck: true }), deck: true }).clients[0]!;
    assert.equal(screen.caption, XIRR_CAPTION.irr);
    assert.equal(deck.caption, XIRR_CAPTION_DECK.irr);
    assert.equal(XIRR_CAPTION_DECK.irr, "XIRR and benchmark XIRR (BMXIRR): each holding's row is the portfolio file's figure; the asset, product and Grand Total rows are from the transactions file for this client.");
    assert.equal(deck.notes[0], 'Equity and Equity / Mutual Funds: XIRR and benchmark XIRR from the transactions file are blank. XIRR covers 1 of 2 holdings on this line: 1 holding has no flow in the transactions file.');
    assert.equal(screen.notes[0], 'Equity and Equity / Mutual Funds: XIRR and BMXIRR from the IRR file are blank. XIRR covers 1 of 2 holdings on this line: 1 holding has no flow in the IRR file.');
    assert.deepEqual(deck.notes.flatMap((n) => formsOf(n)), []);
    assert.deepEqual(JSON.stringify(deck.rows), JSON.stringify(screen.rows), 'the figures are the same');
    const review = sampleReview('standard');
    const notes = [{ id: 'unknown', text: 'Unknown: holdings whose Asset Name is blank.' }, { id: 'unit', text: 'Amounts in Crore.' }];
    const blank = { ...review, assets: { ...review.assets, unknownLabels: [''] } } as never;
    assert.deepEqual(deckOverviewNotes(notes, blank), [{ id: 'unknown', text: 'Unknown: holdings whose asset class is blank.' }, notes[1]]);
    const named = { ...review, assets: { ...review.assets, unknownLabels: ['', 'Odd'] } } as never;
    assert.equal(deckOverviewNotes(notes, named)[0]!.text, 'Unknown: holdings whose asset class is blank or not recognised (Odd).');
  });

  test('U6, U8: the Fund IRR slide\'s source sentences and the two named notes in their deck form', () => {
    for (const s of [C24_SOURCE_IRR, C24_SOURCE_BASE, C24_SOURCE_MIXED, C24_SOURCE_MIXED_REFUSED]) assert.deepEqual(formsOf(s), [], s);
    assert.equal(C24_SOURCE_IRR, 'XIRR: computed from the transactions file.');
    assert.equal(C24_SOURCE_MIXED, "XIRR: computed from the transactions file, except a figure marked b, which uses the portfolio file's XIRR for its holdings without flows.");
    assert.equal(holdingsWithoutFlowsText(['A', 'B'], 2, { deck: true }), "2 holdings of this portfolio have no flow in the transactions file, so their contributions use the portfolio file's XIRR: A, B.");
    assert.equal(holdingsWithoutFlowsText(['A', 'B']), "2 holdings of this scope have no flow in the transactions file, so their contributions use the base file's XIRR (D11): A, B.");
    assert.equal(refusedJoinsText(['A'], 1, { deck: true, contribution: 'some' }), "1 holding of this portfolio is not matched to the flows the transactions file holds under a similar name, so any contribution they have uses the portfolio file's XIRR: A.");
    assert.equal(refusedJoinsText(['A']), "1 holding of this scope is not matched to the flows the IRR file holds under a similar name, so its contribution uses the base file's XIRR (D11): A.");
  });

  test('U8 through the look-through view-models: a deck dash reason, the partial-coverage sentence and the debt basis', () => {
    const CR = 1e7;
    let folio = 0;
    const row = (name: string, cr: number, over: Record<string, unknown> = {}) => bookRow({ name, asset: 'Equity', mv: cr * CR, folio: `W${++folio}`, ...over });
    const lt = (rows: unknown[]) => lookthroughForReview(ltReviewOf(rows as never), WORLD, { ratingMap: committedRatingMap(), amcCapPct: 20 }).scopes.find((x) => x.basis.scope.kind === 'family')!;
    // equity only: no pure debt mutual fund, so the yield is a dash with its engine reason
    const eqOnly = lt([row('Papa Flexi Cap Fund-Reg(G)', 30), row('Quebec Large Cap Fund-Reg(G)', 20)]);
    const deckNotes = debtVM(eqOnly, { unit: 'crore', deck: true }).notes.map((n) => n.text);
    const screenNotes = debtVM(eqOnly, { unit: 'crore' }).notes.map((n) => n.text);
    assert.ok(deckNotes.includes('Why a dash: The portfolio holds no pure debt mutual fund.'), deckNotes.join(' | '));
    assert.ok(screenNotes.includes('Why a dash: The scope holds no pure debt mutual fund.'), screenNotes.join(' | '));
    // a debt fund: the basis of the yield in each form
    const withDebt = lt([row('Papa Flexi Cap Fund-Reg(G)', 30), row('Delta Corporate Bond Fund-Reg(G)', 150, { asset: 'Debt' })]);
    assert.ok(debtVM(withDebt, { unit: 'crore', deck: true }).ytm.basis.startsWith(LT_DEBT_AVERAGE_BASIS_DECK));
    assert.ok(debtVM(withDebt, { unit: 'crore' }).ytm.basis.startsWith(LT_DEBT_AVERAGE_BASIS));
    // an equity holding with no company list: the shares are of the part looked through
    const part = lt([row('Papa Flexi Cap Fund-Reg(G)', 30), row('Invented Unlisted Equity Fund-Reg(G)', 20)]);
    const deckMix = equityVM(part, { unit: 'crore', deck: true }).mix.text;
    assert.match(deckMix, /not of the portfolio's whole equity/);
    assert.match(equityVM(part, { unit: 'crore' }).mix.text, /not of the scope's whole equity/);
  });

  test('U5: the holdings hook\'s own reason (a line whose flows sit under another label) in its deck words', () => {
    const w = nodeWiring();
    const review = reviewOf(w, fixtureById('syn-standard')).review;
    const sheets = standardSheets();
    for (const r of sheets[0]!.rows) if (r[0] === 'Sample Client B') r[4] = 'Equity';
    const loaded = w.loadIrrFile!(toWorkbook(loadSheetJS() as never, sheets), 'irr.xlsx');
    if (!('irr' in loaded)) throw new Error(loaded.kind);
    const returns = returnsForReview(review, loaded.irr);
    const deck = buildHoldingsVM(review, { irr: irrHookFrom(returns, { deck: true }), deck: true }).clients[1]!;
    assert.ok(deck.notes.includes("Hybrid and Hybrid / Mutual Funds: XIRR and benchmark XIRR from the transactions file are blank. 1 holding of 1 on this line has flows in the transactions file under another asset or product label, so the line's XIRR cannot be read from the transactions file, and the portfolio file's figure is not shown in its place."), deck.notes.join(' | '));
  });

  test('U9: "Colours on this slide:"', () => {
    assert.equal(C17_LEGEND_LEAD, 'Colours on this slide:');
  });
});
