# CR-0047: the client-ready deck of the new dashboard, the commentary's follow-ups and the proposed Review Snapshot

- **Asked:** the points the reviews of [CR-0041](CR-0041-deck-commentary.md) and [CR-0043](CR-0043-deck-rebalancing-views.md) left open: a sentence
  of advice beside a plan that does otherwise, the figure check of the commentary, "ahead of its peers" beside "behind its benchmark", and the
  Review Snapshot after the plan.
- **Status:** in review (W-271, branch `feat/deck-commentary-followups`, 28 Dec 2026).
- **Scope:** the PowerPoint deck of the new dashboard. No calculation and no change of the current dashboard. On the screen: the picker's row
  for the new slide and four slides unticked in it, and the last row of the table below, which the screen and the workbook share.

## What changes

| Slide | Was | Now |
| --- | --- | --- |
| C-44 Portfolio Observations, in a deck that shows a plan | the advice was written without reading the plan | where the adviser's plan (C-27, C-28 or C-29 in the deck) or the AI Analyst's draft (C-40 in the deck) does otherwise with the fund, line or house, the finding stands and the advice gives way to what the plan does: "The AI Analyst's plan keeps both.", "The adviser's plan reduces it.". No reason is given for the plan. The same sentence is not said twice on the slide |
| C-44, on a sector above its limit, beside a plan | "... and reduce the heaviest holder first if a sale is needed" | that part is left out: it names no fund a plan could be read for |
| C-11, C-17, the lines under the title, beside a plan | the lines on new money for other houses and on keeping one of the two closest funds | each stays only where the plan leaves those houses as they are, and keeps one of the two and exits the other |
| C-11, every house held above its cap, beside a plan that adds to one | "... so only a new house would spread the money" | "Every fund house held is over the cap." |
| C-13, the sentence of "Portfolio at a glance" on the houses above the cap, beside a plan | "Trimming A and B back toward the 20% cap and redeploying into other quality houses already held (C) ..." | the same where the plan trims both, else what it does: "A and B are each above the 20% cap for one house. The adviser's plan reduces and adds to both." |
| C-13, the cards, beside a plan | "..., so new money is better directed to other houses."; "..., so it warrants a switch review rather than continued monitoring." | the clause goes where the plan adds to one of the houses or funds it is said of; the finding stays, and an analyst's edit is never cut |
| C-40, the page of the funds to be rebalanced | the least type and rows: five funds ended above the middle of the slide | sized to the page |
| C-44, a fund's standing | "ahead of its peers", "behind its peers", also where the reading is made from returns against the benchmark | the measure is named: "its category peers" (a rank in its category), "its benchmark over three and five years" or "its benchmark on two or more periods" (returns), or both where both are read |
| C-07, "Furthest behind their benchmarks." | "Sample by 2.37% a year" | "On the return since purchase (XIRR), Sample by 2.37% a year" |
| C-07:post, new | none | "Review Snapshot (Proposed)", after the Review Snapshot in a With Rebalancing deck with a plan: the value now and after the plan with the new money, the money moved, the classes, the market caps, the largest sectors, stocks and houses, the number of funds, the highest overlap and the debt funds, each now and after the plan |
| C-27 Portfolio Actions | the row of an exit is tinted | the row of a holding of which nothing is left after the plan is tinted, whatever the action is called, as on C-22 |
| C-22, a heading of its own (Value Funds, ELSS Funds) with index funds alone | no benchmark row and no word on why | the note says "No benchmark is shown for ELSS Funds: index funds are not compared with active funds." |
| C-46 Fund Quality and Risk, C-47 Cost Efficiency, C-48 Debt Portfolio, C-49 PMS and AIF | in the deck by default when their lines are | off by default until they are drawn again; the picker offers them |
| C-44, two funds that own much the same shares | with two groups of funds, the names of the portfolio's closest pair beside the value of the other group | the two funds of the group whose value is given (the screen and the workbook too) |

## Decided

- The screen and the workbook keep their words: they show the plan elsewhere and the analyst edits the text there. An edit is printed in the
  deck as typed.
- Advice on a class of assets ("build a reserve in debt before adding any more equity") names no fund and is not read against a plan.
- `C-07:post` follows the other three proposed slides: With Rebalancing only, on by default, absent with the same reasons.
- `client-plan.ts` has a list `DECK_ONLY` for it. The catalogue `SECTIONS` of `deck-manifest.ts` is carried in the current dashboard's insights
  bundle, which must stay as it is; the entry moves into `SECTIONS` after the switch-over.
- The value after the plan is the value now plus the new money, less what the plan keeps as cash; the line says each.

## Tests

`tests/unit/commentary/plan.test.ts` (the sentence beside a plan, the basis of a standing), `tests/acceptance/deck-plan-advice.test.ts` (decks
that carry a plan; every line of the Snapshots and the Observations found and checked at the family's, each client's and each adviser's
scope; the proposed Snapshot; advice on fund houses; every slide named on C-44 is in the deck; the page of C-40), `tests/exports/pptx/deck-rebalancing-views.test.ts` (C-27, C-22), and the checks of `tests/helpers/commentary-checks.ts` that they and the decks of CR-0041 run.
