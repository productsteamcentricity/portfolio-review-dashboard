// covers: E-61 (C-24 Contributors and laggards: the note naming the holdings whose XIRR comes from the portfolio file).
// CR-0039 (the owner's brief of 26 Dec 2026): the slide no longer prints this note, so the rules on how many of its names fit a
// slide (D87 to D89, D104) are gone with it; the screen and the workbook keep naming all N holdings, which is tested here.
// Synthetic families only (names "Sample ... Fund").

import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { LoadedIrrFile } from '../../../app/src/ingest/load-irr.ts';
import type { ReturnsScopeVM } from '../../../app/src/views/returns-vm.ts';
import { returnsForReview } from '../../../app/src/engine/returns/review-returns.ts';
import {
  buildReturnsVM, HOLDINGS_WITHOUT_FLOWS_NOTE, holdingsWithoutFlowsNames, holdingsWithoutFlowsText,
} from '../../../app/src/views/returns.ts';
import { missing, present } from '../../../app/src/engine/value.ts';
import { STATUS } from '../../../app/src/model/status.ts';
import { ymdToDay } from '../../../app/src/engine/dates.ts';
import { plural } from '../../../app/src/views/format.ts';
import { buildOverviewWorkbook, workbookInputFrom } from '../../../app/src/exports/xlsx/overview-workbook.ts';
import { withLaggards } from '../../helpers/laggard-benchmarks.ts';
import { fixtureById, nodeWiring, reviewOf } from '../../helpers/node-wiring.ts';
import { irrFixtures } from '../../fixtures/make-irr-files.ts';

const SRC = 'd'.repeat(64);
const P = { sources: [], method: 'test' };
const D0 = ymdToDay(2023, 4, 1)!;
const D11 = HOLDINGS_WITHOUT_FLOWS_NOTE;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
function holding(id: string, name: string, cmv: number, x: number, client = 'cl_A', dist: string | null = null): Any {
  return {
    id, sourceId: SRC, rows: [], instrumentName: name, instrument: null, clientLabel: client === 'cl_A' ? 'Sample Client A' : 'Sample Client B', clientId: client,
    distributorLabel: dist === null ? null : (dist === 'd_1' ? 'Sample Dist One' : 'Sample Dist Two'), distributorId: dist, accountId: `ac_${id}`,
    productLabel: 'Mutual Funds', product: 'Mutual Funds', productDefaulted: false, categoryLabel: null, assetLabel: 'Equity', assetClass: 'Equity',
    amcLabel: null, liquidity: null, folios: [], folioIds: [],
    purchaseDate: missing(STATUS.NOT_AVAILABLE, 'n'), units: missing(STATUS.NOT_AVAILABLE, 'n'), invested: missing(STATUS.NOT_AVAILABLE, 'n'),
    cmv: present(cmv, 'cr', P), fileGain: missing(STATUS.NOT_AVAILABLE, 'n'), xirr: present(x, 'pct', P), bmXirr: missing(STATUS.NOT_AVAILABLE, 'n'),
    holdingDays: missing(STATUS.NOT_AVAILABLE, 'n'), mergeGaps: [], inclusion: { status: 'included' },
  };
}
let row = 1;
function tx(name: string, days: number, amount: number, client = 'cl_A', dist: string | null = null): Any {
  row += 1;
  return {
    side: 'fund', at: { sourceId: SRC, sheet: 'fund', row }, clientLabel: client === 'cl_A' ? 'Sample Client A' : 'Sample Client B', clientId: client,
    accountLabel: null, instrumentName: name, instrument: null, folio: null, folioId: null, assetLabel: 'Equity', productLabel: 'Mutual Funds',
    categoryLabel: null, benchmarkLabel: null, distributorLabel: dist === null ? null : (dist === 'd_1' ? 'Sample Dist One' : 'Sample Dist Two'),
    distributorId: dist, day: D0 + days, dayForm: 'excel-serial', amountRupees: amount, price: missing(STATUS.NOT_AVAILABLE, 'n'), typeLabel: null,
    rowTypeLabel: null, kind: 'untyped', direction: 'unknown',
  };
}
const TREES = ['Alder', 'Birch', 'Cedar', 'Dogwood', 'Elm', 'Fir', 'Gingko', 'Hazel', 'Iroko', 'Juniper', 'Kauri', 'Larch', 'Maple', 'Nutmeg', 'Olive'];
/** About 14 characters, or the TC-17 long name of 55 characters. */
const nm = (i: number, long: boolean): string => (long ? `Sample ${TREES[i]} Opportunities Fund - Regular Plan - Growth` : `Sample Fund ${String(i + 1).padStart(2, '0')}`);

/** One client, N holdings; the IRR file covers none of them (one redeemed instrument only) or only the first. */
function family(N: number, long: boolean, cover: 'none' | 'one'): ReturnsScopeVM {
  const holdings = withLaggards(Array.from({ length: N }, (_, i) => holding(`h${i}`, nm(i, long), 1 + (N - i) * 0.1, i % 5 === 4 ? -3 : 6 + (i % 7))), cover === 'one' ? ['h0'] : []);
  const fund: Any[] = [];
  if (cover === 'one') fund.push(tx(holdings[0].instrumentName, 0, -1000), tx(holdings[0].instrumentName, 365, 1050));
  else fund.push(tx('Sample Redeemed Fund', 0, -1000), tx('Sample Redeemed Fund', 365, 1100));
  const review: Any = { clients: [{ id: 'cl_A', label: 'Sample Client A', displayLabel: null }], distributors: [], holdings, asOn: { kind: 'value', v: D0 + 900 } };
  const bench: Any[] = cover === 'one' && N > 5 ? [tx(holdings[0].instrumentName, 0, -1000), tx(holdings[0].instrumentName, 365, 1200)].map((t) => ({ ...t, side: 'bench' })) : [];
  const vm = buildReturnsVM(returnsForReview(review, { sourceId: SRC, fund, bench, hasDistributor: false } as Any), review);
  return vm.scopes.find((s) => s.kind === 'family')!;
}

/** The scope as base 0a6a5b0 rendered it: its D11 note without the names it was built from (before W-139). */
const today = (s: ReturnsScopeVM): ReturnsScopeVM => ({ ...s, notes: s.notes.map((x) => (x.id === D11 ? { id: x.id, text: x.text } : x)) });

const namesOf = (s: ReturnsScopeVM): readonly string[] => holdingsWithoutFlowsNames(s.notes.find((x) => x.id === D11)!)!;
/** The capped note written out by hand from its parts (the template of views/returns.ts, the tail of fiveThenMore). */
// W-141 re-pin (D104, D111: "and K other holdings", no "(D11)" on the slide; the Moderator's decisions under the owner's
// delegation of 10 Dec 2026): the deck form of the note.
const capped = (names: readonly string[], k: number): string =>
  `${names.length} holdings of this portfolio have no flow in the transactions file, so their contributions use the portfolio file's XIRR: ${names.slice(0, k).join(', ')} and ${names.length - k} ${names.length - k === 1 ? 'other holding' : 'other holdings'}.`;
const DECK = { deck: true } as const;

test('the screen and the workbook keep naming all N: the note\'s text is today\'s template, the workbook byte-identical', () => {
  const s = family(14, true, 'one');
  const n = s.notes.find((x) => x.id === D11)!;
  const names = namesOf(s);
  // base 0a6a5b0's template, written out by hand
  assert.equal(n.text, `${plural(13, 'holding of this scope has', 'holdings of this scope have')} no flow in the transactions file, so their contributions use the base file's XIRR: ${names.join(', ')}.`);
  assert.equal(holdingsWithoutFlowsText(names), n.text);
  assert.equal(holdingsWithoutFlowsText(names, 13), n.text);
  assert.equal(holdingsWithoutFlowsText(names, 99), n.text);
  assert.equal(holdingsWithoutFlowsText(names, 0, DECK), capped(names, 1), 'never fewer than one name');
  // A fund name holding a comma is never split: the names travel with the note.
  assert.equal(holdingsWithoutFlowsText(['Sample Fund, Series A', 'Sample Fund B'], 1), '2 holdings of this scope have no flow in the transactions file, so their contributions use the base file\'s XIRR: Sample Fund, Series A and 1 other holding.');
  // The workbook from the real fixtures, with the names on the note and without them (base 0a6a5b0's note): the same bytes.
  const w = nodeWiring();
  const { review, vm } = reviewOf(w, fixtureById('syn-standard'));
  const loaded = w.loadIrrFile!(irrFixtures().find((f) => f.id === 'irr-standard')!.bytes, 'irr-standard.xlsx') as LoadedIrrFile;
  const rvm = buildReturnsVM(returnsForReview(review, loaded.irr), review, { source: { ...loaded.source, stage: 'review' } });
  assert.ok(rvm.scopes.some((x) => x.notes.some((y) => y.id === D11)), 'the fixture has a D11 note');
  const stripped = { ...rvm, scopes: rvm.scopes.map(today) };
  assert.deepEqual(buildOverviewWorkbook(workbookInputFrom(review, vm, rvm)), buildOverviewWorkbook(workbookInputFrom(review, vm, stripped)));
});
