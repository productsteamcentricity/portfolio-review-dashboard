// covers: U-22 U-59 U-61 E-121 M5
// Section 3 rendered in Node (tests/helpers/render-tsx.ts, the page's own compile): before a review one sentence; after the
// synthetic book syn-standard is accepted, the scope picker, the mode selector with With Rebalancing refused and its checks
// named, every observation of the view-model with its parts and status, the rules not fired with their reasons and the SWOT
// quadrants, all the view-model's strings. An edit shows the edited text beside the generated parts, its lint findings and,
// when its fingerprint differs, "evidence changed, please re-check".

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { h } from 'preact';
import { REPO } from '../../helpers/sheetjs.ts';
import { loadTsx, render } from '../../helpers/render-tsx.ts';
import { createStore } from '../../../app/src/ui/store.ts';
import type { AppState, Store } from '../../../app/src/ui/store.ts';
import { fixtureById, nodeWiring } from '../../helpers/node-wiring.ts';
import { memoryPrefs } from '../../helpers/sample-review.ts';
import { compositionFor, observationsVM, OBSERVATIONS_EMPTY, rebalancingRefusal, NOT_TESTED_HEADING } from '../../../app/src/views/observations-vm.ts';
import type { ObservationsVM } from '../../../app/src/views/observations-vm.ts';
import { dayToIso, ymdToDay } from '../../../app/src/engine/dates.ts';

const FILE = path.join(REPO, 'app', 'src', 'ui', 'sections', 's3-observations.tsx');
type S3 = (p: { store: Store; state: AppState }) => unknown;
const section = async (): Promise<S3> => (await loadTsx(FILE))['S3Observations'] as S3;

function accepted(): Store {
  const store = createStore({ wiring: nodeWiring(), prefs: memoryPrefs().prefs, logos: [] });
  store.dispatch({ type: 'file-picked', fileName: 'syn-standard.xlsx', bytes: fixtureById('syn-standard').bytes });
  store.dispatch({ type: 'accept' });
  store.dispatch({ type: 'as-on', day: ymdToDay(2026, 9, 30) });
  assert.equal(store.get().upload.stage, 'review');
  return store;
}
const vmOf = (s: AppState) => {
  const asOn = s.review!.asOn;
  assert.equal(asOn.kind, 'value');
  // the section's own call: with the store's performance tables and the review's holdings (W-53b)
  return observationsVM(compositionFor(s.lookthrough, s.scopeKey, s.observations.mode, dayToIso((asOn as { v: number }).v as never), { performance: s.performance, holdings: s.review!.holdings }).composition, s.observations.edits);
};

describe('section 3 on screen (Node render)', () => {
  test('before a review: one sentence, nothing else', async () => {
    const S3Observations = await section();
    const store = createStore({ wiring: nodeWiring(), prefs: memoryPrefs().prefs, logos: [] });
    const r = render(h(S3Observations as never, { store, state: store.get() }));
    assert.equal(r.text, OBSERVATIONS_EMPTY);
  });

  test('without an as-on date the rules are not run, with the reason (no date is guessed)', async () => {
    const S3Observations = await section();
    const store = accepted();
    store.dispatch({ type: 'as-on', day: null });
    const r = render(h(S3Observations as never, { store, state: store.get() }));
    assert.match(r.byId.get('observations-no-as-on')!, /^The observation rules are not run: the review has no as-on date: .+.$/);
  });

  test('after Accept: picker, mode selector, every view-model string of the observations, not fired, the SWOT boxes', async () => {
    const S3Observations = await section();
    const store = accepted();
    const s = store.get();
    const vm = vmOf(s);
    const r = render(h(S3Observations as never, { store, state: s }));
    assert.ok(r.byId.has('analytics-scope'), 'the scope picker of section 4');
    // W-177: no plan yet, so the three checks are named, each not met
    for (const x of rebalancingRefusal({ kind: 'empty' }, null, false, 'crore')) assert.ok(r.byId.get('review-mode-refusal')!.includes(`${x.check}: ${x.reason}`));
    assert.ok(r.text.includes('Portfolio Review Only') && r.text.includes('Portfolio Review with Rebalancing'));
    const cards = vm.groups.flatMap((g) => g.items);
    for (const g of vm.groups) assert.ok(r.byId.get(`obs-group-${g.driver}`)!.startsWith(g.heading), g.heading);
    for (const c of cards) {
      const shown = r.byId.get(c.key)!;
      for (const p of c.parts) assert.ok(shown.includes(`${p.label}${p.text}`), `${c.key}: ${p.text}`);
      assert.ok(shown.includes(`Data quality: ${c.status}.`));
    }
    for (const n of vm.notFired) assert.ok(r.byId.get(`not-fired:${n.ruleId}`)!.startsWith(n.line), n.ruleId);
    assert.equal(r.byId.has('group-swot'), false, 'no rule-bank SWOT group (review V-44/V-45 B1)');
    assert.doesNotMatch(r.text, /None identified/);
    // W-185: the live page's SWOT, four boxes under the observations (tests/workflows/w-185-swot.test.ts checks their words)
    for (const q of ['strengths', 'weaknesses', 'opportunities', 'threats']) assert.ok(r.byId.has(`swot-${q}`), q);
    assert.ok(cards.length + vm.notFired.length > 0);
  });

  test('an edit: the edited text, its lint findings and the stale flag; the generated parts stay', async () => {
    const S3Observations = await section();
    const store = accepted();
    const card = vmOf(store.get()).groups[0]?.items[0];
    assert.ok(card, 'syn-standard fires at least one observation on the family');
    store.dispatch({ type: 'observation-edit', key: card.key, scopeKey: 'family', ruleId: card.ruleId, fingerprint: 'fp1_0000000000000000', textGenerated: card.text!, text: 'A wording — with a dash.' });
    const r = render(h(S3Observations as never, { store, state: store.get() }));
    const shown = r.byId.get(card.key)!;
    assert.ok(shown.includes('A wording — with a dash.'));
    assert.ok(shown.includes('evidence changed, please re-check'));
    assert.ok(shown.includes('D-029 dash:'));
    for (const p of card.parts) assert.ok(shown.includes(`${p.label}${p.text}`));
  });
});

type VNodeLike = { type: unknown; key?: unknown; props: Record<string, unknown> & { children?: unknown } };
/** Walks the tree as render() does (function components called) and returns the vnodes. */
function vnodes(node: unknown): VNodeLike[] {
  const out: VNodeLike[] = [];
  const walk = (n: unknown): void => {
    if (n === null || n === undefined || typeof n !== 'object') return;
    if (Array.isArray(n)) { n.forEach(walk); return; }
    const v = n as VNodeLike;
    if (typeof v.type === 'function') { walk((v.type as (p: unknown) => unknown)(v.props)); return; }
    out.push(v);
    walk(v.props.children);
  };
  walk(node);
  return out;
}
/** The keys repeated among the siblings of one list, anywhere in the tree. */
function repeatedKeys(node: unknown): string[] {
  const bad: string[] = [];
  const walk = (n: unknown): void => {
    if (n === null || n === undefined || typeof n !== 'object') return;
    if (Array.isArray(n)) {
      const keys = n.filter((x) => x && typeof x === 'object' && !Array.isArray(x) && (x as VNodeLike).key != null).map((x) => String((x as VNodeLike).key));
      for (const k of new Set(keys)) if (keys.indexOf(k) !== keys.lastIndexOf(k)) bad.push(k);
      n.forEach(walk);
      return;
    }
    const v = n as VNodeLike;
    if (typeof v.type === 'function') { walk((v.type as (p: unknown) => unknown)(v.props)); return; }
    walk(v.props.children);
  };
  walk(node);
  return bad;
}

describe('section 3 fix round (W-48b)', () => {
  test('a client\'s scope: CON-01 and CON-02 under their own heading "Not tested on this scope", never under "Not fired"', async () => {
    const S3Observations = await section();
    const store = accepted();
    const client = store.get().lookthrough.result!.scopes.find((x) => x.basis.key.startsWith('client:'))!;
    store.dispatch({ type: 'scope-picked', key: client.basis.key });
    const s = store.get();
    assert.equal(s.scopeKey, client.basis.key);
    const vm = vmOf(s);
    const r = render(h(S3Observations as never, { store, state: s }));
    assert.deepEqual(vm.notTested.map((n) => n.ruleId), ['CON-01', 'CON-02']);
    assert.ok(r.byId.get('obs-not-tested-h')!.startsWith(NOT_TESTED_HEADING));
    for (const n of vm.notTested) assert.equal(r.byId.get(`not-tested:${n.ruleId}`), n.line);
    assert.equal(r.byId.has('not-fired:CON-01') || r.byId.has('not-fired:CON-02'), false);
    assert.doesNotMatch(r.byId.get('obs-not-fired') ?? '', /CON-01|CON-02/);
  });

  test('each editor\'s label names its observation: the rule id and subject', async () => {
    const S3Observations = await section();
    const store = accepted();
    const s = store.get();
    const cards = vmOf(s).groups.flatMap((g) => g.items);
    const nodes = vnodes(h(S3Observations as never, { store, state: s }));
    const summaries = nodes.filter((v) => v.type === 'summary').map((v) => render(v).text);
    assert.equal(summaries.length, cards.length);
    assert.deepEqual(summaries, cards.map((c) => `Edit the text of ${c.ruleId}${c.subject ? `, ${c.subject}` : ''}`));
    assert.ok(new Set(summaries).size === summaries.length || cards.some((c) => !c.subject));
  });

  test('an edit whose observation is gone: "Remove this edit" removes it, an audit edit entry as for a revert', async () => {
    const S3Observations = await section();
    const store = accepted();
    store.dispatch({ type: 'observation-edit', key: 'CON-01@1:family:house-gone', scopeKey: 'family', ruleId: 'CON-01', fingerprint: 'fp1_0000000000000000', textGenerated: 'Generated.', text: 'An orphan wording.' });
    const s = store.get();
    const nodes = vnodes(h(S3Observations as never, { store, state: s }));
    const btn = nodes.find((v) => v.props.id === 'obs-orphan-remove-1');
    assert.ok(btn, 'a remove control on the orphan');
    assert.equal(render(btn).text, 'Remove this edit');
    (btn.props.onClick as () => void)();
    assert.deepEqual(store.get().observations.edits, {});
    const last = store.get().exportLog.at(-1)!;
    assert.equal(last.kind, 'edit');
    assert.equal(last.detail['action'], 'reverted');
    assert.equal(last.detail['ruleId'], 'CON-01');
  });

  test('list keys are unique even when two lines read the same', async () => {
    const { ObservationList } = await loadTsx(path.join(REPO, 'app', 'src', 'ui', 'components', 'observation-list.tsx')) as { ObservationList: (p: unknown) => unknown };
    const card = {
      key: 'K', id: 'X', ruleId: 'CON-04', subject: null, severity: 'attention', parts: [{ label: 'Diagnosis', text: 'A.' }], text: 'A.', fingerprint: 'fp',
      status: 'OK', statusNotes: ['same note', 'same note'], lint: ['same lint', 'same lint'],
      edit: { text: 'E.', editedAt: '2026-12-04T00:00:00.000Z', stale: false, note: null, lint: ['same', 'same'] },
    };
    const vm = {
      scopeKey: 'family', groups: [{ driver: 'risk', heading: 'H', note: null, items: [card, card] }], qualifiers: [], suppressed: [],
      notFired: [{ ruleId: 'R-01', outcome: 'not evaluated', reason: 'r', line: 'R-01, r', missing: ['m', 'm'] }, { ruleId: 'R-01', outcome: 'silent', reason: 'r', line: 'R-01, r', missing: [] }],
      notTested: [{ ruleId: 'R-02', line: 'R-02, x' }, { ruleId: 'R-02', line: 'R-02, x' }],
      problems: ['p', 'p'], orphanEdits: [{ key: 'O', ruleId: 'R', text: 't', editedAt: 'a', note: 'n' }, { key: 'O', ruleId: 'R', text: 't', editedAt: 'a', note: 'n' }], lint: ['l', 'l'],
    } as unknown as ObservationsVM;
    const fns = { onSave: () => {}, onRevert: () => {}, onRemove: () => {} };
    assert.deepEqual(repeatedKeys(h(ObservationList as never, { vm, lead: null, scopeLabel: 'Family', fns })), []);
  });

  test('the edited text wraps inside its card and cannot widen the page (no length limit)', async () => {
    const fs = await import('node:fs');
    const css = fs.readFileSync(path.join(REPO, 'app', 'src', 'ui', 'shell.css'), 'utf8');
    for (const sel of ['.obs-card', '.obs-edited-text', '.obs-orphans li']) {
      const m = new RegExp(`(^|\\n)${sel.replace(/[.]/g, '\\.')}\\s*\\{([^}]*)\\}`).exec(css);
      assert.ok(m, `${sel} has a rule`);
      assert.match(m[2]!, /overflow-wrap:\s*anywhere/, sel);
    }
    assert.match(/\n\.obs-card\s*\{([^}]*)\}/.exec(css)![1]!, /min-width:\s*0/);
    const editor = fs.readFileSync(path.join(REPO, 'app', 'src', 'ui', 'components', 'observation-editor.tsx'), 'utf8');
    assert.doesNotMatch(editor, /maxLength|maxlength/);
  });
});
