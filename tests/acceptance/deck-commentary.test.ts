// covers: AC-20 E-114 U-46
// CR-0041: the commentary of the exported deck read as a client reads it, over the eight decks of deck-client-ready.test.ts (three
// synthetic books and a With Rebalancing deck, by default and with every tick): Portfolio Observations holds
// what the owner's brief asks, every figure of a line is the one of its source and of the name it is said of, no sentence claims what
// a slide's figures contradict, no two give opposite advice, and no fact is said on two slides. The checks are functions of
// tests/helpers/commentary-checks.ts; each is shown failing on a broken sentence.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { DECK_BOOKS } from '../fixtures/deck-books.ts';
import { deckOfBook, rebalancingDeck, type BookDeck } from '../helpers/deck-books-run.ts';
import { chartDetail, type Slide } from '../helpers/slide-inventory.ts';
import { NOT_FOR_A_CLIENT } from '../../app/src/commentary/say.ts';
import { adviceFaults, claimFaults, commentaryOf, ctxOf, factsOfDeck, factsOfLine, figureFaults, isPart, limitFaults, namesOf, planFaults, planOf, repeatFaults, standingFaults, type Ctx, type Fact } from '../helpers/commentary-checks.ts';
import { SLIDE_NAMES } from '../../app/src/commentary/slide.ts';
import { SOURCES, type Source } from '../../app/src/commentary/sources.ts';
import { PART_KNOWN } from '../../app/src/commentary/snapshot-design.ts';
import { MOST_BULLETS } from '../../app/src/commentary/page1.ts';
import { PROVISIONAL_PLAN } from '../../app/src/views/ai-analyst-vm.ts';

const DECKS = (() => {
  let p: Promise<BookDeck[]> | null = null;
  return () => (p ??= (async () => {
    const out: BookDeck[] = [];
    for (const toggles of [false, true]) {
      for (const book of DECK_BOOKS) out.push(await deckOfBook(book(), { channel: 'release', toggles }));
      out.push(await rebalancingDeck({ channel: 'release', toggles }));
    }
    return out;
  })());
})();
const name = (d: BookDeck, i = 0): string => `${d.book.id}${i > 3 ? ', every tick' : ''}`;
const shape = (s: Slide, n: string): string => s.shapes.find((x) => x.name === n)?.text ?? '';
const slidesOf = (d: BookDeck, id: string): Slide[] => d.inv.slides.filter((_s, i) => d.ofSlide[i] === id);
/** Everything a slide prints: its text, its tables, and its charts' labels and values. */
const words = (s: Slide): string => [...s.shapes.map((x) => x.text), ...s.tables.flatMap((t) => t.rows.flatMap((r) => r.cells.map((c) => c.text))),
  ...s.charts.flatMap((c) => chartDetail(c.xml).series.flatMap((se) => [...se.categories, ...(se.values ?? []).map((v) => `${Number(v).toFixed(2)}%`)]))].join('\n');
const onSlide = (d: BookDeck, id: string): string => slidesOf(d, id).map(words).join('\n');
const bulletsOf = (d: BookDeck, id: 'C-07' | 'C-44'): string[] => (id === 'C-07' ? commentaryOf(d).filter((x) => x.at === id).map((x) => x.text) : slidesOf(d, id).flatMap((s) => shape(s, `${id} text`).split('\n')).filter((t) => t !== '' && !isPart(t)));
/** The checks' reading of a deck, once a deck. */
const ctxs = new WeakMap<BookDeck, Ctx>();
const ctx = (d: BookDeck): Ctx => { let c = ctxs.get(d); if (!c) ctxs.set(d, c = ctxOf(d)); return c; };

describe('Portfolio Observations', () => {
  test('one text box a page, at most sixteen paragraphs on three pages; 12 pt or more; each opens with its finding in bold and names a slide of this deck', async () => {
    const titles = new Set(Object.values(SLIDE_NAMES));
    for (const [i, d] of (await DECKS()).entries()) {
      const pages = slidesOf(d, 'C-44');
      const bullets = bulletsOf(d, 'C-44');
      assert.ok(pages.length >= 1 && pages.length <= 3, `${name(d, i)}: ${pages.length}`);
      assert.ok(bullets.length >= 6 && bullets.length <= MOST_BULLETS, `${name(d, i)}: ${bullets.length}`);
      const runs = pages.flatMap((p) => p.shapes.find((x) => x.name === 'C-44 text')!.runs);
      assert.ok(runs.every((r) => r.size! >= 12), name(d, i));
      const printed = d.inv.slides.flatMap((s) => s.shapes.filter((x) => x.name === 'chrome title').map((x) => x.text.toLowerCase()));
      for (const b of bullets) {
        assert.ok(runs.some((r) => r.bold && r.text.trim() !== '' && b.startsWith(r.text.trim())), `${name(d, i)}: ${b}`);
        const see = / Refer to ([^.]+)\.$/.exec(b)?.[1];
        if (see === undefined) continue;
        const named = [...titles].filter((t) => see.includes(t));
        assert.ok(named.length === 1 || named.length === 2, see);
        assert.equal(named.reduce((x, t) => x.replace(t, () => ''), see).replace(/,| and /g, '').trim(), '', see);
        for (const t of named) assert.ok(printed.some((p) => p.includes(t.toLowerCase())), `${name(d, i)}: no slide is titled ${t}`);
      }
    }
  });

  test('every figure is its source\'s: in the row of the name it is said of, or worked out again', async () => {
    let n = 0;
    for (const [i, d] of (await DECKS()).entries()) for (const b of bulletsOf(d, 'C-44')) {
      const facts = factsOfLine(d, b);
      assert.ok(facts, `${name(d, i)}: no figures are kept for "${b}"`);
      assert.deepEqual(figureFaults(b, facts, ctx(d)), [], `${name(d, i)}: ${b}`);
      n++;
    }
    assert.ok(n > 50, String(n));
  });

  test('every bullet names a slide, and that slide prints a figure of it or the figures one of them is worked from', async () => {
    for (const [i, d] of (await DECKS()).entries()) for (const b of bulletsOf(d, 'C-44')) {
      const see = / Refer to ([^.]+)\.$/.exec(b)?.[1];
      // the Regular plans' cost has no slide of its own; what is absent and what follows rest on the paragraphs before them (CR-0051)
      if (see === undefined) { assert.match(b, /^The portfolio pays distribution cost|the portfolio has gaps in its sources|the remedy is fewer funds|equity exposure is higher than the asset table/i, `${name(d, i)}: ${b}`); continue; }
      for (const s of Object.values(SLIDE_NAMES).filter((x) => see.includes(x))) {
        const ids = Object.keys(SLIDE_NAMES).filter((k) => SLIDE_NAMES[k] === s);
        const t = ids.map((id) => onSlide(d, id)).join('\n').toLowerCase();
        const facts = factsOfLine(d, b)!.filter((f) => f.text !== '');
        const worked = facts.some((f) => { const src: Source | undefined = (SOURCES as Readonly<Record<string, Source>>)[f.source]; return src?.kind === 'derived' && src.slides.some((x) => ids.includes(x)); });
        assert.ok(worked || facts.some((f) => t.includes(f.text.replace(/^\u20b9| (?:Cr|L)$|%$/g, () => '').toLowerCase())), `${name(d, i)}: ${s} prints nothing of "${b}"`);
      }
    }
  });

  test('the stock counts stand over their own labels, and a limit is the one of its thing', async () => {
    const d = (await DECKS())[1]!, c = ctx(d);
    const [text, facts] = [...factsOfDeck(d)].find(([t]) => t.includes('stock positions'))!;
    const swapped = text.replace('2,016', '#').replace('572', '2,016').replace('#', '572');
    assert.notEqual(swapped, text);
    assert.equal(figureFaults(swapped, facts, c).length, 2);
    let limits = 0;
    for (const [i, x] of (await DECKS()).entries()) for (const b of bulletsOf(x, 'C-44')) { assert.deepEqual(limitFaults(b, ctx(x)), [], `${name(x, i)}: ${b}`); if (/(?:cap|limit) of \d/.test(b)) limits++; }
    assert.ok(limits > 8, String(limits));
    for (const t of ['above the single-AMC cap of 25% of the mutual fund book.', 'are each above the single-AMC cap of 25% and together', 'Sample exceeds the limit for one scheme. It is 14.00% of the portfolio, against a limit of 15%.', 'above the 15% limit for one scheme.',
      'Issuer concentration within the debt exceeds the limit. Sample is 22.00% of it (\u20b91.00 Cr), against a limit of 25%.', 'is 6.98% of the debt against a limit of 25%.', 'inside the limit of 15% of the equity for one stock.', 'inside the limit of 30%, and \u20b95.32 Cr of the debt is lent to it.']) assert.equal(limitFaults(t, c).length, 1, t);
  });

  const said = (...xs: Array<[string, string]>): Fact[] => xs.map(([text, source]) => ({ text, source }));
  const COST = 'There are many funds here but fewer separate ideas. Six of the funds (₹23.00 Cr) are all in Large Cap. Their Regular plans cost ₹0.41 Cr a year more than Direct.';
  test('the check fails on a cost of every fund said of six (the sentence of 37b543de), and passes on the cost of the six', async () => {
    const c = ctx((await DECKS())[1]!);
    const facts = (v: string): Fact[] => said(['Six', 'count'], ['₹23.00 Cr', 'category value'], ['Large Cap', 'name'], [v, 'Regular cost of the funds named']);
    assert.deepEqual(figureFaults(COST, facts('₹0.41 Cr'), c), ['₹0.41 Cr (Regular cost of the funds named) is not what its parts give']);
    assert.deepEqual(figureFaults(COST.replace('0.41', '0.10'), facts('₹0.10 Cr'), c), []);
  });
  test('the check fails on two figures of a sentence swapped, on one right and two wrong, and on a figure no rule was given', async () => {
    const d = (await DECKS())[1]!, c = ctx(d);
    const [text, facts] = [...factsOfDeck(d)].find(([t]) => /widest gaps/.test(t))!;
    assert.deepEqual(figureFaults(text, facts, c), []);
    const swap = (t: string): string => t.replace('12.92%', '#').replace('3.44%', '12.92%').replace('#', '3.44%');
    assert.equal(figureFaults(swap(text), facts, c).length, 2);
    const wrong = (t: string): string => t.replace('12.92%', '12.29%').replace('3.44%', '4.34%');
    assert.equal(figureFaults(wrong(text), facts.map((f) => ({ ...f, text: wrong(f.text) })), c).length, 2);
    assert.deepEqual(figureFaults(`${text} It is 9.99%.`, facts, c), ['9.99% is no figure the rule was given']);
  });
  test('two houses over the cap: the total is the sum of the two shares as printed, 30.11% and 25.81%', async () => {
    const d = (await DECKS())[1]!;
    const b = bulletsOf(d, 'C-44').find((x) => /fund-house concentration exceeds/i.test(x))!;
    assert.match(b, /Axis and HDFC are each above the single-AMC cap of 20% and together account for 55\.92% of the mutual fund book/);
    const facts = said(['55.91%', 'houses above the cap'], ['Axis', 'name'], ['HDFC', 'name'], ['20%', 'limit']);
    assert.equal(figureFaults(b.replace('55.92%', '55.91%'), facts, ctx(d)).length, 1);
  });

  test('no sentence claims what a slide\'s figures contradict; the claims of 37b543de do', async () => {
    const all = await DECKS();
    for (const [i, d] of all.entries()) assert.deepEqual([...claimFaults(commentaryOf(d), ctx(d)), ...standingFaults(commentaryOf(d), ctx(d))], [], name(d, i));
    const on = (text: string) => [{ at: 'C-44', text }];
    assert.ok(claimFaults(on('None of the six active funds that could be compared (₹5.75 Cr) trails its benchmark on more than one of the one, three and five year periods.'), ctx(all[3]!)).length > 0);
    assert.ok(claimFaults(on('Every active fund has kept up with its benchmark.'), ctx(all[3]!)).length > 0);
    for (const i of [0, 2]) assert.equal(claimFaults(on('99.67% of the credit is high grade, and National Bank For Agriculture & Rural Development, the largest issuer, is 6.98% against a limit of 15%.'), ctx(all[i]!)).length, 1);
  });

  test('the coverage of the equity is said under the observations wherever it is said under the Snapshot', async () => {
    let n = 0;
    for (const [i, d] of (await DECKS()).entries()) {
      const has = (id: string): boolean => slidesOf(d, id).every((s) => shape(s, 'chrome footnote').includes(PART_KNOWN));
      assert.equal(has('C-44'), has('C-07'), name(d, i));
      if (has('C-44')) n++;
    }
    assert.equal(n, 6);
  });

  test('an index fund or ETF is never called behind its benchmark or put up for review (D312)', async () => {
    let n = 0;
    for (const [i, d] of (await DECKS()).entries()) for (const id of ['C-07', 'C-44'] as const) for (const b of bulletsOf(d, id)) {
      if (!/trailed|behind|not yet paid|Furthest/.test(b)) continue;
      n++;
      // a benchmark's own name and the words about it are not a fund
      assert.doesNotMatch(b.replace(/behind (?:[A-Z][\w&-]* )*Index by|the index suits/g, () => ''), /\bIndex\b|\bETF\b|BeES/, `${name(d, i)}: ${b}`);
    }
    assert.ok(n > 0);
  });
});

describe('the whole deck', () => {
  const COMMENTARY = /^(?:C-\S+ insight|C-1[34] .*bullets|C-45 (?:opening|lines)|C-4[4-9] text|C-07 (?:view|card \d+|row \d+|steps))$/;
  /** The sentences of the deck's commentary, with where each is. */
  const sentences = (d: BookDeck): Array<{ at: string; t: string }> => d.inv.slides.flatMap((s, i) => s.shapes.filter((x) => COMMENTARY.test(x.name)).flatMap((x) =>
    x.text.replace(/\bINSIGHT\s+/g, () => '').split(/\n|(?<=[.!?])\s+(?=[A-Z₹])/).map((t) => t.trim()).filter((t) => t.split(/\s+/).length >= 5 && !t.startsWith('See ')).map((t) => ({ at: `${d.ofSlide[i]} ${x.name}`, t }))));

  test('no two sentences give opposite advice on one fund or house, and none sends money to a fund it does not name', async () => {
    let plans = 0;
    for (const [i, d] of (await DECKS()).entries()) {
      plans += planOf(d).length;
      assert.deepEqual(planFaults(d), [], name(d, i));
    }
    assert.ok(plans >= 5, String(plans));
  });
  test('the advice check fails on the sentences of 37b543de: stop adding and the one ahead; a named fund; its house; the plan', async () => {
    const d = (await DECKS())[0]!, n = namesOf(ctx(d)), names = [...n.funds, ...n.houses];
    const at = (text: string) => ({ at: 'C-44', text });
    const stop = at('SBI Large Cap is large enough to move the whole portfolio. It is 40.00% of the value. We would stop adding to it and bring it down over more than one tax year, not in one sale.');
    const faults = (...t: string[]): string[] => adviceFaults([stop, ...t.map(at)], [], names, n.houseOf);
    assert.deepEqual(faults(), []);
    assert.equal(faults('None is behind its peers, and ₹24.00 L is in one that is ahead. We would let these run, and give new money to the one ahead first.').length, 1);
    assert.ok(faults('We would give new money for equity to SBI Large Cap first.').length >= 1);
    for (const t of ['We would buy more of SBI Large Cap.', 'We would increase the holding of SBI Large Cap.', 'We would increase SBI Large Cap.', 'We recommend directing fresh equity inflows to SBI Large Cap first.']) assert.ok(faults(t).length >= 1, t);
    // the owner's register (CR-0051)
    const down = at('SBI Large Cap exceeds the limit for one scheme. We recommend making no further additions and reducing it in stages over more than one tax year, not in a single transaction.');
    assert.ok(adviceFaults([down, at('We recommend directing fresh inflows to SBI Large Cap first.')], [], names, n.houseOf).length >= 1);
    assert.ok(adviceFaults([down], [{ name: 'SBI Large Cap', side: 'keep' }], names, n.houseOf).length >= 1);
    assert.deepEqual(adviceFaults([down], [{ name: 'SBI Large Cap', side: 'less' }], names, n.houseOf), []);
    assert.ok(adviceFaults([at('Axis runs more of the fund money than the cap allows. We would send new money to other houses first, and lower this one only where tax allows.'), at('We would give new money for equity to Axis Flexi Cap first.')], [], names, n.houseOf).length >= 1);
    assert.ok(adviceFaults([at('We would give new money for equity to Axis Flexi Cap first.')], [{ name: 'Axis Flexi Cap', side: 'less' }], names, n.houseOf).length === 1);
  });

  // the Review Snapshot is the page of the whole review: it gives the findings' figures again on purpose (CR-0050)
  test('no figure is said of one thing on two slides, whatever the words', async () => {
    for (const [i, d] of (await DECKS()).entries()) assert.deepEqual(repeatFaults(commentaryOf(d).filter((x) => x.at !== 'C-07'), namesOf(ctx(d)).all), [], name(d, i));
  });
  test('the repetition check fails on the same fact in other words, and not on one figure of two things', async () => {
    const all = namesOf(ctx((await DECKS())[0]!)).all;
    const two = (a: string, b: string): number => repeatFaults([{ at: 'C-07', text: a }, { at: 'C-44', text: b }], all).length;
    assert.equal(two('Asset allocation. Equity is 70.00% and debt is 30.00% of the value.', 'The equity market will decide the result. Equity is 70.00% of the value and debt 30.00%.'), 2);
    assert.equal(two('Bank is 27.46%, Automobile & Ancillaries 11.48% of the equity.', 'No one sector rules the equity. Bank, the largest, is 27.46% of it.'), 1);
    assert.equal(two('SBI runs 40.00% of the mutual fund book.', 'SBI Large Cap is 40.00% of the value.'), 0);
  });

  test('no sentence is said twice, on one slide or on two', async () => {
    for (const [i, d] of (await DECKS()).entries()) {
      const seen = new Map<string, string>();
      const all = sentences(d);
      assert.ok(all.length > 25, `${name(d, i)}: ${all.length}`);
      for (const { at, t } of all) {
        const k = t.toLowerCase().replace(/[^a-z0-9₹%.]+/g, ' ').trim();
        assert.ok(!seen.has(k), `${name(d, i)}: "${t}" is on ${seen.get(k)} and ${at}`);
        seen.set(k, at);
      }
    }
  });

  test('no word of the program, no difference in points, no advice', async () => {
    for (const [i, d] of (await DECKS()).entries()) for (const id of ['C-07', 'C-44'] as const) for (const b of bulletsOf(d, id)) for (const [what, re] of NOT_FOR_A_CLIENT) assert.doesNotMatch(b, re, `${name(d, i)} ${id}: ${what}`);
  });

  test('a date is written one way: what it is the date of, "as on", the day', async () => {
    for (const [i, d] of (await DECKS()).entries()) d.inv.slides.forEach((s, k) => {
      if (/^C-(?:04|05|06|03)/.test(d.ofSlide[k]!)) return;
      const t = words(s);
      assert.doesNotMatch(t, /\bas of \d|\bAs on \d|\bdated \d/, `${name(d, i)} ${d.ofSlide[k]}`);
    });
  });

  test('the AI Analyst\'s plan made without the MF Screener pack says so under the title', async () => {
    let n = 0;
    for (const d of await DECKS()) for (const s of slidesOf(d, 'C-40')) if (shape(s, 'C-40 section label') !== '' && !/^Holdings with/.test(shape(s, 'C-40 section label'))) { n++; assert.ok(shape(s, 'C-40 section label').endsWith(PROVISIONAL_PLAN)); }
    assert.ok(n >= 3, String(n));
  });

  test('an empty list says what is so, not that there is "no other line"', async () => {
    for (const [i, d] of (await DECKS()).entries()) for (const [k, s] of d.inv.slides.entries()) assert.doesNotMatch(words(s), /No other line/, `${name(d, i)} ${d.ofSlide[k]}`);
  });
});
