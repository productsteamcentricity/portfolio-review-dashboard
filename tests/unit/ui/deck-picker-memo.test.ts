// covers: W-7 U-45 U-46
// W-62b C-B1: the screen says what will download. The deck picker (ui/components/deck-picker.tsx) keeps its slide plan in a
// useMemo; every store field the plan reads (deckInputsOf in ui/store.ts) must be among the memo's dependencies, or the
// picker shows a state the download no longer has. Checked two ways: (1) the memo's dependency list, read from the source,
// holds the state path of every input the plan reads (the MF Monitor date is read by the C-16 slide only, at download time,
// never by the plan); (2) a memo run as preact runs it (the dependencies compared one by one, the plan rebuilt only when
// one changed), on family-a: untick section 4's overlap to one fund, and the picker's C-17 state and its count change at
// once, and the full download holds exactly the slides the screen offered; tick three again and both come back. CR-0062: a logo
// chosen in a build that started with none is a run too: the memo's `state.logo !== null` is read as what it says.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { REPO } from '../../helpers/sheetjs.ts';
import { createStore, deckInputsOf, exportGateOf, UPLOADED_LOGO_ID, type AppState } from '../../../app/src/ui/store.ts';
import { deckPickerScreen, deckPlanOf, R_C17_SELECTION, R_C56_NO_LOGO, type DeckPlan } from '../../../app/src/views/deck-picker-vm.ts';
import { fixtureById, nodeWiring } from '../../helpers/node-wiring.ts';
import { memoryPrefs } from '../../helpers/sample-review.ts';
import { acknowledgeAllCatalogue } from '../../helpers/catalogue-ack.ts';
import { ymdToDay } from '../../../app/src/engine/dates.ts';
import { pngDataUri } from '../../exports/pptx/sample-vm.ts';

const src = (p: string): string => fs.readFileSync(path.join(REPO, p), 'utf8');
const picker = src('app/src/ui/components/deck-picker.tsx');
const memo = /useMemo\(\(\) => \(inputs \? deckPlanOf\(inputs\) : null\),\s*\[([^\]]*)\]\)/.exec(picker);
const deps = (memo?.[1] ?? '').split(',').map((x) => x.trim()).filter((x) => x !== '');
/** The state path of each input deckInputsOf passes ("overlap: s.overlap" -> overlap -> state.overlap). */
const body = /export function deckInputsOf\(s: AppState[^)]*\)[^{]*\{([\s\S]*?)\n\}/.exec(src('app/src/ui/store.ts'))?.[1] ?? '';
const fields = [...(/return \{([^}]*)\}/.exec(body)?.[1] ?? '').matchAll(/(\w+): ([^,]+)/g)].map((m) => ({ field: m[1]!, expr: m[2]!.trim() }));

test('the memo lists the state path of every input the plan reads', () => {
  assert.ok(memo, 'the memo is found in deck-picker.tsx');
  assert.ok(fields.length >= 9, fields.map((f) => f.field).join(' '));
  for (const f of fields) {
    if (f.field === 'mfAsOn') continue; // read by the C-16 slide at download time, never by the plan
    if (f.field === 'indexProxies') continue; // A35: the page's proxies, computed once per page (memoised in data/index-proxy-sources.ts)
    if (f.field === 'refs') continue; // CR-0058: the page's reference blocks, read once per page and never replaced (pageCioRefs in ui/store.ts: `if (cioRefsMemo) return cioRefsMemo`)
    if (f.field === 'market') { assert.ok(deps.includes('state.market'), 'W-171: section 8\'s edits and exclusions (marketOfDeck reads state.market)'); continue; }
    if (f.field === 'tax') { assert.ok(['state.tax', 'state.irr.loaded', 'state.irr.stage', 'state.review'].every((d) => deps.includes(d)), 'W-176: taxOfDeck reads the tab\'s choice, the IRR file and the review'); continue; }
    if (f.field === 'mfa') { assert.ok(deps.includes('state.review'), 'W-181: the MF Analysis blocks are the page\'s; their date follows the review (mfaAsOn reads s.review)'); continue; }
    if (f.field === 'cost') { assert.ok(deps.includes('state.cost'), 'W-175: section 9\'s choices (costOfDeck reads state.cost)'); continue; }
    if (f.field === 'ipsOverrides') continue; // CR-0025: the analyst's own numbers over it, read by C-12 likewise
    if (f.field === 'run') continue; // CR-0020: part of the cio input below
    // W-211, W-232: the supporting and stage-3 pages, part of the cio input too: memoised on the run (its dependency below),
    // their ticks in state.observations (a failure of this test before W-232, the stage-2 field already there)
    if (f.field === 'stage2' || f.field === 'stage3') continue;
    if (f.field === 'cio') { assert.ok(deps.includes('state.observations') && deps.includes('inputs?.cio?.run ?? null'), 'CR-0020: the CIO edits and ticks live in state.observations; the run is the memoised engine run (cioRunOfState)'); continue; }
    if (f.field === 'scenario') continue; // W-132: the plan (null in Review Only); no slide plan reads it yet: the piece whose picker reads it (B12) adds state.scenario to the memo and removes this line
    const p = f.expr.replace(/^s\./, 'state.');
    assert.ok(deps.includes(p), `${f.field} (${f.expr}) is not a dependency of the picker's memo: ${deps.join(', ')}`);
  }
  assert.ok(deps.includes('state.overlap'));
});

test('a memo run as preact runs it: an overlap tick changes the C-17 state and the count at once; the download equals the screen', async () => {
  // A dependency is a path into the state, alone or with "?? null" or "!== null" after it (whether a logo is chosen): it is read as
  // what it says. Any other form fails here, so that a new one is never read as a path that names nothing.
  const at = (state: AppState, dep: string): unknown => {
    const m = /^state\.([\w.]+)(?: (\?\? null|!== null))?$/.exec(dep);
    assert.ok(m, `a dependency this stand-in cannot read: ${dep}`);
    const v = m[1]!.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown> | null | undefined)?.[k], state);
    return m[2] === '!== null' ? v !== null : m[2] === '?? null' ? v ?? null : v;
  };
  let last: { values: unknown[]; plan: DeckPlan } | null = null;
  const planOf = (state: AppState): DeckPlan => {
    const values = deps.filter((d) => d.startsWith('state.')).map((d) => at(state, d)).concat([deckInputsOf(state, 'compute')?.cio?.run ?? null]); // CR-0020: the run is a dependency
    if (!last || values.some((v, i) => !Object.is(v, last!.values[i]))) last = { values, plan: deckPlanOf(deckInputsOf(state, 'compute')!) }; // CR-0020: the open picker computes the CIO run (deck-picker.tsx)
    return last.plan;
  };
  const w = nodeWiring();
  const store = createStore({ wiring: w, prefs: memoryPrefs().prefs, logos: [] });
  const f = fixtureById('family-a');
  store.dispatch({ type: 'file-picked', fileName: 'family-a.xlsx', bytes: f.bytes });
  for (const [k, v] of Object.entries(f.answers ?? {})) store.dispatch({ type: 'answer', field: k as 'xirr', choice: v as never });
  store.dispatch({ type: 'accept' });
  store.dispatch({ type: 'as-on', day: ymdToDay(2026, 9, 30) });
  acknowledgeAllCatalogue(store);
  const screen = () => { const s = store.get(); return deckPickerScreen(planOf(s), { overview: s.vm!, picks: s.deckPicks, gate: exportGateOf(s) }); };
  const c17 = () => screen().sections.flatMap((x) => x.rows).find((r) => r.id === 'C-17:current')!;
  const full = async () => { const out = await store.exportFrameDeck({ kind: 'full' }); assert.ok(out.kind === 'deck'); return out.slideIds; };

  assert.equal(c17().stateText, 'Can be picked');
  // CR-0062: this build has no logo (logos: []), so the picker says the deck has no logo page, and the deck has none
  const page = screen().sections.flatMap((x) => x.rows).find((r) => r.id === 'C-56')!;
  assert.deepEqual([page.title, page.stateText], ['Logo page', `Unavailable: ${R_C56_NO_LOGO}`]);
  assert.equal(R_C56_NO_LOGO, 'No logo is chosen, so there is no logo page');
  assert.ok(!(await full()).includes('C-56'));
  const before = screen().selectedText;
  assert.deepEqual(await full(), screen().downloads.find((d) => d.id === 'full')!.selection.ids);
  store.dispatch({ type: 'overlap-funds', selected: [0] });
  assert.equal(c17().stateText, `Unavailable: ${R_C17_SELECTION}`, 'the picker follows the tick at once');
  assert.notEqual(screen().selectedText, before, 'the count follows the tick at once');
  const offered = screen().downloads.find((d) => d.id === 'full')!.selection.ids;
  assert.ok(!offered.includes('C-17:current'));
  assert.deepEqual(await full(), offered, 'the full download holds exactly the slides the screen offered');
  store.dispatch({ type: 'overlap-funds', selected: [0, 1, 2] });
  assert.equal(c17().stateText, 'Can be picked');
  assert.equal(screen().selectedText, before);
  const again = screen().downloads.find((d) => d.id === 'full')!.selection.ids;
  assert.ok(again.includes('C-17:current'));
  assert.deepEqual(await full(), again);

  // CR-0062, after its review: a logo is chosen in this build that started with none. Of the memo's dependencies in the state the
  // logo's alone moves; the plan is made again; the picker offers the logo page, ticked, and the deck opens with it.
  const inState = deps.filter((d) => d.startsWith('state.'));
  const logoDep = inState.indexOf('state.logo !== null');
  assert.ok(logoDep >= 0, 'the memo depends on whether a logo is chosen');
  const valuesOf = (s: AppState): unknown[] => inState.map((d) => at(s, d));
  const planBefore = planOf(store.get()), valuesBefore = valuesOf(store.get()), countBefore = screen().selectedText;
  assert.equal(valuesBefore[logoDep], false, 'no logo: the dependency reads false, not undefined');
  store.dispatch({ type: 'logo', logo: { id: UPLOADED_LOGO_ID, label: 'Uploaded logo', dataUri: pngDataUri(80, 20), widthPx: 80, heightPx: 20 } });
  const moved = valuesOf(store.get()).flatMap((v, i) => (Object.is(v, valuesBefore[i]) ? [] : [inState[i]]));
  assert.deepEqual(moved, ['state.logo !== null']);
  assert.notEqual(planOf(store.get()), planBefore, 'the plan is made again');
  const logoPage = screen().sections.flatMap((x) => x.rows).find((r) => r.id === 'C-56')!;
  assert.deepEqual([logoPage.stateText, logoPage.checked], ['Can be picked', true]);
  assert.notEqual(screen().selectedText, countBefore, 'one slide more can be picked, and is');
  const withLogo = await full();
  assert.equal(withLogo[0], 'C-56', 'the deck opens with the logo page');
  assert.deepEqual(withLogo, screen().downloads.find((d) => d.id === 'full')!.selection.ids);
});
