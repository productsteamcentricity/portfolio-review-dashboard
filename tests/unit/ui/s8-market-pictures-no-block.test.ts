// covers: U-14 BR-3.8
// W-183: section 8 on a page that carries no Market Update slides (the block is read once a page, hence a file of its own).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { page, pic, png, reviewedStore, screen } from '../../helpers/market-pictures.ts';
import { deckInputsOf } from '../../../app/src/ui/store.ts';
import { deckPlanOf } from '../../../app/src/views/deck-picker-vm.ts';
import { MARKET_NONE } from '../../../app/src/views/market-update.ts';

page.block = null;
const A = pic('a.png', png(160, 90));

test('a page that carries no slides for the month still takes pictures, as the live page', async () => {
  const { store } = reviewedStore();
  const draw = await screen(store);
  const c04 = () => deckPlanOf(deckInputsOf(store.get())!).manifest.slides.find((s) => s.id === 'C-04')!;
  assert.ok(draw().text.includes(MARKET_NONE) && draw().el('market-pictures-file'));
  assert.equal(c04().reason, MARKET_NONE);
  store.dispatch({ type: 'market-pictures', pictures: [A] });
  assert.ok(draw().el('market-pictures-back'));
  assert.equal(c04().dataPresent, true);
  (draw().label('Remove picture 1').props['onClick'] as () => void)();
  assert.equal(draw().said, '“a.png” is removed. No picture is in use.', 'it does not speak of slides the page has not');
  assert.equal(c04().reason, MARKET_NONE);
});
