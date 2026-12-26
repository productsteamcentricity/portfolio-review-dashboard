// covers: E-86
// The Observations sheet (app/src/exports/xlsx/sheets/observations.ts, architecture §14 sheet 6) on a synthetic view-model
// literal, by hand (ticket W-89 "Hand-worked"): each cell equals the output of the slide's own function (C-13 deckTextOf,
// setAsideSentences, withheldSentence, leftOutSentence; views/observations-vm.ts noObservationLine), so the sheet, the slide
// and the screen cannot disagree. Then the states (empty, not evaluated, no look-through, qualifiers only, no as-on date), text
// safety (a leading - or =, a newline, an empty edit, Excel's cell limit), the workbook's place and Read Me line, and one run
// through the real engine and the store: the sheet's Slide Text of each card is printed in C-13's bullets of the same review.
// Synthetic data only.

import { tickEverySlide } from '../../helpers/every-slide.ts';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { CellSpec, SheetSpec } from '../../../app/src/exports/xlsx/spec.ts';
import type { ObservationCard, ObservationsVM } from '../../../app/src/views/observations-vm.ts';
import type { Wiring } from '../../../app/src/ui/wiring.ts';
import type { NodeWiring } from '../../helpers/node-wiring.ts';
import {
  cutNote, LEFT_OUT_WHERE, OBSERVATIONS_HEADERS as H, observationsSheet, QUALIFIER_LEFT_OUT, type ObservationsExport,
} from '../../../app/src/exports/xlsx/sheets/observations.ts';
import { SCOPE_NOTE } from '../../../app/src/exports/xlsx/sheets/equity-analytics.ts';
import { SHEETS } from '../../../app/src/exports/xlsx/sheet-names.ts';
import { MAX_CELL_TEXT } from '../../../app/src/exports/xlsx/xml.ts';
import { buildOverviewWorkbook } from '../../../app/src/exports/xlsx/overview-workbook.ts';
import { OBSERVATIONS_READ_ME } from '../../../app/src/exports/xlsx/sheets/read-me.ts';
import { BOTH_HEADING_NOTE, DRIVER_HEADING, NO_LOOKTHROUGH_LEAD, NO_OBSERVATION_SHOWN } from '../../../app/src/views/observations-vm.ts';
import { WORDING_AWAITING_OWNER } from '../../../app/src/observations/compose.ts';
import { createStore, deckInputsOf } from '../../../app/src/ui/store.ts';
import { deckObservationsOf } from '../../../app/src/views/deck-picker-vm.ts';
import { fixtureById, nodeWiring } from '../../helpers/node-wiring.ts';
import { memoryPrefs } from '../../helpers/sample-review.ts';
import { acknowledgeAllCatalogue } from '../../helpers/catalogue-ack.ts';
import { readXlsx, sheetByName, sheetTable } from '../../helpers/xlsx-read.ts';
import { slideInventory } from '../../helpers/slide-inventory.ts';
import { lib } from '../pptx/sheet-deck.ts';
import { sampleInput } from './sample-input.ts';
import { ymdToDay } from '../../../app/src/engine/dates.ts';

// ---- the synthetic view-model literal ------------------------------------------------------------------------------------
const cardOf = (o: Partial<ObservationCard> & Pick<ObservationCard, 'ruleId' | 'text'>): ObservationCard => ({
  key: `${o.ruleId}@1:family:${o.subject ?? ''}`, id: `${o.ruleId}@1:family:fp`, subject: null, severity: 'watch',
  parts: o.text === null ? [] : [{ label: 'Evidence', text: `${o.ruleId} evidence.` }, { label: 'Diagnosis', text: o.text }],
  fingerprint: 'fp', status: 'COMPLETE', statusNotes: [], lint: [], edit: null, ...o,
});
const A = cardOf({ ruleId: 'CON-01', text: 'Alpha text.', edit: { text: 'Alpha edited.', editedAt: '2026-12-07T10:00:00Z', stale: false, note: null, lint: [] } });
const B = cardOf({
  ruleId: 'CON-09', text: 'Beta text.', severity: 'attention',
  parts: [{ label: 'Evidence', text: 'CON-09 evidence.' }, { label: 'Diagnosis', text: 'Beta text.' }, { label: 'Action', text: WORDING_AWAITING_OWNER }],
});
const C = cardOf({ ruleId: 'CON-02', text: 'Gamma text.', edit: { text: 'Old.', editedAt: '2026-12-01T10:00:00Z', stale: true, note: 'evidence changed, please re-check', lint: [] } });
const E = cardOf({ ruleId: 'CON-05', text: null });
const notEvaluated = (ruleId: string): ObservationsVM['notFired'][number] => ({
  ruleId, outcome: 'not evaluated', reason: 'missing input', line: `${ruleId}, not evaluated: the performance tables (section 5) are not computed for this review`, missing: [],
});
const vmOf = (o: Partial<ObservationsVM> = {}): ObservationsVM => ({
  scopeKey: 'family',
  groups: [
    { driver: 'risk', heading: DRIVER_HEADING.risk, note: null, items: [A, C, E] },
    { driver: 'return', heading: DRIVER_HEADING.return, note: null, items: [B] },
  ],
  qualifiers: [], suppressed: [], notFired: [notEvaluated('PERF-06'), { ruleId: 'CON-04', outcome: 'silent', reason: 'trigger not met', line: 'CON-04, silent: trigger not met', missing: [] }],
  notTested: [], problems: [], orphanEdits: [], lint: [], ...o,
});
const exp = (vm: ObservationsVM, lead: string | null = null): ObservationsExport => ({ scopeLabel: 'Family', vm, lead });
const OPTS = { asOnText: '30 Sep 2026', label: (id: string) => id };

// ---- reading the spec ------------------------------------------------------------------------------------------------------
const COLS = Object.values(H);
const v = (c: CellSpec | undefined): string | null => (c === null || c === undefined ? null : c.kind === 'str' ? c.v : String(c.kind));
/** The rows as objects by header, only the cells that are set. */
const rowsOf = (sh: SheetSpec): Array<Record<string, string>> => sh.rows.map((r) => Object.fromEntries(COLS.flatMap((h, i) => (v(r[i]) === null ? [] : [[h, v(r[i])!]]))));

const ASIDE_C = '1 analyst edit was set aside: evidence changed (CON-02); the generated text is printed.';
const WITHHELD_B = 'A part of CON-09 is withheld (wording not settled); the other parts are printed.';
const SCOPE_ROW = { [H.row]: 'Note', [H.subject]: 'Scope: Family', [H.note]: SCOPE_NOTE };
const AS_ON_ROW = { [H.row]: 'Note', [H.note]: 'Portfolio as on 30 Sep 2026.' };

describe('the sheet by hand: two fired observations, an edit, a stale edit, a withheld part, a not-evaluated rule, a card left out', () => {
  const sheet = observationsSheet(exp(vmOf()), OPTS);
  const rows = rowsOf(sheet);

  test('name, columns, frozen header, filter; every cell a string, never a number or a formula', () => {
    assert.equal(sheet.name, 'Observations');
    assert.deepEqual(sheet.columns.map((c) => c.header), ['Row', 'Rule ID', 'Subject', 'Group', 'Severity', 'Data Quality', 'Evidence', 'Generated Text', 'Edited Text', 'Slide Text', 'Note']);
    assert.deepEqual(sheet.freeze, { rows: 1, cols: 0 });
    assert.equal(sheet.filter, true);
    for (const r of sheet.rows) for (const c of r) assert.ok(c === null || c.kind === 'str');
    for (const h of [H.edited, H.slide, H.note]) assert.equal(sheet.columns.find((c) => c.header === h)!.style?.wrap, true, `${h} wraps`);
  });

  test('the rows, in order: scope, as-on, A, C (risk), B (return), D (not evaluated), the left-out note; E is no row', () => {
    const group = (g: string) => ({ [H.row]: 'Observation', [H.group]: g, [H.severity]: 'watch', [H.quality]: 'Data quality: COMPLETE.' });
    assert.deepEqual(rows, [
      SCOPE_ROW,
      AS_ON_ROW,
      { ...group(DRIVER_HEADING.risk), [H.ruleId]: 'CON-01', [H.evidence]: 'CON-01 evidence.', [H.generated]: 'Alpha text.', [H.edited]: 'Alpha edited.', [H.slide]: 'Alpha edited.' },
      { ...group(DRIVER_HEADING.risk), [H.ruleId]: 'CON-02', [H.evidence]: 'CON-02 evidence.', [H.generated]: 'Gamma text.', [H.edited]: 'Old.', [H.slide]: 'Gamma text.', [H.note]: ASIDE_C },
      { ...group(DRIVER_HEADING.return), [H.severity]: 'attention', [H.ruleId]: 'CON-09', [H.evidence]: 'CON-09 evidence.', [H.generated]: 'Beta text.', [H.slide]: 'Beta text.', [H.note]: WITHHELD_B },
      { [H.row]: 'Not evaluated', [H.ruleId]: 'PERF-06', [H.note]: 'PERF-06, not evaluated: the performance tables (section 5) are not computed for this review' },
      { [H.row]: 'Note', [H.note]: '1 observation is left out of this sheet: 1 with no text (CON-05).' },
    ]);
    assert.equal(LEFT_OUT_WHERE, 'this sheet');
    assert.ok(!rows.some((r) => r[H.ruleId] === 'CON-04'), 'a silent rule is not listed');
  });

  test('a withheld part shows in Evidence as the screen does; the edit of B, if current, would print and drop the withheld note', () => {
    const b = cardOf({ ...B, parts: [{ label: 'Evidence', text: WORDING_AWAITING_OWNER }], edit: { text: 'Beta edited.', editedAt: 'x', stale: false, note: null, lint: [] } });
    const r = rowsOf(observationsSheet(exp(vmOf({ groups: [{ driver: 'return', heading: DRIVER_HEADING.return, note: null, items: [b] }], notFired: [] })), OPTS));
    assert.equal(r[2]![H.evidence], WORDING_AWAITING_OWNER);
    assert.equal(r[2]![H.slide], 'Beta edited.');
    assert.equal(r[2]![H.note], undefined);
  });

  test('the "both" group carries its note on its rows; an edit failing the lint is set aside; a text failing the deck lint is left out', () => {
    const dash = String.fromCharCode(0x2013);
    const lintEdit = cardOf({ ruleId: 'REB-01', text: 'Rebalance text.', edit: { text: `Edited ${dash} with a dash.`, editedAt: 'x', stale: false, note: null, lint: [] } });
    const badText = cardOf({ ruleId: 'REB-02', text: `Generated ${dash} with a dash.` });
    const r = rowsOf(observationsSheet(exp(vmOf({ groups: [{ driver: 'both', heading: DRIVER_HEADING.both, note: BOTH_HEADING_NOTE, items: [lintEdit, badText] }], notFired: [] })), OPTS));
    const reb = r.find((x) => x[H.ruleId] === 'REB-01')!;
    assert.equal(reb[H.slide], 'Rebalance text.');
    assert.equal(reb[H.note], `${BOTH_HEADING_NOTE} 1 analyst edit was set aside: it does not pass the text lint (REB-01); the generated text is printed.`);
    assert.ok(!r.some((x) => x[H.ruleId] === 'REB-02'));
    assert.equal(r[r.length - 1]![H.note], '1 observation is left out of this sheet: 1 with its text does not pass the deck text lint (REB-02).');
  });
});

describe('the states with nothing printed', () => {
  test('empty: only D and one more not evaluated: the screen\'s sentence with "2 rules", then the two rows', () => {
    const r = rowsOf(observationsSheet(exp(vmOf({ groups: [], notFired: [notEvaluated('PERF-06'), notEvaluated('PERF-07')] })), OPTS));
    assert.deepEqual(r.slice(2).map((x) => [x[H.row], x[H.ruleId] ?? null, x[H.note]]), [
      ['Note', null, `${NO_OBSERVATION_SHOWN} 2 rules could not be evaluated; they are listed below.`],
      ['Not evaluated', 'PERF-06', notEvaluated('PERF-06').line],
      ['Not evaluated', 'PERF-07', notEvaluated('PERF-07').line],
    ]);
    const one = rowsOf(observationsSheet(exp(vmOf({ groups: [], notFired: [notEvaluated('PERF-06')] })), OPTS));
    assert.equal(one[2]![H.note], `${NO_OBSERVATION_SHOWN} 1 rule could not be evaluated; it is listed below.`);
    const none = rowsOf(observationsSheet(exp(vmOf({ groups: [], notFired: [] })), OPTS));
    assert.deepEqual(none, [SCOPE_ROW, AS_ON_ROW, { [H.row]: 'Note', [H.note]: NO_OBSERVATION_SHOWN }]);
  });

  test('no look-through: the screen\'s own lead in place of the empty sentence, then every rule not evaluated', () => {
    const r = rowsOf(observationsSheet(exp(vmOf({ groups: [], notFired: [notEvaluated('CON-01'), notEvaluated('CON-02')] }), NO_LOOKTHROUGH_LEAD), OPTS));
    assert.deepEqual(r.slice(2).map((x) => x[H.note]), [NO_LOOKTHROUGH_LEAD, notEvaluated('CON-01').line, notEvaluated('CON-02').line]);
    assert.ok(!r.some((x) => x[H.note]?.startsWith(NO_OBSERVATION_SHOWN)));
  });

  test('only qualifiers fired: one Note row names them as left out (the slide prints none)', () => {
    const q = cardOf({ ruleId: 'DQ-01', text: 'A qualifier.' });
    const r = rowsOf(observationsSheet(exp(vmOf({ groups: [], qualifiers: [q], notFired: [] })), OPTS));
    assert.deepEqual(r, [SCOPE_ROW, AS_ON_ROW, { [H.row]: 'Note', [H.note]: `1 observation is left out of this sheet: 1 with ${QUALIFIER_LEFT_OUT} (DQ-01).` }]);
  });

  test('no as-on date: the scope row and the reason the rules are not run', () => {
    const r = rowsOf(observationsSheet({ scopeLabel: 'Family', why: 'The observation rules are not run: the review has no as-on date: not given' }, OPTS));
    assert.deepEqual(r, [SCOPE_ROW, { [H.row]: 'Note', [H.note]: 'The observation rules are not run: the review has no as-on date: not given' }]);
  });
});

describe('text safety', () => {
  const edited = (text: string) => cardOf({ ruleId: 'CON-01', text: 'Alpha text.', edit: { text, editedAt: 'x', stale: false, note: null, lint: [] } });
  const bookOf = (cards: ObservationCard[]) => {
    const input = sampleInput('standard');
    return readXlsx(buildOverviewWorkbook({ ...input, observations: exp(vmOf({ groups: [{ driver: 'risk', heading: DRIVER_HEADING.risk, note: null, items: cards }], notFired: [] })) }));
  };

  test('an edit "-Alpha" and one "=SUM(1,2)": inline strings with quotePrefix in Edited Text and Slide Text, no formula; a newline kept', () => {
    const wb = bookOf([edited('-Alpha'), edited('=SUM(1,2)'), edited('Line one.\nLine two.'), cardOf({ ruleId: 'CON-03', text: 'No edit.' })]);
    const sh = sheetByName(wb, SHEETS.observations);
    const t = sheetTable(sh);
    const ci = (h: string) => t[0]!.indexOf(h);
    for (const [r, want] of [[4, '-Alpha'], [5, '=SUM(1,2)']] as const) { // row 2 the scope, row 3 the as-on date
      for (const h of [H.edited, H.slide]) {
        const ref = `${String.fromCharCode(65 + ci(h))}${r}`;
        const c = sh.cells.get(ref)!;
        assert.equal(c.v, want, ref);
        assert.equal(c.t, 'inlineStr', ref);
        assert.equal(c.f, null, `${ref}: never a formula`);
        assert.equal(wb.styles!.xfs[c.s]!.quotePrefix, true, `${ref}: quotePrefix`);
      }
    }
    assert.equal(t[5]![ci(H.slide)], 'Line one.\nLine two.');
    // an empty Edited Text is an absent cell, never "null"
    assert.equal(t[6]![ci(H.edited)], null);
    assert.ok(![...sh.cells.values()].some((c) => c.v === 'null' || c.v === 'undefined'));
    assert.ok(!/<f>/.test(sh.xml));
  });

  test(`an edit longer than one cell holds (${MAX_CELL_TEXT}): the Note says which cells are cut`, () => {
    const long = `${'Word '.repeat(7000)}end.`;
    assert.ok(long.length > MAX_CELL_TEXT);
    const r = rowsOf(observationsSheet(exp(vmOf({ groups: [{ driver: 'risk', heading: DRIVER_HEADING.risk, note: null, items: [edited(long)] }], notFired: [] })), OPTS));
    assert.equal(r[2]![H.note], cutNote([H.edited, H.slide]));
    assert.equal(cutNote([H.edited, H.slide]), 'Edited Text and Slide Text are cut to the first 32,767 characters, the most one Excel cell holds; section 3 shows the whole text.');
    const wb = bookOf([edited(long)]);
    const t = sheetTable(sheetByName(wb, SHEETS.observations));
    assert.equal(String(t[3]![t[0]!.indexOf(H.edited)]).length, MAX_CELL_TEXT);
  });

  test('no sentence the sheet builds has an en or em dash', () => {
    const all = JSON.stringify(rowsOf(observationsSheet(exp(vmOf()), OPTS)));
    const DASHES = new RegExp(`[${String.fromCharCode(0x2013)}${String.fromCharCode(0x2014)}]`);
    assert.ok(!DASHES.test(all));
    assert.ok(!DASHES.test(OBSERVATIONS_READ_ME));
  });
});

describe('the workbook', () => {
  test('without observations: no sheet, the bytes as before; with: after Distributor Allocation, listed by the Read Me', () => {
    const input = sampleInput('standard');
    const before = buildOverviewWorkbook(input);
    assert.ok(!readXlsx(before).sheets.some((s) => s.name === SHEETS.observations));
    const wb = readXlsx(buildOverviewWorkbook({ ...input, observations: exp(vmOf()) }));
    const names = wb.sheets.map((s) => s.name);
    assert.equal(names.indexOf(SHEETS.observations), names.indexOf(SHEETS.distributors) + 1);
    const readMe = sheetTable(sheetByName(wb, SHEETS.readMe));
    assert.deepEqual(readMe.find((r) => r[0] === 'Observations sheet')!.slice(0, 2), ['Observations sheet', OBSERVATIONS_READ_ME]);
    assert.ok(String(readMe.find((r) => r[0] === 'Sheets in this workbook')![1]).includes('Distributor Allocation, Observations, Audit Log'));
  });
});

describe('through the real engine and the store (family-a): the sheet\'s Slide Text is what C-13 prints', () => {
  test('a fresh edit and a stale one: each Slide Text cell is a bullet of the Observations slides of the same review', async () => {
    const w = nodeWiring();
    const store = createStore({ wiring: w as Wiring, prefs: memoryPrefs().prefs, logos: [] });
    const f = fixtureById('family-a');
    store.dispatch({ type: 'file-picked', fileName: 'family-a.xlsx', bytes: f.bytes });
    for (const [k, x] of Object.entries(f.answers ?? {})) store.dispatch({ type: 'answer', field: k as 'xirr', choice: x as never });
    store.dispatch({ type: 'accept' });
    store.dispatch({ type: 'as-on', day: ymdToDay(2026, 9, 30)! });
    acknowledgeAllCatalogue(store);
    const o = deckObservationsOf(deckInputsOf(store.get())!, 'family');
    assert.ok('vm' in o);
    const [a, b] = o.vm.groups.flatMap((g) => g.items);
    assert.ok(a && b, 'family-a fires two narrative observations');
    store.dispatch({ type: 'observation-edit', key: a.key, scopeKey: 'family', ruleId: a.ruleId, fingerprint: a.fingerprint, textGenerated: a.text!, text: '-The analyst words it so.' });
    store.dispatch({ type: 'observation-edit', key: b.key, scopeKey: 'family', ruleId: b.ruleId, fingerprint: 'fp1_0000000000000000', textGenerated: b.text!, text: 'An edit on evidence that has since changed.' });
    acknowledgeAllCatalogue(store);
    await store.exportWorkbook();
    const t = sheetTable(sheetByName(readXlsx((w as NodeWiring).last.xlsx!.bytes), SHEETS.observations));
    tickEverySlide(store); // CR-0035: every slide, the analyst toggles too
    const out = await store.exportFrameDeck({ kind: 'full' });
    assert.ok(out.kind === 'deck');
    const slides = (await slideInventory((w as NodeWiring).last.pptx!.bytes, lib.JSZip)).slides
      .filter((s) => s.shapes.some((x) => x.name === 'chrome title' && x.text.startsWith('OBSERVATIONS')));
    const bullets = slides.flatMap((s) => s.shapes.filter((x) => / bullets$/.test(x.name)).map((x) => x.text)).join('\n');
    const ci = (h: string) => t[0]!.indexOf(h);
    const obsRows = t.slice(1).filter((r) => r[ci(H.row)] === 'Observation');
    assert.equal(obsRows.length, o.vm.groups.flatMap((g) => g.items).length, 'every narrative card is a row (none left out in family-a)');
    for (const r of obsRows) assert.ok(bullets.includes(String(r[ci(H.slide)])), `C-13 prints ${String(r[ci(H.ruleId)])}'s Slide Text`);
    const rowA = obsRows.find((r) => r[ci(H.ruleId)] === a.ruleId && (r[ci(H.subject)] ?? null) === a.subject)!;
    const rowB = obsRows.find((r) => r[ci(H.ruleId)] === b.ruleId && (r[ci(H.subject)] ?? null) === b.subject)!;
    assert.equal(rowA[ci(H.slide)], '-The analyst words it so.');
    assert.equal(rowB[ci(H.slide)], b.text);
    assert.equal(rowB[ci(H.edited)], 'An edit on evidence that has since changed.');
    assert.match(String(rowB[ci(H.note)]), /^1 analyst edit was set aside: evidence changed/);
    assert.deepEqual(t[1]!.filter((x) => x !== null), ['Note', 'Scope: Family', SCOPE_NOTE]);
  });
});
