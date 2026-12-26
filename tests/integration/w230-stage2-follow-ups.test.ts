// covers: CR-0020 D257 CIO-D6 CIO-F1 CIO-G1 insights stage 2 page texts
// W-230 (review V-207's follow-ups F1 to F5) on the four supporting CIO pages, through the real store on the two parity books
// (synthetic) with the page's reference data served as the built page embeds it, and on small synthetic books. Known answers:
//   F1  the PMS and AIF page's "below the minimum ticket" sentence rests on columns in the first view: on screen and on slide
//       C-49 the table's first seven columns carry the line, its value, the minimum ticket and whether it is under it; the
//       lines marked under the ticket add to the money and the count the sentence prints;
//   F2  the tracking table's peer status names the period that could not be read: a fund beyond its peers over one year with
//       no three-year reading says "beyond them over one year (16 read); three years not read (0)" (sweep-1's Bajaj Finserv
//       Nifty Next 50 Index), never "too few of them to say"; with them over one period alike; the four states unchanged;
//   F3  with no Expense Ratio file the status gives the fee as the reason, on screen, on the slide and in the sheet;
//   F4  every scope of both books gives the four pages (a positive CIO-F1 among the supporting findings included), so the
//       store's catch cannot hide a fault; the workbook's four sheets carry no "could not be drawn" note; a fault is recorded;
//   F5  the cost chart (C-47) prints "basis points" in full and one unit of money for every bar and its axis.
// Each test fails on the code before W-230 and passes after.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const REPO = path.resolve(import.meta.dirname, '..', '..');
const FILES: Record<string, string> = { HYBRID_ROWS: 'data/refdata/vendor-rows/HYBRID_NEGATIVE_ROWS.json', RATING_MAP: 'data/owner/rating-map.json' };
const blockText = (id: string): string | null => {
  const n = id.replace(/^refdata-/, '');
  const p = path.join(REPO, FILES[n] ?? path.join('data', 'refdata', `${n}.json`));
  return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null;
};
(globalThis as { document?: unknown }).document = { getElementById: (id: string) => { const t = blockText(id); return t === null ? null : { textContent: t }; } };
// read the embedded blocks now, before another module sets its own document (the store memoises them)
const { readBlock } = await import('../../app/src/data/refdata.ts');
for (const n of ['MF_ER_TABLE', 'FUND_MGR', 'FUND_MGR_META', 'STOCK_RET', 'MF_RISK', 'MF_BENCHMARKS', 'MF_PERF', 'VINTAGE'] as const) assert.ok(readBlock(n), `${n} served`);
const { performanceSourcesFrom } = await import('../../app/src/data/performance-sources.ts');
assert.ok(performanceSourcesFrom().BENCH, 'the index returns table served');

const { cioStage2OfState, cioStateOf, createStore, pageCioRefs } = await import('../../app/src/ui/store.ts');
const { cioStage2PageVM, s2DeckPage, STAGE2_IDS } = await import('../../app/src/views/cio-stage2-vm.ts');
const { cioStage2Sheets, cioStage2Sheet } = await import('../../app/src/exports/xlsx/sheets/cio-stage2.ts');
const { renderC46 } = await import('../../app/src/exports/pptx/components/C-46-cio-reading.ts');
const { cambria } = await import('../../app/src/exports/pptx/measure.ts');
const { lintText } = await import('../../app/src/exports/pptx/text-lint.ts');
const { deckOf, MARKER } = await import('../exports/pptx/sheet-deck.ts');
const { trackingTable } = await import('../../app/src/insights/pages-stage2-tables.ts');
const { book } = await import('../helpers/insight-facts.ts');
const { withStage2Facts } = await import('../helpers/insight-stage2.ts');
const { NO_CIO } = await import('../../app/src/views/cio-pages-vm.ts');
const { nodeWiring } = await import('../helpers/node-wiring.ts');
const { memoryPrefs } = await import('../helpers/sample-review.ts');
const { bookById } = await import('../parity/both-books.ts');
import type { FundSpec } from '../helpers/insight-facts.ts';
import type { PortfolioFacts } from '../../app/src/insights/facts.ts';

type Store = ReturnType<typeof createStore>;
type Bundle = Exclude<ReturnType<typeof cioStage2OfState>, null | undefined | { why: string }>;
function storeOf(id: string): Store {
  const b = bookById(id as never);
  const store = createStore({ wiring: nodeWiring(), prefs: memoryPrefs().prefs, logos: [] });
  store.dispatch({ type: 'file-picked', fileName: `${id}.xlsx`, bytes: b.base });
  store.dispatch({ type: 'accept' }); store.dispatch({ type: 'ips-profile', profile: 1 }); /* Balanced, chosen (CR-0037: none is assumed) */
  store.dispatch({ type: 'as-on', day: b.asOn.day });
  if (b.irr) { store.dispatch({ type: 'irr-picked', fileName: `${id}-irr.xlsx`, bytes: b.irr }); store.dispatch({ type: 'irr-accept' }); }
  return store;
}
const scopesOf = (store: Store): string[] => ['family', ...store.get().lookthrough.result!.scopes.map((s) => s.basis.key).filter((k) => k !== 'family')];
function bundleAt(store: Store, scope: string, refs = pageCioRefs()): Bundle {
  store.dispatch({ type: 'scope-picked', key: scope });
  const r = cioStage2OfState(store.get(), refs);
  assert.ok(r && !('why' in r), `${scope}: no stage-2 pages: ${JSON.stringify(r)}`);
  return r as Bundle;
}
const clean = (t: string): boolean => lintText([{ text: t, context: 'text' }]).length === 0;
const OPTS = { logo: null, measure: cambria, previewMarker: MARKER, scopeLabel: 'Family', asOnText: '30 Nov 2026' };
const STORES = { 'family-a': storeOf('family-a'), 'sweep-1': storeOf('sweep-1') } as const;
const crOf = (s: string): number => { const m = /^Rs ([\d,.]+) (Cr|lakh)$/.exec(s.trim()); assert.ok(m, s); return Number(m[1]!.replace(/,/g, '')) / (m[2] === 'lakh' ? 100 : 1); };
const WORD_N: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9 };

describe('F1: the minimum ticket and the lines under it are in the first view, on screen and on slide C-49', () => {
  test('both books, every scope: the sentence\'s count and money are the lines the visible columns mark under the ticket', async () => {
    let sentences = 0;
    for (const [id, store] of Object.entries(STORES)) {
      for (const scope of scopesOf(store)) {
        const vm = cioStage2PageVM(bundleAt(store, scope), 'alternates', cioStateOf(store.get()));
        const t = vm.tables.find((x) => x.id === 'alternates.lines');
        if (!t) continue;
        const seen = t.keys.slice(0, t.visible);
        for (const k of ['line', 'value', 'ticket', 'under']) assert.ok(seen.includes(k), `${id} ${scope}: ${k} in the first view (${seen.join(',')})`);
        const at = (k: string) => t.keys.indexOf(k);
        const under = t.rows.filter((r) => r.kind === 'row' && r.cells[at('under')]!.text === 'yes');
        for (const it of vm.sections.flatMap((s) => s.items)) {
          const m = /(\w+) of them, (Rs [\d,.]+ (?:Cr|lakh)), (?:are|is) below the minimum ticket/.exec(it.text);
          if (!m) continue;
          sentences++;
          assert.equal(under.length, WORD_N[m[1]!.toLowerCase()] ?? Number(m[1]), `${id} ${scope}: the count`);
          const sum = under.reduce((s, r) => s + Number(r.cells[at('value')]!.text.replace(/,/g, '')), 0);
          assert.ok(Math.abs(sum - crOf(m[2]!)) < 0.006, `${id} ${scope}: ${sum} against ${m[2]}`);
          // the slide prints the same columns: the ticket and "under" beside each line
          const page = s2DeckPage(vm, clean)!;
          const { inv } = await deckOf((p) => renderC46(p, 'C-49', page, OPTS));
          const tb = inv.slides.flatMap((s) => s.tables.filter((x) => x.name === 'C-49 alternates.lines table'));
          assert.ok(tb.length > 0);
          const head = tb[0]!.rows[0]!.cells.map((c) => c.text);
          assert.ok(head.includes('Minimum ticket (Rs Cr)') && head.includes('Under the ticket (yes or no)'), head.join(' | '));
          const body = tb.flatMap((g) => g.rows.slice(1));
          for (const r of under) assert.ok(body.some((b) => b.cells[0]!.text === r.cells[0]!.text && b.cells[head.indexOf('Under the ticket (yes or no)')]!.text === 'yes'), r.cells[0]!.text);
        }
      }
    }
    assert.ok(sentences > 0, 'at least one scope prints the ticket sentence');
  });
});

// ------------------------------------------------------------------------------------------------- F2 and F3 (tracking)

const IX: Array<[string, number | null, number | null]> = [['NIFTY 50 - TRI', 10.0, 12.0], ['Nifty Smallcap 250 - TRI', 10.0, 12.0], ['Nifty Midcap 150 - TRI', 10.0, 12.0], ['Nifty Bank - TRI', 10.0, 12.0]];
const fundS = (key: string, cr: number, r1y: number, r3y: number | null, ter: [number | null, number | null] = [50, 20]): FundSpec => ({ key, cr, cat: 'Index Funds', passive: true, ter, perf: { bench: null, r1y, r3y } });
type Peer = [string, 'regular' | 'direct', number | null, number | null, number | null];
const bookOf = (funds: FundSpec[], peers: Peer[]): PortfolioFacts => withStage2Facts(book([...funds, { key: 'Active', cr: 100 - funds.reduce((t, f) => t + f.cr, 0), cat: 'Flexi Cap' }]), { indexReturns: { indexes: IX, peers } });
const peersOf = (index: string, n: number, r1y: number | null, r3y: number | null, ter: number): Peer[] => Array.from({ length: n }, (_, i): Peer => [`P${i} ${index} Index Fund-Reg(G)`, 'regular', r1y, r3y, ter]);
const statusOf = (f: PortfolioFacts, name: string): unknown => trackingTable(f)!.rows.find((r) => JSON.stringify(r.cells.fund) === JSON.stringify({ t: name }))!.cells.peers;

describe('F2: the peer status names the period that could not be read', () => {
  // every fund: 9.0 and 10.8 against an index of 10.0 and 12.0, a fee of 50: 50 and 70 basis points beyond its fee
  test('one period read: beyond or with them over it, the other named as not read, with the counts', () => {
    // UTI: four peers with a one-year figure only, gap 10 (9.7, fee 20): beyond by 40 over one year; three years not read
    // SBI: three peers with a three-year figure only, gap 70 (10.9, fee 40): with them over three years; one year not read
    // ICICI: three one-year peers at gap 50 and two three-year peers: with them over one year; three years not read (2)
    const f = bookOf([fundS('UTI Nifty 50 Index', 5, 9.0, 10.8), fundS('SBI Nifty Smallcap 250 Index', 5, 9.0, 10.8), fundS('ICICI Nifty Midcap 150 Index', 4, 9.0, 10.8)],
      [...peersOf('Nifty 50', 4, 9.7, null, 20), ...peersOf('Nifty Smallcap 250', 3, null, 10.9, 40), ...peersOf('Nifty Midcap 150', 3, 9.1, null, 40), ...peersOf('Nifty Midcap 150', 2, null, 10.9, 40).map((p): Peer => [`Q${p[0]}`, p[1], p[2], p[3], p[4]])]);
    assert.deepEqual(statusOf(f, 'UTI Nifty 50 Index'), { t: 'beyond them over one year (4 read); three years not read (0)' });
    assert.deepEqual(statusOf(f, 'SBI Nifty Smallcap 250 Index'), { t: 'with them over three years (3 read); one year not read (0)' });
    assert.deepEqual(statusOf(f, 'ICICI Nifty Midcap 150 Index'), { t: 'with them over one year (3 read); three years not read (2)' });
  });
  test('neither period read: still "too few of them to say"; both read: the three states unchanged', () => {
    const f = bookOf([fundS('UTI Nifty 50 Index', 5, 9.0, 10.8), fundS('SBI Nifty Smallcap 250 Index', 5, 9.0, 10.8), fundS('ICICI Nifty Midcap 150 Index', 4, 9.0, 10.8), fundS('HDFC Nifty Bank Index', 3, 9.0, 10.8)],
      [...peersOf('Nifty 50', 3, 9.7, 11.7, 20), ...peersOf('Nifty Smallcap 250', 3, 9.1, 10.9, 40), ...peersOf('Nifty Midcap 150', 3, 9.1, 11.7, 40), ...peersOf('Nifty Bank', 2, 9.7, 11.7, 20)]);
    assert.deepEqual(statusOf(f, 'UTI Nifty 50 Index'), { t: 'beyond them on both periods (3 read over one year, 3 over three)' });
    assert.deepEqual(statusOf(f, 'SBI Nifty Smallcap 250 Index'), { t: 'with them on both periods (3 read over one year, 3 over three)' });
    assert.deepEqual(statusOf(f, 'ICICI Nifty Midcap 150 Index'), { t: 'beyond them over three years only (3 read over one year, 3 over three)' });
    assert.deepEqual(statusOf(f, 'HDFC Nifty Bank Index'), { t: 'too few of them to say (2 read over one year, 2 over three)' });
  });
  test('sweep-1, family scope, through the store: Bajaj Finserv Nifty Next 50 Index reads beyond them over one year', () => {
    const store = STORES['sweep-1'];
    const t = cioStage2PageVM(bundleAt(store, 'family'), 'quality').tables.find((x) => x.id === 'quality.tracking')!;
    const row = t.rows.find((r) => r.cells[0]!.text === 'Bajaj Finserv Nifty Next 50 Index')!;
    assert.equal(row.cells[t.keys.indexOf('peers')]!.text, 'beyond them over one year (16 read); three years not read (0)');
    for (const r of t.rows) assert.doesNotMatch(r.cells[t.keys.indexOf('peers')]?.text ?? '', /too few of them to say \((?:(?:[3-9]|\d\d+) read over one year|\d+ read over one year, (?:[3-9]|\d\d+) over three)/);
  });
});

const NO_FEE = 'Own expense ratio not on file, so the gap beyond its fee cannot be read'; // W-240: the reason alone, after "Not read"
describe('F3: with no Expense Ratio file the status gives the fee as the reason', () => {
  test('synthetic: a fund with no fee and no three-year return says the fee, not the return', () => {
    const f = bookOf([fundS('UTI Nifty 50 Index', 5, 9.0, null, [null, null])], peersOf('Nifty 50', 3, 9.7, 11.7, 20));
    const c = statusOf(f, 'UTI Nifty 50 Index') as { gap: string };
    assert.equal(c.gap, NO_FEE[0]!.toLowerCase() + NO_FEE.slice(1));
  });
  test('sweep-1 with no Expense Ratio file: the screen, the slide and the sheet give the fee as the reason', async () => {
    const store = STORES['sweep-1'];
    const refs = { ...pageCioRefs(), erTable: null as never };
    const b = bundleAt(store, 'family', refs);
    const vm = cioStage2PageVM(b, 'quality');
    const t = vm.tables.find((x) => x.id === 'quality.tracking')!;
    const row = t.rows.find((r) => r.cells[0]!.text === 'Bajaj Finserv Nifty Next 50 Index')!;
    const cell = row.cells[t.keys.indexOf('peers')]!;
    assert.equal(cell.title, NO_FEE);
    assert.ok(t.notes.some((n) => n.code === cell.code && n.text === NO_FEE));
    assert.ok(!t.notes.some((n) => /^Not read against the other funds of its index: fund return/.test(n.text)), 'no fund-return reason for the status');
    const page = s2DeckPage(vm, clean)!;
    const { inv } = await deckOf((p) => renderC46(p, 'C-46', page, OPTS));
    assert.ok(inv.slides.some((s) => s.shapes.some((o) => o.name === 'C-46 quality.tracking reasons' && o.text.includes(NO_FEE))), 'the slide');
    const sheet = cioStage2Sheet(b, NO_CIO, 'quality', 'Family');
    assert.ok(JSON.stringify(sheet.rows).includes(`] ${NO_FEE[0]!.toLowerCase()}${NO_FEE.slice(1)}`), 'the sheet: the reason row');
  });
});

describe('F4: every scope gives the four pages; the catch cannot hide a fault', () => {
  test('both books, every scope (a positive CIO-F1 among the findings): pages, never "could not be drawn"; the sheets alike', () => {
    let positiveF1 = 0;
    for (const [id, store] of Object.entries(STORES)) {
      for (const scope of scopesOf(store)) {
        store.dispatch({ type: 'scope-picked', key: scope });
        const r = cioStage2OfState(store.get());
        assert.ok(r && !('why' in r), `${id} ${scope}: ${JSON.stringify(r)}`);
        const b = r as Bundle;
        if (b.pool.some((f) => f.testId === 'CIO-F1' && !(f.figures as { issuer?: unknown }).issuer)) positiveF1++;
        for (const p of STAGE2_IDS) assert.ok(cioStage2PageVM(b, p).sections.length > 0, `${id} ${scope} ${p}`);
        const sheets = cioStage2Sheets(r, cioStateOf(store.get()), scope);
        assert.equal(sheets.length, 4);
        for (const sh of sheets) assert.ok(!JSON.stringify(sh.rows).includes('could not be drawn'), `${id} ${scope} ${sh.name}`);
      }
    }
    assert.ok(positiveF1 > 0, 'a positive CIO-F1 (no issuer above the limit) is among the findings of some scope');
  });
  test('a fault in the pages is recorded beside the visible note, not swallowed', () => {
    const store = STORES['family-a'];
    store.dispatch({ type: 'scope-picked', key: 'family' });
    // the tax choices are read only inside the pages' inputs (the tax lots of the IRR file): a fault planted there
    const planted = new Proxy({}, { get() { throw new Error('a planted fault'); } });
    const r = cioStage2OfState({ ...store.get(), tax: planted as never });
    assert.ok(r && 'why' in r, JSON.stringify(r));
    assert.equal(r.why, 'The supporting CIO pages could not be drawn for this review.');
    assert.match((r as { fault?: string }).fault ?? '', /a planted fault/);
  });
});

describe('F5: the cost chart prints "basis points" in full and one unit of money', () => {
  test('both books, every scope: each bar\'s fee in the axis\'s one unit, its ratio in basis points; the slide alike', async () => {
    let charts = 0;
    for (const [id, store] of Object.entries(STORES)) {
      for (const scope of scopesOf(store)) {
        const vm = cioStage2PageVM(bundleAt(store, scope), 'cost', cioStateOf(store.get()));
        const c = vm.charts.find((x) => x.id === 'cost.fees');
        if (!c) continue;
        charts++;
        const unit = /\((Rs lakh|Rs Cr|Rs)\)/.exec(c.y)?.[1];
        assert.ok(unit, c.y);
        assert.doesNotMatch(c.y, /\bbp\b/);
        for (const bar of c.bars) {
          assert.match(bar.text, /^Rs [\d,.]+( lakh| Cr)?, [\d,]+ basis points$/, `${id} ${scope}: ${bar.text}`);
          const u = / lakh,/.test(bar.text) ? 'Rs lakh' : / Cr,/.test(bar.text) ? 'Rs Cr' : 'Rs';
          assert.equal(u, unit, `${id} ${scope}: ${bar.text} against the axis ${c.y}`);
        }
        const page = s2DeckPage(vm, clean);
        if (!page) continue;
        const { inv } = await deckOf((p) => renderC46(p, 'C-47', page, OPTS));
        for (const s of inv.slides) for (const o of s.shapes.filter((x) => x.hasText)) assert.doesNotMatch(o.text, /\d bp\b|\bbp\b/, o.text.slice(0, 80));
      }
    }
    assert.ok(charts > 0);
  });
});
