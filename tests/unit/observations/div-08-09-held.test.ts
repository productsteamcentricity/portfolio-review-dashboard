// covers: M5b E-131 Q-30 D-039
// W-60c (financial delta pass on 7dbe3c5): every clause on a DIV-08 / DIV-09 card states an ENGINE figure under its true name, and
// every fund the rule should judge is either compared or NAMED as not compared.
//   B3 (a) the proxy's unmatched part comes only from the engine's `unkeyed.proxy`, never from the row's coverage; (b) a sleeve
//      holding a fund with no figure of its own (no look-through record) is not judged, naming the fund and the reason; (c) every
//      count of funds is the number HELD in the category in the scope, with both numbers when fewer were compared.
//   H2 "tested on N of M": M counts every active equity scheme the rule should judge held in the scope, with or without a company
//      list; each of the M - N is named; a fund whose category cannot be read is listed as "category not known".
// The reviewer's case on the embedded data: Bandhan Large Cap, Canara Rob Large Cap and a Large Cap fund with no look-through
// record ("Sample Lima Large Cap Fund-Reg(G)", synthetic), 1 Cr each, on the family, client and adviser scopes. The proxy of the
// Nifty 100 (Axis Nifty 100 Index Fund) is fully matched (unkeyed.proxy 0), so no proxy sentence may appear; the old card said
// "only 65.93% of the proxy fund's portfolio is matched" (2/3 x 0.989, the sleeve's own coverage) and "the 2 Large Cap funds".

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { bookRow, committedLookthroughContext, committedLookthroughSources, committedRatingMap } from '../../helpers/lookthrough.ts';
import { committedMatchContext } from '../../helpers/match-blocks.ts';
import { bookBytes } from '../../fixtures/make-books.ts';
import { loadSheetJS } from '../../helpers/sheetjs.ts';
import { isLoaded, loadBaseFile } from '../../../app/src/ingest/load-base.ts';
import { resolveHoldings } from '../../../app/src/engine/match/resolve-holdings.ts';
import { lookthroughForReview } from '../../../app/src/engine/lookthrough/review-lookthrough.ts';
import { categoryIndexRows, proxiesOf, type IndexResults } from '../../../app/src/engine/lookthrough/index-proxy.ts';
import { compositionFor, indexStateOf, observationsVM } from '../../../app/src/views/observations-vm.ts';
import { composeRun } from '../../../app/src/observations/compose.ts';
import { evaluateRules } from '../../../app/src/observations/framework.ts';
import { CARD_NOTES_FILL, DIV_08, div08OutcomeNote, type CategoryRow } from '../../../app/src/observations/rules/div-08.ts';
import { DIV_09 } from '../../../app/src/observations/rules/div-09.ts';
import { FUNDS_BY_CATEGORY_INDEX, SLEEVES_BY_CATEGORY_INDEX } from '../../../app/src/observations/adapter.ts';
import { FILE_BLOCK_TEXT, fixtureById, nodeWiring } from '../../helpers/node-wiring.ts';
import { memoryPrefs } from '../../helpers/sample-review.ts';
import { createStore } from '../../../app/src/ui/store.ts';
import { ymdToDay } from '../../../app/src/engine/dates.ts';
import { scopeOptions } from '../../../app/src/views/scope-options.ts';
import { pageIndexProxies } from '../../../app/src/data/index-proxy-sources.ts';
import type { Value } from '../../../app/src/model/value.ts';

const CR = 1e7;
const BANDHAN = 'Bandhan Large Cap Fund-Reg(G)';
const CANARA = 'Canara Rob Large Cap Fund-Reg(G)';
const LIMA = 'Sample Lima Large Cap Fund-Reg(G)'; // synthetic: no look-through record

function world(rows: Array<[name: string, cat: string, client: string]>) {
  const s = committedLookthroughSources();
  const proxies = proxiesOf({ EQUITY_ANALYTICS: s.EQUITY_ANALYTICS, MF_PERF: s.MF_PERF, STOCK_RET: s.STOCK_RET, asOn: s.asOn.EQUITY_ANALYTICS });
  const book = rows.map(([name, cat, client], i) => bookRow({ name, asset: 'Equity', client, dist: 'North', amc: 'X', cat, folio: `F${i}`, mv: 1 * CR }));
  const xlsx = loadSheetJS();
  const loaded = loadBaseFile(bookBytes(xlsx, book), 'b.xlsx', xlsx, { now: () => '2026-10-24T00:00:00.000Z' });
  if (!isLoaded(loaded)) throw new Error('the synthetic book did not load');
  const holdings = resolveHoldings(loaded.base.holdings, committedMatchContext()).holdings;
  const review = { clients: loaded.base.clients, distributors: loaded.base.distributors, holdings };
  const lt = lookthroughForReview(review, committedLookthroughContext(), { ratingMap: committedRatingMap(), amcCapPct: 20 });
  const ix = indexStateOf(proxies, holdings);
  const scopes = lt.scopes.map((sc) => ({ label: sc.basis.label, kind: sc.basis.scope.kind, comp: compositionFor({ result: lt, error: null }, sc.basis.key, 'RO', '2026-10-31', undefined, ix).composition }));
  return { scopes };
}
type Comp = ReturnType<typeof world>['scopes'][number]['comp'];
const notFired = (c: Comp, id: string) => c.notFired.find((r) => r.ruleId === id)!;
const cardsOf = (c: Comp, id: string) => c.shown.filter((x) => x.observation.ruleId === id);

describe('W-60c B3: the reviewer\'s three-fund Large Cap sleeve (one fund without look-through), on every scope', () => {
  const { scopes } = world([[BANDHAN, 'Large Cap Fund', 'Sample Client A'], [CANARA, 'Large Cap Fund', 'Sample Client A'], [LIMA, 'Large Cap Fund', 'Sample Client A']]);
  const kinds = new Set(scopes.map((s) => s.kind));

  test('the scopes under test: the family, the client and the adviser', () => {
    for (const k of ['family', 'client', 'advisor']) assert.ok(kinds.has(k as never), `${k} in ${[...kinds].join(', ')}`);
  });

  for (const s of scopes) {
    test(`${s.label}: DIV-09 is not evaluated, naming the fund without look-through and both counts (2 of the 3 held)`, () => {
      const r = notFired(s.comp, 'DIV-09');
      assert.ok(r && r.kind === 'not-evaluated', JSON.stringify(r));
      const why = r.kind === 'not-evaluated' ? r.missing[0]!.reason : '';
      assert.match(why, /Large Cap Fund: 2 of the 3 funds held in the sleeve have a figure of their own; without one: Sample Lima Large Cap Fund-Reg\(G\) \(no look-through record for this fund\)/);
      assert.equal(cardsOf(s.comp, 'DIV-09').length, 0, 'no DIV-09 card: the sleeve is not judged');
      const all = [...s.comp.shown.map((x) => x.text?.full ?? ''), JSON.stringify(s.comp.notFired)].join('\n');
      assert.doesNotMatch(all, /proxy fund's portfolio is matched|65\.93%/, 'no sentence infers the proxy\'s coverage from the sleeve\'s');
      assert.doesNotMatch(all, /the 2 Large Cap funds/, 'never the count of compared funds as the count held');
    });

    test(`${s.label}: DIV-08 counts the fund without look-through in M and names it`, () => {
      const outcome = [...cardsOf(s.comp, 'DIV-08').map((x) => x.observation.fills![CARD_NOTES_FILL]!), JSON.stringify(notFired(s.comp, 'DIV-08') ?? '')].join('\n');
      assert.match(outcome, /tested on 2 of 3 active equity funds; not compared: Sample Lima Large Cap Fund-Reg\(G\): no look-through record for this fund/);
    });
  }
});

describe('W-60c B3 (a): the proxy sentence prints the engine\'s proxy figure, and only it', () => {
  const val = (v: unknown): Value<unknown> => ({ kind: 'value', v, unit: 'pct', prov: { sources: [], method: 't' } });
  const sleeve = {
    key: 'Flexi Cap Fund', label: 'Flexi Cap Fund', kind: 'sleeve', funds: 2, category: 'Flexi Cap Fund', passive: false, equityScheme: true, index: 'Nifty 500', proxyFund: 'P', proxyAsOn: '2026-10-31',
    activeShare: 32.874, overlap: 67.126, coverage: 0.6, unkeyedShare: 0.1,
    members: [{ key: 'a', label: 'A Fund', activeShare: 35, overlap: 65 }, { key: 'b', label: 'B Fund', activeShare: 72.874, overlap: 27.126 }],
  };
  const evidence = (row: object) => composeRun(evaluateRules([DIV_09], { scopeKey: 'family', mode: 'RO', asOf: '2026-10-31', metrics: { [SLEEVES_BY_CATEGORY_INDEX]: val([row]) } }), [DIV_09]).shown[0]!.text!.parts.evidence;

  test('a proxy partly unmatched (unkeyed.proxy 0.33333): its own sentence, 33.33%, next to the sleeve\'s own 10.00%', () => {
    const t = evidence({ ...sleeve, proxyUnkeyedShare: 0.33333 });
    assert.match(t, /; 10\.00% of the sleeve is cash or holdings that cannot be matched to a listed company, and counts as different from the index; 33\.33% of the proxy fund's portfolio is cash or holdings that cannot be matched to a listed company\.$/);
    assert.doesNotMatch(t, /60\.00%|only/, 'the combined coverage (0.6) is never printed');
  });

  test('the engine gives no proxy figure, or the proxy is matched at or above coverage_qualify: no proxy sentence (never inferred)', () => {
    for (const p of [undefined, 0, 0.2]) assert.doesNotMatch(evidence({ ...sleeve, proxyUnkeyedShare: p }), /proxy fund's portfolio/, String(p));
  });

  test('the same on a fund card (DIV-08)', () => {
    const fund = { key: 'R', label: 'R Fund', kind: 'fund', funds: 1, category: 'Value / Contra Fund', passive: false, equityScheme: true, index: 'Nifty 500', proxyFund: 'P', proxyAsOn: '2026-10-31', activeShare: 35, overlap: 65, coverage: 0.5, unkeyedShare: 0.25, proxyUnkeyedShare: 0.25 };
    const t = composeRun(evaluateRules([DIV_08], { scopeKey: 'family', mode: 'RO', asOf: '2026-10-31', metrics: { [FUNDS_BY_CATEGORY_INDEX]: val([fund]) } }), [DIV_08]).shown[0]!.text!.parts.evidence;
    assert.match(t, /; 25\.00% of the fund is cash or holdings that cannot be matched to a listed company, and counts as different from the index; 25\.00% of the proxy fund's portfolio is cash or holdings that cannot be matched to a listed company\.$/);
    assert.doesNotMatch(t, /50\.00%/);
  });
});

describe('W-60c H2: "tested on N of M" counts every fund the rule should judge', () => {
  test('family-a, the family: 4 of 5; Sample Unknown Opportunities Fund (no look-through) counted and named', () => {
    const store = createStore({ wiring: nodeWiring(), prefs: memoryPrefs().prefs, logos: [] });
    const f = fixtureById('family-a');
    store.dispatch({ type: 'file-picked', fileName: 'family-a.xlsx', bytes: f.bytes });
    store.dispatch({ type: 'accept' });
    store.dispatch({ type: 'as-on', day: ymdToDay(2026, 9, 30) });
    const st = store.get();
    const fam = scopeOptions(st.lookthrough.result, null, st.review.clients)[0]!;
    assert.equal(fam.label, 'Family');
    const vm = observationsVM(compositionFor(st.lookthrough, fam.key, 'RO', '2026-09-30', { performance: st.performance, holdings: st.review.holdings }, indexStateOf(pageIndexProxies(FILE_BLOCK_TEXT), st.review.holdings)).composition, {});
    const card = vm.groups.flatMap((g) => g.items).find((c) => c.ruleId === 'DIV-08')!;
    const line = card.statusNotes.find((n) => n.startsWith('DIV-08 on this scope:'))!;
    assert.match(line, /^DIV-08 on this scope: tested on 4 of 5 active equity funds; not compared: Sample Unknown Opportunities Fund: no look-through record for this fund; outside this rule: /);
    assert.match(line, /2 funds: not an equity scheme with an index of its own \([^)]*\) \(360 ONE Multi Asset Allocation Fund-Reg\(G\), /); // W-64b F1: grouped by reason
  });

  test('a fund whose category cannot be read is counted and listed as "category not known", never dropped', () => {
    const rows: CategoryRow[] = [
      { key: 'a', label: 'A Value Fund', kind: 'fund', funds: 1, category: 'Value / Contra Fund', passive: false, equityScheme: true, index: 'Nifty 500', proxyFund: 'P', proxyAsOn: null, activeShare: 60, overlap: 40 },
      { key: 'u', label: 'U Fund', kind: 'fund', funds: 1, category: null, passive: false, equityScheme: true, index: null, proxyFund: null, proxyAsOn: null, why: 'category not known: its holdings give no category, or different ones' },
    ];
    assert.equal(div08OutcomeNote(rows, true), 'tested on 1 of 2 active equity funds; not compared: U Fund: category not known: its holdings give no category, or different ones');
  });

  test('the engine: a held fund with no category and no record is a row with "category not known"', () => {
    const r: IndexResults = { scope: 's', byIndex: [], held: [{ key: 'name:U', label: 'U Fund', category: null, equityScheme: true, hasCompanies: false, why: 'no look-through record for this fund' }] };
    const rows = categoryIndexRows(r);
    assert.equal(rows.length, 1);
    assert.match(rows[0]!.why!, /^category not known/);
  });
});
