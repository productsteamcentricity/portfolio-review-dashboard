// covers: CR-0020 D257 CIO-D6 insights stage 2 review fixes round 7
// W-222 (check V-201): CIO-D6's peer reading (D259) never excuses a fund beyond its peers on one period, and never blames a
// fund for another fund's gap; the debt issuer table keeps money-market placements apart from issuers (D263). Each test
// failed before its fix and passes after it.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { book, type FundSpec } from '../../helpers/insight-facts.ts';
import { withStage2Facts } from '../../helpers/insight-stage2.ts';
import { CIO_D6, d6Rows, type D6Figures } from '../../../app/src/insights/tests/cio-d6.ts';
import { runStage2Insights, runAllInsights } from '../../../app/src/insights/run-all.ts';
import { stage2Pages } from '../../../app/src/insights/pages-stage2.ts';
import { trackingTable } from '../../../app/src/insights/pages-stage2-tables.ts';
import { printPage } from '../../../app/src/insights/language/pages-text.ts';
import { lintStage2Pages } from '../../helpers/stage2-pages-lint.ts';
import type { PortfolioFacts } from '../../../app/src/insights/facts.ts';
import type { InsightFinding } from '../../../app/src/insights/finding.ts';

const IX: Array<[string, number | null, number | null]> = [['NIFTY 50 - TRI', 10.0, 12.0], ['Nifty Smallcap 250 - TRI', 10.0, 12.0], ['Nifty Midcap 150 - TRI', 10.0, 12.0], ['Nifty Bank - TRI', 10.0, 12.0]];
const fund = (key: string, cr: number, ter: [number, number], r1y: number, r3y: number): FundSpec => ({ key, cr, cat: 'Index Funds', passive: true, ter, perf: { bench: null, r1y, r3y } });
type Peer = [string, 'regular' | 'direct', number | null, number | null, number | null];
const bookOf = (funds: FundSpec[], peers: Peer[]): PortfolioFacts => withStage2Facts(book([...funds, { key: 'Active', cr: 100 - funds.reduce((t, f) => t + f.cr, 0), cat: 'Flexi Cap' }]),
  { indexReturns: { indexes: IX, peers } });
const three = (index: string, r1y: number, r3y: number, ter: number): Peer[] => ['A', 'B', 'C'].map((p) => [`${p} ${index} Index Fund-Reg(G)`, 'regular', r1y, r3y, ter]);
const d6s = (f: PortfolioFacts): InsightFinding[] => { const r = runStage2Insights(f).find((x) => x.testId === 'CIO-D6'); return r && r.kind === 'fired' ? r.findings : []; };
const pagesOf = (f: PortfolioFacts) => stage2Pages({ run: runAllInsights(f), stage2: runStage2Insights(f), facts: f });
const sectionOf = (f: PortfolioFacts, id: string): string | null => {
  for (const p of pagesOf(f)) for (const s of p.text.sections) if (s.items.some((i) => i.findingIds.includes(id))) return s.heading;
  return null;
};
const qualityText = (f: PortfolioFacts): string => printPage(pagesOf(f).find((p) => p.id === 'quality')!.text);
// every fund: ratio 50 bp; 1Y 9.0 and 3Y 10.8 against 10.0 and 12.0: 50 and 70 basis points beyond its fee
const UTI = fund('UTI Nifty 50 Index', 5, [50, 20], 9.0, 10.8);

describe('fix A: a fund beyond its peers on one period only is neither "beyond its peers" nor "with its peers"', () => {
  // V-201 case A: the peers 1Y 9.1, 3Y 11.7 at 40 bp: 50 and -10 beyond their fees; the fund 50 and 70: in line on one year,
  // 80 basis points beyond them over three years
  const caseA = (): PortfolioFacts => bookOf([UTI], three('Nifty 50', 9.1, 11.7, 40));
  // the mirror: the peers 1Y 9.7, 3Y 10.9 at 40 bp: -10 and 70; the fund 60 beyond them over one year, in line over three
  const mirror = (): PortfolioFacts => bookOf([UTI], three('Nifty 50', 9.7, 10.9, 40));
  for (const [label, mk, sentence] of [
    ['beyond on three years only (V-201 case A)', caseA, /UTI Nifty 50 Index trails NIFTY 50 - TRI by more than its own expense ratio on both periods; over three years its gap beyond the fee is 70 basis points, against a median of -10 basis points for the other funds on that index\. Over one year its gap beyond the fee is 50 basis points against their 50 basis points, not more than 25 basis points beyond them, so it is beyond the other funds of its index on one period only\./],
    ['beyond on one year only (the mirror)', mirror, /over one year its gap beyond the fee is 50 basis points, against a median of -10 basis points for the other funds on that index\. Over three years its gap beyond the fee is 70 basis points against their 70 basis points, not more than 25 basis points beyond them, so it is beyond the other funds of its index on one period only\./],
  ] as const) {
    test(`${label}: its own state, at most "watch", both periods' figures as they are, never "as the other funds on that index do"`, () => {
      const f = mk();
      assert.equal(d6Rows(f)![0]!.peerStatus, 'beyond-one-period');
      const [x, ...more] = d6s(f);
      assert.ok(x); assert.equal(more.length, 0);
      assert.equal(x.severity, 'watch'); assert.equal(x.material, false);
      assert.notEqual(sectionOf(f, x.id), 'Needs attention');
      const q = qualityText(f);
      assert.match(q, sentence, q);
      assert.doesNotMatch(q, /as the other funds on that index do/);
      assert.doesNotMatch(q, /comes with the index/);
      assert.deepEqual(lintStage2Pages(pagesOf(f), d6s(f)).map((l) => `${l.finding.rule}: ${l.finding.message}`), []);
    });
  }
});

describe('fix B: a finding never blames a fund for another fund\'s gap', () => {
  // one book, the four kinds at once, every fund 50 and 70 basis points beyond its fee (5, 5, 4 and 3 Cr of 100):
  //   UTI Nifty 50: peers 10 and 10 beyond their fees: 40 and 60 beyond them: beyond its peers on both periods;
  //   SBI Smallcap 250: peers 50 and 70: with its peers; ICICI Midcap 150: peers 50 and -10: beyond on three years only;
  //   HDFC Bank: two peers only: too few to say
  const f = (): PortfolioFacts => bookOf([UTI, fund('SBI Nifty Smallcap 250 Index', 5, [50, 20], 9.0, 10.8), fund('ICICI Nifty Midcap 150 Index', 4, [50, 20], 9.0, 10.8), fund('HDFC Nifty Bank Index', 3, [50, 20], 9.0, 10.8)],
    [...three('Nifty 50', 9.7, 11.7, 20), ...three('Nifty Smallcap 250', 9.1, 10.9, 40), ...three('Nifty Midcap 150', 9.1, 11.7, 40), ...three('Nifty Bank', 9.7, 11.7, 20).slice(0, 2)]);
  test('the four kinds: each fund appears exactly once, in the right place, with its own figures; the lines add up to the old total', () => {
    const book4 = f();
    assert.deepEqual(d6Rows(book4)!.map((r) => [r.fund, r.peerStatus]), [['SBI Nifty Smallcap 250 Index', 'with-peers'], ['UTI Nifty 50 Index', 'beyond-peers'], ['ICICI Nifty Midcap 150 Index', 'beyond-one-period'], ['HDFC Nifty Bank Index', 'too-few-peers']]);
    const xs = d6s(book4);
    const of = (k: string): InsightFinding[] => xs.filter((x) => x.subjects.includes(k));
    for (const k of ['UTI Nifty 50 Index', 'SBI Nifty Smallcap 250 Index', 'ICICI Nifty Midcap 150 Index', 'HDFC Nifty Bank Index']) assert.equal(of(k).length, 1, k);
    const uti = of('UTI Nifty 50 Index')[0]!;
    assert.deepEqual(uti.subjects, ['UTI Nifty 50 Index']);
    assert.equal(uti.affectedValueCr, 5); assert.equal(uti.affectedShare, 0.05);
    assert.equal((uti.figures as unknown as D6Figures).rupeesPerYear, 350000);
    assert.equal(uti.material, false); // D312: a tracking difference needs no attention
    assert.equal(sectionOf(book4, uti.id), 'For information');
    for (const k of ['SBI Nifty Smallcap 250 Index', 'ICICI Nifty Midcap 150 Index', 'HDFC Nifty Bank Index']) {
      const x = of(k)[0]!;
      assert.deepEqual(x.subjects, [k]); assert.equal(x.material, false); assert.equal(x.severity, 'watch');
      assert.notEqual(sectionOf(book4, x.id), 'Needs attention', k);
    }
    // the rupees of the lines add up to the old single total: 17 Cr x 70 bp = Rs 11,90,000 a year
    assert.equal(xs.reduce((t, x) => t + (x.figures as unknown as D6Figures).rupeesPerYear, 0), 1190000);
    assert.equal(xs.reduce((t, x) => t + x.affectedValueCr, 0), 17);
    // on the page: no line needs attention; every fund's name in exactly one D6 line
    const pages = pagesOf(book4);
    const items = pages.flatMap((p) => p.text.sections.flatMap((s) => s.items.filter((i) => xs.some((x) => i.findingIds.includes(x.id))).map((i) => ({ heading: s.heading, text: JSON.stringify(i) }))));
    const att = items.filter((i) => i.heading === 'Needs attention');
    assert.equal(att.length, 0); // D312
    // the page's own sentences are four (STAGE2_OWN_SENTENCES): UTI's two, SBI's and ICICI's one each; HDFC's line has no
    // room and is left to the tracking table, where it has its own row; no fund is named in two lines
    for (const nm of ['UTI Nifty 50 Index', 'SBI Nifty Smallcap 250 Index', 'ICICI Nifty Midcap 150 Index']) assert.equal(items.filter((i) => i.text.includes(nm)).length, 1, nm);
    assert.equal(items.filter((i) => i.text.includes('HDFC Nifty Bank Index')).length, 0);
    assert.equal(items.filter((i) => i.heading === 'For information').length, 3);
    assert.ok(trackingTable(book4)!.rows.some((r) => JSON.stringify(r.cells).includes('HDFC Nifty Bank Index')));
    assert.deepEqual(lintStage2Pages(pages, xs).map((l) => `${l.finding.rule}: ${l.finding.message}`), []);
  });
  test('with room on the page, the too-few line is its own "For information" line with its own figures', () => {
    const b = bookOf([fund('SBI Nifty Smallcap 250 Index', 5, [50, 20], 9.0, 10.8), fund('HDFC Nifty Bank Index', 3, [50, 20], 9.0, 10.8)], [...three('Nifty Smallcap 250', 9.1, 10.9, 40), ...three('Nifty Bank', 9.7, 11.7, 20).slice(0, 2)]);
    const xs = d6s(b);
    assert.deepEqual(xs.map((x) => x.subjects), [['SBI Nifty Smallcap 250 Index'], ['HDFC Nifty Bank Index']]);
    const q = qualityText(b);
    assert.match(q, /- HDFC Nifty Bank Index trails its index, Nifty Bank - TRI, by 100 basis points over one year|- Against Nifty Bank - TRI, HDFC Nifty Bank Index is 100 basis points behind over one year/, q);
    assert.doesNotMatch(q, /SBI Nifty Smallcap 250 Index and HDFC|HDFC Nifty Bank Index and SBI/);
    assert.doesNotMatch(q, /Needs attention/);
  });
  test('materiality is judged on the money of the funds named in the line only', () => {
    // UTI at 1 Cr (Rs 70,000 a year, under the floor) beside a big fund that trails with its peers: nothing needs attention
    const b = bookOf([fund('UTI Nifty 50 Index', 1, [50, 20], 9.0, 10.8), fund('SBI Nifty Smallcap 250 Index', 20, [50, 20], 9.0, 10.8)], [...three('Nifty 50', 9.7, 11.7, 20), ...three('Nifty Smallcap 250', 9.1, 10.9, 40)]);
    const xs = d6s(b);
    assert.equal(xs.length, 2);
    assert.ok(xs.every((x) => !x.material), xs.map((x) => `${x.subjects}: ${x.material}`).join('; '));
  });
});

describe('fix A and B: the result of the test as a whole', () => {
  test('a book of one fund with its peers still gives one finding (the parity books\' case)', () => {
    const b = bookOf([fund('SBI Nifty Smallcap 250 Index', 5, [50, 20], 9.0, 10.8)], three('Nifty Smallcap 250', 9.1, 10.9, 40));
    const r = CIO_D6.evaluate(b) as { kind: 'findings'; findings: unknown[] };
    assert.equal(r.findings.length, 1);
  });
});

import { withDetail, BALANCED } from '../../helpers/insight-detail.ts';
import { debtEvidence, nonIssuerOf } from '../../../app/src/insights/pages-stage2-tables.ts';
import { MONEY_MARKET_TERMS } from '../../../app/src/engine/lookthrough/issuer-lines.ts';
import { namesNoCompany } from '../../../app/src/engine/lookthrough/company.ts';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { REPO } from '../../helpers/sheetjs.ts';

describe('fix C (D263): money-market placements are shown apart from issuers, never read against the single-issuer limit', () => {
  test('call money and the clearing corporation\'s line are not issuers; a company of the same words stays one; totals add up', () => {
    assert.equal(nonIssuerOf('Call Money'), 'a money-market placement, not an issuer\'s paper');
    assert.equal(nonIssuerOf('Clearing Corporation of India Ltd.'), 'a money-market placement, not an issuer\'s paper');
    assert.equal(nonIssuerOf('Aditya Birla Money Ltd.'), null);
    assert.equal(nonIssuerOf('Treasury Bills'), 'sovereign Treasury Bills, an instrument and not an issuer'); // CR-0040 (item 5)
    const base = withDetail(book([{ key: 'Debt Fund', cr: 20, cls: 'Debt', cat: 'Corporate Bond' }, { key: 'Eq', cr: 80 }]), { debt: { exposureCr: 20, coverage: 1 }, profile: BALANCED });
    const L = (label: string, pct: number) => ({ key: label, label, pct, cr: (20 * pct) / 100 });
    const issuers = [L('Government of India', 50), L('Clearing Corporation of India Ltd.', 20), L('HDFC Bank Ltd.', 12), L('Call Money', 10), L('Tri-Party Repo (TREPS)', 8)];
    const debt = base.detail!.debt as { kind: 'value'; v: Record<string, unknown> };
    const f: PortfolioFacts = { ...base, detail: { ...base.detail!, debt: { ...debt, v: { ...debt.v, issuers } } as never } };
    const ev = debtEvidence(f);
    const it = ev.tables.find((t) => t.id === 'debt.issuers')!; const ot = ev.tables.find((t) => t.id === 'debt.nonIssuers')!;
    const names = (t: typeof it, k: string) => t.rows.filter((r) => r.kind !== 'total').map((r) => (r.cells[k] as { t: string }).t);
    // the clearing line at 20% is above a 15% limit: it is never read against it
    assert.deepEqual(names(it, 'issuer'), ['Government of India', 'HDFC Bank Ltd.']);
    assert.deepEqual(names(ot, 'line'), ['Clearing Corporation of India Ltd.', 'Call Money', 'Tri-Party Repo (TREPS)']);
    const tot = (t: typeof it, k: 'share' | 'value') => (t.rows.find((r) => r.kind === 'total')!.cells[k] as { n: number }).n;
    assert.ok(Math.abs(tot(it, 'share') + tot(ot, 'share') - 100) < 1e-9);
    assert.ok(Math.abs(tot(it, 'value') + tot(ot, 'value') - 20) < 1e-9, 'the totals reconcile to the debt section');
  });
  test('measured both ways over every debt look-through name of data/refdata: only call money and the clearing line move', () => {
    const all = new Set<string>();
    for (const f of ['DEBT_ANALYTICS', 'HYBRID_ANALYTICS']) {
      const d = JSON.parse(readFileSync(path.join(REPO, 'data', 'refdata', `${f}.json`), 'utf8')) as Record<string, { issuer?: Record<string, number> } | null>;
      for (const v of Object.values(d)) for (const n of Object.keys(v?.issuer ?? {})) all.add(n);
    }
    const moved = [...all].filter((n) => !namesNoCompany(n) && nonIssuerOf(n) === 'a money-market placement, not an issuer\'s paper').sort();
    assert.deepEqual(moved, ['Call Money', 'Clearing Corporation of India Ltd.']);
    // the list is pinned: a change to it is measured again
    assert.equal(MONEY_MARKET_TERMS.length, 14);
  });
});
