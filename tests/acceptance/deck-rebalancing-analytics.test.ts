// covers: AC-20 AC-03
// CR-0052: Portfolio Analytics, Pre- and Post-Rebalancing Portfolio Analytics, Portfolio Actions and Rebalance and Why in the decks of the
// synthetic books, read from the file: every figure is the view-model's; the figures before the plan are one set on every slide; the tints
// are the plan's; the pages hold together. A fault is seeded into each comparison.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { DECK_BOOKS, familyBook, largeBook } from '../fixtures/deck-books.ts';
import { liveRanksPack, packPort } from '../helpers/ai-analyst.ts';
import { consolidate, deckOfBook, exchange, exitWhole, keepOne, rebalancingDeck, topUp, type BookDeck } from '../helpers/deck-books-run.ts';
import { checkSlide } from '../helpers/deck-checks.ts';
import { analyticsFaults, analyticsTexts } from '../helpers/commentary-checks.ts';
import { layoutFindings, pagesOf, totalFindings, type Deck } from './deck-acceptance-checks.ts';
import { deckInputsOf, planBreaksOfState } from '../../app/src/ui/store.ts';
import { averagePair, rebalancingAnalytics } from '../../app/src/views/rebalancing-analytics-vm.ts';
import { cioFactsOf, equityNet } from '../../app/src/views/cio-pages-vm.ts';
import { equityKnownOf, netEquity } from '../../app/src/commentary/net-equity.ts';
import { equityBook, hybridBook, negativeBook, savingsBook, smallHedgeBook, unsplitBook } from '../helpers/argument-books.ts';
import { readSnapshot, sharesKnown, tagFaults } from '../helpers/snapshot-checks.ts';
import { weightedBeforeAfter } from '../../app/src/views/weighted-analytics.ts';
import { c54CategoryLines, c54FundLines, c54Tiles } from '../../app/src/exports/pptx/components/C-54-weighted-analytics.ts';
import { c55Lines } from '../../app/src/exports/pptx/components/C-55-rebalance-why.ts';
import { rebalancingAnalyticsHeads, rebalancingAnalyticsRows } from '../../app/src/exports/xlsx/sheets/rebalancing-analytics.ts';
import { R_RB_NO_MOVE } from '../../app/src/views/deck-picker-vm.ts';
import { soldWhole } from '../../app/src/exports/pptx/components/C-27-rebalancing.ts';
import { schemeKey } from '../../app/src/views/weighted-analytics.ts';

/** An invented Screener pack over the reference data's own codes: every score is made up here (D-026: no real one in the repository). */
const inventedPack = () => {
  const p = liveRanksPack(), file = p.files[0]!;
  const j = JSON.parse(new TextDecoder().decode(file.bytes)) as { records: Array<Record<string, unknown>> };
  j.records.forEach((r, i) => { r.centricity_score_frac = 0.41 + (i % 47) / 100; r.centricity_score_status = 'scored'; });
  const bytes = new TextEncoder().encode(JSON.stringify(j));
  return { ...p, files: [{ ...file, bytes }] };
};
const MINE = ['C-54', 'C-54:pre', 'C-27', 'C-54:post', 'C-55'];
type D = { name: string; d: BookDeck; plan: boolean };
const ALL = (() => {
  let p: Promise<D[]> | null = null;
  return () => (p ??= (async () => {
    const out: D[] = [];
    for (const b of DECK_BOOKS) {
      out.push({ name: b().id, d: await deckOfBook(b(), { channel: 'release' }), plan: false });
      out.push({ name: `${b().id} with a plan`, d: await deckOfBook(b(), { channel: 'release', rebalance: consolidate(b().id === 'small' ? 2 : 4) }), plan: true });
    }
    out.push({ name: 'family with a plan and scores', d: await deckOfBook(familyBook(), { channel: 'release', screener: packPort(inventedPack()), rebalance: consolidate(4) }), plan: true });
    out.push({ name: 'rebalancing', d: await rebalancingDeck({ channel: 'release' }), plan: true });
    return out;
  })());
})();
const deck = (x: D): Deck => ({ name: x.name, inv: x.d.inv, ofSlide: x.d.ofSlide });
const cells = (x: D, id: string, table: RegExp): string[][] => pagesOf(deck(x), id).flatMap((p) => p.s.tables.filter((t) => table.test(t.name)).flatMap((t) => t.rows.slice(1).map((r) => r.cells.map((c) => c.text))));
const strip = (x: D, id: string): string[][] => pagesOf(deck(x), id)[0]!.s.tables.find((t) => /kpi strip/.test(t.name))!.rows[0]!.cells.filter((c) => c.text !== '').map((c) => c.runs.map((r) => r.text));
const vmOf = (x: D) => {
  const inp = deckInputsOf(x.d.store.get(), 'compute')!;
  const after = inp.scenario?.after ?? null;
  return { inp, after, w: weightedBeforeAfter(inp, after), r: rebalancingAnalytics(inp, after, inp.review.displayUnit), unit: inp.review.displayUnit };
};
const titles = (x: D, id: string): string[] => pagesOf(deck(x), id).map((p) => p.s.shapes.find((s) => s.name === 'chrome title')!.text);

describe('where the slides are', () => {
  test('without a plan Portfolio Analytics alone, in the holdings section; with one the four slides, first in the Rebalancing section', async () => {
    for (const x of await ALL()) {
      const ids = x.d.slideIds;
      assert.deepEqual(ids.filter((i) => MINE.includes(i)), x.plan ? ['C-54:pre', 'C-27', 'C-54:post', 'C-55'] : ['C-54'], x.name);
      if (x.plan) assert.equal(ids[ids.indexOf('C-54:pre') - 1], 'C-03:rebalancing', x.name);
      else assert.ok(ids.indexOf('C-54') > ids.indexOf('C-03:holdings-performance') && ids.indexOf('C-54') < ids.indexOf('C-03:annexure'), x.name);
      assert.ok(!ids.includes('C-46') && !x.d.plan.manifest.slides.some((s) => s.id === 'C-46'), `${x.name}: Fund Quality and Risk is withdrawn`);
      const want: Record<string, RegExp> = { 'C-54': /^PORTFOLIO ANALYTICS/, 'C-54:pre': /^PRE-REBALANCING PORTFOLIO ANALYTICS/, 'C-54:post': /^POST-REBALANCING PORTFOLIO ANALYTICS/, 'C-55': /^REBALANCE AND WHY: PRE AND POST PORTFOLIO ANALYSIS/ };
      for (const [id, re] of Object.entries(want)) if (ids.includes(id)) for (const t of titles(x, id)) assert.match(t.toUpperCase(), re);
    }
  });
});

test('not for a plan that only retains: nothing moves, and the picker says why each of the three slides is absent', async () => {
  const d = await deckOfBook(familyBook(), { channel: 'release', rebalance: keepOne }), three = ['C-54:pre', 'C-54:post', 'C-55'];
  assert.ok(d.slideIds.includes('C-27') && !d.slideIds.some((i) => three.includes(i)));
  const own = d.plan.picker.groups.flatMap((g) => g.entries).filter((e) => three.includes(e.id));
  assert.deepEqual(own.map((e) => [e.id, e.state, e.reason]), three.map((id) => [id, 'unavailable', R_RB_NO_MOVE]));
});

describe('the figures', () => {
  test('every cell of the tables and every tile is the view-model\'s; the slide before the plan is the portfolio now', async () => {
    for (const x of await ALL()) {
      const { w, unit } = vmOf(x);
      const sides = x.plan ? [['C-54:pre', w.before, null, 'pre'], ['C-54:post', w.after!, w.before, 'post']] as const : [['C-54', w.before, null, 'now']] as const;
      for (const [id, side, before, when] of sides) {
        const score = side.a.hasScore;
        assert.deepEqual(cells(x, id, /categories table/), c54CategoryLines(side, score, unit).map((l) => l.cells), `${x.name} ${id}`);
        assert.deepEqual(cells(x, id, /funds table/), c54FundLines(side, score, when).map((l) => l.cells), `${x.name} ${id}`);
        assert.deepEqual(strip(x, id), c54Tiles(side, before).map((t) => [t.value, t.label, t.sub]), `${x.name} ${id}`);
      }
    }
  });

  test('the figures before the plan are one set: the tiles, their second line after the plan, and both sides of the composition', async () => {
    const same = (x: D, pre: string[][], post: string[][], both: string[][], tilesPre: string[][], tilesPost: string[][]): string[] => {
      const out: string[] = [];
      for (const [k, own] of [[1, pre], [4, post]] as const) for (const r of own) {
        const line = both.find((b) => b[0] === r[0]);
        if (!line || line.slice(k, k + 3).join() !== r.slice(1, 4).join()) out.push(`${x.name}: ${r[0]} ${line?.join(' | ')}`);
      }
      for (const [v, label] of tilesPre) { const t = tilesPost.find((y) => y[1] === label); if (t && !(t[2] === `Before: ${v}` || t[2]!.startsWith(`Before: ${v}; both over `) || t[2]!.includes(`(was ${v} over `))) out.push(`${x.name}: ${label}`); }
      return out;
    };
    let n = 0;
    for (const x of (await ALL()).filter((y) => y.plan)) {
      const args = [cells(x, 'C-54:pre', /categories/), cells(x, 'C-54:post', /categories/), cells(x, 'C-55', /C-55 table/), strip(x, 'C-54:pre'), strip(x, 'C-54:post')] as const;
      assert.deepEqual(same(x, ...args), []);
      const { r, unit } = vmOf(x);
      assert.deepEqual(args[2], c55Lines(r!.composition, unit).map((l) => l.cells), x.name);
      // seeded: a share, a tile
      const seeded = args[0].map((row, i) => (i === 0 ? row.map((c, k) => (k === 3 ? '1.23' : c)) : row));
      assert.equal(same(x, seeded, args[1], args[2], args[3], args[4]).length, 1);
      assert.equal(same(x, args[0], args[1], args[2], args[3].map((t, i) => (i === 0 ? ['99', ...t.slice(1)] : t)), args[4]).length, 1);
      n++;
    }
    assert.equal(n, 5);
  });

  test('the sheet Rebalancing Analytics has the figures the slides print', async () => {
    for (const x of (await ALL()).filter((y) => y.plan)) {
      const { r, unit } = vmOf(x);
      const rows = rebalancingAnalyticsRows({ x: r!, unit, asOnText: null }).map((row) => row.map((c) => (c === null || typeof c !== 'object' ? c : (c as { v: unknown }).v)));
      const heads = rebalancingAnalyticsHeads(unit);
      assert.equal(heads.length, 20);
      for (const [name, id] of [['Before', 'C-54:pre'], ['After', 'C-54:post']]) {
        const sheet = rows.filter((q) => q[0] === 'Categories' && q[1] === name);
        const printed = cells(x, id!, /categories/);
        assert.equal(sheet.length, printed.length, x.name);
        printed.forEach((p, i) => {
          const s = sheet[i]!;
          const show = (v: unknown): string => (v === null || v === undefined ? '-' : (v as number).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
          assert.deepEqual([s[4] === null ? '-' : String(s[4]), show(s[5]), show(s[6])], p.slice(1, 4), `${x.name} ${p[0]}`);
          assert.deepEqual(s.slice(p.length === 14 ? 8 : 7, 18).map(show), p.slice(4).map((c) => c.replace('*', '')), `${x.name} ${p[0]}`);
        });
      }
    }
  });

  test('CR-0058: the sheet has the share of each fund house before and after the plan, and how many are above the cap', async () => {
    for (const x of (await ALL()).filter((y) => y.plan)) {
      const { r, unit, inp } = vmOf(x), after = inp.scenario!.after!;
      const val = (c: unknown): unknown => (c === null || typeof c !== 'object' ? c : (c as { v: unknown }).v);
      const rows = rebalancingAnalyticsRows({ x: r!, unit, asOnText: null }).map((row) => row.map(val)).filter((q) => q[0] === 'Fund houses, % of mutual funds');
      const sides = [['Before', inp.lookthrough!.scopes.find((s) => s.basis.key === 'family')!.amc, inp.review.holdings], ['After', after.postScope!.amc, after.outcome.after]] as const;
      for (const [name, amc, holdings] of sides) {
        // worked out again: the mutual funds of each house over all of them
        const by = new Map<string, number>();
        for (const h of amc.houses) by.set(h.name, holdings.filter((q) => (h.holdingIds as readonly string[]).includes(q.id)).reduce((t, q) => t + (q.cmv.kind === 'value' ? q.cmv.v : 0), 0));
        const book = [...by.values()].reduce((t, v) => t + v, 0), own = rows.filter((q) => q[1] === name), count = own.at(-1)!;
        assert.ok(by.size > 0);
        assert.deepEqual(own.slice(0, by.size).map((q) => q[2]), [...by.keys()], x.name);
        for (const q of own.slice(0, by.size)) assert.ok(Math.abs((q[6] as number) - (by.get(q[2] as string)! / book) * 100) < 0.0051, `${x.name} ${name} ${q[2]}: ${q[6]}`);
        assert.equal(count[2], 'Number of houses above the cap of 20% for one house');
        assert.equal(count[19], [...by.values()].filter((v) => (v / book) * 100 > 20).length, `${x.name} ${name}`);
        assert.equal(own.filter((q) => q[19] === 'Yes').length, count[19]);
      }
    }
  });

  test('the parts add to their totals', async () => {
    for (const x of await ALL()) {
      const t = totalFindings(deck(x));
      assert.deepEqual(t.wrong.filter((s) => /C-(?:54|55|27)/.test(s)), [], x.name);
    }
  });
});

test('with a Screener pack the score has its tile and its columns, before and after the plan', async () => {
  const x = (await ALL()).find((y) => y.name === 'family with a plan and scores')!;
  assert.equal(vmOf(x).w.before.a.hasScore, true);
  for (const id of ['C-54:pre', 'C-54:post']) {
    assert.equal(strip(x, id).filter((t) => t[1] === 'Score (weighted)').length, 1, id);
    assert.ok(cells(x, id, /categories table/).every((r) => r.length === 15), id);
    assert.ok(cells(x, id, /funds table/).some((r) => /^\d\d\.\d\d$/.test(r[2]!)), id);
  }
});

test('the tints are the plan\'s: the exits of the analytics are the holdings Portfolio Actions shades', async () => {
  for (const x of (await ALL()).filter((y) => y.plan)) {
    const { after, inp } = vmOf(x);
    const gone = soldWhole(after!.outcome);
    const left = new Set(after!.outcome.after.filter((h) => h.cmv.kind === 'value' && h.cmv.v > 0).map((h) => schemeKey(h)));
    const want = new Set(inp.review.holdings.filter((h) => gone.has(h.id)).map((h) => schemeKey(h)).filter((k) => !left.has(k)));
    const drawn = pagesOf(deck(x), 'C-54:pre').flatMap((p) => p.s.tables.filter((t) => /funds/.test(t.name)).flatMap((t) => t.rows)).filter((r) => r.cells[0]!.fill === 'FBE5D6').length;
    assert.ok(want.size > 0);
    assert.equal(drawn, want.size, x.name);
  }
});

/** CR-0071: the paragraph on what the plan breaks, which comes last on its two slides. */
const onLimits = (x: D, l: { text: string }): boolean => { const said = x.plan ? planBreaksOfState(x.d.store.get())?.said : null; return !!said && l.text.startsWith(said.lead); };

describe('the sentences', () => {
  test('every figure of a paragraph is a figure of the slides, and no line claims what an average cannot show', async () => {
    const f2 = (v: number): string => v.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    let lines = 0;
    for (const x of await ALL()) {
      const { w, after, inp } = vmOf(x);
      const more = [w.before, ...(w.after ? [w.after] : [])].flatMap((s) => [...s.a.rows.flatMap((r) => (r.m.alpha ? [f2(r.m.alpha.covered * 100)] : [])), ...s.a.funds.flatMap((f) => (f.m.sharpe ? [f2(f.m.sharpe.v)] : [])), ...(s.a.total.m.r3y ? [f2(s.a.total.m.r3y.covered * 100)] : []),
        ...(s.companies === null ? [] : [s.companies.toLocaleString('en-IN')])]);
      if (after) {
        const t = after.outcome.totals, sold = (t.released / t.portfolio) * 100;
        more.push(f2(sold), f2(100 - sold), '1');
        const l = equityNet(inp.cio?.run, inp.cio?.refs, after);
        if (l) more.push(f2(l.now.pct), f2(l.then.pct));
        for (const o of [averagePair(inp.lookthrough!.scopes.find((s) => s.basis.key === 'family')!.overlap), averagePair(after.postScope!.overlap)]) if (o !== null) more.push(f2(o));
      }
      const texts = analyticsTexts(x.d);
      assert.ok(texts.length >= (x.plan ? 6 : 2), `${x.name}: ${texts.length} paragraphs`);
      // CR-0071: what the plan breaks has limits and shares that no table of these slides prints: its own lines' figures, for that paragraph alone
      // (deck-plan-breaks.test.ts works them out by hand)
      const limits = texts.filter((l) => onLimits(x, l)), its = limits.length === 0 ? [] : planBreaksOfState(x.d.store.get())!.lines.flatMap((l) => [...(l.now === null ? [] : [f2(l.now)]), f2(l.then), ...[l.limit, l.beside ?? ''].flatMap((q) => q.match(/\d+(?:\.\d+)?(?=%)/g) ?? [])]);
      assert.deepEqual(analyticsFaults(texts.filter((l) => !onLimits(x, l)), x.d, more), [], x.name);
      assert.deepEqual(analyticsFaults(limits, x.d, [...more, ...its]), [], x.name);
      // seeded: another figure, and a claim about the record
      const at = texts.findIndex((l) => /\d\.\d\d%/.test(l.text));
      assert.equal(analyticsFaults([{ ...texts[at]!, text: texts[at]!.text.replace(/\d+\.\d\d%/, '987.65%') }], x.d, more).length, 1);
      assert.equal(analyticsFaults([{ at: 'C-54:post', text: 'The funds held after the plan have the better record.' }], x.d, more).length, 1);
      lines += texts.length;
    }
    assert.ok(lines > 25, String(lines));
  });
  // CR-0058 (D424): worked out again from the holdings: every equity holding whole, and of a hybrid fund the shares its portfolio lists,
  // less the part it hedges (D425)
  test('more of the value moves with the equity market only where equity rises with the shares inside hybrid funds counted', async () => {
    const f2 = (v: number): string => `${v.toFixed(2)}%`;
    const own = (x: D, net = true): [number, number] => {
      const { inp, after } = vmOf(x);
      return ([[inp.review.holdings, inp.lookthrough!.holdings], [after!.outcome.after, after!.postHoldings!]] as const).map(([hs, lt]) => {
        const cr = (h: (typeof hs)[number]): number => (h.inclusion.status === 'included' && h.cmv.kind === 'value' ? h.cmv.v : 0);
        const eq = (h: (typeof hs)[number]): number => (h.assetClass === 'Equity' ? 1 : h.assetClass === 'Hybrid' ? ((lt.find((r) => r.holdingId === h.id)?.equity?.weightPct ?? 0) / 100) * (net ? 1 - (lt.find((r) => r.holdingId === h.id)?.equity?.hedgedPct ?? 0) / 100 : 1) : 0);
        return (hs.reduce((t, h) => t + cr(h) * eq(h), 0) / hs.reduce((t, h) => t + cr(h), 0)) * 100;
      }) as [number, number];
    };
    const faults = (x: D, risk: string): string[] => {
      // a hybrid fund with no portfolio on file: the share is not known, and nothing is concluded from it
      const { inp, after } = vmOf(x), known = sharesKnown(inp.review.holdings, inp.lookthrough!.holdings) && sharesKnown(after!.outcome.after, after!.postHoldings!);
      const [a, b] = own(x), claim = /so more of the value moves with the equity market/.test(risk);
      return [...(claim !== (known && Number(b.toFixed(2)) > Number(a.toFixed(2))) ? [`${x.name}: ${f2(a)} to ${f2(b)}: ${risk}`] : []), ...(claim && !(risk.includes(f2(a)) && risk.includes(f2(b))) ? [`${x.name}: not ${f2(a)} and ${f2(b)}: ${risk}`] : []), ...(!known && /hybrid funds counted/.test(risk) ? [`${x.name}: a share that is not known: ${risk}`] : [])];
    };
    const riskOf = (x: D): string => analyticsTexts(x.d).filter((l) => l.at === 'C-54:post' && !onLimits(x, l)).map((l) => l.text).at(-1)!;
    const plan = (await ALL()).find((y) => y.name === 'rebalancing')!;
    // new money into a fund of shares: the share really rises
    const more = await deckOfBook(largeBook(), { channel: 'release', rebalance: topUp(largeBook().book.find((r) => r.asset === 'Equity' && r.product === 'Mutual Funds')!.name, 20) });
    const up: D = { name: 'new money into equity', d: more, plan: true };
    // one hybrid fund for another that lists more shares and hedges a part of them: more before hedges, less after them
    const KOTAK = 'Kotak Multi Asset Allocation Fund-Reg(G)', swap: D = { name: 'a hybrid fund that hedges', d: await deckOfBook(hybridBook(), { channel: 'release', rebalance: exchange(KOTAK, 'Axis Balanced Advantage Fund-Reg(G)') }), plan: true };
    const [g0, g1] = own(swap, false), [n0, n1] = own(swap);
    assert.ok(g1 > g0 + 0.5 && n1 < n0 - 0.5, `${g0} to ${g1} before hedges, ${n0} to ${n1} after`);
    for (const x of [...(await ALL()).filter((y) => y.plan), up, swap]) assert.deepEqual(faults(x, riskOf(x)), []);
    assert.ok(riskOf(swap).endsWith(`With the shares inside hybrid funds counted, net of hedges, equity goes from ${f2(n0)} to ${f2(n1)} of the portfolio.`), riskOf(swap));
    // seeded: the conclusion on the shares before hedges
    assert.ok(faults(swap, `The plan raises the share of equity. With the shares inside hybrid funds counted, equity goes from ${f2(g0)} to ${f2(g1)} of the portfolio, so more of the value moves with the equity market.`).length > 0);
    // the figure of today is the one of "More equity than it seems", on both slides that print it, and each says that it is net of hedges
    const at = (id: string): string => swap.d.inv.slides.filter((_s, i) => swap.d.ofSlide[i] === id).flatMap((s) => s.shapes.map((q) => q.text)).join('\n');
    assert.ok(at('C-07').includes('equity, net of hedges') && at('C-07').includes(f2(n0)) && at('C-44').includes(`, net of hedges, equity is ${f2(n0)}.`), at('C-44'));
    // with a profile and one more hybrid fund whose split is not on file: the profile's share prints beside the net one, and each says
    // which it is on every slide; nothing is concluded for the plan
    const mixed: D = { name: 'a hybrid fund with no split', d: await deckOfBook(unsplitBook(), { channel: 'release', profile: 1, rebalance: exchange(KOTAK, 'Axis Balanced Advantage Fund-Reg(G)') }), plan: true };
    const text = (id: string): string => mixed.d.inv.slides.filter((_s, i) => mixed.d.ofSlide[i] === id).flatMap((s) => s.shapes.map((q) => q.text)).join('\n'), [before] = own(mixed, false), [net] = own(mixed);
    assert.ok(before > net + 1 && text('C-07').includes(f2(net)) && text('C-07').includes('equity, net of hedges'), text('C-07'));
    assert.ok(new RegExp(`Counting what the hybrid funds hold, before hedges, .* equity is ${f2(before).replace('.', '\\.')}`).test(text('C-44')), text('C-44'));
    assert.doesNotMatch(riskOf(mixed), /moves with the equity market/);
    // D435: the fund with no split is named at the foot of both slides that count the others
    for (const id of ['C-07', 'C-44']) assert.match(text(id), /Shares that count the hybrid funds leave out a hybrid fund \(5\.88% of the portfolio\) with no split into equity and debt on file\./, id);
    // a fund labelled Equity that is hybrid by its category, with no split: no share and no conclusion, sold or kept
    const LARGE = 'Axis Large Cap Fund-Reg(G)';
    for (const [name, from, profile] of [['it is sold', 'Sample Equity Savings Fund', undefined], ['it is kept', 'HSBC Corporate Bond Fund-Reg(G)', 1]] as const) {
      const x: D = { name, d: await deckOfBook(savingsBook(), { channel: 'release', ...(profile ? { profile } : {}), rebalance: exchange(from, LARGE) }), plan: true };
      assert.deepEqual(faults(x, riskOf(x)), []);
      assert.doesNotMatch(riskOf(x), /hybrid funds counted|moves with the equity market/);
      if (profile) for (const id of ['C-07', 'C-44']) assert.ok(x.d.inv.slides.some((s, i) => x.d.ofSlide[i] === id && s.shapes.some((q) => q.text.includes('The equity against its range counts in full a hybrid fund (16.67% of the portfolio) with no split'))), id);
      assert.ok(faults(x, 'The plan raises the share of equity. With the shares inside hybrid funds counted, net of hedges, equity goes from 73.66% to 90.32% of the portfolio, so more of the value moves with the equity market.').length > 0);
      assert.ok(faults(x, 'With the shares inside hybrid funds counted, net of hedges, equity goes from 73.66% to 81.99% of the portfolio.').length > 0);
    }
    // D436: the plan buys a fund with no asset class on file, a hybrid fund and a portfolio service of the app's lists: what it holds in
    // shares is not known, so no slide states a share of equity after the plan or an answer to the mix, and the tables stay as they are
    const HYBRID_LISTED = '360 ONE Balanced Hybrid Fund-Reg(G)', SERVICE = '2Point2 Capital - Long term Value';
    for (const [name, b, from, into] of [['a listed hybrid fund', hybridBook(), KOTAK, HYBRID_LISTED], ['a portfolio service', hybridBook(), KOTAK, SERVICE], ['a portfolio service for a mid cap fund', equityBook(), equityBook().book.find((r) => /^HDFC Mid/.test(r.name))!.name, SERVICE]] as const) {
      const x: D = { name, d: await deckOfBook(b, { channel: 'release', profile: 1, rebalance: exchange(from, into) }), plan: true }, { after } = vmOf(x);
      assert.ok(after!.outcome.after.some((h) => h.instrumentName === into && h.assetClass === null), name);
      assert.deepEqual(faults(x, riskOf(x)), []);
      assert.doesNotMatch(riskOf(x), /equity goes|share of equity|hybrid funds counted|moves with the equity market/i, name);
      const all = x.d.inv.slides.flatMap((s) => s.shapes.map((q) => q.text)).join('\n');
      assert.doesNotMatch(all, /(?:Lowers|Raises) (?:equity|debt)|After it, equity is|[Ee]quity goes from/, name);
      assert.ok(cells(x, 'C-54:post', /categories table/).some((r) => r[0] === 'Not classified') && cells(x, 'C-55', /C-55 table/).some((r) => r[0] === 'Not classified'), name);
      // the point on the mix stays open, and is not counted as one the plan acts on
      const p = readSnapshot(x.d), at = p.rows.findIndex((r) => /^Equity above its range$/.test(r.headline));
      assert.ok(at >= 0 && p.rows[at]!.head === 'NEXT STEP', JSON.stringify(p.rows));
      assert.deepEqual(tagFaults(p, x.d), []);
      // seeded: the two sentences the deck had
      for (const to of ['69.67%', '65.79%']) assert.ok(tagFaults({ ...p, rows: p.rows.map((r, k) => (k === at ? { ...r, head: 'IN THE PLAN', tag: `Lowers equity to ${to}` } : r)) }, x.d).length > 0, name);
      assert.ok(faults(x, 'With the shares inside hybrid funds counted, net of hedges, equity goes from 81.89% to 67.48% of the portfolio.').length > 0, name);
    }
    // D437: a line of shares of negative value: no share of equity after the plan, on any slide
    const below: D = { name: 'a negative line', d: await deckOfBook(negativeBook(), { channel: 'release', profile: 1, rebalance: exchange('HSBC Corporate Bond Fund-Reg(G)', LARGE) }), plan: true };
    const words = below.d.inv.slides.flatMap((s) => s.shapes.map((q) => q.text)).join('\n');
    assert.ok(vmOf(below).after!.outcome.after.some((h) => h.cmv.kind === 'value' && h.cmv.v < 0));
    assert.deepEqual(faults(below, riskOf(below)), []);
    assert.doesNotMatch(words, /94\.44%|105\.56%|(?:Lowers|Raises) (?:equity|debt)|After it, equity is|[Ee]quity goes from|hybrid funds counted/);
    assert.deepEqual(tagFaults(readSnapshot(below.d), below.d), []);
    assert.ok(faults(below, 'The plan raises the share of equity. With the shares inside hybrid funds counted, equity goes from 94.44% to 105.56% of the portfolio, so more of the value moves with the equity market.').length > 0);
    // no hybrid fund held: the slide does not speak of one
    const pure: D = { name: 'no hybrid fund', d: await deckOfBook(equityBook(), { channel: 'release', profile: 1, rebalance: exchange('HSBC Corporate Bond Fund-Reg(G)', LARGE) }), plan: true };
    assert.match(riskOf(pure), /^The plan raises the share of equity\. Equity goes from 89\.47% to 100\.00% of the portfolio, so/);
    for (const x of [...(await ALL()).filter((y) => y.plan), up, swap, mixed, below, pure]) {
      const { inp, after } = vmOf(x), held = [...inp.review.holdings, ...after!.outcome.after].some((h) => h.assetClass === 'Hybrid' || /arbitrage|hybrid|balanced advantage|dynamic asset|multi[- ]asset|equity savings/i.test(h.categoryLabel ?? ''));
      assert.ok(held || !/hybrid funds counted/.test(riskOf(x)), x.name);
    }
    // the test behind the figure lists no finding, and the profile's share still says that it is before hedges
    const little: D = { name: 'a small hybrid fund that hedges', d: await deckOfBook(smallHedgeBook(), { channel: 'release', profile: 1, rebalance: exchange('HSBC Corporate Bond Fund-Reg(G)', LARGE) }), plan: true };
    const said = (id: string): string => little.d.inv.slides.filter((_s, i) => little.d.ofSlide[i] === id).flatMap((s) => s.shapes.map((q) => q.text)).join('\n'), [l0, l1] = own(little), [lg] = own(little, false);
    assert.deepEqual(faults(little, riskOf(little)), []);
    assert.ok(f2(lg) !== f2(l0) && said('C-07').includes(f2(lg)) && said('C-07').includes('in equity, before hedges'), said('C-07'));
    assert.match(said('C-44'), /Counting what the hybrid funds hold, before hedges, /);
    assert.ok(riskOf(little).includes(`net of hedges, equity goes from ${f2(l0)} to ${f2(l1)}`), riskOf(little));
    const { inp: li, after: la } = vmOf(little), net6 = equityNet(li.cio?.run, li.cio?.refs, la)!;
    assert.ok(Math.abs(net6.now.pct - l0) < 5e-7 && Math.abs(net6.then.pct - l1) < 5e-7, JSON.stringify([net6, l0, l1]));
    // money taken out as cash: a larger share of what stays invested, and no more of the value
    const out: D = { name: 'cash taken out', d: await deckOfBook(largeBook(), { channel: 'release', rebalance: exitWhole(largeBook().book.find((r) => r.asset === 'Debt' && r.product === 'Mutual Funds')!.name) }), plan: true };
    assert.match(riskOf(out), /^The plan raises the share of equity\. .*equity goes from \d\d\.\d\d% to \d\d\.\d\d% of what stays invested\./i);
    assert.doesNotMatch(riskOf(out), /moves with the equity market/);
    assert.match(riskOf(plan), /By asset class equity goes from \d\d\.\d\d% to \d\d\.\d\d%, as hybrid falls from \d\.\d\d% to 0\.00%; with the shares inside hybrid funds counted it stays at \d\d\.\d\d%\.$/);
    assert.match(riskOf(up), /^The plan raises the share of equity\./);
    // seeded: the sentence as it was
    assert.equal(faults(plan, 'The plan raises the share of equity. Equity goes from 73.28% to 75.08% of the portfolio, so more of the value moves with the equity market.').length, 1);
  });
  // CR-0058 (D437): one rule with two readers, of the facts and of the holdings
  test('the two readers of "what a line holds in shares is known" agree on the same holdings, whatever is changed in one of them', async () => {
    const answers = new Set<boolean>();
    const KOTAK = 'Kotak Multi Asset Allocation Fund-Reg(G)', HSBC = 'HSBC Corporate Bond Fund-Reg(G)', LARGE = 'Axis Large Cap Fund-Reg(G)';
    for (const [name, b0, from, into] of [['hybrid', hybridBook(), KOTAK, 'Axis Balanced Advantage Fund-Reg(G)'], ['no split', unsplitBook(), KOTAK, LARGE], ['no hybrid', equityBook(), HSBC, LARGE], ['negative', negativeBook(), HSBC, LARGE]] as const) {
      const x: D = { name, d: await deckOfBook(b0, { channel: 'release', rebalance: exchange(from, into) }), plan: true };
      const { inp } = vmOf(x), cio = inp.cio!, scope = inp.lookthrough!.scopes.find((s) => s.basis.key === 'family')!, hs = inp.review.holdings;
      type H = (typeof hs)[number];
      const worth = (h: H, k: number): H => (h.cmv.kind === 'value' ? { ...h, cmv: { ...h.cmv, v: h.cmv.v * k } } : h);
      const books: Array<readonly H[]> = [hs, ...hs.flatMap((_h, i) => ([(h) => worth(h, -0.1), (h) => worth(h, 0), (h) => ({ ...h, assetClass: null }), (h) => ({ ...h, assetClass: 'Hybrid' }), (h) => ({ ...worth(h, 0), assetClass: null })] as Array<(h: H) => H>).map((f) => hs.map((h, k) => (k === i ? f(h) : h)))),
        // the first fund held a second time: with a value below zero, and in another class
        ...([(h) => worth(h, -0.1), (h) => ({ ...worth(h, 0.1), assetClass: 'Debt' })] as Array<(h: H) => H>).map((f) => [hs[0]!, ...hs.slice(1).map((h, k) => (k === 0 ? { ...f(hs[0]!), id: h.id } : h))])];
      books.forEach((b, i) => {
        const ids = new Map(inp.lookthrough!.holdings.map((r) => [r.holdingId, r])), second = i >= books.length - 2;
        const lt = second ? inp.lookthrough!.holdings.map((r) => (r.holdingId === hs[1]!.id ? { ...ids.get(hs[0]!.id)!, holdingId: r.holdingId } : r)) : inp.lookthrough!.holdings;
        const of = second ? { ...scope, overlap: { ...scope.overlap, funds: [], pairs: [] } } : scope;
        const facts = cioFactsOf({ review: { ...inp.review, holdings: b }, lookthrough: { ...inp.lookthrough!, holdings: lt }, refs: cio.refs } as never, of, '2026-09-30');
        const a = netEquity(facts) !== null, c = equityKnownOf(b, lt);
        answers.add(a);
        assert.equal(a, c, `${x.name}, book ${i}: ${a} and ${c}`);
      });
    }
    assert.equal(answers.size, 2);
  });
});

describe('the look', () => {
  // CR-0065: one slide wherever the funds stand beside the categories at the least type; the large book has more funds than that before
  // its plan (a first slide with as many as fit, then the rows left) and one slide after it: each side takes the slides its own funds need
  test('each slide of a plan takes the slides its own funds need: one wherever they fit beside the categories, two for the large book before its plan', async () => {
    const pages = Object.fromEntries((await ALL()).map((x) => [x.name, (x.plan ? ['C-54:pre', 'C-54:post'] : ['C-54']).map((id) => pagesOf(deck(x), id).length)]));
    assert.deepEqual(pages, { small: [1], 'small with a plan': [1, 1], large: [2], 'large with a plan': [2, 1], family: [1], 'family with a plan': [1, 1], 'family with a plan and scores': [1, 1], rebalancing: [1, 1] });
    // the first slide of each holds the tiles, the categories, funds and the paragraphs; a further slide funds alone
    for (const x of await ALL()) for (const id of x.plan ? ['C-54:pre', 'C-54:post'] : ['C-54']) {
      const [first, ...rest] = pagesOf(deck(x), id).map((p) => p.s);
      const has = (s: typeof first, re: RegExp): boolean => s!.tables.some((t) => re.test(t.name));
      assert.ok(has(first, /kpi strip/) && has(first, /categories table/) && has(first, /funds table/) && first!.shapes.some((o) => o.name === `${id} text`), `${x.name} ${id}`);
      for (const s of rest) assert.ok(!has(s, /kpi strip/) && !has(s, /categories table/) && has(s, /funds table/) && !s.shapes.some((o) => o.name === `${id} text`), `${x.name} ${id}: a further slide`);
    }
  });
  test('no table leaves its area, no page is half empty, nothing under the footnote, every sentence passes the deck\'s checks', async () => {
    const out: string[] = [];
    for (const x of await ALL()) x.d.inv.slides.forEach((s, i) => {
      const id = x.d.ofSlide[i]!;
      if (!MINE.includes(id)) return;
      for (const f of layoutFindings(s, id)) out.push(`${x.name} ${id} p${s.index} ${f.check}: ${f.detail}`);
      for (const f of checkSlide(s, id, 14)) out.push(`${x.name} ${id} p${f.page} ${f.check}: ${f.detail}`);
    });
    assert.deepEqual(out, []);
  });
});
