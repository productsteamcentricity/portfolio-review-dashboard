// Section 6, the manual rebalancing worksheet, part 1 (W-138; BR-3.6, U-35): the view-model of the five action boxes, the
// plan table for HELD funds (Exit, Retain, Partial Rebalance, Top-Up), the totals strip and the cash tick, with every
// refusal beside its row. Pure: it reads the store's state (AppState.scenario, the review) and the engine's helpers and
// outcome (engine/scenario.ts); it changes neither. The screen (ui/sections/s6-rebalancing.tsx) draws it.
//
// The owner's rulings 29 to 32 (11 Dec 2026): a MANUAL worksheet "like what happens in the current live dashboard"; "Yes,
// facts only": no rule, no suggestion, no tax figure. Everything else here is the Moderator's decision under the owner's
// delegation of 10 Dec 2026 (he can overturn it), never the owner's ruling: SET 33 (D98 one entry per fund from INCLUDED
// holdings worth zero or more; D99 the action select's fixed rule, the parser, the row numbers and "Row <n>: <reason>.";
// D100 the wordings; D101 Total Portfolio CMV shown when the plan is refused, the "+ Add fund" choice marking a fund already
// in the plan), then the ticket check TC-18's binding amendments B1 to B11, then SET 32 (D95). A text marked "default
// awaiting the Moderator" is not word for word in a decision or in the live page: it is listed for him as WORDING NEEDED.
//
// Part 2 (W-139; design note A5a and A5b): where a redeemed row's money goes (its proposed funds, by amount or by share of
// the row's release, the engine's destinationAmounts), the New Addition row, and the fund picker over the store's fund list
// (views/worksheet-fund-list.ts, built on first use). The Moderator's decisions under the owner's delegation of 10 Dec 2026
// (he can overturn them), in their order of authority: D120 ((a) every figure and status read through the store's
// scenarioStatus() / fundList(), never the selectors with no list: worksheetVM takes them as its second argument; (b) a row
// never vanishes: a New Addition with no amount is kept with 0 and the engine's "an addition must be above zero" beside it;
// (c) the "+ Add fund" mark sits on the fund only when every offered client's part of it is in the plan, otherwise on the
// client's option), D116, D117, D115, SET 33 (D100 K3, L1, L2 and their singulars), the ticket check TC-18 C1 to C8, SET 32
// (D96 L3, the plain list of buttons).
//
// CR-0070 (the owner, 30 Dec 2026: "I should also be able to enter the percentage, it should be either or, I can either enter
// percentage or amount"): every quantity of a plan has two boxes, an amount and a percent. Either one is typed; the other
// shows what it comes to while it is typed (otherBox); the one typed last is the plan's, and is marked as such (D481). Each percent box
// says in plain words what it is of (D467, the Moderator's decision; the owner can overturn it). A box keeps what was typed; the money worked
// from it (the released and unallocated amounts, the boxes, the strip) is that of the units sold (engine/scenario.ts saleOf), and
// the units stand under it, small and read only ("the back calculation ... should show the units accordingly"): never typed. What trades
// on an exchange reads "7 whole units" (D487), sold or bought (D510), with their money in rupees where it is another sum than typed, and what
// a sale brings less than its proposed funds take: such a difference is never silent (D493); the plan's one line (balanceLine) says it for the
// screen, the deck and the workbook, that of the purchases in a sentence of its own.

import type { Holding } from '../model/holding.ts';
import type { ClientId, HoldingId } from '../model/ids.ts';
import type { DisplayUnit } from '../model/review.ts';
import type { Destination, FundChoice, Moved, Paise, Quantity, ScenarioAction, ScenarioOutcome, ScenarioPlan, ScenarioRefusal, ScenarioRow } from '../model/scenario.ts';
import type { SaleWhen } from '../model/scenario.ts';
import type { AppState, ScenarioRowInput, ScenarioStatus } from '../ui/store.ts';
import type { FundListEntry, HeldBy } from './worksheet-fund-list.ts';
import { heldChoice, NOT_CLASSIFIED_LABEL, NOT_CLASSIFIED_REASON, typedChoice } from './worksheet-fund-list.ts';
import {
  amountOf, boughtOf, bringsOf, CARRIED_PAISE, destinationAmounts, holdsListedFund, IN_RUPEES, inWholeUnits, isTyped, NOT_CLASSIFIED, paiseOfCrore, pctOf, portfolioPaise,
  REASON, saleOf, together, UNITS_AT_PURCHASE,
} from '../engine/scenario.ts';
import { rupeesWhy, unitStep, valuePerUnit } from '../engine/plan-units.ts';
import { isDirectKey } from '../engine/match/rekey.ts';
import { nameKey } from '../engine/match/normalize.ts';
import { MISSING_MARKER } from '../config/formats.ts';
import { excelFixed, formatIndian, plainText, unitName } from './format.ts';

// ---------- the words ----------

/** The live page's REBAL_ACTIONS, in its order (index.html :9461). */
export const ACTIONS: readonly ScenarioAction[] = ['Exit', 'Retain', 'Partial Rebalance', 'New Addition', 'Top-Up'];
/** The four actions of a HELD fund's row (D95 A, D99): the action select's options. */
export const HELD_ACTIONS = ['Exit', 'Retain', 'Partial Rebalance', 'Top-Up'] as const;
export type HeldAction = typeof HELD_ACTIONS[number];

export const WS = {
  /** Before a review: the sentence of sections 2 and 3 (s2-overview.tsx:20). */
  empty: 'Nothing to show yet: upload and accept a base file in section 1.',
  /** The live page's heading (:10251). */
  title: 'Portfolio Rebalancing',
  /** The live note's last sentence but one, word for word (:10248, D69); "Portfolio as on <date>." is dropped (TC-18). */
  adviser: 'Actionables and proposed allocations are adviser inputs, not system-generated recommendations.',
  /** D69 W1. */
  w1: 'This plan is in the deck and the workbook only in the With Rebalancing mode.',
  /** The live page's empty table, without the bold (:10121). */
  noRows: 'No instruments selected. Use the + Add fund control on any action box above to build the plan.',
  /** SET 32 R1 (D100 keeps it), printed ABOVE the plan table (D99, B6). */
  r1: 'No figure is shown for the plan until the rows marked below are corrected.',
  /** SET 32 K1 (D100 keeps it): the review could not be recalculated. */
  k1: "The review could not be recalculated, so the plan's figures are not shown. The plan is kept: choosing a base file again, even the same file, empties it.",
  /** D100 K2: the file waits to be accepted again. */
  k2: "The plan is kept. Accept the file in section 1 to see the plan's figures.",
  /** D69 W3. */
  w3: 'Amount Being Rebalanced = Exit + Partial Rebalance',
  /** SET 32 W8 (D100 keeps it). */
  w8: 'Proposed for Redeployment = proposed funds + Top-Up + New Addition.',
  /** D69 W4. */
  reconciled: 'Reconciled: the proposed amounts net to zero.',
  /** D68 M5. */
  cash: 'Keep the Unallocated Balance as cash',
  /** The live page's words (:10102, :10148, :10161, :10204). */
  addFund: '+ Add fund',
  combined: 'All clients (combined)',
  remove: 'Remove this row',
  rationalePlaceholder: 'Add rationale',
  /** The live picker's closing button (:10292) and B10's "Cancel". */
  done: 'Done',
  cancel: 'Cancel',
  /** SET 32 X2 (D100 keeps it). */
  x2: 'Type a percent with at most two decimals, for example 33.33.',
  /** Default awaiting the Moderator (WORDING NEEDED): the heading of the row-number column (B6). */
  rowHeading: 'Row',
  // ---- part 2 (W-139) ----
  /** The live New Addition box's control (:10102). */
  addNew: '+ Add new instrument',
  // ---- W-276 (CR-0053; the owner, 28 Dec 2026: "allocate the amount of a fund I am exiting to a new fund"): the place under
  // a redeemed row that says where its money goes; the words are the Moderator's to confirm ----
  /** The heading of that place (the deck's and the table's word for what is chosen there stays "Proposed Funds"). */
  reinvest: 'Reinvest in',
  /** With no fund chosen: the tick "keep the Unallocated Balance as cash" on, and off (then the money has no place yet). */
  emptyCash: 'Not allocated: kept as cash',
  emptyOpen: 'Not allocated yet',
  /** A redeemed row that releases no money yet. */
  nothingReleased: 'No amount is released from this row yet.',
  /** The control with no fund chosen, and with one or more (live "+ fund", :10197). */
  chooseFund: 'Choose fund',
  addDest: '+ Add another fund',
  /** The picker under a redeemed row: its search box and its two groups. */
  searchDest: 'Search the funds held and the fund list',
  pickHeld: 'Already held by this client',
  pickHeldMany: 'Already held by these clients',
  pickList: 'Fund list',
  /** The offer to link a separate Top-Up or New Addition to an exit: its button. */
  link: 'Yes, link them',
  /** The live badge of a proposed fund held in the family (:10191; its title :10189 "Already held in this portfolio"). */
  existing: 'Existing',
  /** The live remove control of a proposed fund (its title, :10190); its label names the fund. */
  destRemove: 'Remove',
  // ---- CR-0070 (D467): what each percent box is of, its visible label ----
  /** A sale or a Top-Up: of the market value of the row's holdings (a Top-Up's as on the live page, D478). */
  ofHolding: '% of this holding',
  /** A proposed fund (live :10194 "% of the amount released from this row"). */
  destShare: '% of the money released',
  /** A New Addition, which has no holding of its own (portfolioShare below says whose). */
  ofPortfolio: '% of the portfolio',
  /** D481: a box's description, which of the two counts; and the add form with nothing typed. */
  typed: 'typed',
  workedOut: 'worked out',
  typeEither: 'Type an amount or a percentage.',
  // ---- CR-0070: the units behind the amounts; each sentence once, under the table, where it applies ----
  units: 'Units are worked from the amounts at the market value per unit of the portfolio file, to three decimals.',
  /** D487: whole units, and a holding whose unit is too large to be worked in. */
  unitsWhole: 'What trades on an exchange (ETFs, shares, bonds, REITs and InvITs) is bought and sold in whole units: a sale is the nearest whole unit, a purchase the whole units its amount pays for.',
  unitsNone: 'A holding without units in the file, such as a PMS, an AIF or a deposit, is worked in rupees.',
  unitsLarge: 'A holding of a few large units, such as a PMS given as one unit, is worked in rupees: 0.001 of its unit is worth more than ₹100.',
  unitsNew: 'A fund not held yet has its units at the NAV of the day of purchase.',
  /** CR-0073: under the amount of a holding that is worked in rupees, where the units of another stand. */
  noUnits: 'no units on file: worked in rupees',
  largeUnits: 'a few large units: worked in rupees',
  /** The add form's label (D115). */
  client: 'Client',
  /** The ticket's label of the picker's search box (item 3). */
  search: 'Search the fund list',
  /** SET 32 D96 L3 (D100 keeps it): the picker's last button. */
  l3: 'Use the typed name',
  /** D100 K3: a listed fund whose key is no longer in the fund list. */
  k3: 'not in the fund list in use now; kept as entered, with no data',
  /** TC-18 C3: each result's plan, as a fact. */
  regular: 'Regular plan',
  direct: 'Direct plan',
  // ---- the fix round (D125, D127 (4): the Moderator's decisions under the owner's delegation of 10 Dec 2026) ----
  /** D125 (1): a New Addition with no client chosen (the engine's "the client is not in this review" stays for a client
   * that really is not in the review). */
  chooseClient: 'choose the client',
  /** D125 (2): the client choice's empty first option. */
  chooseClientOption: 'Choose the client',
  /** D125 (3): visible under the action select while the row has proposed funds (TC-18 C6). */
  removeDestsFirst: 'Remove the proposed funds first to change this row to Retain or Top-Up.',
  /** D127 (4): a picker entry the New Addition's client already holds, and one it holds only as an excluded holding. */
  heldUseTopUp: 'held: use Top-Up',
  heldExcluded: 'held, excluded from this review',
} as const;

/** The live table's columns of a redeemed row's proposed funds (:10132-10134). */
export const DEST_COLUMNS = ['Proposed Funds', 'Category', 'Product Class', 'Asset Class', 'Amount / %'] as const;
/** The live title of a proposed fund's amount (:10193, "Amount (<unit>)"), with the unit's name (B1). */
export const destAmountLabel = (unit: DisplayUnit): string => `Amount (${unitName(unit)})`;
/** D467: the percent label of a New Addition: of the portfolio of the client the row names; a review of one client needs no word on whose. */
export const portfolioShare = (clients: number): string => (clients < 2 ? WS.ofPortfolio : `${WS.ofPortfolio} (this client)`);
/** CR-0070: units as read under an amount, "32,400.123 units"; whole ones of what trades on an exchange say so (D487), "7 whole units". */
export const unitsLine = (units: number): string => `${formatIndian(units, 3)} units`;
export const wholeUnitsLine = (units: number): string => `${formatIndian(units, 0)} whole unit${units === 1 ? '' : 's'}`;
/** D487: money in rupees, for a sum the display unit does not show or that must be read exactly: whole rupees, under one rupee its paise. */
export const rupeesText = (paise: Paise): string => `₹${formatIndian(paise / 100, Math.abs(paise) < 100 ? 2 : 0)}`;
/** D487: a sum in rupees where two decimals of the display unit would be more than a twentieth off, else null: what whole units leave is often
 * less than 0.10 Crore, and a sentence about it says how much it is. */
export const smallSum = (paise: Paise, unit: DisplayUnit): string | null =>
  Math.abs(Number(moneyText(paise, unit).replace(/,/g, '')) * Number(PAISE_PER_UNIT[unit]) - paise) * 20 > Math.abs(paise) ? rupeesText(paise) : null;
/** An amount in a sentence: in the display unit, or as smallSum has it. */
export const moneySaid = (paise: Paise, unit: DisplayUnit): string => smallSum(paise, unit) ?? `${moneyText(paise, unit)} ${unitName(unit)}`;
/** The live row line (:10231, "Unallocated <amount>"), with the unit's name (B1, D100). */
export const unallocatedRowLine = (paise: Paise, unit: DisplayUnit): string => `Unallocated ${moneySaid(paise, unit)}`;
/** W-276: the money a redeemed row releases, beside "Reinvest in". */
export const releasedText = (paise: Paise, unit: DisplayUnit): string => `${moneySaid(paise, unit)} released`;
/** W-276: the control that gives a proposed fund all of the row's money that has no fund yet. */
export const restLabel = (paise: Paise, unit: DisplayUnit): string => `Allocate the remaining ${moneySaid(paise, unit)}`;
/** D487: the same control where the proposed funds take more than the units bring, and after the row's units what they bring less. */
export const overLabel = (paise: Paise, unit: DisplayUnit): string => `Reduce by ${moneySaid(paise, unit)}`;
export const lessThanFunds = (paise: Paise): string => `${rupeesText(paise)} less than the proposed funds take`;
/** W-276: the offer beside a separate Top-Up or New Addition (nothing is linked until the button is pressed). */
export const linkQuestion = (name: string): string => `Fund this from the exit of ${name}?`;
/** W-276: under the exit after a link that moved the amount: the two read the same in the display unit, so the exact rupees are given. */
export const linkMovedText = (release: Paise): string => {
  const p = BigInt(release);
  const rest = p % 100n;
  return `Amount set to the full release, \u20b9${group((p / 100n).toString())}${rest === 0n ? '' : `.${rest.toString().padStart(2, '0')}`}.`;
};
/** W-276: beside a fund held under another name in the base file than in the fund list. */
export const listedAs = (names: readonly string[]): string => `in the fund list as ${names.join(', ')}`;
/** D100 L2 and its singular. */
export const l2 = (n: number): string => (n === 1 ? '1 fund matches.' : `${n} funds match.`);
/** D100 L1 and its singular. */
export const l1 = (n: number): string => (n === 1 ? '1 more fund matches: type more of the name.' : `${n} more funds match: type more of the name.`);
/** At most this many results are shown (the ticket's item 3). */
export const PICK_MAX = 50;

/** SET 32 X1 with the display unit's name (D100, B1). */
export const x1 = (unit: DisplayUnit): string => `Type an amount in ${unitName(unit)}, for example 1.25.`;
/** The live page's unallocated note above zero (:10674, kept by D69 W4), with the unit's name (B1). */
export const notAllocatedLine = (paise: Paise, unit: DisplayUnit): string =>
  `${moneySaid(paise, unit)} of released proceeds are not yet allocated to a proposed fund.`;
/** The live page's note below zero (:10675, kept by D69 W4), with the unit's name (B1). */
export const fundingLine = (paise: Paise, unit: DisplayUnit): string =>
  `More is being invested (${moneySaid(paise, unit)}) than is being released. The plan needs a funding source.`;
/** D487: why a plan's sales and purchases differ by more than its amounts say: what the whole units of its sales leave more, or less. */
export const wholeUnitsWhy = (paise: Paise): string =>
  `Listed holdings trade in whole units, which leaves ${rupeesText(Math.abs(paise))} ${paise > 0 ? 'more' : 'less'} to invest than planned.`;
/** D510, D516: the money of the plan's purchases that buys no whole unit, and where it is: cash, as far as the plan leaves any; in no holding and in no cash;
 * or part of a sum kept as cash that is said beside it, so that no page gives cash twice. */
export const unspentLine = (paise: Paise, is: 'cash' | 'not there' | 'said'): string =>
  `${rupeesText(paise)} of the purchases buys no whole unit${is === 'cash' ? ' and stays as cash' : is === 'said' ? '' : ' and is not invested'}.`;
type Balance = Pick<Extract<ScenarioOutcome, { kind: 'applied' }>, 'totals' | 'wholeUnits' | 'unspent'>;
/**
 * The plan's one line on its balance (released less deployed), for the screen, the deck and the workbook: that it nets to zero, `left` (the
 * sentence for money without a fund, given what that comes to, or with the cash tick on all that is kept; null: none) or the funding it
 * needs. Then why (D487), where the whole units of its sales are the reason: they move the balance by more than a rupee, and by more than a
 * twentieth of it or so that a sale brings less than its proposed funds take. Then, on its own, past Rs 100, what its purchases leave
 * (D510): no more of it is cash than the plan leaves in all (D516). Null: nothing to say.
 */
export function balanceLine(o: Balance & Pick<Extract<ScenarioOutcome, { kind: 'applied' }>, 'rows'>, left: ((paise: Paise) => string) | null, unit: DisplayUnit): string | null {
  const { unallocated: all, keptAsCash: kept } = o.totals, planned = all - o.unspent, whole = Math.abs(o.wholeUnits), over = all > 0 ? Math.min(o.unspent, all) : o.unspent;
  const rest = over > CARRIED_PAISE ? unspentLine(over, all <= 0 ? 'not there' : planned > 0 && kept > 0 ? 'said' : 'cash') : null;
  const says = all < 0 ? fundingLine(-all, unit) : planned > 0 ? left && left(kept > 0 ? kept : planned) : rest === null || all === 0 ? WS.reconciled : null;
  const short = o.rows.some((r) => r.destinations.reduce((sum, d) => sum + d.paise, 0) > r.paise);
  const why = planned !== 0 && whole > 100 && (short || whole * 20 > Math.abs(planned)) ? wholeUnitsWhy(o.wholeUnits) : null;
  return [says, why, rest].filter((x) => x !== null).join(' ') || null;
}
/** D510: the money the analyst has left without a fund, as the plan has it; 0 where whole units alone, of its sales or its purchases, leave it. */
export function leftOpen(o: Balance): Paise {
  const planned = o.totals.unallocated - o.unspent;
  return planned > Math.max(0, o.wholeUnits) ? planned : 0;
}
/** D511: what has no amount yet, by name: the holdings of a Partial Rebalance, and the proposed funds, each with the holding sold. Nothing moves there and the row
 * is not refused, but no output may carry it. */
export type NoAmount = { sales: string[]; funds: { of: string; fund: string }[] };
export function withoutAmount(plan: ScenarioPlan, holdings: readonly Holding[]): NoAmount {
  const byId = new Map(holdings.map((h) => [h.id, h] as const));
  const sales = new Set<string>(), funds = new Map<string, { of: string; fund: string }>();
  for (const r of plan.rows) if (r.action === 'Exit' || r.action === 'Partial Rebalance') {
    const of = describeHoldings(r.holdingIds, byId).name;
    if (r.action === 'Partial Rebalance' && !isTyped(r.redeem)) sales.add(of);
    for (const d of r.destinations) if (!isTyped(d.share)) { const { name: fund } = choiceInfo(d.fund, byId, null); funds.set(`${of}|${fund}`, { of, fund }); }
  }
  return { sales: [...sales], funds: [...funds.values()] };
}
/** Names in a sentence: three, and how many more. */
const namesText = (names: readonly string[]): string => {
  const said = names.length > 3 ? [...names.slice(0, 3), `${names.length - 3} more`] : names;
  return said.length > 1 ? `${said.slice(0, -1).join(', ')} and ${said.at(-1)}` : said[0] ?? '';
};
export const noAmountLine = (sales: readonly string[]): string => `${namesText(sales)} ${sales.length > 1 ? 'have' : 'has'} no amount yet. Enter an amount or a percentage, or choose Retain.`;
export const noFundAmountLine = (funds: NoAmount['funds']): string => (funds.length === 1
  ? `${funds[0]!.of}: the proposed fund ${funds[0]!.fund} has no amount yet. Enter one, or remove the fund.`
  : `The proposed funds ${namesText(funds.map((x) => `${x.fund} (from ${x.of})`))} have no amount yet. Enter one for each, or remove the fund.`);
/** D99, B6: a refusal beside its row. */
export const refusalLine = (n: number, reason: string): string => `Row ${n}: ${reason}.`;
/** A refusal's reason in full. D507: where an amount comes to no unit, what one is worth: "nothing would be sold: one unit is worth ₹1,30,337"; of a
 * proposed fund, "nothing would be bought of Sierra Index ETF: one unit is worth ₹250". */
export const refusalText = ({ reason, unit }: Pick<ScenarioRefusal, 'reason' | 'unit'>): string =>
  (unit ? `${reason}${unit.fund ? ` of ${plainText(unit.fund.name)}` : ''}: ${unit.step === 1 ? 'one' : unit.step} unit is worth ${rupeesText(unit.paise)}` : reason);
/** The live box line (:10096). */
export const instrumentsText = (n: number): string => `${n} instrument${n === 1 ? '' : 's'}`;
/** D100: a client option. */
export const clientOption = (client: string, amount: string, unit: DisplayUnit): string => `${client} (${amount} ${unitName(unit)})`;
/** The ticket's form of a visually hidden label: "Amount, row 2, Alpha Flexi Cap Fund". */
export const cellLabel = (column: string, n: number, name: string): string => `${column}, row ${n}, ${name}`;

/** The live table's columns for part 1 (:10129-10134), after the row number (B6). */
export const COLUMNS = ['Client', 'Instrument Name', 'Category', 'Product Class', 'Asset Class', 'Amount', '% Allocation', 'Actionables', 'Rationale'] as const;
/** The live strip's labels (:10238-10242); the fifth reads "Unallocated Balance kept as cash" with the tick on and above zero. */
export const STRIP = ['Total Portfolio CMV', 'Amount Being Rebalanced', '% of Portfolio Rebalanced', 'Proposed for Redeployment', 'Unallocated Balance'] as const;
export const KEPT_AS_CASH = 'Unallocated Balance kept as cash';

// ---------- money as text (whole-number arithmetic) ----------

const PAISE_PER_UNIT: Record<DisplayUnit, bigint> = { crore: 1_000_000_000n, lakh: 10_000_000n };
const DECIMALS: Record<DisplayUnit, number> = { crore: 9, lakh: 7 };

function group(int: string): string {
  if (int.length <= 3) return int;
  return `${int.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${int.slice(-3)}`;
}

/** Paise in the display unit, two decimals rounded half away from zero, Indian grouping, a hyphen-minus below zero. */
export function moneyText(paise: Paise, unit: DisplayUnit): string {
  const step = PAISE_PER_UNIT[unit] / 100n;
  const p = BigInt(paise);
  const a = p < 0n ? -p : p;
  const q = (2n * a + step) / (2n * step);
  const s = q.toString().padStart(3, '0');
  const body = `${group(s.slice(0, -2))}.${s.slice(-2)}`;
  return p < 0n && q !== 0n ? `-${body}` : body;
}

/** A stored amount with ALL its digits (B5): at least two decimals, no grouping, so it parses back to the same paise. */
export function fullText(paise: Paise, unit: DisplayUnit): string {
  const per = PAISE_PER_UNIT[unit];
  const p = BigInt(paise);
  const a = p < 0n ? -p : p;
  let frac = (a % per).toString().padStart(DECIMALS[unit], '0').replace(/0+$/, '');
  if (frac.length < 2) frac = frac.padEnd(2, '0');
  return `${p < 0n ? '-' : ''}${(a / per).toString()}.${frac}`;
}

/** Basis points as a percent with two decimals ("33.33"). */
export function bpText(bp: number): string {
  const a = Math.abs(bp);
  return `${bp < 0 ? '-' : ''}${Math.floor(a / 100)}.${String(a % 100).padStart(2, '0')}`;
}

/** An amount worked from a percent, as an amount box shows it: two decimals, no grouping, so that it can be typed back. */
const boxText = (paise: Paise, unit: DisplayUnit): string => moneyText(paise, unit).replace(/,/g, '');

/** The percent `paise` is of `base` with two decimals, or null when the base is zero (pctOf's missing value). */
function pctNumber(paise: Paise, base: Paise): string | null {
  const v = pctOf(paise, base);
  if (v.kind === 'missing') return null;
  const t = excelFixed(v.v, 2);
  return v.v < 0 && !/^[0.]*$/.test(t) ? `-${t}` : t;
}

// ---------- the parsers (D99 P, TC-18 B5 and its table) ----------

export type Parsed<T> = { ok: true; value: T } | { ok: false; message: string };

// digits with plain (1,234,567) or Indian (12,34,567) grouping, or none; one point; no sign, no exponent
const INT = String.raw`(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3})`;
const AMOUNT_RE = new RegExp(String.raw`^(?:(${INT})(?:\.(\d*))?|\.(\d+))$`);
const PCT_RE = /^(?:(\d+)(?:\.(\d{0,2}))?|\.(\d{1,2}))$/;

/**
 * An amount typed in the display unit, to whole paise by whole-number arithmetic (never a float, never Number(text)): up to
 * a paisa (9 decimals in Crore, 7 in Lakh); spaces around it are ignored; anything else, an empty text, and an amount too
 * large to hold exactly (above Number.MAX_SAFE_INTEGER paise) give X1. A typed amount never becomes another amount.
 */
export function parseAmount(text: string, unit: DisplayUnit): Parsed<Paise> {
  const bad = { ok: false as const, message: x1(unit) };
  const m = AMOUNT_RE.exec(text.replace(/^\s+|\s+$/g, ''));
  if (!m) return bad;
  const int = (m[1] ?? '0').replace(/,/g, '');
  const frac = m[2] ?? m[3] ?? '';
  if (frac.length > DECIMALS[unit]) return bad;
  const paise = BigInt(int) * PAISE_PER_UNIT[unit] + BigInt(frac.padEnd(DECIMALS[unit], '0') || '0');
  if (paise > BigInt(Number.MAX_SAFE_INTEGER)) return bad;
  return { ok: true, value: Number(paise) };
}

/** A percent with at most two decimals, its sign after it or not ("25", "25%", "25 %"; D481), to whole basis points (D82 (7)); anything
 * else gives X2. No upper bound here: the engine refuses a redemption above 100 % in its own words; a Top-Up may add more than 100 % of
 * a holding. */
export function parsePercent(text: string): Parsed<number> {
  const bad = { ok: false as const, message: WS.x2 };
  const m = PCT_RE.exec(text.replace(/^\s+|\s*%?\s*$/g, ''));
  if (!m) return bad;
  const int = m[1] ?? '0';
  const frac = (m[2] ?? m[3] ?? '').padEnd(2, '0');
  const bp = BigInt(int) * 100n + BigInt(frac);
  if (bp > BigInt(Number.MAX_SAFE_INTEGER)) return bad;
  return { ok: true, value: Number(bp) };
}

/** One of the two boxes of a quantity. */
export type BoxField = LinkedBoxes['basis'];
/**
 * A box typed in, and left: the figure typed becomes the row's quantity ('change'), also where it is the very figure the box showed, worked
 * out from the other one (D481: a box typed in counts; one only passed through is never committed); the counting box's own figure typed back
 * changes nothing ('same'); text that is not a number is refused with its message and the stored value is kept ('error').
 */
export type Commit = { kind: 'same' } | { kind: 'error'; message: string } | { kind: 'change'; q: Quantity };
export function commitField(cell: AmountCell, field: BoxField, text: string, unit: DisplayUnit): Commit {
  if (cell.kind !== 'qty' && cell.kind !== 'add') return { kind: 'same' };
  if (text === cell[field] && (cell.basis === field || text === '')) return { kind: 'same' };
  if (field === 'amount') {
    const p = parseAmount(text, unit);
    return p.ok ? { kind: 'change', q: { basis: 'amount', paise: p.value } } : { kind: 'error', message: p.message };
  }
  const p = parsePercent(text);
  return p.ok ? { kind: 'change', q: { basis: 'pct', bp: p.value } } : { kind: 'error', message: p.message };
}

/** CR-0070: the quantity of the "+ Add fund" form, that of the box typed in last; else the refused box with its text and why. */
export function formQuantity(form: { amount: string; pct: string; typed: BoxField }, unit: DisplayUnit): { q: Quantity } | { field: BoxField; text: string; message: string } {
  if (form.amount.trim() === '' && form.pct.trim() === '') return { field: 'amount', text: '', message: WS.typeEither };
  const p = form.typed === 'pct' ? parsePercent(form.pct) : parseAmount(form.amount, unit);
  if (!p.ok) return { field: form.typed, text: form[form.typed], message: p.message };
  return { q: form.typed === 'pct' ? { basis: 'pct', bp: p.value } : { basis: 'amount', paise: p.value } };
}

/** The two boxes for a quantity: the typed one with all its digits, the other worked from it. `base`: what the percent is of, in paise;
 * null while that is not known (a New Addition without its client), and the other box is then empty. `money`: what a percent comes to
 * in the plan (a sale in units); not given, the percent of the base. */
function linkedBoxes(q: Quantity, base: Paise | null, unit: DisplayUnit, money: Paise | null = base === null ? null : amountOf(q, base)): LinkedBoxes {
  return q.basis === 'amount'
    ? { basis: 'amount', amount: fullText(q.paise, unit), pct: (base === null ? null : pctNumber(q.paise, base)) ?? '' }
    : { basis: 'pct', amount: base === null || money === null ? '' : boxText(money, unit), pct: bpText(q.bp) };
}

/** The two boxes of the "+ Add fund" form before anything is typed. */
const EMPTY_BOXES: LinkedBoxes = { basis: 'amount', amount: '', pct: '' };

/**
 * CR-0070: what the OTHER box of a pair shows while `field` is typed in, before the change is committed: worked from the text as it stands;
 * the figure it showed before while that text is unchanged, empty or no number. The plan itself changes on commit only (commitField).
 */
export function otherBox(boxes: LinkedBoxes | null, base: Paise | null, field: BoxField, text: string, unit: DisplayUnit): string {
  const now = boxes ?? EMPTY_BOXES;
  const c = commitField({ kind: 'qty', ...now }, field, text, unit);
  const next = c.kind === 'change' ? linkedBoxes(c.q, base, unit) : now;
  return field === 'amount' ? next.pct : next.amount;
}

/** V-142a F1 (D116): the section's field messages without those of one row (`ws-row-<key>-amount` and `-pct`, and W-139 its
 * proposed funds' `ws-row-<key>-d<j>-amount` and `-pct`), so no stale message stays beside a row that changed. */
export function withoutRowErrors<T>(errors: Readonly<Record<string, T>>, rowKey: string): Record<string, T> {
  const out: Record<string, T> = {};
  const own = new RegExp(`^ws-row-${rowKey.replace(/[^A-Za-z0-9-]/g, '')}-(?:amount|pct|d\\d+-amount|d\\d+-pct)$`);
  for (const [k, v] of Object.entries(errors)) if (!own.test(k)) out[k] = v;
  return out;
}

// ---------- one entry per fund (D98, B2, B3) ----------

export type FundClient = { client: ClientId | null; label: string; holdingIds: HoldingId[]; paise: Paise };
export type FundEntry = {
  /** `k|<productClass>|<vendorKey>|<D or R>`, `n|<nameKey>`, or `h|<holding id>` for a holding that is its own entry. */
  key: string;
  name: string;
  /** The live picker's group, "<asset> · <product>" (:10281). */
  group: string;
  holdingIds: HoldingId[];
  clients: FundClient[];
  /** A holding with no market value or one below zero: its own entry, fund and client named (D98, D116). */
  own: boolean;
  /** D116: the own entry of a holding whose market value is below zero (its option says so). */
  belowZero: boolean;
};

const paiseOfHolding = (h: Holding): Paise | null =>
  h.inclusion.status === 'included' && h.cmv.kind === 'value' ? paiseOfCrore(h.cmv.v) : null;

/** The key of the fund a holding belongs to (B3: tagged, so a name never equals a key). */
export function fundKeyOf(h: Holding): string {
  const p = paiseOfHolding(h);
  if (p === null || p < 0) return `h|${h.id}`;
  const key = h.instrument?.vendorKey;
  if (key) return `k|${h.instrument!.productClass}|${key}|${isDirectKey(key) || isDirectKey(h.instrumentName) ? 'D' : 'R'}`;
  return `n|${nameKey(h.instrumentName)}`;
}

type ClientNames = (id: ClientId | null, h: Holding | null) => string;
function clientNamer(clients: readonly { id: ClientId; label: string; displayLabel?: string | null }[]): ClientNames {
  return (id, h) => {
    const c = id === null ? undefined : clients.find((x) => x.id === id);
    return plainText(c?.displayLabel ?? c?.label ?? h?.clientLabel ?? '');
  };
}

/** The held funds of the review, one entry per fund, in review order of their first holding. D116 (the Moderator's decision
 * under the owner's delegation of 10 Dec 2026, revising D98): an EXCLUDED holding is not offered at all: it is not part of
 * the review and the calculation cannot act on it; the client's included holdings of the same fund stay offered. */
export function fundEntries(holdings: readonly Holding[], clients: readonly { id: ClientId; label: string; displayLabel?: string | null }[]): FundEntry[] {
  const name = clientNamer(clients);
  const byKey = new Map<string, FundEntry>();
  for (const h of holdings) {
    if (h.inclusion.status !== 'included') continue; // D116
    const key = fundKeyOf(h);
    let e = byKey.get(key);
    if (!e) {
      const asset = h.assetClass ?? h.assetLabel ?? NOT_CLASSIFIED;
      e = { key, name: plainText(h.instrumentName), group: `${plainText(asset)} · ${plainText(h.product || NOT_CLASSIFIED)}`, holdingIds: [], clients: [], own: key.startsWith('h|'), belowZero: (paiseOfHolding(h) ?? 0) < 0 };
      byKey.set(key, e);
    }
    e.holdingIds.push(h.id);
    let c = e.clients.find((x) => x.client === h.clientId);
    if (!c) e.clients.push((c = { client: h.clientId, label: name(h.clientId, h), holdingIds: [], paise: 0 }));
    c.holdingIds.push(h.id);
    c.paise += paiseOfHolding(h) ?? 0;
  }
  return [...byKey.values()];
}

/** The text of a fund in the "+ Add fund" choice: its name; an own entry with its client, and a holding below zero says so,
 * "<fund> (<client>, value below zero)" (D116); a fund already in the plan marked with its action(s) (D101). The marks other
 * than D116's are a default awaiting the Moderator (WORDING NEEDED). */
export function entryOptionText(e: FundEntry, plan: ScenarioPlan): string {
  const own = e.own && e.clients[0] ? ` (${e.clients[0].label}${e.belowZero ? ', value below zero' : ''})` : '';
  // D120 (c): the mark sits on the fund only when every offered client's part of it is in the plan
  const acts = e.clients.every((c) => actionsOn(c.holdingIds, plan).length > 0) ? actionsOn(e.holdingIds, plan) : [];
  return `${e.name}${own}${acts.length > 0 ? ` (${acts.join(', ')})` : ''}`;
}

/** The actions of the held rows that hold any of `ids`, in plan order, each once. */
function actionsOn(ids: readonly HoldingId[], plan: ScenarioPlan): ScenarioAction[] {
  return [...new Set(plan.rows.filter((r) => r.action !== 'New Addition' && r.holdingIds.some((id) => ids.includes(id))).map((r) => r.action))];
}

/** The entry a held row belongs to (the entry of its first holding), or null. */
export function entryOfRow(row: ScenarioRow, entries: readonly FundEntry[]): FundEntry | null {
  if (row.action === 'New Addition') return null;
  const first = row.holdingIds[0];
  return first === undefined ? null : entries.find((e) => e.holdingIds.includes(first)) ?? null;
}

/** The holdings and the client of a row for a client choice: 'combined' (every holding of the entry) or one member. A
 * fund held by one client names that client; one with no client id stays 'combined' (the store takes ids only). */
export function holdingsFor(e: FundEntry, choice: string): { holdingIds: HoldingId[]; client: ClientId | 'combined' } {
  if (choice !== 'combined') {
    const c = e.clients.find((x) => x.client === choice);
    if (c) return { holdingIds: [...c.holdingIds], client: c.client as ClientId };
  }
  if (e.clients.length === 1 && e.clients[0]!.client !== null) return { holdingIds: [...e.holdingIds], client: e.clients[0]!.client };
  return { holdingIds: [...e.holdingIds], client: 'combined' };
}

/** The client choices of an entry held by more than one client: "All clients (combined)" then each member with an id.
 * D120 (c): with `plan`, a client whose part of the fund is in the plan while another client's is not reads
 * "<client> (<amount> <unit>, <action>)" (the fund itself is then not marked, entryOptionText). */
export function clientChoices(e: FundEntry, unit: DisplayUnit, plan: ScenarioPlan | null = null): { value: string; label: string }[] | null {
  if (e.clients.length < 2) return null;
  const all = plan !== null && e.clients.every((c) => actionsOn(c.holdingIds, plan).length > 0);
  return [{ value: 'combined', label: WS.combined }, ...e.clients.filter((c) => c.client !== null).map((c) => {
    const acts = plan !== null && !all ? actionsOn(c.holdingIds, plan) : [];
    const amount = moneyText(c.paise, unit);
    return { value: c.client as string, label: acts.length > 0 ? `${c.label} (${amount} ${unitName(unit)}, ${acts.join(', ')})` : clientOption(c.label, amount, unit) };
  })];
}

/** What the percent box of the "+ Add fund" form is of, in paise: what the client chosen holds of the fund, or all clients together (CR-0070). */
export function addFormBase(e: FundEntry, choice: string): Paise {
  const { client } = holdingsFor(e, choice);
  return e.clients.reduce((sum, c) => sum + (client === 'combined' || c.client === client ? c.paise : 0), 0);
}

/** The row the "+ Add fund" form gives the store (the store gives the id). Partial Rebalance and Top-Up need a quantity. */
export function addRowInput(e: FundEntry, choice: string, action: HeldAction, q: Quantity | null): ScenarioRowInput | null {
  const { holdingIds, client } = holdingsFor(e, choice);
  switch (action) {
    case 'Exit': return { action, holdingIds, client, destinations: [], rationale: '' };
    case 'Retain': return { action, holdingIds, client, rationale: '' };
    case 'Partial Rebalance': return q ? { action, holdingIds, client, redeem: q, destinations: [], rationale: '' } : null;
    case 'Top-Up': return q ? { action, holdingIds, client, add: q, rationale: '' } : null;
  }
}

/**
 * D99 (B4): a held row with another action. Exit to Partial Rebalance starts at 100.00 %; Partial Rebalance and Top-Up carry
 * the figure typed, as it is; a change to Top-Up with no figure typed adds 0 and a change to Partial Rebalance with none
 * redeems 0 (the engine refuses or shows them beside the row); to Exit or Retain the figure is dropped; Retain and Top-Up
 * keep no proposed funds and no "When to sell"; the rationale, the holdings and the client are kept. Null: the same action, or a New Addition.
 */
export function changeAction(row: ScenarioRow, to: HeldAction): ScenarioRowInput | null {
  if (row.action === 'New Addition' || row.action === to) return null;
  const { holdingIds, client, rationale } = row;
  const typed: Quantity | null = row.action === 'Partial Rebalance' ? row.redeem : row.action === 'Top-Up' ? row.add : null;
  const dests = row.action === 'Exit' || row.action === 'Partial Rebalance' ? row.destinations : [];
  const when = (row.action === 'Exit' || row.action === 'Partial Rebalance') && row.when ? { when: row.when } : {};
  switch (to) {
    case 'Exit': return { action: 'Exit', holdingIds, client, destinations: dests, rationale, ...when };
    case 'Retain': return { action: 'Retain', holdingIds, client, rationale };
    case 'Partial Rebalance': {
      const redeem: Quantity = row.action === 'Exit' ? { basis: 'pct', bp: 10000 } : typed ?? { basis: 'amount', paise: 0 };
      return { action: 'Partial Rebalance', holdingIds, client, redeem, destinations: dests, rationale, ...when };
    }
    case 'Top-Up': return { action: 'Top-Up', holdingIds, client, add: typed ?? { basis: 'amount', paise: 0 }, rationale };
  }
}

/** CR-0070: when a sale is carried out, one small choice in the row's own line; it moves no figure of the plan (the plan in stages reads it). */
export const WHEN_LABEL = 'When to sell';
export const WHEN_OPTIONS: readonly { value: SaleWhen | ''; label: string }[] = [
  { value: '', label: 'As soon as long term' }, { value: 'now', label: 'Now' }, { value: 'march', label: 'In March, once long term' }, { value: 'later', label: 'Next financial year' },
];

/** A sale with another "When to sell" ('' for the rule: each unit once it is long term), or null for any other row, any other word, or no change. */
export function withWhen(row: ScenarioRow, value: string): ScenarioRowInput | null {
  if ((row.action !== 'Exit' && row.action !== 'Partial Rebalance') || value === (row.when ?? '')) return null;
  const to = WHEN_OPTIONS.find((o) => o.value === value);
  if (!to) return null;
  const { id: _id, when: _was, ...rest } = row;
  return to.value === '' ? rest : { ...rest, when: to.value };
}

/** A row with its quantity replaced (the typed field is the plan's quantity), or null for a row that has none. */
export function withQuantity(row: ScenarioRow, q: Quantity): ScenarioRowInput | null {
  const { id: _id, ...rest } = row;
  if (rest.action === 'Partial Rebalance') return { ...rest, redeem: q };
  if (rest.action === 'Top-Up' || rest.action === 'New Addition') return { ...rest, add: q };
  return null;
}

// ---------- part 2 (W-139): proposed funds and the New Addition row; each change is one plan-row-change ----------

/** A redeemed row (Exit, Partial Rebalance) with its proposed funds replaced, or null for any other row. */
function withDestinations(row: ScenarioRow, destinations: Destination[]): ScenarioRowInput | null {
  if (row.action !== 'Exit' && row.action !== 'Partial Rebalance') return null;
  const { id: _id, ...rest } = row;
  return { ...rest, destinations } as ScenarioRowInput;
}

/** A proposed fund added to a redeemed row: share 0 until a figure is typed (no default figure; the engine reads 0 as no
 * money, and the row's "Unallocated" line says what is left). */
export function withDestinationAdded(row: ScenarioRow, fund: FundChoice): ScenarioRowInput | null {
  if (row.action !== 'Exit' && row.action !== 'Partial Rebalance') return null;
  return withDestinations(row, [...row.destinations, { fund, share: { basis: 'amount', paise: 0 } }]);
}

/** Proposed fund `j` with its typed share (an amount, or a percent of the row's release), or null. */
export function withDestinationShare(row: ScenarioRow, j: number, share: Quantity): ScenarioRowInput | null {
  if ((row.action !== 'Exit' && row.action !== 'Partial Rebalance') || !row.destinations[j]) return null;
  return withDestinations(row, row.destinations.map((d, k) => (k === j ? { fund: d.fund, share } : d)));
}

/**
 * W-276: proposed fund `j` with all of the row's money that the other proposed funds leave (`release`: what the row's share boxes are of,
 * DestVM.release). The only fund of the row takes 100 % of the release; beside others it takes the amount left, to the paisa: more than it
 * has, or less where the funds take more than the units bring (D487). Null when nothing is left.
 */
export function withDestinationRest(row: ScenarioRow, j: number, release: Paise): ScenarioRowInput | null {
  if ((row.action !== 'Exit' && row.action !== 'Partial Rebalance') || !row.destinations[j] || release <= 0) return null;
  if (row.destinations.length === 1) return withDestinationShare(row, j, { basis: 'pct', bp: 10000 });
  const others = destinationAmounts(row.destinations.map((d, k) => (k === j ? { fund: d.fund, share: { basis: 'amount' as const, paise: 0 } } : d)), release);
  const left = release - others.reduce((sum, x) => sum + x, 0);
  return left > 0 ? withDestinationShare(row, j, { basis: 'amount', paise: left }) : null;
}

/** Proposed fund `j` removed, or null. */
export function withoutDestination(row: ScenarioRow, j: number): ScenarioRowInput | null {
  if ((row.action !== 'Exit' && row.action !== 'Partial Rebalance') || !row.destinations[j]) return null;
  return withDestinations(row, row.destinations.filter((_, k) => k !== j));
}

/**
 * The New Addition row a pick gives (D68 M3: it names its client; '' when a family of several clients has none chosen yet,
 * which the engine refuses beside the row). D120 (b): with no amount typed yet it is kept with 0, which the engine refuses
 * "an addition must be above zero" beside the row, so the row never vanishes.
 */
export function newAdditionInput(fund: FundChoice, client: string): ScenarioRowInput {
  return { action: 'New Addition', fund, client: client as ClientId, add: { basis: 'amount', paise: 0 }, rationale: '' };
}

/** A New Addition with another client, or null when nothing changes. */
export function withNewAdditionClient(row: ScenarioRow, client: string): ScenarioRowInput | null {
  if (row.action !== 'New Addition' || row.client === client) return null;
  const { id: _id, ...rest } = row;
  return { ...rest, client: client as ClientId };
}

// ---------- linking a separate Top-Up or New Addition to an exit (W-276, CR-0053) ----------

/** The one client all of a held row's holdings belong to, or null (several clients, or a holding with no client). */
function soleClient(row: ScenarioRow, byId: ReadonlyMap<HoldingId, Holding>): ClientId | null {
  if (row.action === 'New Addition') return row.client === '' ? null : row.client;
  const ids = new Set(row.holdingIds.map((id) => byId.get(id)?.clientId ?? null));
  return ids.size === 1 ? [...ids][0]! : null;
}

export type LinkOffer = { exitRowId: string; question: string };
/** At most this many exits are offered for one row; those of the same amount come first. */
export const LINK_MAX = 3;

/** The share of `exit`'s money a separate row's amount is, or null when the exit does not release that much. Two amounts that read
 * the same on the screen are the same money: the whole release (an amount typed from the screen has two decimals). */
function linkShare(amount: Paise, release: Paise, unit: DisplayUnit): Quantity | null {
  if (amount <= 0 || release <= 0) return null;
  if (moneyText(amount, unit) === moneyText(release, unit)) return { basis: 'pct', bp: 10000 };
  return amount < release ? { basis: 'amount', paise: amount } : null;
}

/**
 * The exits a separate Top-Up or New Addition can be funded from: an Exit with no proposed fund, of the same one client, that
 * releases at least the row's amount. An offer only: nothing is linked without the analyst's click.
 */
export function linkOffers(row: ScenarioRow, plan: ScenarioPlan, byId: ReadonlyMap<HoldingId, Holding>, unit: DisplayUnit): LinkOffer[] {
  if (row.action !== 'Top-Up' && row.action !== 'New Addition') return [];
  const client = soleClient(row, byId);
  if (client === null) return [];
  const amount = rowAmount(row, rowBase(row, byId));
  const offers = plan.rows.flatMap((x) => {
    if (x.action !== 'Exit' || x.destinations.length > 0 || soleClient(x, byId) !== client) return [];
    const share = linkShare(amount, rowBase(x, byId), unit);
    return share ? [{ exitRowId: x.id as string, question: linkQuestion(describeHoldings(x.holdingIds, byId).name), whole: share.basis === 'pct' }] : [];
  });
  return [...offers.filter((o) => o.whole), ...offers.filter((o) => !o.whole)].slice(0, LINK_MAX).map(({ exitRowId, question }) => ({ exitRowId, question }));
}

/** The exit row with the separate row's fund as its proposed fund, for its amount; the separate row is then removed by the caller.
 * Its rationale is kept after the exit's, under its own fund's name: it speaks of that fund, not of the one sold. Null when the link is not one linkOffers makes. */
export function withLinkedRow(exit: ScenarioRow, row: ScenarioRow, byId: ReadonlyMap<HoldingId, Holding>, unit: DisplayUnit): ScenarioRowInput | null {
  if (exit.action !== 'Exit' || (row.action !== 'Top-Up' && row.action !== 'New Addition')) return null;
  const share = linkShare(rowAmount(row, rowBase(row, byId)), rowBase(exit, byId), unit);
  if (!share) return null;
  const fund: FundChoice = row.action === 'Top-Up' ? { kind: 'held', holdingIds: [...row.holdingIds] } : row.fund;
  const { id: _id, ...rest } = exit;
  const own = row.rationale.trim() === '' ? '' : `${choiceInfo(fund, byId, null).name}: ${row.rationale}`;
  return { ...rest, destinations: [...exit.destinations, { fund, share }], rationale: [exit.rationale, own].filter((x) => x.trim() !== '').join(' ') };
}

/** What the screen says when the link moved the amount to the whole release (the two only read the same), else null. */
export function linkMoved(exit: ScenarioRow, row: ScenarioRow, byId: ReadonlyMap<HoldingId, Holding>, unit: DisplayUnit): string | null {
  const amount = rowAmount(row, rowBase(row, byId));
  const release = rowBase(exit, byId);
  return linkShare(amount, release, unit)?.basis === 'pct' && amount !== release ? linkMovedText(release) : null;
}

// ---------- the fund picker (W-139 item 3; D96, D100, TC-18 C2 to C5) ----------

/** W-276: a fund the clients of a redeemed row hold already, offered before the fund list. */
export type HeldPick = { name: string; meta: string; choice: FundChoice; holdingIds: readonly HoldingId[] };

/**
 * W-276: the funds the row's own clients hold, by name, for its picker: every holding of the review the money can go into, also one
 * the fund list does not have. Not offered: the fund the money leaves, a fund another row redeems (the engine takes no money into it),
 * and a holding with no market value, or one of zero or below.
 */
export function heldPicks(row: ScenarioRow, plan: ScenarioPlan, entries: readonly FundEntry[], byId: ReadonlyMap<HoldingId, Holding>, unit: DisplayUnit): HeldPick[] {
  if (row.action !== 'Exit' && row.action !== 'Partial Rebalance') return [];
  const funders = new Set(row.holdingIds.map((id) => byId.get(id)?.clientId ?? null));
  const redeemed = new Set(plan.rows.flatMap((r) => (r.action === 'Exit' || r.action === 'Partial Rebalance' ? r.holdingIds : [])));
  return entries.flatMap((e): HeldPick[] => {
    if (e.own || row.holdingIds.some((id) => e.holdingIds.includes(id))) return [];
    const theirs = e.clients.filter((c) => funders.has(c.client));
    const own = theirs.filter((c) => c.paise > 0);
    if (own.length === 0 || theirs.some((c) => c.holdingIds.some((id) => redeemed.has(id)))) return [];
    const now = moneyText(own.reduce((sum, c) => sum + c.paise, 0), unit);
    const who = own.length < funders.size ? ` by ${own.map((c) => c.label).join(', ')}` : '';
    return [{ name: e.name, meta: `${e.group} · held${who}: ${now} ${unitName(unit)} now`, choice: { kind: 'held', holdingIds: [...e.holdingIds] }, holdingIds: e.holdingIds }];
  }).sort((a, b) => { const x = a.name.toLowerCase(); const y = b.name.toLowerCase(); return x < y ? -1 : x > y ? 1 : 0; });
}

const LOWER = new WeakMap<readonly FundListEntry[], { lower: string[]; squashed: string[] }>();
/** The list's names lower-cased (and without spaces, for C4), cached per list array: the store hands the same array until
 * the review or the monitors change (Store.fundList), so the copy is made once per list. */
function namesOf(list: readonly FundListEntry[]): { lower: string[]; squashed: string[] } {
  let c = LOWER.get(list);
  if (!c) {
    const lower = list.map((e) => e.choice.name.toLowerCase());
    c = { lower, squashed: lower.map((n) => n.replace(/\s+/g, '')) };
    LOWER.set(list, c);
  }
  return c;
}

/** The positions of the entries whose name holds every typed word, case ignored, in the list's own order (W-131 sorts by
 * name). An empty text matches every entry. */
export function filterFundList(list: readonly FundListEntry[], query: string): number[] {
  const words = query.toLowerCase().split(/\s+/).filter((w) => w !== '');
  const { lower } = namesOf(list);
  const out: number[] = [];
  for (let i = 0; i < lower.length; i++) {
    const n = lower[i]!;
    let ok = true;
    for (const w of words) if (!n.includes(w)) { ok = false; break; }
    if (ok) out.push(i);
  }
  return out;
}

export type PickResult = { i: number; name: string; meta: string; choice: FundChoice };
export type PickerVM = {
  /** L2, for the polite status. */
  status: string;
  results: PickResult[];
  /** W-276: the funds the row's clients hold that match, before the fund list (empty for a New Addition). */
  held: PickResult[];
  /** L1 when more than PICK_MAX match, else null. */
  more: string | null;
  /** L3: the typed text and what it gives, or null when it is empty or a listed name equals it (C4). */
  typed: { text: string; choice: FundChoice } | null;
};
export type PickContext = { holdings: readonly Holding[]; clients: readonly { id: ClientId; label: string; displayLabel?: string | null }[] };

/** The words of a result after its name: its product, its plan (C3), "Not classified: <reason>", the clients that hold it
 * ("held by <client>, <client>", from the review's clients, C5) and a client whose holdings of it are all below zero as
 * "(<client>, value below zero)" (D116's words). */
function resultMeta(e: FundListEntry, ctx: PickContext, byId: ReadonlyMap<HoldingId, Holding>, client: string | null): string {
  const name = clientNamer(ctx.clients);
  const held: string[] = [];
  const below: string[] = [];
  for (const hb of e.heldBy as HeldBy[]) {
    const hs = hb.holdingIds.map((id) => byId.get(id)).filter((h): h is Holding => h !== undefined);
    const label = name(hb.clientId, hs[0] ?? null);
    if (label === '') continue;
    if (hs.length > 0 && hs.every((h) => (paiseOfHolding(h) ?? 0) < 0)) below.push(`(${label}, value below zero)`);
    else held.push(label);
  }
  const plan = e.choice.list === 'MF_PERF' ? WS.regular : e.choice.list === 'MF_PERF_DIRECT' ? WS.direct : null;
  // D127 (4): the New Addition's client (when chosen) is told BEFORE the pick that it holds the fund ("held: use Top-Up"),
  // or holds it only as an excluded holding ("held, excluded from this review": a new line may be opened beside it)
  let mark: string | null = null;
  if (client !== null && client !== '') {
    const own = e.heldBy.find((x) => x.clientId === client);
    if (own) {
      // V-145b F6: no "use Top-Up" when every included holding of this client in the fund is below zero (the engine refuses
      // that Top-Up); the "(<client>, value below zero)" mark above stays
      const hs = own.holdingIds.map((id) => byId.get(id)).filter((h): h is Holding => h !== undefined);
      if (!(hs.length > 0 && hs.every((h) => (paiseOfHolding(h) ?? 0) < 0))) mark = WS.heldUseTopUp;
    }
    else if (ctx.holdings.some((h) => h.clientId === client && h.inclusion.status !== 'included' && holdsListedFund({ ...h, inclusion: { status: 'included' } }, e.choice))) mark = WS.heldExcluded;
  }
  return [
    e.choice.product, plan, e.notClassified !== null ? `${NOT_CLASSIFIED_LABEL}: ${e.notClassified}` : e.choice.assetClass,
    held.length > 0 ? `held by ${held.join(', ')}` : null, ...below, mark,
  ].filter((x): x is string => x !== null && x !== '').map(plainText).join(' · ');
}

/**
 * The picker for a text: L2, the first PICK_MAX matches (each handed as heldChoice: a held entry as its holdings, never the
 * bare listed choice, W-136's known limit), L1 for the rest, and L3 unless the text is empty or a listed name equals it
 * ignoring case and spaces (C4). L3 gives typedChoice: a text equal to a listed key is that entry (as heldChoice when
 * held); anything else a typed name with no data. `list` null: no fund list in this wiring (L3 only).
 */
export function pickerVM(list: readonly FundListEntry[] | null, query: string, ctx: PickContext, client: string | null = null, heldFunds: readonly HeldPick[] = []): PickerVM {
  const entries = list ?? [];
  // W-276: a fund offered as held is not offered a second time from the list, so it is found by the base file's name for it and
  // by the list's, which is shown where the two differ
  const heldIds = new Set(heldFunds.flatMap((x) => x.holdingIds));
  const hits = filterFundList(entries, query).filter((i) => !entries[i]!.heldHoldingIds.some((id) => heldIds.has(id)));
  const words = query.toLowerCase().split(/\s+/).filter((w) => w !== '');
  const squash = (t: string): string => t.toLowerCase().replace(/\s+/g, '');
  const heldEntries = heldFunds.length === 0 ? [] : entries.filter((e) => e.heldHoldingIds.some((id) => heldIds.has(id)));
  const held = heldFunds.flatMap((x, i): PickResult[] => {
    const listed = heldEntries.filter((e) => e.heldHoldingIds.some((id) => x.holdingIds.includes(id))).map((e) => plainText(e.choice.name)).filter((n) => squash(n) !== squash(x.name));
    if (![x.name, ...listed].some((n) => words.every((w) => n.toLowerCase().includes(w)))) return [];
    return [{ i, name: x.name, meta: listed.length > 0 ? `${x.meta} · ${listedAs(listed)}` : x.meta, choice: x.choice }];
  });
  const byId = new Map(ctx.holdings.map((h) => [h.id, h] as const));
  const results = hits.slice(0, PICK_MAX).map((i): PickResult => {
    const e = entries[i]!;
    return { i, name: plainText(e.choice.name), meta: resultMeta(e, ctx, byId, client), choice: heldChoice(e) };
  });
  const text = query.replace(/\s+/g, ' ').replace(/^ | $/g, '');
  const squashed = text.toLowerCase().replace(/\s+/g, '');
  let typed: PickerVM['typed'] = null;
  if (text !== '' && !namesOf(entries).squashed.includes(squashed) && !heldFunds.some((x) => squash(x.name) === squashed)) {
    const t = typedChoice(text, entries);
    if (t) typed = { text, choice: t.kind === 'listed' ? heldChoice(t.entry) : t.choice };
  }
  return { status: l2(hits.length + held.length), results, held, more: hits.length > PICK_MAX ? l1(hits.length - PICK_MAX) : null, typed };
}

/** What a fund choice shows in a row: its name, "Existing" when the family holds it (live :10191), "Not classified: <reason>"
 * where the list (or the typed name, or K3) gives no asset class, and the three classification columns. A held fund shows
 * its first holding's classification (the engine's template, D75); a listed fund the list's CURRENT entry (planAgainstList's
 * reading, D96 K); a listed fund no longer in the list reads as a typed name with K3 (D100). */
export type ChoiceInfo = { name: string; existing: boolean; heldBy: string | null; note: string | null; category: string; product: string; asset: string };
/** D127 (4), V-145b F1: for a proposed fund, `funders` are the clients of the row's holdings: "Existing" only when every one
 * of them holds the fund (the money then goes into their own holding); a fund only ANOTHER client holds reads "held by
 * <client>" (the engine opens a new line). Without funders (a New Addition, a kept row) neither is shown. */
export function choiceInfo(fund: FundChoice, byId: ReadonlyMap<HoldingId, Holding>, list: readonly FundListEntry[] | null,
  funders: readonly (ClientId | null)[] | null = null, names: ClientNames = clientNamer([])): ChoiceInfo {
  const marks = (holders: { client: ClientId | null; h: Holding | null }[]): { existing: boolean; heldBy: string | null } => {
    if (funders === null || funders.length === 0 || holders.length === 0) return { existing: false, heldBy: null };
    if (funders.every((f) => holders.some((x) => x.client === f))) return { existing: true, heldBy: null };
    const labels = [...new Set(holders.map((x) => names(x.client, x.h)).filter((l) => l !== ''))];
    return { existing: false, heldBy: labels.length > 0 ? `held by ${labels.join(', ')}` : null };
  };
  if (fund.kind === 'held') {
    const d = describeHoldings(fund.holdingIds, byId);
    const m = marks(d.hs.filter((h) => h.inclusion.status === 'included').map((h) => ({ client: h.clientId, h })));
    return { name: d.name, ...m, note: null, category: d.category, product: d.product, asset: d.asset };
  }
  if (fund.kind === 'listed') {
    const e = list === null ? null : list.find((x) => x.choice.key === fund.key) ?? null;
    if (list !== null && e === null) {
      return { name: plainText(fund.name), existing: false, heldBy: null, note: `${NOT_CLASSIFIED_LABEL}: ${WS.k3}`, category: '', product: NOT_CLASSIFIED, asset: NOT_CLASSIFIED };
    }
    const c = e ? e.choice : fund;
    return {
      name: plainText(c.name), ...marks((e?.heldBy ?? []).map((x) => ({ client: x.clientId, h: byId.get(x.holdingIds[0]!) ?? null }))), note: e && e.notClassified !== null ? `${NOT_CLASSIFIED_LABEL}: ${e.notClassified}` : null,
      category: plainText(c.category ?? ''), product: plainText(c.product ?? NOT_CLASSIFIED), asset: plainText(c.assetClass ?? NOT_CLASSIFIED),
    };
  }
  return { name: plainText(fund.name), existing: false, heldBy: null, note: `${NOT_CLASSIFIED_LABEL}: ${NOT_CLASSIFIED_REASON.typed}`, category: '', product: NOT_CLASSIFIED, asset: NOT_CLASSIFIED };
}

/** A row with another client choice of its entry (its quantity as typed), or null when nothing changes. */
export function withClient(row: ScenarioRow, e: FundEntry, choice: string): ScenarioRowInput | null {
  if (row.action === 'New Addition') return null;
  const { holdingIds, client } = holdingsFor(e, choice);
  if (client === row.client && holdingIds.join('|') === row.holdingIds.join('|')) return null;
  const { id: _id, ...rest } = row;
  return { ...rest, holdingIds, client } as ScenarioRowInput;
}

export function withRationale(row: ScenarioRow, text: string): ScenarioRowInput | null {
  if (text === row.rationale) return null;
  const { id: _id, ...rest } = row;
  return { ...rest, rationale: text } as ScenarioRowInput;
}

// ---------- the view-model ----------

export type BoxVM = { action: ScenarioAction; slug: string; count: number; countText: string; amountText: string; pctText: string; addable: boolean };
/** A quantity in its two boxes: `basis` is the one typed, the plan's; the other is worked from it. */
export type LinkedBoxes = { basis: 'amount' | 'pct'; amount: string; pct: string };
export type AmountCell =
  | { kind: 'exit'; text: string; pct: string }
  | ({ kind: 'qty' } & LinkedBoxes)
  | { kind: 'retain' }
  /** A New Addition's two boxes (CR-0070; an amount alone before, W-139). */
  | ({ kind: 'add' } & LinkedBoxes);
/** CR-0070 (D467): what a row's percent box is of: its label, its base in paise, and the base as "of <amount>" where the row shows it nowhere else. */
export type PctOfVM = { label: string; base: Paise | null; text: string | null };
/** W-139: one proposed fund of a redeemed row; `cell` is its linked amount and share (the typed one stored, the other shown
 * from the engine's destinationAmounts and pctOf of the row's release). */
export type DestVM = ChoiceInfo & {
  j: number; cell: Extract<AmountCell, { kind: 'qty' }>;
  /** What the share is of, in paise: the row's release as typed, or what its units come to where that is another sum (bringsOf). */
  release: Paise;
  /** As RowVM.worked, .share (of the row's money) and .units. */ worked: string; share: string; units: string | null;
  /** ReinvestVM.rest is offered at this fund: it can take, or give up, the whole of it. */ rest: boolean;
};
/** W-276: what "Reinvest in" says under a redeemed row: the money released and the money without a fund (both null while the plan is
 * refused), and the sentence shown while no fund is chosen (null once one is); `rest`: the one click for what is left, or too much (D487). */
export type ReinvestVM = { released: string | null; empty: string | null; rest: string | null };
export type RowVM = {
  rowId: string;
  /** The store's row id as an id-safe word ("row:3" -> "3"): element ids stay with the row when rows move. */
  key: string;
  n: number;
  name: string;
  clientText: string;
  /** `whole`: the client chosen, where the narrow list cannot show the whole name (CR-0073); else null. */
  clientSelect: { options: { value: string; label: string }[]; value: string; whole: string | null } | null;
  category: string;
  product: string;
  asset: string;
  action: ScenarioAction;
  amount: AmountCell;
  /** CR-0070: the money the plan moves for the row, with all its digits, as the exports print it: a sale's units at their value, and those of
   * a purchase in whole units (D510), so that the rows add up to the totals; a box keeps what was typed. '' for a Retain. */
  worked: string;
  /** The percent that money is, to two decimals, of what the row's percent is of: the one the exports print beside it (a percent typed can
   * come to another in whole units: D487). '' for a Retain, and where what it is of is not known. */
  share: string;
  /** CR-0070: the units the row sells, or buys at the review's value per unit ("32,400.123 units"; D487: "7 whole units"), with their money
   * in rupees where that is another sum than typed, and what a sale brings less than its proposed funds take; CR-0073: that the holding is
   * worked in rupees, and why; null: nothing moves, or the amount buys a holding new to its client that does not go in whole units. */
  units: string | null;
  /** "of <base>" (:10171); null for a row whose holdings are gone. */
  ofText: string | null;
  /** CR-0070: what the percent box is of; null for a row without one (Exit, Retain). */
  pctOf: PctOfVM | null;
  rationale: string;
  refusal: string | null;
  /** W-139: the proposed funds of an Exit or Partial Rebalance row; null for the other actions. */
  dests: DestVM[] | null;
  /** W-139: "Unallocated <x> <unit>" under a redeemed row whose proposed funds take less than its release (plan applied). */
  unallocated: string | null;
  /** W-276: the place "Reinvest in" of an Exit or Partial Rebalance row; null for the other actions. */
  reinvest: ReinvestVM | null;
  /** W-276: the exits this separate Top-Up or New Addition can be funded from (an offer; empty for the other rows). */
  links: LinkOffer[];
  /** W-139: a New Addition's "Not classified: <reason>" (typed, K3, or the list's reason), else null. */
  note: string | null;
  /** W-192: the row's money in paise as the Amount column shows it, for the screen's sort only; null where the column is blank
   * (Retain, a New Addition whose percent has no client yet). */
  sortAmount: number | null;
  /** CR-0070: a sale's "When to sell" ('' for the rule); null for the other actions. */
  when: SaleWhen | '' | null;
};
/** CR-0070: one holding an applied plan changes, in units, for the workbook: its units on file, the value of one in rupees, sold, bought and
 * left, and that they are whole ones (D487); nothing but the note for one worked in rupees and for one bought at the NAV of the day. */
export type UnitMoveVM = { client: string; name: string; folio: string; held: number | null; perUnit: number | null; sold: number | null; bought: number | null; left: number | null; note: string | null };
/** `full`: the text with all its digits, for a cell of the workbook that others add up to. */
export type StripItem = { id: string; label: string; text: string; full: string; negative: boolean };
export type KeptRowVM = { key: string; n: number; clientText: string; name: string; category: string; product: string; asset: string; action: ScenarioAction; rationale: string };
export type WorksheetVM =
  | { kind: 'none'; lead: string }
  | { kind: 'kept'; lead: string; rows: KeptRowVM[] }
  | {
      kind: 'review'; unit: DisplayUnit; boxes: BoxVM[]; entries: FundEntry[]; plan: ScenarioPlan; refused: boolean;
      rows: RowVM[]; strip: StripItem[]; line: string | null; cash: boolean;
      /** CR-0070: what the units under the amounts are (a sentence or more, once), or null; each holding the applied plan changes, in units. */
      unitsNote: string | null; moves: UnitMoveVM[];
      /** W-139: the fund list in use now (the store's) and what the picker names clients from. */
      list: readonly FundListEntry[] | null; pick: PickContext;
      /** W-139: the New Addition client choice: the review's clients (no "All clients (combined)", D68 M3). */
      clients: { value: string; label: string }[];
    };

/** D120 (a): what section 6 reads from the store: Store.scenarioStatus() (the plan read against the fund list in use now)
 * and Store.fundList(). Never the selectors with no list. */
export type WsRead = { status: ScenarioStatus; list: readonly FundListEntry[] | null };

export const slugOf = (a: string): string => a.toLowerCase().replace(/[^a-z]+/g, '-');
const rowKey = (id: string): string => id.replace(/[^A-Za-z0-9]+/g, '-').replace(/^row-/, '');

/** What a row's percent is of, in paise: the market value of its holdings; a New Addition, the portfolio of the client it names (CR-0070). */
export function rowBase(row: ScenarioRow, byId: ReadonlyMap<HoldingId, Holding>): Paise {
  if (row.action === 'New Addition') return portfolioPaise(byId.values(), row.client);
  return row.holdingIds.reduce((s, id) => {
    const h = byId.get(id);
    return s + (h ? paiseOfHolding(h) ?? 0 : 0);
  }, 0);
}

/** CR-0073: the list of clients in a row is narrow, so that the plan fits a screen of 1280 px; a name longer than it shows stands under it. */
const CLIENT_LIST_SHOWS = 14;
const wholeName = (name: string): string | null => (name.length > CLIENT_LIST_SHOWS ? name : null);

/** A row's money as typed, from what its percent is of (rowBase): Exit and Partial Rebalance the release, Top-Up and New
 * Addition what is added, Retain the value of its holdings (it moves nothing). The engine reads it the same way (amountOf),
 * then works a sale in units (saleOf). */
export function rowAmount(row: ScenarioRow, base: Paise): Paise {
  switch (row.action) {
    case 'Exit': case 'Retain': return base;
    case 'Partial Rebalance': return amountOf(row.redeem, base);
    case 'Top-Up': case 'New Addition': return amountOf(row.add, base);
  }
}

function describeHoldings(ids: readonly HoldingId[], byId: ReadonlyMap<HoldingId, Holding>) {
  const hs = ids.map((id) => byId.get(id)).filter((h): h is Holding => h !== undefined);
  const h = hs[0] ?? null;
  return {
    hs,
    name: h ? plainText(h.instrumentName) : '',
    category: h ? plainText(h.categoryLabel ?? '') : '',
    product: h ? plainText(h.product ?? '') : '',
    asset: h ? plainText(h.assetClass ?? h.assetLabel ?? '') : '',
  };
}

/** CR-0073: why money that moves in `mine`, holdings of the clients whose money it is, has no units: the file gives a holding none, or a few
 * large ones (rupeesWhy); said also where that is so of one of them, as a row then has no units to show. Null: they are worked in units, or
 * the clients do not hold the fund yet. */
function rupeesOnly(mine: readonly Holding[]): string | null {
  const why = mine.map(rupeesWhy).filter((w) => w !== null);
  if (why.length === 0) return null;
  const says = why.every((w) => w === 'large-unit') ? WS.largeUnits : WS.noUnits;
  return why.length === mine.length ? says : `in part, ${says}`;
}

/**
 * What the plan moves for an amount, read only under its box: the units (whole ones say so), or that it is worked in rupees; and the money in
 * rupees where it is another sum than `typed` by more than Rs 100. `of`: the holdings sold, bought into, or that give a new one its value per
 * unit; `mine`: those of them the clients whose money it is hold. Null: nothing to say.
 */
function movedText(m: Moved, typed: Paise, of: readonly Holding[], mine: readonly Holding[] = of): string | null {
  const rupees = m.units === null && m.paise > 0 ? rupeesOnly(mine) : null;
  return [
    ...(rupees !== null ? [rupees] : m.units ? [inWholeUnits(of) && Number.isInteger(m.units) ? wholeUnitsLine(m.units) : unitsLine(m.units)] : []),
    ...(Math.abs(m.paise - typed) > CARRIED_PAISE ? [rupeesText(m.paise)] : []),
  ].join(', ') || null;
}

/** The note of a holding the plan moves in whole units. */
export const WHOLE_UNITS = 'whole units';
/** Each holding an applied plan changes, in units, in the order of its changes: the review's holdings, then the new ones. */
function unitMoves(o: Extract<ScenarioOutcome, { kind: 'applied' }>, byId: ReadonlyMap<HoldingId, Holding>, names: ClientNames): UnitMoveVM[] {
  const after = new Map(o.after.map((h) => [h.id, h] as const));
  const plain = (u: number): number => Math.round(u * 1e6) / 1e6; // a difference without the last digits a computer adds
  return o.changes.map(({ holdingId, units: u }): UnitMoveVM => {
    const h = byId.get(holdingId) ?? after.get(holdingId)!;
    const row = { client: names(h.clientId, h), name: plainText(h.instrumentName), folio: h.folios.join(', ') };
    if (!u) return { ...row, held: null, perUnit: null, sold: null, bought: null, left: null, note: byId.has(holdingId) ? IN_RUPEES[rupeesWhy(h) ?? 'no-value'] : UNITS_AT_PURCHASE };
    const [sold, bought] = u.after < u.before ? [plain(u.before - u.after), null] : [null, plain(u.after - u.before)];
    return { ...row, held: u.before, perUnit: (valuePerUnit(h) ?? 0) / 100, sold, bought, left: u.after, note: unitStep(h) === 1 && Number.isInteger(sold ?? bought) ? WHOLE_UNITS : null };
  });
}

/** The worksheet of section 6 for the state and what the store reads (D120 (a): `read` is Store.scenarioStatus() and
 * Store.fundList()). Order (B7): the plan kept without a review, then "nothing yet", then the review. */
export function worksheetVM(s: AppState, read: WsRead): WorksheetVM {
  const status = read.status;
  const plan = s.scenario.plan;
  if (!s.review) {
    if (status.kind !== 'kept-without-review') return { kind: 'none', lead: WS.empty };
    const base = s.upload.loaded?.base;
    const byId = new Map((base?.holdings ?? []).map((h) => [h.id, h] as const));
    const name = clientNamer([]);
    const rows = plan.rows.map((row, i): KeptRowVM => {
      if (row.action === 'New Addition') {
        // W-139: a New Addition is named by its fund (as stored: no list is read without a review)
        const c = choiceInfo(row.fund, byId, null);
        const holder = byId.size > 0 ? [...byId.values()].find((h) => h.clientId === row.client) : undefined;
        return { key: rowKey(row.id), n: i + 1, clientText: holder ? name(null, holder) : '', name: c.name, category: c.category, product: c.product, asset: c.asset, action: row.action, rationale: row.rationale };
      }
      const d = describeHoldings(row.holdingIds, byId);
      const clientIds = [...new Set(d.hs.map((h) => h.clientId))];
      const clientText = row.client === 'combined' && clientIds.length > 1 ? WS.combined : d.hs[0] ? name(null, d.hs[0]) : '';
      return { key: rowKey(row.id), n: i + 1, clientText, name: d.name, category: d.category, product: d.product, asset: d.asset, action: row.action, rationale: row.rationale };
    });
    return { kind: 'kept', lead: status.failed !== null ? WS.k1 : WS.k2, rows };
  }

  const review = s.review;
  const unit = review.displayUnit;
  const list = read.list;
  const byId = new Map(review.holdings.map((h) => [h.id, h] as const));
  const entries = fundEntries(review.holdings, review.clients);
  const names = clientNamer(review.clients);
  const clients = review.clients.map((c) => ({ value: c.id as string, label: names(c.id, null) }));
  const outcome = status.kind === 'outcome' ? status.outcome : null;
  const refused = outcome?.kind === 'refused';
  // D125 (1): an EMPTY client of a New Addition reads "choose the client"; the engine's sentence stays for a client id that
  // really is not in the review
  const emptyClient = new Set(plan.rows.filter((r) => r.action === 'New Addition' && r.client === '').map((r) => r.id as string));
  const refusalOf = new Map((outcome?.kind === 'refused' ? outcome.refusals : []).map((r) => [r.rowId as string, r] as const));
  const portfolio = review.holdings.reduce((sum, h) => sum + (paiseOfHolding(h) ?? 0), 0);
  const movedBy = new Map((outcome?.kind === 'applied' ? outcome.rows : []).map((r) => [r.rowId as string, r] as const));

  // the boxes: each action's rows, their money and its share of the portfolio
  const perAction = new Map<ScenarioAction, { count: number; paise: Paise }>(ACTIONS.map((a) => [a, { count: 0, paise: 0 }]));
  // W-276: an offer only between two rows the engine accepts
  const linksOf = (row: ScenarioRow): LinkOffer[] => (refusalOf.has(row.id) ? [] : linkOffers(row, plan, byId, unit).filter((o) => !refusalOf.has(o.exitRowId)));
  /** The holdings a proposed fund's money goes into, where its clients hold it. */
  const holdersOf = (f: FundChoice): Holding[] => review.holdings.filter((h) => (f.kind === 'held' ? f.holdingIds.includes(h.id) : f.kind === 'listed' && holdsListedFund(h, f)));
  const rows: RowVM[] = plan.rows.map((row, i) => {
    const n = i + 1;
    const base = rowBase(row, byId);
    const asked = rowAmount(row, base);
    const no = refusalOf.get(row.id);
    const refusal = no ? refusalLine(no.row, no.reason === REASON.clientGone && emptyClient.has(row.id) ? WS.chooseClient : refusalText(no)) : null;
    // CR-0070: a sale and a Top-Up in units, also while another row is refused; else what is added is as the applied plan has it
    const moved = movedBy.get(row.id) ?? null;
    const own = row.action === 'New Addition' ? holdersOf(row.fund) : review.holdings.filter((h) => row.holdingIds.includes(h.id));
    const works: Moved | null = refusal !== null || row.action === 'Retain' ? null
      : row.action === 'Exit' || row.action === 'Partial Rebalance' ? together(saleOf(own, row.action === 'Exit' ? 'whole' : asked))
        : moved ?? (row.action === 'Top-Up' ? boughtOf(own, asked) : null);
    const money = works?.paise ?? asked, units = works && movedText(works, asked, own, row.action === 'New Addition' ? own.filter((h) => h.clientId === row.client) : own);
    const b = perAction.get(row.action)!;
    b.count += 1;
    b.paise += money;
    if (row.action === 'New Addition') {
      // W-139 item 2: named by its fund; the client chosen from the review's clients (an unknown or empty client keeps an
      // empty choice, refused by the engine beside the row)
      const c = choiceInfo(row.fund, byId, list);
      const known = clients.some((x) => x.value === row.client);
      const whole = known ? names(row.client, null) : '';
      const select = clients.length > 1 || !known ? { options: known ? clients : [{ value: '', label: WS.chooseClientOption }, ...clients], value: known ? row.client : '', whole: wholeName(whole) } : null;
      // CR-0070: an amount or a percent of that client's portfolio; neither shows in the other until the client is chosen
      const ofClient = known ? base : null;
      return {
        rowId: row.id, key: rowKey(row.id), n, name: c.name, clientText: whole, clientSelect: select,
        category: c.category, product: c.product, asset: c.asset, action: row.action,
        amount: { kind: 'add', ...linkedBoxes(row.add, ofClient, unit, money) }, worked: fullText(money, unit), share: ofClient === null ? '' : pctNumber(money, ofClient) ?? '', units,
        ofText: null, pctOf: { label: portfolioShare(clients.length), base: ofClient, text: ofClient === null ? null : `of ${moneyText(ofClient, unit)}` }, rationale: row.rationale, refusal, dests: null, unallocated: null, reinvest: null,
        links: linksOf(row), note: c.note, sortAmount: known || row.add.basis === 'amount' ? money : null,
        when: null,
      };
    }
    const d = describeHoldings(row.holdingIds, byId);
    const e = entryOfRow(row, entries);
    // CR-0073: "All clients" and how many, short enough for the narrow list
    const choices = e ? clientChoices(e, unit)?.map((o) => (o.value === 'combined' ? { ...o, label: `All clients (${e.clients.length})` } : o)) ?? null : null;
    const clientText = row.client === 'combined' && e && e.clients.length > 1
      ? WS.combined
      : d.hs[0] ? names(d.hs[0].clientId, d.hs[0]) : '';
    let amount: AmountCell;
    if (row.action === 'Exit') amount = { kind: 'exit', text: moneyText(base, unit), pct: '100.00' };
    else if (row.action === 'Partial Rebalance' || row.action === 'Top-Up') {
      amount = { kind: 'qty', ...linkedBoxes(row.action === 'Top-Up' ? row.add : row.redeem, base, unit, money) };
    } else amount = { kind: 'retain' };
    // W-139 item 1: the proposed funds of a redeemed row, by amount or by share of the row's release (the engine's
    // destinationAmounts: the shown amounts add up exactly); "Unallocated <x> <unit>" under it while the plan is applied
    let dests: DestVM[] | null = null;
    let unallocated: string | null = null;
    let reinvest: ReinvestVM | null = null;
    /** D487: what the sale brings less than its proposed funds take. */
    let short: Paise = 0;
    if (row.action === 'Exit' || row.action === 'Partial Rebalance') {
      const release = money, brings = refusal === null ? bringsOf(asked, release) : asked;
      const whole = release >= 0 && row.destinations.every((x) => (x.share.basis === 'amount' ? x.share.paise : x.share.bp) >= 0);
      const amounts = whole ? destinationAmounts(row.destinations, release, asked) : row.destinations.map(() => 0);
      const left = release - amounts.reduce((sum, x) => sum + x, 0);
      if (refusal === null && left < 0) short = -left;
      dests = row.destinations.map((dst, j): DestVM => {
        // several shares are split to the paisa as one total, so an amount shown is the engine's; a typed amount's share is of the sale as
        // typed, or, where the units come to another sum, what the plan gives the fund is a share of that
        const put: Moved = moved?.destinations[j] ?? { paise: amounts[j]!, units: null }, typed = dst.share.basis === 'amount' ? dst.share.paise : amounts[j]!;
        const boxes = linkedBoxes(dst.share, brings, unit, put.paise);
        const cell: DestVM['cell'] = { kind: 'qty', ...boxes, ...(dst.share.basis === 'amount' && brings !== asked ? { pct: pctNumber(amounts[j]!, release) ?? '' } : {}) };
        return {
          ...choiceInfo(dst.fund, byId, list, [...new Set(d.hs.map((h) => h.clientId))], names), j, cell, release: brings, worked: fullText(put.paise, unit), share: pctNumber(put.paise, release) ?? '',
          units: refusal === null ? movedText(put, typed, holdersOf(dst.fund), holdersOf(dst.fund).filter((h) => d.hs.some((x) => x.clientId === h.clientId))) : null,
          rest: withDestinationRest(row, j, brings) !== null,
        };
      });
      const applied = outcome?.kind === 'applied';
      if (applied && left > 0) unallocated = unallocatedRowLine(left, unit);
      // the row's own money: it stands while another row is refused, and only this row's refusal hides it
      const known = outcome !== null && refusal === null;
      reinvest = {
        released: known && release > 0 ? releasedText(release, unit) : null,
        empty: dests.length > 0 ? null : (known && release === 0) || no?.reason === REASON.nothingSold ? WS.nothingReleased : plan.keepUnallocatedAsCash ? WS.emptyCash : WS.emptyOpen,
        rest: !applied || dests.length === 0 || left === 0 ? null : left > 0 ? restLabel(left, unit) : overLabel(-left, unit),
      };
    }
    return {
      rowId: row.id, key: rowKey(row.id), n, name: d.name, clientText,
      clientSelect: choices ? { options: choices, value: row.client, whole: row.client === 'combined' ? null : wholeName(clientText) } : null,
      category: d.category, product: d.product, asset: d.asset, action: row.action, amount, worked: row.action === 'Retain' ? '' : fullText(money, unit),
      share: row.action === 'Retain' ? '' : row.action === 'Exit' ? '100.00' : pctNumber(money, base) ?? '',
      units: short > 0 ? [units, lessThanFunds(short)].filter((x) => x !== null).join(': ') : units,
      ofText: d.hs.length > 0 ? `of ${moneyText(base, unit)}` : null, pctOf: amount.kind === 'qty' ? { label: WS.ofHolding, base, text: null } : null,
      rationale: row.rationale, refusal, dests, unallocated, reinvest, links: linksOf(row), note: null,
      sortAmount: row.action === 'Retain' ? null : money,
      when: row.action === 'Exit' || row.action === 'Partial Rebalance' ? row.when ?? '' : null,
    };
  });

  const pctOfPortfolio = (p: Paise): string => {
    const t = pctNumber(p, portfolio);
    return t === null ? MISSING_MARKER : `${t}%`;
  };
  const boxes: BoxVM[] = ACTIONS.map((a) => {
    const b = perAction.get(a)!;
    return {
      action: a, slug: slugOf(a), count: b.count, countText: instrumentsText(b.count),
      amountText: refused ? MISSING_MARKER : moneyText(b.paise, unit),
      // D-029: the marker stands alone, never inside the live "<x>% of portfolio" (:10098)
      pctText: refused || pctNumber(b.paise, portfolio) === null ? MISSING_MARKER : `${pctOfPortfolio(b.paise)} of portfolio`,
      addable: a !== 'New Addition',
    };
  });

  // the strip: the review's own total always (D101); the plan's figures only when the plan is applied
  const applied = outcome === null ? (plan.rows.length === 0 ? { released: 0, deployed: 0, unallocated: 0 } : null)
    : outcome.kind === 'applied' ? outcome.totals : null;
  const cashLabel = plan.keepUnallocatedAsCash && applied !== null && applied.unallocated > 0 ? KEPT_AS_CASH : STRIP[4];
  const stripMoney = (id: string, label: string, paise: Paise | null): StripItem =>
    (paise === null ? { id, label, text: MISSING_MARKER, full: MISSING_MARKER, negative: false } : { id, label, text: moneyText(paise, unit), full: fullText(paise, unit), negative: paise < 0 });
  const rebalanced = applied ? pctOfPortfolio(applied.released) : MISSING_MARKER;
  const strip: StripItem[] = [
    stripMoney('ws-strip-total', STRIP[0], portfolio), stripMoney('ws-strip-released', STRIP[1], applied?.released ?? null),
    { id: 'ws-strip-pct', label: STRIP[2], text: rebalanced, full: rebalanced, negative: false },
    stripMoney('ws-strip-deployed', STRIP[3], applied?.deployed ?? null), stripMoney('ws-strip-unallocated', cashLabel, applied?.unallocated ?? null),
  ];
  // D116 (TC F3): with the cash tick on, the strip already reads "Unallocated Balance kept as cash": no "not yet allocated"
  const line = outcome?.kind === 'applied' ? balanceLine(outcome, plan.keepUnallocatedAsCash ? null : (p) => notAllocatedLine(p, unit), unit)
    : applied === null ? null : WS.reconciled;
  const moves = outcome?.kind === 'applied' ? unitMoves(outcome, byId, names) : [];
  const noted = (...notes: string[]): boolean => moves.some((m) => m.note !== null && notes.includes(m.note));
  const unitsNote = [
    ...(moves.some((m) => m.held !== null) ? [WS.units] : []), ...(noted(WHOLE_UNITS) ? [WS.unitsWhole] : []), ...(noted(IN_RUPEES['no-units'], IN_RUPEES['no-value']) ? [WS.unitsNone] : []),
    ...(noted(IN_RUPEES['large-unit']) ? [WS.unitsLarge] : []), ...(noted(UNITS_AT_PURCHASE) ? [WS.unitsNew] : []),
  ].join(' ') || null;
  return { kind: 'review', unit, boxes, entries, plan, refused, rows, strip, line, unitsNote, moves, cash: plan.keepUnallocatedAsCash, list, pick: { holdings: review.holdings, clients: review.clients }, clients };
}
