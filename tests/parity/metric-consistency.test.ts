// covers: E-23 E-33 E-35 E-39 E-40 E-41 E-42 E-55 E-57
// CR-0036, the owner's rule of 26 Dec 2026: "every metric is calculated once in a single data layer and read by all slides,
// screens and commentary". One seeded book goes through both dashboards whole; every statement of a metric of
// app/src/metrics/metrics.ts in the deck, the workbook and the screens is read back from what a user sees and must state the
// metric's one value at the decimals it prints. A second reading compares every figure the deck and the workbook of one
// dashboard print under the same name.
// EXPECTED_GAP: the statements that still differ, each with its reason and the batch of the deck programme that closes it. The
// count is exact: a gap closed is taken out here, a new disagreement fails. Never add one to make a change pass.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { deckDataInput } from '../fixtures/deck-data-book.ts';
import { FILE_BLOCK_TEXT } from '../helpers/node-wiring.ts';
import { htmlLines, screenLines, type Line } from '../helpers/screen-text.ts';
import { bookLines, deckLines, states, statementsOf, type Statement } from '../helpers/metric-statements.ts';
import { METRICS, metricsOf, type MetricId } from '../../app/src/metrics/metrics.ts';
import type { Value } from '../../app/src/model/value.ts';
import { bookById } from './both-books.ts';
import { same } from './both-dashboards.ts';
import { newSide, readBook, readDeck, type Side } from './both-facts.ts';
import { runLive, type BookInput } from './both-live.ts';
import { runNew } from './both-new.ts';

type Gap = { id: string; metric: MetricId; text: RegExp; places: number; why: string; closes: string };
/** `places`: the statements of it over the books and both dashboards. */
const EXPECTED_GAP: readonly Gap[] = [
  { id: 'MG-1', metric: 'equityShare', text: /The portfolio holds [\d.]+% in equity|Equity is [\d.]+% of the portfolio/, places: 15, closes: 'B6 (commentary)',
    why: 'page 1 states equity with the hybrids looked through, against the profile\'s band; the allocation sentence states the asset class: two bases, only the item\'s third sentence names the first' },
];

const TABLE = JSON.parse(FILE_BLOCK_TEXT('refdata-MF_ER_TABLE')!) as never;
const BOOKS: ReadonlyArray<readonly [string, () => BookInput]> = [
  ['deck-data-irr', () => deckDataInput('irr')], ['family-a', () => ({ ...bookById('family-a'), plan: [] })], ['sweep-1', () => ({ ...bookById('sweep-1'), plan: [] })],
];
type Read = { metrics: Record<MetricId, Value<number>>; statements: Array<Statement & { side: 'live' | 'new' }>; sides: Record<'live' | 'new', Side> };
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
    return { metrics, statements: (['new', 'live'] as const).flatMap((side) => statementsOf(lines[side]).map((x) => ({ ...x, side }))),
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
          if (!same(f.text.split('\n')[0]!.replace(/ \d+ compan(y|ies) in common$/, ''), g.text) && !(f.text === '—' && g.text === 'NA')) differ.push(`${side} ${key}: ${f.text} / ${g.text}`);
        }
        assert.deepEqual(differ, []);
        assert.ok(compared > 500, `${side}: ${compared} compared`);
      }
    });
  }

  test('the statements are found: each metric in the deck, the workbook and on the screens of both dashboards', async () => {
    const r = await read(...(BOOKS[0] as [string, () => BookInput]));
    for (const id of Object.keys(METRICS) as MetricId[]) for (const side of ['new', 'live'] as const) {
      const at = r.statements.filter((s) => s.metric === id && s.side === side);
      const kinds = new Set(at.map((s) => s.place.split(' ')[0]));
      assert.ok(kinds.has('slide') && kinds.has('screen') && at.length >= 2, `${side} ${id}: ${at.map((s) => s.place).join('; ') || 'nowhere'}`);
    }
  });

  test('the expected gaps: exactly these statements, no more and no fewer', async () => {
    const all = (await Promise.all(BOOKS.map(async ([id, input]) => wrong(await read(id, input))))).flat();
    for (const g of EXPECTED_GAP) { assert.equal(all.filter((s) => gapOf(s) === g).length, g.places, g.id); assert.ok(g.why.length > 20 && /^B\d/.test(g.closes), g.id); }
    assert.equal(EXPECTED_GAP.length, 1);
  });

  test('a slide that states another value is caught', () => {
    const at = (text: string): Statement[] => statementsOf([{ place: 'slide 1', text }]);
    assert.deepEqual(at('The portfolio costs 114 basis points a year on its Rs 10 Cr.').map((s) => [s.metric, s.printed]), [['portfolioCost', '114']]);
    assert.deepEqual(at('Across Portfolio | Concentration Risk | Single AMC exposure | 0-25% | 40.65% | +15.65%').map((s) => [s.metric, s.printed]), [['fundHouseCap', '25'], ['largestFundHouse', '40.65']]);
    assert.deepEqual(at('Seven of the 15 pairs share 35% or more').map((s) => [s.metric, s.printed]), [['fundPairs', '15']]);
    assert.ok(states('97', 96.566) && states('96.57', 96.566) && !states('104', 96.566) && !states('96.6', 96.51));
    assert.deepEqual(at('brings the holding from 12.70% back to the 10% cap'), []);
  });
});
