// The index-fund proxies of the page (W-60; engine/lookthrough/index-proxy.ts proxiesOf, Q-30's default): chosen once from the
// embedded EQUITY_ANALYTICS and MF_PERF blocks, with the analytics block's own as-on date (VINTAGE), for section 3's DIV-08 and
// DIV-09. It reads the page through data/lookthrough-sources.ts, so it is not a pure layer; the view-model gets the result as an
// argument. The proxies rank by the embedded MF_PERF's AUM; an uploaded MF Monitor does not change the choice (a default
// awaiting the owner, as the proxy rule itself is).

import { proxiesOf, type IndexProxy } from '../engine/lookthrough/index-proxy.ts';
import { lookthroughSourcesFrom } from './lookthrough-sources.ts';
import { domBlockText, type BlockText } from './refdata.ts';

const memo = new WeakMap<BlockText, IndexProxy[] | null>();

/** The proxy of every configured index; null when the page carries no equity analytics. Computed once per reader. */
export function pageIndexProxies(text: BlockText = domBlockText): IndexProxy[] | null {
  if (memo.has(text)) return memo.get(text)!;
  const s = lookthroughSourcesFrom({}, text);
  const out = s === null || s.EQUITY_ANALYTICS === null ? null : proxiesOf({
    EQUITY_ANALYTICS: s.EQUITY_ANALYTICS, MF_PERF: s.MF_PERF, STOCK_RET: s.STOCK_RET,
    ...(s.asOn.EQUITY_ANALYTICS ? { asOn: s.asOn.EQUITY_ANALYTICS } : {}),
  });
  memo.set(text, out);
  return out;
}
