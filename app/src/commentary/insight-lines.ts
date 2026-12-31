// CR-0041: the insight line under a slide's title, in the deck. The screen's lines (views/insights.ts) repeat the figures their own table
// prints; in the deck the Review Snapshot already states those shares, so the slide's line says what they mean and states none again.
// The rules and the order of choice are the screen's.

import type { AmcVM } from '../views/overlap-vm.ts';
import type { EquityVM } from '../views/lookthrough-vm.ts';
import type { Figure, OverviewVM } from '../views/overview-vm.ts';
import type { AmcConcentration } from '../model/lookthrough.ts';
import { amcInsight, assetInsight, className, equityInsight, NOT_A_CLASS, type InsightMode } from '../views/insights.ts';
import { count } from '../insights/language/format.ts';
import { joinList } from './say.ts';

const num = (f: Figure): number => (f.value.kind === 'value' ? f.value.v : 0);
const caps = (t: string): string => t.replace(/ Cap$/, ' caps').toLowerCase();
const HALF = 50;

/** CR-0068: where what is not classified is the largest part, no class leads the portfolio: the classes are ranked without it. */
function unclassifiedLead(pct: number, classes: readonly string[]): string {
  const [first, second] = classes;
  if (first === undefined) return 'the portfolio is not classified by asset class.';
  if (pct < HALF) return `a part of the portfolio is not classified; ${first} is the largest class${second === undefined ? '' : ` and ${second} the next`}.`;
  return `${Number(pct.toFixed(2)) > HALF ? 'more than half' : 'half'} of the portfolio is not classified; ${second === undefined ? `the rest is ${first}` : `${first} is the largest class`}.`;
}

/** C-08: what the portfolio leans on, and what leads inside the equity. */
export function deckAssetInsight(overview: Pick<OverviewVM, 'charts'>, equity: Pick<EquityVM, 'marketCap' | 'shares'> | null, profile: string | null): string | null {
  if (assetInsight(overview, equity, profile) === null) return null;
  const ranked = [...overview.charts.asset.slices].sort((a, b) => num(b.pct) - num(a.pct));
  const top = className(ranked[0]!.category), next = ranked[1] ? className(ranked[1].category) : null;
  const lead = top === NOT_A_CLASS ? unclassifiedLead(num(ranked[0]!.pct), ranked.slice(1).map((r) => className(r.category)))
    : num(ranked[0]!.pct) >= HALF
    ? `the portfolio leans on ${top}${next === null ? ' alone' : `; ${next} is ${next === NOT_A_CLASS ? 'next' : 'the next largest class'}`}.`
    : `no asset class holds half of the portfolio; ${top} is the largest${next === null ? '' : ` and ${next} the next`}.`;
  // CR-0076 (D527): the sizes are compared on the shares alone; the cash of arbitrage funds is a part of the equity look-through and no size
  const all = ((equity?.shares ?? equity)?.marketCap.rows ?? []).filter((r) => r.pct.value.kind === 'value').sort((a, b) => num(b.pct) - num(a.pct));
  const inside = all.length === 0 || num(all[0]!.pct) <= 0 ? ''
    : num(all[0]!.pct) >= HALF ? ` Within the equity, ${caps(all[0]!.label)} outweigh all other sizes together.` : ` Within the equity, ${caps(all[0]!.label)} are the largest ${equity?.shares ? 'size' : 'part'} but hold less than half.`;
  return (profile === null ? lead.charAt(0).toUpperCase() + lead.slice(1) : `Reviewed against the ${profile} risk profile, ${lead}`) + inside;
}

/** C-11: how the other houses stand (the Snapshot and the Observations name the ones above the cap). A book with holdings that name no house keeps the screen's sentence. `newMoney`: false beside a plan that adds to one of them (CR-0047). */
export function deckAmcInsight(amc: Pick<AmcConcentration, 'notGiven' | 'capPct'>, vm: AmcVM, mode: InsightMode, newMoney = true): string | null {
  const own = amcInsight(amc, vm, mode);
  if (own === null || vm.rows.some((r) => r.kind === 'not-given')) return own;
  const houses = vm.rows.filter((r) => r.kind === 'house'), above = houses.filter((h) => h.capStatus === 'above');
  if (above.length === 0) return `No fund house is above the ${vm.cap.text} cap for one house.`;
  const one = above.length === 1;
  const rest = houses.length - above.length;
  if (rest === 0) return newMoney ? 'Every fund house held is over the cap, so only a new house would spread the money.' : 'Every fund house held is over the cap.';
  const sum = above.reduce((t, h) => t + num(h.pct), 0);
  const lead = `${joinList(above.map((h) => h.name))} ${one ? 'is' : 'are each'} above the cap${sum > HALF ? ` and ${one ? 'runs' : 'together run'} more than all other fund houses combined` : ''}`;
  return `${lead}; ${rest === 1 ? 'the other house is' : `the other ${count(rest)} are each`} inside the cap.${mode === 'RB' ? ` New money placed with other houses would bring ${one ? 'it' : 'them'} down without a forced exit.` : ''}`;
}

/** C-15: how far the largest ranked sector stands above the next. */
export function deckEquityInsight(vm: Pick<EquityVM, 'sectors' | 'topTen' | 'topThreeLabel'>, firstSector: string | null): string | null {
  if (equityInsight(vm, firstSector) === null || firstSector === null) return null;
  const rows = vm.sectors.rows.filter((r) => r.kind !== 'total' && vm.topThreeLabel.includes(r.label) && r.pct.value.kind === 'value');
  const first = rows.find((r) => r.key === `lt.equity.sectors.${firstSector}`);
  if (!first) return null;
  const next = rows.filter((r) => r !== first).sort((a, b) => num(b.pct) - num(a.pct))[0];
  if (!next || num(next.pct) <= 0) return `${first.label} is the largest sector.`;
  const twice = num(first.pct) >= 2 * num(next.pct);
  return `${first.label} is the largest sector, ${twice ? 'at least twice the weight of' : 'ahead of'} ${next.label}, the next.`;
}
