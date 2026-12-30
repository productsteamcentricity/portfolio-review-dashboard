// covers: AC-20 E-114 U-46
// CR-0051: the Portfolio Observations as one argument, over the four decks of deck-client-ready.test.ts, a growth portfolio of many
// active funds with a transactions file (four results against its benchmarks) and a spread of varied books. Each combined insight is
// true on every book where it prints, worked out again from the holdings; every paragraph is in the register the owner marked; the
// page opens with its lead, is headed in order, and no connective points to a paragraph that is not there. Each check is shown
// failing on a broken sentence. The checks are functions of tests/helpers/argument-checks.ts.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { DECK_BOOKS } from '../fixtures/deck-books.ts';
import { growthBook, hybridBook, withTransactions } from '../helpers/argument-books.ts';
import { argumentOf, claimOf, CLAIMS, flowFaults, leadsPrinted, registerFaults, truthFaults, type Printed } from '../helpers/argument-checks.ts';
import { fundName } from '../../app/src/insights/language/format.ts';
import { activeFunds, behindSincePurchase, ctxOf, fundCr, sectorShareFaults, standingFaults, type Ctx } from '../helpers/commentary-checks.ts';
import { clientTotal, countFaults, designOf, readSnapshot, returnGaps, snapshotSlideFaults, stanceFaults, stancesOf } from '../helpers/snapshot-checks.ts';
import { liveRanksPack, packPort } from '../helpers/ai-analyst.ts';
import { deckOfBook, rebalancingDeck, type BookDeck } from '../helpers/deck-books-run.ts';
import { observationFaults, variedBook, variedDeck } from '../helpers/varied-books.ts';
import { COMBINED } from '../../app/src/commentary/combined.ts';
import { unconnected } from '../../app/src/commentary/argument.ts';
import { PARTS } from '../../app/src/commentary/kinds.ts';

type Read = { name: string; d: BookDeck; all: Printed[]; c: Ctx };
/** The books of the spread that carry the insights the named decks do not. */
const SPREAD = [4, 9, 17, 23, 62, 107];
/** The benchmark's return is the base file's less this: the active funds are then behind it, in line, a little ahead and well ahead. */
const AHEAD = [0, 1.5, 2.2, 3.5] as const;
const READ = (() => {
  let p: Promise<Read[]> | null = null;
  return () => (p ??= (async () => {
    const out: Read[] = [], add = (name: string, d: BookDeck): void => { out.push({ name, d, all: argumentOf(d), c: ctxOf(d) }); };
    for (const b of DECK_BOOKS) add(b().id, await deckOfBook(b(), { channel: 'release' }));
    add('rebalancing', await rebalancingDeck({ channel: 'release' }));
    const g = growthBook();
    for (const a of AHEAD) add(`growth ${a}`, await deckOfBook(g, { channel: 'release', ...(a === 2.2 ? { profile: 2, screener: packPort(liveRanksPack()) } : {}), after: withTransactions(g, a) }));
    add('hybrid', await deckOfBook(hybridBook(), { channel: 'release', profile: 2, screener: packPort(liveRanksPack()) }));
    // without the look-through of the uploaded statements
    add('varied 116', await variedDeck(variedBook(116), false));
    for (const n of SPREAD) add(`varied ${n}`, await variedDeck(variedBook(n)));
    return out;
  })());
})();
const of = async (name: string): Promise<Read> => (await READ()).find((r) => r.name === name)!;
const paragraph = (r: Read, id: string): string => r.all.find((p) => claimOf(p.text) === id)?.text ?? '';

describe('the argument of every deck', () => {
  test('each combined insight is true of the book it is printed on, and each is printed on one of them', async () => {
    const seen = new Set<string>();
    for (const r of await READ()) {
      assert.deepEqual(truthFaults(r.all, r.c), [], r.name);
      for (const p of r.all) { const k = claimOf(p.text); if (k) seen.add(k); }
    }
    assert.deepEqual(Object.keys(CLAIMS).filter((k) => !seen.has(k)), [], 'an insight no book here carries');
    assert.deepEqual([...COMBINED].filter((k) => !(k in CLAIMS)), [], 'an insight with no check');
  });

  test('every paragraph is in the owner\'s register', async () => {
    let n = 0;
    for (const r of await READ()) for (const p of r.all) { n++; assert.deepEqual(registerFaults(p.text), [], r.name); }
    assert.ok(n > 100, String(n));
  });

  test('the lead opens the page, the parts are headed in order, and each connective has the paragraph it points to', async () => {
    let linked = 0;
    for (const r of await READ()) { assert.deepEqual(flowFaults(r.all, leadsPrinted(r.c)), [], r.name); linked += r.all.filter((p) => /^[A-Z][^.:]*: /.test(p.text)).length; }
    assert.ok(linked > 30, String(linked));
    const g = await of('growth 0');
    assert.deepEqual([...new Set(g.all.map((p) => p.heading))], [PARTS.structure, PARTS.performance, PARTS.direction]);
  });

  test('its figures, its limits and its claims hold on the books with a transactions file too', async () => {
    for (const r of (await READ()).filter((x) => /^growth/.test(x.name))) assert.deepEqual(observationFaults(r.d).bad, [], r.name);
  });

  test('the fees follow the return: an index outcome, little added, a shortfall; well ahead they are not mentioned', async () => {
    const open = async (n: string): Promise<string> => unconnected(paragraph(await of(n), 'OBS-FEES')).split('. ')[0]!;
    assert.equal(await open('growth 1.5'), 'The portfolio pays active fees for an index outcome');
    assert.equal(await open('growth 2.2'), 'Active fees have added little to the return');
    assert.equal(await open('growth 0'), 'Active fees have not been rewarded with a better return');
    assert.equal(await open('growth 3.5'), '');
    assert.match(paragraph(await of('growth 3.5'), 'OBS-RETURN'), /^The portfolio is ahead of its benchmarks since purchase\./);
  });
});

describe('each check fails on a broken page', () => {
  test('a combined insight that is not true', async () => {
    const seeds: ReadonlyArray<readonly [id: string, from: RegExp, to: string]> = [
      ['OBS-FEES', /Fifteen of|15 of/, '16 of'], ['OBS-FEES', /against [\d.]+%/, 'against 9.00%'], ['OBS-FEES', /, at an average expense ratio of [\d.]+% a year/, ''], ['OBS-RETURN', /is ahead of/, 'is behind'],
      ['CIO-A1', /more than two different/, 'more than three different'], ['CIO-A1', /\(four funds\)|\(three funds\)|\(two funds\)/, '(nine funds)'],
      ['OBS-SLEEVE', /\. (\w+) active funds/, '. Nine active funds'], ['OBS-SLEEVE', /have [\d.]+% of their holdings/, 'have 12.00% of their holdings'], ['OBS-LABELS', /beside \w+ funds?/, 'beside nine funds'], ['OBS-LABELS', /[\d.]+%\)/, '12.00%)'],
      ['OBS-HOUSE', /^(.*?)\w+ combines/, '$1Kotak combines'], ['OBS-HOUSE', /\. \w+ of the five/, '. Five of the five'], ['OBS-TILT', /weight of [^,]+,/, 'weight of Nothing,'],
      ['OBS-SMALL', /and \w+ dedicated/, 'and nine dedicated'], ['OBS-SMALL', /not adding to .+? until/, 'not adding to HDFC Small Cap Fund until'], ['OBS-HOUSE', /manages [\d.]+%/, 'manages 5.00%'], ['OBS-TRAIL', /\([\d.-]+% against/, '(1.00% against'], ['OBS-DEBT', /shows debt of [\d.]+%/, 'shows debt of 0.10%'], ['OBS-SOURCE', /holdings\. [^(]+ \(/, 'holdings. Sample Fund ('],
      ['OBS-TRAIL', /purchase\. \S+ of/, 'purchase. One of'], ['OBS-GAPS', /allocation to /, 'allocation to equity, '], ['OBS-PLAN', /\. /, '. Nobody House remains above the single-AMC cap. '],
    ];
    for (const [id, from, to] of seeds) {
      if (id === 'OBS-PLAN') continue; // below: it is read against the plan
      const r = (await READ()).find((x) => from.test(paragraph(x, id)));
      assert.ok(r, `${id}: no book carries ${from}`);
      const bad = r.all.map((p) => (claimOf(p.text) === id ? { ...p, text: p.text.replace(from, to) } : p));
      assert.notDeepEqual(truthFaults(bad, r.c), [], `${id} ${from}`);
    }
    // the plan's paragraph in a deck without a plan; the principle with no finding on duplication
    const plan = await of('rebalancing'), small = await of('small'), g = await of('growth 0');
    assert.notDeepEqual(truthFaults([plan.all.find((p) => claimOf(p.text) === 'OBS-PLAN')!], small.c), []);
    assert.notDeepEqual(truthFaults([g.all.find((p) => claimOf(p.text) === 'OBS-PRINCIPLE')!], g.c), []);
  });

  test('a combined insight whose words are right and one of whose conditions does not hold', async () => {
    // each seed changes the review behind the sentence, not the sentence: the paragraph that was true is not any more
    type Over = (c: Ctx, t: string) => Ctx;
    const value = (x: unknown): { kind: 'value'; v: never } => ({ kind: 'value', v: x as never });
    const valued = (c: Ctx, hit: (h: Ctx['facts']['holdings'][number]) => boolean, times: number): Ctx => ({ ...c, facts: { ...c.facts, holdings: c.facts.holdings.map((h) => (hit(h) && h.valueCr.kind === 'value' ? { ...h, valueCr: { ...h.valueCr, v: h.valueCr.v * times } } : h)) } });
    const detail = (c: Ctx, over: object): Ctx => ({ ...c, facts: { ...c.facts, detail: { ...c.facts.detail!, ...over } } }), noOverlap: Over = (c) => ({ ...c, facts: { ...c.facts, overlap: value((c.facts.overlap as unknown as { v: Array<{ pct: number }> }).v.map((p) => ({ ...p, pct: 12 }))) } });
    const equityWith = (c: Ctx, over: object): Ctx => detail(c, { equity: value({ ...(c.facts.detail!.equity as unknown as { v: object }).v, ...over }) });
    const active = (c: Ctx, h: Ctx['facts']['holdings'][number]): boolean => activeFunds(c).some((f) => f.key === h.fundKey);
    const SEEDS: Readonly<Record<string, readonly Over[]>> = {
      'OBS-FEES': [(c) => valued(c, (h) => active(c, h), 0.02), (c) => ({ ...c, pool: () => null })],
      'OBS-RETURN': [(c) => ({ ...c, headline: { fund: 1, bench: 9 } })],
      'OBS-SLEEVE': [noOverlap],
      'OBS-LABELS': [(c) => detail(c, { funds: Object.fromEntries(Object.entries(c.facts.detail!.funds).map(([k, f]) => [k, { ...f, exposure: { ...f.exposure, marketCap: value([{ label: 'Large Cap', pct: 41 }]) } }])) })],
      // one of the five costliest funds only, said as it is
      'OBS-HOUSE': [noOverlap],
      'OBS-TILT': [(c) => equityWith(c, { sectors: [{ label: 'One', pct: 20 }, { label: 'Two', pct: 19 }] })],
      'OBS-SMALL': [(c) => equityWith(c, { marketCap: [{ label: 'Small Cap', pct: 11 }] })],
      'OBS-DEBT': [(c) => ({ ...c, facts: { ...c.facts, holdings: c.facts.holdings.map((h) => ({ ...h, assetClass: h.assetClass === 'Equity' ? 'Commodity' : h.assetClass })) } })],
      'OBS-SOURCE': [(c, t) => valued(c, (h) => !t.includes(fundName(h.name)), 0.001)],
      'OBS-TRAIL': [(c) => { const x = behindSincePurchase(c).behind; return valued(c, (h) => x.includes(h), 0.01); }],
      'OBS-GAPS': [(c) => ({ ...c, facts: { ...c.facts, holdings: c.facts.holdings.map((h, i) => (i === 0 ? { ...h, assetClass: 'Commodity' } : i === 1 ? { ...h, assetClass: 'REITs/InvITs' } : i === 2 ? { ...h, assetClass: 'Debt' } : h)) } })],
      'OBS-PLAN': [(c) => ({ ...c, after: null })],
    };
    // the principle's condition is a paragraph above it: tested with the broken pages
    assert.deepEqual([...COMBINED].filter((k) => k !== 'OBS-PRINCIPLE' && !(k in SEEDS)), []);
    for (const [id, overs] of Object.entries(SEEDS)) for (const [i, over] of overs.entries()) {
      const r = (await READ()).find((x) => paragraph(x, id) !== '');
      assert.ok(r, id);
      const p = r.all.find((x) => claimOf(x.text) === id)!;
      assert.deepEqual(truthFaults([p], r.c).filter((x) => x.startsWith(id)), [], `${id}: true as it stands`);
      assert.notDeepEqual(truthFaults([p], over(r.c, p.text)), [], `${id} ${i}`);
    }
    // a house with one of the five costliest funds: every count is right, and it is no concentration of cost
    const h = (await READ()).find((x) => paragraph(x, 'OBS-HOUSE') !== '')!, text = paragraph(h, 'OBS-HOUSE'), name = /(\S.*?) combines/.exec(unconnected(text))![1]!;
    const own = h.c.facts.funds.filter((f) => f.fundHouse === name), dear = own.map((f) => ({ f, cr: fundCr(h.c, [f]) })).sort((a, b) => b.cr - a.cr)[0]!.f;
    const one: Ctx = { ...h.c, facts: { ...h.c.facts, funds: h.c.facts.funds.map((f) => (own.includes(f) && f !== dear ? { ...f, ter: { regular: value(0), direct: value(0) } } : f)) } as never };
    assert.notDeepEqual(truthFaults([{ ...h.all[0]!, text: text.replace(/\w+ of the five funds/, 'One of the five funds') }], one), [], 'one of the five');
  });

  test('the Snapshot: the count of the funds behind, the return since purchase, and a comparison without its basis', async () => {
    // D484: the funds behind their benchmark have a row only where fewer than six rows are seated before them. On the growth book the
    // six are taken, at every distance from its benchmarks (breaches of limits and the funds of one category come first); the small
    // book seats the row, and its count is changed there
    const small = await of('small'), sp = readSnapshot(small.d), at = sp.rows.findIndex((r) => /^One fund is behind the benchmark on two or more periods/.test(r.text));
    assert.ok(at >= 0, 'one fund');
    const nine = { ...sp, rows: sp.rows.map((r, i) => (i === at ? { ...r, text: r.text.replace('One fund is', () => 'Nine funds are') } : r)) };
    assert.ok(snapshotSlideFaults(small.d, nine, small.c).some((x) => /"Nine funds", and they are 1\b/.test(x)), 'nine funds');
    const { d, c } = await of('growth 3.5'), p = readSnapshot(d);
    assert.ok(!designOf(d).rows.some((r) => r.kind === 'CIO-D1' || r.kind === 'CIO-D2') && designOf(d).rows.length === 6, 'the growth book seats no row on the funds behind');
    // on the growth book behind its benchmarks one more fund is in a finding merged into the one on the funds behind, and it is ahead
    // of its benchmark over one, three and five years: the finding speaks of five funds, and four are behind
    const low = await of('growth 0'), c0 = low.c, merged = c0.findings.find((f) => f.testId === 'CIO-D1' && f.subjects.length === 5)!, extra = merged.subjects.filter((k) => !(merged.figures as { laggards: Array<{ fund: string }> }).laggards.some((l) => l.fund === k));
    assert.deepEqual(extra, ['Axis Small Cap Fund-Reg(G)']);
    assert.equal((merged.figures as { laggards: Array<{ lagging: string[] }> }).laggards.filter((l) => l.lagging.length > 1).length, 4);
    const perf = c0.facts.funds.find((f) => f.key === extra[0])!.perf as unknown as { v: Record<string, number> };
    for (const y of ['1y', '3y', '5y']) assert.ok(perf.v[`r${y}`]! > perf.v[`bm${y}`]!, y);
    // its row has no seat on that deck either: written out by hand in the place of the last row, with the finding's own share as its
    // figure, the count the check holds it to is the four funds behind, not the five the finding speaks of
    const g0 = designOf(low.d), p0 = readSnapshot(low.d), last = g0.rows.length - 1, share = `${((merged.figures as { shareOfBook: number }).shareOfBook * 100).toFixed(2)}%`;
    const asRow = { ...g0, rows: g0.rows.map((r, i) => (i === last ? { ...r, kind: 'CIO-D1', facts: [] } : r)) };
    const hand = (n: string): typeof p0 => ({ ...p0, rows: p0.rows.map((r, i) => (i === last ? { ...r, figure: share, caption: 'in funds that trail', text: `${n} funds are behind the benchmark on two or more periods.` } : r)) });
    assert.ok(countFaults(hand('Five'), asRow as never, c0).some((x) => /"Five funds", and they are 4\b/.test(x)), 'five funds');
    assert.ok(!countFaults(hand('Four'), asRow as never, c0).some((x) => /funds", and they are/.test(x)), 'four funds');
    // the return of one client in place of the family's
    for (const headline of [{ ...c.headline!, fund: 12.18 }, { ...c.headline!, bench: 12.35 }]) assert.ok(snapshotSlideFaults(d, p, { ...c, headline }).some((x) => /xirr\) is not what its parts give$/.test(x)), JSON.stringify(headline));
    // the deck of one client prints his return twice: on the Snapshot and as the Grand Total of his holdings
    assert.equal(clientTotal(c, 'xirr'), null, 'two clients');
    const g = growthBook(), one = { ...g, members: 1, book: g.book.map((r) => ({ ...r, client: 'Sample Member One' })) }, o = await deckOfBook(one, { channel: 'release', after: withTransactions(one, 0) }), oc = ctxOf(o);
    assert.deepEqual([clientTotal(oc, 'xirr'), clientTotal(oc, 'benchmark xirr')], [`${oc.headline!.fund.toFixed(2)}%`, `${oc.headline!.bench.toFixed(2)}%`]);
    assert.deepEqual(snapshotSlideFaults(o, readSnapshot(o), oc), []);
    const total = clientTotal(oc, 'xirr')!, other = { ...oc, rows: oc.rows.map((r) => (r.slide === 'C-21' && r.text.startsWith('Grand Total') ? { ...r, text: r.text.replace(total, '9.99%') } : r)) };
    assert.ok(snapshotSlideFaults(o, readSnapshot(o), other).some((x) => /\(xirr\) is not what its parts give$/.test(x)), 'another Grand Total');
    // each sentence names its basis itself, a headline too. CR-0061: on the book behind its benchmarks the row is the one on the active
    // fees, which says the same return with its cause, and the row on the return alone is not printed beside it
    const behind = readSnapshot((await of('growth 0')).d);
    assert.deepEqual(behind.rows.filter((r) => /benchmark/.test(`${r.headline} ${r.caption}`)).map((r) => r.headline), ['Active fees, index returns']);
    assert.match(behind.rows[0]!.text, /since purchase \(XIRR\) the portfolio is 59 bps a year behind the same money placed in the benchmarks\.$/);
    const on = (x: { text: string }): number => standingFaults([{ at: 'C-07', ...x }], c).length, basis = 'Since purchase (XIRR) the portfolio is 59 bps a year behind the same money placed in the benchmarks.';
    assert.equal(on({ text: `The return since purchase trails the benchmark. ${basis}` }), 0);
    assert.equal(on({ text: `The return trails the benchmark. ${basis}` }), 1, 'a headline without its basis');
    assert.equal(on({ text: 'The portfolio is ahead of its benchmarks, but many of its funds hold the same shares. Every fund needs a role.' }), 1, 'our view without its basis');
    assert.equal(on({ text: 'The portfolio is ahead of its benchmarks since purchase, but many of its funds hold the same shares. Every fund needs a role.' }), 0);
  });

  test('the gap to the benchmarks is one figure on the Snapshot and on the Portfolio Observations, on every book that prints both', async () => {
    const both: string[] = [];
    for (const r of await READ()) {
      const p = readSnapshot(r.d), g = returnGaps(p, r.d);
      if (!g) continue;
      both.push(r.name);
      assert.equal(g.snapshot, g.observations, r.name);
      const other = { ...p, rows: p.rows.map((x) => ({ ...x, text: x.text.replace(`is ${g.snapshot} a year behind`, 'is 60 bps a year behind') })) };
      assert.ok(snapshotSlideFaults(r.d, other, r.c).some((x) => x.startsWith('the gap to the benchmarks is 60 bps on the Snapshot')), `${r.name}: another gap`);
    }
    assert.ok(both.includes('growth 0'), both.join(', '));
    // the two printed returns, subtracted: 12.80 less 12.21 is 0.59, where the unrounded returns are 0.597 apart
    const { d } = await of('growth 0'), r = readSnapshot(d).rows.find((x) => / a year behind /.test(x.text))!;
    assert.deepEqual([r.figure, / is (.+?) a year behind /.exec(r.text)![1]], ['12.21% vs 12.80%', '59 bps']);
  });

  test('CR-0058: ahead, close to or behind: the Snapshot says of the benchmarks what the Observations say, on every book that prints both', async () => {
    const seen = new Map<string, string[]>(), g = growthBook();
    const decks = [...(await READ()).map((r) => ({ name: r.name, d: r.d }))];
    // and one inside the band, behind by less than it
    for (const a of [0.35]) decks.push({ name: `growth ${a}`, d: await deckOfBook(g, { channel: 'release', after: withTransactions(g, a) }) });
    for (const { name, d } of decks) {
      const p = readSnapshot(d), x = stancesOf(p, d);
      assert.deepEqual(stanceFaults(p, d), [], name);
      if (x.observations === null || x.snapshot.length === 0) continue;
      seen.set(x.observations, [...(seen.get(x.observations) ?? []), name]);
      // seeded: our view with another word
      const other = x.observations === 'close' ? 'The portfolio is ahead of its benchmarks since purchase.' : 'The portfolio is close to its benchmarks since purchase.';
      assert.equal(stanceFaults({ ...p, view: { ...p.view, verdict: other } }, d).length, 1, `${name}: another verdict`);
    }
    assert.deepEqual([...seen.keys()].sort(), ['ahead', 'behind', 'close'], JSON.stringify([...seen]));
    // the slide's own words inside the band: no row of the benchmarks, whichever side
    for (const { name, d } of decks.filter((x) => (seen.get('close') ?? []).includes(x.name))) assert.ok(!designOf(d).rows.some((r) => r.kind === 'OBS-RETURN'), name);
  });

  test('CR-0058: a portfolio with a return and no benchmark return: the Snapshot\'s figure is the transactions\' own', async () => {
    const g = growthBook(), d = await deckOfBook(g, { channel: 'release', after: withTransactions(g, null) }), c = ctxOf(d), p = readSnapshot(d);
    assert.equal(c.headline, null);
    assert.equal(p.cards[0]!.figure, `${c.ownXirr!.toFixed(2)}% a year`);
    assert.deepEqual(snapshotSlideFaults(d, p, c), []);
    // seeded: the return of a holding, which another slide prints, and one that no transactions give
    const of1 = p.cards.map((x, i) => (i === 0 ? { ...x, figure: '11.90% a year' } : x));
    assert.ok(c.rows.some((r) => r.text.includes('11.90')), 'printed elsewhere');
    assert.ok(snapshotSlideFaults(d, { ...p, cards: of1 }, c).some((x) => /11\.90%/.test(x)));
    assert.ok(snapshotSlideFaults(d, p, { ...c, ownXirr: null }).some((x) => /\(xirr\) is not what its parts give$/.test(x)));
  });

  test('the first sector\'s share here and on the Snapshot: another value, or another basis', () => {
    const at = (a: string): string[] => sectorShareFaults([{ at: 'C-44', text: 'The equity risk is a sector tilt. Bank is within its sector limit as well, but at 21.37% of the equity it has more than twice the weight of IT.' }, { at: 'C-07', text: a }]);
    assert.deepEqual(at('The largest sector is Bank at 21.37% of the equity.'), []);
    assert.deepEqual(at('Bank, 21.4% of the equity, leads.'), []);
    assert.notDeepEqual(at('The largest sector is Bank at 22.10% of the equity.'), []);
    assert.notDeepEqual(at('The largest sector is Bank at 21.37% of the portfolio.'), []);
  });

  test('a sentence out of the register', () => {
    const ok = 'The portfolio is spread across many funds. We recommend retaining one fund per role.';
    assert.deepEqual(registerFaults(ok), []);
    // CR-0061: a paragraph sends the reader to no other slide, in either wording
    for (const [a, b] of [['We recommend retaining', 'We would retain'], ['one fund per role.', 'one fund per role. See Overlap Matrix.'], ['one fund per role.', 'one fund per role. Refer to Overlap Matrix.'], ['one fund per role', 'the funds that earn their place'], ['many funds', 'one sleeve'], ['We recommend retaining', 'We recommend a retention of'], ['many funds. We', 'many funds . We'], ['We recommend', 'You should hear that we recommend'], ['many funds', 'NaN funds'], ['many funds', 'many funds \u2013 too many']] as const) {
      assert.ok(ok.includes(a), a);
      assert.notDeepEqual(registerFaults(ok.replace(a, b)), [], b);
    }
    assert.notDeepEqual(registerFaults('We recommend retaining one fund per role.'), [], 'it opens with the recommendation');
  });

  test('an order that breaks the argument', async () => {
    const { all, c } = await of('growth 0'), fail = (x: Printed[], why: string): void => assert.notDeepEqual(flowFaults(x, leadsPrinted(c)), [], why);
    fail([], 'nothing is printed');
    fail([all[1]!, all[0]!, ...all.slice(2)], 'the lead is second');
    fail([...all.filter((p) => p.heading === PARTS.direction), ...all.filter((p) => p.heading !== PARTS.direction)], 'the direction comes first');
    fail([...all, all[all.length - 1]!], 'a paragraph twice');
    const a1 = all.findIndex((p) => claimOf(p.text) === 'CIO-A1');
    fail(all.filter((_p, i) => i !== a1), 'the paragraph the connectives point to is gone');
  });
});
