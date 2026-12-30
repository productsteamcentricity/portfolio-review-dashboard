// covers: AC-20 E-73 E-74 U-45 U-46 U-49
// CR-0035: the client-ready checks (tests/helpers/deck-checks.ts) on every slide type the exported deck can hold, over the three
// synthetic books of tests/fixtures/deck-books.ts (small, large, a multi-member family) and a With Rebalancing deck, on the
// release channel, by default and with every analyst toggle ticked; and the default slide list of each book, by hand.
//
// A check is never weakened for today's deck. What fails today is in EXPECTED_GAPS, one line per slide type and check, with the
// batch of the programme that closes it and the number of places that fail over the eight decks; the test compares list and
// numbers exactly, so a gap that is closed must leave the list and a new one, of a listed kind too, fails. OBJECT_CEILING is today's largest count per slide type and is exact too: a ceiling
// is only lowered, except when a change request redesigns a slide and the Moderator records the new true count (D405; first use: C-47, CR-0055, 13:
// the line, the tiles, the native chart, the table, the meaning and the footnote on one slide).

import { fundName } from '../../app/src/insights/language/format.ts';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { DECK_BOOKS, familyBook, largeBook, smallBook } from '../fixtures/deck-books.ts';
import { deckOfBook, rebalancingDeck, type BookDeck } from '../helpers/deck-books-run.ts';
import { checkSlide, footnoteLines, objectCount, type CheckId, type Finding } from '../helpers/deck-checks.ts';
import { loadPptxGenJS } from '../helpers/pptxgenjs.ts';
import type { Slide } from '../helpers/slide-inventory.ts';
import { chartFaults, legendOf } from '../helpers/credit-chart.ts';
import { creditColour } from '../../app/src/views/credit-colours.ts';

/** The batches of the programme (CR-0035): B3 cover, dividers, market slides, closing; B4 allocation and analytics slides; B5 tables,
 * holdings, performance; B6 commentary; B7 rebalancing and acceptance. */
type Batch = 'B3' | 'B4' | 'B5' | 'B6' | 'B7';

const EXPECTED_GAPS: ReadonlyArray<readonly [id: string, check: CheckId, closes: Batch, count: number]> = [
];
/** Only ever lowered. */
// CR-0041 closed the gaps of the commentary slides (C-07, C-13, C-14, C-44 and C-46 to C-49).
// CR-0043 closed the last ones, of the rebalancing slides (C-26, C-27 and C-40).
const EXPECTED_GAP_COUNT = 0;

/** Plan ids that no deck here holds, so no check above has read them and they have no object ceiling. C-34 to C-38 and C-50 to C-53
 * are built, but these books have no data or tick for them; the others are not built. A type leaves this list when a deck holds it. */
const NOT_EXERCISED: readonly string[] = [
  'C-20:proposed', 'C-24:tree', 'C-30', 'C-31', 'C-32', 'C-33', 'C-34', 'C-35', 'C-36', 'C-37',
  'C-38', 'C-39', 'C-41', 'C-42', 'C-43', 'C-50', 'C-51', 'C-52', 'C-53',
];

// CR-0050: C-07 is the owner's designed slide: four cards and six rows, each with its bar, figure and tag, and six measures at the foot,
// every one a native shape with its own text; one table could not hold the cards beside the rows.
/** The most objects a slide of the type has, the layout's own (title band, rule, foot band, logo) among them.
 * C-47 went from 11 to 13 with CR-0055, on purpose: the slide was drawn again as one page (the record names its thirteen objects).
 * C-54 went from 13 to 14 with CR-0065, on purpose: a first slide whose fund table goes on has a line under that table that says so
 * ("23 of 30 lines, continued on the next slide"); every other slide of the type has 13 at the most, as before. */
const OBJECT_CEILING: Readonly<Record<string, number>> = {
  'C-01': 7, 'C-03': 6, 'C-04': 20, 'C-05': 7, 'C-06': 5, 'C-07': 56, 'C-08': 14, 'C-09': 9,
  'C-10': 9, 'C-11': 9, 'C-12': 7, 'C-13': 17, 'C-14': 17, 'C-15': 15, 'C-16': 14, 'C-17': 9, 'C-18': 10,
  'C-19': 7, 'C-20': 8, 'C-21': 7, 'C-22': 9, 'C-23': 7, 'C-24': 8, 'C-25': 8, 'C-26': 9, 'C-27': 6,
  'C-28': 6, 'C-29': 8, 'C-40': 10, 'C-44': 7, 'C-45': 8, 'C-47': 13, 'C-48': 12, 'C-49': 9, 'C-54': 14, 'C-55': 9,
  'C-56': 1, // CR-0062: the logo page holds the logo alone; the divider lost its plate (7 to 6)
};

const component = (id: string): string => id.split(':')[0]!;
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

/** The components of a deck with the pages each takes, in file order: "C-04 x6". */
const outline = (d: BookDeck): string => d.slideIds.map((id) => {
  const n = d.ofSlide.filter((x) => x === id).length;
  return n === 1 ? id : `${id} x${n}`;
}).join(', ');

describe('the books', () => {
  test('three synthetic books: under five holdings; over fifty with PMS, AIF and bonds; a family of several members', () => {
    const [small, large, family] = [smallBook(), largeBook(), familyBook()];
    assert.deepEqual(DECK_BOOKS.map((b) => b().id), ['small', 'large', 'family']);
    for (const b of [small, large, family]) assert.equal(b.book.length, b.holdings, b.id);
    assert.ok(small.holdings < 5);
    assert.ok(large.holdings > 50);
    const members = (b: typeof small): number => new Set(b.book.map((r) => r.client)).size;
    assert.equal(members(family), family.members);
    assert.ok(family.members >= 3);
    for (const b of [small, large, family]) for (const r of b.book) assert.match(String(r.client), /^Sample /, 'a member is synthetic by name');
  });
});

describe('the default deck: the owner\'s slides in his order, one divider per section', () => {
  test('the outline of each book, by hand from the order of CR-0035', async () => {
    const [small, large, family, plan] = await DECKS();
    // CR-0036: the overlap of a large family takes two pages fewer (hybrid funds, PMS and AIF open unticked), the plan's fund table one
    // no C-47 here since CR-0037: its one line was tested on a profile nobody had chosen
    // CR-0062: the logo page opens a deck with a logo (the plan's family below is built without one, so it has none); the large book's second member's holdings
    // stand on one slide (C-21 x5 to x4) and its Debt MF table shares the slide of PMS and AIF (C-22 x5 to x4)
    // CR-0065: the month's eight Market Update slides stand on six (C-04 x8 to x6): the two Commodity charts share a slide, and so do the two
    // Recent Market Updates slides; the large book's Portfolio Analytics keeps two slides (32 funds), its first now with the funds beside the categories
    assert.equal(outline(small!), 'C-56, C-01, C-03:market-update, C-04 x6, C-03:portfolio-overview, C-07, C-08, C-18, C-11, C-24, C-19, C-44, C-03:holdings-performance, C-21, C-15:current, C-16:current, C-17:current, C-54, C-03:annexure, C-22, C-05, C-06');
    assert.equal(outline(large!), 'C-56, C-01, C-03:market-update, C-04 x6, C-03:portfolio-overview, C-07, C-08, C-18, C-10, C-11, C-45, C-24, C-19, C-44 x2, C-03:holdings-performance, C-21 x4, C-15:current, C-16:current, C-17:current, C-54 x2, C-03:annexure, C-22 x4, C-05, C-06');
    assert.equal(outline(family!), 'C-56, C-01, C-03:market-update, C-04 x6, C-03:portfolio-overview, C-07, C-08, C-18, C-10, C-11, C-45, C-24, C-19, C-44 x2, C-03:holdings-performance, C-21 x3, C-15:current, C-16:current, C-17:current, C-54, C-03:annexure, C-22 x2, C-05, C-06');
    // C-47 to C-49 are in none of them since CR-0047: the analyst ticks them; C-46 is in no deck since CR-0052
    // the Review Snapshot (Proposed) of CR-0047 is folded into C-07 (CR-0050)
    // C-13 and C-14 are in this one because the rebalancing tests' family ticks the earlier cards in section 3
    assert.equal(outline(plan!), 'C-01, C-03:market-update, C-04 x6, C-03:portfolio-overview, C-07, C-08, C-18, C-10, C-11, C-45, C-24, C-19, C-44 x2, C-13 x2, C-14, C-03:holdings-performance, C-21 x2, C-15:current, C-16:current, C-17:current, C-03:rebalancing, C-54:pre, C-27, C-54:post, C-55, C-15:post, C-16:post, C-17:post, C-03:annexure, C-22 x3, C-23, C-05, C-06');
  });

  test('the dividers\' titles, in order', async () => {
    const plan = (await DECKS())[3]!;
    assert.deepEqual(plan.inv.slides.flatMap((s) => s.shapes.filter((x) => x.name === 'C-03 divider title').map((x) => x.text)),
      ['Market Update', 'Portfolio Update', 'Portfolio Holdings & Analytics', 'Rebalancing Opportunities', 'Annexure']);
  });
});

describe('the client-ready checks', () => {
  test('every slide of every deck: what fails is the list of expected gaps, line for line', async () => {
    const found = new Map<string, { count: number; first: string }>();
    for (const d of await DECKS()) {
      d.inv.slides.forEach((s, i) => {
        const id = d.ofSlide[i]!;
        const ceiling = OBJECT_CEILING[component(id)];
        assert.ok(ceiling !== undefined, `${id} has no object ceiling`);
        for (const f of checkSlide(s, id, ceiling)) {
          const have = found.get(`${f.id} ${f.check}`) ?? { count: 0, first: `${d.book.id} slide ${f.page}: ${f.detail}` };
          found.set(`${f.id} ${f.check}`, { ...have, count: have.count + f.count });
        }
      });
    }
    const known = new Map(EXPECTED_GAPS.map(([id, check, , count]) => [`${id} ${check}`, count]));
    assert.deepEqual([...found].filter(([k]) => !known.has(k)).map(([k, v]) => `${k} ${v.count} | ${v.first}`), [], 'a new failure: fix the slide, do not list it');
    assert.deepEqual([...known.keys()].filter((k) => !found.has(k)), [], 'a gap that is closed: take its line out of EXPECTED_GAPS and lower the count');
    assert.deepEqual([...found].filter(([k, v]) => known.get(k) !== v.count).map(([k, v]) => `${k}: ${v.count} places, ${known.get(k)} in the list`), [], 'more places: fix the slide; fewer: lower the number in the list');
    assert.equal(known.size, EXPECTED_GAPS.length, 'one line per slide type and check');
    assert.equal(EXPECTED_GAPS.length, EXPECTED_GAP_COUNT);
  });

  test('the slide types no deck here holds are named: they are not checked', async () => {
    const decks = await DECKS();
    const plan = new Set(decks.flatMap((d) => d.plan.manifest.slides.map((s) => s.id)));
    const seen = new Set(decks.flatMap((d) => d.ofSlide));
    assert.deepEqual([...plan].filter((id) => !seen.has(id)).sort(), [...NOT_EXERCISED].sort());
  });

  test('the object ceilings are the largest counts of these decks: a slide with fewer objects lowers its ceiling', async () => {
    const most: Record<string, number> = {};
    for (const d of await DECKS()) d.inv.slides.forEach((s, i) => { const c = component(d.ofSlide[i]!); most[c] = Math.max(most[c] ?? 0, objectCount(s)); });
    assert.deepEqual(most, { ...OBJECT_CEILING });
  });

  test('the release deck shows no preview marker in any part of the file; a deck of the preview channel fails the check', async () => {
    const preview = await deckOfBook(smallBook());
    const at = preview.ofSlide.indexOf('C-06');
    assert.deepEqual(checkSlide(preview.inv.slides[at]!, 'C-06', 99).map((f) => f.check), ['internal']);
    const release = (await DECKS())[0]!;
    const zip = await loadPptxGenJS().JSZip.loadAsync(release.bytes);
    for (const [name, f] of Object.entries(zip.files)) if (!f.dir && /\.(?:xml|rels)$/.test(name)) assert.doesNotMatch(await f.async('string'), /preview build|not for client use/i, name);
  });
});

describe('one basis for a figure said on two slides (review V-230)', () => {
  const wordsOf = (s: Slide): string => [...s.shapes.map((x) => x.text), ...s.tables.flatMap((t) => t.rows.flatMap((r) => r.cells.map((c) => c.text))), ...s.charts.flatMap((c) => c.categories)].join('\n');
  test('CR-0054: the credit ratings on every debt slide of every deck: each category in its own colour, the legend a line to each with its share; the proposed slide as the one of today', async () => {
    const seen = { rings: 0, proposed: 0, cio: 0, apart: 0 };
    const colours = new Map<string, Set<string>>();
    for (const d of await DECKS()) d.inv.slides.forEach((s, i) => {
      if (component(d.ofSlide[i]!) === 'C-48') for (const c of s.charts.filter((x) => x.categories.includes('AAA/A1+'))) { seen.cio++; c.categories.forEach((k, n) => assert.equal(c.pointColours[n], creditColour(k)?.slice(1), `${d.book.id} C-48 ${k}`)); }
      if (component(d.ofSlide[i]!) !== 'C-16') return;
      const c = s.charts.find((x) => x.name.startsWith('C-16 ratings chart'))!;
      const at = `${d.book.id} ${d.ofSlide[i]}`;
      assert.equal(c.type, 'doughnutChart', at);
      assert.deepEqual(chartFaults(c), [], at);
      legendOf(c).forEach((l, k) => colours.set(l.name, (colours.get(l.name) ?? new Set()).add(c.pointColours[k]!)));
      seen.rings++;
      assert.ok(Math.abs(legendOf(c).reduce((n, l) => n + Number(l.share.slice(0, -1)), 0) - 100) <= 0.0201, at);
      // one basis on the slide, or each heading names its own
      const bonds = /bonds? held directly/.test(wordsOf(s));
      if (bonds) seen.apart++;
      assert.deepEqual([wordsOf(s).includes('direct bonds left out'), /Issuers, direct bonds included/.test(wordsOf(s))], [bonds, bonds], at);
      if (d.ofSlide[i] === 'C-16:post') { seen.proposed++; assert.equal(s.charts.length, d.inv.slides[d.ofSlide.indexOf('C-16:current')]!.charts.length, at); }
    });
    assert.ok(seen.rings >= 10 && seen.proposed >= 2 && seen.cio >= 1 && seen.apart >= 1, JSON.stringify(seen));
    for (const [name, x] of colours) assert.equal(x.size, 1, name);
  });

  test('the overlap, the market-cap mix and the shares name what they are of; no slide points to what another does not show', async () => {
    const seen = { overlap: 0, left: 0, mix: 0, basis: 0, cut: 0, hybrid: 0 };
    for (const d of await DECKS()) d.inv.slides.forEach((s, i) => {
      const id = component(d.ofSlide[i]!);
      const at = `${d.book.id} ${d.ofSlide[i]}`;
      const t = wordsOf(s);
      assert.doesNotMatch(t, /the matrix shows them|pure debt fund/, at);
      if (id === 'C-16') assert.doesNotMatch(t, /Other ratings under/, at);
      if (id === 'C-17' && /Highest overlap/.test(t)) { seen.overlap++; assert.match(t, /Highest overlap among the equity funds: /, at); if (/hybrid funds? (?:is|are) not shown/.test(t)) seen.left++; }
      if (id === 'C-08' && /Within the equity/.test(t)) { seen.mix++; assert.match(t, /The market-cap mix is of the equity whose holdings are known\./, at); }
      if (id === 'C-15' || id === 'C-16') { seen.basis++; assert.match(t, /Holdings are known for [\d.]+% by value of the investments that hold (equity|debt), (?:any hybrid fund|hybrid funds) included; the shares are of the \1 in that part[.,]/, at); }
      if (id === 'C-45' && /The overlap of every pair of these funds is on/.test(t)) {
        const m = d.inv.slides[d.ofSlide.indexOf('C-17:current')]!;
        assert.doesNotMatch(wordsOf(m), /Showing \d+ of \d+/, at);
      }
      if (id === 'C-45' && /Overlap Matrix slide/.test(t)) { // D315: counted again from the two slides as printed
        const m = d.inv.slides[d.ofSlide.indexOf('C-17:current')]!;
        const onMatrix = new Set(m.tables[0]!.rows.slice(1).map((r) => fundName(r.cells[0]!.text.replace(/^\d+\. /, '').replace(/\.\.\.$/, '')))); // a long name is cut to its column
        const here = s.tables[0]!.rows.slice(1).flatMap((r) => r.cells[2]!.text.split(', '));
        const on = here.filter((n) => onMatrix.has(n)).length;
        if (/every pair/.test(t)) assert.equal(on, here.length, at);
        else if (/the 22 largest equity funds by value/.test(t)) { seen.cut++; assert.equal(onMatrix.size, 22, at); assert.ok(t.includes(`equity funds by value; ${on} of the ${here.length} funds here are on it.`), `${at}: ${on} of ${here.length}`); }
        else { seen.hybrid++; assert.match(t, /shows the overlap of these equity funds that have a holdings list; pairs with (.+), a hybrid fund, are not on it\./, at); assert.ok(on >= 2 && on < here.length, at); assert.ok(!onMatrix.has(/pairs with (.+), a hybrid fund/.exec(t)![1]!), at); }
      }
    });
    assert.ok(Object.values(seen).every((n) => n > 0), JSON.stringify(seen));
  });
});

describe('the checks themselves: a slide doctored for each', () => {
  type ShapeEdit = Partial<Slide['shapes'][number]>;
  /** The closing slide of the small book, which passes every check, with one shape changed and other parts replaced. */
  const doctored = async (edit: ShapeEdit, over: Partial<Slide> = {}): Promise<Finding[]> => {
    const d = (await DECKS())[0]!;
    const s = structuredClone(d.inv.slides[d.ofSlide.indexOf('C-06')]!);
    Object.assign(s.shapes.find((x) => x.name === 'C-06 closing text')!, edit);
    return checkSlide({ ...s, ...over }, 'C-21', 12);
  };
  const run = { text: '', size: 8, font: 'Cambria', colour: '6B6B6B', alpha: null, bold: false, italic: true, superscript: false };
  const footnote = (text: string): ShapeEdit => ({ kind: 'shape', text, runs: [{ ...run, text }], x: 13, y: 498, w: 931, h: 19, insets: [0, 0, 0, 0] });

  test('the slide as it is passes', async () => assert.deepEqual(await doctored({}), []));
  test('a footnote: two lines pass, three fail', async () => {
    // 8 pt Cambria: "word " is about 21 pt wide, so 931 pt hold 43 to 45 of them
    assert.deepEqual(await doctored(footnote('word '.repeat(80).trim())), []);
    assert.deepEqual((await doctored(footnote('word '.repeat(110).trim()))).map((f) => [f.check, f.detail]), [['footnote', '3 lines']]);
    assert.deepEqual((await doctored(footnote('one\ntwo\nthree'))).map((f) => f.check), ['footnote'], 'line breaks count');
    // upright black text is a footnote by its name, or by its place in the band above the foot band
    const plain = { ...footnote('one\ntwo\nthree'), runs: [{ ...run, italic: false, colour: '000000', text: 'one\ntwo\nthree' }] };
    assert.deepEqual((await doctored(plain)).map((f) => f.check), ['footnote'], 'by place');
    assert.deepEqual((await doctored({ ...plain, y: 300, name: 'C-21 footnote' })).map((f) => f.check), ['footnote'], 'by name');
    assert.deepEqual(await doctored({ ...plain, y: 300 }), [], 'a text elsewhere is not one');
    const s = structuredClone((await DECKS())[0]!.inv.slides[0]!);
    assert.equal(footnoteLines(s), 0, 'the cover has none');
  });
  test('a chart\'s series names are read, and a finding counts its places', async () => {
    const d = (await DECKS())[0]!;
    const chart = d.inv.slides.flatMap((s) => s.charts).find((c) => /<c:ser>[\s\S]*?<c:tx>[\s\S]*?<c:v>[^<]+<\/c:v>/.test(c.xml))!;
    const named = (name: string) => ({ ...chart, xml: chart.xml.replace(/(<c:ser>[\s\S]*?<c:tx>[\s\S]*?<c:v>)[^<]+/, (_m, head: string) => head + name) });
    const of = (f: Finding[]): unknown => f.map((x) => [x.check, x.count]);
    assert.deepEqual(of(await doctored({ text: '' }, { charts: [named('Fund')] })), of(await doctored({ text: '' }, { charts: [chart] })));
    assert.ok((await doctored({}, { charts: [named('Fund, 0.68pp ahead')] })).some((x) => x.check === 'difference'));
    assert.deepEqual(of(await doctored({ text: 'a — b' }, { notes: 'c — d' })), [['dash', 2], ['notes', 1]]);
  });

  test('dashes, differences, internal words, notes, objects, places', async () => {
    const checks = async (text: string): Promise<CheckId[]> => (await doctored({ text })).map((f) => f.check);
    assert.deepEqual(await checks('Large Cap — 67%'), ['dash']);
    assert.deepEqual(await checks('2020–2026'), ['dash']);
    assert.deepEqual(await checks('Large-cap 67%'), []);
    for (const t of ['0.68 pp behind', '0.68pp', '0.68 p.p.', '0.68 p. p. behind', 'ahead by 3 pts', '3pts', '1 pt', 'by 2 percentage points', '1.2 percentage-point', 'ahead by 3 points']) assert.deepEqual(await checks(t), ['difference'], t);
    for (const t of ['68 bps', '8.70%', 'appropriate', 'App', 'These points', 'opts for debt', 'the top part']) assert.deepEqual(await checks(t), [], t);
    for (const t of ['Reading', 'More notes in the slide notes.', 'One finding is not in this deck.', 'Read from holdings.xlsx', 'Family. Portfolio as on 30 Sep 2026',
      'Large 67% (partial coverage)', 'below the sub-scale floors', 'Diagnosis', 'Consistent outperformer; Overlapping exposure', 'Preview build, not for client use']) assert.deepEqual(await checks(t), ['internal'], t);
    for (const t of ['Sample Family', 'Sample Family Portfolio review', 'The evidence supports it']) assert.deepEqual(await checks(t), [], t);
    assert.deepEqual((await doctored({ runs: [{ ...run, italic: false, text: 'p', superscript: true }] })).map((f) => f.check), ['internal']);
    assert.deepEqual((await doctored({}, { notes: 'A note for the analyst' })).map((f) => f.check), ['notes']);
    assert.deepEqual((await doctored({ x: 900, w: 80 })).map((f) => f.check), ['outside']);
    const d = (await DECKS())[0]!;
    const s = d.inv.slides[d.ofSlide.indexOf('C-06')]!;
    assert.deepEqual(checkSlide(s, 'C-06', objectCount(s) - 1).map((f) => f.check), ['objects']);
  });
});
