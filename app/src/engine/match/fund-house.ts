// CR-0064 (D463): the fund house of a fund a plan buys. The app's fund lists give none. In this order:
//   1. a row of the loaded file of the same scheme (scheme-key.ts), whatever its plan: the house that row names;
//   2. else the house at the beginning of the scheme's name (HOUSE_PREFIXES, the longest that fits), as the loaded file spells that house
//      where it holds another of its funds, else by its name here;
//   3. else, and where two houses are possible: not known, and nothing is said of the houses after the plan (CR-0059).
// A scheme named after an index or a government mandate alone (BHARAT Bond, CPSE ETF, Bharat 22) names no house, and gets none.
// Mutual funds only, and read from the file's mutual fund rows only: the shares of the houses are shares of the mutual funds, and a share, a
// bond or a portfolio service of the same group ("HDFC Bank Ltd.") names no fund house.

import type { Holding } from '../../model/holding.ts';
import { isMutualFundHolding } from '../classify/mutual-fund.ts';
import { amcKey } from './amc.ts';
import { schemeKey, schemeKeyOfName } from './scheme-key.ts';

/** How a scheme's name begins, and the name of its house: made from the names of the fund returns tables, each read by a person. */
export const HOUSE_PREFIXES: ReadonlyArray<readonly [prefix: string, house: string]> = [
  ['360 ONE', '360 ONE'], ['Abakkus', 'Abakkus'], ['Aditya Birla SL', 'Aditya Birla Sun Life'], ['Aditya Birla Sun Life', 'Aditya Birla Sun Life'],
  ['AlphaGrep', 'AlphaGrep'], ['Angel One', 'Angel One'], ['ASK', 'ASK'], ['Axis', 'Axis'], ['Bajaj Finserv', 'Bajaj Finserv'],
  ['Bandhan', 'Bandhan'], ['Bank of India', 'Bank of India'], ['Baroda BNP Paribas', 'Baroda BNP Paribas'], ['Canara Rob', 'Canara Robeco'],
  ['Canara Robeco', 'Canara Robeco'], ['Capitalmind', 'Capitalmind'], ['Carnelian', 'Carnelian'], ['Choice', 'Choice'], ['DSP', 'DSP'],
  ['Edelweiss', 'Edelweiss'], ['Franklin', 'Franklin Templeton'], ['Templeton', 'Franklin Templeton'], ['Groww', 'Groww'], ['HDFC', 'HDFC'],
  ['Helios', 'Helios'], ['HSBC', 'HSBC'], ['ICICI Pru', 'ICICI Prudential'], ['ICICI Prudential', 'ICICI Prudential'], ['Invesco India', 'Invesco'],
  ['ITI', 'ITI'], ['JioBlackRock', 'JioBlackRock'], ['JM', 'JM Financial'], ['Kotak', 'Kotak'], ['Lakshya', 'Lakshya'], ['LIC MF', 'LIC MF'],
  ['LIC Nomura MF', 'LIC MF'], ['Mahindra Manulife', 'Mahindra Manulife'], ['Mirae Asset', 'Mirae Asset'], ['Monarch', 'Monarch'],
  ['Motilal Oswal', 'Motilal Oswal'], ['Navi', 'Navi'], ['Nippon India', 'Nippon India'], ['NJ', 'NJ'], ['Old Bridge', 'Old Bridge'],
  ['Parag Parikh', 'PPFAS (Parag Parikh)'], ['PGIM India', 'PGIM India'], ['Quant', 'Quant'], ['Quantum', 'Quantum'], ['Samco', 'Samco'],
  ['SBI', 'SBI'], ['Shriram', 'Shriram'], ['Sundaram', 'Sundaram'], ['Tata', 'Tata'], ['Taurus', 'Taurus'], ['The Wealth Company', 'The Wealth Company'],
  ['TRUSTMF', 'TRUST MF'], ['Unifi', 'Unifi'], ['Union', 'Union'], ['UTI', 'UTI'], ['WhiteOak Capital', 'WhiteOak Capital'],
  ['WOC', 'WhiteOak Capital'], ['Zerodha', 'Zerodha'],
];

const plain = (s: string): string => s.replace(/\s+/g, ' ').trim().toLowerCase();
let byLength: Array<{ p: string; house: string }> | null = null; // at the first call: nothing runs at the top level, so the current page's bundle holds none of it

/** The house a scheme's name begins with, a whole word at a time ("Quantum" is not "Quant"); null: none. */
export function houseInName(name: string): string | null {
  const s = plain(name);
  byLength ??= HOUSE_PREFIXES.map(([p, house]) => ({ p: plain(p), house })).sort((a, b) => b.p.length - a.p.length);
  return byLength.find((x) => s === x.p || (s.startsWith(x.p) && /[^a-z0-9]/.test(s.charAt(x.p.length))))?.house ?? null;
}

/** `by`: where the house was read: a row of the file that names it, or the scheme's name. */
export type BoughtHouse = { label: string; by: 'file' | 'name' };
type Row = Pick<Holding, 'instrumentName' | 'amcLabel' | 'product'> & { instrument?: Holding['instrument'] };

/** The one label of the rows, the first of them; null when they name none or more than one house. */
function oneOf(rows: readonly Row[]): { label: string | null; several: boolean } {
  const named = rows.filter((r) => amcKey(r.amcLabel) !== ''), several = new Set(named.map((r) => amcKey(r.amcLabel))).size > 1;
  return { label: several ? null : named[0]?.amcLabel ?? null, several };
}

/** The house of a bought mutual fund by its scheme's name; `file`: the rows of the loaded file. Null: not known. */
export function boughtHouse(name: string, file: readonly Row[]): BoughtHouse | null {
  const key = schemeKeyOfName(name), funds = file.filter((r) => isMutualFundHolding(r));
  const same = oneOf(funds.filter((r) => schemeKey(r) === key));
  if (same.label !== null) return { label: same.label, by: 'file' };
  const house = houseInName(name);
  if (same.several || house === null) return null;
  const spelt = oneOf(funds.filter((r) => houseInName(r.instrumentName) === house));
  return spelt.several ? null : { label: spelt.label ?? house, by: 'name' };
}
