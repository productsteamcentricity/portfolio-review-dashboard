// covers: E-23 E-29 E-30 E-33 E-35 E-39 E-40 E-55 E-57 E-92
// CR-0036, the figure corrections of the owner's brief of 26 Dec 2026: both dashboards hold the same rule, item by item. The
// rules themselves are compared (the cap, the benchmark map) and then what the two decks print on the seeded deck-data books
// (tests/fixtures/deck-data-book.ts): with an IRR file for every holding, with one that leaves a holding out, and with none.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { aboveFundHouseCap, FUND_HOUSE_CAP_PCT, houseShareText } from '../../app/src/config/fund-house-cap.ts';
import { categoryBenchmarks, riskBenchmarks } from '../../app/src/engine/mf-analysis.ts';
import { deckDataBook, deckDataInput } from '../fixtures/deck-data-book.ts';
import { bookBytes, loadLegacyHost } from '../fixtures/make-books.ts';
import { loadSheetJS } from '../helpers/sheetjs.ts';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { deckLines } from '../helpers/metric-statements.ts';
import { runLive } from './both-live.ts';
import { runNew } from './both-new.ts';

const { averages } = createRequire(import.meta.url)('../fixtures/weighted-totals.cjs') as { averages: (rows: unknown[]) => Array<{ x: number; b: number; xc: number; bc: number } | null> };
/** Each client's average from the cells of the base file itself, [XIRR, BMXIRR] and the share of its value: every row of the file counts, also where the page shows one figure calculated for a fund that stands on several. */
function fromTheFile(bytes: Uint8Array): Map<string, Array<[number, number]>> {
  const X = loadSheetJS(), wb = X.read(bytes, { type: 'array' }), rows = X.utils.sheet_to_json(wb.Sheets['Base File'] ?? wb.Sheets[wb.SheetNames[0]!]!, { header: 1, raw: true }) as unknown[][];
  const head = rows[0]!.map((h) => String(h).trim()), col = (re: RegExp): number => { const i = head.findIndex((h) => re.test(h)); assert.ok(i >= 0, `${re} in ${head.join(', ')}`); return i; };
  const who = col(/^client/i), cr = col(/^market value/i), sides = [col(/^xirr/i), col(/^bmxirr/i)], out = new Map<string, Array<[number, number]>>();
  for (const c of new Set(rows.slice(1).map((r) => r[who]).filter((x) => typeof x === 'string') as string[])) {
    const mine = rows.slice(1).filter((r) => r[who] === c), all = mine.reduce((s, r) => s + Number(r[cr]), 0);
    out.set(c, sides.map((k) => { const has = mine.filter((r) => typeof r[k] === 'number'), v = has.reduce((s, r) => s + Number(r[cr]), 0); return [has.reduce((s, r) => s + Number(r[k]) * Number(r[cr]), 0) / v, v / all]; }));
  }
  return out;
}
type Lines = Record<'live' | 'new', string[]>;
type Kind = 'irr' | 'partial' | 'base';
type Lag = { name: string; basis: string; gap: number };
type Run = { lines: Lines; laggards: Lag[]; opened: string[]; averages: string[][] };
const cache = new Map<Kind, Promise<Run>>();
const run = (k: Kind): Promise<Run> => {
  if (!cache.has(k)) cache.set(k, (async () => {
    const l = await runLive(deckDataInput(k)), n = await runNew(deckDataInput(k));
    const text = async (b: Uint8Array): Promise<string[]> => (await deckLines(b)).map((x) => x.text);
    /* the Grand Total of each client as an average of the figures under it, as the slide writes one (CR-0085) */
    const file = k === 'base' ? fromTheFile(deckDataInput(k).base) : null;
    const avg = (l.model.clients as Array<{ name: string; rows: unknown[] }>).map((c) => { const a = averages(c.rows).at(-1)!; return file ? file.get(c.name)! : [[a.x, a.xc], [a.b, a.bc]] as Array<[number, number]>; }).map((a) => a.map(([v, c]) => `${(Math.round(v * 100) / 100).toFixed(2)}% (w)${c < 1 - 1e-9 ? '†' : ''}`));
    return { averages: avg, lines: { live: await text(l.deck), new: await text(n.deck) },
      laggards: l.model.contribLag.laggards, opened: l.model.overlap.funds.filter((_f: string, i: number) => l.model.overlap.open[i]) };
  })());
  return cache.get(k)!;
};
const SIDES = ['live', 'new'] as const;
const every = async (k: Kind, re: RegExp): Promise<Record<'live' | 'new', string[]>> => {
  const { lines } = await run(k);
  const out = Object.fromEntries(SIDES.map((s) => [s, lines[s].filter((t) => re.test(t))])) as Lines;
  for (const s of SIDES) assert.ok(out[s].length > 0, `${s}: no line matches ${re}`);
  return out;
};
const cells = (t: string): string[] => t.split(' | ').map((c) => c.replace(/^⬚ /, '').trim());

describe('CR-0036 item 1: one cap for a fund house', () => {
  const { E } = loadLegacyHost();
  test('20 on both dashboards, judged alike: on the cap is inside, only above it at four decimals is a breach', () => {
    assert.equal(FUND_HOUSE_CAP_PCT, 20);
    assert.equal(E.aiaAmcCap, FUND_HOUSE_CAP_PCT);
    for (const pct of [19.99, 20, 20.00004, 20.00006, 20.004, 20.01, 23.4]) assert.equal(E.houseShareText(pct), houseShareText(pct), String(pct));
    assert.deepEqual([20, 20.00004, 20.00006].map((x) => aboveFundHouseCap(x)), [false, false, true]);
  });
  test('the IPS table and the fund-house slide read it on both', async () => {
    const ips = await every('irr', /Single AMC exposure/);
    for (const s of SIDES) for (const t of ips[s]) assert.ok(cells(t).includes('0-20%') && cells(t).includes('+20.65%'), `${s}: ${t}`);
    for (const s of SIDES) assert.ok(!(await run('irr')).lines[s].some((t) => /\b25(?:\.0+)?% (?:per-AMC |per-house |house )?cap\b/.test(t)), s);
  });
});

describe('CR-0036 items 3 and 4: the peer group and the one benchmark map', () => {
  const { E } = loadLegacyHost();
  const cats = ['Large Cap', 'Large & Mid Cap', 'Mid Cap', 'Small Cap', 'Multi Cap', 'Flexi Cap', 'Focused', 'Value', 'Contra', 'Value / Contra', 'ELSS', 'Dividend Yield', 'Index', 'Thematic', 'Sectoral', 'Equity Linked Savings Scheme'];
  test('the same benchmark for every category on both', () => {
    for (const c of cats) assert.deepEqual([...riskBenchmarks(c)], [...E.riskBenchmarks(c)], c);
    const lm = categoryBenchmarks('Large & Mid Cap')[0]!, mc = categoryBenchmarks('Multi Cap')[0]!;
    assert.match(lm, /^Nifty LargeMidcap 250 - TRI$/i); assert.match(mc, /^Nifty ?500 Multicap 50:25:25 - TRI$/i);
  });
  test('the second table (index overlap only, engine/classify) never names another index than the map', () => {
    const { rows } = JSON.parse(readFileSync(new URL('../../app/src/engine/classify/tables/category-benchmarks.json', import.meta.url), 'utf8')) as { rows: Array<{ category: string; benchmark: string | null }> };
    const norm = (x: string): string => x.toLowerCase().replace(/(?: -)? tri$/, '').replace(/[^a-z0-9]/g, '');
    const checked = rows.filter((r) => typeof r.benchmark === 'string' && categoryBenchmarks(r.category.replace(/ funds?$/i, '')).length > 0);
    assert.deepEqual(checked.filter((r) => norm(r.benchmark!) !== norm(categoryBenchmarks(r.category.replace(/ funds?$/i, ''))[0]!)).map((r) => `${r.category}: ${r.benchmark}`),
      ['Multi Cap Fund: Nifty 500 - TRI'], 'the one row that differs: its category has two rows of two indexes, so the overlap rule reads none (benchmarks.ts)');
    assert.ok(checked.length >= 8, `${checked.length} categories compared`);
  });
  test('a benchmark with no risk figure prints NA in the same cells on both, never another index\'s', async () => {
    // the new slide (CR-0039) says "Benchmark" in its category column and "-" where a benchmark has no such column
    for (const [re, name] of [[/Nifty LargeMidcap 250 - TRI \| (?:— \| —|Benchmark \| - \| -) \| 1\.00/, 'large and mid'], [/Nifty 500 Multicap 50:25:25 - TRI \| (?:— \| —|Benchmark \| - \| -) \| 1\.00/, 'multi']] as const) {
      const x = await every('irr', re);
      for (const s of SIDES) assert.deepEqual(cells(x[s][0]!).slice(1).filter((c) => c !== 'Benchmark').map((c) => (c === '-' ? '—' : c)), ['—', '—', '1.00', 'NA', '—', 'NA', 'NA', '100.00', 'NA'], `${s} ${name}`);
    }
  });
  test('Value funds stand beside the Value funds', async () => {
    // the new slide (CR-0039) prints no average and no count: the fund stands under its own category, and its screen's averages are
    // set against the live page's in metric-consistency.test.ts
    const { lines } = await run('irr');
    assert.ok(lines.new.some((t) => /^HSBC Value Fund-Reg\(G\) \| Value Fund \| /.test(t)));
    const live = lines.live.filter((t) => /RR Category: Value\b/.test(t));
    assert.match(live[0]!, /RR Category: Value · Averaged: 22 active Value funds; 3Y Rolling: 17 · Benchmarks: Nifty 500 - TRI/);
  });
});

describe('CR-0036 item 5: the colours\' legend', () => {
  test('says what each colour means, on both', async () => {
    const { lines } = await run('irr');
    assert.ok(lines.new.some((t) => t.includes('Green: better than the average of the active funds of its category; red: worse (for Beta, SD and Down Cap., lower is better).')), 'the new slide, in its two lines (CR-0039)');
    assert.match(lines.live.find((t) => t.includes("Green: better than the average of the category's active funds"))!, /For Beta, SD and Down Capture lower is better\. Not coloured: a figure that prints the same as the average, and an index fund or ETF, which is read against its own index\./);
  });
});

describe('CR-0036 item 6: the laggards', () => {
  test('the same lines, in the same order, by XIRR less benchmark XIRR where there are cash flows', async () => {
    const want = [['Infosys Ltd.', '-17.61'], ['HSBC Small Cap Fund-Reg(G)', '-11.24'], ['Axis ELSS-Tax Saver Fund-Reg(G)', '-9.15'], ['HSBC Value Fund-Reg(G)', '-6.14'], ['SBI Contra Fund-Reg(G)', '-4.34']];
    const r = await run('irr');
    assert.deepEqual(r.laggards.map((x) => [x.name, x.gap.toFixed(2), x.basis]), want.map((w) => [...w, 'xirr']));
    for (const s of SIDES) for (const [name, gap] of want) {
      assert.ok(r.lines[s].some((t) => t.includes(name!) && t.replace(/−/g, '-').includes(gap!)), `${s}: ${name} ${gap}`);
      assert.ok(!r.lines[s].some((t) => /\b(?:Liquid|Overnight)\b/.test(t) && /\| -\d+\.\d+(?: pp)?$/.test(t.replace(/−/g, '-'))), `${s}: a parked fund is ranked`);
    }
  });
});

describe('CR-0036 item 7: the cost at the plan held', () => {
  test('one figure for the portfolio, on both', async () => {
    const x = await every('irr', /^TOTAL WEIGHTED AVG COST/);
    // CR-0043: the new deck's total row says the figure in whole bps, with its unit; the figure is the live page's
    assert.equal(cells(x.live[0]!).at(-1), '96.57', 'live');
    assert.equal(cells(x.new[0]!).at(-1), '97 bps', 'new');
    const ips = await every('irr', /^Portfolio Cost \| Portfolio Cost|\| Portfolio Cost \|/);
    for (const s of SIDES) assert.ok(ips[s].some((t) => /97 bps/.test(t)), `${s}: ${ips[s].join(' // ')}`);
  });
  test('a book with no ratio on file at all: NA on both, never a cost of nil', async () => {
    const [row] = deckDataBook();
    const book = [{ ...row!, name: 'Sample Unknown Opportunities Fund', amc: 'Sample House', cat: 'Thematic Fund' }];
    const input = { ...deckDataInput('base'), id: 'no-ratio', base: bookBytes(loadSheetJS(), book) };
    const l = await runLive(input), n = await runNew(input);
    for (const [s, deck] of [['live', l.deck], ['new', n.deck]] as const) {
      const t = (await deckLines(deck)).map((x) => x.text).filter((x) => /^TOTAL WEIGHTED AVG COST/.test(x));
      assert.equal(t.length, 1, s);
      assert.equal(cells(t[0]!).at(-1), 'NA', `${s}: ${t[0]}`);
    }
  });
});

describe('CR-0036 item 8: the XIRR of several holdings', () => {
  const grand = async (k: Kind): Promise<Record<'live' | 'new', string[][]>> => {
    const x = await every(k, /^Grand Total \|.*%(?: \(w\)†?)?$/);
    return Object.fromEntries(SIDES.map((s) => [s, [...new Map(x[s].map(cells).filter((c) => c.length === 10).map((c) => [c.join('|'), c.slice(7, 9)])).values()]])) as Record<'live' | 'new', string[][]>;
  };
  test('every holding with cash flows: the Grand Total is their pooled XIRR, the same on both', async () => {
    const g = await grand('irr');
    assert.deepEqual(g.live, g.new);
    for (const c of g.new) for (const v of c) assert.match(v, /^-?\d+\.\d\d%$/);
  });
  /* EXPECTED DIFFERENCE (CR-0085, the owner, 31 Dec 2026): the current dashboard shows the average by market value, marked (w); the new one
     follows in a later piece and is NA until then */
  test('under 90% cover, and with no transactions at all: the average by market value on the current dashboard, NA on the new', async () => {
    for (const k of ['partial', 'base'] as const) {
      const g = await grand(k), avg = (await run(k)).averages;
      assert.equal(g.new.length, avg.length, k);
      assert.deepEqual(g.new[0], ['NA', 'NA'], k);
      if (k === 'base') assert.ok(g.new.every((c) => c[0] === 'NA' && c[1] === 'NA'));
      assert.deepEqual(g.live, g.new.map((c, i) => (c[0] === 'NA' ? avg[i]! : c)), k);
    }
  });
});

describe('CR-0036 item 11: the funds compared in pairs', () => {
  test('the overlap matrix opens with the same funds on both, without the hybrid funds', async () => {
    const { opened, lines } = await run('irr');
    assert.equal(opened.length, 9);
    assert.ok(!opened.some((n) => /Balanced Advantage|Equity Savings/.test(n)), opened.join(', '));
    // CR-0039: C-45 says what the matrix holds, not how many pairs; the count is on the screen (metric-consistency.test.ts)
    assert.ok(lines.new.some((t) => /The Overlap Matrix slide shows the overlap of these equity funds.*; pairs with the 2 hybrid funds are not on it\./.test(t)), 'the new deck says what the matrix holds');
    assert.ok(lines.new.some((t) => /^Highest overlap among the equity funds: .* 2 hybrid funds are not shown\./.test(t)), 'the slide says what it leaves out');
  });
});

describe('CR-0036 items 10 and 12: what the performance and debt slides say', () => {
  test('the Performance slides show the Regular plan and say so, a Direct holding marked', async () => {
    const x = await every('irr', /Held in the Direct plan: the figures shown are the Regular plan's, as for every fund of this table\./);
    for (const s of SIDES) assert.match(x[s][0]!, /Regular [Pp]lan/, s);
  });
  test('the two debt averages name their basis', async () => {
    // the new slide gives the basis in its footnote, beside the figure
    const LABEL = /^Modified duration in years \(debt funds and the debt part of hybrid funds\) \| /;
    const { lines } = await run('irr');
    assert.equal(cells(lines.live.find((t) => LABEL.test(t))!)[1], '2.85');
    assert.ok(lines.new.some((t) => /^2\.85\s+(?:\| )?Avg Modified Duration \(yrs\)/.test(t)), 'the new figure');
    assert.ok(lines.new.some((t) => /^YTM and duration.*, weighted by debt value, .*; the debt of hybrid funds is included\./.test(t)), 'its basis');
  });
});
