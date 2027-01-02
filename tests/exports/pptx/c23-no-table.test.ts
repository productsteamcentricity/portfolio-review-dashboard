// covers: E-71
// CR-0079: a proposed fund with returns on file whose kind no table carries is said to be in no table, never to have no data.
// Invented names and figures; the performance tables are those of the committed synthetic family (family-a).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computePerformance, type PerfRecord, type PerformanceResult } from '../../../app/src/engine/returns/performance.ts';
import { resolveHoldings } from '../../../app/src/engine/match/resolve-holdings.ts';
import { buildPerformanceVM, type PerformanceVM } from '../../../app/src/views/performance.ts';
import { proposedPerfVM, type ProposedFund } from '../../../app/src/views/rebalancing-after.ts';
import { c23VM } from '../../../app/src/exports/pptx/screen-deck.ts';
import { c23Renderer, renderC22 } from '../../../app/src/exports/pptx/components/C-22-performance-sheet.ts';
import { proposedFundsRows } from '../../../app/src/exports/xlsx/sheets/proposed-funds.ts';
import { performanceSheet } from '../../../app/src/exports/xlsx/sheets/performance.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import type { Slide } from '../../helpers/slide-inventory.ts';
import { committedMatchContext } from '../../helpers/match-blocks.ts';
import { fixtureById, nodeWiring, reviewOf } from '../../helpers/node-wiring.ts';
import { assertLint, deckOf } from './sheet-deck.ts';

const W = nodeWiring();
const { review } = reviewOf(W, fixtureById('family-a'));
const { holdings } = resolveHoldings(review.holdings, committedMatchContext());
const RES = W.performance!(holdings, { blocks: {}, dates: {} }) as PerformanceResult;
const foot = (s: Slide): string => s.shapes.find((o) => o.name === 'chrome footnote')?.text ?? '';

const one = holdings.find((h) => h.instrument?.vendorKey)!;
const fund = (id: string, name: string, key: string) => ({ ...one, id: id as typeof one.id, instrumentName: name, product: 'Mutual Fund', categoryLabel: null, assetClass: 'Others' as const, instrument: { ...one.instrument!, vendorKey: key } });

test('the engine marks a fund of no table\'s kind that has a return on file, and no other', () => {
  const record = (r: Record<string, number | null>): PerfRecord => ({ type: 'other', r });
  const out = computePerformance([fund('h1', 'Sample Overseas FoF', 'A'), fund('h2', 'Sample New FoF', 'B'), fund('h3', 'Sample Unknown FoF', 'C')], {
    MF: { A: record({ '1Y': 7 }), B: record({ '1Y': null }) }, MF_DIRECT: null, PMS: null, AIF: null, SIF: null, STOCK: null, BENCH: null, asOn: {}, rules: committedMatchContext().rules,
  });
  assert.deepEqual(out.leftOut.map((x) => [x.name, x.onFile ?? false]), [['Sample Overseas FoF', true], ['Sample New FoF', false], ['Sample Unknown FoF', false]]);
});

const proposed = (onFile: readonly string[], none: readonly string[]) => {
  const names = [...onFile, ...none];
  const funds = names.map((name, i): ProposedFund => ({ name, holdingIds: [`p${i}` as typeof one.id], paise: 4_000_000_00, existing: false, from: ['Sample Old Fund'] }));
  const leftOut = onFile.map((name, i) => ({ holdingId: `p${i}` as typeof one.id, name, reason: 'mf-class-unknown' as const, classLabel: null, onFile: true as const }));
  const dated: PerformanceResult = { ...RES, leftOut, regular: RES.regular.filter((b) => ['Equity MF', 'Hybrid MF', 'Debt MF'].includes(b.key)) };
  return proposedPerfVM(funds, buildPerformanceVM(dated, 'regular'), dated, 'crore');
};
const draw = async (p: ReturnType<typeof proposed>) => (await deckOf((pp) => ({ ...c23Renderer(c23VM(p), cambria)(pp as never, { id: 'C-23' } as never, { logo: null, previewMarker: null } as never) as { pages: number }, overflowNotes: [] }))).inv.slides;
/** The footnote without its sentences on the funds in no table and the tables' titles (one line or three, by the room there is). */
const rest = (s: Slide): string => foot(s).replace(/ ?(No performance data|In no table of this review)[^.]*\./g, '').replace(/^.*? as on 15 Dec 2026\. (?=Returns)/, '');

test('the foot of the slide: the two kinds by their own names, and no line or page lost against the one sentence', async () => {
  const short = proposed(['Sample Overseas FoF'], ['Sample Unlisted Scheme']);
  assert.deepEqual(short.noData.map((u) => u.onFile ?? false), [true, false]);
  const both = await draw(short);
  assert.ok(foot(both.at(-1)!).includes(' No performance data for: Sample Unlisted Scheme; Sample Unknown Opportunities Fund. In no table of this review: Sample Overseas FoF. '), foot(both.at(-1)!));
  const only = await draw(proposed(['Sample Overseas FoF'], []));
  assert.ok(foot(only.at(-1)!).includes(' No performance data for: Sample Unknown Opportunities Fund. In no table of this review: Sample Overseas FoF. '), foot(only.at(-1)!));
  const long = (what: string, n: number): string[] => Array.from({ length: n }, (_x, i) => `Sample Very Long Named ${what} Opportunities Scheme Number ${i + 1} Regular Plan Growth Option`);
  for (const [a, b] of [[1, 0], [12, 0], [40, 0], [1, 1], [6, 6], [20, 20]] as const) {
    const vm = proposed(long('Overseas', a), long('Unlisted', b));
    const now = await draw(vm);
    const before = await draw({ ...vm, noData: vm.noData.map(({ onFile: _o, ...u }) => u) }); // the one sentence of before
    assert.equal(now.length, before.length, `${a}+${b}: pages`);
    now.forEach((s, i) => assert.equal(rest(s), rest(before[i]!), `${a}+${b}, slide ${i + 1}`));
    assert.match(foot(now.at(-1)!), /In no table of this review: /);
    for (const s of now) assertLint(s);
  }
});

test('the section\'s note and the workbook\'s sheet say which is which', () => {
  const p = proposed(['Sample Overseas FoF'], ['Sample Unlisted Scheme']);
  const notes = c23VM(p).notes;
  assert.ok(notes.includes('In no table of this review (they have returns on file, but none of the tables carries their kind): Sample Overseas FoF 0.40 Crore, proposed against Sample Old Fund.'), notes.join('\n'));
  assert.ok(notes.some((n) => n.startsWith('No performance data (') && n.includes('Sample Unlisted Scheme') && !n.includes('Overseas')), notes.join('\n'));
  const cells = proposedFundsRows({ proposed: p, unit: 'crore' }).map((r) => r.map((c) => (c && 'v' in c ? c.v : null)));
  const first = cells.map((r) => r[0]);
  assert.ok(first.includes('No performance data (1)') && first.includes('In no table of this review (1)'));
  assert.equal(cells.find((r) => r[3] === 'Sample Overseas FoF')![2], 'In no table of this review');
  assert.equal(cells.find((r) => r[3] === 'Sample Unlisted Scheme')![2], 'No performance data');
  assert.equal(cells.find((r) => r[0] === 'In no table of this review (1)')![1], 'These funds have returns on file, but none of the tables carries their kind.');
});

test('a held and a proposed fund of that kind beside one without a record: true words, each fund once, no line lost', async () => {
  const out = (id: string, name: string, onFile: boolean) => ({ holdingId: id as typeof one.id, name, reason: 'mf-class-unknown' as const, classLabel: null, ...(onFile ? { onFile: true as const } : {}) });
  const tables = RES.regular.filter((b) => ['Equity MF', 'Hybrid MF', 'Debt MF'].includes(b.key));
  const lone = 'has returns on file, but none of the tables carries its kind';
  const held: PerformanceResult = { ...RES, regular: tables, leftOut: [out('h1', 'Sample Held FoF', true), out('h2', 'Sample Unrecorded Fund', false)] };
  const vm = buildPerformanceVM(held, 'regular');
  assert.ok(vm.notes.includes(`1 mutual fund ${lone}: Sample Held FoF.`), vm.notes.join('\n'));
  assert.ok(vm.notes.includes('1 mutual fund has no asset class and no reference match, so it is in no table: Sample Unrecorded Fund.'), vm.notes.join('\n'));
  assert.deepEqual(vm.noTable, ['2 mutual funds are in no table.']);
  assert.deepEqual(buildPerformanceVM({ ...held, leftOut: [held.leftOut[0]!] }, 'regular').noTable, ['1 mutual fund with returns on file is in no table.']);
  assert.deepEqual(buildPerformanceVM({ ...held, leftOut: [held.leftOut[1]!] }, 'regular').noTable, ['1 mutual fund of no known asset class is in no table.']);
  // the slide of section 5 against the count sentence of before: the same pages and every other line
  const slides = async (v: PerformanceVM) => (await deckOf((p) => renderC22(p, v, { logo: null, measure: cambria, previewMarker: null }))).inv.slides;
  const now = await slides(vm), before = await slides({ ...vm, noTable: ['2 mutual funds of no known asset class are in no table.'] });
  assert.equal(now.length, before.length);
  now.forEach((s, i) => assert.equal(foot(s).replace(' 2 mutual funds are in no table.', ''), foot(before[i]!).replace(' 2 mutual funds of no known asset class are in no table.', '')));
  const sheet = JSON.stringify(performanceSheet(held).rows);
  assert.ok(sheet.includes('In no performance table: a mutual fund with returns on file, but none of the tables carries its kind.'));
  assert.equal(sheet.split('no asset class and no reference match').length, 2, 'only the fund without a record');
  // proposed: the fund with returns is named in its own sentence alone, on a slide without a table and in the workbook
  for (const regular of [tables, []]) {
    const res: PerformanceResult = { ...RES, regular, leftOut: [out('p0', 'Sample Overseas FoF', true), out('p1', 'Sample Typed Fund', false)] };
    const funds = ['Sample Overseas FoF', 'Sample Typed Fund'].map((name, i): ProposedFund => ({ name, holdingIds: [`p${i}` as typeof one.id], paise: 4_000_000_00, existing: false, from: ['Sample Old Fund'] }));
    const p = proposedPerfVM(funds, buildPerformanceVM(res, 'regular'), res, 'crore');
    assert.ok(!c23VM(p).notes.some((n) => n.includes(lone)), c23VM(p).notes.join('\n'));
    for (const s of await draw(p)) {
      const text = [...s.shapes.map((o) => o.text ?? ''), s.notes].join('\n');
      assert.ok(text.split('Sample Overseas FoF').length <= 2, text);
      assert.ok(!text.includes(lone), text);
    }
    assert.ok(!JSON.stringify(proposedFundsRows({ proposed: p, unit: 'crore' })).includes(lone));
  }
});
