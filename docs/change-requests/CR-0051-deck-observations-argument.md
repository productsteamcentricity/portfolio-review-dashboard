# CR-0051: the Portfolio Observations as one argument, in the owner's register

- **Asked:** the owner, 28 Dec 2026, on the exported deck: the language of the Portfolio Observations has to improve considerably. He marked
  his own wording on the slide and added observation slides as examples, with the instruction to study the flow and not to read them blindly:
  the first point says that active fees buy an index result, the second that the funds duplicate each other, the following ones what
  that does to the portfolio, with the performance laid out.
- **Status:** in review (W-279, branch `feat/deck-observations-language`, 28 Dec 2026).
- **Scope:** the words, the order and the pages of C-44 Portfolio Observations in the deck of the new dashboard; the same sentences on the
  screen and in the workbook, where these findings are shown. No calculation changes. The current dashboard is unchanged.

## What the owner's pages do

1. **They lead with the consequence.** The first paragraph is what the client pays and what he gets for it; the counts come after, as its cause.
2. **Each paragraph rests on the one before:** the result, the cause (duplication), the proof in one category, the same funds under other
   labels, what the fees buy, the principle, the plan.
3. **A paragraph combines figures** that a table shows apart (the number of funds with the number of companies; a fund's alpha with its
   category's), and says what follows from the two.
4. **The register is a recommendation, not an opinion:** a finding in one short sentence, its evidence, then "We recommend" with what to do and
   under which condition. No figure of speech, no aside, no "We would".
5. **The pages are headed by part** and are full.

## What changes

**The register.** Every sentence of the rules is written again. The openings:

| Finding | Was | Now |
| --- | --- | --- |
| many funds, few companies | There are many funds here but fewer separate ideas. | Fund count overstates the diversification achieved. |
| overlapping funds | Several equity funds own much the same shares. | Several equity funds hold largely the same shares. |
| small positions | A long tail of small lines takes attention without changing the result. | A long tail of small positions adds complexity without adding value. (15% of the portfolio or more: Many positions are too small to influence the result individually.) |
| fund houses above the cap | Two fund houses hold ...% of the fund money. | Fund-house concentration exceeds policy limits. |
| one large position | ... is above the limit for one scheme. | ... exceeds the limit for one scheme. |
| no large position | No single holding can decide the result. | No single position can determine the portfolio's result. |
| one company over several routes | ... is a larger bet than any one line shows. | Exposure to ... is higher than any single position indicates. |
| companies within the limit | No single company can do serious harm. | Single-company risk is contained. |
| a sector in equity and debt | ... risk sits on both sides of the portfolio. | ... is a common risk across the equity and the debt. |
| direct shares the funds hold | Every rupee of the direct shares is in a company the funds already own. | The direct shares duplicate the funds. |
| little debt | the portfolio has no cushion | Limited downside protection in the current portfolio. |
| equity inside hybrid funds | There is more equity here than the asset table shows. | Effective equity exposure is higher than the asset table indicates. |
| the profile's ranges | The mix of assets does not fit the ... profile. | The asset mix is not consistent with the ... profile. |
| the debt's quality | The debt is sound in quality, which leaves interest rates as its main risk. | Debt quality is high, which leaves interest rates as the main risk. |
| Regular plans | The plans held cost more than they need to. | The portfolio pays distribution cost through its Regular plans. |
| funds behind their benchmarks | ... have trailed their benchmarks on more than one period. | ... have underperformed their benchmarks over more than one period. |
| a large part of the gain | Much of the gain has come from one place. | The gain depends heavily on one holding. |
| the advice | We would ... | We recommend ...; the pointer "See" is "Refer to" |

**The order.** Three headed parts, "Portfolio Structure and Diversification", "Portfolio Performance Analysis" and "Recommended Direction",
from one exported table (`commentary/kinds.ts`: each kind of finding with its part and its place; the Review Snapshot can read it too). The page opens with the most material
finding, by one rule the Review Snapshot reads too (`leadAt`): the fees against the result; the duplication with weak results; a breach of a stated limit, the one furthest over its limit first; the
crowding; then the shape of the portfolio. A company inside its limit opens no page. Concerns stand
before strengths. Headings are printed where there is more than one part.

**The connectives.** Where a paragraph rests on an earlier one it says so: "The structure points to the reason: fund count overstates the
diversification achieved." The rule is one table (`commentary/argument.ts`): a connective is written only when the paragraph it points to is
printed above it and the rules wrote both. Each is used once in a deck. "The structure points to the reason" follows only an index outcome or a small excess: duplication does not explain a shortfall.

**The combined insights** (`commentary/combined.ts`), new, each a rule with its own condition. A rule that lacks a figure writes nothing.

| Id | It says | It needs | Its condition |
| --- | --- | --- | --- |
| OBS-FEES | The portfolio pays active fees for an index outcome. / Active fees have added little to the return. / Active fees have not been rewarded with a better return. | the pooled XIRR of the active equity funds and of the same flows in their benchmarks ([CR-0028](CR-0028-sleeve-xirr.md)); their expense ratios at the plan held | four equity funds or more, 75% of them active, the active ones 20% of the portfolio or more (the threshold of CIO-A1); every one covered by the transactions file. Without every expense ratio the sentence speaks of the result and not of fees |
| OBS-RETURN | The portfolio is ahead of or behind its benchmarks since purchase, or has earned a return close to theirs | the portfolio's XIRR and that of the same cash flows in its benchmarks | not where the active equity funds are more than 90% of the portfolio and OBS-FEES has said it |
| OBS-SLEEVE | Duplication within ... funds comes with weak results. | the overlap matrix; the returns against benchmark; the category's pooled XIRR and a fund's three-year alpha, where given | two active funds of the category have 35% or more in common, and funds that hold most of its value are behind their benchmarks by 0.10% or more on two periods |
| OBS-LABELS | Different category labels conceal the same large-cap exposure. | the look-through of each fund by market cap | two active funds of other categories with 70% or more in large caps, beside a large-cap fund |
| OBS-HOUSE | ... combines manager, overlap and cost concentration. | the houses above the cap, the overlap matrix, value times expense ratio | the same house in all three |
| OBS-TILT | The equity risk is a sector tilt, not stock concentration. | the largest company, the sectors, the unique companies | no company or sector above its limit, the first sector 1.5 times the second |
| OBS-SMALL | The small-cap allocation is large relative to the evidence behind it. | the small-cap share, the age and the returns of the small-cap funds | 20% of the equity; the advice names the funds under five years old or behind on two periods, by the test that keeps fresh money from them elsewhere on the page |
| OBS-DEBT | The debt exposure is real, but it is largely indirect. | the debt by class and by look-through, its yield, duration and largest issuer | hybrid funds hold most of the debt |
| OBS-SOURCE | The return is concentrated in a few holdings. | allocation times XIRR of every holding | the three largest are 40% of the return and 1.25 times their size; none of them behind its benchmark, over market periods or since purchase; one above a limit is said in the same sentence, with no addition to it |
| OBS-TRAIL | A material part of the portfolio is behind its benchmarks since purchase. | each active fund holding's XIRR and its benchmark's, held a year or more | 15% of the portfolio, each by 0.10% or more; the three largest are named with both returns |
| OBS-GAPS | The portfolio has gaps in its sources of diversification. | the asset classes held | a class is not held at all; debt is no open decision where the page already advises to add it |
| OBS-PRINCIPLE | The remedy is fewer funds, each with a distinct role. | a finding on duplication | one is printed |
| OBS-PLAN | The adviser's plan addresses the main findings / part of the findings / is a first stage, what it does with each, and what it leaves open | the adviser's plan, holding by holding, before and after | the deck shows the plan; "addresses the main findings" only when every finding on the page is acted on and a position over its limit is within it after the plan; the equity and the debt after the plan are said; the findings whose figure after the plan is not known are counted in the sentence |

**What is never cut.** Beyond sixteen paragraphs the lowest ranks of the table go first, but the performance (the portfolio's return, the funds and the holdings behind their benchmarks) and the asset classes not held stay before the small positions. The lead, the principle and the plan's paragraph stay.

**The pages.** As many as the argument needs, one or two on every book tried. The type is the largest from 12 to 14 pt that keeps the fewest
pages, the text is divided evenly, a part starts a page where it can, and no heading ends one.

## What does not change

No figure and no calculation; the rules of [CR-0047](CR-0047-deck-followups.md): advice gives way to what a plan of the same deck does, a
sentence on being ahead or behind names its measure, an analyst's edit is printed as typed. The ids of the findings are as they were. The
current dashboard and its committed bundle are not touched. The other slides are as they were, but for lines C-11, C-13 and C-46 to C-49 take from these sentences.

## Decided

- **The lead (D385).** The owner, 28 Dec 2026: "The first point highlights that you are paying active fees to recover index performance; second
  point is talking about duplication of funds or spray and pray strategy; then other points further highlights the impact of over-diversification
  and overlap on the portfolio; detailed performance is also laid out." So the fees open the page where their conditions hold, then the
  duplication (one category with weak results, or many funds that also hold the same shares); without them, the largest breach of a limit; then the crowding. The Review Snapshot opens with the same truth.
- **"Gaps" stands under Recommended Direction,** because its sentence ends in a decision, not in a return.
- **The screen and the workbook take the same sentences,** and name the measure as the deck does. Two wordings of one finding would have to be kept true twice.
- **An analyst's edit of a combined insight** belongs to the finding and its figures without the plan: it stays when the plan changes.
- **The figures of the lead may repeat the Review Snapshot's.** The return, the debt's yield and duration, the small-cap share and the equity share by class open an argument
  here. Every other figure is still said once in the commentary.
- **Copied from the owner's pages:** the order of thought and the register. **Not copied:** ranges written with a dash, "points" for a difference
  (the deck's rule is bps under 1%), and any claim the data cannot support.
- **At most sixteen paragraphs** (eight before), and 12 pt as the smallest type. The owner's own example is about that size.

## To be decided by the owner

Two thresholds of the lead (`commentary/combined.ts`) are judgements, not figures of a policy. Both compare the pooled XIRR of the active equity funds with their benchmarks':

| Constant | Value | What it decides |
| --- | --- | --- |
| `INDEX_OUTCOME` | 0.25% a year, either way | the result is called an index outcome |
| `LITTLE_ADDED` | 1.50% a year ahead | up to here the excess is called little; above it the lead is not printed |

## Data that would be needed

The owner's examples use figures this data does not hold. The sentences leave them out; none is estimated.

| Figure | What it would let the page say |
| --- | --- |
| the active share of each fund and of a category's funds together against an index's holdings | how much of a category repeats the index, and that funds combined come closer to it than each alone |
| the share of the equity held at the index's weights | what part of the active fee pays for a difference |
| the XIRR of the funds already sold, as a group, with their benchmarks' | what the exited funds have earned (for the funds held, the pooled XIRR is used) |
| the size of each fund | whether a small-cap fund has grown too large for its strategy |
| exit-load dates by lot | when an exit is free of load |

## Tests

`tests/acceptance/deck-argument.test.ts` with `tests/helpers/argument-checks.ts` and `argument-books.ts`: on fifteen synthetic decks each combined insight is worked out again from the holdings and is true where it prints,
and each prints on at least one; every paragraph is in the register; the lead, the headings and the connectives hold; a seeded fault fails each check. The earlier checks of the commentary
(`tests/helpers/commentary-checks.ts`: every figure, every claim, advice beside a plan, repeats) read the new sentences and run on the new books too.

Faults the checks raised on synthetic books, and which side was wrong:

| Fault | Wrong | What was done |
| --- | --- | --- |
| the share of the funds behind their benchmarks | the check: it read the first of two such findings (one for each asset class) | it reads the finding whose funds the sentence names |
| the equity with the hybrid funds in it, in a review without a profile | the check: it knew only the IPS table | it adds the holdings and the hybrid funds' look-through itself |
| the number of companies in OBS-TILT | the sentence: "companies" where the slide counts unique companies | it says "unique companies" |
| the largest sector's share, on the Review Snapshot and here | the check: it took one figure on two pages for a repeat | it compares the two and fails when the values or their bases differ; the sentence gives the next sector's share as well |
| a fund's gap to its benchmark | the sentence: it named the fund as the returns record does ("Corp Bond"), not as the other slides do | it uses the slides' name |
| a holding behind since purchase | the check: it could not read a name that starts with a digit | it reads any name |
| the houses above the cap, "and one more" | the check: it no longer recognised the sentence | it reads the count and adds every house |
| the equity with the hybrid funds, on a review with a profile | the sentence: it took the finding's own method (net of hedges), and the asset table prints another | it prints the asset table's figure |
| an open decision on debt beside the advice to build a debt reserve | the sentence: it did not see that advice where equity is under 60% and outside its range | the decision leaves debt out |
| no fund ahead and none behind | the sentence: it said "clearly", which names no basis | "is set apart by its performance", then what each is read against |
| the whole-deck checks | the check: it expected the observations on one page | one page, or two side by side and numbered; the Snapshot stays one |
