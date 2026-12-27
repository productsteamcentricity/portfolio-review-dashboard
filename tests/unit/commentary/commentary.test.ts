// covers: E-114 U-46
// CR-0041: the commentary rules one by one: how a figure is written and when a sentence is refused (say.ts), the observations of the
// synthetic insight books against sums done by hand (observations.ts, page1.ts), the number and order of the bullets, and the
// words of the pages the engine wrote (tidy, deckWords).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { companyName, leadOf, refusal, Said } from '../../../app/src/commentary/say.ts';
import { closestPair, deckWords, itemText, tidy, withoutRepeats } from '../../../app/src/commentary/observations.ts';
import { capped, inDeckOrder, MOST_BULLETS, wordedPage1, wordedRun } from '../../../app/src/commentary/page1.ts';
import { observationBullets } from '../../../app/src/commentary/slide.ts';
import { runInsights } from '../../../app/src/insights/index.ts';
import type { B5Figures } from '../../../app/src/insights/tests/cio-b5.ts';
import type { PortfolioFacts } from '../../../app/src/insights/facts.ts';
import * as books from '../../fixtures/insight-books.ts';
import { bookFacts } from '../../helpers/insight-books-run.ts';

const CASES = [books.case1, books.case2, books.case3, books.case4, books.case5, books.case6, books.case7, books.case8];
const ran = CASES.map((mk) => { const c = mk(); const facts = bookFacts(c.id, c.book, (c as { bonds?: never }).bonds); return { id: c.id, facts, run: runInsights(facts) }; });
const page = (n: number) => wordedPage1(ran[n - 1]!, null)!;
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
    const t = saying(8, 'Much of the gain');
    assert.match(t, /has earned ₹3\.50 Cr, 83\.33% of the gain; everything else has made 5\.26% on the money put in\./);
  });
  test('case 4: one company through three routes, by hand (3.00 + 0.35 + 5.15 = 8.50)', () => assert.match(saying(4, 'Bajaj Finance is a larger bet'), /it is ₹8\.50 Cr, 42\.\d\d% of the portfolio: ₹3\.00 Cr in shares, ₹0\.35 Cr through two funds and ₹5\.15 Cr as its debt\./));
  test('case 6: a tenth off the shares of 12.00 Cr is 1.20 Cr', () => assert.match(saying(6, 'The equity market will decide'), /down about ₹1\.20 Cr, against ₹8\.00 Cr held in debt/));
  test('case 3 and 5: over the profile\'s range, and inside it', () => {
    assert.match(saying(3, 'The portfolio carries more equity than the Balanced profile allows.'), /Equity is 80\.00% of the portfolio, above the range of 40% to 60% by ₹5\.00 Cr, and debt is 20\.00%, below its range\./);
    assert.match(saying(5, 'The mix of assets suits the Balanced profile.'), /equity, at 50\.00% against 40% to 60%/);
  });
  test('one line over the limit: a larger liquid fund, or the scheme with its plans added, is said beside it', () => {
    const r = ran[7]!;
    const f = [...r.run.selection.ranked, ...r.run.selection.supporting].find((x) => x.testId === 'CIO-B5' && (x.figures as B5Figures).rule === 'line') ?? r.run.selection.ranked[0]!;
    const line = (label: string, pct: number) => ({ key: label, label, valueCr: pct / 10, pct });
    const base = { lines: 3, limitPct: 10, rule: 'line', topHoldings: 2, topIsFund: true, largest: line('Sample Alpha Fund', 14), largestNonLiquid: null, ipsRowPct: null, ipsRowName: null, top5Pct: 100 };
    const say = (o: object) => itemText({ ...f, testId: 'CIO-B5', severity: 'attention', figures: { ...base, ...o } } as never, [], { facts: r.facts, said: new Said('crore'), regularGap: () => null })!;
    assert.match(say({}), /against a limit of 10% for one scheme\. We would/);
    assert.match(say({ largest: line('Sample Liquid Fund', 22), largestNonLiquid: line('Sample Alpha Fund', 14) }), /It is 14\.00% of the value.*for one scheme; Sample Liquid is larger, at 22\.00%, but is a liquid fund, held as cash\. We/);
    assert.match(say({ ipsRowPct: 16.5, ipsRowOwn: true }), /for one scheme; with every plan and holder added, it is 16\.50%\. We/);
    assert.match(say({ ipsRowPct: 14.004 }), /for one scheme\. We would/, 'the same figure as printed is not said again');
  });
  test('a class with nothing in it is nil, never 0.00%', () => { for (const n of [1, 2, 3, 4, 5, 6, 7, 8]) for (const i of items(n)) assert.doesNotMatch(i.text, /\b0\.00%|₹0\.00|-0 bps/, i.text); });
  test('case 4: a fund house with one pair of funds: the two are named, not "a group of two"', () => {
    assert.match(saying(4, 'Several equity funds own much the same shares.'), /Axis Large Cap and Mirae Asset Large Cap, worth ₹9\.00 Cr together, share 56\.10% of their holdings\./);
  });
  test('every text of the page is a rule\'s own except what is to be confirmed: none falls back to the engine\'s words', () => {
    for (const n of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const old = new Set(ran[n - 1]!.run.text.page1!.sections.flatMap((s) => s.items.flatMap((i) => [tidy(i.text, 'crore'), tidy(i.text, 'lakh')])));
      for (const i of items(n)) if (i.heading !== 'To confirm' && !/^Nothing/.test(i.heading)) assert.ok(!old.has(i.text), `case ${n}: ${i.text}`);
    }
  });
  test('no text is on a page twice, and the findings, their order and their sections are the engine\'s', () => {
    for (const n of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const texts = items(n).map((i) => i.text);
      assert.equal(new Set(texts).size, texts.length);
      const shapeOf = (p: { sections: ReadonlyArray<{ heading: string; items: ReadonlyArray<{ findingIds: readonly string[] }> }> }) => p.sections.filter((s) => s.heading !== 'Overall view').map((s) => [s.heading, s.items.map((i) => i.findingIds)]);
      assert.deepEqual(shapeOf(page(n)), shapeOf(ran[n - 1]!.run.text.page1!));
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

describe('which bullets, and in what order', () => {
  test('asset allocation first, then concentration, diversification, performance, debt, cost', () => {
    const it = (id: string, kind = 'attention') => ({ kind, testIds: [id] });
    const out = inDeckOrder([it('CIO-H1'), it('CIO-F1', 'right'), it('CIO-D1'), it('CIO-A2'), it('CIO-B4'), it('CIO-E2'), it('', 'overall')]);
    assert.deepEqual(out.map((x) => x.testIds[0]), ['', 'CIO-E2', 'CIO-B4', 'CIO-A2', 'CIO-D1', 'CIO-F1', 'CIO-H1']);
  });
  test('at most eight by default; a tick the analyst set stands', () => {
    const r = ran[2]!;
    const st = { ticks: {}, edits: {}, analyst: {} } as unknown as Parameters<typeof capped>[1];
    const off = capped(r, st).ticks;
    assert.ok(Object.values(off).every((x) => x === false));
    const first = Object.keys(off)[0];
    if (first) assert.equal(capped(r, { ...st, ticks: { [first]: true } }).ticks[first], true);
    assert.equal(capped(null, st), st);
    assert.equal(MOST_BULLETS, 8);
  });
  test('a bullet names a slide only when the deck has it, and never under an analyst\'s own words', () => {
    const item = { key: 'k', kind: 'attention', testIds: ['CIO-B4'], text: 'A text.', inDeck: true, edit: null, edited: false };
    const vm = { sections: [{ items: [item] }] } as unknown as Parameters<typeof observationBullets>[0];
    assert.equal(observationBullets(vm, () => true, new Set(['C-11'])).bullets[0]!.see, ' See AMC Allocation.');
    assert.equal(observationBullets(vm, () => true, new Set(['C-08'])).bullets[0]!.see, '');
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
