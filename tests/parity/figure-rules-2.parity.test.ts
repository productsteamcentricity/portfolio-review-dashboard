// covers: E-23 E-29 E-30 E-33 E-35 E-39 E-40 E-57 E-92
// CR-0036 round 2: the rules that stand behind a figure, compared rule by rule on every scheme of the reference data, then on
// what the two dashboards print for the second seeded book (tests/fixtures/deck-data-book-2.ts).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { categoryBenchmarks, universeOf, type MfRiskTable } from '../../app/src/engine/mf-analysis.ts';
import { erLookup, heldPlanOf, planRatios, type ErTable } from '../../app/src/engine/cost.ts';
import { isIndexFund, ownIndexKey } from '../../app/src/engine/returns/own-index.ts';
import { activePeers, riskOnFile } from '../../app/src/engine/risk-on-file.ts';
import { deckDataBook } from '../fixtures/deck-data-book.ts';
import { secondInput } from '../fixtures/deck-data-book-2.ts';
import { bookBytes, loadLegacyHost } from '../fixtures/make-books.ts';
import { loadSheetJS } from '../helpers/sheetjs.ts';
import { liveAia, liveRanks, newAia } from '../helpers/ai-analyst.ts';
import { bookLines, deckLines } from '../helpers/metric-statements.ts';
import { bookById } from './both-books.ts';
import { runLive, type BookInput, type LiveRun } from './both-live.ts';
import { runNew, type NewRun } from './both-new.ts';

const json = <T>(f: string): T => JSON.parse(readFileSync(new URL(`../../data/refdata/${f}.json`, import.meta.url), 'utf8')) as T;
const PERF = json<Record<string, { sheet?: string }>>('MF_PERF');
const RISK = json<MfRiskTable>('MF_RISK');
const BENCH = json<Record<string, { name?: string }>>('BENCH_RET');
const ER = json<ErTable>('MF_ER_TABLE');
const { E } = loadLegacyHost();

type Both = { live: LiveRun; new: NewRun; deck: Record<'live' | 'new', string[]>; book: Record<'live' | 'new', string[]> };
const cache = new Map<string, Promise<Both>>();
const both = (id: string, input: () => BookInput): Promise<Both> => {
  if (!cache.has(id)) cache.set(id, (async () => {
    const l = await runLive(input()), n = await runNew(input());
    const deck = async (b: Uint8Array): Promise<string[]> => (await deckLines(b)).map((x) => x.text);
    const book = (b: Uint8Array): string[] => bookLines(b).map((x) => `${x.place}: ${x.text}`);
    return { live: l, new: n, deck: { live: await deck(l.deck), new: await deck(n.deck) }, book: { live: book(l.book), new: book(n.book) } };
  })());
  return cache.get(id)!;
};
const SIDES = ['live', 'new'] as const;
const second = (k: 'base' | 'irr' | 'partial'): Promise<Both> => both(k, () => secondInput(k));
const cells = (t: string): string[] => t.split(' | ').map((c) => c.trim());

describe('a risk record that is not on file (M1)', () => {
  test('the same records, field by field, on both', () => {
    const plain = (x: unknown): unknown => JSON.parse(JSON.stringify(x));
    assert.deepEqual(plain(E.riskOnFile(RISK)), plain(riskOnFile(RISK)));
  });
  test('no record left out lends its figures, and no other fund\'s record answers for its name', () => {
    for (const k of Object.keys(RISK)) if (!(k in riskOnFile(RISK))) assert.equal(E.riskOnFile(RISK)[k], undefined, k);
  });
});

describe('an index fund or ETF is read against its own index (M2)', () => {
  test('every scheme of the performance table: an index fund or not, and which index, alike on both', () => {
    let own = 0, none = 0;
    for (const k of Object.keys(PERF)) {
      const cat = PERF[k]!.sheet ?? null;
      assert.equal(!!E.isIndexFund(cat, k), isIndexFund(cat, k), k);
      if (!isIndexFund(cat, k)) continue;
      const mine = ownIndexKey(k, BENCH), theirs = E.ownIndexOf(k, { BENCH_RET: BENCH }) as { label: string } | null;
      assert.equal(theirs?.label ?? null, mine === null ? null : BENCH[mine]!.name, k);
      if (mine === null) none++; else own++;
    }
    assert.ok(own > 400 && none > 200, `${own} with their own index, ${none} without`);
  });
  test('the two decks and the workbook: each index fund against its own index, and no gap where the index is not on file', async () => {
    const { deck, book } = await second('irr');
    const about = (s: 'live' | 'new', re: RegExp): string[] => deck[s].filter((t) => re.test(t));
    for (const s of SIDES) {
      assert.ok(!about(s, /(?:PSU Bank ETF|Quality 50 Index Fund-Reg\(G\)|LargeMidcap 250 Index Fund\(G\)[^|]{0,14})(?: \dY:)? ?(?:\(|: )?-?[\d.]+% (?:against|vs) Nifty 50(?:0)? - TRI/i).length, s);
      assert.deepEqual(about(s, /HDFC BSE 500 ETF \(-?[\d.]+% vs/), [], `${s}: an index not on file gives no gap`);
    }
    // the slide of these two tables, Fund Quality and Risk, is withdrawn (the owner, 28 Dec 2026, CR-0052); the workbook's sheet keeps them
    assert.deepEqual(about('new', /FUND QUALITY AND RISK/i), []);
    const sheet = book.new.filter((t) => t.startsWith('sheet Fund Quality and Risk: '));
    const of = (re: RegExp): string[] => sheet.filter((t) => re.test(t));
    assert.deepEqual(of(/\| [^|]*(?:PSU Bank ETF|Quality 50 Index|LargeMidcap 250 Index)[^|]* \| [\d.]+ \| [\d.]+ \| [^|]+ \| Nifty 50(?:0)? - TRI \| /i), [], 'no other index');
    assert.equal(of(/\| [^|]*(?:PSU Bank ETF|Quality 50 Index|LargeMidcap 250 Index)[^|]* \| [\d.]+ \| [\d.]+ \| [^|]+ \| (?:NIFTY PSU BANK|NIFTY Midcap150 Quality 50|NIFTY LargeMidcap 250) - TRI \| (?:yes: [^|]+|no) \| /).length, 3, 'the three rows, each with its own');
    // its own index, with a gap over one year and over three; the index of the other is not on file: a note in place of each gap
    assert.equal(of(/\| Kotak Nifty PSU Bank ETF \| 0\.62 \| 13\.88\d+ \| [^|]+ \| NIFTY PSU BANK - TRI \| no \| -?\d[\d.]* \| -?\d[\d.]* \| /).length, 1);
    assert.equal(of(/\| HDFC BSE 500 ETF \| 0\.33 \| 7\.39\d+ \| Index Funds \| [^|]*\| (?:Not read \| ){6}/).length, 1);
    assert.equal(of(/\| HDFC BSE 500 ETF \| 0\.33 \| 7\.39\d+ \| [^|]+ \| BSE 500 \| no \| Not read \| Not read \| /).length, 1);
  });
});

describe('the averages of a category are of its active funds (KI-569, the owner\'s ruling of 26 Dec 2026)', () => {
  test('the same records on both, and the averages the ruling was made on', () => {
    const mine = activePeers(RISK, PERF);
    assert.deepEqual(Object.keys(E.activePeers({ MF_RISK: RISK, MF_PERF: PERF })), Object.keys(mine));
    assert.equal(Object.keys(riskOnFile(RISK)).length - Object.keys(mine).length, 487);
    const u = universeOf(mine, RISK), at = (c: string): string[] => (['alpha', 'sharpe', 'dc'] as const).map((m) => Number(u[c]![m]).toFixed(2));
    assert.deepEqual(at('Mid Cap'), ['1.26', '0.62', '90.56']);
    assert.deepEqual(at('Thematic/Sectoral'), ['1.75', '0.46', '90.61']);
    assert.deepEqual(at('Small Cap'), ['2.79', '0.50', '83.57']);
    assert.deepEqual(at('Value'), ['-0.41', '0.51', '95.41']);
    const before = universeOf(riskOnFile(RISK));
    for (const c of ['Large Cap', 'Focused', 'Multi Cap', 'Contra']) assert.deepEqual(u[c], before[c], c);
    assert.equal(u.Index!.count, 0, 'a category with no active fund has no average');
    assert.equal(u.Index!.sharpe, null);
  });
  test('an index fund by its sheet of the returns table or by a word of its name; so is a fund of funds that holds them (CR-0044: it was none), and no other', () => {
    for (const f of [isIndexFund, E.isIndexFund] as Array<(c: string | null, n: string, s?: unknown) => boolean>) {
      assert.deepEqual([f(null, 'Sample Equal Weight Fund', 'Index'), f(null, 'Sample Nifty 50 ETF'), f('Index Funds', 'Sample 100 Fund'), f(null, 'Sample Gold BeES'), f(null, 'Sample Exchange Traded Scheme'), f(null, 'Sample Nifty 50 ETF FOF')], [true, true, true, true, true, true]);
      assert.deepEqual([f(null, 'Sample Mid Cap Fund', 'Mid Cap'), f(null, 'Sample Multi Asset Omni FOF'), f(null, 'Sample Indexed Growth Fund')], [false, false, false]);
    }
  });
  test('an index fund that is held is not judged against the active funds, on either page or by the AI Analyst', async () => {
    const x = await second('irr');
    const plans = { live: liveAia(secondInput('irr').base, '30 Nov 2026').P, new: newAia(x.new.store, liveRanks()) };
    for (const s of SIDES) {
      const passive = plans[s].recs.filter((r) => /ETF|Index/.test(r.name));
      assert.ok(passive.length >= 3, s);
      for (const r of passive) assert.equal(r.signals.find((g) => g.id === 'risk')!.verdict, 'na', `${s} ${r.name}`);
    }
    const medians = (s: 'live' | 'new'): string[] => [...new Set(plans[s].recs.flatMap((r) => { const e = r.signals.find((g) => g.id === 'risk')!.evidence; return e.sharpePeer == null ? [] : [`${e.cat}: ${e.sharpePeer} ${e.sortinoPeer} ${e.alphaPeer} ${e.sdPeer}`]; }))].sort();
    // the new one also leaves out the ratios of a fund under five years old, so it can quote fewer categories
    assert.deepEqual(medians('new').filter((m) => !medians('live').includes(m)), []);
    assert.ok(medians('new').includes('Mid Cap: 0.63 0.85 1.15 16.3'), medians('new').join('; '));
  });
});

describe('a scheme with only a Direct plan says so (M3)', () => {
  test('the same words on both, and never that every fund shows the Regular plan', async () => {
    const { deck } = await second('irr');
    for (const s of SIDES) {
      assert.ok(deck[s].some((t) => /† 1 scheme has only a Direct plan: the figures are that plan's\.|\* Only a Direct plan \(1 scheme\): the figures are that plan's\./.test(t)), s);
      assert.deepEqual(deck[s].filter((t) => /as for every fund of this table/.test(t)), [], s);
    }
  });
});

describe('a total under 90% cover is NA wherever it is printed (M4)', () => {
  test('the Fund IRR sheet and the client sheet of each dashboard', async () => {
    const { live, new: n, book } = await second('partial');
    const rows = (s: 'live' | 'new', re: RegExp): string[] => book[s].filter((t) => /^sheet Fund IRR:/.test(t) && re.test(t));
    const total = { live: rows('live', /: Total Portfolio \|/), new: rows('new', /: Family \|.*\| Total Portfolio \|/) };
    for (const s of SIDES) assert.equal(total[s].length, 1, s);
    assert.match(total.live[0]!, /\| NA \| NA \| NA$/);
    assert.doesNotMatch(total.new[0]!, /\d+\.\d+/);
    for (const s of SIDES) assert.ok(rows(s, /under 90%/).length > 0, `${s}: the reason stands on the sheet`);
    const node = (live.model.irr as Array<{ label: string; fund: number | null; under?: number }>).find((r) => r.label === 'Total Portfolio')!;
    assert.deepEqual([node.fund, node.under], [null, 1]);
    const scope = n.store.get().irr.returns!.scopes.find((x) => x.scope.kind === 'family')!;
    assert.equal(scope.result.fund.xirr.kind, 'missing', 'the Analytics screen reads this figure');
  });
  test('a client whose holdings all have transactions keeps its figure', async () => {
    const { book } = await second('partial');
    for (const s of SIDES) assert.ok(book[s].some((t) => /^sheet Fund IRR:/.test(t) && /Sample Client B \|/.test(t) && /9\.6[45]/.test(t)), s);
  });
});

describe('every fund category has its line of the one benchmark map (M5)', () => {
  const NO_LINE = /global|gold|silver|multi asset|balanced advantage|dynamic asset|equity savings|solution|children|fund of funds|\bfofs?\b|etfs?\b|debt|bond|liquid|overnight|money market|duration|gilt|credit|floater|floating|arbitrage|hybrid|psu|retirement|income|target|life ?cycle|other|short & mid term|^equity oriented$/i; // the last is the table's list of indexes, not of funds
  test('no equity category of the performance or risk table is without a benchmark, on both', () => {
    const cats = new Set<string>(['Value / Contra Fund', 'Value / Contra', 'Value or Contra Fund']);
    for (const k of Object.keys(PERF)) if (PERF[k]!.sheet) cats.add(PERF[k]!.sheet!);
    for (const k of Object.keys(RISK)) { const c = (RISK[k] as { cat?: string }).cat; if (c) cats.add(c); }
    const without = [...cats].filter((c) => categoryBenchmarks(c).length === 0);
    assert.deepEqual(without.filter((c) => !NO_LINE.test(c)), []);
    assert.deepEqual([...categoryBenchmarks('Value / Contra Fund')], ['Nifty 500 - TRI']);
    for (const c of cats) assert.equal(E.riskBenchmarks(c).length === 0, categoryBenchmarks(c).length === 0, c);
  });
  test('the HSBC Value fund is read, on both', async () => {
    const { deck } = await second('irr');
    for (const s of SIDES) assert.ok(!deck[s].some((t) => /HSBC Value[^|]*\|[^\n]*Insufficient history/.test(t)), s);
  });
});

describe('one lookup of an expense ratio (M6)', () => {
  /* the current page's lookup, by the figure its Cost tab prints: every name of the file without a Regular ratio, held once */
  test('every name without a Regular ratio resolves alike on both, never to another plan or scheme', async () => {
    const names = Object.keys(ER).filter((k) => ER[k]!.r == null);
    const [row] = deckDataBook();
    const rows = names.map((name, i) => ({ ...row!, name, folio: `ERN-${i}`, asset: 'Debt', cat: 'Liquid', amc: 'Sample House' }));
    const l = await runLive({ ...secondInput('base'), id: 'er-names', base: bookBytes(loadSheetJS(), rows) });
    const live = new Map([...(l.html['s-cost'] ?? l.html['cost'] ?? '').matchAll(/data-name="([^"]+)"[^>]*? value="([^"]*)"/g)].map((m) => [decodeURIComponent(m[1]!), m[2]!]));
    const er = erLookup(ER);
    const priced: string[] = [];
    for (const name of names) {
      const r = er.rowFor(name, null)?.r ?? null;
      assert.equal(live.get(name), r === null ? '' : (r * 10000).toFixed(1), name);
      if (r !== null) priced.push(name);
    }
    assert.equal(names.length, 167);
    assert.equal(priced.length, 31);
    assert.equal(er.rowFor('Aditya Birla SL Floating Rate Fund-Ret(G)', 'Aditya Birla SL Floating Interest Rates Fund(G)')!.r, null, 'a retail plan is not the Regular plan of the scheme');
    assert.equal(er.rowFor('HSBC Liquid Fund-Reg(W-IDCW)', null)!.r, ER['HSBC Liquid Fund(G)']!.r, 'another option of the same plan is that plan');
    assert.equal(er.rowFor('A scheme the file does not list', 'HSBC Liquid Fund(G)')!.r, ER['HSBC Liquid Fund(G)']!.r);
  });
  test('a holding named as its Direct plan is priced from its own row, whatever scheme it is matched to, on both', async () => {
    const names = Object.keys(ER).filter((k) => heldPlanOf(k) === 'direct' && (ER[k]!.r ?? ER[k]!.d) !== null).filter((_n, i) => i % 40 === 0);
    assert.ok(names.length > 100, `${names.length} names`);
    const [row] = deckDataBook();
    const rows = names.map((name, i) => ({ ...row!, name, folio: `ERD-${i}`, asset: 'Debt', cat: 'Liquid', amc: 'Sample House' }));
    const l = await runLive({ ...secondInput('base'), id: 'er-direct', base: bookBytes(loadSheetJS(), rows) });
    const live = new Map([...(l.html['s-cost'] ?? l.html['cost'] ?? '').matchAll(/data-name="([^"]+)"[^>]*? value="([^"]*)"/g)].map((m) => [decodeURIComponent(m[1]!), m[2]!]));
    const er = erLookup(ER);
    for (const name of names) {
      const own = ER[name]!.r ?? ER[name]!.d!;
      assert.equal(live.get(name), (own * 10000).toFixed(1), `live: ${name}`);
      for (const key of [null, name, 'HSBC Liquid Fund(G)']) assert.equal(planRatios(er.rowFor(name, key), key).d, own, `new: ${name} matched to ${key}`);
    }
  });
});

describe('the AI Analyst\'s return test (M7)', () => {
  test('exactly 1.00 is not above 1; folios on one side keep their evidence, folios on two sides have none', async () => {
    const { new: n } = await second('base');
    const plans = { live: liveAia(secondInput('base').base, '30 Nov 2026').P, new: newAia(n.store, liveRanks()) };
    for (const s of SIDES) {
      const text = JSON.stringify(plans[s]);
      assert.match(text, /a gap of \+1\.00pp/, s);
      assert.match(text, /Each of its 2 folios has its own XIRR, every one more than 1pp above its own benchmark \(gaps of \+2\.20pp to \+3\.10pp\)/, s);
      assert.doesNotMatch(text, /Each of its 2 folios[^"]*-8\.30pp/, `${s}: folios on two sides give no evidence`);
    }
  });
});

describe('no ratio at all (M8)', () => {
  test('the IPS cost row prints no cost, as the cost slide does, on both', async () => {
    const [row] = deckDataBook();
    const x = await both('no-ratio', () => ({ ...secondInput('base'), id: 'no-ratio', base: bookBytes(loadSheetJS(), [{ ...row!, name: 'Sample Unknown Opportunities Fund', amc: 'Sample House', cat: 'Thematic Fund' }]) }));
    for (const s of SIDES) {
      const ips = x.deck[s].filter((t) => /\| Portfolio Cost \| Portfolio Cost \|/.test(t));
      assert.ok(ips.length > 0, s);
      for (const t of ips) assert.doesNotMatch(cells(t).slice(4).join(' | '), /\d/, `${s}: ${t}`);
      assert.deepEqual(x.deck[s].filter((t) => /costs 0 basis points|\b0(?:\.00)? bps\b/.test(t)), [], s);
    }
  });
});

describe('an index fund or ETF gets no verdict for trailing its own index (D312, D313)', () => {
  const INDEX = /\bETFs?\b|\bIndex\b|BeES/i;
  const every = async (s: (typeof SIDES)[number]): Promise<string[]> => { const x = await second('irr'); return [...x.deck[s], ...x.book[s]]; };
  const named = (t: string): string => /\(e\.g\. (.*?)\)[.;]/.exec(t)?.[1] ?? '';
  test('the SWOT count of holdings behind, and the laggards, of both dashboards: without index funds and ETFs, and they say so', async () => {
    for (const s of SIDES) {
      const all = await every(s);
      const w4 = all.filter((t) => /holdings.* are trailing their benchmark XIRR/.test(t));
      assert.ok(w4.length > 0 && w4.every((t) => /\d+ of \d+ holdings other than index funds and ETFs are trailing/.test(t) && !INDEX.test(named(t))), `${s} ${w4[0]}`);
      assert.ok(all.some((t) => /index fund or ETF is not ranked|index funds or ETFs are not ranked/.test(t)), s);
    }
  });
  test('the line "behind their category benchmark ... a further drag" counts and names active funds only, on both', async () => {
    for (const s of SIDES) {
      const drag = (await every(s)).filter((t) => /category benchmark on .* a further drag on the portfolio/.test(t));
      assert.ok(drag.length > 0 && drag.every((t) => /, \d+ active funds? (?:is|are) behind (?:its|their) category benchmark/.test(t) && !INDEX.test(named(t))), `${s} ${drag[0]}`);
    }
  });
  test('no call for a review of an index fund: the Observations, their sheet and the Review Snapshot of both', async () => {
    for (const s of SIDES) assert.deepEqual((await every(s)).filter((t) => /switch review|continued monitoring/.test(t) && /(?:ETF|Index Fund)[^,;]* lags? on/.test(t)), [], s);
    // the new slide exists and was read
    assert.ok((await second('irr')).deck.new.some((t) => /REVIEW SNAPSHOT/i.test(t)));
  });
  const plans = async (): Promise<Record<(typeof SIDES)[number], ReturnType<typeof liveAia>['P']>> =>
    ({ live: liveAia(secondInput('irr').base, '30 Nov 2026').P, new: newAia((await second('irr')).new.store, liveRanks()) as never });
  test('the AI Analyst: no return vote on an index fund against the median of the Index schemes, and none on its gap, on both', async () => {
    const p = await plans();
    let read = 0;
    for (const s of SIDES) for (const r of p[s].recs) {
      if (!INDEX.test(r.name)) continue;
      const g = r.signals.find((y: { id: string }) => y.id === 'perf')!, e = g.evidence as Record<string, unknown>;
      read++;
      assert.equal(g.verdict, 'na', `${s} ${r.name}`);
      assert.equal(e['3YPeer'], undefined); assert.equal(e['5YPeer'], undefined);
      assert.match(g.text, /its gap is its cost and tracking difference/);
    }
    assert.ok(read > 5, String(read));
  });
  test('the AI Analyst\'s 3Y and 5Y medians: active funds only, without the benchmark rows of the returns table, on both', async () => {
    const p = await plans();
    const sheets = json<Record<string, { sheet?: string; bm?: boolean; r?: Record<string, number | null> }>>('MF_PERF');
    const median = (sheet: string, t: string, rows = false): number => {
      const v = Object.entries(sheets).filter(([k, o]) => o.sheet === sheet && (rows || !o.bm) && !isIndexFund(null, k, sheet) && typeof o.r?.[t] === 'number').map(([, o]) => o.r![t]!).sort((a, b) => a - b), h = v.length >> 1;
      return Math.round((v.length % 2 ? v[h]! : (v[h - 1]! + v[h]!) / 2) * 100) / 100;
    };
    let read = 0, moved = 0;
    for (const s of SIDES) for (const r of p[s].recs) {
      if (INDEX.test(r.name)) continue;
      const e = r.signals.find((y: { id: string }) => y.id === 'perf')!.evidence as Record<string, unknown>;
      for (const t of ['3Y', '5Y']) if (e[`${t}Peer`] !== undefined) {
        read++; if (median(String(e.peerCat), t) !== median(String(e.peerCat), t, true)) moved++;
        assert.equal(e[`${t}Peer`], median(String(e.peerCat), t), `${s} ${r.name} ${t}`);
      }
    }
    assert.ok(read > 8 && moved > 0, `${read} read, ${moved} that a benchmark row would move`);
  });
  test('released money never goes to a holding that Fund Score, Performance and Risk-reward leave unjudged (D316), on both', async () => {
    const S7 = (): BookInput => bookById('sweep-7') as BookInput, s7 = await both('sweep-7', S7);
    const sweep = { live: liveAia(S7().base, '30 Nov 2026').P, new: newAia(s7.new.store, liveRanks()) as never as ReturnType<typeof liveAia>['P'] };
    const second2 = await plans();
    for (const s of SIDES) {
      let kept = 0, topUps = 0;
      for (const P of [sweep[s], second2[s]]) {
        const unjudged = P.recs.filter((r) => r.signals.every((y: { id: string; verdict: string }) => !['score', 'perf', 'risk'].includes(y.id) || y.verdict === 'na'));
        const names = new Set(unjudged.map((r) => r.name));
        for (const r of P.recs) for (const d of r.destinations) if (d.kind === 'Top-Up') { topUps++; assert.ok(!names.has(d.name), `${s}: ${r.name} tops up ${d.name}`); }
        // those the pool would otherwise take: kept, a high composite, room under the cap
        kept += unjudged.filter((r) => r.action === 'Retain' && r.composite! >= 70 && r.wt < 10).length;
        for (const r of unjudged) assert.ok(r.rationale.some((c) => /^It is not scored against active peers: /.test(c.text)), `${s} ${r.name}`);
        for (const r of P.recs) if (!names.has(r.name)) assert.ok(!r.rationale.some((c) => /not scored against active peers/.test(c.text)), `${s} ${r.name}`);
      }
      assert.ok(kept > 0, `${s}: no such holding in the books, ${topUps} top-ups`);
    }
  });
  test('a very high overlap with a fund that no quality signal judges is red only for a fund of its own quality under 50 (D317), on both', async () => {
    const book = async (id: string): Promise<Record<'live' | 'new', Plan>> => {
      const B = (): BookInput => bookById(id) as BookInput, b = await both(id, B);
      return { live: liveAia(B().base, '30 Nov 2026').P, new: newAia(b.new.store, liveRanks()) as never as Plan };
    };
    type Plan = ReturnType<typeof liveAia>['P'];
    const s7 = await book('sweep-7'), s12 = await book('sweep-12'), two = await plans();
    const W: Record<string, number> = { score: 22, perf: 18, risk: 15 }, V: Record<string, number> = { green: 100, amber: 50, red: 0 };
    // the quality score worked again from the three verdicts; null when none of them judges
    const quality = (r: Plan['recs'][number]): number | null => {
      const q = r.signals.filter((y: { id: string; verdict: string }) => W[y.id] && y.verdict !== 'na') as { id: string; verdict: string }[];
      return q.length ? q.reduce((n, y) => n + V[y.verdict]! * W[y.id]!, 0) / q.reduce((n, y) => n + W[y.id]!, 0) : null;
    };
    for (const s of SIDES) {
      const seen = { amber: 0, red: 0, bothJudged: 0 };
      for (const P of [s7[s], s12[s], two[s]]) {
        const byName = new Map(P.recs.map((r) => [r.name, r]));
        for (const r of P.recs) {
          const o = r.signals.find((y: { id: string }) => y.id === 'overlap') as { verdict: string; text: string } | undefined;
          const m = /^Very High overlap of [\d.]+% with (.+?)(, and this is the weaker of the two|, though this is the stronger of the two)?\.$/.exec(o?.text ?? '');
          const other = m && byName.get(m[1]!); if (!o || !m || !other) continue;
          const mine = quality(r), theirs = quality(other);
          if (mine !== null && theirs !== null) { seen.bothJudged++; assert.equal(o.verdict, mine > theirs ? 'amber' : 'red', `${s} ${r.name}`); continue; }
          const want = mine !== null && mine < 50 ? 'red' : 'amber'; seen[want]++;
          assert.equal(o.verdict, want, `${s} ${r.name}: ${o.text}`);
          assert.equal(m[2], undefined, `${s} ${r.name}: a comparison is stated`);
        }
      }
      assert.ok(seen.amber > 0 && seen.red > 0 && seen.bothJudged > 0, `${s}: ${JSON.stringify(seen)}`);
      const act = (P: Plan, n: RegExp): string => P.recs.filter((r) => n.test(r.name)).map((r) => r.action).join();
      assert.equal(act(s12[s], /ESG Integration/), 'Retain', s);           // ahead of its benchmark, overlaps an index fund
      assert.equal(act(s7[s], /^UTI BSE India Sector Leaders/), 'Retain', s); // an ETF under the 10% cap
      assert.equal(act(s7[s], /^Parag Parikh Large Cap/), 'Exit', s);       // its own performance is red
    }
  });
  test('the disclosed cost of the funds: basis points of the value priced, in every place of both', async () => {
    for (const s of SIDES) {
      const all = (await every(s)).flatMap((t) => t.match(/Disclosed fund costs come to about [^•]*? on the funds priced, [\d,]+ basis points of [a-z ]+/g) ?? []);
      assert.ok(all.length > 0, s);
      for (const t of all) assert.match(t, /, 90 basis points of the value priced$/, `${s} ${t}`);
    }
  });
});
