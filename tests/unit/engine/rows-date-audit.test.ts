// covers: E-135 CR-0056
// CR-0056: the Audit Log says where the valuation date of a figure computed from the base file's purchase rows came from, and only where
// that date bears on a figure. Synthetic rows (tests/fixtures/rows-xirr-book.cjs), valued to 30 Nov 2026.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { isLoaded, loadBaseFile } from '../../../app/src/ingest/load-base.ts';
import { computeReview } from '../../../app/src/engine/review.ts';
import { ymdToDay } from '../../../app/src/engine/dates.ts';
import type { Holding } from '../../../app/src/model/holding.ts';
import type { AuditEntry } from '../../../app/src/model/audit.ts';
import { loadSheetJS } from '../../helpers/sheetjs.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any -- the fixture is untyped JavaScript
const B = createRequire(import.meta.url)('../../fixtures/rows-xirr-book.cjs') as Any;
const X = loadSheetJS() as Any;
const now = (): string => '2026-12-01T00:00:00.000Z';
const FIRST = " An IRR file's transactions come first where a holding has them.";

/** Every holding whose rows state different returns is in exactly one of the entry's counts, by what the review did with it. */
function covered(entry: AuditEntry | undefined, holdings: readonly Holding[], inferred: boolean): void {
  const split = holdings.filter((h) => h.folioLines);
  const computed = split.filter((h) => h.fromRows).length;
  const d = entry?.detail ?? { holdings: 0, toInferred: 0, toAsOn: 0, listed: 0 };
  assert.deepEqual([d.toInferred, d.toAsOn, d.listed], [inferred ? computed : 0, inferred ? 0 : computed, split.length - computed]);
  assert.equal(Number(d.toInferred) + Number(d.toAsOn) + Number(d.listed), split.length, 'the counts add up to the holdings');
  assert.equal(d.holdings, split.length);
}

function entries(rows: Any[], valued?: string): AuditEntry[] {
  const head = valued ? [...B.HEADERS, 'Valuation Date'] : B.HEADERS;
  const ws = X.utils.aoa_to_sheet([head, ...rows.map((r) => (valued ? [...B.sheetRow(r), valued] : B.sheetRow(r)))]);
  const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, ws, 'Base File');
  const loaded = loadBaseFile(new Uint8Array(X.write(wb, { type: 'array', bookType: 'xlsx' })), 'rows.xlsx', X, { now });
  assert.ok(isLoaded(loaded));
  const review = computeReview({ loaded, asOn: ymdToDay(2026, 11, 30)!, labels: { family: 'Family', clients: {} }, acknowledged: [], answers: {} },
    { now, build: { buildId: 'b'.repeat(64), channel: 'preview', libraries: [] } });
  assert.deepEqual(review.audit.map((a) => a.id), review.audit.map((_a, i) => `audit:${i + 1}`));
  assert.ok(loaded.base.audit.every((a) => a.kind === 'import'), 'the reader itself adds no such entry');
  const out = review.audit.filter((a) => a.detail.decision === 'rows-valuation-date');
  assert.ok(out.length <= 1);
  if (!valued) {
    covered(out[0], review.holdings, typeof loaded.base.impliedValuationDate === 'number');
    // a seeded fault: an entry that leaves one holding out, or counts it twice, does not pass
    for (const k of [-1, 1]) if (out[0]) assert.throws(() => covered({ ...out[0]!, detail: { ...out[0]!.detail, listed: Number(out[0]!.detail.listed) + k } }, review.holdings, typeof loaded.base.impliedValuationDate === 'number'));
  }
  return out;
}
const three = B.scheme('A', 'Sample Fund One', B.LOTS.three);
const off = (r: Any, d: number): Any => ({ ...r, x: B.rateOf(r.inv, r.mv, r.days + d) });
/** One purchase each of three funds, whose figures imply the date. */
const single = three.map((r: Any, i: number) => ({ ...r, name: `Sample Fund ${i + 2}` }));

describe('CR-0056: the Audit Log on the valuation date of the purchase rows', () => {
  const DATE = 'The valuation date 30 Nov 2026 was inferred from the base file\'s purchase rows.';
  const NONE = 'The valuation date could not be inferred from the base file\'s purchase rows';
  const two = B.scheme('A', 'Sample Fund Five', B.LOTS.two); // two rows are too few to imply a date
  /** A row with a payout its market value does not hold: the guard refuses the holding. */
  const refused = two.map((r: Any, i: number) => (i === 0 ? { ...r, x: r.x + 3 } : r));
  const said = (rows: Any[]): string[] => entries(rows).map((e) => e.summary);

  test('inferred and used', () => {
    const [e] = entries(three);
    assert.equal(e!.summary, `${DATE} Of 1 holding on several rows with different returns or benchmark returns, 1 was given one figure, computed to that date where the rows differ.${FIRST}`);
    assert.deepEqual(e!.detail, { decision: 'rows-valuation-date', impliedDay: ymdToDay(2026, 11, 30), holdings: 1, toInferred: 1, toAsOn: 0, listed: 0 });
  });
  test('inferred, one holding computed with it and one refused by the guard: both are counted', () => {
    const plan = B.scheme('A', 'Sample Fund Six', B.LOTS.sip);
    assert.deepEqual(said([...plan, ...refused]), [`${DATE} Of 2 holdings on several rows with different returns or benchmark returns, 1 was given one figure, computed to that date where the rows differ and 1 was listed row by row.${FIRST}`]);
  });
  test('inferred, and every such holding refused by the guard: they are counted all the same', () => {
    const many = Array.from({ length: 4 }, (_x, k) => single.map((r: Any) => ({ ...r, name: `${r.name} ${k}` }))).flat();
    assert.deepEqual(said([...many, ...refused]), [`${DATE} Of 1 holding on several rows with different returns or benchmark returns, 1 was listed row by row.${FIRST}`]);
  });
  test('not inferred, and a holding on several rows depends on it: what happened to it', () => {
    assert.deepEqual(said(two), [`${NONE}. Of 1 holding on several rows with different returns or benchmark returns, 1 was given one figure, computed to the as-on date where the rows differ.${FIRST}`]);
    assert.deepEqual(said(three.map((r: Any, i: number) => (i === 0 ? off(r, 60) : r))), [`${NONE}, which imply more than one. Of 1 holding on several rows with different returns or benchmark returns, 1 was listed row by row.${FIRST}`]);
  });
  test('the same XIRR on every row and different, or partly blank, benchmark XIRRs: counted, and the XIRR stays the file\'s own', () => {
    const same = [[1460, 10], [1095, 9], [730, 8]].map(([days, b]) => ({ client: 'A', name: 'Sample Fund Seven', days, inv: 1e6, mv: B.grow(1e6, 12, days), x: 12, b }));
    const line = `${DATE} Of 1 holding on several rows with different returns or benchmark returns, 1 was given one figure, computed to that date where the rows differ.${FIRST}`;
    assert.deepEqual(said(same), [line]);
    assert.deepEqual(said(same.map((r, i) => (i === 1 ? { ...r, b: null } : r))), [line]);
  });
  test('a holding wholly under one year, given its absolute return: counted as one figure', () => {
    const rows = [...B.absolute(B.scheme('A', 'Sample Fund Six', B.LOTS.sip)), ...B.young('A', 'Sample Fund Eight', [[200, 1e5, 6, 7], [90, 3e5, 2, 1]])];
    assert.deepEqual(said(rows), [`${DATE} Of 2 holdings on several rows with different returns or benchmark returns, 2 were given one figure, computed to that date where the rows differ.${FIRST}`]);
  });
  test('inferred, but no holding is on several rows: no entry', () => assert.deepEqual(entries(single), []));
  test('one row for each holding and no one date: no entry', () => assert.deepEqual(entries([off(single[0], 60), ...single.slice(1)]), []));
  test('the file states its valuation date: no entry', () => assert.deepEqual(entries(three, '30-11-2026'), []));
});
