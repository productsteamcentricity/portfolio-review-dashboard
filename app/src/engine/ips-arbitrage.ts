// CR-0076 (D494, D528): the IPS actuals of the new dashboard where arbitrage funds are held. engine/ips.ts is the current page's
// computation too and is not changed; this says what the new dashboard feeds it. Pure.
//
// The five rows on a size, a sector or a stock (IPS_SHARES_ROWS) are measured on the shares alone, without the cash of the arbitrage funds
// (block.ts sharesOf): the share the equity analytics prints / (100 less that cash). A limit is a judgment on the shares held, and the
// table's own first rows count the whole fund as debt, so its cash is no part of the equity these rows describe. Counted in their base it
// would put a book with no share at all 70 points under a limit for large caps, and read mid caps of 71% of the shares as 40%. Where nothing
// but that cash is left the rows have no figure and give the reason: never 0%, never a distance.
//
// The largest issuer and the ratings read the scope's debt block, in which an arbitrage fund counts by its debt part (D494).
//
// The other rows stay as the owner ruled them on 22 Dec 2026 ("Count as debt", "Whole fund as debt"). The allocation rows and the average
// duration do not read the parts at all (each holding's own record; the averages as held). The cash row does: the equity analytics' "Others"
// and the debt analytics' cash, so it is worked out on the two blocks as held, which the scope keeps beside (ArbitrageParts.asHeld).

import { ipsActuals, type IpsActual, type IpsInput, type IpsKey } from './ips.ts';
import { sharesOf } from './lookthrough/block.ts';

/** The rows measured on the shares alone where arbitrage funds are held. */
export const IPS_SHARES_ROWS: readonly IpsKey[] = ['lgCap', 'mdCap', 'smCap', 'snSector', 'snStock'];

/** The actuals of the IPS rows, by row: engine/ips.ts ipsActuals; where an arbitrage fund is split, IPS_SHARES_ROWS on the shares alone and
 * the cash row on the blocks as held. */
export function ipsActualsOf(inp: IpsInput): Record<IpsKey, IpsActual> {
  const { family } = inp, parts = family?.arbitrage;
  if (!family || !parts) return ipsActuals(inp);
  const equity = sharesOf(family), out = ipsActuals({ ...inp, family: { ...family, equity } });
  if (parts.asHeld) out.cashEq = ipsActuals({ ...inp, family: { ...family, ...parts.asHeld } }).cashEq;
  if (parts.sharesAlone && equity.exposure.kind === 'missing') {
    const why = equity.exposure.reason.replace('of the scope', 'of the portfolio');
    for (const k of IPS_SHARES_ROWS) out[k] = { v: null, why };
  }
  return out;
}
