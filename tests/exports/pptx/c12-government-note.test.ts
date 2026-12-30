// covers: E-51 U-17 KI-577
// CR-0068 (item 3, D474): government paper counts toward the limit for one issuer (the owner's ruling of 27 Dec 2026), so the Single
// Issuer row of the IPS table can be above its limit by the Government of India or Treasury Bills. C-12's footnote and the notes of the
// screen's table then say how to read it, on one line; beside a company's breach not a word, for it would seem to excuse it.
// Made-up holdings and shares.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { deckInputsOf } from '../../../app/src/ui/store.ts';
import type { ReviewLookthrough } from '../../../app/src/model/lookthrough.ts';
import { buildSeries } from '../../../app/src/engine/lookthrough/others-rule.ts';
import { IPS_PROFILES } from '../../../app/src/engine/ips.ts';
import { NO_IPS_OVERRIDES, type IpsOverrides } from '../../../app/src/engine/ips-profiles.ts';
import { governmentNote, HYBRID_SPLIT_NOTE, ipsVMOf, RATING_NOTE, REIT_NOTE, type IpsVM } from '../../../app/src/views/ips-vm.ts';
import { C12_RANGE_NOTE, renderC12 } from '../../../app/src/exports/pptx/components/C-12-ips-compliance.ts';
import { NA_NOTE } from '../../../app/src/exports/pptx/client-table.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { smallBook } from '../../fixtures/deck-books.ts';
import { storeOf } from '../../helpers/deck-books-run.ts';
import { nodeWiring } from '../../helpers/node-wiring.ts';
import { assertContentArea, assertLint, deckOf } from './sheet-deck.ts';

const st = (() => { const s = storeOf(smallBook(), nodeWiring() as never).get(); assert.ok(deckInputsOf(s, 'compute')); return s; })();
const result = st.lookthrough.result!;
/** The Balanced table (one issuer: 0 to 15%) of a debt of 1 Crore with these issuers, percent. */
const vmOf = (issuers: ReadonlyArray<readonly [string, number]>, overrides: IpsOverrides = NO_IPS_OVERRIDES): IpsVM => {
  const lookthrough = { ...result, scopes: result.scopes.map((s) => (s.basis.scope.kind !== 'family' ? s : { ...s, debt: { ...s.debt, issuers: buildSeries({
    dimension: 'issuer', basis: 'debt-exposure', exposure: 1, amounts: issuers.map(([label, pct]) => ({ key: label, label, cr: pct / 100 })), rule: { kind: 'none' }, restLabel: 'Not listed', prov: { sources: [], method: 'test' },
  }) } })) } as ReviewLookthrough;
  return ipsVMOf({ review: st.review!, lookthrough, choice: st.cost, erTable: null, profile: IPS_PROFILES.indexOf('Balanced'), overrides });
};
const row = (vm: IpsVM): [string, string] => { const r = vm.rows.find((x) => x.key === 'snIssuer')!; return [r.actual, r.status]; };
const draw = (vm: IpsVM) => deckOf((pptx) => renderC12(pptx, vm, { logo: null, measure: cambria, previewMarker: null }));
const GOI = 'Single Issuer: Government of India, counted toward this limit by house rule. It is a limit to note, not a credit risk like that of a company.';

describe('CR-0068 (D474): the government above the limit for one issuer', () => {
  test('the government only: the line, on the slide and in the notes of the table; the breach and its figure stay', async () => {
    const vm = vmOf([['Government of India', 22], ['Sample Finance Ltd.', 9]]);
    assert.deepEqual(row(vm), ['22.00%', '+7.00%']);
    assert.equal(vm.governmentNote, GOI);
    assert.ok(vm.notes.includes(GOI));
    const { inv, result: r } = await draw(vm);
    assert.ok(r.footnotes[0]!.includes(GOI), r.footnotes[0]);
    assert.equal(r.pages, 1);
    assertContentArea(inv.slides[0]!); assertLint(inv.slides[0]!);
  });

  test('a company only: not a word', async () => {
    const vm = vmOf([['Sample Finance Ltd.', 22], ['Government of India', 9]]);
    assert.deepEqual([row(vm), vm.governmentNote], [['22.00%', '+7.00%'], undefined]);
    assert.ok(!(await draw(vm)).result.footnotes[0]!.includes('house rule'));
  });

  test('both: where the row is the government\'s, the line speaks of the government only; where it is the company\'s, there is none', () => {
    assert.deepEqual([24, 18].map((gov) => { const vm = vmOf([['Sample Finance Ltd.', 20], ['Government of India', gov]]); return [row(vm)[0], vm.governmentNote ?? null]; }), [['24.00%', GOI], ['20.00%', null]]);
  });

  test('Treasury Bills are the government\'s too; within the limit, at it, or under a wider one of the analyst\'s, no line', () => {
    assert.equal(vmOf([['Treasury Bills', 16], ['Government of India', 14]]).governmentNote, GOI.replace('Government of India', 'Treasury Bills'));
    assert.equal(governmentNote('Treasury Bills'), GOI.replace('Government of India', 'Treasury Bills'));
    const wide = { ...NO_IPS_OVERRIDES, limits: { snIssuer: { min: 0, max: 30 } } } as IpsOverrides;
    for (const vm of [vmOf([['Government of India', 9]]), vmOf([['Government of India', 15]]), vmOf([['Government of India', 22]], wide)]) assert.deepEqual([row(vm)[1], vm.governmentNote], ['Within', undefined], row(vm)[0]);
  });

  test('beside the notes a full book has, the two lines of the footnote hold it and every one of them', async () => {
    const arbitrage = 'Arbitrage funds counted as debt for these rows: Rs 112.05 Cr (10.00% of the portfolio).';
    const vm: IpsVM = { ...vmOf([['Government of India', 22]]), hybridSplit: true, arbitrage, ratingNote: RATING_NOTE, reitNote: REIT_NOTE };
    const foot = (await draw(vm)).result.footnotes[0]!;
    for (const s of [GOI, HYBRID_SPLIT_NOTE, C12_RANGE_NOTE, NA_NOTE, arbitrage.replace('Rs ', () => '\u20b9'), RATING_NOTE, REIT_NOTE]) assert.ok(foot.includes(s), `${s} | ${foot}`);
  });
});
