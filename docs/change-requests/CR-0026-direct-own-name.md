# CR-0026: the new dashboard's Direct row reads the Direct record of the holding's own name; "Banking and PSU" with and without "Debt"

- **Asked:** 21 Dec 2026, the follow-ups of the independent review of CR-0021: the two dashboards give a holding the same Direct
  row; one fund name of the look-through review.
- **Status:** built on `fix/cr0026-direct-own-name`, on CR-0021; new dashboard only (`index.html` unchanged); goes live on the
  owner's "release".
- **Review:** one independent review (code and finance together).

## The rules (new dashboard)

1. **Direct list, own name.** A mutual fund that has no Regular record reads, in the Direct list, the Direct record that the
   new dashboard's name matcher (every guard of CR-0021 rule 3) gives for the holding's own name, as the current dashboard
   does (CR-0021 rule 4). A former name in brackets is not looked up. The Regular table's ETFs compete with the Direct keys:
   a name whose best match is one of them is that ETF, and the row shows dashes. In a retirement, pension or children's
   scheme a name that finds nothing is asked once more without the word "Savings" (the registrars' "Retirement Savings
   Fund" is the table's "Retirement Fund"). The record's option (Growth, IDCW, bonus) must be the holding's own, as for the
   Direct twin (KI-054).
2. A holding whose Regular record has no Direct twin and no single plan reads the same way, its Regular record competing:
   when that record is the best match, the row shows dashes, as before.
3. **"Banking and PSU".** The second normaliser reads "Banking and PSU Debt" as "Banking and PSU", the SEBI category name
   that the vendor's expense table and AMFI write without "Debt". "SBI Banking and PSU Fund" reads SBI Banking and PSU Debt
   Fund, never the house's PSU Bank index fund.
4. Unchanged: the Regular list, the E-147 weighted returns and Portfolio Quants (one plan decision, `mfPlanRead`), the
   Direct twin where there is one, the single-plan rule.

## Measured both ways (CLAUDE.md rule 4)

- The union measurement of CR-0021 (`tools/cr0021-union/`, 80,385 spellings), new dashboard, Direct row: no record before
  and the scheme's own now for 625 spellings; own to another 0; own to none 0; Regular row unchanged.
- Against the current dashboard, name by name: where the two Regular rows agree, the Direct rows agree for every spelling.
  Where neither has a Regular row, 12 spellings differ: the current dashboard reads a Direct record and the new one shows
  dashes. Six are registrar forms of two retirement plans whose table keys are abbreviated ("Mod Plan", "Prog Plan"), one
  is a house name written long, and the rest are IDCW spellings, which the new dashboard reads only at an IDCW record.
- "Banking and PSU", over the vendor's expense-table names (7,853 names): 22 names of nine houses now read their own
  scheme; no other name changes; the union is unchanged.

## Patch script and tests

No `index.html` change. `app/src/engine/match/direct-own.ts`, `app/src/engine/returns/performance.ts`,
`app/src/engine/match/normalize.ts`; `tests/unit/returns/direct-own-name.test.ts`; `tools/cr0021-union/app.mts`.
