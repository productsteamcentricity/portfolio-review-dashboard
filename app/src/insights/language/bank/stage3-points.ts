// The wording of the discussion points (W-227; stage 3, page 14, Review Only: FRAMEWORK d "Discussion points", "Review Only
// as questions"). A point is a record of stage3/priorities.ts; its text is ONE question for the meeting, or, for a point of
// data-limited evidence, what must be confirmed first. Never an instruction: no "should", "consider", "recommend", "buy",
// "sell", "switch", "trim" or "consolidate" (checked on every phrasing when this file loads, and on every printed point).
// The figures are the point's own (its size, its share, its rupees beyond a limit) or its lead finding's, picked, never
// computed. A moderate point carries its marker in a short second sentence. A test with no phrasing of its own gets the
// plain question on its subject's money, never a generic sentence without a figure.

import type { InsightFinding } from '../../finding.ts';
import type { DiscussionPoint } from '../../stage3/priorities.ts';
import { classWhyText } from '../../pages-stage3-tables.ts';
import { count, date, fundName, joinList, money, moneyUnitOf, roundTo, share, sharePctBeside, type MoneyUnit } from '../format.ts';
import { years2 } from './stage2-common.ts';
import { b4HousesBeyond, excessCrOf } from '../../select.ts';
import { clean } from '../../shared.ts';
import { addYears } from '../../stage3/liquidity.ts';
import { lintStatic } from '../lint.ts';
import { fixedSlots, CLIENT_KINDS, renderSentence, staticWords } from '../template.ts';

/** The words a point never carries (the house's ADVICE_WORDS and the two the owner added for Review Only). */
export const POINT_ADVICE = /\b(?:should|consider\w*|recommend\w*|buy\w*|sell\w*|switch\w*|trim\w*|consolidat\w*)\b/i;

type V = Record<string, unknown>;
/** W-240: an amount as money() prints it in `unit`, in that unit's last printed place (hundredths of a Crore, tenths of a lakh,
 * rupees), as a whole number: printed amounts compared without float noise. */
const printedUnits = (cr: number, unit: MoneyUnit): number => (unit === 'Cr' ? Math.round(roundTo(cr, 2) * 100) : unit === 'rupees' ? Math.round(roundTo(cr * 1e7, 0)) : Math.round(roundTo(cr * 100, 1) * 10));
type PointPhrasing = { id: string; sentence: string };

/** Every phrasing, by id: checked once on load. */
const P: Readonly<Record<string, string>> = {
  'p.b4': 'Is it intended that {name:house} manages {money:cr}, {sharepct:pct:cap} of the mutual fund money, {money:beyond:across} beyond the {sharepct:cap} limit for one fund house?',
  // W-236: several houses above the cap are one finding (D264 a): the question gives their count and the money beyond the cap
  // as the houses' together; each house follows with its own share and its own amount beyond the cap
  'p.b4n': 'Is it intended that {count:n} houses each manage more than the {sharepct:cap} limit for one fund house of the mutual fund money, {money:beyond:across} beyond it for the houses together?',
  // W-238 (F2, F4): a house prints its amount in the unit of the houses' total, and a share above the cap by less than one
  // printed decimal with the decimals that show it above
  'p.b4h': '{name:house} manages {sharepct:pct:cap} of the mutual fund money, {money:over:across} beyond the limit.',
  // W-240: when the houses' amounts as printed do not add to the total as printed, the last house's sentence says so, as the
  // points table does (no figure printed twice)
  'p.b4hr': '{name:house} manages {sharepct:pct:cap} of the mutual fund money, {money:over:across} beyond the limit; the house amounts are rounded and the total is exact.',
  'p.b5': 'Is {name:top} at {sharepct:pct:limit} of the portfolio, {money:beyond:across} above the {sharepct:limit} limit for one {text:unit}, a weight the family means to hold?',
  'p.e2': 'Is {text:what} at {sharepct:pct:edgePct} of the portfolio, {money:edge:across} {text:side} the {text:band} band of the {name:profile} profile, where the family means it to be?',
  'p.cost': 'What does the family receive for the {inr:over:across} a year its funds cost above the {name:profile} profile\'s ceiling[, and for the {inr:h1} a year the Regular plans cost above Direct]?',
  'p.h1': 'What do the Regular plans give the family for the {inr:h1} a year they cost above their Direct plans?',
  'p.h2': 'Is the {inr:paid} a year the funds disclose in fees, {bps:bp} of the money priced, what the family expects to pay?',
  // W-229 (W1): the funds with a company list, the ones the positions are counted in, at the point's own value
  'p.sj': 'Do the {count:n} equity funds with a company list, {money:cr}, each hold companies the others lack, when the {count:pos} stock positions of the portfolio\'s equity are in {count:co} companies?',
  'p.a4': 'Does each of the {count:n} lines under {sharepct:floor} of the portfolio, {money:cr} between them, have a role of its own?',
  'p.e1': 'Is the {sharepct:eff} of the portfolio that moves with equity markets, against {sharepct:lab} labelled equity, the exposure the family intends?',
  // W-229 (W7): a question about the gap, with the tax as context; never a sale presumed
  'p.x4': 'What is the family\'s slab rate, on which the tax of up to {inr:tax} on the gains in the {count:n} {text:lw}, {money:cr}, turns?',
  'p.x4k': 'Is the family aware that the gains in the {count:n} {text:lw}, {money:cr}, would carry a tax of up to {inr:tax} if they were realised?',
  'p.g1': 'Does each of the {count:n} PMS and AIF lines, {money:cr} between them, hold a place the others do not[, with {count:u} under the minimum ticket]?',
  'p.b7c': 'Is {name:label} at {sharepct:pct:limit} of the portfolio, {money:cr} held mostly through actively managed funds, a weight the family means to hold?',
  'p.b7s': 'Is {name:label} at {sharepct:pct:limit} of the equity, {money:cr} held mostly through actively managed funds[, {money:beyond:across} beyond the limit of {sharepct:limit} of the equity for one sector], a weight the family means to hold?',
  // W-229 (W3): a limit on a share of the equity or the debt is set beside the share of that same base
  'p.limit': 'Is the {money:cr} in {text:subject}, {sharepct:pct:limit} of the {text:base}, the position the family intends, {money:beyond:across} beyond the limit of {sharepct:limit} of the {text:base2} for one {text:unit}?',
  'p.e3': 'Does the {money:locked}, {share:sh} of the portfolio, with no stated exit or locked past {text:past}, fit when the family expects to draw on its money?',
  // W-231 (V-206 check at 8b4b953c, follow-up 1): a point of these families names what it is about, with its figure and base
  'p.i2': 'Is a modified duration of {text:years} years on the {money:cr} of debt held through funds, against the {text:max} years the {name:profile} profile allows, the rate sensitivity the family intends?',
  'p.f2': 'Is the {money:low} of debt rated AA or below, {sharepct:pct} of the {money:exp} of debt held through the funds, the credit the family means to carry?',
  'p.f2d': 'Is the family aware that {money:def} of the debt held through the funds is in paper marked in default?',
  'p.f3': 'Is it intended that {money:cr} of the bonds held directly, {sharepct:pct} of those with a maturity year, matures in one year, {text:year}?',
  'p.b1': 'Is the {money:cr} in {name:co}, {share:sh} of the portfolio{text:via}, the exposure to one company the family intends?',
  'p.c3': 'What explains the {bps:gap} a year by which {name:name}, {money:cr}, has trailed its benchmark on the family\'s own cash flows?',
  'p.c3m': 'What explains the {bps:gap} or more a year by which {name:name}, {money:cr}, has trailed its benchmark on the family\'s own cash flows?',
  'p.d1': 'What explains the {count:n} {text:fw}, {money:cr}, trailing {text:their} over more than one period, by up to {bps:gap} a year?',
  'p.a2': 'Do {name:a} and {name:b}, {money:cr} together, each do a job of their own, when the two overlap by {pct:max}?',
  'p.a2n': 'Do the {count:n} equity funds that overlap, {money:cr}, each do a job of their own, when the closest pair overlaps by {pct:max}?',
  'p.a3': 'Do the {count:n} funds in the {name:cat} category, {money:cr}, {share:sh} of the equity fund money, each hold a place of their own[, when {count:shared} companies are held by more than one of them]?',
  // W-238 (F8): a laggard point gives its reason, from its finding's own figures: the funds read Persistent underperformer
  // (D2), the largest equity fund among them, or the money at or above the median fund in them while the better readings hold less (X1)
  'p.d2': 'Is the {money:cr} in {name:funds}, {text:verb} Persistent underperformer {text:basis}, {share:sh} of the equity fund money, the position the family intends?',
  'p.x1': 'Is the {money:cr} in {name:fund}, the largest equity fund and a Persistent underperformer[, {share:sh} of the portfolio], the position the family intends?',
  'p.x1s': 'Is it the weighting the family intends that {name:funds}, {text:verb} Persistent underperformer, {text:hold} at least the median equity fund\'s {money:median} while each Consistent outperformer holds less?',
  'p.subject': 'Is the {money:cr} in {text:subject}[, {share:sh} of the portfolio,] the position the family intends[, {money:beyond:across} beyond the profile\'s limit]?',
  'p.cost.any': 'What does the family receive for the {inr:paid} a year this cost comes to?',
  // data-limited points: what must be confirmed first
  // W-231 (follow-up 2): what must be confirmed, for how many holdings and how much, and why it matters, in one sentence
  'c.d5': 'To be confirmed first: {text:what} for {count:k} {text:hw}, {money:cr}, {text:settle}.',
  // W-238 (F7): one client's debt holdings: the client named, so two such points never read alike
  'c.d5.sleeve': 'To be confirmed first: the {text:rw} on file for {count:k} {text:hw}[ of {name:client}], {money:cr}, {text:are} higher than the yields of the debt {text:hold} can explain; the IRR file\'s cash flows for that debt need checking.',
  'c.d5.debt': 'To be confirmed first: the {text:rw} on file for {count:k} {text:hw}, {money:cr}, {text:are} above the yield of the debt {text:hold}; the transactions behind {text:them}, or the base file\'s XIRR, need checking.',
  'c.d5.bench': 'To be confirmed first: {count:k} {text:hw}, {money:cr}, {text:are} measured against a benchmark of another asset class; the benchmark the base or IRR file gives {text:them} needs checking.',
  'c.d5.short': 'To be confirmed first: the {text:rw} on file for {count:k} {text:hw}, {money:cr}, {text:are} a yearly rate worked out over less than a year; the holding period behind {text:them} needs checking.',
  'c.h3': 'To be confirmed first: the full cost of the {count:n} {text:fw}, {money:fof}, is not known, as the expense ratios of the schemes {text:hold} are not on file.',
  'c.h2': 'To be confirmed first: no fee is on file for {money:nofee} of holdings, so the cost of the funds is not yet complete.',
  'c.subject': 'To be confirmed first, for the {money:cr} in {text:subject}: {text:needed}.',
  // the moderate marker, a sentence of its own
  'm.cover': 'Its figures cover {share:coverage} of the value concerned.',
  // W-229 (W4): two figures of different coverage, each named
  'm.cover2': 'The cost above the ceiling covers {share:c1} of the value concerned, and the Regular-plan premium {share:c2}.',
};

/** Problems of the phrasings (empty when every one may print): advice, a static lint, no client slot. */
export function pointPhrasingProblems(): string[] {
  const out: string[] = [];
  for (const [id, s] of Object.entries(P)) {
    const w = staticWords(s);
    if (POINT_ADVICE.test(w)) out.push(`${id}: an advice word`);
    for (const l of lintStatic(w)) out.push(`${id}: ${l.rule}: ${l.message}`);
    if (!fixedSlots(s).some((x) => CLIENT_KINDS.has(x.kind))) out.push(`${id}: no client figure or name`);
  }
  return out;
}
{
  const bad = pointPhrasingProblems();
  if (bad.length > 0) throw new Error(`discussion point phrasings refused: ${bad.join('; ')}`);
}

const isId = (s: string): boolean => /:|^h_[0-9a-f]{6,}$|#\d+$/.test(s);
const flat = (f: InsightFinding): InsightFinding[] => (f.children && f.children.length > 0 ? f.children.flatMap(flat) : [f]);
const fig = <T,>(f: InsightFinding | undefined, k: string): T | undefined => (f ? (f.figures as Record<string, unknown>)[k] as T : undefined);

/** A point's subject in prose: its first printable label, "and N more" for a list; null when none is printable. */
export function subjectOf(p: DiscussionPoint): string | null {
  const ls = [...new Set(p.subject.labels.filter((l) => !isId(l) && l !== 'the portfolio').map(fundName))];
  // W-231: the asset classes outside their bands are named together ("equity and debt"), never as lines
  if (p.subject.key.startsWith('allocation:') && ls.length > 0) return joinList(ls);
  // W-236: several fund houses above the cap are one point: each named, its figures those of the houses together
  if (p.subject.key.startsWith('house:') && ls.length > 1) return `${joinList(ls)}, together`;
  if (ls.length === 0) return p.subject.labels.includes('the portfolio') ? 'the portfolio' : null;
  return ls.length === 1 ? ls[0]! : `${ls[0]} and ${ls.length - 1} other line${ls.length === 2 ? '' : 's'}`;
}

/** W-236: the subjects of a point on several fund houses above the cap, each with its money and its own Crore beyond the cap
 * (select.ts b4HousesBeyond); empty for every other point. The point's row in the table is theirs together. */
export function pointParts(p: DiscussionPoint, findings: ReadonlyMap<string, InsightFinding>): Array<{ label: string; cr: number; beyondCr: number; share: { n: number; text: string } }> {
  const lead = p.findings.map((x) => findings.get(x.id)).find((x): x is InsightFinding => x !== undefined);
  if (p.tier !== 'confirmed' || !lead || lead.testId !== 'CIO-B4') return [];
  const hs = b4HousesBeyond(lead);
  const cap = fig<number>(lead, 'capPct');
  // W-238 (F3, F4): each house with its share of the mutual fund money, printed beside the cap with the decimals that keep it above
  return hs.length > 1 ? hs.map((h) => ({ label: h.house, cr: clean(h.cr), beyondCr: clean(h.beyondCr), share: { n: h.pctOfMfBook / 100, text: sharePctBeside(h.pctOfMfBook, cap) } })) : [];
}

/** W-238 (F3): the base a point on fund houses rests on, the mutual fund money in rupees, and the point's share of it (the
 * houses' together, or the one house's, beside the cap); null for every other point, whose base is the portfolio. */
export function pointBase(p: DiscussionPoint, findings: ReadonlyMap<string, InsightFinding>): { label: string; share: { n: number; text: string } | null } | null {
  const lead = p.findings.map((x) => findings.get(x.id)).find((x): x is InsightFinding => x !== undefined);
  if (!lead || lead.testId !== 'CIO-B4' || fig<string>(lead, 'kind') !== 'house') return null;
  const mf = fig<number>(lead, 'mfBookCr'); const cap = fig<number>(lead, 'capPct');
  if (typeof mf !== 'number' || !(mf > 0)) return null;
  const hs = b4HousesBeyond(lead);
  const label = `the mutual fund money, ${money(mf)}`;
  if (hs.length === 1) return { label, share: { n: hs[0]!.pctOfMfBook / 100, text: sharePctBeside(hs[0]!.pctOfMfBook, cap) } };
  const cr = hs.reduce((t, h) => t + h.cr, 0);
  return { label, share: hs.length > 1 ? { n: cr / mf, text: share(cr / mf) } : null };
}

/** Up to three names in prose; more as the first two "and N other funds". */
const shortList = (ls: readonly string[]): string => (ls.length <= 3 ? joinList(ls) : `${ls[0]}, ${ls[1]} and ${ls.length - 2} other funds`);

export type PointText = { text: string; names: string[]; phrasing: string };

/** W-232: a point to be confirmed on the amount of holdings with no fee on file (its lead CIO-H2) whose amount is zero: such a
 * point is not raised (pages-stage3.ts leaves it out of the list and its table); "no fee is on file for Rs 0" is no matter. */
export function zeroAmountPoint(p: DiscussionPoint, findings: ReadonlyMap<string, InsightFinding>): boolean {
  if (p.tier !== 'to-confirm') return false;
  const lead = p.findings.map((x) => findings.get(x.id)).find((x): x is InsightFinding => x !== undefined);
  if (!lead || lead.testId !== 'CIO-H2') return false;
  const nofee = fig<number>(lead, 'noFeeOnFileCr');
  return !(typeof nofee === 'number' && nofee > 0);
}

/** The text of one point. `findings` are every finding of the run, by id (the point's lead is read for its figures). */
export function pointText(p: DiscussionPoint, findings: ReadonlyMap<string, InsightFinding>): PointText | null {
  const fs = p.findings.map((x) => findings.get(x.id)).filter((x): x is InsightFinding => x !== undefined);
  const lead = fs[0];
  const of = (t: string): InsightFinding | undefined => fs.find((f) => f.testId === t) ?? fs.flatMap(flat).find((f) => f.testId === t);
  const book = p.atStake.bookCr;
  const subject = subjectOf(p);
  let id: string | null = null; let view: V = {}; let names: string[] = [];
  let cover2: { c1: number; c2: number } | null = null;
  let houses: Array<{ house: string; pct: number; over: number; cap: unknown }> = [];
  // W-229 (W5): an amount beyond a limit is a stock amount: a yearly cost is never printed as one
  const beyond = p.size.perYear ? null : p.atStake.beyondLimitCr;
  const t: string = lead?.testId ?? '';
  if (p.tier === 'confirmed') {
    if (t === 'CIO-B4' && b4HousesBeyond(lead!).length > 1) {
      // W-236: several houses above the cap: the houses' money beyond it together, then each house's own share and amount
      const hs = b4HousesBeyond(lead!);
      id = 'p.b4n'; view = { n: hs.length, cap: fig(lead, 'capPct'), beyond }; names = hs.map((h) => h.house);
      houses = hs.map((h) => ({ house: h.house, pct: h.pctOfMfBook, over: clean(h.beyondCr), cap: fig(lead, 'capPct') }));
    } else if (t === 'CIO-B4') {
      const house = fig<string>(lead, 'house') ?? subject ?? '';
      id = 'p.b4'; view = { house, cr: fig(lead, 'cr'), pct: fig(lead, 'pctOfMfBook'), beyond, cap: fig(lead, 'capPct') }; names = [house];
    } else if (t === 'CIO-B5') {
      const top = fig<{ label: string; pct: number }>(lead, 'largestNonLiquid') ?? fig<{ label: string; pct: number }>(lead, 'largest');
      const nm = top ? fundName(top.label) : subject ?? '';
      id = 'p.b5'; view = { top: nm, pct: top?.pct, beyond, limit: fig(lead, 'limitPct'), unit: fig(lead, 'topIsFund') === false ? 'holding' : 'scheme' }; names = [nm];
    } else if (t === 'CIO-E2') {
      const rows = (fig<Array<{ label: string; pct: number; band: string; side: string; edgeCr: number; minPct: number; maxPct: number }>>(lead, 'rows') ?? []).filter((r) => r.side === 'above' || r.side === 'below');
      const r = [...rows].sort((a, b) => b.edgeCr - a.edgeCr || (a.label < b.label ? -1 : 1))[0];
      const profile = fig<string>(lead, 'profile') ?? '';
      if (r) { id = 'p.e2'; view = { what: r.label, pct: r.pct, edge: r.edgeCr, side: r.side, band: r.band, profile, edgePct: r.side === 'above' ? r.maxPct : { limit: r.minPct, below: true } }; names = [profile]; }
    } else if (p.size.measure === 'cost above the ceiling a year') {
      const h2c = of('CIO-H2C'); const h1 = of('CIO-H1');
      const profile = fig<string>(h2c, 'profile') ?? '';
      const over = fig<number>(h2c, 'rupeesOverPerYear') ?? null; let h1r = h1 ? fig<number>(h1, 'rupeesPerYear') ?? null : null;
      // two amounts that print alike are one figure to a reader: the premium is then left to the table
      if (over !== null && h1r !== null) { const u = moneyUnitOf([over / 1e7, h1r / 1e7]); if (money(over / 1e7, u) === money(h1r / 1e7, u)) h1r = null; }
      // W-231: two amounts within a tenth of each other read as one figure (the page lint's rule): the premium is left to the table
      if (over !== null && h1r !== null && Math.abs(h1r - over) <= 0.1 * over) h1r = null;
      // W-229 (W4): a point of high evidence carries no coverage marker, so a second figure of another coverage is left to the table
      if (h1r !== null && h2c && h1 && p.evidenceClass === 'high' && share(h2c.coverage) !== share(h1.coverage)) h1r = null;
      id = 'p.cost'; view = { over, h1: h1r, profile }; names = [profile];
      if (h1r !== null && h2c && h1) cover2 = { c1: h2c.coverage, c2: h1.coverage };
    } else if (p.size.measure === 'Regular-plan premium a year') {
      id = 'p.h1'; view = { h1: p.size.cr! * 1e7 };
    } else if (p.size.measure === 'expense ratios paid a year') {
      id = 'p.h2'; view = { paid: p.size.cr! * 1e7, bp: fig(of('CIO-H2'), 'bpsOfPriced') };
    } else if (t === 'CIO-A1' || t === 'CIO-A2' || t === 'CIO-A3') {
      // W-229 (W1): the funds with a company list, the point's own subject and value; the positions are the equity look-through's (CR-0036)
      const a1 = of('CIO-A1');
      if (a1 && a1 === lead && p.size.cr !== null) { id = 'p.sj'; view = { n: fig(a1, 'fundsWithList'), cr: p.size.cr, pos: fig(a1, 'positions'), co: fig(a1, 'distinctCompanies') }; }
    } else if ((t === 'CIO-B1' || t === 'CIO-B3' || t === 'CIO-F1') && beyond !== null && subject !== null && p.atStake.subjectCr !== null) {
      // W-229 (W3): the share on the base of the limit (the equity, or the debt), beside that limit
      // W-231: of a merged point (a company that is also a debt issuer), the finding whose excess is the point's figure names
      // the base, never the lead's when the excess is another's
      const src = fs.flatMap(flat).find((f) => ['CIO-B1', 'CIO-B3', 'CIO-F1'].includes(f.testId) && Math.abs(clean(excessCrOf(f)) - beyond) < 1e-6) ?? lead!;
      const st = src.testId as string;
      const debt = st === 'CIO-F1';
      const pct = fig<number>(src, debt ? 'pctOfDebt' : 'pctOfEquity'); const limit = fig<number>(src, 'limitPct');
      if (typeof pct === 'number' && typeof limit === 'number') {
        id = 'p.limit'; view = { cr: p.atStake.subjectCr, subject, pct, base: debt ? 'debt' : 'equity', base2: debt ? 'debt' : 'equity', beyond, limit, unit: st === 'CIO-B3' ? 'sector' : debt ? 'issuer' : 'company' }; names = [subject];
      }
    } else if (t === 'CIO-A4') {
      id = 'p.a4'; view = { n: fig(lead, 'lines'), floor: fig(lead, 'floorPct'), cr: fig(lead, 'linesCr') };
    } else if (t === 'CIO-E1') {
      id = 'p.e1'; view = { eff: fig(lead, 'effectivePct'), lab: fig(lead, 'labelledPct') };
    } else if (t === 'CIO-X4') {
      const n = fig<number>(lead, 'holdings') ?? 0;
      const by = (fig<Array<{ testId: string }>>(lead, 'named') ?? []).map((x) => x.testId);
      const what = by.length > 0 && by.every((x) => x === 'CIO-D1' || x === 'CIO-C3') ? (n === 1 ? 'line behind its benchmark' : 'lines behind their benchmarks') : (n === 1 ? 'line the review names' : 'lines the review names');
      const slabGap = [...(lead?.guards ?? []), ...(fig<Array<{ code: string }>>(lead, 'caveats') ?? [])].some((c) => c.code === 'slab-rate-not-on-file');
      id = slabGap ? 'p.x4' : 'p.x4k'; view = { tax: fig(lead, 'upperTax'), n, lw: what, cr: fig(lead, 'valueCr') };
    } else if (t === 'CIO-B7') {
      const x = lead!.figures as unknown as { kind: string; subject: { label: string }; cr: number; pctOfPortfolio: number; pctOfEquity: number; floor: { pct: number } };
      id = x.kind === 'company' ? 'p.b7c' : 'p.b7s'; view = { label: x.subject.label, pct: x.kind === 'company' ? x.pctOfPortfolio : x.pctOfEquity, cr: x.cr, beyond: x.kind === 'company' ? null : beyond, limit: x.floor.pct }; names = [x.subject.label];
    } else if (t === 'CIO-E3') {
      const x = lead!.figures as unknown as { lockedCr: number; lockedShare: number; years: number };
      id = 'p.e3'; view = { locked: x.lockedCr, sh: x.lockedShare, past: date(addYears(lead!.evidence[0]?.asOf ?? '', x.years)) };
    } else if (t === 'CIO-G1') {
      const u = fig<number>(lead, 'underTicketLines') ?? 0;
      id = 'p.g1'; view = { n: fig(lead, 'count'), cr: fig(lead, 'totalCr'), u: u > 0 ? u : null };
    }
    // W-231 (follow-up 1): the families that fell to the plain question name the matter at issue, with its figure and base
    if (id === null && lead) {
      const x = lead.figures as Record<string, unknown>;
      const num = (k: string): number | null => (typeof x[k] === 'number' && Number.isFinite(x[k] as number) ? x[k] as number : null);
      if (t === 'CIO-I2') {
        const yrs = num('years'); const max = num('bandMax');
        if (yrs !== null && max !== null && yrs > max && p.atStake.subjectCr !== null) {
          const profile = typeof x.profile === 'string' ? x.profile : 'IPS';
          id = 'p.i2'; view = { years: years2(yrs), max: years2(max), cr: p.atStake.subjectCr, profile }; names = [profile];
        }
      } else if (t === 'CIO-F2') {
        const low = num('lowGradeCr') ?? 0; const def = num('inDefaultCr') ?? 0;
        if (low > 0 && low >= def) { id = 'p.f2'; view = { low, pct: num('lowGradePctOfDebt'), exp: num('exposureCr') }; }
        else if (def > 0) { id = 'p.f2d'; view = { def }; }
      } else if (t === 'CIO-F3') {
        const top = x.top as { year?: number; cr?: number; pctOfDated?: number } | undefined;
        if (top && typeof top.year === 'number' && typeof top.cr === 'number' && typeof top.pctOfDated === 'number') { id = 'p.f3'; view = { cr: top.cr, pct: top.pctOfDated, year: String(top.year) }; }
      } else if (t === 'CIO-B1' && beyond === null) {
        const co = (x.company as { label?: string } | undefined)?.label ?? subject;
        const direct = (num('directCr') ?? 0) > 0; const k = num('fundsHolding') ?? 0;
        const through = k > 0 ? `through ${count(k)} ${k === 1 ? 'fund' : 'funds'}` : '';
        const via = direct && k > 0 ? `, held directly and ${through}` : direct ? ', held directly' : k > 0 ? `, held ${through}` : '';
        if (co && num('totalCr') !== null && num('shareOfBook') !== null) { id = 'p.b1'; view = { cr: num('totalCr'), co, sh: num('shareOfBook'), via }; names = [co]; }
      } else if (t === 'CIO-C3') {
        const line = x.line as { label?: string; valueCr?: number } | undefined; const hs = Array.isArray(x.holdings) ? x.holdings.length : 0;
        if (line?.label && typeof line.valueCr === 'number' && num('minGapBp') !== null) {
          const nm = fundName(line.label); id = hs > 1 ? 'p.c3m' : 'p.c3'; view = { gap: num('minGapBp'), name: nm, cr: line.valueCr }; names = [nm];
        }
      } else if (t === 'CIO-D1') {
        const lag = Array.isArray(x.laggards) ? x.laggards as Array<{ gapsBps?: Record<string, number> }> : [];
        const gaps = lag.flatMap((l) => Object.values(l.gapsBps ?? {})).filter((g) => Number.isFinite(g));
        const n = lag.length; const sleeve = typeof x.sleeve === 'string' ? `${x.sleeve.toLowerCase()} ` : '';
        if (n > 0 && gaps.length > 0 && num('laggardsCr') !== null) {
          id = 'p.d1'; view = { n, fw: `${sleeve}${n === 1 ? 'fund' : 'funds'}`, cr: num('laggardsCr'), their: n === 1 ? 'its benchmark' : 'their benchmarks', gap: Math.max(...gaps) };
        }
      } else if (t === 'CIO-A2') {
        const ls = [...new Set(p.subject.labels.filter((l) => !isId(l) && l !== 'the portfolio').map(fundName))];
        const max = num('maxPairPct'); const cr = num('clusterCr');
        if (max !== null && cr !== null && num('funds') === 2 && ls.length === 2) { id = 'p.a2'; view = { a: ls[0], b: ls[1], cr, max }; names = [ls[0]!, ls[1]!]; }
        else if (max !== null && cr !== null && (num('funds') ?? 0) > 2) { id = 'p.a2n'; view = { n: num('funds'), cr, max }; }
      } else if (t === 'CIO-D2') {
        // W-238 (F8): the funds read Persistent underperformer, their money and share of the equity fund money (D2's own figures)
        const low = (x.byReading as Record<string, { funds: number; cr: number; share: number }> | undefined)?.review;
        const rows = (Array.isArray(x.readings) ? x.readings as Array<{ fund: string; reading: string; basis: string }> : []).filter((r) => r.reading === 'review');
        if (low && low.funds > 0 && rows.length === low.funds && low.cr > 0) {
          const ls = rows.map((r) => fundName(lead.rows.funds.find((q) => q.key === r.fund)?.label ?? r.fund));
          const one = ls.length === 1;
          const basis = rows.every((r) => r.basis === 'rank') ? (one ? 'against its category' : 'against their categories') : rows.every((r) => r.basis === 'returns') ? (one ? 'on its returns against its benchmark' : 'on their returns against their benchmarks') : 'on the readings on file';
          id = 'p.d2'; view = { cr: low.cr, funds: shortList(ls), verb: one ? 'which reads' : 'each read', basis, sh: low.share }; names = ls;
        }
      } else if (t === 'CIO-X1') {
        // W-238 (F8): the largest equity fund read Persistent underperformer, or the funds so read at or above the median fund
        const rev = (Array.isArray(x.review) ? x.review as string[] : []).filter((k) => lead.subjects.includes(k));
        const ls = rev.map((k) => fundName(lead.rows.funds.find((q) => q.key === k)?.label ?? k));
        if (x.pattern === 'largest-is-review' && typeof x.largest === 'string' && p.atStake.subjectCr !== null) {
          const nm = fundName(lead.rows.funds.find((q) => q.key === x.largest)?.label ?? x.largest);
          id = 'p.x1'; view = { cr: p.atStake.subjectCr, fund: nm, sh: p.atStake.shareOfPortfolio }; names = [nm];
        } else if (x.pattern === 'strong-funds-small' && ls.length > 0 && num('medianCr') !== null) {
          // the point's money is the named funds' and the better readings' together: the question gives the median instead
          id = 'p.x1s'; view = { funds: shortList(ls), verb: ls.length === 1 ? 'which reads' : 'which read', hold: ls.length === 1 ? 'holds' : 'each hold', median: num('medianCr') }; names = ls;
        }
      } else if (t === 'CIO-A3') {
        const cat = typeof x.category === 'string' ? x.category : null; const shared = num('sharedCompanies') ?? 0;
        if (cat && num('funds') !== null && num('categoryCr') !== null && num('shareOfEquityFunds') !== null) {
          id = 'p.a3'; view = { n: num('funds'), cat, cr: num('categoryCr'), sh: num('shareOfEquityFunds'), shared: shared > 0 ? shared : null }; names = [cat];
        }
      }
    }
    if (id === null && subject !== null && p.atStake.subjectCr !== null) {
      id = 'p.subject'; view = { cr: p.atStake.subjectCr, subject, sh: subject === 'the portfolio' ? null : p.atStake.shareOfPortfolio, beyond }; names = subject === 'the portfolio' ? [] : [subject];
    }
    if (id === null && p.size.perYear && p.size.cr !== null) { id = 'p.cost.any'; view = { paid: p.size.cr * 1e7 }; }
  } else {
    if (t === 'CIO-D5') {
      const code = fig<string>(lead, 'code') ?? '';
      const why = lead?.classWhy[0] ?? '';
      const m = /would be settled by (.+)$/.exec(why);
      const k = new Set(p.subject.labels).size;
      const WHAT: Record<string, string> = {
        'sleeve-above-yield': 'the returns on file, which read above what the debt\'s yields allow,', 'debt-above-yield': 'the returns on file, above the yield of the debt held,',
        'benchmark-mismatch': 'the benchmark the returns are read against, of another asset class,', 'short-period': 'the returns on file, which cover less than a year,',
      };
      // W-231 (follow-up 2): one plain sentence a kind of issue; the old form only for a code with no wording of its own
      const PLAIN: Record<string, string> = { 'sleeve-above-yield': 'c.d5.sleeve', 'debt-above-yield': 'c.d5.debt', 'benchmark-mismatch': 'c.d5.bench', 'short-period': 'c.d5.short' };
      const one = k === 1;
      id = PLAIN[code] ?? 'c.d5';
      view = { what: WHAT[code] ?? 'the returns on file', k, hw: one ? 'holding' : 'holdings', cr: p.size.cr, settle: m ? `by ${m[1]}` : 'by the holding\'s own transactions',
        rw: one ? 'return' : 'returns', are: one ? 'is' : 'are', hold: one ? 'it holds' : 'they hold', them: one ? 'it' : 'them',
        // W-238 (F7): a sleeve above a client's scope is one client's money: the client named
        client: code === 'sleeve-above-yield' ? (fig<Array<{ client?: string | null }>>(lead, 'issues') ?? [])[0]?.client ?? null : null };
      if (typeof view.client === 'string') names = [view.client];
    } else if (t === 'CIO-H3') {
      const n = (fig<unknown[]>(lead, 'funds') ?? []).length;
      id = 'c.h3'; view = { n, fw: n === 1 ? 'fund of funds' : 'funds of funds', hold: n === 1 ? 'it holds' : 'they hold', fof: fig(lead, 'fofCr') };
    } else if (t === 'CIO-H2') {
      // W-232: a point on the amount with no fee on file is raised only when that amount is above zero (zeroAmountPoint)
      const nofee = fig<number>(lead, 'noFeeOnFileCr');
      if (typeof nofee === 'number' && nofee > 0) { id = 'c.h2'; view = { nofee }; }
      else return null;
    }
    if (id === null && subject !== null && p.atStake.subjectCr !== null) {
      id = 'c.subject'; view = { cr: p.atStake.subjectCr, subject, needed: p.needed.map((w) => classWhyText(w, p.findings.map((x) => x.testId))).join('; ') || 'the input its finding lacks' }; names = [subject];
    }
  }
  if (id === null) return null;
  const ctx = { items: {}, names };
  const r = renderSentence(P[id]!, view, ctx);
  if (!r) return null;
  const sents = [r.text];
  // W-236: each house of a point on several houses, with its own share and its own amount beyond the cap
  // W-238 (F2): in the unit of the houses' total, so one point prints one unit
  const unit: MoneyUnit = moneyUnitOf(typeof beyond === 'number' ? [beyond] : []);
  // W-240: the total keeps its exact figure; when the houses' amounts as printed do not add to it as printed, the last house says so
  const rounded = houses.length > 1 && typeof beyond === 'number' && houses.reduce((t, h) => t + printedUnits(h.over, unit), 0) !== printedUnits(beyond, unit);
  for (const [i, h] of houses.entries()) { const s = renderSentence(P[rounded && i === houses.length - 1 ? 'p.b4hr' : 'p.b4h']!, h, { ...ctx, unit }); if (!s) return null; sents.push(s.text); }
  // a moderate point carries its marker: the coverage when it is short of the whole, else "as reported" at its head
  if (p.evidenceClass === 'moderate' && lead && cover2 && share(cover2.c1) !== share(cover2.c2)) {
    const m = renderSentence(P['m.cover2']!, cover2, ctx); if (m) sents.push(m.text);
  } else if (p.evidenceClass === 'moderate' && lead) {
    if (lead.coverage < 0.9995) { const m = renderSentence(P['m.cover']!, { coverage: lead.coverage }, ctx); if (m) sents.push(m.text); }
    else sents[0] = `On the figures as reported, ${sents[0]!.charAt(0).toLowerCase()}${sents[0]!.slice(1)}`;
  }
  void book;
  return { text: sents.join(' '), names, phrasing: id };
}

export const POINT_PHRASINGS: ReadonlyArray<PointPhrasing> = Object.entries(P).map(([id, sentence]) => ({ id, sentence }));
