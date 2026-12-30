// L6 RebalancingScenario: the analyst's manual rebalancing plan as data (BR-16.3, U-35; architecture :164). Types only.
//
// The owner's ruling 29 (11 Dec 2026): a MANUAL worksheet "like what happens in the current live dashboard": the
// analyst chooses which holdings to redeem and which funds to add. There is no rule, no suggestion and no automatic
// choice here, and no tax or exit-load figure. engine/scenario.ts applies a plan to the holdings of a review.
//
// Units (the Moderator's decision under the owner's delegation of 10 Dec 2026, he can overturn it; D68): every amount
// of a plan is an INTEGER number of paise (1 Crore = 1,000,000,000 paise) and every percent an INTEGER number of basis
// points (33.33 % = 3333), so that every split adds up exactly. The engine converts a holding's market value to paise
// once, as Math.round(Crore x 1e9).
//
// A row is keyed by holding ids (stable for one base file), never by a name or a vendor key.

import type { AssetClass, Holding } from './holding.ts';
import type { ClientId, HoldingId, Id, ProductClass } from './ids.ts';

export type ScenarioRowId = Id<'scenario-row'>;

/** The five actions, the live page's words (REBAL_ACTIONS). */
export type ScenarioAction = 'Exit' | 'Retain' | 'Partial Rebalance' | 'New Addition' | 'Top-Up';

/** Money: a whole number of paise. */
export type Paise = number;
/** A percent: a whole number of basis points (10000 = 100 %). */
export type BasisPoints = number;

/** What the analyst typed: an amount or a percent, whichever he typed last. The typed one is the truth; the other is derived for display.
 * What a percent is of: a sale or a Top-Up, of the value of the row's holdings; a proposed fund, of the money the row releases; a New
 * Addition, of the portfolio of the client it names (CR-0070). */
export type Quantity = { basis: 'amount'; paise: Paise } | { basis: 'pct'; bp: BasisPoints };

/** The fund lists an addition can come from (W-131 builds the list). */
export type FundListName =
  | 'MF_PERF' | 'MF_PERF_DIRECT' | 'SIF_PERF' | 'PMS_PERF' | 'AIF_PERF' | 'EQUITY_ANALYTICS' | 'HYBRID_ANALYTICS'
  | 'DEBT_ANALYTICS';

/**
 * A fund money goes into:
 * - 'held': a fund the family already holds, given by its member holdings;
 * - 'listed': a fund of one of the app's lists, with what the list says of it (null: "Not classified");
 * - 'typed': a name kept as entered, with no data.
 */
export type FundChoice =
  | { kind: 'held'; holdingIds: readonly HoldingId[] }
  | {
      kind: 'listed'; list: FundListName; key: string; name: string; productClass: ProductClass;
      assetClass: AssetClass | null; product: string | null; category: string | null;
    }
  | { kind: 'typed'; name: string };

/** A proposed fund of a redeemed row, with its share of the row's release (an amount, or a percent of the release). */
export type Destination = { fund: FundChoice; share: Quantity };

/**
 * When the adviser wants a sale carried out (CR-0070, for the plan in stages): at once; in March, what is long term by then (D483); or in
 * the next financial year. Absent on a row: each unit as soon as it is long term. It moves no figure of the plan.
 */
export type SaleWhen = 'now' | 'march' | 'later';

/**
 * One row of the plan. Retain moves no money. Exit redeems the whole of its holdings. Partial Rebalance redeems
 * `redeem` (an amount, or a percent of its holdings' market value). Top-Up adds `add` (an amount, or a percent of the
 * holding's current market value: D75) and has no destinations. New Addition adds one fund for one named client (M3), by
 * amount or by percent of that client's portfolio (CR-0070). `client` 'combined' is the live page's "All clients
 * (combined)": the row covers every member holding named; a sale is split by the units each holds, an addition by their values.
 */
export type ScenarioRow =
  | { id: ScenarioRowId; action: 'Retain'; holdingIds: readonly HoldingId[]; client: ClientId | 'combined'; rationale: string }
  | {
      id: ScenarioRowId; action: 'Exit'; holdingIds: readonly HoldingId[]; client: ClientId | 'combined';
      destinations: readonly Destination[]; rationale: string; when?: SaleWhen;
    }
  | {
      id: ScenarioRowId; action: 'Partial Rebalance'; holdingIds: readonly HoldingId[]; client: ClientId | 'combined';
      redeem: Quantity; destinations: readonly Destination[]; rationale: string; when?: SaleWhen;
    }
  | {
      id: ScenarioRowId; action: 'Top-Up'; holdingIds: readonly HoldingId[]; client: ClientId | 'combined'; add: Quantity;
      rationale: string;
    }
  | {
      id: ScenarioRowId; action: 'New Addition'; fund: FundChoice; client: ClientId; add: Quantity; rationale: string;
    };

/**
 * The plan. `keepUnallocatedAsCash` is the one tick "keep the Unallocated Balance as cash" (M5): an input flag only;
 * no cash holding is created (D70), and the totals carry the amount kept as cash.
 */
export type ScenarioPlan = { rows: readonly ScenarioRow[]; keepUnallocatedAsCash: boolean };

/** A refused row: its id, its position in the plan (1 = first) and the reason in words. */
export type ScenarioRefusal = {
  rowId: ScenarioRowId;
  row: number;
  reason: string;
  /** For "the redemption is larger than the holding": the amount asked and the holdings' value, in paise. */
  amounts?: { requested: Paise; available: Paise };
  /** For a sale or a purchase that comes to no unit (D507): what one unit, or the 0.001 unit a fund goes in, is worth; absent of a holding
   * worked in rupees. */
  unit?: UnitWorth;
};

/** The step a holding is sold and bought in, one unit or 0.001 of one, and its worth; `fund`: the proposed fund it is of, by name and by its
 * place in the row (absent: the row's own holdings). */
export type UnitWorth = { step: number; paise: Paise; fund?: { name: string; at: number } };

/**
 * One holding the plan changes: its value before and after in paise (after 0 = it left the list; before 0 = added). `units`
 * (CR-0070; the owner, 30 Dec 2026: "Tax calculation and rebalancing should always be done on number of units"): the units of
 * the portfolio file before the plan and what is left or held after it, sold and bought to 0.001, or in whole units where the
 * holding trades on an exchange (D487); the value sold is the units sold at the holding's own value per unit, and so is the value
 * bought in whole units (D510; a fund bought keeps its amount to the paisa). Null: the holding is worked in rupees, for the file
 * gives it no units or too large ones (engine/plan-units.ts rupeesWhy); or a holding new to its client, whose units are those of the
 * NAV of the day of purchase, but for one that goes in whole units whose value another member's holding gives.
 */
export type HoldingChange = {
  holdingId: HoldingId; before: Paise; after: Paise; rowIds: readonly ScenarioRowId[];
  units: { before: number; after: number } | null;
};

/** Money a row moves and the units that is; units null: some of it has none (HoldingChange). */
export type Moved = { paise: Paise; units: number | null };
/**
 * CR-0070: what a row of an applied plan comes to: a sale or an addition worked in units, and what each proposed fund takes. The
 * row keeps what was typed; this can differ from it by less than the value of 0.001 unit, or of one unit where the holding is sold or
 * bought in whole units (D487, D510). A Retain moves nothing.
 */
export type RowOutcome = Moved & { rowId: ScenarioRowId; destinations: readonly Moved[] };

/** One client's money: value before and after, released by its redemptions, received from the plan (paise). */
export type ClientNet = { clientId: ClientId | null; before: Paise; after: Paise; released: Paise; received: Paise };

/**
 * The plan's totals, in paise. released = Exit + Partial Rebalance redemptions ("Amount Being Rebalanced", M2);
 * deployed = destinations + Top-Ups + New Additions ("Proposed for Redeployment", D74), what goes into holdings; unallocated = released
 * - deployed, SIGNED (below zero: more is put in than released, the fresh money needed). keptAsCash is the unallocated
 * amount when the tick is on and it is above zero, else 0; freshMoney is minus unallocated when below zero, else 0.
 * portfolio and portfolioAfter are the included holdings' value before and after the plan: portfolioAfter =
 * portfolio - released + deployed (money kept as cash or not yet allocated sits in no holding, D70).
 */
export type ScenarioTotals = {
  portfolio: Paise;
  portfolioAfter: Paise;
  released: Paise;
  deployed: Paise;
  unallocated: Paise;
  keptAsCash: Paise;
  freshMoney: Paise;
  rowsMovingMoney: number;
};

export type ScenarioOutcome =
  | { kind: 'refused'; refusals: readonly ScenarioRefusal[] }
  | {
      kind: 'applied'; after: Holding[]; changes: readonly HoldingChange[]; totals: ScenarioTotals;
      /** D487: how much of totals.unallocated comes from selling listed holdings in whole units, against the amounts typed: above zero, the
       * sales leave that much more; below zero, less. 0 where the plan nets to zero. */
      wholeUnits: Paise;
      /** D510: the money of the purchases that buys no whole unit: it goes into no holding and is in totals.unallocated. No more of it is cash
       * than that is above zero (D516): a plan that puts in more than it sells for leaves none. */
      unspent: Paise;
      byClient: readonly ClientNet[];
      /** One for each row of the plan, in plan order. */
      rows: readonly RowOutcome[];
    };
