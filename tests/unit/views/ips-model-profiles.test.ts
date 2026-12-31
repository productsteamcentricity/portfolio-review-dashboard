// covers: U-17 E-51 KI-001 CR-0025
// CR-0025: the three IPS model profiles (data/owner/model-portfolios.json, engine/ips-profiles.ts): the file and its checks,
// the one resolved profile (profile + the analyst's overrides), every reader following an override (an IPS row's status, the
// Portfolio Cost ceiling, slide C-12, the Audit Log of the deck and the workbook), a new family resetting everything, and the
// category allocation table (not loaded until the owner's figures are entered).
//
// Hand-worked on tests/helpers/ips-book.ts (10.0 Cr): large cap fund 3.0, thematic fund 1.0, unlisted share 0.6, pre-IPO AIF
// 0.4, hybrid 1.0, liquid fund 2.5, REIT 0.5, gold bond 1.0. Single Scheme = 3.0 / 10 = 30.00%, beyond Balanced's 0-10% by
// +20.00%; with the analyst's max of 35 it is Within. Liquid 2.5 / 10 = 25.00%; against an analyst's target of 20 the
// difference is +500 bps and +0.50 Cr.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { REPO } from '../../helpers/sheetjs.ts';
import { loadTsx, render } from '../../helpers/render-tsx.ts';
import { baseWith } from '../../helpers/full-review.ts';
import { IPS_BOOK } from '../../helpers/ips-book.ts';
import { refdataBlock } from '../../helpers/legacy-engine.ts';
import * as TF from '../../helpers/two-families.ts';
import { memoryPrefs } from '../../helpers/sample-review.ts';
import { acknowledgeAllCatalogue } from '../../helpers/catalogue-ack.ts';
import { readXlsx, sheetByName, sheetTable } from '../../helpers/xlsx-read.ts';
import { slideInventory } from '../../helpers/slide-inventory.ts';
import { loadPptxGenJS } from '../../helpers/pptxgenjs.ts';
import { createStore, deckInputsOf, ipsAuditOf, NO_IPS_ADJUST, type Store } from '../../../app/src/ui/store.ts';
import type { ErTable } from '../../../app/src/engine/cost.ts';
import { IPS_DEFAULT_PROFILE, IPS_PROFILES, IPS_ROWS } from '../../../app/src/engine/ips.ts';
import {
  CATEGORY_IDS, categoryActuals, limitProblem, MODEL_PORTFOLIOS, NO_IPS_OVERRIDES, parseModelPortfolios, resolveIps, type IpsOverrides, type ResolvedIps,
} from '../../../app/src/engine/ips-profiles.ts';
import { ipsBandText, parseIpsRange, type IpsKey } from '../../../app/src/engine/ips-rows.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { deckOf } from '../../exports/pptx/sheet-deck.ts';
import { adjustedSentence, adjustedSlideSentence, targetSlideSentence, buildAllocationVM, ipsActualText, ipsStatusText, ipsVMOf, type IpsVM } from '../../../app/src/views/ips-vm.ts';
import { aboveIpsMax } from '../../../app/src/insights/exposure.ts';
import { ymdToDay } from '../../../app/src/engine/dates.ts';
import { buildScreenDeck } from '../../../app/src/exports/pptx/screen-deck.ts';
import { C12_NAMES, c12Texts, renderC12 } from '../../../app/src/exports/pptx/components/C-12-ips-compliance.ts';

const TABLE = refdataBlock('MF_ER_TABLE') as unknown as ErTable;
const FILE = path.join(REPO, 'app', 'src', 'ui', 'components', 'ips-table.tsx');
const RAW = JSON.parse(fs.readFileSync(path.join(REPO, 'data', 'owner', 'model-portfolios.json'), 'utf8'));
const clone = (): any => JSON.parse(JSON.stringify(RAW));
const BALANCED = 1;

function storeWith(book = IPS_BOOK): { store: Store; w: ReturnType<typeof TF.familyWiring>['w'] } {
  const { w } = TF.familyWiring();
  const store = createStore({ wiring: w, prefs: memoryPrefs().prefs, logos: TF.pageLogos(), screener: TF.screenerPort().port });
  store.dispatch({ type: 'file-picked', fileName: 'ips.xlsx', bytes: baseWith(book as never) });
  store.dispatch({ type: 'accept' });
  store.dispatch({ type: 'ips-profile', profile: BALANCED }); // CR-0037: chosen, never assumed
  acknowledgeAllCatalogue(store);
  return { store, w };
}
const vmOf = (s: Store): IpsVM => { const st = s.get(); return ipsVMOf({ review: st.review!, lookthrough: st.lookthrough.result, choice: st.cost, erTable: TABLE, profile: st.ipsProfile!, overrides: st.ipsAdjust.overrides }); };
const rowOf = (vm: IpsVM, key: string) => vm.rows.find((r) => r.key === key)!;
/** A full allocation adding to 100: 5 on each of the 20 rows but cash, and 0 on cash. */
const fullRows = () => CATEGORY_IDS.map((c) => ({ category: c, target: c === 'cash' ? 0 : 5, min: null, max: null }));

describe('CR-0025: the data file', () => {
  test('the committed file: three profiles, the bands carried before, every category allocation not set', () => {
    assert.deepEqual(MODEL_PORTFOLIOS.profiles.map((p) => [p.id, p.name]), [['conservative', 'Conservative'], ['balanced', 'Balanced'], ['growth', 'Growth']]);
    assert.deepEqual(IPS_PROFILES, ['Conservative', 'Balanced', 'Growth']);
    assert.equal(IPS_DEFAULT_PROFILE, BALANCED, 'a family starts on Balanced, as before');
    // the bands before CR-0025: Conservative, Balanced and the former Aggressive (now Growth), spot rows
    const band = (k: string) => IPS_ROWS.find((r) => r[4] === k)![3];
    assert.deepEqual(band('effEq'), ['0-20%', '40-60%', '80-100%']);
    assert.deepEqual(band('portCost'), ['Max 50 bps', 'Max 75 bps', 'Max 110 bps']);
    assert.deepEqual(band('snScheme'), ['0-10%', '0-10%', '0-20%']);
    assert.deepEqual(band('modDur'), ['0-3', '0-3', '0-5']);
    assert.deepEqual(band('reEstate'), ['0%', '0%', '0-10%']);
    assert.equal(IPS_ROWS.length, 28);
    for (const p of MODEL_PORTFOLIOS.profiles) {
      assert.equal(p.allocationLoaded, false, `${p.id}: not loaded until the owner's file is entered`);
      assert.ok(CATEGORY_IDS.every((c) => p.allocation[c] === null), `${p.id}: every row not set, never a number`);
    }
  });

  test('a full allocation adding to 100 is taken and marks the profile loaded', () => {
    const f = clone();
    f.profiles[1].allocation.rows = fullRows();
    f.profiles[1].allocation.rows[0] = { category: 'equity-index', target: 5, min: 2, max: 8 };
    const m = parseModelPortfolios(f);
    assert.equal(m.profiles[1]!.allocationLoaded, true);
    assert.deepEqual(m.profiles[1]!.allocation['equity-index'], { target: 5, min: 2, max: 8 });
  });

  test('a bad file is refused whole, with its reasons', () => {
    const bad = (edit: (f: any) => void, re: RegExp) => { const f = clone(); edit(f); assert.throws(() => parseModelPortfolios(f), re); };
    bad((f) => { f.profiles[1].allocation.rows = fullRows(); f.profiles[1].allocation.rows[20].target = 1; }, /targets add to 101%, over 100%/);
    bad((f) => { f.profiles[1].allocation.rows = fullRows(); f.profiles[1].allocation.rows[1].target = 4; }, /targets add to 99%, under 100%/);
    bad((f) => { f.profiles[0].allocation.rows = fullRows(); f.profiles[0].allocation.rows[2] = { category: 'equity-diversified', target: 5, min: 30, max: 20 }; }, /min 30 is above max 20/);
    bad((f) => { f.profiles[0].allocation.rows[0].category = 'equity-micro-cap'; }, /unknown category "equity-micro-cap"/);
    bad((f) => { f.profiles[2].allocation.rows[3] = { category: 'equity-mid-cap', target: 10, min: null, max: null }; }, /partly set; not set: equity-index/);
    bad((f) => { f.profiles[0].allocation.rows[0] = { category: 'equity-index', target: null, min: 1, max: null }; }, /a min or max without a target/);
    bad((f) => { f.profiles[1].limits.effEq = '60-40%'; }, /limit effEq "60-40%": the min is above the max/);
    bad((f) => { f.profiles[1].limits.portCost = '75 bps'; }, /limit portCost "75 bps" does not read as a cost ceiling/);
    bad((f) => { f.profiles[1].limits.newLimit = '0-5%'; }, /unknown limit "newLimit"/);
    bad((f) => { delete f.profiles[1].limits.snAMC; }, /limit snAMC is missing/);
    bad((f) => { f.profiles[2].id = 'aggressive'; }, /profiles must be conservative, balanced, growth/);
  });

  test('a band typed by the analyst reads back to the same bounds', () => {
    for (const [min, max, u, t] of [[30, 50, 'pct', '30-50%'], [0, 0, 'pct', '0%'], [0, 2.5, 'yrs', '0-2.5'], [0, 60, 'bps', 'Max 60 bps'], [2.5, 12.75, 'pct', '2.5-12.75%']] as const) {
      assert.equal(ipsBandText(min, max, u), t);
      assert.deepEqual(parseIpsRange(t), { min, max });
    }
  });
});

describe('W-220 (V-204 F1, F2): the limits an analyst or the file may set', () => {
  test('a duration above 50 years or a cost ceiling above 1000 bps is refused, as an override and in the file', () => {
    for (const [key, band] of [['modDur', { min: 0, max: 1e21 }], ['modDur', { min: 0, max: 50.5 }], ['modDur', { min: 51, max: 60 }], ['portCost', { min: 0, max: 1e21 }], ['portCost', { min: 0, max: 1001 }]] as const) {
      assert.match(limitProblem(key, band) ?? 'taken', key === 'modDur' ? /a duration above 50 years/ : /a cost ceiling above 1000 bps/, `${key} ${band.max}`);
    }
    assert.equal(limitProblem('modDur', { min: 0, max: 50 }), null, '50 years is taken');
    assert.equal(limitProblem('portCost', { min: 0, max: 1000 }), null, '1000 bps is taken');
    const { store } = storeWith();
    const before = store.get().ipsAdjust;
    store.dispatch({ type: 'ips-limit', key: 'modDur', band: { min: 0, max: 1e21 } });
    store.dispatch({ type: 'ips-limit', key: 'portCost', band: { min: 0, max: 1e21 } });
    assert.equal(store.get().ipsAdjust, before, 'the store takes neither');
    assert.doesNotThrow(() => vmOf(store));
    const bad = (edit: (f: any) => void, re: RegExp) => { const f = clone(); edit(f); assert.throws(() => parseModelPortfolios(f), re); };
    bad((f) => { f.profiles[1].limits.modDur = '0-1000000000000000000000'; }, /limit modDur "0-1000000000000000000000": a duration above 50 years/);
    bad((f) => { f.profiles[1].limits.modDur = '0-51'; }, /limit modDur "0-51": a duration above 50 years/);
    bad((f) => { f.profiles[1].limits.portCost = 'Max 1000000000000000000000 bps'; }, /limit portCost "Max 1000000000000000000000 bps": a cost ceiling above 1000 bps/);
    bad((f) => { f.profiles[1].limits.portCost = 'Max 1001 bps'; }, /a cost ceiling above 1000 bps/);
  });

  test('a cost ceiling below 1 basis point is refused, as an override and in the file', () => {
    assert.match(limitProblem('portCost', { min: 0, max: 0 }) ?? 'taken', /a cost ceiling below 1 basis point/);
    assert.equal(limitProblem('portCost', { min: 0, max: 1 }), null, '1 bps is taken');
    const { store } = storeWith();
    const before = store.get().ipsAdjust;
    store.dispatch({ type: 'ips-limit', key: 'portCost', band: { min: 0, max: 0 } });
    assert.equal(store.get().ipsAdjust, before);
    const f = clone(); f.profiles[0].limits.portCost = 'Max 0 bps';
    assert.throws(() => parseModelPortfolios(f), /limit portCost "Max 0 bps": a cost ceiling below 1 basis point/);
  });

  test('no accepted value makes the IPS section or slide C-12 throw', async () => {
    // every accepted edge of every row: zero, the smallest step, a long fraction, just under and at the ceiling
    const tops: Record<string, number> = { pct: 100, yrs: 50, bps: 1000 };
    const accepted: Array<[IpsKey, { min: number; max: number }]> = [];
    for (const row of IPS_ROWS) {
      const k = row[4], u = row[5], top = tops[u]!;
      const cands = u === 'bps'
        ? [1, 2, 999, 1000].map((max) => ({ min: 0, max }))
        : [[0, 0], [0, 1e-9], [1e-9, 1e-9], [0, 0.00005], [1 / 3, 2 / 3], [0, top - 1e-9], [top - 1e-9, top], [top, top], [0, top], [12.345678, 12.3456789]].map(([min, max]) => ({ min: min!, max: max! }));
      for (const b of cands) { assert.equal(limitProblem(k, b), null, `${k} ${b.min}-${b.max} should be taken`); accepted.push([k, b]); }
    }
    const IpsBlock = (await loadTsx(FILE))['IpsBlock'] as (p: unknown) => unknown;
    const { store } = storeWith();
    const st = store.get();
    const vmWith = (limits: IpsOverrides['limits'], profile: number) => ipsVMOf({ review: st.review!, lookthrough: st.lookthrough.result, choice: st.cost, erTable: TABLE, profile, overrides: { limits, categories: {} } });
    for (const p of [0, 1, 2]) for (const [k, b] of accepted) assert.doesNotThrow(() => vmWith({ [k]: b }, p), `${k} ${b.min}-${b.max} on ${p}`);
    // all rows at once at each edge, drawn on screen and on C-12
    const edges = [(t: number) => ({ min: 0, max: t }), (t: number) => ({ min: t, max: t }), (t: number) => ({ min: 0, max: t - 1e-9 })];
    for (const e of edges) {
      const limits = Object.fromEntries(IPS_ROWS.map((r) => [r[4], r[5] === 'bps' ? { min: 0, max: 1000 } : e(tops[r[5]]!)])) as IpsOverrides['limits'];
      const vm = vmWith(limits, 1);
      assert.doesNotThrow(() => render(IpsBlock({ vm, on: { profile: () => {}, plan: () => {} } })));
      const { inv } = await deckOf((pptx) => renderC12(pptx, vm, { logo: null, measure: cambria, previewMarker: null }));
      assert.ok(inv.slides.length >= 1);
    }
  });
});

describe('CR-0025: the resolved profile', () => {
  test('no override: the profile itself; an override: the analyst\'s own beside the profile\'s; equal to the profile: no change', () => {
    const plain = resolveIps(BALANCED);
    assert.deepEqual([plain.name, plain.label, plain.adjusted, plain.limits.effEq.band, plain.limits.effEq.own], ['Balanced', 'Balanced', false, '40-60%', false]);
    const r = resolveIps(BALANCED, { limits: { effEq: { min: 30, max: 50 } }, categories: { 'debt-liquid': { target: 20, min: 10, max: 30 } } });
    assert.deepEqual([r.limits.effEq.band, r.limits.effEq.profileBand, r.limits.effEq.own, r.limits.effEq.min, r.limits.effEq.max], ['30-50%', '40-60%', true, 30, 50]);
    assert.equal(r.label, 'Balanced profile, adjusted by the analyst');
    assert.deepEqual(r.changes, ['Equity 40-60% to 30-50%', 'Debt: overnight, liquid, money market and ultra short not set to 20% (10% to 30%)']);
    assert.equal(resolveIps(BALANCED, { limits: { effEq: { min: 40, max: 60 } }, categories: {} }).adjusted, false, 'the profile\'s own value typed again changes nothing');
    assert.equal(resolveIps(9).index, BALANCED, 'an index outside the list: the default profile');
  });

  test('every reader follows an override: an IPS row flips, the cost ceiling flips, reset brings the profile back', () => {
    const { store } = storeWith();
    assert.deepEqual([rowOf(vmOf(store), 'snScheme').status, rowOf(vmOf(store), 'snScheme').state], ['+20.00%', 'breach']);
    store.dispatch({ type: 'ips-limit', key: 'snScheme', band: { min: 0, max: 35 } });
    let vm = vmOf(store);
    assert.deepEqual([rowOf(vm, 'snScheme').band, rowOf(vm, 'snScheme').profileBand, rowOf(vm, 'snScheme').own, rowOf(vm, 'snScheme').status], ['0-35%', '0-10%', true, 'Within']);
    assert.equal(vm.header, 'PARTICULARS FOR IPS NORM: BALANCED PROFILE, ADJUSTED BY THE ANALYST (MIN TO MAX ALLOCATION RANGE)');
    // the cost ceiling: the row's actual against the analyst's ceiling, one below it and one above it
    const bps = Math.round(parseFloat(rowOf(vm, 'portCost').actual));
    assert.ok(bps > 1, `the book's cost ${bps} bps`);
    store.dispatch({ type: 'ips-limit', key: 'portCost', band: { min: 0, max: bps + 5 } });
    assert.equal(rowOf(vmOf(store), 'portCost').status, 'Within');
    store.dispatch({ type: 'ips-limit', key: 'portCost', band: { min: 0, max: bps - 1 } });
    assert.match(rowOf(vmOf(store), 'portCost').status, /^\+\d+\.\d\d bps$/);
    assert.equal(rowOf(vmOf(store), 'portCost').band, `Max ${bps - 1} bps`);
    // a value that cannot be taken changes nothing
    const before = store.get().ipsAdjust;
    store.dispatch({ type: 'ips-limit', key: 'effEq', band: { min: 70, max: 20 } });
    store.dispatch({ type: 'ips-limit', key: 'portCost', band: { min: 0, max: 12.5 } });
    store.dispatch({ type: 'ips-category', id: 'debt-liquid', value: { target: 120, min: null, max: null } });
    assert.equal(store.get().ipsAdjust, before);
    // reset one row, then everything
    store.dispatch({ type: 'ips-limit', key: 'snScheme', band: null });
    assert.equal(rowOf(vmOf(store), 'snScheme').status, '+20.00%');
    store.dispatch({ type: 'ips-reset' });
    vm = vmOf(store);
    assert.deepEqual([vm.label, vm.resolved.adjusted, rowOf(vm, 'portCost').band], ['Balanced', false, 'Max 75 bps']);
  });

  test('W-220 (D261): a change of profile resets every value of the analyst\'s, says which on screen and in the Audit Log', async () => {
    const { store } = storeWith();
    store.dispatch({ type: 'ips-limit', key: 'snScheme', band: { min: 0, max: 35 } });
    store.dispatch({ type: 'ips-category', id: 'debt-liquid', value: { target: 20, min: null, max: null } });
    // V-204 F4: a value equal to the new profile's band is reset too, never carried hidden to a third profile
    store.dispatch({ type: 'ips-limit', key: 'effEq', band: { min: 80, max: 100 } });
    store.dispatch({ type: 'ips-profile', profile: 2 });
    const st = store.get();
    assert.equal(st.ipsProfile, 2);
    assert.deepEqual([Object.keys(st.ipsAdjust.overrides.limits), Object.keys(st.ipsAdjust.overrides.categories)], [[], []], 'every value gone');
    const notice = st.ipsAdjust.notice!;
    assert.equal(notice, "Changing the profile from Balanced to Growth reset the analyst's own values: Equity 80-100%; Single Scheme exposure 0-35%; Debt: overnight, liquid, money market and ultra short 20%.");
    const IpsBlock = (await loadTsx(FILE))['IpsBlock'] as (p: unknown) => unknown;
    const screen = render(IpsBlock({ vm: vmOf(store), notice, on: { profile: () => {}, plan: () => {} } }));
    assert.ok(screen.text.includes(notice), 'the one line on screen');
    // the Audit Log: the reset, and no "adjusted" entry (nothing is adjusted now)
    const audit = ipsAuditOf(st);
    assert.deepEqual(audit.map((e) => e.summary), ["IPS: the profile changed from Balanced to Growth; the analyst's own values were reset."]);
    assert.deepEqual(audit[0]!.detail, { field: 'ips-profile', from: 'balanced', to: 'growth', count: 3, reset: 'Equity 80-100%; Single Scheme exposure 0-35%; Debt: overnight, liquid, money market and ultra short 20%' });
    // byte-identical to a fresh load put on Growth: the view-model and slide C-12
    const fresh = storeWith().store;
    fresh.dispatch({ type: 'ips-profile', profile: 2 });
    assert.equal(JSON.stringify(vmOf(store)), JSON.stringify(vmOf(fresh)));
    const c12 = async (s: Store) => { const { inv } = await deckOf((pptx) => renderC12(pptx, vmOf(s), { logo: null, measure: cambria, previewMarker: null })); return inv.slides.map((x) => x.xml).join(''); };
    assert.equal(await c12(store), await c12(fresh));
    // the next change of the analyst's clears the line; a change of profile with nothing set resets nothing and says nothing
    store.dispatch({ type: 'ips-limit', key: 'snScheme', band: { min: 0, max: 25 } });
    assert.equal(store.get().ipsAdjust.notice, null);
    fresh.dispatch({ type: 'ips-profile', profile: 0 });
    assert.equal(fresh.get().ipsAdjust.notice, null);
    assert.deepEqual(ipsAuditOf(fresh.get()), []);
  });

  // W-241 (V-204 follow-up): a value equal to the former profile's band is reset with the others but not listed. It was never
  // the analyst's own on screen: no mark, no "adjusted" header, not on slide C-12, not in the Audit Log. Listing it would
  // name a change nobody saw and that the reset does not make; the line lists exactly what the screen showed as changed.
  test('W-241: a value equal to the former profile\'s band is cleared by the change of profile but not listed, and why', () => {
    const { store } = storeWith();
    store.dispatch({ type: 'ips-limit', key: 'effEq', band: { min: 40, max: 60 } }); // Balanced's own band
    store.dispatch({ type: 'ips-limit', key: 'snScheme', band: { min: 0, max: 35 } });
    const vm = vmOf(store);
    assert.deepEqual(vm.rows.filter((r) => r.own).map((r) => r.key), ['snScheme'], 'the equal value shows as the profile\'s');
    assert.deepEqual(vm.resolved.changes, ['Single Scheme exposure 0-10% to 0-35%']);
    store.dispatch({ type: 'ips-profile', profile: 2 });
    const st = store.get();
    assert.equal(st.ipsAdjust.overrides, NO_IPS_OVERRIDES, 'both are cleared');
    assert.equal(st.ipsAdjust.notice, "Changing the profile from Balanced to Growth reset the analyst's own values: Single Scheme exposure 0-35%.");
    assert.deepEqual(ipsAuditOf(st)[0]!.detail, { field: 'ips-profile', from: 'balanced', to: 'growth', count: 1, reset: 'Single Scheme exposure 0-35%' });
    // the equal value alone: cleared, and nothing to say
    const only = storeWith().store;
    only.dispatch({ type: 'ips-limit', key: 'effEq', band: { min: 40, max: 60 } });
    only.dispatch({ type: 'ips-profile', profile: 0 });
    assert.deepEqual([only.get().ipsAdjust.overrides, only.get().ipsAdjust.notice, ipsAuditOf(only.get())], [NO_IPS_OVERRIDES, null, []]);
  });

  test('a new family (KI-001) and Remove reset the profile and every value of the analyst\'s', () => {
    const { store } = storeWith();
    store.dispatch({ type: 'ips-profile', profile: 0 });
    store.dispatch({ type: 'ips-limit', key: 'effEq', band: { min: 10, max: 30 } });
    store.dispatch({ type: 'ips-category', id: 'hybrid', value: { target: 10, min: null, max: null } });
    store.dispatch({ type: 'file-picked', fileName: 'next.xlsx', bytes: baseWith(IPS_BOOK as never) });
    assert.deepEqual([store.get().ipsProfile, store.get().ipsAdjust], [null, NO_IPS_ADJUST]);
    store.dispatch({ type: 'accept' });
    acknowledgeAllCatalogue(store);
    store.dispatch({ type: 'ips-limit', key: 'effEq', band: { min: 10, max: 30 } });
    store.dispatch({ type: 'remove' });
    assert.equal(store.get().ipsAdjust, NO_IPS_ADJUST);
  });
});

describe('CR-0025: the deck and the workbook say it', () => {
  test('CR-0068: slide C-12\'s footnote names the changed bands, the ones that carry the mark; the screen\'s note names a changed category target too', () => {
    const limits = { snScheme: { min: 0, max: 35 }, effEq: { min: 30, max: 50 } }, categories = { 'debt-liquid': { target: 20, min: 10, max: 30 } };
    const target = 'Debt: overnight, liquid, money market and ultra short not set to 20% (10% to 30%)';
    const said = (o: Parameters<typeof resolveIps>[1]): Array<string | null> => { const r = resolveIps(BALANCED, o); return [adjustedSlideSentence(r), adjustedSentence(r)]; };
    assert.deepEqual(said({ limits, categories }), [
      'A band marked a is the analyst\'s own: Equity 40-60% to 30-50%; Single Scheme exposure 0-10% to 0-35%.',
      `Balanced profile, adjusted by the analyst. Changed by the analyst: Equity 40-60% to 30-50%; Single Scheme exposure 0-10% to 0-35%; ${target}.`,
    ]);
    assert.deepEqual(said({ limits: {}, categories }), [null, `Balanced profile, adjusted by the analyst. Changed by the analyst: ${target}.`], 'no band carries the mark');
    assert.deepEqual(said({ limits: {}, categories: {} }), [null, null]);
  });

  test('slide C-12, only category targets changed (V-278): one sentence of the footnote says what; beside a changed band, or with nothing changed, none', async () => {
    const said = (o: Parameters<typeof resolveIps>[1]): string | null => targetSlideSentence(resolveIps(BALANCED, o));
    const at = (target: number, min: number | null = null, max: number | null = null) => ({ target, min, max });
    assert.equal(said({ limits: {}, categories: { 'equity-large-cap': at(20, 15, 25) } }), 'Changed by the analyst: the category target for large cap funds, now 20% (15% to 25%).');
    assert.equal(said({ limits: {}, categories: { pms: at(5) } }), 'Changed by the analyst: the category target for PMS, now 5%.');
    // the longest name: in full while the footnote has room for the amounts and the government's line beside it, else without the two words (W-320)
    assert.equal(said({ limits: {}, categories: { 'debt-short': at(20) } }), 'Changed by the analyst: the category target for low and short duration, floater, corporate bond, banking and PSU, credit risk funds, now 20%.');
    assert.equal(said({ limits: {}, categories: { 'debt-short': at(12.5, 10.25, 17.75) } }), 'Changed by the analyst: the target for low and short duration, floater, corporate bond, banking and PSU, credit risk, now 12.5% (10.25% to 17.75%).');
    assert.equal(said({ limits: {}, categories: { 'equity-large-cap': at(20), 'debt-gilt': at(10), 'equity-fof': at(5), hybrid: at(5) } }), 'Changed by the analyst: 4 category targets (equity, debt, other classes).');
    assert.deepEqual([said({ limits: { snScheme: { min: 0, max: 35 } }, categories: { pms: at(5) } }), said({ limits: {}, categories: {} })], [null, null]);
    const { store } = storeWith();
    store.dispatch({ type: 'ips-category', id: 'equity-large-cap', value: at(20, 15, 25) });
    const { inv } = await deckOf((pptx) => renderC12(pptx, vmOf(store), { logo: null, measure: cambria, previewMarker: null })), text = inv.slides[0]!.shapes.map((x) => x.text ?? '').join('\n');
    assert.ok(text.includes('ADJUSTED BY THE ANALYST') && text.includes('Changed by the analyst: the category target for large cap funds, now 20% (15% to 25%).'), text);
  });

  test('slide C-12: the title says "Balanced profile, adjusted by the analyst" and the footnote names the changed band', async () => {
    const { store } = storeWith();
    store.dispatch({ type: 'ips-limit', key: 'snScheme', band: { min: 0, max: 35 } });
    const st = store.get();
    const inp = { ...deckInputsOf(st)!, irrReturns: null, cost: { choice: st.cost, erTable: TABLE } };
    assert.equal(inp.ipsOverrides, st.ipsAdjust.overrides);
    const lib = loadPptxGenJS();
    const deck = await buildScreenDeck(inp, { scope: 'section', sectionId: 'portfolio-overview', include: ['C-12'] }, { logo: null, now: () => '2026-12-21T00:00:00.000Z' }, lib);
    assert.equal(deck.kind, 'deck');
    if (deck.kind !== 'deck') return;
    const pages = (await slideInventory(deck.bytes, lib.JSZip)).slides.filter((x) => x.tables.some((t) => t.name === C12_NAMES.table));
    const text = pages[0]!.shapes.map((x) => x.text ?? '').join('\n');
    assert.ok(text.includes('IPS PROFILE COMPLIANCE: BALANCED PROFILE, ADJUSTED BY THE ANALYST'), text);
    assert.ok(text.includes('A band marked a is the analyst\'s own: Single Scheme exposure 0-10% to 0-35%.'), text);
    // W-220: the changed band's cell carries the mark "a" in superscript, as the house marks are; no other cell does
    const rows = pages.flatMap((p) => p.tables.find((t) => t.name === C12_NAMES.table)!.rows);
    // CR-0024 (main): the row's Particulars name the scheme it reads after the row's name
    const scheme = rows.find((r) => r.cells[2]?.text?.startsWith('Single Scheme exposure'))!;
    assert.deepEqual(scheme.cells.slice(3).map((c) => c.text), ['0-35%a', '30.00%', 'Within']);
    const markRuns = rows.flatMap((r) => r.cells.flatMap((c) => c.runs.filter((x) => x.superscript).map((x) => x.text)));
    assert.deepEqual(markRuns, ['a'], 'one superscript mark, on the changed band');
    // unchanged: no mark, and the footnote does not name one
    const plain = vmOf(storeWith().store);
    assert.ok(plain.rows.every((r) => !c12Texts(r)[3]!.endsWith('a')) && !plain.slide.notes.some((n) => n.includes('marked a')));
  });

  test('the Audit Log of the workbook (and the deck\'s audit) lists what was changed; none when nothing was', async () => {
    const { store, w } = storeWith();
    assert.deepEqual(ipsAuditOf(store.get()), []);
    store.dispatch({ type: 'ips-limit', key: 'effEq', band: { min: 30, max: 50 } });
    store.dispatch({ type: 'ips-category', id: 'debt-liquid', value: { target: 20, min: null, max: null } });
    const [e] = ipsAuditOf(store.get());
    assert.equal(e!.summary, 'IPS: Balanced profile, adjusted by the analyst.');
    assert.deepEqual(e!.detail, { field: 'ips-profile', profile: 'balanced', count: 2, changes: 'Equity 40-60% to 30-50%; Debt: overnight, liquid, money market and ultra short not set to 20%' });
    store.dispatch({ type: 'as-on', day: ymdToDay(2026, 11, 30) });
    await store.exportWorkbook();
    const rows = sheetTable(sheetByName(readXlsx(w.last.xlsx!.bytes), 'Audit Log')).map((r) => r.map(String).join(' | '));
    assert.equal(rows.filter((r) => r.includes('IPS: Balanced profile, adjusted by the analyst.') && r.includes('Equity 40-60% to 30-50%')).length, 1, rows.join('\n'));
  });
});

describe('CR-0025: the category allocation against the model', () => {
  test('not loaded: one line, no table; the screen shows it', async () => {
    const { store } = storeWith();
    const vm = vmOf(store);
    assert.deepEqual([vm.allocation!.shown, vm.allocation!.line], [false, "Model allocation not loaded for the Balanced profile: the owner's model portfolio has not been entered yet."]);
    const IpsBlock = (await loadTsx(FILE))['IpsBlock'] as (p: unknown) => unknown;
    const r = render(IpsBlock({ vm, on: { profile: () => {}, plan: () => {} } }));
    assert.ok(r.text.includes('Model allocation not loaded for the Balanced profile'));
    assert.ok(r.text.includes('Adjust the Balanced profile for this family'));
  });

  test('actual against target and range, in basis points and money (hand-worked)', () => {
    const { store } = storeWith();
    const st = store.get();
    const a = categoryActuals(st.review!.holdings, st.review!.totals);
    assert.deepEqual([a.totalCr, a.byRow['equity-large-cap'], a.byRow['debt-liquid'], a.byRow['equity-direct'], a.byRow.aif, a.unplaced], [10, 3, 2.5, 0.6, 0.4, []]);
    // a loaded model: 5% on every row but cash; liquid 20% in 10% to 22%, large cap 35% in 30% to 40%
    const base = resolveIps(BALANCED, NO_IPS_OVERRIDES);
    const value = (id: string) => (id === 'debt-liquid' ? { target: 20, min: 10, max: 22 } : id === 'equity-large-cap' ? { target: 35, min: 30, max: 40 } : { target: id === 'cash' ? 0 : 2.5, min: null, max: null });
    const loaded: ResolvedIps = { ...base, profileAllocationLoaded: true, anyTarget: true, categories: base.categories.map((c) => ({ ...c, value: value(c.id), profileValue: value(c.id) })) };
    const vm = buildAllocationVM(loaded, a, 'crore');
    const row = (id: string) => vm.rows.find((x) => x.id === id)!;
    assert.deepEqual([row('debt-liquid').actual, row('debt-liquid').target, row('debt-liquid').range, row('debt-liquid').diffBps, row('debt-liquid').diffMoney, row('debt-liquid').state], ['25.00%', '20%', '10% to 22%', '+500', '0.50', 'breach']);
    assert.deepEqual([row('equity-large-cap').actual, row('equity-large-cap').diffBps, row('equity-large-cap').diffMoney, row('equity-large-cap').state], ['30.00%', '-500', '-0.50', 'within']);
    assert.deepEqual([row('cash').actual, row('cash').why], ['—', 'not measured: the base file has no cash class']);
    assert.equal(row('pms').state, 'none', 'no range, no status');
    assert.ok(!vm.notes.some((n) => n.startsWith('The targets add to')), 'the model adds to 100');
    assert.equal(buildAllocationVM(loaded, a, 'lakh').rows.find((x) => x.id === 'debt-liquid')!.diffMoney, '50.00');
  });

  test('W-258 (KI-550\'s rule): the actual against its range at four decimals, printed on the verdict\'s side', () => {
    const base = resolveIps(BALANCED, NO_IPS_OVERRIDES);
    const { store } = storeWith();
    const a0 = categoryActuals(store.get().review!.holdings, store.get().review!.totals);
    const at = (pct: number, min: number | null, max: number | null): [string, string] => {
      const value = (id: string) => ({ target: id === 'debt-liquid' ? 10 : 5, min: id === 'debt-liquid' ? min : null, max: id === 'debt-liquid' ? max : null });
      const loaded: ResolvedIps = { ...base, profileAllocationLoaded: true, anyTarget: true, categories: base.categories.map((c) => ({ ...c, value: value(c.id), profileValue: value(c.id) })) };
      const vm = buildAllocationVM(loaded, { ...a0, totalCr: 100, byRow: { ...a0.byRow, 'debt-liquid': pct } }, 'crore');
      const r = vm.rows.find((x) => x.id === 'debt-liquid')!;
      return [r.actual, r.state];
    };
    for (const [pct, min, max, actual, state] of [
      [10, 0, 10, '10.00%', 'within'], [10.00004, 0, 10, '10.00%', 'within'], [10.0001, 0, 10, '10.0001%', 'breach'], [10.004, 0, 10, '10.0040%', 'breach'], [10.006, 0, 10, '10.01%', 'breach'],
      [4.996, 5, null, '4.9960%', 'breach'], [4.99996, 5, null, '5.00%', 'within'], [4.99, 5, null, '4.99%', 'breach'], [80, 5, null, '80.00%', 'within'], [0, null, 10, '0.00%', 'within'],
      [10.004, null, null, '10.00%', 'none'],
    ] as const) assert.deepEqual(at(pct, min, max), [actual, state], `${pct} against ${min} to ${max}`);
  });

  test('the analyst\'s own targets on a profile with none loaded: the table shows them, marked, with the profile\'s "not set"', () => {
    const { store } = storeWith();
    store.dispatch({ type: 'ips-category', id: 'debt-liquid', value: { target: 20, min: null, max: null } });
    const a = vmOf(store).allocation!;
    const row = a.rows.find((x) => x.id === 'debt-liquid')!;
    assert.deepEqual([a.shown, row.own, row.profileTarget, row.diffBps], [true, true, 'not set', '+500']);
    assert.ok(a.notes[0]!.endsWith("The targets shown are the analyst's own."));
    assert.equal(a.rows.find((x) => x.id === 'hybrid')!.target, '—');
  });
});

describe('W-258: a percent band the analyst types with many decimals', () => {
  const vmFor = (share: number, min: number, max: number) => {
    const r = resolveIps(BALANCED, { limits: { effEq: { min, max } }, categories: {} }).limits.effEq;
    return { band: r.band, actual: ipsActualText(share / 100, 'pct', r.band), status: ipsStatusText(share / 100, r.band, 'pct'), cio: aboveIpsMax(share, r.max) };
  };
  test('the band reads at four decimals on every page, and the verdict is on the band as printed', () => {
    assert.deepEqual(vmFor(33.33333, 33.33333, 60), { band: '33.3333-60%', actual: '33.3333%', status: 'Within', cio: false });
    assert.deepEqual(vmFor(33.33338, 0, 33.33336), { band: '0-33.3334%', actual: '33.33%', status: 'Within', cio: false });
    assert.deepEqual(vmFor(33.3336, 0, 33.33336), { band: '0-33.3334%', actual: '33.3336%', status: '+0.0002%', cio: true });
    assert.deepEqual(vmFor(33.336, 0, 33.3366), { band: '0-33.3366%', actual: '33.3360%', status: 'Within', cio: false }, 'inside, and never printed above the edge');
  });
  test('around every edge of up to seven decimals: no nil distance outside, no figure across the printed edge', () => {
    let n = 0;
    for (const edge of [1 / 3, 33.33333, 33.33336, 33.33335, 12.3456789, 7.1234, 7.125, 66.66666, 99.99999]) for (let j = -900; j <= 900; j++) {
      const share = edge + j * 0.00001;
      for (const [min, max] of [[0, edge], [edge, 100]] as const) {
        const { band, actual, status, cio } = vmFor(share, min, max);
        const e = parseIpsRange(band)!, a = Number(actual.slice(0, -1));
        n++;
        if (status === 'Within') { assert.ok(a >= e.min && a <= e.max, `${share} ${band} ${actual} ${status}`); assert.equal(cio, false); continue; }
        assert.ok(a < e.min || a > e.max, `${share} ${band} ${actual} ${status}`);
        assert.notEqual(Number(status!.slice(0, -1)), 0, `${share} ${band} ${status}`);
        assert.equal(cio, a > e.max);
      }
    }
    assert.equal(n, 32418);
  });
  test('a category\'s range reads and is judged at four decimals too', () => {
    const r = resolveIps(BALANCED, { limits: {}, categories: { 'debt-liquid': { target: 20, min: 1 / 3, max: 33.33336 } } });
    assert.deepEqual(r.categories.find((c) => c.id === 'debt-liquid')!.value, { target: 20, min: 0.3333, max: 33.3334 });
  });
  test('the change is named as the band reads, and a band that reads as the profile\'s own is no change', () => {
    const r = resolveIps(BALANCED, { limits: { effEq: { min: 1 / 3, max: 60 } }, categories: {} });
    assert.deepEqual(r.changes, ['Equity 40-60% to 0.3333-60%']);
    assert.equal(resolveIps(BALANCED, { limits: { effEq: { min: 40.00000001, max: 60 } }, categories: {} }).adjusted, false);
  });
});
