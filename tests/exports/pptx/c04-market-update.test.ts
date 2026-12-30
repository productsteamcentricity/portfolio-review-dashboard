// covers: DA-26 E-50 E-137 U-14 BR-3.8 AC-20 CR-0017 E-112
// W-171: the month's Market Update slides in the new app (section 8 and the deck's C-04), the live page's CR-0017 (W-169).
//
// Known answers: every sentence and number below was read from the owner's Dec 2026 pagers deck by an independent reader
// (Python zipfile and ElementTree over the slide and chart XML), as tools/regression/CR-0017-market-update.js gives them; they
// are copied from there, not from the app's code. The 47 checks of CR-0017 that apply to the new app are made here through the
// new app's own functions: the embedded block (data/refdata/MARKET_UPDATE.json, read by readMarketData), the store (edits,
// exclusions), the screen deck (buildScreenDeck with the store's deck input, as ui/wiring.ts builds it) and the deck's XML.
// Not applicable (the new app has no picture upload and no legacy tab): CR-0017 1a, 4a to 4c, 5d, 7a, 7b, 8.
// The deck's chart numbers are read from the chart XML with a reader of this file (not the app's).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { h } from 'preact';
import { REPO } from '../../helpers/sheetjs.ts';
import { createStore, deckInputsOf, type Store } from '../../../app/src/ui/store.ts';
import { buildScreenDeck } from '../../../app/src/exports/pptx/screen-deck.ts';
import { deckPlanOf } from '../../../app/src/views/deck-picker-vm.ts';
import { readMarketData, marketDeckOf, formatMarketValue, formatCode, parseChartNumber, chartDrawing, withValue, withBulletAdded, withBulletRemoved,
  marketSlidesOf, NO_MARKET, MARKET_ALL_EXCLUDED, MARKET_NONE, type MarketData, type MarketDeck, type MarketSlide } from '../../../app/src/views/market-update.ts';
import { pageMarketUpdate } from '../../../app/src/data/market-update-source.ts';
import { blockId } from '../../../app/src/data/refdata.ts';
import { C04_FLOOR_PT, C04_LINE_PAIR, c04Sheets, renderC04 } from '../../../app/src/exports/pptx/components/C-04-market-update.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { pngDataUri } from './sample-vm.ts';
import { nodeWiring, fixtureById } from '../../helpers/node-wiring.ts';
import { memoryPrefs } from '../../helpers/sample-review.ts';
import { acknowledgeAllCatalogue } from '../../helpers/catalogue-ack.ts';
import { loadPptxGenJS } from '../../helpers/pptxgenjs.ts';
import { slideInventory, type Slide } from '../../helpers/slide-inventory.ts';
import { asPrinted, assertContentArea, MARKET_AREA, deckOf, MARKER } from './sheet-deck.ts';
import { loadTsx, render } from '../../helpers/render-tsx.ts';
import { ymdToDay } from '../../../app/src/engine/dates.ts';

const lib = loadPptxGenJS();
const RAW = JSON.parse(fs.readFileSync(path.join(REPO, 'data', 'refdata', 'MARKET_UPDATE.json'), 'utf8')) as unknown;
// The page as the built app has it: the refdata-MARKET_UPDATE block (the other blocks absent, as in every Node test).
(globalThis as unknown as { document: unknown }).document = {
  getElementById: (id: string) => (id === blockId('MARKET_UPDATE') ? { textContent: JSON.stringify(RAW) } : null),
};
const read = readMarketData(RAW);
assert.ok(read && 'data' in read, 'the committed block reads');
const D0: MarketData = read.data;
const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

// ---------------- known answers (the owner's deck, read independently; CR-0017) ----------------
const M = ['Nov-25', 'Dec-25', 'Jan-26', 'Feb-26', 'Mar-26', 'Apr-26', 'May-26', 'Jun-26', 'Jul-26', 'Aug-26', 'Sep-26', 'Oct-26', 'Nov-26'];
const KT: string[][] = [
  ['EQUITY UPDATE', '12 out of 12 sectors ended positively in the month of Nov 2026.', 'Top 3', 'Realty', 'Bank', 'Financial Serv.', ' Bottom 3 ', 'IT', 'Media', 'Metal',
    'Monthly SIP', 'Crore (INR)', '% change from previous month', 'Global Indices Performance', 'Nifty 50'],
  ['EQUITY UPDATE', 'Institutional Activity', 'Inflow  /  Buying', 'Outflow / Selling', 'FIIs turned net buyers in Nov-26'],
  ['DEBT UPDATE', 'G-Sec Yield Curve', 'Residual Maturity in year',
    '10-year bond yield is 7.26% as in Nov 26 & it was 7.41% as in Oct 26.', 'CPI inflation rose to 6.17% in Nov-26 vs 6.09% in Oct-26.',
    'Trade deficit widened to $39.9 Bn in Oct-26 from $30.2 Bn in Sep-26.',
    'Net direct tax collections stood at ₹14.42 lakh crore as on 10 Nov 2026, registering ~11.8% gain year-on-year.',
    'Composite PMI rose to 56.6 in Nov-26 from 56.2 in Oct-26.', 'Net GST collection stood at ₹1.78 lakh crore in Nov 2026 vs ₹2.03 lakh crore in Oct 2026.',
    'Forex reserves fell from $719.75 billion to $700.90 billion, marking a decrease of $18.85 billion or approximately 2.6%',
    'IGST commands lions share by contributing 57% in total GST collection.', '04-Dec-26', '04-Apr-26'],
  ['COMMODITY UPDATE', 'Gold', 'Prices (hundred USD)'],
  ['COMMODITY UPDATE', 'Brent Crude', 'Prices (USD/bbl)'],
  ['OVERALL MARKET UPDATE', 'Equity Outlook', 'Debt Outlook', 'Commodity Outlook',
    'Domestic fundamentals remain encouraging, with the RBI raising its FY27 growth forecast to 7.5% and corporate earnings showing improvement. However, sticky inflation, limited room for further rate cuts and possible pressure on rural consumption remain key risks.',
    'Improving earnings are providing support to market valuations, although opportunities differ across segments. Large caps offer reasonable valuations and better earnings visibility, while the Nifty Next 50 looks relatively attractive. Mid and small caps offer opportunities, but stock selection remains important.',
    'AI-related volatility is likely to remain a feature of global markets as investors question whether the returns from large AI investments can justify current valuations. Even small setbacks or concerns around funding and profitability could trigger sharp corrections, particularly in technology-heavy markets.',
    "Global markets also face headwinds from tighter monetary conditions, persistent inflation and geopolitical uncertainty. Europe offers some diversification from AI-led volatility, although weak growth remains a concern. China's recovery, meanwhile, continues to face challenges from subdued domestic demand and weakness in the property sector.",
    "The RBI's 50 bps December rate hike and retention of its calibrated tightening stance signal that borrowing costs could remain elevated in the medium term. Against this backdrop, the short-to-medium segment offers relatively attractive entry points, as expectations of a higher rate environment are increasingly reflected in yields.\u00a0",
    'Longer-dated bonds may continue to face pressure from elevated global yields and the possibility of higher domestic interest rates over the medium term. However, favorable domestic liquidity conditions and policy measures to attract foreign investment into Indian debt markets could provide some support.\u00a0',
    'Crude Oil: The medium-term outlook remains tilted towards lower prices, supported by an expected supply surplus, weak demand and the possibility of normalization in Gulf shipping. However, geopolitical disruptions and uncertainty over OPEC+ supply discipline could keep volatility elevated.',
    "Crude Oil – India: Lower crude prices would offer relief to India's import bill, but the benefit may be gradual given elevated freight and insurance costs. Continued dependence on West Asian supplies leaves India vulnerable to renewed disruptions.",
    "Gold: Despite correcting 30–31% from its January peak, gold's structural drivers remain intact, supported by sustained central bank purchases, geopolitical uncertainty and shifting global reserve preferences. We remain constructively optimistic, with the correction offering a more favorable entry point.",
    'Silver: Near-term sentiment remains cautious following a sharper correction, with high prices driving solar-sector thrifting and substitution. However, a sixth consecutive annual supply deficit and continued demand from electrification and electronics provide longer-term support.'],
];
const zip = (labels: string[], values: number[]): string[] => labels.map((l, i) => `${l}=${values[i]}`);
const KC: Record<string, Array<[string, string[]]>> = {
  global: [['1 Month', zip(['MSCI India', 'MSCI World Index', 'MSCI Europe', 'MSCI USA', 'MSCI China'], [15.2, -3.2, -2.9, -3, -1.3])],
    ['1 Year', zip(['MSCI India', 'MSCI World Index', 'MSCI Europe', 'MSCI USA', 'MSCI China'], [-1.3, 7, 4.9, 7.9, -20.1])]],
  nifty: [['', zip([...M].reverse(), [13, 2, -6, -1, 2, 1, -2, 7, -11, -1, -3, 0, 2])]],
  sip: [['SIP (Rupee Crore)', zip(['Oct-26', 'Sep-26', 'Aug-26', 'Jul-26', 'Jun-26', 'May-26', 'Apr-26', 'Mar-26', 'Feb-26', 'Jan-26', 'Dec-25', 'Nov-25', 'Oct-25'],
    [32160, 32490, 32297, 31962, 31781, 30954, 31115, 32087, 29845, 31002, 31002, 29445, 29529])]],
  flows: [['FII Net Value ( Rs Thousand Cr.)', zip(M, [-17.5, -34.35, -41.44, -6.64, -122.54, -70.14, -55.96, -49.03, -5.78, -7.53, -44.01, -45.16, 135.88])],
    ['DII Net Value ( Rs Thousand Cr.)', zip(M, [77.08, 79.62, 69.22, 38.42, 142.96, 51.06, 82.67, 85.8, 35.1, 58.27, 76.03, 62.22, -57.76])]],
  debt: [['04-Dec-26', zip(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'], [6.66, 7.05, 7.08, 7.18, 7.23, 7.19, 7.31, 7.44, 7.25, 7.35])],
    ['04-Apr-26', zip(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'], [6.12, 6.39, 6.5, 6.68, 6.81, 6.98, 7.01, 7.04, 6.9, 7])]],
  gold: [['Gold', zip(M, [42.55, 43.57, 48.65, 52.78, 46.72, 46.3, 45.93, 40.39, 41.07, 44.82, 41.57, 38.75, 36.27])]],
  brent: [['Brent Crude', zip(M, [63.18, 60.77, 69.7, 73.09, 107.25, 117.04, 95.89, 73.68, 89.09, 90.36, 97.52, 111.75, 90.26])]],
};
const CHARTS = ['global', 'nifty', 'sip', 'flows', 'debt', 'gold', 'brent'];
const sortS = (a: string[]): string[] => [...a].sort();
const MONTHS = [...M, 'Oct-25'];
const VALUES = Object.values(KC).reduce((t, c) => t + c.reduce((u, s) => u + s[1].length, 0), 0);

/** Every string of a slide but its layout words. */
function strings(o: unknown): string[] {
  const out: string[] = [];
  const walk = (x: unknown): void => {
    if (typeof x === 'string') out.push(x);
    else if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) if (!/^(layout|type|dir|grouping|suffix)$/.test(k)) walk(v);
  };
  walk(o);
  return out;
}
const pageCharts = (D: { slides: MarketSlide[] }) => {
  const [e, f, d, g, b] = D.slides as [Extract<MarketSlide, { layout: 'equity' }>, Extract<MarketSlide, { layout: 'flows' }>, Extract<MarketSlide, { layout: 'debt' }>, Extract<MarketSlide, { layout: 'line' }>, Extract<MarketSlide, { layout: 'line' }>];
  return { global: e.global, nifty: e.nifty, sip: e.sip, flows: f.chart, debt: d.chart, gold: g.chart, brent: b.chart } as Record<string, { cats: string[]; series: Array<{ name: string; values: number[] }> }>;
};

// ---------------- the deck, read back ----------------
const unx = (s: string): string => s.replace(/&#(\d+);/g, (_m, d: string) => String.fromCodePoint(Number(d))).replace(/&#x([0-9a-f]+);/gi, (_m, d: string) => String.fromCodePoint(parseInt(d, 16))).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
const textOf = (xml: string): string[] => (xml.match(/<a:t>[^<]*<\/a:t>/g) ?? []).map((t) => unx(t.slice(5, -6)));
// W-196: the two Recent Market Updates slides follow the six (their known answers: c04-recent-market.test.ts)
const isMarket = (s: Slide): boolean => /<a:t>(EQUITY UPDATE|DEBT UPDATE|COMMODITY UPDATE|OVERALL MARKET UPDATE|RECENT MARKET UPDATES)<\/a:t>/.test(s.xml);
type Ser = { name: string; cats: string[]; vals: number[] };
/** The series of a chart part: name, category texts, cached values (this file's own reader of c:ser). */
function seriesOf(xml: string): Ser[] {
  return (xml.match(/<c:ser>[\s\S]*?<\/c:ser>/g) ?? []).map((ser) => {
    const pts = (s: string): string[] => (s.match(/<c:pt idx="\d+">\s*<c:v>([^<]*)<\/c:v>/g) ?? []).map((p) => unx(/<c:v>([^<]*)</.exec(p)![1]!));
    return {
      name: unx(/<c:tx>[\s\S]*?<c:v>([^<]*)<\/c:v>/.exec(ser)?.[1] ?? ''),
      cats: pts(/<c:cat>[\s\S]*?<\/c:cat>/.exec(ser)?.[0] ?? ''),
      vals: pts(/<c:val>[\s\S]*?<\/c:val>/.exec(ser)?.[0] ?? '').map(Number),
    };
  });
}
const AS_ON = ymdToDay(2026, 9, 30);
function storeOf(): Store {
  const store = createStore({ wiring: nodeWiring(), prefs: memoryPrefs().prefs, logos: [] });
  const f = fixtureById('syn-standard');
  store.dispatch({ type: 'file-picked', fileName: 'syn-standard.xlsx', bytes: f.bytes });
  for (const [k, v] of Object.entries(f.answers ?? {})) store.dispatch({ type: 'answer', field: k as 'xirr', choice: v as never });
  store.dispatch({ type: 'accept' });
  store.dispatch({ type: 'as-on', day: AS_ON });
  acknowledgeAllCatalogue(store);
  return store;
}
async function screenDeck(store: Store, req: Parameters<typeof buildScreenDeck>[1] = { scope: 'full' }) {
  const out = await buildScreenDeck({ ...deckInputsOf(store.get())!, irrReturns: null }, req, { logo: null, now: () => '2026-12-16T00:00:00.000Z' }, lib);
  assert.equal(out.kind, 'deck');
  if (out.kind !== 'deck') throw new Error('no deck');
  const slides = (await slideInventory(out.bytes, lib.JSZip)).slides;
  return { out, slides, market: slides.filter(isMarket) };
}

// ======================================================================================================================

test('1. the embedded block holds every sentence and number of the six slides (CR-0017 1b to 1f)', () => {
  assert.equal(D0.label, 'Dec 2026');
  assert.equal(D0.slides.length, 8, '1b: the six, then the two Recent Market Updates slides (W-196)');
  const page = pageMarketUpdate();
  assert.ok(page && 'data' in page && page.data.slides.length === 8, 'the page reader gives the same eight slides');
  KT.forEach((want, i) => {
    const have = strings(D0.slides[i]).filter((s) => s !== '' && !/^\d+$/.test(s) && !MONTHS.includes(s) && !/^MSCI /.test(s) && !/^(1 Month|1 Year|SIP \(Rupee Crore\)|(FII|DII) Net Value.*)$/.test(s));
    assert.deepEqual(sortS([...new Set(have)]), sortS(want), `1c slide ${i + 1}: every sentence equals the deck's (${want.length})`);
  });
  const pc = pageCharts(D0);
  for (const k of CHARTS) {
    const want = KC[k]!.map((s) => `${s[0]}:${sortS(s[1]).join('|')}`);
    const have = pc[k]!.series.map((s) => `${s.name}:${sortS(zip(pc[k]!.cats, s.values)).join('|')}`);
    assert.deepEqual(have, want, `1d chart ${k}`);
  }
  assert.equal(VALUES, 108, '108 chart values');
  assert.deepEqual([pc.nifty!.cats, pc.flows!.cats], [M, M], '1e');
  assert.equal((D0.slides[2] as Extract<MarketSlide, { layout: 'debt' }>).boxes[0]![1], 'CPI inflation rose to 6.17% in Nov-26 vs 6.09% in Oct-26.', '1f');
});

test('2. the full screen deck builds the six slides natively after the cover, with seven charts and their numbers (CR-0017 2a to 2d)', async () => {
  const store = storeOf();
  const { out, slides, market } = await screenDeck(store);
  assert.deepEqual(out.slideIds.slice(0, 3), ['C-01', 'C-03:market-update', 'C-04'], 'first section after the cover, with its divider');
  assert.equal(slides[1]!.shapes.find((o) => o.name === 'C-03 divider title')?.text, 'Market Update');
  // CR-0065: the two Commodity charts share a slide, and so do the two Recent Market Updates slides: eight slides of the month on six
  assert.equal(market.length, 6, '2a: the six and the two Recent Market Updates slides (W-196), on six deck slides');
  assert.deepEqual(market.map((s) => textOf(s.xml)[0]), ['EQUITY UPDATE', 'EQUITY UPDATE', 'DEBT UPDATE', 'COMMODITY UPDATE', 'OVERALL MARKET UPDATE', 'RECENT MARKET UPDATES']);
  assert.deepEqual(slides.slice(2, 8).map((s) => s.index), market.map((s) => s.index), 'the six slides follow the divider');
  // CR-0035: the ground of the owner's dark slides (institutional activity, gold, crude), #161616, apart from the black bars
  assert.deepEqual(market.map((s) => /<p:bg>[\s\S]*?srgbClr val="([0-9A-F]{6})"/.exec(s.xml)?.[1] ?? null).map((c) => c === '161616'), [false, true, false, true, false, false]);
  const all = market.flatMap((s) => textOf(s.xml));
  const chartWords = new Set(['Global Indices Performance', 'Nifty 50', '04-Dec-26', '04-Apr-26', 'Gold', 'Brent Crude', 'Residual Maturity in year', 'Prices (hundred USD)', 'Prices (USD/bbl)']);
  const missing = KT.flat().map(asPrinted).filter((t) => !all.includes(t) && !all.includes(t.trim()) && !chartWords.has(t));
  assert.deepEqual(missing, [], '2b every sentence is text in the deck');
  const parts = market.flatMap((s) => s.charts);
  assert.equal(parts.length, 7, '2c seven native charts');
  CHARTS.forEach((k, i) => {
    const c = seriesOf(parts[i]!.xml);
    const w = KC[k]!;
    assert.equal(c.length, w.length, `2d ${k} series`);
    w.forEach((s, j) => {
      assert.deepEqual(sortS(zip(c[j]!.cats, c[j]!.vals)), sortS(s[1]), `2d ${k} ${s[0]} numbers`);
      if (s[0] !== '') assert.equal(c[j]!.name, s[0], `2d ${k} series name`);
    });
    assert.ok(parts[i]!.embedding !== null, `2d ${k}: the chart carries its workbook (editable in PowerPoint)`);
  });
  for (const s of market) {
    assertContentArea(s, MARKET_AREA);
    assert.ok(s.xml.includes(MARKER), `slide ${s.index}: the preview marker`);
    assert.equal(s.shapes.filter((o) => o.kind === 'picture').length, 0, 'no picture without a logo');
    for (const o of s.shapes) for (const r of o.runs) assert.ok(r.size === null || r.size >= C04_FLOOR_PT, `${o.name}: ${r.size} pt`);
  }
});

test('CR-0037: every chart and the table of the market slides stand at the client deck\'s measured places (inches, within 0.02)', async () => {
  const { market } = await screenDeck(storeOf());
  // x, y, w, h as measured, slide by slide; the table's height follows its text, so it is held by x, y and width
  // CR-0065: the two Commodity charts stand one above the other on one slide, each as wide as the client deck has it
  const CHARTS = [[[0.21, 1.05, 5.81, 3.68], [6.2, 1.05, 6.98, 2.6], [6.2, 4.3, 6.98, 2.86]], [[1.35, 1.4, 11.8, 5.25]], [[0.16, 3.23, 8.19, 3.9]],
    [[0.9, 1.05, 12.2, 2.97], [0.9, 4.13, 12.2, 2.97]], []];
  const TABLES = [[], [], [], [], [], [[0.1, 1.01, 13.13]]];
  const near = (what: string, have: number[], want: number[]): void => want.forEach((v, i) =>
    assert.ok(Math.abs(have[i]! / 72 - v) <= 0.02, `${what}: ${have.map((x) => (x / 72).toFixed(3)).join(', ')} is not ${want.join(', ')}`));
  const held = (deck: Slide[], C: number[][][], T: number[][][]): void => deck.forEach((s, i) => {
    const charts = s.shapes.filter((o) => o.kind === 'chart');
    const tables = s.shapes.filter((o) => o.kind === 'table');
    const [c, t] = [C[i] ?? [], T[i] ?? []];
    assert.deepEqual([charts.length, tables.length], [c.length, t.length], `market slide ${i + 1}`);
    c.forEach((want, k) => near(`market slide ${i + 1}, chart ${k + 1}`, [charts[k]!.x, charts[k]!.y, charts[k]!.w, charts[k]!.h], want));
    t.forEach((want, k) => near(`market slide ${i + 1}, table ${k + 1}`, [tables[k]!.x, tables[k]!.y, tables[k]!.w], want));
  });
  assert.equal(market.length, 6);
  held(market, CHARTS, TABLES);
  // a slide whose partner is left out in section 8 stands alone, at the client deck's measured place as before
  const store = storeOf();
  store.dispatch({ type: 'market-exclude', index: 4, on: true });
  store.dispatch({ type: 'market-exclude', index: 7, on: true });
  const alone = (await screenDeck(store)).market;
  assert.equal(alone.length, 6);
  held(alone, [...CHARTS.slice(0, 3), [[0.9, 1.05, 12.2, 6.05]], []], TABLES);
});

test('CR-0065: two slides of one title share a deck slide: the two Commodity charts, the two Recent Market Updates slides; Equity Update keeps two', async () => {
  const all = marketDeckOf(D0, NO_MARKET) as MarketDeck;
  assert.deepEqual(c04Sheets(all, cambria), [[0], [1], [2], [3, 4], [5], [6, 7]], 'which of the month\'s slides each deck slide holds');
  const deck = (d: MarketDeck) => deckOf((pptx) => renderC04(pptx, d, { logo: null, previewMarker: MARKER, measure: cambria }));
  const { inv, result } = await deck(all);
  assert.deepEqual([result.pages, inv.slides.length], [6, 6]);
  // Commodity Update: one dark slide, the two charts one above the other, alike in size and as wide as on a slide of their own
  const com = inv.slides[3]!, charts = com.shapes.filter((o) => o.kind === 'chart');
  assert.equal(/<p:bg>[\s\S]*?srgbClr val="([0-9A-F]{6})"/.exec(com.xml)?.[1], '161616');
  assert.equal(charts.length, 2);
  charts.forEach((o, k) => [o.x, o.y, o.w, o.h].forEach((v, i) => assert.ok(Math.abs(v - [C04_LINE_PAIR[k]!.x, C04_LINE_PAIR[k]!.y, C04_LINE_PAIR[k]!.w, C04_LINE_PAIR[k]!.h][i]!) < 0.5, 'chart ' + (k + 1) + ' at its place')));
  assert.ok(charts[0]!.y + charts[0]!.h <= charts[1]!.y + 0.5 && Math.abs(charts[0]!.h - charts[1]!.h) < 0.5 && Math.abs(charts[0]!.w - 12.2 * 72) < 0.5, 'no overlap, one size, the width of a slide of its own');
  assert.deepEqual(com.charts.map((c) => seriesOf(c.xml)[0]!.name), ['Gold', 'Brent Crude'], 'in the month\'s order');
  assert.deepEqual(com.charts.map((c) => seriesOf(c.xml)[0]!.cats.length), [13, 13], 'every month of both');
  // the figures of the charts, the months and the value axis keep their type: 9 pt, as on a slide of their own
  const one = (await deck({ ...all, slides: [all.slides[3]!], numbers: [4] })).inv.slides[0]!.charts[0]!.xml;
  const sizesOf = (xml: string): string[] => [...new Set((xml.match(/\bsz="\d+"/g) ?? []).map((x) => x.slice(4, -1)))].sort();
  for (const c of com.charts) assert.deepEqual(sizesOf(c.xml).filter((z) => z !== '1800'), sizesOf(one).filter((z) => z !== '2400'), 'the same type sizes, the title apart (18 pt beside 24 pt)');
  assert.ok(sizesOf(com.charts[0]!.xml).includes('900'), '9 pt');
  // their labels are moved chart by chart: two names, each once in the deck
  assert.equal(new Set(result.charts.map((c) => c.objectName)).size, result.charts.length);
  assert.deepEqual(result.charts.filter((c) => / of slide [45]$/.test(c.objectName)).map((c) => c.objectName).sort(), ['C-04 chart 1 of slide 4', 'C-04 chart 2 of slide 5']);
  // two charts of two titles, or one of them alone, keep a slide each
  const renamed = { ...all, slides: all.slides.map((s, i) => (i === 4 ? { ...s, title: 'CRUDE OIL UPDATE' } : s)) };
  assert.deepEqual(c04Sheets(renamed, cambria), [[0], [1], [2], [3], [4], [5], [6, 7]], 'another title: a slide of its own');
  assert.deepEqual(c04Sheets({ slides: all.slides.filter((_s, i) => i !== 3) }, cambria), [[0], [1], [2], [3], [4], [5, 6]], 'Gold left out: Brent Crude alone');
  // Equity Update: the charts slide and Institutional Activity are no pair, whatever their texts
  assert.deepEqual(c04Sheets({ slides: all.slides.slice(0, 2) }, cambria), [[0], [1]]);
});

test('3. an edited bullet and an edited number reach the deck; HTML typed stays text (CR-0017 3a to 3e)', async () => {
  const store = storeOf();
  const page = marketSlidesOf(D0, store.get().market);
  let outlook = page[5]!.slide;
  outlook = withValue(outlook, ['sections', 0, 'items', 1], 'W171 edited bullet');
  store.dispatch({ type: 'market-slide', index: 5, slide: outlook });
  const n = parseChartNumber(' 14.5 ', 13);
  assert.deepEqual(n, { ok: true, value: 14.5 });
  store.dispatch({ type: 'market-slide', index: 0, slide: withValue(page[0]!.slide, ['nifty', 'series', 0, 'values', 12], 14.5) });
  const evil = '<b>bold?</b> & "quoted" <script>alert(1)</script>';
  store.dispatch({ type: 'market-slide', index: 2, slide: withValue(page[2]!.slide, ['notes', 0], evil) });
  const { market } = await screenDeck(store);
  const t = market.flatMap((s) => textOf(s.xml));
  assert.ok(t.includes('W171 edited bullet') && !t.includes(KT[5]![5]!), '3a the edited bullet replaces the old one');
  const nifty = seriesOf(market[0]!.charts[1]!.xml)[0]!;
  assert.equal(nifty.vals[nifty.cats.indexOf('Nov-26')], 14.5, '3b Nifty 50, Nov-26 = 14.5 in the native chart');
  const xml = market.map((s) => s.xml).join('');
  assert.ok(xml.includes('&lt;b&gt;bold?&lt;/b&gt; &amp;') && !xml.includes('<script>') && !xml.includes('<b>'), '3c HTML is text in the deck');
  assert.ok(t.includes(evil));
  // 3d: on screen, a slide with HTML in its title, note and a chart label renders that HTML as text, never as an element
  const mod = await loadTsx(path.join(REPO, 'app', 'src', 'ui', 'sections', 's8-market-updates.tsx'));
  const Card = mod['SlideCard'] as (p: unknown) => unknown;
  const bad = copy(D0.slides[2]!) as Extract<MarketSlide, { layout: 'debt' }>;
  bad.notes[0] = '<img src=x onerror=alert(1)>';
  bad.title = '<script>alert(1)</script>';
  bad.chart.cats[0] = '"><b>x</b>';
  const noop = () => undefined;
  const r = render(h(Card as never, { v: { index: 2, slide: bad, edited: true, excluded: false }, count: 6, logo: null, edit: { set: noop, add: noop, remove: noop, say: noop }, store: { dispatch: noop }, say: noop } as never));
  assert.ok(!r.elements.some((e) => /^(script|img|b)(\.|$| )/.test(e)), '3d no element made from typed text');
  assert.ok(r.text.includes('"><b>x</b>'), '3d the chart label is drawn as its text');
  // 3e: the screen labels numbers as the deck does
  assert.deepEqual([formatMarketValue(-17.5, { dp: 2, thou: true, paren: true, suffix: '' }), formatMarketValue(32160, { dp: 0, thou: true, paren: false, suffix: '' }), formatMarketValue(15.2, { dp: 1, suffix: '%', thou: false, paren: false })],
    ['(17.50)', '32,160', '15.2%'], '3e');
  assert.deepEqual([formatCode({ dp: 2, thou: true, paren: true, suffix: '' }), formatCode({ dp: 1, thou: false, paren: false, suffix: '%' })], ['#,##0.00;(#,##0.00)', '0.0"%"']);
  assert.ok(chartDrawing(bad.chart).texts.some((x) => x.text === '"><b>x</b>'));
});

test('4. a cell that is not a number is refused in words, the old value stays (CR-0017 7c)', () => {
  for (const typed of ['abc', '', '12a', '1.2.3', '--3', '1e3']) {
    const r = parseChartNumber(typed, 13);
    assert.ok(!r.ok && r.message === `“${typed}” is not a number, so it was not taken; the old value 13 stays.`, typed);
  }
  assert.deepEqual(parseChartNumber('32,160', 1), { ok: true, value: 32160 });
  assert.deepEqual(parseChartNumber('-0.5', 1), { ok: true, value: -0.5 });
});

test('5. where the slides go: full deck, the section download alone, a pick; left out per slide; edits kept across a family (CR-0017 5a to 5c)', async () => {
  const store = storeOf();
  const own = await screenDeck(store, { scope: 'section', sectionId: 'market-update' });
  assert.deepEqual(own.out.slideIds, ['C-04', 'C-05'], '5c the section download: the eight slides and the disclaimer');
  assert.equal(own.market.length, 6, 'the eight on six deck slides (CR-0065)');
  const other = await screenDeck(store, { scope: 'section', sectionId: 'portfolio-overview' });
  assert.equal(other.market.length, 0, '5b another section does not carry them');
  const picked = await screenDeck(store, { scope: 'picked', ids: ['C-04', 'C-08'] });
  assert.equal(picked.market.length, 6, '5a a pick carries them');
  // left out of the deck, slide by slide; every slide out: C-04 unavailable with its reason
  store.dispatch({ type: 'market-exclude', index: 1, on: true });
  store.dispatch({ type: 'market-exclude', index: 4, on: true });
  const five = await screenDeck(store);
  assert.deepEqual(five.market.map((s) => textOf(s.xml)[0]), ['EQUITY UPDATE', 'DEBT UPDATE', 'COMMODITY UPDATE', 'OVERALL MARKET UPDATE', 'RECENT MARKET UPDATES']);
  assert.deepEqual(five.market.map((s) => s.charts.length), [3, 1, 1, 0, 0], 'Brent Crude left out: Gold alone on its slide');
  for (const i of [0, 2, 3, 5, 6, 7]) store.dispatch({ type: 'market-exclude', index: i, on: true });
  const plan = deckPlanOf(deckInputsOf(store.get())!);
  const c04 = plan.manifest.slides.find((s) => s.id === 'C-04')!;
  assert.deepEqual([c04.dataPresent, c04.reason], [false, MARKET_ALL_EXCLUDED]);
  const none = await buildScreenDeck({ ...deckInputsOf(store.get())!, irrReturns: null }, { scope: 'section', sectionId: 'market-update' }, { logo: null, now: () => '2026-12-16T00:00:00.000Z' }, lib);
  assert.equal(none.kind, 'nothing-selected');
  // edits and exclusions are kept when another base file is read and when it is removed (not family data)
  store.dispatch({ type: 'market-exclude', index: 0, on: false });
  store.dispatch({ type: 'market-slide', index: 3, slide: withValue(D0.slides[3]!, ['name'], 'Gold, edited') });
  const before = store.get().market;
  store.dispatch({ type: 'file-picked', fileName: 'family-a.xlsx', bytes: fixtureById('family-a').bytes });
  assert.equal(store.get().market, before, 'kept on a new base file');
  store.dispatch({ type: 'remove' });
  assert.equal(store.get().market, before, 'kept on Remove');
  store.dispatch({ type: 'market-reset', index: 3 });
  assert.deepEqual(store.get().market.edited, {}, 'reset drops the slide\'s edits');
  assert.equal(createStore({ wiring: nodeWiring(), prefs: memoryPrefs().prefs, logos: [] }).get().market, NO_MARKET, 'a new page (a reload) starts without edits');
});

test('6. layout: every shape on the slide; a text half as long again still fits; a text far too long is refused by name (CR-0017 6a to 6d)', async () => {
  const LOGO = { dataUri: pngDataUri(400, 100), widthPx: 400, heightPx: 100 };
  const deck = (d: MarketDeck) => deckOf((pptx) => renderC04(pptx, d, { logo: LOGO, previewMarker: MARKER, measure: cambria }));
  const all = marketDeckOf(D0, NO_MARKET) as MarketDeck;
  const base = await deck(all);
  assert.deepEqual(base.inv.slides.map((s) => s.shapes.filter((o) => o.kind === 'picture').length), [1, 1, 1, 1, 1, 1], '6a one logo per slide (the eight slides of W-196 on six, CR-0065)');
  for (const s of base.inv.slides) assertContentArea(s, MARKET_AREA);
  const long = copy(all);
  const grow = (o: Record<string, unknown>): void => {
    for (const [k, v] of Object.entries(o)) {
      if (/^(layout|type|dir|grouping|suffix|cats)$/.test(k)) continue;
      if (typeof v === 'string' && v.trim()) o[k] = `${v} ${v.slice(0, Math.ceil(v.length / 2))}`;
      else if (v && typeof v === 'object') grow(v as Record<string, unknown>);
    }
  };
  grow(long as unknown as Record<string, unknown>);
  const lg = await deck(long);
  for (const s of lg.inv.slides) assertContentArea(s, MARKET_AREA);
  const sizes = lg.inv.slides.flatMap((s) => s.shapes.flatMap((o) => o.runs.map((r) => r.size ?? 99)));
  assert.ok(Math.min(...sizes) >= C04_FLOOR_PT, `6c smallest ${Math.min(...sizes)} pt`);
  const items = (long.slides[5] as Extract<MarketSlide, { layout: 'outlook' }>).sections[0]!.items;
  assert.ok(lg.inv.slides.flatMap((s) => textOf(s.xml)).includes(items[3]!), '6c nothing cut');
  const huge = copy(all);
  const debt = (huge.slides[5] as Extract<MarketSlide, { layout: 'outlook' }>).sections[1]!;
  debt.items[0] = debt.items[0]!.repeat(8);
  await assert.rejects(deck(huge), /^Error: Market Update slide 6: the text of “Debt Outlook” is too long for its box, even at 8 pt\. Shorten it in section 8 \(Market updates\) and download again\.$/, '6d');
  // a refusal names the slide's own number in section 8 even when a slide before it is left out
  const kept = marketDeckOf({ ...D0, slides: huge.slides }, { edited: {}, excluded: [0] }) as MarketDeck;
  await assert.rejects(deck(kept), /Market Update slide 6:/);
});

test('7. edits, bullets, reset and the block\'s checks (views/market-update.ts)', () => {
  const debt = D0.slides[2]!;
  const added = withBulletAdded(debt, ['boxes', 1]);
  assert.deepEqual((added as typeof debt & { boxes: string[][] }).boxes[1], [...(debt as typeof debt & { boxes: string[][] }).boxes[1]!, '']);
  assert.deepEqual((withBulletRemoved(added, ['boxes', 1], 0) as typeof debt & { boxes: string[][] }).boxes[1], [(debt as typeof debt & { boxes: string[][] }).boxes[1]![1], '']);
  assert.equal(withValue(debt, ['no', 'such'], 'x'), debt, 'a path that names nothing changes nothing');
  assert.equal(JSON.stringify(D0.slides[2]), JSON.stringify((readMarketData(RAW) as { data: MarketData }).data.slides[2]), 'the built-in slide is never changed by an edit');
  assert.equal(readMarketData(null), null);
  assert.match((readMarketData({ slides: [{ layout: 'equity', title: 'x' }] }) as { why: string }).why, /an equity slide of another shape at slide 1/);
  const bad = copy(RAW) as { slides: Array<{ chart?: { series: Array<{ values: unknown[] }> } }> };
  bad.slides[3]!.chart!.series[0]!.values[2] = null;
  assert.ok('why' in (readMarketData(bad) as object), 'a chart value that is not a number is not read as 0');
  assert.deepEqual(marketDeckOf(null, NO_MARKET), { why: MARKET_NONE });
  const plan = deckPlanOf({ ...deckInputsOf(storeOf().get())!, market: undefined });
  assert.equal(plan.manifest.slides.find((s) => s.id === 'C-04')!.reason, MARKET_NONE, 'without the block the slide is unavailable with its reason');
});

// ---------------------------------------------------------------------------------------------------------------
// Fix round (V-176): line breaks, the edition month, the add buttons' names, negative labels, the SIP title once

/** The props of every element of a rendered tree whose type is `tag` (function components are called, as render() does). */
function propsOf(node: unknown, tag: string, out: Array<Record<string, unknown>> = []): Array<Record<string, unknown>> {
  if (Array.isArray(node)) { for (const n of node) propsOf(n, tag, out); return out; }
  if (!node || typeof node !== 'object') return out;
  const v = node as { type: unknown; props: Record<string, unknown> };
  if (typeof v.type === 'function') return propsOf((v.type as (p: unknown) => unknown)(v.props), tag, out);
  if (v.type === tag) out.push(v.props);
  return propsOf(v.props?.children, tag, out);
}

test('F1: a line break typed or pasted into any text is stored as one space; the deck keeps one bullet', async () => {
  const debt = D0.slides[2]!;
  for (const path of [['notes', 0], ['boxes', 0, 0], ['title'], ['chart', 'cats', 0], ['chart', 'series', 1, 'name'], ['heading']] as const) {
    assert.equal(valueAtPath(withValue(debt, path, 'line one\nline two\r\nthree\rfour'), path), 'line one line two three four', path.join('.'));
  }
  const store = storeOf();
  store.dispatch({ type: 'market-slide', index: 2, slide: withValue(debt, ['boxes', 0, 0], 'line one\nline two') });
  const { market } = await screenDeck(store);
  const box = market[2]!.shapes.find((o) => o.text.includes('line one'))!;
  assert.equal(box.paragraphs, 2, 'box 1 still holds its two bullets');
  assert.ok(box.text.includes('line one line two'));
});
const valueAtPath = (s: MarketSlide, p: ReadonlyArray<string | number>): unknown => p.reduce<unknown>((o, k) => (o as Record<string | number, unknown>)[k], s);

test('F2 (CR-0037; it replaces D201): no Market Update slide carries a footnote, whatever the block\'s label, as the client deck', async () => {
  const { market } = await screenDeck(storeOf());
  assert.equal(market.length, 6);
  for (const s of market) {
    assert.deepEqual(s.shapes.filter((o) => o.name === 'chrome footnote'), [], `slide ${s.index}`);
    assert.ok(!textOf(s.xml).some((t) => /Market update as of/i.test(t)), `slide ${s.index}`);
  }
});

test('F4: every "Add a bullet" button names its box, as the remove buttons do', async () => {
  const mod = await loadTsx(path.join(REPO, 'app', 'src', 'ui', 'sections', 's8-market-updates.tsx'));
  const Card = mod['SlideCard'] as (p: unknown) => unknown;
  const noop = () => undefined;
  const names = (i: number) => propsOf(h(Card as never, { v: { index: i, slide: D0.slides[i]!, edited: false, excluded: false }, count: 6, logo: null, edit: { set: noop, add: noop, remove: noop, say: noop }, store: { dispatch: noop }, say: noop } as never), 'button')
    .filter((p) => p['class'] === 'mu-add').map((p) => p['aria-label']);
  assert.deepEqual(names(2), ['Add a bullet to Slide 3 box 1', 'Add a bullet to Slide 3 box 2', 'Add a bullet to Slide 3 box 3']);
  assert.deepEqual(names(5), ['Add a bullet to Slide 6 Equity Outlook', 'Add a bullet to Slide 6 Debt Outlook', 'Add a bullet to Slide 6 Commodity Outlook']);
});

test('point 5: a negative bar\'s value label stays above the category names on screen, also for an edited value', () => {
  const eq = D0.slides[0] as Extract<MarketSlide, { layout: 'equity' }>;
  for (const c of [eq.global, eq.nifty, (withValue(eq, ['nifty', 'series', 0, 'values', 4], -250) as typeof eq).nifty]) {
    const g = chartDrawing(c);
    const catTop = Math.min(...g.texts.filter((t) => c.cats.includes(t.text)).map((t) => t.y - t.size));
    const labels = g.texts.filter((t) => !c.cats.includes(t.text) && t.text !== c.title && !t.bold);
    for (const t of labels) assert.ok(t.y <= catTop + 0.01, `${c.title}: "${t.text}" at ${t.y} reaches the category names at ${catTop}`);
  }
});

test('point 6: "Monthly SIP" stands once on slide 1, on screen and in the deck; no other slide doubles a heading', async () => {
  const eq = D0.slides[0] as Extract<MarketSlide, { layout: 'equity' }>;
  assert.ok(!chartDrawing(eq.sip, { title: false }).texts.some((t) => t.text === 'Monthly SIP'), 'screen: the SIP chart draws no title');
  const mod = await loadTsx(path.join(REPO, 'app', 'src', 'ui', 'sections', 's8-market-updates.tsx'));
  const noop = () => undefined;
  const svgTexts = (i: number) => propsOf(h(mod['SlideCard'] as never, { v: { index: i, slide: D0.slides[i]!, edited: false, excluded: false }, count: 6, logo: null, edit: { set: noop, add: noop, remove: noop, say: noop }, store: { dispatch: noop }, say: noop } as never), 'text')
    .map((p) => String(p['children']));
  const inputs = (i: number) => propsOf(h(mod['SlideCard'] as never, { v: { index: i, slide: D0.slides[i]!, edited: false, excluded: false }, count: 6, logo: null, edit: { set: noop, add: noop, remove: noop, say: noop }, store: { dispatch: noop }, say: noop } as never), 'input')
    .filter((p) => p['class'] === 'mu-ed').map((p) => String(p['value']));
  for (let i = 0; i < 6; i++) {
    const shown = [...svgTexts(i).filter((t) => /[A-Za-z]{4}/.test(t)), ...inputs(i)];
    const twice = shown.filter((t, k) => t.trim() !== '' && shown.indexOf(t) !== k && !/^(EQUITY UPDATE|COMMODITY UPDATE)$/.test(t));
    assert.deepEqual(twice, [], `slide ${i + 1} on screen`);
  }
  const { market } = await screenDeck(storeOf());
  const words = market[0]!.shapes.flatMap((o) => (o.text ? [o.text] : []));
  assert.equal(words.filter((t) => t === 'Monthly SIP').length, 1, 'deck: one text box says Monthly SIP');
  assert.ok(!/<c:title>/.test(market[0]!.charts[2]!.xml), 'deck: the SIP chart has no title of its own');
  // CR-0037: the months of Institutional Activity stand at the top, as in the client deck
  assert.deepEqual(market.map((s) => s.charts.every((c) => (s === market[1] ? /<c:tickLblPos val="high"\/>/ : /<c:tickLblPos val="low"\/>/).test(c.xml))), market.map(() => true), 'deck: the axis names at the low end, the months of the flows at the top');
});
