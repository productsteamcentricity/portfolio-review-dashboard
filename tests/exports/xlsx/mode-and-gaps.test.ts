// covers: AC-03 AC-19 BR-5.4 E-81 E-135
// W-106: the review mode in the workbook's Read Me (its label) and _manifest (its code), and in every export audit entry
// (KI-421a, KI-422, KI-423a); the Equity Analytics Market cap and Sector rows with the As On date when every contributor has
// the same one (KI-425); no "null" in the Audit Log's Detail (KI-436). Through the real builder and the real store; synthetic
// data only. The rules here are the Moderator's defaults (ticket check 8, W-106); the Moderator's decision D6 under the owner's
// delegation of 10 Dec 2026 (he can overturn it): no own mode row for a workbook in its own Audit Log.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { AuditEntry } from '../../../app/src/model/audit.ts';
import type { DayNumber, Value } from '../../../app/src/model/value.ts';
import type { CellSpec, SheetSpec } from '../../../app/src/exports/xlsx/spec.ts';
import type { ReviewLookthrough, ScopeLookthrough } from '../../../app/src/model/lookthrough.ts';
import { buildOverviewWorkbook } from '../../../app/src/exports/xlsx/overview-workbook.ts';
import { detailText } from '../../../app/src/exports/xlsx/sheets/audit-log.ts';
import { asOnNoteApplies, commonAsOn, equityAnalyticsSheet, LT_AS_ON_NOTE, LT_SHEET_HEADERS as H } from '../../../app/src/exports/xlsx/sheets/equity-analytics.ts';
import { auditValidationDecision } from '../../../app/src/services/audit-log.ts';
import { MODE_LABEL } from '../../../app/src/views/observations-vm.ts';
import { STATUS } from '../../../app/src/model/status.ts';
import { present } from '../../../app/src/engine/value.ts';
import { dayToExcelSerial, formatDay, ymdToDay } from '../../../app/src/engine/dates.ts';
import { createStore } from '../../../app/src/ui/store.ts';
import { UPLOAD_DATE_AS_ON_METHOD, UPLOAD_DATE_VALUATION_METHOD } from '../../../app/src/engine/lookthrough/client-uploads.ts';
import { sampleInput } from './sample-input.ts';
import { sample } from './analytics-sample.ts';
import { readXlsx, sheetByName, sheetTable } from '../../helpers/xlsx-read.ts';
import { fixtureById, nodeWiring } from '../../helpers/node-wiring.ts';
import { memoryPrefs } from '../../helpers/sample-review.ts';
import { acknowledgeAllCatalogue } from '../../helpers/catalogue-ack.ts';

type Rows = unknown[][];
const tab = (bytes: Uint8Array, name: string): Rows => sheetTable(sheetByName(readXlsx(bytes), name));
const readMe = (b: Uint8Array): Rows => tab(b, 'Read Me and Controls');
const manifest = (b: Uint8Array): Rows => tab(b, '_manifest');

describe('the mode in the Read Me and _manifest (KI-422, KI-423a)', () => {
  const none = buildOverviewWorkbook(sampleInput('standard'));
  const ro = buildOverviewWorkbook({ ...sampleInput('standard'), mode: 'RO' });
  const rb = buildOverviewWorkbook({ ...sampleInput('standard'), mode: 'RB' });

  test('Read Me: the label the screen prints; no mode: blank and NOT AVAILABLE; the milestone text is gone', () => {
    assert.deepEqual(readMe(ro).find((r) => r[0] === 'Mode')?.slice(0, 3), ['Mode', 'Portfolio Review Only', null]);
    assert.deepEqual(readMe(rb).find((r) => r[0] === 'Mode')?.slice(0, 3), ['Mode', 'Portfolio Review with Rebalancing', null]);
    assert.deepEqual([MODE_LABEL.RO, MODE_LABEL.RB], ['Portfolio Review Only', 'Portfolio Review with Rebalancing']);
    assert.deepEqual(readMe(none).find((r) => r[0] === 'Mode')?.slice(0, 3), ['Mode', null, STATUS.NOT_AVAILABLE]);
    for (const b of [none, ro, rb]) assert.ok(!readMe(b).flat().some((x) => typeof x === 'string' && x.includes('(M1.4)')));
    // every other row, and the order, as without a mode
    const other = (b: Uint8Array): Rows => readMe(b).filter((r) => r[0] !== 'Mode');
    assert.deepEqual(other(ro), other(none));
    assert.deepEqual(readMe(ro).map((r) => r[0]), readMe(none).map((r) => r[0]));
  });

  test('_manifest: a mode row with the code after reviewFingerprint; no mode: no row; the rest unchanged', () => {
    const keys = (b: Uint8Array): unknown[] => manifest(b).map((r) => r[0]);
    assert.deepEqual(manifest(ro).find((r) => r[0] === 'mode')?.slice(0, 2), ['mode', 'RO']);
    assert.deepEqual(manifest(rb).find((r) => r[0] === 'mode')?.slice(0, 2), ['mode', 'RB']);
    assert.equal(keys(ro).indexOf('mode'), keys(ro).indexOf('reviewFingerprint') + 1);
    assert.equal(keys(none).includes('mode'), false);
    assert.deepEqual(manifest(ro).filter((r) => r[0] !== 'mode'), manifest(none));
  });
});

describe('the Audit Log Detail leaves a null key out (KI-436)', () => {
  test('the ticket example: before "reference=null", after no reference key', () => {
    assert.equal(detailText({ ruleId: 'DQ-01', decision: 'acknowledged', reference: null, count: 2 }), 'count=2; decision=acknowledged; ruleId=DQ-01');
    assert.equal(detailText({ a: null, b: null }), '');
    assert.equal(detailText({ zero: 0, no: false, empty: '' }), 'empty=; no=false; zero=0', 'a 0, a false and an empty text are values, kept as before');
  });

  test('through the builder: a High result acknowledged without a reference or count; an all-null detail is a blank cell', () => {
    const ack = auditValidationDecision(() => '2026-10-24T00:00:02.000Z', {
      id: 'r1', ruleId: 'DQ-01', severity: 'High', status: 'FAIL', scope: { kind: 'holdings' },
    } as unknown as Parameters<typeof auditValidationDecision>[1], 'acknowledged');
    assert.equal(ack.detail['reference'], null);
    assert.equal(ack.detail['count'], null);
    const input = sampleInput('standard');
    const extra: AuditEntry[] = [{ ...ack, id: 'audit:3' }, { id: 'audit:4', at: '2026-10-24T00:00:03.000Z', kind: 'edit', summary: 'S.', detail: { x: null } }];
    const al = tab(buildOverviewWorkbook({ ...input, audit: [...input.audit, ...extra] }), 'Audit Log');
    const d = al[0]!.indexOf('Detail');
    assert.equal(al[3]![d], 'decision=acknowledged; resultId=r1; ruleId=DQ-01; severity=High');
    assert.equal(al[4]![d] ?? null, null);
    assert.ok(!al.flat().some((x) => typeof x === 'string' && /\bnull\b/.test(x)), 'no "null" in any cell');
  });
});

describe('Equity Analytics: Market cap and Sector rows with the one As On date (KI-425)', () => {
  const S = sample();
  const day = (y: number, m: number, d: number): DayNumber => ymdToDay(y, m, d)!;
  const dated = (v: DayNumber): Value<DayNumber> => present(v, 'date', { sources: ['synthetic'], method: 'test' });
  const withDates = (dates: Array<Value<DayNumber>>, provider?: 'soa-upload' | 'hybrid-vendor', all = false): ReviewLookthrough => ({
    ...S.lt,
    scopes: S.lt.scopes.map((s): ScopeLookthrough => (s.basis.scope.kind !== 'family' ? s : {
      ...s, equity: { ...s.equity, contributors: s.equity.contributors.map((c, i) => ({ ...c, asOn: dates[i] ?? c.asOn, ...(provider && (all || i === 1) ? { provider } : {}) })) },
    })),
  });
  const col = (sh: SheetSpec, name: string): number => sh.columns.findIndex((c) => c.header === name);
  const cell = (sh: SheetSpec, r: CellSpec[], name: string): unknown => { const c = r[col(sh, name)]; return c === null || c === undefined ? null : c.kind === 'fx' ? c.cached : c.v; };
  const block = (sh: SheetSpec, b: string): CellSpec[][] => sh.rows.filter((r) => cell(sh, r, H.block) === b);
  const sheetOf = (lt: ReviewLookthrough): SheetSpec => equityAnalyticsSheet({ result: lt, error: null }, S.label);

  test('the sample has two contributors (both from the equity analytics)', () => {
    const fam = S.lt.scopes.find((s) => s.basis.scope.kind === 'family')!;
    assert.equal(fam.equity.contributors.length, 2);
  });

  test('both dated 30 Sep 2026: the rows carry 30 Sep 2026, the same day as the holding rows and the exposure note', () => {
    const d = day(2026, 9, 30);
    const sh = sheetOf(withDates([dated(d), dated(d)]));
    const rows = [...block(sh, 'Market cap'), ...block(sh, 'Sector')];
    assert.ok(rows.length >= 3);
    for (const r of rows) assert.equal(cell(sh, r, H.asOn), dayToExcelSerial(d));
    for (const r of block(sh, 'Holding included')) assert.equal(cell(sh, r, H.asOn), dayToExcelSerial(d));
    const note = String(cell(sh, block(sh, 'Exposure').find((r) => cell(sh, r, H.name) === 'Equity exposure')!, H.note));
    assert.ok(note.includes(`Equity analytics as on ${formatDay(d)}`), note);
    assert.equal(formatDay(d), '30 Sep 2026');
    // the other rows are as before: no As On
    for (const b of ['Company', 'Top sectors', 'Count', 'Coverage']) for (const r of block(sh, b)) assert.equal(cell(sh, r, H.asOn), null, b);
  });

  test('30 Sep and 15 Oct, one date missing, or no date at all: the rows stay blank', () => {
    for (const lt of [withDates([dated(day(2026, 9, 30)), dated(day(2026, 10, 15))]), withDates([dated(day(2026, 9, 30))]), S.lt]) {
      const sh = sheetOf(lt);
      for (const r of [...block(sh, 'Market cap'), ...block(sh, 'Sector')]) assert.equal(cell(sh, r, H.asOn), null);
    }
  });

  test('commonAsOn: the truth table', () => {
    const fam = withDates([dated(day(2026, 9, 30)), dated(day(2026, 9, 30))]).scopes.find((s) => s.basis.scope.kind === 'family')!;
    const cs = fam.equity.contributors;
    assert.equal(commonAsOn(cs)?.kind, 'value');
    assert.equal(commonAsOn([]), undefined, 'no contributor: no date');
    assert.equal(commonAsOn([cs[0]!]) && (commonAsOn([cs[0]!]) as { v: number }).v, day(2026, 9, 30), 'one dated contributor');
    const upload = withDates([dated(day(2026, 9, 30)), dated(day(2026, 10, 15))], 'soa-upload').scopes.find((s) => s.basis.scope.kind === 'family')!;
    assert.equal(commonAsOn(upload.equity.contributors), undefined, 'a vendor date and an uploaded statement of another day: none');
    const sameUpload = withDates([dated(day(2026, 9, 30)), dated(day(2026, 9, 30))], 'soa-upload').scopes.find((s) => s.basis.scope.kind === 'family')!;
    assert.equal((commonAsOn(sameUpload.equity.contributors) as { v: number } | undefined)?.v, day(2026, 9, 30), 'a vendor date and an uploaded statement of the same day: that day');
  });

  // W-114 (W-106 reviews, financial F1 and code F1): the date is taken only from the providers the Exposure note dates
  const exposureNote = (sh: SheetSpec): string => String(cell(sh, block(sh, 'Exposure').find((r) => cell(sh, r, H.name) === 'Equity exposure')!, H.note));
  test('W-114: two hybrid contributors of the same day, no equity-analytics or upload date: the cell is blank, as the note says no date is recorded', () => {
    const d = day(2026, 9, 30);
    const lt = withDates([dated(d), dated(d)], 'hybrid-vendor', true);
    const fam = lt.scopes.find((s) => s.basis.scope.kind === 'family')!;
    assert.deepEqual(fam.equity.contributors.map((c) => c.provider), ['hybrid-vendor', 'hybrid-vendor']);
    assert.equal(commonAsOn(fam.equity.contributors), undefined);
    const sh = sheetOf(lt);
    for (const r of [...block(sh, 'Market cap'), ...block(sh, 'Sector')]) assert.equal(cell(sh, r, H.asOn), null);
    const note = exposureNote(sh);
    assert.ok(note.startsWith('No holding here is read from the equity analytics, the only data with a recorded date;'), note);
    assert.ok(!note.includes(formatDay(d)), note);
  });

  test('W-114: one hybrid contributor beside an equity-analytics one of the same day: blank (the note dates only the vendor\'s)', () => {
    const d = day(2026, 9, 30);
    const sh = sheetOf(withDates([dated(d), dated(d)], 'hybrid-vendor'));
    for (const r of [...block(sh, 'Market cap'), ...block(sh, 'Sector')]) assert.equal(cell(sh, r, H.asOn), null);
  });

  test('W-114: every dated Market cap or Sector cell is a day the Exposure note states (all agree, differ, one missing, none)', () => {
    const d = day(2026, 9, 30);
    const cases: Array<[ReviewLookthrough, boolean]> = [
      [withDates([dated(d), dated(d)]), true],
      [withDates([dated(d), dated(day(2026, 10, 15))]), false],
      [withDates([dated(d)]), false],
      [S.lt, false],
      [withDates([dated(d), dated(d)], 'soa-upload'), true],
    ];
    for (const [lt, isDated] of cases) {
      const sh = sheetOf(lt);
      const rows = [...block(sh, 'Market cap'), ...block(sh, 'Sector')];
      const note = exposureNote(sh);
      for (const r of rows) {
        const v = cell(sh, r, H.asOn);
        if (!isDated) { assert.equal(v, null); continue; }
        assert.equal(v, dayToExcelSerial(d));
        assert.ok(note.includes(`as on ${formatDay(d)}`), note);
      }
    }
  });

  // W-114 fix 1, D38 CORRECTED (the Moderator's decision under the owner's delegation of 10 Dec 2026, he can overturn it; financial
  // review F3): the sentence only where every date is the equity analytics' own data date
  test('D38 corrected: the As On sentence only when every contributor is from the equity analytics with one date', () => {
    const d = day(2026, 9, 30);
    const by = (method: string): Value<DayNumber> => present(d, 'date', { sources: ['synthetic'], method });
    const asOnRows = (sh: SheetSpec): unknown[] => [...block(sh, 'Market cap'), ...block(sh, 'Sector')].map((r) => cell(sh, r, H.asOn));
    const cases: Array<[string, ReviewLookthrough, boolean, boolean]> = [
      ['all from the equity analytics, one date', withDates([dated(d), dated(d)]), true, true],
      ['two uploaded statements dated by the review\'s as-on date', withDates([by(UPLOAD_DATE_AS_ON_METHOD), by(UPLOAD_DATE_AS_ON_METHOD)], 'soa-upload', true), true, false],
      ['two uploaded statements dated by the Valuation Date', withDates([by(UPLOAD_DATE_VALUATION_METHOD), by(UPLOAD_DATE_VALUATION_METHOD)], 'soa-upload', true), true, false],
      ['mixed providers, the same date', withDates([dated(d), dated(d)], 'soa-upload'), true, false],
      ['differing dates', withDates([dated(d), dated(day(2026, 10, 15))]), false, false],
      ['no date at all', S.lt, false, false],
    ];
    for (const [what, lt, isDated, sentence] of cases) {
      const sh = sheetOf(lt);
      const note = exposureNote(sh);
      for (const v of asOnRows(sh)) assert.equal(v, isDated ? dayToExcelSerial(d) : null, what);
      assert.equal(note.includes(LT_AS_ON_NOTE), sentence, `${what}: ${note}`);
      if (sentence) assert.equal(note.split(LT_AS_ON_NOTE).length, 2, note);
      const fam = lt.scopes.find((s) => s.basis.scope.kind === 'family')!;
      assert.equal(asOnNoteApplies(fam.equity.contributors), sentence, what);
    }
    // the reviewer's case: the note's line names the review's as-on date, and no sentence denies it
    const rev = exposureNote(sheetOf(cases[1]![1]));
    assert.ok(rev.includes('the review\'s as-on date'), rev);
    assert.equal(asOnNoteApplies([]), false, 'no contributor');
    assert.equal(LT_AS_ON_NOTE, '"As On" is the date of the look-through data, not of the market values.');
  });
});

describe('the export entries name the mode, through the store (KI-421a)', () => {
  test('the first workbook carries no export entry; the second carries the first with mode=RO; a slide too; the label stays redacted', async () => {
    const w = nodeWiring();
    const store = createStore({ wiring: w, prefs: memoryPrefs().prefs, logos: [] });
    const f = fixtureById('family-a');
    store.dispatch({ type: 'file-picked', fileName: 'family-a.xlsx', bytes: f.bytes });
    for (const [k, v] of Object.entries(f.answers ?? {})) store.dispatch({ type: 'answer', field: k as 'xirr', choice: v as never });
    store.dispatch({ type: 'accept' });
    store.dispatch({ type: 'as-on', day: ymdToDay(2026, 9, 30)! });
    store.dispatch({ type: 'family-label', label: 'EXT RO Family' });
    acknowledgeAllCatalogue(store);
    assert.equal(store.get().observations.mode, 'RO');
    const exportRows = (): Rows => { const al = tab(w.last.xlsx!.bytes, 'Audit Log'); const k = al[0]!.indexOf('Kind'); return al.slice(1).filter((r) => r[k] === 'export'); };
    const detailOf = (al: Rows, r: unknown[]): string => String(r[al[0]!.indexOf('Detail')]);

    await store.exportWorkbook();
    assert.equal(exportRows().length, 0, 'the first file of the session shows no export');
    assert.equal(readMe(w.last.xlsx!.bytes).find((r) => r[0] === 'Mode')?.[1], 'Portfolio Review Only');
    assert.equal(manifest(w.last.xlsx!.bytes).find((r) => r[0] === 'mode')?.[1], 'RO');
    await store.exportDeck();
    await store.exportWorkbook();
    const al = tab(w.last.xlsx!.bytes, 'Audit Log');
    const rows = exportRows();
    assert.equal(rows.length, 2);
    assert.match(detailOf(al, rows[0]!), /^bytes=\d+; fileName=<family label>_\S*\.xlsx; kind=xlsx; mode=RO; sha256=[0-9a-f]{64}$/);
    assert.match(detailOf(al, rows[1]!), /^bytes=\d+; fileName=<family label>_\S*\.pptx; kind=pptx; mode=RO; sha256=[0-9a-f]{64}$/);
    const exports = store.get().exportLog.filter((e) => e.kind === 'export');
    assert.deepEqual(exports.map((e) => e.detail['mode']), ['RO', 'RO', 'RO']);
    assert.ok(!JSON.stringify(store.get().exportLog).includes('EXT RO Family'), 'no family label in an entry');
    assert.equal(store.get().exportLog.some((e) => e.kind === 'mode-switch'), false, 'no switch, no mode-switch entry');
  });
});
