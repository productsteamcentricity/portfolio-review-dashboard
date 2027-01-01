// CR-0071 (D476): what the adviser's plan breaks, in words, once for its three readers: the panel beside the plan (section 6), the sentence on
// Rebalance and Why and on Post-Rebalancing Portfolio Analytics, and the block on the sheet "Portfolio Rebalancing". Each limit that holds
// today and is broken by the plan, each range the plan crosses from one side to the other, each breach the plan takes further, and the closest pair of funds brought closer by five percent or more, with
// the share today, the share after the plan and the limit. The figures are views/plan-limits.ts'; nothing is worked out here. It is stated, never
// advised, and it stops no export. A plan that breaks nothing adds nothing; what could not be judged is said once, on the screen and the sheet.

import type { DisplayUnit, Review } from '../model/review.ts';
import type { ReviewLookthrough } from '../model/lookthrough.ts';
import type { AfterPlan } from './rebalancing-after.ts';
import type { IpsOverrides } from '../engine/ips-profiles.ts';
import { ipsDeviation } from '../engine/ips.ts';
import { schemeName } from '../engine/match/scheme-key.ts';
import type { Paragraph } from '../commentary/rebalancing-analytics.ts';
import { partOf } from '../commentary/plan.ts';
import { checked, companyName, joinList, Said } from '../commentary/say.ts';
import { deckPct } from '../exports/pptx/deck-format.ts';
import { planLimits, type LimitKind, type PlanLimit, type PlanLimits } from './plan-limits.ts';

export const PLAN_BREAKS = {
  title: 'What this plan breaks',
  help: 'The limits this review tests, tested again on the portfolio after the plan. A limit already broken today that the plan takes no further is not listed. The export is not stopped.',
  /** Added to the help where a range is crossed: such a breach may be no further out than today's, and it is listed. */
  helpCrossed: 'A range the plan crosses from one side to the other is listed, however far out.',
  heads: ['Limit on', 'What', 'Today', 'After the plan', 'Limit', 'Result'],
  none: 'No limit that could be judged is broken by this plan.',
  notJudged: 'Not judged after the plan:',
} as const;
const RESULT = { breaks: 'Taken outside by the plan', worse: 'Already broken, further out', closer: 'Closer than any pair today' } as const;
/** A range crossed, by the side it is on today: what happens, as the line and the sentence say it. */
const CROSSED = { up: 'below its lowest limit today, above its highest after the plan', down: 'above its highest limit today, below its lowest after the plan' } as const;
const ON: Readonly<Record<LimitKind, string>> = { class: 'Asset class', house: 'One fund house', scheme: 'One scheme', company: 'One company', sector: 'One sector', issuer: 'One debt issuer', credit: 'Credit quality', pair: 'Closest pair of funds' };
/** The rows of the IPS table in plain words. */
const ROW: Readonly<Record<string, string>> = {
  effEq: 'Equity', effDebt: 'Debt', reit: 'REITs and InvITs', commodity: 'Commodities',
  rtSOV: 'Sovereign debt', rtAAA: 'AAA debt and cash', rtAAp: 'AA+ debt', rtAA: 'Debt rated AA and below', rtBBB: 'Debt rated BBB and below', rtUR: 'Unrated debt',
};
/** What a limit that is not judged is called, by its key. */
const OPEN: Readonly<Record<string, string>> = {
  effEq: 'the ranges of the classes', effDebt: 'the ranges of the classes', reit: 'the ranges of the classes', commodity: 'the ranges of the classes',
  rtSOV: 'the credit quality', rtAAA: 'the credit quality', rtAAp: 'the credit quality', rtAA: 'the credit quality', rtBBB: 'the credit quality', rtUR: 'the credit quality',
  snStock: 'one company', snSector: 'one sector', snIssuer: 'one debt issuer', snScheme: 'one scheme', snAMC: 'one fund house', pair: 'the closest pair of funds',
  profile: 'the ranges of the classes, the credit quality and one company',
};
/** The sentence's id among the paragraphs of its two slides. */
export const BREAKS_ID = 'limits';
/** The clauses of the sentence: with more, the number of the others is said. */
const SAID_MOST = 3;

export type BreakStatus = keyof typeof RESULT | 'crossed';
/** A line as the screen and the sheet print it. `now`, `then`: the two shares, percent; `now` null: it is not held, or has no figure, today. */
export type BreakLine = { key: string; status: BreakStatus; on: string; what: string; now: number | null; then: number; /** Today's largest, where it is another one, and today's closest pair. */ beside: string | null; limit: string; result: string };
export type PlanBreaks = {
  lines: BreakLine[];
  /** The sentence of the two slides; null where nothing breaks or gets worse. */
  said: Paragraph | null;
  /** What could not be judged, with its reasons, in one line; null: every limit was. */
  open: string | null;
};

/** A limit as this file reads it: its verdict is this file's own from `named` on. */
type Limit = Omit<PlanLimit, 'status'>;

const plain = (t: string): string => t.replace(/[\u2013\u2014]/g, () => '-');
const num = (v: number): string => (Number.isInteger(v) ? `${v}%` : deckPct(v));
const least = (l: Limit): boolean => l.min !== null && l.min > 0;
/** "limit 20%", "range 40% to 60%", "at least 90%"; null for the pair. */
function limitWords(l: Limit, show: (v: number) => string = num): string | null {
  if (l.min === null || l.max === null) return null;
  return !least(l) ? `limit ${show(l.max)}` : l.max >= 100 ? `at least ${show(l.min)}` : `range ${show(l.min)} to ${show(l.max)}`;
}
const capital = (t: string): string => t.replace(/^./, (c) => c.toUpperCase());
type Named = Limit & { status: BreakStatus };
/** -1 below the limit, 1 above it, 0 inside: as the count and the IPS table judge a share (engine/ips.ts ipsDeviation). */
const sideOf = (l: Limit, v: number): number => (l.band === null ? 0 : Math.sign(ipsDeviation(v / 100, l.band, 'pct') ?? 0));
const outside = (l: Limit, v: number): boolean => sideOf(l, v) !== 0;
/** Outside a range on one side today and on the other after the plan, the same subject both times (review V-292, F2): the count, which compares
 * only the two distances, has it as worse or as left, and neither says what happens. */
const crossed = (l: Limit): keyof typeof CROSSED | null => (l.now === null || sideOf(l, l.now) * sideOf(l, l.after) >= 0 ? null : sideOf(l, l.now) < 0 ? 'up' : 'down');
/** The count judges the limit on today's largest company, sector or issuer. Where another one becomes the largest, and is itself inside the limit
 * today or not held, it is the plan that takes it outside, and it is said so (review V-292b, F1b); today's largest stays named beside it. */
const named = (l: PlanLimit): Named | null => {
  if (crossed(l)) return { ...l, status: 'crossed' };
  if (l.status === 'left') return null;
  return { ...l, status: l.status === 'worse' && l.was && (l.now === null || !outside(l, l.now)) ? 'breaks' : l.status };
};
const baseOf = (l: Limit, b: PlanLimits['base']): string => (l.kind === 'class' || l.kind === 'scheme' ? partOf(b) : l.kind === 'house' ? 'the mutual fund book' : l.kind === 'issuer' || l.kind === 'credit' ? 'the debt' : b.sharesHeld ? 'the shares held' : 'the equity');
const nameOf = (l: Limit, subject = l.subject): string => plain(l.kind === 'scheme' ? schemeName(subject) : l.kind === 'company' ? companyName(subject) : ROW[l.key] ?? subject);
/** The ranges of Equity and Debt count a hybrid fund by its parts, so their share is not the one of the asset class that the tables print. */
const byParts = (l: Limit, b: PlanLimits['base']): boolean => b.hybrid && (l.key === 'effEq' || l.key === 'effDebt');
const pairName = (fs: readonly [string, string]): string => fs.map((f) => plain(schemeName(f))).join(' and ');

function lineOf(l: Named, b: PlanLimits['base']): BreakLine {
  const pair = l.funds !== undefined, was = l.was;
  return {
    key: l.key, status: l.status, on: ON[l.kind], what: pair ? `${pairName(l.funds!)}, weight in common` : `${nameOf(l)}${byParts(l, b) ? ' (a hybrid fund by its parts)' : ''}, share of ${baseOf(l, b)}`, now: l.now, then: l.after,
    beside: was === undefined ? null : was.funds ? `closest pair today: ${pairName(was.funds)}, ${deckPct(was.pct)}` : `largest today: ${nameOf(l, was.subject)}, ${deckPct(was.pct)}`,
    limit: capital(limitWords(l) ?? 'none'), result: l.status === 'crossed' ? capital(CROSSED[crossed(l)!]) : RESULT[l.status],
  };
}

/** One sentence: how many limits, and for each the share today, the share after the plan and the limit. */
function sentence(ls: readonly Named[], b: PlanLimits['base'], unit: DisplayUnit): Paragraph | null {
  const s = new Said(unit), limits = ls.filter((l) => l.status !== 'closer'), pair = ls.find((l) => l.status === 'closer');
  const count = (k: BreakStatus): number => limits.filter((l) => l.status === k).length, broken = count('breaks'), across = count('crossed'), worse = count('worse'), before = broken + across;
  // Of each exposure, never of the limit: another scheme or fund house may be outside the same limit today (review V-292, F1).
  const many = (n: number): string => `${s.count(n, 'limits')} ${n === 1 ? 'exposure' : 'exposures'}`;
  const first = broken > 0 ? `${many(broken)} outside ${broken === 1 ? 'its limit' : 'their limits'}` : '';
  const sides = across > 0 ? `${broken > 0 ? s.count(across, 'limits') : many(across)} from one side of ${across === 1 ? 'its range' : 'their range'} to the other` : '';
  const second = worse > 0 ? `${before > 0 ? `${s.count(worse, 'limits')} already outside` : `${many(worse)} already outside ${worse === 1 ? 'its limit' : 'their limits'} today`} still further out` : '';
  const lead = limits.length > 0 ? `The plan takes ${joinList([first, sides, second].filter((t) => t !== ''))}:` : 'The plan brings two funds closer together:';
  const noun = (l: Named): string => { const n = nameOf(l); return l.kind === 'house' ? `the fund house ${s.name(n)}` : l.kind === 'scheme' ? s.fund(n) : l.kind === 'sector' ? `the sector ${s.name(n)}` : l.kind === 'issuer' ? `the debt issuer ${s.name(n)}` : s.name(n.replace(/^(?:Sovereign|Unrated|Debt rated)/, (w) => w.toLowerCase())); };
  const clause = (l: Named): string => {
    const limit = limitWords(l, (v) => s.limit(v, 'limit')), from = l.now === null ? 'comes to' : `goes from ${s.pct(l.now, 'share')} to`;
    const side = crossed(l), how = side ? `; ${CROSSED[side]}` : '';
    const was = l.was && outside(l, l.was.pct) ? `; the largest today, ${s.name(nameOf(l, l.was.subject))}, is at ${s.pct(l.was.pct, 'share')}` : '';
    return `${noun(l)} ${from} ${s.pct(l.after, 'share')} of ${baseOf(l, b)} (${limit}${how}${was})`;
  };
  const shown = limits.slice(0, SAID_MOST), rest = limits.length - shown.length;
  const parts = [...shown.map(clause), ...(rest > 0 ? [`${s.count(rest, 'limits')} more`] : [])];
  const pairText = !pair ? '' : `${s.name(pairName(pair.funds!))} have ${s.pct(pair.after, 'overlap')} of their weight in common, ${pair.was ? `against ${s.pct(pair.was.pct, 'overlap')} for the closest pair today` : 'and no two funds are compared today'}`;
  const text = [joinList(parts), shown.some((l) => byParts(l, b)) ? 'a hybrid fund is counted here by its parts' : '', pairText].filter((t) => t !== '').join('; ');
  return ls.length === 0 || checked(`${lead} ${text}.`, s) === null ? null : { id: BREAKS_ID, lead, text: `${text}.` };
}

/** What could not be judged, one reason once. The missing profile alone is a state of the review, which section 2 says, and no news of a plan. */
function openOf(x: PlanLimits): string | null {
  const by = new Map<string, string[]>();
  for (const n of x.notJudged) { const own = by.get(n.why) ?? [], name = OPEN[n.key] ?? n.subject; if (!own.includes(name)) by.set(n.why, [...own, name]); }
  return by.size === 0 ? null : `${PLAN_BREAKS.notJudged} ${[...by].map(([why, names]) => `${joinList(names)} (${plain(why)})`).join('; ')}.`;
}

/** The words of a count; null where the plan breaks nothing and every limit could be judged. */
export function breaksOf(x: PlanLimits | null, unit: DisplayUnit): PlanBreaks | null {
  if (x === null) return null;
  const all = x.limits.map(named).filter((l): l is Named => l !== null), at = (l: Named): number => (l.status === 'breaks' ? 0 : l.status === 'crossed' ? 1 : 2);
  const ls = all.sort((a, b) => at(a) - at(b));
  if (ls.length === 0 && x.notJudged.every((n) => n.key === 'profile')) return null;
  return { lines: ls.map((l) => lineOf(l, x.base)), said: sentence(ls, x.base, unit), open: openOf(x) };
}

export type BreaksInput = { review: Pick<Review, 'holdings' | 'displayUnit'>; lookthrough: ReviewLookthrough | null; /** Null: none chosen. */ ipsProfile: number | null; ipsOverrides: IpsOverrides };
const kept = new WeakMap<AfterPlan, { inp: BreaksInput; out: PlanBreaks | null }>();
/** What the plan breaks, for the screen, the deck and the workbook alike. The last result of a plan is kept: the store makes a new `after` with
 * every change of the plan or of the review. */
export function planBreaks(inp: BreaksInput, after: AfterPlan | null): PlanBreaks | null {
  if (!after) return null;
  const was = kept.get(after);
  if (was && was.inp.review === inp.review && was.inp.lookthrough === inp.lookthrough && was.inp.ipsProfile === inp.ipsProfile && was.inp.ipsOverrides === inp.ipsOverrides) return was.out;
  const out = breaksOf(planLimits({ holdings: inp.review.holdings, records: inp.lookthrough?.holdings ?? null, unit: inp.review.displayUnit, profile: inp.ipsProfile, overrides: inp.ipsOverrides }, after), inp.review.displayUnit);
  kept.set(after, { inp, out });
  return out;
}
