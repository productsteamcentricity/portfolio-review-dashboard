// covers: CR-0020 D257 CIO-H2C CIO-B4 CIO-E2 insights stage 2 and stage 3 page texts, the CR-0020 follow-ups
// W-247: four recorded points of the CIO pages (the shared insight engine; the new dashboard, and the current dashboard's
// bundle). Known answers, each test failing on the code before its own change:
//   (1) KI-539: an amount in basis points or rupees printed beside a limit it has crossed by less than the rounding never
//       reads as on the other side of the limit from the verdict, and a real breach never prints "0 basis points" or
//       "Rs 0.00 Cr" beyond it: a cost of 75.3 judged above a ceiling of 75 prints "75.3 basis points", 0.3 above it; a house
//       Rs 30,000 beyond the cap in a sentence in Crore prints "Rs 30,000"; a line Rs 0.49996 Cr under a Rs 0.50 Cr ticket
//       prints "Rs 0.49996 Cr" beside it; the points table's amount beyond a limit prints "Rs 0.003 Cr".
// The later points of the ticket follow below their own headings.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const REPO = path.resolve(import.meta.dirname, '..', '..');
await import('../../app/src/insights/language/index.ts');
const F = await import('../../app/src/insights/language/format.ts');
const { registeredTests, clausesOf } = await import('../../app/src/insights/language/clauses.ts');
const { POINT_PHRASINGS } = await import('../../app/src/insights/language/bank/stage3-points.ts');
const { renderSentence } = await import('../../app/src/insights/language/template.ts');
const { lintSentence } = await import('../../app/src/insights/language/lint.ts');

const num = (s: string): number => Number(s.replace(/[^\d.]/g, ''));
const r = (src: string, v: object): string => renderSentence(src, v, { items: {}, names: ['Balanced', 'X House'] })?.text ?? '';
type Ph = { id: string; sentences: string[] };
const phrasings = (t: string): Ph[] => { const s = clausesOf(t)! as unknown as Record<string, Ph[] | undefined>; return ['claim', 'evidence', 'notes', 'implication', 'discussion', 'moderate', 'dataLimited'].flatMap((k) => s[k] ?? []); };

describe('(1) KI-539: an amount beside a limit agrees with the verdict and a breach never prints as nil', () => {
  test('format: basis points beside a ceiling, on the verdict\'s side, a grid around two ceilings', () => {
    for (const limit of [75, 110]) for (const d of [-0.6, -0.5, -0.4, -0.04, 0, 0.004, 0.04, 0.3, 0.49, 0.5, 0.6, 1.4]) {
      const b = limit + d;
      for (const above of d > 0 ? [true, false] : [false]) {
        const t = F.bpsBeside(b, { limit, above });
        assert.match(t, /^[\d,]+(?:\.\d{1,4})? basis points$/, t);
        if (above) assert.ok(num(t) > limit, `${b} judged above ${limit}: ${t}`);
        else assert.ok(num(t) <= limit, `${b} judged inside ${limit}: ${t}`);
      }
    }
    assert.equal(F.bpsBeside(75.3, { limit: 75, above: true }), '75.3 basis points');
    assert.equal(F.bpsBeside(75.04, { limit: 75, above: true }), '75.04 basis points');
    assert.equal(F.bpsBeside(75.3, { limit: 75, above: false }), '75 basis points');
    assert.equal(F.bpsBeside(76.2, { limit: 75, above: true }), '76 basis points');
    assert.equal(F.bpsBeside(80, 75), '80 basis points', 'with no verdict given, as bps()');
    assert.equal(F.bpsAcross(0.3), '0.3 basis points');
    assert.equal(F.bpsAcross(0.04), '0.04 basis points');
    assert.equal(F.bpsAcross(7), '7 basis points');
    assert.equal(F.moneyAcross(0.003, 'Cr'), 'Rs 30,000');
    assert.equal(F.moneyAcross(0.0004, 'lakh'), 'Rs 4,000');
    assert.equal(F.moneyAcross(1.2, 'Cr'), 'Rs 1.20 Cr');
    assert.equal(F.crAcross(0.003), 'Rs 0.003 Cr');
    assert.equal(F.crAcross(0.42), 'Rs 0.42 Cr');
    assert.equal(F.crBeside(0.49996, 0.5), 'Rs 0.49996 Cr');
    assert.equal(F.crBeside(0.4996, 0.5), 'Rs 0.4996 Cr');
    assert.equal(F.crBeside(0.42, 0.5), 'Rs 0.42 Cr');
    assert.equal(F.crBeside(0.6, 0.5), 'Rs 0.60 Cr');
  });

  // the cost of 75.3 judged above a ceiling of 75, Rs 6,000 a year above it on Rs 2.00 Cr, beside Regular plans of Rs 1.5 Cr a year
  const COST = { pos: false, ips: false, bps: 75.3, over: 0.3, ceiling: 75, vs: { limit: 75, above: true }, rupeesOver: 6000, rupees: 1.506e5, base: 2, profile: 'Balanced', noFee: null,
    h1: 1.5e7, h1Bps: 90, covers: true, hasH2C: true, asm: null, discOnly: false, anyNil: false };
  test('every cost sentence beside the ceiling: the cost prints above the ceiling and the distance never as nil', () => {
    const sets = ['CIO-H2C', 'MERGE-cost'].filter((t) => clausesOf(t));
    assert.equal(sets.length, 2);
    let n = 0;
    for (const t of sets) for (const p of phrasings(t)) for (const src of p.sentences) {
      if (!/\{bps:ceiling\}|above the ceiling/.test(src)) continue;
      const text = r(src, COST);
      if (text === '') continue;
      n++;
      assert.doesNotMatch(text, /(?<![\d.])75 basis points a year|(?<![\d.,])0 basis points|Rs 0\.00 Cr|Rs 0\.0 lakh/, `${t} ${p.id}: ${text}`);
      assert.deepEqual(lintSentence(text, { names: ['Balanced'] }).filter((l) => /rupee|mixed/.test(l.rule)), [], `${t} ${p.id}: ${text}`);
    }
    assert.ok(n >= 20, `${n} sentences rendered`);
    const one = r(phrasings('CIO-H2C').find((p) => p.id === 'h2c.c.cost')!.sentences[0]!, COST);
    assert.match(one, /75\.3 basis points a year .*, 0\.3 basis points above the Balanced profile's ceiling of 75 basis points\./, one);
    const inside = r(phrasings('CIO-H2C').find((p) => p.id === 'h2c.p.row.0')!.sentences[0]!, { ...COST, pos: true, ips: true, vs: { limit: 75, above: false } });
    assert.match(inside, /costs 75 basis points a year .* inside the Balanced profile's ceiling of 75 basis points/, inside);
  });
  test('page 1\'s overall view and the headline of the cost item read the cost beside the ceiling', () => {
    const src = fs.readFileSync(path.join(REPO, 'app/src/insights/language/overall.ts'), 'utf8');
    const costLines = src.split('\n').filter((l) => /\{bps:ceiling\}/.test(l));
    assert.ok(costLines.length >= 5);
    for (const l of costLines) assert.doesNotMatch(l, /\{bps:(?:bps|over)\}/, l.trim());
    for (const t of ['CIO-H2C', 'MERGE-cost']) assert.equal((clausesOf(t)!.headline as { beside?: string }).beside, 'vs', t);
  });
  test('the discussion points: an amount beyond a limit never prints as nil in the sentence\'s unit', () => {
    const P = new Map(POINT_PHRASINGS.map((p) => [p.id, p.sentence]));
    const b4 = r(P.get('p.b4')!, { house: 'X House', cr: 5.2, pct: 20.006, beyond: 0.003, cap: 20 });
    assert.match(b4, /Rs 5\.20 Cr, 20\.01% of the mutual fund money, Rs 30,000 beyond the 20\.0% limit/, b4);
    const b5 = r(P.get('p.b5')!, { top: 'X House', pct: 10.004 + 0.002, beyond: 0.0002, limit: 10, unit: 'scheme' });
    assert.doesNotMatch(b5, /Rs 0\b|Rs 0\.0/, b5);
    const cost = r(P.get('p.cost')!, { over: 4000, h1: 1.2e7, profile: 'Balanced' });
    assert.match(cost, /the Rs 4,000 a year its funds cost above/, cost);
    for (const id of ['p.b4', 'p.b4n', 'p.b4h', 'p.b4hr', 'p.b5', 'p.e2', 'p.cost', 'p.b7s', 'p.limit', 'p.subject']) assert.match(P.get(id)!, /:across\}/, id);
  });
  test('the allocation outside a band: the rupees beyond its edge are an amount across the limit', () => {
    for (const p of phrasings('CIO-E2').filter((x) => x.id.startsWith('e2.c.'))) for (const s of p.sentences) for (const m of s.matchAll(/\{money:(gapCr|gap2Cr)(:\w+)?\}/g)) assert.equal(m[2], ':across', `${p.id}: ${s}`);
    const t = r(phrasings('CIO-E2').find((p) => p.id === 'e2.c.above')!.sentences[0]!, { Row: 'Equity', is: 'is', pct: 60.006, gapCr: 0.0018, band: '40% to 60%', profile: 'Balanced' });
    assert.match(t, /Rs 18,000 above the top/, t);
  });
  test('the tables: the amount beyond a limit and a line beside its minimum ticket', async () => {
    const { beyondCell } = await import('../../app/src/insights/pages-stage3-tables.ts');
    const cell = beyondCell({ size: { perYear: false }, atStake: { beyondLimitCr: 0.003 }, findings: [], subject: { key: 'house:x' } } as never) as { text?: string };
    assert.equal(cell.text, 'Rs 0.003 Cr');
    const src = fs.readFileSync(path.join(REPO, 'app/src/insights/pages-stage2-tables.ts'), 'utf8');
    assert.match(src, /value: num\(cr, crBeside\(cr, ticket\)\)/, 'the alternates table prints a line beside its ticket');
    assert.match(fs.readFileSync(path.join(REPO, 'app/src/insights/pages-stage3-tables.ts'), 'utf8'), /beyond: num\(x\.beyondCr, crAcross\(x\.beyondCr\)\)/);
  });
});

// ------------------------------------------------------------------------------------------------- (2) the house cap, no profile
//   (2) review V-212: with no IPS profile chosen, the fund-house check judges the overlap section's 20.0% cap by the one rule
//       of the five limits (the share at two decimals above the cap; the owner, 22 Dec 2026: only above is a breach). A house
//       at 20.004% is inside the cap and prints "20.0%" (before: flagged above the cap while printing "20.0%"); at 20.006% it is
//       above and prints "20.01%".
const { CIO_B4 } = await import('../../app/src/insights/tests/cio-b4.ts');
const { book } = await import('../helpers/insight-facts.ts');
const { withDetail } = await import('../helpers/insight-detail.ts');
describe('(2) the fund-house check with no IPS profile chosen: verdict and print agree', () => {
  const facts = (pct: number, engineBreach: boolean) => withDetail(book([{ key: 'H', cr: pct, house: 'H' }, { key: 'G', cr: 100 - pct, house: 'G' }]),
    { fundHouses: { capPct: 20, bookCr: 100, houses: [['H', pct, pct, engineBreach], ['G', 100 - pct, 100 - pct, true]] }, profile: null });
  const housesOver = (pct: number): string[] => {
    const r = CIO_B4.evaluate(facts(pct, pct > 20 + 1e-9));
    assert.equal(r.kind, 'findings');
    return (r as { findings: Array<{ figures: { kind: string; over?: Array<{ key: string }> } }> }).findings.filter((f) => f.figures.kind === 'house').flatMap((f) => f.figures.over!.map((o) => o.key));
  };
  test('a house at 20.004% is inside the cap, as printed; at 20.006% above it; G at 79.996% is above either way', () => {
    assert.deepEqual(housesOver(20.004), ['G']);
    assert.deepEqual(housesOver(20.006), ['G', 'H']);
    assert.deepEqual(housesOver(20), ['G'], 'exactly at the cap is inside');
    assert.equal(F.sharePctBeside(20.004, 20), '20.0%');
    assert.equal(F.sharePctBeside(20.006, 20), '20.01%');
  });
  test('the check reads no breach flag of the overlap section: the one helper decides', () => {
    const src = fs.readFileSync(path.join(REPO, 'app/src/insights/tests/cio-b4.ts'), 'utf8');
    assert.match(src, /const breach = \(h: \{ pct: number \}\): boolean => aboveIpsMax\(h\.pct, cap!\);/);
  });
});
