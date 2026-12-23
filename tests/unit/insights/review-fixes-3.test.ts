// covers: CR-0020 D240 D243 count agreement CIO-A3 CIO-B1 CIO-B5 CIO-E2 CIO-H2C insights review fixes, third pass (V-192)
// W-205: the known answers of review V-192 and the Moderator's D243, each failing at 63b22506 and passing after. Synthetic
// funds and the eight fixture books only (the parity books' agreement with the dashboard's sections is in
// cio-agreement.test.ts; the pack through the store in tests/exports/pptx/cio-pack-rank.test.ts).
//  1  every breached IPS row counts as a breach (B5 on the single-scheme row included) and is never pushed off page 1 by
//     the cap of two of one family: case-7's six breaches all print.
//  2  the cost item splits the disclosed fund cost from the fee the cost section assumes for PMS and AIF, names the
//     assumed part as assumed, and a finding resting on it is partial data (case-2).
//  5  a company within every limit is never under "Needs attention" nor in the overall view.
//  6  the overall view carries only figures its items print; a return gap is a shortfall, never a "cost".
//  8  A3 never groups passive funds of different indices.
// 11  CIO-E2: the allocation against the profile's bands, a known answer by hand, inside and outside; three phrasings or more.
// 12  the cost item under Rs 10 lakh and 10 bp of the book is no "Needs attention" item (book P, the Moderator's D236.4).
// sentences: the faulty sentences of the review, by their pattern, on every page of the eight books and the hand books.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { case1, case2, case3, case4, case5, case6, case7, case8 } from '../../fixtures/insight-books.ts';
import { bookFacts } from '../../helpers/insight-books-run.ts';
import { book } from '../../helpers/insight-facts.ts';
import { BALANCED, withDetail } from '../../helpers/insight-detail.ts';
import { bookP, bookQ } from '../../helpers/insight-book-p.ts';
import { BOOK_B } from './language/book-b.ts';
import { runInsights, type InsightRun } from '../../../app/src/insights/index.ts';
import { breachesLimit } from '../../../app/src/insights/select.ts';
import { runTests, type InsightFinding } from '../../../app/src/insights/finding.ts';
import { CIO_TESTS as CIO_TESTS_ALL, PART2_TESTS } from '../../../app/src/insights/tests/index.ts';
import { CIO_A3, indexKeyOf } from '../../../app/src/insights/tests/cio-a3.ts';
import type { E2Figures } from '../../../app/src/insights/tests/cio-e2.ts';
import type { H2CFigures } from '../../../app/src/insights/tests/cio-h2c.ts';
import type { IpsFacts, PortfolioFacts } from '../../../app/src/insights/facts.ts';
import { clausesOf, lintSentence, splitSentences } from '../../../app/src/insights/language/index.ts';
import { renderSentence } from '../../../app/src/insights/language/template.ts';

const CASES = [case1, case2, case3, case4, case5, case6, case7, case8].map((mk) => mk());
const RUNS = new Map<string, InsightRun>();
const runOf = (id: string): InsightRun => {
  if (!RUNS.has(id)) { const c = CASES.find((x) => x.id === id)!; RUNS.set(id, runInsights(bookFacts(c.id, c.book, c.bonds))); }
  return RUNS.get(id)!;
};
const BOOKS: Array<[string, () => InsightRun]> = [
  ...CASES.map((c): [string, () => InsightRun] => [c.id, () => runOf(c.id)]),
  ['book P', () => runInsights(bookP())], ['book Q', () => runInsights(bookQ())], ['book B', () => runInsights(BOOK_B())],
];
const findingOf = (r: InsightRun, id: string): InsightFinding =>
  [...r.selection.ranked, ...r.selection.supporting, ...r.selection.toConfirm].find((f) => f.id === id)!;
const textsOf = (r: InsightRun): string[] => [r.text.page1, r.text.page2].flatMap((p) => p?.sections.flatMap((s) => s.items.map((i) => i.text)) ?? []);

/** A book of 10 Cr (6 equity, 4 debt) with the IPS allocation rows given: equity and debt at the percentages asked. */
function allocationBook(eqPct: number, debtPct: number): PortfolioFacts {
  const f = withDetail(book([{ key: 'E', cr: 6, companies: [['A', 100]] }, { key: 'D', cr: 4, cls: 'Debt', companies: null }]), { profile: BALANCED });
  const row = (key: string, particulars: string, actual: number, min: number, max: number) => ({
    key, particulars, band: `${min}% - ${max}%`, min, max, unit: 'pct' as const, actual, why: null,
    breach: actual > max || actual < min, deviation: actual > max ? actual - max : actual < min ? actual - min : 0,
  });
  const ips: IpsFacts = { profile: 'Balanced', cost: null, rows: [row('effEq', 'Equity', eqPct, 40, 60), row('effDebt', 'Debt', debtPct, 40, 60), row('reit', 'REITs & InvITs', 0, 0, 10), row('commodity', 'Commodities', 0, 0, 10)] };
  return { ...f, detail: { ...f.detail!, ips: { kind: 'value', v: ips, unit: 'pct', prov: { sources: ['test'], method: 'test' } } } } as PortfolioFacts;
}

describe('review item 1 (D243.4): every breached IPS row is a breach, seated before the family cap', () => {
  test('case-7: six breached rows (sector, allocation, scheme, two companies, cost): all six print, three of one family included', () => {
    const r = runOf('case-7');
    const p = r.page1!;
    assert.equal(p.attention.length, 6);
    assert.ok(p.attention.every((a) => breachesLimit(findingOf(r, a.findingId))), p.attention.map((a) => a.testId).join(','));
    const conc = p.attention.filter((a) => a.family === 'concentration').length;
    assert.ok(conc > 2, `the concentration family has ${conc} breaches on the page, beyond the cap of two`);
  });
  test('B5 above the profile\'s single-scheme row is a breach (rule "line"), before a non-breach (book Q)', () => {
    const r = runInsights(bookQ());
    const b5 = r.page1!.attention.find((a) => a.testId === 'CIO-B5')!;
    assert.ok(breachesLimit(findingOf(r, b5.findingId)));
  });
});

describe('review item 2 (D243.2): the cost is the IPS row, the assumed fee named as assumed and partial data', () => {
  test('case-2: 12 mutual funds, 3 PMS and 3 AIF priced at the cost section\'s 1.5% and 2.5%; the item says which part is assumed', () => {
    const r = runOf('case-2');
    const h = r.page1!.attention.find((a) => a.testId === 'CIO-H2C')!;
    const x = h.figures as H2CFigures;
    assert.ok(x.ips && x.ips.assumedBp > 0);
    assert.ok(Math.abs(x.ips.disclosed.bp + x.ips.assumedBp - x.ips.bp) < 1e-9, 'disclosed and assumed add to the row');
    assert.equal(h.evidenceClass, 'moderate', 'partial data');
    const t = r.text.page1!.sections.slice(1).flatMap((s) => s.items).find((i) => i.findingIds.includes(h.findingId))!.text;
    // D246 N1: one base per figure (each part of the portfolio), the money behind each part named
    assert.match(t, /Disclosed ratios on Rs [\d.]+ Cr of mutual funds give (\d+) basis points of the portfolio; the fee the cost section assumes for (PMS and AIF|PMS|AIF) on Rs [\d.]+ Cr gives (\d+) basis points, not disclosed\./);
    const [total, disc, asm] = [/costs (\d+) basis points/, /give (\d+) basis points of the portfolio/, /gives (\d+) basis points/].map((re) => Number(t.match(re)![1]));
    assert.equal(disc! + asm!, total, t);
    // the reviewer's book 2: Rs 20.00 Cr of PMS and AIF (16 + 4) that the cost row counts nowhere is named as not included
    assert.match(t, /Rs 20\.00 Cr of PMS and AIF is not included/);
  });
});

describe('review item 5: a company within every limit is never under "Needs attention" nor in the overall view', () => {
  for (const [name, mk] of BOOKS) test(name, () => {
    const r = mk();
    for (const a of [...r.page1!.attention, ...r.page1!.overall.items]) {
      if (a.testId !== 'CIO-B1' && !a.findingId.includes('+company:')) continue;
      assert.ok(breachesLimit(findingOf(r, a.findingId)), `${a.findingId} is within every limit`);
    }
  });
});

describe('review item 6: the overall view carries only figures its items print; a return gap is a shortfall', () => {
  for (const [name, mk] of BOOKS) test(name, () => {
    const r = mk();
    const p1 = r.text.page1!;
    const overall = p1.sections[0]!.items.map((i) => i.text).join(' ');
    const rest = p1.sections.slice(1).flatMap((s) => s.items.map((i) => i.text)).join(' ');
    for (const n of overall.match(/Rs [\d,.]+ (Cr|lakh)|[\d,.]+%|[\d,]+ basis points/g) ?? []) assert.ok(rest.includes(n), `${n} of the overall view is printed by an item: ${overall}`);
    assert.doesNotMatch(overall, /cost about Rs [^.]* in shortfall|shortfall[^.]*\bcosts?\b/i);
  });
});

describe('review item 8: A3 never groups passive funds of different indices', () => {
  test('a Nifty 50 and a Nifty Next 50 index fund are two indices; two houses\' Nifty 50 funds are one', () => {
    const f = (key: string, house: string) => book([{ key, cr: 5, house, passive: true, cat: 'Index Funds', companies: [['A', 50]] }]).funds[0]!;
    assert.notEqual(indexKeyOf(f('Alpha Nifty 50 Index Fund-Reg(G)', 'Alpha')), indexKeyOf(f('Alpha Nifty Next 50 Index Fund-Reg(G)', 'Alpha')));
    assert.equal(indexKeyOf(f('Alpha Nifty 50 Index Fund-Reg(G)', 'Alpha')), indexKeyOf(f('Beta Nifty 50 Index Fund-Dir(G)', 'Beta')).replace(/\bdir\b/, '').trim());
    const facts = book([
      { key: 'Alpha Nifty 50 Index Fund', cr: 5, house: 'Alpha', passive: true, cat: 'Index Funds', companies: [['A', 50]] },
      { key: 'Alpha Nifty Next 50 Index Fund', cr: 5, house: 'Alpha', passive: true, cat: 'Index Funds', companies: [['B', 50]] },
      { key: 'Gamma Flexi Cap', cr: 5, cat: 'Flexi Cap', companies: [['C', 50]] },
    ]);
    const res = runTests([CIO_A3], facts)[0]!;
    const groups = res.kind === 'fired' ? res.findings.map((x) => x.subjects) : [];
    assert.ok(!groups.some((g) => g.includes('Alpha Nifty 50 Index Fund') && g.includes('Alpha Nifty Next 50 Index Fund')), JSON.stringify(groups));
  });
});

describe('CIO-E2 (D243.3): the allocation against the profile\'s bands, known answers by hand', () => {
  test('equity 75%, debt 25% of Rs 10.00 Cr against 40% to 60%: Rs 1.50 Cr above the top and Rs 1.50 Cr below the bottom, attention, a breach', () => {
    const res = runTests(PART2_TESTS, allocationBook(75, 25)).find((x) => x.testId === 'CIO-E2')!;
    assert.equal(res.kind, 'fired');
    const f = (res as { findings: InsightFinding[] }).findings[0]!;
    const x = f.figures as E2Figures;
    assert.equal(f.severity, 'attention'); assert.equal(x.breach, true);
    assert.deepEqual(x.out.map((o) => [o.key, o.side, o.edgeCr, o.band]), [['effEq', 'above', 1.5, '40% to 60%'], ['effDebt', 'below', 1.5, '40% to 60%']]);
    const r = runInsights(allocationBook(75, 25));
    const t = r.text.page1!.sections.slice(1).flatMap((s) => s.items).find((i) => i.findingIds.some((id) => id.startsWith('CIO-E2')))!.text;
    assert.match(t, /Equity is 75\.0% of the portfolio, Rs 1\.50 Cr above the top of the 40% to 60% band the Balanced profile sets\./);
    assert.match(t, /Debt is 25\.0%, the same amount below the bottom of its band\./);
    assert.doesNotMatch(t, /\b(reduce|increase|sell|buy|should|rebalance)\b/i, 'a fact, never an action');
  });
  test('equity 55%, debt 45%: inside every band; a positive naming the tightest margin (equity, Rs 50.0 lakh below the top)', () => {
    const res = runTests(PART2_TESTS, allocationBook(55, 45)).find((x) => x.testId === 'CIO-E2')!;
    const f = (res as { findings: InsightFinding[] }).findings[0]!;
    const x = f.figures as E2Figures;
    assert.equal(f.severity, 'positive'); assert.equal(x.breach, false);
    assert.deepEqual([x.tightest!.key, x.tightest!.edgeCr], ['effEq', 0.5]);
    const r = runInsights(allocationBook(55, 45));
    assert.ok(r.page1!.positives.some((p) => p.testId === 'CIO-E2'));
    const t = r.text.page1!.sections.find((s) => s.heading === 'What is right')!.items.map((i) => i.text).join(' ');
    assert.match(t, /Rs 50\.0 lakh/);
  });
  test('the bank holds three claim phrasings or more', () => {
    const set = clausesOf('CIO-E2' as never) as unknown as { claim: unknown[] };
    assert.ok(set.claim.length >= 3, `${set.claim.length}`);
  });
});

describe('review item 12 (D236.4): the cost item needs Rs 10 lakh a year or 10 bp of the book over the ceiling', () => {
  test('book P: Rs 2.6 lakh and 6 bp over the ceiling: supporting, not under "Needs attention"', () => {
    const r = runInsights(bookP());
    assert.ok(!r.page1!.attention.some((a) => a.testId === 'CIO-H2C' || a.children.some((c) => c.startsWith('CIO-H2C'))));
  });
});

describe('the sentences of the review, on every page of the eight books and the hand books', () => {
  for (const [name, mk] of BOOKS) test(name, () => {
    const r = mk();
    const items = textsOf(r);
    for (const t of items) {
      assert.ok((t.match(/\b(\w[\w ]*?) is also\b/g) ?? []).length <= 1, `stacked "is also": ${t}`);
      assert.doesNotMatch(t, /(debenture|bond|NCD)[^.]*\bscheme\b/i, t);
      assert.doesNotMatch(t, /cover 100\.0%/, t);
      assert.doesNotMatch(t, /by (\d+) basis points and [^.]* by \1 basis points/, t);
      assert.doesNotMatch(t, /\bthe one pair overlaps by\b/i, t);
      assert.doesNotMatch(t, /\bPMS\b[^.]*single-issuer line/i, t);
      assert.doesNotMatch(t, /Rs 0\.\d+ lakh/, `an amount under Rs 1 lakh is printed in rupees: ${t}`);
      assert.doesNotMatch(t, /\b0\.0% of the [^.]* (is|are) in\b/, `"none" for 0.0%: ${t}`);
      assert.doesNotMatch(t, /any of the one\b/, t);
      assert.doesNotMatch(t, /\bRs 0 (from|inside|above|below)\b/, `a zero margin is no figure: ${t}`);
    }
    const right = r.text.page1!.sections.find((s) => s.heading === 'What is right');
    for (const it of right?.items ?? []) assert.ok(splitSentences(it.text).length <= 4, `What is right within four sentences: ${it.text}`);
    // two items never repeat the same three figures
    const figs = r.text.page1!.sections.slice(1).flatMap((s) => s.items.map((i) => new Set(i.text.match(/Rs [\d,.]+ (Cr|lakh)|[\d,.]+%|[\d,]+ basis points/g) ?? [])));
    for (let i = 0; i < figs.length; i++) for (let j = i + 1; j < figs.length; j++) {
      const same = [...figs[i]!].filter((x) => figs[j]!.has(x));
      assert.ok(same.length < 3, `two items share ${same.join(', ')}`);
    }
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// W-205 round 2 (the reviewer's second pass, the Moderator's D246)
import { excessCrOf } from '../../../app/src/insights/select.ts';

describe('D246 N2: breaches in the order of their rupees beyond the limit; the overall view leads on item 1', () => {
  for (const [name, mk] of BOOKS) test(name, () => {
    const r = mk();
    const p = r.page1!;
    if (p.attention.length === 0) return;
    assert.equal(p.overall.restsOn[0], p.attention[0]!.findingId, 'the overall view leads on item 1');
    const ex = p.attention.map((a) => findingOf(r, a.findingId)).filter(breachesLimit).map(excessCrOf);
    for (let i = 1; i < ex.length; i++) assert.ok(ex[i - 1]! >= ex[i]!, `breaches out of order: ${ex.join(', ')}`);
  });
});

describe('D246 N3: no holding is the subject of two page-1 items', () => {
  for (const [name, mk] of BOOKS) test(name, () => {
    const items = mk().text.page1!.sections.find((s) => s.heading === 'Needs attention')?.items ?? [];
    const seen = new Map<string, number>();
    items.forEach((it, i) => { for (const m of it.text.match(/\d[\d.]*% of the portfolio/g) ?? []) { if (seen.has(m) && seen.get(m) !== i) assert.fail(`${m} in items ${seen.get(m)! + 1} and ${i + 1}`); seen.set(m, i); } });
  });
  test('book 8: the gold ETF that is all the commodities is one item (B5 goes to the allocation item)', () => {
    const r = runOf('case-8');
    assert.ok(!r.page1!.attention.some((a) => a.testId === 'CIO-B5'));
    assert.ok(r.page1!.folded!.some((x) => x.testId === 'CIO-B5' && x.into.startsWith('CIO-E2')));
  });
});

describe('D246 N4 and the partly closed sentences', () => {
  test('book 2: with no debt at all, said once and plainly', () => {
    const t = textsOf(runOf('case-2')).join('\n');
    assert.doesNotMatch(t, /as far short of the bottom of its own band/);
    assert.match(t, /with no debt at all, the portfolio is the same amount short of the bottom of the debt band/);
  });
  test('books 2 and 3: the overall view states the row first, never "lies above ... which is"', () => {
    for (const id of ['case-2', 'case-3']) assert.doesNotMatch(runOf(id).text.page1!.sections[0]!.items[0]!.text, /lies (above|below)|, which (is|are) /);
  });
  test('book 3: a share carries no fee, so a company is never "paid for twice"', () => {
    assert.doesNotMatch(textsOf(runOf('case-3')).join('\n'), /paid for twice/);
  });
  test('book 8: "is also" and "also reads" of one fund are one sentence', () => {
    const t = textsOf(runOf('case-8')).join('\n');
    assert.match(t, /Axis Large Cap is also the largest equity fund in the portfolio, and reads Persistent underperformer/);
  });
});

describe('D246 N5: a nil band (made-up profile): a limit of none, never the tightest margin', () => {
  const nilBook = (reit: number): PortfolioFacts => {
    const f = allocationBook(55, 45 - reit);
    const ips = (f.detail!.ips as { v: IpsFacts }).v;
    const rows = ips.rows.map((r) => (r.key === 'reit' ? { ...r, band: 'Nil', min: 0, max: 0, actual: reit, breach: reit > 0, deviation: reit } : r));
    return { ...f, detail: { ...f.detail!, ips: { kind: 'value', v: { ...ips, rows }, unit: 'pct', prov: { sources: ['test'], method: 'test' } } } } as PortfolioFacts;
  };
  test('REITs at 5% against a nil band: "where the profile allows none"', () => {
    const t = runInsights(nilBook(5)).text.page1!.sections.flatMap((s) => s.items.map((i) => i.text)).join('\n');
    assert.match(t, /REITs and InvITs are 5\.0% of the portfolio, Rs 50\.0 lakh, where the Balanced profile allows none\./);
    assert.doesNotMatch(t, /nil band/);
  });
  test('REITs at nil inside a nil band: never named as the tightest margin', () => {
    const res = runTests(PART2_TESTS, nilBook(0)).find((x) => x.testId === 'CIO-E2')!;
    const x = (res as { findings: InsightFinding[] }).findings[0]!.figures as E2Figures;
    assert.notEqual(x.tightest!.key, 'reit');
  });
});

// W-205 round 3 (the Moderator's item 1): where the IPS single-scheme row reads another figure than the claim's line, the
// page says which line the row reads. W-247 (KI-544): since CR-0024 the row reads the largest scheme with its plans, options,
// folios and holders added, and the sentence says so (never that the table reads each holding apart)
describe('round 3: the IPS single-scheme row named for what it reads', () => {
  const summedBook = (other: number, a: number, b: number, subject: string, actual: number): PortfolioFacts => {
    const f = withDetail(book([
      { key: 'Fund F', cr: a + b, companies: [['A', 90]], holdings: [{ cr: a, plan: 'regular' }, { cr: b, plan: 'direct' }] },
      { key: 'Line X', cr: other, product: 'PMS', companies: null },
      ...Array.from({ length: 10 }, (_, i) => ({ key: `Debt ${i + 1}`, cr: (10 - a - b - other) / 10, cls: 'Debt', companies: null })),
    ]), { profile: BALANCED });
    const ips: IpsFacts = { profile: 'Balanced', cost: null, rows: [{ key: 'snScheme', particulars: 'Single Scheme exposure', band: '0-10%', min: 0, max: 10, unit: 'pct', actual, why: null, breach: actual > 10, deviation: actual - 10, subject }] };
    return { ...f, detail: { ...f.detail!, ips: { kind: 'value', v: ips, unit: 'pct', prov: { sources: ['test'], method: 'test' } } } } as PortfolioFacts;
  };
  const textOf = (f: PortfolioFacts): string => runInsights(f).text.page1!.sections.flatMap((s) => s.items.map((i) => i.text)).join('\n');
  test('the largest line is another holding (a PMS): it is named as the largest single line in the portfolio', () => {
    const t = textOf(summedBook(1.5, 1.2, 0.8, 'Line X Regular', 15));
    assert.match(t, /the IPS table's Single Scheme row reads the largest scheme with its plans, options, folios and holders added, Line X Regular, at 15\.0%\./);
    assert.doesNotMatch(t, /its largest holding/);
  });
  test('the largest line is one of the scheme\'s own holdings: said so, with no other name', () => {
    const t = textOf(summedBook(0.5, 1.4, 0.6, 'Fund F Regular', 14));
    assert.match(t, /the IPS table's Single Scheme row reads 14\.0% for the largest scheme, its plans, options, folios and holders added\./);
  });
});

// W-205 round 4: number agreement after a count, in one place (format.ts agreeAfterCount, applied by the template renderer
// after every count slot) and linted (lint.ts 'count agreement') on every page of every book.
describe('round 4: a count of one takes the singular, in words or digits', () => {
  test('the renderer: noun, a verb after it or after one comma clause, and "their"', () => {
    const ctx = { items: {}, names: [] };
    const r = (src: string, v: unknown): string => renderSentence(src, v, ctx)!.text;
    assert.equal(r('The scheme is held through {count:n} lines.', { n: 1 }), 'The scheme is held through one line.');
    assert.equal(r('The scheme is held through {count:n} lines.', { n: 2 }), 'The scheme is held through two lines.');
    assert.equal(r('{count:n} fund pairs share 30% or more.', { n: 1 }), 'One fund pair shares 30% or more.');
    assert.equal(r('{count:n} {text:s} funds, {money:cr}, trail their benchmarks.', { n: 1, s: 'equity', cr: 6 }), 'One equity fund, Rs 6.00 Cr, trails its benchmarks.');
    assert.equal(r('{count:n} companies appear in {count:m} funds.', { n: 1, m: 1 }), 'One company appears in one fund.');
    assert.equal(r('{count:n} holdings, {money:cr}, sit below the floor.', { n: 12, cr: 1 }), '12 holdings, Rs 1.00 Cr, sit below the floor.');
  });
  test('the lint refuses one before a plural noun', () => {
    assert.ok(lintSentence('Fund F is held through one lines worth Rs 2.00 Cr.').some((f) => f.rule === 'count agreement'));
    assert.ok(lintSentence('Fund F is held through 1 equity funds worth Rs 2.00 Cr.').some((f) => f.rule === 'count agreement'));
    assert.ok(!lintSentence('One of the funds holds Rs 2.00 Cr.').some((f) => f.rule === 'count agreement'));
  });
  test('every page of the eight books and the hand books: no count of one before a plural', () => {
    for (const [id, mk] of BOOKS) {
      const r = mk();
      for (const t of textsOf(r)) for (const s of splitSentences(t)) assert.ok(!lintSentence(s).some((f) => f.rule === 'count agreement'), `${id}: ${s}`);
    }
  });
});

// D255 (W-205 round 5): a cash, index or exchange-traded fund is a laggard only beyond its own expense ratio plus 25 bp, on
// more than one period; without its own ratio it is not read (named in the silent reason and the finding's notRead).
describe('round 5 (D255): a cost-tracked fund lags only beyond its ratio plus 25 bp', () => {
  const r1 = (f: PortfolioFacts) => runTests(CIO_TESTS_ALL, f).find((x) => x.testId === 'CIO-D1')!;
  // TER 20 bp (Regular); returns behind the benchmark on 1Y and 3Y
  const liquid = (gapBp: number, ter: [number, number] | null, key = 'Liquid L') => ({ key, cr: 6, cls: 'Debt', cat: 'Liquid', companies: null, ...(ter ? { ter } : {}),
    holdings: [{ cr: 6, plan: 'regular' as const }], perf: { r1y: 7 - gapBp / 100, bm1y: 7, r3y: 6.8 - gapBp / 100, bm3y: 6.8 } });
  test('a liquid fund behind by its cost plus 10 bp on two periods: silent', () => {
    assert.equal(r1(book([liquid(30, [20, 10])])).kind, 'silent');
  });
  test('a liquid fund behind by its cost plus 40 bp on two periods: fires', () => {
    const r = r1(book([liquid(60, [20, 10])]));
    assert.equal(r.kind, 'fired');
  });
  test('an index fund behind by its cost plus 40 bp fires; plus 10 bp is silent (index funds by the same rule)', () => {
    const idx = (gap: number) => ({ key: 'Nifty Index', cr: 8, passive: true, cat: 'Index Funds', companies: [['A', 90]] as Array<[string, number]>, ter: [50, 20] as [number, number],
      holdings: [{ cr: 8, plan: 'regular' as const }], perf: { r1y: 12 - gap / 100, bm1y: 12, r3y: 13 - gap / 100, bm3y: 13 } });
    assert.equal(r1(book([idx(90)])).kind, 'fired');
    assert.equal(r1(book([idx(60)])).kind, 'silent');
  });
  test('a liquid fund with no expense ratio on file is not read, and named', () => {
    const r = r1(book([liquid(200, null)]));
    assert.equal(r.kind, 'silent');
    assert.match((r as { reason: string }).reason, /not read \(its own expense ratio is not on file.*\): Liquid L/);
  });
});
