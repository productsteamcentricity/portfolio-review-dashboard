// The review V-209's three hard books of the IPS allocation rows (CR-0027 round 2, D268), synthetic: fictional names unless a
// rule needs a scheme of the reference data. Their known answers are worked by hand in tests/unit/engine/ips-unsplit-hybrid.test.ts;
// tests/parity/ips.parity.test.ts checks the allocation identity on them.

import type { BookRow } from '../fixtures/make-books.ts';
import { bookRow } from './lookthrough.ts';

const CR = 1e7;
let folio = 0;
const row = (name: string, asset: string, product: string, cat: string, cr: number): BookRow => bookRow({ name, asset, product, cat, mv: cr * CR, folio: `UH-${++folio}` });
const base = (): BookRow[] => [row('Aditya Birla SL Large Cap Fund-Reg(G)', 'Equity', 'Mutual Funds', 'Large Cap Fund', 4), row('360 ONE Liquid Fund-Reg(G)', 'Debt', 'Mutual Funds', 'Liquid', 3)];
const BALANCED = 'Sample Balanced Hybrid Fund-Reg(G)';
/** H1a: a hybrid with no split on file and no REIT or commodity; H1b: the same with gold; H2: arbitrage and equity savings;
 * H3: funds of funds filed as Hybrid; H4 (CR-0027 round 3, R2-2): an AIF filed under "Others", in no asset class the IPS rows read. */
export const HARD_BOOKS: Record<'H1a' | 'H1b' | 'H2' | 'H3' | 'H4', BookRow[]> = {
  H1a: [...base(), row(BALANCED, 'Hybrid', 'Mutual Funds', 'Aggressive Hybrid Fund', 3)],
  H1b: [...base(), row(BALANCED, 'Hybrid', 'Mutual Funds', 'Aggressive Hybrid Fund', 3), row('Sovereign Gold Bond 2.50% Series IV 2031', 'Commodity', 'Bonds', 'Gold', 0.5)],
  H2: [...base(), row('Axis Arbitrage Fund-Reg(G)', 'Hybrid', 'Mutual Funds', 'Arbitrage Fund', 2), row('Aditya Birla SL Arbitrage Fund(G)', 'Hybrid', 'Mutual Funds', 'Arbitrage Fund', 1),
    row('Axis Equity Savings Fund-Reg(G)', 'Hybrid', 'Mutual Funds', 'Equity Savings', 1)],
  H3: [...base(), row('Sample Multi Asset Allocation FoF-Reg(G)', 'Hybrid', 'Mutual Funds', 'FoF Domestic', 2), row('Sample Income Plus Arbitrage Active FOF-Reg(G)', 'Hybrid', 'Mutual Funds', 'FoF Domestic', 1)],
  H4: [...base(), row('Sample Private Equity Opportunities Fund', 'Others', 'AIF', 'Category II AIF', 1)],
};
