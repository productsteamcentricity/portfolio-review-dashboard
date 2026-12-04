// covers: U-56 M13
// Error isolation (U-56): a section whose content throws shows a card with the section's number and title, a plain sentence,
// the error's message as text and a "the rest of the page still works" line; the store records the section in error, which
// blocks the deck and workbook downloads with a reason naming it while it stands; the error is never a validation result.
// The boundary is driven here as Preact drives it (componentDidCatch, then render); the browser check
// (tests/browser/error-cards.cdp.mjs) forces a real error in the built page.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { h } from 'preact';
import { REPO } from '../../helpers/sheetjs.ts';
import { loadTsx, render } from '../../helpers/render-tsx.ts';
import { createStore, exportGateOf } from '../../../app/src/ui/store.ts';
import type { Store } from '../../../app/src/ui/store.ts';
import { fixtureById, nodeWiring } from '../../helpers/node-wiring.ts';
import { memoryPrefs } from '../../helpers/sample-review.ts';
import { ymdToDay } from '../../../app/src/engine/dates.ts';
import {
  ERROR_CARD_WORDING, ERROR_MESSAGE_MAX, errorCardOf, errorMessageOf, sectionErrorOf, sectionErrorReason,
  type SectionErrorRecord,
} from '../../../app/src/views/error-card.ts';
import { exportGate } from '../../../app/src/views/validation-panel.ts';
import { severityGateOf } from '../../../app/src/engine/validate/severity-gate.ts';
import { acknowledgeAllCatalogue } from '../../helpers/catalogue-ack.ts';

const FILE = path.join(REPO, 'app', 'src', 'ui', 'components', 'error-card.tsx');
type Boundary = {
  state: { error: SectionErrorRecord | null };
  setState(u: Partial<{ error: SectionErrorRecord | null }>): void;
  componentDidCatch(err: unknown): void;
  componentDidMount(): void;
  render(): unknown;
};
type BoundaryCtor = new (props: Record<string, unknown>) => Boundary;

const ANALYTICS = { id: 'analytics', n: 4, title: 'Analytics' };

/** Mounts a boundary as Preact does: its children are drawn; a throw goes to componentDidCatch and the card is drawn. */
async function mount(children: unknown, section = ANALYTICS) {
  const mod = await loadTsx(FILE);
  const Ctor = mod['SectionBoundary'] as BoundaryCtor;
  const errors: SectionErrorRecord[] = [];
  const shown: string[] = [];
  const b = new Ctor({ section, onError: (e: SectionErrorRecord) => errors.push(e), onShown: (id: string) => shown.push(id), children });
  b.setState = (u) => { b.state = { ...b.state, ...u }; };
  let text: string;
  try {
    text = render(b.render()).text;
  } catch (err) {
    b.componentDidCatch(err);
    text = render(b.render()).text;
  }
  b.componentDidMount();
  return { text, errors, shown, byId: render(b.render()).byId };
}

function Thrower(): never {
  throw new Error('<img src=x onerror=alert(1)> forced in a test section');
}
function Fine() {
  return h('p', null, 'Section content.');
}

function accepted(): Store {
  const store = createStore({ wiring: nodeWiring(), prefs: memoryPrefs().prefs, logos: [] });
  store.dispatch({ type: 'file-picked', fileName: 'syn-standard.xlsx', bytes: fixtureById('syn-standard').bytes });
  store.dispatch({ type: 'accept' });
  store.dispatch({ type: 'as-on', day: ymdToDay(2026, 9, 30) });
  assert.equal(store.get().upload.stage, 'review');
  acknowledgeAllCatalogue(store); // M13 item 3: the catalogue's gate is part of the export gate
  return store;
}

describe('the error card (views/error-card.ts)', () => {
  test('the message of anything thrown: an Error, a text, an object, nothing; cut past the limit', () => {
    assert.equal(errorMessageOf(new Error('x is undefined')), 'x is undefined');
    assert.equal(errorMessageOf('plain text'), 'plain text');
    assert.equal(errorMessageOf({ toString: () => 'an object' }), 'an object');
    assert.equal(errorMessageOf(new Error('')), 'no message given');
    assert.equal(errorMessageOf(new Error('a\n  b')), 'a b');
    const long = errorMessageOf(new Error('y'.repeat(ERROR_MESSAGE_MAX + 50)));
    assert.equal(long, `${'y'.repeat(ERROR_MESSAGE_MAX)} (message cut)`);
  });

  test('the card names the section by number and title and says the rest still works', () => {
    const card = errorCardOf(sectionErrorOf(ANALYTICS, new Error('boom')));
    assert.equal(card.heading, 'Section 4, Analytics, could not be shown');
    assert.equal(card.message, 'boom');
    assert.match(card.sentence, /downloads are blocked while it stands/);
    assert.equal(card.rest, 'The rest of the page still works: the other sections and the review are not affected.');
    assert.equal(ERROR_CARD_WORDING, 'default awaiting the owner');
    assert.equal(sectionErrorReason(sectionErrorOf(ANALYTICS, 'x')), 'Section 4, Analytics, could not be shown (an error on the page), so the files are not produced until it shows again.');
  });
});

describe('the boundary (ui/components/error-card.tsx)', () => {
  test('a forced throw in a test section shows its card, with the message as text, and tells the store once', async () => {
    const m = await mount(h(Thrower, null));
    assert.match(m.text, /^Section 4, Analytics, could not be shown /);
    assert.match(m.text, /Error: <img src=x onerror=alert\(1\)> forced in a test section/);
    assert.match(m.text, /The rest of the page still works/);
    assert.equal(m.errors.length, 1);
    assert.equal(m.errors[0]!.sectionId, 'analytics');
    assert.deepEqual(m.shown, [], 'a section that threw is never reported as shown');
    assert.ok(m.byId.has('error-card-analytics'));
  });

  test('a section that draws without error shows its content and is reported as shown', async () => {
    const m = await mount(h(Fine, null), { id: 'overview', n: 2, title: 'Overview' });
    assert.equal(m.text, 'Section content.');
    assert.deepEqual(m.errors, []);
    assert.deepEqual(m.shown, ['overview']);
  });
});

describe('the store and the downloads (U-56)', () => {
  test('section 4 in error: section 2 still has its review, the downloads are blocked and name section 4; nothing joins the results', async () => {
    const store = accepted();
    const before = store.get();
    assert.equal(exportGateOf(before).canExport, true);
    const issues = before.review!.issues;
    const m = await mount(h(Thrower, null));
    store.dispatch({ type: 'section-error', error: m.errors[0]! });
    const s = store.get();
    assert.ok(s.vm !== null && s.review !== null, 'the review and the overview are still there');
    assert.equal(s.review!.issues, issues, 'the error is not a validation result');
    const gate = exportGateOf(s);
    assert.equal(gate.canExport, false);
    assert.deepEqual(gate.reasons, [sectionErrorReason(m.errors[0]!)]);
    await assert.rejects(store.exportDeck(), /Export refused: Section 4, Analytics, could not be shown/);
    await assert.rejects(store.exportWorkbook(), /Export refused: Section 4, Analytics/);
  });

  test('the same error again changes nothing; the section shown again lifts the block', async () => {
    const store = accepted();
    const e = sectionErrorOf(ANALYTICS, new Error('boom'));
    store.dispatch({ type: 'section-error', error: e });
    let calls = 0;
    store.subscribe(() => { calls += 1; });
    store.dispatch({ type: 'section-error', error: { ...e } });
    store.dispatch({ type: 'section-shown', sectionId: 'overview' });
    assert.equal(calls, 0);
    store.dispatch({ type: 'section-shown', sectionId: 'analytics' });
    assert.equal(calls, 1);
    assert.deepEqual(store.get().sectionErrors, []);
    assert.equal(exportGateOf(store.get()).canExport, true);
    await store.exportWorkbook();
  });

  test('a new base file and Remove clear the records (KI-001)', () => {
    const store = accepted();
    store.dispatch({ type: 'section-error', error: sectionErrorOf(ANALYTICS, 'x') });
    store.dispatch({ type: 'file-picked', fileName: 'syn-standard.xlsx', bytes: fixtureById('syn-standard').bytes });
    assert.deepEqual(store.get().sectionErrors, []);
    store.dispatch({ type: 'section-error', error: sectionErrorOf(ANALYTICS, 'x') });
    store.dispatch({ type: 'remove' });
    assert.deepEqual(store.get().sectionErrors, []);
  });

  test('the review gate (gateOf, I-42) keeps its no: a section error only adds a reason, after the Blocking ones', () => {
    const blocking = { id: 'b:1', ruleId: 'b', scope: { kind: 'file', sourceId: 's' }, message: 'B.', severity: 'Blocking', blocksPublication: true, resolution: 'none', status: 'open' } as const;
    const high = { ...blocking, id: 'h:2', ruleId: 'h', message: 'H.', severity: 'High', blocksPublication: false, resolution: 'analyst-decision' } as const;
    const err = sectionErrorOf(ANALYTICS, 'x');
    const g = exportGate({ issues: [blocking, high] as never, gate: { blocking: 1, highOpen: 1, canExport: false, reasons: ['B.', 'H.'] }, sectionErrors: [err], catalogue: severityGateOf([]), catalogueError: null });
    assert.equal(g.canExport, false);
    assert.deepEqual(g.reasons, ['B.', sectionErrorReason(err), 'H.']);
    const none = exportGate({ issues: [], gate: { blocking: 0, highOpen: 0, canExport: false, reasons: ['Other.'] }, sectionErrors: [], catalogue: severityGateOf([]), catalogueError: null });
    assert.deepEqual(none, { blocking: 0, highOpen: 0, canExport: false, reasons: ['Other.'] });
  });
});
