# CR-0021: a fund name reads the same however its index number and common words are written; Direct rows read the holding's own scheme

- **Asked:** 18 Dec 2026, the owner: a fund's own performance and AUM for every fund, checked across all funds.
- **Status:** built on `fix/cr0021-index-number-names`; goes live only on the owner's "publish" (current dashboard) and "release" (new dashboard).
- **Review:** one independent review (code and finance together).

## The rules, on both dashboards

1. **Index numbers.** A word of letters followed by digits is read as two words: "Nifty100" and "Nifty 100", "Midcap150" and
   "Midcap 150", "Next50" and "Next 50" are the same name.
2. **Words written several ways read as one:** "Exchange Traded Fund" as "ETF" and "Exchange Traded Funds" as "ETFs"; "FoFs",
   "Fund of Fund" and "Fund of Funds" as "FoF"; "EqualWeight" as "Equal Weight"; "LargeMidcap" as "Large Midcap"; "Multi - Cap"
   as "Multi-Cap". "ETFs" is never read as "ETF": no ETF is named in the plural, and a fund of ETFs is not an ETF.
3. **In the fuzzy step of the name match** (never for an exact name or a pinned name): a holding whose name carries numbers of
   two or more digits takes only a record with the same numbers; a holding whose name names an index family (Nifty, Sensex / BSE,
   Nasdaq, MSCI and others) takes only a record naming the same families; a folio number is not the fund's number; the word ETF, like
   the word Fund, is no evidence of the same scheme. An ETF's record (ETF or BeES, not a fund of funds) is refused to a holding
   whose own name shows it is not that ETF: it names a fund of funds, or, without saying ETF, states a plan or an option (Reg,
   Regular, Direct, Growth, (G), IDCW, Dividend, Bonus, Plan, Option) that the ETF's name does not carry. A bare name ("DSP BSE
   Sensex") may take the ETF's record. A holding that says ETF, BeES or Exchange Traded, unless it names a fund of funds, takes
   only an ETF's record. When a record refused for its form scored better than the best record left, the one left stands only
   if it names the same thing in another form (the same words but for ETF, BeES, Fund, Index and FoF); otherwise no record is
   read. A holding of a retirement, pension or children's fund takes only a record of the same kind and with the same plan
   words (Equity, Hybrid Equity, Pure Equity, Aggressive, Moderate and the like): never another scheme of the house, such as
   its Equity Savings Fund. A provident-fund sub-plan ("PF") takes only a PF record. Where no record passes, the row shows
   dashes.
4. **Direct rows.** A holding's Direct row is a record of its own scheme: its exact name, a pinned name, or, in this order on
   the current dashboard: where the Regular record was read by the exact name or a pin and the holding's name does not state
   Direct, the Direct twin of that record; otherwise the holding's own name is looked up in the Direct table with every guard
   of rule 3 (the Regular record, or with none the Regular table's ETFs, competing, so that a name that is theirs is not read
   as another Direct key), and the own-name result wins over the twin; the twin is used when that gives nothing, and only if
   it passes the same guards against the holding's own name. A former name in brackets is not used for this look-up. A mutual
   fund with no Regular record is looked up in the Direct table the same way. The new dashboard reads the Direct twin of its
   Regular record, and shows dashes where it has none. A scheme with one plan shows its own record in the Direct list only where the holding's own name states no
   plan or reads as an ETF. The Cost tab and the proposed-funds block follow the same rule.
5. The owner's renamed-scheme list (`data/owner/fund-aliases.json`) is pinned on the current dashboard for every section, as the
   new dashboard already reads it: lines 1 to 9, 12, 14 to 16, 18 and 21. Line 17 is not pinned (its former name's key is also
   another scheme's key).

## Measured both ways (CLAUDE.md rule 4)

- Every key of the performance tables, written as it is, with the number apart and with the number joined (2,525 names): each
  reads its own Regular record on both dashboards, and its own Direct record wherever the scheme has one.
- A fund written without the word "Fund" (for example a gold fund beside the same house's gold ETF) reads the fund's own Regular
  record and its own Direct plan on both dashboards.
- No name loses a record it reads by its own name; no two different schemes share a normalised name that did not before.
- All 1,699 schemes present in both plan tables read their own plan in both spellings.
- The same holds for the expense-ratio table and the fund managers. For the risk ratios one name reads a record under its former
  name, as CR-0019 provides.
- The two dashboards give the same record for 2,522 of the 2,525 names in each plan; the other three are income options of one
  scheme.
- An independent check of 31,443 spellings in nine fund tables: no scheme that has a record of its own loses it.
- The union measurement (`tools/cr0021-union/`, 72,317 spellings: every key of the fund tables as written, apart, joined,
  and with one element dropped or abbreviated at a time: ETF, Exchange Traded Fund, Fund, Index Fund, Index, FoF, the plan,
  the option, Plan, the fund house's long and short forms, TRI, "- Growth Option", upper case; with the review's lists), on
  both dashboards against the published build, over the Regular, Direct, SIF, look-through, risk, expense-ratio and manager
  records. A spelling that read its own scheme there reads it now, except where these rules decide otherwise, each case
  listed in the measurement's table: an ETF written with a plan or an option but without "ETF" (no record, or the house's fund
  of the same index), a fund of funds written with "ETF" but without "FoF" (its ETF, or no record), a bare name of an index the
  house runs both as an ETF and as an index fund (the ETF), and Direct rows of schemes without a Direct plan of their own.
  Since the review's third pass the union also carries, for every key of the Direct table, the registrar's long form
  ("<scheme> - Direct Plan - Growth", in upper case and with "- Direct Growth"), and, for every scheme with an AMFI name in the
  repository's committed data (`tests/parity/amfi-names.json`), that name as "- Direct Plan - Growth", "- Regular Plan -
  Growth", "- Direct Plan - Growth Option", "- Growth" and "- IDCW" (80,385 spellings in all). None of these realistic
  spellings loses a record it read by its own name. The fund tables carry no other official name.
  `tools/regression/CR-0021-index-number-names.js` and `tests/parity/index-number-names.test.ts` check a fixed sample of it.

## What this change leaves as it is

- Six schemes whose only Direct key in the table is a sub-plan of the scheme show dashes in the Direct list.
- Four funds of funds that have no holdings list of their own show dashes in the look-through.
- A holding with no holdings list of its own: its look-through is the subject of the next change request.

## Patch script and tests

`tools/patches/2026-12-18-cr0021-index-number-names.js` (applied to the page of CR-0019 it gives the page of this change byte for
byte). `tools/regression/CR-0021-index-number-names.js`; `tests/parity/index-number-names.test.ts`; the matching and performance
ledgers of `tests/parity`.
