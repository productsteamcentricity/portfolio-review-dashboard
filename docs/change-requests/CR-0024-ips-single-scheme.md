# CR-0024: the IPS single-scheme row reads a scheme's total in the scope

- **Asked:** 21 Dec 2026 (the delegated decision D246 on the single-scheme limit, CR-0020's review); round 2 the same day (D254,
  after the independent review): the row is about schemes only, a scheme the matcher splits joins by its name, and the slides keep
  the row on one line.
- **Status:** published on 21 Dec 2026 (PR #278, main `3904cfe`); built on `fix/cr0024-ips-single-scheme`, both dashboards in one change; joined with CR-0021 and CR-0023 on
  `feat/live-batch-3` (21 Dec 2026), where its script is applied after CR-0023's (the same page in either order).
- **Why:** a single-scheme limit is about one exposure. At family scope a scheme held by two members, or on two rows of the base file
  (two folios with different distributors, the Regular and the Direct plan), is one exposure.

## What the row reads

The IPS Profile Compliance table's "Single Scheme exposure" row is about schemes. It adds up the scheme holdings of the scope by
line, and reads the largest line over the scope's market value (the whole scope, every product, as before):

| Holding | Its line |
| --- | --- |
| A mutual fund (an ETF is class MF on both pages) or SIF that is matched | its scheme, whatever the plan, option, folio or holder: Regular and Direct, Growth and IDCW of one scheme are one line; two schemes of one house are two |
| A PMS strategy or an AIF that is matched | its record, by its exact key (two strategies of one manager can share a normalised name, so the name is not used) |
| A pooled fund of a product-class rule (GIFT City funds, Offshore funds) | no record: its name, normalised |
| A fund that is not matched | the line its name as written gives under the same key (normalised for a mutual fund, SIF or pooled fund; exact for a PMS or AIF): the one matched scheme of that key, else the other unmatched holdings of it. Never a fuzzy guess; a name two matched schemes share joins neither, and two matched schemes are never joined |
| A directly held share (listed or unlisted), a bond or NCD (rupee or US-dollar), a fixed deposit, a REIT or InvIT, P2P lending | no scheme: not on this row. The single-stock and single-issuer rows read the shares and bonds, unchanged |

A sovereign gold bond whose product is "Bonds" is read by both pages as a mutual fund without a record (no product-class rule
names it), so it is on this row by its name, as before. Kept apart, as built: a segregated portfolio and its scheme (two records), a
fund of funds and the ETF it holds (two schemes), and two option records of one PMS strategy (PMS is keyed by its exact record).

The scope is the family on both screens and slides; a client's model gives that client's total. On a tie the first line in file order
is read. The row's Particulars name the line (its largest holding's name as written, and how many holdings it adds); the new
dashboard's notes and the current page's tab list the holdings added, each with its client and share. On a slide the row stays
on one line: when the text does not fit, the name is cut after its last whole word that fits and ends in "..." (the count kept);
the new dashboard measures with its Cambria widths, the current page with a per-character estimate that is never narrower than
Cambria for any name of the fund and stock tables.

A single holding row is not the row's unit: the line of its scheme is.

## Where

- **New dashboard:** `app/src/engine/ips.ts` (`schemeIdOf`, `schemeLineKeys`, `ipsSchemeLines`, `ipsActuals`), `app/src/views/ips-vm.ts`
  (`schemeParticulars`, `fitParticulars`, `schemeEvidence`); section 2's IPS table and slide C-12 print the view-model.
- **Current page:** `tools/patches/2026-12-21-cr0024-ips-single-scheme.js`, in the UI script's `window.getIPSData` (the
  single-scheme lines and its return line) and `renderIPS` (the Particulars cell, the line under the table), and the exporters'
  "ips" slide (its row list). The scheme of a mutual fund is `ENGINE.normalize` of its matched key, as the new dashboard's
  `nameKey`.
- **Readers of the figure:** the IPS tab and the IPS slide on each dashboard. No workbook sheet, AI Analyst input or observation
  card reads it.

## Measured

Over the embedded universes, the scheme key joins only option variants: in MF_PERF three pairs (the Growth and IDCW rows of three
liquid ETFs), none in SIF_PERF or AIF_PERF. In PMS_PERF three pairs of records share a normalised name, one pair of them two
different strategies of one manager, so PMS and AIF are keyed by their exact record.

On the books of the parity tests (120 scopes, family and each client), leaving shares and bonds off the row changes three client
scopes of the sweep book, each from a listed share to a fund about 0.03 points smaller; each of those shares is in the single-stock
row's look-through. No exposure leaves the table.

## Tests

`tests/unit/engine/ips-single-scheme.test.ts` (hand-worked, both dashboards: one scheme on two rows above the limit, Regular and
Direct, two schemes of one house, two members, a PMS strategy, shares, an unmatched name, client scope,
matched and unmatched spellings, products that are no scheme, the slide's one-line rule); `tests/exports/pptx/c12-ips.test.ts`
(the longest names on C-12); `tools/regression/CR-0024-ips-single-scheme.js`; `tests/parity/ips.parity.test.ts` compares the row's Particulars and evidence on
every book.
