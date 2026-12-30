// covers: E-51 E-58 KI-576
// CR-0068 (item 5): a bond held directly has an issuer and no rating on file, so the issuer shares are of a larger total than the
// ratings and the issuer types (CR-0040, item 4). One issuer can so show two shares: Debt Analytics says why, in the same words on the
// screen, the slide and the sheet, and the IPS table says it of its rating rows and its Single Issuer row. No figure moves.
// Made-up holdings; the funds are public names of the committed reference data.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { deckInputsOf } from '../../../app/src/ui/store.ts';
import type { ScopeLookthrough } from '../../../app/src/model/lookthrough.ts';
import { debtVM } from '../../../app/src/views/lookthrough.ts';
import { ipsVMOf, RATING_NOTE } from '../../../app/src/views/ips-vm.ts';
import { IPS_PROFILES } from '../../../app/src/engine/ips.ts';
import { renderC12 } from '../../../app/src/exports/pptx/components/C-12-ips-compliance.ts';
import { renderC16 } from '../../../app/src/exports/pptx/components/C-16-analytics-debt.ts';
import { debtAnalyticsSheet } from '../../../app/src/exports/xlsx/sheets/debt-analytics.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { largeBook, smallBook, type DeckBook } from '../../fixtures/deck-books.ts';
import { storeOf } from '../../helpers/deck-books-run.ts';
import { nodeWiring } from '../../helpers/node-wiring.ts';
import { assertContentArea, deckOf } from './sheet-deck.ts';

const read = (b: DeckBook) => {
  const store = storeOf(b, nodeWiring() as never), st = store.get();
  assert.ok(deckInputsOf(st, 'compute'), 'the look-through is computed');
  const lookthrough = st.lookthrough.result!, family = lookthrough.scopes.find((s) => s.basis.scope.kind === 'family')! as ScopeLookthrough;
  return { family, lookthrough, vm: debtVM(family, { unit: 'crore', holdingLabel: () => 'a holding' }), ips: ipsVMOf({ review: st.review!, lookthrough, choice: st.cost, erTable: null, profile: IPS_PROFILES.indexOf('Balanced') }) };
};
const v = (x: { kind: string }): number => (x as unknown as { v: number }).v;
const c12Foot = async (vm: ReturnType<typeof read>['ips']): Promise<string> => (await deckOf((pptx) => renderC12(pptx, vm, { logo: null, measure: cambria, previewMarker: null }))).result.footnotes[0]!;

describe('CR-0068: two shares of one issuer, and the words that say why', () => {
  test('the large book: the sovereign rating is 8.19% of 20.00 Cr, its issuers 3.79% and 0.30% of 40.00 Cr: one amount, 1.64 Cr', () => {
    const d = read(largeBook()).family.debt;
    const line = (s: typeof d.issuers, label: string) => s.lines.find((l) => l.label === label)!;
    const sov = line(d.ratings, 'SOV'), goi = line(d.issuers, 'Government of India'), bills = line(d.issuers, 'Treasury Bills');
    assert.deepEqual([v(d.exposure).toFixed(2), v(d.issuerBase.exposure).toFixed(2), v(d.issuerBase.directBonds.cr).toFixed(2)], ['20.00', '40.00', '20.00']);
    assert.deepEqual([sov, goi, bills].map((l) => v(l.pct).toFixed(2)), ['8.19', '3.79', '0.30']);
    assert.deepEqual([v(sov.cr).toFixed(2), (v(goi.cr) + v(bills.cr)).toFixed(2)], ['1.64', '1.64']);
  });

  test('Debt Analytics says why, on the slide without losing another sentence, and on the sheet; the IPS table and C-12 say it of their rows', async () => {
    const { vm, ips, lookthrough } = read(largeBook());
    const why = 'The issuer shares are of a larger total, with 3 bonds held directly (20.00 Crore) that have no rating or issuer type on file.';
    assert.equal(vm.directBonds, why);
    const { inv, result } = await deckOf((pptx) => renderC16(pptx, vm, { logo: null, measure: cambria, previewMarker: null, scopeLabel: 'Family' }));
    assert.ok(result.footnotes[0]!.includes(why), result.footnotes[0]);
    assert.deepEqual(result.overflowNotes, []);
    assertContentArea(inv.slides[0]!);
    const sheet = JSON.stringify(debtAnalyticsSheet({ result: lookthrough, error: null }, () => 'a holding'));
    assert.ok(sheet.includes(why));
    assert.ok(ips.notes.includes(RATING_NOTE));
    assert.ok((await c12Foot(ips)).includes(RATING_NOTE), await c12Foot(ips));
  });

  test('one bond and no debt fund: no rating to set it beside, so no larger total is spoken of', () => {
    const b = largeBook(), bonds = b.book.filter((r) => /NCD|Bond/i.test(r.product) || /\bNCD\b/.test(r.name));
    const { vm } = read({ ...b, id: 'large', book: [b.book.find((r) => r.asset === 'Equity')!, bonds[0]!] });
    assert.match(vm.directBonds!, /^The issuer shares are of 1 bond held directly \(\d+\.\d\d Crore\) that has no rating or issuer type on file\.$/);
  });

  test('no bond held directly: not a word, on either', async () => {
    const { vm, ips } = read(smallBook());
    assert.deepEqual([vm.directBonds, ips.ratingNote, ips.notes.includes(RATING_NOTE)], [null, undefined, false]);
    assert.ok(!(await c12Foot(ips)).includes('held directly'));
  });
});
