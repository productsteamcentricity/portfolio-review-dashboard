// CR-0072: what tells one fund from another where a table brings a fund's folios together (Portfolio Holdings, Contributors and Laggards).
// A mutual fund holding is known by its scheme, whatever its plan, option or distributor and however a file writes it (CR-0064, scheme-key.ts);
// every other holding by its own name, so that a service and a fund of one house name stay two, and a share bought in two ways is one. The
// product's label is no part of the key: it is the file's own word, and two distributors write one product in two ways. Pure: no globals.

import type { Holding } from '../../model/holding.ts';
import { isMutualFundHolding } from '../classify/mutual-fund.ts';
import { normaliseLabel } from '../ids.ts';
import { schemeKey } from './scheme-key.ts';

/** The fund a holding is of, as the two tables read it. */
export const fundLineKey = (h: Pick<Holding, 'product' | 'instrumentName'> & { instrument?: Holding['instrument'] }): string =>
  (isMutualFundHolding(h) ? `MF|${schemeKey(h)}` : normaliseLabel(h.instrumentName));
