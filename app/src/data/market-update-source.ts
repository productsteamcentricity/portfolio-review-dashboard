// The month's Market Update slides embedded in the page (W-171; data/refdata/MARKET_UPDATE.json as the refdata-MARKET_UPDATE
// block), checked once per reader by views/market-update.ts readMarketData. It reads the page, so it is not a pure layer:
// section 8 and the deck's input (ui/store.ts deckInputsOf) take the result as an argument.

import { readMarketData, type MarketData } from '../views/market-update.ts';
import { domBlockText, readBlock, type BlockText } from './refdata.ts';

export type PageMarket = { data: MarketData } | { why: string } | null;

const memo = new WeakMap<BlockText, PageMarket>();

/** The built-in slides, why the block cannot be used, or null when the page carries none. */
export function pageMarketUpdate(text: BlockText = domBlockText): PageMarket {
  if (memo.has(text)) return memo.get(text)!;
  const out = readMarketData(readBlock('MARKET_UPDATE', text));
  memo.set(text, out);
  return out;
}
