// covers: E-51 U-17 KI-577
// CR-0068 (item 3, D474): government paper counts toward the limit for one issuer (the owner's ruling of 27 Dec 2026), so the Single
// Issuer row of the IPS table can be above its limit by the Government of India or Treasury Bills. C-12's footnote and the notes of the
// screen's table then say how to read it, on one line; beside a company's breach not a word, for it would seem to excuse it. The footnote holds
// two lines: the mark of a changed band, the amounts that are on no row (CR-0027, D268 A) and this line are never the ones that give way.
// Made-up holdings and shares.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { deckInputsOf } from '../../../app/src/ui/store.ts';
import type { ReviewLookthrough } from '../../../app/src/model/lookthrough.ts';
import { buildSeries } from '../../../app/src/engine/lookthrough/others-rule.ts';
import { IPS_PROFILES } from '../../../app/src/engine/ips.ts';
import { NO_IPS_OVERRIDES, type IpsOverrides } from '../../../app/src/engine/ips-profiles.ts';
import { arbitrageSentence, governmentNote, HYBRID_SPLIT_NOTE, ipsVMOf, RATING_NOTE, REIT_NOTE, unclassedSentence, unsplitSentence, type IpsVM } from '../../../app/src/views/ips-vm.ts';
import { C12_RANGE_NOTE, c12Sentences, renderC12 } from '../../../app/src/exports/pptx/components/C-12-ips-compliance.ts';
import { clientFootnote, deckText, NA_NOTE } from '../../../app/src/exports/pptx/client-table.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { smallBook } from '../../fixtures/deck-books.ts';
import { storeOf } from '../../helpers/deck-books-run.ts';
import { scanTexts } from '../../helpers/deck-engine-text-scan.ts';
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
const GOI = 'The Single Issuer is government paper, funds\' state loans included: a limit to note, not the credit risk of a company.';
const BILLS = 'The Single Issuer is government paper: a limit to note, not the credit risk of a company.';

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
    assert.ok(!(await draw(vm)).result.footnotes[0]!.includes('government'));
  });

  test('both: where the row is the government\'s, the line speaks of the government only; where it is the company\'s, there is none', () => {
    assert.deepEqual([24, 18].map((gov) => { const vm = vmOf([['Sample Finance Ltd.', 20], ['Government of India', gov]]); return [row(vm)[0], vm.governmentNote ?? null]; }), [['24.00%', GOI], ['20.00%', null]]);
  });

  test('Treasury Bills are the government\'s too, a line of their own that holds no state loan; within the limit, at it, or under a wider one of the analyst\'s, no line', () => {
    assert.equal(vmOf([['Treasury Bills', 16], ['Government of India', 14]]).governmentNote, BILLS);
    assert.deepEqual([governmentNote('Government of India'), governmentNote('Treasury Bills'), governmentNote('Sample Finance Ltd.')], [GOI, BILLS, null]);
    const wide = { ...NO_IPS_OVERRIDES, limits: { snIssuer: { min: 0, max: 30 } } } as IpsOverrides;
    for (const vm of [vmOf([['Government of India', 9]]), vmOf([['Government of India', 15]]), vmOf([['Government of India', 22]], wide)]) assert.deepEqual([row(vm)[1], vm.governmentNote], ['Within', undefined], row(vm)[0]);
  });

  test('the words are a client\'s: none of the marks the deck never prints', () => {
    for (const text of [GOI, BILLS, RATING_NOTE, REIT_NOTE]) assert.deepEqual(scanTexts([{ part: 'a footnote', slide: 1, c14: false, text }], []).hits, [], text);
  });
});

describe('CR-0068: what the two lines of the footnote hold', () => {
  const rupee = (s: string): string => s.replace('Rs ', () => '\u20b9');
  const amounts = { unsplit: unsplitSentence({ cr: 12.45, share: 0.0835 })!, unclassed: unclassedSentence({ cr: 10.6, share: 0.0735 })!, arbitrage: arbitrageSentence({ cr: 14.4, share: 0.0983 })! };
  /** The government above a limit the analyst has set, the band of the Single Issuer row or that of the Single Scheme row. */
  const changed = (limits: object): IpsVM => vmOf([['Government of India', 32]], { ...NO_IPS_OVERRIDES, limits } as IpsOverrides);
  const own = changed({ snIssuer: { min: 0, max: 20 } });
  const mark = c12Sentences(own)[0]!;

  test('the analyst\'s mark, an amount on no row and the government\'s line, on the slide', async () => {
    assert.equal(mark, 'A band marked a is the analyst\'s own: Single Issuer (in debt) 0-15% to 0-20%.');
    const vm: IpsVM = { ...own, unsplit: amounts.unsplit, hybridSplit: true, ratingNote: RATING_NOTE, reitNote: REIT_NOTE };
    const { inv, result: r } = await draw(vm);
    const foot = r.footnotes[0]!;
    for (const s of [mark, rupee(amounts.unsplit), GOI, HYBRID_SPLIT_NOTE]) assert.ok(foot.includes(s), `${s} | ${foot}`);
    assert.equal(r.pages, 1);
    assertContentArea(inv.slides[0]!); assertLint(inv.slides[0]!);
  });

  test('beside the notes a full book has, without a changed band, it holds every one of them', async () => {
    const vm: IpsVM = { ...vmOf([['Government of India', 22]]), hybridSplit: true, arbitrage: amounts.arbitrage, ratingNote: RATING_NOTE, reitNote: REIT_NOTE };
    const foot = (await draw(vm)).result.footnotes[0]!;
    for (const s of [rupee(amounts.arbitrage), GOI, HYBRID_SPLIT_NOTE, C12_RANGE_NOTE, NA_NOTE, RATING_NOTE, REIT_NOTE]) assert.ok(foot.includes(s), `${s} | ${foot}`);
  });

  test('whatever a book has to say, 256 ways, with no limit changed, one, the one of the longest name, two or three: the mark, the amounts and the government\'s line are never left out', () => {
    const issuer = { snIssuer: { min: 0, max: 20 } }, scheme = { snScheme: { min: 0, max: 35 } };
    const books = [vmOf([['Government of India', 32]]), own, changed({ closedEnded: { min: 0, max: 30 } }), changed({ ...issuer, ...scheme }), changed({ ...issuer, ...scheme, effEq: { min: 30, max: 50 } }),
      // no limit but a category's target, the one of the longest name: the sentence that says so is not left out either (V-278)
      vmOf([['Government of India', 32]], { limits: {}, categories: { 'debt-short': { target: 12.5, min: 10.25, max: 17.75 } } })];
    assert.deepEqual(books.map((b) => b.rows.filter((r) => r.own).length), [0, 1, 1, 2, 3, 0]);
    const full = { hybridSplit: true, ...amounts, ratingNote: RATING_NOTE, reitNote: REIT_NOTE, governmentNote: GOI } as const, keys = Object.keys(full) as Array<keyof typeof full>;
    const known = (vm: IpsVM): IpsVM => ({ ...vm, rows: vm.rows.map((r) => ({ ...r, actual: r.actual === '\u2014' ? '0.00%' : r.actual, status: r.status === '\u2014' ? 'Within' : r.status })) });
    let least = 9;
    for (const base of books) for (let ways = 0; ways < 256; ways++) {
      const marks = base.resolved.adjusted ? [deckText(c12Sentences(base)[0]!)] : [], has = keys.filter((_k, i) => ways & (1 << i));
      const off: IpsVM = { ...base, hybridSplit: false, unsplit: null, unclassed: null, arbitrage: null, governmentNote: undefined, ratingNote: undefined, reitNote: undefined };
      const vm = { ...(ways & 128 ? off : known(off)), ...Object.fromEntries(has.map((k) => [k, full[k]])) } as IpsVM;
      const said = c12Sentences(vm), { kept } = clientFootnote(said, cambria), firm = [...marks, ...has.flatMap((k) => (k in amounts ? [rupee(amounts[k as keyof typeof amounts])] : k === 'governmentNote' ? [GOI] : []))];
      assert.equal(said.length, has.length + 1 + marks.length + (ways & 128 ? 1 : 0), `every sentence is there once: ${said.join(' ')}`);
      for (const s of firm) assert.ok(kept.includes(s), `${marks.join('')} ${has.join(', ')}: left out: ${s}`);
      least = Math.min(least, kept.length - firm.length);
    }
    assert.equal(least, 0, 'and there are books where nothing else has room');
  });
});
