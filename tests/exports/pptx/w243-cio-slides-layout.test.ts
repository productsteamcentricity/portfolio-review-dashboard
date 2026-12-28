// covers: U-07 E-52 E-73 E-74
// W-243 (release/batch-4, CR-0022 with CR-0020's eight further pages): every slide of the ten CIO pages (C-44 to C-53) stands
// on the content layout "Content, dark title band", as every other content slide does: the title band, its gold rule, the
// foot band and the logo are the layout's (View > Slide Master), and no slide of these pages holds a logo of its own. The
// eight further pages are drawn by one renderer (C-46-cio-reading.ts, also for C-50 to C-53 through C-50-cio-stage3.ts).
// Read back from the full decks of the deck-scan families and the sweep parity book with every line of the eight pages ticked.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { families, fullDeckOf, type Fam } from '../../helpers/w115a-families.ts';
import { bookById } from '../../parity/both-books.ts';
import { slideInventory } from '../../helpers/slide-inventory.ts';
import { loadPptxGenJS } from '../../helpers/pptxgenjs.ts';
import { cioStage2OfState, cioStage3OfState, cioStateOf, createStore } from '../../../app/src/ui/store.ts';
import { cioStage2PageVM, STAGE2_IDS, type CioStage2 } from '../../../app/src/views/cio-stage2-vm.ts';
import { cioStage3PageVM, STAGE3_IDS, type CioStage3 } from '../../../app/src/views/cio-stage3-vm.ts';
import { STAGE2_PAGE_TITLES } from '../../../app/src/insights/pages-stage2.ts';
import { STAGE3_PAGE_TITLES } from '../../../app/src/insights/pages-stage3.ts';
import { CHROME_NAMES, LAYOUT_NAMES } from '../../../app/src/exports/pptx/chrome.ts';
import { CIO_PAGE1_TITLE, CIO_PAGE2_TITLE } from '../../../app/src/views/cio-pages-vm.ts';

type Store = ReturnType<typeof createStore>;
const lib = loadPptxGenJS();

/** Every line and point of the eight pages on the store's scope, ticked. */
function tickEight(store: Store): void {
  const b2 = cioStage2OfState(store.get());
  if (b2 && !('why' in b2)) for (const id of STAGE2_IDS) for (const it of cioStage2PageVM(b2 as CioStage2, id, cioStateOf(store.get())).sections.flatMap((s) => s.items)) store.dispatch({ type: 'cio-tick', key: it.key, on: true });
  const b3 = cioStage3OfState(store.get());
  if (b3 && !('why' in b3)) for (const id of STAGE3_IDS) {
    const vm = cioStage3PageVM(b3 as CioStage3, id, cioStateOf(store.get()));
    for (const it of [...vm.sections.flatMap((s) => s.items), ...vm.points]) store.dispatch({ type: 'cio-tick', key: it.key, on: true });
  }
}

const TITLES = [...Object.values(STAGE2_PAGE_TITLES), ...Object.values(STAGE3_PAGE_TITLES), CIO_PAGE1_TITLE, CIO_PAGE2_TITLE];
/** In none of these decks: Fund quality and risk is withdrawn (CR-0052), and Cost efficiency needs a known or assumed fee, which no holding of
 * these books has (CR-0055; its layout is read in w281-cost-one-slide and deck-acceptance). */
const IN_NONE: readonly string[] = [STAGE2_PAGE_TITLES.quality, STAGE2_PAGE_TITLES.cost];
const pageOf = (title: string): string | null => {
  const t = title.replace(/\s*\(\d+\/\d+\)$/, '').toLowerCase();
  return TITLES.find((x) => x.toLowerCase() === t) ?? null;
};

test('W-243: every slide of the ten CIO pages stands on the content layout with its band, foot band and logo', async () => {
  const seen = new Set<string>();
  let slides = 0;
  // the deck-scan families and the sweep parity book (the one of these books with a debt portfolio page)
  const s1 = bookById('sweep-1');
  const books: Fam[] = [...families(), { id: 'sweep-1', bytes: s1.base, irr: s1.irr ?? undefined, asOn: [2026, 11, 30], monitors: 'none' }];
  for (const f of books) {
    const deck = await fullDeckOf(f, tickEight);
    const inv = await slideInventory(deck.bytes, lib.JSZip);
    for (const s of inv.slides) {
      const title = s.shapes.find((x) => x.layer !== 'layout' && x.name === CHROME_NAMES.title)?.text ?? '';
      const page = pageOf(title);
      if (!page) continue;
      seen.add(page); slides++;
      assert.equal(s.layout.name, LAYOUT_NAMES.content, `${f.id} slide ${s.index} "${title}": layout`);
      const lay = s.shapes.filter((x) => x.layer === 'layout');
      assert.ok(lay.some((x) => x.kind === 'picture' && /logo/i.test(x.name)), `${f.id} slide ${s.index} "${title}": the layout's logo`);
      assert.ok(lay.filter((x) => x.kind !== 'picture').length >= 3, `${f.id} slide ${s.index} "${title}": the layout's band, rule and foot band`);
      assert.ok(!s.shapes.some((x) => x.layer !== 'layout' && x.kind === 'picture' && /logo/i.test(x.name)), `${f.id} slide ${s.index} "${title}": no logo of its own`);
    }
  }
  assert.deepEqual([...seen].sort(), TITLES.filter((x) => !IN_NONE.includes(x)).sort(), 'each of the other eight pages has at least one slide in these decks');
  assert.ok(slides >= 10, `${slides} CIO slides read`);
});
