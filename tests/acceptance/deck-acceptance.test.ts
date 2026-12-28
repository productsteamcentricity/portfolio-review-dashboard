// covers: AC-20 E-73 E-74 U-45 U-46 U-49
// CR-0045: the acceptance of the client deck, over eight whole decks: the small, large and family books of
// tests/fixtures/deck-books.ts and the With Rebalancing deck, each as the page opens and with every analyst toggle ticked, on the
// release channel. tests/acceptance/deck-client-ready.test.ts holds the checks of one slide's words (dashes, "pp", footnote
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
import { ARTWORK, component, content, deckFacts, disagreements, fund, layoutFindings, pagesOf, printed, totalFindings, wholeTable, type Deck } from './deck-acceptance-checks.ts';

/** The change request that closes a gap: the deck follow-ups (CR-0047) or the debt follow-ups (CR-0046). */
type Closes = 'CR-0047' | 'CR-0046';
type Gap = readonly [what: string, closes: Closes, places: number, why: string];

const EXPECTED_GAPS: readonly Gap[] = [
  ['look C-40 half', 'CR-0047', 1, 'the page of the funds to be rebalanced, five of them'],
  ['opens with C-46', 'CR-0047', 4, 'the four additional tables stay out of the opening deck until they are rebuilt'],
  ['opens with C-47', 'CR-0047', 3, 'the same'],
  ['opens with C-48', 'CR-0047', 1, 'the same'],
  ['opens with C-49', 'CR-0047', 1, 'the same'],
  ['plan snapshot', 'CR-0047', 2, 'no slide "Review Snapshot (Proposed)" after the snapshot'],
  ['advice C-44', 'CR-0047', 2, 'new money to other fund houses, on a deck whose plan buys funds of a house named'],
  ['advice C-11', 'CR-0047', 2, 'the same, in the insight of the fund houses\' slide'],
  ['advice C-13', 'CR-0047', 2, 'the same, in the line on the fund houses'],
  ['issuer C-48 sovereign', 'CR-0046', 2, 'the sovereign is "not read against the limit"'],
  ['issuer C-48 units', 'CR-0046', 2, 'REITs and InvITs stand among the lines that are not issuers'],
];

/** The slides that stay out of the opening deck until they are rebuilt. */
const REBUILT_FIRST = ['C-46', 'C-47', 'C-48', 'C-49'];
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
async function rebalancing(toggles: boolean): Promise<Deck> {
  const w = nodeWiring({ ...NODE_BUILD, channel: 'release' } as typeof NODE_BUILD);
  withPageBlocks();
  const store = planned(w);
  store.dispatch({ type: 'logo', logo: pageLogos()[0]! });
  store.dispatch({ type: 'review-mode', mode: 'RB' });
  if (toggles) tickEverySlide(store);
  const out = await store.exportFrameDeck({ kind: 'full' });
  assert.equal(out.kind, 'deck');
  return { name: `rebalancing${toggles ? ', every slide' : ''}`, inv: await slideInventory(w.last.pptx!.bytes, loadPptxGenJS().JSZip as never), ofSlide: w.last.pptx!.numbering!.flatMap((n) => Array<string>(n.pages).fill(n.id)) };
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
      const s = d.inv.slides[0]!;
      assert.equal(d.ofSlide[0], 'C-01', d.name);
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
      if (!['C-01', 'C-03', 'C-06'].includes(component(d.ofSlide[i]!))) assert.ok(x.x >= 768 - 1 && x.y >= 12.9 - 1 && x.x + x.w <= 947 + 1 && x.y + x.h <= 51.9 + 1, `${at(d, i + 1)}: ${[x.x, x.y, x.w, x.h].join(', ')}`);
    });
  });

  test('no object covers another, no text is taller than its box, no table leaves its area, no page is half empty, no card says NA, no two texts run together, every chart is a chart', async () => {
    for (const d of (await ALL()).decks) d.inv.slides.forEach((s, i) => { for (const f of layoutFindings(s, d.ofSlide[i]!)) gap(`look ${component(f.id)} ${f.check}`, `${at(d, f.page)}: ${f.detail}`); });
    held('look ');
  });

  test('Observations and Snapshot are a title and one text box', async () => {
    for (const d of (await ALL()).decks) for (const id of ['C-07', 'C-44']) {
      const pages = pagesOf(d, id);
      assert.equal(pages.filter((p) => !PROPOSED.test(titleOf(p.s))).length, 1, `${d.name} ${id}`);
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
    const only = /^C-(?:23|26|27|28|29|40)$|:post$|^C-03:rebalancing$/;
    for (const d of (await ALL()).decks) {
      const has = [...new Set(d.ofSlide.filter((x) => only.test(x)))];
      if (!isPlan(d)) { assert.deepEqual(has, [], d.name); assert.doesNotMatch(d.inv.slides.flatMap(textsOf).join('\n'), /\bPROPOSED\b|Rebalancing Opportunities/, d.name); continue; }
      for (const id of ['C-03:rebalancing', 'C-27', 'C-15:post', 'C-16:post', 'C-17:post', 'C-23']) assert.ok(has.includes(id), `${d.name} ${id}`);
      const after = titleOf(d.inv.slides[d.ofSlide.findIndex((x) => component(x) === 'C-07') + 1]!);
      if (!/^REVIEW SNAPSHOT \(PROPOSED\)$/i.test(after)) gap('plan snapshot', `${d.name}: after the snapshot stands ${after}`);
      const said = d.inv.slides.flatMap((x, i) => (/^C-(?:07|2[6-9])/.test(d.ofSlide[i]!) ? textsOf(x) : [])).join('\n');
      assert.match(said, /\b(?:tax|exit load)\b/i, `${d.name}: an amount, or that it is not assessed`);
      const sold = wholeTable(d, 'C-27', /C-27 table/)!.rows.filter((r) => r.cells[4]!.text === 'Exit');
      const exits = sold.map((r) => r.cells[1]!.text);
      assert.deepEqual(sold.map((r) => r.cells[1]!.fill).filter((f) => f !== EXIT_TINT.actions), [], `${d.name}: Portfolio Actions`);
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

  test('a slide the observations send the reader to is in the deck', async () => {
    let n = 0;
    for (const d of (await ALL()).decks) {
      const titles = d.inv.slides.map(titleOf);
      for (const m of wordsOf(d, 'C-44').matchAll(/ See ([^.]+)\./g)) for (const name of m[1]!.split(/, and |, /).flatMap((x) => (/^Fund Quality and Risk$/.test(x) ? [x] : x.split(' and ')))) {
        n++;
        assert.ok(titles.some((t) => t.toUpperCase().startsWith(name.toUpperCase())), `${d.name}: See ${name}`);
      }
    }
    assert.ok(n > 40, `${n} places`);
  });

  test('no advice on the fund houses against the plan of the same deck', async () => {
    let plans = 0;
    for (const d of (await ALL()).decks) {
      const actions = wholeTable(d, 'C-27', /C-27 table/);
      if (!actions) continue;
      plans++;
      // the houses the snapshot names as above the cap, and the funds the plan buys
      const line = wordsOf(d, 'C-07').split('\n').find((x) => x.startsWith('Fund houses. ') && /above the cap/.test(x)) ?? '';
      const houses = [...line.matchAll(/(?<=^Fund houses\. |% and |, )([^,%]+?)(?: runs)? [\d.]+%/g)].map((m) => m[1]!);
      assert.ok(houses.length > 1, `${d.name}: ${line}`);
      const bought = actions.rows.slice(1).map((r) => r.cells[5]!.text).filter((x) => houses.some((h) => x.startsWith(h)));
      for (const id of ['C-44', 'C-11', 'C-13']) if (bought.length > 0 && /(?:new money (?:placed with|to)|redeploying into) other (?:quality )?houses/i.test(wordsOf(d, id))) gap(`advice ${id}`, `${d.name}: the plan buys ${bought.join(', ')}`);
    }
    assert.ok(plans > 0);
    held('advice ');
  });

  test('every issuer is read against the single-issuer limit: the sovereign, REITs and InvITs too', async () => {
    for (const d of (await ALL()).decks) {
      if (!d.ofSlide.includes('C-48')) continue;
      const rows = pagesOf(d, 'C-48').flatMap((p) => p.s.tables.flatMap((t) => t.rows.map((r) => r.cells.map((c) => c.text))));
      const words = wordsOf(d, 'C-48') + rows.flat().join('\n');
      if (/sovereign: not read/i.test(words)) gap('issuer C-48 sovereign', d.name);
      if (rows.some((r) => /^REIT or InvIT units$/.test(r[1] ?? ''))) gap('issuer C-48 units', d.name);
    }
    held('issuer ');
  });
});

/** What has to be compared somewhere in the eight decks, or the reader has lost a figure. */
const COMPARED = [
  /^portfolio value$/, /^invested$/, /^share of Equity$/, /^share of Debt$/, /^value of Equity$/, /^value of (?:Equity|Debt) \/ Mutual Funds$/, /^value of .* large cap$/, /^weight of /, /^xirr of /, /^3Y return of /,
  /^gain$/, /^highest overlap$/, /^furthest behind its benchmark$/, /^yield to maturity$/, /^largest fund house$/, /^weighted cost$/, /^number of equity funds$/, /^number of mutual funds$/, /^funds in /, /^value of category /, /^share of the equity funds in /,
  /^market cap Large Cap$/, /^largest sector$/, /^largest stock$/, /^ten largest stocks$/, /^largest issuer$/, /^modified duration$/, /^current market cap /, /^post market cap /, /^post sector /, /^post rating /,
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
    let n = 0;
    const pair = (t: string | undefined): string | undefined => t?.split(' and ').map(fund).join(' and ');
    for (const d of (await ALL()).decks) {
      const top = pair(/among the equity funds: (.+) at [\d.]+%/.exec(pagesOf(d, 'C-17:current')[0]!.s.shapes.find((x) => x.name === 'chrome footnote')!.text)?.[1]);
      assert.ok(top, d.name);
      assert.equal(pair(/Highest overlap\. (.+?) hold [\d.]+% in common/.exec(wordsOf(d, 'C-07'))?.[1]), top, d.name);
      const said = pair(/the closest two, (.+?), share/.exec(wordsOf(d, 'C-44'))?.[1]);
      if (said) { n++; assert.equal(said, top, d.name); }
    }
    assert.ok(n > 0);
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
      [family, 'C-24', /laggards/, 2, 4, '-14.34%', 'furthest behind its benchmark'],
      [large, 'C-15:current', /companies/, 10, 1, '9.99%', 'ten largest stocks'],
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
    for (const [d, id, table, row, col, to, of] of seeds) assert.ok(values(doctor(d, id, table, [[row, col, to]])).includes(of), `${d.name} ${id}: ${of}`);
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
    assert.ok(wrong(doctor(small, 'C-21', /C-21 table/, [['Grand Total', 4, '61.00']])) === 1);
    assert.ok(wrong(doctor(family, 'C-10', /C-10 table/, [['Equity', 1, '7.03 (72.20%)']])) >= 2, 'down the column and across the row');
  });

  // CR-0048 (D356): C-47 is in Lakh beside slides in Crore
  test('the cost slide in Lakh: another amount than the holdings\' is found, the same amount is not; a fee total that does not add up is found', async () => {
    const large = (await ALL()).decks[5]!;
    assert.match(large.name, /^large/);
    const cost = /cost\.lines table/;
    const row = wholeTable(large, 'C-47', cost)!.rows.findIndex((r) => r.cells[0]!.text === 'HDFC Large Cap');
    const was = printed(wholeTable(large, 'C-47', cost)!.rows[row]!.cells[1]!.text)!.value;
    const on47 = (d: Deck): string[] => disagreements(deckFacts(d)).filter((x) => / on C-47/.test(x.text)).map((x) => `${x.kind} ${x.text.split(':')[0]}`);
    assert.deepEqual(on47(large), []);
    const to = (v: number): Deck => doctor(large, 'C-47', cost, [['HDFC Large Cap', 1, v.toFixed(2)]]);
    assert.deepEqual(on47(to(was + 2)), ['value value of hdfc large cap'], 'two Lakh more than the slides in Crore say');
    assert.deepEqual(on47(to(was / 100)), ['value value of hdfc large cap'], 'the figure in Crore under a header in Lakh');
    assert.deepEqual(on47(to(was + 0.3)), [], 'within the last digit of a figure in Crore');
    const total = wholeTable(large, 'C-47', cost)!.rows.at(-1)!.cells;
    const fee = printed(total[3]!.text)!.value;
    const wrong = (d: Deck): string[] => totalFindings(d).wrong.filter((x) => x.startsWith('C-47'));
    assert.deepEqual(wrong(large), []);
    assert.equal(wrong(doctor(large, 'C-47', cost, [[total[0]!.text, 3, (fee + 2).toFixed(2)]])).length, 1);
    assert.ok(samePrice('\u20B91.86 Cr', 186.46) && !samePrice('\u20B91.86 Cr', 187.46) && !samePrice('\u20B91.86 Cr', 1.86));
  });

  test('a slide doctored for each look', async () => {
    const small = (await ALL()).decks[0]!;
    const page = pagesOf(small, 'C-18')[0]!;
    assert.deepEqual(layoutFindings(page.s, 'C-18'), []);
    const run = page.s.shapes.find((x) => x.runs.length > 0)!.runs[0]!;
    const with_ = (f: (s: typeof page.s) => void): string[] => { const s = structuredClone(page.s); f(s); return [...new Set(layoutFindings(s, 'C-18').map((x) => x.check))]; };
    const box = (over: object) => ({ ...structuredClone(page.s.shapes.find((x) => x.name === 'chrome footnote')!), name: 'C-18 note', ...over });
    const words = (t: string, size = 10) => ({ text: t, runs: [{ ...run, text: t, size }] });
    assert.deepEqual(with_((s) => { s.shapes.push(box({ x: 30, y: 150, w: 100, h: 40, ...words('A note'), kind: 'picture' })); }), ['picture'], 'inside a table: a picture all the same');
    assert.deepEqual(with_((s) => { s.shapes.push(box({ x: 380, y: 300, w: 150, h: 40, ...words('A note') })); }), ['cover']);
    assert.deepEqual(with_((s) => { s.shapes.push(box({ x: 20, y: 440, w: 100, h: 14, ...words('A note that needs far more than the one line its box has, and more words than that', 12) })); }), ['tall']);
    assert.deepEqual(with_((s) => { const t = s.tables.find((x) => / table$/.test(x.name))!; const x = s.shapes.find((y) => y.name === t.name)!; t.rows.at(-1)!.h += 300; x.h += 300; }), ['cover', 'area'], 'over its own footnote too');
    assert.deepEqual(with_((s) => { s.charts = []; s.shapes = s.shapes.filter((x) => !/ (?:chart|panel)$/.test(x.name)).map((x) => (x.name === 'C-18 table' ? { ...x, h: 60 } : x)); for (const t of s.tables) t.rows = t.rows.slice(0, 2); }), ['half']);
    assert.deepEqual(with_((s) => { s.tables.find((t) => /kpi strip/.test(t.name))!.rows[0]!.cells[0]!.text = 'NA\nTotal Equity MF CMV'; }), ['card']);
    assert.deepEqual(with_((s) => { const c = s.tables.find((t) => / table$/.test(t.name))!.rows[1]!.cells[0]!; const r = c.runs[0]!; c.runs = [{ ...r, text: 'Large Cap' }, { ...r, text: 'Equity' }]; c.text = 'Large CapEquity'; }), ['joined']);
    assert.deepEqual(with_((s) => { s.shapes.push(box({ x: 20, y: 440, w: 100, h: 14, text: '', runs: [], name: 'C-18 chart bar' })); }), ['drawn']);
    assert.deepEqual(with_((s) => { s.charts[0]!.embedding = null; }), ['picture']);
    assert.ok(ARTWORK.has('C-04') && layoutFindings(page.s, 'C-04').length === 0);
  });
});
