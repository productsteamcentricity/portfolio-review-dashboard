// covers: E-138 DA-02 AC-02 AC-20
// W-118a: the deck FILE's title property and the title slide C-02 say the deck's scope, through the store as the screen
// builds a deck. Decisions D44, D54, D55 and D58, each the Moderator's decision under the owner's delegation of 10 Dec
// 2026 (he can overturn it), none the owner's ruling:
//   - D54: the title property (docProps/core.xml dc:title) is "<family> Portfolio review" at family scope (unchanged) and
//     "<family> Portfolio review, Client 1" / "..., Adviser 2" at a client or adviser scope: the POSITION the file name
//     carries (deckScopeOf's filePart, "_" as a space), never a client's or adviser's name;
//   - D55: at a client or adviser scope the scope's own label (the words the other slides of that deck print) is the
//     first paragraph of C-02's date box, no full stop; nothing new at family scope;
//   - D44: the review bar's default word "Family" draws no label box on C-02.
// The deck-wide privacy scan at a client and an adviser scope and the stale-export cases are a later tests-only piece
// (W-118c), not this file. The C-07 to C-10 slides are not touched. Synthetic fixtures and labels only.

import { tickEverySlide } from '../helpers/every-slide.ts';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore, deckInputsOf, reviewBar, type Store } from '../../app/src/ui/store.ts';
import { fixtureById, nodeWiring, type NodeWiring } from '../helpers/node-wiring.ts';
import { memoryPrefs } from '../helpers/sample-review.ts';
import { ymdToDay } from '../../app/src/engine/dates.ts';
import { acknowledgeAllCatalogue } from '../helpers/catalogue-ack.ts';
import { loadPptxGenJS } from '../helpers/pptxgenjs.ts';
import { parseXml, slideInventory, type Slide, type XmlNode } from '../helpers/slide-inventory.ts';
import { deckPlanOf } from '../../app/src/views/deck-picker-vm.ts';
import { MODE_LABEL } from '../../app/src/views/observations-vm.ts';

const lib = loadPptxGenJS();
const AS_ON = ymdToDay(2026, 9, 30);

function storeOf(label?: string): { store: Store; w: NodeWiring } {
  const w = nodeWiring();
  const store = createStore({ wiring: w, prefs: memoryPrefs().prefs, logos: [] });
  const f = fixtureById('family-a');
  store.dispatch({ type: 'file-picked', fileName: 'family-a.xlsx', bytes: f.bytes });
  for (const [k, v] of Object.entries(f.answers ?? {})) store.dispatch({ type: 'answer', field: k as 'xirr', choice: v as never });
  store.dispatch({ type: 'accept' });
  store.dispatch({ type: 'as-on', day: AS_ON });
  if (label !== undefined) store.dispatch({ type: 'family-label', label });
  acknowledgeAllCatalogue(store);
  assert.equal(store.get().upload.stage, 'review');
  return { store, w };
}

const find = (n: XmlNode, name: string): XmlNode[] => [...(n.name === name ? [n] : []), ...n.children.flatMap((c) => find(c, name))];
type Built = { fileName: string; core: string; title: string; slides: Slide[]; scopeLabel: string };

async function deckAt(label: string | undefined, scope: 'family' | 'client' | 'advisor'): Promise<Built> {
  const { store, w } = storeOf(label);
  if (scope !== 'family') {
    const key = store.get().lookthrough.result!.scopes.map((x) => x.basis.key).find((k) => k.startsWith(`${scope}:`));
    assert.ok(key, `family-a has a ${scope} scope`);
    store.dispatch({ type: 'scope-picked', key });
  }
  tickEverySlide(store); // CR-0035: every slide, the analyst toggles too
  const out = await store.exportFrameDeck({ kind: 'full' });
  assert.ok(out.kind === 'deck');
  const kept = w.last.pptx!;
  const zip = await lib.JSZip.loadAsync(kept.bytes);
  const core = await zip.file('docProps/core.xml')!.async('string');
  const titles = find(parseXml(core), 'dc:title');
  assert.equal(titles.length, 1);
  return { fileName: kept.fileName, core, title: titles[0]!.text, slides: (await slideInventory(kept.bytes, lib.JSZip)).slides, scopeLabel: deckPlanOf(deckInputsOf(store.get())!).scope.label };
}
const c02 = (s: Slide) => s.shapes.filter((o) => o.name.startsWith('C-02 ') && o.hasText).map((o) => o.text);
const LABEL = 'Synthetic Scope Family';

describe('W-118a: the title property (D54) and the title slide (D55, D44) at each scope, with and without a typed label', () => {
  test('family scope: the property without a scope; no label: report name and date only (no "Family"); a typed label: as W-120', async () => {
    const none = await deckAt(undefined, 'family');
    assert.equal(none.title, 'Portfolio review', 'CR-0037: no default "Family" in the property');
    assert.deepEqual(c02(none.slides[1]!), ['Portfolio Review', 'Portfolio as on 30 Sep 2026']);
    const typed = await deckAt(LABEL, 'family');
    assert.equal(typed.title, `${LABEL} Portfolio review`);
    assert.deepEqual(c02(typed.slides[1]!), ['Portfolio Review', LABEL, 'Portfolio as on 30 Sep 2026']);
    assert.match(typed.fileName, /^Synthetic_Scope_Family_Portfolio_Review_2026-09-30_PREVIEW\.pptx$/);
  });

  for (const [scope, word] of [['client', 'Client'], ['advisor', 'Adviser']] as const) {
    test(`${scope} scope: the property adds the position of the file name; C-02 prints the scope's own label first in the date box`, async () => {
      for (const label of [undefined, LABEL]) {
        const d = await deckAt(label, scope);
        const n = new RegExp(`_Portfolio_Review_${word}_(\\d+)_2026-09-30_PREVIEW\\.pptx$`).exec(d.fileName);
        assert.ok(n, d.fileName);
        assert.equal(d.title, `${label === undefined ? '' : `${label} `}Portfolio review, ${word} ${n[1]}`);
        assert.ok(d.scopeLabel.startsWith(`${word}: `), d.scopeLabel);
        assert.deepEqual(c02(d.slides[1]!), label === undefined
          ? ['Portfolio Review', `${d.scopeLabel}\nPortfolio as on 30 Sep 2026`]
          : ['Portfolio Review', LABEL, `${d.scopeLabel}\nPortfolio as on 30 Sep 2026`]);
        // The scope's label is not new to the deck: another slide of the same deck already prints it.
        assert.ok(d.slides.slice(2).some((s) => s.shapes.some((o) => o.text.includes(d.scopeLabel))), 'the scope label is printed on a later slide too');
      }
    });
  }

  test('privacy: the property never holds a client\'s or adviser\'s name; C-02 of a client deck names no other client', async () => {
    const { store } = storeOf();
    const review = store.get().review!;
    const names = [...review.clients.map((c) => c.label), ...review.distributors.map((x) => x.label)].filter((x) => x.trim() !== '');
    assert.ok(review.clients.length >= 2, 'family-a has a second client');
    for (const scope of ['client', 'advisor'] as const) {
      const d = await deckAt(undefined, scope);
      for (const n of names) assert.ok(!d.title.includes(n), `${scope}: the property holds ${n}`);
      const slide2 = c02(d.slides[1]!).join('\n');
      for (const n of names) if (!d.scopeLabel.includes(n)) assert.ok(!slide2.includes(n), `${scope}: C-02 names ${n}, not of its scope`);
    }
  });

  test('a family label holding & < > " is escaped once in dc:title and on C-02; cp:category (W-109b) still written once', async () => {
    const hostile = 'A & B <Synthetic> "Q"';
    const d = await deckAt(hostile, 'client');
    assert.ok(d.title.startsWith(`${hostile} Portfolio review, Client `), d.title);
    assert.ok(d.core.includes('A &amp; B &lt;Synthetic&gt;'));
    assert.doesNotMatch(d.core, /&amp;amp;|&amp;lt;|&amp;gt;|&amp;quot;/);
    assert.equal((d.core.match(/<dc:title>/g) ?? []).length, 1);
    assert.equal((d.core.match(/<cp:category>/g) ?? []).length, 1);
    assert.ok(d.core.includes(`<cp:category>${MODE_LABEL.RO}</cp:category>`));
    assert.equal(c02(d.slides[1]!)[1], hostile);
    const bar = reviewBar(storeOf(hostile).store.get()).familyLabel;
    assert.equal(bar, hostile);
  });
});
