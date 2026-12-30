// covers: DA-26 E-137 U-14 BR-3.8 AC-20 CR-0019
// W-196: the owner's two Recent Market Updates slides (slides 7 and 8 of the month's Market Update) in the new app: section 8
// and the deck's C-04, the live page's CR-0019 (W-195).
//
// Known answers: every cell, arrow, bullet, bold and raised run, source line and the note below are copied from
// tools/regression/CR-0019-recent-market.js, where they were transcribed by hand from the owner's two slides (data as on
// 11 Dec 2026) with his correction of 18 Dec 2026 ("up from 6.09% in October 2026"); they are not read from the app's code
// or the block. They are checked here through the new app's own functions: the embedded block (readMarketData), the store
// (edits, arrows, exclusions), section 8 drawn with its hooks, the screen deck (buildScreenDeck) and the deck's XML.
//
// CR-0065 (fewer slides): the two slides stand on ONE deck slide where the table, its bullets and the further bullets hold in a type
// not under 70% of their own (the least a slide of its own sets them in); else, and when one is left out, each as before. All the
// bullets of the shared slide have one size wherever one holds (test 8).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RAW, reviewedStore, screen, type VNode } from '../../helpers/market-pictures.ts';
import { deckInputsOf, type Store } from '../../../app/src/ui/store.ts';
import { buildScreenDeck } from '../../../app/src/exports/pptx/screen-deck.ts';
import { deckPlanOf } from '../../../app/src/views/deck-picker-vm.ts';
import { pageMarketUpdate } from '../../../app/src/data/market-update-source.ts';
import {
  marketDeckOf, marketSlidesOf, NO_MARKET, plainOf, readMarketData, richMarks, richUnmark, runsOf, withArrow, withBulletAdded, withBulletRemoved, withRich, withValue,
  type MarketData, type MarketDeck, type MarketRich, type MarketSlide, type RecentBulletsSlide, type RecentTableSlide,
} from '../../../app/src/views/market-update.ts';
import { C04_FLOOR_PT, C04_PAIR_FLOOR_PT, C04_PAIR_ONE_LEAST, C04_PAIR_SCALES, recentPairPlan, renderC04 } from '../../../app/src/exports/pptx/components/C-04-market-update.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { pngDataUri } from './sample-vm.ts';
import { loadPptxGenJS } from '../../helpers/pptxgenjs.ts';
import { slideInventory, type Shape, type Slide } from '../../helpers/slide-inventory.ts';
import { asPrinted, assertContentArea, MARKET_AREA, deckOf, MARKER } from './sheet-deck.ts';

const lib = loadPptxGenJS();
const read = readMarketData(RAW);
assert.ok(read && 'data' in read, 'the committed block reads');
const D0: MarketData = read.data;
const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

// ---------------- known answers (tools/regression/CR-0019-recent-market.js) ----------------
/** a value is "text|arrow": U = up, D = down, g = green, r = red, - = no arrow */
const KHEAD = ['Country', 'India', 'United States', 'China', 'Japan'];
const KROWS = [
  ['Current (YoY)', 'GDP Annual Growth Rate', '7.90%|Ug', '2.30%|Ug', '4.50%|Ug', '1.10%|Ug'],
  ['Current  (YoY)', 'Inflation', '6.17%|Ur', '3.70%|Ur', '0.60%|Dg', '2.30%|Ur'],
  ['10Y', 'Bond Yield', '7.23%|Dr', '4.87%|Dr', '1.51%|Dr', '2.55%|Dr'],
  ['', 'GDP Annual Growth Rate (2024)', '6.50%|-', '2.80%|-', '5.00%|-', '0.10%|-'],
  ['', 'GDP Annual Growth Rate (2023)', '9.20%|-', '2.90%|-', '5.40%|-', '1.50%|-'],
  ['', 'GDP Annual Growth Rate (2022)', '7.60%|-', '2.50%|-', '3.10%|-', '0.90%|-'],
  ['10Y Equity Returns*', 'CAGR', '12.18%|Ug', '12.07%|Dr', '(0.10%) |Dr', '11.58%|Dr'],
  ['10Y USD Returns', 'CAGR', '8.68%|Ug', '12.07%|Dr', '0.23%|Dr', '7.88%|Dr'],
];
/** rich text: **bold**, ^raised^ */
const KB1 = [
  'Major central banks have maintained a tightening bias amid persistent inflationary pressures. The US Federal Reserve raised interest rates by 25 bps to 4.00%–4.25% in December and signalled further increases in 2027. In India, the RBI raised the repo rate by 50 bps to 6.0%, retaining its calibrated tightening stance as inflation moved above the 6% tolerance threshold.',
  'Concerns around the profitability of large-scale AI investments have intensified, triggering volatility in global technology stocks. Increasing reliance on debt financing for data-centre expansion and AI infrastructure is also raising concerns around credit quality and the sustainability of investment returns. This has reinforced the importance of earnings visibility, cash-flow generation and disciplined capital allocation.',
];
const KSRC = ['Source : World Bank, Trading Economics, Investing.com, IMF, The Economist', 'For 10 Yr Equity Trailing Returns.',
  'Index Used: India – Nifty 50 , US – S&P 500 (US500), China - Hang Seng (HK50), Japan - Nikkei 225 (JP225)'];
const KNOTE = '*Data as on December 11^th,^ 2026';
const KB2 = [
  'For November 2026, **India’s CPI inflation** (year-on-year) **increased to 6.17%,** up from 6.09% in October 2026.',
  "India's industrial growth accelerated sharply to **13.2% in October 2026** from 6.7% in September, signaling a strong pickup in industrial activity and economic momentum.",
  '**10-year benchmark government bond yield** closed at **7.23%** as of 11^th^ December 2026.',
  'The domestic equity markets **(Nifty 50)** was **down** by **0.87%** in December as of 11^th^ December 2026.',
  'The US broader index **(S&P 500)** was **down** by **3.30%** in December as of 11^th^ December 2026.',
  ' **Consumer prices** in the US stood at **3.70%** in November 2026. **US 10Y Yield is at 4.87%** as 11^th^ December 2026.',
  ' India’s foreign exchange reserves decreased by **$0.80 billion** to **$698.59 billion** as of 4^th^ **December 2026**.',
  ' Brent is trading in the range of **$85- 95** per barrel.',
];
const TITLE = 'RECENT MARKET UPDATES';
const plain = (m: string): string => m.replace(/\*\*|\^/g, '');
const boldRuns = (ms: string[]): number => ms.join('').split('**').length / 2 - 0.5;
// the owner's own colours of these two slides (his ruling of 18 Dec 2026), typed here, not read from the tokens
const OWNER = { up: '00B050', down: 'FF0000', label: 'E7E7E7', black: '000000', white: 'FFFFFF' };
const ARROW_OF: Record<string, string> = { [OWNER.up]: 'g', [OWNER.down]: 'r' };
const cellOf = (v: { text: string; dir: string; color: string }): string => `${v.text}|${v.dir === 'none' ? '-' : (v.dir === 'up' ? 'U' : 'D') + (v.color === 'green' ? 'g' : v.color === 'red' ? 'r' : '?')}`;

const S7 = (): RecentTableSlide => D0.slides[6] as RecentTableSlide;
const S8 = (): RecentBulletsSlide => D0.slides[7] as RecentBulletsSlide;

// ---------------- the deck, read back ----------------
const unx = (s: string): string => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
const TITLES = /<a:t>(EQUITY UPDATE|DEBT UPDATE|COMMODITY UPDATE|OVERALL MARKET UPDATE|RECENT MARKET UPDATES)<\/a:t>/;
const titleOf = (s: Slide): string => TITLES.exec(s.xml)?.[1] ?? '';
const isMarket = (s: Slide): boolean => titleOf(s) !== '';
/** A text box's paragraphs as **bold** / ^raised^ marks, read from its XML runs (this file's own reader). */
function paraMarks(shapeXml: string): string[] {
  return (shapeXml.match(/<a:p>[\s\S]*?<\/a:p>/g) ?? []).map((p) => (p.match(/<a:r>[\s\S]*?<\/a:r>/g) ?? []).map((r) => {
    const pr = /<a:rPr\b[^>]*>/.exec(r)?.[0] ?? '';
    const t = unx(/<a:t>([^<]*)<\/a:t>/.exec(r)?.[1] ?? '');
    const s = /baseline="[1-9]/.test(pr) ? `^${t}^` : t;
    return / b="1"/.test(pr) ? `**${s}**` : s;
  }).join('').replace(/\*\*\*\*/g, '').replace(/\^\^/g, '')).filter((x) => x !== '');
}
const spXml = (s: Slide, name: string): string => (s.xml.match(/<p:sp>[\s\S]*?<\/p:sp>/g) ?? []).find((x) => x.includes(`name="${name}"`)) ?? '';
const named = (s: Slide, prefix: string): Shape[] => s.shapes.filter((o) => o.name.startsWith(prefix));
/** The Recent Market Updates slides of a deck (one, or two when they do not share): the one with the table, and the one with the further bullets. */
const recentOf = (market: readonly Slide[]): { slides: Slide[]; table: Slide; further: Slide } => {
  const slides = market.filter((s) => titleOf(s) === TITLE);
  return { slides, table: slides.find((s) => s.tables.length > 0)!, further: slides[slides.length - 1]! };
};
/** The box of the further bullets (the month's slide 8): the last bullets box of its slide, alone there or under the table's own bullets. */
const furtherBox = (s: Slide): Shape => { const b = named(s, 'C-04 bullets'); return b[b.length - 1]!; };
/** The table read back: [text|arrow] per cell of the body, the heading texts; hMerge cells left out. */
function tableOf(s: Slide) {
  const t = s.tables[0]!;
  const tcs = (s.xml.match(/<a:tr\b[\s\S]*?<\/a:tr>/g) ?? []).map((tr) => (tr.match(/<a:tc\b[^>]*>[\s\S]*?<\/a:tc>/g) ?? []).map((tc) => !/hMerge="1"/.test(tc)));
  const rows = t.rows.map((r, i) => r.cells.filter((_c, j) => tcs[i]![j]));
  const cell = (c: (typeof rows)[number][number]): string => {
    const glyph = c.runs.filter((r) => /^[▲▼]$/.test(r.text));
    const txt = c.runs.filter((r) => !glyph.includes(r)).map((r) => r.text).join('');
    return glyph.length ? `${txt}|${glyph[0]!.text === '▲' ? 'U' : 'D'}${ARROW_OF[glyph[0]!.colour ?? ''] ?? '?'}` : `${txt}|-`;
  };
  return { t, rows, head: rows[0]!.map((c) => c.text), body: rows.slice(1).map((r) => [r[0]!.text, r[1]!.text, ...r.slice(2).map(cell)]) };
}

async function screenDeck(store: Store, req: Parameters<typeof buildScreenDeck>[1] = { scope: 'full' }) {
  const out = await buildScreenDeck({ ...deckInputsOf(store.get())!, irrReturns: null }, req, { logo: null, now: () => '2026-12-18T00:00:00.000Z' }, lib);
  if (out.kind !== 'deck') throw new Error(`no deck: ${out.kind}`);
  const slides = (await slideInventory(out.bytes, lib.JSZip)).slides;
  return { out, slides, market: slides.filter(isMarket) };
}
const LOGO = { dataUri: pngDataUri(400, 100), widthPx: 400, heightPx: 100 };
const renderDeck = (d: MarketDeck) => deckOf((pptx) => renderC04(pptx, d, { logo: LOGO, previewMarker: MARKER, measure: cambria }));
const recentOnly = (slides: MarketSlide[]): MarketDeck => ({ label: D0.label, slides, numbers: [7, 8] });
/** The boxes below the band (table, bullets, source lines, note) of a slide, in points. */
const boxes = (s: Slide): Array<{ name: string; x: number; y: number; w: number; h: number }> => s.shapes.filter((o) => /^C-04 (table|bullets|text)/.test(o.name));
function assertNoOverlap(s: Slide): void {
  const b = boxes(s);
  b.forEach((p, i) => b.forEach((q, j) => {
    if (j > i) assert.ok(!(p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h), `slide ${s.index}: ${p.name} overlaps ${q.name}`);
  }));
}

// ======================================================================================================================

test('1. the block holds the two slides last, every cell, arrow, bullet, bold and raised run, source line and the note', () => {
  assert.equal(D0.slides.length, 8);
  assert.deepEqual(D0.slides.map((s) => s.layout), ['equity', 'flows', 'debt', 'line', 'line', 'outlook', 'recentTable', 'recentBullets']);
  const page = pageMarketUpdate();
  assert.ok(page && 'data' in page && page.data.slides.length === 8, 'the page reader gives the eight slides');
  assert.deepEqual([S7().title, S8().title], [TITLE, TITLE]);
  assert.deepEqual(S7().head, KHEAD);
  assert.deepEqual(S7().rows.map((r) => [...r.labels, ...r.values.map(cellOf)]), KROWS, `${KROWS.length * 6} cells`);
  assert.deepEqual(S7().bullets.map(richMarks), KB1);
  assert.deepEqual(S7().sources, KSRC);
  assert.equal(richMarks(S7().note), KNOTE, 'the note, "th," raised');
  assert.deepEqual(S8().bullets.map(richMarks), KB2, `${boldRuns(KB2)} bold runs`);
  assert.ok(plainOf(S8().bullets[0]!).endsWith('up from 6.09% in October 2026.'), 'the owner\'s correction of 18 Dec 2026');
  assert.ok(!/<[a-z]/i.test(JSON.stringify(D0.slides.slice(6))), 'no HTML in the data');
  // the block's checks: an arrow is a direction and a colour together
  const bad = copy(RAW) as { slides: Array<Record<string, unknown>> };
  ((bad.slides[6]!['rows'] as Array<{ values: Array<{ color: string }> }>)[0]!.values[0]!).color = 'blue';
  assert.match((readMarketData(bad) as { why: string }).why, /a Recent Market Updates table slide of another shape at slide 7/);
  const bad2 = copy(RAW) as { slides: Array<Record<string, unknown>> };
  (bad2.slides[7]!['bullets'] as unknown[]).push([{ text: 1 }]);
  assert.match((readMarketData(bad2) as { why: string }).why, /bullet slide of another shape at slide 8/);
});

test('2. the full deck: the month\'s eight Market Update slides in order on six, the two Recent ones on the last; a native table with every cell and arrow; bullets, sources and note as runs; no picture', async () => {
  const { out, slides, market } = await screenDeck(reviewedStore().store);
  assert.deepEqual(out.slideIds.slice(0, 3), ['C-01', 'C-03:market-update', 'C-04']);
  assert.deepEqual(market.map(titleOf), ['EQUITY UPDATE', 'EQUITY UPDATE', 'DEBT UPDATE', 'COMMODITY UPDATE', 'OVERALL MARKET UPDATE', TITLE]);
  assert.deepEqual(slides.slice(2, 8).map((s) => s.index), market.map((s) => s.index), 'the six follow the divider, one after the other');
  // CR-0065: the two Recent Market Updates slides share the last: the table and its bullets, the further bullets under them
  const r7 = market[5]!, r8 = r7;
  const plan = recentPairPlan(S7(), S8(), cambria)!;
  assert.ok(plan, 'the month\'s two slides hold on one');
  // CR-0065: the table at three quarters of the owner's 16 pt, and ONE size for all ten bullets (they were 9.5 pt for the table's two
  // and 12 pt for the further eight: three quarters of the owner's 13 and 16 pt)
  assert.deepEqual([plan.table, plan.first.size, plan.second.size], [12, 11, 11], 'this month: the table at 12 pt, all ten bullets at 11 pt');
  assert.equal(plan.first.gap, plan.second.gap, 'and one gap between two of them');
  [[plan.table, 16], [plan.first.size, 13], [plan.second.size, 16]].forEach(([z, own]) => assert.ok(z! >= own! * 0.7 - 0.5 && z! >= C04_PAIR_FLOOR_PT, `${z} pt of ${own} pt`));
  assert.deepEqual([C04_PAIR_SCALES[0], C04_PAIR_SCALES[C04_PAIR_SCALES.length - 1], C04_PAIR_FLOOR_PT], [1, 0.7, 9], 'from their own sizes down to 70% of them, never under 9 pt');
  const T = tableOf(r7);
  assert.equal(r7.tables.length, 1, 'one PowerPoint table');
  assert.deepEqual(T.head, KHEAD, 'the heading row');
  assert.ok(/<a:tc gridSpan="2"/.test(r7.xml), '"Country" spans the two label columns');
  assert.deepEqual(T.body, KROWS, 'every cell, arrow direction and arrow colour');
  // the look: black heading row, grey bold label columns, white value cells, thin black borders, Cambria
  assert.ok(T.rows[0]!.every((c) => c.fill === OWNER.black && c.runs.every((r) => r.bold && r.colour === OWNER.white)), 'black heading, white bold text');
  assert.ok(T.rows.slice(1).every((r) => r.slice(0, 2).every((c) => c.fill === OWNER.label && c.runs.every((x) => x.bold && x.colour === OWNER.black))), 'E7E7E7 bold label columns');
  assert.ok(T.rows.slice(1).every((r) => r.slice(2).every((c) => c.fill === OWNER.white && c.runs.every((x) => !x.bold))), 'white value cells');
  assert.ok(T.rows.flat().every((c) => (['L', 'R', 'T', 'B'] as const).every((k) => c.borders[k]?.width === 0.5 && c.borders[k]?.colour === OWNER.black)), 'thin borders');
  assert.ok(T.rows.flat().every((c) => c.runs.every((r) => r.font === 'Cambria')), 'Cambria');
  assert.ok(T.rows.flat().every((c) => c.runs.every((r) => r.size === plan.table)), 'the table in the type of the shared slide');
  assert.ok(T.t.rows.every((r) => r.h >= plan.table * 1.2 + 4.32 - 0.01), 'no row under a line of its type and its margins');
  // bullets, sources, note
  assert.equal(named(r7, 'C-04 bullets').length, 2, 'two boxes of bullets: the table\'s and the further ones');
  const bul7 = named(r7, 'C-04 bullets')[0]!;
  assert.deepEqual(paraMarks(spXml(r7, bul7.name)), KB1.map(asPrinted), 'slide 7: the two bullets');
  assert.ok(bul7.runs.every((r) => r.size === plan.first.size), 'in their type of the shared slide');
  assert.equal((spXml(r7, bul7.name).match(/<a:buChar char="&#x2022;"/g) ?? []).length, 2);
  const texts = named(r7, 'C-04 text');
  const src = texts.find((o) => o.text.startsWith('Source'))!;
  const note = texts.find((o) => o.text.startsWith('*Data'))!;
  assert.deepEqual(src.text.split('\n'), KSRC.map(asPrinted), 'the three source lines');
  assert.ok(src.runs.every((r) => r.size === 10) && src.x < 40 && src.y + src.h > 470, 'small, at the lower left');
  assert.deepEqual(paraMarks(spXml(r7, note.name)), [asPrinted(KNOTE)], 'the note, "th," raised');
  assert.ok(note.runs.every((r) => r.italic) && /algn="r"/.test(spXml(r7, note.name)) && note.x > 600 && note.y > 460, 'in italics at the lower right');
  const bul8 = furtherBox(r8);
  assert.deepEqual(paraMarks(spXml(r8, bul8.name)), KB2.map(asPrinted), `slide 8: the eight bullets with their ${boldRuns(KB2)} bold and 5 raised runs`);
  assert.equal((spXml(r8, bul8.name).match(/<a:buChar char="&#x2022;"/g) ?? []).length, 8, 'eight bullet paragraphs');
  assert.ok(new RegExp(`<a:spcAft><a:spcPts val="${Math.round(plan.second.gap * 100)}"/>`).test(spXml(r8, bul8.name)) && plan.second.gap >= plan.second.size * 0.35 - 1e-9, 'a gap between bullets');
  assert.ok(bul8.runs.every((r) => r.size === plan.second.size), 'in their type of the shared slide');
  assert.ok(bul8.runs.filter((r) => r.superscript).every((r) => r.text === 'th') && bul8.runs.filter((r) => r.superscript).length === 5);
  // one under the other, apart: the table, its bullets, the further bullets, then the source lines and the note
  const order = [r7.tables[0]!, bul7, bul8, src];
  order.slice(1).forEach((o, i) => assert.ok(o.y >= order[i]!.y + order[i]!.h - 0.01, `${'name' in o ? o.name : 'box'} starts under ${order[i]!.name}`));
  for (const s of [r7]) {
    assertContentArea(s, MARKET_AREA);
    assertNoOverlap(s);
    assert.equal(s.shapes.filter((o) => o.kind === 'picture').length, 0, 'no picture (no logo in this deck)');
    assert.equal(s.charts.length, 0, 'no chart');
    assert.ok(s.xml.includes(MARKER), 'the preview marker');
    assert.deepEqual(s.shapes.filter((o) => o.name === 'chrome footnote'), [], 'CR-0037: no footnote, as the client deck');
    assert.equal(s.shapes.find((o) => o.name === 'chrome title')?.text ?? titleOf(s), TITLE);
  }
  // with a logo: the logo is the only picture of the slide
  const withLogo = await renderDeck(recentOnly([S7(), S8()]));
  assert.deepEqual(withLogo.inv.slides.map((s) => s.shapes.filter((o) => o.kind === 'picture').length), [1], 'one picture: the logo');
});

test('3. an edited cell, a changed arrow and an edited bullet reach the deck through the store; an untouched bullet keeps its runs', async () => {
  const { store } = reviewedStore();
  const at = () => marketSlidesOf(D0, store.get().market);
  // the screen's own controls: the value field and the arrow control of section 8
  const draw = await screen(store);
  const v = draw();
  const field = v.label('Slide 7 row 2 Inflation, India value');
  (field.props['onInput'] as (e: unknown) => void)({ currentTarget: { value: '6.25%' } });
  const sel = draw().label('Slide 7 row 3 Bond Yield, United States arrow');
  assert.equal(sel.props['value'], 'down-red');
  (sel.props['onChange'] as (e: unknown) => void)({ currentTarget: { value: 'up-green' } });
  (draw().label('Slide 7 row 4 GDP Annual Growth Rate (2024), Japan arrow').props['onChange'] as (e: unknown) => void)({ currentTarget: { value: 'down-red' } });
  (draw().label('Slide 7 row 1 GDP Annual Growth Rate, India arrow').props['onChange'] as (e: unknown) => void)({ currentTarget: { value: 'none' } });
  assert.deepEqual(at()[6]!.slide.layout === 'recentTable' && (at()[6]!.slide as RecentTableSlide).rows[1]!.values[0], { text: '6.25%', dir: 'up', color: 'red' });
  // an edited bullet, typed with the marks; an added bullet; an untouched bullet keeps its runs
  let s8 = at()[7]!.slide;
  assert.equal(withRich(s8, ['bullets', 0], KB2[0]!), s8, 'the same marks change nothing');
  s8 = withRich(s8, ['bullets', 7], 'W196 edited **bullet** on 4^th^ Dec');
  s8 = withBulletAdded(s8, ['bullets']);
  s8 = withRich(s8, ['bullets', 8], 'a bullet added on screen');
  store.dispatch({ type: 'market-slide', index: 7, slide: s8 });
  assert.deepEqual((at()[7]!.slide as RecentBulletsSlide).bullets[7], [{ text: 'W196 edited ' }, { text: 'bullet', bold: true }, { text: ' on 4' }, { text: 'th', sup: true }, { text: ' Dec' }]);
  const { market } = await screenDeck(store);
  const recent = recentOf(market);
  const T = tableOf(recent.table);
  assert.equal(T.body[1]![2], '6.25%|Ur', 'the edited value, its red up arrow kept');
  assert.equal(T.body[2]![3], '4.87%|Ug', 'a changed arrow');
  assert.equal(T.body[3]![5], '0.10%|Dr', 'an added arrow');
  assert.equal(T.body[0]![2], '7.90%|-', 'a removed arrow');
  const b8 = paraMarks(spXml(recent.further, furtherBox(recent.further).name));
  assert.deepEqual(b8, [...KB2.slice(0, 7).map(asPrinted), 'W196 edited **bullet** on 4^th^ Dec', 'a bullet added on screen'], 'the untouched bullets keep their runs');
  // Reset this slide
  store.dispatch({ type: 'market-reset', index: 6 });
  assert.deepEqual((at()[6]!.slide as RecentTableSlide).rows.map((r) => [...r.labels, ...r.values.map(cellOf)]), KROWS, 'reset: the slide as built in');
  assert.equal(at()[6]!.edited, false);
  // a removed bullet
  assert.deepEqual((withBulletRemoved(S8(), ['bullets'], 0) as RecentBulletsSlide).bullets.map(richMarks), KB2.slice(1));
  // marks read back: ** toggles bold, ^short^ is raised, typed HTML stays text, a line break is one space
  assert.deepEqual(richUnmark('Brent at **$85- 95** on 4^th^ Dec, <b>not bold</b>\nend'), [{ text: 'Brent at ' }, { text: '$85- 95', bold: true }, { text: ' on 4' }, { text: 'th', sup: true }, { text: ' Dec, <b>not bold</b> end' }]);
  assert.ok(KB2.every((t, i) => richMarks(richUnmark(t)) === t && richMarks(S8().bullets[i]!) === t), 'every bullet reads back the same');
  assert.equal(withArrow(S7(), ['rows', 0, 'values', 0], 'sideways'), S7(), 'an unknown arrow changes nothing');
});

test('4. HTML typed as text stays text on screen and in the deck', async () => {
  const { store } = reviewedStore();
  const evil = '<b>bold?</b> & "quoted" <script>alert(1)</script>';
  let s7: MarketSlide = S7();
  const cellEvil = '<i>x</i> & "q"'; // short: a table cell's room is small
  for (const p of [['rows', 0, 'labels', 0], ['rows', 0, 'values', 0, 'text'], ['head', 1]] as const) s7 = withValue(s7, p, cellEvil);
  s7 = withValue(s7, ['sources', 1], evil);
  s7 = withRich(s7, ['bullets', 0], `**${evil}**`);
  s7 = withRich(s7, ['note'], '<img src=x onerror=alert(1)>');
  store.dispatch({ type: 'market-slide', index: 6, slide: s7 });
  const v = (await screen(store))();
  const card = v.el('market-slide-7');
  const inCard: VNode[] = [];
  const walk = (n: unknown): void => { if (Array.isArray(n)) n.forEach(walk); else if (n && typeof n === 'object') { inCard.push(n as VNode); walk((n as VNode).props.children); } };
  walk(card);
  assert.ok(!inCard.some((e) => e.type === 'script' || e.type === 'img'), 'no element made from typed text');
  assert.deepEqual(inCard.filter((e) => e.type === 'b').map((e) => e.props.children), [evil], 'the bold run holds the text as typed');
  assert.ok(v.text.includes('<img src=x onerror=alert(1)>'), 'the note shows its text');
  assert.deepEqual([evil, cellEvil].map((t) => inCard.filter((e) => e.type === 'input' && e.props['value'] === t).length), [1, 3], 'the source, label, value and heading fields hold the text');
  const { market } = await screenDeck(store);
  const shown = recentOf(market).table;
  const xml = shown.xml;
  assert.ok(xml.includes('&lt;b&gt;bold?&lt;/b&gt; &amp; &quot;quoted&quot; &lt;script&gt;') && !xml.includes('<script>') && !xml.includes('<b>') && !xml.includes('<img'), 'the deck holds text');
  assert.ok(xml.includes('&lt;i&gt;x&lt;/i&gt; &amp; &quot;q&quot;') && !xml.includes('<i>'));
  assert.deepEqual([tableOf(shown).body[0]![0], tableOf(shown).body[0]![2], tableOf(shown).head[1]], [cellEvil, `${cellEvil}|Ug`, cellEvil]);
});

test('5. section 8 shows both slides last: every cell, arrow control (named), bullet with its bold and raised runs, source line and the note', async () => {
  const { store } = reviewedStore();
  const v = (await screen(store))();
  assert.ok(v.el('market-slide-7') && v.el('market-slide-8') && !v.el('market-slide-9'));
  const ids = v.all.filter((e) => typeof e.props['id'] === 'string' && /^market-slide-\d$/.test(e.props['id'] as string)).map((e) => e.props['id']);
  assert.deepEqual(ids, [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `market-slide-${n}`), 'in order, the two last');
  assert.ok(v.text.includes('Slide 7 of 8') && v.text.includes('Slide 8 of 8'));
  const inputs = v.all.filter((e) => e.type === 'input' && e.props['class'] === 'mu-ed').map((e) => String(e.props['value']));
  for (const r of KROWS) for (const c of r) assert.ok(inputs.includes(c.split('|')[0]!), `the field of ${c}`);
  for (const t of [...KHEAD, ...KSRC]) assert.ok(inputs.includes(t), t);
  const selects = v.all.filter((e) => e.type === 'select' && e.props['class'] === 'mu-arw');
  assert.equal(selects.length, 32, 'an arrow control on every value cell');
  assert.ok(selects.every((e) => /^Slide 7 row \d .+, .+ arrow$/.test(String(e.props['aria-label']))), 'each named for a screen reader');
  assert.equal(selects.filter((e) => e.props['value'] === 'none').length, 12);
  const glyphs = v.all.filter((e) => e.type === 'span' && /^mu-ra /.test(String(e.props['class']))).map((e) => `${String(e.props['class']).replace('mu-ra mu-ra-', '')}${String(e.props.children)}`);
  assert.deepEqual([['green▲', 6], ['red▲', 3], ['green▼', 1], ['red▼', 10]].map(([k, n]) => glyphs.filter((g) => g === k).length === n), [true, true, true, true], '20 arrows in their colours');
  // the bullets and the note, formatted: bold runs as b, raised runs as sup, every one a field named and described
  const rich = v.all.filter((e) => e.props['role'] === 'textbox');
  assert.equal(rich.length, 2 + 1 + 8, 'two bullets and the note of slide 7, eight bullets of slide 8');
  assert.ok(rich.every((e) => e.props['tabIndex'] === 0 && /^Slide [78] (bullets, bullet \d|note)$/.test(String(e.props['aria-label'])) && /^market-rich-help-[78]$/.test(String(e.props['aria-describedby']))));
  assert.ok(v.text.includes('**two stars**'), 'the marks are explained');
  const b = v.all.filter((e) => e.type === 'b').length;
  assert.equal(b, boldRuns(KB2), 'every bold run of slide 8 (slide 7 has none)');
  assert.equal(v.all.filter((e) => e.type === 'sup').length, 6, 'five raised "th" on slide 8 and "th," of the note');
  for (const t of [...KB1, ...KB2.map(plain), plain(KNOTE)]) assert.ok(v.text.includes(t.replace(/\s+/g, ' ').trim()), t.slice(0, 40));
  for (const n of [7, 8]) assert.ok(v.label(`Add a bullet to Slide ${n} bullets`) && v.label(`Remove slide ${n} bullets, bullet 1`), `slide ${n}: add and remove`);
});

test('6. fitting: every text half as long again fits at or above the floor; far too long is refused by name', async () => {
  const grow = (o: Record<string, unknown>): void => {
    for (const [k, v] of Object.entries(o)) {
      if (/^(layout|dir|color)$/.test(k)) continue;
      if (typeof v === 'string' && v.trim()) o[k] = `${v} ${v.slice(0, Math.ceil(v.length / 2))}`;
      else if (v && typeof v === 'object') grow(v as Record<string, unknown>);
    }
  };
  const long = [copy(S7()), copy(S8())];
  long.forEach((s) => grow(s as unknown as Record<string, unknown>));
  const lg = await renderDeck(recentOnly(long));
  const words = lg.inv.slides.flatMap((s) => [...s.shapes.map((o) => o.text), ...s.tables.flatMap((t) => t.rows.flatMap((r) => r.cells.map((c) => c.text)))]).join('\n');
  for (const s of lg.inv.slides) {
    assertContentArea(s, MARKET_AREA);
    assertNoOverlap(s);
    for (const o of s.shapes) for (const r of o.runs) assert.ok(r.size === null || r.size >= C04_FLOOR_PT, `${o.name}: ${r.size} pt`);
  }
  const t7 = long[0] as RecentTableSlide;
  for (const t of [t7.rows[3]!.labels[1]!, t7.sources[2]!, plainOf((long[1] as RecentBulletsSlide).bullets[1] as MarketRich), plainOf(t7.bullets[1]!)]) assert.ok(words.includes(asPrinted(t)), `nothing cut: ${t.slice(0, 30)}`);
  const sizes = lg.inv.slides.flatMap((s) => s.shapes.flatMap((o) => o.runs.map((r) => r.size ?? 99)));
  assert.ok(Math.min(...sizes) >= C04_FLOOR_PT, `smallest ${Math.min(...sizes)} pt`);
  const huge = copy(S7());
  huge.rows[0]!.labels[1] = huge.rows[0]!.labels[1]!.repeat(12);
  await assert.rejects(renderDeck(recentOnly([huge, S8()])), /^Error: Market Update slide 7: the text of “table” is too long for its box, even at 11 pt\. Shorten it in section 8 \(Market updates\) and download again\.$/);
  const huge2 = copy(S8());
  huge2.bullets[2] = 'x '.repeat(3000);
  await assert.rejects(renderDeck(recentOnly([S7(), huge2])), /^Error: Market Update slide 8: the text of “bullets” is too long for its box, even at 11 pt\./);
  const huge3 = copy(S7());
  huge3.note = 'n '.repeat(400);
  await assert.rejects(renderDeck(recentOnly([huge3, S8()])), /^Error: Market Update slide 7: the text of “note” is too long for its box/);
});

test('7. where the slides go: section download, a pick, slide 7 left out alone, every slide left out', async () => {
  const { store } = reviewedStore();
  const own = await screenDeck(store, { scope: 'section', sectionId: 'market-update' });
  assert.deepEqual(own.out.slideIds, ['C-04', 'C-05'], 'the section download: the month\'s eight slides and the disclaimer');
  assert.equal(own.market.length, 6, 'on six deck slides (CR-0065)');
  const picked = await screenDeck(store, { scope: 'picked', ids: ['C-04'] });
  assert.equal(picked.market.length, 6, 'a pick of the Market update carries all eight, on six');
  store.dispatch({ type: 'market-exclude', index: 6, on: true });
  const seven = await screenDeck(store);
  assert.deepEqual(seven.market.map(titleOf).slice(4), ['OVERALL MARKET UPDATE', TITLE], 'slide 7 alone left out: slide 8 stays');
  assert.equal(seven.market[5]!.tables.length, 0, 'the one left is the bullet slide');
  // and it stands alone as it did before the two shared a slide: the same box and the same type as in a deck of slide 8 only
  const alone = (await renderDeck({ label: D0.label, slides: [S8()], numbers: [8] })).inv.slides[0]!;
  const [left, lone] = [furtherBox(seven.market[5]!), furtherBox(alone)];
  assert.deepEqual([left.x, left.y, left.w, left.h, [...new Set(left.runs.map((r) => r.size))]], [lone.x, lone.y, lone.w, lone.h, [...new Set(lone.runs.map((r) => r.size))]]);
  assert.ok(left.runs.every((r) => r.size! >= 16 * 0.7) && left.y < 90 && left.h > 400, 'the whole slide is its own');
  const deck = marketDeckOf(D0, store.get().market) as MarketDeck;
  assert.deepEqual(deck.numbers, [1, 2, 3, 4, 5, 6, 8], 'a refusal names the slide by its number in section 8');
  for (const i of [0, 1, 2, 3, 4, 5, 7]) store.dispatch({ type: 'market-exclude', index: i, on: true });
  const plan = deckPlanOf(deckInputsOf(store.get())!);
  assert.equal(plan.manifest.slides.find((s) => s.id === 'C-04')!.reason, 'Every Market Update slide is left out of the deck in section 8', 'all eight out: C-04 unavailable');
  assert.equal(marketDeckOf(D0, NO_MARKET) && (marketDeckOf(D0, NO_MARKET) as MarketDeck).slides.length, 8);
});

test('8. CR-0065: on the shared slide all the bullets have ONE size wherever one holds; each keeps its own size only where no share holds one; the same months share a slide as before', () => {
  const words = 'and the further course of prices will be watched in the coming weeks'.split(' ');
  const longer = (x: MarketRich, k: number): MarketRich => [...runsOf(x), { text: ` ${Array.from({ length: k }, (_y, i) => words[i % words.length]).join(' ')}` }];
  /** The month with made-up words added to each of the table's bullets and to each of the further bullets. */
  const grown = (first: number, second: number) => {
    const a = copy(S7()), b = copy(S8());
    a.bullets = a.bullets.map((x) => longer(x, first));
    b.bullets = b.bullets.map((x) => longer(x, second));
    return recentPairPlan(a, b, cambria);
  };
  const sizes = (p: ReturnType<typeof recentPairPlan>): number[] | null => (p === null ? null : [p.table, p.first.size, p.second.size]);
  const own = (z: number, share: number): number => Math.max(C04_PAIR_FLOOR_PT, Math.floor(z * share * 2) / 2);
  assert.equal(C04_PAIR_ONE_LEAST, own(16, 0.7), 'no one size under the least of the further bullets on a shared slide');
  assert.equal(C04_PAIR_ONE_LEAST, 11);
  // the month: one size at the share its own sizes hold at; with further bullets a little longer no one size holds there, and the next share has one
  assert.deepEqual(sizes(grown(0, 0)), [12, 11, 11]);
  assert.deepEqual(sizes(grown(0, 4)), [11, 11, 11]);
  // the table's two bullets much longer: they hold only smaller than the further ones, so each keeps its own size, as before
  assert.deepEqual(sizes(grown(30, 0)), [11, 9, 11]);
  // longer still: the two keep a slide each, as before
  assert.equal(grown(0, 16), null);
  assert.equal(grown(96, 0), null);
  // every month of a sweep: one size and one gap, or the own sizes of one share; never under the floors; all of it over the source lines
  const room = (6.58 - 1.01) * 72; // from the top of the table to the source lines
  const seen = { one: 0, own: 0, none: 0 };
  const sweep: Array<[number, number]> = [...Array.from({ length: 17 }, (_x, i): [number, number] => [i * 6, 0]), ...Array.from({ length: 11 }, (_x, i): [number, number] => [0, i * 2])];
  for (const [f, s] of sweep) {
    const p = grown(f, s);
    if (p === null) { seen.none++; continue; }
    const what = `${f} and ${s} words more: ${JSON.stringify(sizes(p))}`;
    if (p.first.size === p.second.size) {
      seen.one++;
      assert.ok(p.first.size >= C04_PAIR_ONE_LEAST && p.first.gap === p.second.gap, what);
    } else {
      seen.own++;
      const share = C04_PAIR_SCALES.find((x) => own(16, x) === p.table)!;
      assert.deepEqual([p.first.size, p.second.size], [own(13, share), own(16, share)], what);
    }
    assert.ok(p.table >= own(16, 0.7) && p.first.size >= C04_PAIR_FLOOR_PT && p.second.size >= own(16, 0.7), what);
    assert.ok(p.tableH + 2 * 4 + p.first.h + p.second.h <= room + 0.01, `${what}: ${(p.tableH + 8 + p.first.h + p.second.h).toFixed(1)} pt of ${room.toFixed(1)}`);
  }
  assert.ok(seen.one > 0 && seen.own > 0 && seen.none > 0, `the sweep has each outcome: ${JSON.stringify(seen)}`);
});
