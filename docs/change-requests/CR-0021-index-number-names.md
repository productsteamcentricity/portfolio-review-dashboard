# CR-0021: a fund name reads the same however its index number and common words are written; Direct rows read the holding's own scheme

- **Asked:** 18 Dec 2026, the owner: a fund's own performance and AUM for every fund, checked across all funds.
- **Status:** built on `fix/cr0021-index-number-names`; goes live only on the owner's "publish" (current dashboard) and "release" (new dashboard).
- **Review:** one independent review (code and finance together).

## The rules, on both dashboards

1. **Index numbers.** A word of letters followed by digits is read as two words: "Nifty100" and "Nifty 100", "Midcap150" and
   "Midcap 150", "Next50" and "Next 50" are the same name.
2. **Words written several ways read as one:** "Exchange Traded Fund" and "ETFs" as "ETF"; "FoFs" and "Fund of Funds" as "FoF";
   "EqualWeight" as "Equal Weight"; "LargeMidcap" as "Large Midcap".
3. **In the fuzzy step of the name match** (never for an exact name or a pinned name): a holding whose name carries numbers of
   two or more digits takes only a record with the same numbers; a holding whose name names an index family (Nifty, Sensex / BSE,
   Nasdaq, MSCI and others) takes only a record naming the same families; a folio number is not the fund's number. Where no
   record passes, the row shows dashes.
4. **Direct rows.** A holding's Direct row is a record of its own scheme: its exact name, the Direct twin of its Regular record,
   or a pinned name. An ETF, or another scheme with one plan, shows its own record in the Direct list. The Cost tab and the
   proposed-funds block follow the same rule.
5. Two names of the owner's renamed-scheme list (`data/owner/fund-aliases.json`, lines 18 and 21) are pinned on the current
   dashboard for every section.

## Measured both ways (CLAUDE.md rule 4)

- Every key of the performance tables, written as it is, with the number apart and with the number joined (2,525 names): each
  reads its own Regular record and its own Direct record on both dashboards.
- No name loses a record it reads by its own name; no two different schemes share a normalised name that did not before.
- All 1,699 schemes present in both plan tables read their own plan in both spellings.
- The same holds for the expense-ratio table and the fund managers. For the risk ratios one name reads a record under its former
  name, as CR-0019 provides.
- The two dashboards give the same record for 2,522 of the 2,525 names in each plan; the other three are income options of one
  scheme.

## Patch script and tests

`tools/patches/2026-12-18-cr0021-index-number-names.js` (applied to the page of CR-0019 it gives the page of this change byte for
byte). `tools/regression/CR-0021-index-number-names.js`; `tests/parity/index-number-names.test.ts`; the matching and performance
ledgers of `tests/parity`.
