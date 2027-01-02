// covers: AC-20 U-07
// CR-0055: Cost Efficiency (C-47) on its one page, on portfolios made here with invented names and figures. Known answers by hand: a
// value of 2.00 Crore at 1.50% is a fee of 3.00 Lakh; five fees and the line of the others are the total as printed; a holding with no fee
// on file is in no total and is counted in the footnote. Every check is shown failing on a seeded fault.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { addingUp, costSlideOf, pageLine, type CostSlideVM } from '../../../app/src/commentary/cost-efficiency.ts';
import { hasFees } from '../../../app/src/commentary/cost-fees.ts';
import { deckWords } from '../../../app/src/commentary/observations.ts';
import { analystPlan, type PlanOnDeck } from '../../../app/src/commentary/plan.ts';
import { c47Renderer, OWN_WORDS_IN_NOTES, renderC47 } from '../../../app/src/exports/pptx/components/C-47-cost-efficiency.ts';
import { FIT } from '../../../app/src/exports/pptx/fit.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import type { PortfolioFacts, Stage2CostLine } from '../../../app/src/insights/facts.ts';
import { costEvidence } from '../../../app/src/insights/pages-stage2-tables.ts';
import type { S2DeckPage } from '../../../app/src/views/cio-stage2-vm.ts';
import { layoutFindings } from '../../acceptance/deck-acceptance-checks.ts';
import { C47_TABLE, costSlideFaults, linesOf, textNamed, tilesOf, type CostSheet } from '../../helpers/cost-slide-checks.ts';
import type { Slide } from '../../helpers/slide-inventory.ts';
import { assertContentArea, assertLint, deckOf } from './sheet-deck.ts';

/** A holding: its value in Crore and its ratio in % (null: none on file); `direct`: the Direct plan's; `behind`: gaps to the benchmark. */
type Line = { name: string; cr: number; pct: number | null; source?: string; direct?: number; behind?: [number, number, number]; passive?: boolean };
const have = (v: unknown) => ({ kind: 'value', v, prov: {} });
const none = { kind: 'missing', reason: 'none' };
function portfolio(lines: readonly Line[], ceiling: number | null = null): PortfolioFacts {
  const cost: Stage2CostLine[] = lines.map((l) => ({
    name: l.name, group: l.source === 'pms-default' ? 'PMS' : 'MF', cr: l.cr, er: l.pct === null ? null : l.pct / 100, edited: false,
    source: l.source ?? (l.pct === null ? 'none' : l.pct === 0 ? 'no-fee' : 'er-file'), rupeesPerYear: l.pct === null ? null : l.cr * 1e5 * l.pct,
  }));
  const priced = lines.filter((l) => l.pct !== null), pricedCr = priced.reduce((t, l) => t + l.cr, 0);
  return {
    holdings: lines.map((l, i) => ({ id: `h${i}`, name: l.name, fundKey: `f${i}`, plan: have('regular') })),
    funds: lines.map((l, i) => ({ key: `f${i}`, label: l.name, holdingIds: [`h${i}`], passive: l.passive ?? false, perf: none, reading: { rank: none, alpha3y: none }, ter: { regular: none, direct: l.direct === undefined ? none : have(l.direct * 100) } })),
    detail: { profile: ceiling === null ? none : have({ profile: 'Balanced', costCeilingBp: ceiling * 100 }) },
    stage2: { cost: have({ bookCr: lines.reduce((t, l) => t + l.cr, 0), pricedCr, totalBp: (priced.reduce((t, l) => t + l.cr * l.pct!, 0) / pricedCr) * 100, lines: cost }) },
  } as unknown as PortfolioFacts;
}
const PAGE: S2DeckPage = { id: 'cost', title: 'Cost efficiency', sections: [{ kind: 'info' as never, heading: 'Behind the key observation', items: [{ text: 'A sentence of the page.', edited: false }] }], setAside: [], pointer: null, tables: [], charts: [] };
function slideOf(lines: readonly Line[], x: { ceiling?: number; page?: S2DeckPage; plans?: readonly PlanOnDeck[] } = {}): CostSlideVM {
  const facts = portfolio(lines, x.ceiling ?? null);
  const gap = (key: string, t: '1Y' | '3Y' | '5Y') => lines[Number(key.slice(1))]?.behind?.[(['1Y', '3Y', '5Y'] as const).indexOf(t)] ?? null;
  return deckWords(costSlideOf({ facts, full: costEvidence(facts).tables, page: x.page ?? PAGE, regularGap: gap, plans: x.plans ?? [] })!);
}
/** The workbook's sheet writes this table, every column. */
function sheetOf(lines: readonly Line[]): CostSheet {
  const rows = costEvidence(portfolio(lines)).tables[0]!.rows;
  const n = (c: unknown): number => (c as { n: number }).n;
  return {
    fees: rows.filter((r) => r.kind !== 'total').map((r) => ({ name: (r.cells.line as { t: string }).t, valueCr: n(r.cells.value), rupees: 'n' in r.cells.rupees! ? n(r.cells.rupees) : null })),
    total: { valueCr: n(rows.at(-1)!.cells.value), rupees: n(rows.at(-1)!.cells.rupees) },
  };
}
const draw = async (vm: CostSlideVM): Promise<Slide> => {
  const { inv } = await deckOf((p) => renderC47(p, vm, { logo: null, measure: cambria, previewMarker: null, scopeLabel: 'Family', asOnText: '30 Nov 2026' }));
  assert.equal(inv.slides.length, 1);
  return inv.slides[0]!;
};

/** Seven fees, a share with none and a fund with no ratio on file. */
const SEVEN: readonly Line[] = [
  { name: 'Sample One Fund-Reg(G)', cr: 2, pct: 1.5, direct: 0.5, behind: [2, 1.5, -1] }, { name: 'Sample Two Fund-Reg(G)', cr: 1, pct: 1.8, behind: [1, -1, -1] },
  { name: 'Sample Strategy', cr: 3, pct: 1.5, source: 'pms-default' }, { name: 'Sample Three Fund-Reg(G)', cr: 0.5, pct: 2, direct: 1 },
  { name: 'Sample Four Fund-Reg(G)', cr: 0.4, pct: 1.6, behind: [3, 3, 3], passive: true }, { name: 'Sample Five Fund-Reg(G)', cr: 0.3, pct: 1.111 }, { name: 'Sample Six Fund-Reg(G)', cr: 0.2, pct: 0.777 },
  { name: 'Sample Share', cr: 0.6, pct: 0 }, { name: 'Sample Seven Fund-Reg(G)', cr: 0.75, pct: null },
];
const many = (k: number): Line[] => Array.from({ length: k }, (_x, i) => ({ name: `Sample Emerging Opportunities ${i + 1} Fund-Reg(G)`, cr: 0.1 + ((i * 7) % 13) * 0.137, pct: 0.4 + ((i * 5) % 11) * 0.153 }));

describe('what the slide says, by hand', () => {
  test('the first line, the tiles, the table, the bars and the footnote', () => {
    const vm = slideOf(SEVEN, { ceiling: 1.25 });
    // 3.00 + 1.80 + 4.50 + 1.00 + 0.64 from the five; the others 0.3333 + 0.1554 = 0.4887; the total 11.4287 on 8.00 Crore with a fee
    assert.equal(vm.lead, 'The portfolio costs \u20b911.43 L a year, 1.43% of the \u20b9800.00 L whose fee is known or assumed. That is 18 bps above the ceiling of 1.25% of the Balanced profile.');
    assert.deepEqual(vm.tiles.map((t) => [t.id, t.value, t.label, t.negative === true]), [
      ['total', '\u20b911.43 L', 'Total cost a year', false], ['rate', '1.43%', 'Cost a year; ceiling 1.25%', true],
      ['parts', '\u20b96.93 L + \u20b94.50 L', 'Disclosed by funds + assumed for PMS', false], ['regular', '\u20b92.50 L', 'Regular plans over Direct, a year (2 of 8 funds)', false],
    ]);
    assert.deepEqual(vm.table.head, ['Holding', 'Value (\u20b9 Lakh)', 'Cost ratio a year', 'Fee a year (\u20b9 Lakh)']);
    assert.deepEqual(vm.table.rows.map((r) => [r.name, r.value, r.ratio, r.fee]), [
      ['Sample Strategy', '300.00', '1.50% (assumed)', '4.50'], ['Sample One', '200.00', '1.50%', '3.00'], ['Sample Two', '100.00', '1.80%', '1.80'], ['Sample Three', '50.00', '2.00%', '1.00'], ['Sample Four', '40.00', '1.60%', '0.64'],
      ['All other holdings (2)', '50.00', '0.98%', '0.49'], ['Holdings with no fund fee (1)', '60.00', '0.00%', '0.00'], ['Total', '800.00', '1.43%', '11.43'],
    ]);
    assert.deepEqual(vm.chart.bars.map((b) => b.value), [4.5, 3, 1.8, 1, 0.64, 0.49]);
    assert.equal(vm.notes[0]![0], 'Not in the total: 1 holding of \u20b975.00 L with no disclosed fee (Sample Seven).');
    assert.equal(vm.notes[1], 'Assumed fee where none is disclosed: 1.50% for PMS.');
  });

  test('inside the ceiling, exactly at it, above it by less than a printed digit, and no profile chosen', () => {
    const one = (ceiling?: number) => slideOf([{ name: 'Sample One', cr: 2, pct: 1.5 }], ceiling === undefined ? {} : { ceiling });
    assert.match(one(2).lead, /^The portfolio costs \u20b93\.00 L a year, 1\.50% of its value\. That is inside the ceiling of 2\.00% of the Balanced profile\.$/);
    assert.match(one(1.5).lead, /inside the ceiling/);
    assert.match(one(1.49999).lead, /That is above the ceiling of 1\.50%/);
    assert.equal(one().lead, 'The portfolio costs \u20b93.00 L a year, 1.50% of its value.');
    assert.equal(one().tiles[1]!.label, 'Cost a year, of the value');
    assert.deepEqual([one(2).tiles[1]!.negative, one(1.4).tiles[1]!.negative], [undefined, true]);
  });

  test('fewer than six fees are all shown, with no line for the others', () => {
    const vm = slideOf(SEVEN.slice(0, 5));
    assert.deepEqual([vm.table.rows.length, vm.chart.bars.length], [6, 5]);
    assert.ok(!vm.table.rows.some((r) => /^All other/.test(r.name)));
    assert.match(slideOf(SEVEN.slice(0, 6)).table.rows[5]!.name, /^All other holdings \(1\)$/);
  });

  test('the Regular plans over Direct: left out when no fund has both ratios', () => {
    assert.ok(!slideOf(many(8)).tiles.some((t) => t.id === 'regular'));
    assert.equal(slideOf(many(8)).tiles.find((t) => t.id === 'parts')!.label, 'Disclosed by the funds; none assumed');
  });

  test('no fee at all: no slide', () => {
    for (const lines of [[{ name: 'Sample Share', cr: 1, pct: 0 }], [{ name: 'Sample One', cr: 1, pct: null }]] as Line[][]) {
      assert.equal(hasFees(portfolio(lines)), false);
      assert.equal(costSlideOf({ facts: portfolio(lines), full: [], page: PAGE, regularGap: () => null, plans: [] }), null);
    }
  });
});

describe('what is left out', () => {
  test('up to three holdings with no disclosed fee are named, the largest first; more are counted, with the workbook\'s sheet', () => {
    const blind = (k: number): Line[] => Array.from({ length: k }, (_x, i) => ({ name: `Sample Blind ${i + 1} Fund-Reg(G)`, cr: 0.1 * (i + 1), pct: null }));
    assert.deepEqual(slideOf([...many(3), ...blind(3)]).notes[0]![0], 'Not in the total: 3 holdings of \u20b960.00 L with no disclosed fee (Sample Blind 3, Sample Blind 2 and Sample Blind 1).');
    assert.deepEqual(slideOf([...many(3), ...blind(5)]).notes[0]![0], 'Not in the total: 5 holdings of \u20b9150.00 L with no disclosed fee (Sample Blind 5, Sample Blind 4, Sample Blind 3 and 2 more: see the workbook\'s Cost Efficiency sheet).');
  });
});

describe('the rounding', () => {
  test('parts that miss their total by a hundredth or two: on the largest, or on the largest row that gathers holdings; every other part is its own figure', () => {
    // in Crore: 1.004, 2.004 and 3.004 Lakh are 6.012, printed 6.01; the parts alone 6.00
    assert.deepEqual(addingUp(0.06012, [0.01004, 0.02004, 0.03004]), [1, 2, 3.01]);
    assert.deepEqual(addingUp(0.06018, [0.01006, 0.02006, 0.03006]), [1.01, 2.01, 3]);
    assert.deepEqual(addingUp(0.06018, [0.01006, 0.02006, 0.03006], [0, 1]), [1.01, 2, 3.01], 'the larger of two rows that gather');
    assert.deepEqual(addingUp(0.02013, [0.01006, 0.01006, 0.00001], [2]), [1.01, 1, 0], 'equal rows: the last gives, the order stays; a row that gathers is never below zero');
    assert.deepEqual(addingUp(0.03, [0.01, 0.02]), [1, 2]);
    assert.deepEqual(addingUp(0.05, [0.01, 0.02]), [1, 2], 'a total that is another figure is not a rounding');
  });
});

describe('what it means', () => {
  const texts = (vm: CostSlideVM): string[] => vm.meaning.map((m) => m.text);
  const pageOf = (...items: Array<{ text: string; edited: boolean }>): S2DeckPage => ({ ...PAGE, sections: items.length === 0 ? [] : [{ ...PAGE.sections[0]!, items }] });
  test('a large fee on an active fund behind its benchmark on two periods; not one period, not an index fund; else the weight of the largest fees', () => {
    assert.equal(texts(slideOf(SEVEN))[0], 'Sample One costs \u20b93.00 L a year, 26.25% of the cost, and has trailed its benchmark on two or more periods of one, three and five years. A fee is earned only by a result above the benchmark, so this fee is one to look at when the cost is reviewed.');
    assert.equal(texts(slideOf(SEVEN.map(({ behind: _b, ...l }) => l)))[0], 'The five largest fee lines are 95.72% of the yearly cost, on 86.25% of the value.');
  });
  test('a fee under a tenth of the cost is not singled out; the largest is named first, and only the largest fee of all comes first', () => {
    // three fees of 3.00, 2.00 and 0.40 Lakh, 5.40 in all: the last is 7.41% of the cost
    const lines: Line[] = [{ name: 'Sample A', cr: 2, pct: 1.5 }, { name: 'Sample B', cr: 2, pct: 1 }, { name: 'Sample C', cr: 1, pct: 0.4 }];
    const behind = (...at: number[]): string => texts(slideOf(lines.map((l, i) => (at.includes(i) ? { ...l, behind: [2, 2, 2] } : l))))[0]!;
    assert.equal(behind(2), 'Sample A carries the largest fee: 55.56% of the yearly cost, on 40.00% of the value. It costs more than its size in the portfolio.');
    assert.match(behind(1, 2), /^Sample B costs .* so this fee is one to look at when the cost is reviewed\.$/);
    assert.match(behind(0, 2), /^Sample A costs .* so this holding comes first when the cost is reviewed\.$/);
    assert.match(behind(0, 1), /^Two of the fees are paid on funds .*: Sample A and Sample B\. .* so these fees are the ones to look at when the cost is reviewed\.$/);
  });
  test('the page\'s line on what is disclosed: the tiles\' figures, its parts adding up to the ratio', () => {
    const line = 'On the cost against the profile\'s ceiling, 87 basis points of the portfolio\'s 143 basis points a year is the fee its funds disclose and 57 basis points the fee assumed for PMS and AIF, which disclose none.';
    // 4.50 Lakh on 8.00 Crore is 0.5625%, of 1.43%
    assert.equal(texts(slideOf(SEVEN, { page: pageOf({ text: line, edited: false }) }))[1], 'Of the 1.43% a year, 0.87% is disclosed by the funds and 0.56% is assumed for PMS, which has no disclosed fee on file.');
    assert.equal(pageLine(line, NO_SPLIT), 'All of this cost is disclosed by the funds; no fee is assumed for a PMS or an AIF.');
  });
  const NO_SPLIT = { total: 1, assumed: 0, kinds: [] };
  test('an engine line in the slide\'s one unit: the amount it printed, no digit added', () => {
    assert.equal(pageLine('It pays about Rs 1.2 Cr a year more, 90 basis points.', NO_SPLIT), 'It pays about \u20b9120 L a year more, 90 basis points.');
    assert.equal(pageLine('Rs 12.3 lakh and Rs 4,500 Cr.', NO_SPLIT), '\u20b912.3 L and \u20b94,50,000 L.');
    assert.equal(pageLine('Rs 45,600, and more.', NO_SPLIT), '\u20b90.46 L, and more.');
  });
  test('an amount is never taken from another holding whose value rounds to the same figure', () => {
    // 23.18 Lakh in the two funds of funds prints as Rs 0.23 Cr; the unrelated Sample Other holds 22.62 Lakh, Rs 0.23 Cr too
    const lines: Line[] = [...SEVEN, { name: 'Sample FoF One', cr: 0.12, pct: 1 }, { name: 'Sample FoF Two', cr: 0.1118, pct: 1 }, { name: 'Sample Other', cr: 0.2262, pct: 0.9 }];
    const said = texts(slideOf(lines, { page: pageOf({ text: 'Rs 0.23 Cr sits in two funds of funds.', edited: false }) }))[1];
    assert.equal(said, '\u20b923 L sits in two funds of funds.');
  });
  test('the sentence prints the fee as its row does, where the row was moved to add up', async () => {
    // three fees of 0.3344, 0.3340 and 0.3340 Lakh: the total prints 1.00, so the first row prints 0.34, not 0.33
    const lines: Line[] = [1.672, 1.67, 1.67].map((pct, i) => ({ name: `Sample ${'ABC'[i]}`, cr: 0.2, pct, ...(i === 0 ? { behind: [2, 2, 2] as [number, number, number] } : {}) }));
    const s = await draw(slideOf(lines));
    assert.deepEqual(linesOf(s).map((r) => r[3]), ['0.34', '0.33', '0.33', '1.00']);
    assert.match(textNamed(s, 'C-47 text'), /^Sample A costs \u20b90\.34 L a year, 33\.36% of the cost/);
    assert.deepEqual(costSlideFaults(s, sheetOf(lines)), []);
    const both = await draw(slideOf(lines.map((l) => ({ ...l, behind: [2, 2, 2] }))));
    assert.match(textNamed(both, 'C-47 text'), /They cost \u20b91\.00 L a year between them/);
    assert.deepEqual(costSlideFaults(both, sheetOf(lines)), []);
    for (const [x, was, to] of [[s, '0.34 L', '0.33 L'], [both, '1.00 L', '1.01 L']] as const) {
      const t = x.shapes.find((y) => y.name === 'C-47 text')!; t.text = t.text.replace(was, to);
      assert.deepEqual(costSlideFaults(x, sheetOf(lines)), ['the sentence has another fee than its row']);
    }
  });
  test('beside a plan that sells the fund the sentence says what the plan does, not what to look at', () => {
    const plan = analystPlan([{ action: 'Exit', members: [{ id: 'h0' }], destinations: [] }]);
    const [first] = texts(slideOf(SEVEN, { plans: [plan] }));
    assert.doesNotMatch(first!, /one to look at/);
    assert.match(first!, /The AI Analyst's plan exits/);
  });
  test('each line ticked on the cost page is on the slide, an unticked one is not; the analyst\'s words as typed', () => {
    const [a, b] = [{ text: 'My own words on the cost, 5 Cr.', edited: true }, { text: 'A sentence of the page.', edited: false }];
    assert.deepEqual(texts(slideOf(SEVEN, { page: pageOf(a, b) })).slice(1), [a.text, b.text]);
    assert.deepEqual(texts(slideOf(SEVEN, { page: pageOf(b) })).slice(1), [b.text]);
    assert.deepEqual(texts(slideOf(SEVEN, { page: pageOf(a) })).slice(1), [a.text]);
  });
  test('words with no room: an engine line is not printed, the analyst\'s own words are whole in the notes, the slide says nothing of it; nothing runs over', async () => {
    const long = (i: number, k: number): string => `Sentence ${i}, ${'some invented words that take room '.repeat(k).trim()}.`;
    for (const items of [Array.from({ length: 12 }, (_x, i) => ({ text: long(i + 1, 8), edited: i !== 2 })), [{ text: long(1, 90), edited: true }]]) {
      const vm = slideOf(SEVEN, { page: pageOf(...items) });
      const s = await draw(vm);
      assertContentArea(s);
      assert.deepEqual(layoutFindings(s, 'C-47'), []);
      const box = s.shapes.find((x) => x.name === 'C-47 text')!, shown = box.text.split('\n');
      const size = box.runs[0]!.size!;
      assert.ok(shown.reduce((t, p) => t + cambria.lines(p, size, false, box.w), 0) * size * FIT.leading <= box.h + 0.05, 'the words are inside their box');
      const missing = vm.meaning.filter((m) => !shown.includes(m.text));
      assert.ok(missing.length > 0);
      assert.ok(shown.every((t) => t === '' || vm.meaning.some((m) => m.text === t)), 'only the page\'s own lines');
      for (const m of missing) assert.equal(s.notes.includes(m.text), m.edited, m.text.slice(0, 30));
      assert.doesNotMatch([...s.shapes.map((x) => x.text)].join('\n'), /speaker notes/);
      const told: string[] = [];
      await deckOf((p) => c47Renderer(vm, 'Family', '30 Nov 2026', cambria, undefined, (n) => told.push(n))(p, { id: 'C-47' } as never, { logo: null, previewMarker: null } as never) as never);
      assert.deepEqual(told, [OWN_WORDS_IN_NOTES(missing.filter((m) => m.edited).length)]);
      if (items.length === 1) assert.deepEqual(shown, [vm.meaning[0]!.text], 'the first sentence stays where the own text has no room');
      if (items.length > 1) assert.ok(missing.some((m) => m === vm.meaning[0]) && missing.some((m) => m.text === long(3, 8)) && shown[0] === long(1, 8));
      assert.deepEqual(costSlideFaults(s, sheetOf(SEVEN)), []);
    }
    assert.equal((await draw(slideOf(SEVEN))).notes, '');
    // engine lines only: the last give way first, the first sentence last, and nothing is in the notes
    const vm = slideOf(SEVEN, { page: pageOf(...Array.from({ length: 12 }, (_x, i) => ({ text: long(i + 1, 8), edited: false }))) });
    const s = await draw(vm), shown = textNamed(s, 'C-47 text').split('\n');
    assert.ok(shown.length < vm.meaning.length);
    assert.deepEqual(shown, vm.meaning.slice(0, shown.length).map((m) => m.text));
    assert.equal(s.notes, '');
  });
});

describe('the slide', () => {
  test('one page whatever the number of holdings, no half-empty page, every figure alike and as the workbook\'s', async () => {
    const found: string[] = [];
    for (const lines of [SEVEN, SEVEN.slice(2, 3), SEVEN.slice(0, 1), SEVEN.slice(0, 2), SEVEN.slice(0, 3), many(5), many(6), many(16), many(50), many(140)]) {
      const s = await draw(slideOf(lines, { ceiling: 1 }));
      assertContentArea(s); assertLint(s);
      found.push(...layoutFindings(s, 'C-47').map((f) => `${lines.length} holdings: ${f.check} ${f.detail}`), ...costSlideFaults(s, sheetOf(lines)).map((f) => `${lines.length} holdings: ${f}`));
      assert.ok(s.shapes.filter((x) => x.layer !== 'layout').length <= 11);
      const all = [...s.shapes.map((x) => x.text), ...s.tables.flatMap((t) => t.rows.flatMap((r) => r.cells.map((c) => c.text)))].join('\n');
      assert.doesNotMatch(all, /\bCr\b|Crore|\bRs\b|IPS|basis point/);
    }
    assert.deepEqual(found, []);
  });

  test('five roundings that do not add up by themselves: the line of the others takes the difference', async () => {
    const lines = Array.from({ length: 9 }, (_x, i): Line => ({ name: `Sample Part ${i + 1}`, cr: 1.0004 - i * 1e-7, pct: 1.0046 }));
    const s = await draw(slideOf(lines));
    assert.deepEqual(costSlideFaults(s), []);
    assert.equal(linesOf(s).at(-2)![3], '4.00', 'nine fees of 1.00502 are 9.05; five printed at 1.01 leave 4.00, where the four alone are 4.02');
  });

  test('every check fails on its seeded fault', async () => {
    // four fees whose own roundings (0.29, 0.26, 0.06, 0.01) miss the printed 0.63: the largest takes it, never the tiny one; put back, it fails
    const four = await draw(slideOf([[24, 1.2], [18, 1.46], [12, 0.51], [6, 0.24]].map(([lakh, pct], i): Line => ({ name: `Sample ${'ABCD'[i]}`, cr: lakh! / 100, pct: pct! }))));
    assert.deepEqual(linesOf(four).map((r) => r[3]), ['0.30', '0.26', '0.06', '0.01', '0.63']);
    assert.deepEqual(costSlideFaults(four), []);
    four.tables.find((t) => t.name === C47_TABLE)!.rows[1]!.cells[3]!.text = '0.29';
    assert.ok(costSlideFaults(four).includes('the fees do not add up to the total'));
    const good = await draw(slideOf(SEVEN, { ceiling: 1.25 }));
    assert.deepEqual(costSlideFaults(good, sheetOf(SEVEN)), []);
    const cell = (s: Slide, table: RegExp, was: string, to: string): void => { const c = s.tables.find((t) => table.test(t.name))!.rows.flatMap((r) => r.cells).find((x) => x.text.startsWith(was))!; c.text = c.text.replace(was, () => to); };
    const T = new RegExp(C47_TABLE), K = /kpi strip/;
    // by the holding's name and the column: 1 value, 3 fee
    const at = (s: Slide, holding: string, col: number, was: string, to: string): void => { const c = s.tables.find((t) => T.test(t.name))!.rows.find((r) => r.cells[0]!.text === holding)!.cells[col]!; assert.equal(c.text, was); c.text = to; };
    const seeds: ReadonlyArray<readonly [string, (s: Slide) => void]> = [
      ['the fees do not add up to the total', (s) => at(s, 'Sample Three', 3, '1.00', '1.10')], ['the values do not add up to the total', (s) => at(s, 'Sample Three', 1, '50.00', '51.00')],
      ['five fees and one line for the others', (s) => { s.tables.find((t) => T.test(t.name))!.rows.splice(2, 1); }], ['the fees are not from the largest', (s) => at(s, 'Sample Strategy', 3, '4.50', '0.50')],
      ['the bars are not the table\'s fees', (s) => { s.charts[0]!.values[1] = 3.01; }], ['the bars\' ratios are not the table\'s', (s) => { s.charts[0]!.categories[1] = 'Sample One, 1.60%'; }],
      ['the cost tile is not the table\'s total', (s) => cell(s, K, '\u20b911.43', '\u20b911.44')], ['the ratio tile is not the table\'s', (s) => cell(s, K, '1.43%', '1.44%')],
      ['disclosed and assumed do not add up to the total', (s) => cell(s, K, '\u20b96.93', '\u20b96.94')],
      ['the first line has another cost', (s) => { const l = s.shapes.find((x) => x.name === 'C-47 lead')!; l.text = l.text.replace('11.43', '11.49'); }],
      ['the footnote does not say what has no disclosed fee', (s) => { const f = s.shapes.find((x) => x.name === 'chrome footnote')!; f.text = f.text.replace('1 holding', '2 holdings'); }],
    ];
    for (const [fault, seed] of seeds) { const s = structuredClone(good); seed(s); assert.ok(costSlideFaults(s, sheetOf(SEVEN)).includes(fault), fault); }
    const sheet = sheetOf(SEVEN);
    assert.ok(costSlideFaults(good, { ...sheet, total: { ...sheet.total, rupees: sheet.total.rupees + 2000 } }).includes('the workbook has another total'));
    assert.ok(costSlideFaults(good, { ...sheet, fees: sheet.fees.map((f) => ({ ...f, rupees: f.rupees === 300000 ? 302000 : f.rupees })) }).includes('the workbook has another fee in place 2'));
    assert.ok(costSlideFaults(good, { ...sheet, fees: sheet.fees.slice(1) }).includes('the workbook has another number of fees'));
    assert.ok(costSlideFaults(good, { ...sheet, fees: sheet.fees.map((f) => ({ ...f, valueCr: f.valueCr === 2 ? 2.001 : f.valueCr })) }).includes('the workbook has another value in place 2'));
    assert.ok(tilesOf(good).length === 4);
  });
});

describe('W-340: a fund is named as the sentences name it', () => {
  test('both endings are off; a Regular and a Direct plan keep their full names', () => {
    const names = (...xs: string[]) => slideOf(xs.map((name, i) => ({ name, cr: xs.length - i, pct: 1 }))).table.rows.filter((r) => r.kind === 'fee').map((r) => r.name);
    assert.deepEqual(names('Alpha Large Cap Fund Growth', 'Beta Flexi Cap Fund Growth'), ['Alpha Large Cap', 'Beta Flexi Cap']);
    assert.deepEqual(names('Alpha Large Cap Fund Growth', 'Alpha Large Cap Fund-Dir(G)'), ['Alpha Large Cap Fund Growth', 'Alpha Large Cap Fund-Dir(G)']);
  });
});
