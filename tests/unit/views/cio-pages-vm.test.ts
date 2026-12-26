// covers: CR-0020 D239 D-026 KI-001 insights page text
// CR-0020 (W-202): the two CIO pages' view-models over the shared insight engine (views/cio-pages-vm.ts) and the store's
// state for them. Known answers:
//   - the eight fixture books (tests/fixtures/insight-books.ts through the engine's own book runner): every item of page 1
//     prints the engine's PageText item exactly, in order, under the same headings; page 2's opening and lines are the
//     engine's; the reading column is the owner's seven labels only;
//   - the two parity books (family-a, sweep-1) through the store: the run the screen and the deck read gives the same
//     PageText as the adapter called directly on the same review, look-through and returns (the engine's own path);
//   - deck ticks default on for the overall view, needs attention and what is right, off for to confirm and nothing to
//     report; an edit keeps its finding ids and fingerprint, is stale when the fingerprint moves, and "back" removes it;
//   - a scope switch gives that scope's run; a new base file clears the edits and ticks (nothing carries to the next family);
//   - a Screener rank fed into the facts changes no printed figure into a rank: no rank in any table or evidence line.
// Synthetic books only.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { case1, case2, case3, case4, case5, case6, case7, case8 } from '../../fixtures/insight-books.ts';
import { bookFacts } from '../../helpers/insight-books-run.ts';
import { runInsights } from '../../../app/src/insights/index.ts';
import { OWNER_LABELS } from '../../../app/src/insights/language/index.ts';
import {
  CIO_DECK_DEFAULT, CIO_NO_EQUITY_FUND, CIO_ZERO_SHARE, CIO_STALE, cioDeckPage1, cioEditOf, cioFactsOf, cioPage1VM, cioPage2VM, cioRunOf, NO_CIO, type CioRefs, type CioRun,
} from '../../../app/src/views/cio-pages-vm.ts';
import { cioRunOfState, cioStateOf, createStore, type Store } from '../../../app/src/ui/store.ts';
import { nodeWiring } from '../../helpers/node-wiring.ts';
import { memoryPrefs } from '../../helpers/sample-review.ts';
import { refdataBlock } from '../../helpers/legacy-engine.ts';
import { buildStockIndex } from '../../../app/src/engine/lookthrough/company.ts';
import { bookById } from '../../parity/both-books.ts';
import { dayToIso } from '../../../app/src/engine/dates.ts';
import type { ErTable } from '../../../app/src/engine/cost.ts';
import type { PortfolioFacts } from '../../../app/src/insights/facts.ts';

/** The run of a CioRun that has one (the test fails on a reason). */
function ran(r: CioRun | null | undefined): Extract<CioRun, { run: unknown }> {
  assert.ok(r && !('why' in r), `no run: ${JSON.stringify(r && 'why' in r ? r.why : r)}`);
  return r as Extract<CioRun, { run: unknown }>;
}

const CASES = [case1, case2, case3, case4, case5, case6, case7, case8].map((c) => c());
const runOf = (facts: PortfolioFacts) => ({ run: runInsights(facts), facts });
const books = new Map<string, ReturnType<typeof runOf>>();
const book = (id: string) => {
  let r = books.get(id);
  if (!r) { const c = CASES.find((x) => x.id === id)!; r = runOf(bookFacts(c.id, c.book, (c as { bonds?: unknown[][] }).bonds)); books.set(id, r); }
  return r;
};

const meta = refdataBlock('FUND_MGR_META') as { asOf?: string } | null;
const REFS: CioRefs = {
  erTable: refdataBlock('MF_ER_TABLE') as unknown as ErTable, fundManagers: refdataBlock('FUND_MGR') as Record<string, unknown>,
  ...(meta?.asOf ? { fundManagersAsOf: meta.asOf } : {}), stocks: buildStockIndex(refdataBlock('STOCK_RET') as never),
};

function storeOf(id: string): Store {
  const b = bookById(id as never);
  const store = createStore({ wiring: nodeWiring(), prefs: memoryPrefs().prefs, logos: [] });
  store.dispatch({ type: 'file-picked', fileName: `${id}.xlsx`, bytes: b.base });
  store.dispatch({ type: 'accept' }); store.dispatch({ type: 'ips-profile', profile: 1 }); /* Balanced, chosen (CR-0037: none is assumed) */
  store.dispatch({ type: 'as-on', day: b.asOn.day });
  if (b.irr) { store.dispatch({ type: 'irr-picked', fileName: `${id}-irr.xlsx`, bytes: b.irr }); store.dispatch({ type: 'irr-accept' }); }
  assert.equal(store.get().upload.stage, 'review');
  return store;
}

describe('CIO pages: the view-models print the engine\'s page text exactly (eight fixture books)', () => {
  for (const c of CASES) {
    test(`${c.id}: page 1 items and headings, page 2 opening, lines and readings`, () => {
      const r = book(c.id);
      const p1 = r.run.text.page1!;
      const vm = cioPage1VM(r)!;
      assert.deepEqual(vm.sections.map((s) => s.heading), p1.sections.map((s) => s.heading));
      assert.deepEqual(vm.sections.map((s) => s.items.map((i) => i.generated)), p1.sections.map((s) => s.items.map((i) => i.text)));
      assert.deepEqual(vm.sections.map((s) => s.items.map((i) => i.text)), p1.sections.map((s) => s.items.map((i) => i.text)), 'no edit: the engine text');
      for (const s of vm.sections) for (const i of s.items) {
        assert.equal(i.inDeck, s.kind === 'right' && CIO_ZERO_SHARE.test(i.text) ? false : CIO_DECK_DEFAULT[s.kind], 'the default tick; a 0.0% "what is right" item off');
        if (i.tag !== null) assert.ok(['partial data', 'to confirm'].includes(i.tag), i.tag);
        assert.equal(i.evidence.basis, `Basis: ${i.evidence.basis.slice(7)}`);
        assert.ok(i.evidence.basis.length > 7);
        for (const f of i.evidence.figures) assert.doesNotMatch(f.label, /rank|score/i);
        for (const id of i.evidence.ids.figures) assert.doesNotMatch(id, /rank|score/i);
      }
      // W-201 round 2: a folded item prints no item; its rows stay reachable from the item it was folded into
      for (const fo of r.run.page1?.folded ?? []) {
        assert.ok(!vm.sections.some((x) => x.items.some((i) => i.findingIds[0] === fo.findingId)), `${fo.findingId} folded, not printed`);
        const host = vm.sections.flatMap((x) => x.items).find((i) => i.findingIds.includes(fo.into));
        if (host) assert.ok(host.evidence.ids.tests.includes(fo.testId), `${fo.testId} in the basis of its host`);
      }
      const p2 = cioPage2VM(r)!;
      const t2 = r.run.text.page2;
      if (t2) {
        assert.equal(p2.mode, 'page');
        if (p2.mode === 'page') {
          assert.equal(p2.opening, t2.sections.find((s) => s.heading === 'Opening')!.items[0]!.text);
          for (const l of p2.lines) assert.ok(t2.sections.some((s) => s.heading === l.heading && s.items.some((i) => i.text === l.text)));
          for (const f of p2.funds) for (const part of f.reading.split('; ')) assert.ok((OWNER_LABELS as readonly string[]).includes(part), `${f.label}: ${part}`);
          assert.equal(p2.funds.length, r.run.page2!.equityFunds.count);
          const nmf = r.run.page2!.notMutualFunds;
          assert.equal(p2.lines.some((l) => l.heading === 'Not mutual funds'), Boolean(nmf && nmf.count > 0), 'the not-mutual-funds line where the engine gives it');
        }
      } else assert.equal(p2.mode, 'line');
    });
  }
});

describe('CIO pages: the store\'s run is the adapter\'s (parity books)', () => {
  for (const id of ['family-a', 'sweep-1']) {
    test(`${id}: the same PageText as nextFactsWithDetail on the same inputs`, () => {
      const s = storeOf(id).get();
      const r = ran(cioRunOfState(s, REFS));
      assert.ok(!('why' in r));
      const scope = s.lookthrough.result!.scopes.find((x) => x.basis.key === 'family')!;
      const direct = cioFactsOf({ review: s.review!, lookthrough: s.lookthrough.result, lookthroughError: null, scopeKey: 'family', performance: s.performance, irrReturns: s.irr.returns, ipsProfile: s.ipsProfile, readings: null, refs: REFS }, scope, dayToIso((s.review!.asOn as { v: number }).v as never));
      assert.deepEqual(r.run.text, runInsights(direct).text);
      assert.equal(r.facts.scopeKey, 'family');
      // the memo: the same inputs give the same run object; peek gives it too once made
      assert.equal(cioRunOfState(s, REFS), r);
      assert.equal(cioRunOfState(s, REFS, true), r);
    });
  }
});

describe('CIO pages: edits, ticks, scope and family', () => {
  test('an edit keeps the finding ids and fingerprint; stale when the evidence moves; back gives the engine text', () => {
    const store = storeOf('sweep-1');
    const s0 = store.get();
    const r = ran(cioRunOfState(s0, REFS));
    assert.ok(!('why' in r));
    const vm0 = cioPage1VM(r, cioStateOf(s0))!;
    const item = vm0.sections.find((x) => x.kind === 'attention')!.items[0]!;
    const rec = cioEditOf(item, vm0.scopeKey, 'The analyst\'s own words about this matter.');
    assert.equal(rec.fingerprint, item.fingerprint);
    assert.equal(rec.textGenerated, item.generated);
    assert.match(rec.ruleId, /^CIO-/);
    store.dispatch({ type: 'cio-edit', ...rec });
    const s1 = store.get();
    const vm1 = cioPage1VM(r, cioStateOf(s1))!;
    const edited = vm1.sections.find((x) => x.kind === 'attention')!.items[0]!;
    assert.equal(edited.text, 'The analyst\'s own words about this matter.');
    assert.equal(edited.generated, item.generated);
    assert.deepEqual(edited.findingIds, item.findingIds);
    assert.equal(edited.edit!.stale, false);
    assert.ok(s1.exportLog.length > s0.exportLog.length, 'an audit entry');
    // the evidence moves: the same key, another fingerprint
    const moved = { ...cioStateOf(s1), edits: { [item.key]: { ...cioStateOf(s1).edits[item.key]!, fingerprint: 'fp1_0000000000000000' } } };
    const stale = cioPage1VM(r, moved)!.sections.find((x) => x.kind === 'attention')!.items[0]!;
    assert.equal(stale.edit!.stale, true);
    assert.equal(CIO_STALE, 'figures changed since this edit');
    // the deck sets a stale edit aside and prints the engine's text
    const deck = cioDeckPage1(cioPage1VM(r, moved)!, () => true);
    assert.equal(deck.sections.find((x) => x.kind === 'attention')!.items[0]!.text, item.generated);
    assert.deepEqual(deck.setAside, [{ kind: 'stale' }]);
    store.dispatch({ type: 'cio-revert', key: item.key });
    assert.deepEqual(cioStateOf(store.get()).edits, {});
    assert.equal(cioPage1VM(r, cioStateOf(store.get()))!.sections.find((x) => x.kind === 'attention')!.items[0]!.text, item.generated);
  });

  test('ticks: the defaults, an untick leaves the item out of the deck, the earlier cards are off until ticked', () => {
    const store = storeOf('sweep-1');
    const r = ran(cioRunOfState(store.get(), REFS));
    assert.ok(!('why' in r));
    const vm = cioPage1VM(r, cioStateOf(store.get()))!;
    const deck0 = cioDeckPage1(vm, () => true);
    assert.deepEqual(deck0.sections.map((x) => x.kind), vm.sections.map((x) => x.kind).filter((k) => k !== 'confirm' && k !== 'nothing'));
    const first = vm.sections.find((x) => x.kind === 'attention')!.items[0]!;
    store.dispatch({ type: 'cio-tick', key: first.key, on: false });
    const deck1 = cioDeckPage1(cioPage1VM(r, cioStateOf(store.get()))!, () => true);
    assert.ok(!deck1.sections.flatMap((x) => x.items).some((i) => i.text === first.generated));
    const confirm = vm.sections.find((x) => x.kind === 'confirm');
    if (confirm) {
      store.dispatch({ type: 'cio-tick', key: confirm.items[0]!.key, on: true });
      assert.ok(cioDeckPage1(cioPage1VM(r, cioStateOf(store.get()))!, () => true).sections.some((x) => x.kind === 'confirm'));
    }
    assert.equal(cioStateOf(store.get()).earlierInDeck, false);
    store.dispatch({ type: 'cio-earlier-deck', on: true });
    assert.equal(cioStateOf(store.get()).earlierInDeck, true);
  });

  test('a scope switch gives the scope\'s own run; a new base file clears the edits and ticks', () => {
    const store = storeOf('family-a');
    const s = store.get();
    const client = s.lookthrough.result!.scopes.find((x) => x.basis.key.startsWith('client:'))!;
    const fam = ran(cioRunOfState(s, REFS));
    store.dispatch({ type: 'scope-picked', key: client.basis.key });
    const cl = ran(cioRunOfState(store.get(), REFS));
    assert.ok(!('why' in fam) && !('why' in cl));
    assert.equal(cl.run.scopeKey, client.basis.key);
    assert.notEqual(cl.run.scopeKey, fam.run.scopeKey);
    const vm = cioPage1VM(cl, cioStateOf(store.get()))!;
    const item = vm.sections[0]!.items[0]!;
    store.dispatch({ type: 'cio-edit', ...cioEditOf(item, vm.scopeKey, 'Kept for this family only.') });
    store.dispatch({ type: 'cio-tick', key: item.key, on: false });
    store.dispatch({ type: 'cio-earlier-deck', on: true });
    assert.equal(Object.keys(cioStateOf(store.get()).edits).length, 1);
    const b = bookById('sweep-1');
    store.dispatch({ type: 'file-picked', fileName: 'sweep-1.xlsx', bytes: b.base });
    assert.deepEqual(cioStateOf(store.get()), NO_CIO);
    store.dispatch({ type: 'accept' }); store.dispatch({ type: 'ips-profile', profile: 1 }); /* Balanced, chosen (CR-0037: none is assumed) */
    assert.deepEqual(cioStateOf(store.get()), NO_CIO);
  });
});

describe('CIO pages: states and ranks', () => {
  test('no look-through or no as-on date: the reason, no page; too few equity funds: one line', () => {
    const s = storeOf('sweep-1').get();
    const base = { review: s.review!, lookthrough: null, lookthroughError: null, scopeKey: 'family', performance: null, irrReturns: null, ipsProfile: 0, readings: null, refs: REFS };
    const none = cioRunOf(base)!;
    assert.ok('why' in none && /no look-through data/.test(none.why));
    const noDate = cioRunOf({ ...base, review: { ...s.review!, asOn: { kind: 'missing', status: 'NOT AVAILABLE', reason: 'not typed' } } })!;
    assert.ok('why' in noDate && /as-on date/.test(noDate.why));
    // a book of one equity fund (case 4 has two): the line, never an empty table
    const r = book('case-4');
    const one = cioPage2VM({ ...r, run: { ...r.run, text: { ...r.run.text, page2: null }, page2: { ...r.run.page2!, mode: 'note', equityFunds: { ...r.run.page2!.equityFunds, count: 0 } } } })!;
    assert.deepEqual(one, { mode: 'line', title: 'Mutual Funds: how many funds do the same job', text: CIO_NO_EQUITY_FUND });
  });

  test('a pack-like rank in the facts reaches the readings and never a table or an evidence line', () => {
    const r0 = book('case-1');
    const funds = r0.facts.funds.map((f, i) => ({ ...f, reading: { ...f.reading, rank: { kind: 'value' as const, v: { rank: 7000 + i, of: 9137 }, unit: 'count' as const, prov: { sources: ['screener-pack'], method: 'test' } } } }));
    const r = runOf({ ...r0.facts, funds });
    const p1 = cioPage1VM(r)!;
    const p2 = cioPage2VM(r)!;
    const all = JSON.stringify([p1.sections.map((s) => s.items.map((i) => [i.text, i.evidence])), p2]);
    assert.doesNotMatch(all, /9,?137|\b7,?0\d\d\b/);
    assert.ok(r.run.results.some((x) => x.testId === 'CIO-D2' && x.kind === 'fired'), 'the ranks fed the reading');
  });
});
