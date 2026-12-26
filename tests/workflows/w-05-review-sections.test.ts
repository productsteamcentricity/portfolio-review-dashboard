// covers: W-5 U-25 U-26 U-41 OD-10 (the analyst reviews the sections: Regular/Direct switch, client scope, overlap selection and threshold)
// Workflow W-5, through the real store and the page's reader, engine and look-through in Node (tests/helpers/node-wiring.ts), with
// the section view-models the screens render: ui/sections/s4-analytics.tsx (viewModelsOf, overlapViewOf, bundled as the page
// bundles it), views/performance.ts, views/observations-vm.ts, views/holdings.ts and the overview view-model of the store.
//
// INVENTORY: each control W-5 names, and what the new app has today (no test and no placeholder for a control not built).
//
//  Control (docs/new-build/08 row W-5)   | On the new app today                                                         | Tested here
//  --------------------------------------|------------------------------------------------------------------------------|-------------------------------
//  Regular/Direct switch (U-41, OD-10)   | EXISTS. No store action: it is the section's own component state             | yes, through the view-model
//                                        | (ui/sections/s5-performance.tsx useState) and the `plan` argument of          | buildPerformanceVM(result, plan)
//                                        | views/performance.ts buildPerformanceVM                                       |
//  Client scope (U-25, U-24)             | EXISTS. Store action 'scope-picked' (AppState.scopeKey); view-models          | yes
//                                        | scopeOptions, equityVM, allocationVM, debtVM, overlapViewOf, observationsVM   |
//  Overlap fund selection (U-26)         | EXISTS. Store actions 'overlap-fund', 'overlap-funds', 'overlap-chips'        | yes
//                                        | (AppState.overlap); view-model buildOverlapVM through overlapViewOf           |
//  Overlap threshold (U-26)              | EXISTS. Store action 'overlap-threshold'; same view-model                     | yes
//  IPS profile (U-17)                    | NOT BUILT. No store action, no view-model, no section (nothing under app/src  | no
//                                        | but the manifest and the section list name it)                                |
//  ER overrides (U-27, Cost tab)         | NOT BUILT. No store action, no view-model; the Cost section is not built      | no
//  Current vs Sample edits (U-29)        | NOT BUILT. No store action ("Reset to Actual", "Re-seed from plan"), no       | no
//                                        | view-model; section 6 is not built                                            |
//  The one switch driving Cost and IPS   | NOT BUILT (OD-10 half): only Performance has the switch today                 | no
//
// Fixture: family-a (the synthetic sample book of tools/make-sample-base.js): two clients, two distributors, funds held by both
// clients (Large Cap) and by one only. Known answers come from the fixture's own cells, read here with SheetJS (never from app
// code): "Current Market Value (Cr.)" of the Large Cap fund is 1.2553 for Sample Client A and 0.3262 for Sample Client B, so the
// family holds 1.5815 Cr of it. Relations that need no engine number: the family's equity look-through exposure is the sum of
// its clients' (every holding belongs to one client); a pair of funds overlaps by the same figure in every scope that has both.
// Figures the engine gives for this fixture are pinned where a screen prints them (4.29, 2.24, 2.05 Cr of equity exposure on
// the 30 Nov 2026 data; 4.28, 2.23, 2.05 on October's). By hand: an equity scheme and a share count whole, a hybrid scheme by
// its equity weight, a holding with no look-through record not at all; Client A = 1.2553 + 0.6509 + 0.1799 (the share) +
// 0.5427 x 29.0029% (360 ONE Multi Asset Allocation's equity sleeve, 25.63% in October) = 2.2435; Client B = 1.0014 +
// 0.7230 + 0.3262 = 2.0506; the family 4.2941. The overlap figures are the sum over
// common companies of the smaller weight (engine/overlap.ts), worked from EQUITY_ANALYTICS and HYBRID_ANALYTICS by a
// separate script that gives October's pins exactly; on 30 Nov 2026: Flexicap-Multi Asset 28.67, Flexicap-Large Cap
// 26.65, Midcap-Small Cap 20.09 (20.0873 before rounding), Large Cap-Multi Asset 13.55, Large Cap-Midcap 10.39 (October:
// 25.37, 27.36, 20.50, 12.53, 10.88).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createStore, NO_OVERLAP, type AppState, type Store } from '../../app/src/ui/store.ts';
import type { Wiring } from '../../app/src/ui/wiring.ts';
import type { ScopeLookthrough } from '../../app/src/model/lookthrough.ts';
import type { OverlapVM } from '../../app/src/views/overlap-vm.ts';
import { buildPerformanceVM } from '../../app/src/views/performance.ts';
import { buildHoldingsVM } from '../../app/src/views/holdings.ts';
import { chipUnion } from '../../app/src/views/overlap.ts';
import { scopeOptions } from '../../app/src/views/scope-options.ts';
import { compositionFor, observationsVM } from '../../app/src/views/observations-vm.ts';
import { dayToIso } from '../../app/src/engine/dates.ts';
import { AS_ON_30_SEP_2026, fixtureById, nodeWiring } from '../helpers/node-wiring.ts';
import { memoryPrefs } from '../helpers/sample-review.ts';
import { loadSheetJS } from '../helpers/sheetjs.ts';
import { loadTsx } from '../helpers/render-tsx.ts';
import { acknowledgeAllCatalogue } from '../helpers/catalogue-ack.ts';

/** A logo for the logo action (CR-0022: the action always carries one). */
const A_LOGO = { id: 'brand-a', label: 'Brand A', dataUri: 'data:image/png;base64,AAAA', widthPx: 40, heightPx: 10 };

const REPO = path.resolve(import.meta.dirname, '../..');
const S4 = await loadTsx(path.join(REPO, 'app/src/ui/sections/s4-analytics.tsx')) as {
  viewModelsOf: (scope: ScopeLookthrough, opts: object, labelsKey: string) => { vm: { exposure: { value: { kind: string; v?: number }; display: { text: string } } } };
  overlapViewOf: (scope: ScopeLookthrough, choice: AppState['overlap'], review: NonNullable<AppState['review']>, unit: NonNullable<AppState['review']>['displayUnit']) => OverlapVM;
  holdingNamesOf: (hs: NonNullable<AppState['review']>['holdings']) => { label: (id: never) => string; key: string };
  mfMonitorAsOn: (m: AppState['monitors']) => unknown;
};

const xlsx = loadSheetJS() as unknown as { read(b: Uint8Array, o: object): { Sheets: Record<string, unknown> }; utils: { sheet_to_json(s: unknown, o: object): Array<Record<string, unknown>> } };
const FAMILY = fixtureById('family-a');
const CMV_CR = 'Current Market Value (Cr.)';
/** The fixture's own cell: the Crore market value of a client's holding of an instrument, summed over its rows. */
function fileCmvCr(client: string | null, instrument: string): number {
  const rows = xlsx.utils.sheet_to_json(xlsx.read(FAMILY.bytes, { type: 'array' }).Sheets['Base File'], { defval: null });
  return rows.filter((r) => r['Instrument Name'] === instrument && (client === null || r['Client Name'] === client))
    .reduce((s, r) => s + (typeof r[CMV_CR] === 'number' ? (r[CMV_CR] as number) : 0), 0);
}
const LARGE_CAP = 'Aditya Birla SL Large Cap Fund-Reg(G)';
const CLIENT_A = 'Sample Client A';
const CLIENT_B = 'Sample Client B';
const near = (a: number, b: number, eps = 1e-9): boolean => Math.abs(a - b) <= eps * Math.max(1, Math.abs(b));

type Open = { store: Store; w: ReturnType<typeof nodeWiring>; exportArgs: unknown[][] };

/** A fresh store with family-a uploaded, dated and accepted, its High results acknowledged (as the analyst would). */
function open(): Open {
  const nw = nodeWiring();
  const exportArgs: unknown[][] = [];
  const wiring: Wiring = {
    ...nw,
    exportDeck: async (...a: Parameters<Wiring['exportDeck']>) => { exportArgs.push(['deck', ...a]); return nw.exportDeck(...a); },
    exportWorkbook: async (...a: Parameters<Wiring['exportWorkbook']>) => { exportArgs.push(['xlsx', ...a]); return nw.exportWorkbook(...a); },
  };
  const store = createStore({ wiring, prefs: memoryPrefs().prefs, logos: [] });
  load(store, 'family-a.xlsx', FAMILY.bytes);
  return { store, w: nw, exportArgs };
}
function load(store: Store, name: string, bytes: Uint8Array): void {
  store.dispatch({ type: 'file-picked', fileName: name, bytes });
  store.dispatch({ type: 'as-on', day: AS_ON_30_SEP_2026 });
  store.dispatch({ type: 'accept' }); store.dispatch({ type: 'ips-profile', profile: 1 }); /* Balanced, chosen (CR-0037: none is assumed) */
  assert.equal(store.get().upload.stage, 'review');
  for (const h of store.get().review!.issues.filter((i) => i.severity === 'High' && i.status === 'open')) store.dispatch({ type: 'acknowledge', resultId: h.id });
  assert.ok(store.get().lookthrough.result, 'the look-through is computed');
}

/** A deep, plain copy: what a snapshot is compared by. */
const plain = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

const scopeOf = (s: AppState, key: string): ScopeLookthrough => s.lookthrough.result!.scopes.find((x) => x.basis.key === key)!;
const clientKey = (s: AppState, label: string): string => {
  const id = s.review!.clients.find((c) => c.label === label)!.id;
  return `client:${id}`;
};
const viewOpts = (s: AppState) => ({ unit: s.review!.displayUnit, holdingLabel: S4.holdingNamesOf(s.review!.holdings).label, mfAsOn: S4.mfMonitorAsOn(s.monitors) });
const eqExposure = (s: AppState, key: string): { v: number; text: string } => {
  const e = S4.viewModelsOf(scopeOf(s, key), viewOpts(s), S4.holdingNamesOf(s.review!.holdings).key).vm.exposure;
  assert.equal(e.value.kind, 'value');
  return { v: e.value.v!, text: e.display.text };
};

/**
 * Every section's view-model for the state, as the page builds them. The section 4 models are built for EVERY scope by key (no
 * choice in them), the overlap one for the scope on screen with the store's choice, the observations for the scope on screen.
 */
function sections(s: AppState) {
  const review = s.review!;
  const names = S4.holdingNamesOf(review.holdings);
  const s4: Record<string, unknown> = {};
  for (const sc of s.lookthrough.result!.scopes) {
    const vms = S4.viewModelsOf(sc, viewOpts(s), names.key) as unknown as { vm: unknown; allocation: unknown; debt: unknown };
    s4[sc.basis.key] = { equity: vms.vm, allocation: vms.allocation, debt: vms.debt };
  }
  const { composition } = compositionFor(s.lookthrough, s.scopeKey, s.observations.mode, dayToIso((review.asOn as { v: number }).v), { performance: s.performance, holdings: review.holdings });
  return plain({
    s1Overview: s.vm,
    s3Observations: observationsVM(composition, s.observations.edits),
    s4PerScope: s4,
    s4Overlap: S4.overlapViewOf(scopeOf(s, s.scopeKey), s.overlap, review, review.displayUnit),
    s5Holdings: buildHoldingsVM(review),
    s5PerformanceRegular: buildPerformanceVM(s.performance, 'regular', { clientLabels: review.labels.clients }),
    s5PerformanceDirect: buildPerformanceVM(s.performance, 'direct', { clientLabels: review.labels.clients }),
    returns: s.irr.vm,
  });
}
type Sections = ReturnType<typeof sections>;
const without = (x: Sections, ...keys: Array<keyof Sections>): Partial<Sections> => {
  const o: Partial<Sections> = { ...x };
  for (const k of keys) delete o[k];
  return o;
};

/** Every field of the store's state but the named ones is the very same object as before (nothing else was touched). */
function sameStateExcept(a: AppState, b: AppState, ...changed: Array<keyof AppState>): void {
  for (const k of Object.keys(a) as Array<keyof AppState>) {
    if (changed.includes(k)) continue;
    assert.ok(Object.is(a[k], b[k]), `state.${k} is untouched`);
  }
}

const idxOf = (vm: OverlapVM, start: string): number => vm.funds.find((f) => f.label.startsWith(start))!.index;
const pairBy = (vm: OverlapVM, labelA: string, labelB: string) => vm.pairs.find((p) => (p.labelA.startsWith(labelA) && p.labelB.startsWith(labelB)) || (p.labelA.startsWith(labelB) && p.labelB.startsWith(labelA)));
const FLEXI = '360 ONE Flexicap';
const MULTI = '360 ONE Multi Asset';
const MIDCAP = 'Aditya Birla SL Midcap';
const SMALLCAP = 'Aditya Birla SL Small Cap';
const LARGE = 'Aditya Birla SL Large Cap';

// ---------------------------------------------------------------------------------------------------------------------------

describe('W-5 the Regular/Direct switch (U-41, OD-10): no store action; the section\'s plan argument', () => {
  const { store } = open();
  const s0 = store.get();
  const regular = (): ReturnType<typeof buildPerformanceVM> => buildPerformanceVM(store.get().performance, 'regular', { clientLabels: store.get().review!.labels.clients });
  const direct = (): ReturnType<typeof buildPerformanceVM> => buildPerformanceVM(store.get().performance, 'direct', { clientLabels: store.get().review!.labels.clients });

  test('(a) Direct shows the Direct plans: the mutual-fund tables are captioned and valued for the plan; the other tables are the same', () => {
    const r = regular(), d = direct();
    assert.deepEqual([r.plan, r.directAvailable, d.plan, d.directAvailable], ['regular', true, 'direct', true]);
    assert.deepEqual(r.buckets.map((b) => b.key), d.buckets.map((b) => b.key), 'the same tables, in the same order');
    for (const key of ['Equity MF', 'Hybrid MF', 'Debt MF']) {
      const rb = r.buckets.find((b) => b.key === key)!, db = d.buckets.find((b) => b.key === key)!;
      assert.match(rb.title, /, Regular plans, /);
      assert.match(db.title, /, Direct plans, /);
    }
    const rEq = r.buckets.find((b) => b.key === 'Equity MF')!, dEq = d.buckets.find((b) => b.key === 'Equity MF')!;
    assert.notDeepEqual(rEq.rows, dEq.rows, 'the Equity MF rows are the plan\'s own returns');
    assert.ok(rEq.rows.some((x) => x.kind === 'fund' && x.name.startsWith(LARGE)), 'the Regular table lists the Large Cap fund the file holds');
    assert.ok(dEq.rows.some((x) => x.kind === 'fund' && x.name.startsWith(LARGE)), 'the Direct table lists its twin');
    /* CR-0016: a SIF has two plans too */
    const rSif = r.buckets.find((b) => b.key === 'SIF')!, dSif = d.buckets.find((b) => b.key === 'SIF')!;
    assert.doesNotMatch(rSif.title, /plans/); assert.match(dSif.title, /^SIF, Direct plans, /);
    assert.notDeepEqual(rSif.rows, dSif.rows, 'the SIF rows are the plan\'s own returns');
    for (const key of ['PMS', 'AIF', 'Direct Equity']) {
      assert.deepEqual(r.buckets.find((b) => b.key === key), d.buckets.find((b) => b.key === key), `${key} has no plan: the same under either`);
    }
  });

  test('(a) with no Direct data the switch is not offered and Direct falls back to the Regular tables', () => {
    const res = store.get().performance!;
    const noDirect = buildPerformanceVM({ ...res, direct: null }, 'direct');
    assert.deepEqual([noDirect.plan, noDirect.directAvailable], ['regular', false]);
    assert.deepEqual(noDirect.buckets, buildPerformanceVM({ ...res, direct: null }, 'regular').buckets);
    const none = buildPerformanceVM(null, 'direct');
    assert.deepEqual([none.plan, none.directAvailable, none.buckets], ['regular', false, []]);
    assert.equal(typeof none.empty, 'string');
  });

  test('(b) it changes only the Performance tables: no other section\'s view-model and no store field moves', () => {
    const before = sections(store.get());
    direct();
    const after = sections(store.get());
    assert.deepEqual(without(after), without(before));
    assert.ok(Object.is(store.get(), s0), 'the store state is the very same object: the switch is not in the store');
  });

  test('(c) Regular, Direct, Regular again is the first state', () => {
    const first = plain(regular());
    direct();
    assert.deepEqual(plain(regular()), first);
    assert.equal(first.plan, 'regular');
  });

  test('(d) a new base file builds new tables for the plan asked for (the plan itself is the component\'s: owner question 1)', () => {
    const o = open();
    const first = plain(buildPerformanceVM(o.store.get().performance, 'direct'));
    const oldResult = o.store.get().performance;
    load(o.store, 'family-a-again.xlsx', FAMILY.bytes);
    assert.ok(!Object.is(o.store.get().performance, oldResult), 'a new result for the new file');
    assert.deepEqual(plain(buildPerformanceVM(o.store.get().performance, 'direct')), first, 'the same book gives the same Direct tables');
    o.store.dispatch({ type: 'remove' });
    assert.equal(o.store.get().performance, null, 'Remove: no tables');
    assert.equal(buildPerformanceVM(o.store.get().performance, 'direct').buckets.length, 0);
  });
});

describe('W-5 client scope (U-25, U-24): the one picker of section 4', () => {
  test('(a) the picker lists the family, each client and each adviser; picking a client shows that client\'s look-through figures and funds', () => {
    const { store } = open();
    const s = store.get();
    const opts = scopeOptions(s.lookthrough.result, s.irr.vm, s.review!.clients);
    assert.deepEqual(opts.slice(0, 3).map((o) => o.label), ['Family', `Client: ${CLIENT_A}`, `Client: ${CLIENT_B}`]);
    assert.equal(opts.length, 5, 'family, two clients, two advisers');
    assert.equal(s.scopeKey, 'family', 'the family is the start');

    const a = clientKey(s, CLIENT_A), b = clientKey(s, CLIENT_B);
    store.dispatch({ type: 'scope-picked', key: a });
    const sa = store.get();
    assert.equal(sa.scopeKey, a);
    assert.equal(sections(sa).s3Observations.scopeKey, a, 'section 3 follows the same key');
    assert.equal(S4.overlapViewOf(scopeOf(sa, a), sa.overlap, sa.review!, sa.review!.displayUnit).counts.funds, 3, 'Client A holds three funds the look-through covers');
    assert.equal(S4.overlapViewOf(scopeOf(sa, b), sa.overlap, sa.review!, sa.review!.displayUnit).counts.funds, 3);
    assert.equal(S4.overlapViewOf(scopeOf(sa, 'family'), sa.overlap, sa.review!, sa.review!.displayUnit).counts.funds, 5);
    assert.deepEqual([eqExposure(sa, a).text, eqExposure(sa, b).text, eqExposure(sa, 'family').text], ['2.24', '2.05', '4.29']);
    assert.ok(near(eqExposure(sa, a).v + eqExposure(sa, b).v, eqExposure(sa, 'family').v, 1e-9), 'the family\'s equity exposure is its clients\' added up');
  });

  test('(a) an unknown key and a key of no scope are refused: the state is the same object', () => {
    const { store } = open();
    const before = store.get();
    store.dispatch({ type: 'scope-picked', key: 'client:no-such-client' });
    store.dispatch({ type: 'scope-picked', key: '' });
    assert.ok(Object.is(store.get(), before));
  });

  test('(b) it changes only section 3 and 4\'s scope on screen: overview, holdings, performance and every scope\'s own look-through are unchanged', () => {
    const { store } = open();
    const before = store.get();
    const was = sections(before);
    store.dispatch({ type: 'scope-picked', key: clientKey(before, CLIENT_A) });
    const after = store.get();
    sameStateExcept(before, after, 'scopeKey');
    const now = sections(after);
    assert.deepEqual(without(now, 's3Observations', 's4Overlap'), without(was, 's3Observations', 's4Overlap'));
    assert.notDeepEqual(now.s4Overlap, was.s4Overlap, 'the overlap of the scope on screen is the client\'s');
    assert.notEqual(now.s3Observations.scopeKey, was.s3Observations.scopeKey);
  });

  test('(c) Family, Client A, Family again is the first state, section by section', () => {
    const { store } = open();
    const first = store.get();
    const was = sections(first);
    store.dispatch({ type: 'scope-picked', key: clientKey(first, CLIENT_A) });
    store.dispatch({ type: 'scope-picked', key: clientKey(first, CLIENT_B) });
    store.dispatch({ type: 'scope-picked', key: 'family' });
    assert.equal(store.get().scopeKey, 'family');
    assert.deepEqual(sections(store.get()), was);
  });

  test('(d) a new base file and Remove put the scope back to the family; an as-on change, a label, an acknowledgement and the logo keep it', () => {
    const o = open();
    const { store } = o;
    const a = clientKey(store.get(), CLIENT_A);
    store.dispatch({ type: 'scope-picked', key: a });
    store.dispatch({ type: 'acknowledge', resultId: 'no-such-result' });
    store.dispatch({ type: 'logo', logo: A_LOGO });
    assert.equal(store.get().scopeKey, a, 'an acknowledgement and the logo do not move it');
    store.dispatch({ type: 'family-label', label: 'Relabelled Family' });
    assert.equal(store.get().scopeKey, a, 'a family label: the key still names a scope');
    store.dispatch({ type: 'as-on', day: AS_ON_30_SEP_2026 - 1 });
    assert.equal(store.get().scopeKey, a, 'an as-on change recomputes the review; the scope stays');
    store.dispatch({ type: 'as-on', day: null });
    assert.equal(store.get().scopeKey, a, 'a cleared date: the review holds a Blocking result and the scope stays');
    store.dispatch({ type: 'as-on', day: AS_ON_30_SEP_2026 });
    load(store, 'family-a-2.xlsx', FAMILY.bytes);
    assert.equal(store.get().scopeKey, 'family', 'a new base file: the family');
    store.dispatch({ type: 'scope-picked', key: clientKey(store.get(), CLIENT_B) });
    store.dispatch({ type: 'remove' });
    assert.equal(store.get().scopeKey, 'family', 'Remove: the family');
    assert.equal(store.get().lookthrough.result, null, 'and no look-through');
  });

  test('(e) a client\'s view never shows a family figure and the family\'s never a client\'s: the Large Cap fund and the equity exposure', () => {
    const { store } = open();
    const s = store.get();
    const a = clientKey(s, CLIENT_A);
    const aCr = fileCmvCr(CLIENT_A, LARGE_CAP), bCr = fileCmvCr(CLIENT_B, LARGE_CAP);
    assert.deepEqual([aCr, bCr], [1.2553, 0.3262], 'the fixture\'s own cells');
    const family = S4.overlapViewOf(scopeOf(s, 'family'), s.overlap, s.review!, 'crore');
    const client = S4.overlapViewOf(scopeOf(s, a), s.overlap, s.review!, 'crore');
    const famFund = family.funds[idxOf(family, LARGE)]!, cliFund = client.funds[idxOf(client, LARGE)]!;
    assert.equal(famFund.cmv.value.kind, 'value');
    assert.ok(near((famFund.cmv.value as { v: number }).v, aCr + bCr, 1e-6), 'the family holds the Large Cap fund for both clients');
    assert.ok(near((cliFund.cmv.value as { v: number }).v, aCr, 1e-6), 'Client A\'s view holds only its own');
    assert.deepEqual([famFund.cmv.display.text, cliFund.cmv.display.text], ['1.58', '1.26']);
    const famLabels = family.funds.map((f) => f.label), cliLabels = client.funds.map((f) => f.label);
    assert.ok(famLabels.some((l) => l.startsWith(MIDCAP)) && famLabels.some((l) => l.startsWith(SMALLCAP)), 'the family holds Client B\'s Midcap and Small Cap funds');
    assert.ok(!cliLabels.some((l) => l.startsWith(MIDCAP) || l.startsWith(SMALLCAP)), 'Client A holds neither: its view does not show them');
    // CR-0036 (item 11): the pairs counted are those of the funds without hybrid funds (360 ONE Multi Asset is one)
    assert.deepEqual([family.counts.funds, client.counts.funds, family.counts.pairsAmongSelected, client.counts.pairsAmongSelected], [5, 3, 6, 1]);
    assert.notEqual(eqExposure(s, 'family').text, eqExposure(s, a).text);
  });
});

describe('W-5 overlap selection, chips and threshold (U-26): the family scope', () => {
  // CR-0036 (item 11): the matrix opens with the funds compared, four of the five (the hybrid fund unticked): six pairs
  const FAMILY_PAIRS = 6;
  const fresh = (): { store: Store; vm: () => OverlapVM } => {
    const { store } = open();
    return { store, vm: () => { const s = store.get(); return S4.overlapViewOf(scopeOf(s, s.scopeKey), s.overlap, s.review!, s.review!.displayUnit); } };
  };

  test('(a) the start: the funds compared (the hybrid fund unticked), threshold 0, no chip; all six pairs among four funds, largest first', () => {
    const { store, vm } = fresh();
    assert.ok(Object.is(store.get().overlap, NO_OVERLAP));
    const v = vm();
    assert.deepEqual([v.counts.funds, v.counts.selected, v.counts.pairsAmongSelected, v.counts.pairsShown, v.meta.thresholdPct], [5, 4, FAMILY_PAIRS, FAMILY_PAIRS, 0]);
    const figs = v.pairs.map((p) => (p.figure.value as { v: number }).v);
    assert.deepEqual(figs, [...figs].sort((x, y) => y - x), 'largest first');
    assert.equal(pairBy(v, LARGE, FLEXI)!.figure.display.text, '26.65%');
  });

  test('(a) a fund unticked leaves the matrix, its row and column, and every pair it is in (index by label, not by position)', () => {
    const { store, vm } = fresh();
    const flexi = idxOf(vm(), FLEXI);
    store.dispatch({ type: 'overlap-fund', index: flexi, on: false });
    const v = vm();
    assert.deepEqual([v.counts.selected, v.counts.pairsAmongSelected, v.pairs.length], [3, 3, 3]);
    assert.ok(!v.matrix.fundIndexes.includes(flexi));
    assert.equal(v.funds.find((f) => f.index === flexi)!.selected, false);
    assert.ok(v.pairs.every((p) => p.a !== flexi && p.b !== flexi));
    assert.equal(pairBy(v, LARGE, FLEXI), undefined);
    assert.equal(pairBy(v, MIDCAP, SMALLCAP)!.figure.display.text, '20.09%', 'a pair between funds still picked is unchanged');
    // "none" is an empty selection, not the start
    store.dispatch({ type: 'overlap-funds', selected: [] });
    assert.deepEqual([vm().counts.selected, vm().pairs.length], [0, 0]);
    store.dispatch({ type: 'overlap-funds', selected: null });
    assert.deepEqual([vm().counts.selected, vm().pairs.length], [4, FAMILY_PAIRS]);
  });

  test('(a) the threshold keeps the pairs at or above it (the boundary included), among the funds picked', () => {
    const { store, vm } = fresh();
    store.dispatch({ type: 'overlap-threshold', pct: 10 });
    assert.deepEqual([vm().counts.pairsShown, vm().counts.pairsAmongSelected, vm().meta.thresholdText], [3, FAMILY_PAIRS, '10.00%']);
    assert.deepEqual(vm().pairs.map((p) => p.figure.display.text), ['26.65%', '20.09%', '10.39%']);
    store.dispatch({ type: 'overlap-threshold', pct: 20.09 });
    assert.deepEqual(vm().pairs.map((p) => p.figure.display.text), ['26.65%', '20.09%'], 'a pair exactly at the threshold stays');
    store.dispatch({ type: 'overlap-threshold', pct: 20.1 });
    assert.equal(vm().counts.pairsShown, 1);
    store.dispatch({ type: 'overlap-threshold', pct: 100 });
    assert.equal(vm().counts.pairsShown, 0);
    store.dispatch({ type: 'overlap-threshold', pct: 10 });
    store.dispatch({ type: 'overlap-fund', index: idxOf(vm(), FLEXI), on: false });
    assert.deepEqual(vm().pairs.map((p) => p.figure.display.text), ['20.09%', '10.39%'], 'threshold and selection together: 26.65 involves Flexicap and drops out');
  });

  test('(a) a threshold that is not a number, below 0 or above 100 is refused: the state is the same object', () => {
    const { store } = fresh();
    store.dispatch({ type: 'overlap-threshold', pct: 10 });
    const before = store.get();
    for (const pct of [-0.01, 100.01, Number.NaN, Number.POSITIVE_INFINITY]) store.dispatch({ type: 'overlap-threshold', pct });
    store.dispatch({ type: 'overlap-threshold', pct: 10 });
    assert.ok(Object.is(store.get(), before));
    store.dispatch({ type: 'overlap-fund', index: 99, on: false });
    store.dispatch({ type: 'overlap-fund', index: -1, on: false });
    store.dispatch({ type: 'overlap-fund', index: 0.5, on: false });
    assert.ok(Object.is(store.get(), before), 'a fund index the scope does not have is refused');
    store.dispatch({ type: 'overlap-funds', selected: [0, 0, 99, -3, 2] });
    assert.deepEqual(store.get().overlap.selected, [0, 2], 'indexes it does not have are dropped, duplicates once, in order');
  });

  test('(a) a quick-select chip picks the funds that have the value: the client chip gives that client\'s funds and their pairs', () => {
    const { store, vm } = fresh();
    const chip = vm().chips.find((c) => c.dimension === 'client' && c.label.includes(CLIENT_A))!;
    assert.ok(chip, 'a chip for Client A');
    assert.deepEqual(chip.fundIndexes.map((i) => vm().funds[i]!.label.slice(0, 12)), ['Aditya Birla', '360 ONE Flex', '360 ONE Mult']);
    store.dispatch({ type: 'overlap-chips', chips: [chip.id], selected: chipUnion(vm().chips, [chip.id]) });
    const v = vm();
    assert.deepEqual(store.get().overlap.chips, [chip.id]);
    assert.deepEqual([v.counts.selected, v.counts.pairsAmongSelected], [3, 3]);
    assert.equal(v.chips.find((c) => c.id === chip.id)!.selectedCount, 3);
    assert.deepEqual(v.matrix.fundIndexes, [...chip.fundIndexes].sort((x, y) => x - y));
    // the same three funds overlap by the same figures when the scope is Client A itself: the figure is the funds', not the scope's
    const family = v.pairs.map((p) => [p.labelA, p.labelB, p.figure.display.text].join('|')).sort();
    const s = store.get();
    const client = S4.overlapViewOf(scopeOf(s, clientKey(s, CLIENT_A)), { ...NO_OVERLAP, selected: [0, 1, 2] }, s.review!, 'crore');
    assert.deepEqual(client.pairs.map((p) => [p.labelA, p.labelB, p.figure.display.text].join('|')).sort(), family);
    assert.equal(pairBy(client, LARGE, FLEXI)!.figure.display.text, '26.65%');
    // a chip of another value picks other funds
    const mid = vm().chips.find((c) => c.dimension === 'category' && c.label.includes('Mid Cap'))!;
    store.dispatch({ type: 'overlap-chips', chips: [chip.id, mid.id], selected: chipUnion(vm().chips, [chip.id, mid.id]) });
    assert.equal(vm().counts.selected, 4, 'the union of the two chips');
    store.dispatch({ type: 'overlap-chips', chips: [], selected: null });
    assert.deepEqual([vm().counts.selected, store.get().overlap.chips], [4, []], 'no chip on: the start again');
  });

  test('(b) the overlap controls change only the overlap view: nothing else of the store and no other section moves', () => {
    const { store } = fresh();
    const before = store.get();
    const was = sections(before);
    store.dispatch({ type: 'overlap-fund', index: 1, on: false });
    store.dispatch({ type: 'overlap-threshold', pct: 12 });
    store.dispatch({ type: 'overlap-chips', chips: ['assetClass:Equity'], selected: [0, 1, 3, 4] });
    const after = store.get();
    sameStateExcept(before, after, 'overlap');
    const now = sections(after);
    assert.deepEqual(without(now, 's4Overlap'), without(was, 's4Overlap'), 'overview, observations, every scope\'s look-through, holdings and performance');
    assert.notDeepEqual(now.s4Overlap, was.s4Overlap);
  });

  test('(c) set, change, set back is the first state: a fund off and on, the threshold up and down, the chips on and off, selection null', () => {
    const { store } = fresh();
    const first = sections(store.get());
    store.dispatch({ type: 'overlap-fund', index: 1, on: false });
    store.dispatch({ type: 'overlap-fund', index: 1, on: true });
    assert.deepEqual(sections(store.get()), first, 'a fund off and on again: the same view');
    store.dispatch({ type: 'overlap-threshold', pct: 30 });
    store.dispatch({ type: 'overlap-threshold', pct: 0 });
    assert.deepEqual(sections(store.get()), first, 'threshold 30 and back to 0');
    store.dispatch({ type: 'overlap-chips', chips: ['product:Mutual Funds'], selected: [0, 1] });
    store.dispatch({ type: 'overlap-chips', chips: [], selected: null });
    assert.deepEqual(sections(store.get()), first, 'a chip on and off');
    store.dispatch({ type: 'overlap-funds', selected: [3] });
    store.dispatch({ type: 'overlap-funds', selected: null });
    assert.deepEqual(store.get().overlap, NO_OVERLAP, 'Select all (null) is the start itself');
  });

  test('(d) the choice is the scope\'s: another scope, a new base file, Remove, and any change that computes the look-through again clear it; an acknowledgement and the logo keep it', () => {
    const { store } = fresh();
    const choose = (): void => {
      store.dispatch({ type: 'overlap-threshold', pct: 10 });
      store.dispatch({ type: 'overlap-fund', index: 1, on: false });
    };
    const kept = (): boolean => store.get().overlap.thresholdPct === 10 && store.get().overlap.selected !== null;
    choose();
    store.dispatch({ type: 'logo', logo: A_LOGO });
    assert.ok(kept(), 'the logo does not touch it');
    store.dispatch({ type: 'acknowledge', resultId: 'no-such-result' });
    store.dispatch({ type: 'scope-picked', key: store.get().scopeKey });
    assert.ok(kept(), 'an acknowledgement and the same scope again do not');
    store.dispatch({ type: 'scope-picked', key: clientKey(store.get(), CLIENT_A) });
    assert.ok(Object.is(store.get().overlap, NO_OVERLAP), 'another scope: its funds have their own indexes, the choice is cleared');
    store.dispatch({ type: 'scope-picked', key: 'family' });
    assert.ok(Object.is(store.get().overlap, NO_OVERLAP), 'back to the family: not restored');
    choose();
    store.dispatch({ type: 'family-label', label: 'Relabelled Family' });
    assert.ok(Object.is(store.get().overlap, NO_OVERLAP), 'a label computes the look-through again: cleared');
    choose();
    store.dispatch({ type: 'as-on', day: AS_ON_30_SEP_2026 - 1 });
    assert.ok(Object.is(store.get().overlap, NO_OVERLAP), 'an as-on change computes it again (it is part of the look-through\'s inputs): cleared (owner question 2)');
    choose();
    load(store, 'family-a-2.xlsx', FAMILY.bytes);
    assert.ok(Object.is(store.get().overlap, NO_OVERLAP), 'a new base file: cleared');
    choose();
    store.dispatch({ type: 'remove' });
    assert.ok(Object.is(store.get().overlap, NO_OVERLAP), 'Remove: cleared');
  });

  test('(d) a choice made with no review is not kept (KI-001)', () => {
    const store = createStore({ wiring: nodeWiring(), prefs: memoryPrefs().prefs, logos: [] });
    store.dispatch({ type: 'overlap-threshold', pct: 10 });
    store.dispatch({ type: 'overlap-fund', index: 0, on: false });
    assert.equal(store.get().overlap.selected, null, 'no fund to untick');
    assert.ok(Object.is(store.get().overlap, NO_OVERLAP), 'nor is a threshold: with no review the choice is cleared');
    load(store, 'family-a.xlsx', FAMILY.bytes);
    assert.ok(Object.is(store.get().overlap, NO_OVERLAP));
  });

  test('(e) scope: a pair\'s figure is the same in the family and the client view, a fund\'s market value is not; selection never crosses scopes', () => {
    const { store, vm } = fresh();
    const flexi = idxOf(vm(), FLEXI);
    store.dispatch({ type: 'overlap-fund', index: flexi, on: false });
    const familyVm = vm();
    store.dispatch({ type: 'scope-picked', key: clientKey(store.get(), CLIENT_A) });
    const clientVm = vm();
    assert.equal(clientVm.counts.selected, 2, 'the client view starts with its own funds compared: the family\'s unticked fund does not carry over');
    assert.equal(clientVm.funds.find((f) => f.label.startsWith(FLEXI))!.selected, true);
    assert.equal(familyVm.funds.find((f) => f.label.startsWith(FLEXI))!.selected, false);
    assert.equal(pairBy(clientVm, LARGE, FLEXI)!.figure.display.text, pairBy(fresh().vm(), LARGE, FLEXI)!.figure.display.text, 'one pair, one figure in both views');
    const largeFamily = fresh().vm().funds.find((f) => f.label.startsWith(LARGE))!.cmv.display.text;
    const largeClient = clientVm.funds.find((f) => f.label.startsWith(LARGE))!.cmv.display.text;
    assert.deepEqual([largeFamily, largeClient], ['1.58', '1.26']);
  });
});

describe('W-5 the exports after a control change', () => {
  test('section 2\'s slide and the workbook take the review and the overview as their first two arguments, with no overlap choice among them', async () => {
    const o = open();
    acknowledgeAllCatalogue(o.store);
    o.store.dispatch({ type: 'scope-picked', key: clientKey(o.store.get(), CLIENT_A) });
    o.store.dispatch({ type: 'overlap-threshold', pct: 12 });
    o.store.dispatch({ type: 'overlap-fund', index: 0, on: false });
    await o.store.exportDeck();
    await o.store.exportWorkbook();
    assert.deepEqual(o.exportArgs.map((a) => a[0]), ['deck', 'xlsx']);
    const s = o.store.get();
    for (const a of o.exportArgs) {
      assert.equal(a[1] !== undefined && typeof a[1] === 'object', true);
      assert.ok(!JSON.stringify(a.slice(1, 3), (_k, v) => (typeof v === 'bigint' ? 0 : v)).includes('thresholdPct'), 'no overlap choice among the first two arguments');
    }
    assert.equal(s.exportLog.length, 2, 'both exports are audited');
  });

  // The parity matrix row U-26: the overlap selection and threshold of the screen reach the exports. W-118b2 (D19: the Moderator's
  // decision under the owner's delegation of 10 Dec 2026, he can overturn it): the workbook receives the scope and the choice;
  // section 2's one-slide deck stays the family's (section 2 is not scoped), so it receives neither.
  test('the overlap selection, the threshold and the scope of the screen reach the workbook; section 2\'s slide stays the family\'s', async () => {
    const o = open();
    acknowledgeAllCatalogue(o.store);
    const key = clientKey(o.store.get(), CLIENT_A);
    o.store.dispatch({ type: 'scope-picked', key });
    o.store.dispatch({ type: 'overlap-threshold', pct: 12 });
    o.store.dispatch({ type: 'overlap-fund', index: 0, on: false });
    await o.store.exportDeck();
    await o.store.exportWorkbook();
    const json = (x: unknown): string => JSON.stringify(x, (_k, v) => (typeof v === 'bigint' ? 0 : v));
    assert.ok(!json(o.exportArgs[0]!.slice(1)).includes('thresholdPct'), 'section 2\'s slide: no overlap choice');
    const extra = o.exportArgs[1]![4] as { scope?: { key: string; filePart: string | null }; overlap?: { selected: number[] | null; thresholdPct: number } };
    assert.equal(extra.scope?.key, key);
    assert.match(extra.scope?.filePart ?? '', /^Client_\d+$/);
    assert.equal(extra.overlap?.thresholdPct, 12);
    assert.deepEqual(extra.overlap?.selected, o.store.get().overlap.selected);
    assert.ok(!(extra.overlap?.selected ?? []).includes(0));
  });
});

