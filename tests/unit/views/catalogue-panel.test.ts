// covers: E-124 U-67 E-19 M13
// The catalogue's results on screen (views/validation-panel.ts buildCataloguePanel) for the ticket's known answers, from
// synthetic inputs: 10 of 100 Cr unmatched on a route other than 'other' gives a High card "above the 5% limit" with
// Acknowledge; exactly 5.00% passes (strictly above, catalogue-1.ts:17); a bond on route 'other' is not counted (a note).
// A stale and an orphan record are listed. A Blocking result (none in catalogue 1; F5) has no control.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { checkUnmatched, notRun, type CatalogueInput, type CheckOutcome } from '../../../app/src/engine/validate/catalogue-1.ts';
import { acknowledge, severityGateOf } from '../../../app/src/engine/validate/severity-gate.ts';
import { present } from '../../../app/src/engine/value.ts';
import { buildCataloguePanel, BLOCKING_CLEARS_TEXT } from '../../../app/src/views/validation-panel.ts';

const num = (v: number) => present(v, 'cr', { sources: [], method: 'test' });
const holding = (id: string, cmv: number, conf: 'exact' | 'unmatched', pc = 'MF'): unknown => ({
  id, instrument: { productClass: pc, nameKey: id, resolution: { method: 'none', confidence: conf } }, cmv: num(cmv), inclusion: { status: 'included' },
});
const input = (hs: unknown[], total: number, routes: Record<string, string>): CatalogueInput => ({
  holdings: hs as CatalogueInput['holdings'], totals: { cmv: num(total) } as CatalogueInput['totals'],
  returns: null, lookthrough: null, weightedReturns: null, sourceId: 'src' as CatalogueInput['sourceId'],
  matchRoutes: new Map(Object.entries(routes)) as unknown as CatalogueInput['matchRoutes'],
});
const panelOf = (outcomes: CheckOutcome[], records = [] as ReturnType<typeof acknowledge>[]) => buildCataloguePanel(outcomes, severityGateOf(outcomes, records), null);

describe('known answers on screen', () => {
  test('10 of 100 Cr unmatched (route MF): a High card above the 5% limit, with Acknowledge', () => {
    const o = checkUnmatched(input([holding('a', 90, 'exact'), holding('b', 10, 'unmatched')], 100, { a: 'MF', b: 'MF' }));
    const p = panelOf([o]);
    const high = p.groups.find((g) => g.severity === 'High')!;
    assert.equal(high.items.length, 1);
    assert.match(high.items[0]!.message, /^1 holding with no instrument match is 10\.0% of the market value, above the 5% limit\./);
    assert.equal(high.items[0]!.canAcknowledge, true);
    assert.equal(p.state, 'needs-acknowledgement');
  });
  test('exactly 5.00% passes', () => {
    const o = checkUnmatched(input([holding('a', 95, 'exact'), holding('b', 5, 'unmatched')], 100, { a: 'MF', b: 'MF' }));
    const p = panelOf([o]);
    assert.equal(p.checks[0]!.statusText, 'Passed');
    assert.equal(p.groups.find((g) => g.severity === 'High')!.items.length, 0);
    assert.equal(p.state, 'clear');
  });
  test('a bond on route other is not counted, and the note says so', () => {
    const o = checkUnmatched(input([holding('a', 90, 'exact'), holding('b', 10, 'unmatched', 'BOND')], 100, { a: 'MF', b: 'other' }));
    const p = panelOf([o]);
    assert.equal(p.checks[0]!.statusText, 'Passed');
    assert.match(p.checks[0]!.notes[0]!, /^1 holding on a route with nothing to match against/);
  });
  test('acknowledged: no control, the time shown; changed since: a new acknowledgement and the old record listed as stale; gone: orphan', () => {
    const o10 = checkUnmatched(input([holding('a', 90, 'exact'), holding('b', 10, 'unmatched')], 100, { a: 'MF', b: 'MF' }));
    const rec = acknowledge(o10.results[0]!, '2026-12-04T10:00:00.000Z');
    const ok = panelOf([o10], [rec]).groups.find((g) => g.severity === 'High')!.items[0]!;
    assert.deepEqual([ok.canAcknowledge, ok.statusText], [false, 'Acknowledged on 4 Dec 2026 at 10:00 UTC'] /* W-51b: the page's date form */);
    const o12 = checkUnmatched(input([holding('a', 88, 'exact'), holding('b', 12, 'unmatched')], 100, { a: 'MF', b: 'MF' }));
    const changed = panelOf([o12], [rec]);
    assert.equal(changed.groups.find((g) => g.severity === 'High')!.items[0]!.canAcknowledge, true);
    assert.match(changed.staleRecords[0]!.text, /needs a new acknowledgement/);
    const gone = panelOf([notRun('validate.unmatched-above-5pct', 'no included holding')], [rec]);
    assert.match(gone.orphanRecords[0]!.text, /no longer produced/);
    assert.equal(gone.checks[0]!.statusText, 'Not run: no included holding');
  });
  test('F5: a Blocking result has no control and says it clears only when its cause is gone', () => {
    const blocking: CheckOutcome = { ruleId: 'test.blocking', status: 'failed', results: [{ id: 'test.blocking:1', ruleId: 'test.blocking', scope: { kind: 'file', sourceId: 's' as never }, message: 'B.', severity: 'Blocking', blocksPublication: true, resolution: 'none', status: 'open' }] };
    const p = panelOf([blocking]);
    const item = p.groups.find((g) => g.severity === 'Blocking')!.items[0]!;
    assert.equal(item.canAcknowledge, false);
    assert.equal(item.statusText, `Open. ${BLOCKING_CLEARS_TEXT}`);
    assert.equal(p.state, 'blocked');
  });
  test('the catalogue failed: said, never shown as passed', () => {
    const p = buildCataloguePanel(null, null, 'boom');
    assert.equal(p.ran, false);
    assert.equal(p.stateText, 'The checks could not run: boom');
  });
});
