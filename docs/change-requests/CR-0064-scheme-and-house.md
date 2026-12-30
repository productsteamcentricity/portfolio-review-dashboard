# CR-0064: one scheme is one scheme, and the fund house of a bought fund

- **Asked (the Moderator, 30 Dec 2026, D462 and D463):** two follow-ups of [CR-0059](CR-0059-deck-after-a-plan.md). A switch of a scheme from its Regular to its Direct
  plan read as a sale and another fund; and after a plan that buys a fund the family does not hold, the fund houses were not known. D463 is the
  Moderator's advice; the owner can overturn it.
- **Status:** in review (W-290, 30 Dec 2026).
- **Scope:** the new dashboard's deck, workbook and Rebalancing screen, and their tests. In `engine/scenario.ts` one value changes: the fund house of a bought mutual fund,
  which was blank. No amount, share or return is calculated in another way. The current dashboard's `index.html` and its insights bundle are unchanged.

## 1. One scheme is one scheme (D462)

The files write one scheme in two ways, "X Fund-Reg(G)" and "X Fund(G)-Direct Plan". The function that shortens a name (`fundName`, the current page's, not changed)
takes one suffix off, so the second stayed "X Fund(G)". `engine/match/scheme-key.ts` takes the suffixes off until nothing changes, with two marks of the fund
returns tables: "(Adjusted)" and a hyphen left at the end.

**Over the whole lists** (2,174 Regular and 1,794 Direct names), as a test:

| | Before | Now |
| --- | --- | --- |
| Direct names that meet their Regular scheme | 35 | 1,770 |
| Two different schemes with one key | none | none |

Two entries share a key in three cases, each the growth and the IDCW option of one ETF (ICICI Pru BSE Liquid Rate, Mirae Asset Nifty 1D Rate Liquid, SBI Nifty 1D Rate Liquid). The 24 Direct
names that meet none have no Regular entry of the same name in the list (retirement and children's plans mostly); the engine's own normaliser finds none either.
No SIF, PMS or AIF shares a key with a mutual fund.

**A holdings report has its own spelling (D513).** The platform writes "ICICI Prudential Large Cap Fund - Growth" where the lists write "ICICI Pru Large Cap Fund(G)", so a key
from the name alone did not meet that fund's Direct plan. `schemeKey` of `engine/match/scheme-key.ts` is now the one function every reader asks, and it goes in this order:

1. the listed fund the engine matched the holding to, where that match is exact or pinned (mutual funds only);
2. else the holding's own name, with the bare endings taken off too: "- Growth", "- Growth Option", "Reg (G)", "Dir (G)", "(Direct) - Growth", "- DP Growth", "- RP Growth",
   "- IDCW Payout", "- Dividend (Payout)" and the like, only after a hyphen, a bracket or the word "Fund". "Nippon India Growth Mid Cap Fund" stays apart from
   "Nippon India Mid Cap Fund". A payout option may say how often it pays ("Monthly IDCW Payout"), in AMFI's long form too ("Monthly Payout of Income Distribution cum
   capital withdrawal option (IDCW)").

**A former name.** A file can hold a scheme under the name it had ("ICICI Prudential Equity & Debt Fund", now Aggressive Hybrid), and the analyst types its Direct plan in the same
words. The matcher reads the owner's table of 22 such names (`data/owner/fund-aliases.json`), and the key reads the same file: each has the key of its present name, with every ending.
"Kotak Infrastructure & Economic Reform Fund" is in that table too (the list writes "Infra & Eco Reform"). A former name that is not in the table keeps its own key.

**A name with no sure match** is a Direct plan the analyst types, or a payout option with its frequency. It writes in full what the lists shorten: the house in four cases ("ICICI Pru",
"Aditya Birla SL", "Canara Rob", "WOC"), and other words in any house ("Fin Serv Opp", "Balanced Adv", "Multicap"). So the key reads each word by the matcher's own spellings
(`engine/match/normalize.ts`), not by a second table of houses. It keeps the order of the words and drops none but "and" (and "Debt" of "Banking and PSU Debt", which that table
reads as one category), and a former name in brackets is not read. A match that is only proposed is not trusted, save that it settles whether "Growth" at the end of a name
without the word "Fund" is the option.

| Names as AMFI writes them (`tests/parity/amfi-names.json`, `amfi-income-names.json`) | Meet their scheme |
| --- | --- |
| 1,186 schemes with a sure match, typed as "X - Direct Plan - Growth" | 1,173 |
| 173 payout options with a frequency and a listed fund | 166 |

None of the rest takes the key of another listed scheme. Of the 13, seven are exchange traded funds, which have no Direct plan; the other six fail on an odd mark of AMFI's own
spelling ("Fund.", "Regular Plan Plan") and meet when typed plainly.

The table above holds with these endings too: 1,770 Direct names meet their Regular scheme, and no two schemes share a key. Invented books in the platform's spelling are in
`tests/fixtures/platform-books.ts`, for any test of a slide. On one of them, with both plans of a scheme held (1.20 and 0.60 of 3.70 Crore), the deck now gives 3 schemes and 48.65% on
every slide.

**Who asks "is this the same scheme?" or counts schemes, and now uses the key**

| Reader | What it answers |
| --- | --- |
| `views/weighted-analytics.ts` `schemeKey` | the rows, the count of funds and the moves of Rebalancing Analytics, and of the workbook |
| `commentary/plan-outcome.ts` `fundsHeld`, `shareAfter` | the number of mutual funds on the Snapshot and in the Observations; a scheme's share after the plan |
| `commentary/scheme-switch.ts` (new) | what a plan does with a scheme whose plan changes |
| `commentary/short-reasons.ts` | "Switch to the Direct plan" in Portfolio Actions |
| `commentary/observations.ts` | how many schemes a fund house over its cap manages; whether a scheme has room for new money under the limit for one scheme |
| `engine/match/fund-house.ts` (new) | whether the file names the house of a bought scheme |

**Who only prints a name, or asks another question, and is unchanged**

| Reader | Why |
| --- | --- |
| `commentary/cost-efficiency.ts`, C-45, `views/cio-pages-vm.ts` | print a name. A Direct plan the family holds is still printed "X Fund(G)" on these slides (section 8 says why they stay) |
| `commentary/say.ts` (the sentences of `observations.ts`, `combined.ts`, `snapshot-rows.ts`, `plan.ts`, `rebalancing-analytics.ts`) | printed a name with one ending off when this piece was written; since the join of the deck's pieces they print the scheme's name (section 8) |
| `engine/overlap.ts` | two funds are one where their list of companies is one; the name is read only for a fund with no list, by the engine's own normaliser, which knows both forms |
| `engine/returns/performance.ts` | a row of returns is a row of one plan: the plans have different returns, so they stay apart |
| `commentary/plan.ts` | finds the lines of a finding by the finding's own key, and lists a house's lines by name: it counts no schemes |
| `insights/facts.ts` and the findings | the current page's code: its own key parts two options of a scheme. Two findings group lines by it: a scheme held in both plans, and one bought through two distributors. "One scheme at two prices" uses the engine's normaliser |
| `views/rebalancing-after.ts` | the rows of the plan, one for each holding: a switch is a sale and a purchase there |

## 2. What the deck says of a switch

An invented book: Axis Large Cap, 39.47% of the portfolio, its Regular plan sold and its Direct plan bought. For tax this is a sale, and the units are other units at another
price: the slides on tax, the tint of a holding that is sold whole and the rows of Portfolio Actions are unchanged, and nothing is said of units.

| Place | Before, whole | Before, half | Now |
| --- | --- | --- | --- |
| Review Snapshot, the scheme above the limit | "Exits this scheme in full" | "Reduces this scheme" | NEXT STEP, "Check its size again after the plan" |
| Review Snapshot, a large holding that trails | "Exits this holding in full" | "Reduces this holding" | NEXT STEP, "Check its result again after the plan" |
| Review Snapshot, mutual funds | 4 to 4 | 4 to 5 | 4 to 4 |
| Portfolio Observations, the scheme | "The adviser's plan exits it." | "The adviser's plan reduces it." | whole: "The adviser's plan moves it to the Direct plan."; half: "The adviser's plan moves part of it to the Direct plan." |
| Portfolio Observations, its fund house | the advice | the advice | "The adviser's plan keeps all three." |
| Portfolio Actions, the reason | not a switch: the bought plan was read as another fund | the same | "Switch to the Direct plan" |
| Rebalancing Analytics | the scheme, exited, and a new fund "Axis Large Cap Fund(G)" | the scheme, reduced, and a new fund | one line, "Axis Large Cap", its share unchanged, no mark; "A switch between two plans of one scheme is no change of fund." |

"Part of it" is said wherever money of the scheme stays in the plan it leaves: half a switch, or one of two members who hold it; and for a switch from Direct to Regular in the
same way.

Where part of the money leaves the scheme, the plan "reduces" it by what leaves; it is not said to exit it. Where a sentence sets the two plans or the
accounts of one scheme side by side ("Exits one of the two plans"), the holdings' own moves still count.

## 3. The fund house of a bought fund (D463)

In this order (`engine/match/fund-house.ts`):

1. a row of the loaded file of the same scheme, whatever its plan: the house that row names;
2. else the house the scheme's name begins with (the table below; the longest prefix wins, a whole word at a time), spelt as the loaded file spells that house where it holds
   another of its funds;
3. else, or where two houses are possible, not known, and nothing is said of the houses after the plan, as in CR-0059.

The file is read in its mutual fund rows only (D513): a share ("HDFC Bank Ltd.", with "Direct Equity" or "HDFC Bank" as its house) or a portfolio service of the same group names no
fund house.

Mutual funds of a list only. A typed name, or one the app knows from the look-through tables alone, may be of any kind, and stays not known.

- **The shares before a plan do not move:** a house is given to a bought line only, never to a line of the file.
- **The look-through does not move:** over the 3,894 different names that get a house and the three tables of companies and bonds, the house changes one match, and there it takes a wrong one away
  (an equity ETF of Angel One that was matched to its liquid ETF).
- **The workbook says so,** in the table of the fund houses: "The fund house of a mutual fund the plan buys is read from the name of the scheme: the holdings report does not give it."

| The plan (invented books) | Before | Now |
| --- | --- | --- |
| a bond fund of another house into a new Axis bond fund | the advice stands | "The adviser's plan adds to Axis." |
| half into a held Axis fund, half into a new 360 ONE fund | "The adviser's plan adds to Axis." | "The adviser's plan adds to Axis and keeps the other." |
| the same, the new fund a BHARAT Bond fund | "The adviser's plan adds to Axis." | the same: the name gives no house |

### The table of prefixes

3,906 of the 3,968 names get a house. The 62 without one are the tables' benchmark rows (indices and "Average"), the BHARAT Bond funds, Bharat 22 ETF and CPSE ETF, whose
names give no house.

| The name begins with | House | Key | Regular | Direct |
| --- | --- | --- | --- | --- |
| 360 ONE | 360 ONE | `360` | 11 | 8 |
| Abakkus | Abakkus | `abakkus` | 4 | 4 |
| Aditya Birla SL | Aditya Birla Sun Life | `aditya` | 102 | 86 |
| Aditya Birla Sun Life | Aditya Birla Sun Life | `aditya` | 0 | 0 |
| AlphaGrep | AlphaGrep | `alphagrep` | 3 | 3 |
| Angel One | Angel One | `angelone` | 11 | 5 |
| ASK | ASK | `ask` | 1 | 1 |
| Axis | Axis | `axis` | 85 | 77 |
| Bajaj Finserv | Bajaj Finserv | `bajaj` | 26 | 22 |
| Bandhan | Bandhan | `bandhan` | 75 | 72 |
| Bank of India | Bank of India | `bankofindia` | 23 | 23 |
| Baroda BNP Paribas | Baroda BNP Paribas | `baroda` | 48 | 46 |
| Canara Rob | Canara Robeco | `canara` | 28 | 28 |
| Canara Robeco | Canara Robeco | `canara` | 0 | 0 |
| Capitalmind | Capitalmind | `capitalmind` | 4 | 4 |
| Carnelian | Carnelian | `carnelian` | 2 | 2 |
| Choice | Choice | `choice` | 5 | 4 |
| DSP | DSP | `dsp` | 90 | 65 |
| Edelweiss | Edelweiss | `edelweiss` | 69 | 55 |
| Franklin | Franklin Templeton | `franklin` | 40 | 39 |
| Templeton | Franklin Templeton | `franklin` | 1 | 1 |
| Groww | Groww | `groww` | 62 | 37 |
| HDFC | HDFC | `hdfc` | 106 | 86 |
| Helios | Helios | `helios` | 8 | 8 |
| HSBC | HSBC | `hsbc` | 45 | 44 |
| ICICI Pru | ICICI Prudential | `icici` | 143 | 106 |
| ICICI Prudential | ICICI Prudential | `icici` | 0 | 0 |
| Invesco India | Invesco | `invesco` | 55 | 49 |
| ITI | ITI | `iti` | 21 | 21 |
| JioBlackRock | JioBlackRock | `jioblackrock` | 17 | 16 |
| JM | JM Financial | `jm` | 17 | 17 |
| Kotak | Kotak | `kotak` | 122 | 99 |
| Lakshya | Lakshya | `lakshya` | 1 | 1 |
| LIC MF | LIC MF | `lic` | 42 | 34 |
| LIC Nomura MF | LIC MF | `lic` | 0 | 1 |
| Mahindra Manulife | Mahindra Manulife | `mahindra` | 27 | 27 |
| Mirae Asset | Mirae Asset | `mirae` | 100 | 59 |
| Monarch | Monarch | `monarch` | 1 | 1 |
| Motilal Oswal | Motilal Oswal | `motilal` | 97 | 58 |
| Navi | Navi | `navi` | 19 | 19 |
| Nippon India | Nippon India | `nippon` | 107 | 82 |
| NJ | NJ | `nj` | 7 | 7 |
| Old Bridge | Old Bridge | `oldbridge` | 3 | 3 |
| Parag Parikh | PPFAS (Parag Parikh) | `parag` | 7 | 7 |
| PGIM India | PGIM India | `pgim` | 25 | 26 |
| Quant | Quant | `quant` | 36 | 35 |
| Quantum | Quantum | `quantum` | 19 | 13 |
| Samco | Samco | `samco` | 14 | 14 |
| SBI | SBI | `sbi` | 103 | 82 |
| Shriram | Shriram | `shriram` | 11 | 10 |
| Sundaram | Sundaram | `sundaram` | 34 | 33 |
| Tata | Tata | `tata` | 66 | 62 |
| Taurus | Taurus | `taurus` | 8 | 8 |
| The Wealth Company | The Wealth Company | `thewealth` | 12 | 11 |
| TRUSTMF | TRUST MF | `trustmf` | 11 | 11 |
| Unifi | Unifi | `unifi` | 3 | 3 |
| Union | Union | `union` | 31 | 31 |
| UTI | UTI | `uti` | 85 | 70 |
| WhiteOak Capital | WhiteOak Capital | `whiteoak` | 0 | 0 |
| WOC | WhiteOak Capital | `whiteoak` | 22 | 21 |
| Zerodha | Zerodha | `zerodha` | 22 | 12 |

## 4. "Adds to" and a sale whose house is not known

Where the house of a fund after the plan is not known, a plan is said to add to a house if its known lines gain (D451). Not any more where the plan also sells a held fund whose house is
blank: that fund may be of the same house.

## 5. A plan that leaves nothing invested (D475)

A plan that sells every holding and keeps the money as cash made the whole deck fail: the shares after the plan were divided by a total of nothing. Where nothing stays
invested, no share after the plan is worked or said: not of equity and debt, of a class, of a scheme or of a house. The deck, the workbook and the screen are built. Of the
other divisions by a total after a plan in `commentary`, `views` and the writers each already asks for a total above zero (`scopeShareAfter`, `shiftOf`, `companiesAfter`,
`weightedAnalytics`, the shares of `snapshotOf`), and the analytics slides after the plan are left out with their reason (CR-0052). `tests/acceptance/deck-plan-all-sold.test.ts`
has two books sold whole and one with a single fund left.

## 6. One category, one row (D477)

A held fund's category is the text of the portfolio file, a bought fund's the text of the fund list. "Large and Mid Cap Fund" and "Large & Mid Cap" gave two rows, and a sentence said
that the category goes "from 3 funds to none" where it goes to 1. `views/fund-category.ts` gives a category one name: the risk category of `engine/mf-analysis.ts` (`resolveRRCat`), as
the risk table spells it; for a category that table does not hold (debt, hybrid) the spelling of the returns lists, where only case, "and" or "&", hyphens, spaces or the word "Fund"
differ. `weightedAnalytics` reads it, and through it the tables and tiles of C-53 to C-55, the reasons of C-27, the sentences and the workbook's sheet. The holdings keep their own text:
tax, liquidity and the investment policy read that.

| Name printed | Texts that fall together |
|---|---|
| Large & Mid Cap | Large & Mid Cap; Large and Mid Cap, with "Fund" or "Funds"; any case |
| Thematic/Sectoral | Sector; Thematic Fund; Sectoral / Thematic; Sector / Thematic. The lists have two sheets, the risk table one category |
| ELSS | ELSS; Equity Linked Savings Scheme; ELSS Tax Saver Fund |
| Index | Index; Index Fund; Index Fund / ETF |
| Banking and PSU | Banking and PSU Fund; Banking & PSU Fund |
| Debt Oriented | Debt Oriented; "Debt Oriented34", the list's name with a footnote mark |

The test reads 86 texts (the lists, the risk table, the books of the tests and other spellings of holdings reports) as 45 categories.

Two texts stay apart on purpose: "Balanced Advantage" and "Dynamic Asset Allocation" are two sheets of the lists, and "Value / Contra Fund" names two categories. A sector named in the
file ("Sectoral - Banking & Financial Services") keeps its own row. Changed words with no plan: a book that writes "Sectoral / Thematic" prints "Thematic/Sectoral", and "Equity Linked
Savings Scheme" prints "ELSS".

Other readers that group by the text of a category, all of held funds alone, are as they were: MF Analysis (C-18, C-19) and Portfolio Quants, the category index of the look-through, the
overlap filter, and the category findings of the Observations and the investment pages (`commentary/combined.ts`, `commentary/observations.ts`, `insights`).

## 7. Not done here

- The portfolio service "Motilal Oswal-Founders" and the alternative fund "Motilal Oswal Founders Fund" share a key, since "Fund" is taken off. Held or bought together, they would be one
  scheme in the moves of a plan. The key does not know the product of a typed name, so it cannot keep them apart without parting a typed strategy from the one that is held.
- With everything sold, no sentence of the Observations says "nothing stays invested; the money is held as cash": the summary of the plan (`commentary/combined.ts`, OBS-PLAN)
  counts the findings whose effect is not measured.
- The Review Snapshot has no words of its own for a switch ("Moves this scheme to the Direct plan"): the point stays a next step.
- The Snapshot's next step on Regular plans ("Weigh the cost against the service") does not say that the plan moves a scheme to its Direct plan.
- The names in sentences (`commentary/say.ts`): a Direct plan held was printed "X Fund(G)", and a fund of the platform's report "X Fund Growth". Done at the join of
  the deck's pieces: section 8.
- Other pairs of category names still make two rows: "Floater Fund" and "Floating Rate", "Flexicap" and "Multicap" in one word, "Children's", "Retirement" and "Solution Oriented".
- Portfolio Actions says "Exit the holding" of a scheme that is sold in full, part into its Direct plan and part into another scheme.
- A fund house a file writes under two keys ("Zerodha" and "Zerodha Fund House") gives "not known" for a bought fund of it.
- The step of the Snapshot that does not mention what the plan adds.
- **The returns of a bought Direct plan are blank after the plan** on Rebalancing Analytics, though the list has them, so a switch lowers the part of the portfolio the weighted
  returns cover. By reading the code: the bought line carries the key of the Direct list, and `mfPlanRead` (`engine/returns/performance.ts`) then looks for it among the
  Regular plans. It was so before; correcting it changes a figure, so it is a piece of its own (CR-0077).

## 8. One name for one fund in the deck's sentences (the join of the deck's pieces, W-305)

Section 1 left the names in sentences as they were: a sentence took ONE ending off a name (`fundName`). With the scheme key, Portfolio
Analytics then printed "Axis Large Cap" where Portfolio Observations printed "Axis Large Cap Fund(G)" for the same Direct plan, and a
fund of the platform's report read "ICICI Prudential Large Cap Fund Growth" in a sentence beside "ICICI Prudential Large Cap" in the table.

**Rule.** A sentence names a fund as its line in Portfolio Analytics does: the scheme without its plan and option (`schemeName`,
section 1), however the file writes them. The name is no key: no figure, count or order changes.

| Where | Before | Now |
| --- | --- | --- |
| `commentary/say.ts`, `Said.fund`: every sentence of the Review Snapshot, the Portfolio Observations, the plan and the paragraphs of Portfolio Analytics that names a fund | `fundName` | `schemeName` |

| The file writes | A sentence said | It says now |
| --- | --- | --- |
| "ICICI Prudential Large Cap Fund - Growth" (the platform's report, a Regular plan) | "ICICI Prudential Large Cap Fund Growth" | "ICICI Prudential Large Cap" |
| "ICICI Pru Large Cap Fund(G)-Direct Plan" (the fund lists, a Direct plan) | "ICICI Pru Large Cap Fund(G)" | "ICICI Pru Large Cap" |
| "Axis Large Cap Fund-Reg(G)" (the fund lists, a Regular plan) | "Axis Large Cap" | the same |

**Not done here**

- The investment pages (C-45 to C-49, `views/cio-pages-vm.ts`), the cost lines (`commentary/cost-efficiency.ts`) and the plan's stages (C-32) still take one ending
  off a name: a Regular plan of the platform's report reads "X Fund Growth" there, and a held Direct plan of the fund lists "X Fund(G)". Their funds are the insight
  engine's, where two plans of a scheme are two funds; the view model also feeds the screen; and the tests find a fund on those pages by that name. A piece of its own.
- `fundName` itself, the current dashboard's code, is not changed.

Tests: `tests/acceptance/deck-one-fund-name.test.ts` (the function on both spellings; on an invented book with both plans of a
scheme held, in the platform's spelling and in the lists', every sentence that names the scheme names it as its line in Portfolio
Analytics does).

## 9. A fund of funds keeps its name (the join of the deck's pieces, W-305)

`schemeName` takes the endings off a name until nothing changes, and the last of them is the word "Fund". In "X Gold ETF Fund of Fund - Growth"
that word is the scheme's own, so the fund was printed "X Gold ETF Fund of" on Portfolio Analytics and, since section 8, in the sentences.

**Rule.** The word "Fund" at the end of a name stays where "of" stands before it, as the file writes it. "X Fund of Funds" and "X FoF" lost no word
before and are printed as written.

| The file writes | Printed before | Printed now |
| --- | --- | --- |
| "Sample Gold ETF Fund of Fund - Growth", "Sample Gold ETF Fund of Fund(G)-Direct Plan" | "Sample Gold ETF Fund of" | "Sample Gold ETF Fund of Fund" |
| "Sample Gold ETF Fund of Funds - Growth" | "Sample Gold ETF Fund of Funds" | the same |
| "Sample Gold ETF FoF-Reg(G)", "Sample Gold ETF FOF-(G)-Direct Plan" | "Sample Gold ETF FoF", "Sample Gold ETF FOF" | the same |

**The key of no name moves.** The key reads a name as before. Compared before and after over 15,688 names (every name of the six lists of the reference
data; each mutual fund also in four spellings of a holdings report; the 22 former names of the owner's table, in three spellings): 0 keys differ, and 6
printed names differ, all of them invented names that end in "Fund of Fund". No name of the lists ends so (they write "FOF"), so no listed name is
printed otherwise than before.

**Not done here**

- The key of "X Fund of Fund" is still "x fund of", and not the "x fof" of the lists' "X FOF": the word is taken off before the matcher's own reading of
  "fund of fund" applies. Of the 193 mutual funds whose listed name ends in "FOF", none has the listed key when written "Fund of Fund" in full; all 193
  have it when written "Fund of Funds". A holding the engine matches to a listed fund for sure goes by that fund's key and is not concerned. One that it
  does not, or a Direct plan the analyst types in full, is: beside the listed scheme the two read as two schemes. Changing it changes keys, so it is not
  done in this piece: [KI-598](../KNOWN_ISSUES.md), and the test pins it as an expected gap.

Test: `tests/unit/match/scheme-key.test.ts`, "a fund of funds keeps its name on a slide" (the three spellings, each in both plans; no listed name ends in
"of"; the expected gap).

## 10. A portfolio service is no mutual fund, though the names say the same words (review V-278)

The key reads "ICICI Prudential" as the lists' "ICICI Pru" and leaves "Fund" out, so the PMS "ICICI Prudential Large Cap" had the key of the fund
"ICICI Pru Large Cap Fund(G)". With both held, a plan that sold one marked both "reduced" in Portfolio Analytics, and after any plan the fund took the
service's name. A holding of another kind than a mutual fund now has its kind in its key. Test: `tests/acceptance/deck-same-words.test.ts`.
