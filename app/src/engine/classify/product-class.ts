// The classifier for every holding (E-15, E-16, E-17, E-18; KI-051; contracts I-29, I-40): product class, asset class
// and liquidity, from data tables, with "Other, not classified" named when nothing matches. It reads the shared
// product-class table (data/refdata/PRODUCT_CLASS_RULES.json, through engine/match/product-class.ts, unchanged) so the
// live page and this module apply the same rules, and adds only what that table cannot say, in tables/product-words.json.
//
// Order (the live page's productClass, then the additions):
//   1. a shared rule marked beforePmsAifSif (GIFT City, offshore);   2. PMS, AIF, SIF in the product text;
//   3. a sovereign gold bond (a commodity, no look-through by design);  4. any other shared rule;
//   5. a directly held share (EQUITY);   6. a product type named but without an owner label: not classified, reason given;
//   7. a fund word in the product text (mutual fund, ETF, FoF, ELSS...): MF;   8. otherwise: Other, not classified.
// W-27 adds a check before all of that: the product text, the ISIN and the instrument name each say what KIND of
// holding it is (a fund, a share, a bond, a gold bond). If two of them disagree the holding is "Other, not classified",
// with a reason naming both readings: a confident wrong asset class is worse than none (precedence below).
//   Precedence, step by step (source: LIVE = the live page's rule, DOC = documented decision, DEFAULT = this module's
//   own default awaiting the owner):
//     1 agreement check over product text, ISIN, name (DEFAULT; the live page reads the name only for LP-16b rules);
//     2 shared rule marked beforePmsAifSif (LIVE);  3 PMS/AIF/SIF text (LIVE);  4 gold bond words (DEFAULT, owner ruling
//     that an SGB is a commodity: DOC);  5 other shared rule (LIVE);  6 direct equity: share text (LIVE, "sip" removed:
//     N-4/KI-132) or an INE...01 ISIN (DOC E-16 "ISIN first");  7 product type without an owner label (DEFAULT);
//     8 fund word in the product text (DEFAULT);  9 SIP text: a fund only if the name says a fund (DEFAULT);
//    10 otherwise not classified.
//
// W-30 narrows step 1. The check compares the three readings, but a name's words are IGNORED where a stronger source has
// already settled the kind (table in the code below, SETTLED_BY). A fixed deposit and a REIT/InvIT now carry a kind too.
// Differences from the live page (which reads every other text as MF) are in app/src/engine/classify/parity-ledger.json.
// Nothing here is wired to a screen.

import type { ProductClass } from '../../model/ids.ts';
import type { AssetClass } from '../../model/holding.ts';
import { holdingClass, type ProductClassRule } from '../match/product-class.ts';
import { readAssetLabel } from './asset.ts';
import { isCommodityHolding } from './commodity.ts';
import { isinKind, readDirectEquity } from './direct-equity.ts';
import { readLiquidity, type LiquidityReading } from './liquidity-rules.ts';
import words from './tables/product-words.json' with { type: 'json' };

export const NOT_CLASSIFIED = 'Other, not classified';

export type ClassifyInput = {
  product: string | null;
  /** The instrument name. */
  name?: string | null;
  category?: string | null;
  /** "Asset Name" of the base file as given. */
  assetLabel?: string | null;
  isin?: string | null;
};

export type ProductReading = {
  /** null when the product is not classified. */
  productClass: ProductClass | null;
  /** The shared rule's label, a fund class name, or NOT_CLASSIFIED. */
  label: string;
  how: 'rule' | 'pms-aif-sif' | 'sovereign-gold' | 'direct-equity' | 'fund-word' | 'not-classified' | 'conflict';
  /** Why a product is not classified, or a note on how it was classed. */
  reason?: string;
  assetClass: AssetClass | null;
  assetHow: 'file-label' | 'file-synonym' | 'derived' | 'not-computed';
  /** 'file': the base file's own label. 'default': filled in here, a DEFAULT AWAITING THE OWNER (a screen shows it as such).
   * null: no asset class (not computed). */
  assetSource: 'file' | 'default' | null;
  /** Why no asset class was derived, when the file gave none and none could be named. */
  assetReason?: string;
  /** Set only when the commodity flag is true while the asset class is not Commodity (PL-10). */
  commodityReason?: string;
  liquidity: LiquidityReading;
  directEquity: boolean;
  commodity: boolean;
  /** none: the class has no look-through; excluded-by-design: a sovereign gold bond; normal: a fund is looked through. */
  lookThrough: 'normal' | 'none' | 'excluded-by-design';
};

type Unlabelled = { label: string; words: string[]; reason: string };

/** Whole-word test of a word list over a text (letter case ignored; spaces in a word match any run of spaces or hyphens). */
function hasWord(text: string, list: readonly string[]): boolean {
  const alt = list.map((w) => w.toLowerCase().replace(/[^a-z0-9\s-]/g, '').replace(/[\s-]+/g, '[\\s-]*')).join('|');
  return new RegExp(`(^|[^a-z0-9])(${alt})(?![a-z0-9])`, 'i').test(text);
}

type Kind = 'fund' | 'share' | 'bond' | 'deposit' | 'reit';
type Reading = { source: 'product text' | 'ISIN' | 'name'; value: string; kinds: Set<Kind>; gold: boolean };
const KIND_TEXT: Record<Kind, string> = { fund: 'a fund', share: 'a directly held share', bond: 'a bond or debenture', deposit: 'a fixed deposit', reit: 'a REIT or InvIT' };

/** W-30: when the name's words are ignored by the agreement check. Row, rule, where it comes from.
 *   ISIN kind        product text            name                       name words (fund, bond, gold bond)      source
 *   -----------------------------------------------------------------------------------------------------------------------------
 *   any              PMS, AIF or SIF         any                        ignored                                  LIVE (the live page reads the product only; "Delta Bond Opportunities Portfolio" is PMS)
 *   INE...01 share   a share word            any                        ignored                                  DOC (E-16 "ISIN first") with the product agreeing
 *   INE...01 share   no kind ("Holdings")    company-style (Ltd...)     ignored                                  DEFAULT awaiting the owner
 *   none (blank)     a share word            company-style (Ltd...)     ignored                                  DEFAULT awaiting the owner
 *   anything else: product, ISIN and name must agree, or the holding is "Other, not classified" with both readings (DEFAULT).
 * A company-style name ends in Ltd, Limited, Pvt Ltd, Private Limited, Plc, Inc, Corp, Corporation or Co. (DEFAULT awaiting the owner). */
export const COMPANY_NAME = /(^|[^a-z0-9])(ltd|limited|plc|inc|corp|corporation|co)\.?\s*$/i;
const describe = (r: Reading): string => [...r.kinds].map((k) => (k === 'bond' && r.gold ? 'a gold bond' : KIND_TEXT[k])).join(' and ');

/** Two readings disagree when each names a kind and they differ on fund or not, share against bond, or one is a gold bond. */
function disagree(a: Reading, b: Reading): boolean {
  if (a.kinds.size === 0 || b.kinds.size === 0) return false;
  if (a.kinds.has('fund') !== b.kinds.has('fund')) return true;
  if (![...a.kinds].some((k) => b.kinds.has(k))) return true;
  return a.kinds.has('bond') && b.kinds.has('bond') && a.gold !== b.gold;
}

export function classifyProduct(input: ClassifyInput, rules: readonly ProductClassRule[]): ProductReading {
  const product = String(input.product ?? '');
  const name = String(input.name ?? '');
  const category = String(input.category ?? '');
  const hc = holdingClass(product, rules, name);
  const de = readDirectEquity(product, input.isin);
  const deText = readDirectEquity(product);
  const commodityText = isCommodityHolding({ assetLabel: input.assetLabel, name, category, product });

  let productClass: ProductClass | null;
  let label: string;
  let how: ProductReading['how'];
  let reason: string | undefined;
  let lookThrough: ProductReading['lookThrough'] = 'none';
  const ruleLabel = hc.kind === 'other' ? hc.label : null;
  const sovereign = words.sovereignGold;
  const goldInProduct = hasWord(product, sovereign.words);
  const goldInNameRaw = hasWord(name, sovereign.words);
  const fundList = [...words.fundWords.mutualFund, ...words.fundWords.etf];
  const fundWord = hasWord(product, fundList);
  const nameFund = hasWord(name, fundList);
  const firstRule = hc.kind === 'other' && /^(GIFT City funds|Offshore funds)$/.test(hc.label);

  // 1. What each source says of the kind of holding.
  const pk = new Set<Kind>();
  if ((hc.kind === 'fund' && hc.productClass !== 'MF') || fundWord || firstRule || (hc.kind === 'other' && /^(GIFT City funds|Offshore funds)$/.test(hc.label))) pk.add('fund');
  if (hc.kind === 'other' && hc.productClass === 'BOND') pk.add('bond');
  if ((hc.kind === 'other' && hc.productClass === 'EQUITY') || deText.directEquity) pk.add('share');
  if (goldInProduct) pk.add('bond');
  if (hc.kind === 'other' && hc.label === 'Fixed deposits') pk.add('deposit');
  if (hc.kind === 'other' && hc.label === 'REITs and InvITs') pk.add('reit');
  const ik = new Set<Kind>();
  const ikind = isinKind(input.isin);
  if (ikind !== null) ik.add(ikind);
  // Where do the name's words count? (table SETTLED_BY above)
  const pmsAifSif = hc.kind === 'fund' && hc.productClass !== 'MF';
  const companyName = COMPANY_NAME.test(name.trim());
  const productShare = pk.size === 1 && pk.has('share');
  const shareIsin = ikind === 'share';
  const noIsin = String(input.isin ?? '').trim() === '';
  const nameSettled = pmsAifSif
    || (productShare && shareIsin)
    || (pk.size === 0 && shareIsin && companyName);
  // Round 2: with no ISIN a company-style suffix settles BOND and GOLD words only. Fund words (the fund list plus "plan",
  // "mutual", "AMC", "asset management") still clash: "Liquid Fund Software Ltd" (a company) cannot be told from "Liquid Fund -
  // Alpha Asset Management Co. Ltd." (a fund house's scheme) by text, so both are "not classified". DEFAULT awaiting the owner.
  const bondSettled = nameSettled || (productShare && noIsin && companyName);
  const fundishExtra = productShare && noIsin && companyName && hasWord(name, ['plan', 'plans', 'mutual', 'amc', 'asset management']);
  const goldInName = goldInNameRaw && !bondSettled;
  const isSovereign = goldInProduct || goldInName;
  const unlabelled = (words.unlabelledTypes as Unlabelled[]).find((u) => hasWord(product, u.words) || (!bondSettled && hasWord(name, u.words)));
  const nk = new Set<Kind>();
  if (!nameSettled && (nameFund || fundishExtra)) nk.add('fund');
  // A fixed deposit or a REIT is compared with a name for a fund only (a bond word in its name is not a clash).
  if (!bondSettled && (hasWord(name, words.nameWords.bond) || goldInName) && !pk.has('deposit') && !pk.has('reit')) nk.add('bond');
  const readings: Reading[] = [
    { source: 'product text', value: product.trim(), kinds: pk, gold: goldInProduct },
    { source: 'ISIN', value: String(input.isin ?? '').trim(), kinds: ik, gold: false },
    { source: 'name', value: name.trim(), kinds: nk, gold: goldInName },
  ];
  let clash: string | null = null;
  const self = readings[0];
  if (self && self.kinds.has('fund') && self.kinds.has('share')) clash = `the product text "${self.value}" reads as both a fund and a directly held share`;
  for (let i = 0; clash === null && i < readings.length; i++) {
    for (let j = i + 1; clash === null && j < readings.length; j++) {
      const a = readings[i]; const b = readings[j];
      if (a && b && disagree(a, b)) clash = `the ${a.source} "${a.value}" reads as ${describe(a)}, but the ${b.source} "${b.value}" reads as ${describe(b)}`;
    }
  }

  if (clash !== null) {
    ({ productClass, label, how, reason } = { productClass: null, label: NOT_CLASSIFIED, how: 'conflict', reason: `conflicting readings, no class given: ${clash}` });
  } else if (firstRule && hc.kind === 'other') {
    ({ productClass, label, how } = { productClass: hc.productClass, label: hc.label, how: 'rule' });
  } else if (hc.kind === 'fund' && hc.productClass !== 'MF') {
    ({ productClass, label, how } = { productClass: hc.productClass, label: hc.productClass, how: 'pms-aif-sif' });
    lookThrough = 'normal';
  } else if (isSovereign) {
    ({ productClass, label, how, lookThrough } = { productClass: 'OTHER', label: sovereign.label, how: 'sovereign-gold', lookThrough: 'excluded-by-design' });
    reason = sovereign.note;
  } else if (hc.kind === 'other') {
    ({ productClass, label, how } = { productClass: hc.productClass, label: hc.label, how: 'rule' });
  } else if (de.directEquity) {
    ({ productClass, label, how } = { productClass: 'EQUITY', label: 'Direct equity', how: 'direct-equity' });
    reason = de.how === 'isin' ? 'equity-share ISIN' : 'product text';
  } else if (unlabelled) {
    ({ productClass, label, how, reason } = { productClass: null, label: NOT_CLASSIFIED, how: 'not-classified', reason: `${unlabelled.label}: ${unlabelled.reason}` });
  } else if (fundWord) {
    ({ productClass, label, how } = { productClass: 'MF', label: 'MF', how: 'fund-word' });
    lookThrough = 'normal';
  } else if (hasWord(product, words.sipWords.words)) {
    if (nameFund) {
      ({ productClass, label, how, reason } = { productClass: 'MF', label: 'MF', how: 'fund-word', reason: 'a SIP is a way of buying; the instrument name says a fund' });
      lookThrough = 'normal';
    } else {
      ({ productClass, label, how, reason } = { productClass: null, label: NOT_CLASSIFIED, how: 'not-classified', reason: `"${product.trim()}" is a way of buying, not a product type, and the instrument name gives no fund word` });
    }
  } else {
    ({ productClass, label, how, reason } = {
      productClass: null, label: NOT_CLASSIFIED, how: 'not-classified',
      reason: product.trim() === '' ? 'the product text is blank' : `no rule or fund word matches "${product.trim()}"`,
    });
  }

  // Asset class: the base file's label wins. Otherwise only the cases this table names, each a DEFAULT AWAITING THE
  // OWNER (assetSource 'default'): never from text when the readings clash, and never "Commodity" from a gold word for
  // a share or a bond (a company named "Gold Fields" is a share).
  const fileAsset = readAssetLabel(input.assetLabel ?? null);
  let assetClass: AssetClass | null = fileAsset.assetClass;
  let assetHow: ProductReading['assetHow'] = fileAsset.assetClass ? (fileAsset.how === 'synonym' ? 'file-synonym' : 'file-label') : 'not-computed';
  let assetSource: ProductReading['assetSource'] = fileAsset.assetClass ? 'file' : null;
  let assetReason: string | undefined;
  if (assetClass === null) {
    const byLabel = (words.assetByLabel as Record<string, string>)[ruleLabel ?? label];
    const derived: AssetClass | null = how === 'sovereign-gold' || (commodityText && productClass === 'MF') ? 'Commodity'
      : how === 'direct-equity' ? 'Equity' : ((byLabel as AssetClass | undefined) ?? null);
    if (derived && how !== 'conflict') { assetClass = derived; assetHow = 'derived'; assetSource = 'default'; }
    else assetReason = how === 'conflict' ? 'the readings of the product text, ISIN and name disagree' : ruleLabel === 'P2P lending' ? 'P2P lending takes its asset class (Debt) from the base file (MOD-04, 26 Nov 2026)' : 'the base file gives none and no default names one';
  }
  // The commodity flag follows the asset class, with ONE documented exception (PL-10): it is also true for a sovereign gold
  // bond (owner ruling, excluded from look-through by design) and for a fund the live name/category rule flags, whatever
  // the base file's asset class says. Then commodityReason says so. Never a flag on a share or a not-classified holding.
  let commodity = assetClass === 'Commodity';
  let commodityReason: string | undefined;
  if (!commodity && how === 'sovereign-gold') {
    commodity = true;
    commodityReason = `a sovereign gold bond is a commodity (owner ruling) although the asset class is ${assetClass ?? 'not given'}`;
  } else if (!commodity && how !== 'conflict' && productClass === 'MF' && commodityText) {
    commodity = true;
    commodityReason = `the live rule flags this fund as a commodity (gold or silver in its name or category) although the asset class is ${assetClass ?? 'not given'}`;
  }

  return {
    productClass, label, how, ...(reason ? { reason } : {}), assetClass, assetHow, assetSource, ...(assetReason ? { assetReason } : {}),
    liquidity: readLiquidity(product, category),
    directEquity: how === 'direct-equity',
    commodity, ...(commodityReason ? { commodityReason } : {}),
    lookThrough,
  };
}
