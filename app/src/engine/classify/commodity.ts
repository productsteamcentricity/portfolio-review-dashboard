// Commodity: gold, silver and other precious-metal products (E-17, as-is): the live page's isCommodity. A holding is a
// commodity when its asset class is Commodity, or its name or category says gold, silver, bullion, commodity or
// precious metal. A sovereign gold bond is a commodity too (owner ruling) and is excluded from look-through by design.

import { nameForMetal } from './line-words.ts';

export const COMMODITY_WORDS = /\b(gold|silver|bullion|commodit(?:y|ies)|precious\s*metals?)\b/;

// The live rule reads the name and the category; the product text is read here too (W-27: a product "Gold" or
// "Silver ETF" with a name that does not say so is a commodity all the same). The name of a company's bond or share says
// nothing of metal (CR-0040, line-words.ts).
export function isCommodityHolding(h: { assetLabel?: string | null; name?: string | null; category?: string | null; product?: string | null }): boolean {
  const a = String(h.assetLabel ?? '').toLowerCase();
  if (a === 'commodity' || a === 'commodities') return true;
  return COMMODITY_WORDS.test(`${h.product ?? ''} ${nameForMetal(h.name, h.product)} ${h.category ?? ''}`.toLowerCase());
}
