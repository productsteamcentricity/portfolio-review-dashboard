// covers: E-114 U-46
// CR-0041: the commentary rules one by one: how a figure is written and when a sentence is refused (say.ts), the observations of the
// synthetic insight books against sums done by hand (observations.ts, page1.ts), the number and order of the bullets, and the
// words of the pages the engine wrote (tidy, deckWords).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { companyName, leadOf, refusal, Said } from '../../../app/src/commentary/say.ts';
import { closestPair, deckWords, itemText, LEFT_OFF, mayTakeMoney, NO_EXTRAS, regularCostOf, tidy, withoutRepeats, type Scene } from '../../../app/src/commentary/observations.ts';
import { capped, inDeckOrder, leadItem, MOST_BULLETS, reducedBy, saidOf, wordedPage1, wordedRun } from '../../../app/src/commentary/page1.ts';
import { breachOf, leadAt } from '../../../app/src/commentary/kinds.ts';
import { observationBullets } from '../../../app/src/commentary/slide.ts';
import { deckAmcInsight, deckEquityInsight } from '../../../app/src/commentary/insight-lines.ts';
import { directNames, sayDirect } from '../../../app/src/commentary/direct-plan.ts';
import { cioPage1VM } from '../../../app/src/views/cio-pages-vm.ts';
import { runInsights } from '../../../app/src/insights/index.ts';
import type { B5Figures } from '../../../app/src/insights/tests/cio-b5.ts';
import type { PortfolioFacts } from '../../../app/src/insights/facts.ts';
import * as books from '../../fixtures/insight-books.ts';
import { bookFacts } from '../../helpers/insight-books-run.ts';

const CASES = [books.case1, books.case2, books.case3, books.case4, books.case5, books.case6, books.case7, books.case8];
const ran = CASES.map((mk) => { const c = mk(); const facts = bookFacts(c.id, c.book, (c as { bonds?: never }).bonds); return { id: c.id, facts, run: runInsights(facts) }; });
const page = (n: number) => wordedPage1(ran[n - 1]!, null)!;
const sceneOf = (facts: PortfolioFacts, over: Partial<Scene> = {}): Scene => ({ facts, said: new Said('crore'), concerns: [], regularGap: () => null, reduced: new Set(), onPage: new Set(), equityFull: false, oneName: false, extras: NO_EXTRAS, ...over });
const have = (v: unknown) => ({ kind: 'value', v });
const items = (n: number) => page(n).sections.flatMap((s) => s.items.map((i) => ({ ...i, heading: s.heading })));
const saying = (n: number, start: string): string => {
  const hit = items(n).find((i) => i.text.startsWith(start));
  assert.ok(hit, `case ${n}: nothing opens with "${start}": ${items(n).map((i) => i.text.slice(0, 60)).join(' | ')}`);
  return hit.text;
};

describe('how a figure is written', () => {
  test('a difference under one percent in bps, from one percent on as a percentage, never signed', () => {
    const s = new Said('crore');
    assert.deepEqual([s.gap(-0.45, 'x'), s.gap(0.99, 'x'), s.gap(-1.29, 'x')], ['45 bps', '99 bps', '1.29%']);
  });
  test('one rupee unit; a whole limit without decimals; a small count in words', () => {
    const l = new Said('lakh');
    assert.deepEqual([l.money(0.6, 'x'), new Said('crore').money(0.6, 'x'), l.limit(20, 'x'), l.limit(7.5, 'x'), l.count(7, 'x'), l.count(1234, 'x')], ['₹60.00 L', '₹0.60 Cr', '20%', '7.50%', 'seven', '1,234']);
  });
  test('a company without its legal form', () => assert.deepEqual(['Sample Mills Ltd.', 'Sample Mills Limited', 'Sample Limits'].map(companyName), ['Sample Mills', 'Sample Mills', 'Sample Limits']));
});

describe('when a sentence is refused', () => {
  const s = new Said('crore');
  s.pct(12.5, 'share');
  s.money(3, 'value');
  test('its numbers are the figures it was given', () => {
    assert.equal(refusal('It is 12.50% of the portfolio (₹3.00 Cr).', s.facts), null);
    assert.equal(refusal('It is 12.51% of the portfolio.', s.facts), 'a number that is no fact: 12.51%');
    assert.equal(refusal('It is 12.50% of 4 lines.', s.facts), 'a number that is no fact: 4');
  });
  test('its words are a client\'s', () => {
    for (const t of ['It is behind by 12.50 pp.', 'A Persistent underperformer.', 'It – is.', 'You should act.', 'Rs of it.', 'It is undefined.', 'It will outperform.', 'Evidence: 12.50%.']) assert.notEqual(refusal(t, s.facts), null, t);
  });
  test('the first sentence is the one in bold; a decimal is no end of a sentence', () => {
    assert.deepEqual(leadOf('It is 12.50% of it. We would wait.'), { lead: 'It is 12.50% of it.', rest: 'We would wait.' });
    assert.deepEqual(leadOf('One sentence.'), { lead: '', rest: 'One sentence.' });
  });
});

describe('the observations of the synthetic books', () => {
  test('case 8: the gold fund\'s share of the gain, by hand (3.50 of 4.20; the rest 0.70 on 13.30)', () => {
    const t = saying(8, 'The gain depends heavily on one holding');
    assert.match(t, /has earned ₹3\.50 Cr, 83\.33% of the total gain, while all other holdings have gained 5\.26% on the amount invested\./);
  });
  test('case 4: one company through three routes, by hand (3.00 + 0.35 + 5.15 = 8.50)', () => assert.match(saying(4, 'Exposure to Bajaj Finance is higher'), /it is ₹8\.50 Cr, 42\.\d\d% of the portfolio: ₹3\.00 Cr in shares, ₹0\.35 Cr through two funds and ₹5\.15 Cr as its debt\./));
  test('case 6: a tenth off the shares of 12.00 Cr is 1.20 Cr', () => assert.match(saying(6, 'The debt allocation is sufficient to absorb a moderate equity decline.'), /by approximately ₹1\.20 Cr, against ₹8\.00 Cr held in debt/));
  test('case 3 and 5: over the profile\'s range, and inside it', () => {
    assert.match(saying(3, 'Equity exposure exceeds what the Balanced profile permits.'), /Equity is above the range of 40% to 60% by ₹5\.00 Cr, and debt is below its range\./);
    assert.match(saying(5, 'The asset mix is consistent with the Balanced profile.'), /the closest to a limit is equity, with a range of 40% to 60%/);
  });
  test('W-340: beside a plan, what is said of the limits is said of today', () => {
    const r = ran[4]!, e2 = [...r.run.selection.ranked, ...r.run.selection.supporting].find((x) => x.testId === 'CIO-E2')!;
    const say = (plans: readonly object[]) => itemText(e2, [], sceneOf(r.facts, { deck: { plans: plans as never, told: new Set() } })) as string;
    assert.match(say([]), /profile\. Each asset class is within its limits; /);
    assert.match(say([{ name: 'A plan', moves: new Map(), newHouses: new Map() }]), /profile\. Today, each asset class is within its limits; /);
  });
  test('one line over the limit: a larger liquid fund, or the scheme with its plans added, is said beside it', () => {
    const r = ran[7]!;
    const f = [...r.run.selection.ranked, ...r.run.selection.supporting].find((x) => x.testId === 'CIO-B5' && (x.figures as B5Figures).rule === 'line') ?? r.run.selection.ranked[0]!;
    const line = (label: string, pct: number) => ({ key: label, label, valueCr: pct / 10, pct });
    const base = { lines: 3, limitPct: 10, rule: 'line', topHoldings: 2, topIsFund: true, largest: line('Sample Alpha Fund', 14), largestNonLiquid: null, ipsRowPct: null, ipsRowName: null, top5Pct: 100 };
    const say = (o: object) => itemText({ ...f, testId: 'CIO-B5', severity: 'attention', figures: { ...base, ...o } } as never, [], sceneOf(r.facts)) as string;
    assert.match(say({}), /against a limit of 10%\. We recommend/);
    assert.match(say({ largest: line('Sample Liquid Fund', 22), largestNonLiquid: line('Sample Alpha Fund', 14) }), /It is 14\.00% of the portfolio.*against a limit of 10%; Sample Liquid is larger, at 22\.00%, but is a liquid fund, held as cash\. We/);
    assert.match(say({ ipsRowPct: 16.5, ipsRowOwn: true }), /against a limit of 10%; with every plan and holder added, it is 16\.50%\. We/);
    assert.match(say({ ipsRowPct: 14.004 }), /against a limit of 10%\. We recommend/, 'the same figure as printed is not said again');
  });
  test('a class with nothing in it is nil, never 0.00%', () => { for (const n of [1, 2, 3, 4, 5, 6, 7, 8]) for (const i of items(n)) assert.doesNotMatch(i.text, /\b0\.00%|₹0\.00|-0 bps/, i.text); });
  test('case 4: a fund house with one pair of funds: the two are named, not "a group of two"', () => {
    assert.match(saying(4, 'Several equity funds hold largely the same shares.'), /Axis Large Cap and Mirae Asset Large Cap, worth ₹9\.00 Cr together, have more than \d+% of their holdings in common\./);
  });
  test('every text of the page is a rule\'s own except what is to be confirmed: none falls back to the engine\'s words', () => {
    for (const n of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const old = new Set(ran[n - 1]!.run.text.page1!.sections.flatMap((s) => s.items.flatMap((i) => [tidy(i.text, 'crore'), tidy(i.text, 'lakh')])));
      for (const i of items(n)) if (i.heading !== 'To confirm' && !/^Nothing/.test(i.heading)) assert.ok(!old.has(i.text), `case ${n}: ${i.text}`);
    }
  });
  test('no text is on a page twice; the findings, their order and their sections are the engine\'s, with the combined insights after them (CR-0051), less one that repeats the funds\' standing and one on the size of the holdings beside a company or an issuer', () => {
    for (const n of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const texts = items(n).map((i) => i.text);
      assert.equal(new Set(texts).size, texts.length);
      const shapeOf = (p: { sections: ReadonlyArray<{ heading: string; items: ReadonlyArray<{ findingIds: readonly string[] }> }> }) => p.sections.filter((s) => s.heading !== 'Overall view').map((s) => [s.heading, s.items.map((i) => i.findingIds).filter((ids) => !ids[0]?.startsWith('OBS-'))]).filter(([, ids]) => ids!.length > 0);
      const own = shapeOf(page(n)), engine = shapeOf(ran[n - 1]!.run.text.page1!);
      const left = engine.flatMap(([, ids]) => (ids as string[][]).flat()).filter((id) => !own.some(([, ids]) => (ids as string[][]).flat().includes(id)));
      const oneName = engine.some(([, ids]) => (ids as string[][]).flat().some((id) => /^CIO-(?:B1|F1)@/.test(id)));
      assert.ok(left.every((id) => id.startsWith('CIO-D1P@') || (oneName && id.startsWith('CIO-B5@'))), left.join());
      assert.deepEqual(own, engine.map(([h, ids]) => [h, (ids as string[][]).filter((x) => !x.some((id) => left.includes(id)))]).filter(([, ids]) => ids!.length > 0));
    }
  });
  test('a figure that is not known: the sentence is not written', () => {
    const r = ran[7]!;
    const facts = { ...r.facts, overlap: { kind: 'missing', status: 'Not available', reason: 'test' } } as unknown as PortfolioFacts;
    assert.equal(closestPair(facts), null);
  });
  test('the closest pair leaves a hybrid fund out (D306)', () => {
    const v = (x: unknown) => ({ kind: 'value', v: x });
    const fund = (key: string, hybrid: boolean, product = 'MF') => ({ key, label: `Sample ${key} Fund`, hybrid, product: v(product) });
    const facts = { funds: [fund('A', false), fund('B', false), fund('H', true), fund('P', false, 'PMS')], overlap: v([{ a: 'A', b: 'H', pct: 90 }, { a: 'A', b: 'P', pct: 80 }, { a: 'A', b: 'B', pct: 31 }]) } as unknown as PortfolioFacts;
    assert.deepEqual(closestPair(facts), { a: 'Sample A Fund', b: 'Sample B Fund', pct: 31 });
  });
  test('one run gives one worded run, so a downloaded file is not taken for out of date', () => {
    const r = ran[2]!;
    assert.equal(wordedRun(r, null), wordedRun(r, null));
  });
});

describe('the money of new purchases, and the cost of the funds named', () => {
  // six funds of 5 Cr in a book of 100 Cr, one house each unless said
  const book = (over: Record<string, { cr?: number; house?: string; xirr?: number; bm?: number }> = {}, houses: Array<{ key: string; name: string; breach: boolean }> = []): PortfolioFacts => {
    const keys = ['A', 'B'];
    const f = (k: string) => ({ key: k, label: `Sample ${k} Fund`, holdingIds: [`h${k}`], fundHouse: over[k]?.house ?? `House ${k}`, passive: false, ter: { regular: have(150), direct: have(k === 'A' ? 50 : 100) } });
    const h = (k: string) => ({ id: `h${k}`, name: `Sample ${k} Fund`, fundKey: k, schemeKey: k, fundHouse: over[k]?.house ?? `House ${k}`, valueCr: have(over[k]?.cr ?? 5), assetClass: 'Equity', product: have('MF'), plan: have('regular') });
    const rest = { id: 'rest', name: 'Sample Deposit', fundKey: null, schemeKey: 'rest', fundHouse: null, valueCr: have(90), assetClass: 'Debt', product: have('OTHER'), plan: have('n') };
    return {
      totalValueCr: have(100), funds: keys.map(f), holdings: [...keys.map(h), rest],
      detail: { profile: have({ singleSchemePct: 10 }), fundHouses: have({ houses }), holdings: Object.fromEntries(keys.map((k) => [`h${k}`, { returns: { xirr: have(over[k]?.xirr ?? 12), bmXirr: have(over[k]?.bm ?? 10) } }])) },
    } as unknown as PortfolioFacts;
  };
  const to = (facts: PortfolioFacts, over: Partial<Scene> = {}): string[] => mayTakeMoney(['A', 'B'], sceneOf(facts, over));
  test('a fund ahead of its peers may take it, unless the deck says less of it anywhere', () => {
    assert.deepEqual(to(book()), ['A', 'B']);
    assert.deepEqual(to(book({ A: { cr: 10 } })), ['B'], 'at the limit for one scheme');
    assert.deepEqual(to(book({}, [{ key: 'x', name: 'House A', breach: true }])), ['B'], 'a house above the cap');
    assert.deepEqual(to(book(), { reduced: new Set(['hB']) }), ['A'], 'the plan reduces it');
    assert.deepEqual(to(book(), { regularGap: (k, t) => (k === 'B' && t !== '5Y' ? 0.05 : null) }), ['A'], 'it prints behind on two periods');
    assert.deepEqual(to(book({ A: { xirr: 9 } })), ['B'], 'the purchases trail their benchmark');
    assert.deepEqual(to(book(), { equityFull: true }), [], 'more equity than the profile allows');
    // CR-0064: the scheme's payout option beside it, 5 and 5 of 100: at the limit of 10% together
    const b = book(), idcw = { ...b.holdings[0]!, id: 'hA2', name: 'Sample A Fund - Monthly IDCW Payout', fundKey: null, schemeKey: 'another' } as (typeof b.holdings)[number];
    assert.deepEqual(to({ ...b, holdings: [...b.holdings, idcw] }), ['B'], 'one scheme in two options');
  });
  test('what a plan reduces: a partial sale and an exit, of the AI Analyst or of the scenario; not a top-up', () => {
    const rec = (action: string, id: string) => ({ action, members: [{ id }] });
    assert.deepEqual([...reducedBy({ analyst: { recs: [rec('Partial Rebalance', 'a'), rec('Retain', 'b'), rec('Exit', 'c')] }, scenario: { rows: [{ action: 'Exit', holdingIds: ['d'] }, { action: 'Top-Up', holdingIds: ['e'] }, { action: 'New Addition' }] } })], ['a', 'c', 'd']);
    assert.equal(reducedBy(null).size, 0);
  });
  test('the cost of the Regular plans of the funds named, by hand: 5 Cr at 1.00% more, not the 5 Cr at 0.50% beside it', () => {
    assert.equal(regularCostOf(book(), ['A']), 0.05);
    assert.ok(Math.abs(regularCostOf(book(), ['A', 'B'])! - 0.075) < 1e-9);
    assert.equal(regularCostOf(book(), []), null);
  });
});

describe('claims a printed figure can contradict', () => {
  const r = ran[0]!;
  const d1p = { testId: 'CIO-D1P', severity: 'positive', figures: { laggardsCr: 0, fundsWithReturns: 2, fundsWithReturnsCr: 10 } } as never;
  const facts = { ...r.facts, funds: [{ key: 'A', label: 'Sample A Fund', passive: false }, { key: 'I', label: 'Sample Index Fund', passive: true }] } as unknown as PortfolioFacts;
  test('no fund trails: said only while none prints behind on two periods, and never beside the funds\' standing against their peers', () => {
    assert.match(itemText(d1p, [], sceneOf(facts)) as string, /^No active fund trails its benchmark on two or more periods\. Two could be compared/);
    assert.equal(itemText(d1p, [], sceneOf(facts, { regularGap: (k, t) => (k === 'A' && t !== '1Y' ? 0.05 : null) })), LEFT_OFF);
    assert.match(itemText(d1p, [], sceneOf(facts, { regularGap: (k) => (k === 'I' ? 0.4 : null) })) as string, /^No active fund trails/, 'an index fund is not judged');
    assert.equal(itemText(d1p, [], sceneOf(facts, { onPage: new Set(['CIO-D2']) })), LEFT_OFF);
  });
  test('the largest issuer is the first row of the slide table, government paper too; no issuer is inside the limit unless the IPS row is (CR-0040)', () => {
    const f1 = { testId: 'CIO-F1', severity: 'positive', figures: { largest: { key: 's', label: 'Sample Bank Ltd.', pctOfDebt: 7 }, limitPct: 15, highGradePctOfCredit: 99, debtCr: 10, coverage: 1 } } as never;
    const row = (o: object, ...issuers: Array<[string, number]>): string => itemText({ ...(f1 as { figures: object }), figures: { ...(f1 as { figures: object }).figures, ...o } } as never, [], sceneOf({ detail: { debt: have({ issuers: issuers.map(([label, pct]) => ({ key: label, label, pct })) }) } } as unknown as PortfolioFacts)) as string;
    const say = (...issuers: Array<[string, number]>): string => row({}, ...issuers);
    assert.match(say(['Sample Bank Ltd.', 7], ['Other', 3]), /and Sample Bank, the largest issuer, is 7\.00% of the debt/);
    assert.match(say(['Government of India', 8], ['Sample Bank Ltd.', 7]), /and the Government of India, the largest issuer, is 8\.00% of the debt against a limit of 15%/);
    assert.match(say(['Treasury Bills', 8], ['Sample Bank Ltd.', 7]), /high grade, and no issuer passes the limit of 15%\./);
    assert.match(say(['Sample Office Parks REIT', 8], ['Sample Bank Ltd.', 7]), /and Sample Office Parks REIT, the largest issuer, is 8\.00% of the debt against a limit of 15%/, 'a REIT is an issuer (CR-0046)');
    assert.match(say(['TREPS', 40], ['Sample Bank Ltd.', 7]), /Sample Bank, the largest issuer, is 7\.00%/, 'cash is no issuer');
    assert.match(row({ issuerRowNotWithin: true }, ['Government of India', 40], ['Sample Bank Ltd.', 7]), /99\.00% of the credit is high grade\. We/);
    assert.match(say(['Sample House', 9], ['Sample Bank Ltd.', 7]), /Sample House, the largest issuer, is 9\.00%/);
    assert.doesNotMatch(say(['Sample House', 7], ['Sample Bank Ltd.', 7]), /largest issuer/, 'two of one size');
  });
});

describe('the lines under the titles', () => {
  test('a title\'s line says what the shares mean and repeats none of them', () => {
    const house = (name: string, pct: number, capStatus: string) => ({ kind: 'house', name, capStatus, pct: { value: have(pct), display: { text: `${pct.toFixed(2)}%`, marker: null } } });
    const amc = (...rows: ReturnType<typeof house>[]) => ({ cap: { tested: true, pct: 20, text: '20.00%' }, breachNames: [], rows }) as never;
    const none = { notGiven: null, capPct: 20 } as never;
    assert.equal(deckAmcInsight(none, amc(house('A', 40, 'above'), house('B', 35, 'above'), house('C', 13, 'ok'), house('D', 12, 'ok')), 'RO'), 'A and B are each above the cap and together run more than all other fund houses combined; the other two are each inside the cap.');
    assert.equal(deckAmcInsight(none, amc(house('A', 30, 'above'), house('C', 19, 'ok')), 'RB'), 'A is above the cap; the other house is inside the cap. New money placed with other houses would bring it down without a forced exit.');
    assert.equal(deckAmcInsight(none, amc(house('A', 60, 'above'), house('B', 40, 'above')), 'RB'), 'Every fund house held is over the cap, so only a new house would spread the money.');
    const row = (label: string, pct: number) => ({ key: `lt.equity.sectors.${label}`, label, kind: 'line', pct: { value: have(pct), display: { text: `${pct}%`, marker: null } } });
    const eq = (a: number, b: number) => ({ sectors: { rows: [row('Bank', a), row('IT', b)] }, topThreeLabel: 'Bank, IT', topTen: { count: 0 } }) as never;
    assert.equal(deckEquityInsight(eq(30, 15), 'Bank'), 'Bank is the largest sector, at least twice the weight of IT, the next.');
    assert.equal(deckEquityInsight(eq(30, 16), 'Bank'), 'Bank is the largest sector, ahead of IT, the next.');
  });
  test('CR-0061: a bullet is its text and names no slide, whatever its figures; a text keeps its figures by run', () => {
    const r = wordedRun(ran[3]!, null);
    const kept = saidOf(r);
    assert.ok(kept.size > 3);
    assert.equal(saidOf(ran[3]!).size, 0);
    const item = { key: 'k', kind: 'right', testIds: ['CIO-D2'], generated: 'A text.', inDeck: true, edit: null, edited: false };
    const vm = { sections: [{ items: [item] }] } as unknown as Parameters<typeof observationBullets>[0];
    const bullet = (...sources: string[]) => observationBullets(vm, () => true, new Map([['A text.', sources.map((source) => ({ text: '1%', source }))]])).bullets[0]!;
    for (const sources of [['funds ahead', 'gap to benchmark'], ['stock counts', 'closest pair', 'category value'], ['line share']]) {
      const b = bullet(...sources);
      assert.equal(b.text, 'A text.');
      assert.deepEqual(Object.keys(b).sort(), ['edited', 'id', 'key', 'kind', 'part', 'tag', 'text']);
    }
  });
});

describe('the plan an evidence line reads (KI-566)', () => {
  const names = directNames({ funds: [{ plan: 'direct', name: 'Sample Fund - Dir (G)' }, { plan: 'direct', name: 'Sample Fund(G)-Direct Plan' }, { plan: 'regular', name: 'Sample Fund(G)' }] } as unknown as Parameters<typeof directNames>[0]);
  test('a fund read at its Direct plan says so, once; a name that says it, a Regular fund and an analyst\'s own words stay', () => {
    assert.deepEqual(names, ['Sample Fund - Dir (G)']);
    const vm = { text: 'Sample Fund - Dir (G) 1Y: 5.00% against Sample Index 6.00%; Sample Fund(G) 3Y: 7.00%.', parts: [{ text: 'Sample Fund - Dir (G) 5Y: 5.00%' }], edit: { text: 'Sample Fund - Dir (G) 1Y: mine' }, fingerprint: 'Sample Fund - Dir (G) 1Y: x' };
    assert.deepEqual(sayDirect(vm, names), { ...vm, text: 'Sample Fund - Dir (G) (Direct plan) 1Y: 5.00% against Sample Index 6.00%; Sample Fund(G) 3Y: 7.00%.', parts: [{ text: 'Sample Fund - Dir (G) (Direct plan) 5Y: 5.00%' }] });
    assert.equal(sayDirect(sayDirect(vm, names), names).text, sayDirect(vm, names).text);
  });
});

describe('which bullets, and in what order', () => {
  const it = (id: string, kind = 'attention', generated = '') => ({ kind, testIds: id === '' ? [] : [id], generated });
  test('the lead, then the structure with its strengths after its concerns, then performance, then the direction (CR-0051)', () => {
    const out = inDeckOrder([it('CIO-H1'), it('CIO-F1', 'right'), it('CIO-D1'), it('CIO-A2'), it('CIO-B4'), it('CIO-E2'), it('OBS-PRINCIPLE'), it('', 'overall')]);
    // no limit is known to be breached here: the duplication opens the page
    assert.deepEqual(out.map((x) => x.testIds[0] ?? 'overall'), ['CIO-A2', 'CIO-B4', 'overall', 'CIO-E2', 'CIO-H1', 'CIO-F1', 'CIO-D1', 'OBS-PRINCIPLE']);
  });
  test('the finding that opens the page: the fees before the duplication before the missing cushion; a strength opens none', () => {
    const said = new Said('crore'); said.tag('no-cushion'); // read by the tag of the text, never by its words
    const lead = (...xs: ReturnType<typeof it>[]) => { const x = leadItem(xs, new Map([['A text.', said.facts]])); return x && (x.testIds[0] ?? x.kind); };
    assert.equal(lead(it('CIO-A1'), it('', 'overall', 'A text.'), it('OBS-FEES')), 'OBS-FEES');
    assert.equal(lead(it('', 'overall', 'A text.'), it('CIO-A1')), 'CIO-A1');
    assert.equal(lead(it('CIO-B4'), it('', 'overall', 'A text.')), 'overall');
    assert.equal(lead(it('CIO-B4'), it('CIO-B1', 'right'), it('', 'overall', 'Another view.')), 'overall');
    assert.equal(lead(it('CIO-B1', 'right')), null);
  });
  test('the most material finding opens the page: the fees, then the largest breach, then the crowding; a company inside its limit opens none', () => {
    type Row = [id: string, figures: unknown, positive?: boolean];
    const lead = (...xs: Row[]): string | null => xs[leadAt(xs.map(([id, figures, positive = false]) => ({ id, positive, breach: breachOf(id, figures) })))]?.[0] ?? null;
    const company = (pctOfEquity: number, limitPct = 10): Row => ['CIO-B1', { pctOfEquity, limitPct, aboveLimit: pctOfEquity > limitPct }];
    const house = (pctOfMfBook: number): Row => ['CIO-B4', { kind: 'house', pctOfMfBook, capPct: 20 }], scheme = (pct: number): Row => ['CIO-B5', { rule: 'line', largest: { pct }, largestNonLiquid: null, limitPct: 10 }];
    // the three pages the ruling was made on: two houses with nearly all the fund money; one scheme over its limit; many small holdings
    assert.equal(lead(company(3.1), house(61)), 'CIO-B4');
    assert.equal(lead(company(3.1), ['CIO-A1', {}], scheme(17)), 'CIO-B5');
    assert.equal(lead(company(3.1), ['CIO-A4', {}], ['CIO-A2', {}]), 'CIO-A2');
    assert.equal(lead(company(3.1)), null);
    // the one furthest over its own limit
    assert.equal(lead(house(22), scheme(17), company(12)), 'CIO-B5');
    assert.equal(lead(company(31), house(22), scheme(17)), 'CIO-B1');
    // the owner's order: the fees, the duplication, then a breach
    assert.equal(lead(['CIO-A1', {}], house(61), ['OBS-SLEEVE', {}], ['OBS-FEES', {}]), 'OBS-FEES');
    assert.equal(lead(['CIO-A1', {}], house(61), ['OBS-SLEEVE', {}]), 'OBS-SLEEVE');
    assert.equal(lead(['CIO-A1', {}], house(22)), 'CIO-B4');
    assert.equal(lead(['CIO-A1', {}], ['OBS-SLEEVE', {}], ['OBS-FEES', {}]), 'OBS-FEES');
    assert.equal(lead(['CIO-B4', { kind: 'manager' }], ['CIO-B5', { rule: 'all-lines', largest: { pct: 9 }, limitPct: 10 }], ['CIO-A3', {}]), 'CIO-A3');
    // many funds that hold the same shares open the page before a breach; many funds alone do not
    const many = (overlap: boolean): number => leadAt([{ id: 'CIO-B4', positive: false, breach: 3 }, { id: 'CIO-A1', positive: false, breach: null, overlap }]);
    assert.deepEqual([many(true), many(false)], [1, 0]);
    // outside a range: above it, below it, and where nothing is allowed
    const mix = (o: object): Row => ['CIO-E2', { out: [o] }];
    assert.equal(lead(mix({ side: 'above', pct: 90, minPct: 40, maxPct: 60 }), scheme(14)), 'CIO-E2');
    assert.equal(lead(mix({ side: 'below', pct: 38, minPct: 40, maxPct: 60 }), scheme(14)), 'CIO-B5');
    assert.equal(lead(mix({ side: 'above', pct: 1, minPct: 0, maxPct: 0 }), scheme(14)), 'CIO-B5');
    assert.equal(lead(['CIO-F1', { pctOfDebt: 30, limitPct: 10 }], ['CIO-B3', { pctOfEquity: 40, limitPct: 30 }]), 'CIO-F1');
    assert.equal(breachOf('CIO-B3', { pctOfEquity: 20, limitPct: 30 }), null);
  });
  test('at most sixteen by default; a tick the analyst set stands', () => {
    const r = ran[2]!;
    const st = { ticks: {}, edits: {}, analyst: {} } as unknown as Parameters<typeof capped>[1];
    const off = capped(r, st).ticks;
    assert.ok(Object.values(off).every((x) => x === false));
    const first = Object.keys(off)[0];
    if (first) assert.equal(capped(r, { ...st, ticks: { [first]: true } }).ticks[first], true);
    assert.equal(capped(null, st), st);
    assert.equal(MOST_BULLETS, 16);
  });
  test('an item no rule could word stays on the page in the engine\'s words and is not put on the slide, unless the analyst ticks or edits it', () => {
    const r = ran[2]!;
    // the class of one holding is not known: the shape of the portfolio cannot be said
    const facts = { ...r.facts, holdings: r.facts.holdings.map((h, i) => (i === 0 ? { ...h, assetClass: null } : h)) } as unknown as PortfolioFacts;
    const w = wordedRun({ facts, run: { ...r.run } } as never, null) as { run: typeof r.run };
    const text = w.run.text.page1!.sections[0]!.items[0]!.text;
    assert.equal(text, tidy(r.run.text.page1!.sections[0]!.items[0]!.text, 'crore'));
    const st = { ticks: {}, edits: {}, analyst: {} } as unknown as Parameters<typeof capped>[1];
    const over = (x: typeof st) => cioPage1VM(w as never, capped(w as never, x))!.sections.flatMap((s) => s.items).find((i) => i.kind === 'overall')!;
    const one = over(st);
    assert.deepEqual([one.text, one.inDeck], [text, false]);
    assert.equal(over({ ...st, ticks: { [one.key]: true } }).inDeck, true, 'his tick stands');
    assert.equal(over({ ...st, edits: { [one.key]: { text: 'His own words.', editedAt: 'x', fingerprint: one.fingerprint } } } as never).inDeck, true, 'his words are his');
    assert.equal(cioPage1VM(r, capped(r, st))!.sections[0]!.items[0]!.inDeck, true, 'a run that was not worded is left as it is');
  });
  test('CR-0061: a text with no figures kept for it names no slide either', () => {
    const item = { key: 'k', kind: 'attention', testIds: ['CIO-B4'], text: 'A text.', inDeck: true, edit: null, edited: false };
    const vm = { sections: [{ items: [item] }] } as unknown as Parameters<typeof observationBullets>[0];
    const b = observationBullets(vm, () => true).bullets[0]!;
    assert.equal(b.id, 'CIO-B4');
    assert.ok(!('see' in b));
  });
});

describe('the engine\'s own sentences in the deck\'s words', () => {
  test('the figure is kept; its form is the deck\'s', () => {
    assert.equal(tidy('Rs 12.00 lakh, 45 basis points', 'lakh'), '₹12.00 L, 45 bps');
    assert.equal(tidy('Rs 150.00 lakh, 129 basis points', 'crore'), '₹1.50 Cr, 1.29%');
    assert.equal(tidy('0.05 pp behind and 3.02 pp ahead', 'crore'), '5 bps behind and 3.02% ahead');
  });
  test('how a fund stands is said in a client\'s words, one fund or several', () => {
    assert.equal(tidy('One reads as a consistent outperformer, three read in line with peers and one has too short a history to read.', 'crore'), 'One is ahead of its peers, three are in line with peers and one is not scored against active peers.');
    assert.equal(tidy('Two read as persistent underperformers.', 'crore'), 'Two are behind their peers.');
    assert.equal(tidy('Sample A and Sample B, Rs 14.00 Cr together, read Persistent underperformer on their returns against their benchmarks, 19.2% of the equity fund money.', 'crore'), 'Sample A and Sample B, ₹14.00 Cr together, are behind on returns against their own benchmarks, 19.2% of the equity fund money.');
  });
  test('labels of a page, however deep', () => assert.deepEqual(deckWords({ a: ['Reading', 'Value (Rs Cr)'], b: { c: 'Data as of 31 Aug 2026.' }, n: 4 }), { a: ['View', 'Value (₹ Crore)'], b: { c: 'Data as on 31 Aug 2026.' }, n: 4 }));
  test('an analyst\'s own words are never reworded', () => {
    const x = deckWords({ items: [{ text: 'Reading: Rs 3 lakh.', edited: true }, { text: 'Rs 12.00 lakh', edited: false }] });
    assert.deepEqual([x.items[0]!.text, x.items[1]!.text], ['Reading: Rs 3 lakh.', '₹12.00 L']);
  });
});

describe('one sentence is printed once across the findings of a slide', () => {
  const card = (fact: string, closing: string, edit?: unknown) => ({ text: `${fact} ${closing}`, edit, parts: [{ label: 'Diagnosis', text: fact }, { label: 'Implication', text: closing }] });
  const texts = (...items: ReturnType<typeof card>[]) => withoutRepeats({ groups: [{ items }] }).groups[0]!.items.map((c) => c.text);
  test('the second finding keeps its fact and drops the closing the first has printed', () =>
    assert.deepEqual(texts(card('House A is over.', 'One exit would matter.'), card('House B is over.', 'One exit would matter.')), ['House A is over. One exit would matter.', 'House B is over.']));
  test('an analyst\'s edit is never cut, and different closings both stay', () => {
    assert.deepEqual(texts(card('A.', 'Same.'), card('B.', 'Same.', { text: 'mine' })), ['A. Same.', 'B. Same.']);
    assert.deepEqual(texts(card('A.', 'One.'), card('B.', 'Two.')), ['A. One.', 'B. Two.']);
  });
});
