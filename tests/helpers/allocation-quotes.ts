// The reader of the CIO sentences that quote an IPS allocation row (equity, debt, REITs and InvITs, commodities): the
// row's key, the percentage as printed (one decimal) and what the sentence says of the band. Moved here from
// tests/unit/insights/cio-ips-rows.test.ts (CR-0027 round 3) by W-235, so that the current dashboard's test
// (tests/parity/cio-live-ips.test.ts) reads the same forms with the same reader. Test code only.

const KEY: Record<string, string> = { equity: 'effEq', debt: 'effDebt', commodities: 'commodity', 'reits and invits': 'reit' };
const ROW = '(Equity|Debt|Commodities|REITs and InvITs|equity|debt|commodities)';
export type Quote = { key: string; pct: number | null; side: 'above' | 'below' | 'none' | 'inside' };
/** The allocation quotes of one sentence (null when it quotes no allocation row). */
export function quoteOf(s: string): Quote | null {
  const side = (rest: string): Quote['side'] => (/above the top/.test(rest) ? 'above' : /below the bottom|short of the bottom/.test(rest) ? 'below'
    : /allows none/.test(rest) ? 'none' : 'inside');
  const k = (w: string): string => KEY[w.toLowerCase()]!;
  let m = s.match(new RegExp(`^${ROW} (?:is|are) (\\d+\\.\\d)%(.*)$`));
  if (m && /^[A-Z]/.test(m[1]!)) return { key: k(m[1]!), pct: Number(m[2]), side: side(m[3]!) };
  m = s.match(new RegExp(`^At (\\d+\\.\\d)% of the portfolio, ${ROW} (?:is|are) (.*)$`));
  if (m) return { key: k(m[2]!), pct: Number(m[1]), side: side(m[3]!) };
  m = s.match(new RegExp(`^The portfolio holds (\\d+\\.\\d)% in ${ROW}, (.*)$`));
  if (m) return { key: k(m[2]!), pct: Number(m[1]), side: side(m[3]!) };
  m = s.match(new RegExp(`; ${ROW}, at (\\d+\\.\\d)%, is on the (?:top|bottom) edge`));
  if (m) return { key: k(m[1]!), pct: Number(m[2]), side: 'inside' };
  m = s.match(new RegExp(`the nearest to an edge is ${ROW} at (\\d+\\.\\d)%`));
  if (m) return { key: k(m[1]!), pct: Number(m[2]), side: 'inside' };
  m = s.match(new RegExp(`, ${ROW} coming closest at (\\d+\\.\\d)%`));
  if (m) return { key: k(m[1]!), pct: Number(m[2]), side: 'inside' };
  m = s.match(new RegExp(`with no ${ROW} at all, the portfolio is .* short of the bottom of the`));
  if (m) return { key: k(m[1]!), pct: 0, side: 'below' };
  m = s.match(new RegExp(`^With no ${ROW} at all, the portfolio is .* short of the bottom of the`));
  if (m) return { key: k(m[1]!), pct: 0, side: 'below' };
  return null;
}
