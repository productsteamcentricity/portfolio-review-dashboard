// covers: E-25 E-142 KI-048 KI-100
// CR-0080: with a cash flow (IRR) report loaded, each holding shows the XIRR of its own transactions, on both dashboards.
//   1. One join: the current page's irrNameJoin and the new dashboard's matcherJoin (engine/returns/scope.ts) give every holding
//      of 3,000 generated books, and of the 559 cases of the guarded join, the same instrument, whatever the order.
//   2. The invented book of tools/regression/CR-0080-irr-join.js, read by both dashboards.
//   3. The current page whole: the rows on the screen, the slides, the workbook, the CIO pages and the AI Analyst's advice; the
//      check on the status line only.
//   4. The CIO pages read a holding's figures off its row (insights/legacy-adapter.ts): the figure they read before wherever a
//      fund stands on one row a client; each row's own where it stands on two, and one finding for the fund.
// Every client, distributor and amount is invented.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { matcherJoin } from '../../app/src/engine/returns/scope.ts';
import { applyHoldingReturns, holdingReturnsSource } from '../../app/src/engine/returns/holding-returns.ts';
import { legacyFactsOf } from '../../app/src/insights/legacy-adapter.ts';
import { runInsights } from '../../app/src/insights/index.ts';
import { ymdToDay } from '../../app/src/engine/dates.ts';
import { nodeWiring, reviewOf } from '../helpers/node-wiring.ts';
import { deckLines } from '../helpers/metric-statements.ts';
import { loadLegacyHost } from '../fixtures/make-books.ts';
import { ORDER_BOOKS, joinCases } from '../unit/returns/distinct-fund-cases.ts';
import { bookById } from './both-books.ts';
import { runLive, type BookInput } from './both-live.ts';
import { REFS } from './cio-both.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any -- the live page is untyped JavaScript
const T = createRequire(import.meta.url)('../fixtures/irr-join-book.cjs') as Any;
const host = loadLegacyHost() as Any;
const { P, Q, FUND, DIST } = T as { P: string; Q: string; FUND: Record<string, string>; DIST: Record<string, [string, string]> };
const r2 = (v: number | null | undefined): number | null => (v === null || v === undefined ? null : Math.round(v * 100) / 100);

type Hold = { name: string; amc: string };
const label = (n: string): string => n.replace(/\s+/g, ' ').trim().toLowerCase();
/** The instrument each holding of one client joins, on the current page and on the new dashboard. */
const pageJoin = (hs: readonly Hold[], names: readonly string[]): Array<string | null> => host.E.irrNameJoin(hs, names);
function nextJoin(hs: readonly Hold[], names: readonly string[]): Array<string | null> {
  const H = hs.map((h, i) => ({ id: `h${i}`, clientId: 'C', instrumentName: h.name, amcLabel: h.amc })) as Any, F = names.map((n) => ({ clientId: 'C', instrumentName: n })) as Any;
  const j = matcherJoin(H, F), out: Array<string | null> = hs.map(() => null);
  for (const n of names) for (const id of j('C' as Any, n)) out[Number(String(id).slice(1))] = label(n);
  return out;
}

describe('CR-0080: one join on both dashboards', () => {
  let s = 80;
  const rnd = (): number => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const pick = <X,>(a: readonly X[]): X => a[Math.floor(rnd() * a.length)]!;
  const shuffled = <X,>(a: readonly X[]): X[] => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const k = Math.floor(rnd() * (i + 1)); [b[i], b[k]] = [b[k]!, b[i]!]; } return b; };
  const HOUSES = ['Nilgiri', 'Kaveri Bay', 'Tapti'], SCHEMES = ['Large Cap', 'Large and Mid Cap', 'Mid Cap', 'Flexi Cap', 'Nifty 50 Index', 'Nifty Next 50 Index', 'Corporate Bond', 'Banking and PSU Debt', 'Banking & PSU Debt', 'Gold ETF Fund of Fund', 'Liquid', 'Balanced Advantage'];
  const PLANS = ['Direct Plan', 'Regular Plan', 'Direct', 'Regular', 'Dir', 'Reg', '', ''];
  const OPTIONS = ['Growth', 'Growth', 'Gr', 'Growth Option', 'IDCW', 'IDCW Payout', 'IDCW-P', 'IDCW Reinvestment', 'IDCW-R', 'Dividend', 'Income Distribution cum Capital Withdrawal', 'Bonus', ''];
  const TAILS = ['', '', '', '', '', '(Demat)', 'INF000A01AB2', '(Folio 12345678)', '(formerly Invented Old Name Fund)', '- Direct Plan'];
  const nameOf = (house: string, scheme: string, plan = pick(PLANS), option = pick(OPTIONS)): string => {
    const n = [house, scheme, rnd() < 0.85 ? 'Fund' : '', plan, option, rnd() < 0.2 ? pick(TAILS) : ''].filter(Boolean).join(rnd() < 0.5 ? ' - ' : ' ');
    return rnd() < 0.12 ? n.toUpperCase() : rnd() < 0.08 ? `${n.replace(' ', '  ')} ` : n;
  };
  /** One client: few schemes in many spellings, plans and options, so that names meet; some held twice, some sold. */
  function clientBook(): { hs: Hold[]; names: string[] } {
    const hs: Hold[] = [], names: string[] = [], schemes = Array.from({ length: 1 + Math.floor(rnd() * 3) }, () => [pick(HOUSES), pick(SCHEMES)] as const);
    for (let i = 0, k = 1 + Math.floor(rnd() * 6); i < k; i++) {
      const [house, scheme] = pick(schemes), n = nameOf(house, scheme), amc = rnd() < 0.9 ? `${house} Mutual Fund` : '';
      hs.push({ name: n, amc });
      if (rnd() < 0.15) hs.push({ name: n, amc }); // the same fund on two rows
      if (rnd() < 0.7) names.push(rnd() < 0.5 ? n : nameOf(house, scheme));
    }
    for (let i = 0, k = Math.floor(rnd() * 4); i < k; i++) { const [house, scheme] = pick(schemes); names.push(nameOf(house, scheme)); }
    return { hs, names: [...new Set(names)] };
  }
  /** Each holding's name and AMC with its answer, sorted: a book's answer without its order. */
  const canon = (hs: readonly Hold[], got: ReadonlyArray<string | null>): string => hs.map((h, i) => `${h.name}|${h.amc}=${got[i]}`).sort().join('\n');

  test('3,000 generated books, both ways round: the same instrument for every holding', (t) => {
    let holdings = 0, equal = 0, respelt = 0, none = 0;
    for (let b = 0; b < 3000; b++) {
      const { hs, names } = clientBook(), page = pageJoin(hs, names);
      assert.deepEqual(page, nextJoin(hs, names), JSON.stringify({ hs, names }));
      const hs2 = shuffled(hs);
      assert.equal(canon(hs2, pageJoin(hs2, shuffled(names))), canon(hs, page), `another order: ${JSON.stringify({ hs, names })}`);
      hs.forEach((h, i) => { holdings++; if (page[i] === null) none++; else if (page[i] === label(h.name)) equal++; else respelt++; });
    }
    t.diagnostic(`holdings ${holdings}: equal name ${equal}, another spelling ${respelt}, joined to nothing ${none}`);
    assert.ok(equal > 3000 && respelt > 300 && none > 2000, 'every kind of answer is in the books');
  });

  test('the guarded join\'s own 559 cases and its three order books', () => {
    let n = 0;
    const each = (hold: ReadonlyArray<readonly [name: string, client: string, amc: string | null]>, irr: ReadonlyArray<readonly [name: string, client: string]>, what: string): void => {
      for (const c of new Set(hold.map((h) => h[1]))) {
        const hs = hold.filter((h) => h[1] === c).map((h) => ({ name: h[0], amc: h[2] ?? '' })), names = irr.filter((x) => x[1] === c).map((x) => x[0]);
        assert.deepEqual(pageJoin(hs, names), nextJoin(hs, names), what); n++;
      }
    };
    for (const c of joinCases()) each(c.hold.map(([, name, amc, client]) => [name, client, amc] as const), c.irr, `${c.g} | ${c.id}`);
    ORDER_BOOKS.forEach((b, i) => each(b.h, b.f, `order book ${i}`));
    assert.ok(n >= 562, String(n));
  });
});

/** The invented book as an upload of both files. */
const input = (id: string, b: Any = T.book(), o: Any = undefined): BookInput => ({ id, ...T.files(host.XLSX, b, o), asOn: { text: '30 Nov 2026', day: ymdToDay(2026, 11, 30)! }, family: 'Sample Family' });
const items = (m: Any): string[] => (m.clients as Any[]).flatMap((c) => (c.rows as Any[]).filter((r) => r.level === 'item').map((r) => [c.name, r.label, r.dist, r2(r.xirr), r2(r.bmxirr)].join('|')));

describe('CR-0080: the invented book', () => {
  test('both dashboards: every holding on one row shows the XIRR of its own option, plan and transactions', () => {
    const b = input('irr-join'), w = nodeWiring();
    const wb = host.XLSX.read(b.base, { type: 'array', cellDates: true, cellNF: true }), iw = host.XLSX.read(b.irr, { type: 'array', cellDates: true });
    const irr = host.E.parsers.parseIRR(iw.SheetNames, (n: string) => host.XLSX.utils.sheet_to_json(iw.Sheets[n], { header: 1, raw: true }));
    const live = items(host.E.computeReview(host.E.parseBaseRows(host.E.baseAoa(host.XLSX, wb.Sheets['Base File'])), { ...host.REF, IRR: irr }, { familyName: 'Sample Family', asOnDate: b.asOn.text }));
    const l = w.loadIrrFile!(b.irr!, 'irr-join-irr.xlsx');
    if (!('irr' in l)) throw new Error(l.kind);
    const val = (v: { kind: string; v?: number }): number | null => r2(v.kind === 'value' ? v.v : null);
    const review = applyHoldingReturns(reviewOf(w, { id: b.id, bytes: b.base }, { asOn: b.asOn.day } as never).review, l.irr);
    const next = review.holdings.map((h) => [h.clientLabel, h.instrumentName, h.distributorLabel, val(h.xirr), val(h.bmXirr)].join('|'));
    const own = (rows: string[]): string[] => rows.filter((r) => !r.includes(`|${FUND.mid}|`)).sort();
    assert.deepEqual(own(live), [
      `${P}|${FUND.flexi}|${DIST.alpha![0]}|14|11`, `${P}|${FUND.liquidDirect}|${DIST.alpha![0]}|6.5|6`, `${P}|${FUND.debt}|${DIST.beta![0]}|8|7`,
      `${Q}|${FUND.flexiIdcw}|${DIST.beta![0]}|10|11.5`, `${Q}|${FUND.liquid}|${DIST.beta![0]}|6|6.2`].sort());
    assert.deepEqual(own(next), own(live));
    assert.equal(review.holdings.filter((h) => holdingReturnsSource(h) === 'irr-file').length, 6, 'the Direct plan keeps the base file\'s figure');
  });

  // published funds, so that the page has their analytics and the AI Analyst assesses them; clients and amounts stay invented
  const REAL: Record<string, string> = { [FUND.flexi!]: '360 ONE Flexicap Fund-Reg(G)', [FUND.flexiIdcw!]: '360 ONE Flexicap Fund-Reg(IDCW)', [FUND.mid!]: 'Aditya Birla SL Midcap Fund(G)' };
  const real = (b: Any): Any => { for (const x of [...b.base, ...b.fund, ...b.bench]) x.name = REAL[x.name] ?? x.name; return b; };
  const strings = (book: Uint8Array): string => { const wb = host.XLSX.read(book, { type: 'array' }); return wb.SheetNames.map((n: string) => host.XLSX.utils.sheet_to_csv(wb.Sheets[n])).join('\n'); };

  test('the current page whole: the rows on every output, the check on the status line only', async () => {
    const wrong = real(T.book((p: Any) => { p.flexi.base[0].x = 11.7; }));
    const live = await runLive(input('irr-join-whole', wrong));
    const line = `Check: the XIRR of 1 holding differs from the base file's by more than 1 point: ${REAL[FUND.flexi!]} 14.00% against 11.70%.`;
    assert.ok(live.html.status!.includes(line), live.html.status);
    const deck = (await deckLines(live.deck)).map((x) => x.text), book = strings(live.book);
    const others = Object.entries(live.html).filter(([k]) => k !== 'status').map(([, v]) => v).join('\n');
    for (const [where, text] of [['a slide', deck.join('\n')], ['the workbook', book], ['another part of the screen', others]] as const) assert.ok(!text.includes('differs from the base file'), `the check stands on ${where}`);
    // each row of the fund held through two distributors, with its own figures, on the screen, the client's slide and the client's sheet
    for (const [x, b] of [['18.00%', '12.00%'], ['6.00%', '9.00%']] as const) {
      assert.ok(deck.some((t) => t.includes(REAL[FUND.mid!]!) && t.includes(x) && t.includes(b)), `the client's slide: ${x} against ${b}`);
      assert.ok(live.html['s-holdings']!.includes(x) && live.html['s-holdings']!.includes(b), `the screen: ${x} against ${b}`);
    }
    const rows = book.split('\n').filter((l) => l.trimStart().startsWith(REAL[FUND.mid!]!));
    assert.ok(rows.some((l) => /\b18(\.0+)?\b/.test(l)) && rows.some((l) => /\b6(\.0+)?\b/.test(l)), `the workbook: ${rows.join(' / ')}`);
    assert.ok([deck.join('\n'), live.html['s-holdings']!, book].every((t) => t.includes('the transactions of 1 distributor of a held fund that no row carries are in no row')), 'the note, on all three');
    // the AI Analyst's advice on the fund the client moved to another option of
    const aia = host.E.aiaCompute(live.model, host.REF, {}), rec = (n: string): Any => aia.recs.find((r: Any) => r.name === n || r.name.startsWith(n.replace(/\((G|IDCW)\)$/, '')));
    const perf = (n: string): string => String(rec(n)?.signals.find((x: Any) => x.id === 'perf')?.text);
    assert.match(perf(REAL[FUND.mid!]!), /^Realised XIRR 13\.\d\d% against benchmark 10\.\d\d%/, 'a fund on two rows: their transactions together');
    assert.doesNotMatch(aia.recs.map((r: Any) => r.signals.map((x: Any) => x.text).join(' ')).join(' '), /-10\.00%/, 'never the sold option\'s');
  });

  test('two dates more than 31 days apart: one sentence in place of the check; every figure agreeing: nothing', async () => {
    const far = await runLive(input('irr-join-far', T.book((p: Any) => { p.flexi.base[0].x = 2; }), { shift: 40 }));
    assert.ok(far.html.status!.includes('The XIRRs of the cash flow report (to 9 Jan 2027) are not checked against the base file\'s (to 30 Nov 2026): the two dates are more than 31 days apart.'), far.html.status);
    const same = await runLive(input('irr-join-same'));
    assert.doesNotMatch(same.html.status!, /XIRR/);
    assert.doesNotMatch((await runLive({ ...input('irr-join-none'), irr: null })).html.status!, /XIRR/);
  });
});

describe('CR-0080: the CIO pages read a holding\'s figures off its row', () => {
  const factsOf = (model: Any, asOf: string): Any => legacyFactsOf({ model, scopeKey: 'family', asOf, ref: host.REF, stocks: REFS.stocks!, erTable: REFS.erTable as never } as never);

  test('a fund on one row a client: the figure of the report\'s own instrument line, as before', async (t) => {
    let n = 0;
    for (const id of ['family-a', 'real-names', 'sweep-1', 'sweep-2']) {
      const b = bookById(id), model = (await runLive({ ...b, plan: [] })).model;
      const nodes = new Map<string, Any>();
      let client = '';
      for (const x of model.irr as Any[]) { if (x.level === 1) client = String(x.label).trim().toUpperCase(); else if (x.level === 4) nodes.set(`${client}|${x.label}`, x); }
      const facts = factsOf(model, new Date(b.asOn.day * 864e5).toISOString().slice(0, 10));
      for (const h of facts.holdings as Any[]) {
        const rows = (model.holdings as Any[]).filter((x) => x.name === h.name && x.client === h.client), node = nodes.get(`${String(h.client).trim().toUpperCase()}|${h.name}`);
        if (!node || rows.length !== 1) continue;
        const r = facts.detail.holdings[h.id].returns;
        n++;
        for (const [got, want] of [[r.xirr, node.fund], [r.bmXirr, node.bench]] as const) {
          if (want === null) assert.equal(got.kind, 'missing', `${id}: ${h.name}`); else assert.ok(got.kind === 'value' && Math.abs(got.v - want * 100) < 1e-9, `${id}: ${h.name}`);
        }
      }
    }
    t.diagnostic(`${n} holdings`);
    assert.ok(n > 40, String(n));
  });

  test('a fund on two rows: each row\'s own figures, one finding for the fund, and silence where the transactions give no rate', async () => {
    // P holds the debt fund through two distributors at 14% and 8% against 7%, and the mid cap fund at 8% against 12% and at 6% against 9%;
    // Q's liquid fund was bought on the closing day itself, so its transactions give no rate (its base-file row states 6%)
    const model = (await runLive(input('irr-join-cio', T.book((p: Any) => {
      p.debtAlpha = T.held(P, FUND.debt, 'alpha', 3e7, 14, 7, { fileName: FUND.debtInFile });
      p.midAlpha = T.held(P, FUND.mid, 'alpha', 1.2e7, 8, 12);
      p.liquid.fund.concat(p.liquid.bench).forEach((x: Any) => { x.d = 0; });
    })))).model;
    const facts = factsOf(model, '2026-11-30'), run = runInsights(facts), idOf = (fund: string, dist: string): string => (facts.holdings as Any[]).find((h) => h.name === fund && h.distributor === dist).id;
    const found = (id: string): Any[] => { const r = run.results.find((x) => x.testId === id)!; return r.kind === 'fired' ? r.findings : []; };
    const debtA = idOf(FUND.debt!, DIST.alpha![0]), debtB = idOf(FUND.debt!, DIST.beta![0]), midA = idOf(FUND.mid!, DIST.alpha![0]), midB = idOf(FUND.mid!, DIST.beta![0]);
    // CIO-D5: 14% on a debt fund is to be confirmed; the 8% row is not, and the money is the one row's
    const high = found('CIO-D5').filter((f) => f.figures.code === 'debt-above-yield');
    assert.deepEqual(high.map((f) => [f.subjects, r2(f.affectedValueCr)]), [[[debtA], r2(3 * 1.14 ** 3)]]);
    // CIO-C3: the mid cap fund is one line behind its benchmark, each row with its own gap, its money counted once
    const behind = found('CIO-C3').filter((f) => f.figures.holdings.some((h: Any) => h.id === midA || h.id === midB));
    assert.equal(behind.length, 1, 'one finding for the fund');
    assert.deepEqual(behind[0].figures.holdings.map((h: Any) => [h.id, r2(h.xirr), r2(h.bmXirr), Math.round(h.gapBp)]).sort(), [[midA, 8, 12, 400], [midB, 6, 9, 300]].sort());
    assert.equal(r2(behind[0].affectedValueCr), r2(1.2 * 1.08 ** 3 + 0.8 * 1.06 ** 3));
    // CIO-D4: the debt fund gives most of the gain, one line of two rows; the row to confirm is named, not the fund twice
    const top = found('CIO-D4');
    assert.equal(top.length, 1);
    assert.equal(r2(top[0].figures.top.gainCr), r2(3 * 1.14 ** 3 - 3 + 1.5 * 1.08 ** 3 - 1.5));
    assert.deepEqual(top[0].guards.filter((g: Any) => g.code === 'return-data-to-confirm').map((g: Any) => g.subjects), [[debtA]]);
    assert.ok(debtB !== debtA && !JSON.stringify(high).includes(debtB));
    // no rate: the row is blank, and the pages have none either, not the base file's 6%
    const blank = (model.clients as Any[]).find((c) => c.name === Q).rows.find((r: Any) => r.level === 'item' && r.label === FUND.liquid);
    assert.deepEqual([blank.xirr, blank.bmxirr], [null, null]);
    const q = facts.detail.holdings[(facts.holdings as Any[]).find((h) => h.name === FUND.liquid && h.client === Q).id].returns;
    assert.deepEqual([q.xirr.kind, q.bmXirr.kind], ['missing', 'missing']);
  });
});
