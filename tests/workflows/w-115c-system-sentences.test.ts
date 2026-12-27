// covers: W-115c
// W-115c: the system-message sentences leave the client slides (Performance C-22, Overlap matrix C-17, Contributors and
// laggards C-24). The Moderator's decisions D102, D122 and D126 under the owner's delegation of 10 Dec 2026 (he can overturn
// each), with the ticket check TC-21's amendments c1 to c6: the old sentences are absent from every slide and its speaker
// notes, the new ones are present where the family prints them, and the check fails when an old sentence is put back.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { families, fullDeckOf } from '../helpers/w115a-families.ts';
import { loadPptxGenJS } from '../helpers/pptxgenjs.ts';
import { slideInventory } from '../helpers/slide-inventory.ts';
import { buildPerformanceVM } from '../../app/src/views/performance.ts';
import { resolveHoldings } from '../../app/src/engine/match/resolve-holdings.ts';
import { committedMatchContext } from '../helpers/match-blocks.ts';
import { fixtureById, nodeWiring, reviewOf } from '../helpers/node-wiring.ts';

/** The old sentences no slide or speaker note may print (each a fixed phrase of the code before W-115c). */
const ABSENT: ReadonlyArray<[string, RegExp]> = [
  ['P2 not matched', /not matched to reference data/],
  ['P2 a fund with no returns', /\bfunds? (?:has|have) no returns in the data/],
  ['P3 benchmark series', /Benchmark series not in the data/],
  ['P4 named yet', /named yet/],
  ['P5 not recognised', /not recognised/],
  ['O1 the engine', /the engine/],
  ['O2 this version', /this version/],
  ['R1 set yet', /set yet/],
  ['U0 zero flows', /Flows without a distributor: 0 fund flows/],
];

/** The new sentences each family prints (pasted from the decks of the families). CR-0018: a PMS table has benchmark rows of its
 * own (PA_BENCH), whatever monitor is uploaded, so F02 and F12 no longer print "Benchmark returns not in the data"; that sentence
 * on a slide is pinned by tests/exports/pptx/c22-performance.test.ts and tests/acceptance/ac-11-unmatched-group.test.ts. */
const PRESENT: Readonly<Record<string, readonly string[]>> = {
  'F02-only-pms': [
    '2 holdings are not matched to the return data, so their returns are not shown: Alpha and Orion Invented Value PMS.',
  ],
  // CR-0038: the overlap slide has a one-line footnote; its definition and the index line stay on screen and in the workbook
  'F05-two-matched-overlap': ['Highest overlap among the equity funds: '],
  'F12-two-families-zulu': [
    'No benchmark is shown for the category Other.',
    '1 holding is not matched to the return data, so its returns are not shown: ZQ1-PMS.',
  ],
  'F14-gold-and-cash': [
    'No benchmark is shown for the categories Gold ETF and Silver FoF.',
    '1 holding is not matched to the return data, so its returns are not shown: Orion Invented Silver FoF-Reg(G).',
  ],
};

/** Every text of a deck: shapes, table cells, chart labels and speaker notes. */
async function deckTexts(bytes: Uint8Array): Promise<string[]> {
  const inv = await slideInventory(bytes, loadPptxGenJS().JSZip as never);
  const out: string[] = [];
  for (const s of inv.slides) {
    for (const sh of s.shapes) if (sh.kind !== 'table' && sh.text) out.push(sh.text);
    for (const t of s.tables) for (const r of t.rows) for (const c of r.cells) out.push(c.text);
    for (const ch of s.charts) out.push(...ch.labels.map((x: { text?: string }) => x.text ?? ''), ...ch.categories);
    if (s.notes) out.push(s.notes);
  }
  return out;
}

/** The faults of a deck's texts: an old sentence found, or a new one missing. */
export function sentenceFaults(texts: readonly string[], present: readonly string[]): string[] {
  const all = texts.join('\n').replace(/\s+/g, ' ');
  return [
    ...ABSENT.filter(([, re]) => re.test(all)).map(([id]) => `old sentence: ${id}`),
    ...present.filter((p) => !all.includes(p)).map((p) => `missing: ${p}`),
  ];
}

describe('W-115c: the families\' decks', () => {
  const byId = new Map(families().map((f) => [f.id, f]));
  const texts = new Map<string, Promise<string[]>>();
  const of = (id: string): Promise<string[]> => {
    if (!texts.has(id)) texts.set(id, fullDeckOf(byId.get(id)!).then((d) => deckTexts(d.bytes)));
    return texts.get(id)!;
  };
  for (const id of Object.keys(PRESENT)) {
    test(`${id}: no old sentence on a slide or in its notes; the new sentences present`, { timeout: 120_000 }, async () => {
      assert.deepEqual(sentenceFaults(await of(id), PRESENT[id]!), []);
    });
  }
  test('F12: the reconcile note and the zero distributor line are not on the Contributors slide (D126 (3))', { timeout: 120_000 }, async () => {
    const all = (await of('F12-two-families-zulu')).join('\n');
    assert.ok(!/reconcile rule|taken as reconciled|Flows without a distributor/.test(all), 'neither note printed');
    assert.ok(all.includes('CONTRIBUTORS AND LAGGARDS'), 'the slide is in the deck');
  });
  test('negative controls: each old sentence put back into a family\'s texts is found; a new sentence taken out is missed', { timeout: 120_000 }, async () => {
    const base = await of('F12-two-families-zulu');
    const OLD = [
      '1 fund is not matched to reference data and is not shown: ZQ1-PMS.',
      '1 fund has no returns in the data and is not shown: Alpha.',
      'Benchmark series not in the data, so not shown: Nifty 500 - TRI (Other).',
      'No benchmark is named yet for Gold ETF.',
      'The category Other was not recognised, so no benchmark is shown for it.',
      'A pair from 99.50% up prints 100.00%: the engine reads the two as the same portfolio.',
      'Overlap with an index: not computed, because index overlap is not shown in this version.',
      'No reconcile rule is set yet, so the flows are taken as reconciled.',
      'Flows without a distributor: 0 fund flows over 0 instruments, 0.00% of the family\'s money paid in.',
    ];
    assert.equal(OLD.length, ABSENT.length);
    OLD.forEach((old, i) => assert.deepEqual(sentenceFaults([...base, old], PRESENT['F12-two-families-zulu']!), [`old sentence: ${ABSENT[i]![0]}`], old));
    const gone = base.map((t) => t.replace('No benchmark is shown for the category Other.', ''));
    assert.deepEqual(sentenceFaults(gone, PRESENT['F12-two-families-zulu']!), ['missing: No benchmark is shown for the category Other.']);
  });
});

describe('W-115c: the performance notes, screen and deck', () => {
  const W = nodeWiring();
  const { review } = reviewOf(W, fixtureById('family-a'));
  const { holdings } = resolveHoldings(review.holdings, committedMatchContext());
  const res = W.performance!(holdings, { blocks: {}, dates: {} })!;

  test('amendment c2: the deck\'s "category" sentence prints before "No benchmark is shown for X: an equity index ..." on one page; the screen keeps both reasons', () => {
    const pms = res.regular.find((b) => b.key === 'PMS')!;
    const g = pms.groups[0]!;
    // a hand bucket: one group with no benchmark named, one not recognised, one not all equity (no fund row is drawn)
    const groups = [
      { ...g, label: 'Zeta Gold', noBenchmarkReason: 'not-named' as const, missingBenchmarks: [], benchmarks: [] },
      { ...g, label: 'Zeta Other', noBenchmarkReason: 'not-recognised' as const, missingBenchmarks: [], benchmarks: [] },
      { ...g, label: 'Zeta Credit', noBenchmarkReason: 'not-all-equity' as const, missingBenchmarks: [], benchmarks: [] },
    ];
    const one = { ...res, regular: [{ ...pms, groups }], direct: null };
    const deck = buildPerformanceVM(one, 'regular', { deck: true }).buckets[0]!.notes;
    const screen = buildPerformanceVM(one, 'regular').buckets[0]!.notes;
    const EQ = 'No benchmark is shown for Zeta Credit: an equity index is used for a PMS or AIF group only when every holding in it is an equity holding.';
    const CAT = 'No benchmark is shown for the categories Zeta Gold and Zeta Other.';
    assert.ok(deck.includes(CAT) && deck.includes(EQ) && deck.indexOf(CAT) < deck.indexOf(EQ), deck.join(' | '));
    assert.ok(!deck.some((n) => /named yet|not recognised/.test(n)), deck.join(' | '));
    assert.ok(screen.includes('No benchmark is named yet for Zeta Gold.'), screen.join(' | '));
    assert.ok(screen.includes('The category Zeta Other was not recognised, so no benchmark is shown for it.'), screen.join(' | '));
    assert.ok(screen.includes(EQ) && !screen.includes(CAT), screen.join(' | '));
    // one category alone keeps the singular
    const single = buildPerformanceVM({ ...one, regular: [{ ...pms, groups: [groups[1]!] }] }, 'regular', { deck: true }).buckets[0]!.notes;
    assert.ok(single.includes('No benchmark is shown for the category Zeta Other.'), single.join(' | '));
  });

  test('the deck flag absent is the screen: every note but the two category reasons is the same in both', () => {
    for (const plan of ['regular', 'direct'] as const) {
      const s = buildPerformanceVM(res, plan), d = buildPerformanceVM(res, plan, { deck: true });
      // CR-0043: the deck's debt table adds the 2Y return; every other cell is the screen's
      const cells2Y = (rows: readonly unknown[]) => rows.map((r) => { const x = r as { cells?: Record<string, unknown> }; if (!x.cells) return r; const { '2Y': _y, ...cells } = x.cells; return { ...x, cells }; });
      assert.ok(!s.buckets.some((b) => b.key === 'Debt MF' && JSON.stringify(b.rows).includes('"2Y"')), 'the screen\'s debt table has no 2Y');
      // and each deck row of a fund carries the keys of its holdings, which no slide prints (the tint of a fund sold whole)
      const keyless = (rows: readonly unknown[]) => rows.map((r) => { const { holdingIds, ...rest } = r as { kind: string; holdingIds?: readonly string[] }; assert.equal((holdingIds ?? []).length > 0, rest.kind === 'fund'); return rest; });
      assert.deepEqual(d.buckets.map((b) => keyless(b.key === 'Debt MF' ? cells2Y(b.rows) : b.rows)), s.buckets.map((b) => b.rows), 'rows and figures equal');
      const strip = (n: readonly string[]) => n.filter((x) => !/^No benchmark is (named yet|shown for the categor)|was not recognised|were not recognised/.test(x));
      assert.deepEqual(d.buckets.map((b) => strip(b.notes)), s.buckets.map((b) => strip(b.notes)));
    }
  });
});
