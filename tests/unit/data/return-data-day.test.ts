// covers: E-31 E-147 U-08 KI-083
// W-149: ONE date for the return data of one uploaded file (app/src/data/performance-sources.ts returnDataDay): the
// month end ON OR BEFORE the date the file states when it lies within 7 days of it, otherwise the stated date itself
// (never "date not available" when the file states a day; never a label later than the stated day). The Moderator's
// decisions D136 (1), D137 (3) and D142 under the owner's delegation of 10 Dec 2026 (he can overturn them); the owner's own answers on the
// October label are PD-57 and PD-58 (DECISION_LOG). Day numbers only, no clock: the same in every time zone.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { returnDataDay } from '../../../app/src/data/performance-sources.ts';
import { dayToIso, dayToYmd, formatDay, ymdToDay } from '../../../app/src/engine/dates.ts';
import type { DayNumber } from '../../../app/src/model/value.ts';
import { STATUS } from '../../../app/src/model/status.ts';

const iso = (v: ReturnType<typeof returnDataDay>): string => (v.kind === 'value' ? dayToIso(v.v) : `missing: ${v.status} ${v.reason}`);

describe('returnDataDay: one date per uploaded file (W-149)', () => {
  test('a month end on or before the stated day and within 7 days of it gives that month end (the label)', () => {
    assert.equal(iso(returnDataDay('As on 2026-Nov-02', 'MF Monitor')), '2026-10-31'); // Mon 2 Nov: 2 days after 31 Oct
    assert.equal(iso(returnDataDay('31-Oct-2026', 'Direct monitor')), '2026-10-31'); // a month end is itself
    assert.equal(iso(returnDataDay('7-Nov-2026', 'MF Monitor')), '2026-10-31'); // 7 days after
    assert.equal(iso(returnDataDay('30-Sep-2026', 'Direct monitor')), '2026-09-30');
    assert.equal(iso(returnDataDay('As on 2026-Dec-01', 'MF Monitor')), '2026-11-30'); // a month that is not the embedded one
  });
  test('otherwise the stated day itself: never a later month end (D142), never "not available" (D137 (3))', () => {
    assert.equal(iso(returnDataDay('27-Oct-2026', 'MF Monitor')), '2026-10-27'); // the financial review's case: not 31 Oct
    assert.equal(iso(returnDataDay('25-Nov-2026', 'MF Monitor')), '2026-11-25'); // not 30 Nov
    assert.equal(iso(returnDataDay('8-Nov-2026', 'MF Monitor')), '2026-11-08'); // 8 days after 31 Oct
    assert.equal(iso(returnDataDay('15-Oct-2026', 'MF Monitor')), '2026-10-15');
    for (let d = 24; d <= 30; d++) assert.equal(iso(returnDataDay(`${d}-Oct-2026`, 'MF Monitor')), `2026-10-${d}`); // 24 to 30: each its own day
    assert.equal(iso(returnDataDay('24-Nov-2026', 'MF Monitor')), '2026-11-24');
    assert.equal(iso(returnDataDay('29-Nov-2026', 'MF Monitor')), '2026-11-29');
  });
  test('property, every day of 2026 to 2028: never after the stated day; the stated day or a month end at most 7 days before it', () => {
    const start = ymdToDay(2026, 1, 1)!, end = ymdToDay(2028, 12, 31)!;
    let labelled = 0, kept = 0;
    for (let x = start; x <= end; x++) {
      const day = x as DayNumber;
      const { y, m, d } = dayToYmd(day);
      const r = returnDataDay(formatDay(day), 'MF Monitor');
      assert.ok(r.kind === 'value', formatDay(day));
      assert.ok(r.v <= day, `${formatDay(day)} -> later ${dayToIso(r.v)}`);
      const isMonthEnd = dayToYmd((r.v + 1) as DayNumber).d === 1;
      assert.ok(r.v === day || (isMonthEnd && day - r.v <= 7), `${formatDay(day)} -> ${dayToIso(r.v)}`);
      // independent rule: the 1st to the 7th take the previous month's end; every other day is itself
      const expect = d <= 7 ? ymdToDay(y, m, 1)! - 1 : day;
      assert.equal(r.v, expect, formatDay(day));
      if (r.v === day) kept++; else labelled++;
    }
    assert.equal(labelled + kept, end - start + 1);
    assert.equal(labelled, 36 * 7); // 36 months, the 1st to the 7th of each
  });
  test('no date, or a date that cannot be read: the reasons of uploadedDay, word for word', () => {
    const none = returnDataDay('', 'MF Monitor');
    assert.ok(none.kind === 'missing' && none.status === STATUS.NOT_AVAILABLE && none.reason === 'the uploaded MF Monitor states no data date');
    assert.equal(returnDataDay(undefined, 'MF Monitor').kind, 'missing');
    const bad = returnDataDay('As on Novembr', 'MF Monitor');
    assert.ok(bad.kind === 'missing' && bad.status === STATUS.INVALID_SOURCE && bad.reason === "the file's date could not be read: As on Novembr");
  });
  test('the label keeps the stated text as its provenance', () => {
    const d = returnDataDay('As on 2026-Nov-02', 'MF Monitor');
    assert.ok(d.kind === 'value');
    assert.equal(d.prov.asOf, 'As on 2026-Nov-02');
    assert.deepEqual(d.prov.sources, ['uploaded MF Monitor']);
  });
});
