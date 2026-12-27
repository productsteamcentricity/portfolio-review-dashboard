// Page 1's opening (W-201; FRAMEWORK b.7): the overall view, two sentences at most, written from the two or three top-ranked
// facts of the book. The first sentence names the book's leading issue in its own kind (one company, many funds doing one
// job, cost, a sector, performance), so a book whose issue is one company reads differently from one whose issue is twenty
// funds doing one job; the second names what follows it. When nothing needs attention it opens on the strongest positive.
// Every figure is a finding's own, through the clause set's view and the one formatter.

import type { InsightFinding } from '../finding.ts';
import { clausesOf, hashOf } from './clauses.ts';
import { figureTokens, mergeSetOf } from './compose.ts';
import { renderSentence, type Rendered } from './template.ts';

type Kind = { lead: string[]; fact: string };

// W-201 round 2 (the Moderator's 6): each kind opens on a client figure or name, so books open differently; the second
// sentence is the second fact stated in its own right, with its figure, never a "next come" tail.
const KINDS: Readonly<Record<string, Kind>> = {
  'MERGE-company': {
    lead: ['{money:total} of the portfolio, {share:share}, rests on one company, {name:co}, once its shares, its debt and the funds that hold it are added up[?above , beyond the profile\'s limits].'],
    fact: '{name:co} comes to {share:share} of the portfolio across {count:lines} lines.',
  },
  'CIO-B1': { lead: ['{name:co} is {share:share} of the portfolio once the funds that hold it are added in, through {count:lines} lines.'], fact: '{name:co} comes to {share:share} of the portfolio across {count:lines} lines.' },
  'same-job:CIO-A1': {
    lead: ['The portfolio\'s equity, {money:cr} of it in {count:listed} equity funds, comes down to {count:companies} companies, each held {ratio:per} times on average.', '[?few The portfolio\'s equity, {money:cr} of it in {count:listed} equity funds, reaches only {count:companies} companies.]'],
    fact: 'The portfolio\'s equity comes down to {count:companies} companies.',
  },
  'same-job:CIO-A2': { lead: ['{money:cr} sits in {count:funds} {text:noun} that overlap as one group, the closest pair sharing {pct:maxPair}.'], fact: '{money:cr} sits in {count:funds} {text:noun} that overlap as one group.' },
  'CIO-A1': { lead: ['The portfolio\'s equity, {money:cr} of it in {count:listed} equity funds, comes down to {count:companies} companies, each held {ratio:per} times on average.'], fact: 'The portfolio\'s equity comes down to {count:companies} companies.' },
  'CIO-A2': { lead: ['{money:cr} sits in {count:funds} {text:noun} that overlap as one group, the closest pair sharing {pct:maxPair}.'], fact: '{money:cr} sits in {count:funds} {text:noun} that overlap as one group.' },
  'MERGE-cost': {
    lead: ['{bps:bps:vs} a year goes on costs, {bps:over:across} above the {text:profile} profile\'s ceiling of {bps:ceiling}.', 'At {bps:bps:vs} a year, costs run {bps:over:across} above the {text:profile} profile\'s ceiling of {bps:ceiling}.'],
    fact: 'Costs run at {bps:bps:vs} a year, {bps:over:across} above the profile\'s ceiling of {bps:ceiling}.',
  },
  'CIO-H2C': {
    lead: ['{bps:bps:vs} a year goes on costs, {bps:over:across} above the {text:profile} profile\'s ceiling of {bps:ceiling}.'],
    fact: 'Costs run at {bps:bps:vs} a year, {bps:over:across} above the profile\'s ceiling of {bps:ceiling}.',
  },
  'CIO-H1': { lead: ['{inr:rupees} a year goes on Regular plans over Direct, as the scheme names state the plans.'], fact: 'Regular plans cost {inr:rupees} a year more than Direct, as the scheme names state the plans.' },
  'CIO-B3': { lead: ['{name:sector} is {sharepct:pct:limit} of the equity looked through, above the {sharepct:limit} limit for one sector.'], fact: '{name:sector} is {sharepct:pct:limit} of the equity, above the {sharepct:limit} sector limit.' },
  // W-223 (D264 a): several houses above the cap are one item; the single-house templates do not render for it (the lead's
  // words are not the item's claim, so the page never prints one sentence twice)
  'CIO-B4': {
    lead: ['{name:house} runs {sharepct:pct:cap} of the mutual fund money, above the {sharepct:cap} cap for one fund house.', '{count:nOver} fund houses are above the {sharepct:cap} cap for one fund house, with {money:overCr} of the mutual fund money between them.'],
    fact: '[?single {name:house} runs {sharepct:pct:cap} of the mutual fund money, above its {sharepct:cap} cap.][?multi {count:nOver} fund houses each run more than their {sharepct:cap} cap, {money:overCr} of the mutual fund money together.]',
  },
  'CIO-B5': { lead: ['{name:largest} alone is {sharepct:top1:limit} of the portfolio, above the {sharepct:limit} limit for one scheme.'], fact: '{name:largest} alone is {sharepct:top1:limit} of the portfolio, above the {sharepct:limit} limit for one scheme.' },
  'MERGE-sleeve': { lead: ['[?hasBoth On the published returns and on the client\'s own cash flows alike, ][?single {name:l0.name} trails {name:l0.bm} on more than one period][?many {count:n} funds trail their benchmarks on more than one period], a shortfall of about {inr:rupees} a year at today\'s holding.', '{name:c3One.name} trails its benchmark on the client\'s own cash flows {text:c3One.by} {bps:c3One.minGap} a year.'], fact: '[?single {name:l0.name} trails {name:l0.bm} on more than one period][?many {count:n} funds trail their benchmarks on more than one period], a shortfall of about {inr:rupees} a year at today\'s holding.' },
  'CIO-D1': { lead: ['[?single {name:l0.name} trails {name:l0.bm} on more than one period][?many {count:n} funds trail their benchmarks on more than one period], a shortfall of about {inr:rupees} a year at today\'s holding.'], fact: '[?single {name:l0.name} trails {name:l0.bm} on more than one period][?many {count:n} funds trail their benchmarks on more than one period], a shortfall of about {inr:rupees} a year at today\'s holding.' },
  'CIO-D2': { lead: ['{share:low.share} of the equity fund money is in funds read Persistent underperformer.'], fact: '{share:low.share} of the equity fund money reads Persistent underperformer.' },
  'CIO-X1': { lead: ['{name:largestName}, the largest equity fund, is a Persistent underperformer.'], fact: '{name:largestName}, the largest equity fund, is a Persistent underperformer.' },
  // W-205 (D243.3): the allocation outside the profile's bands, a stated fact
  // W-205 round 2 (D246 N4): the row first, then its rupees beyond the band (one reading, no "which")
  'CIO-E2': { lead: ['{text:Row} {text:is} {sharepct:pct:beside} of the portfolio, {money:gapCr:across}{text:aWhere}.', 'At {sharepct:pct:beside} of the portfolio, {text:row} {text:is} {money:gapCr:across}{text:aWhere}.', 'The portfolio holds {sharepct:pct:beside} in {text:row}, {money:gapCr:across}{text:aWhere}.'], fact: '{text:Row} {text:is} {sharepct:pct:beside} of the portfolio, {money:gapCr:across}{text:aWhere}.' },
  'CIO-E1': { lead: ['{sharepct:effective} of the portfolio is equity once the hybrids are counted, against {sharepct:labelled} as labelled.'], fact: 'Equity is {sharepct:effective} of the portfolio once the hybrids are counted, not {sharepct:labelled}.' },
  'CIO-C2': { lead: ['{share:shareDirect} of the direct shares are in companies the funds already own.'], fact: '{share:shareDirect} of the direct shares repeat companies the funds own.' },
  'CIO-F1': { lead: ['{name:issuer} has borrowed {sharepct:pct:limit} of the debt, above the {sharepct:limit} limit for one issuer.'], fact: '{name:issuer} has borrowed {sharepct:pct:limit} of the debt, above the {sharepct:limit} issuer limit.' },
  'CIO-C3': { lead: ['{name:name} trails its benchmark on the client\'s own cash flows {text:by} {bps:minGap} a year, about {inr:rupees} a year on the holding.'], fact: '{name:name} trails its benchmark on the client\'s cash flows {text:by} {bps:minGap} a year.' },
  'CIO-D4': { lead: ['{name:top} supplies {share:share} of the portfolio\'s gain.'], fact: '{name:top} supplies {share:share} of the portfolio\'s gain.' },
  'CIO-A4': { lead: ['{share:share} of the portfolio, {money:cr}, is spread over {count:lines} small lines.'], fact: '{count:lines} small lines hold {share:share} of the portfolio.' },
};

/** Positives that may open the page when nothing needs attention. */
const POSITIVE_LEADS: Readonly<Record<string, string>> = {
  'CIO-H2C': 'Nothing on this portfolio needs attention, and its cost is inside the profile: {bps:bps:vs} a year against a ceiling of {bps:ceiling}.',
  'CIO-B5': 'Nothing on this portfolio needs attention; no line dominates it, the largest being {sharepct:top1}.',
  'CIO-B4': 'Nothing on this portfolio needs attention; the largest fund house has {sharepct:largestPct:cap} of the fund money, inside a {sharepct:cap} cap.',
  'CIO-D1P': 'Nothing on this portfolio needs attention; across the {money:withRet} in {text:act} read against a benchmark, none trails on more than one period.',
  'CIO-B3': 'Nothing on this portfolio needs attention; the largest sector, {name:sector}, is {sharepct:pct} of the equity.',
  'CIO-B1': 'Nothing on this portfolio needs attention; the largest company is {sharepct:largest.pctOfEquity} of the equity looked through.',
};

const kindOf = (f: InsightFinding): string => mergeSetOf(f) ?? (/\+same-job:/.test(f.id) ? `same-job:${f.testId}` : f.testId);

/** The view a kind's templates read: the clause set's own view of the finding (merged sets included). */
function viewOf(f: InsightFinding): { view: Record<string, unknown>; names: string[]; items: Record<string, string> } | null {
  const ms = mergeSetOf(f);
  const set = (ms ? clausesOf(ms) : undefined) ?? clausesOf(f.testId);
  if (!set) return null;
  const head = /\+same-job:/.test(f.id) ? (f.children ?? []).find((c) => c.testId === f.testId) ?? f : f;
  const view = { ...(set.view(head) as Record<string, unknown>), cls: f.evidenceClass, coverage: f.coverage, affectedShare: f.affectedShare, affectedCr: f.affectedValueCr };
  return { view, names: set.names(view as never), items: (set.items ?? {}) as Record<string, string> };
}

export type OverallView = { text: string; sentences: string[]; restsOn: string[]; names: string[] };

/** The overall view of page 1 from its top facts: the lead, and a second fact in its own sentence when there is one. */
export function overallView(top: readonly InsightFinding[], positivesOnly: boolean, seed: string, printed?: (findingId: string) => string | null): OverallView | null {
  // W-205 (review item 6): a sentence of the overall view prints only figures the item it rests on prints
  const carried = (id: string, text: string): boolean => {
    const t = printed?.(id);
    if (t === undefined || t === null) return printed === undefined;
    const have = new Set(figureTokens(t));
    return figureTokens(text).every((x) => have.has(x));
  };
  const first = top[0];
  if (!first) return null;
  const v = viewOf(first);
  if (!v) return null;
  const names = [...v.names];
  if (positivesOnly) {
    const t = POSITIVE_LEADS[first.testId];
    const s1 = t ? renderSentence(t, v.view, { items: v.items, names }) : null;
    return s1 ? { text: s1.text, sentences: [s1.text], restsOn: [first.id], names } : null;
  }
  const k = KINDS[kindOf(first)];
  if (!k) return null;
  const leads = k.lead.map((t) => renderSentence(t, v.view, { items: v.items, names })).filter((r): r is Rendered => r !== null && r.text !== '');
  const kept = leads.filter((l) => carried(first.id, l.text));
  const pool = kept.length > 0 ? kept : leads;
  const s1 = (kindOf(first) === 'MERGE-sleeve' ? pool[0] : pool[hashOf(`${seed}|overall|${first.id}`) % Math.max(1, pool.length)]) ?? null;
  if (!s1) return null;
  const sentences = [s1.text];
  const restsOn = [first.id];
  const second = top[1];
  const k2 = second ? KINDS[kindOf(second)] : undefined;
  const v2 = second ? viewOf(second) : null;
  if (second && k2 && v2) {
    const r = renderSentence(k2.fact, v2.view, { items: v2.items, names: v2.names });
    // W-205: the second fact never prints a figure the first already printed (one line, one statement of each figure)
    const seen = new Set(figureTokens(s1.text));
    if (r && r.text !== '' && figureTokens(r.text).every((t) => !seen.has(t)) && carried(second.id, r.text)) { sentences.push(r.text); restsOn.push(second.id); names.push(...v2.names); }
  }
  return { text: sentences.join(' '), sentences, restsOn, names };
}
