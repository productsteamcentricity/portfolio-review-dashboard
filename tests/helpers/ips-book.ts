// W-180: the book of the IPS controls and slide tests (tests/unit/views/ips-controls.test.ts has its hand-worked figures).
// Invented names, except schemes of the public reference data that a rule needs (a large-cap fund, a hybrid fund, a liquid
// fund).

import { bookRow } from './lookthrough.ts';

export const HYBRID = 'Aditya Birla SL Aggressive Hybrid Fund(G)';
const row = (name: string, asset: string, cr: number, o: Record<string, unknown> = {}) => bookRow({ name, asset, mv: cr * 1e7, client: 'Vela Client One', ...o } as never);
export const IPS_BOOK = [
  row('Aditya Birla SL Large Cap Fund-Reg(G)', 'Equity', 3, { amc: 'Aditya', cat: 'Large Cap Fund', folio: 'I1' }),
  row('Vela Global Opportunities Fund', 'Equity', 1, { amc: 'Vela', cat: 'Thematic Fund', folio: 'I2' }),
  row('Vela Unlisted Tech Pvt Ltd', 'Equity', 0.6, { product: 'Unlisted Shares', cat: 'Unlisted Shares', folio: 'I3' }),
  row('Vela Pre-IPO Fund Units', 'Equity', 0.4, { product: 'AIF', cat: 'Unlisted', folio: 'I4' }),
  row(HYBRID, 'Hybrid', 1, { amc: 'Aditya', cat: 'Aggressive Hybrid Fund', folio: 'I5' }),
  row('360 ONE Liquid Fund-Reg(G)', 'Debt', 2.5, { amc: '360', cat: 'Liquid', folio: 'I6' }),
  row('Vela Office REIT', 'REITs/InvITs', 0.5, { product: 'REITs', cat: 'REIT', folio: 'I7' }),
  row('Sovereign Gold Bond 2.50% Series IV 2031', 'Commodity', 1, { product: 'Bonds', cat: 'Gold', folio: 'I8' }),
];
