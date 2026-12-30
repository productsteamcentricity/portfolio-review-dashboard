// CR-0076 (D494): the IPS actuals of the new dashboard where arbitrage funds are held. engine/ips.ts is the current page's computation
// too and is not changed; this says what the new dashboard feeds it. Pure.
//
// The rows that quote the make-up of the equity and the debt analytics (large, mid and small cap; the largest sector, stock and issuer;
// the ratings) read the scope's blocks, in which an arbitrage fund counts by its two parts, so that a deck gives one large-cap share, not
// two. The line of cash is never the largest sector or stock: engine/ips.ts ranks the itemised lines alone.
//
// The other rows stay as the owner ruled them on 22 Dec 2026 ("Count as debt", "Whole fund as debt"). The allocation rows and the average
// duration do not read the parts at all (each holding's own record; the averages as held). The cash row does: the equity analytics' "Others"
// and the debt analytics' cash, so it is worked out on the two blocks as held, which the scope keeps beside (ArbitrageParts.asHeld).

import { ipsActuals, type IpsActual, type IpsInput, type IpsKey } from './ips.ts';

/** The actuals of the IPS rows, by row: engine/ips.ts ipsActuals, the cash row on the blocks as held where an arbitrage fund is split. */
export function ipsActualsOf(inp: IpsInput): Record<IpsKey, IpsActual> {
  const actuals = ipsActuals(inp);
  const asHeld = inp.family?.arbitrage?.asHeld;
  if (!inp.family || !asHeld) return actuals;
  return { ...actuals, cashEq: ipsActuals({ ...inp, family: { ...inp.family, ...asHeld } }).cashEq };
}
