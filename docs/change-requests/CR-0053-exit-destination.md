# CR-0053: where the money of an exit goes, on the Rebalancing screen

- **Asked:** the product owner, 28 Dec 2026: in the rebalancing section, to be able to allocate the amount of a fund being exited to
  a new fund; he found no such option.
- **Status:** in review (W-276, branch `feat/rebalancing-exit-destination`).
- **Scope:** section 6 of the new dashboard. No calculation changes (`engine/scenario.ts` and `model/scenario.ts` are as they were),
  no slide and no workbook sheet is redesigned, and the current dashboard is untouched.

## The finding

The option existed since the worksheet was built: a small button "+ fund" in a strip of its own under an Exit or a Partial Rebalance
row. Nothing on the row asked where the money goes, the button did not say what it adds, focus stayed on the action select, and the
picker opened on the whole fund list with no sign that a fund already held can be chosen. A separate Top-Up or New Addition was the
visible way, and it left the exit "not allocated". An amount typed as the screen shows it (two decimals) could then exceed the release
by less than the screen shows, and the plan read "More is being invested than is being released".

## What changes

| Where | Was | Now |
| --- | --- | --- |
| Under an Exit or Partial Rebalance row | "+ fund", "Unallocated 0.63 Crore" | A place headed "Reinvest in", with the money released ("0.63 Crore released") |
| No fund chosen | the same small button | "Not allocated: kept as cash" with the tick "Keep the Unallocated Balance as cash" on, "Not allocated yet" with it off; the section's main button "Choose fund" |
| Funds chosen | "+ fund" | each fund with its amount and share as before, "+ Add another fund", "Unallocated ..." while something is left |
| Allocating what is left | typed by hand | "Allocate the remaining 0.63 Crore" beside each fund: the only fund takes 100.00%, a fund beside others what is left, to the paisa |
| A new Exit or Partial Rebalance, or a row changed to one | focus on the action select | focus on "Choose fund" |
| The picker of such a row | the fund list | first "Already held by this client", by name and with the value now, also a holding the fund list does not have; then "Fund list". The search reads both, and finds a held fund by the base file's name for it and by the fund list's, which is shown where the two differ |
| A separate Top-Up or New Addition | no link | "Fund this from the exit of X?" and "Yes, link them" where an Exit of the same client has no fund and releases at least that amount |
| The totals (Unallocated Balance, the tick) | below the plan table | above it |

## A fund already held as the destination

The engine did this already and is unchanged; it is now proved by tests. The money goes into the exiting client's own holding of the
fund: one holding, a higher value, counted once in the number of funds and in the overlap, "Top-Up" on the holding sheet. Where only
another client holds the fund, the exiting client gets a new holding with the same classification. The portfolio after the plan is the
same whether the plan is entered as an exit with a proposed fund or as an exit and a separate Top-Up or New Addition of that amount.
Only the link differs: the proposed fund stands beside the exit on Portfolio Actions and in the workbook, and in the tables of
proposed funds.

## Decisions (the Moderator's to confirm; the owner can overturn each)

1. The words above. "Kept as cash" is said only with the tick on: with it off the plan does not keep the money as cash, and the With
   Rebalancing mode refuses it.
2. A fund picked starts at 0.00, as before: no figure is assumed. One click gives it all that is left.
3. The picker leaves out, from the funds held, the fund being exited, a fund another row redeems (the engine takes no money into it),
   and a holding with no value, or one of zero or below.
4. The link is offered beside the separate row, never made by itself; at most three exits, one of the same amount first. It is not
   offered for a Partial Rebalance, for a row of several clients, for an amount above the release, or for a row the engine refuses.
5. Linking: two amounts that read the same on the screen are the same money, so the fund takes 100.00% of the release. Where that
   moves the amount, one line under the exit says so with the exact rupees ("Amount set to the full release, ₹12,34,567.") until the row changes. The separate
   row's rationale is kept after the exit's, under its own fund's name. The audit has two entries, a row removed and a row changed, as by hand.
6. Focus moves when the action select changes. A keyboard user who steps through the closed select with the arrow keys is taken to
   "Choose fund" at the first redeeming action; opening the list first (Alt and the down arrow) avoids it.
7. The totals stand above the plan table; the current dashboard has them below.
8. The amount released by a row stays in view while another row of the plan is refused (a New Addition starts so, at 0.00): it is the
   row's own money. The plan's own figures stay hidden until every row is accepted.

## Follow-ups, not done here

- An undo for a link (removing the fund afterwards leaves the moved rationale with the exit).
- Focus on the amount first, not on "Choose fund", when a row changed to a Partial Rebalance releases nothing yet.
- The link offer for a second separate row of the same exit.

## Tests

`tests/unit/ui/w276-exit-destination.test.ts` (the states, the click, the picker, the held destination, the link, the equality of the
two ways on the screen, the slide and the workbook, the markup), each rule with a seeded fault. `tests/unit/ui/s6-rebalancing-render.test.ts`
changes where a word or a place above changed. `tests/browser/worksheet.cdp.mjs` runs the way by keyboard in the built page.
