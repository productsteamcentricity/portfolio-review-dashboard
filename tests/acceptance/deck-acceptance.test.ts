// covers: AC-20 E-73 E-74 U-45 U-46 U-49
// CR-0045: the acceptance of the client deck, over nine whole decks: the small, large and family books of
// tests/fixtures/deck-books.ts and the With Rebalancing deck, each as the page opens and with every analyst toggle ticked, and the
// Review Only deck of the book that keeps a plan (CR-0058), on the release channel. tests/acceptance/deck-client-ready.test.ts holds the checks of one slide's words (dashes, "pp", footnote
// lines, internal wording, notes, objects outside the slide, the slide order); this file holds what needs the whole deck:
// how a slide is filled, one slide for each analysis, one text box for the commentary, native objects, the logo, the cover, the
// rebalancing slides, and that no two slides say one figure two ways and every printed total is the sum of its printed parts.
//
// A check is never weakened for today's deck. What fails today stands in EXPECTED_GAPS with the change request that
// closes it, and is compared exactly: a gap that closes must leave the list, a new failure fails. A wrong figure is never listed.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { DECK_BOOKS, smallBook } from '../fixtures/deck-books.ts';
import { deckOfBook, withPageBlocks, type BookDeck } from '../helpers/deck-books-run.ts';
import { slideInventory, type SlideInventory } from '../helpers/slide-inventory.ts';
import { textsOf } from '../helpers/deck-checks.ts';
import { loadPptxGenJS } from '../helpers/pptxgenjs.ts';
import { NODE_BUILD, nodeWiring } from '../helpers/node-wiring.ts';
import { pageLogos } from '../helpers/two-families.ts';
import { planned } from '../helpers/rebalancing-plan.ts';
import { tickEverySlide } from '../helpers/every-slide.ts';
import { AREA, ARTWORK, component, content, deckFacts, disagreements, fund, layoutFindings, pagesOf, printed, saysOtherHouses, sovereignApart, totalFindings, unitsApart, wholeTable, type Deck } from './deck-acceptance-checks.ts';

/** The change request that closes a gap: the layout piece, no half-empty text pages (CR-0049). */
type Closes = 'CR-0049';
type Gap = readonly [what: string, closes: Closes, places: number, why: string];

const EXPECTED_GAPS: readonly Gap[] = [
  // the lower part of the page is blank: the share of the content area under the last line of text, measured (deck-acceptance-checks.ts, textEnd)
];

/** The slides that stay out of the opening deck until they are rebuilt. */
const REBUILT_FIRST = ['C-47', 'C-48', 'C-49'];
/** The tint of a holding the plan sells whole, on the performance sheet and on Portfolio Actions (table-style.ts). */
const EXIT_TINT = { sheet: 'FBE5D6', actions: 'FDE9D9' };

const seenGaps = new Map<string, { places: number; first: string }>();
const gap = (what: string, first: string): void => { const h = seenGaps.get(what); seenGaps.set(what, { places: (h?.places ?? 0) + 1, first: h?.first ?? first }); };
/** Holds the findings of a check against the list: exactly the listed ones, no fewer. */
function held(prefix: string): void {
  const found = [...seenGaps].filter(([k]) => k.startsWith(prefix));
  const listed = EXPECTED_GAPS.filter(([k]) => k.startsWith(prefix));
  assert.deepEqual(found.map(([k, v]) => `${k}: ${v.places}${listed.some(([w, , n]) => w === k && n === v.places) ? '' : ` | ${v.first}`}`).sort(), listed.map(([k, , n]) => `${k}: ${n}`).sort(), 'a new failure: fix the slide; a gap that closed: take its line out');
}

/** The rebalancing family of the tests has no logo of its own, so the deck is built here with the page's first one. */
async function rebalancing(toggles: boolean, mode: 'RB' | 'RO' = 'RB'): Promise<Deck> {
  const w = nodeWiring({ ...NODE_BUILD, channel: 'release' } as typeof NODE_BUILD);
  withPageBlocks();
  const store = planned(w);
  store.dispatch({ type: 'logo', logo: pageLogos()[0]! });
  store.dispatch({ type: 'review-mode', mode });
  if (toggles) tickEverySlide(store);
  const out = await store.exportFrameDeck({ kind: 'full' });
  assert.equal(out.kind, 'deck');
  return { name: `${mode === 'RB' ? 'rebalancing' : 'a kept plan, Review Only'}${toggles ? ', every slide' : ''}`, inv: await slideInventory(w.last.pptx!.bytes, loadPptxGenJS().JSZip as never), ofSlide: w.last.pptx!.numbering!.flatMap((n) => Array<string>(n.pages).fill(n.id)) };
}
const asDeck = (d: BookDeck, toggles: boolean): Deck => ({ name: `${d.book.id}${toggles ? ', every slide' : ''}`, inv: d.inv, ofSlide: d.ofSlide });
type All = { decks: Deck[]; named: Deck };
const ALL = (() => {
  let p: Promise<All> | null = null;
  return () => (p ??= (async () => {
    const decks: Deck[] = [];
    for (const toggles of [false, true]) {
      for (const book of DECK_BOOKS) decks.push(asDeck(await deckOfBook(book(), { channel: 'release', toggles }), toggles));
      decks.push(await rebalancing(toggles));
    }
    decks.push(await rebalancing(false, 'RO'));
    return { decks, named: asDeck(await deckOfBook(smallBook(), { channel: 'release', name: 'Sample Family' }), false) };
  })());
})();
const isPlan = (d: Deck): boolean => d.name.startsWith('rebalancing');
const at = (d: Deck, page: number): string => `${d.name} slide ${page}`;
const titleOf = (s: SlideInventory['slides'][number]): string => s.shapes.find((x) => x.name === 'chrome title')?.text ?? '';
const PROPOSED = /\(PROPOSED\)/i;
const wordsOf = (d: Deck, id: string): string => pagesOf(d, id).flatMap((p) => textsOf(p.s)).join('\n');

describe('the look of a deck', () => {
  test('the cover: one text box; a chosen name stands in it in capitals, without one only the title and the date', async () => {
    const { decks, named } = await ALL();
    for (const d of [...decks, named]) {
      // CR-0062: the cover follows the logo page
      const first = d.ofSlide.indexOf('C-01');
      assert.deepEqual(d.ofSlide.slice(0, first + 1), ['C-56', 'C-01'], d.name);
      const s = d.inv.slides[first]!;
      const texts = s.shapes.filter((x) => x.text.trim() !== '');
      assert.equal(texts.length, 1, `${d.name}: one text box`);
      const lines = texts[0]!.text.split('\n').map((x) => x.trim()).filter((x) => x !== '');
      assert.deepEqual(lines, d === named ? ['PORTFOLIO REVIEW', 'SAMPLE FAMILY', lines.at(-1)] : ['PORTFOLIO REVIEW', lines.at(-1)], d.name);
      assert.match(lines.at(-1)!, /^\d{1,2} [A-Z][a-z]+, \d{4}$/, d.name);
      const last = texts[0]!.runs.at(-1)!;
      assert.deepEqual([last.size, last.bold, last.italic], [16, true, true], `${d.name}: the date`);
      // the circles, the bar and the foot band, in inches
      const box = (name: string): number[] => { const x = s.shapes.find((y) => y.name === name)!; return [x.x, x.y, x.w, x.h].map((v) => Math.round(v / 0.72) / 100); };
      assert.deepEqual([box('C-01 gold circle'), box('C-01 tan circle'), box('C-01 white circle'), box('C-01 bar'), box('chrome footer band')],
        [[-1.35, 0.45, 6.31, 6.31], [-1.63, -1.56, 4.46, 4.46], [-0.63, -0.56, 2.46, 2.46], [13.01, 0.76, 0.06, 5.84], [0, 6.6, 13.33, 0.9]], d.name);
      assert.equal(d.ofSlide.filter((x) => x === 'C-01' || x === 'C-02').length, 1, `${d.name}: one cover`);
    }
  });

  test('the chosen logo is on every slide, once, on content slides in its box', async () => {
    for (const d of [...(await ALL()).decks, (await ALL()).named]) d.inv.slides.forEach((s, i) => {
      const logos = s.shapes.filter((x) => x.kind === 'picture' && /logo/.test(x.name));
      assert.equal(logos.length, 1, at(d, i + 1));
      const x = logos[0]!;
      // CR-0062: on the logo page the logo is the page: centred, in a room 5.8 in wide and 1.6 in high
      if (component(d.ofSlide[i]!) === 'C-56') assert.ok(Math.abs(x.x + x.w / 2 - 480) <= 0.05 && Math.abs(x.y + x.h / 2 - 270) <= 0.05 && x.w <= 417.65 && x.h <= 115.25 && s.shapes.length === 1, `${at(d, i + 1)}: ${[x.x, x.y, x.w, x.h].join(', ')}`);
      if (!['C-56', 'C-01', 'C-03', 'C-06'].includes(component(d.ofSlide[i]!))) assert.ok(x.x >= 768 - 1 && x.y >= 12.9 - 1 && x.x + x.w <= 947 + 1 && x.y + x.h <= 51.9 + 1, `${at(d, i + 1)}: ${[x.x, x.y, x.w, x.h].join(', ')}`);
    });
  });

  test('no object covers another, no text is taller than its box, no table leaves its area, no page is half empty or blank in its lower third, no card says NA, no two texts run together, every chart is a chart', async () => {
    for (const d of (await ALL()).decks) d.inv.slides.forEach((s, i) => { for (const f of layoutFindings(s, d.ofSlide[i]!)) gap(`look ${component(f.id)} ${f.check}`, `${at(d, f.page)}: ${f.detail}`); });
    held('look ');
  });

  test('Observations are a title and one text box; one Snapshot, in native shapes and no picture (CR-0050)', async () => {
    for (const d of (await ALL()).decks) { const [s, ...more] = pagesOf(d, 'C-07'); assert.ok(s && more.length === 0 && s.s.tables.length === 0 && s.s.charts.length === 0 && s.s.shapes.every((x) => x.kind !== 'picture' || /^(?:chrome|placeholder) /.test(x.name)), d.name); }
    for (const d of (await ALL()).decks) for (const id of ['C-44']) {
      const pages = pagesOf(d, id);
      const own = pages.filter((p) => !PROPOSED.test(titleOf(p.s)));
      // CR-0051: the Snapshot is one page; the Observations are one or two, side by side and numbered
      assert.ok(own.length === 1 || (id === 'C-44' && own.length === 2 && own[1]!.s.index === own[0]!.s.index + 1 && own.every((p, i) => titleOf(p.s).endsWith(`(${i + 1}/2)`))), `${d.name} ${id}: ${own.map((p) => titleOf(p.s)).join(' | ')}`);
      for (const p of pages) assert.deepEqual(content(p.s).map((x) => x.text !== ''), [true], `${at(d, p.s.index)}: one text box`);
    }
  });
});

describe('the slides of a deck', () => {
  test('one slide each: MF overview, MF analysis, same job, equity, debt and overlap, and each proposed one', async () => {
    for (const d of (await ALL()).decks) {
      const n = (id: string): number => d.ofSlide.filter((x) => x === id).length;
      const oneFundEach = !d.ofSlide.includes('C-45');
      for (const id of ['C-18', 'C-19', 'C-15:current', 'C-16:current', 'C-17:current']) assert.equal(n(id), 1, `${d.name} ${id}`);
      if (oneFundEach) assert.match(d.name, /^small/, 'only a book with no two funds of a kind leaves the same-job slide out'); else assert.equal(n('C-45'), 1, d.name);
      for (const id of ['C-15:post', 'C-16:post', 'C-17:post']) assert.equal(n(id), isPlan(d) ? 1 : 0, `${d.name} ${id}`);
    }
  });

  test('the rebalancing slides are in the deck of a plan and in no other', async () => {
    const only = /^C-(?:23|26|27|28|29|40|55)$|:post$|^C-54:pre$|^C-03:rebalancing$/;
    for (const d of (await ALL()).decks) {
      const has = [...new Set(d.ofSlide.filter((x) => only.test(x)))];
      if (!isPlan(d)) { assert.deepEqual(has, [], d.name); assert.doesNotMatch(d.inv.slides.flatMap(textsOf).join('\n'), /\bPROPOSED\b|Rebalancing Opportunities/, d.name); continue; }
      for (const id of ['C-03:rebalancing', 'C-54:pre', 'C-27', 'C-54:post', 'C-55', 'C-15:post', 'C-16:post', 'C-17:post', 'C-23']) assert.ok(has.includes(id), `${d.name} ${id}`);
      // CR-0050: the plan's changes are on the one Review Snapshot
      if (!/WHAT THE PLAN CHANGES/.test(wordsOf(d, 'C-07'))) gap('plan snapshot', `${d.name}: the snapshot does not say what the plan changes`);
      const said = d.inv.slides.flatMap((x, i) => (/^C-(?:07|2[6-9])/.test(d.ofSlide[i]!) ? textsOf(x) : [])).join('\n');
      assert.match(said, /\b(?:tax|exit load)\b/i, `${d.name}: an amount, or that it is not assessed`);
      // CR-0052: the reason stands where the action stood: the holdings sold whole are the shaded ones, as Pre-Rebalancing Portfolio Analytics shades them
      const exits = wholeTable(d, 'C-27', /C-27 table/)!.rows.filter((r) => r.cells[1]!.fill === EXIT_TINT.actions).map((r) => r.cells[1]!.text);
      const pre = pagesOf(d, 'C-54:pre').flatMap((p) => p.s.tables.flatMap((t) => t.rows)).filter((r) => r.cells[0]!.fill === EXIT_TINT.sheet).map((r) => r.cells[0]!.text);
      assert.deepEqual(pre.filter((x) => !exits.some((e) => fund(e.split('\n')[0]!) === fund(x))), [], `${d.name}: the exits of the analytics are those of Portfolio Actions`);
      assert.equal(new Set(exits.map((e) => fund(e.split('\n')[0]!))).size, pre.length, d.name);
      const sheet = pagesOf(d, 'C-22').flatMap((p) => p.s.tables.flatMap((t) => t.rows));
      assert.ok(exits.length > 0, `${d.name}: the plan has an exit`);
      for (const name of exits) {
        const row = sheet.find((r) => r.cells[1]!.text !== '' && name.startsWith(r.cells[0]!.text.replace(/\W+$/, '')));
        assert.ok(row, `${d.name}: ${name} is on the performance sheet`);
        assert.equal(row.cells[0]!.fill, EXIT_TINT.sheet, `${d.name}: ${row.cells[0]!.text}`);
      }
      const shaded = sheet.filter((r) => r.cells[0]!.fill === EXIT_TINT.sheet).map((r) => r.cells[0]!.text.replace(/\W+$/, ''));
      assert.equal(shaded.filter((x) => !exits.some((e) => e.startsWith(x))).length, 0, `${d.name}: no other fund is shaded`);
      for (const id of ['C-15', 'C-16', 'C-17']) { // the pair is laid out alike: the same objects in the same places
        const shape = (v: string): string => pagesOf(d, `${id}:${v}`)[0]!.s.shapes.filter((x) => x.layer !== 'layout').map((x) => x.name.replace(/ proposed$/, '')).join(', ');
        assert.equal(shape('current'), shape('post'), `${d.name} ${id}`);
      }
    }
    held('plan ');
  });

  test('two plans never stand side by side unnamed: the opening deck with the adviser\'s plan has no AI Analyst plan; with both, that one says it is its own draft', async () => {
    let both = 0;
    for (const d of (await ALL()).decks) {
      if (!d.ofSlide.includes('C-27') || !d.ofSlide.includes('C-40')) continue;
      both++;
      assert.match(d.name, /every slide/, 'the slides a deck opens with hold one plan');
      assert.match(wordsOf(d, 'C-40'), /\b(?:own|separate) draft\b/i, d.name);
      for (const p of pagesOf(d, 'C-40')) assert.match(textsOf(p.s).join('\n'), /separate from the adviser's plan/, `${at(d, p.s.index)}: each page says it`);
    }
    assert.ok(both > 0);
  });

  test('the additional tables stay out of the opening deck', async () => {
    for (const d of (await ALL()).decks.filter((x) => !/every slide/.test(x.name))) for (const id of REBUILT_FIRST) if (d.ofSlide.includes(id)) gap(`opens with ${id}`, d.name);
    held('opens with ');
  });

  test('CR-0061: the observations send the reader to no other slide: a paragraph is its text alone', async () => {
    let n = 0;
    for (const d of (await ALL()).decks) for (const p of wordsOf(d, 'C-44').split('\n')) {
      n++;
      assert.doesNotMatch(p, /\bRefer to\b|\bSee [A-Z]/, `${d.name}: ${p}`);
    }
    assert.ok(n > 40, `${n} paragraphs`);
  });

  test('no advice on the fund houses against the plan of the same deck', async () => {
    let plans = 0;
    for (const d of (await ALL()).decks) {
      const actions = wholeTable(d, 'C-27', /C-27 table/);
      if (!actions) continue;
      plans++;
      // the houses the snapshot names as above the cap, and the funds the plan buys
      const line = wordsOf(d, 'C-07').split('\n').find((x) => /are each above the cap/.test(x)) ?? '';
      const houses = (/^(.+?) are each above the cap/.exec(line)?.[1] ?? '').split(/, | and /);
      assert.ok(houses.length > 1, `${d.name}: ${line}`);
      const bought = actions.rows.slice(1).map((r) => r.cells[4]!.text).filter((x) => houses.some((h) => x.startsWith(h)));
      for (const id of ['C-44', 'C-11', 'C-13']) if (bought.length > 0 && saysOtherHouses(wordsOf(d, id))) gap(`advice ${id}`, `${d.name}: the plan buys ${bought.join(', ')}`);
    }
    assert.ok(plans > 0);
    held('advice ');
  });

  test('every issuer is read against the single-issuer limit: the sovereign, REITs and InvITs too', async () => {
    for (const d of (await ALL()).decks) {
      if (!d.ofSlide.includes('C-48')) continue;
      const rows = pagesOf(d, 'C-48').flatMap((p) => p.s.tables.flatMap((t) => t.rows.map((r) => r.cells.map((c) => c.text))));
      const words = wordsOf(d, 'C-48') + rows.flat().join('\n');
      if (sovereignApart(rows, words)) gap('issuer C-48 sovereign', d.name);
      if (unitsApart(rows)) gap('issuer C-48 units', d.name);
    }
    held('issuer ');
  });
});

/** What has to be compared somewhere in the eight decks, or the reader has lost a figure. The designed Snapshot (CR-0050) no longer repeats the
 * fund furthest behind, the ten largest stocks, single sectors and HDFC Bank on these books: each stands on one slide now, so nothing is left to
 * compare it with. It still prints the yield of the debt (the plan's deck, card 4) and the share of one fund house (the family's, a row). */
const COMPARED = [
  /^portfolio value$/, /^invested$/, /^share of Equity$/, /^share of Debt$/, /^value of Equity$/, /^value of (?:Equity|Debt) \/ Mutual Funds$/, /^value of .* large cap$/, /^weight of /, /^xirr of /, /^3Y return of /,
  /^gain$/, /^highest overlap$/, /^yield to maturity$/, /^largest fund house$/, /^fund house axis$/, /^weighted cost$/, /^number of equity funds$/, /^number of mutual funds$/, /^funds in /, /^value of category /, /^share of the equity funds in /,
  /^market cap Large Cap$/, /^largest sector$/, /^largest stock$/, /^largest issuer$/, /^modified duration$/, /^current market cap /, /^post market cap /, /^post sector /, /^post rating /,
  /^stock positions$/, /^companies$/, /^categories of the equity funds$/, /^issuer bajaj finance$/,
  /^issuer government of india$/, /^share of Equity of /, /^plan buys 360 one flexicap$/, /^plan sells /, /^a tenth of the equity$/, /^the two largest fund houses$/, /^cost above the ceiling$/, /^value with a known fee$/,
];

/** Whether the cost card ("\u20B91.86 Cr") prints the amount of a fee total in Lakh, each to its own last digit. */
const samePrice = (card: string, lakh: number): boolean => { const one = /Cr/.test(card) ? 100 : 1; return Math.abs(printed(card)!.value * one - lakh) <= 0.005 * one + 0.005 + 1e-6; };

describe('one figure, one value, over a whole deck', () => {
  test('no two slides say one figure two ways', async () => {
    const wrong: string[] = [];
    const form: string[] = []; // the same value in another unit or with other decimals
    const twice = new Set<string>();
    for (const d of (await ALL()).decks) {
      const facts = deckFacts(d);
      const of = facts.map((f) => f.of);
      for (const f of of) if (of.indexOf(f) !== of.lastIndexOf(f)) twice.add(f);
      for (const x of disagreements(facts)) {
        if (x.kind === 'value') wrong.push(`${d.name}: ${x.text}`); // a wrong figure is reported, never listed as a gap
        else form.push(`${d.name}: ${x.text}`);
      }
    }
    assert.deepEqual(wrong, []);
    assert.deepEqual(form, []);
    assert.deepEqual(COMPARED.filter((re) => ![...twice].some((x) => re.test(x))).map(String), [], 'a figure the reader no longer finds on two slides');
  });

  test('every printed total is the sum of its printed parts', async () => {
    let n = 0;
    for (const d of (await ALL()).decks) { const t = totalFindings(d); assert.deepEqual(t.wrong, [], d.name); n += t.checked; }
    assert.ok(n > 400, `${n} totals`);
  });

  test('the portfolio\'s value is the sum of the uploaded holdings', async () => {
    const { decks } = await ALL();
    for (const make of DECK_BOOKS) {
      const b = make();
      const rupees = b.book.reduce((t, r) => t + (r.mv as number), 0);
      for (const d of decks.filter((x) => x.name.split(',')[0] === b.id)) {
        const f = deckFacts(d).find((x) => x.of === 'portfolio value')!;
        assert.equal(f.value.toFixed(2), (rupees / (f.unit === 'Crore' ? 1e7 : 1e5)).toFixed(2), d.name);
      }
    }
  });

  test('the cost slides price the portfolio alike', async () => {
    let n = 0;
    for (const d of (await ALL()).decks) {
      const card = pagesOf(d, 'C-25')[0]?.s.tables[0]?.rows[0]!.cells.map((c) => c.text).find((x) => /Annual Cost/.test(x));
      const lines = wholeTable(d, 'C-47', /cost\.lines table/);
      if (!card || !lines) continue;
      n++;
      // CR-0048: the slide's fees are in the unit its header names, Lakh; a card in Crore is the same amount to its last digit
      assert.match(lines.rows[0]!.cells[3]!.text, /\(\u20B9\s?Lakh\)/, d.name);
      const lakh = printed(lines.rows.at(-1)!.cells[3]!.text)!.value;
      assert.ok(samePrice(card, lakh), `${d.name}: ${card} and ${lakh} Lakh`);
    }
    assert.ok(n >= 3);
  });

  test('a share or a count of the funds may differ between two slides only when the headers name different bases', async () => {
    let differ = 0;
    for (const d of (await ALL()).decks) {
      const over = wholeTable(d, 'C-18', /C-18 table/)!;
      const quant = wholeTable(d, 'C-20', /C-20 table/);
      if (!quant) continue;
      const head = over.rows[0]!.cells.map((c) => c.text.replace(/\n/g, ' '));
      const share = (t: typeof over, c: number): Map<string, string> => new Map(t.rows.slice(1).map((r) => [r.cells[0]!.text, r.cells[c]!.text.replace('%', '')]));
      const a = share(over, 3);
      const b = share(quant, 2);
      if ([...a].some(([k, v]) => b.has(k) && b.get(k) !== v)) { differ++; assert.match(head[3]!, /equity/i, d.name); }
      const card = pagesOf(d, 'C-18')[0]!.s.tables.find((t) => /kpi strip/.test(t.name))!.rows[0]!.cells.map((c) => c.text).find((x) => /Funds$/.test(x))!;
      if (card.split('\n')[0] !== quant.rows.at(-1)!.cells[1]!.text ) assert.match(card, /equity/i, d.name);
    }
    assert.ok(differ > 0);
  });

  test('where the profile table\'s shares are not the asset allocation\'s, the slide says why', async () => {
    let differ = 0;
    for (const d of (await ALL()).decks) {
      const shares = new Map(deckFacts(d).filter((f) => f.at === 'C-08' && f.of.startsWith('share of ')).map((f) => [f.of.slice(9), f.value]));
      const says = (id: string, text: string): void => { assert.match(text, /hybrid funds?\b/i, `${d.name}: ${id} splits the hybrid funds and says so`); };
      const ips = wholeTable(d, 'C-12', /C-12 table/);
      const row = ips?.rows.find((r) => r.cells[2]!.text === 'Equity');
      if (row && printed(row.cells[4]!.text)!.value !== shares.get('Equity')) { differ++; says('C-12', wordsOf(d, 'C-12')); }
      const plan = wholeTable(d, 'C-26', /allocation table/)?.rows.find((r) => r.cells[0]!.text === 'Equity');
      if (plan && printed(plan.cells[1]!.text)!.value !== shares.get('Equity')) { differ++; says('C-26', wordsOf(d, 'C-26')); }
    }
    assert.ok(differ > 0);
  });

  test('the closest pair of the snapshot and of the observations is the highest overlap of the matrix', async () => {
    let n = 0, rows = 0;
    const pair = (t: string | undefined): string | undefined => t?.split(' and ').map(fund).join(' and ');
    for (const d of (await ALL()).decks) {
      const top = pair(/among the equity funds: (.+) at [\d.]+%/.exec(pagesOf(d, 'C-17:current')[0]!.s.shapes.find((x) => x.name === 'chrome footnote')!.text)?.[1]);
      assert.ok(top, d.name);
      const row = pair(/^(.+? and .+?) share (?:more than half|a large part) of their portfolios/m.exec(wordsOf(d, 'C-07'))?.[1]);
      if (row) { rows++; assert.equal(row, top, d.name); }
      const said = pair(/The highest overlap is between (.+?), which have/.exec(wordsOf(d, 'C-44'))?.[1]);
      if (said) { n++; assert.equal(said, top, d.name); }
    }
    assert.ok(n > 0 && rows > 0);
  });
});

test('the list of gaps: every line met, each once', async () => {
  await ALL();
  assert.equal(new Set(EXPECTED_GAPS.map(([k]) => k)).size, EXPECTED_GAPS.length);
  assert.deepEqual(EXPECTED_GAPS.filter(([k]) => !seenGaps.has(k)).map(([k]) => k), []);
});

describe('the checks themselves: a deck doctored for each', () => {
  /** A copy of a deck with the text of cells changed; the runs follow the text. */
  const doctor = (d: Deck, id: string, table: RegExp, edits: ReadonlyArray<readonly [row: string | number, col: number, to: string]>): Deck => {
    const inv: SlideInventory = structuredClone(d.inv);
    const copy = { ...d, inv };
    for (const [row, col, to] of edits) {
      const rows = pagesOf(copy, id).flatMap((p) => p.s.tables.filter((t) => table.test(t.name)).flatMap((t) => t.rows));
      const cell = (typeof row === 'number' ? rows[row]! : rows.find((r) => r.cells.some((c) => c.text === row))!).cells[col]!;
      cell.text = to;
      if (cell.runs[0]) cell.runs = [{ ...cell.runs[0], text: to }];
    }
    return copy;
  };
  const values = (d: Deck): string[] => disagreements(deckFacts(d)).filter((x) => x.kind === 'value').map((x) => x.text.split(':')[0]!);

  test('a seeded contradiction between two slides is found, whatever the figure', async () => {
    const [small, large, family, plan] = (await ALL()).decks.slice(4) as [Deck, Deck, Deck, Deck];
    assert.deepEqual(values(small), []);
    const seeds: ReadonlyArray<readonly [Deck, string, RegExp, string | number, number, string, string]> = [
      [small, 'C-08', /C-08 table/, 'Grand Total', 2, '61.00', 'portfolio value'],
      [small, 'C-08', /C-08 table/, 'Equity', 3, '71.00%', 'share of Equity'],
      [small, 'C-19', /C-19 table/, 1, 2, '24.01', 'value of sbi large cap'],
      [small, 'C-24', /contributors/, 2, 3, '12.21%', 'xirr of sbi large cap'],
      [small, 'C-25', /C-25 table/, 2, 2, '41.00%', 'weight of sbi large cap'],
      [family, 'C-10', /C-10 table/, 'Debt', 4, '7.02', 'value of Debt'],
      [family, 'C-18', /C-18 table/, 'Total', 1, '12', 'number of equity funds'],
      [family, 'C-45', /C-45 table/, 1, 4, '41.73%', 'share of the equity funds in large cap fund'],
      [family, 'C-20', /C-20 table/, 'Total', 1, '16', 'number of mutual funds'],
      [family, 'C-20', /C-20 table/, 'Focused Fund', 4, '9.29', '3Y return of axis focused'],
      [large, 'C-12', /C-12 table/, 'Single AMC exposure', 4, '30.12%', 'largest fund house'],
      [large, 'C-12', /C-12 table/, 'Single Issuer (in debt)', 4, '7.97%', 'largest issuer'],
      [large, 'C-12', /C-12 table/, 'Portfolio Cost', 4, '112 bps', 'weighted cost'],
      [large, 'C-15:current', /companies/, 1, 1, '8.88%', 'largest stock'],
      [plan, 'C-29', /rb-impact-mcap /, 'Mid Cap', 2, '25.37', 'post market cap Mid Cap'],
    ];
    assert.deepEqual(seeds.filter(([d, id, table, row, col, to, of]) => !values(doctor(d, id, table, [[row, col, to]])).includes(of)).map(([d, id, , , , , of]) => `${d.name} ${id}: ${of}`), []);
    // the overlap of a pair, in the matrix only: the footnote still says the old one
    assert.deepEqual([...new Set(values(doctor(small, 'C-17:current', /matrix/, [[1, 2, '99.00%'], [2, 1, '99.00%']])))], ['highest overlap']);
  });

  test('the unit and the decimals of a figure count too', async () => {
    const small = (await ALL()).decks[0]!;
    const kinds = (d: Deck): string[] => [...new Set(disagreements(deckFacts(d)).filter((x) => / on C-19/.test(x.text)).map((x) => x.kind))];
    assert.deepEqual(kinds(small), []);
    assert.deepEqual(kinds(doctor(small, 'C-19', /C-19 table/, [[1, 2, '24.0']])), ['decimals']);
    assert.deepEqual(kinds(doctor(small, 'C-19', /C-19 table/, [[0, 2, 'CMV\n(\u20B9 Crore)'], [1, 2, '0.24'], [2, 2, '0.18']])), ['unit'], '24.00 Lakh is 0.24 Crore: one value, two units');
  });

  test('a total that is not the sum of its parts is found; one within the rounding of its parts is not', async () => {
    const [small, , family] = (await ALL()).decks as [Deck, Deck, Deck];
    const wrong = (d: Deck): number => totalFindings(d).wrong.length;
    assert.equal(wrong(small), 0);
    assert.ok(wrong(doctor(small, 'C-18', /C-18 table/, [['Total', 2, '42.02']])) === 1);
    assert.equal(wrong(doctor(small, 'C-18', /C-18 table/, [['Total', 2, '42.01']])), 0, 'two parts and a total can be 0.015 apart');
    assert.ok(wrong(doctor(small, 'C-21', /C-21 table/, [['Grand Total', 4, '61.00']])) >= 1, 'the sum, and each share of it');
    assert.ok(wrong(doctor(family, 'C-10', /C-10 table/, [['Equity', 1, '7.03 (72.20%)']])) >= 2, 'down the column and across the row');
  });

  // CR-0048 (D356): C-47 is in Lakh beside slides in Crore
  test('the cost slide in Lakh: another amount than the holdings\' is found, the same amount is not; nor does the cost card take another fee total', async () => {
    const large = (await ALL()).decks[5]!;
    assert.match(large.name, /^large/);
    const cost = /cost\.lines table/;
    // CR-0055: the slide has the five largest fees; one of them that the slides in Crore print by the same name
    const holding = wholeTable(large, 'C-47', cost)!.rows.slice(1, 6).map((r) => r.cells[0]!.text).find((n) => disagreements(deckFacts(doctor(large, 'C-47', cost, [[n, 1, '1.00']]))).length > 0)!;
    const row = wholeTable(large, 'C-47', cost)!.rows.findIndex((r) => r.cells[0]!.text === holding);
    const found = `value value of ${holding.toLowerCase()}`;
    const was = printed(wholeTable(large, 'C-47', cost)!.rows[row]!.cells[1]!.text)!.value;
    const on47 = (d: Deck): string[] => disagreements(deckFacts(d)).filter((x) => / on C-47/.test(x.text)).map((x) => `${x.kind} ${x.text.split(':')[0]}`);
    assert.deepEqual(on47(large), []);
    const to = (v: number): Deck => doctor(large, 'C-47', cost, [[holding, 1, v.toFixed(2)]]);
    assert.deepEqual(on47(to(was + 2)), [found], 'two Lakh more than the slides in Crore say');
    assert.deepEqual(on47(to(was / 100)), [found], 'the figure in Crore under a header in Lakh');
    assert.deepEqual(on47(to(was + 0.3)), [], 'within the last digit of a figure in Crore');
    assert.ok(samePrice('\u20B91.86 Cr', 186.46) && !samePrice('\u20B91.86 Cr', 187.46) && !samePrice('\u20B91.86 Cr', 1.86));
  });

  /** The first number of a printed figure, one more: no value of this file's own. */
  const more = (t: string): string => t.replace(/[\d,]*\.?\d+/, (x) => { const n = x.replace(/,/g, ''); return (Number(n) + 1).toFixed(n.includes('.') ? n.length - n.indexOf('.') - 1 : 0); });
  const cellsOf = (d: Deck, id: string, table: RegExp) => pagesOf(d, id).flatMap((p) => p.s.tables.filter((t) => table.test(t.name)).flatMap((t) => t.rows));
  /** A copy of a deck with one cell, or one text box, changed by a rule. */
  const cellBy = (d: Deck, id: string, table: RegExp, row: (r: string[]) => boolean, col: number, to = more): Deck => {
    const copy = { ...d, inv: structuredClone(d.inv) };
    const c = cellsOf(copy, id, table).find((r) => row(r.cells.map((x) => x.text)))!.cells[col]!;
    assert.notEqual(to(c.text), c.text);
    c.text = to(c.text);
    return copy;
  };
  const textBy = (d: Deck, id: string, name: string, figure: RegExp): Deck => {
    const copy = { ...d, inv: structuredClone(d.inv) };
    // the page that prints the figure: the Observations can have two (CR-0051)
    const boxes = pagesOf(copy, id).flatMap((p) => p.s.shapes.filter((y) => y.name === name)), x = boxes.find((y) => figure.test(y.text)) ?? boxes[0]!;
    assert.match(x.text, figure);
    x.text = x.text.replace(figure, (m, lead: string) => lead + more(m.slice(lead.length)));
    return copy;
  };
  /** The name of the Snapshot's box with this text. */
  const shapeOf = (d: Deck, re: RegExp): string => pagesOf(d, 'C-07')[0]!.s.shapes.find((x) => re.test(x.text))!.name;
  const totals = (d: Deck): string => totalFindings(d).wrong.join('\n');

  test('Cost Efficiency: a wrong total and one wrong fee are found', async () => {
    for (const d of (await ALL()).decks.slice(4, 8)) {
      const rows = cellsOf(d, 'C-47', /cost\.lines table/);
      const col = rows[0]!.cells.findIndex((c) => /^Fee/.test(c.text));
      assert.equal(totals(d), '', d.name);
      const last = rows.at(-1)!.cells[0]!.text;
      const big = (t: string): string => t.replace(/[\d,]*\.?\d+/, (x) => String(Number(x.replace(/,/g, '')) * 2)); // the fees are rounded to a rupee: more than their rounding
      assert.match(totals(cellBy(d, 'C-47', /cost\.lines table/, (r) => r[0] === last, col, big)), /C-47 fee a year/, d.name);
      assert.match(totals(cellBy(d, 'C-47', /cost\.lines table/, (r) => /[1-9]/.test(r[col]!) && !/^Fee/.test(r[col]!), col, big)), /C-47 fee a year/, d.name);
    }
  });

  test('the yield of the debt and the share of one fund house, on the Snapshot and on its own slide: held, and a contradiction seeded in each is found', async () => {
    const [, , family, plan] = (await ALL()).decks.slice(4) as [Deck, Deck, Deck, Deck];
    const on = (d: Deck, of: string): string[] => [...new Set(deckFacts(d).filter((f) => f.of === of).map((f) => f.at.slice(0, 4)))].sort();
    assert.deepEqual([on(plan, 'yield to maturity'), on(family, 'fund house axis')], [['C-07', 'C-16'], ['C-07', 'C-11']]);
    const seeds: ReadonlyArray<readonly [Deck, string]> = [
      [textBy(plan, 'C-07', shapeOf(plan, /\nThe yield to maturity of the debt/), /()^[\d.]+/), 'yield to maturity'],
      [textBy(plan, 'C-07', shapeOf(plan, /\nThe yield to maturity of the debt/), /(modified duration of )[\d.]+/), 'modified duration'],
      [textBy(family, 'C-07', `${shapeOf(family, /^One fund house above the cap/)} figure`, /()^[\d.]+/), 'fund house axis'],
    ];
    for (const [d, of] of seeds) assert.ok(values(d).includes(of), `${d.name}: ${of}`);
  });

  test('a contradiction seeded for each reader: the plan, the issuers, the stocks, the categories, the allocation, the snapshot, the observations', async () => {
    const { decks } = await ALL();
    const [, large, family, plan] = decks.slice(4) as [Deck, Deck, Deck, Deck];
    const opening = decks[1]!; // the large book as it opens: its observations are others than with every slide ticked
    const flexi = (r: string[]): boolean => /^360 ONE Flexicap/.test(r[0]!);
    const worth = pagesOf(large, 'C-07')[0]!.s.shapes.find((x) => /^C-07 card \d+$/.test(x.name) && /\nThe value of the portfolio today\./.test(x.text));
    const seeds: ReadonlyArray<readonly [Deck, string]> = [
      [cellBy(plan, 'C-27', /C-27 table/, (r) => /^360 ONE Flexicap/.test(r[4]!), 5), 'plan buys 360 one flexicap'],
      [cellBy(plan, 'C-27', /C-27 table/, (r) => /^360 ONE Multi Asset/.test(r[1]!), 2), 'plan sells 360 one multi asset allocation'],
      [cellBy(plan, 'C-23', /table/, flexi, cellsOf(plan, 'C-23', /table/)[0]!.cells.length - 1), 'plan buys 360 one flexicap'],
      [cellBy(large, 'C-48', /debt\.issuers table/, (r) => /^Bajaj/.test(r[0]!), 1), 'largest issuer'],
      [cellBy(large, 'C-48', /debt\.issuers table/, (r) => /^NTPC/.test(r[0]!), 1), 'issuer ntpc'],
      [cellBy(large, 'C-15:current', /kpi strip/, () => true, 0), 'stock positions'],
      [cellBy(family, 'C-18', /kpi strip/, () => true, 4), 'categories of the equity funds'],
      [cellBy(family, 'C-21', /C-21 table/, (r) => r[0] === 'Equity', 6), 'share of Equity of sample member two'],
      [textBy(large, 'C-07', 'C-07 card 1', /(on \u20B9)[\d.]+/), 'invested'],
      // the value is on a card of its own where fewer than four others are printed. CR-0061 (D484): one issuer above the limit has a
      // row on the large book, so no card praises the debt beside it; in the first card otherwise
      [worth ? textBy(large, 'C-07', worth.name, /(^\u20B9)[\d.]+/) : textBy(large, 'C-07', 'C-07 card 1', /(now worth \u20B9)[\d.]+/), 'portfolio value'],
      [textBy(opening, 'C-07', 'C-07 card 2', /()^[\d.]+/), 'share of Equity'],
      // with a profile chosen its equity is outside the range: the mix is at the foot (CR-0058)
      [textBy(large, 'C-07', 'C-07 measure 1', /(\n)[\d.]+/), 'share of Equity'],
      [textBy(large, 'C-07', pagesOf(large, 'C-07')[0]!.s.shapes.find((x) => /cap share of the equity/.test(x.text))?.name ?? '', /( \/ )[\d.]+/), 'market cap Mid Cap'],
      [textBy(plan, 'C-07', pagesOf(plan, 'C-07')[0]!.s.shapes.find((x) => /^Largest fund house\n/.test(x.text))!.name, /(\n)[\d.]+/), 'largest fund house'],
      [textBy(opening, 'C-44', 'C-44 text', /(held in debt|against \u20B9)[\d.]+/), 'value of Debt'],
      [textBy(opening, 'C-44', 'C-44 text', /(by approximately \u20B9)[\d.]+/), 'a tenth of the equity'],
      [textBy(opening, 'C-44', 'C-44 text', /(together account for )[\d.]+(?=% of the mutual fund book)/), 'the two largest fund houses'],
      [textBy(opening, 'C-44', 'C-44 text', /(It is also )[\d.]+/), 'issuer bajaj finance'],
      [textBy(opening, 'C-44', 'C-44 text', /(but only )[\d,]+/), 'companies'],
      [textBy(opening, 'C-44', 'C-44 text', /(of the direct shares, \u20B9)[\d.]+/), 'value of Equity / Direct Equity'],
      [textBy(large, 'C-44', 'C-44 text', /(It is )\d+(?= bps a year above)/), 'cost above the ceiling'],
      [textBy(large, 'C-44', 'C-44 text', /(%, on the \u20B9)[\d.]+/), 'value with a known fee'],
      [textBy(plan, 'C-44', 'C-44 text', /(funds hold, equity is )[\d.]+/), 'equity with hybrid funds split'],
      [textBy(plan, 'C-44', 'C-44 text', /(limit for one scheme\. It is )[\d.]+/), 'weight of aditya birla sl large cap'],
    ];
    assert.deepEqual(seeds.filter(([d, of]) => !values(d).includes(of)).map(([d, of]) => `${d.name}: ${of}`), []);
    // and the totals under them
    assert.match(totals(cellBy(plan, 'C-27', /C-27 table/, (r) => r[0] === 'Grand Total', 2)), /C-27 being rebalanced/);
    assert.match(totals(cellBy(plan, 'C-27', /C-27 table/, (r) => r[0] === 'Grand Total', 5)), /C-27 for redeployment/);
    assert.match(totals(cellBy(plan, 'C-27', /C-27 table/, (r) => r[0] === 'Grand Total', 3)), /C-27 unallocated balance/);
    assert.match(totals(cellBy(large, 'C-48', /debt\.issuers table/, (r) => /^All issuers/.test(r[0]!), 1)), /C-48 all issuers/);
    assert.match(totals(cellBy(family, 'C-21', /C-21 table/, (r) => /^Mirae/.test(r[0]!), 6)), /C-21 .*Mirae.* the slide says/);
  });

  test('a page whose text ends high is found, whatever the height of its box', async () => {
    const small = (await ALL()).decks[0]!;
    const looks = (s: Deck['inv']['slides'][number], id: string): string[] => layoutFindings(s, id).map((x) => x.check);
    const page = pagesOf(small, 'C-44')[0]!.s;
    assert.deepEqual(looks(page, 'C-44'), []);
    const one = structuredClone(page); // the observations cut to their first bullet
    const box = one.shapes.find((x) => x.name === 'C-44 text')!;
    box.text = box.text.split('\n')[1]!; // after the heading of its part
    one.xml = one.xml.replace(/<a:p>.*<\/a:p>/s, (all) => { const at = all.indexOf(box.text.split('. ')[0]!); const from = all.lastIndexOf('<a:p>', at); const to = all.indexOf('</a:p>', at) + 6; const end = all.indexOf('</p:txBody>', at); return all.slice(0, to) + all.slice(end); });
    assert.equal(one.shapes.filter((x) => x.name === 'C-44 text').length, 1);
    assert.deepEqual(looks(one, 'C-44'), ['blank']);
    const low = structuredClone(pagesOf(small, 'C-11')[0]!.s); // 2.8 in left blank under what is there
    assert.deepEqual(looks(low, 'C-11'), []);
    const foot = AREA.bottom - 2.8 * 72;
    for (const x of low.shapes) if (x.layer !== 'layout' && !/^chrome/.test(x.name)) { x.y = Math.min(x.y, foot - 20); x.h = Math.min(x.h, foot - x.y); }
    assert.ok(looks(low, 'C-11').includes('blank'));
  });

  test('advice against the plan and an issuer set apart are seen in more than one wording', () => {
    for (const t of ['We would direct new money to other houses.', 'New money placed with other houses would bring them down.', 'redeploying into other quality houses already held', 'Fresh purchases should go to different fund houses.', 'We would invest the next instalments with other AMCs.', 'We recommend directing new investments to other AMCs.']) assert.ok(saysOtherHouses(t), t);
    for (const t of ['The other seven houses are inside the cap.', 'Two fund houses hold most of the fund money.']) assert.ok(!saysOtherHouses(t), t);
    const row = (last: string): string[] => ['Government of India', '3%', '15%', last];
    for (const t of ['sovereign: not read against the limit', 'exempt: government paper', 'not judged']) assert.ok(sovereignApart([row(t)], t), t);
    for (const t of ['within', 'above']) assert.ok(!sovereignApart([row(t)], t), t);
    assert.ok(sovereignApart([row('within')], 'Government paper is not counted against the limit.'));
    for (const r of [['Sample Office Parks REIT', 'REIT or InvIT units'], ['Sample Infra Trust', 'a business trust, not an issuer'], ['Sample Roads InvIT', 'units, left out of the limit']]) assert.ok(unitsApart([r]), r.join(', '));
    assert.ok(!unitsApart([['Sample Office Parks REIT', '4%', '15%', 'within']]));
  });

  test('a box with a figure over a smaller sentence is held to the height of the two, each at its own size', async () => {
    const page = pagesOf((await ALL()).decks[0]!, 'C-07')[0]!.s, name = 'C-07 card 1', card = page.shapes.find((x) => x.name === name)!;
    assert.ok(new Set(card.runs.map((r) => r.size)).size > 1, 'two sizes');
    const tall = (s: typeof page): string[] => layoutFindings(s, 'C-07').filter((x) => x.check === 'tall').map((x) => x.detail.split(':')[0]!);
    assert.deepEqual(tall(page), []);
    // the sentence, in the smaller size, three times as long: in the slide's XML as in the box
    const long = structuredClone(page), small = card.runs.at(-1)!.text, more = [small, small, small].join(' ');
    assert.equal(long.xml.split(small).length, 2);
    long.xml = long.xml.replace(small, () => more);
    const x = long.shapes.find((y) => y.name === name)!;
    x.text = x.text.replace(small, () => more); x.runs.at(-1)!.text = more;
    assert.deepEqual(tall(long), [name]);
  });

  test('a slide doctored for each look', async () => {
    const small = (await ALL()).decks[0]!;
    const page = pagesOf(small, 'C-18')[0]!;
    const looks = (s: typeof page.s, id: string): string[] => layoutFindings(s, id).map((x) => x.check).filter((x) => x !== 'blank'); // the blank foot has a test of its own
    assert.deepEqual(looks(page.s, 'C-18'), []);
    const run = page.s.shapes.find((x) => x.runs.length > 0)!.runs[0]!;
    const with_ = (f: (s: typeof page.s) => void): string[] => { const s = structuredClone(page.s); f(s); return [...new Set(looks(s, 'C-18'))]; };
    const box = (over: object) => ({ ...structuredClone(page.s.shapes.find((x) => x.name === 'chrome footnote')!), name: 'C-18 note', ...over });
    const words = (t: string, size = 10) => ({ text: t, runs: [{ ...run, text: t, size }] });
    assert.deepEqual(with_((s) => { s.shapes.push(box({ x: 30, y: 150, w: 100, h: 40, ...words('A note'), kind: 'picture' })); }), ['picture'], 'inside a table: a picture all the same');
    assert.deepEqual(with_((s) => { s.shapes.push(box({ x: 380, y: 300, w: 150, h: 40, ...words('A note') })); }), ['cover']);
    assert.deepEqual(with_((s) => { s.shapes.push(box({ x: 20, y: 440, w: 100, h: 14, ...words('A note that needs far more than the one line its box has, and more words than that', 12) })); }), ['tall']);
    assert.deepEqual(with_((s) => { const t = s.tables.find((x) => / table$/.test(x.name))!; const x = s.shapes.find((y) => y.name === t.name)!; t.rows.at(-1)!.h += 300; x.h += 300; }), ['cover', 'area'], 'over its own footnote too');
    assert.deepEqual(with_((s) => { s.charts = []; s.shapes = s.shapes.filter((x) => !/ (?:chart|panel)$/.test(x.name)).map((x) => (x.name === 'C-18 table' ? { ...x, h: 60 } : x)); for (const t of s.tables) t.rows = t.rows.slice(0, 2).map((r) => ({ ...r, h: 20 })); }), ['half']);
    assert.deepEqual(with_((s) => { s.tables.find((t) => /kpi strip/.test(t.name))!.rows[0]!.cells[0]!.text = 'NA\nTotal Equity MF CMV'; }), ['card']);
    assert.deepEqual(with_((s) => { const c = s.tables.find((t) => / table$/.test(t.name))!.rows[1]!.cells[0]!; const r = c.runs[0]!; c.runs = [{ ...r, text: 'Large Cap' }, { ...r, text: 'Equity' }]; c.text = 'Large CapEquity'; }), ['joined']);
    assert.deepEqual(with_((s) => { s.shapes.push(box({ x: 20, y: 440, w: 100, h: 14, text: '', runs: [], name: 'C-18 chart bar' })); }), ['drawn']);
    assert.deepEqual(with_((s) => { s.charts[0]!.embedding = null; }), ['picture']);
    assert.deepEqual(with_((s) => { s.shapes.push(box({ x: 20, y: 440, w: 200, h: 14, ...words('\u20B9 60.00 L of 1 Cr') })); }), ['units'], 'lakh written "L"');
    assert.ok(ARTWORK.has('C-04') && layoutFindings(page.s, 'C-04').length === 0);
  });
});
