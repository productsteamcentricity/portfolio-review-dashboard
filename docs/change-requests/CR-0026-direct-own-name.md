# CR-0026: the new dashboard's Direct row reads the Direct record of the holding's own name; "Banking and PSU" with and without "Debt"

- **Asked:** 21 Dec 2026, the follow-ups of the independent review of CR-0021: the two dashboards give a holding the same Direct
  row; one fund name of the look-through review.
- **Status:** published on 21 Dec 2026 (PR #279); built on `fix/cr0026-direct-own-name`, on CR-0021; new dashboard only (`index.html` unchanged); goes live on the
  owner's "release".
- **Review:** one independent review (code and finance together).

## The rules (new dashboard)

1. **Direct list, own name.** A mutual fund that has no Regular record reads, in the Direct list, the Direct record that the
   new dashboard's name matcher (every guard of CR-0021 rule 3) gives for the holding's own name, as the current dashboard
   does (CR-0021 rule 4). A former name in brackets is not looked up. The Regular table's ETFs compete with the Direct keys:
   a name whose best match is one of them is that ETF, and the row shows dashes. A name with "Retirement Savings" that finds
   nothing is asked once more without the word "Savings" (the registrars' "Retirement Savings Fund" is the table's
   "Retirement Fund"). Only there: in a children's scheme the word names a scheme of its own ("HDFC Children's Gift
   Fund-Savings (Lock In)" is not "HDFC Children's Fund (Lock in)", which has its own expense ratio), so such a name keeps it
   and, with no record of its own, shows dashes (review V-205 F1). The record's option (Growth, IDCW, bonus) must be the
   holding's own, as for the Direct twin (KI-054).
2. A holding whose Regular record has no Direct twin and no single plan reads the same way, its Regular record competing:
   when that record is the best match, the row shows dashes, as before.
3. **"Banking and PSU".** The second normaliser reads "Banking and PSU Debt" as "Banking and PSU", the SEBI category name
   that the vendor's expense table and AMFI write without "Debt". "SBI Banking and PSU Fund" reads SBI Banking and PSU Debt
   Fund, never the house's PSU Bank index fund.
4. **The Regular list** changes only through rule 3: a "Banking and PSU" name written without "Debt" reads the Regular record
   of the house's own "Banking and PSU Debt" fund, and what is keyed by the Regular record follows it (look-through, risk,
   expense ratio, fund managers). Unchanged: the E-147 weighted returns and Portfolio Quants (one plan decision,
   `mfPlanRead`), the Direct twin where there is one, the single-plan rule.

## Measured both ways (CLAUDE.md rule 4)

- The union measurement of CR-0021 (`tools/cr0021-union/`, 80,385 spellings), new dashboard, Direct row: no record before
  and the scheme's own now for 625 spellings; own to another 0; own to none 0. These counts are for that union only.
- The wider union of the independent review (274,963 spellings: the CR-0021 generator, the spelling sets of the reviews of
  CR-0021, every key of the vendor's expense table and the fund names of the test fixtures), new dashboard: Regular record
  and Direct row own to another 0 and own to none 0. Regular record: 505 spellings, every one a "Banking and PSU Fund"
  spelling of nine houses (Bajaj Finserv, Bandhan, Invesco, LIC, Mirae, Nippon, SBI, Sundaram, UTI), now read the house's
  own "Banking and PSU Debt" fund (rule 3); no other Regular record changes. Direct row: 1,947 spellings change, each
  to the holding's own scheme: 1,309 that had no record read their own Direct record; 592 more do so as well (459 "Banking and PSU" spellings through the Direct twin of their
  own Regular record, 67 spellings of the Aditya Birla SL Gilt Fund Instant Gain plan, 46 of the HDFC Retirement Savings
  plans, and 16 "Kotak Gilt-Invest-PF&Trust(QD)" spellings, which read the Growth record because the code (QD) is not read as
  an option: KI-537); and 46 SBI and Mirae "Banking and PSU" spellings move to the Direct record of their own debt fund. The
  26 spellings of "HDFC Children's Gift Fund-Savings (Lock In)" show dashes (rule 1); no other Direct row changes.
- Against the current dashboard, name by name, over the wider union. Where the two Regular records agree, the Direct rows
  agree except for 24 IDCW spellings of four schemes whose Direct key carries no option: the current dashboard reads that
  key, the new one shows dashes (the option rule of KI-054). Where neither has a Regular record, 765 spellings differ, and
  in each the current dashboard shows a Direct record and the new one shows dashes: 307 option spellings (the new dashboard
  reads only a record of the holding's own option); 298 old scheme names (old LIC schemes, "HDFC Hybrid Equity Fund") for
  which the current dashboard shows the closest-named scheme's record (KI-538); and 160 registrar forms of the holding's own
  scheme that the new dashboard leaves as a named gap (four names: the Tata Retirement Savings Moderate and Progressive
  plans, whose keys are abbreviated "Mod Plan" and "Prog Plan", "Kotak Mahindra Gilt PF&Trust" and "LIC MF Gilt Fund-PF";
  KI-538). The 26 spellings of "HDFC Children's Gift Fund-Savings (Lock In)" have a Regular record on the current
  dashboard only: it reads the "HDFC Children's Fund (Lock in)" record in both lists, the new dashboard shows dashes
  (KI-538). The 12 differences of the CR-0021 union above were counted over that union alone.
- "Banking and PSU", over the vendor's expense-table names (7,853 names): 22 names of nine houses now read their own
  scheme; no other name changes; the union is unchanged.

## Patch script and tests

No `index.html` change. `app/src/engine/match/direct-own.ts`, `app/src/engine/returns/performance.ts`,
`app/src/engine/match/normalize.ts`; `tests/unit/returns/direct-own-name.test.ts`; `tools/cr0021-union/app.mts`.
