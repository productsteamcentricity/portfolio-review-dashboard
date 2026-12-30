// covers: AC-20 E-23
// CR-0061 (D452 to D455): the Review Snapshot names the category that holds the most money and every other repeated one; it has a row on
// the active large caps, on what the mix lacks and on active fees for an index return, each where its rule holds and only there; the two
// rows on the funds behind are one; the two counts of the equity look-through are said in words that tell them apart; and no paragraph
// of the Portfolio Observations sends the reader to another slide. D468: where the review has no return of the whole portfolio, the row on
// the active fees rests on the funds' own cash flows. An invented book (tests/helpers/argument-books.ts crowdedBook).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { consolidate, deckOfBook, type BookDeck } from '../helpers/deck-books-run.ts';
import { familyBook } from '../fixtures/deck-books.ts';
import { crowdedBook, withTransactions } from '../helpers/argument-books.ts';
import { designOf, droppedFaults, figureFaultsOf, ownRowFaults, readSnapshot, snapshotSlideFaults, stanceFaults, type Printed } from '../helpers/snapshot-checks.ts';
import { argumentOf, truthFaults } from '../helpers/argument-checks.ts';
import { ctxOf, deckFigureFaults, shapeText, slidesOf } from '../helpers/commentary-checks.ts';
import { leadFaults } from '../helpers/join-checks.ts';
import { breachesLimit } from '../../app/src/insights/select.ts';
import type { InsightFinding } from '../../app/src/insights/finding.ts';
import { cioWordedRunOfState } from '../../app/src/ui/store.ts';

const R = { channel: 'release' as const, profile: 1 };
const make = {
  // no transactions file: the base file's own return of each holding
  plain: () => deckOfBook(crowdedBook(), R),
  plan: () => deckOfBook(crowdedBook(), { ...R, rebalance: consolidate(3) }),
  // with one: the portfolio a little ahead of the same money in its benchmarks, and well ahead
  level: () => deckOfBook(crowdedBook(), { ...R, after: withTransactions(crowdedBook(), 0.6) }),
  ahead: () => deckOfBook(crowdedBook(), { ...R, after: withTransactions(crowdedBook(), 1.5) }),
  levelPlan: () => deckOfBook(crowdedBook(), { ...R, after: withTransactions(crowdedBook(), 0.6), rebalance: consolidate(3) }),
} as const;
const PLANS: ReadonlyArray<keyof typeof make> = ['plan', 'levelPlan'];
const kept = new Map<string, Promise<BookDeck>>();
const deck = (k: keyof typeof make): Promise<BookDeck> => { let d = kept.get(k); if (!d) kept.set(k, d = make[k]()); return d; };
const lines = (d: BookDeck): string[] => slidesOf(d, 'C-44').flatMap((s) => shapeText(s, 'C-44 text').split('\n'));
const row = (p: Printed, h: RegExp): Printed['rows'][number] | undefined => p.rows.find((r) => h.test(r.headline));
/** The slide with one row changed, for the test of a check. */
const with1 = (p: Printed, h: RegExp, o: Partial<Printed['rows'][number]>): Printed => ({ ...p, rows: p.rows.map((r) => (h.test(r.headline) ? { ...r, ...o } : r)) });
const JOB = /funds doing one job/, LARGE = /^Active fees for index-like large caps$/, FEES = /^Active fees, index returns$/, BEHIND = /^Active funds behind their benchmark since purchase$/, RANGE = /its range$/;
const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];

describe('CR-0061: the points of the Review Snapshot and the Observations', () => {
  test('every deck here holds against the checks of its slides and of its observations', async () => {
    for (const k of Object.keys(make) as Array<keyof typeof make>) {
      const d = await deck(k), p = readSnapshot(d);
      assert.deepEqual([...snapshotSlideFaults(d, p), ...deckFigureFaults(d).bad, ...truthFaults(argumentOf(d), ctxOf(d)), ...leadFaults(d).bad], [], k);
    }
  });

  test('D452: the row on the funds of one category leads with the one that holds the most money, and names every other', async () => {
    const d = await deck('plain'), p = readSnapshot(d), r = row(p, JOB)!;
    // the money of each category of two or more funds that are no index fund, from the book itself
    const by = new Map<string, { n: number; mv: number }>();
    for (const b of crowdedBook().book) if (b.asset === 'Equity' && !/index/i.test(b.cat)) { const x = by.get(b.cat) ?? { n: 0, mv: 0 }; by.set(b.cat, { n: x.n + 1, mv: x.mv + b.mv! }); }
    const crowded = [...by].filter(([, x]) => x.n > 1).sort((a, b) => b[1].mv - a[1].mv), [top, ...more] = crowded;
    assert.equal(top![0], 'Mid Cap Fund');
    assert.ok(crowded.length >= 4 && more.some(([c, x]) => c === 'Large & Mid Cap Fund' && x.n === 3 && x.mv < top![1].mv / 4), 'the smaller category has three funds');
    assert.deepEqual([r.figure, r.caption], [String(top![1].n), 'Mid Cap funds']);
    assert.match(r.text, /^The four Mid Cap funds hold \u20b9[\d.]+ Cr, [\d.]+% of the equity fund money; also /);
    for (const [c, x] of more) assert.match(r.text, new RegExp(`${c.replace(/ Fund$/, '')} \\((?:two|three|four)(?: funds)?\\)`), `${c} (${x.n}) is not left unsaid`);
    // it opens the slide, and our view speaks of it: the Observations open with the weak funds of ANOTHER category
    assert.equal(p.rows[0], r);
    assert.match(lines(d).find((l) => /^Duplication within/.test(l))!, /^Duplication within Large & Mid Cap funds comes with weak results\./);
    assert.match(p.view.verdict, /several of its funds do the same job\.$/);
    assert.ok(leadFaults(d, 'The portfolio is in gain, but weak funds of one category repeat each other.').bad.length > 0);
    // the check fails on another count, on a category said with another number of funds, and on a category left out
    assert.ok(figureFaultsOf(with1(p, JOB, { figure: '3' }), d).length > 0);
    assert.ok(figureFaultsOf(with1(p, JOB, { caption: 'Large & Mid Cap funds', figure: '3' }), d).some((x) => /do not hold the most money/.test(x)));
    assert.ok(figureFaultsOf(with1(p, JOB, { text: r.text.replace(/, Flexi Cap \(two\)/, '') }), d).some((x) => /flexi cap \(2\) is not named/.test(x)));
    assert.ok(figureFaultsOf(with1(p, JOB, { text: r.text.replace('(three funds)', '(four funds)') }), d).length > 0);
    assert.notEqual(r.text.replace('(three funds)', '(four funds)'), r.text);
  });

  test('D453, D484: both active large caps are behind on the client\'s own cash flows; on this book the six seats go to the fees, four breaches and the category', async () => {
    // with a transactions file the two returns of each holding are the file's own, and the review has the return of the whole portfolio.
    // Its benchmarks are 0.6 a year under the base file's: both funds are still behind, so the rule of the row on the large caps holds
    const d = await deck('level'), p = readSnapshot(d), kinds = designOf(d).rows.map((x) => x.kind);
    const own = crowdedBook().book.filter((b) => b.cat === 'Large Cap Fund');
    assert.ok(own.length === 2 && own.every((b) => b.bmxirr! - 0.6 - b.xirr! >= 0.1));
    // D484: the seats go to the lead (the active fees), to every breach of a limit (a fund house, a scheme, the range of equity, the cost)
    // and to the funds of one category, which hold a fifth of the equity fund money or more. The slide is full: the row on the large caps,
    // which breaches no limit, has no seat here (tests/acceptance/deck-snapshot-category.test.ts reads that row on a book with room for it)
    assert.equal(kinds[0], 'OBS-FEES');
    assert.deepEqual([...kinds].sort(), ['CIO-A3', 'CIO-B4', 'CIO-B5', 'CIO-E2', 'CIO-H2C', 'OBS-FEES']);
    assert.equal(row(p, LARGE), undefined);
    assert.equal(row(readSnapshot(await deck('levelPlan')), LARGE), undefined);
    // 1.5 under: only one is behind, and it holds less than half of the value of the two, so the rule does not hold
    const [lakh, ahead] = [own.map((b) => b.mv!), own.map((b) => b.xirr! - (b.bmxirr! - 1.5))];
    assert.ok(ahead.filter((x) => x <= -0.1).length === 1 && lakh[ahead.findIndex((x) => x <= -0.1)]! < (lakh[0]! + lakh[1]!) / 2);
    assert.equal(row(readSnapshot(await deck('ahead')), LARGE), undefined);
    for (const k of ['level', 'ahead'] as const) assert.deepEqual(ownRowFaults(await deck(k)), [], k);
    // without a transactions file the row on the active funds says who trails on the cash flows, these two among them (D468)
    assert.equal(row(readSnapshot(await deck('plain')), LARGE), undefined);
  });

  test('D484: a finding outside a limit that the engine holds below its floors has no row, and none is asked for; one that it ranks is asked for', async () => {
    // the family book under the Growth profile: the cost of running it is a little above the profile's ceiling. The engine holds that
    // finding below its rupee and share floors: supporting information (insights/select.ts), which it keeps off its first page. The
    // slide reads the findings the engine ranks, so it has no row on the cost, and softer rows stand
    const d = await deckOfBook(familyBook(), { channel: 'release', profile: 2 }), c = ctxOf(d);
    const sel = (cioWordedRunOfState(d.store.get()) as unknown as { run: { selection: { ranked: InsightFinding[]; supporting: InsightFinding[] } } }).run.selection;
    const cost = sel.supporting.find((f) => f.testId === 'CIO-H2C');
    assert.ok(cost !== undefined && breachesLimit(cost) && !cost.material && !sel.ranked.some((f) => [f, ...(f.children ?? [])].some((x) => x.testId === 'CIO-H2C')));
    assert.ok(!designOf(d).rows.some((r) => r.kind === 'CIO-H2C') && designOf(d).rows.length === 6);
    assert.deepEqual(ownRowFaults(d, c), []);
    // the same finding taken for one the engine ranks: its row is asked for while softer rows are printed
    const ranked = { ...c, findings: c.findings.map((f) => (f.testId === 'CIO-H2C' ? { ...f, id: `${f.id}:ranked` } : f)) };
    assert.ok(ownRowFaults(d, ranked).some((x) => /^a breach of a limit has no row \(CIO-H2C\), and "/.test(x)));
  });

  test('D468: without a return of the whole portfolio the row on the active fees rests on the funds\' own cash flows', async () => {
    const d = await deck('plain'), p = readSnapshot(d), r = row(p, BEHIND)!, own = designOf(d).rows.find((x) => x.kind === 'SNAP-FEES')!;
    // by hand from the book: the active equity funds, and those whose benchmark is ten hundredths or more ahead on their own cash flows
    const eq = crowdedBook().book.filter((b) => b.asset === 'Equity'), active = eq.filter((b) => !/index/i.test(b.cat)), late = active.filter((b) => Number((b.bmxirr! - b.xirr!).toFixed(2)) >= 0.1);
    const share = ((late.reduce((t, b) => t + b.mv!, 0) / eq.reduce((t, b) => t + b.mv!, 0)) * 100).toFixed(2);
    assert.ok(eq.every((b) => b.days >= 365) && late.length * 2 >= active.length && late.length < 10);
    assert.deepEqual([r.figure, r.caption, r.head, r.tag], [`${late.length} of ${active.length}`, 'active funds behind', 'NEXT STEP', 'Test these funds against an index fund']);
    // the review's delta, 3: beside the large caps the first sentence counts the funds behind among the active funds, and says no more:
    // with the count of active among all the equity funds as well, the large caps did not fit the slide once a fund could not be compared
    const word = (n: number, start = false): string => { const w = n < 10 ? WORDS[n]! : String(n); return start ? w.charAt(0).toUpperCase() + w.slice(1) : w; };
    assert.deepEqual(own.sentences, [`${word(late.length, true)} of the ${word(active.length)} active funds, ${share}% of the equity fund money, trail their benchmarks since purchase (XIRR).`, 'Both Large Cap funds are among them.']);
    // both sentences fit the row of a full slide: the large caps are said on it
    assert.equal(p.rows.length, 6);
    assert.equal(r.text, own.sentences.join(' '));
    // it stands where the row on the portfolio's own return would: after the row our view speaks of, before the other findings
    assert.equal(p.rows[1], r);
    assert.equal(row(p, FEES), undefined);
    // the checks fail on another count, on another share, and on a count in the words that is not the figure's
    assert.ok(figureFaultsOf(with1(p, BEHIND, { figure: `${late.length + 1} of ${active.length}` }), d).length > 0);
    assert.ok(figureFaultsOf(with1(p, BEHIND, { text: r.text.replace(`${share}%`, '61.30%') }), d).length > 0);
    assert.notEqual(r.text.replace(`${word(late.length, true)} of the`, `${word(late.length + 2, true)} of the`), r.text);
    assert.ok(figureFaultsOf(with1(p, BEHIND, { text: r.text.replace(`${word(late.length, true)} of the`, `${word(late.length + 2, true)} of the`) }), d).length > 0);
    // and the sentence that names the large caps is on the slide, not only in the design: without it the check on the print fails
    assert.deepEqual(droppedFaults(p, d), []);
    assert.ok(droppedFaults(with1(p, BEHIND, { text: own.sentences[0]! }), d).some((x) => /loses a fact for room: "Both Large Cap funds are among them\."$/.test(x)));
    // beside a plan: what it does with the funds that are behind
    const q = row(readSnapshot(await deck('plan')), BEHIND)!;
    assert.equal(q.head, 'IN THE PLAN');
    assert.match(q.tag, /^(?:Exits|Reduces|Adds to) /);
    // with the return of the whole portfolio in the review this row is not printed
    for (const k of ['level', 'ahead', 'levelPlan'] as const) assert.equal(row(readSnapshot(await deck(k)), BEHIND), undefined, k);
  });

  test('D454: one row says the class outside its range and what the mix lacks', async () => {
    const d = await deck('plain'), p = readSnapshot(d), r = row(p, RANGE)!, debt = crowdedBook().book.filter((b) => b.asset === 'Debt').reduce((t, b) => t + b.mv!, 0), all = crowdedBook().book.reduce((t, b) => t + b.mv!, 0);
    assert.ok((debt / all) * 100 < 5);
    assert.equal(r.headline, 'Equity above its range');
    assert.match(r.text, new RegExp(`asks for \\d+% to \\d+%: the distance is \u20b9[\\d.]+ Cr\\. (?:Debt held directly is only ${((debt / all) * 100).toFixed(2)}%|Debt \\(${((debt / all) * 100).toFixed(2)}% held directly\\) is below its range too), and no commodities or REITs/InvITs are held directly\\.`));
    assert.equal(p.rows.filter((x) => /fixed income|not held/i.test(x.headline)).length, 0, 'one row, not two');
    // the yield of the debt is no "steady part of the return" beside it
    assert.ok(p.cards.every((c) => !/steady part of the return/.test(c.text)));
    assert.ok(figureFaultsOf(with1(p, RANGE, { text: r.text.replace(/(Debt \(|only )[\d.]+%/, (_m: string, a: string) => `${a}4.10%`) }), d).length > 0);
  });

  test('D455: active fees for an index return: with the two returns of one set of cash flows, within one percent a year', async () => {
    const d = await deck('level'), p = readSnapshot(d), r = row(p, FEES)!, [a, b] = r.figure.split(' vs ').map((x) => Number(x.replace('%', '')));
    assert.ok(a! > b! && a! - b! <= 1, r.figure);
    assert.equal(r.caption, 'a year, and the benchmark');
    const eq = crowdedBook().book.filter((x) => x.asset === 'Equity'), active = eq.filter((x) => !/index/i.test(x.cat)).length;
    assert.match(r.text, new RegExp(`^${active} of the ${eq.length} equity funds are active, and since purchase \\(XIRR\\) the portfolio is only (\\d+ bps|[\\d.]+%) a year ahead of the same money placed in the benchmarks\\.`));
    assert.equal(p.rows[0], r);
    assert.match(p.view.verdict, /^The portfolio is in gain, but active fees have added little or nothing to its return\.$/);
    assert.equal(row(p, /trails the benchmark/), undefined);
    // the return is said once on the slide: the first card gives the gain in money beside this row
    assert.equal(designOf(d).cards[0]!.id, 'return');
    assert.match(p.cards[0]!.text, /^The gain on the money invested: /);
    assert.doesNotMatch(p.cards.map((c) => `${c.figure} ${c.text}`).join(' '), /XIRR|benchmark/);
    // the checks fail on another return, on another count and on the other side of the benchmarks
    assert.ok(figureFaultsOf(with1(p, FEES, { figure: `${(a! + 0.3).toFixed(2)}% vs ${b!.toFixed(2)}%` }), d).length > 0);
    assert.ok(figureFaultsOf(with1(p, FEES, { text: r.text.replace(`${active} of the`, `${active - 2} of the`) }), d).length > 0);
    assert.ok(stanceFaults(with1(p, FEES, { text: r.text.replace('ahead of', 'behind') }), d).length > 0);
    // more than one percent ahead: no such row; and none without the transactions, which alone give the two returns
    assert.equal(row(readSnapshot(await deck('ahead')), FEES), undefined);
    assert.equal(row(readSnapshot(await deck('plain')), FEES), undefined);
    assert.equal(designOf(await deck('plain')).cards[0]!.id, 'return');
    assert.doesNotMatch(readSnapshot(await deck('plain')).cards[0]!.text, /XIRR|benchmark/);
  });

  test('the two counts of the look-through say whose they are and why they differ; no paragraph points to a slide', async () => {
    for (const k of ['plain', 'level'] as const) {
      const all = lines(await deck(k)), own = all.find((l) => /stock positions/.test(l))!;
      // this book holds two hybrid funds with shares: the counts are of the equity and the hybrid funds
      assert.match(own, /The equity and hybrid funds hold [\d,]+ stock positions between them, but only [\d,]+ different companies: the same company is held by several funds\./, k);
      assert.doesNotMatch(all.join('\n'), /resolve to|unique companies|\bRefer to\b/, k);
    }
  });

  test('the largest sector within its limit, and the debt in one card; the funds behind in one row; the plan answers as many points as it says', async () => {
    // without a profile there is no range for the shares of large, mid and small companies, nor for the modified duration: both cards stand
    const free = readSnapshot(await deckOfBook(crowdedBook(), { channel: 'release' })), caps = free.cards.find((c) => /cap share of the equity/.test(c.text))!, debt = free.cards.find((c) => /yield to maturity/.test(c.text))!;
    assert.match(caps.text, /The largest sector is [A-Z][\w &]+: [\d.]+% of the equity, within the limit of \d+% for one sector\.$/);
    assert.match(debt.text, /^The yield to maturity of the debt, with a modified duration of [\d.]+ years\./);
    assert.equal(free.cards.filter((c) => /high grade|yield to maturity/.test(c.text)).length, 1);
    assert.ok(free.strip.measures.every((m) => !/^Debt /.test(m.label)), 'the card gives the two figures of the debt: not at the foot as well');
    // The review's follow-up c: under the Balanced profile this book is outside the range for the shares of the companies by size and for
    // the modified duration, so neither is under "What is working". The largest sector, within its limit, has the card to itself, and the
    // yield and the duration of the debt are described at the foot (D521)
    const d = await deck('plain'), p = readSnapshot(d), table = (ctxOf(d).facts.detail!.ips as unknown as { v: { rows: Array<{ key: string; breach: boolean }> } }).v.rows;
    assert.ok(table.some((q) => ['lgCap', 'mdCap', 'smCap'].includes(q.key) && q.breach) && table.some((q) => q.key === 'modDur' && q.breach));
    assert.ok(p.cards.every((c) => !/cap share of the equity|yield to maturity|modified duration/.test(c.text)));
    assert.match(p.cards.find((c) => /largest sector/.test(c.text))!.text, /^of the equity is in [A-Z][\w &]+, the largest sector: within the limit of \d+% for one sector\.$/);
    assert.deepEqual(p.strip.measures.filter((m) => /^Debt /.test(m.label)).map((m) => m.label), ['Debt yield to maturity', 'Debt modified duration, years']);
    // the card of the largest sector prints a share of the equity: the footnote dates the equity holdings, as beside the market-cap card
    for (const q of [free, p]) assert.match(q.footnote, /\bEquity holdings as on \d/);
    for (const k of Object.keys(make) as Array<keyof typeof make>) {
      const x = await deck(k), q = readSnapshot(x), g = designOf(x);
      assert.ok(q.rows.filter((r) => /not kept up|funds? to look at/.test(r.headline)).length <= 1, k);
      assert.ok(q.rows.length <= 6);
      const m = /acts on (\w+) of the (\w+) points|acts on (every|this) point/.exec(q.view.reason), acts = g.rows.filter((r) => r.tag.acts).length, words = ['no', 'one', 'two', 'three', 'four', 'five', 'six'];
      if (PLANS.includes(k)) { assert.ok(m, q.view.reason); assert.deepEqual(m[1] ? [m[1], m[2]] : [words[acts], words[q.rows.length]], [words[acts], words[q.rows.length]]); assert.ok(acts > 0 && acts === q.rows.filter((r) => r.head === 'IN THE PLAN' && /^(?:Exits|Reduces|Lowers|Brings|Comes inside|Both come inside)/.test(r.tag)).length); }
      else assert.equal(m, null, k);
    }
  });
});
