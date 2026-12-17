// covers: KI-487 (the W163 wording piece, D189 and D191)
// W-163 (the Moderator's decision D189 (2) under the owner's delegation of 10 Dec 2026; he can overturn it): the plainer words of
// the client slides (U1 to U9) and the permanent scan's forms for the words they retire. The screen and the workbook keep their
// words: each deck form is tested beside the screen's, which stays as it was.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { ASSERTED_W163, HONEST_PHRASES, scanTexts, type ScanText } from '../../helpers/deck-engine-text-scan.ts';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { C07_WORDS, c07Facts, c07NoPairText, c07PairOf } from '../../../app/src/exports/pptx/components/C-07-review-snapshot.ts';
import { selectOverlap, FUND_WEIGHT_REASON } from '../../../app/src/engine/overlap.ts';
import { buildOverlapVM } from '../../../app/src/views/overlap.ts';
import { BASE_CLIENTS_LEAD, BASE_CLIENTS_LEAD_DECK, BASE_CLIENTS_NOTE, baseClientsWithoutRowsText, deckNoteText, SCREEN_MISSING_LEAD } from '../../../app/src/views/returns.ts';
import { deckScopeReason, LT_DECK_LEADS } from '../../../app/src/views/lookthrough.ts';
import { neverRankedLead } from '../../../app/src/engine/lookthrough/equity.ts';
import { buildLookthroughContext } from '../../../app/src/engine/lookthrough/provider.ts';
import { buildMatchContext } from '../../../app/src/engine/match/resolve-holdings.ts';
import { refdataBlock } from '../../helpers/legacy-engine.ts';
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
    // D193 (corrects D189 U3): the sentence names how many funds were compared
    assert.equal(c07NoPairText(3, '99.00%'), 'no pair of the 3 funds compared is at or above 99.00%');
  });

  test('U2 (D193): "of the selected funds at or above 0.00%" goes at a threshold of 0; otherwise ", at or above x" after the figure', () => {
    assert.equal(c07PairOf(0, '0.00%'), '');
    assert.equal(c07PairOf(20, '20.00%'), ', at or above 20.00%');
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
      // D194: one entry is reworded, not only "portfolio" for "scope": its engine text carries an issue id and a working phrase (D102)
      if (engine.includes('(KI-342)')) { assert.equal(deck, 'the equity and debt of a hybrid fund in the portfolio add up to more than its value'); continue; }
      assert.doesNotMatch(deck, /KI-\d|with the owner/, deck);
      assert.equal(deck, engine.replace(/\bscope\b/g, 'portfolio'));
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
    // equity only: no pure debt or hybrid mutual fund, so the yield is a dash with its engine reason
    const eqOnly = lt([row('Papa Flexi Cap Fund-Reg(G)', 30), row('Quebec Large Cap Fund-Reg(G)', 20)]);
    const deckNotes = debtVM(eqOnly, { unit: 'crore', deck: true }).notes.map((n) => n.text);
    const screenNotes = debtVM(eqOnly, { unit: 'crore' }).notes.map((n) => n.text);
    assert.ok(deckNotes.includes('Why a dash: The portfolio holds no pure debt or hybrid mutual fund.'), deckNotes.join(' | '));
    assert.ok(screenNotes.includes('Why a dash: The scope holds no pure debt or hybrid mutual fund.'), screenNotes.join(' | '));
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

// ---- W-163 fix round (V-171b B1, F1, F2; the Moderator's decision D193, which corrects D189 U2 and U3) ----------------------
/** Four invented equity funds of the look-through world (tests/helpers/lookthrough-world.ts), each pair worked by hand from the
 * company weights there (the smaller weight of each company both hold, summed):
 *   Papa and Quebec: HDFC Bank min(20 + 10, 10) = 10, Infosys min(20, 25) = 20, Nil Weight min(0, 1) = 0: 30.00
 *   Papa and Romeo: HDFC Bank min(30, 7.126) = 7.126: 7.13;  Quebec and Romeo: HDFC Bank min(10, 7.126): 7.13
 *   Papa and Index One: Infosys min(20, 50.25) = 20.00;  Quebec and Index One: Infosys min(25, 50.25) = 25.00
 *   Romeo and Index One: no company in common: 0.00
 * The family's highest pair is Papa and Quebec, 30.00. */
const PAPA = 'Papa Flexi Cap Fund-Reg(G)', QUEBEC = 'Quebec Large Cap Fund-Reg(G)', ROMEO = 'Romeo Value Fund-Reg(G)', INDEX1 = 'Index One Fund-Reg(G)';
function familyOf(names: readonly string[]) {
  let folio = 0;
  const rows = names.map((n) => bookRow({ name: n, asset: 'Equity', mv: 10 * 1e7, folio: `B1-${++folio}` }));
  const review = ltReviewOf(rows as never);
  const fam = lookthroughForReview(review, WORLD, { ratingMap: committedRatingMap(), amcCapPct: 20 }).scopes.find((x) => x.basis.scope.kind === 'family')!;
  return { review, fam };
}
/** C-07's F10 fact and note for the funds ticked (by name) at a threshold, built as screen-deck.ts builds them. */
function f10Of(names: readonly string[], ticked: readonly string[], thresholdPct: number) {
  const { review, fam } = familyOf(names);
  const sel = fam.overlap.funds.filter((f) => ticked.includes(f.label)).map((f) => f.index);
  assert.equal(sel.length, ticked.length, 'every ticked fund is in the overlap');
  const overlap = buildOverlapVM({ result: fam.overlap, selection: selectOverlap(fam.overlap, { selected: sel, thresholdPct }), holdings: review.holdings, unit: 'crore' });
  const facts = c07Facts({ overview: standardVM(), scope: 'family', overlap });
  return { sel, overlap, f10: facts.facts.find((x) => x.id === 'F10')!, note: facts.notes.find((n) => n.startsWith('Overlap:')) ?? null };
}

describe('W-163 fix round, B1 (D193): the C-07 overlap sentence names how many funds were compared', () => {
  test('V18\'s case: four funds, two ticked whose pair is not the family\'s highest, threshold 0: the subset is named', () => {
    const r = f10Of([PAPA, QUEBEC, ROMEO, INDEX1], [QUEBEC, ROMEO], 0);
    // the count is the ticked funds' (2), never read from the words
    assert.equal(r.overlap.matrix.fundIndexes.length, r.sel.length);
    assert.equal(r.note, `Overlap: the highest pair of the 2 funds compared is ${QUEBEC} and ${ROMEO}, 7.13%.`);
    // the family's 30.00 pair is not claimed: the sentence says the 2 funds compared, and no "the highest pair is"
    assert.ok(!/the highest pair is/.test(r.note!));
  });

  test('all four ticked, threshold 0: the family\'s highest pair, "of the 4 funds compared"', () => {
    const r = f10Of([PAPA, QUEBEC, ROMEO, INDEX1], [PAPA, QUEBEC, ROMEO, INDEX1], 0);
    assert.equal(r.note, `Overlap: the highest pair of the 4 funds compared is ${PAPA} and ${QUEBEC}, 30.00%.`);
  });

  test('two funds of two, threshold 0', () => {
    const r = f10Of([PAPA, QUEBEC], [PAPA, QUEBEC], 0);
    assert.equal(r.note, `Overlap: the highest pair of the 2 funds compared is ${PAPA} and ${QUEBEC}, 30.00%.`);
  });

  test('a threshold above 0: the threshold clause stays after the figure', () => {
    const r = f10Of([PAPA, QUEBEC, ROMEO, INDEX1], [PAPA, QUEBEC, ROMEO, INDEX1], 25);
    assert.equal(r.note, `Overlap: the highest pair of the 4 funds compared is ${PAPA} and ${QUEBEC}, 30.00%, at or above 25.00%.`);
    // three ticked (Papa, Romeo, Index One: pairs 7.13, 20.00, 0.00) at 20: the highest is Papa and Index One, 20.00
    const t = f10Of([PAPA, QUEBEC, ROMEO, INDEX1], [PAPA, ROMEO, INDEX1], 20);
    assert.equal(t.note, `Overlap: the highest pair of the 3 funds compared is ${PAPA} and ${INDEX1}, 20.00%, at or above 20.00%.`);
  });

  test('no pair at or above the threshold: the dash reason names the funds compared', () => {
    const r = f10Of([PAPA, QUEBEC, ROMEO, INDEX1], [QUEBEC, ROMEO], 20);
    assert.equal(r.note, null);
    assert.equal(r.f10.why, 'no pair of the 2 funds compared is at or above 20.00%');
    const t = f10Of([PAPA, QUEBEC, ROMEO, INDEX1], [PAPA, ROMEO, INDEX1], 31);
    assert.equal(t.f10.why, 'no pair of the 3 funds compared is at or above 31.00%');
  });
});

describe('W-163 fix round, F1 (D193): the names rule note on the C-24 notes page', () => {
  test('"Clients of the portfolio file ..." on a slide; the screen and the workbook keep "base file"; the scan catches the old one', () => {
    const screen = baseClientsWithoutRowsText([{ clientLabel: 'Ira Invented' }, { clientLabel: 'Om Invented' }] as never)!;
    assert.equal(screen, 'Clients of the base file with no fund rows in the transactions file: Ira Invented, Om Invented; the two files are joined on the exact client name.');
    assert.ok(screen.startsWith(BASE_CLIENTS_LEAD));
    const deck = deckNoteText({ id: BASE_CLIENTS_NOTE, text: screen });
    assert.equal(deck, 'Clients of the portfolio file with no fund rows in the transactions file: Ira Invented, Om Invented; the two files are joined on the exact client name.');
    assert.ok(deck.startsWith(BASE_CLIENTS_LEAD_DECK));
    assert.deepEqual(formsOf(deck), []);
    assert.deepEqual(formsOf(screen), ['base file', 'base file'], 'the scan form "base file" catches the old sentence on a slide and on its notes page');
    // by the note's id only: the same words under another id are left as they are
    assert.equal(deckNoteText({ id: 'other', text: screen }), screen);
  });
});

/**
 * Every string the engine writes (app/src/engine/**), read from the source: a literal or template (its `${...}` parts kept as
 * written). A small reader of TypeScript: comments, quotes, templates (nested) and regular-expression literals.
 */
function engineLiterals(): { file: string; text: string }[] {
  const root = fileURLToPath(new URL('../../../app/src/engine/', import.meta.url));
  const files = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(d, e.name)) : e.name.endsWith('.ts') ? [join(d, e.name)] : []));
  const out: { file: string; text: string }[] = [];
  for (const path of files(root)) {
    const src = readFileSync(path, 'utf8');
    const file = relative(root, path).replace(/\\/g, '/');
    let i = 0;
    const quoted = (q: string): string => { i++; let t = ''; while (i < src.length && src[i] !== q) { if (src[i] === '\\') { t += src[i + 1]; i += 2; continue; } t += src[i++]; } i++; return t; };
    const template = (): string => {
      let t = '';
      while (i < src.length) {
        const c = src[i]!;
        if (c === '\\') { t += src[i + 1]; i += 2; continue; }
        if (c === '`') { i++; return t; }
        if (c === '$' && src[i + 1] === '{') {
          i += 2; const from = i; let depth = 1;
          while (i < src.length && depth > 0) {
            const d = src[i]!;
            if (d === '{') { depth++; i++; } else if (d === '}') { depth--; if (depth > 0) i++; } else if (d === '`') { i++; out.push({ file, text: template() }); } else if (d === '\'' || d === '"') out.push({ file, text: quoted(d) }); else i++;
          }
          t += `\${${src.slice(from, i)}}`; i++; continue;
        }
        t += c; i++;
      }
      return t;
    };
    while (i < src.length) {
      const c = src[i]!;
      if (c === '/' && src[i + 1] === '/') { while (i < src.length && src[i] !== '\n') i++; continue; }
      if (c === '/' && src[i + 1] === '*') { i = src.indexOf('*/', i + 2) + 2; continue; }
      if (c === '`') { i++; out.push({ file, text: template() }); continue; }
      if (c === '\'' || c === '"') { out.push({ file, text: quoted(c) }); continue; }
      if (c === '/') {
        let k = i - 1; while (k >= 0 && /\s/.test(src[k]!)) k--;
        if (k < 0 || '(,=:[!&|?{};'.includes(src[k]!) || src.slice(k - 5, k + 1) === 'return') {
          i++;
          while (i < src.length && src[i] !== '/') { if (src[i] === '\\') i++; else if (src[i] === '[') { while (src[i] !== ']') { if (src[i] === '\\') i++; i++; } } i++; }
          i++; continue;
        }
      }
      i++;
    }
  }
  return out;
}

/** The engine's words with "scope" that never reach a slide, each with why (file and text, exactly). A new string with "scope"
 * that is not here must have its deck form (deckScopeReason), or this test fails. */
const NOT_ON_A_SLIDE: Readonly<Record<string, string>> = {
  "aggregate/amc.ts: market value over the market value of the scope's mutual-fund book, not of its total value": 'provenance method',
  "aggregate/amc.ts: sum of the market values of the scope's holdings outside the mutual-fund book": 'provenance method',
  'aggregate/amc.ts: one fund house the scope has': 'provenance method',
  "aggregate/amc.ts: market value of the scope's mutual-fund book (the funds with no house given in the book and in no house), not of its total value": 'provenance method',
  'lookthrough/block.ts: a holding of the scope has no look-through record': 'a thrown program fault, never printed',
  'lookthrough/equity.ts: ${lines.length} ${label} the scope has (fewer than ${n})': 'provenance method',
  'lookthrough/equity.ts: engine: the ${lines.length < n && lines.length > 0 ? `${lines.length} ${label} the scope has (fewer than ${n})` : `${n} largest ${label}`} together, ': 'provenance method',
  'lookthrough/equity.ts: look-through equity over the market value of the scope': 'provenance method',
  "lookthrough/figures.ts: engine: ${what}, over the scope's included holdings; an equity scheme counted whole, its cash included": 'provenance method',
  "lookthrough/figures.ts: the market value of the scope's included holdings": 'provenance method',
  'lookthrough/review-lookthrough.ts: engine: sum of the market values of the included holdings no scope of this kind covers': 'provenance method',
  "overlap.ts: default awaiting the owner: a fund's weight is its market value as a percent of the scope's total market value": 'provenance method',
  "overlap.ts: engine: the market value of the holdings of this fund as a percent of the scope's total market value, rounded to ${FUND_WEIGHT_DECIMALS} decimals (${FUND_WEIGHT_BASE_DEFAULT})": 'provenance method',
  'overlap.ts:  in the scope is not available: ': 'the middle of FUND_WEIGHT_REASON: folded with its head (tested below)',
  "returns/contributions.ts: market value over the scope's total market value": 'provenance method',
  'returns/quants.ts: holding ${id} is not in the scope': 'a quants input: reaches a slide only through the D112 allow-list (deck-reasons.ts deckReasonOf)',
  'returns/quants.ts: the value of the mutual-fund holdings of the scope': 'a quants input: reaches a slide only through the D112 allow-list',
  'returns/quants.ts: share of all mutual-fund holdings of the scope': 'provenance method',
  'returns/quants.ts: the scope has no equity holding with a positive value': 'a quants input: reaches a slide only through the D112 allow-list',
  'scope.ts: a ${scope.kind} scope needs at least one id': 'a thrown program fault, never printed',
  'scope.ts: a ${scope.kind} scope repeats an id': 'a thrown program fault, never printed',
  'scope.ts: scope market value over family market value': 'provenance method',
  "scope.ts: sum of the scope's included holdings' market value": 'provenance method',
  'scope.ts: sum of the included holdings outside the scope': 'provenance method',
};
/** Sample values of the `${...}` parts the engine fills in, by their expression; any other part takes an invented name. */
const FILLS: Readonly<Record<string, readonly string[]>> = {
  sleeve: ['equity', 'debt'], what: ['yield to maturity', 'modified duration'], label: ['sector lines', 'company lines'],
};

describe('W-163 fix round, F2 (D193): every engine reason with "scope" that can reach a slide has its deck form', () => {
  test('the walk of the engine\'s words: each string with "scope" is folded by deckScopeReason, or named as never on a slide', () => {
    const lits = engineLiterals().filter((l) => /\bscope\b/i.test(l.text.replace(/\$\{[^}]*\}/g, '')) && !l.text.endsWith('.ts') && !/^[\w-]+$/.test(l.text) && !l.file.startsWith('validate/'));
    assert.ok(lits.length > 40, `the reader found ${lits.length} strings`);
    const left: string[] = [];
    for (const l of lits) {
      if (NOT_ON_A_SLIDE[`${l.file}: ${l.text}`] !== undefined) continue;
      const parts = [...l.text.matchAll(/\$\{([^}]*)\}/g)].map((m) => m[1]!);
      const fills = parts.length === 0 ? [l.text] : (FILLS[parts[0]!] ?? ['Orion Invented Fund']).map((v) => l.text.replace(/\$\{[^}]*\}/g, (all) => (all === `\${${parts[0]}}` ? v : 'Orion Invented Fund')));
      for (const t of fills) {
        // a whole reason, or the lead of one (an engine reason that goes on after it)
        const ok = [t, `${t} Orion Invented Fund`].some((x) => !/\bscope\b/i.test(deckScopeReason(x)));
        if (!ok) left.push(`${l.file}: ${t}`);
      }
    }
    assert.deepEqual(left, []);
    // every name on the list is still in the engine (a list that no longer matches fails, so it cannot hide a new string)
    const seen = new Set(lits.map((l) => `${l.file}: ${l.text}`));
    assert.deepEqual(Object.keys(NOT_ON_A_SLIDE).filter((k) => !seen.has(k)), []);
  });

  test('the templated reasons: the fixed leads and the fund weight\'s parts, the fund\'s own name kept (even with "Scope" in it)', () => {
    assert.equal(deckScopeReason(`${neverRankedLead('sector lines')}the source's catch-all sectors: Others`), "the portfolio's only sector lines are never ranked: the source's catch-all sectors: Others");
    const weight = `${FUND_WEIGHT_REASON.head}Orion Scope Fund-Reg(G)${FUND_WEIGHT_REASON.mid}the scope's total market value is negative`;
    assert.equal(deckScopeReason(weight), "the weight of Orion Scope Fund-Reg(G) in the portfolio is not available: the portfolio's total market value is negative");
    assert.equal(deckScopeReason(`${FUND_WEIGHT_REASON.head}A${FUND_WEIGHT_REASON.mid}the scope's total market value is not available: the scope has no market value`), "the weight of A in the portfolio is not available: the portfolio's total market value is not available: the portfolio has no market value");
    // a reason with no deck form is left as the engine words it; a name is never searched
    assert.equal(deckScopeReason('Orion Scope Fund-Reg(G) has no record'), 'Orion Scope Fund-Reg(G) has no record');
    for (const [engine, deck] of LT_DECK_LEADS) assert.equal(deck, engine.replace(/\bscope\b/g, 'portfolio'));
  });

  test('"Why a dash" on a slide reads the deck form of a reason built on a lead: a fund whose only sector line is the source\'s "Others"', () => {
    // a world of one invented fund (the name of the look-through world, so that it resolves) whose sector split is all "Others"
    const ctx = buildLookthroughContext({ EQUITY_ANALYTICS: { [PAPA]: { mcap: { 'Large Cap': 100 }, sector: { Others: 100 }, stocks: [['Infosys Ltd.', 50, 'Large Cap']] } }, HYBRID_ANALYTICS: {}, DEBT_ANALYTICS: {}, STOCK_INFO: {}, STOCK_RET: {}, MF_PERF: { [PAPA]: {} }, asOn: {} }, buildMatchContext({ MF_PERF: { [PAPA]: {} }, SIF_PERF: {}, AIF_PERF: {}, PMS_PERF: {}, STOCK_RET: {}, FUND_RANKS_CODES: {}, PRODUCT_CLASS_RULES: refdataBlock('PRODUCT_CLASS_RULES') as unknown, OWNER_FUND_ALIASES: null }));
    const fam = lookthroughForReview(ltReviewOf([bookRow({ name: PAPA, asset: 'Equity', mv: 1e8, folio: 'S1' })] as never), ctx, { ratingMap: committedRatingMap(), amcCapPct: 20 }).scopes.find((x) => x.basis.scope.kind === 'family')!;
    assert.equal(fam.equity.sectorTop3.pct.kind, 'missing');
    const why = (deck: boolean) => equityVM(fam, { unit: 'crore', deck }).notes.map((n) => n.text).filter((t) => t.startsWith('Why a dash: ') && /only sector lines/.test(t));
    assert.equal(why(true).length, 1, why(true).join(' | '));
    assert.ok(why(true)[0]!.startsWith("Why a dash: The portfolio's only sector lines are never ranked: "), why(true)[0]);
    assert.ok(why(false)[0]!.startsWith("Why a dash: The scope's only sector lines are never ranked: "), 'the screen keeps the engine\'s words');
  });

  test('the deck\'s reason paths read the deck form: deckPlainReason (the overlap\'s own reason, the KI-342 reason) and a missing figure\'s note on C-24', () => {
    assert.equal(deckPlainReason('the scope has no included holding'), 'the portfolio has no included holding');
    assert.equal(deckPlainReason('a hybrid record of the scope counts its two sleeves above its value (KI-342): with the owner'), 'the equity and debt of a hybrid fund in the portfolio add up to more than its value');
    const note = { id: 'missing-1', text: `${SCREEN_MISSING_LEAD}not available in the supplied data (the flows of this scope do not reconcile to its holdings).` };
    assert.equal(deckNoteText(note), `${SCREEN_MISSING_LEAD}not available in the supplied data (the flows of this portfolio do not reconcile to its holdings).`);
  });
});
