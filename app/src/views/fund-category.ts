// CR-0064 (D477): one category of mutual fund, one name, whatever spelling the file or the fund list gives it: a held fund's category is the
// portfolio file's text, a bought fund's the list's, and "Large and Mid Cap Fund" and "Large & Mid Cap" are one category. Joined on the risk
// category (engine/mf-analysis.ts resolveRRCat, the one alias table), and printed as the lists spell it. A category the risk table does not
// hold (debt, hybrid) is joined where only case, "and" or "&", hyphens, spaces or the word "Fund" differ. Nothing else is taken as the same:
// "Balanced Advantage" and "Dynamic Asset Allocation" are two categories of the lists.

import { resolveRRCat } from '../engine/mf-analysis.ts';
import { categoryName } from '../insights/language/format.ts';
import { deckSpelling } from '../exports/pptx/client-table.ts';
import { plainText } from './format.ts';

/** The categories of the fund lists that the risk table does not hold, as the lists spell them. */
export const LISTED_CATEGORIES: readonly string[] = ['Global', 'Overnight Fund', 'Liquid', 'Ultra Short Duration', 'Low Duration', 'Money Market', 'Short Duration',
  'Banking and PSU Fund', 'Corporate Bond', 'Dynamic Bond', 'Floating Rate', 'Short & Mid Term', 'Medium Duration', 'Medium to Long Duration', 'Long Duration', 'Credit Risk Fund',
  'Gilt Fund with 10 year constan', 'Debt', 'Debt Oriented', 'Equity Oriented', 'Arbitrage Fund', 'Equity Savings', 'Conservative Hybrid Fund', 'Balanced Advantage',
  'Dynamic Asset Allocation', 'Multi Asset Allocation', 'Aggressive Hybrid Fund', 'Hybrid', 'Gold', 'Silver', 'Solution Oriented - Childrens', 'Solution Oriented,ETFs,FOFs'];

const keyOf = (t: string): string => t.toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
/** "Sector / Thematic", "Sectoral & Thematic": the two words alone, in any order. */
const SECTOR = /^(?:sector(?:al|s)?|thematic|themes?)(?: (?:and |or )?(?:sector(?:al|s)?|thematic|themes?))*$/;
let listed: Map<string, string> | null = null;

/** The name of a mutual fund's category; '' for none. */
export function fundCategory(label: string): string {
  const t = deckSpelling(plainText(label)).trim().replace(/([a-z])\d+$/, '$1'); // "Debt Oriented34" of the list: a footnote mark kept with the name
  if (t === '') return '';
  const name = categoryName(t), key = keyOf(name);
  const risk = resolveRRCat(t, {}) ?? resolveRRCat(name.replace(/\s+and\s+/gi, ' & '), {}) ?? (SECTOR.test(key) ? 'Thematic/Sectoral' : /^elss\b/.test(key) ? 'ELSS' : null);
  if (risk !== null) return risk;
  listed ??= new Map(LISTED_CATEGORIES.map((c) => [keyOf(categoryName(c)), categoryName(c)]));
  return listed.get(key) ?? name;
}
