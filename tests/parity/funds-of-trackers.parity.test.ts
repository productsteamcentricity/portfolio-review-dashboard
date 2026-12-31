// covers: E-23 E-29 E-30 E-33 E-47 E-92
// CR-0044, the owner's two rulings of 27 Dec 2026, on both dashboards: (A) a fund of funds that holds index funds or ETFs is
// treated like an index fund: out of the medians and averages that judge active funds, never a laggard; (B) in the AI Analyst's
// plan an index fund, an ETF or such a fund of funds is never cut on a score, only for a reason of its own.

import { before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isIndexFund } from '../../app/src/engine/returns/own-index.ts';
import { fundName } from '../../app/src/insights/language/format.ts';
import { isFundOfFundsName } from '../../app/src/engine/lookthrough/index-proxy.ts';
import { loadLegacyHost } from '../fixtures/make-books.ts';
import { OMNI, THIN_ETF, THIN_OVER, THIN_UNDER, TRACKERS, TRACKER_FOFS, thinInput, trackerBook, trackerInput } from '../fixtures/tracker-book.ts';
import { secondInput } from '../fixtures/deck-data-book-2.ts';
import { deckOfBook } from '../helpers/deck-books-run.ts';
import { observationFaults } from '../helpers/varied-books.ts';
import { liveAia, liveRanks, newAia } from '../helpers/ai-analyst.ts';
import { bookLines, deckLines } from '../helpers/metric-statements.ts';
import { aiaCards } from '../../app/src/views/ai-analyst-vm.ts';
import { bookById } from './both-books.ts';
import { runLive, type BookInput } from './both-live.ts';
import { runNew } from './both-new.ts';

type PerfRow = { sheet?: string; bm?: boolean; r?: Record<string, number | null> };
const PERF = JSON.parse(readFileSync(new URL('../../data/refdata/MF_PERF.json', import.meta.url), 'utf8')) as Record<string, PerfRow>;
const { E } = loadLegacyHost();
const SIDES = ['live', 'new'] as const;
type Side = (typeof SIDES)[number];
type Plan = ReturnType<typeof liveAia>['P'];
type Rec = Plan['recs'][number];
const signal = (r: Rec, id: string) => r.signals.find((y: { id: string }) => y.id === id) as { verdict: string; text: string; evidence: Record<string, unknown> };

const plansOf = async (input: () => BookInput): Promise<Record<Side, Plan>> =>
  ({ live: liveAia(input().base, '30 Nov 2026').P, new: newAia((await runNew(input())).store, liveRanks()) as never as Plan });

describe('which funds of funds are read like an index fund (A)', () => {
  const sides: Record<Side, (cat: string | null, name: string) => boolean> = { live: (c, n) => !!E.isIndexFund(c, n), new: (c, n) => isIndexFund(c, n) };
  test('every scheme of the returns table is read alike on both, under its own sheet and without one', () => {
    for (const k of Object.keys(PERF)) for (const c of [null, PERF[k]!.sheet ?? null, 'Fund of Funds']) assert.equal(sides.live(c, k), sides.new(c, k), `${k} under ${c}`);
  });
  test('a name that says Passive, Index, ETF or BeES, names an index, or names gold or silver is one; Active, Omni and feeder funds are not', () => {
    const yes = ['Sample Nifty 50 ETF FOF', 'Sample Multi Factor Passive FoF', 'Sample Next 50 Junior BeES FoF', 'Sample Nasdaq 100 FOF', 'Sample BHARAT Bond FOF - April 2099', 'Sample 5 Year G-Sec FoF',
      'Sample Silver FoF', 'Sample Gold Fund', 'Sample Gold Savings Fund', 'Sample Developed World Overseas Equity Passive FOF', 'Sample Index Fund of Funds'];
    const no = ['Sample Multi Asset Omni FOF', 'Sample All Cap Active FOF', 'Sample Income Plus Arbitrage Omni FOF', 'Sample World Gold Mining Overseas Equity FoF', 'Sample Gold Mining Fund',
      'Sample Global Innovation FoF', 'Sample Large Cap Fund', 'Sample Golden Opportunities Fund', 'Sample Strategic Metal and Energy Equity FoF'];
    for (const s of SIDES) {
      for (const n of yes) assert.equal(sides[s](null, n), true, `${s} ${n}`);
      for (const n of no) assert.equal(sides[s](null, n), false, `${s} ${n}`);
      assert.equal(sides[s]('Solution Oriented,ETFs,FOFs', 'Sample Global Innovation FoF'), false, `${s}: a category's words never make a fund one`);
    }
  });
  test('the schemes of the 30 Nov 2026 file: 117 of 203 funds of funds, and 5 gold funds without the words', () => {
    const fofs = Object.keys(PERF).filter((k) => isFundOfFundsName(k));
    for (const s of SIDES) {
      assert.deepEqual([fofs.length, fofs.filter((k) => sides[s](null, k)).length], [203, 117], s);
      assert.equal(Object.keys(PERF).filter((k) => PERF[k]!.sheet === 'Gold' && !isFundOfFundsName(k) && /Gold (Savings )?Fund/.test(k) && sides[s](null, k)).length, 5, s);
    }
  });
});

describe('the seeded book (A and B)', () => {
  let plans: Record<Side, Plan>; let texts: Record<Side, string[]>;
  before(async () => {
    const input = (): BookInput => trackerInput('irr');
    const l = await runLive(input()), n = await runNew(input());
    plans = { live: liveAia(input().base, '30 Nov 2026').P, new: newAia(n.store, liveRanks()) as never as Plan };
    const all = async (x: { deck: Uint8Array; book: Uint8Array }): Promise<string[]> => [...(await deckLines(x.deck)).map((t) => t.text), ...bookLines(x.book).map((t) => t.text)];
    texts = { live: await all(l), new: await all(n) };
  });
  const short = (n: string): string => n.replace(/-Reg|\(G\)/g, '').trim();
  const names = (t: string): string => /\(e\.g\. (.*?)\)[.;]/.exec(t)?.[1] ?? '';

  test('no such fund of funds is counted or named behind a benchmark, and the sentences say what is left out', () => {
    for (const s of SIDES) {
      const w4 = texts[s].filter((t) => /holdings.* are trailing their benchmark XIRR/.test(t));
      assert.ok(w4.length > 0, s);
      for (const t of w4) {
        assert.match(t, /\d+ of 5 holdings other than index funds, ETFs and funds of funds that hold them are trailing/, s);
        for (const n of TRACKERS) assert.ok(!names(t).includes(short(n)), `${s} ${n}: ${t}`);
      }
      assert.ok(texts[s].some((t) => /\d+ index funds, ETFs or funds of funds that hold them are not ranked/.test(t)), `${s}: the note on the laggards`);
      if (s === 'new') assert.ok(texts.new.some((t) => /Laggards: 7 index funds, ETFs or funds of funds that hold them are not ranked\./.test(t)), 'the slide\'s footnote');
      const drag = texts[s].filter((t) => /category benchmark on .* a further drag on the portfolio/.test(t));
      for (const t of drag) for (const n of TRACKERS) assert.ok(!names(t).includes(short(n)), `${s} ${n}: ${t}`);
      for (const t of texts[s]) if (/switch review|continued monitoring/.test(t)) for (const n of TRACKER_FOFS) assert.ok(!t.includes(`${short(n)} lags`), `${s} ${n}: ${t}`);
    }
  });
  test('the reading of each fund in the portfolio observations: a role, as for an index fund, never an underperformer', () => {
    for (const s of SIDES) {
      const rows = texts[s].filter((t) => /Strategic allocation|Persistent underperformer|In line with peers|Consistent outperformer/.test(t) && / \| /.test(t));
      for (const n of ['Quantum Nifty 50 ETF FOF', 'Motilal Oswal Nasdaq 100 FOF']) {
        const own = rows.filter((t) => t.split(' | ').some((c) => c.replace(/^Funds: /, '').startsWith(n)) && !/reads|read as/.test(t));
        assert.ok(own.length > 0 && own.every((t) => /Strategic allocation/.test(t)), `${s} ${n}: ${own[0]}`);
      }
      // the new deck (CR-0041) says it on Fund Quality and Risk, in the count of the funds' standing
      const role = s === 'live' ? /in index funds and in funds of funds that hold them is a Strategic allocation and is not judged against peers/ : /are index funds, or funds of funds that hold them, held for their role/;
      assert.ok(texts[s].some((t) => role.test(t)), s);
      for (const t of texts[s]) assert.doesNotMatch(t, /(?:Quantum Nifty 50 ETF FOF|Motilal Oswal Nasdaq 100 FOF)[^.|]* reads? [^.]*(?:underperformer|Insufficient)/, s);
    }
  });
  test('the return medians are of the funds that hold active funds: worked again from the table', () => {
    const median = (sheet: string, t: string, all: boolean): number => {
      const v = Object.entries(PERF).filter(([k, o]) => o.sheet === sheet && !o.bm && (all ? !(isIndexFund(null, k, sheet) && !isFundOfFundsName(k)) : !isIndexFund(null, k, sheet)) && typeof o.r?.[t] === 'number')
        .map(([, o]) => o.r![t]!).sort((a, b) => a - b), h = v.length >> 1;
      return Math.round((v.length % 2 ? v[h]! : (v[h - 1]! + v[h]!) / 2) * 100) / 100;
    };
    for (const s of SIDES) {
      const e = signal(plans[s].recs.find((r) => r.name === OMNI)!, 'perf').evidence;
      let read = 0, moved = 0;
      for (const t of ['3Y', '5Y']) if (e[`${t}Peer`] !== undefined) { read++; assert.equal(e[`${t}Peer`], median('Hybrid', t, false), `${s} ${t}`); if (median('Hybrid', t, false) !== median('Hybrid', t, true)) moved++; }
      assert.ok(read > 0 && moved > 0, `${s}: ${read} read, ${moved} moved`);
    }
  });
  test('Fund Score, Performance and Risk-reward judge none of them, and the sentence is in the words of the fund\'s kind', () => {
    for (const s of SIDES) {
      const read = plans[s].recs.filter((r) => TRACKERS.includes(r.name));
      assert.ok(read.length >= 5, `${s}: ${read.length}`);
      for (const r of read) {
        for (const id of ['score', 'perf', 'risk']) assert.equal(signal(r, id).verdict, 'na', `${s} ${r.name} ${id}`);
        assert.match(signal(r, 'perf').text, TRACKER_FOFS.includes(r.name) ? /A fund of funds that holds index funds or ETFs is read against its own index/ : /An index fund or ETF is read against its own index/, `${s} ${r.name}`);
        for (const x of plans[s].recs) for (const d of x.destinations) assert.ok(!(d.kind === 'Top-Up' && d.name === r.name), `${s}: ${x.name} tops up ${r.name}`);
      }
    }
  });
  test('a rank on file for an index fund among active funds is stated and gives no verdict', () => {
    for (const s of SIDES) {
      const r = plans[s].recs.find((x) => /^Navi ELSS/.test(x.name))!;
      assert.match(signal(r, 'score').text, /^Ranked \d+ of \d+ in .*\. The Centricity score is built for active funds, so it gives no verdict on an index fund or ETF\.$/, s);
      assert.equal(r.action, 'Retain', s);
    }
  });
  test('above the 10% cap such a fund is trimmed to the cap, never below and never out; under it, kept', () => {
    for (const s of SIDES) {
      let over = 0;
      for (const r of plans[s].recs.filter((x) => TRACKERS.includes(x.name))) {
        if (r.wt > 10) { over++; assert.equal(r.action, 'Partial Rebalance', `${s} ${r.name}`); assert.ok(Math.abs(r.targetWt! - 10) < 1e-9, `${s} ${r.name}: ${r.targetWt}`); }
        else assert.equal(r.action, 'Retain', `${s} ${r.name} at ${r.wt}`);
      }
      assert.equal(over, 2, s);
    }
  });
});

describe('the 10% cap holds without a view of the fund (D336)', () => {
  test('under three signals: above the cap it is trimmed to the cap, with no composite and the reason; under the cap it is listed as not assessed', async () => {
    const l = await runLive(thinInput()), n = await runNew(thinInput());
    const plans = { live: liveAia(thinInput().base, '30 Nov 2026').P, new: newAia(n.store, liveRanks()) as never as Plan };
    for (const s of SIDES) {
      const P = plans[s];
      for (const name of THIN_OVER) {
        const r = P.recs.find((x) => x.name === name);
        assert.ok(r, `${s}: ${name} is in the plan`);
        assert.deepEqual([r.action, r.targetWt, r.composite], ['Partial Rebalance', 10, null], `${s} ${name}`);
        assert.ok(r.assessed < 3 && Math.abs(r.release - (r.cmv - 0.5)) <= 0.005 + 1e-9, `${s} ${name}: ${r.assessed} signals, ${r.release} released of ${r.cmv}`);
        assert.ok(r.rationale.some((x) => x.text === `Only ${r.assessed} of 8 signals have data, too few to form a view. The 10% weight cap applies to a fund of funds that holds index funds or ETFs all the same, so the holding is trimmed to the cap.`), `${s} ${name}: ${JSON.stringify(r.rationale)}`);
        assert.ok(!P.notAssessed.some((x) => x.name === name), `${s} ${name}: once in the plan`);
      }
      const etf = P.recs.find((x) => x.name === THIN_ETF)!;
      assert.deepEqual([etf.assessed >= 3, etf.action, etf.targetWt], [true, 'Partial Rebalance', 10], `${s} ${THIN_ETF}`);
      assert.ok(P.notAssessed.some((x) => x.name === THIN_UNDER) && !P.recs.some((x) => x.name === THIN_UNDER), `${s}: ${THIN_UNDER}`);
      assert.deepEqual([P.summary!.assessed + THIN_OVER.length + P.summary!.notAssessed, P.recs.length + P.notAssessed.length], [P.summary!.holdings, P.summary!.holdings], s);
    }
    const why = /Only 2 of 8 signals have data, too few to form a view/;
    assert.ok((await deckLines(l.deck)).some((y) => why.test(y.text)), 'live: the deck says why');
    const cards = aiaCards(plans.new as never, 'crore').filter((c) => THIN_OVER.includes(c.name));
    assert.equal(cards.length, THIN_OVER.length);
    for (const c of cards) { assert.match(c.meta, / composite —\/100 · assessed on 2 of 8 signals$/); assert.ok(c.rationale.some((y) => why.test(y.text)), `new: the card of ${c.name}`); }
  });
});

describe('an index fund or ETF is never cut on a score alone (B)', () => {
  test('in every book: kept, or trimmed to the 10% cap from above it; the case of 69.74 against 70 is kept', async () => {
    const books: Record<string, () => BookInput> = { second: () => secondInput('base'), 'sweep-7': () => bookById('sweep-7') as BookInput, 'sweep-12': () => bookById('sweep-12') as BookInput };
    const seen = { live: 0, new: 0 }, thin = { live: 0, new: 0 };
    for (const [id, input] of Object.entries(books)) {
      const plans = await plansOf(input);
      for (const s of SIDES) for (const r of plans[s].recs) {
        if (!isIndexFund(null, r.name)) continue;
        seen[s]++;
        if (r.composite !== null && r.composite < 70) thin[s]++;
        if (r.wt <= 10) assert.equal(r.action, 'Retain', `${id} ${s} ${r.name}: ${r.wt} at a composite of ${r.composite}`);
        else { assert.equal(r.action, 'Partial Rebalance', `${id} ${s} ${r.name}`); assert.ok(Math.abs(r.targetWt! - 10) < 1e-9, `${id} ${s} ${r.name}: ${r.targetWt}`); }
      }
    }
    for (const s of SIDES) assert.ok(seen[s] > 8 && thin[s] > 0, `${s}: ${seen[s]} read, ${thin[s]} under a composite of 70`);
  });
});

describe('the deck\'s commentary (CR-0041) on a book that holds such funds', () => {
  test('none is named as behind its benchmark, and every observation passes the commentary\'s own checks', async () => {
    const book = trackerBook();
    const d = await deckOfBook({ id: 'trackers' as never, title: 'funds that hold index funds', holdings: book.length, members: 2, distributors: 1, book }, { channel: 'release', toggles: true });
    const lines = d.inv.slides.flatMap((s, i) => (d.ofSlide[i] === 'C-07' || d.ofSlide[i] === 'C-44' ? s.shapes.flatMap((x) => x.text.split('\n')) : []));
    // the Snapshot has no line "Furthest behind" since CR-0050: the funds behind their benchmarks are named in the table of laggards (C-24)
    const laggards = d.inv.slides.flatMap((s, i) => (d.ofSlide[i] === 'C-24' ? s.tables.filter((t) => t.name === 'C-24 laggards table').flatMap((t) => t.rows.slice(2).map((r) => r.cells[0]!.text.split('\n')[0]!)) : [])); // the name; a laggard that is a contributor too has its reason under it (CR-0072)
    assert.deepEqual([...laggards].sort(), ['HSBC Value Fund-Reg(G)', OMNI, 'Nippon India Multi Cap Fund(G)'].sort());
    for (const n of TRACKERS) assert.ok(!laggards.some((t) => t.includes(n) || t.includes(fundName(n))), n);
    const judged = lines.filter((t) => /behind (?:its|their|the) (?:own )?benchmark|not justified|underperformed|trail/i.test(t));
    assert.ok(judged.length > 0);
    for (const t of judged) for (const n of TRACKERS) assert.ok(!t.includes(fundName(n)), `${n}: ${t}`);
    assert.deepEqual(observationFaults(d).bad, []);
  });
});
