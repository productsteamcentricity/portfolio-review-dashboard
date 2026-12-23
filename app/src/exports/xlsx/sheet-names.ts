// Excel sheet names (KI-021): at most 31 characters, none of [ ] : * ? / \, not blank, not starting or ending with
// an apostrophe, not the reserved name "History", and unique ignoring letter case.

import { cleanText } from './xml.ts';

export const MAX_SHEET_NAME = 31;
const FORBIDDEN = /[[\]:*?/\\]/g;

/** The sheets of the overview workbook, in order (architecture §14 numbers 1, 2, 3, 5, 5a, 5b, 6, 7, 8, 9, 12, 13, 19, 20), and Fund
 * Houses after Overlap (W-114: not a §14 sheet; D8, the Moderator's decision under the owner's delegation of 10 Dec 2026). */
export const SHEETS = {
  readMe: 'Read Me and Controls',
  sources: 'Source Register',
  holdings: 'Holdings (as loaded)',
  overview: 'Portfolio Overview',
  clients: 'Client Allocation',
  distributors: 'Distributor Allocation',
  // W-89 (E-86): architecture §14 sheet 6, written only when the observations are passed.
  observations: 'Observations',
  // CR-0020 (W-205 round 3): the two CIO pages, right after Observations, written only when the input carries them.
  cioPage1: 'Portfolio Observations',
  cioPage2: 'Funds Doing the Same Job',
  // W-211: the four supporting CIO pages, right after the two, written only when the input carries them
  cioQuality: 'Fund Quality and Risk',
  cioCost: 'Cost Efficiency',
  cioDebt: 'Debt Portfolio',
  cioAlternates: 'PMS and AIF',
  // W-232: the four stage-3 CIO pages, right after the four, written only when the input carries them
  cioLookthrough: 'Economic Look-through',
  cioLiquidity: 'Liquidity and Cash Flow',
  cioPoints: 'Discussion Points',
  cioMethodology: 'Data and Methodology',
  // M4c (A32): architecture §14 sheets 7, 8, 9, written only when the look-through is passed.
  equityAnalytics: 'Equity Analytics',
  debtAnalytics: 'Debt Analytics',
  overlap: 'Overlap',
  // W-114: the fund houses of section 2, written only when the look-through is passed, right after Overlap. Not a sheet of
  // architecture §14: the Moderator's decision D8 under the owner's delegation of 10 Dec 2026 (he can overturn it), a values
  // sheet in place of §14's SUMIFS block on Portfolio Overview.
  fundHouses: 'Fund Houses',
  // M3b (NB-02): architecture §14 sheet 12, written only when the performance tables are passed.
  performance: 'Performance',
  // M3a returns (NB-03): architecture §14 sheet 13, written only when a transactions (IRR) file is accepted.
  fundIrr: 'Fund IRR',
  // W-191: the proposed funds' tables, after Portfolio Rebalancing, in a With Rebalancing workbook whose plan proposes a fund only.
  proposedFunds: 'Proposed Funds',
  audit: 'Audit Log',
  manifest: '_manifest',
} as const;

/**
 * The client holdings sheets' names (E-80; KI-021): each client's title, sanitised, unique ignoring letter case among
 * themselves and against every name in SHEETS (written or not), so a client called "Audit Log" gets "Audit Log (2)".
 */
export function clientSheetNames(titles: readonly string[]): string[] {
  const reserved = Object.values(SHEETS);
  return uniqueSheetNames([...reserved, ...titles]).slice(reserved.length);
}

/** True when Excel accepts the name as it is. */
export function isValidSheetName(name: string): boolean {
  return name.length >= 1 && name.length <= MAX_SHEET_NAME && !/[[\]:*?/\\]/.test(name) && name.trim() !== ''
    && !name.startsWith("'") && !name.endsWith("'") && name.toLowerCase() !== 'history' && cleanText(name) === name
    && !/[\u0000-\u001F]/.test(name);
}

/** A name Excel accepts: forbidden characters become spaces, then trimmed and cut to 31 characters. */
export function sanitizeSheetName(raw: string): string {
  let s = cleanText(raw).replace(/[\u0000-\u001F]/g, ' ').replace(FORBIDDEN, ' ').replace(/\s+/g, ' ').trim();
  s = s.replace(/^'+|'+$/g, '').trim();
  if (s.length > MAX_SHEET_NAME) s = s.slice(0, MAX_SHEET_NAME).replace(/'+$/, '').trim();
  if (s === '') s = 'Sheet';
  if (s.toLowerCase() === 'history') s = 'History (sheet)';
  return s;
}

/** Sanitised names, made unique ignoring letter case by a " (n)" suffix that keeps the 31-character limit. */
export function uniqueSheetNames(raws: readonly string[]): string[] {
  const used = new Set<string>();
  return raws.map((raw) => {
    const base = sanitizeSheetName(raw);
    let name = base;
    for (let n = 2; used.has(name.toLowerCase()); n++) {
      const suffix = ` (${n})`;
      name = `${base.slice(0, MAX_SHEET_NAME - suffix.length).replace(/'+$/, '').trimEnd()}${suffix}`;
    }
    used.add(name.toLowerCase());
    return name;
  });
}

/** Throws unless every name is valid and the names are unique ignoring letter case. */
export function assertSheetNames(names: readonly string[]): void {
  const seen = new Set<string>();
  for (const n of names) {
    if (!isValidSheetName(n)) throw new Error(`workbook: invalid sheet name ${JSON.stringify(n)}`);
    const k = n.toLowerCase();
    if (seen.has(k)) throw new Error(`workbook: duplicate sheet name ${JSON.stringify(n)} (letter case ignored)`);
    seen.add(k);
  }
}
