// Direct equity: is this holding a share held directly (E-16)? Port of the live page's isDirectEquity (index.html,
// 07_engine.js) with the two corrections the capability inventory names:
//   - N-4 / KI-132: the bare substring "sip" (which matched the product "SIP", "Systematic Investment Plan", "Gossip Ltd")
//     is no share word at all: a SIP is a way of buying, not a product (parity ledger PL-1); the other words keep the
//     legacy substring reading;
//   - an ISIN of a share comes first: an INE....01... ISIN (the "01" security type of equity shares) is a share whatever the product text says,
//     unless the product text names a fund, bond or other non-share type.
// LP-16b: the platform's "Unlisted-Direct" counts, as on the live page. The live page then drops a holding the
// shared table classes as non-MF (an unlisted share is not a listed stock); classifyProduct does the same.

import { withShortKinds } from '../match/product-class.ts';

const LEGACY_NOT_A_SHARE = /mutual fund|pms|aif|index fund|^etf$|bond|debenture|ncd|fixed deposit|\bfd\b/;
/** The live exclusions, plus "mf", any ETF or ETFs word, a SIP and a systematic plan (a purchase method of a fund). */
const NOT_A_SHARE = new RegExp(`${LEGACY_NOT_A_SHARE.source}|\\bmfs?\\b|\\betfs?\\b|\\bsips?\\b|systematic`);
/** The legacy pattern without "sip" (N-4, KI-132). */
const SHARE_WORDS = /direct equity|^equity$|^equities$|stock|shares?|listed equity|scrip|unlisted[\s-]*direct|direct[\s-]*unlisted/;
/** An Indian equity-share ISIN: INE, issuer code, "01" security type for equity shares, check digit. */
const EQUITY_ISIN = /^INE[0-9A-Z]{4}01[0-9A-Z]{3}$/;

/** What an ISIN says of the kind of security: "share" for an INE...01 equity-share ISIN (E-16 "ISIN first"), "fund" for an
 * INF ISIN (a default: used only as evidence that a share reading is wrong, never to class a holding), else null. */
export function isinKind(isin: unknown): 'share' | 'fund' | null {
  const v = String(isin ?? '').trim().toUpperCase();
  if (EQUITY_ISIN.test(v)) return 'share';
  if (/^INF[0-9A-Z]{9}$/.test(v)) return 'fund';
  return null;
}

export type DirectEquityReading = { directEquity: boolean; how: 'isin' | 'product-text' | 'no' };

export function readDirectEquity(product: unknown, isin?: string | null): DirectEquityReading {
  const p = withShortKinds(product).toLowerCase(); // KI-599: a fund kind written out is that kind, never a share
  const excluded = NOT_A_SHARE.test(p);
  if (!excluded && isin && EQUITY_ISIN.test(String(isin).trim().toUpperCase())) return { directEquity: true, how: 'isin' };
  if (excluded) return { directEquity: false, how: 'no' };
  return SHARE_WORDS.test(p) ? { directEquity: true, how: 'product-text' } : { directEquity: false, how: 'no' };
}

/** The legacy isDirectEquity exactly (bare "sip"), kept for the parity test only. */
export function legacyDirectEquity(product: unknown): boolean {
  const p = String(product ?? '').toLowerCase();
  if (LEGACY_NOT_A_SHARE.test(p)) return false;
  return /direct equity|^equity$|^equities$|stock|shares?|listed equity|scrip|sip|unlisted[\s-]*direct|direct[\s-]*unlisted/.test(p);
}
