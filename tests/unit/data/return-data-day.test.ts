// covers: E-31 E-147 U-08 KI-083
// W-149: ONE date for the return data of one uploaded file (app/src/data/performance-sources.ts returnDataDay): the
// month-end label of the date the file states when a month end lies within 7 days of it (before or after), otherwise
// the stated date itself (never "date not available" when the file states a day). The Moderator's decisions D136 (1)
// and D137 (3) under the owner's delegation of 10 Dec 2026 (he can overturn them); the owner's own answers on the
// October label are PD-57 and PD-58 (DECISION_LOG). Day numbers only, no clock: the same in every time zone.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { returnDataDay } from '../../../app/src/data/performance-sources.ts';
import { dayToIso } from '../../../app/src/engine/dates.ts';
import { STATUS } from '../../../app/src/model/status.ts';

const iso = (v: ReturnType<typeof returnDataDay>): string => (v.kind === 'value' ? dayToIso(v.v) : `missing: ${v.status} ${v.reason}`);

describe('returnDataDay: one date per uploaded file (W-149)', () => {
  test('a stated day within 7 days of a month end gives that month end (the label)', () => {
    assert.equal(iso(returnDataDay('As on 2026-Nov-02', 'MF Monitor')), '2026-10-31'); // Mon 2 Nov: 2 days after 31 Oct
    assert.equal(iso(returnDataDay('31-Oct-2026', 'Direct monitor')), '2026-10-31');
    assert.equal(iso(returnDataDay('24-Oct-2026', 'MF Monitor')), '2026-10-31'); // 7 days before
    assert.equal(iso(returnDataDay('7-Nov-2026', 'MF Monitor')), '2026-10-31'); // 7 days after
    assert.equal(iso(returnDataDay('30-Sep-2026', 'Direct monitor')), '2026-09-30');
    assert.equal(iso(returnDataDay('As on 2026-Dec-01', 'MF Monitor')), '2026-11-30'); // a month that is not the embedded one
  });
  test('no month end within 7 days: the stated day itself (D137 (3))', () => {
    assert.equal(iso(returnDataDay('8-Nov-2026', 'MF Monitor')), '2026-11-08'); // 8 days after 31 Oct, 22 before 30 Nov
    assert.equal(iso(returnDataDay('15-Oct-2026', 'MF Monitor')), '2026-10-15');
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
