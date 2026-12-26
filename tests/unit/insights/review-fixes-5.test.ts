// covers: E-44 E-45 U-22 BR-8.3 BR-8.5 CR-0020 CIO pages round 7 on the eight representative books (ticket W223)
// Each test fails on the code before its fix of ticket W223 and passes after; the books are those of
// tests/fixtures/cio-representative-books.ts (synthetic), and the two parity books.
//  1  no part of a sentence template is ever printed: a list's item template resolves its own segments ("[?each  each]"
//     of the merged sleeve's XIRR line is kept only when two funds share one gap); the lint refuses a sentence that still
//     holds a template mark; the lint over pages 1 and 2 of the eight books and both parity books, every scope, is clean
//     (book 2 printed two laggards with five gaps in one sentence: two laggards above four numbers take a sentence each).
//  2  one rule for debt in a sector (book 4): the sector item counts every debt route the company item counts: the debt
//     funds' Finance weights (Rs 3.12 Cr) and the Bajaj Finance NCDs held directly (Rs 7.00 Cr; the issuer is a Finance
//     company, its share being held), Rs 10.12 Cr; the sector Rs 17.88 Cr, 51.1% of the book (before: Rs 3.12 Cr and
//     Rs 10.88 Cr beside the company item's Rs 7.25 Cr of Bajaj Finance debt). A bond whose issuer has no sector on file is
//     not classed, and the sentence says the debt is through debt funds.
//  3  "against peers" and "against its category" only on a category rank: book 6 has no pack, so HDFC Small Cap's Persistent
//     underperformer is read from its returns against Nifty Smallcap 250 - TRI; the link says so and names no peers (the
//     same finding with its reading on a rank keeps the peer sentence).
//  4a D264 (a): several fund houses above the cap are one page-1 item that names each with its share and rupees (books 1,
//     3, 7 and 8 printed two items): book 8, HDFC 32.0% (Rs 8.00 Cr) and Nippon India 32.0% (Rs 8.00 Cr) of the Rs 25.00 Cr
//     of mutual funds, Rs 16.00 Cr together; its money beyond the cap is (32 - 25)% x 25 twice, Rs 3.50 Cr. A book with one
//     house above the cap (book 2) keeps its one-house sentence.
//  5  wording: "only N companies" only when the companies are few against the positions (each held, on the repetition
//     ratio, in at least half the funds: book 1's 1,575 positions in 483 companies across 22 funds, 3.3 a company, are not
//     "only"; hand book B's nine positions in three companies across four funds are); "the fund at the centre of the
//     overlap" needs a group of three or more (book 3's two funds are "the pair"); the line on returns that could not be read
//     goes under "To confirm", never "Nothing to report" (books 1 and 8).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { REP_CASES } from '../../fixtures/cio-representative-books.ts';
import { scopeRunsOf } from '../../parity/cio-before-after.ts';
import { everyFinding, findingsOf, near, repRun } from '../../helpers/cio-representative.ts';
import { A1_CLAUSES } from '../../../app/src/insights/language/bank/same-job.ts';
import { D4_CLAUSES } from '../../../app/src/insights/language/bank/returns.ts';
import { excessCrOf } from '../../../app/src/insights/select.ts';
import type { B4HouseFigures } from '../../../app/src/insights/tests/cio-b4.ts';
import { linkPass } from '../../../app/src/insights/language/link.ts';
import { D2_CLAUSES } from '../../../app/src/insights/language/bank/quality.ts';
import { allFitting } from '../../../app/src/insights/language/clauses.ts';
import type { D2Figures } from '../../../app/src/insights/tests/cio-d2.ts';
import type { InsightFinding } from '../../../app/src/insights/finding.ts';
import { rep4 } from '../../fixtures/cio-representative-books.ts';
import { runInsights } from '../../../app/src/insights/index.ts';
import type { PortfolioFacts } from '../../../app/src/insights/facts.ts';
import type { B1Figures } from '../../../app/src/insights/tests/cio-b1.ts';
import type { B3Figures } from '../../../app/src/insights/tests/cio-b3.ts';
import { cioRunOfState, createStore } from '../../../app/src/ui/store.ts';
import type { CioRefs } from '../../../app/src/views/cio-pages-vm.ts';
import type { InsightRun } from '../../../app/src/insights/index.ts';
import { nodeWiring } from '../../helpers/node-wiring.ts';
import { memoryPrefs } from '../../helpers/sample-review.ts';
import { refdataBlock } from '../../helpers/legacy-engine.ts';
import { buildStockIndex } from '../../../app/src/engine/lookthrough/company.ts';
import { bookById } from '../../parity/both-books.ts';
import { lintSentence, splitSentences } from '../../../app/src/insights/language/index.ts';
import { renderSentence } from '../../../app/src/insights/language/template.ts';

const meta = refdataBlock('FUND_MGR_META') as { asOf?: string } | null;
const REFS: CioRefs = {
  erTable: refdataBlock('MF_ER_TABLE') as never, fundManagers: refdataBlock('FUND_MGR') as Record<string, unknown>,
  ...(meta?.asOf ? { fundManagersAsOf: meta.asOf } : {}), stocks: buildStockIndex(refdataBlock('STOCK_RET') as never),
};

/** A parity book's CIO runs: the family scope and every client scope. */
function parityRuns(id: 'family-a' | 'sweep-1'): Array<{ scope: string; run: InsightRun }> {
  const b = bookById(id);
  const store = createStore({ wiring: nodeWiring(), prefs: memoryPrefs().prefs, logos: [] });
  store.dispatch({ type: 'file-picked', fileName: `${id}.xlsx`, bytes: b.base });
  store.dispatch({ type: 'accept' });
  store.dispatch({ type: 'as-on', day: b.asOn.day });
  if (b.irr) { store.dispatch({ type: 'irr-picked', fileName: `${id}-irr.xlsx`, bytes: b.irr }); store.dispatch({ type: 'irr-accept' }); }
  const out: Array<{ scope: string; run: InsightRun }> = [];
  const f = cioRunOfState(store.get(), REFS);
  if (f && 'run' in f) out.push({ scope: 'family', run: f.run });
  for (const k of (store.get().lookthrough.result?.scopes ?? []).map((s) => s.basis.key).filter((x) => x.startsWith('client:'))) {
    store.dispatch({ type: 'scope-picked', key: k });
    const r = cioRunOfState(store.get(), REFS);
    if (r && 'run' in r) out.push({ scope: k, run: r.run });
  }
  return out;
}

/** Every printed sentence of pages 1 and 2 (labels apart), with the names its item carries. */
const sentencesOfRun = (run: InsightRun): Array<{ s: string; names: readonly string[] }> =>
  [run.text.page1, run.text.page2].flatMap((p) => (p?.sections ?? []).flatMap((sec) => sec.items.filter((i) => i.label === undefined)
    .flatMap((i) => splitSentences(i.text).map((s) => ({ s, names: i.names })))));

describe('fix 1: no part of a sentence template is printed', () => {
  test('a list item\'s [?flag ...] is kept only when the element\'s flag is true', () => {
    const ctx = { items: { it: '{name:n} by {bpsn:g} basis points[?each  each]' }, names: ['F1', 'F2', 'F3'] };
    const one = renderSentence('The XIRR trails for {list:xs:it}.', { xs: [{ n: 'F1', g: 670, each: false }, { n: 'F2', g: 690, each: false }] }, ctx)!;
    assert.equal(one.text, 'The XIRR trails for F1 by 670 basis points and F2 by 690 basis points.');
    const two = renderSentence('The XIRR trails for {list:xs:it}.', { xs: [{ n: 'F1 and F3', g: 700, each: true }] }, ctx)!;
    assert.equal(two.text, 'The XIRR trails for F1 and F3 by 700 basis points each.');
  });
  test('book 8, page 1: the merged sleeve item writes its XIRR line with no raw template part', () => {
    const { out, run } = repRun('rep-8');
    assert.doesNotMatch(out.after.page1!, /\[\?|\]/);
    // the line is the item's text, or (when the page's sentence cap trims it, as since fix 4a) its evidence rows
    const sleeve = run.text.page1!.sections.flatMap((s) => s.items).find((i) => i.findingIds.some((id) => id.includes('+sleeve:')))!;
    assert.match([sleeve.text, ...sleeve.evidence].join(' '), /the XIRR trails its benchmark for HDFC Large Cap by 670 basis points and ICICI Pru Flexi Cap by 690 basis points\./);
  });
  test('the lint refuses a sentence that holds a template mark', () => {
    for (const bad of ['HDFC Large Cap trails by 670 basis points[?each each], Rs 5.00 Cr.', 'The fund trails by {bps:gap}, Rs 5.00 Cr.', 'The fund trails [by 700 basis points], Rs 5.00 Cr.']) {
      assert.ok(lintSentence(bad, { names: ['HDFC Large Cap'] }).some((f) => f.rule === 'template marker'), bad);
    }
    assert.ok(!lintSentence('HDFC Large Cap trails by 670 basis points, Rs 5.00 Cr.', { names: ['HDFC Large Cap'] }).some((f) => f.rule === 'template marker'));
  });
  test('the lint over pages 1 and 2 of the eight books and both parity books, every scope: no finding', () => {
    const runs = [
      ...REP_CASES.map((mk) => mk()).flatMap((c) => scopeRunsOf(c).map((r) => ({ where: `${c.id} ${r.scope}`, run: r.run }))),
      ...(['family-a', 'sweep-1'] as const).flatMap((id) => parityRuns(id).map((r) => ({ where: `${id} ${r.scope}`, run: r.run }))),
    ];
    assert.ok(runs.length >= 12, `${runs.length} runs`);
    assert.ok(runs.some((r) => r.where.includes('client:')), 'at least one client scope is read');
    for (const { where, run } of runs) for (const { s, names } of sentencesOfRun(run)) assert.deepEqual(lintSentence(s, { names }), [], `${where}: ${s}`);
  });
});

describe('fix 2: one rule for debt in a sector', () => {
  test('book 4: the Finance item counts the debt funds\' Finance paper and the NCDs of a Finance issuer held directly', () => {
    const { run, out } = repRun('rep-4');
    const x = findingsOf(run, 'CIO-B3')[0]!.figures as B3Figures;
    assert.ok(near(x.debtViaFundsCr, 3.120935, 1e-6) && near(x.debtDirectCr, 7, 1e-6) && near(x.debtCr, 10.120935, 1e-6), JSON.stringify(x));
    assert.ok(near(x.totalCr, 17.879513, 1e-6) && near(x.shareOfBook, 17.879513 / 35, 1e-6) && x.debtUnclassedCr === 0);
    const bajaj = findingsOf(run, 'CIO-B1').map((f) => f.figures as B1Figures).find((b) => b.company.label === 'Bajaj Finance Ltd.')!;
    assert.ok(bajaj.viaDebtCr <= x.debtCr, 'the company\'s debt is inside its sector\'s debt');
    assert.match(out.after.page1!, /With Rs 10\.12 Cr of Finance debt on top, the sector comes to Rs 17\.88 Cr, 51\.1% of the portfolio\./);
  });
  test('a directly held bond whose issuer has no sector on file is not classed: the sentence names its base', () => {
    const { facts } = scopeRunsOf(rep4())[0]!;
    const d = facts.detail!;
    const holdings = Object.fromEntries(Object.entries(d.holdings).map(([k, h]) => [k, h.company.kind === 'value' && h.company.v.label === 'Bajaj Finance Ltd.'
      ? { ...h, company: { ...h.company, v: { ...h.company.v, sector: null } } } : h]));
    const f2: PortfolioFacts = { ...facts, detail: { ...d, holdings } };
    const run = runInsights(f2);
    const x = findingsOf(run, 'CIO-B3')[0]!.figures as B3Figures;
    assert.ok(near(x.debtCr, 3.120935, 1e-6) && x.debtDirectCr === 0 && near(x.debtUnclassedCr, 7, 1e-6), JSON.stringify(x));
    const t = run.text.page1!.sections.flatMap((s) => s.items.map((i) => i.text)).join('\n');
    assert.match(t, /With Rs 3\.12 Cr of Finance debt through debt funds on top, the sector comes to Rs 10\.88 Cr/);
  });
});

describe('fix 3: peers and category only on a category rank', () => {
  const withBasis = (f: InsightFinding, basis: 'rank' | 'returns'): InsightFinding => {
    const x = f.figures as D2Figures;
    return { ...f, figures: { ...x, readings: x.readings.map((r) => (r.reading === 'review' ? { ...r, basis } : r)) } };
  };
  test('book 6: the reading made from benchmark returns says so and never mentions peers', () => {
    const { run, out } = repRun('rep-6');
    const d2 = findingsOf(run, 'CIO-D2')[0]!;
    assert.ok((d2.figures as D2Figures).readings.filter((r) => r.reading === 'review').every((r) => r.basis === 'returns'), 'no pack: the reading rests on the returns');
    assert.match(out.after.page1!, /HDFC Small Cap also reads Persistent underperformer, a reading made from the same returns against Nifty Smallcap 250 - TRI\./);
    for (const line of out.after.page1!.split('\n').filter((l) => /^\d\. /.test(l))) assert.doesNotMatch(line, /against peers|against (?:its|their) categor/, line);
  });
  test('the same link on a reading resting on a category rank keeps "against peers"', () => {
    const { run } = repRun('rep-6');
    const d1 = everyFinding(run).find((f) => f.testId === 'CIO-D1')!;
    const d2 = findingsOf(run, 'CIO-D2')[0]!;
    const said = (basis: 'rank' | 'returns') => [...linkPass([d1, withBasis(d2, basis)]).values()].flat().map((l) => l.text).join(' ');
    assert.match(said('rank'), /against its category, so the shortfall shows against peers as well as against Nifty Smallcap 250 - TRI/);
    assert.doesNotMatch(said('returns'), /peers|categor/);
  });
  test('the D2 claim: "against its category" only when every fund it names is read on a rank', () => {
    for (const id of ['rep-1', 'rep-2', 'rep-6', 'rep-8']) {
      const d2 = findingsOf(repRun(id).run, 'CIO-D2')[0]!;
      for (const basis of ['rank', 'returns'] as const) {
        const f = withBasis(d2, basis);
        const v = { ...D2_CLAUSES.view(f), cls: f.evidenceClass, coverage: f.coverage, affectedShare: f.affectedShare, affectedCr: f.affectedValueCr };
        const texts = allFitting(D2_CLAUSES.claim, v as never, { items: D2_CLAUSES.items ?? {}, names: D2_CLAUSES.names(v as never) }).flatMap((c) => c.sentences.map((r) => r.text)).join(' ');
        if (basis === 'returns') assert.doesNotMatch(texts, /categor|peers/, `${id}: ${texts}`);
        else if ((d2.figures as D2Figures).byReading.review.funds > 0) assert.match(texts, /against (?:its|their) categor/, `${id}: ${texts}`);
      }
    }
  });
});

describe('fix 4a (D264 a): several fund houses above the cap are one item', () => {
  const b4Items = (id: string): string[] => {
    const { run } = repRun(id);
    return run.text.page1!.sections.find((s) => s.heading === 'Needs attention')!.items.filter((i) => i.findingIds.some((x) => x.startsWith('CIO-B4@'))).map((i) => i.text);
  };
  test('books 1, 3, 7 and 8: one B4 item on page 1, naming each house with its share and rupees', () => {
    const want: Record<string, Array<[string, string, string]>> = {
      'rep-1': [['Axis', '28.8%', 'Rs 19.00 Cr'], ['HDFC', '25.8%', 'Rs 17.00 Cr']], 'rep-3': [['HSBC', '46.2%', 'Rs 6.00 Cr'], ['HDFC', '30.8%', 'Rs 4.00 Cr']],
      'rep-7': [['DSP', '58.3%', 'Rs 3.50 Cr'], ['Aditya Birla Sun Life', '41.7%', 'Rs 2.50 Cr']], 'rep-8': [['HDFC', '32.0%', 'Rs 8.00 Cr'], ['Nippon India', '32.0%', 'Rs 8.00 Cr']],
    };
    for (const [id, houses] of Object.entries(want)) {
      const items = b4Items(id);
      assert.equal(items.length, 1, `${id}: ${items.join(' | ')}`);
      for (const [h, pct, cr] of houses) assert.ok(items[0]!.includes(`${h} `) && items[0]!.includes(`${pct}, ${cr}`), `${id}: ${h} ${pct} ${cr} in ${items[0]}`);
      assert.equal(findingsOf(repRun(id).run, 'CIO-B4').filter((f) => (f.figures as B4HouseFigures).kind === 'house').length, 1, id);
    }
    assert.match(b4Items('rep-8')[0]!, /^Two fund houses each run more than the 25\.0% cap for one fund house, Rs 16\.00 Cr of the mutual fund money together\. HDFC runs 32\.0%, Rs 8\.00 Cr, and Nippon India 32\.0%, Rs 8\.00 Cr\./);
  });
  test('the money beyond the cap is every named house\'s, added: book 8, Rs 3.50 Cr', () => {
    const f = findingsOf(repRun('rep-8').run, 'CIO-B4').find((x) => (x.figures as B4HouseFigures).kind === 'house')!;
    assert.ok(near(excessCrOf(f), 3.5, 1e-6), String(excessCrOf(f)));
  });
  test('one house above the cap keeps its own sentence (book 2)', () => {
    const items = b4Items('rep-2');
    assert.deepEqual(items, ['HDFC manages 39.1% of the mutual fund money, Rs 18.00 Cr, above the 20.0% cap for one fund house.']); // CR-0036: the rule's cap
  });
});

describe('fix 4a follow-up: the attribution item a freed place brings onto page 1 (family-a, an advisor scope)', () => {
  test('one other line with a gain is "the one other line ... put into it"', () => {
    const v = { top: 'Fund A', cr: 0.72, gain: 0.323, total: 0.466, share: 0.694, rest: 0.143, restOn: 0.357, restInv: 0.4, restInvested: 0.4, others: 1, bm: null, mismatch: false };
    const ctx = { items: {}, names: ['Fund A'] };
    const texts = allFitting(D4_CLAUSES.evidence, v as never, ctx).flatMap((c) => c.sentences.map((r) => r.text));
    assert.deepEqual(texts, ['The one other line with a gain made 35.7% on the Rs 40.0 lakh put into it, not annualised.']);
    const two = allFitting(D4_CLAUSES.evidence, { ...v, others: 2 } as never, ctx).flatMap((c) => c.sentences.map((r) => r.text));
    assert.deepEqual(two, ['The other two lines with a gain made 35.7% on the Rs 40.0 lakh put into them, not annualised.']);
  });
});

describe('fix 5: wording', () => {
  const section = (id: string, heading: string): string => (repRun(id).run.text.page1!.sections.find((s) => s.heading === heading)?.items ?? []).map((i) => i.text).join('\n');
  test('book 1: 483 companies behind 22 funds are not "only"; the A1 claims say "only" just when each company is in half the funds', () => {
    assert.doesNotMatch(repRun('rep-1').out.after.page1!, /\bonly 483\b|only \d[\d,]* companies/);
    assert.match(repRun('rep-1').out.after.page1!, /22 equity funds hold Rs 66\.00 Cr; the portfolio's equity is 1,575 stock positions in 483 companies\./);
    const claims = (x: { listed: number; positions: number; companies: number }) => {
      const v = { ...x, funds: x.listed, per: x.positions / x.companies, perActive: null, cr: 14, indexFunds: false, hybrids: null, names: [], indexLowers: false, few: (x.positions / x.companies) * 2 >= x.listed };
      return allFitting(A1_CLAUSES.claim, v as never, { items: {}, names: [] }).flatMap((c) => c.sentences.map((r) => r.text)).join(' ');
    };
    assert.match(claims({ listed: 4, positions: 9, companies: 3 }), /only three/);
    assert.doesNotMatch(claims({ listed: 22, positions: 1575, companies: 483 }), /only/);
  });
  test('book 3: two overlapping funds are the pair; the centre of the overlap needs three or more', () => {
    const t = section('rep-3', 'Needs attention');
    assert.doesNotMatch(t, /centre of the overlap|at the centre/);
    assert.match(t, /HDFC Large Cap is also the largest equity fund in the portfolio, and one of the overlapping pair, trailing NIFTY 100 - TRI on more than one period\./);
    // CR-0036 (item 4): with one benchmark map, book 1's page 1 carries the laggards item (three funds) in place of the peer
    // reading, so its centre is named in the overlap item itself
    assert.match(repRun('rep-1').out.after.page1!, /Mirae Asset Large Cap overlaps the other equity funds by 45% on average/, 'a group of three or more keeps its centre');
  });
  test('book 8: the returns that could not be read are under "To confirm", never "Nothing to report"; book 1 has none since the one benchmark map (CR-0036)', () => {
    assert.doesNotMatch(repRun('rep-1').out.after.page1!, /could not be read against a benchmark/);
    for (const id of ['rep-8']) {
      assert.doesNotMatch(section(id, 'Nothing to report'), /could not be read/, id);
      assert.match(section(id, 'To confirm'), /could not be read against a benchmark/, id);
    }
  });
});
