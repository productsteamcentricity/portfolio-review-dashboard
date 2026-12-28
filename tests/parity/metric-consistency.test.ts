// covers: E-23 E-33 E-35 E-39 E-40 E-41 E-42 E-55 E-57
// CR-0036, the owner's rule of 26 Dec 2026: "every metric is calculated once in a single data layer and read by all slides,
// screens and commentary". One seeded book goes through both dashboards whole; every statement of a metric of
// app/src/metrics/metrics.ts in the deck, the workbook and the screens is read back from what a user sees and must state the
// metric's one value at the decimals it prints. A second reading compares every figure the deck and the workbook of one
// dashboard print under the same name.
// The statements that still differ are the counted EXPECTED_GAP list of tests/helpers/metric-gaps.ts.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { deckDataInput } from '../fixtures/deck-data-book.ts';
import { secondBook, secondInput } from '../fixtures/deck-data-book-2.ts';
import { FILE_BLOCK_TEXT } from '../helpers/node-wiring.ts';
import { htmlLines, screenLines, type Line } from '../helpers/screen-text.ts';
import { EXPECTED_GAP, type Gap } from '../helpers/metric-gaps.ts';
import { averagesStated, benchmarksStated, bookLines, costStated, deckLines, states, statementsOf, totalsStated, type Statement } from '../helpers/metric-statements.ts';
import { METRICS, metricsOf, type MetricId } from '../../app/src/metrics/metrics.ts';
import type { Value } from '../../app/src/model/value.ts';
import { bookBytes } from '../fixtures/make-books.ts';
import { loadSheetJS } from '../helpers/sheetjs.ts';
import { bookById } from './both-books.ts';
import { same } from './both-dashboards.ts';
import { newSide, readBook, readDeck, type Side } from './both-facts.ts';
import { runLive, type BookInput } from './both-live.ts';
import { runNew } from './both-new.ts';

const TABLE = JSON.parse(FILE_BLOCK_TEXT('refdata-MF_ER_TABLE')!) as never;
const BOOKS: ReadonlyArray<readonly [string, () => BookInput]> = [
  ['deck-data-irr', () => deckDataInput('irr')], ['family-a', () => ({ ...bookById('family-a'), plan: [] })], ['sweep-1', () => ({ ...bookById('sweep-1'), plan: [] })],
];
type Read = { lines: Record<'live' | 'new', Line[]>; metrics: Record<MetricId, Value<number>>; statements: Array<Statement & { side: 'live' | 'new' }>; sides: Record<'live' | 'new', Side> };
const cache = new Map<string, Promise<Read>>();
const read = (id: string, input: () => BookInput): Promise<Read> => {
  if (!cache.has(id)) cache.set(id, (async () => {
    const n = await runNew(input());
    const l = await runLive(input());
    const s = n.store.get();
    const metrics = metricsOf({ review: s.review!, scope: s.lookthrough.result!.scopes.find((x) => x.basis.key === 'family')!, cost: { choice: s.cost, table: TABLE } });
    const lines: Record<'live' | 'new', Line[]> = {
      new: [...await deckLines(n.deck), ...bookLines(n.book), ...await screenLines(n.store)], live: [...await deckLines(l.deck), ...bookLines(l.book), ...htmlLines(l.html)],
    };
    const held = l.model.holdings as Array<Record<string, string>>;
    const names = { names: [...new Set(held.map((h) => h.name!))], clients: [...new Set(held.map((h) => h.client!))] };
    const next = await readDeck(n.deck, names, newSide());
    for (const c of n.clientDecks) await readDeck(c.deck, names, next, c.client);
    return { lines, metrics, statements: (['new', 'live'] as const).flatMap((side) => statementsOf(lines[side]).map((x) => ({ ...x, side }))),
      sides: { new: readBook(n.book, names, next), live: readBook(l.book, names, await readDeck(l.deck, names)) } };
  })());
  return cache.get(id)!;
};
const wrong = (r: Read): Read['statements'] => r.statements.filter((s) => { const v = r.metrics[s.metric]; return v.kind !== 'value' || !states(s.printed, v.v); });
const gapOf = (s: Statement): Gap | undefined => EXPECTED_GAP.find((g) => g.metric === s.metric && g.text.test(s.text));

describe('CR-0036: a metric states one value wherever it is printed', () => {
  for (const [id, input] of BOOKS) {
    test(`${id}: every slide, sheet and screen of both dashboards states the metric's one value`, async () => {
      const r = await read(id, input);
      const bad = wrong(r).filter((s) => !gapOf(s)).map((s) => `${s.side} ${s.place}: ${s.metric} ${s.printed}, the metric is ${JSON.stringify((r.metrics[s.metric] as { v?: number }).v ?? null)} (${METRICS[s.metric].basis}): ${s.text}`);
      assert.deepEqual(bad, []);
    });

    test(`${id}: the deck and the workbook of one dashboard print the same figure under one name`, async () => {
      const { sides } = await read(id, input);
      for (const side of ['new', 'live'] as const) {
        let compared = 0;
        const differ: string[] = [];
        for (const [key, f] of sides[side].facts) {
          const g = f.file === 'deck' ? sides[side].facts.get(key.replace(/^deck/, 'workbook')) : undefined;
          if (!g || f.text === '' || g.text === '') continue; // an empty cell states nothing (a wide table names its distributor once)
          compared++;
          if (!same(f.text.split('\n')[0]!.replace(/ \d+ compan(y|ies) in common$/, ''), g.text) && !(f.text === '—' && g.text === 'NA') && !(f.text === '-' && Number(g.text) === 0)) differ.push(`${side} ${key}: ${f.text} / ${g.text}`);
        }
        assert.deepEqual(differ, []);
        assert.ok(compared > 500, `${side}: ${compared} compared`);
      }
    });
  }

  /* round 2: three readings the metric list cannot hold, because each has a value a scope, a fund or a book may lack */
  const oneValue = (xs: ReadonlyArray<{ key: string; value: string; place: string }>): string[] => {
    const by = new Map<string, Map<string, string>>();
    for (const x of xs) { const m = by.get(x.key) ?? new Map<string, string>(); if (!m.has(x.value)) m.set(x.value, x.place); by.set(x.key, m); }
    return [...by].filter(([, m]) => m.size > 1).map(([k, m]) => `${k}: ${[...m].map(([v, p]) => `${v} (${p})`).join(' / ')}`);
  };
  for (const [id, input] of [['deck-data-partial', () => deckDataInput('partial')], ['deck-data-2-partial', () => secondInput('partial')], ['deck-data-2-irr', () => secondInput('irr')]] as const) {
    test(`${id}: the XIRR of a total or a subtotal is one figure, or NA, on every sheet and screen of both`, async () => {
      const { lines } = await read(id, input);
      const all = (['new', 'live'] as const).flatMap((s) => totalsStated(lines[s]).map((x) => ({ ...x, place: `${s} ${x.place}` })));
      assert.ok(new Set(all.map((x) => x.place.split(':')[0])).size >= 5 && new Set(all.map((x) => x.key)).size >= 5, `${all.length} read`);
      if (/partial/.test(id)) assert.ok(all.some((x) => x.value === 'NA'), 'a total under 90% cover is among them');
      assert.deepEqual(oneValue(all), []);
    });
  }
  for (const [id, input] of [...BOOKS, ['deck-data-2-irr', () => secondInput('irr')]] as ReadonlyArray<readonly [string, () => BookInput]>) {
    test(`${id}: a fund is set against one index wherever its return is set against a benchmark, and the tracking table gives the same gap`, async () => {
      const { lines } = await read(id, input);
      const all = (['new', 'live'] as const).flatMap((s) => benchmarksStated(lines[s]).map((x) => ({ ...x, place: `${s} ${x.place}` })));
      assert.ok(all.filter((x) => x.kind === 'index').length > 5 && all.some((x) => x.kind === 'gap') && all.some((x) => x.kind === 'behind'), `${all.length} read`);
      assert.deepEqual(oneValue(all.filter((x) => x.kind === 'index')), []);
      // how many funds are behind on each period: a fund with a benchmark on one dashboard and none on the other shows here
      assert.deepEqual(oneValue(all.filter((x) => x.kind === 'behind')), []);
      // the gap in basis points, from the table's exact figures or from the two printed ones: a basis point apart at most
      const gaps = new Map<string, number[]>();
      for (const x of all) if (x.kind === 'gap') gaps.set(x.key, [...(gaps.get(x.key) ?? []), Number(x.value)]);
      assert.ok([...gaps.values()].some((g) => g.length > 1), 'a gap is stated twice');
      assert.deepEqual([...gaps].filter(([, g]) => Math.max(...g) - Math.min(...g) > 1).map(([k, g]) => `${k}: ${g.join(', ')}`), []);
    });
  }
  for (const [id, input] of [...BOOKS, ['deck-data-2-irr', () => secondInput('irr')]] as ReadonlyArray<readonly [string, () => BookInput]>) {
    test(`${id}: a category has one average of its active funds, on every slide, screen and sentence of both`, async () => {
      const { lines } = await read(id, input);
      const all = (['new', 'live'] as const).flatMap((s) => averagesStated(lines[s]).map((x) => ({ ...x, place: `${s} ${x.place}` })));
      for (const s of ['new screen', 'live slide', 'live screen'] /* CR-0039: the new deck prints no row of averages; its colours are the view-model's */) assert.ok(all.some((x) => x.place.startsWith(s)), `${s}: ${[...new Set(all.map((x) => x.place))].join('; ')}`);
      assert.deepEqual(oneValue(all), []);
      assert.deepEqual(all.filter((x) => x.value === 'missing'), []);
    });
  }
  const none = (): BookInput => ({ ...secondInput('base'), id: 'no-ratio', base: bookBytes(loadSheetJS(), [{ ...secondBook()[0]!, name: 'Sample Unknown Opportunities Fund', amc: 'Sample House', cat: 'Thematic Fund' }]) });
  const retail = (): BookInput => ({ ...secondInput('base'), id: 'retail', base: bookBytes(loadSheetJS(), secondBook().filter((r) => /Floating Rate|Value Fund|PSU Bank/.test(r.name))) });
  for (const [id, input] of [['no-ratio', none], ['retail', retail], ['deck-data-2-irr', () => secondInput('irr')]] as const) {
    test(`${id}: the portfolio cost and its rupees a year are one figure, or none, on every slide, sheet and screen of both`, async () => {
      const { lines } = await read(id, input);
      const all = (['new', 'live'] as const).flatMap((s) => costStated(lines[s]).map((x) => ({ ...x, place: `${s} ${x.place}` })));
      for (const s of ['new', 'live']) assert.ok(all.some((x) => x.place.startsWith(s) && /IPS/.test(x.key)) && all.some((x) => x.place.startsWith(s) && /TOTAL/.test(x.key)), `${s}: ${all.map((x) => x.key).join('; ')}`);
      assert.deepEqual(oneValue(all.map((x) => ({ ...x, key: x.unit }))), []);
      if (id === 'no-ratio') assert.ok(all.every((x) => x.value === 'NA'), JSON.stringify(all));
    });
  }

  test('the statements are found: each metric in the deck, the workbook and on the screens of both dashboards', async () => {
    const r = await read(...(BOOKS[0] as [string, () => BookInput]));
    for (const id of Object.keys(METRICS) as MetricId[]) for (const side of ['new', 'live'] as const) {
      const at = r.statements.filter((s) => s.metric === id && s.side === side);
      const kinds = new Set(at.map((s) => s.place.split(' ')[0]));
      assert.ok((kinds.has('slide') || (side === 'new' && id === 'fundPairs' /* CR-0041: how many pairs were compared is on the screen and in the workbook, no longer in a sentence of the deck */)) && kinds.has('screen') && at.length >= 2, `${side} ${id}: ${at.map((s) => s.place).join('; ') || 'nowhere'}`);
    }
  });

  test('the expected gaps: exactly these statements, no more and no fewer', async () => {
    const all = (await Promise.all(BOOKS.map(async ([id, input]) => wrong(await read(id, input))))).flat();
    for (const g of EXPECTED_GAP.filter((x) => x.test.endsWith('metric-consistency.test.ts'))) { assert.equal(all.filter((s) => gapOf(s) === g).length, g.places, `${g.id}: ${all.filter((s) => gapOf(s) === g).map((s) => `${s.side} ${s.place} ${s.printed}`).join('; ')}`); assert.ok(g.why.length > 20 && /^B\d/.test(g.closes), g.id); }
    assert.equal(EXPECTED_GAP.length, 2);
  });

  test('a slide that states another value is caught', () => {
    const at = (text: string): Statement[] => statementsOf([{ place: 'slide 1', text }]);
    assert.deepEqual(at('The portfolio costs 114 basis points a year on its Rs 10 Cr.').map((s) => [s.metric, s.printed]), [['portfolioCost', '114']]);
    assert.deepEqual(at('Across Portfolio | Concentration Risk | Single AMC exposure | 0-25% | 40.65% | +15.65%').map((s) => [s.metric, s.printed]), [['fundHouseCap', '25'], ['largestFundHouse', '40.65']]);
    assert.deepEqual(at('Seven of the 15 pairs share 35% or more').map((s) => [s.metric, s.printed]), [['fundPairs', '15']]);
    assert.ok(states('97', 96.566) && states('96.57', 96.566) && !states('104', 96.566) && !states('96.6', 96.51));
    assert.deepEqual(at('brings the holding from 12.70% back to the 10% cap'), []);
    assert.deepEqual(at('brings the holding from 12.70% to the 6% target weight set by its composite score'), []);
  });
});
