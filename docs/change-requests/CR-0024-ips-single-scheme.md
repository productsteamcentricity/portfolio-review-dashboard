# CR-0024: the IPS single-scheme row reads a scheme's total in the scope

- **Asked:** 21 Dec 2026 (the delegated decision D246 on the single-scheme limit, CR-0020's review).
- **Status:** in review; built on `fix/cr0024-ips-single-scheme`, both dashboards in one change.
- **Why:** a single-scheme limit is about one exposure. At family scope a scheme held by two members, or on two rows of the base file
  (two folios with different distributors, the Regular and the Direct plan), is one exposure.

## What the row reads

The IPS Profile Compliance table's "Single Scheme exposure" row adds up the holdings of the scope by line, and reads the largest line
over the scope's market value:

| Holding | Its line |
| --- | --- |
| A mutual fund or SIF that is matched | its scheme, whatever the plan, option, folio or holder: Regular and Direct, Growth and IDCW of one scheme are one line; two schemes of one house are two |
| A PMS strategy or an AIF that is matched | its record, by its exact key (two strategies of one manager can share a normalised name, so the name is not used) |
| A fund that is not matched | the holdings of the exact same name as written |
| A share, a bond, any other product | each holding apart, as before |

The scope is the family on both screens and slides; a client's model gives that client's total. On a tie the first line in file order
is read. The row's Particulars name the line (its largest holding's name as written, and how many holdings it adds); the new
dashboard's notes and the current page's tab list the holdings added, each with its client and share.

Before this change the row read the largest single holding row.

## Where

- **New dashboard:** `app/src/engine/ips.ts` (`schemeLineKey`, `ipsSchemeLines`, `ipsActuals`), `app/src/views/ips-vm.ts`
  (`schemeParticulars`, `schemeEvidence`); section 2's IPS table and slide C-12 print the view-model.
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

## Tests

`tests/unit/engine/ips-single-scheme.test.ts` (hand-worked, both dashboards: one scheme on two rows above the limit, Regular and
Direct, two schemes of one house, two members, a PMS strategy, shares, an unmatched name, client scope);
`tools/regression/CR-0024-ips-single-scheme.js`; `tests/parity/ips.parity.test.ts` compares the row's Particulars and evidence on
every book.
