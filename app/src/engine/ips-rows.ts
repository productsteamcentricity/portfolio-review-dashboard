// The IPS table's rows without their bands (CR-0025): the section, sub-type, particulars, the actual's key and its unit of
// each of the 28 rows, in the live page's order (11_app_ui.js IPS_ROWS), and the band reader. The bands of each profile live
// in one data file, data/owner/model-portfolios.json (engine/ips-profiles.ts reads it); this module imports nothing, so the
// profile loader and engine/ips.ts both read it without a cycle.

export type IpsKey =
  | 'effEq' | 'effDebt' | 'reit' | 'commodity' | 'listedOfEq' | 'unlistedOfEq' | 'lgCap' | 'mdCap' | 'smCap' | 'dirUnlisted'
  | 'fundUnlisted' | 'intlEq' | 'rtSOV' | 'rtAAA' | 'rtAAp' | 'rtAA' | 'rtBBB' | 'rtUR' | 'modDur' | 'snIssuer' | 'snSector'
  | 'snStock' | 'snScheme' | 'snAMC' | 'closedEnded' | 'reEstate' | 'cashEq' | 'portCost';
export type IpsUnit = 'pct' | 'yrs' | 'bps';

/** [section, sub-type, particulars, the actual's key, its unit]. */
export type IpsRowShape = readonly [string | null, string | null, string, IpsKey, IpsUnit];

export const IPS_ROW_SHAPES: readonly IpsRowShape[] = [
  ['Asset Class', 'Asset Type', 'Equity', 'effEq', 'pct'],
  [null, null, 'Debt', 'effDebt', 'pct'],
  [null, null, 'REITs/ INVITs', 'reit', 'pct'],
  [null, null, 'Commodities (Gold & Others)', 'commodity', 'pct'],
  ['Equity', 'Investment Type', 'Listed Equity', 'listedOfEq', 'pct'],
  [null, null, 'Unlisted Equity', 'unlistedOfEq', 'pct'],
  [null, 'Listed Market Cap', 'Large Cap', 'lgCap', 'pct'],
  [null, null, 'Mid Cap', 'mdCap', 'pct'],
  [null, null, 'Small Cap', 'smCap', 'pct'],
  [null, 'Unlisted', 'Direct Unlisted investment', 'dirUnlisted', 'pct'],
  [null, null, 'Unlisted investment through funds', 'fundUnlisted', 'pct'],
  [null, 'Global', 'International Equity', 'intlEq', 'pct'],
  ['Debt', 'Credit Rating', 'Sovereign', 'rtSOV', 'pct'],
  [null, null, 'AAA & Equivalent (AAA, A1+, Cash & Equivalents)', 'rtAAA', 'pct'],
  [null, null, 'AA+', 'rtAAp', 'pct'],
  [null, null, 'AA & below', 'rtAA', 'pct'],
  [null, null, 'BBB & below', 'rtBBB', 'pct'],
  [null, null, 'Structured & High yield debt (Unrated)', 'rtUR', 'pct'],
  [null, 'Interest Rate Risk', 'Modified duration (years)', 'modDur', 'yrs'],
  ['Across Portfolio', 'Concentration Risk', 'Single Issuer (in debt)', 'snIssuer', 'pct'],
  [null, null, 'Single Sector exposure ( in Equity allocation )', 'snSector', 'pct'],
  [null, null, 'Single Stock exposure (across the equity portfolio)', 'snStock', 'pct'],
  [null, null, 'Single Scheme exposure', 'snScheme', 'pct'],
  [null, null, 'Single AMC exposure', 'snAMC', 'pct'],
  [null, null, 'Closed Ended Investements (Closed Ended Funds, MLDs, FMPs)', 'closedEnded', 'pct'],
  [null, 'Other Risk', 'Instruments in Underlying Real Estate Investments (Fund)', 'reEstate', 'pct'],
  [null, null, 'Cash & Cash Equivalent', 'cashEq', 'pct'],
  [null, 'Portfolio Cost', 'Portfolio Cost', 'portCost', 'bps'],
];

export const IPS_KEYS: readonly IpsKey[] = IPS_ROW_SHAPES.map((r) => r[3]);

/** The live parseIpsRangeNew: a band in the unit shown (percent number, bps or years). */
export function parseIpsRange(str: string): { min: number; max: number } | null {
  const s = String(str).trim();
  if (!s || s === '--') return null;
  const mb = s.match(/Max\s+(\d+)\s*bps/i); if (mb) return { min: 0, max: +mb[1]! };
  const mp = s.match(/^(\d+(?:\.\d+)?)-(\d+(?:\.\d+)?)%$/); if (mp) return { min: +mp[1]!, max: +mp[2]! };
  const mz = s.match(/^(\d+(?:\.\d+)?)%$/); if (mz) return { min: 0, max: +mz[1]! };
  const my = s.match(/^(\d+(?:\.\d+)?)-(\d+(?:\.\d+)?)$/); if (my) return { min: +my[1]!, max: +my[2]! };
  return null;
}

/** A band as the table writes it, from its bounds in the row's unit: "40-60%", "0%" (a nil band), "0-3" (years),
 * "Max 75 bps" (the cost ceiling has no floor). parseIpsRange reads it back to the same bounds. */
export function ipsBandText(min: number, max: number, unit: IpsUnit): string {
  const n = (x: number): string => String(Number(x.toFixed(4)));
  if (unit === 'bps') return `Max ${Math.round(max)} bps`;
  if (unit === 'yrs') return `${n(min)}-${n(max)}`;
  return min === 0 && max === 0 ? '0%' : `${n(min)}-${n(max)}%`;
}

/** The unit's word beside an input (the adjust panel). */
export const UNIT_WORD: Record<IpsUnit, string> = { pct: '%', yrs: 'years', bps: 'bps' };
