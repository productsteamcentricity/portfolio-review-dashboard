// "Portfolio at a glance" (W-185 addition; the Moderator's request of 17 Dec 2026 after the W-184 comparison): the live
// page's "Current Portfolio" observations (index.html, computeReview, 07_engine.js "1a" to "1d": CP.assetAllocation,
// productAllocation, amcAllocation, liquidity), with their thresholds, order, wording and two-decimal figures, over the
// figures of the new build the caller passes (views/glance-vm.ts). Pure.
//
// As the SWOT (observations/swot.ts; the Moderator's decision D211): facts show in both modes; a clause that proposes an
// action shows With Rebalancing only (`ro` null, or the fact part alone); no long dash; a missing input silences the
// sentence. A sentence that an observation card already states is dropped, the card kept: `dupOf` names the rule whose
// card states it (CON-01: a fund house above the cap; CON-03: a single product structure), and the caller drops the sentence
// when that card is shown. "in the base file" reads "given" (a program word on a slide). CR-0037 (the owner's brief): the risk
// profile is the one the analyst chose, never one worded from the equity share.

import { houseShareText } from '../config/fund-house-cap.ts';
import { pct2, type SwotSentence } from './swot.ts';

export type GlanceHeading = 'asset' | 'product' | 'amc' | 'liquidity';
export const GLANCE_HEADINGS: readonly GlanceHeading[] = ['asset', 'product', 'amc', 'liquidity'];
/** The live page's headings (11_app_ui.js renderObs). */
export const GLANCE_TITLE: Readonly<Record<GlanceHeading, string>> = {
  asset: 'Based on Asset Allocation', product: 'Based on Product Allocation', amc: 'Based on AMC Allocation', liquidity: 'Based on Liquidity',
};
export const GLANCE_BLOCK = 'Portfolio at a glance';
/** The live AMC_NOT_GIVEN. */
export const AMC_NOT_GIVEN = 'AMC not given';

export type GlanceSentence = SwotSentence & { dupOf?: string };
export type GlanceResult = Record<GlanceHeading, GlanceSentence[]>;

export type GlanceBook = {
  /** The risk profile the analyst chose for the review; null: the sentence names none (CR-0037). */
  profile: string | null;
  /** Each asset class present, in the allocation's order, with its share, percent. */
  assets: readonly { k: string; pct: number }[];
  /** Each product with its market value (Crore), in first appearance; and the total. */
  products: readonly { k: string; cmv: number }[];
  totalCmv: number;
  /** The equity look-through's market caps, in their order; null without one, and where only the cash of arbitrage funds is left of it. */
  mcap: readonly { k: string; pct: number }[] | null;
  /** CR-0076, only where arbitrage funds are held: the share of their cash beside those sizes, percent, and the sizes on the shares alone,
   * which the words on the mix read (D527). */
  mcapBeside?: { cash: number; onShares: readonly { k: string; pct: number }[] };
  /** The debt look-through: the averages (null when not computed) and the share in sovereign / AAA / A1+ ratings; null without one. */
  debt: null | { ytm: number | null; modDur: number | null; highGradePct: number };
  /** The fund-house shares of the mutual-fund book with the cap; null when the cap is not tested (a client's or an adviser's book). */
  amc: null | {
    capPct: number;
    /** Largest first, as the engine orders them. */
    houses: readonly { name: string; pct: number; breach: boolean }[];
    notGiven: null | { count: number; pct: number; capSafe: boolean | null };
  };
  /** The liquidity lines with their shares, percent; null when not known. */
  liquidity: readonly { k: string; pct: number }[] | null;
};

const fact = (id: string, text: string, dupOf?: string): GlanceSentence => ({ id, ro: text, rb: text, ...(dupOf ? { dupOf } : {}) });

export function glanceOf(b: GlanceBook): GlanceResult {
  const out: GlanceResult = { asset: [], product: [], amc: [], liquidity: [] };
  const total = b.totalCmv;
  if (!(total > 0)) return out;

  // a. Asset allocation
  const mix = b.assets.map((a) => `${pct2(a.pct)} ${a.k.toLowerCase()}`).join(', ');
  let mcapPart = '';
  if (b.mcap) {
    const own = b.mcapBeside?.onShares ?? b.mcap, cash = b.mcapBeside ? [`${pct2(b.mcapBeside.cash)} cash of arbitrage funds`] : [];
    const of = (k: string): number => own.find((m) => m.k === k)?.pct ?? 0;
    const lg = of('Large Cap'), mdsm = of('Mid Cap') + of('Small Cap');
    const skew = lg >= 60 ? ', a large-cap-led construction' : mdsm >= 55 ? ', a mid/small-cap tilt' : ', broadly spread across market caps';
    mcapPart = `. Within the equity sleeve, market-cap allocation is distributed as: ${[...b.mcap.map((m) => `${pct2(m.pct)} ${m.k.toLowerCase().replace(' cap', '-cap')}`), ...cash].join(', ')}${skew}`;
  }
  out.asset.push(fact('A1', b.profile === null ? `The overall portfolio holds ${mix}${mcapPart}.` : `The overall portfolio is reviewed against the ${b.profile} risk profile, with ${mix}${mcapPart}.`));
  const debtShare = b.assets.find((a) => a.k === 'Debt')?.pct ?? 0;
  if (b.debt && debtShare >= 5) {
    const parts: string[] = [];
    if (b.debt.ytm !== null) parts.push(`an average yield to maturity of ${pct2(b.debt.ytm)}`);
    if (b.debt.modDur !== null) parts.push(`a modified duration of ${b.debt.modDur.toFixed(2)} years`);
    if (parts.length) {
      const hq = b.debt.highGradePct >= 50 ? `, with ${pct2(b.debt.highGradePct)} in sovereign / AAA-equivalent paper, keeping credit and interest-rate risk well contained` : '';
      out.asset.push(fact('A2', `The debt book carries ${parts.join(' and ')}${hq}.`));
    }
  }

  // b. Product allocation
  const prods = b.products.slice().sort((x, y) => y.cmv - x.cmv);
  if (prods.length) {
    out.product.push(fact('B1', `By product, the portfolio is invested ${prods.map((p) => `${pct2(p.cmv / total * 100)} ${p.k}`).join(', ')}.`));
    const top = prods[0]!.cmv / total * 100;
    if (top >= 85) {
      out.product.push(fact('B2', `The book is ${top >= 99.5 ? 'entirely' : `predominantly (${pct2(top)})`} in ${prods[0]!.k.toLowerCase()}.`, 'CON-03'));
      out.product.push({ id: 'B3', ro: null, rb: 'Selective PMS and AIF strategies, from Centricity\'s focused list, would broaden the product mix.' });
    }
  }

  // c. AMC allocation (the cap is tested on the family only: no sentence on another scope's book)
  const amc = b.amc;
  if (amc) {
    const cap = `${amc.capPct}%`;
    const ng = amc.notGiven && amc.notGiven.count > 0 ? amc.notGiven : null;
    const many = !!ng && ng.count > 1;
    const ngSay = ng ? `${AMC_NOT_GIVEN}: ${ng.count} mutual-fund holding${many ? 's' : ''} (${pct2(ng.pct)} of the mutual-fund book) ${many ? 'have' : 'has'} no AMC given and ${many ? 'are' : 'is'} counted in no fund house's share.` : '';
    const breaches = amc.houses.filter((h) => h.breach);
    if (breaches.length) {
      out.amc.push(fact('C1', `${breaches.map((x) => `${x.name} (${houseShareText(x.pct, amc.capPct)})`).join(' and ')} breach${breaches.length > 1 ? '' : 'es'} Centricity's ${cap} per-AMC cap of the mutual-fund book.`, 'CON-01'));
      if (ng) out.amc.push(fact('C1b', ngSay));
      const dest = amc.houses.filter((h) => !h.breach && h.pct > 0 && h.name.trim() !== '').slice(0, 3).map((h) => h.name);
      if (dest.length) {
        out.amc.push({ id: 'C2', ro: null, rb: `Trimming ${breaches.map((x) => x.name).join(' and ')} back toward the ${cap} cap and redeploying into other quality houses already held (${dest.join(', ')}) would reduce house-level concentration without disturbing the asset mix.` });
      }
    } else if (amc.houses.length && !ng) {
      out.amc.push(fact('C3', `No single fund house exceeds Centricity's ${cap} per-AMC cap (largest is ${amc.houses[0]!.name} at ${pct2(amc.houses[0]!.pct)}), indicating well-diversified AMC exposure across the mutual-fund book.`));
    } else if (amc.houses.length && ng) {
      const named = amc.houses.reduce((s, h) => s + h.pct, 0);
      out.amc.push(fact('C4', `No named fund house exceeds Centricity's ${cap} per-AMC cap (largest is ${amc.houses[0]!.name} at ${pct2(amc.houses[0]!.pct)}). The named houses cover ${pct2(named)} of the mutual-fund book and ${pct2(ng.pct)} (${ng.count} holding${many ? 's' : ''}) has no AMC given. ${
        ng.capSafe ? 'Even if all of it belonged to the largest house, that house would stay within the cap, so AMC exposure across the mutual-fund book is well diversified.'
          : 'AMC diversification cannot be confirmed until those holdings carry an AMC.'}`));
    } else if (ng) {
      out.amc.push(fact('C5', `${many ? `None of the ${ng.count} mutual-fund holdings has an AMC` : 'The only mutual-fund holding has no AMC'} given (${AMC_NOT_GIVEN}, ${pct2(ng.pct)} of the mutual-fund book), so concentration by fund house cannot be assessed against Centricity's ${cap} per-AMC cap.`));
    }
  }

  // d. Liquidity
  const liq = b.liquidity && b.liquidity.length ? b.liquidity : null;
  if (liq) {
    const tot = liq.reduce((s, p) => s + p.pct, 0);
    const closed = liq.filter((p) => /clos/i.test(p.k)).reduce((s, p) => s + p.pct, 0);
    const open = tot ? Math.max(0, tot - closed) : 0;
    out.liquidity.push(fact('D1', `Liquidity-wise, ${pct2(open)} of the portfolio is in open-ended / readily liquid structures and ${pct2(closed)} in close-ended or structured / locked-in instruments${liq.length > 2 ? ` (split: ${liq.map((p) => `${p.k} ${pct2(p.pct)}`).join(', ')})` : ''}.`));
  }
  return out;
}

export type GlanceShown = { sections: Record<GlanceHeading, string[]>; keptForRb: number; dropped: Array<{ id: string; ruleId: string }> };

/** What one mode shows: the sentences, the proposals kept for With Rebalancing (Review Only), and the sentences dropped because
 * the shown card of `dupOf` states them. */
export function glanceShown(r: GlanceResult, mode: 'RO' | 'RB', shownRules: ReadonlySet<string>): GlanceShown {
  const dropped: GlanceShown['dropped'] = [];
  let kept = 0;
  const sections = {} as Record<GlanceHeading, string[]>;
  for (const h of GLANCE_HEADINGS) {
    sections[h] = [];
    for (const s of r[h]) {
      if (s.dupOf && shownRules.has(s.dupOf)) { dropped.push({ id: s.id, ruleId: s.dupOf }); continue; }
      if (mode === 'RB') { sections[h].push(s.rb); continue; }
      if (s.ro !== s.rb) kept++;
      if (s.ro !== null) sections[h].push(s.ro);
    }
  }
  return { sections, keptForRb: kept, dropped };
}
