# CR-0075: a fund name the app cannot match: the nearest name offered, one click, and what is missing said before the export

- **Asked (the ten next changes of 29 Dec 2026, change 8; the Moderator's ticket W-303, 30 Dec 2026):** a scheme name one letter off in the
  portfolio file is refused by the strict matching rule. The import report listed it as plain text, and the deck then printed the fund
  without its return, ratios, company list or cost. Offer the nearest name of the app's own lists, ask, and say before the export what is
  still missing.
- **Status:** in review (W-303, 30 Dec 2026).
- **Scope:** the new dashboard: section 1's import report, the Downloads panel, and one module of the engine that only proposes. **The owner's
  matching rule is unchanged** (`engine/match/instrument.ts`, `pms.ts`) and stays the only judge: nothing is matched without a click. The
  current dashboard's `index.html` and its insights bundle are unchanged.

## 1. What the analyst sees in section 1

| Where in the import report | What it says |
| --- | --- |
| **Unmatched holdings** | one line for one name, whatever its rows and accounts ("mutual fund, 2 holdings"). Under it, where there is one, the nearest name of the list, what differs in words ("The file says "**Stategy**", the list "**Strategy**"."), and a button **Use this fund**. At most three names, the nearest first |
| the same list, a Direct plan of which the list has the Regular plan alone | the sentence that says so, and no button: another plan is said, never offered |
| **Matched, but the spelling points to another fund** (new, only when there is one) | the rule passes over a word that no list knows. So a slip in the one word that tells two funds of a house apart can leave the name with the other fund. The match stays; the fund of the mended name stands beside it with the same button |
| **Fund names confirmed by the analyst** (new, only after a click) | the file's name, the fund it is matched to, what differs, and a button **Take back** |
| **How the holdings were matched** | a line of its own for the confirmed names, after a click only |

After a click the focus goes to the next name with an offer, else to the list of confirmed names, as in the other lists. The audit log gets one
entry for a name confirmed and one for a name taken back: how many holdings, never the name.

## 2. How near is near (`engine/match/near-names.ts`)

The module mends **one slip** in the name, the way the lists spell the word, and asks the owner's rule about the name so mended. What the rule
then takes is offered.

| | Rule |
| --- | --- |
| A slip | in one word that no list, synonym or alias knows: a letter too many, a letter missing, a wrong letter, or two neighbours the wrong way round. Two of these where the list's word has eight letters or more |
| Also, in words the lists know too | a space too many or too few ("Blue chip", "Focusedequity"), the "s" of a plural, a letter written twice or once ("Focussed" for "Focused") |
| Never touched | numbers and roman numerals (a year, an index, a series) |
| A known word | otherwise never read as another one: "Health" is no slip for "Wealth" |
| A second slip in the name | no offer: the name says too little |
| What must agree besides | every word that says something, both ways; every number; every index family. "Fund", the house's own words, plan and option may be missing or doubled |
| The plan | a Direct plan is offered only a name of the Direct list, a Regular plan never one |
| Several rows and accounts | the offer must hold for each of them, and be one fund |
| Which lists | mutual funds, SIF, AIF, PMS. A listed share goes by its ISIN and its company's name, as before |

A fund the lists do not have gets no offer: it stays in the list of unmatched holdings.

## 3. What a click does

- The confirmed name is **the file's own name with the one word respelt**; plan, option and form stay as the file has them. So the review is
  the one of a file that spells the word right, in every part: a test compares the two.
- The name is replaced **before every reader**: matching, returns, ratios, company lists, cost, tax lots and the join of the transactions.
- The **transactions file** gets the same correction, whether it carries the slip or not, and whether it is opened before or after the click.
  A registrar's other form of the same name with the same slip is respelt too.
- An expense ratio the analyst typed for the fund stays with it.
- The workbook has the confirmed name on every sheet, Holdings (as loaded) included; the row numbers there lead back to the file, and the Audit Log
  says of how many holdings a name was confirmed.
- **Take back** gives the file's name and the earlier state again. A new portfolio file starts without confirmed names.
- A confirmed name is not asked about a second time. Where a later monitor file spells the fund another way, the report says that the name is
  matched to nothing in the data now in use; taken back, the file's name is asked about again.
- The rebalancing plan, the ticks and the labels stay as they are. A file being prepared at the moment of the click is not saved, as after any
  other change of the review.

## 4. Beside the downloads

Two quiet blocks above the download buttons, each only while there is a fund for it.

- **Funds not matched to the lists,** with the number of funds and their share of the portfolio beside the title: each fund, largest first and
  **whatever its size**, with its share and what the deck has nothing to show of for it (the scheme's returns, risk ratios, list of holdings,
  cost), read from the results the deck prints; the holding's own XIRR and gain come from the files and are there. It says where a near name can
  still be confirmed.
- **Matched, but the spelling points to another fund:** each such fund, its share, the fund whose figures the deck has and the fund its spelling
  points to.

Of more than eight funds the six largest are shown and the others stand under a fold, each named. The blocks hold up no download; the check on
the value without a match, which can, stays as it is, and a confirmed name takes the fund out of it.

## 5. Measured on the lists in use

In one word of each name a letter was dropped, added or changed, or two were swapped, at random (names of the reference data and the official AMFI
names of the tests; no client data). "Taken" is the owner's rule alone, as before this change.

| Names tried, one slip each | Number | Taken as the right fund in spite of the slip | The right fund offered first | Nothing offered | Another fund offered first |
| --- | --- | --- | --- | --- | --- |
| Mutual funds, official names | 1,174 | 304 | 859 | 11 | 0 |
| Mutual funds, list names | 2,124 | 431 | 1,687 | 5 | 1 |
| PMS | 710 | 533 | 177 | 0 | 0 |
| SIF | 41 | 24 | 15 | 2 | 0 |
| AIF | 18 | 4 | 14 | 0 | 0 |

- The one name with another fund first: one letter turned HSBC into a word as near to HDFC. Both funds were offered, each with what differs, the
  right one second.
- 68 of the 4,067 names are of the second list of part 1: the right fund was offered beside the match.
- Two slips in a word of eight letters or more: of 902 list names 889 had the right fund offered first, 4 were taken, 9 had no offer.
- Every listed name as it is written (2,958 names): taken, and no question asked.
- 400 funds taken out of the list, each asked for as written and with a slip: another fund was offered 0 times.

The tests hold three of these on a part of the mutual fund list (`tests/unit/match/near-names.test.ts`): one slip, the names as written, and the
funds taken out.

## 6. The feet of the deck's pages

What the pages say of a fund without data, on a deck with such funds:

| Page | Its foot today | To do |
| --- | --- | --- |
| Equity Analytics | the share by value of the investments that hold equity whose holdings are known | nothing |
| Portfolio Analytics | `*` beside a figure that rests on a part of its line, and the share under each tile | nothing |
| Overlap Matrix | how many holdings have no company list; **not their share** | one line, with the slides' own work |
| Portfolio Cost Analysis, Cost Efficiency | the number or the names of the schemes without a ratio, and the share or the value the cost covers | nothing |

No slide is changed here.

## 7. Known, and not done

- **Keeping a confirmed name for later reviews** needs the owner's word: his list of names (`data/owner/fund-aliases.json`) is his.
- A confirmed name lives in the open review. A saved review file does not carry it yet.
- A slip in the transactions file alone, of a fund the portfolio file spells right, is not asked about; its rows are listed as not joined, as
  before. The names of an uploaded PMS or AIF statement are not respelt.
- A name the rule takes rightly in spite of a slip is no question, so it keeps its spelling in this review.
- The word of the plan misspelt alone ("Dirct Plan") is not asked about.
- A name with two slips in different words gets no offer; nor does a slip that makes another word the lists know ("Gold" without its first letter,
  a house's name become the word "SIF").

## 8. Checks

- `tests/unit/match/near-names.test.ts`: the rule on invented lists (each kind of slip, a stranger, a Direct plan beside a Regular list,
  another year, index, series and theme, two accounts of one misspelt fund), and the attack of part 5.
- `tests/integration/near-names.test.ts`: the click through the store: the slip in both files, in the portfolio file alone and in the
  transactions file alone; two accounts, one click; taken back; what stays; a new file.
- `tests/unit/views/near-names-screen.test.ts`: the lists and their buttons, and the two blocks beside the downloads.

## 9. At the join (W-319, 31 Dec 2026)

- **The capital gains report takes the confirmed name too** (CR-0069 came into the same branch). Its sales are checked against the transactions by the scheme's name: with the transactions respelt and
  the report not, one click could part a sale from its own transactions. The report is kept as it was read, and "Take back" gives it back.
- **Two houses one letter apart:** where the file's AMC column names the house, its spelling is offered first (a follow-up of the unfinished review, V-267). Without the column both are offered, as before.
- **A saved plan (CR-0073) names a holding as the review does,** so a plan saved after the click is loaded after the click; before it, the row is left out and named.
