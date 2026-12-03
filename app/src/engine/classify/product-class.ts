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
// Differences from the live page (which reads every other text as MF) are in app/src/engine/classify/parity-ledger.json.
// Nothing here is wired to a screen.

import type { ProductClass } from '../../model/ids.ts';
import type { AssetClass } from '../../model/holding.ts';
import { holdingClass, type ProductClassRule } from '../match/product-class.ts';
import { readAssetLabel } from './asset.ts';
import { isCommodityHolding } from './commodity.ts';
import { readDirectEquity } from './direct-equity.ts';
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
  how: 'rule' | 'pms-aif-sif' | 'sovereign-gold' | 'direct-equity' | 'fund-word' | 'not-classified';
  /** Why a product is not classified, or a note on how it was classed. */
  reason?: string;
  assetClass: AssetClass | null;
  assetHow: 'file-label' | 'file-synonym' | 'derived' | 'not-computed';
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

export function classifyProduct(input: ClassifyInput, rules: readonly ProductClassRule[]): ProductReading {
  const product = String(input.product ?? '');
  const name = String(input.name ?? '');
  const category = String(input.category ?? '');
  const hc = holdingClass(product, rules, name);
  const de = readDirectEquity(product, input.isin);
  const commodityText = isCommodityHolding({ assetLabel: input.assetLabel, name, category });

  let productClass: ProductClass | null;
  let label: string;
  let how: ProductReading['how'];
  let reason: string | undefined;
  let lookThrough: ProductReading['lookThrough'] = 'none';
  const ruleLabel = hc.kind === 'other' ? hc.label : null;
  const sovereign = words.sovereignGold;
  const isSovereign = hasWord(product, sovereign.words) || hasWord(name, sovereign.words);
  const unlabelled = (words.unlabelledTypes as Unlabelled[]).find((u) => hasWord(product, u.words) || hasWord(name, u.words));
  const fundWord = hasWord(product, [...words.fundWords.mutualFund, ...words.fundWords.etf]);
  const firstRule = hc.kind === 'other' && /^(GIFT City funds|Offshore funds)$/.test(hc.label);

  if (firstRule && hc.kind === 'other') {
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
  } else {
    ({ productClass, label, how, reason } = {
      productClass: null, label: NOT_CLASSIFIED, how: 'not-classified',
      reason: product.trim() === '' ? 'the product text is blank' : `no rule or fund word matches "${product.trim()}"`,
    });
  }

  // Asset class: the base file's label wins; else only the cases this table can name.
  const fileAsset = readAssetLabel(input.assetLabel ?? null);
  let assetClass: AssetClass | null = fileAsset.assetClass;
  let assetHow: ProductReading['assetHow'] = fileAsset.assetClass ? (fileAsset.how === 'synonym' ? 'file-synonym' : 'file-label') : 'not-computed';
  if (assetClass === null) {
    const byLabel = (words.assetByLabel as Record<string, string>)[ruleLabel ?? label];
    const derived: AssetClass | null = how === 'sovereign-gold' || commodityText ? 'Commodity'
      : how === 'direct-equity' ? 'Equity' : ((byLabel as AssetClass | undefined) ?? null);
    if (derived) { assetClass = derived; assetHow = 'derived'; }
  }

  return {
    productClass, label, how, ...(reason ? { reason } : {}), assetClass, assetHow,
    liquidity: readLiquidity(product, category),
    directEquity: how === 'direct-equity',
    commodity: commodityText || how === 'sovereign-gold',
    lookThrough,
  };
}
