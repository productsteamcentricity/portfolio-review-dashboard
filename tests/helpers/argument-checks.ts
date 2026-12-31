// CR-0051: the checks of the Portfolio Observations as an argument, as functions of the printed text and the deck, so that a test can show
// each of them failing on a broken sentence as well as passing on the deck's own.
//   - argumentOf: the paragraphs as the slides print them, in order, with the heading each stands under;
//   - truthFaults: what a combined insight claims, worked out again from the review's holdings and facts (never with the code that wrote it);
//   - registerFaults: the register the owner marked: a finding first, then "We recommend" with a verb in -ing; no "We would", no pointer
//     "See", none of the figures of speech he took out, no word of the engine;
//   - flowFaults: the lead opens the page, a part is headed once and in order, a connective never points to a paragraph that is not there.

import type { BookDeck } from './deck-books-run.ts';
import { isEquityFund } from '../../app/src/insights/shared.ts';
import { categoryName, fundName } from '../../app/src/insights/language/format.ts';
import type { FundFact } from '../../app/src/insights/facts.ts';
import { LINKS, unconnected } from '../../app/src/commentary/argument.ts';
import { PARTS } from '../../app/src/commentary/kinds.ts';
import { activeFunds, behindSincePurchase, contributors, fundCr, isBehind, isPart, shapeText, slidesOf, type Ctx } from './commentary-checks.ts';
import { bookKnown } from './snapshot-checks.ts';

export type Printed = { text: string; heading: string | null; page: number };
export function argumentOf(d: BookDeck): Printed[] {
  let heading: string | null = null;
  return slidesOf(d, 'C-44').flatMap((s, page) => shapeText(s, 'C-44 text').split('\n').filter((t) => t.trim() !== '').flatMap((t) => { if (isPart(t)) { heading = t.trim(); return []; } return [{ text: t, heading, page }]; }));
}

const v = <T>(x: { kind: string } | null | undefined): T | null => (x && x.kind === 'value' ? (x as unknown as { v: T }).v : null);
const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
const num = (w: string | undefined): number => (w === undefined ? NaN : /^\d/.test(w) ? Number(w.replace(/,/g, '')) : WORDS.indexOf(w.toLowerCase()));
const two = (x: number): number => Math.round(x * 100) / 100;
const cr = (c: Ctx, f: FundFact): number => c.facts.holdings.reduce((t, h) => t + (h.fundKey === f.key ? v<number>(h.valueCr) ?? 0 : 0), 0);
const equity = (c: Ctx): FundFact[] => c.facts.funds.filter((f) => isEquityFund(f) && cr(c, f) > 0);
const fundNamed = (c: Ctx, n: string): FundFact | undefined => c.facts.funds.find((f) => fundName(f.label).toLowerCase() === n.toLowerCase());
const share = (c: Ctx, cls: string): number => { const all = c.facts.holdings.reduce((t, h) => t + (v<number>(h.valueCr) ?? 0), 0); return (c.facts.holdings.filter((h) => h.assetClass === cls).reduce((t, h) => t + (v<number>(h.valueCr) ?? 0), 0) / all) * 100; };
const pcts = (t: string): number[] => [...t.matchAll(/([\d.]+)%/g)].map((m) => Number(m[1]));

type Claim = { opens: RegExp; /** What is false in it, or nothing. */ wrong: (t: string, c: Ctx, all: readonly Printed[]) => Array<string | false> };
const has = (all: readonly Printed[], re: RegExp): boolean => all.some((p) => re.test(unconnected(p.text)));
/** One entry for each combined insight (combined.ts), by its finding. */
export const CLAIMS: Readonly<Record<string, Claim>> = {
  'OBS-FEES': {
    opens: /^(?:The portfolio pays active fees for an index outcome|Active fees have (?:added little to the return|not been rewarded with a better return)|The active funds have (?:delivered an index outcome|added little over their benchmarks|returned less than their benchmarks))\./,
    wrong: (t, c) => {
      const eq = equity(c), own = eq.filter((f) => f.passive === false), active = own.length, m = /\. (?:All (\S+)|(\S+) of the (\S+)) equity funds are actively managed(?:, at an average expense ratio of [\d.]+% a year)?\./.exec(t);
      const r = /have earned ([\d.-]+)% a year \(XIRR\), against ([\d.-]+)%/.exec(t), p = c.pool(own.map((f) => f.key)), d = two(Number(r?.[1]) - Number(r?.[2])), whole = c.facts.holdings.reduce((x, h) => x + (v<number>(h.valueCr) ?? 0), 0);
      return [(!m || (m[1] ? num(m[1]) !== eq.length || active !== eq.length : num(m[2]) !== active || num(m[3]) !== eq.length)) && 'the active funds are not that many', (eq.length < 4 || active / eq.length < 0.75) && 'too few of the funds are active', fundCr(c, own) / whole < 0.2 && 'they are too small a part of the portfolio',
        (!r || !p || two(p[0]) !== Number(r[1]) || two(p[1]) !== Number(r[2])) && 'the return is not the one of the active funds', /\bfees?\b/i.test(t) && !/expense ratio of/.test(t) && 'it speaks of fees without the expense ratio',
        /index outcome/.test(t) && !(Math.abs(d) <= 0.25) && 'the return is not the index outcome', /added little/.test(t) && !(d > 0.25 && d <= 1.5) && 'the excess is not little', /not been rewarded|returned less/.test(t) && !(d < -0.25) && 'the return is not lower'];
    },
  },
  'OBS-RETURN': {
    opens: /^The portfolio (?:is (?:ahead of|behind) its benchmarks since purchase|has earned a return close to that of its benchmarks)\./,
    wrong: (t, c) => { const [a, b] = pcts(t), d = two(a! - b!); return [(!c.headline || two(c.headline.fund) !== a || two(c.headline.bench) !== b) && 'the return is not the portfolio\'s', /is ahead/.test(t) && !(d > 0.25) && 'it is not ahead', /is behind/.test(t) && !(d < -0.25) && 'it is not behind', /close to that/.test(t) && Math.abs(d) > 0.25 && 'it is not close']; },
  },
  'CIO-A1': {
    opens: /^Fund count overstates the diversification achieved\./,
    wrong: (t, c) => {
      const n = (cat: string): number => equity(c).filter((f) => f.passive === false && categoryName(f.category ?? '').toLowerCase() === cat.toLowerCase()).length;
      // CR-0061: the two counts, whose they are, and why they differ
      const m = /(The (?:(\S+) )?equity funds|The equity and hybrid funds|The funds and portfolios looked through)( and the shares held directly)? hold ([\d,]+) stock positions between them, but only ([\d,]+) different companies: [^.]+\.(?: The average company is held through (more than )?(\S+) different holdings\.)?/.exec(t), same = /The same applies to ([^.]+)\./.exec(t)?.[1] ?? '';
      const times = m ? num(m[4]) / num(m[5]) : NaN;
      const listed = c.facts.funds.filter((f) => f.companies.kind === 'value' && f.companies.v.length > 0), eq = listed.filter(isEquityFund), hybrid = listed.filter((f) => !isEquityFund(f) && (f.hybrid || f.assetClass === 'Hybrid'));
      const direct = c.facts.holdings.some((h) => h.fundKey === null && c.facts.detail?.holdings[h.id]?.company?.kind === 'value');
      const whose = listed.length > eq.length + hybrid.length ? 'The funds and portfolios looked through' : hybrid.length > 0 ? 'The equity and hybrid funds' : null;
      return [!m && 'the two counts cannot be read', !!m && whose !== null && m[1] !== whose && `the counts are of ${whose.toLowerCase()}`, !!m && whose === null && !/equity funds$/.test(m[1]!) && 'the counts are of the equity funds',
        !!m && m[2] !== undefined && (whose !== null || direct || num(m[2]) !== eq.length || num(m[2]) !== c.facts.funds.filter(isEquityFund).length) && `${m[2]} equity funds are not the ones counted`, !!m && (m[3] !== undefined) !== direct && 'the shares held directly are said wrongly',
        m?.[7] !== undefined && !(m[6] ? times > num(m[7]) && times < num(m[7]) + 1 : times === num(m[7])) && 'the average company is not held that often', ...[...same.matchAll(/([A-Z][^(]*?) \((\w+)(?: funds)?\)/g)].map((x) => n(x[1]!) !== num(x[2]) && `${x[1]} has ${n(x[1]!)} active funds`), same !== '' && !/\(\w+ funds\)/.test(same) && 'the categories cannot be read'];
    },
  },
  'OBS-SLEEVE': {
    opens: /^Duplication within .+ funds comes with weak results\./,
    wrong: (t, c) => {
      const cat = /^Duplication within (.+?) funds comes/.exec(t)![1]!, m = /\. (\S+) active funds perform this role, and (.+?) and (.+?) have ([\d.]+)% of their holdings in common\./.exec(t);
      if (!m) return ['it cannot be read'];
      const own = activeFunds(c, cat), late = own.filter((f) => isBehind(c, f.label)), pair = [m[2]!, m[3]!].map((n) => fundNamed(c, n)), a = /(?:\. |^)([^.]+?) has a three-year alpha of (-?[\d.]+)%, against (-?[\d.]+)%/.exec(t), p = / have earned (-?[\d.]+)% a year \(XIRR\), against (-?[\d.]+)%/.exec(t);
      const common = (v<Array<{ a: string; b: string; pct: number }>>(c.facts.overlap) ?? []).find((q) => pair.every((f) => f && (q.a === f.key || q.b === f.key)))?.pct ?? 0;
      return [(common < 35 || Math.abs(common - Number(m[4])) > 0.00501) && 'the two do not overlap that much', own.length !== num(m[1]) && `the category has ${own.length} active funds`, (Number(m[4]) < 35 || pair.some((f) => !f || !own.includes(f))) && 'no pair of the category overlaps that much', !(fundCr(c, late) > fundCr(c, own) / 2) && 'most of its value is not behind',
        a !== null && !(Number(a[2]) < Number(a[3])) && 'its alpha is not below its category', a !== null && !own.includes(fundNamed(c, a[1]!)!) && 'the fund is not of the category', p !== null && !(Number(p[1]) < Number(p[2])) && 'together they are not behind',
        /All of them are behind/.test(t) && late.length !== own.length && 'not all of them are behind'];
    },
  },
  'OBS-LABELS': {
    opens: /^Different category labels conceal the same large-cap exposure\./,
    wrong: (t, c) => {
      const large = equity(c).filter((f) => /^large cap/i.test(f.category ?? '')).length, m = /They stand beside (\S+) funds? whose/.exec(t), of = [...t.matchAll(/ \(([^(),]+), ([\d.]+)%\)/g)];
      return [num(m?.[1]) !== large && `there are ${large} large-cap funds`, of.length < 2 && 'fewer than two funds are named', of.some((x) => { const cap = v<Array<{ label: string; pct: number }>>(c.facts.detail?.funds[c.facts.funds.find((f) => equity(c).includes(f) && t.slice(0, x.index).endsWith(fundName(f.label)))?.key ?? '']?.exposure.marketCap)?.find((q) => q.label === 'Large Cap')?.pct ?? 0; return Number(x[2]) < 70 || cap < 69.995; }) && 'one holds less than most in large caps', of.some((x) => /large cap/i.test(x[1]!)) && 'one is a large-cap fund'];
    },
  },
  'OBS-HOUSE': {
    opens: /^.+ combines manager, overlap and cost concentration\./,
    wrong: (t, c) => {
      const h = /^(.+?) combines/.exec(t)![1]!, two2 = /cap\. (.+?) and (.+?), both its own funds/.exec(t), n = num(/\. (\S+) of the five funds that cost/.exec(t)?.[1]);
      const cost = c.facts.funds.filter((f) => v<string>(f.product) === 'MF').map((f) => ({ f, x: c.facts.holdings.filter((q) => q.fundKey === f.key).reduce((s, q) => s + (v<number>(q.valueCr) ?? 0) * (v<number>(f.ter[v<'regular' | 'direct'>(q.plan) ?? 'regular']) ?? 0), 0) })).sort((a, b) => b.x - a.x).slice(0, 5);
      const row = v<{ houses: Array<{ name: string; pct: number; breach: boolean | null }> }>(c.facts.detail?.fundHouses)?.houses.find((x) => x.name === h);
      return [(row?.breach !== true || !t.includes(`manages ${row.pct.toFixed(2)}%`)) && 'the house is not above the cap by that share', (!two2 || [two2[1]!, two2[2]!].some((x) => fundNamed(c, x)?.fundHouse !== h)) && 'the pair is not of the house', (cost.filter((x) => x.f.fundHouse === h).length !== n || n < 2) && 'the costly funds are not that many, or there is only one',
        !(v<Array<{ a: string; b: string; pct: number }>>(c.facts.overlap) ?? []).some((q) => q.pct >= 35 && two2 !== null && [two2[1]!, two2[2]!].every((x) => { const k = fundNamed(c, x)?.key; return q.a === k || q.b === k; }) && t.includes(`have ${q.pct.toFixed(2)}% of their holdings`)) && 'the pair does not overlap that much'];
    },
  },
  'OBS-TILT': {
    opens: /^The equity risk is a sector tilt, not stock concentration\./,
    wrong: (t, c, all) => {
      const s = v<{ sectors: Array<{ label: string; pct: number }> }>(c.facts.detail?.equity)?.sectors ?? [], m = /limit for one stock\. (.+?) is within its sector limit as well, but at [\d.]+% of the (?:equity|shares held) it has more than (twice|one and a half times) the weight of (.+?), the next sector, at [\d.]+%\./.exec(t);
      const at = (n: string | undefined): number => s.find((x) => x.label === n)?.pct ?? NaN;
      return [(!m || !(at(m[1]) >= (m[2] === 'twice' ? 2 : 1.5) * at(m[3]))) && 'the sector does not outweigh the next by that much', num(/across ([\d,]+) unique companies/.exec(t)?.[1]) < 50 && 'the companies are few', !!m && !(at(m[1]) >= 2 * Math.max(0, ...c.findings.filter((f) => f.testId === 'CIO-B1').map((f) => (f.figures as { largest?: { pctOfEquity: number } }).largest?.pctOfEquity ?? 0))) && 'one company is as heavy as half the sector', c.findings.some((f) => (f.testId === 'CIO-B3' || f.testId === 'CIO-B1') && f.severity !== 'positive') && 'a sector or a company is a finding of its own', has(all, /^Exposure to .+ is higher than any single position/) && 'a company is said to be concentrated beside it', has(all, /exceeds the limit for one sector/) && 'the sector is said to be over its limit beside it'];
    },
  },
  'OBS-SMALL': {
    opens: /^The small-cap allocation is large relative to the evidence behind it\./,
    wrong: (t, c, all) => {
      const own = activeFunds(c, 'Small Cap'), n = /, and (\S+) dedicated small-cap/.exec(t)?.[1], told = /not adding to (.+?) until/.exec(t)?.[1];
      const weak = own.filter((f) => isBehind(c, f.label) || /under five years old/.test((c.risk[f.key] as { reason?: string } | undefined)?.reason ?? '')), names = own.filter((f) => told?.includes(fundName(f.label)));
      return [num(n) !== own.length && `there are ${own.length} small-cap funds`, (pcts(t)[0]! < 20 || (v<{ marketCap: Array<{ label: string; pct: number }> }>(c.facts.detail?.equity)?.marketCap.find((x) => x.label === 'Small Cap')?.pct ?? 0) < 20) && 'the allocation is not large', weak.length === 0 && 'every small-cap fund has its record', !/less than five years old|behind its benchmark over/.test(t) && 'no evidence is said to be missing',
        told !== undefined && (names.length !== weak.length || names.some((f) => !weak.includes(f))) && 'it holds money back from the wrong funds',
        all.some((p) => p.text !== t && [...p.text.matchAll(/(?:We recommend (?:directing|allocating)|fresh inflows? (?:to|into))[^.]*/g)].some((x) => weak.some((f) => x[0].includes(fundName(f.label))))) && 'another paragraph sends money to one of them'];
    },
  },
  'OBS-DEBT': {
    opens: /^The debt exposure is real, but it is largely indirect\./,
    wrong: (t, c) => {
      const direct = share(c, 'Debt'), eff = Number(/shows debt of ([\d.]+)%/.exec(t)?.[1]);
      return [/^.+?\. No debt is held directly/.test(t) && direct >= 0.005 && 'debt is held directly', !(eff - direct >= direct && eff - direct >= 2) && 'most of the debt is held directly, or there is little', share(c, 'Equity') < 30 && 'equity is no large part', !c.facts.holdings.some((h) => h.assetClass === 'Hybrid') && 'no hybrid fund is held'];
    },
  },
  'OBS-SOURCE': {
    opens: /^The return is concentrated in a few holdings\./,
    wrong: (t, c) => {
      const x = contributors(c), cls = new Set(x?.names.flatMap((n) => c.facts.holdings.filter((h) => fundName(h.name) === n).map((h) => h.assetClass)));
      return [(!x || x.names.some((n) => !t.includes(n))) && `the largest contributors are ${x?.names.join(', ')}`, !!x && !(x.share >= 40 && x.share >= 1.25 * x.size) && 'the return is not concentrated in them', /All three are hybrid/.test(t) && !(cls.size === 1 && cls.has('Hybrid')) && 'they are not all hybrid', /All three are (?!hybrid)/.test(t) && cls.size !== 1 && 'they are of several classes',
        /We recommend retaining this source/.test(t) && x!.names.some((n) => isBehind(c, n)) && 'one of them is behind its benchmark', /We recommend retaining this source/.test(t) && c.findings.some((f) => ['CIO-B4', 'CIO-B5'].includes(f.testId) && f.severity !== 'positive' && x!.names.some((n) => c.facts.holdings.some((h) => fundName(h.name) === n && (h.fundHouse === (f.figures as { house?: string }).house || f.subjects.includes(h.fundKey ?? ''))))) && 'one of them is over a limit'];
    },
  },
  'OBS-TRAIL': {
    opens: /^A material part of the portfolio is behind its benchmarks since purchase\./,
    wrong: (t, c) => {
      const x = behindSincePurchase(c), m = /purchase\. (\S+) of the (\S+) active fund holdings/.exec(t);
      return [(num(m?.[1]) !== x.behind.length || num(m?.[2]) !== x.all.length) && `${x.behind.length} of ${x.all.length} are behind`, (pcts(t)[0]! < 15 || x.behind.length < 3 || x.all.length < 6 || x.behind.length < x.all.length / 4 || (x.behind.reduce((s, h) => s + (v<number>(h.valueCr) ?? 0), 0) / c.facts.holdings.reduce((s, h) => s + (v<number>(h.valueCr) ?? 0), 0)) * 100 < 15) && 'it is no material part', [...t.matchAll(/([^()]+?) \((-?[\d.]+)% against (-?[\d.]+)%\)/g)].some((q) => !x.behind.some((h) => q[1]!.endsWith(fundName(h.name)) && two(v<number>(c.facts.detail!.holdings[h.id]!.returns.xirr)!) === Number(q[2]) && two(v<number>(c.facts.detail!.holdings[h.id]!.returns.bmXirr)!) === Number(q[3]))) && 'a holding named is not behind by that'];
    },
  },
  'OBS-GAPS': {
    opens: /^The portfolio has gaps in its sources of diversification\./,
    wrong: (t, c, all) => {
      const said = /no direct allocation to ([^.]+)\./.exec(t)?.[1] ?? '', classes: Array<[RegExp, string]> = [[/\bequity\b/, 'Equity'], [/\bdebt\b/, 'Debt'], [/\bcommodities\b/, 'Commodity'], [/\bREITs\b/, 'REITs/InvITs']];
      return [...classes.map(([re, k]) => re.test(said) !== !(share(c, k) > 0) && `${k} is said wrongly`), /entire portfolio is held through mutual funds/.test(t) && c.facts.holdings.some((h) => v<string>(h.product) !== 'MF') && 'it is not all mutual funds', /allocation to [^.]*debt[^.]* is required/.test(t) && all.some((p) => /building a debt reserve/.test(p.text)) && 'another paragraph already advises the debt'];
    },
  },
  'OBS-PRINCIPLE': {
    opens: /^The remedy is fewer funds, each with a distinct role\./,
    wrong: (_t, _c, all) => [!has(all, /^(?:Fund count overstates|Several (?:equity )?funds)/) && 'no finding on duplication stands before it'],
  },
  'OBS-PLAN': {
    opens: /^The adviser's plan (?:addresses the main findings|addresses part of the findings|is a first stage|exits every holding\.)/,
    wrong: (t, c) => {
      if (!c.after) return ['the deck has no plan'];
      // CR-0064 (D475): nothing stays invested after the plan: the paragraph says so and nothing more, and only then
      const nothing = c.after.outcome.after.every((h) => !(h.inclusion.status === 'included' && h.cmv.kind === 'value' && h.cmv.v > 0));
      if (nothing || /exits every holding|Nothing stays invested/.test(t)) return [!(nothing && /^The adviser's plan exits every holding\. It moves [^.]+\.\d\d (?:Cr|L), 100\.00% of the portfolio\. Nothing stays invested; the money is held as cash\.$/.test(t)) && (nothing ? 'nothing stays invested, and the paragraph speaks of findings that stay open' : 'holdings stay invested')];
      const cap = (s: NonNullable<Ctx['after']>['curScope'], n: string): boolean => (s?.amc.breaches ?? []).some((k) => s!.amc.houses.find((h) => h.key === k)?.name === n);
      const names = c.after.curScope!.amc.houses.map((h) => h.name).concat(c.after.postScope!.amc.houses.map((h) => h.name)), left = /\. ([^.]+) above the single-AMC cap/.exec(t)?.[1] ?? '', solved = /brings (.+?) within the single-AMC cap/.exec(t)?.[1] ?? '';
      const known = bookKnown(c.after.outcome.after);
      return [!known.houses && /single-AMC cap/.test(t) && 'the fund houses after the plan are not known', !known.funds && /number of (?:mutual )?funds/.test(t) && 'the number of mutual funds after the plan is not known', names.some((n) => left.includes(n) && !cap(c.after!.postScope, n)) && 'a house said to stay above the cap does not', names.some((n) => solved.includes(n) && (cap(c.after!.postScope, n) || !cap(c.after!.curScope, n))) && 'a house said to be brought within the cap is not',
        /addresses the main/.test(t) && (/leaves open/.test(t) || c.findings.some((f) => ['CIO-A1', 'CIO-A2', 'CIO-A3', 'CIO-A4'].includes(f.testId) && f.severity !== 'positive' && !f.subjects.some((k) => c.facts.holdings.some((h) => (h.fundKey === k || `holding:${h.id}` === k) && c.after!.outcome.changes.some((x) => x.holdingId === h.id && x.after === 0))))) && 'a finding is left open',
        /leaves open/.test(t) !== /We recommend/.test(t) && 'what is left open does not agree with the advice'];
    },
  },
};
/** The combined insight a paragraph is, or null. */
export const claimOf = (text: string): string | null => Object.keys(CLAIMS).find((k) => CLAIMS[k]!.opens.test(unconnected(text))) ?? null;
export function truthFaults(all: readonly Printed[], c: Ctx): string[] {
  return all.flatMap((p) => { const k = claimOf(p.text); return k === null ? [] : CLAIMS[k]!.wrong(unconnected(p.text), c, all).filter((x): x is string => x !== false).map((x) => `${k}: ${x} [${p.text}]`); });
}

/** What the owner's rewrites took out, or never use: the hedge, the pointer, figures of speech, and words of the engine. */
const NOT_SAID: ReadonlyArray<readonly [RegExp, string]> = [
  [/\bwe would\b/i, '"We would"'], [/ See [A-Z]/, 'the pointer "See"'], [/ Refer to [A-Z]/, 'the pointer "Refer to" (CR-0061)'], [/(?:!|\bvery\b|\bclearly the\b|\bobviously\b)/i, 'an emphasis'],
  [/\b(?:do the same job|same job|earns? (?:its|their) place|pull(?:s|ing)? its weight|at a glance|bring it down|let the others? go|on both sides|leans? (?:on|the same)|carries too much|runs more of|sits? ahead|keep pace|kept pace|put to work|money put in)\b/i, 'a figure of speech'],
  [/\b(?:lines?|sleeve|bucket|laggards?|reading|cluster|band|scope|tenor|n\/a|undefined|null|NaN)\b/, 'a word of the engine'], [/[\u2013\u2014]/, 'a dash'], [/\bmust\b|\bshould\b(?! the)/i, 'an order'],
];
const VERB = /We recommend (?:against |first |no change to |not |a (?:higher|lower) |that |weighing|(?:\w+ing)\b)/;
export function registerFaults(text: string): string[] {
  const t = unconnected(text), bad = NOT_SAID.flatMap(([re, what]) => { const m = re.exec(t); return m ? [`${what}: "${m[0]}"`] : []; });
  for (const m of t.matchAll(/We recommend [^.]*/g)) if (!VERB.test(m[0])) bad.push(`a recommendation without its verb: "${m[0].slice(0, 60)}"`);
  if (/^We recommend/.test(t)) bad.push('it opens with the recommendation, not with the finding');
  if ((t.match(/We recommend/g) ?? []).length > 2) bad.push('more than two recommendations');
  if (/(?:^|[.] )[a-z]/.test(t)) bad.push('a sentence starts with a small letter');
  if (/ {2}|\.\.| [.,;]/.test(t)) bad.push('a slip of punctuation');
  return bad.map((b) => `${b} [${text}]`);
}

/** How the paragraph each connective points back to begins. */
const POINTS: Readonly<Record<string, RegExp>> = {
  'OBS-FEES': CLAIMS['OBS-FEES']!.opens, 'OBS-RETURN': CLAIMS['OBS-RETURN']!.opens, 'OBS-PRINCIPLE': CLAIMS['OBS-PRINCIPLE']!.opens, 'CIO-A1': /^Fund count overstates/, 'CIO-A2': /^Several equity funds hold/, 'CIO-A3': /^Several funds perform the same role/,
  'CIO-B4': /^(?:Fund-house|Equity fund management)/, 'CIO-B5': /exceeds the limit for one (?:scheme|holding)|^The portfolio depends on/, 'CIO-B1': /^Exposure to/, overall: /^Limited downside protection/, 'CIO-D1': /underperformed (?:its|their) benchmark/,
};
export function flowFaults(all: readonly Printed[], leads: readonly RegExp[]): string[] {
  const bad: string[] = [], order = Object.values(PARTS) as string[];
  if (all.length === 0) return ['no paragraph is printed'];
  // no later paragraph is a lead that ranks before the first one
  const rank = (t: string): number => { const i = leads.findIndex((re) => re.test(unconnected(t))); return i < 0 ? leads.length : i; };
  const best = Math.min(...all.map((p) => rank(p.text)));
  if (best < leads.length && rank(all[0]!.text) !== best) bad.push(`the page opens with "${all[0]!.text.slice(0, 60)}"`);
  const heads = all.map((p) => p.heading).filter((h, i, a) => h !== null && h !== a[i - 1]);
  if (heads.length !== new Set(heads).size || heads.some((h, i) => i > 0 && order.indexOf(h!) < order.indexOf(heads[i - 1]!))) bad.push(`the parts are ${heads.join(', ')}`);
  const mid = all.find((p) => unconnected(p.text) !== p.text && /^(?:Many|A|The|Several|Fund|Duplication|Different|Limited|Effective|Exposure|All|No|One|Two|Three|Four|Five|Six|Seven|Eight|Nine)\b/.test(p.text.slice(p.text.indexOf(': ') + 2)) && p.text.includes(': '));
  if (mid) bad.push(`a capital after a connective: ${mid.text.slice(0, 90)}`);
  if (all.some((p) => /^The structure points to the reason/.test(p.text)) && !/index outcome|added little/.test(all[0]!.text)) bad.push('duplication is given as the reason for a shortfall');
  all.forEach((p, i) => {
    if (unconnected(p.text) === p.text) return;
    const hit = Object.entries(LINKS).flatMap(([, ls]) => ls!).filter((l) => p.text.startsWith(`${l.say} `));
    if (!all.slice(0, i).some((q) => hit.some((l) => l.after.some((k) => POINTS[k]?.test(unconnected(q.text)))))) bad.push(`it points to nothing before it: ${p.text}`);
  });
  if (new Set(all.map((p) => unconnected(p.text))).size !== all.length) bad.push('a paragraph is printed twice');
  return bad;
}
/** A breach of a stated limit, as the page prints it; kinds.ts LEADS as the page prints them: the fees, a weak category, a breach, the crowding,
 * no cushion. Which of two breaches is larger is tested on their figures (tests/unit/commentary/commentary.test.ts). */
export const BREACH = /^(?:The asset mix is not consistent|Equity exposure (?:exceeds|is below)|Fund-house concentration exceeds|Exposure to .+?\. .*above the limit of|Issuer concentration within the debt exceeds|More than one issuer exceeds)|^[^.]+ exceeds the limit for one (?:scheme|holding|sector)\./;
/** `overlap`: the review finds funds that hold the same shares, and the fund count then goes before a breach. */
export const leadsPrinted = (c: Ctx): readonly RegExp[] => (c.findings.some((f) => f.testId === 'CIO-A2' && f.severity !== 'positive') ? [LEADS_PRINTED[0]!, LEADS_PRINTED[1]!, /^Fund count overstates/, ...LEADS_PRINTED.slice(2)] : LEADS_PRINTED);
const LEADS_PRINTED: readonly RegExp[] = [CLAIMS['OBS-FEES']!.opens, CLAIMS['OBS-SLEEVE']!.opens, BREACH, /^Fund count overstates/, /^Several equity funds hold/, /^Several funds perform the same role/, /^(?:A long tail of small|Many) positions/, /^Limited downside protection/];
