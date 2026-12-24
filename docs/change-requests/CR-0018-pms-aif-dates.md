# CR-0018: the PMS and AIF tables state their own dates

- **Asked:** 17 Dec 2026, the owner: update the PMS and AIF performance from the Products Team's workbook; an instrument that
  is not in it from its own page in the Investment Reckoner; add new funds.
- **Status:** published on 17 Dec 2026 (PR #273, main `4478443`); built on `data/2026-12-mid-month`.
- **Why a page change is needed:** the mutual fund and SIF figures are as on 15 Dec 2026, the PMS and AIF figures are month-end
  figures of 30 Nov 2026, and some PMS and AIF are in neither source and keep an earlier date.

## What changes on the page

1. The PMS and AIF tables carry their own date in their title, as the SIF table does, and their caption follows it.
2. A row of another date says so after its name, for example "(as on 31 Oct 2026)".
3. A row with a condition on its figures says so too: returns before fees, the series or class the figures belong to, AUM of all
   series, every period annualised.
4. The benchmark rows of the two tables are the same benchmarks at the tables' date (block `PA_BENCH`). BSE 500 is the total
   return index the workbook gives.
5. A row of another date is not called behind its benchmark in the observations, and the drafted rebalancing rationale gives its date
   instead of the benchmark.
6. A fund the data files as debt is grouped as debt and set against a debt benchmark, whatever the base file calls it, and is a debt
   asset when picked as a proposed fund.
7. An uploaded PMS/AIF performance file clears the built-in date, as the file states none; its reset restores it.

## Data

`buildtools/build_pms_aif.js` with `buildtools/pms-aif-map.json` (the name map). It stops on an unknown row, a missing column, a sheet
of another date, and a benchmark row that does not agree with the page's block of that date.

A PMS row in neither source keeps its returns and takes the date on its own row of the vendor file it came from (the issue of 31 Aug
2026, "Risk Ratios Date"). Every kept row's returns equal that file's; the build stops when one does not, because another issue has
other dates. The three "FIRST" strategies of that file are the Sundaram FIRST Debt PMS and give way to the workbook's rows.

## Not loaded, and why

- Gift City and offshore funds whose returns are in US dollars: the tables and their benchmarks are in rupees.
- Feeder funds whose page gives only the master fund's returns.
- Closed-ended private equity and credit AIFs: their pages give a target yield or a past fund's IRR, not returns.

## Tests

`tools/regression/CR-0018-pms-aif-dates.js`.
