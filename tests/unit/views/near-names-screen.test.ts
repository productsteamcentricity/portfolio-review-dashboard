// covers: E-19 U-45 CR-0075
// What the analyst reads and clicks of a fund name the app cannot match: the import report's lists (ui/components/import-report.tsx over
// views/matching.ts) on invented lists of schemes, and the quiet block beside the downloads (views/matching.ts unmatchedInDeck;
// ui/components/downloads-panel.tsx) on an invented book against the committed data.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { h } from 'preact';
import { buildMatchingSection, hasUnmatchedFunds, OTHER_FUND_TITLE, otherFundInDeck, unmatchedInDeck, UNMATCHED_TITLE, type DeckResults } from '../../../app/src/views/matching.ts';
import { confirmedName, nearNames, withConfirmedNames, type ConfirmedNames } from '../../../app/src/engine/match/near-names.ts';
import { bookCost, type ErTable } from '../../../app/src/engine/cost.ts';
import { mfAnalysis } from '../../../app/src/engine/mf-analysis.ts';
import { mfaSources } from '../../../app/src/data/mfa-sources.ts';
import { mfaAsOn } from '../../../app/src/views/mfa-vm.ts';
import type { Holding } from '../../../app/src/model/holding.ts';
import type { ImportReportVM } from '../../../app/src/views/import-report.ts';
import { createStore, type AppState, type Store } from '../../../app/src/ui/store.ts';
import { ymdToDay } from '../../../app/src/engine/dates.ts';
import { bookBytes } from '../../fixtures/make-books.ts';
import { held, NEAR, report } from '../../helpers/near-lists.ts';
import { FILE_BLOCK_TEXT, nodeWiring } from '../../helpers/node-wiring.ts';
import { refdataBlock } from '../../helpers/legacy-engine.ts';
import { loadTsx, render, type Rendered } from '../../helpers/render-tsx.ts';
import { memoryPrefs } from '../../helpers/sample-review.ts';
import { loadSheetJS, REPO } from '../../helpers/sheetjs.ts';
import { hold } from '../../helpers/tax-tab-book.ts';

type V = { type: unknown; props: Record<string, unknown> & { children?: unknown } };
const entry = (): Promise<Record<string, unknown>> => loadTsx(path.join(REPO, 'tests', 'helpers', 'import-report-entry.tsx'));
const DASHES = new RegExp(`[${String.fromCharCode(0x2013, 0x2014)}]`);

/** The section of some holdings of the invented lists, after some clicks. */
function section(hs: readonly Holding[], click: readonly string[] = []) {
  const near = nearNames(report(hs), hs, NEAR), names: Record<string, ReturnType<typeof confirmedName>> = {};
  for (const file of click) { const n = near.find((x) => x.file === file)!; names[n.id] = confirmedName(n, n.offers[0]!, hs); }
  const now = withConfirmedNames(hs, names as ConfirmedNames), r = report(now);
  return buildMatchingSection({ ...r, near: nearNames(r, now, NEAR) }, now, names as ConfirmedNames);
}
/** The report on screen, its buttons and what a click on one of them hands on. */
async function drawn(hs: readonly Holding[], click: readonly string[] = []): Promise<Rendered & { buttons: Array<{ label: string; text: string; press: () => string }> }> {
  const { ImportReport, options } = await entry() as { ImportReport: unknown; options: Record<string, unknown> };
  let said = '';
  const vm = { summary: '', fileName: 'book.xlsx', sheet: null, moneyUnit: '', sha256: '', sheetsTried: [], counts: [], skipped: [], excluded: [], questions: [], matching: section(hs, click) } as unknown as ImportReportVM;
  const node = (ImportReport as (p: unknown) => unknown), props = { report: vm, answers: {}, onAnswer: () => undefined, onUseFund: (id: string, key: string) => { said = `${id} | ${key}`; }, onTakeBack: (id: string) => { said = `back ${id}`; } };
  const buttons: Array<{ label: string; text: string; press: () => string }> = [];
  const walk = (n: unknown): void => {
    if (Array.isArray(n)) { n.forEach(walk); return; }
    if (!n || typeof n !== 'object' || !('props' in n)) return;
    const v = n as V;
    if (typeof v.type === 'function') { (options['__r'] as (x: unknown) => void)({ __c: { __h: [], props: v.props, setState: () => undefined } }); walk((v.type as (p: unknown) => unknown)(v.props)); return; }
    if (v.type === 'button') buttons.push({ label: String(v.props['aria-label']), text: render(v).text, press: () => { said = ''; (v.props['onClick'] as () => void)(); return said; } });
    walk(v.props.children);
  };
  walk(h(node as never, props as never));
  return { ...render(h(node as never, props as never), options), buttons };
}

describe('the import report', () => {
  test('one slip: the nearest name, the word that differs in the file and in the list, and a button that hands on that name and no other', async () => {
    const hs = [held('Sample Bluchip Fund - Regular Plan - Growth'), held('Sample Bluchip Fund - Regular Plan - Growth'), held('Quibble Opportunities Fund - Growth')];
    const r = await drawn(hs), list = r.byId.get('unmatched-list')!;
    assert.match(list, /^Sample Bluchip Fund - Regular Plan - Growth \(mutual fund, 2 holdings\) Nearest in the fund list: Sample Bluechip Fund-Reg\(G\)\. The file says "Bluchip", the list "Bluechip"\. Use this fund Quibble Opportunities Fund - Growth \(mutual fund\)$/);
    assert.deepEqual(r.buttons.map((b) => [b.text, b.label]), [['Use this fund', 'Use this fund: Sample Bluechip Fund-Reg(G), for Sample Bluchip Fund - Regular Plan - Growth']], 'a stranger has none');
    assert.equal(r.buttons[0]!.press(), 'sample bluchip fund - regular plan - growth | Sample Bluechip Fund-Reg(G)');
    assert.match(r.text, /A near name is used only when you say so\./);
    assert.doesNotMatch(r.text, DASHES);
  });

  test('several as near: the first is the nearest, the others are also near, each with its own button', async () => {
    const r = await drawn([held('Zeta Slver Fund - Growth')]);
    assert.equal(r.buttons.length, 3);
    assert.equal((r.text.match(/Nearest in the fund list/g) ?? []).length, 1);
    assert.equal((r.text.match(/Also near in the fund list/g) ?? []).length, 2);
    assert.equal(new Set(r.buttons.map((b) => b.press())).size, 3);
  });

  test('a Direct plan beside a list of Regular plans: why it is not offered, and no button', async () => {
    const r = await drawn([held('Zeta Stratgic Bond Fund - Direct Plan - Growth')]);
    assert.match(r.byId.get('unmatched-list')!, /The file says "Stratgic", the list "Strategic"\. The list has this fund in the Regular plan alone \(Zeta Strategic Bond Fund-Reg\(G\)\), and the holding is the Direct plan/);
    assert.deepEqual(r.buttons, []);
    assert.doesNotMatch(r.text, /A near name is used only/);
  });

  test('a match past the slip to another fund: shown as matched to it, with the fund of the mended name beside it', async () => {
    const r = await drawn([held('Sample Larg & Mid Cap Fund - Regular Plan - Growth')]);
    assert.match(r.byId.get('names-to-check')!, /^Sample Larg & Mid Cap Fund - Regular Plan - Growth \(mutual fund\), now matched to Sample Midcap Fund-Reg\(G\) Nearest in the fund list: Sample Large & Mid Cap Fund-Reg\(G\)\. The file says "Larg", the list "Large"\. Use this fund$/);
    assert.match(r.text, /Matched, but the spelling points to another fund A near name is used only when you say so\./);
    assert.equal(r.byId.get('unmatched-list'), undefined);
    assert.equal(r.buttons.length, 1);
  });

  test('confirmed: the list says so by the file\'s own name, and a button takes it back', async () => {
    const hs = [held('Sample Bluchip Fund - Growth'), held('Sample Larg & Mid Cap Fund - Growth'), held('Sample Midcap Fund - Growth')];
    const r = await drawn(hs, ['Sample Bluchip Fund - Growth', 'Sample Larg & Mid Cap Fund - Growth']);
    assert.match(r.byId.get('confirmed-names')!, /^Sample Bluchip Fund - Growth: matched to Sample Bluechip Fund-Reg\(G\), confirmed by the analyst\. The file says "Bluchip", the list "Bluechip"\. Take back Sample Larg & Mid Cap Fund - Growth: matched to Sample Large & Mid Cap Fund-Reg\(G\), confirmed by the analyst\./);
    assert.deepEqual(r.buttons.map((b) => [b.label, b.press()]), [['Take back: Sample Bluchip Fund - Growth', 'back sample bluchip fund - growth'], ['Take back: Sample Larg & Mid Cap Fund - Growth', 'back sample larg & mid cap fund - growth']]);
    assert.match(r.text, /Confirmed by the analyst \(a name misspelt in the file\) 2/);
    assert.match(r.text, /3 holdings are matched to reference data and 0 are unmatched\./);
    const both = await drawn([held('Sample Larg & Mid Cap Fund - Growth'), held('Sample Bluchip Fund - Growth')]);
    assert.equal((both.text.match(/A near name is used only/g) ?? []).length, 1, 'how a click works is said once, over the first list with an offer');
  });

  test('without a click the counts are those of before: no line of confirmed names', () => {
    assert.ok(section([held('Sample Midcap Fund - Growth')]).counts.every((c) => c.id !== 'confirmed'));
  });
});

describe('beside the downloads', () => {
  const A = 'Sample Client A', MF = 'Mutual Funds', HDFC = { amc: 'HDFC Mutual Fund' };
  const SLIP = 'HDFC Felxi Cap Fund - Regular Plan - Growth', RIGHT = 'HDFC Flexi Cap Fund - Regular Plan - Growth', STRANGER = 'Quibble Opportunities Fund - Growth';
  function opened(names: readonly string[]): Store {
    const store = createStore({ wiring: nodeWiring(), prefs: memoryPrefs().prefs, logos: [] });
    store.dispatch({ type: 'file-picked', fileName: 'book.xlsx', bytes: bookBytes(loadSheetJS(), [
      hold(A, 'HDFC Corporate Bond Fund - Regular Plan - Growth', 'Corporate Bond Fund', 'Debt', MF, 3000, 90000, 100000, HDFC),
      ...names.map((n, i) => hold(A, n, i === 0 ? 'Flexi Cap Fund' : 'Thematic Fund', 'Equity', MF, 100, 40000, i === 0 ? 300 : 99700 / Math.max(1, names.length - 1), HDFC)),
      hold(A, 'Sample Industries Limited', 'Direct Equity', 'Equity', 'Equity', 40, 40000, 200000, { amc: '' }),
    ]) });
    store.dispatch({ type: 'accept' });
    store.dispatch({ type: 'as-on', day: ymdToDay(2026, 9, 30) });
    assert.equal(store.get().upload.stage, 'review');
    return store;
  }
  const results = (s: AppState): DeckResults => ({
    performance: s.performance, lookthrough: s.lookthrough.result, ratios: mfAnalysis({ holdings: s.review!.holdings, ...mfaSources(mfaAsOn(s.review!), FILE_BLOCK_TEXT) }),
    cost: bookCost(s.review!.holdings, s.cost, refdataBlock('MF_ER_TABLE') as unknown as ErTable),
  });
  const block = (s: AppState) => unmatchedInDeck(s.match, s.review!, results(s));

  test('each fund still unmatched, largest first and however small, its share and what the deck lacks of it; a share is no fund', () => {
    const s = opened([SLIP, STRANGER]).get(), b = block(s)!;
    assert.equal(b.title, UNMATCHED_TITLE);
    assert.equal(b.note, '2 funds, 25.00% of the portfolio');
    assert.deepEqual(b.rows, [
      { name: STRANGER, share: '24.93%', deck: 'no scheme returns, risk ratios, list of holdings or cost in the deck' },
      { name: SLIP, share: '0.08%', deck: 'no scheme returns, risk ratios, list of holdings or cost in the deck' },
    ]);
    assert.equal(b.near, 'The import report in section 1 offers a near name for 1 of them.');
    assert.doesNotMatch(JSON.stringify(b), DASHES);
  });

  test('confirmed, the fund is out of the block; nothing unmatched, no block', () => {
    const store = opened([SLIP]), n = store.get().match!.near![0]!;
    assert.equal(block(store.get())!.near, 'The import report in section 1 offers a near name for it.');
    store.dispatch({ type: 'fund-name', id: n.id, key: n.offers[0]!.key });
    assert.equal(hasUnmatchedFunds(store.get().match, store.get().review!.holdings), false);
    assert.equal(block(store.get()), null);
    assert.equal(block(opened([RIGHT]).get()), null);
  });

  test('on screen: the block is above the downloads, says where a near name waits, and is worked only while the panel is open', async () => {
    const { DownloadsContent, options } = await entry() as { DownloadsContent: unknown; options: Record<string, unknown> };
    const store = opened([SLIP, STRANGER]), draw = (open: boolean): Rendered => render(h(DownloadsContent as never, { store, state: store.get(), open } as never), options);
    const r = draw(true);
    assert.match(r.byId.get('group-unmatched')!, /^Funds not matched to the lists 2 funds, 25\.00% of the portfolio Quibble Opportunities Fund - Growth \(24\.93% of the portfolio\): no /);
    assert.match(r.byId.get('group-unmatched')!, /or cost in the deck\. The import report in section 1 offers a near name for 1 of them\.$/, 'nothing on whether the files can be made: the checks say that');
    assert.ok([...r.byId.keys()].indexOf('group-unmatched') < [...r.byId.keys()].indexOf('group-downloads'));
    assert.doesNotMatch(r.byId.get('group-unmatched')!, /smaller ones/);
    assert.equal(draw(false).byId.get('group-unmatched'), undefined);
  });

  test('a fund taken past its slip for another: whose figures the deck has, and where to change it; confirmed, the block is gone', async () => {
    const { DownloadsContent, options } = await entry() as { DownloadsContent: unknown; options: Record<string, unknown> };
    const OTHER = 'HDFC Larg and Mid Cap Fund - Growth', store = opened([RIGHT, OTHER]), draw = (): Rendered => render(h(DownloadsContent as never, { store, state: store.get(), open: true } as never), options);
    assert.deepEqual(otherFundInDeck(store.get().match, store.get().review!), {
      title: OTHER_FUND_TITLE, note: '1 fund, 24.93% of the portfolio', near: 'The import report in section 1 offers the other fund.',
      rows: [{ name: OTHER, share: '24.93%', deck: 'the deck has the figures of HDFC Mid Cap Fund-Reg(G), and the spelling points to HDFC Large & Mid Cap Fund-Reg(G)' }],
    });
    assert.match(draw().byId.get('group-other-fund')!, /^Matched, but the spelling points to another fund 1 fund, 24\.93% of the portfolio HDFC Larg and Mid Cap Fund - Growth \(24\.93% of the portfolio\): the deck has the figures of /);
    assert.equal(draw().byId.get('group-unmatched'), undefined);
    const n = store.get().match!.near!.find((x) => x.now !== null)!;
    store.dispatch({ type: 'fund-name', id: n.id, key: n.offers[0]!.key });
    assert.equal(otherFundInDeck(store.get().match, store.get().review!), null);
    assert.equal(draw().byId.get('group-other-fund'), undefined);
  });

  test('a long list: the six largest, and the others under a fold, each still named with its share', async () => {
    const { DownloadsContent, options } = await entry() as { DownloadsContent: unknown; options: Record<string, unknown> };
    const names = Array.from({ length: 9 }, (_x, i) => `Quibble Opportunities ${String.fromCharCode(65 + i)}zz Fund - Growth`), store = opened(names);
    const r = render(h(DownloadsContent as never, { store, state: store.get(), open: true } as never), options), list = r.byId.get('unmatched-in-deck')!, all = r.byId.get('group-unmatched')!;
    assert.equal((list.match(/of the portfolio\)/g) ?? []).length, 6);
    assert.match(all, /The 3 smaller ones /);
    assert.equal((all.match(/of the portfolio\)/g) ?? []).length, 9);
    for (const n of names) assert.ok(all.includes(n), n);
  });
});
