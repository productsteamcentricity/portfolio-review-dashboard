// CR-0035 (D285): some slides of the deck are analyst toggles, off by default. A test about one of them, or about every slide the
// deck can hold, ticks them in the picker as an analyst would; the full deck then holds them too.

import { deckInputsOf, type Store } from '../../app/src/ui/store.ts';
import { deckPlanOf } from '../../app/src/views/deck-picker-vm.ts';

/** Ticks every slide of the picker that can be ticked, on the Balanced profile when none is chosen (C-12 needs one, CR-0037). Call it after the scope and the as-on date are set: both clear the ticks. */
export function tickEverySlide(store: Store): void {
  if (store.get().ipsProfile === null) store.dispatch({ type: 'ips-profile', profile: 1 });
  const inputs = deckInputsOf(store.get(), 'compute');
  if (!inputs) return;
  for (const g of deckPlanOf(inputs).picker.groups) store.dispatch({ type: 'deck-pick-section', sectionId: g.sectionId, on: true });
}
