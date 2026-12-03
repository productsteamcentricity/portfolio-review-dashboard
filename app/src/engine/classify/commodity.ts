// Commodity: gold, silver and other precious-metal products (E-17, as-is): the live page's isCommodity. A holding is a
// commodity when its asset class is Commodity, or its name or category says gold, silver, bullion, commodity or
// precious metal. A sovereign gold bond is a commodity too (owner ruling) and is excluded from look-through by design.

export const COMMODITY_WORDS = /\b(gold|silver|bullion|commodit(?:y|ies)|precious\s*metals?)\b/;

export function isCommodityHolding(h: { assetLabel?: string | null; name?: string | null; category?: string | null }): boolean {
  const a = String(h.assetLabel ?? '').toLowerCase();
  if (a === 'commodity' || a === 'commodities') return true;
  return COMMODITY_WORDS.test(`${h.name ?? ''} ${h.category ?? ''}`.toLowerCase());
}
