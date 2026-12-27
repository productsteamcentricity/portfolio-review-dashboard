// covers: AC-20 E-114 U-46
// CR-0041: the commentary of the exported deck read as a client reads it, over the eight decks of deck-client-ready.test.ts (three
// synthetic books and a With Rebalancing deck, by default and with every tick): the Review Snapshot and Portfolio Observations hold
// what the owner's brief asks, every figure of a snapshot line is printed by the slide it comes from, and no sentence of the deck
// says another again.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { DECK_BOOKS } from '../fixtures/deck-books.ts';
import { deckOfBook, rebalancingDeck, type BookDeck } from '../helpers/deck-books-run.ts';
import { chartDetail, type Slide } from '../helpers/slide-inventory.ts';
import { NOT_FOR_A_CLIENT } from '../../app/src/commentary/say.ts';
import { SLIDE_NAMES } from '../../app/src/commentary/slide.ts';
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
const bulletsOf = (d: BookDeck, id: 'C-07' | 'C-44'): string[] => slidesOf(d, id).flatMap((s) => shape(s, `${id} text`).split('\n')).filter((t) => t !== '');
const FIGURE = /₹[\d,.]+(?: (?:Cr|L))?|\d[\d,]*(?:\.\d+)?(?:%| bps)|\d[\d,]*\.\d+/g;

describe('the Review Snapshot', () => {
  /** Where each line's figures are printed again. */
  const SOURCE: Readonly<Record<string, readonly string[]>> = {
    'Asset allocation.': ['C-08'], 'Market caps.': ['C-08', 'C-15:current'], 'Largest sectors.': ['C-15:current'], 'Largest stocks.': ['C-15:current'], 'Fund houses.': ['C-11'],
    'Highest overlap.': ['C-17:current'], 'Debt funds.': ['C-16:current'],
  };

  test('one text box of seven to ten lines, at 13 pt or more, each under a bold label', async () => {
    for (const [i, d] of (await DECKS()).entries()) {
      const [s, ...more] = slidesOf(d, 'C-07');
      assert.ok(s && more.length === 0, name(d, i));
      const lines = bulletsOf(d, 'C-07');
      assert.ok(lines.length >= 7 && lines.length <= 10, `${name(d, i)}: ${lines.length}`);
      const box = s.shapes.find((x) => x.name === 'C-07 text')!;
      assert.ok(box.runs.every((r) => r.size! >= 13), name(d, i));
      assert.ok(lines.every((l) => box.runs.some((r) => r.bold && r.text.trim() !== '' && l.startsWith(r.text.trim()))), name(d, i));
    }
  });

  test('the lines of the small book, by hand from its three holdings', async () => {
    const lines = bulletsOf((await DECKS())[0]!, 'C-07');
    assert.equal(lines[0], 'Value and gain. The portfolio is worth ₹60.00 L, a gain of ₹12.00 L (25.00%) on the ₹48.00 L invested.');
    assert.equal(lines[1], 'Asset allocation. Equity is 70.00% and debt is 30.00% of the value.');
    assert.equal(lines[5], 'Fund houses. SBI runs 40.00% and Axis 40.00% of the mutual fund book, above the cap of 20% for one house.');
  });

  test('every figure is one its own slide prints', async () => {
    const seen = new Set<string>();
    for (const [i, d] of (await DECKS()).entries()) for (const l of bulletsOf(d, 'C-07')) {
      const label = Object.keys(SOURCE).find((k) => l.startsWith(k));
      if (!label) continue;
      const src = SOURCE[label]!.map((id) => onSlide(d, id)).join('\n');
      if (src === '') continue;
      seen.add(label);
      // the ten largest together: the slide draws them and prints no total of its own on every book
      for (const f of l.replace(/; the ten largest.*$/, '').match(FIGURE) ?? []) assert.ok(src.includes(f) || (/^\d+%$/.test(f) && src.includes(`${f.slice(0, -1)}.00%`)), `${name(d, i)}: ${label} ${f}`);
    }
    assert.deepEqual([...seen].sort(), Object.keys(SOURCE).sort());
  });

  test('the highest overlap is the pair and the figure of the Overlap Matrix slide (D306)', async () => {
    let n = 0;
    for (const [i, d] of (await DECKS()).entries()) {
      const m = /^Highest overlap\. (.+) and (.+) hold ([\d.]+%) in common/.exec(bulletsOf(d, 'C-07').find((l) => l.startsWith('Highest overlap')) ?? '');
      if (!m) continue;
      n++;
      const slide = onSlide(d, 'C-17:current');
      for (const part of m.slice(1)) assert.ok(slide.includes(part!) || slide.includes(part!.replace('%', '')), `${name(d, i)}: ${part} is not on the slide: ${slide.slice(0, 600)}`);
    }
    assert.ok(n >= 6, String(n));
  });
});

describe('Portfolio Observations', () => {
  test('one text box; at most eight by default; 13 pt or more; each opens with its finding in bold and names a slide of this deck', async () => {
    const titles = new Set(Object.values(SLIDE_NAMES));
    for (const [i, d] of (await DECKS()).entries()) {
      const pages = slidesOf(d, 'C-44');
      const bullets = bulletsOf(d, 'C-44');
      assert.equal(pages.length, 1, name(d, i));
      assert.ok(bullets.length >= 6 && bullets.length <= MOST_BULLETS, `${name(d, i)}: ${bullets.length}`);
      const box = pages[0]!.shapes.find((x) => x.name === 'C-44 text')!;
      assert.ok(box.runs.every((r) => r.size! >= 13), name(d, i));
      const printed = d.inv.slides.flatMap((s) => s.shapes.filter((x) => x.name === 'chrome title').map((x) => x.text.toLowerCase()));
      for (const b of bullets) {
        assert.ok(box.runs.some((r) => r.bold && r.text.trim() !== '' && b.startsWith(r.text.trim())), `${name(d, i)}: ${b}`);
        const see = / See ([^.]+)\.$/.exec(b)?.[1];
        if (see === undefined) continue;
        assert.ok(titles.has(see), see);
        assert.ok(printed.some((t) => t.includes(see.toLowerCase())), `${name(d, i)}: no slide is titled ${see}`);
      }
    }
  });

  test('the slide an observation names prints a figure of it', async () => {
    let n = 0;
    const bad: string[] = [];
    for (const [i, d] of (await DECKS()).entries()) for (const b of bulletsOf(d, 'C-44')) {
      const see = / See ([^.]+)\.$/.exec(b)?.[1];
      const id = Object.keys(SLIDE_NAMES).find((k) => SLIDE_NAMES[k] === see);
      if (!id) continue;
      const t = onSlide(d, id);
      const bare = (f: string): string => f.replace(/^₹| (?:Cr|L)$|%$/g, '');
      // a gap is worked from the two returns the fund's row prints, so the Performance slide is known by the fund itself; the cost
      // slide prints the same cost in bps
      const fund = see === SLIDE_NAMES['C-22'] ? / ?([^.;]+?) has trailed /.exec(b)?.[1] ?? /gaps are (.+?), [\d.]+(?:%| bps) over/.exec(b)?.[1] : undefined;
      const cost = see === SLIDE_NAMES['C-25'] && [...t.matchAll(/([\d.]+) bps/g)].some((m) => b.includes(`${(Number(m[1]) / 100).toFixed(2)}%`));
      if (!((b.match(FIGURE) ?? []).some((f) => t.includes(bare(f))) || (fund !== undefined && t.includes(fund)) || cost)) bad.push(`${name(d, i)}: ${see} prints no figure of "${b}"`);
      n++;
    }
    assert.deepEqual(bad, []);
    assert.ok(n > 30, String(n));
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
  const COMMENTARY = /^(?:C-\S+ insight|C-1[34] .*bullets|C-45 (?:opening|lines)|C-4[4-9] text|C-07 text)$/;
  /** The sentences of the deck's commentary, with where each is. */
  const sentences = (d: BookDeck): Array<{ at: string; t: string }> => d.inv.slides.flatMap((s, i) => s.shapes.filter((x) => COMMENTARY.test(x.name)).flatMap((x) =>
    x.text.replace(/\bINSIGHT\s+/g, () => '').split(/\n|(?<=[.!?])\s+(?=[A-Z₹])/).map((t) => t.trim()).filter((t) => t.split(/\s+/).length >= 5 && !t.startsWith('See ')).map((t) => ({ at: `${d.ofSlide[i]} ${x.name}`, t }))));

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
