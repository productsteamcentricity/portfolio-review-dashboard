// covers: I-34 D-029 Q-65 CIO-A1 CIO-A2 CIO-A4 CIO-B1 CIO-B3 CIO-B4 CIO-B5 CIO-D1 CIO-D2 CIO-H1 CIO-H2C CIO-X1 insights page text
// The complete text of pages 1 and 2 (W-201): the one public entry, the full page 1 of hand book P and book B written out,
// and over the eight books and the hand books: every paragraph within four sentences and the word cap (the overall view
// within two), every sentence lint-clean with no advice word and no dash, every printed number traced to a figure of the
// findings the item is written from (linked findings included), the recurring markers at most once a page, the reading
// column in the owner's labels only, and determinism.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { case1, case2, case3, case4, case5, case6, case7, case8 } from '../../../fixtures/insight-books.ts';
import { bookFacts } from '../../../helpers/insight-books-run.ts';
import { bookP, bookQ } from '../../../helpers/insight-book-p.ts';
import { BOOK_B } from './book-b.ts';
import { page1Text, page2Text, printPage, runInsights, type InsightRun, type PageText } from '../../../../app/src/insights/index.ts';
import type { InsightFinding } from '../../../../app/src/insights/finding.ts';
import { PAGE1_DEFAULTS } from '../../../../app/src/insights/defaults.ts';
import { clausesOf, lintBases, lintMarkers, lintParagraph, lintRepeatedFigures, lintSentence, OWNER_LABELS, splitSentences } from '../../../../app/src/insights/language/index.ts';
import { findingNumbers, numbersIn, untraced } from '../../../helpers/insight-language.ts';

const PAGE1_P = [
  'PORTFOLIO OBSERVATIONS',
  '',
  'Overall view',
  '- Two fund houses are above the 25.0% cap for one fund house, with Rs 34.00 Cr of the mutual fund money between them. HDFCB comes to 20.3% of the portfolio across five lines.',
  '',
  'Needs attention',
  '1. Two fund houses each run more than the 25.0% cap for one fund house, Rs 34.00 Cr of the mutual fund money together. X runs 52.9%, Rs 18.00 Cr, and y 47.1%, Rs 16.00 Cr. Different scheme names from x and y do not spread the money across different processes.',
  '2. F_A is 20.0% of the portfolio, above the profile\'s 10.0% limit for one scheme. With it, the five largest lines hold 80.0% of the portfolio.',
  '3. Added up across its routes, ACME comes to Rs 6.00 Cr, 12.0% of the portfolio, through two lines. A setback at ACME would reach the portfolio as a shareholder and as a lender at once, on the 84.2% of equity looked through. Its paper is 41.7% of the Rs 14.40 Cr of debt, above the 15.0% limit for one issuer.',
  '4. Rs 10.14 Cr of the portfolio, 20.3%, depends on one company, HDFCB, reached through five lines. That is Rs 5.00 Cr directly, Rs 1.94 Cr through three funds and Rs 3.20 Cr as its debt. Its shares are 21.7% of the Rs 32.00 Cr of equity looked through, above the profile\'s 10.0% limit for one stock. Its paper is 22.2% of the Rs 14.40 Cr of debt, above the 15.0% limit for one issuer.',
  '5. Bank is 40.0% of the equity the portfolio holds through its funds and shares, against a 35.0% limit for one sector. With Rs 5.20 Cr of Bank debt through debt funds on top, the sector comes to Rs 18.00 Cr, 36.0% of the portfolio, on the 84.2% of equity looked through.',
  '6. One company sits behind two of the lines: TCS, Rs 3.40 Cr or 6.8% of the portfolio. That is Rs 3.00 Cr directly and Rs 0.40 Cr through one fund. The figure is on the 84.2% of equity looked through. Its shares are 10.6% of the Rs 32.00 Cr of equity looked through, above the profile\'s 10.0% limit for one stock.',
  '',
  'To confirm',
  '- The 22.0% XIRR reported for F_D, Rs 10.00 Cr, is 1,450 basis points above what its benchmark and the debt yields allow, so it is to be confirmed against the holding\'s transactions.',
  '',
  'Nothing to report',
  '- The portfolio\'s equity is in four companies, with no repetition across the two equity funds large enough to mark duplication.',
];
const PAGE1_B = [
  'PORTFOLIO OBSERVATIONS',
  '',
  'Overall view',
  '- The portfolio\'s equity, Rs 14.00 Cr of it in four equity funds, reaches only three companies. Alpha Large Cap trails Test Index on more than one period, a shortfall of about Rs 7.0 lakh a year at today\'s holding.',
  '',
  'Needs attention',
  '1. Behind the portfolio\'s equity, Rs 14.00 Cr of it in four equity funds, sit only three companies, bought nine times. The holdings bear this out: Beta Large Cap overlaps the other equity funds by 73% on average and the closest pair shares 100%; three of the funds are Large Cap funds by stated category, Rs 12.00 Cr together.',
  '2. Alpha Large Cap is held in both plans, as the scheme names state: Rs 4.00 Cr in Regular and Rs 2.00 Cr in Direct.',
  '3. Against Test Index, its benchmark, Alpha Large Cap is behind by 200 and 150 basis points over one and three years, on Rs 6.00 Cr. Alpha Large Cap is also 30.0% of the portfolio, above the 10.0% limit for one scheme. The returns are as reported and cover 85.7% of the equity fund money. On the three-year gap the shortfall is worth about Rs 7.0 lakh a year on the current holding.',
  '',
  'What is right',
  '- No equity fund reads Persistent underperformer; Rs 6.00 Cr, 42.9% of the equity fund money, is in Consistent outperformers. Alpha Large Cap trails Test Index by up to 200 basis points over one and three years yet reads Consistent outperformer among peers: the shortfall is against the index, not against funds of its kind. Delta Flexi Cap, Rs 2.00 Cr, has Insufficient history, which is no verdict on the fund.',
];

/** Every finding the run holds, merged children included, by id. */
function findingsById(run: InsightRun): Map<string, InsightFinding> {
  const out = new Map<string, InsightFinding>();
  const walk = (x: unknown): void => {
    if (Array.isArray(x)) { for (const e of x) walk(e); return; }
    if (!x || typeof x !== 'object') return;
    const o = x as Record<string, unknown>;
    if (typeof o.id === 'string' && typeof o.testId === 'string' && 'figures' in o) out.set(o.id, o as unknown as InsightFinding);
    for (const [k, v] of Object.entries(o)) if (k !== 'figures' && k !== 'rows') walk(v);
  };
  walk([run.selection, run.results]);
  return out;
}

function checkPage(label: string, run: InsightRun, p: PageText, page: 1 | 2): void {
  const byId = findingsById(run);
  const texts: string[] = [];
  for (const s of p.sections) {
    for (const it of s.items) {
      if (it.label !== undefined) {
        for (const l of it.label.split('; ')) assert.ok(OWNER_LABELS.includes(l), `${label}: ${l}`);
        continue;
      }
      texts.push(it.text);
      const overall = s.heading === 'Overall view';
      const limits = overall ? { sentences: PAGE1_DEFAULTS.overallSentences, words: PAGE1_DEFAULTS.page1HardWords } : page === 1 ? { sentences: PAGE1_DEFAULTS.page1Sentences, words: PAGE1_DEFAULTS.page1HardWords } : { sentences: 4, words: 90 };
      assert.deepEqual(lintParagraph(it.text, limits), [], `${label}: ${it.text}`);
      assert.deepEqual(lintBases(it.text), [], `${label}: ${it.text}`);
      if (page === 1) assert.deepEqual(lintRepeatedFigures(it.text), [], `${label}: ${it.text}`);
      const figs = page === 2 || it.findingIds.length === 0
        ? numbersIn([run.page2, run.page1?.bookCr])
        : [...it.findingIds, ...it.links].flatMap((id) => { const f = byId.get(id); assert.ok(f, `${label}: no finding ${id}`); return findingNumbers(f); });
      for (const sen of splitSentences(it.text)) {
        assert.deepEqual(lintSentence(sen, { names: it.names }), [], `${label}: ${sen}`);
        assert.deepEqual(untraced(sen, it.names, figs), [], `${label}: ${sen}`);
      }
    }
  }
  assert.deepEqual(lintMarkers(texts), [], label);
}

const BOOKS: Array<[string, () => import('../../../../app/src/insights/facts.ts').PortfolioFacts]> = [
  ...[case1, case2, case3, case4, case5, case6, case7, case8].map((mk, i): [string, () => import('../../../../app/src/insights/facts.ts').PortfolioFacts] => [`book ${i + 1}`, () => { const c = mk(); return bookFacts(c.id, c.book, c.bonds); }]),
  ['hand book P', bookP], ['hand book Q', bookQ], ['book B', BOOK_B],
];

describe('the complete page text (W-201)', () => {
  test('hand book P: page 1 written out in full', () => {
    assert.equal(printPage(page1Text(runInsights(bookP()))!), PAGE1_P.join('\n') + '\n');
  });
  test('book B: page 1 written out in full (the laggard that reads Consistent outperformer is reconciled once)', () => {
    const t = page1Text(runInsights(BOOK_B()))!;
    assert.equal(printPage(t), PAGE1_B.join('\n') + '\n');
    const right = t.sections.find((s) => s.heading === 'What is right')!;
    assert.equal(right.items[0]!.links.length, 1);
  });
  test('every book: caps, lints, markers, traceability, owner labels, determinism', () => {
    for (const [label, mk] of BOOKS) {
      const facts = mk();
      const run = runInsights(facts);
      const p1 = page1Text(run);
      assert.ok(p1, label);
      checkPage(`${label} p1`, run, p1, 1);
      assert.ok(p1.sections[0]!.heading === 'Overall view', label);
      for (const s of p1.sections) for (const it of s.items) assert.ok(splitSentences(it.text).length <= 4, `${label}: ${it.text}`);
      const p2 = page2Text(run);
      if (p2) checkPage(`${label} p2`, run, p2, 2);
      assert.equal(JSON.stringify(runInsights(mk()).text), JSON.stringify(run.text), `${label}: determinism`);
    }
  });
  test('the overall view differs in kind from book to book', () => {
    const leads = new Set(BOOKS.map(([, mk]) => page1Text(runInsights(mk()))!.sections[0]!.items[0]!.text.split(':')[0]));
    assert.ok(leads.size >= 5, [...leads].join(' | '));
  });
  // W-223 (W-218's probe): the rules whose silence this file did not notice, each on a book where it fires
  const itemsOf = (n: number, heading: string): string[] => { const c = [case1, case2, case3, case4, case5, case6, case7, case8][n - 1]!(); return page1Text(runInsights(bookFacts(c.id, c.book, c.bonds)))!.sections.find((s) => s.heading === heading)?.items.map((i) => i.text) ?? []; };
  test('CIO-A4 on book 3: the sub-scale item needs attention', () => {
    assert.ok(itemsOf(3, 'Needs attention').some((t) => t.startsWith('32.0% of the portfolio, Rs 8.00 Cr, is spread over 15 small lines.')));
  });
  test('CIO-H2C on book 7: the cost above the ceiling needs attention, on the IPS row\'s figures', () => {
    assert.ok(itemsOf(7, 'Needs attention').some((t) => t.startsWith('The portfolio costs 165 basis points a year on its Rs 30.00 Cr, 90 basis points above the Balanced profile\'s ceiling')));
  });
  test('CIO-X1 on book 3: the largest equity fund read Persistent underperformer folds into its laggard item', () => {
    const c = case3();
    const run = runInsights(bookFacts(c.id, c.book, c.bonds));
    assert.ok((run.page1!.folded ?? []).some((x) => x.testId === 'CIO-X1'), 'X1 is folded');
    assert.ok(itemsOf(3, 'Needs attention').some((t) => /Axis Large Cap is also the largest equity fund in the portfolio, and one of the overlapping pair, read Persistent underperformer\./.test(t)));
  });
  test('a trimmed item keeps its overflow in the evidence rows', () => {
    const t = page1Text(runInsights(bookP()))!;
    const all = t.sections.flatMap((s) => s.items);
    assert.ok(all.some((i) => i.evidence.length > 0));
  });
});

describe('the paragraph and page lints: a failing and a passing example each', () => {
  test('at most four sentences', () => {
    const five = 'Rs 4.00 Cr is in Regular plans. Two funds hold it. Rs 1.00 Cr is direct. The cost is Rs 2.1 lakh. That is 52 basis points.';
    assert.ok(lintParagraph(five).some((f) => f.rule === 'too many sentences'));
    assert.deepEqual(lintParagraph('Rs 4.00 Cr is in Regular plans. Two funds hold it. Bajaj Finance Ltd. is one company.'), []);
  });
  test('the word cap', () => {
    assert.ok(lintParagraph(Array.from({ length: 90 }, () => 'word').join(' ') + '.').some((f) => f.rule === 'too many words'));
    assert.deepEqual(lintParagraph(Array.from({ length: 60 }, () => 'word').join(' ') + '.').filter((f) => f.rule === 'too many words'), []);
  });
  test('one rupee unit per sentence', () => {
    assert.ok(lintSentence('The Rs 17.00 Cr in Regular costs Rs 12.5 lakh a year.').some((f) => f.rule === 'mixed rupee units'));
    assert.deepEqual(lintSentence('The Rs 17.00 Cr in Regular costs Rs 0.13 Cr a year.'), []);
  });
  test('a recurring marker at most once a page', () => {
    const page = ['Rs 4.00 Cr sits in Regular plans, going by the scheme names.', 'Rs 1.00 Cr sits in Regular plans, going by the scheme names.'];
    assert.equal(lintMarkers(page)[0]?.rule, 'recurring marker');
    assert.deepEqual(lintMarkers([page[0]!, 'Rs 1.00 Cr sits in Regular plans, as the scheme names state.']), []);
  });
});

describe('variety: at least four phrasings for the main roles', () => {
  test('same job, cost, laggards, company and sub-scale', () => {
    const want: Array<[string, 'claim' | 'implication' | 'evidence']> = [
      ['CIO-A1', 'claim'], ['CIO-A2', 'claim'], ['CIO-H1', 'claim'], ['CIO-H2C', 'claim'], ['CIO-H2C', 'implication'], ['MERGE-cost', 'evidence'],
      ['CIO-D1', 'claim'], ['MERGE-company', 'claim'], ['CIO-B1', 'claim'], ['CIO-A4', 'claim'], ['CIO-B5', 'claim'],
    ];
    for (const [id, role] of want) {
      const set = clausesOf(id as never) as unknown as Record<string, unknown[] | undefined> | undefined;
      assert.ok(set, id);
      assert.ok((set[role] ?? []).length >= 4, `${id} ${role}: ${(set[role] ?? []).length}`);
    }
  });
});
