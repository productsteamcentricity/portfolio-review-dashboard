// covers: CR-0020 D270 CIO-B1 CIO-B3 CIO-B4 CIO-B5 CIO-F1 insights: a limit is breached only above it
// W-240 round 3 (decision D270, the Moderator's under the owner's delegation; the owner can overturn it): each of the five
// limits of the CIO pages (single stock 10%, single sector 35%, single fund house 25%, single scheme 10%, single issuer 15%,
// the Balanced profile's rows) is breached only ABOVE it, the figure taken at the four decimals the verdict is decided at
// (exposure.ts aboveIpsMax, the IPS table's rule; two before KI-550, CR-0033). Synthetic books worked by hand: the subject at exactly the limit, 0.01
// and 0.004 below, 0.00004 above (inside), and 0.0001, 0.004, 0.006 and 0.01 above; the verdict (a finding against the limit, or none), the engine's page sentence naming the subject and
// the share printed in it agree: inside at and below (the share printed not above the printed limit), above from 0.0001 over (the
// share printed above it). Before D270 the sector and issuer limits called a figure exactly at the limit "above".

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { book } from '../../helpers/insight-facts.ts';
import { withDetail, BALANCED } from '../../helpers/insight-detail.ts';
import { runInsights } from '../../../app/src/insights/index.ts';
import type { InsightFinding } from '../../../app/src/insights/finding.ts';
import type { PortfolioFacts } from '../../../app/src/insights/facts.ts';

type Case = { name: string; testId: string; limit: number; subject: RegExp; facts: (x: number) => PortfolioFacts; breach: (f: InsightFinding) => boolean };
const spread = (n: number, total: number, k: string): Array<[string, number]> => Array.from({ length: n }, (_, i) => [`${k}${i + 1}`, total / n]);

const CASES: Case[] = [
  { name: 'single stock', testId: 'CIO-B1', limit: 10, subject: /Stock Alpha/,
    facts: (x) => withDetail(book([{ key: 'Eq One', cr: 100, house: 'H1', companies: [['Stock Alpha', x], ...spread(18, 100 - x, 'Other Co ')] }]), { profile: BALANCED }),
    breach: (f) => (f.figures as { company?: { label: string }; aboveLimit?: boolean }).company?.label === 'Stock Alpha' && (f.figures as { aboveLimit?: boolean }).aboveLimit === true },
  { name: 'single sector', testId: 'CIO-B3', limit: 35, subject: /Banks/,
    facts: (x) => withDetail(book(spread(10, 100, 'Eq ').map(([k, cr], i) => ({ key: k, cr, house: `H${i}` }))), { equity: { exposureCr: 100, coverage: 1, sectors: [['Banks', x, x], ['IT', 20, 20], ['Energy', 15, 15], ['Pharma', 100 - 35 - x, 100 - 35 - x]] }, profile: BALANCED }),
    breach: (f) => f.severity !== 'positive' && f.subjects.includes('sector:Banks') },
  { name: 'single fund house', testId: 'CIO-B4', limit: 25, subject: /House Alpha/,
    facts: (x) => withDetail(book([{ key: 'Fund A', cr: x, house: 'House Alpha' }, ...spread(8, 100 - x, 'Fund B').map(([k, cr], i) => ({ key: k, cr, house: `House ${i}` }))]), { fundHouses: { capPct: 25, bookCr: 100, houses: [['House Alpha', x, x, null], ...spread(8, 100 - x, 'House ').map(([k, cr]): [string, number, number, null] => [k, cr, cr, null])] }, profile: BALANCED }),
    breach: (f) => f.severity !== 'positive' && JSON.stringify(f.figures).includes('House Alpha') && (f.figures as { kind?: string }).kind === 'house' },
  { name: 'single scheme', testId: 'CIO-B5', limit: 10, subject: /Scheme Alpha/,
    facts: (x) => withDetail(book([{ key: 'Scheme Alpha', cr: x, house: 'HA' }, ...spread(12, 100 - x, 'Scheme Other ').map(([k, cr], i) => ({ key: k, cr, house: `H${i}` }))]), { profile: BALANCED }),
    breach: (f) => f.severity !== 'positive' && (f.figures as { rule?: string }).rule === 'line' },
  { name: 'single issuer', testId: 'CIO-F1', limit: 15, subject: /Alpha Finance/,
    facts: (x) => withDetail(book([{ key: 'Debt One', cr: 100, cls: 'Debt', cat: 'Corporate Bond', house: 'H1' }]), { funds: { 'Debt One': { exp: { debt: 100, issuers: [['Alpha Finance', x], ...spread(7, 100 - x, 'Other Issuer ')] } } }, debt: { exposureCr: 100, coverage: 1, highGrade: 99 }, profile: BALANCED }),
    breach: (f) => f.severity !== 'positive' && (f.figures as { issuer?: { label: string } }).issuer?.label === 'Alpha Finance' },
];

const findingsOf = (r: ReturnType<typeof runInsights>, id: string): InsightFinding[] =>
  r.results.flatMap((x) => (x.kind === 'fired' && x.testId === id ? x.findings : []));
const textsOf = (x: unknown, out: string[] = []): string[] => {
  if (typeof x === 'string') out.push(x);
  else if (Array.isArray(x)) for (const y of x) textsOf(y, out);
  else if (x && typeof x === 'object') for (const y of Object.values(x)) textsOf(y, out);
  return out;
};
const num = (s: string): number => Number(s.replace(/[,%]/g, ''));

describe('D270: each of the five limits is breached only above it, at the four decimals the verdict is decided at', () => {
  for (const c of CASES) {
    test(`${c.name} (${c.testId}, ${c.limit}%): at the limit, below it and 0.00004 above inside, from 0.0001 above breached; the sentence and its share agree`, () => {
      for (const d of [-0.01, -0.004, 0, 0.00004, 0.0001, 0.004, 0.006, 0.01]) {
        const x = c.limit + d;
        const r = runInsights(c.facts(x));
        const fs = findingsOf(r, c.testId);
        const breached = fs.some(c.breach);
        const over = d >= 0.0001;
        assert.equal(breached, over, `${c.testId} at ${x}: breached ${breached} | ${JSON.stringify(r.results.find((y) => y.testId === c.testId)).slice(0, 300)}`);
        const sentences = textsOf([r.text.page1, r.text.page2]).flatMap((t) => t.split(/(?<=\.)\s+/)).filter((t) => c.subject.test(t));
        if (process.env.W240_PRINT) console.log(c.testId, x, JSON.stringify(sentences));
        if (over) assert.ok(sentences.length > 0, `${c.testId} at ${x}: a sentence names the subject`);
        // every sentence naming the subject: a share of it near the limit stands on the verdict's side of the limit (a sentence
        // of a finding against the limit prints it by the same rule as one that prints the limit itself)
        for (const t of sentences) {
          // the B1 sentences on the share of the whole portfolio (another base) are left out: they print no limit
          if (/of the portfolio\.$/.test(t) && c.testId === 'CIO-B1') continue;
          const shares = [...t.matchAll(/([\d,]+(?:\.\d+)?)%/g)].map((m) => num(m[1]!)).filter((v) => Math.abs(v - c.limit) < 1);
          for (const v of shares) if (v !== c.limit) assert.equal(v > c.limit, over, `${c.testId} at ${x}: ${t}`);
          // breached: a share printed beside the limit (other than the limit's own figure) is printed above it
          if (over && shares.some((v) => v !== c.limit)) assert.ok(shares.some((v) => v > c.limit), `${c.testId} at ${x}: the share printed above the limit: ${t}`);
          if (over && /\b(?:limit|cap|allows)\b/.test(t) && shares.filter((v) => v === c.limit).length > 1) assert.fail(`${c.testId} at ${x}: the share printed as the limit: ${t}`);
          if (!over) assert.doesNotMatch(t, /\babove the [\d.]+% (?:limit|cap)|passes the|past the/i, `${c.testId} at ${x}: ${t}`);
        }
      }
    });
  }
});
