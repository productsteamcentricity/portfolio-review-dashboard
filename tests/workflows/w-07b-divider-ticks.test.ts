// covers: W-7 U-45 U-46 U-68 M9a
// CR-0065: each section divider has a working tick in the slide picker. A divider is ticked until the analyst leaves it out; an
// unticked divider is left out of the selected slides, and every other divider follows its section as before (it is in the deck
// wherever a picked slide sits in its section). Nothing else moves: the full deck and a section's download, the count of selected
// slides, the slides' own ticks and the section's tick are as they were. First the rule on a plan written by hand, then the real
// store, the picker's screen and the downloads on the synthetic file syn-standard; last the screen as it is drawn: the row of an
// unticked divider says so, and a ticked one has no words beside its title.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { loadTsx, render, type Rendered } from '../helpers/render-tsx.ts';
import { createStore, deckInputsOf, exportGateOf, type Store } from '../../app/src/ui/store.ts';
import { fixtureById, nodeWiring } from '../helpers/node-wiring.ts';
import { memoryPrefs } from '../helpers/sample-review.ts';
import { irrFixtures } from '../fixtures/make-irr-files.ts';
import { ymdToDay } from '../../app/src/engine/dates.ts';
import { acknowledgeAllCatalogue } from '../helpers/catalogue-ack.ts';
import { deckPickerScreen, deckPlanOf, DIVIDER_LEFT_OUT, dividerOff, pickedRequest, STATE_TEXT, togglePicks, type DeckPlan } from '../../app/src/views/deck-picker-vm.ts';
import { buildDeckManifest } from '../../app/src/exports/pptx/deck-manifest.ts';
import { buildPicker, REASON_DIVIDER_UNTICKED, resolveSelection } from '../../app/src/exports/pptx/deck-picker.ts';

const PU = 'C-03:portfolio-overview', HA = 'C-03:holdings-performance';

test('the rule: a divider named as unticked is left out of a picked deck; every other follows its section; the other downloads do not read it', () => {
  const m = buildDeckManifest({ mode: 'RO', rendered: ['C-08', 'C-21'], data: {} });
  const picked = (ids: string[], noDivider?: string[]) => resolveSelection(m, { scope: 'picked', ids, ...(noDivider ? { noDivider } : {}) });
  assert.deepEqual(picked(['C-08', 'C-21']).ids, [PU, 'C-08', HA, 'C-21', 'C-05'], 'as before: a divider wherever a picked slide sits in its section');
  const without = picked(['C-08', 'C-21'], [HA]);
  assert.deepEqual(without.ids, [PU, 'C-08', 'C-21', 'C-05'], 'the unticked divider is left out, its section\'s slide stays');
  assert.deepEqual(without.left, [{ id: HA, reason: 'The section divider is unticked in the slide picker' }], 'and it is listed with the reason, never dropped silently');
  assert.equal(REASON_DIVIDER_UNTICKED, 'The section divider is unticked in the slide picker');
  assert.deepEqual(picked(['C-08', 'C-21'], [PU, HA]).ids, ['C-08', 'C-21', 'C-05'], 'both unticked');
  // a divider still follows its section: with no picked slide there it is in no deck, ticked or not
  assert.deepEqual(picked(['C-08']).ids, [PU, 'C-08', 'C-05']);
  assert.deepEqual([picked(['C-08'], [HA]).ids, picked(['C-08'], [HA]).left], [[PU, 'C-08', 'C-05'], []], 'no slide of its section is picked: it would not be there anyway, so nothing is listed');
  assert.deepEqual(picked(['C-08'], ['C-03:nowhere', 'C-21']).ids, [PU, 'C-08', 'C-05'], 'a name that is no divider of the deck changes nothing');
  // a divider is still not picked by its own id
  assert.deepEqual(picked(['C-08', HA]).left, [{ id: HA, reason: 'Follows the rules, not the picks' }]);
  // the picker's entry is as it was
  const entry = buildPicker(m).groups.find((g) => g.sectionId === 'holdings-performance')!.entries[0]!;
  assert.deepEqual([entry.id, entry.state, entry.selectedByDefault], [HA, 'automatic', false]);
  assert.equal(buildPicker(m).defaultSelection.some((id) => id.startsWith('C-03')), false, 'the default picks hold no divider, as before');

  // the picks: an unticked divider stands after the slides as "!<its id>"; a tick again takes it away; a section's tick leaves it
  const plan: DeckPlan = { manifest: m, picker: buildPicker(m), scope: null as never, notes: {} };
  const defaults = plan.picker.defaultSelection;
  assert.equal(dividerOff(HA), `!${HA}`);
  const off = togglePicks(plan, null, { id: HA, on: false });
  assert.deepEqual(off, [...defaults, dividerOff(HA)]);
  assert.deepEqual(togglePicks(plan, off, { id: HA, on: false }), off, 'twice is once');
  assert.deepEqual(togglePicks(plan, off, { id: HA, on: true }), defaults);
  assert.deepEqual(togglePicks(plan, off, { id: PU, on: false }), [...defaults, dividerOff(PU), dividerOff(HA)], 'in deck order');
  const sectionOff = togglePicks(plan, off, { sectionId: 'holdings-performance', on: false });
  assert.deepEqual(sectionOff, [...defaults.filter((id) => id !== 'C-21'), dividerOff(HA)], 'the section\'s tick takes its slides, not the divider\'s own tick');
  assert.deepEqual(togglePicks(plan, sectionOff, { sectionId: 'holdings-performance', on: true }), off);
  assert.deepEqual(togglePicks(plan, null, { id: 'C-03:annexure', on: false }), defaults, 'a divider that cannot be in a deck has no tick to take');
  // the request of the selected slides
  assert.deepEqual(pickedRequest(plan, null), { scope: 'picked', ids: defaults });
  assert.deepEqual(pickedRequest(plan, off), { scope: 'picked', ids: defaults, noDivider: [HA] });
  assert.deepEqual(defaults, ['C-56', 'C-01', 'C-08', 'C-21', 'C-06']);
  assert.deepEqual(resolveSelection(m, pickedRequest(plan, off)).ids, ['C-56', 'C-01', PU, 'C-08', 'C-21', 'C-05', 'C-06']);
});

// ---------------- the real store, the screen and the downloads ----------------

function storeOf(): Store {
  const store = createStore({ wiring: nodeWiring(), prefs: memoryPrefs().prefs, logos: [] });
  const f = fixtureById('syn-standard');
  store.dispatch({ type: 'file-picked', fileName: 'syn-standard.xlsx', bytes: f.bytes });
  for (const [k, v] of Object.entries(f.answers ?? {})) store.dispatch({ type: 'answer', field: k as 'xirr', choice: v as never });
  store.dispatch({ type: 'accept' }); store.dispatch({ type: 'ips-profile', profile: 1 });
  store.dispatch({ type: 'as-on', day: ymdToDay(2026, 9, 30) });
  store.dispatch({ type: 'irr-picked', fileName: 'irr-standard.xlsx', bytes: irrFixtures().find((x) => x.id === 'irr-standard')!.bytes });
  store.dispatch({ type: 'irr-accept' });
  acknowledgeAllCatalogue(store);
  assert.equal(store.get().upload.stage, 'review');
  return store;
}
const screen = (store: Store) => {
  const s = store.get();
  return deckPickerScreen(deckPlanOf(deckInputsOf(s)!), { overview: s.vm!, picks: s.deckPicks, gate: exportGateOf(s) });
};
type Screen = ReturnType<typeof screen>;
const rowOf = (vm: Screen, id: string) => vm.sections.flatMap((s) => s.rows).find((r) => r.id === id)!;
const ticks = (vm: Screen) => vm.sections.map((s) => [s.sectionId, s.tick]);
const slideTicks = (vm: Screen) => vm.sections.flatMap((s) => s.rows).filter((r) => !r.id.startsWith('C-03:')).map((r) => [r.id, r.checked, r.disabled]);
const idsOf = (vm: Screen, id: string): string[] => vm.downloads.find((d) => d.id === id)!.selection.ids;

test('the picker: a divider that can be in a deck has a working tick, ticked; unticked, it leaves the selected slides and nothing else', async () => {
  const store = storeOf();
  const start = screen(store);
  const dividers = start.sections.flatMap((s) => s.rows).filter((r) => r.id.startsWith('C-03:'));
  const live = dividers.filter((r) => r.state === 'automatic');
  assert.ok(live.some((r) => r.id === PU) && live.some((r) => r.id === HA), 'the two sections of this review have their dividers');
  assert.ok(live.every((r) => r.checked && !r.disabled && / divider$/.test(r.title) && r.stateText === STATE_TEXT.automatic), 'ticked, and the tick works');
  assert.deepEqual([STATE_TEXT.automatic, DIVIDER_LEFT_OUT], ['Follows the picks', 'Left out of the selected slides']);
  assert.ok(dividers.filter((r) => r.state !== 'automatic').every((r) => r.state === 'unavailable' && !r.checked && r.disabled), 'a divider with no slide to stand before has no tick');
  assert.ok(idsOf(start, 'picked').includes(HA) && idsOf(start, 'picked').includes(PU), 'both are in the selected slides');

  store.dispatch({ type: 'deck-pick', id: HA, on: false });
  const off = screen(store);
  assert.deepEqual([rowOf(off, HA).checked, rowOf(off, HA).disabled, rowOf(off, HA).stateText, rowOf(off, PU).checked, rowOf(off, PU).stateText], [false, false, 'Left out of the selected slides', true, 'Follows the picks']);
  assert.deepEqual(off.picks, [...start.picks, dividerOff(HA)]);
  assert.deepEqual(off.downloads.find((d) => d.id === 'picked')!.req, { scope: 'picked', ids: start.picks, noDivider: [HA] });
  assert.deepEqual(idsOf(off, 'picked'), idsOf(start, 'picked').filter((id) => id !== HA), 'the selected slides: the same without that divider');
  assert.match(rowOf(off, HA).title, /\S divider$/);
  assert.deepEqual(off.downloads.find((d) => d.id === 'picked')!.left, [`${rowOf(off, HA).title.replace(/ divider$/, '')}: The section divider is unticked in the slide picker`], 'the file\'s details name it under "Not in this deck"');
  // nothing else moves
  assert.equal(off.selectedText, start.selectedText, 'the count of selected slides is of the slides, as before');
  assert.deepEqual(ticks(off), ticks(start), 'the sections\' ticks');
  assert.deepEqual(slideTicks(off), slideTicks(start), 'the slides\' ticks');
  for (const d of start.downloads.filter((x) => x.id !== 'picked')) assert.deepEqual(idsOf(off, d.id), d.selection.ids, `${d.id}: unchanged`);
  assert.ok(idsOf(off, 'full').includes(HA), 'the full deck keeps every divider');

  // the files
  const picked = await store.exportFrameDeck({ kind: 'picked' });
  assert.ok(picked.kind === 'deck');
  assert.deepEqual(picked.slideIds, idsOf(off, 'picked'));
  assert.ok(!picked.slideIds.includes(HA) && picked.slideIds.includes(PU) && picked.slideIds.includes('C-21'), 'the holdings follow the last slide of Portfolio Update with no divider between');
  const full = await store.exportFrameDeck({ kind: 'full' });
  assert.ok(full.kind === 'deck' && full.slideIds.includes(HA));

  // the section's tick takes the slides and leaves the divider's own tick; with no slide of the section the divider is in no deck
  store.dispatch({ type: 'deck-pick', id: HA, on: true });
  assert.deepEqual(screen(store).picks, start.picks, 'ticked again: the picks as at the start');
  store.dispatch({ type: 'deck-pick-section', sectionId: 'holdings-performance', on: false });
  const none = screen(store);
  assert.deepEqual([rowOf(none, HA).checked, idsOf(none, 'picked').includes(HA)], [true, false], 'ticked, and it follows its section: no slide, no divider');
  store.dispatch({ type: 'deck-pick-section', sectionId: 'holdings-performance', on: true });
  assert.deepEqual(screen(store).picks, start.picks);
  // a divider that cannot be in a deck takes no tick
  const dead = dividers.find((r) => r.state === 'unavailable');
  if (dead) { store.dispatch({ type: 'deck-pick', id: dead.id, on: false }); assert.deepEqual(screen(store).picks, start.picks); }
});

// ---------------- the screen itself: the words on a divider's row (ui/components/deck-picker.tsx, drawn in Node) ----------------

test('the screen: the row of an unticked divider says that it is left out of the selected slides; a ticked divider has no words beside its title, as any ticked slide', async () => {
  const mod = (await loadTsx(path.resolve(import.meta.dirname, '../helpers/deck-picker-entry.tsx'))) as { options: Record<string, unknown>; h: (...a: unknown[]) => unknown; DeckPicker: unknown };
  const store = storeOf();
  const drawn = (): Rendered => render(mod.h(mod.DeckPicker, { store, state: store.get(), open: false }), mod.options);
  const states = (r: Rendered): number => r.elements.filter((e) => e === 'span.deck-state').length;
  const title = rowOf(screen(store), HA).title;
  const before = drawn();
  assert.ok(before.text.includes(title) && before.text.includes(rowOf(screen(store), PU).title), 'each divider has its row');
  assert.ok(!before.text.includes(DIVIDER_LEFT_OUT) && !before.text.includes(STATE_TEXT.automatic), 'ticked: no words beside the title');

  store.dispatch({ type: 'deck-pick', id: HA, on: false });
  const after = drawn();
  assert.ok(after.text.includes(`${title} ${DIVIDER_LEFT_OUT}`), 'unticked: the row reads "Left out of the selected slides"');
  assert.equal(after.text.split(DIVIDER_LEFT_OUT).length - 1, 1, 'on that row only');
  assert.ok(!after.text.includes(STATE_TEXT.automatic), 'the dividers still ticked have no words');
  assert.equal(states(after), states(before) + 1, 'one line of state more on the screen, and no other');

  store.dispatch({ type: 'deck-pick', id: HA, on: true });
  assert.equal(drawn().text, before.text, 'ticked again: the screen as at the start');
});
