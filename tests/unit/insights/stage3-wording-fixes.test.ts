// covers: E-18 E-34 E-35 E-39 CIO-B7 CIO-E3 insights stage 3 page texts, the fix round of the wording
// W-229 (review V-206, recheck at 2943c7f1, W1 to W7): on the parity books (family-a, sweep-1; synthetic) and the stage-3
// fixture books:
// W1 one figure per discussion point: the sentence and its table row carry the same amount (the funds with a company list,
//    the ones the positions are counted in, at the point's own value);
// W2 a CIO-B7 sector finding beyond the limit for one sector shows its excess in the table; a company finding names its
//    floor as the test's own, never "no limit of the profile is breached";
// W3 a share beside a limit on the same base (the equity, for a sector's or a company's limit);
// W4 two figures of different coverage: each coverage named;
// W5 a yearly cost is never an amount "beyond the profile's limit";
// W6 page 15: no code-like token, one row an input (the caveat and the class reason of one input merged; a coverage reason
//    worded as the input its test reads), the gaps true of every portfolio one line last, the sentence leading with the
//    heaviest other gap; every guard and caveat code of finding.ts has words;
// W7 no point presumes an action; the holdings table lists only the holdings outside the week buckets; "placed in the other
//    class" leaves out what is not placed; singular and plural by count.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { PortfolioFacts } from '../../../app/src/insights/facts.ts';
import { runAllInsights, runStage2Insights } from '../../../app/src/insights/run-all.ts';
import { runStage3Insights, type Stage3Input } from '../../../app/src/insights/stage3/run.ts';
import { printStage3Page, stage3Pages, type Stage3Page } from '../../../app/src/insights/pages-stage3.ts';
import { beyondCell, printedGaps } from '../../../app/src/insights/pages-stage3-tables.ts';
import type { Cell, EvidenceTable } from '../../../app/src/insights/pages-stage2-tables.ts';
import { GAP_INPUTS, READING_CODES } from '../../../app/src/insights/stage3/defaults.ts';
import { stage2FactsOf, storeOf } from '../../helpers/stage2-books.ts';
import { bookFOF, bookLT, withEquityBlock } from '../../fixtures/stage3-books.ts';
import { book } from '../../helpers/insight-facts.ts';
import { withDetail } from '../../helpers/insight-detail.ts';
import { codeTokens, PRESUMED_ACTION } from '../../helpers/stage3-pages-lint.ts';

function bookAS(): PortfolioFacts {
  const PP = 'Parag Parikh Flexi Cap Fund-Reg(G)'; const MI = 'Mirae Asset Large Cap Fund-Reg(G)'; const KS = 'Kotak Short Term Fund(G)';
  const f = book([{ key: PP, cr: 20, cat: 'Flexi Cap Fund', companies: [['HDFC Bank Ltd.', 4]] }, { key: MI, cr: 10, cat: 'Large Cap Fund', companies: [['Infosys Ltd.', 5]] }, { key: KS, cr: 20, cls: 'Debt', cat: 'Short Duration' }]);
  const d = withDetail(f, { funds: { [PP]: { exp: { eq: 100, sectors: [['Bank', 50], ['IT', 50]] } }, [MI]: { exp: { eq: 100, sectors: [['IT', 40], ['Bank', 30], ['Other', 30]] } }, [KS]: { exp: { debt: 100 } } } });
  return withEquityBlock(d, 30, [['IT', 14], ['Bank', 13], ['Other', 3]], [['HDFC Bank Ltd.', 0.8], ['Infosys Ltd.', 0.5]]);
}
const pagesOf = (f: PortfolioFacts, input: Stage3Input = {}) => {
  const run = runStage3Insights(f, input);
  return { run, pages: stage3Pages({ facts: f, stage3: run, results: [...runAllInsights(f).results, ...runStage2Insights(f), ...run.results] }) };
};
const page = (ps: Stage3Page[], id: Stage3Page['id']): Stage3Page => ps.find((p) => p.id === id)!;
const table = (p: Stage3Page, id: string): EvidenceTable => p.evidence.tables.find((t) => t.id === id)!;
const cellText = (c: Cell | undefined): string => (!c ? '' : 'n' in c ? c.text : 'gap' in c ? c.gap : c.t);
// W-238 (F10): the table's rows are numbered as the list is
const pointRow = (p: Stage3Page, n: number) => table(p, 'points.list').rows.find((r) => r.kind !== 'line' && (r.cells.n as { n: number }).n === n)!;

function parity(id: 'family-a' | 'sweep-1', scope: 'family' | 'client' = 'family') {
  const store = storeOf(id);
  const rv = store.get().review!;
  const input: Stage3Input = { liquiditySection: rv.liquidity.lines.map((l) => ({ label: l.label, holdingIds: l.holdingIds as string[], cr: l.cmv.kind === 'value' ? l.cmv.v : 0 })) };
  if (scope === 'client') {
    const client = store.get().lookthrough.result!.scopes.find((x) => x.basis.key.startsWith('client:'))!;
    store.dispatch({ type: 'scope-picked', key: client.basis.key });
    return pagesOf(stage2FactsOf(store).withS2, {});
  }
  return pagesOf(stage2FactsOf(store).withS2, input);
}
const fam = parity('family-a'); const sw = parity('sweep-1'); const swc = parity('sweep-1', 'client'); const fac = parity('family-a', 'client');
const AS = pagesOf(bookAS()); const LT = pagesOf(bookLT()); const FOF = pagesOf(bookFOF());
const ALL: Array<[string, Stage3Page[]]> = [['family-a', fam.pages], ['family-a client', fac.pages], ['sweep-1', sw.pages], ['sweep-1 client', swc.pages], ['AS', AS.pages], ['LT', LT.pages], ['FOF', FOF.pages]];

describe('W-229 W1: one figure per discussion point', () => {
  test('sweep-1 point 3 names the 18 funds with a company list at Rs 15.01 Cr, the figure of its table row', () => {
    const p = page(sw.pages, 'points');
    const x = p.points!.find((q) => /equity funds with a company list/.test(q.text))!;
    assert.match(x.text, /the 18 equity funds with a company list, Rs 15\.01 Cr,/);
    assert.doesNotMatch(x.text, /15\.20/);
    assert.equal(cellText(pointRow(p, x.n).cells.size), 'Rs 15.01 Cr');
  });
});

describe('W-229 W2 and W3: the excess of a sector finding, and the share beside the limit on its base', () => {
  test('book AS: Bank (CIO-B7, 43.3% of the equity against 35.0%) shows Rs 2.50 Cr beyond the limit, in the row and the sentence', () => {
    const p = page(AS.pages, 'points');
    const x = p.points!.find((q) => /^Is Bank at/.test(q.text))!;
    assert.equal(cellText(pointRow(p, x.n).cells.beyond), 'Rs 2.50 Cr');
    assert.match(x.text, /43\.3% of the equity, Rs 13\.00 Cr held mostly through actively managed funds, Rs 2\.50 Cr beyond the limit of 35\.0% of the equity for one sector/);
    for (const r of table(p, 'points.list').rows) assert.notEqual(cellText(r.cells.beyond), 'no limit of the profile is breached', cellText(r.cells.subject));
  });
  test('book AS point 2 (CIO-B3, IT) and book LT point 2 (Bank) set the share of the equity beside the limit of the equity', () => {
    const as = page(AS.pages, 'points').points!.find((q) => /in IT/.test(q.text))!;
    assert.equal(as.text, 'Is the Rs 14.00 Cr in IT, 46.7% of the equity, the position the family intends, Rs 3.50 Cr beyond the limit of 35.0% of the equity for one sector?');
    const lt = page(LT.pages, 'points').points!.find((q) => /in Bank/.test(q.text))!;
    assert.match(lt.text, /44\.4% of the equity, the position the family intends, Rs 2\.55 Cr beyond the limit of 35\.0% of the equity for one sector\?$/);
    for (const x of [as, lt]) assert.doesNotMatch(x.text, /of the portfolio/);
  });
  test('a CIO-B7 company point names its threshold as the page\'s own (W-238, F9: in plain words); a CIO-B1 company inside its limits keeps "no limit of the profile is breached"', () => {
    const b1 = page(FOF.pages, 'points').points!.find((q) => /Apple Inc/.test(q.text))!;
    assert.equal(cellText(pointRow(page(FOF.pages, 'points'), b1.n).cells.beyond), 'no limit of the profile is breached');
    const p = FOF.run.priorities.points.find((x) => x.subject.key === 'company:Apple Inc')!;
    const asB7 = { ...p, findings: [{ ...p.findings[0]!, testId: 'CIO-B7' as never }] };
    assert.deepEqual(beyondCell(asB7), { gap: 'a company is raised from 5.0% of the portfolio, a threshold of this page and no limit of the profile' });
  });
});

describe('W-229 W4 and W5: coverage of each figure; a yearly cost is no amount beyond a limit', () => {
  test('family-a point 5 and sweep-1 point 2 name the coverage of each of their two figures', () => {
    const f5 = page(fam.pages, 'points').points!.find((q) => /cost above the Balanced profile's ceiling/.test(q.text))!;
    assert.match(f5.text, /The cost above the ceiling covers 98\.8% of the value concerned, and the Regular-plan premium 72\.5%\.$/);
    const s2 = page(sw.pages, 'points').points!.find((q) => /cost above the Balanced profile's ceiling/.test(q.text))!;
    assert.match(s2.text, /covers 96\.9% of the value concerned, and the Regular-plan premium 79\.6%\.$/);
  });
  test('every cost row of every book: its size says "a year" and its cell beyond the limit is empty with a reason', () => {
    let seen = 0;
    for (const [id, ps] of ALL) for (const r of table(page(ps, 'points'), 'points.list')?.rows ?? []) {
      const size = r.cells.size!;
      if (!('n' in size) || !/a year$/.test(size.text)) continue;
      seen++;
      assert.ok('gap' in r.cells.beyond!, `${id}: ${cellText(r.cells.beyond)}`);
      assert.equal(cellText(r.cells.beyond), 'a cost a year, not an amount held: its size is in rupees a year');
    }
    assert.ok(seen >= 3, `cost rows seen: ${seen}`);
  });
});

describe('W-229 W6: page 15 in plain words, one row an input', () => {
  test('every guard and caveat code of finding.ts has words, as a gap or as a reading', () => {
    const src = readFileSync(fileURLToPath(new URL('../../../app/src/insights/finding.ts', import.meta.url)), 'utf8');
    const blocks = [/export type Guard = \{[\s\S]*?code:([\s\S]*?);/, /export type Part2GuardCode =([\s\S]*?);/, /export type Stage2GuardCode =([\s\S]*?);/].map((re) => re.exec(src)?.[1] ?? '');
    const codes = new Set(blocks.flatMap((b) => [...b.matchAll(/'([a-z0-9-]+)'/g)].map((m) => m[1]!)));
    assert.ok(codes.size > 40, `${codes.size} codes read`);
    for (const c of codes) assert.ok(c in GAP_INPUTS || c in READING_CODES, c);
  });
  test('sweep-1: no raw code; the funds-of-funds gap once; no coverage reason as an input; exit-load terms one line, last; the sentence leads with another gap', () => {
    for (const [, x] of [['family', sw], ['client', swc]] as const) {
      const me = page(x.pages, 'methodology');
      const rows = table(me, 'methodology.gaps').rows.map((r) => cellText(r.cells.input));
      assert.ok(!rows.some((t) => /the code "|peers-trail-alike/.test(t)), rows.join(' | '));
      assert.equal(rows.filter((t) => /schemes (?:a|each) fund of funds holds/.test(t)).length, 1, rows.join(' | '));
      assert.ok(!rows.some((t) => /^the input is on file for/.test(t)), rows.join(' | '));
      assert.equal(rows.filter((t) => /exit-load/.test(t)).length, 1);
      assert.match(rows[rows.length - 1]!, /^the exit-load terms of the funds and PMS, which no file of the dashboard carries for any portfolio$/);
      // W-231: the first sentence names the heaviest gap a result depends on; the count of the gaps is a sentence of its own
      const own = me.text.sections.flatMap((s) => s.items).map((i) => i.text);
      assert.doesNotMatch(own[0]!, /exit-load/);
      assert.match(own[0]!, /^The page rests on the holdings as valued on 30 Nov 2026 and on sources dated .+; the largest gap that a result depends on is Rs [\d.]+ Cr of holdings without the IRR file's cash flows for their debt\.$/);
      assert.ok(own.includes(`In all, ${rows.length} inputs are not on file.`), own.join(' | '));
    }
    const sc = table(page(swc.pages, 'methodology'), 'methodology.gaps').rows.map((r) => cellText(r.cells.input));
    // CR-0036 (item 4): the one benchmark map names an index for every fund category, so the returns are no longer a gap here
    assert.ok(!sc.some((t) => /^the fund returns against their benchmarks/.test(t)), sc.join(' | '));
  });
  test('family-a: the coverage reason of the cost is the row of the fee not on file; the exit-load terms are last', () => {
    const rows = table(page(fam.pages, 'methodology'), 'methodology.gaps').rows.map((r) => cellText(r.cells.input));
    assert.deepEqual(rows, ['a company list or holdings statement for the line', 'the fee of the line', 'the redemption or maturity terms of the holding', 'enough history to read the fund against its category', 'the exit-load terms of the funds and PMS, which no file of the dashboard carries for any portfolio']);
  });
  test('no code-like token in any sentence, point, cell, header, reason or chart label of the four pages of any book', () => {
    for (const [id, ps] of ALL) for (const p of ps) {
      const text = printStage3Page(p).replace(/ \[[a-z]{1,2}\d*\] /g, ' ').replace(/\| \[[a-z]{1,2}\d*\] (?=\|)/g, '| ').replace(/(?:Not read: |; )\[[a-z]{1,2}\d*\] /g, ' ');
      assert.deepEqual(codeTokens(text), [], `${id}, ${p.text.title}`);
    }
  });
});

describe('W-229 W7: no presumed action; the tables and the grammar', () => {
  test('no point of any book presumes an action; sweep-1 point 6 asks about the slab rate, with the tax as context', () => {
    for (const [id, ps] of ALL) for (const x of page(ps, 'points').points ?? []) assert.doesNotMatch(x.text, PRESUMED_ACTION, `${id}: ${x.text}`);
    const x6 = page(sw.pages, 'points').points!.find((q) => /tax/.test(q.text))!;
    assert.equal(x6.text, 'On the figures as reported, what is the family\'s slab rate, on which the tax of up to Rs 0.57 Cr on the gains in the five lines behind their benchmarks, Rs 3.96 Cr, turns?');
  });
  test('sweep-1: the holdings table lists the eight holdings outside the week buckets; the section table counts what is not placed apart', () => {
    const lq = page(sw.pages, 'liquidity');
    const h = table(lq, 'liquidity.holdings');
    assert.equal(h.rows.filter((r) => r.kind !== 'total').length, 8);
    assert.equal(cellText(h.rows.find((r) => r.kind === 'total')!.cells.value), 'Rs 6.20 Cr');
    const s = table(lq, 'liquidity.section');
    const line = (l: string) => s.rows.find((r) => cellText(r.cells.line) === l)!;
    assert.equal(cellText(line('Open Ended').cells.other), 'Rs 0.00 Cr');
    assert.equal(cellText(line('Open Ended').cells.notPlaced), 'Rs 2.14 Cr');
    assert.equal(cellText(line('Close Ended').cells.other), 'Rs 0.19 Cr');
    assert.equal(cellText(line('Close Ended').cells.notPlaced), 'Rs 1.25 Cr');
    assert.equal(cellText(line('The liquidity section').cells.notPlaced), 'Rs 3.39 Cr');
  });
  test('singular and plural by count: "One finding ... is not listed"; "Neither of the two statements"; "the one fund of funds ... it holds"', () => {
    const own = (ps: Stage3Page[], id: Stage3Page['id']) => page(ps, id).text.sections.flatMap((s) => s.items).map((i) => i.text);
    // W-238 (F9): in plain words, never "below the floors"
    assert.ok(own(AS.pages, 'points').includes('One finding under the size that raises a point is not listed.'), own(AS.pages, 'points').join(' | '));
    assert.match(own(AS.pages, 'lookthrough').join(' '), /Neither of the two statements shows it at this size/);
    const h3 = page(swc.pages, 'points').points!.find((q) => /fund of funds/.test(q.text))!;
    assert.match(h3.text, /the one fund of funds, Rs 1\.10 Cr, is not known, as the expense ratios of the schemes it holds are not on file/);
  });
});
