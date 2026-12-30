// Which holdings trade on an exchange, so that a plan buys and sells them in WHOLE units (D487, CR-0070): exchange-traded funds, shares,
// bonds, REITs and InvITs; everything else goes in steps of 0.001 unit (engine/plan-units.ts). Read from the product class the matcher
// gives (resolve-holdings.ts), never from the holding's name alone:
//   EQUITY, BOND    a share or a bond, listed or not: nobody sells a part of one;
//   OTHER           only what the table's rule "REITs and InvITs" names; a deposit, a GIFT City or offshore fund or a loan is none;
//   MF              the matcher gives an ETF as a mutual fund: it has no class of its own. A holding is an ETF where the record of the fund
//                   data it is matched to is one (CR-0021's form rule: never the fund of funds that holds an ETF); without a match, where the
//                   file's own product says ETF and the name says no fund of funds. An ETF only by its name is not known to be one;
//   PMS, AIF, SIF   none, and none without a class. Not known is no: 0.001 unit, as a mutual fund.
// Pure.

import type { Holding } from '../../model/holding.ts';
import rawRules from '../../../../data/refdata/PRODUCT_CLASS_RULES.json' with { type: 'json' };
import { etfForm } from './instrument.ts';
import { normalize } from './normalize.ts';
import { nonMfRule, parseProductClassRules } from './product-class.ts';

// pure: the current page's insights bundle takes this module in with engine/scenario.ts and uses nothing of it, so the call must fall out of it
const RULES = /* @__PURE__ */ parseProductClassRules(rawRules);
/** The table's label of listed trusts, which share the class OTHER with what is not listed. */
export const LISTED_TRUSTS = 'REITs and InvITs';
/** A product that is an ETF and nothing else ("ETF", "Gold ETF", "Exchange Traded Fund"); one that names two kinds of fund says neither. */
const ETF_PRODUCT = /\betfs?\b|\bexchange[\s-]*traded\b/i;
const OTHER_PRODUCT = /\b(?:mutual|index)\s*funds?\b|\bfofs?\b|\bfunds?\s*of\s*funds?\b/i;

/** What the rule reads of a holding. */
export type TradedHolding = Partial<Pick<Holding, 'instrument' | 'product' | 'instrumentName'>>;

export function tradesOnExchange(h: TradedHolding): boolean {
  const ref = h.instrument ?? null, product = h.product ?? '', name = h.instrumentName ?? '';
  switch (ref?.productClass) {
    case 'EQUITY': case 'BOND': case 'ETF': return true;
    case 'OTHER': return nonMfRule(product, RULES, name)?.label === LISTED_TRUSTS;
    case 'MF': {
      const { confidence } = ref!.resolution;
      if (ref!.vendorKey !== undefined && (confidence === 'exact' || confidence === 'pinned')) return etfForm(normalize(ref!.vendorKey));
      return ETF_PRODUCT.test(product) && !OTHER_PRODUCT.test(product) && !normalize(name).includes('fof');
    }
    default: return false;
  }
}
