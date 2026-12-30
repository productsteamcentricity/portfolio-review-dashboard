// covers: E-51 U-17
// CR-0068 (item 4): the IPS table's REITs/InvITs row is the holdings of that class (D268 A), while Debt Analytics lists the REITs and
// InvITs the debt funds hold. Both are right; the table's notes and C-12's footnote say on what basis they differ, only where
// the look-through lists one. Made-up holdings; the funds are public names of the committed reference data.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { deckInputsOf } from '../../../app/src/ui/store.ts';
import { ipsVMOf, namesReit, REIT_NOTE, type IpsVM } from '../../../app/src/views/ips-vm.ts';
import { IPS_PROFILES } from '../../../app/src/engine/ips.ts';
import { renderC12 } from '../../../app/src/exports/pptx/components/C-12-ips-compliance.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { smallBook, type DeckBook } from '../../fixtures/deck-books.ts';
import { storeOf } from '../../helpers/deck-books-run.ts';
import { nodeWiring } from '../../helpers/node-wiring.ts';
import { deckOf } from './sheet-deck.ts';

const read = (b: DeckBook): { vm: IpsVM; reits: number } => {
  const store = storeOf(b, nodeWiring() as never), st = store.get();
  assert.ok(deckInputsOf(st, 'compute'), 'the look-through is computed');
  const lookthrough = st.lookthrough.result!, family = lookthrough.scopes.find((s) => s.basis.scope.kind === 'family')!;
  const reits = family.debt.issuers.lines.reduce((t, l) => t + (namesReit(l.label) && l.pct.kind === 'value' ? l.pct.v : 0), 0);
  return { vm: ipsVMOf({ review: st.review!, lookthrough, choice: st.cost, erTable: null, profile: IPS_PROFILES.indexOf('Balanced') }), reits };
};
const actual = (vm: IpsVM): string => vm.rows.find((r) => r.key === 'reit')!.actual;
const footOf = async (vm: IpsVM): Promise<string> => (await deckOf((pptx) => renderC12(pptx, vm, { logo: null, measure: cambria, previewMarker: null }))).result.footnotes[0]!;

describe('CR-0068: the REITs/InvITs row beside the REITs of the debt funds', () => {
  test('debt funds that hold a REIT, none held as such: 0.00% on the row, and the note says where they count', async () => {
    const { vm, reits } = read(smallBook());
    assert.equal(actual(vm), '0.00%');
    assert.ok(reits > 0, 'the debt look-through lists one');
    assert.ok(vm.notes.includes(REIT_NOTE));
    assert.ok((await footOf(vm)).includes(REIT_NOTE), await footOf(vm));
  });

  test('a REIT held as such is the row, whatever the funds hold: 5 of 65 Lakh', () => {
    const b = smallBook();
    b.book.push({ ...b.book[0]!, name: 'Sample Office Parks REIT', cat: 'REITs and InvITs', asset: 'REITs/InvITs', product: 'REITs and InvITs', amc: '', folio: 'RT-1', invested: 400_000, mv: 500_000 });
    const { vm, reits } = read(b);
    assert.equal(actual(vm), '7.69%');
    assert.ok(reits > 0 && vm.notes.includes(REIT_NOTE));
  });

  test('no REIT among the issuers: no word of it', async () => {
    const b = smallBook();
    b.book = b.book.filter((r) => r.asset === 'Equity');
    const { vm, reits } = read(b);
    assert.deepEqual([reits, vm.reitNote, vm.notes.includes(REIT_NOTE)], [0, undefined, false]);
    assert.ok(!(await footOf(vm)).includes('REIT'));
  });

  test('a REIT or an InvIT by its name; a securitisation trust, a bank and a fund are none', () => {
    for (const s of ['Sample Office Parks REIT', 'Sample India Real Estate Trust REIT', 'Sample InvIT Fund', 'NDR INVIT Trust', 'Sample Realty Trust', 'Sample Infra Trust', 'Sample Infrastructure Trust', 'Sample Infra Investment Trust', 'SAMPLE Infrastructure Investment Trust.', 'Sample Highways Trust']) assert.ok(namesReit(s), s);
    for (const s of ['Sample Securitisation Trust', 'Sample Trust', 'Sample Infrastructure Finance Ltd.', 'Sample Reity Ltd.', 'Government of India', 'Treasury Bills', 'National Highways Authority Of India']) assert.ok(!namesReit(s), s);
  });
});
