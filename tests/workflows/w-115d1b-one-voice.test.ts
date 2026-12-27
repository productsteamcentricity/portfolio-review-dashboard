// covers: W-115d1b
// W-115d1b: the last client-deck wording before the release, part two: ONE VOICE on the client slides and their notes pages
// ("finding", "found nothing", "looks at this quadrant", "the test behind it", no word of the program or the slide picker). The
// Moderator's decisions D145, D148, D150, D151 and D155 under the owner's delegation of 10 Dec 2026 (he can overturn each), with
// ticket check 27's six binding amendments for d1b. The review screen and the workbook keep their own words (asserted below for
// the picker; the report's probe compares the screen text and every workbook cell). Synthetic families through the real store.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { h } from 'preact';
import { REPO } from '../helpers/sheetjs.ts';
import { loadTsx, render } from '../helpers/render-tsx.ts';
import { deckInputsOf, type AppState } from '../../app/src/ui/store.ts';
import { observationsSheet, ROW_NOT_EVALUATED, workbookObservationsOf } from '../../app/src/exports/xlsx/sheets/observations.ts';
import { families, familiesW115b, familiesW115d1b, fullDeckOf, missingOf, notOnDeck, sectorFaults, type Fam } from '../helpers/w115a-families.ts';
import { countsByForm, deckTexts, scanDeck } from '../helpers/deck-engine-text-scan.ts';
import {
  couldNotBeAssessed, couldNotBeAssessedCounted, deckLeftOutReason, deckLeftOutSentence, EVERY_PART_WITHHELD, hiddenRow, leftOutRow, LINT_NOT_READY,
  NO_C13_DECK, NO_FINDING_DECK, noneFiredDeckReason, noTestOfKindRow, otherDidNotFire, SOME_NOT_BUILT, swotDeckStatus, swotHiddenSentence,
  swotNoWordingSentence, swotNotReadySentence, underWorkingRow,
} from '../../app/src/exports/pptx/deck-reasons.ts';
import { C07_NO_WORKING, C07_NOT_SHOWN, c07Facts } from '../../app/src/exports/pptx/components/C-07-review-snapshot.ts';
import { renderC14, type C14Input } from '../../app/src/exports/pptx/components/C-14-swot.ts';
import { UPLOAD_LEADS } from '../../app/src/exports/upload-marks.ts';
import { WORDING_AWAITING_OWNER } from '../../app/src/observations/compose.ts';
import { deckObservationsOf, deckPickerScreen, deckPlanOf, noneFiredReason, R_OBS_NO_TEXT, R_OBS_NONE } from '../../app/src/views/deck-picker-vm.ts';
import { cambria } from '../../app/src/exports/pptx/measure.ts';
import { deckOf, MARKER } from '../exports/pptx/sheet-deck.ts';
import { composition, vmOf } from '../exports/pptx/obs-sample.ts';
import { standardVM } from '../exports/pptx/sample-vm.ts';
import { bookRow, committedRatingMap } from '../helpers/lookthrough.ts';
import { reviewOf, WORLD } from '../helpers/lookthrough-world.ts';
import { computeEquity } from '../../app/src/engine/lookthrough/equity.ts';
import { itemsOf, type Item } from '../../app/src/engine/lookthrough/block.ts';
import { lookthroughOf } from '../../app/src/engine/lookthrough/provider.ts';
import { lookthroughForReview } from '../../app/src/engine/lookthrough/review-lookthrough.ts';
import { present } from '../../app/src/engine/value.ts';
import { equityVM } from '../../app/src/views/lookthrough.ts';

const PROGRAM = /\bfired\b|\bdid not fire\b|\bfires\b|\bpointers?\b|\bfeeds? (?:it|this quadrant)\b|SWOT wording|\bnot built\b|\bbuilt yet\b|\bsection \d\b|\bthe (?:review )?screen\b|four a quadrant|by materiality|not shown on this slide yet|1 of the tests behind it/i;
const nf = (ruleId: string, kind: 'silent' | 'not-evaluated' = 'silent') => (kind === 'silent'
  ? { kind, ruleId, ruleVersion: 1, status: 'OK', reason: 'trigger not met' } : { kind, ruleId, ruleVersion: 1, missing: [], reason: 'x' }) as never;

describe('W-115d1b: the deck forms, word for word, singular and plural', () => {
  test('B1, B3, amendment 2: the status-row pieces', () => {
    assert.equal(otherDidNotFire(1), '1 other test found nothing.');
    assert.equal(otherDidNotFire(3), '3 other tests found nothing.');
    assert.equal(underWorkingRow('Concentration', 'What is working'), 'Concentration: 1 finding; it is under "What is working".');
    assert.equal(hiddenRow('Concentration', 1), 'Concentration: 1 finding; its text is not in this deck.');
    assert.equal(hiddenRow('Concentration', 2), 'Concentration: 2 findings; their texts are not in this deck.');
    assert.equal(leftOutRow('Overlap', 'no text'), 'Overlap: 1 finding; its text is left out (no text).');
    assert.equal(SOME_NOT_BUILT, 'Some tests of this kind are not yet part of this review.');
    assert.equal(noTestOfKindRow('Overlap'), 'Overlap: no test of this kind is part of this review yet.');
  });
  test('B2 (D150 (M1)): the count opens the lead; W-156 (D163 (4)(a)): the counted fallback carries the count too', () => {
    const r = (id: string) => ({ kind: 'not-evaluated', ruleId: id, ruleVersion: 1, missing: [{ path: 'perf.x', status: 'missing', reason: 'no benchmark' }], reason: 'x' }) as never;
    // re-pin (W-156, D163 (4)(a)): the counted fallback was "Fund quality: could not be assessed on the data supplied."; the
    // uncounted fallback (D109's words) stays as it was
    assert.equal(couldNotBeAssessed('Fund quality', [r('PERF-06')], {}), 'Fund quality: could not be assessed on the data supplied.');
    assert.equal(couldNotBeAssessedCounted('Fund quality', [r('PERF-06')], {}), 'Fund quality: 1 test could not be assessed on the data supplied.');
    assert.equal(couldNotBeAssessedCounted('Fund quality', [r('PERF-06'), r('PERF-07')], {}), 'Fund quality: 2 tests could not be assessed on the data supplied.');
  });
  test('B4 and amendment 1: the deck reason, "other" only when a finding is counted; the null branch and the bare line', () => {
    assert.equal(noneFiredDeckReason({ notFired: [nf('A'), nf('B', 'not-evaluated')], suppressed: [] } as never, new Set()), 'No finding for this portfolio; of the 2 tests, 1 could not be assessed on the data supplied and 1 found nothing');
    assert.equal(noneFiredDeckReason({ notFired: [nf('A')], suppressed: [{}, {}] } as never, new Set()), '2 findings; their texts are not in this deck; of the 1 other test, 1 found nothing');
    assert.equal(noneFiredDeckReason({ notFired: [nf('A')], suppressed: [] } as never, new Set()), null);
    assert.equal(NO_FINDING_DECK, 'No finding on the data supplied.');
    assert.equal(NO_C13_DECK, 'This deck has no Observations slide.');
    // the picker keeps its own words (the screen's)
    assert.equal(R_OBS_NONE, 'No observation of this scope fired on the data supplied, so there is no observations slide');
    assert.equal(R_OBS_NO_TEXT, 'No fired observation of this scope has a text that can be printed');
  });
  test('B5, B6: the SWOT box, singular and plural, with D140\'s where-sentence', () => {
    assert.equal(swotNoWordingSentence(1, { slide: 'Observations' }), '1 finding belongs here. It is on the Observations slide.');
    assert.equal(swotNoWordingSentence(3, 'not-in-deck'), '3 findings belong here. Their texts are not in this deck.');
    assert.equal(swotNoWordingSentence(3, null), '3 findings belong here.');
    assert.equal(swotNotReadySentence(1), '1 finding belongs here; its line for this quadrant is not ready to print.');
    assert.equal(swotNotReadySentence(2), '2 findings belong here; their lines for this quadrant are not ready to print.');
    assert.equal(swotHiddenSentence(1), '1 finding belongs here; its text is not in this deck.');
    assert.equal(swotHiddenSentence(2), '2 findings belong here; their texts are not in this deck.');
  });
  test('B7 and amendment 3: "looks at", "found nothing"; "the test behind it" only when the count is every feeding test', () => {
    const c = (couldNot: number, didNot = 0, familyOnly = 0) => ({ couldNot, didNot, familyOnly });
    assert.equal(swotDeckStatus('Strengths', [], c(0), false), 'Strengths: no test of this review looks at this quadrant.');
    assert.equal(swotDeckStatus('Opportunities', ['DIV-03'], c(1), false), 'Opportunities: no finding on the data supplied; the test behind it could not be assessed.');
    assert.equal(swotDeckStatus('Opportunities', ['A', 'B'], c(2), false), 'Opportunities: no finding on the data supplied; all 2 tests behind it could not be assessed.');
    assert.equal(swotDeckStatus('Opportunities', ['A', 'B'], c(1), false), 'Opportunities: no finding on the data supplied; 1 of the tests behind it could not be assessed.');
    assert.equal(swotDeckStatus('Threats', ['A'], c(0, 1), false), 'Threats: no finding on the data supplied; the test behind it found nothing.');
    assert.equal(swotDeckStatus('Threats', ['A', 'B'], c(0, 0, 2), false), 'Threats: no finding on the data supplied; all 2 tests behind it are run on the family only.');
    assert.equal(swotDeckStatus('Weaknesses', ['A', 'B', 'C'], c(4, 1), true), 'Weaknesses, the other tests behind it: 4 could not be assessed and 1 found nothing.');
    assert.equal(swotDeckStatus('Weaknesses', ['A', 'B'], c(1, 1), false), 'Weaknesses: no finding on the data supplied; of the tests behind it, 1 could not be assessed and 1 found nothing.');
    assert.equal(swotDeckStatus('Threats', ['A'], c(0), true), 'Threats: every other test of this review that looks at it has a finding.');
    assert.equal(swotDeckStatus('Threats', ['A'], c(0), false), 'Threats: no finding for this quadrant on the data supplied.');
  });
  test('B9, amendment 6, B10, D155: the left-out words, "finding", the empty "What is working", the dash notes and the upload line', () => {
    assert.equal(deckLeftOutReason(WORDING_AWAITING_OWNER), EVERY_PART_WITHHELD);
    assert.equal(deckLeftOutReason('its text does not pass the deck text lint'), LINT_NOT_READY);
    assert.equal(deckLeftOutSentence([{ ruleId: 'X', reason: WORDING_AWAITING_OWNER }], 'this slide'), '1 finding is left out of this slide: 1 with every part withheld.');
    assert.equal(deckLeftOutSentence([{ ruleId: 'X', reason: 'no text' }, { ruleId: 'Y', reason: 'no text' }], 'this slide'), '2 findings are left out of this slide: 2 with no text.');
    assert.equal(C07_NO_WORKING, 'No positive finding is shown on the data supplied.');
    assert.equal(C07_NOT_SHOWN, 'not shown on this slide');
    assert.equal(UPLOAD_LEADS.observations.one, 'Findings on this slide that use the look-through rest, for this holding, on an uploaded statement');
    assert.equal(UPLOAD_LEADS.observations.many, 'Findings on this slide that use the look-through rest, for these holdings, on an uploaded statement');
    assert.ok(UPLOAD_LEADS.observations.count(2, 'U').startsWith('Findings on this slide that use the look-through rest, for 2 holdings,'));
    // the sheet's lead is not a deck line: unchanged
    assert.equal(UPLOAD_LEADS.sheet.one, 'A holding in the figures of this sheet is read from an uploaded statement');
  });
});

describe('W-115d1b: hand decks', () => {
  test('B9 (2), amendment 4: "the ranked sectors" when the engine ranks fewer than three; "the top three sectors" at three or unknown', () => {
    // two named sectors and the source's catch-all: the engine ranks 2 (sectorTop3.n), "Others" is never ranked
    const book = [bookRow({ name: 'Papa Flexi Cap Fund-Reg(G)', asset: 'Equity', mv: 3e7, folio: 'W1' } as never)];
    const hs = reviewOf(book).holdings.filter((h) => h.inclusion.status === 'included');
    const mix = (x: Item): Item => ({ ...x, lt: { ...x.lt, equity: { ...x.lt.equity!, sectors: [{ label: 'Bank', pct: 50 }, { label: 'IT', pct: 30 }, { label: 'Others', pct: 20 }] } } });
    const items = itemsOf(hs, new Map(hs.map((h) => [h.id, lookthroughOf(h, WORLD)] as const))).map(mix);
    const family = lookthroughForReview(reviewOf(book), WORLD, { ratingMap: committedRatingMap(), amcCapPct: 20 }).scopes.find((s) => s.basis.scope.kind === 'family')!;
    const scope = { ...family, equity: computeEquity(items, present(items.reduce((s, x) => s + x.cmv, 0), 'cr', { sources: [], method: 'test' })) };
    assert.equal(scope.equity.sectorTop3.n, 2);
    const eq = equityVM(scope, { unit: 'crore', deck: true });
    const line = (n?: number) => c07Facts({ overview: standardVM(), scope: 'family', equity: eq, ...(n === undefined ? {} : { sectorsRanked: n }) }).notes.find((s) => s.startsWith('Not counted among'));
    assert.match(line(2) ?? '', /^Not counted among the ranked sectors: Others/);
    assert.match(line(3) ?? '', /^Not counted among the top three sectors: Others/);
    assert.match(line() ?? '', /^Not counted among the top three sectors: Others/);
  });
  test('B8: "1 further finding is not on this slide." with its where-sentence; a failed line in an empty quadrant is counted once', async () => {
    const c0 = composition([
      ...Array.from({ length: 5 }, (_x, k) => ({ ruleId: `CON-0${k + 1}`, subject: `h${k}`, pointers: { W: `Made up weakness line ${k + 1} of the synthetic book.` } })),
      { ruleId: 'DIV-03', swot: ['T'], pointers: { T: 'A threat line — a dash the deck lint refuses.' } },
      { ruleId: 'PERF-06', swot: ['O'], pointers: { O: 'An opportunity line — refused too.' } },
      { ruleId: 'DIV-08', swot: ['O'], pointers: { O: 'A plain opportunity line of the synthetic book.' } },
    ]);
    const c = { ...c0, notFired: [] };
    const rules = [{ id: 'CON-01', swot: ['W'] }, { id: 'DIV-03', swot: ['T'] }, { id: 'PERF-06', swot: ['O'] }, { id: 'DIV-08', swot: ['O'] }] as C14Input['rules'];
    const ids = c.shown.map((x) => x.observation.id);
    const inp: C14Input = { composition: c, vm: { ...vmOf(c), notFired: [], notTested: [] }, rules, narrativeIds: new Set(ids), observationsInDeck: true };
    const { inv } = await deckOf((pptx) => renderC14(pptx, inp, { logo: null, measure: cambria, previewMarker: MARKER, scopeLabel: 'Family', asOnText: '30 Sep 2026' }));
    const all = inv.slides[0]!.shapes.map((o) => o.text).join(' | ');
    assert.ok(all.includes('Weaknesses: 1 further finding is not on this slide. It is on the Observations slide.'), all);
    // T is empty: its failed line is stated in its box; O prints a line, so only O's failed line is counted on the slide
    assert.ok(all.includes('1 finding belongs here; its line for this quadrant is not ready to print.'), all);
    assert.ok(all.includes('1 line is left out of this slide: its text is not ready to print.'), all);
    assert.doesNotMatch(all, PROGRAM);
  });
});

/** The after sentences through the real store, by family (slide or notes page); and the program's words nowhere. */
const WANT: Readonly<Record<string, readonly string[]>> = {
  // CR-0041: the Review Snapshot holds facts only. What a test could not assess, found nothing on or left out has no line on any
  // slide (NOT_ON_DECK, asked of every family by the three scans); the functions that word it are tested above.
  'F01-no-fund-matched': ['Value and gain.'],
  'F18-low-coverage-many-houses': ['Value and gain.'],
  'F02-only-pms': ['Value and gain.'],
  'F11-synthetic-book-pack-scope': [],
  // W-185 (D211 (e)): C-14 prints the live page's SWOT, no longer the rule-bank pointers and their status sentences (those are
  // tested on renderC14 in tests/exports/pptx/c14-swot.test.ts); these decks keep only their other sentences
  'F16-shares-partial-lookthrough': [],
  'K01-f17-picked-c07-c14': ['Value and gain.'],
  'K03-f17-only-c14': [],
  'K04-n05-picked-c07': ['Value and gain.'],
  'K10-client-picked-c07-c14': ['Value and gain.'],
  'K11-zulu-adviser-picked-c07': [],
  'K13-shares-lowlt-many-houses': ['Value and gain.'],
  'F12-two-families-zulu': ['Findings on this slide that use the look-through rest, for this holding, on an uploaded statement'],
};
const ABSENT: Readonly<Record<string, readonly string[]>> = {
  // amendment 1: a deck with its Observations slide has no such line; the picker's words never print
  'F01-no-fund-matched': ['This deck has no Observations slide', 'No finding on the data supplied.'],
  'K19-f15-picked-c07-c13': ['This deck has no Observations slide'],
};

describe('W-115d1b: the client decks through the real store', () => {
  const fams: Fam[] = [...families(), ...familiesW115b(), ...familiesW115d1b()];
  const ids = new Set(fams.map((f) => f.id));
  test('every family named here exists', () => { for (const id of [...Object.keys(WANT), ...Object.keys(ABSENT)]) assert.ok(ids.has(id), id); });
  for (const f of fams.filter((x) => WANT[x.id] || ABSENT[x.id] || familiesW115d1b().some((y) => y.id === x.id))) {
    test(`${f.id}: the after sentences, no program word and no asserted form on any slide or notes page`, async () => {
      let state!: AppState;
      const { bytes, names } = await fullDeckOf(f, (store) => { state = store.get(); });
      const texts = await deckTexts(bytes);
      const all = texts.map((t) => t.text).join('\n');
      assert.deepEqual(missingOf(all, WANT[f.id] ?? []), [], `${f.id}: required sentences the deck lacks`);
      assert.deepEqual(sectorFaults(texts, state), [], `${f.id}: the sectors the Snapshot names (CR-0041, D334)`);
      for (const s of ABSENT[f.id] ?? []) assert.ok(!all.includes(s), `${f.id}: "${s}" must not print`);
      assert.deepEqual(notOnDeck(texts), [], `${f.id}: a line about what was not tested or not printed (CR-0041)`);
      assert.ok(!all.includes(R_OBS_NONE) && !all.includes(R_OBS_NO_TEXT), `${f.id}: a picker sentence on a slide`);
      assert.deepEqual(texts.filter((t) => PROGRAM.test(t.text)).map((t) => `${t.part}: ${t.text.slice(0, 160)}`), [], `${f.id}: a program word`);
      const r = await scanDeck(bytes, names);
      assert.deepEqual(r.hits.map((h) => `${h.form} | ${h.part} | ${h.match}`), [], `${f.id}: asserted forms`);
      console.log(`# W-115d1b ${f.id}: texts ${r.texts.length}; asserted hits 0; reported ${JSON.stringify(countsByForm(r.reported))}`);
    });
  }
});

// CR-0041 (the owner's brief 3.6 and C4; the Moderator's decision D332): the client's deck says nothing of the tests; the analyst is told.
describe('CR-0041: what left the deck stands on the screen, in the slide picker and in the workbook', () => {
  for (const id of ['F02-only-pms', 'F11-synthetic-book-pack-scope']) {
    test(`${id}: no observation is shown, how many tests could not be evaluated, and each of them with its reason`, async () => {
      let state: AppState | null = null;
      await fullDeckOf(families().find((f) => f.id === id)!, (store) => { state = store.get(); });
      const s = state!, inp = deckInputsOf(s, 'compute')!;
      const o = deckObservationsOf(inp, s.scopeKey);
      assert.ok(!('why' in o));
      const open = o.vm.notFired.filter((r) => r.outcome === 'not evaluated' || r.outcome === 'error');
      assert.ok(open.length > 1 && o.composition.shown.length === 0, 'the family shows nothing and has tests without data');
      const line = `No observation is shown for this scope. ${open.length} rules could not be evaluated; they are listed below.`;
      // section 3
      const { ObservationList } = await loadTsx(path.join(REPO, 'app', 'src', 'ui', 'components', 'observation-list.tsx'));
      const list = render(h(ObservationList as never, { vm: o.vm, lead: null, scopeLabel: '', fns: {} } as never));
      assert.equal(list.byId.get('observations-none'), line);
      for (const r of o.vm.notFired) assert.ok(list.byId.get(`not-fired:${r.ruleId}`)!.startsWith(r.line), r.ruleId);
      // the slide picker: why there is no Observations slide
      const picker = deckPickerScreen(deckPlanOf(inp), { overview: inp.overview, picks: null, gate: null as never });
      const row = picker.sections.flatMap((x) => x.rows).find((r) => r.id === 'C-13')!;
      assert.equal(row.stateText, `${row.stateText.split(':')[0]}: ${noneFiredReason(o.vm)}`);
      assert.match(row.stateText, /No observation of this scope fired; of the \d+ rules: .*\d+ not evaluated.* \(section 3 lists them\)$/);
      // the workbook's Observations sheet
      const cells = JSON.stringify(observationsSheet(workbookObservationsOf(inp), { asOnText: null, label: (x) => x, scopeKey: s.scopeKey }));
      assert.ok(cells.includes(line), 'the workbook has the same sentence');
      assert.equal(cells.split(`"${ROW_NOT_EVALUATED}"`).length - 1, open.length, 'and a row for each test not evaluated');
    });
  }
});
