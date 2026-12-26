// covers: E-18 E-35 CIO-I2 CIO-F2 CIO-F3 CIO-D5 insights stage 3 page texts, the plain-English round
// W-231 (review V-206, check of the wording fixes at 8b4b953c, follow-ups 1 and 2), on the parity books (family-a, sweep-1;
// synthetic) at family, client and advisor scope, and the stage-3 fixture books:
// 1 a discussion point never names "the portfolio" as its subject when its amount is a part of it (the debt, an asset class
//   against its band, the money locked): its table row and its sentence name the part; a point about the debt, one bond or one
//   debt fund says what is at issue (the duration against the profile's limit, a maturity year, the credit band, the
//   benchmarks it trails), with its figure and base, as a question;
// 2 the "To be confirmed first" points are one plain sentence: what must be confirmed, for how many holdings and how much, and
//   what needs checking;
// 3 the first sentence of the data and methodology page says what the page rests on and the heaviest gap a result depends on,
//   with its amount.
// The lint (tests/helpers/stage3-pages-lint.ts, rule "subject") is run on every scope of both parity books; it found 25
// problems on 8b4b953c and finds none here.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { PortfolioFacts } from '../../../app/src/insights/facts.ts';
import { runAllInsights, runStage2Insights } from '../../../app/src/insights/run-all.ts';
import { runStage3Insights, type Stage3Input } from '../../../app/src/insights/stage3/run.ts';
import { stage3Pages, type Stage3Page } from '../../../app/src/insights/pages-stage3.ts';
import { stage2FactsOf, storeOf } from '../../helpers/stage2-books.ts';
import { bookFOF, bookLQ, bookLT } from '../../fixtures/stage3-books.ts';
import { lintMessages, lintStage3Pages } from '../../helpers/stage3-pages-lint.ts';

const pagesOf = (f: PortfolioFacts, input: Stage3Input = {}): Stage3Page[] => {
  const run = runStage3Insights(f, input);
  return stage3Pages({ facts: f, stage3: run, results: [...runAllInsights(f).results, ...runStage2Insights(f), ...run.results] });
};
const page = (ps: Stage3Page[], id: Stage3Page['id']): Stage3Page => ps.find((p) => p.id === id)!;
const points = (ps: Stage3Page[]): string[] => (page(ps, 'points').points ?? []).map((x) => x.text);
const subjects = (ps: Stage3Page[]): string[] => (page(ps, 'points').evidence.tables.find((t) => t.id === 'points.list')?.rows ?? []).map((r) => { const c = r.cells.subject; return c && 't' in c ? c.t : ''; });

/** Every scope of a parity book: the family (with the liquidity section) and each client and advisor scope. */
function scopes(id: 'family-a' | 'sweep-1'): Array<[string, Stage3Page[]]> {
  const store = storeOf(id);
  const rv = store.get().review!;
  const out: Array<[string, Stage3Page[]]> = [[`${id} family`, pagesOf(stage2FactsOf(store).withS2, { liquiditySection: rv.liquidity.lines.map((l) => ({ label: l.label, holdingIds: l.holdingIds as string[], cr: l.cmv.kind === 'value' ? l.cmv.v : 0 })) })]];
  let n = 0;
  for (const sc of store.get().lookthrough.result!.scopes) {
    if (sc.basis.key === 'family') continue;
    store.dispatch({ type: 'scope-picked', key: sc.basis.key });
    out.push([`${id} ${sc.basis.key.split(':')[0]} ${++n}`, pagesOf(stage2FactsOf(store).withS2, {})]);
  }
  return out;
}
const FA = scopes('family-a'); const SW = scopes('sweep-1');
const FIX: Array<[string, Stage3Page[]]> = [['LQ', pagesOf(bookLQ())], ['LQ-U', pagesOf(bookLQ(1))], ['LQ-S', pagesOf(bookLQ(1, false))], ['LT', pagesOf(bookLT())], ['FOF', pagesOf(bookFOF())]];
const ALL = [...FA, ...SW, ...FIX];
const at = (xs: Array<[string, Stage3Page[]]>, name: string): Stage3Page[] => xs.find(([n]) => n === name)![1];

describe('W-231 follow-up 1: a point names the part of the portfolio it is about', () => {
  test('both parity books have client and advisor scopes, and every scope is read', () => {
    for (const xs of [FA, SW]) {
      assert.ok(xs.some(([n]) => / client /.test(n)) && xs.some(([n]) => / advisor /.test(n)), xs.map(([n]) => n).join(', '));
    }
  });
  test('the page lint finds nothing on every scope of both parity books and on the fixture books (rule "subject" included)', () => {
    for (const [name, ps] of ALL) assert.deepEqual(lintMessages(lintStage3Pages(ps)), [], name);
  });
  test('no point reads "the Rs ... in the portfolio", and no row names "the portfolio" with an amount held that is a part of it', () => {
    for (const [name, ps] of ALL) {
      for (const t of points(ps)) assert.doesNotMatch(t, /\bRs [\d,.]+(?: (?:Cr|lakh))? in the portfolio\b/, `${name}: ${t}`);
      const rows = page(ps, 'points').evidence.tables.find((t) => t.id === 'points.list')?.rows ?? [];
      for (const r of rows) {
        const s = r.cells.subject; const size = r.cells.size; const sh = r.cells.portfolio;
        if (s && 't' in s && s.t === 'the portfolio' && size && 'n' in size && !/a year$/.test(size.text)) assert.ok(sh && 'n' in sh && sh.n >= 0.9995, `${name}: ${size.text}`);
      }
    }
  });
  test('family-a client: the duration point names the debt funds, the duration, the profile\'s limit and the amount', () => {
    const ps = at(FA, 'family-a client 1');
    assert.ok(points(ps).includes('Is a modified duration of 3.85 years on the Rs 1.35 Cr of debt held through funds, against the 3.00 years the Balanced profile allows, the rate sensitivity the family intends?'), points(ps).join(' | '));
    assert.ok(subjects(ps).includes('the debt funds'), subjects(ps).join(' | '));
    assert.ok(subjects(ps).includes('equity and debt'), subjects(ps).join(' | '));
  });
  test('sweep-1 client: the debt funds behind their benchmarks and the duration are stated as the matter, with their figures', () => {
    const t = points(at(SW, 'sweep-1 client 1'));
    assert.ok(t.includes('What explains the two debt funds, Rs 2.55 Cr, trailing their benchmarks over more than one period, by up to 88 basis points a year?'), t.join(' | '));
    assert.ok(t.includes('Is a modified duration of 3.77 years on the Rs 4.39 Cr of debt held through funds, against the 3.00 years the Balanced profile allows, the rate sensitivity the family intends?'), t.join(' | '));
  });
  test('a bond held directly is read by its maturity year; a company inside its limits by how it is held; the credit band by its base', () => {
    assert.ok(points(at(FIX, 'LQ')).includes('Is it intended that Rs 3.00 Cr of the bonds held directly, 60.0% of those with a maturity year, matures in one year, 2033? Its figures cover 83.3% of the value concerned.'), points(at(FIX, 'LQ')).join(' | '));
    assert.ok(points(at(FIX, 'FOF')).includes('Is the Rs 98.0 lakh in Apple Inc, 9.8% of the portfolio, held through two funds, the exposure to one company the family intends?'), points(at(FIX, 'FOF')).join(' | '));
    const f2 = ALL.flatMap(([, ps]) => points(ps)).filter((x) => /rated AA or below/.test(x));
    assert.ok(f2.length > 0 && f2.every((x) => /^Is the Rs [\d.]+ (?:Cr|lakh) of debt rated AA or below, [\d.]+% of the Rs [\d.]+ (?:Cr|lakh) of debt held through the funds, the credit the family means to carry\?/.test(x)), f2.join(' | '));
    assert.ok(subjects(at(FIX, 'LQ')).includes('the money locked or with no stated exit'), subjects(at(FIX, 'LQ')).join(' | '));
  });
  test('a point whose excess is a debt issuer\'s names the debt as its base, never the equity', () => {
    for (const [name, ps] of ALL) for (const t of points(ps)) assert.doesNotMatch(t, / 0\.0% of the equity, /, `${name}: ${t}`);
  });
});

describe('W-231 follow-up 2: plain English', () => {
  test('sweep-1 family: the four "to be confirmed first" points of the returns read as one plain sentence each', () => {
    const t = points(at(SW, 'sweep-1 family'));
    for (const want of [
      // W-236: since the stage 2 merge (W-218) each flagged sleeve is its own finding, with its own return and its own money:
      // the eight holdings (Rs 6.53 Cr) of two flagged sleeves are two points, five holdings and three; W-238 (F7): each names
      // the client whose debt holdings they are
      'To be confirmed first: the returns on file for five holdings of Sample Client A, Rs 5.15 Cr, are higher than the yields of the debt they hold can explain; the IRR file\'s cash flows for that debt need checking.',
      'To be confirmed first: the returns on file for three holdings of Sample Client B, Rs 1.38 Cr, are higher than the yields of the debt they hold can explain; the IRR file\'s cash flows for that debt need checking.',
      'To be confirmed first: the returns on file for five holdings, Rs 4.44 Cr, are above the yield of the debt they hold; the transactions behind them, or the base file\'s XIRR, need checking.',
      'To be confirmed first: two holdings, Rs 1.59 Cr, are measured against a benchmark of another asset class; the benchmark the base or IRR file gives them needs checking.',
      'To be confirmed first: the return on file for one holding, Rs 1.45 Cr, is a yearly rate worked out over less than a year; the holding period behind it needs checking.',
    ]) assert.ok(t.includes(want), `${want}\n${t.join('\n')}`);
    // no point sets one sleeve's return beside several sleeves' money
    assert.ok(!t.some((x) => /eight holdings, Rs 6\.53 Cr/.test(x)), t.join('\n'));
  });
  test('the data and methodology page opens with what it rests on and the heaviest gap a result depends on, with its amount', () => {
    const first = (ps: Stage3Page[]): string => page(ps, 'methodology').text.sections[0]!.items[0]!.text;
    assert.equal(first(at(SW, 'sweep-1 family')), 'The page rests on the holdings as valued on 30 Nov 2026 and on sources dated 31 Aug 2026 to 15 Dec 2026; the largest gap that a result depends on is Rs 6.53 Cr of holdings without the IRR file\'s cash flows for their debt.');
    assert.equal(first(at(FA, 'family-a client 1')), 'The page rests on the holdings as valued on 30 Sep 2026 and on sources dated 31 Aug 2026 to 15 Dec 2026; the largest gap that a result depends on is Rs 1.37 Cr of holdings without a company list or holdings statement.');
    for (const [name, ps] of ALL) assert.match(first(ps), /^The page rests on the holdings as valued on /, name);
  });
});
