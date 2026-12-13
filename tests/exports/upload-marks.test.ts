// covers: W-3 E-81 E-82 E-83 E-58 E-59 KI-001
// W-74: the workbook sheets and the slides that print a look-through figure say which holdings are read from the analyst's
// uploaded client statement, in section 4's words (views/lookthrough.ts LT_UPLOAD_CELL_NO_DATE, LT_UPLOAD_DATES_TEXT). The
// synthetic look-through of tests/exports/xlsx/analytics-sample.ts, with the record of Fund A (and of Fund B for two holdings
// using two uploaded schemes) set to the engine's provider 'soa-upload' with no date, as the engine gives a statement's record
// (engine/lookthrough/provider.ts). Known answers: the line names each such holding with its mark; the dates sentence once
// per sheet; on every slide page the line and the sentence are in the notes on the slide (never speaker notes only); with no
// such record the sheets and slides carry no upload word and equal the sheets of the record before the change of provider.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { CellSpec, SheetSpec } from '../../app/src/exports/xlsx/spec.ts';
import type { ReviewLookthrough, ScopeLookthrough } from '../../app/src/model/lookthrough.ts';
import { sample, FUND_A, FUND_B, DELTA } from './xlsx/analytics-sample.ts';
import { equityAnalyticsSheet, LT_SHEET_HEADERS } from '../../app/src/exports/xlsx/sheets/equity-analytics.ts';
import { debtAnalyticsSheet } from '../../app/src/exports/xlsx/sheets/debt-analytics.ts';
import { overlapSheet, OVERLAP_HEADERS } from '../../app/src/exports/xlsx/sheets/overlap.ts';
import { debtVM, equityVM, LT_UPLOAD_CELL_NO_DATE, LT_UPLOAD_DATES_TEXT, LT_UPLOAD_DATES_TEXT_DECK } from '../../app/src/views/lookthrough.ts';
// W-115d1a re-pin (the Moderator's decisions D148 (6) and D151 under the owner's delegation of 10 Dec 2026; ticket item A6): the
// slides print the deck form of the dates sentence (LT_UPLOAD_DATES_TEXT_*_DECK, no pointer to the screen's section); sheets keep it.
import { overlapUploadItems, UPLOAD_LINE_LEAD, UPLOAD_NOTE_ROW, uploadLine } from '../../app/src/exports/upload-marks.ts';
import { selectOverlap } from '../../app/src/engine/overlap.ts';
import { buildOverlapVM } from '../../app/src/views/overlap.ts';
import { cambria } from '../../app/src/exports/pptx/measure.ts';
import { renderC15 } from '../../app/src/exports/pptx/components/C-15-analytics-equity.ts';
import { renderC16 } from '../../app/src/exports/pptx/components/C-16-analytics-debt.ts';
import { renderC17 } from '../../app/src/exports/pptx/components/C-17-overlap-matrix.ts';
import { c07Facts } from '../../app/src/exports/pptx/components/C-07-review-snapshot.ts';
import { deckOf, MARKER } from './pptx/sheet-deck.ts';
import { standardVM } from './pptx/sample-vm.ts';

const S = sample();
const NO_DATE = { kind: 'missing', status: 'NOT AVAILABLE', reason: 'the uploaded statement states no date' } as const;
const nameOf = (id: string): string => S.label(id);
/** The look-through with the records of the named schemes read from an uploaded statement (provider and date as the engine). */
function uploaded(names: readonly string[], provider = 'soa-upload'): ReviewLookthrough {
  const lt = structuredClone(S.lt) as ReviewLookthrough;
  for (const sc of lt.scopes) {
    for (const c of [...sc.equity.contributors, ...sc.debt.contributors]) if (names.includes(nameOf(c.holdingId))) Object.assign(c, { provider, asOn: NO_DATE });
    for (const f of sc.overlap.funds) if (names.includes(f.label)) Object.assign(f, { provider, asOn: NO_DATE });
  }
  return lt;
}
const familyOf = (lt: ReviewLookthrough): ScopeLookthrough => lt.scopes.find((s) => s.basis.scope.kind === 'family')!;
const text = (c: CellSpec | undefined): string => (c && c.kind === 'str' ? c.v : '');
const col = (sh: SheetSpec, h: string): number => sh.columns.findIndex((c) => c.header === h);
const H = LT_SHEET_HEADERS;
const UP = /uploaded statement|date not stated|client statement/i;
const count = (hay: string, needle: string): number => hay.split(needle).length - 1;
const mark = (name: string): string => `${name} (${LT_UPLOAD_CELL_NO_DATE})`;
/** A sheet without the W-74 additions: its Note row taken out and the mark taken off each Note. */
function withoutMarks(sh: SheetSpec): SheetSpec {
  const strip = (s: string): string => s.replace(/ ?Source: uploaded statement, date not stated\./g, '').replace(/ ?Fund \d+: uploaded statement, date not stated\./g, '').replace(LT_UPLOAD_CELL_NO_DATE, '');
  return { ...sh, rows: sh.rows.filter((r) => !r.some((c) => text(c) === UPLOAD_NOTE_ROW)).map((r) => r.map((c) => (c && c.kind === 'str' ? (strip(c.v) === '' ? null : { ...c, v: strip(c.v) }) : c))) };
}

describe('W-74 the workbook', () => {
  test('no record from an uploaded statement: no upload word on any look-through sheet', () => {
    for (const sh of [equityAnalyticsSheet({ result: S.lt, error: null }, S.label), debtAnalyticsSheet({ result: S.lt, error: null }, S.label), overlapSheet({ result: S.lt, error: null }, S.label)]) {
      assert.ok(!UP.test(JSON.stringify(sh.rows)), sh.name);
    }
  });

  test('Equity Analytics: the mark in the Note of the holding, one Note row under the basis notes, the dates sentence once', () => {
    const sh = equityAnalyticsSheet({ result: uploaded([FUND_A]), error: null }, S.label);
    const rows = sh.rows;
    const at = (r: CellSpec[], h: string) => text(r[col(sh, h)]);
    const held = rows.filter((r) => at(r, H.block) === 'Holding included');
    assert.deepEqual(held.map((r) => [at(r, H.name), at(r, H.note)]).sort(), [[FUND_A, LT_UPLOAD_CELL_NO_DATE], [FUND_B, '']].sort());
    const i = rows.findIndex((r) => at(r, H.name) === 'Equity exposure');
    assert.deepEqual([at(rows[i + 1]!, H.block), at(rows[i + 1]!, H.name), at(rows[i + 1]!, H.kind)], ['Exposure', UPLOAD_NOTE_ROW, 'Note']);
    assert.equal(at(rows[i + 1]!, H.note), `${UPLOAD_LINE_LEAD.sheet[0]}: ${mark(FUND_A)}. ${LT_UPLOAD_DATES_TEXT}`);
    assert.equal(count(JSON.stringify(rows), LT_UPLOAD_DATES_TEXT.replace(/"/g, '\\"')), 1, 'the dates sentence once');
    // nothing else of the sheet moves: without the additions it is the sheet of the same records under another provider
    assert.deepEqual(withoutMarks(sh), equityAnalyticsSheet({ result: uploaded([FUND_A], 'equity-vendor'), error: null }, S.label));
  });

  test('two holdings using two uploaded schemes are both named, on the one line', () => {
    const sh = equityAnalyticsSheet({ result: uploaded([FUND_A, FUND_B]), error: null }, S.label);
    const row = sh.rows.find((r) => text(r[col(sh, H.name)]) === UPLOAD_NOTE_ROW)!;
    assert.equal(text(row[col(sh, H.note)]), `${UPLOAD_LINE_LEAD.sheet[1]}: ${[mark(FUND_A), mark(FUND_B)].sort().join(' and ')}. ${LT_UPLOAD_DATES_TEXT}`.replace(`${mark(FUND_B)} and ${mark(FUND_A)}`, `${mark(FUND_A)} and ${mark(FUND_B)}`));
    assert.ok(text(row[col(sh, H.note)]).includes(FUND_A) && text(row[col(sh, H.note)]).includes(FUND_B));
  });

  test('Debt Analytics: the mark on the debt holding read from a statement, and its Note row', () => {
    const sh = debtAnalyticsSheet({ result: uploaded([DELTA]), error: null }, S.label);
    const at = (r: CellSpec[], h: string) => text(r[col(sh, h)]);
    const delta = sh.rows.find((r) => at(r, H.block) === 'Holding included' && at(r, H.name) === DELTA)!;
    assert.equal(at(delta, H.note), LT_UPLOAD_CELL_NO_DATE);
    const i = sh.rows.findIndex((r) => at(r, H.name) === 'Debt exposure');
    assert.equal(at(sh.rows[i + 1]!, H.note), `${UPLOAD_LINE_LEAD.sheet[0]}: ${mark(DELTA)}. ${LT_UPLOAD_DATES_TEXT}`);
  });

  test('Overlap: the fund row, each pair it is in, and one Note row under the scope', () => {
    const sh = overlapSheet({ result: uploaded([FUND_A]), error: null }, S.label);
    const O = OVERLAP_HEADERS;
    const at = (r: CellSpec[], h: string) => text(r[col(sh, h)]);
    const fund = sh.rows.find((r) => at(r, O.row) === 'Fund' && at(r, O.fundA) === FUND_A)!;
    assert.ok(at(fund, O.note).endsWith(`Source: ${LT_UPLOAD_CELL_NO_DATE}.`), at(fund, O.note));
    const other = sh.rows.find((r) => at(r, O.row) === 'Fund' && at(r, O.fundA) === FUND_B)!;
    assert.ok(!UP.test(at(other, O.note)));
    const n = familyOf(uploaded([FUND_A])).overlap.funds.find((f) => f.label === FUND_A)!.index + 1;
    const pairs = sh.rows.filter((r) => at(r, O.row) === 'Pair');
    assert.ok(pairs.length > 0 && pairs.every((r) => at(r, O.note).endsWith(`Fund ${n}: ${LT_UPLOAD_CELL_NO_DATE}.`)));
    assert.equal(at(sh.rows[1]!, O.fundA), UPLOAD_NOTE_ROW);
    assert.equal(at(sh.rows[1]!, O.note), `${UPLOAD_LINE_LEAD.overlapSheet[0]}: ${mark(FUND_A)}. ${LT_UPLOAD_DATES_TEXT}`);
    assert.deepEqual(withoutMarks(sh), overlapSheet({ result: uploaded([FUND_A], 'equity-vendor'), error: null }, S.label));
  });

  test('the line: at most five names, then "and K more"; none marked: no line', () => {
    const items = Array.from({ length: 7 }, (_x, i) => ({ ids: [`h${i}`], label: `Scheme ${i + 1}`, mark: LT_UPLOAD_CELL_NO_DATE }));
    assert.equal(uploadLine('slide', items), `${UPLOAD_LINE_LEAD.slide[1]}: ${items.slice(0, 5).map((x) => mark(x.label)).join(', ')} and 2 more.`);
    assert.equal(uploadLine('slide', []), null);
    // two holdings of one scheme (two clients): one name with its count (W-74b), the plural lead (two holdings)
    assert.equal(uploadLine('sheet', [{ ids: ['a'], label: 'Alpha', mark: LT_UPLOAD_CELL_NO_DATE }, { ids: ['b'], label: 'Alpha', mark: LT_UPLOAD_CELL_NO_DATE }]), `${UPLOAD_LINE_LEAD.sheet[1]}: Alpha (2 holdings, ${LT_UPLOAD_CELL_NO_DATE}).`);
  });
});

describe('W-74 the slides', () => {
  const onSlide = (sl: { shapes: { name: string; text: string }[] }, id: string): string => sl.shapes.filter((o) => o.name === 'chrome footnote' || o.name === `${id} notes`).map((o) => o.text).join(' ');
  const opts = { logo: null, measure: cambria, previewMarker: MARKER, scopeLabel: 'Family' };

  test('C-15: the line and the dates sentence on every page, on the slide itself; none without an upload', async () => {
    const vm = equityVM(familyOf(uploaded([FUND_A, FUND_B])), { unit: 'crore', holdingLabel: S.label });
    const { inv } = await deckOf((pptx) => renderC15(pptx, vm, opts));
    const line = `${UPLOAD_LINE_LEAD.slide[1]}: ${mark(FUND_A)} and ${mark(FUND_B)}.`;
    for (const sl of inv.slides) {
      const t = onSlide(sl, 'C-15');
      assert.ok(t.includes(line) || t.includes(`${UPLOAD_LINE_LEAD.slide[1]}: ${mark(FUND_B)} and ${mark(FUND_A)}.`), t);
      assert.ok(t.includes(LT_UPLOAD_DATES_TEXT_DECK), `slide ${sl.index}`);
    }
    const plain = await deckOf((pptx) => renderC15(pptx, equityVM(familyOf(S.lt), { unit: 'crore', holdingLabel: S.label }), opts));
    assert.ok(plain.inv.slides.every((sl) => !UP.test(onSlide(sl, 'C-15') + sl.notes)));
  });

  test('C-16: the debt holding read from a statement, on every page', async () => {
    const vm = debtVM(familyOf(uploaded([DELTA])), { unit: 'crore', holdingLabel: S.label });
    const { inv } = await deckOf((pptx) => renderC16(pptx, vm, opts));
    for (const sl of inv.slides) {
      const t = onSlide(sl, 'C-16');
      assert.ok(t.includes(`${UPLOAD_LINE_LEAD.slide[0]}: ${mark(DELTA)}.`) && t.includes(LT_UPLOAD_DATES_TEXT_DECK), t);
    }
  });

  test('C-17: the marked fund listed by number and name in the protected notes of every page', async () => {
    const lt = uploaded([FUND_A]);
    const o = familyOf(lt).overlap;
    const vm = buildOverlapVM({ result: o, selection: selectOverlap(o, { selected: o.funds.map((f) => f.index), thresholdPct: 0 }), holdings: S.review.holdings, unit: 'crore' });
    const { inv } = await deckOf((pptx) => renderC17(pptx, vm, { ...opts, uploaded: overlapUploadItems(o) }));
    const n = o.funds.find((f) => f.label === FUND_A)!.index + 1;
    for (const sl of inv.slides) {
      const t = onSlide(sl, 'C-17');
      assert.ok(t.includes(`${UPLOAD_LINE_LEAD.overlapSlide[0]} (fund ${n}): ${n}. ${mark(FUND_A)}.`) && t.includes(LT_UPLOAD_DATES_TEXT_DECK), t);
    }
    assert.equal(overlapUploadItems(familyOf(S.lt).overlap).size, 0, 'no upload: no fund marked');
  });

  test('C-07: the holdings behind the equity facts and the funds of the highest pair, in the protected notes', () => {
    const lt = uploaded([FUND_A]);
    const sc = familyOf(lt);
    const eq = equityVM(sc, { unit: 'crore', holdingLabel: S.label });
    const ol = buildOverlapVM({ result: sc.overlap, selection: selectOverlap(sc.overlap, { selected: sc.overlap.funds.map((f) => f.index), thresholdPct: 0 }), holdings: S.review.holdings, unit: 'crore' });
    const f = c07Facts({ overview: standardVM(), scope: 'family', equity: eq, overlap: ol, overlapUploaded: overlapUploadItems(sc.overlap) });
    // Fund A is a holding of the equity facts and a fund of the highest pair: named once
    assert.equal(f.details?.length, 1);
    assert.equal(f.details![0]!.full, `${UPLOAD_LINE_LEAD.snapshot[0]}: ${mark(FUND_A)}. ${LT_UPLOAD_DATES_TEXT_DECK}`);
    const plain = c07Facts({ overview: standardVM(), scope: 'family', equity: equityVM(familyOf(S.lt), { unit: 'crore', holdingLabel: S.label }) });
    assert.ok(!UP.test(plain.notes.join(' ')) && plain.details === undefined);
  });
});
