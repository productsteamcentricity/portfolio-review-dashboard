// covers: I-34 D-029 Q-65 CIO-A1 CIO-A2 CIO-A3 CIO-A4 CIO-A5 CIO-A7 CIO-D1 CIO-D2 CIO-H1 CIO-H2 CIO-X1 insights part 3 language layer
// The insight engine's language layer (app/src/insights/language) on the hand-worked books of part 1 (book B, Rs 20 Cr:
// tests/unit/insights/known-answers.test.ts works its figures by hand). Each observation is written out in full; every
// number in it is traced to a figure of the finding through the one formatter; the lints have a failing and a passing
// example each; the bank refuses a sentence with no client figure; edits keep their evidence. Synthetic names and money.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { runInsights } from '../../../../app/src/insights/index.ts';
import type { InsightFinding } from '../../../../app/src/insights/finding.ts';
import {
  applyEdit, clauseProblems, composePage, fmt, GUARD_AUDIBLE, lintDeck, lintInference, lintOpeners, lintSentence, lintStatic, makeEdit,
  neutralLineOf, numberTokens, OWNER_LABELS, page1Items, page2Text, registerClauses, registeredTests, type ClauseSet, type Observation,
} from '../../../../app/src/insights/language/index.ts';
import { ADVICE_WORDS } from '../../../../app/src/observations/compose.ts';
import { BOOK_B, BOOK_INDEX, BOOK_SMALL, BOOK_X1 } from './book-b.ts';
import { everyRendering, findingNumbers, numbersIn, untraced } from '../../../helpers/insight-language.ts';

const all = (r: ReturnType<typeof runInsights>): InsightFinding[] => [...r.selection.ranked, ...r.selection.supporting, ...r.selection.toConfirm];
const pageOf = (mk: () => ReturnType<typeof BOOK_B>) => { const run = runInsights(mk()); return { run, page: composePage(all(run)) }; };
const findingsOf = (o: Observation, run: ReturnType<typeof runInsights>): InsightFinding[] => all(run).filter((f) => o.findingIds.includes(f.id));
const CLASS_RANK = { 'data-limited': 0, moderate: 1, high: 2 } as const;

// Book B's page, ranked then supporting, exactly as composed (FRAMEWORK c; the owner's 9.2).
const BOOK_B_TEXT: ReadonlyArray<[string, string]> = [
  ['CIO-A1', 'Behind the portfolio\'s equity, Rs 14.00 Cr of it in four equity funds, sit only three companies, bought nine times. The holdings bear this out: Beta Large Cap overlaps the other equity funds by 73% on average and the closest pair shares 100%; three of the funds are Large Cap funds by stated category, Rs 12.00 Cr together. Across all the funds, Regular plans, going by the scheme names, cost Rs 12.5 lakh a year more than Direct, 74 basis points on the money in them. With 85.7% of the equity fund money in Large Cap, the four schemes are closer to one Large Cap position than to four separate choices. Which of the four funds holds companies the others lack is the question for the fund pages.'],
  ['CIO-B5', 'One scheme, Alpha Large Cap, carries Rs 6.00 Cr, 30.0% of the portfolio, where the profile allows 10.0% for one scheme. With it, the five largest lines hold 95.0% of the portfolio.'],
  ['CIO-D1', 'Against Test Index, its benchmark, Alpha Large Cap is behind by 200 and 150 basis points over one and three years, on Rs 6.00 Cr. The returns are as reported and cover 85.7% of the equity fund money. On the three-year gap the shortfall is worth about Rs 7.0 lakh a year on the current holding. How well Test Index fits the mandate of Alpha Large Cap decides whether the gap is a verdict on the manager.'],
  ['CIO-D2', 'No equity fund reads Persistent underperformer; Rs 6.00 Cr, 42.9% of the equity fund money, is in Consistent outperformers. Delta Flexi Cap, Rs 2.00 Cr, has Insufficient history, which is no verdict on the fund. The readings, on the latest category comparison on file where there is one, cover 85.7% of the equity fund money.'],
  ['CIO-A5', 'Alpha Large Cap is held in both plans, as the scheme names state: Rs 4.00 Cr in Regular and Rs 2.00 Cr in Direct.'],
  ['CIO-A7', 'Beta Large Cap, Rs 4.00 Cr, is bought through two distributors: Rs 3.00 Cr through North and Rs 1.00 Cr through South. The one exposure is reported under two relationships, and each statement shows only its part of Beta Large Cap.'],
  ['CIO-H2', 'Disclosed fund costs come to about Rs 24.3 lakh a year, 122 basis points of the portfolio. The figure is on the Rs 19.00 Cr of funds with a ratio on file, at 128 basis points. Rs 1.00 Cr in listed shares and bonds carries no fund fee.'],
  ['CIO-X3', 'This reading covers Rs 20.00 Cr as on 30 Nov 2026.'],
];

const BOOK_B_PAGE2 = 'Four equity funds hold Rs 14.00 Cr, 70.0% of the portfolio, across two categories. The nine stock positions of the portfolio\'s equity resolve to three companies. All six fund pairs share 50% or more of their holdings. Regular plans, going by the scheme names, cost Rs 12.5 lakh a year more than Direct across the funds.';

const OTHER_TEXT: ReadonlyArray<[string, () => ReturnType<typeof BOOK_B>, string, string]> = [
  ['X1 book', BOOK_X1, 'CIO-X1', 'The largest equity fund, Big Value, holds Rs 8.00 Cr and reads Persistent underperformer. Two funds are read on the latest category comparison on file. The poorest reading carries the largest cheque, 80.0% of the portfolio.'],
  ['X1 book', BOOK_X1, 'CIO-D2', 'Rs 8.00 Cr of the Rs 10.00 Cr in equity funds, 80.0%, is in the fund read as Persistent underperformer: Big Value. Small Value reads Consistent outperformer, Rs 2.00 Cr (20.0%). Two of the readings rest on the latest category comparison on file.'],
  ['twenty-five small lines', BOOK_SMALL, 'CIO-A4', '25 lines hold Rs 10.00 Cr between them, 100.0% of the portfolio. Each sits under 1.5% of the portfolio or under Rs 1.00 Cr. No one of the 25 is large enough on its own to change the result.'],
];

describe('book B, written out in full', () => {
  test('every observation of the page, in rank order, exactly as composed', () => {
    const { page } = pageOf(BOOK_B);
    assert.deepEqual(page.unwritten, []);
    assert.deepEqual(page.observations.map((o) => [o.testId, o.paragraphs[0]]), BOOK_B_TEXT);
  });
  test('page 2: the opening paragraph, the lines above the tables and the reading column in the owner\'s labels', () => {
    const run = runInsights(BOOK_B());
    const t = page2Text(run.page2!, run.scopeKey);
    assert.equal(t.opening, BOOK_B_PAGE2);
    assert.deepEqual(t.lines, {
      category: 'Three of the four equity funds are Large Cap funds, with 85.7% of the equity fund money.',
      topPairs: 'The closest pair, Beta Large Cap and Delta Flexi Cap, shares 100% of its holdings, and six pairs are at 50% or more.',
      commonCompanies: 'A sits in four of the funds, Rs 6.60 Cr of exposure through them.',
      subScale: null,
      duplicates: ['Alpha Large Cap is held in both plans, as the scheme names state them.', 'Beta Large Cap is bought through more than one distributor.'],
      cost: null,
      readings: 'Alpha Large Cap, the largest equity fund, reads Consistent outperformer.',
      notMutualFunds: null,
    });
    assert.deepEqual(t.readingLabels.map((r) => [r.fund, r.label, r.tags]), [
      ['Alpha Large Cap', 'Consistent outperformer', []], ['Beta Large Cap', 'In line with peers', ['Overlapping exposure']],
      ['Delta Flexi Cap', 'Insufficient history', ['Overlapping exposure']], ['Gamma Large Cap', 'In line with peers', ['Overlapping exposure']],
    ]);
    for (const r of t.readingLabels) for (const l of [r.label, ...r.tags]) assert.ok(OWNER_LABELS.includes(l), l);
  });
  for (const [name, mk, id, text] of OTHER_TEXT) {
    test(`${name}: ${id} written out in full`, () => {
      const { page } = pageOf(mk);
      assert.equal(page.observations.find((o) => o.testId === id)?.paragraphs[0], text);
    });
  }
  test('the merged "same job" paragraph keeps every child: finding ids of A1, A2, A3 and H1', () => {
    const { run, page } = pageOf(BOOK_B);
    const same = page.observations[0]!;
    const f = run.selection.ranked[0]!;
    assert.deepEqual(same.findingIds, [f.id, ...f.children!.map((c) => c.id)]);
    assert.equal(same.fingerprint, f.fingerprint);
  });
});

const BOOKS = [BOOK_B, BOOK_X1, BOOK_INDEX, BOOK_SMALL];

describe('every printed number is a figure of the finding, through the one formatter', () => {
  test('observations of every hand book: each number traced (names and tenor words are no figures)', () => {
    for (const mk of BOOKS) {
      const { run, page } = pageOf(mk);
      for (const o of page.observations) {
        const figs = findingsOf(o, run).flatMap(findingNumbers);
        for (const s of o.sentences) assert.deepEqual(untraced(s.text, o.names, figs), [], s.text);
      }
    }
  });
  test('page 2 text: each number is one of page 2\'s data', () => {
    for (const mk of BOOKS) {
      const run = runInsights(mk());
      const t = page2Text(run.page2!, run.scopeKey);
      const figs = numbersIn(run.page2);
      for (const s of [t.opening, ...Object.values(t.lines).flat()].filter((x): x is string => typeof x === 'string')) assert.deepEqual(untraced(s, t.names, figs), [], s);
    }
  });
  test('the trace catches a number that is no figure', () => {
    assert.deepEqual(untraced('Four funds hold Rs 14.00 Cr and 7 companies.', [], [4, 14]), ['7']);
    assert.deepEqual(numberTokens('Nifty 50 Index trails by 88 basis points over three and five years.', ['Nifty 50 Index']), ['88']);
  });
});

describe('the formatter', () => {
  test('rupees, shares, basis points, ratios, counts, dates', () => {
    assert.equal(fmt.money(3.93), 'Rs 3.93 Cr');
    assert.equal(fmt.money(0.352), 'Rs 35.2 lakh');
    assert.equal(fmt.money(0.9996), 'Rs 1.00 Cr', 'a lakh figure that rounds to 100.0 is printed in Crore');
    assert.equal(fmt.money(1234.5), 'Rs 1,234.50 Cr');
    assert.equal(fmt.money(fmt.inrToCr(1_250_000)), 'Rs 12.5 lakh');
    assert.equal(fmt.money(fmt.inrToCr(1_250_000), 'Cr'), 'Rs 0.13 Cr', 'half away from zero');
    assert.equal(fmt.share(0.453), '45.3%');
    assert.equal(fmt.sharePct(70), '70.0%');
    assert.equal(fmt.pct(49.24), '49%');
    assert.equal(fmt.bps(0.88 * 100), '88 basis points');
    assert.equal(fmt.bps(1), '1 basis point');
    assert.equal(fmt.ratio(3), '3.0');
    assert.equal(fmt.count(4, true), 'Four');
    assert.equal(fmt.count(2050), '2,050');
    assert.equal(fmt.date('2026-11-30'), '30 Nov 2026');
    assert.equal(fmt.fundName('Axis Large Cap Fund-Reg(G)'), 'Axis Large Cap');
    assert.equal(fmt.categoryName('Sectoral - Banking & Financial Services'), 'Banking & Financial Services');
  });
});

describe('the lints: one failing and one passing example each', () => {
  const cases: ReadonlyArray<[string, string, string]> = [
    ['dash', 'The gap is wide \u2014 88 basis points on Rs 2.55 Cr.', 'The gap is 88 basis points on Rs 2.55 Cr.'],
    ['percentage points', 'The fund trails by 0.88 pp on Rs 2.55 Cr.', 'The fund trails by 88 basis points on Rs 2.55 Cr.'],
    ['rupee format', 'The funds hold Rs 3.9 Cr.', 'The funds hold Rs 3.93 Cr.'],
    ['mixed rupee units', 'The Rs 17.00 Cr in Regular costs Rs 12.5 lakh a year.', 'The Regular plans cost Rs 12.5 lakh a year.'],
    ['share decimals', 'The lines hold Rs 3.93 Cr, 11% of the portfolio.', 'The lines hold Rs 3.93 Cr, 11.2% of the portfolio.'],
    ['too many numbers', 'Four funds hold Rs 14.00 Cr in three companies through nine positions, 3.0 each.', 'Four funds hold Rs 14.00 Cr in three companies.'],
    ['date format', 'Values are as on 2026-11-30 for Rs 3.93 Cr.', 'Values are as on 30 Nov 2026 for Rs 3.93 Cr.'],
    ['advice word', 'The four funds should be cut to two.', 'Whether four funds are needed is the question.'],
    ['market event', 'After the election the four funds fell.', 'The four funds fell 3.0%.'],
    ["label not the owner's", 'Beta Large Cap needs review on Rs 4.00 Cr.', 'Beta Large Cap reads Persistent underperformer on Rs 4.00 Cr.'],
    ['rank printed', 'Beta Large Cap is ranked 15 of 20.', 'Beta Large Cap reads Persistent underperformer.'],
    ['filler', 'A significant Rs 4.00 Cr sits in Regular plans.', 'Rs 4.00 Cr sits in Regular plans.'],
    ['generic statement', 'Past performance is no guide to the Rs 4.00 Cr.', 'Rs 4.00 Cr trails by 88 basis points.'],
    ['chart narration', 'The chart shows Rs 4.00 Cr in Regular plans.', 'Rs 4.00 Cr is in Regular plans.'],
    ['no client figure', 'The number of schemes is not adding diversification.', 'The four schemes hold three companies.'],
    ['small count in digits', 'The 4 schemes hold 3 companies.', 'The four schemes hold three companies.'],
  ];
  for (const [rule, bad, good] of cases) {
    test(rule, () => {
      const names = ['Beta Large Cap'];
      assert.ok(lintSentence(bad, { names }).some((f) => f.rule === rule), `${rule} not caught in: ${bad} ${JSON.stringify(lintSentence(bad, { names }))}`);
      assert.deepEqual(lintSentence(good, { names }), [], good);
    });
  }
  test('inference: a fact never carries a marker; moderate carries one; data limited says "to be confirmed"', () => {
    assert.equal(lintInference(['Rs 4.00 Cr is in Regular plans, as reported.'], 'high')[0]?.rule, 'inference on a fact');
    assert.deepEqual(lintInference(['Rs 4.00 Cr is in Regular plans.'], 'high'), []);
    assert.equal(lintInference(['Rs 4.00 Cr is in Regular plans.'], 'moderate')[0]?.rule, 'unmarked inference');
    assert.deepEqual(lintInference(['Rs 4.00 Cr is in Regular plans, going by the scheme names.'], 'moderate'), []);
    assert.equal(lintInference(['The total covers 58.5% of the fund money.'], 'data-limited')[0]?.rule, 'unmarked inference');
    assert.deepEqual(lintInference(['With 58.5% priced, the total is to be confirmed.'], 'data-limited'), []);
  });
  test('openers: two observations on a page never open with the same word', () => {
    assert.equal(lintOpeners(['Four funds hold Rs 14.00 Cr.', 'Four lines hold Rs 3.93 Cr.'])[0]?.rule, 'same opener');
    assert.deepEqual(lintOpeners(['Four funds hold Rs 14.00 Cr.', 'Twelve lines hold Rs 3.93 Cr.']), []);
  });
  test('a sentence of eight words or more is printed once per deck', () => {
    assert.equal(lintDeck(['The four schemes hold the same three companies again.', 'The four schemes hold the same three companies again.'])[0]?.rule, 'repeated sentence');
    assert.deepEqual(lintDeck(['The four schemes hold the same three companies again.', 'Beta Large Cap holds Rs 4.00 Cr.']), []);
  });
});

describe('every text the bank can produce is clean', () => {
  test('every phrasing of every role, rendered on every finding of the hand books: no lint, no advice word', () => {
    for (const mk of BOOKS) {
      const run = runInsights(mk());
      for (const f of all(run).flatMap((x) => [x, ...(x.children ?? [])])) {
        const names = (registeredTests().includes(f.testId) ? composePage([f]).observations[0]?.names : []) ?? [];
        for (const s of everyRendering(f)) {
          assert.deepEqual(lintSentence(s, { names }).map((x) => x.rule), [], s);
          assert.ok(!ADVICE_WORDS.test(s.replace(new RegExp(names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') || '^$', 'g'), '')), s);
        }
      }
    }
  });
  test('composed pages: every sentence lint-clean, inference marked by class, openers distinct, no sentence repeated', () => {
    for (const mk of BOOKS) {
      const { run, page } = pageOf(mk);
      for (const o of page.observations) {
        for (const s of o.sentences) assert.deepEqual(lintSentence(s.text, { names: o.names }), [], s.text);
        const lowest = findingsOf(o, run).flatMap((f) => [f, ...(f.children ?? [])]).reduce((m, f) => (CLASS_RANK[f.evidenceClass] < CLASS_RANK[m] ? f.evidenceClass : m), 'high' as InsightFinding['evidenceClass']);
        assert.deepEqual(lintInference(o.sentences.map((s) => s.text), lowest), [], o.paragraphs[0]);
      }
      assert.deepEqual(lintOpeners(page.observations.map((o) => o.paragraphs[0]!)), []);
      const t = page2Text(run.page2!, run.scopeKey);
      assert.deepEqual(lintDeck([...page.observations.map((o) => o.paragraphs[0]!), t.opening, ...Object.values(t.lines).flat().filter((x): x is string => typeof x === 'string')]), []);
    }
  });
  test('every guard of a printed finding is audible (an index pair is "the same market", moderate evidence states its coverage)', () => {
    for (const mk of BOOKS) {
      const { run, page } = pageOf(mk);
      for (const o of page.observations) {
        for (const f of findingsOf(o, run).flatMap((x) => (x.children ? x.children : [x]))) {
          if (!o.voiced.includes(f.id)) continue;
          for (const g of f.guards) assert.match(o.paragraphs[0]!, GUARD_AUDIBLE[g.code], `${f.testId} ${g.code}: ${o.paragraphs[0]}`);
        }
      }
    }
    const d2 = pageOf(BOOK_B).page.observations.find((o) => o.testId === 'CIO-D2')!;
    assert.match(d2.paragraphs[0]!, /cover 85\.7% of the equity fund money/);
  });
});

describe('determinism, the registry and page 1', () => {
  test('the same findings give the same text, byte for byte', () => {
    assert.equal(JSON.stringify(pageOf(BOOK_B).page), JSON.stringify(pageOf(BOOK_B).page));
  });
  test('a new test\'s clauses are refused when a sentence can print no client figure or name', () => {
    const bad: ClauseSet<{ n: number }> = {
      testId: 'CIO-X1', shape: 'pattern', view: () => ({ n: 1 }), names: () => [], headline: { kind: 'count', path: 'n', label: 'n' },
      claim: [{ id: 'bad.c', sentences: ['The number of schemes is not adding proportionate diversification[ across {count:n}].'] }],
      implication: [{ id: 'bad.i', sentences: ['Investors should consider {count:n} funds.'] }],
    };
    const problems = clauseProblems(bad as never).map((p) => `${p.phrasing}: ${p.problem}`);
    assert.ok(problems.some((p) => p === 'bad.c: can print a sentence with no client figure or name'), problems.join('; '));
    assert.ok(problems.some((p) => p.startsWith('bad.i: advice word')), problems.join('; '));
    assert.throws(() => registerClauses(bad), /refused/);
  });
  test('static words of the registered bank pass the static lints (registration would have thrown)', () => {
    assert.deepEqual(lintStatic('Whether the gap reflects the manager is the matter to settle first.'), []);
    // W-201: 11 of part 1 + 12 of part 2 (B1, B3, B4, B5, C2, F1, C3, D4, D5, D1P, E1, X3) + H2C + the 3 merged sets;
    // W-205: + CIO-E2 (the allocation against the profile's bands)
    assert.equal(registeredTests().length, 28);
  });
  test('page 1 items: attention ranked, openers distinct, the quiet family given its neutral line from page 2', () => {
    const run = runInsights(BOOK_B());
    const p1 = page1Items(run.selection, run.page2, neutralLineOf);
    // no more than two of one family: A7 is the third of the same-job family (A1, A5) and stays on its page; after the
    // review fixes D2 is positive (Beta reads In line with peers) and Omega is no laggard (a cash fund inside its TER)
    assert.deepEqual(p1.attention.map((o) => o.testId), ['CIO-A1', 'CIO-B5', 'CIO-D1', 'CIO-A5']);
    assert.deepEqual(lintOpeners([...p1.attention, ...p1.positives, ...p1.toConfirm].map((o) => o.paragraphs[0]!)), []);
    assert.deepEqual(p1.quietFamilies, []);
    assert.deepEqual(p1.unwritten, []);
  });
});

describe('an analyst\'s edit keeps its evidence', () => {
  test('the edit replaces the paragraph, keeps the finding ids and fingerprint; changed evidence marks it stale', () => {
    const o = pageOf(BOOK_B).page.observations.find((x) => x.testId === 'CIO-A5')!;
    const edit = makeEdit(o, 'family', 'Alpha Large Cap sits in both plans: Rs 4.00 Cr Regular, Rs 2.00 Cr Direct.', '2026-12-18T10:00:00.000Z');
    const kept = applyEdit(o, { [edit.key]: edit });
    assert.deepEqual(kept.paragraphs, [edit.text]);
    assert.deepEqual(kept.findingIds, o.findingIds);
    assert.equal(kept.fingerprint, o.fingerprint);
    assert.equal(kept.edit!.stale, false);
    assert.equal(kept.edit!.textGenerated, o.paragraphs[0]);
    assert.deepEqual(kept.edit!.lint, []);
    // Alpha's Regular holding grows from 4 to 5 Cr: same subject and key, new evidence
    const b = BOOK_B();
    const h = b.holdings.find((x) => x.id === 'Alpha Large Cap#1')!;
    h.valueCr = { ...h.valueCr, v: 5 } as typeof h.valueCr;
    const o2 = composePage(all(runInsights(b))).observations.find((x) => x.testId === 'CIO-A5')!;
    assert.equal(o2.key, o.key);
    assert.notEqual(o2.fingerprint, o.fingerprint);
    const stale = applyEdit(o2, { [edit.key]: edit });
    assert.equal(stale.edit!.stale, true);
    assert.deepEqual(stale.paragraphs, [edit.text]);
  });
  test('an edit that breaks a rule is kept and its lint reported', () => {
    const o = pageOf(BOOK_B).page.observations[0]!;
    const e = applyEdit(o, { [o.key]: makeEdit(o, 'family', 'The funds should be cut \u2014 0.88 pp is too much.', '2026-12-18T10:00:00.000Z') });
    assert.deepEqual(e.paragraphs, ['The funds should be cut \u2014 0.88 pp is too much.']);
    assert.ok(['advice word', 'dash', 'percentage points'].every((r) => e.edit!.lint.some((l) => l.rule === r)));
  });
});
