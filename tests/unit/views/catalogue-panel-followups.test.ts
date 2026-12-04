// covers: E-124 U-67 M13
// W-51b, the Gate B follow-ups of the catalogue on screen (V-55 findings 1 to 5): the catalogue never says its warnings are
// footnoted (no file prints them yet); each check is named by a neutral name (one constant each), never by its failure
// sentence and never with an internal code; the state text with only the F2 tick missing asks for the tick; the
// unmatched-holdings card lists the holdings it counted (name, value, share) in the engine's order; scope keys in messages
// become the scope's label; times are shown in the page's date form with the time of day in UTC. Synthetic inputs.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { checkUnmatched, notRun, outcome, make, type CatalogueInput, type CheckOutcome } from '../../../app/src/engine/validate/catalogue-1.ts';
import { acknowledge, acknowledgeNotRun, severityGateOf } from '../../../app/src/engine/validate/severity-gate.ts';
import { present } from '../../../app/src/engine/value.ts';
import {
  buildCataloguePanel, CATALOGUE_FILES_NOTE, CHECK_NAMES, IRR_CHECK_NAME, notRunTickReason, timeText, UNMATCHED_CHECK_NAME,
  type CatalogueContext,
} from '../../../app/src/views/validation-panel.ts';

const num = (v: number) => present(v, 'cr', { sources: [], method: 'test' });
const holding = (id: string, name: string, cmv: number, conf: 'exact' | 'unmatched'): unknown => ({
  id, instrumentName: name, instrument: { productClass: 'MF', nameKey: id, resolution: { method: 'none', confidence: conf } }, cmv: num(cmv), inclusion: { status: 'included' },
});
const HOLDINGS = [holding('a', 'Matched Fund', 88, 'exact'), holding('b', 'Fund Bee Growth', 7, 'unmatched'), holding('c', 'Fund Cee', 5, 'unmatched')];
const input = (): CatalogueInput => ({
  holdings: HOLDINGS as CatalogueInput['holdings'], totals: { cmv: num(100) } as CatalogueInput['totals'],
  returns: null, lookthrough: null, weightedReturns: null, sourceId: 'src' as CatalogueInput['sourceId'],
  matchRoutes: new Map([['a', 'MF'], ['b', 'MF'], ['c', 'MF']]) as unknown as CatalogueInput['matchRoutes'],
});
const ctx: CatalogueContext = {
  holdings: HOLDINGS as CatalogueContext['holdings'], totalCmv: num(100), unit: 'crore',
  scopeLabels: new Map([['family', 'Family'], ['client:cl_1', 'Client: Sample Client A']]),
};
const UN = 'validate.unmatched-above-5pct';
const IRR = 'validate.irr-not-reconciled';
const both = (): CheckOutcome[] => [notRun(UN, 'matching has not run for every included holding'), notRun(IRR, 'no IRR file read')];
const allText = (p: ReturnType<typeof buildCataloguePanel>): string => JSON.stringify(p);

describe('item 2: nothing says "footnoted"', () => {
  test('a Warning: the effect and the state say the results show here and gate the downloads, not printed in the files', () => {
    const w = make('validate.lookthrough-partial', 'Warning', { kind: 'file', sourceId: 's' as never }, 'Look-through covers 60.0% of the market value of the equity sleeve in the scope family; the rest has no company or issuer list.', 1);
    const o = [outcome('validate.lookthrough-partial', [w])];
    const p = buildCataloguePanel(o, severityGateOf(o), null, ctx);
    assert.ok(!/footnote/i.test(allText(p)), allText(p));
    assert.equal(p.filesNote, CATALOGUE_FILES_NOTE);
    assert.equal(CATALOGUE_FILES_NOTE, 'These results show on this screen and gate the downloads; they are not yet printed in the deck or the workbook.');
    assert.equal(p.groups.find((g) => g.severity === 'Warning')!.effect, 'Does not block the downloads');
    assert.equal(p.stateText, 'Nothing here blocks the deck or workbook.');
  });
});

describe('item 3: neutral check names', () => {
  test('one constant each; every check has a name; no internal code', () => {
    assert.equal(UNMATCHED_CHECK_NAME, 'the unmatched-holdings check');
    assert.equal(IRR_CHECK_NAME, 'the IRR reconciliation check');
    assert.equal(CHECK_NAMES[UN], UNMATCHED_CHECK_NAME);
    assert.equal(CHECK_NAMES[IRR], IRR_CHECK_NAME);
  });
  test('the tick, the download reason and the state name the checks neutrally, each with its reason; no (OD-4)', () => {
    const g = severityGateOf(both());
    const p = buildCataloguePanel(both(), g, null, ctx);
    assert.deepEqual(p.tick!.checks.map((c) => c.text), [
      'The unmatched-holdings check did not run: matching has not run for every included holding.',
      'The IRR reconciliation check did not run: no IRR file read.',
    ]);
    assert.equal(notRunTickReason(g.notRunTick.checks), 'Two High checks did not run: the unmatched-holdings check (matching has not run for every included holding) and the IRR reconciliation check (no IRR file read). Tick that you know this in section 1, Validation.');
    assert.equal(p.stateText, 'Waiting for the analyst: the unmatched-holdings check and the IRR reconciliation check did not run, so the deck and workbook are blocked until the tick below is given. 2 checks did not run (listed below; a check that did not run has not passed).');
    assert.ok(!/OD-4|Included holdings with no instrument match are more than/.test(allText(p)), allText(p));
    assert.equal(p.checks[1]!.what, 'The IRR reconciliation check');
  });
  test('a High result and the tick both missing: the state names both', () => {
    const o = [...both(), outcome('validate.young-holding-xirr', [])];
    const high = make('test.high', 'High', { kind: 'file', sourceId: 's' as never }, 'H.', 1);
    const withHigh = [...o, outcome('test.high', [high])];
    const p = buildCataloguePanel(withHigh, severityGateOf(withHigh), null, ctx);
    assert.match(p.stateText, /^Waiting for the analyst: the deck and workbook are blocked until each open High result is acknowledged and the tick below is given\./);
    const ticked = severityGateOf(o, [], [], acknowledgeNotRun(severityGateOf(o), '2026-12-04T10:05:00.000Z'));
    assert.equal(buildCataloguePanel(o, ticked, null, ctx).tick!.statusText, 'Ticked on 4 Dec 2026 at 10:05 UTC');
  });
});

describe('item 4: the unmatched-holdings card lists what it counted', () => {
  test('name as loaded, value and share, in the engine order', () => {
    const o = [checkUnmatched(input())];
    const p = buildCataloguePanel(o, severityGateOf(o), null, ctx);
    const item = p.groups.find((g) => g.severity === 'High')!.items[0]!;
    assert.deepEqual(item.holdings, ['Fund Bee Growth: 7.00 Cr, 7.00% of the market value', 'Fund Cee: 5.00 Cr, 5.00% of the market value']);
  });
});

describe('item 7: scope labels and times', () => {
  test('a scope key in a message becomes the scope label; an acknowledgement time reads in the page date form, UTC', () => {
    const w = make('validate.lookthrough-partial', 'Warning', { kind: 'file', sourceId: 's' as never }, 'Look-through covers 60.0% of the market value of the equity sleeve in the scope client:cl_1; the rest has no company or issuer list.', 1);
    const o = [outcome('validate.lookthrough-partial', [w])];
    const p = buildCataloguePanel(o, severityGateOf(o), null, ctx);
    assert.equal(p.groups.find((g) => g.severity === 'Warning')!.items[0]!.message, 'Look-through covers 60.0% of the market value of the equity sleeve in the scope "Client: Sample Client A"; the rest has no company or issuer list.');
    assert.equal(timeText('2026-12-04T10:05:09.123Z'), '4 Dec 2026 at 10:05 UTC');
    assert.equal(timeText('not a time'), 'not a time');
    const un = [checkUnmatched(input())];
    const rec = acknowledge(un[0]!.results[0]!, '2026-12-04T23:59:00.000Z');
    const ack = buildCataloguePanel(un, severityGateOf(un, [rec]), null, ctx).groups.find((g) => g.severity === 'High')!.items[0]!;
    assert.equal(ack.statusText, 'Acknowledged on 4 Dec 2026 at 23:59 UTC');
  });
});

// W-51c (code review, low): the unmatched-holdings list is printed by the component as text: a holding name carrying markup
// stays text (Preact text nodes), with no element made from it.
describe('the unmatched-holdings list on screen prints a name as text', () => {
  test('a name with markup is text, not an element', async () => {
    const path = await import('node:path');
    const { h } = await import('preact');
    const { REPO } = await import('../../helpers/sheetjs.ts');
    const { loadTsx, render } = await import('../../helpers/render-tsx.ts');
    const evil = [holding('a', 'Matched Fund', 88, 'exact'), holding('x', '<img src=x onerror=alert(1)>', 12, 'unmatched')];
    const inp = { ...input(), holdings: evil as CatalogueInput['holdings'], matchRoutes: new Map([['a', 'MF'], ['x', 'MF']]) as unknown as CatalogueInput['matchRoutes'] };
    const o = [checkUnmatched(inp)];
    const panel = buildCataloguePanel(o, severityGateOf(o), null, { ...ctx, holdings: evil as CatalogueContext['holdings'] });
    const mod = await loadTsx(path.join(REPO, 'app', 'src', 'ui', 'components', 'validation-panel.tsx'));
    const r = render(h(mod['CataloguePanel'] as never, { panel, onAcknowledge: () => {}, onTick: () => {} }));
    assert.match(r.text, /<img src=x onerror=alert\(1\)>: 12\.00 Cr, 12\.00% of the market value/);
    assert.ok(!r.elements.some((e) => e.startsWith('img')), 'no img element');
  });
});
