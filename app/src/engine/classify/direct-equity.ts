// Direct equity: is this holding a share held directly (E-16)? Port of the live page's isDirectEquity (index.html,
// 07_engine.js) with the two corrections the capability inventory names:
//   - N-4: the bare substring "sip" (which matched "Systematic Investment Plan SIP", "Gossip Ltd") is the whole word
//     "sip"/"sips" here; the other words keep the legacy substring reading (parity ledger PL-1);
//   - an ISIN of a share comes first: an INE....01... ISIN (the "01" security type of equity shares) is a share whatever the product text says,
//     unless the product text names a fund, bond or other non-share type.
// LP-16b: the platform's "Unlisted-Direct" counts, as on the live page. The live page then drops a holding the
// shared table classes as non-MF (an unlisted share is not a listed stock); classifyProduct does the same.

const NOT_A_SHARE = /mutual fund|pms|aif|index fund|^etf$|bond|debenture|ncd|fixed deposit|\bfd\b/;
/** The legacy pattern with "sip" as a whole word (N-4). */
const SHARE_WORDS = /direct equity|^equity$|^equities$|stock|shares?|listed equity|scrip|\bsips?\b|unlisted[\s-]*direct|direct[\s-]*unlisted/;
/** An Indian equity-share ISIN: INE, issuer code, "01" security type for equity shares, check digit. */
const EQUITY_ISIN = /^INE[0-9A-Z]{4}01[0-9A-Z]{3}$/;

export type DirectEquityReading = { directEquity: boolean; how: 'isin' | 'product-text' | 'no' };

export function readDirectEquity(product: unknown, isin?: string | null): DirectEquityReading {
  const p = String(product ?? '').toLowerCase();
  const excluded = NOT_A_SHARE.test(p);
  if (!excluded && isin && EQUITY_ISIN.test(String(isin).trim().toUpperCase())) return { directEquity: true, how: 'isin' };
  if (excluded) return { directEquity: false, how: 'no' };
  return SHARE_WORDS.test(p) ? { directEquity: true, how: 'product-text' } : { directEquity: false, how: 'no' };
}

/** The legacy isDirectEquity exactly (bare "sip"), kept for the parity test only. */
export function legacyDirectEquity(product: unknown): boolean {
  const p = String(product ?? '').toLowerCase();
  if (NOT_A_SHARE.test(p)) return false;
  return /direct equity|^equity$|^equities$|stock|shares?|listed equity|scrip|sip|unlisted[\s-]*direct|direct[\s-]*unlisted/.test(p);
}
