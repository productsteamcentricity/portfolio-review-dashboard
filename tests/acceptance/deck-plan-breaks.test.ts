// covers: AC-20 E-23 U-35
// CR-0071 (D476, D556): "What this plan breaks", in the words of its three readers: the panel beside the plan, the sentence on Rebalance and
// Why and on Post-Rebalancing Portfolio Analytics, and the block on the sheet "Portfolio Rebalancing". One function makes the lines; here
// the three are tied to each other, each kind of limit is worked out by hand from the fund records (none of the engine's code), a plan
// that breaks nothing adds nothing on three books, and the sentence takes no slide more. Invented clients and amounts; public scheme names.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { deckOfBook, exchange, exitWhole, move, type BookDeck } from '../helpers/deck-books-run.ts';
import { fiveMidCapBook, growthBook } from '../helpers/argument-books.ts';
import { BANKS, BONDS, fifthInArbitrage, handShares, LARGE, LIQUID, MID, two as pct2 } from '../helpers/arbitrage-books.ts';
import { PLATFORM, switchBook } from '../fixtures/platform-books.ts';
import type { DeckBook } from '../fixtures/deck-books.ts';
import type { BookRow } from '../fixtures/make-books.ts';
import { refdataBlock } from '../helpers/legacy-engine.ts';
import { loadTsx, render } from '../helpers/render-tsx.ts';
import { readXlsx, sheetByName, sheetTable } from '../helpers/xlsx-read.ts';
import { shapeText, slidesOf } from '../helpers/commentary-checks.ts';
import { layoutFindings } from './deck-acceptance-checks.ts';
import { deckOf } from '../exports/pptx/sheet-deck.ts';
import { deckInputsOf, planBreaksOfState, type Store } from '../../app/src/ui/store.ts';
import { breaksOf, BREAKS_ID, PLAN_BREAKS, type BreakLine, type PlanBreaks } from '../../app/src/views/plan-breaks.ts';
import { planLimits, type PlanLimit, type PlanLimits } from '../../app/src/views/plan-limits.ts';
import { weightedBeforeAfter } from '../../app/src/views/weighted-analytics.ts';
import { rebalancingAnalytics } from '../../app/src/views/rebalancing-analytics-vm.ts';
import { C54_POST_ID, C54_PRE_ID, renderC54, type C54Input } from '../../app/src/exports/pptx/components/C-54-weighted-analytics.ts';
import { renderC55 } from '../../app/src/exports/pptx/components/C-55-rebalance-why.ts';
import { cambria } from '../../app/src/exports/pptx/measure.ts';
import { REBALANCING_SHEET } from '../../app/src/exports/xlsx/sheets/rebalancing.ts';

const GILT = 'SBI 10 Year Constant Maturity Gilt Fund-Reg(G)';
const held = (b: DeckBook, re: RegExp): string => b.book.find((r) => re.test(r.name))!.name;
/** Four funds of the arbitrage book: shares 2.50 and 1.50 Crore, bonds 2.00, liquid 1.00. */
const fourFunds = (): DeckBook => { const b = fifthInArbitrage(), rows = b.book.filter((r) => [LARGE, MID, BONDS, LIQUID].includes(r.name)); return { ...b, title: 'four funds', holdings: rows.length, book: rows }; };
/** The bank fund is a third of the shares: Bank is outside the sector limit today, Healthcare well inside it. */
const HEALTH = 'ICICI Pru Healthcare Fund-(G)';
const bankHeavy = (): DeckBook => { const b = fourFunds(), at = (n: string) => b.book.find((r) => r.name === n)!, crore = (r: DeckBook['book'][number], cr: number, name = r.name, cat = r.cat) => ({ ...r, name, cat, amc: name.split(' ')[0]!, mv: cr * 1e7, invested: cr * 0.8e7 });
  return { ...b, title: 'a bank fund of a fifth', holdings: 5, book: [crore(at(LARGE), 2, BANKS, 'Sectoral / Thematic'), crore(at(LARGE), 1.5), crore({ ...at(MID), folio: 'SA-901' }, 1.5), crore(at(BONDS), 2.5), crore(at(LIQUID), 2.5)] }; };
/** Bonds and liquid fund 70% of 10.00 Crore (65% for `over`): the plan puts the bonds into the Large Cap fund, and each range of Equity and Debt is crossed whole. */
const across = (equity: number): DeckBook => { const b = fourFunds(), at = (n: string, cr: number) => { const r = b.book.find((q) => q.name === n)!; return { ...r, mv: cr * 1e7, invested: cr * 0.8e7 }; };
  return { ...b, title: `equity of ${equity}%`, holdings: 3, book: [at(LARGE, equity / 10), at(BONDS, 3.5), at(LIQUID, 6.5 - equity / 10)] }; };
const F = fiveMidCapBook(), G = growthBook(), S = switchBook(), AXIS = held(F, /^Axis Large Cap/), SOLD = [/^Sundaram Mid/, /^Canara Rob Mid/, /^Tata Mid/].map((re) => held(F, re));
const plans: Readonly<Record<string, [DeckBook, (s: Store) => void]>> = {
  house: [F, (s) => { for (const n of SOLD) exchange(n, AXIS)(s); }],
  closer: [F, exchange(held(F, /^SBI Midcap/), '360 ONE ELSS Tax Saver Nifty 50 Index Fund-Reg(G)')],
  banks: [fifthInArbitrage(), exchange(MID, BANKS)],
  gilt: [fourFunds(), exchange(BONDS, GILT)],
  shares: [fourFunds(), exchange(BONDS, LARGE)],
  out: [fourFunds(), exitWhole(BONDS)],
  health: [bankHeavy(), exchange(BANKS, HEALTH)],
  across: [across(30), exchange(BONDS, LARGE)],
  over: [across(35), exchange(BONDS, LARGE)],
  typed: [F, exchange(held(F, /^SBI Midcap/), 'Made Up Fund', true)],
  // three that break nothing
  quietFive: [F, move(held(F, /^SBI Midcap/), 2000, [[held(F, /^DSP Large/), 10000]])],
  quietGrowth: [G, move(held(G, /^Mirae Asset Small/), 2000, [[held(G, /^Mirae Asset Large/), 10000]])],
  quietSwitch: [S, move(PLATFORM.regular, 5000, [[PLATFORM.listedDirect, 10000]])],
};
const kept = new Map<string, Promise<BookDeck>>();
const deck = (k: string): Promise<BookDeck> => {
  let d = kept.get(k);
  if (!d) kept.set(k, d = (async () => { const [b, rebalance] = plans[k]!, x = await deckOfBook(b, { channel: 'release', profile: 1, rebalance }); await x.store.exportWorkbook(); return x; })());
  return d;
};
const breaksIn = (d: BookDeck): PlanBreaks | null => planBreaksOfState(d.store.get());
const line = (x: PlanBreaks | null, on: string, what = ''): BreakLine => { const l = x!.lines.find((q) => q.on === on && q.what.startsWith(what)); assert.ok(l, `${on} ${what}`); return l; };
const near = (a: number | null, b: number, what: string, tol = 1e-6): void => assert.ok(a !== null && Math.abs(a - b) < tol, `${what}: ${a}, by hand ${b}`);
const sheetOf = (d: BookDeck): unknown[][] => { const rows = sheetTable(sheetByName(readXlsx(d.wiring.last.xlsx!.bytes), REBALANCING_SHEET)), i = rows.findIndex((r) => r[0] === PLAN_BREAKS.title); return i < 0 ? [] : rows.slice(i); };
const words = (d: BookDeck, id: string): string => slidesOf(d, id).map((s) => shapeText(s, `${id} text`)).join('\n');
const panel = async (x: PlanBreaks) => render({ type: (await loadTsx('app/src/ui/components/plan-breaks.tsx')).PlanBreaksBlock, props: { x } });
const flat = (t: string): string => t.replace(/\s+/g, ' ');

describe('CR-0071: what this plan breaks, one reading for the screen, the slides and the sheet', () => {
  for (const [k, n] of [['house', 2], ['closer', 1], ['banks', 4], ['gilt', 5]] as const) test(`${k}: the panel, the two slides and the sheet say the same lines and figures`, async () => {
    const d = await deck(k), x = breaksIn(d)!;
    assert.equal(x.lines.length, n, JSON.stringify(x.lines));
    assert.equal(x.open, null);
    const screen = flat((await panel(x)).text), sheet = sheetOf(d), said = `${x.said!.lead} ${x.said!.text}`;
    assert.ok(screen.includes(PLAN_BREAKS.help));
    assert.deepEqual(sheet[1], ['Limit on', 'What', 'Today %', 'After the plan %', 'Limit', 'Result', null, null, 'Note'].map((h) => h ?? sheet[1]![6]));
    assert.equal(sheet.length, 2 + n, 'the sheet ends with the lines');
    x.lines.forEach((l, i) => {
      assert.ok(screen.includes(flat(`${l.on} ${l.what}${l.beside ? ` (${l.beside})` : ''} ${l.now === null ? '\u2014' : pct2(l.now)} ${pct2(l.then)} ${l.limit} ${l.result}`)), `${l.key} on the screen: ${screen}`);
      const r = sheet[2 + i]!;
      assert.deepEqual([r[0], r[1], r[4], r[5]], [l.on, l.what, l.limit, l.result]);
      assert.deepEqual([r[2] ?? null, r[3]], [l.now === null ? null : Number(l.now.toFixed(2)), Number(l.then.toFixed(2))]);
    });
    // the sentence: once on each of the two slides, whole; each limit it names with its figures
    for (const id of ['C-55', C54_POST_ID]) assert.equal(flat(words(d, id)).split(flat(said)).length, 2, `${id}: ${words(d, id)}`);
    for (const l of x.lines.filter((q) => q.status !== 'closer').slice(0, 3)) assert.ok(said.includes(pct2(l.then)) && (l.now === null || said.includes(pct2(l.now))), `${l.key}: ${said}`);
    assert.equal(said.split(/[.!?](?:\s|$)/).filter((t) => t !== '').length, 1, 'one sentence');
    assert.ok(!words(d, C54_PRE_ID).includes(x.said!.lead), 'nothing on the page of today');
  });

  test('the words printed', async () => {
    const said = async (k: string): Promise<string> => { const s = breaksIn(await deck(k))!.said!; return `${s.lead} ${s.text}`; };
    assert.equal(await said('house'), 'The plan takes two exposures outside their limits: the fund house Axis goes from 15.97% to 42.72% of the mutual fund book (limit 20%) and Axis Large Cap goes from 8.46% to 35.21% of the portfolio (limit 10%).');
    assert.equal(await said('closer'), 'The plan brings two funds closer together: Axis Nifty 50 Index and 360 ONE ELSS Tax Saver Nifty 50 Index have 100.00% of their weight in common, against 62.10% for the closest pair today.');
    assert.match(await said('banks'), /^The plan takes three exposures outside their limits: HDFC Banking & Financial Services comes to 15\.00% of the portfolio \(limit 10%\), ICICI Bank goes from .* of the shares held \(limit 10%\) and the sector Bank goes from .* of the shares held \(limit 35%\); /);
    // more than three: three are named and the others counted, those that held today first
    assert.match(await said('gilt'), /^The plan takes four exposures outside their limits and one already outside still further out: .*, sovereign debt goes from 8\.61% to 66\.74% of the debt \(limit 65%\) and two more\.$/);
    // a sector inside its limit today that becomes the largest: the plan takes it outside, though another sector is outside today
    const h = breaksIn(await deck('health'))!, of = (r: BookRow): number => r.mv! / 1e7, hb = bankHeavy().book;
    const t0 = handShares(hb).sectors, t1 = handShares(hb.map((r) => (r.name === BANKS ? { ...r, name: HEALTH } : r)), of).sectors;
    assert.ok(t0.get('Bank')! > 35 && t0.get('Healthcare')! < 35 && t1.get('Healthcare')! > 35);
    assert.match(await said('health'), /^The plan takes \w+ exposures outside their limits: /);
    assert.ok((await said('health')).includes(`the sector Healthcare goes from ${pct2(t0.get('Healthcare')!)} to ${pct2(t1.get('Healthcare')!)} of the equity (limit 35%; the largest today, Bank, is at ${pct2(t0.get('Bank')!)})`), await said('health'));
    assert.equal(line(h, 'One sector', 'Healthcare').result, 'Taken outside by the plan');
    // money taken out: a share after the plan is one of what stays invested
    assert.match(await said('out'), / of what stays invested \(/);
  });
});

describe('CR-0071: each kind of limit after the plan, by hand from the fund records', () => {
  const debt = refdataBlock('DEBT_ANALYTICS') as Record<string, { issuer: Record<string, number>; rating: Record<string, number> }>;
  const equity = refdataBlock('EQUITY_ANALYTICS') as Record<string, { stocks: Array<[string, number, string]> }>;

  test('a class, a fund house and a scheme: 2.00 Crore of bonds into the Large Cap fund of 2.50, in a portfolio of 7.00', async () => {
    const x = breaksIn(await deck('shares'));
    for (const [l, now, then, limit, result] of [
      [line(x, 'Asset class', 'Equity'), 400 / 7, 600 / 7, 'Range 40% to 60%', 'Taken outside by the plan'], [line(x, 'Asset class', 'Debt'), 300 / 7, 100 / 7, 'Range 40% to 60%', 'Taken outside by the plan'],
      [line(x, 'One fund house', 'SBI'), 250 / 7, 450 / 7, 'Limit 20%', 'Already broken, further out'], [line(x, 'One scheme', 'SBI Large Cap'), 250 / 7, 450 / 7, 'Limit 10%', 'Already broken, further out'],
    ] as const) { near(l.now, now, l.what); near(l.then, then, l.what); assert.deepEqual([l.limit, l.result], [limit, result], l.what); }
  });

  test('the issuer and the credit quality: 2.00 Crore of corporate bonds into a gilt fund, beside 1.00 in a liquid fund', async () => {
    const x = breaksIn(await deck('gilt'));
    const mix = (f: string, of: (r: (typeof debt)[string]) => number): number => (2 * of(debt[f]!) + of(debt[LIQUID]!)) / 3;
    const goi = (r: (typeof debt)[string]): number => r.issuer['Government of India'] ?? 0, sov = (r: (typeof debt)[string]): number => r.rating.SOV ?? 0;
    const safe = (r: (typeof debt)[string]): number => ['AAA', 'AAA(SO)', 'A1+', 'Cash & Equivalent'].reduce((t, k) => t + (r.rating[k] ?? 0), 0);
    const issuer = line(x, 'One debt issuer', 'Government of India');
    near(issuer.now, mix(BONDS, goi), 'the issuer today'); near(issuer.then, mix(GILT, goi), 'the issuer after');
    assert.deepEqual([pct2(issuer.then), issuer.limit, issuer.result], ['65.92%', 'Limit 15%', 'Taken outside by the plan']);
    const s = line(x, 'Credit quality', 'Sovereign debt'), a = line(x, 'Credit quality', 'AAA debt and cash');
    near(s.now, mix(BONDS, sov), 'sovereign today'); near(s.then, mix(GILT, sov), 'sovereign after');
    near(a.now, mix(BONDS, safe), 'AAA today'); near(a.then, mix(GILT, safe), 'AAA after');
    assert.deepEqual([s.limit, a.limit], ['Limit 65%', 'At least 35%']);
  });

  test('a company and a sector of the shares held, with arbitrage funds beside them, and the pair: 1.50 Crore of a Mid Cap fund into a banking fund', async () => {
    const d = await deck('banks'), x = breaksIn(d), rows = plans.banks![0].book;
    const now = handShares(rows), then = handShares(rows.map((r) => (r.name === MID ? { ...r, name: BANKS } : r)));
    const company = line(x, 'One company', 'ICICI Bank'), sector = line(x, 'One sector', 'Bank');
    for (const [l, a, b] of [[company, now.companies.get('ICICI Bank Ltd.')!, then.companies.get('ICICI Bank Ltd.')!], [sector, now.sectors.get('Bank')!, then.sectors.get('Bank')!]] as const) {
      // the vendor's size weights of a fund add to 100.0001, its sectors to 100: the two bases differ in the sixth figure
      near(l.now, a, `${l.what} today`, 1e-4); near(l.then, b, `${l.what} after`, 1e-4);
      assert.match(l.what, /, share of the shares held$/); assert.equal(l.result, 'Taken outside by the plan');
    }
    // the pair: the smaller weight of every company the two funds both hold
    const of = (n: string) => new Map(equity[n]!.stocks.map(([c, w]) => [c, w] as const)), common = (a: string, b: string): number => { const q = of(b); return [...of(a)].reduce((t, [c, w]) => t + (/^(?:others?|cash|treps|net\b)/i.test(c) ? 0 : Math.min(w, q.get(c) ?? 0)), 0); };
    const pair = line(x, 'Closest pair of funds');
    assert.equal(pct2(pair.then), pct2(common(LARGE, BANKS)));
    assert.deepEqual([pair.now, pair.limit, pair.beside], [null, 'None', `closest pair today: SBI Large Cap and HDFC Mid Cap, ${pct2(common(LARGE, MID))}`]);
    // the arbitrage funds are in no pair, and they are not said to lack a company list
    assert.equal(x!.open, null);
  });
});

describe('CR-0071: a range the plan crosses from one side to the other (review V-292, F2)', () => {
  // by hand: 3.00 (or 3.50) Crore of shares in 10.00, and 3.50 of bonds moved into a share fund
  for (const [k, today] of [['across', 30], ['over', 35]] as const) test(`${k}: equity from ${today}% to ${today + 35}% of the portfolio is listed as crossed, in the three readers`, async () => {
    const d = await deck(k), x = breaksIn(d)!, eq = line(x, 'Asset class', 'Equity'), debt = line(x, 'Asset class', 'Debt');
    for (const [l, now, then, result] of [[eq, today, today + 35, 'Below its lowest limit today, above its highest after the plan'], [debt, 100 - today, 65 - today, 'Above its highest limit today, below its lowest after the plan']] as const) {
      near(l.now, now, l.what); near(l.then, then, l.what);
      assert.deepEqual([l.status, l.limit, l.result], ['crossed', 'Range 40% to 60%', result], l.what);
    }
    const said = `${x.said!.lead} ${x.said!.text}`;
    assert.match(said, /^The plan takes (?:.* and )?two (?:exposures )?from one side of their range to the other(?: and .*)?: /, said);
    assert.ok(said.includes(`Equity goes from ${pct2(today)} to ${pct2(today + 35)} of the portfolio (range 40% to 60%; below its lowest limit today, above its highest after the plan)`), said);
    assert.ok(said.includes(`Debt goes from ${pct2(100 - today)} to ${pct2(65 - today)} of the portfolio (range 40% to 60%; above its highest limit today, below its lowest after the plan)`), said);
    assert.doesNotMatch(said, /(?:Equity|Debt)[^)]*already/);
    const screen = flat((await panel(x)).text), sheet = sheetOf(d);
    assert.ok(screen.includes(`${PLAN_BREAKS.help} ${PLAN_BREAKS.helpCrossed}`), screen);
    for (const id of ['C-55', C54_POST_ID]) slidesOf(d, id).forEach((s) => assert.deepEqual(layoutFindings(s, id), [], id));
    for (const l of [eq, debt]) { assert.ok(screen.includes(l.result), screen); assert.ok(sheet.some((r) => r[1] === l.what && r[5] === l.result)); }
    for (const id of ['C-55', C54_POST_ID]) assert.equal(flat(words(d, id)).split(flat(said)).length, 2, `${id}: ${words(d, id)}`);
  });
});

describe('CR-0071: a plan that breaks nothing, and what cannot be judged', () => {
  for (const k of ['quietFive', 'quietGrowth', 'quietSwitch']) test(`${k}: nothing on the screen, on a slide or on the sheet`, async () => {
    const d = await deck(k), s = d.store.get(), inp = deckInputsOf(s, 'compute')!;
    assert.equal(breaksIn(d), null);
    assert.ok(!('planBreaks' in inp.scenario!));
    assert.deepEqual(sheetOf(d), []);
    // Rebalance and Why has the paragraphs of its own rules and no more
    const why = rebalancingAnalytics(inp, inp.scenario!.after, inp.review.displayUnit)!.why;
    assert.equal(slidesOf(d, 'C-55').flatMap((q) => shapeText(q, 'C-55 text').split('\n')).filter((t) => t.trim() !== '').length, why.length);
    for (const id of ['C-55', C54_POST_ID]) assert.ok(!/exposures? (?:already )?outside|further out|closer together/.test(words(d, id)), id);
  });

  test('without a plan, and in a Review Only file, there is nothing', async () => {
    const d = await deckOfBook(F, { channel: 'release', profile: 1 });
    assert.equal(breaksIn(d), null);
    const q = await deck('house');
    q.store.dispatch({ type: 'review-mode', mode: 'RO' });
    assert.equal(deckInputsOf(q.store.get(), 'compute')!.scenario, null);
    assert.ok(breaksIn(q) !== null, 'the panel beside the plan stays in either mode');
    q.store.dispatch({ type: 'review-mode', mode: 'RB' });
  });

  test('what cannot be judged is said once, on the screen and the sheet, and the deck claims nothing', async () => {
    const d = await deck('typed'), x = breaksIn(d)!;
    assert.deepEqual([x.lines, x.said], [[], null]);
    assert.match(x.open!, /^Not judged after the plan: the ranges of the classes \(.*\); one scheme \(.*\); one fund house \(.*\); the closest pair of funds \(.*\)\.$/);
    const t = flat((await panel(x)).text);
    assert.ok(t.includes(PLAN_BREAKS.none) && t.split(x.open!).length === 2, t);
    assert.deepEqual(sheetOf(d).map((r) => r[0]), [PLAN_BREAKS.title, PLAN_BREAKS.none, x.open]);
  });

  test('with no profile the missing profile is said beside a broken limit, and is no news where nothing breaks', async () => {
    const of = (d: BookDeck): PlanBreaks | null => { const s = d.store.get(); return breaksOf(planLimits({ holdings: s.review!.holdings, records: s.lookthrough.result?.holdings ?? null, unit: 'crore', profile: null }, s.afterPlan!), 'crore'); };
    assert.match(of(await deck('house'))!.open!, /^Not judged after the plan: the ranges of the classes, the credit quality and one company \(no risk profile is chosen/);
    assert.equal(of(await deck('quietFive')), null);
  });

  test('a breach taken further under another name says today\'s largest; a pair where none is compared today says so', () => {
    const base: PlanLimits['base'] = { takenOut: false, sharesHeld: false, hybrid: true };
    const of = (...limits: PlanLimit[]): PlanBreaks => breaksOf({ limits, count: { breaks: 0, worse: 0, closer: 0, left: 0 }, notJudged: [], base }, 'crore')!;
    const sector: PlanLimit = { kind: 'sector', status: 'worse', key: 'snSector', subject: 'Power', band: '0-35%', min: 0, max: 35, now: 12.5, after: 41.25, was: { subject: 'Bank', pct: 36.5 } };
    assert.equal(`${of(sector).said!.lead} ${of(sector).said!.text}`, 'The plan takes one exposure outside its limit: the sector Power goes from 12.50% to 41.25% of the equity (limit 35%; the largest today, Bank, is at 36.50%).');
    assert.equal(of(sector).lines[0]!.beside, 'largest today: Bank, 36.50%');
    assert.equal(of(sector).lines[0]!.result, 'Taken outside by the plan', 'Power itself is inside the limit today (V-292b, F1b)');
    assert.equal(of({ ...sector, now: null }).said!.lead, 'The plan takes one exposure outside its limit:', 'not held today');
    const own = of({ ...sector, now: 35.9 }, { ...sector, kind: 'company', key: 'snStock', subject: 'HDFC Bank', max: 10, band: '0-10%', now: 4, after: 15, was: { subject: 'ICICI Bank', pct: 11 } });
    assert.deepEqual(own.lines.map((l) => [l.key, l.result]), [['snStock', 'Taken outside by the plan'], ['snSector', 'Already broken, further out']]);
    assert.equal(own.said!.lead, 'The plan takes one exposure outside its limit and one already outside still further out:');
    assert.equal(of({ ...sector, now: 36.5, was: undefined } as PlanLimit).said!.lead, 'The plan takes one exposure already outside its limit today still further out:');
    // inside or outside is judged at four decimals of a point, as the count judges it (engine/ips.ts ipsDeviation; review V-292c)
    assert.equal(of({ ...sector, now: 35.00000001 }).lines[0]!.status, 'breaks', 'on the limit today');
    assert.equal(of({ ...sector, now: 35.0001 }).lines[0]!.status, 'worse', 'above it today');
    assert.equal(of({ ...sector, now: 35.9, was: { subject: 'Bank', pct: 35.00000001 } }).said!.text.includes('the largest today'), false);
    const pair: PlanLimit = { kind: 'pair', status: 'closer', key: 'pair', subject: 'Fund A and Fund D', funds: ['Fund A', 'Fund D'], band: null, min: null, max: null, now: null, after: 60 };
    assert.match(of(pair).said!.text, /60\.00% of their weight in common, and no two funds are compared today\.$/);
    const cls: PlanLimit = { kind: 'class', status: 'breaks', key: 'effEq', subject: 'Equity', band: '40-60%', min: 40, max: 60, now: 55, after: 66 };
    assert.match(of(cls).said!.text, /^Equity goes from 55\.00% to 66\.00% of the portfolio \(range 40% to 60%\); a hybrid fund is counted here by its parts\.$/);
    assert.equal(of({ ...cls, status: 'left' }), null);
  });
});

test('CR-0071: the sentence takes no slide more: on Rebalance and Why and on the page after the plan, whatever the number of funds', async () => {
  const d = await deck('banks'), inp = deckInputsOf(d.store.get(), 'compute')!, x = weightedBeforeAfter(inp, inp.scenario!.after), r = rebalancingAnalytics(inp, inp.scenario!.after, 'crore')!, said = breaksIn(d)!.said!;
  const opts = { logo: null, previewMarker: null, measure: cambria }, usual = r.why.slice(0, 3);
  const many = (side: NonNullable<typeof x.after>, n: number) => ({ ...side, a: { ...side.a, funds: Array.from({ length: n }, (_q, i) => ({ ...side.a.funds[i % side.a.funds.length]!, key: `made|${i}`, name: `Synthetic ${i + 1} Flexi Cap`, fund: true })) } });
  for (const n of [8, 14, 18, 22, 24, 26, 28, 29, 30, 34, 45, 62, 90]) {
    const draw = async (ps: typeof usual, id: string) => {
      const post: C54Input = { id: C54_POST_ID, side: many(x.after!, n), before: x.before, unit: 'crore', paragraphs: ps, asOnText: '30 Sep 2026' }, pre: C54Input = { ...post, id: C54_PRE_ID, side: many(x.before, n), before: null, paragraphs: usual };
      return deckOf((p) => renderC54(p, id === C54_POST_ID ? { ...post, pair: pre } : { ...pre, pair: post }, opts));
    };
    for (const id of [C54_POST_ID, C54_PRE_ID]) {
      const a = await draw(usual, id), b = await draw([...usual, said], id);
      assert.ok(b.result.pages <= a.result.pages, `${n} funds, ${id}: ${a.result.pages} slides, with the sentence ${b.result.pages}`);
      if (id === C54_POST_ID) assert.ok(b.inv.slides.some((s) => flat(shapeText(s, `${id} text`)).includes(flat(said.text))), `${n} funds: the sentence is on the page`);
      b.inv.slides.forEach((s) => assert.deepEqual(layoutFindings(s, id), [], `${n} funds, ${id}`));
    }
  }
  const row = r.composition.find((q) => q.level === 'category')!;
  for (const n of [0, 4, 8, 10, 12, 14, 16, 18, 24]) {
    const rows = [...r.composition.slice(0, -1), ...Array.from({ length: n }, (_q, i) => ({ ...row, key: `made|${i}`, label: `Synthetic category ${i + 1}` })), r.composition.at(-1)!];
    const draw = (ps: typeof r.why) => deckOf((p) => renderC55(p, { rows, paragraphs: ps, unit: 'crore', asOnText: '30 Sep 2026' }, opts));
    const a = await draw(r.why), b = await draw([...r.why, said]);
    assert.ok(b.result.pages <= a.result.pages, `${rows.length} rows: ${a.result.pages} slides, with the sentence ${b.result.pages}`);
    assert.ok(b.inv.slides.some((s) => flat(shapeText(s, 'C-55 text')).includes(flat(said.text))));
    b.inv.slides.forEach((s) => assert.deepEqual(layoutFindings(s, 'C-55'), [], `${rows.length} rows`));
  }
  assert.equal(said.id, BREAKS_ID);
});
