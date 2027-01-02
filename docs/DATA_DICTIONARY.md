# Data dictionary (new application)

| | |
|---|---|
| Version | **v0.5**, 27 Oct 2026, extended 2 Nov 2026 (milestone M1.4, D-039, with its fix round the same day and its second fix round integrated on 2 Nov 2026; v0.4 was D-036, the capital-gains upload, 23 Oct 2026, revised 27 Oct 2026, and its review; v0.3 was the financial review of M1.3; v0.2 was M1.3's shared model types in `app/src/model/`; v0.1 was M1.1 with the owner's answers D-024 to D-033) |
| Scope | the data model of the **new** Portfolio Review application. The legacy `index.html` is described in [legacy/ARCHITECTURE.md](legacy/ARCHITECTURE.md) and the conventions section of `CLAUDE.md`; how the new application is built is in [ARCHITECTURE.md](ARCHITECTURE.md) |
| Owns | every entity, field, metric path, missing-data status, unit and calculation definition of the new application ([09-repository-and-docs-structure.md](new-build/09-repository-and-docs-structure.md) §3). The PRD (§6), the architecture and the observation rule bank link here and do not restate these definitions |
| Built from | the Phase 0 architecture's model section ([03-architecture.md](new-build/03-architecture.md) §6, with §8, §9, §12, §16) and the record and metric-path sections of [observation-rule-bank.md](new-build/observation-rule-bank.md) (§1, §2) |
| Not here | data sources, roles, publication classes and freshness rules ([06-data-source-inventory.md](new-build/06-data-source-inventory.md)); observation thresholds (rule bank §3, to become `data/owner/observation-thresholds.json`); design tokens ([deck-design-system.md](new-build/deck-design-system.md)) |

**What v0 is.** The names, meanings and sources of every entity and field that Phase 0 specified. Field types,
enumerations and optionality are fixed in this file, in the same pull request, when each module is built (the shared
model in M1.3, then every milestone that adds fields or metrics). The "Phase 0 source" column says where each item
was specified, so a reviewer can check that nothing was added on the way.

**Implemented in M1.3** (types in `app/src/model/`, erasable TypeScript, constants only): the statuses and
`Value<T>` (§2, §3), identifiers (§4), `SourceFile` and import records (§5.1), `Holding` (§5.3), clients,
accounts, folios and ownership (§5.6), `ValidationResult` and analyst questions (§5.8) and `AuditEntry` (§5.14);
filled by the base-file reader `app/src/ingest/base-file.ts`. The other entities are still Phase 0 definitions.
`03` is `new-build/03-architecture.md`; `06` and `09` are the other Phase 0 deliverables; [DA], [IE] and [PO] are the
investigator files listed in [new-build/README.md](new-build/README.md); OD-nn are the audit decisions
([audits/2026-10-19-decisions.md](audits/2026-10-19-decisions.md)), D-nnn the [decision register](DECISIONS.md), Q-nn
and ND-n the [open questions](new-build/open-questions.md) and [owner decisions](new-build/owner-decisions-new-build.md).

---

## 1. Layers

The model has ten layers; a layer only reads the layers above it, and only L4 and L6 compute (full rules:
`03-architecture.md` §6.1).

| # | Layer | Entities (section of this file) |
|---|---|---|
| L1 | Source | `SourceFile` and raw rows with their position (5.1) |
| L2 | Normalised | `Holding`, `Transaction`, `RealisedGain`, `InstrumentRef`, `Client`, `Account`, `Folio`, `Ownership`, `Distributor` (5.2 to 5.6) |
| L3 | Validated | inclusion of each L2 record, `ValidationResult` (5.3, 5.8) |
| L4 | Calculated | `Review`: every metric a `Value<T>` with lineage; `LookThrough` per holding (5.7, 5.9, section 6) |
| L5 | Assumptions | `Assumptions` (5.10) |
| L6 | Scenarios | `RebalancingScenario` and the post-scenario `Review` from the same engine (5.11) |
| L7 | Observations | `Evidence`, `ObservationRecord`, the Review Snapshot (5.12) |
| L8 | Presentation | view-models and the `PresentationManifest` (5.13) |
| L9 | Excel | `WorkbookSpec` (5.13) |
| L10 | Audit | `AuditEntry` (5.14) |

## 2. Values and missing-data statuses

Every metric is a `Value<T>` (`03-architecture.md` §6.2):

| Kind | Fields | Meaning |
|---|---|---|
| `value` | `v`, `unit`, `prov`, optional `coverage`, optional `stale { asOf }` | a number or label. **Zero is a value.** A partial aggregate is a value with `coverage` below 1 and is shown with its coverage |
| `missing` | `status`, `reason`, optional `prov` | no value; `status` is one of the statuses below. A missing value is never printed as `0.00`, never estimated and never taken from another plan or source (`CLAUDE.md` rule 3) |

`Provenance` (`prov`): `sources` (source register ids), `method`, optional `asOf`, optional `vintage`.

Types (M1.3, `app/src/model/value.ts`): `Value<T> = PresentValue<T> | MissingValue`; `PresentValue<T>` is
`{ kind: 'value', v: T, unit: Unit, prov: Provenance, coverage?: number (0 to 1), stale?: { asOf: string } }`;
`MissingValue` is `{ kind: 'missing', status: MissingStatus, reason: string, prov?: Provenance }`. `Unit` is one of
`cr`, `pct`, `pp`, `bp`, `count`, `ratio`, `years`, `days`, `units` (units of a fund held), `date` (a DayNumber) and
`label`. A present number is always finite: NaN and Infinity are refused when the value is made
(`app/src/engine/value.ts`). The marker characters are in `app/src/config/formats.ts`, and
`app/src/views/format.ts` turns a value into cell text (the marker alone for every status, never `0.00`).

| Status | Meaning | Screen and slide | Workbook |
|---|---|---|---|
| (value 0) | a real zero | `0.00` | `0` |
| NOT DISCLOSED | the source deliberately does not state it (for example a product card without a benchmark) | `—` + footnote | blank cell + status column |
| NOT AVAILABLE IN SUPPLIED DATA | no supplied source carries it | `—` + footnote | blank + status |
| NOT APPLICABLE | meaningless for this item (YTM of an equity fund; score of an index fund) | `—` + footnote | blank + status |
| NOT COMPARABLE | bases differ (gross vs net, periods, plans) | `—` + footnote naming the bases | blank + status |
| HISTORICAL ONLY | only an older vintage exists; shown in historical views only | value with its date in historical views; `—` in current views | value in the Historical sheet only |
| CURRENT DATA NOT AVAILABLE | the current value is missing and the last known value is not used | `—` + footnote | blank + status |
| INSUFFICIENT EVIDENCE | not enough history or coverage to conclude (XIRR under 12 months, 3Y under 3 years) | `—` or absolute return, footnoted | blank + status |
| INVALID SOURCE DATA | present but failed validation | `—` + footnote; a validation result is raised | blank + status |
| STALE DATA | present but older than the freshness rule for its role (`06` §8) | value + "s" marker + footnote with its date | value + status |
| PARTIAL COVERAGE | an aggregate over a subset | value + "p" marker + coverage in the footnote | value + coverage column |

**The missing-value marker is a dash (D-029).** On screen and on slides a missing value is shown as "—" (U+2014), as in
the legacy page (OD-13, OD-29), alone in its cell or tile and always with a footnote naming its status; "s" and "p"
mark STALE and PARTIAL values. The dash is a marker only: presentation sentences (titles, observations, footnotes,
labels, chart series names) never use an en or em dash. In the workbook a missing number is a blank cell with its
status in the next column, so formulas keep working. Renderers receive the status, never a pre-formatted string; the
marker characters are configuration.

## 3. Units, rounding and dates

| Item | Convention | Phase 0 source |
|---|---|---|
| Money | held in **Crore**, unrounded; displayed in the base file's unit (Crore, Lakh or rupees; rupee-only files in Crore from 1 Cr, else Lakh) through one formatter. Exception: realised lots and their tax (§5.5, the `tax.fy` paths of §6) are held and computed in rupees, because tax thresholds and known answers are in rupees, and converted to Crore only for display (D-036) | `03` §6.7; D-036 |
| Percentages | held as **percent numbers** (8.79 means 8.79 %), unit `pct`, never as fractions (decided in M1.3, §8); two decimals for display; inflation one decimal | `03` §6.7; rule bank §1 (thresholds such as 35 are percent numbers) |
| Rounding | unrounded maths; rounding only in the renderer; Excel receives unrounded values with number formats. **Display rounding (M1.4, D-039 point 13):** one formatter (`app/src/views/format.ts`: `excelFixed`, `displayRounded`, `formatIndian`) rounds as Excel shows a cell, first to 15 significant digits, then half up on that decimal, on the decimal digits and never on the binary double: 1.005 shows 1.01, 0.145 shows 0.15, 2.675 shows 2.68, -1.005 shows -1.01, 35.67499999999998 shows 35.68. A value that rounds to zero shows no sign (an Excel build may show -0.00, a known limit; the Office check ignores only that sign). Pie labels compare the share so rounded to two decimals with 2.00 (D-039 point 6). A half-way value can therefore differ from the live page in the last digit (35.67% live, 35.68% new): a classified difference outside the parity ledgers (§8) | `03` §6.1 rule 3; D-039 |
| Dates | day numbers, converted from raw Excel serials by one timezone-free function (the legacy +12 h shift stays in the legacy only); tests run under `TZ=Asia/Kolkata` and `TZ=UTC`. M1.3: `DayNumber` = whole days since 1970-01-01; `app/src/engine/dates.ts` `excelSerialToDay` (1900 and 1904 systems; the phantom 29 Feb 1900 is refused; a serial within one minute of midnight counts as that midnight, which absorbs the 10-second drift SheetJS adds when it writes a local-time date in IST) | `03` §6.7 |
| Evidence units | `pct`, `pp`, `bp`, `count`, `ratio`, `cr` (Crore), `years`, `label` | rule bank §1 |
| Weights | on current market value (CMV); per-client sheets re-based to the client; scopes re-based to the scope | PRD §6 |

## 4. Identifiers

Stable identifiers first, names last: a name match only proposes, and an owner-approved alias pin confirms (OD-5).

| Entity | Identifier, in order of preference | Phase 0 source |
|---|---|---|
| Mutual fund, ETF, SIF scheme | ISIN (plan level) > AMFI scheme code > vendor key (MF Monitor display name, with rename history) > alias pin > name match (proposal only); joined by the load-time crosswalk (`engine/match/crosswalk.ts`, M2.1) | `03` §6.3 |
| Listed stock | ISIN > normalised company key | `03` §6.3 |
| PMS, AIF, other products | `product_id` assigned by the product bank; never derived from a name | `03` §6.3, §12 |
| Index | canonical index id (for example `NIFTY_500_TRI`); constituents from the Screener pack when supplied, else a named proxy fund and date | `03` §6.3 |
| Client, account, distributor | per-review id (hash of the normalised label within the review) plus an analyst-set display label; never stored outside the review | `03` §6.3 |
| Folio | folio number as supplied (suffixes such as "/01" kept as a sub-account) + AMC key; a join key inside the review only: never on slides, in browser storage or in logs | `03` §6.3 |
| Holder | per-review id of a client label in a holder role (first, second, third holder; guardian) | `03` §6.3, §6.8 |
| Source file | SHA-256 | `03` §6.3 |
| Observation | `ruleId@version` + scope + evidence fingerprint | `03` §6.3; rule bank §1 |

M1.3 (`app/src/model/ids.ts`, `app/src/engine/ids.ts`): ids are strings typed by kind at compile time
(`SourceFileId`, `FamilyId`, `ClientId`, `DistributorId`, `AccountId`, `FolioId`, `HoldingId`). Per-review ids are a
prefix (`cl`, `ds`, `ac`, `fo`, `h`) and the first 12 hex digits of the FNV-1a 64-bit hash of the normalised key
(labels lower-cased with spaces collapsed), so a file read twice, or with its rows in another order, gives the same
ids. Keys: client and distributor by label as the file spells it, spaces collapsed and letter case kept, as the
legacy keys its matrices (M1.4 fix round, D-039 point 3; folding letter case is the owner's question, §8); account by
client and distributor (the plan joins in M2); folio by
account, AMC label and folio number (a blank folio number by its row), except that a statement lot's folio is keyed by
account, scheme label and folio number until its scheme is matched (the statement has no AMC column;
[new-build/capital-gains-upload.md](new-build/capital-gains-upload.md) §2.5); an included holding by the merge key
(client, instrument, product, distributor); an excluded holding by its sheet and row. `InstrumentRef` is as in §5.2
and is null on a holding until engine/match resolves it (M2).

M2.1 sprint 2a (opt-in, not wired into the page yet): the owner's fund aliases (`data/owner/fund-aliases.json`, PD-36;
an old scheme name to the renamed fund's Regular and Direct keys, each line with evidence) resolve after the stable
identifiers and the exact vendor key; the fund ISIN map (`data/identifiers/amfi-isin.json`: ISIN to AMFI scheme code,
code to official name) resolves a fund ISIN to its scheme code; and a code reaches a universe's key of the same scheme
through FUND_RANKS_CODES and the official AMFI names, each re-keyed (`engine/match/rekey.ts`: the same key, the same
normalised name, plan and option, or an owner alias; a disagreement joins nothing). The same re-key joins
FUND_RANKS_CODES and MF_RISK to MF_PERF keys (KI-052, OD-23), and `directTwin` accepts a Direct key only for the same
scheme (KI-054).

## 5. Entities

### 5.1 `SourceFile` (L1)

| Field | Meaning | Phase 0 source |
|---|---|---|
| fingerprint | SHA-256 of the file; imports are idempotent by it | `03` §6.1, §6.3 |
| role | what the file is (base file, IRR file, monitor, Screener pack, index data, ...) | `03` §6.1, §13 |
| class | publication class P, C or N | `03` §6.1; `06` |
| asOn | the data date | `03` §6.1 |
| parserVersion | the parser that read it | `03` §6.1 |
| rows | raw rows, each with its position (file, sheet, row) | `03` §6.1 |
| stage | Upload, Validate, Preview, Review: the source register records each stage before a file feeds the review | `03` §13.1; PRD R-IN-9 |

Types (M1.3, `app/src/model/source.ts`): `id: SourceFileId` (SHA-256, lower-case hex, computed by the caller),
`fileName`, `role: SourceRole` (`base-file`, `irr-file`, `capital-gains`, `soa-lookthrough`, `bonds`, `price-file`,
`mf-monitor`, `mf-monitor-direct`, `sif-monitor`, `screener-pack`, `index-data`, `workbook-reupload`),
`class: 'P' | 'C' | 'N'`, `asOn: Value<DayNumber>`, `parserVersion` (for example `base-file@1`),
`stage: 'upload' | 'validate' | 'preview' | 'review'`, `bytes`. The reader records `validate`; a `Review` lists its
sources at `review` (M1.4 fix round), and before Accept the screen's register shows the stage of the stage strip,
`preview` for a file read and waiting for Accept, `validate` for a file refused or failed there (§5.18). A raw row's position is a `RowRef`
`{ sourceId, sheet, row }` with the row number Excel shows. The raw cells are those of the workbook reader
(`app/src/ingest/workbook.ts`: numbers with their number format and a date flag, text, booleans, errors, formulas
kept beside their cached value).

**Import record of a base file** (`BaseFileImport`, `app/src/ingest/base-file.ts`): the sheet used and its header
row, every sheet tried and what was found (`used`, `no-header`, `no-rows`, `not-needed`), the column mapping, the
money unit of the file (`crore`, `lakh` or `rupee`), the holdings, clients, distributors, accounts, folios and
ownership, the **skipped rows** with their reason (`blank-row`, `repeated-header`, `total-row`,
`no-instrument-name`, each with its row and whether it carries an amount), the analyst questions, the validation
results, the audit entries and the counts (rows, holding rows, holdings, included, excluded, merged rows, skipped
rows by reason). From the M1.4 fix round it also carries `moneyFindings: MoneyFinding[]`, what the KI-147 rule
found per holding, field and row: `{ holdingId, field: 'invested' | 'cmv' | 'fileGain', kind: 'invalid' |
'disagree', column: { header, unit }, others: [{ header, unit }] }`, where `column` is the column whose text is not
an amount (invalid) or whose amount is used (disagree), as the file heads it, and `others` the later columns of the
field (not read in its place, or whose amount differs). The overview's money notes count these by holding (D-039
point 9).

### 5.2 `InstrumentRef` (L2)

| Field | Meaning | Phase 0 source |
|---|---|---|
| productClass | `MF`, `SIF`, `PMS`, `AIF`, `ETF`, `EQUITY`, `BOND`, `OTHER`; never crossed by matching | `03` §6.2; `CLAUDE.md` rule 4 |
| isin, amfiCode, vendorKey, productId | identifiers, each optional | `03` §6.2 |
| nameKey | normalised display name; never a join key on its own | `03` §6.2 |
| resolution.method | `isin`, `amfi`, `vendor-key`, `product-id`, `alias-pin`, `name-match`, `none` | `03` §6.2 |
| resolution.confidence | `exact`, `pinned`, `proposed`, `unmatched`; optional `candidates` | `03` §6.2 |

### 5.3 `Holding` (L2, with its L3 inclusion)

| Field | Meaning | Phase 0 source |
|---|---|---|
| id | per-review holding id | rule bank §2 (`holdings[i].id`) |
| instrument | `InstrumentRef` | `03` §6.1 |
| isin | string, optional | the ISIN the base file gives (a column whose heading contains "ISIN"), trimmed, upper case, only in the ISIN form; absent when the file has no such column or the cell is not an ISIN; read only until the crosswalk is wired in (the owner's answer of 25 Nov 2026, M2) |
| accountNames | list of strings, optional | the "Account Name" of the holding's rows as given (a column headed exactly "Account Name"), each different name once, in file order, with any PAN removed at read (the capital-gains reader's rule); absent when the file has no such column or no row of the holding has a name. Read, kept and shown only (the import report's count line and the last column of Holdings (as loaded)); no figure, grouping or identity uses it: `accountId` stays client + distributor (the Moderator's default D1 (a), 27 Nov 2026; not yet ruled on by the owner) |
| clientId, accountId, distributorId, folio | the holding's client, account (client + distributor + plan), distributor and folio | `03` §6.8 |
| assetClass | canonical asset; a blank asset is unknown, with a notice (never Equity); "Fixed Income" and "Debt Funds" are Debt | `03` §8 (OD-7) |
| category | canonical category | rule bank §2 |
| amcKey | the fund house; a blank AMC is shown as "AMC not given" | rule bank §2; `03` §8 (OD-34) |
| cmv | current market value, Crore, unrounded; holdings without it are excluded and listed | `03` §6.1, §8 (OD-8) |
| invested | invested value, Crore | `03` §16; PRD §6 |
| units | units held; with `cmv` gives the implied NAV ("implied NAV, base file") | `03` §8, §16 |
| xirr, bmXirr | the holding's return and benchmark return as given or computed; the analyst is asked when the file's XIRR values look like fractions (OD-3) | rule bank §2; `03` §7 |
| ageMonths, isPassive, isFoF, liquidity | holding attributes used by the rules | rule bank §2 |
| included | `included` or `excluded`, with the reasons; one invalid record never corrupts valid calculations | `03` §6.1 (L3) |

View-model fields derived from it (`cmvPct`, `label`) are metric paths (section 6). Duplicate folios merge as in the
legacy (E-02, KI-113).

**Fields as built in M1.3** (`app/src/model/holding.ts`; the base-file reader fills them):

| Field | Type | Rule |
|---|---|---|
| `id`, `sourceId` | `HoldingId`, `SourceFileId` | §4 |
| `rows` | `RowRef[]` | every base-file row in the holding, in file order (several when folios merged) |
| `instrumentName` | string | "Instrument Name" as given, spaces collapsed; a row without one is skipped and reported; a row named "Total" or "Grand Total" (any letter case, spaces collapsed) is skipped as a total row (reason `total-row`) with the Warning `total-row-skipped`, as the live page skips it (D-041 point 3, D-039 point 16, KI-148); a fund whose name only begins with "Total" is a holding |
| `instrument` | `InstrumentRef \| null` | null until engine/match (M2) |
| `clientLabel`, `clientId`, `distributorLabel`, `distributorId` | string or null, id or null | a blank Client Name is warned; the id is keyed on the label as spelt (spaces collapsed, letter case kept, as the legacy); labels that differ only in letter case are separate entities with the Warning `base-file.entity-case-variant` (M1.4 fix round, D-039 point 3) |
| `accountId` | `AccountId` | §5.6 |
| `productLabel`, `product`, `productDefaulted` | string or null, string, boolean | a blank Product Name reads as "Mutual Funds", the legacy default, flagged and noted (Information) |
| `categoryLabel`, `amcLabel`, `liquidity` | string or null | as given |
| `assetLabel`, `assetClass` | string or null; `'Equity' \| 'Debt' \| 'Hybrid' \| 'Commodity' \| 'REITs/InvITs' \| null` | OD-7: the five classes of the legacy Asset Allocation (07_engine.js:1147 `assetOrder`: Equity, Debt, Hybrid, Commodity, REITs/InvITs; "Commodities" is Commodity) as labelled, ignoring letter case and spacing, around a slash too ("REITs / InvITs" is REITs/InvITs; folding letter case goes beyond OD-7, open, §8, BF-26); "Fixed Income" and "Debt Funds" are Debt; blank is unknown (null) with a Warning (OD-7); any other label is unknown too, the label kept, with a Warning (an extension of OD-7, open, §8) |
| `folios`, `folioIds` | string[], `FolioId[]` | folio numbers as supplied, one per merged row that has one |
| `purchaseDate` | `Value<DayNumber>` | an Excel serial or a text date (`YYYY-MM-DD`, `DD-MM-YYYY` with the legacy month-first swap above 12, `D Mon YYYY`); an impossible date is INVALID SOURCE DATA |
| `units` | `Value<number>`, unit `units` | the base the tax split reconciles a holding against (M7): the legacy reconciles base-file units with its unit FIFO and, when they are missing, switches to its rupee ledger (`amtMode`, 07_engine.js:393-405), which suits products priced in rupees (PMS, unlisted AIF) |
| `invested`, `cmv`, `fileGain` | `Value<number>`, unit `cr` | per row the Cr. column, else Lakh / 100, else rupees / 1e7 (the legacy precedence); `fileGain` is the file's own G/L, kept for reconciliation only (the gain shown is CMV minus invested, OD-18). Under the KI-147 rule (`app/src/config/money-columns.ts`, D-039 point 1) a blank or placeholder cell passes to the next column (Information `base-file.money-column-used`); text that is not an amount stops the reading (INVALID SOURCE DATA, Warning `base-file.money-invalid`). Only an invalid market value excludes and lists the holding (OD-8, `inclusion` below). An invalid invested value leaves the holding included and not listed as excluded: its invested value is INVALID SOURCE DATA, counted in `totals.counts.invalidInvested`, and the invested coverage (the share of CMV with an invested value, the "p" marker and its note, D-039 point 2) shows that the holding has none; a later column whose amount differs from the one used by more than 0.005 Cr raises Warning `base-file.money-disagree`, and the amount used is kept. For `fileGain`, which no figure uses (OD-18), both results are Information (auto-resolved, resolved) and their message ends "no figure uses the file's gain or loss (OD-18)" (M1.4 fix round, D-039 point 1(e)) |
| `xirr`, `bmXirr` | `Value<number>`, unit `pct` | OD-3: a percent-formatted cell is read as a percentage; an unformatted column whose values are all below 1.5 in size raises an analyst question and stays INSUFFICIENT EVIDENCE until answered; otherwise percent numbers |
| `holdingDays` | `Value<number>`, unit `days` | "Avg. Holding Days"; for a merged holding, the rule of D-041 point 2 (merging, below) |
| `mergeGaps` | `('invested' \| 'fileGain' \| 'units')[]` | the merged totals left missing because some merged folios have the value and others do not (a merge gap, KI-007, KI-113), in that order; empty for a one-row holding and when every folio or no folio has the value. Code reads this list, never the reason text; it is what tells a merge gap in units from a product without units (§8) |
| `inclusion` | `{ status: 'included' }` or `{ status: 'excluded', reasons: ['no-market-value'] }` | OD-8: a row without a market value in any unit is excluded and listed by name (Warning), never valued at zero. A market value that is not a number ("12abc", "1.25 Cr", a percent) in the column the reader would use is INVALID SOURCE DATA: the holding is excluded and listed, and no later money column is read in its place (KI-147, the owner's answer of 24 Oct 2026, D-039 point 1); a market value of 0 is a real zero and the row is included, as in the legacy (open, §8) |

Text that is not a number is INVALID SOURCE DATA (Warning, counted by column); blank cells and placeholders ("NA",
"N/A", "-", "--", "nil") are NOT AVAILABLE IN SUPPLIED DATA. The file's Allocation (%) column is recognised but not
read: weights are computed from market values by the engine (KI-093, OD-22).

**Merging duplicate folios (E-02).** Included rows with the same client, instrument, product and distributor (exact
labels, as the legacy) merge into one holding: market value summed; invested value, file gain and units summed only
when every folio has one, otherwise missing (KI-007, KI-113; the rule for units is an M1.3 extension of KI-113). When
some folios have the value and others do not, the holding names that total in `mergeGaps`; when no folio has it, the
total is missing for the folios' own reason, as for a single row, and is not a gap. XIRR and BMXIRR weighted by
market value over the folios that have one, with the coverage recorded when some do not; category, asset, AMC and
liquidity from the first row, as the legacy. The purchase date and holding days follow D-041 point 2, as the live
page (M1.4 second fix round, D-039 point 17, KI-148): the purchase date is the earliest folio's, whatever the row
order (the first such folio on a tie); the holding days, when every folio with holding days has a date and they
count to one date within a day, are the earliest folio's own figure, or, when it has none, the days from its date to
that date; with no dated folio, equal holding days stand; otherwise they are blank (INSUFFICIENT EVIDENCE) with the
Information `merge-days-blank`; no folio with days gives blank days and no notice. The owner's question 1 of D-041
(the oldest folio's age, a unit-weighted average or the first row) stays open for both builds (§8).
A folio without a market value is excluded and listed on its own, never merged.

### 5.4 `Transaction` (L2)

| Field | Meaning | Phase 0 source |
|---|---|---|
| fund flows and benchmark flows | dated amounts from the IRR file; the benchmark flows invest the same amounts in the fund's own benchmark | `03` §7; PRD §6 |
| type | every known transaction type (OD-16) | `03` §7 |
| distributor | the IRR file's DISTRIBUTOR column, when present; flows without one are reported as "unassigned" | `03` §6.5, §7 (E-142) |
| folio, units | lot data used by taxation (units ledger first; rupee-only lots "not split", OD-12) | `03` §7 (`engine/tax/`) |

Rows that are skipped are reported by reason, never dropped silently (`03` §7).

### 5.5 `RealisedGain` (L2)

From the client's capital-gains statement (the platform's export or the blank template, section 5.17; E-141, D-032,
D-036), else derived from IRR-file redemptions by FIFO.

| Field | Meaning | Phase 0 source |
|---|---|---|
| scheme, folio | the instrument (the `InstrumentRef`, null on a statement lot until its scheme is matched, M2) and folio; for a statement lot, `schemeLabel` (the instrument name without its tag) and `folio` (from the tag or the Folio Number column), with `tagAsset` (the tag's Equity or Debt), `category` (Category Name) and `statementAsset` (Asset Name) | `03` §7; D-036 |
| clientId, accountId, distributorId | the person (the client id of §4: the normalised Client Name, else the name part of Account Name; tax is computed per `clientId`), the account (client and distributor) and the distributor | `03` §6.8; D-036 |
| accountLabel, accountNote | statement lots: Account Name split at its last " - " once the PAN tag is removed (`accountNote` for example "Held Away"; empty when there is no " - ") | D-036 |
| saleDate, units, saleValue | the redemption | `03` §7 |
| salePrice, purchasePrice, salePriceDerived, purchasePriceDerived | rupees per unit, as stated or derived from the amount and the units; the flag is true when derived, and the lot is labelled | D-036 |
| purchaseValue | the lot's actual cost (Invested Value); this field was `cost` before D-036 | `03` §6.7, §7; D-036 |
| costForTax, costBasis | the cost the taxable gain is computed on and its basis (`actual`, `grandfathered`, `indexed`, or `none` for an exempt lot, a non-taxable transfer or a lot without a computable taxable gain (no valid key, tax class not set, listed flag missing, rule to be confirmed, cost input missing, Sell Amount missing, or outside the rule table); a lot whose tax waits only for the slab or surcharge rate keeps its rule's basis), always the basis of the lot's rule; the lot class only supplies inputs (L4); an NE-LT-1 lot records the basis of its chosen leg | `03` §6.7, §7; D-036 |
| purchaseDate | the lot's purchase date | `03` §7 |
| term | short or long term; for an unrealised holding, long term is more than 12 months to the review's as-on date; for a realised lot, the holding period of its rule (section 7, "Tax rules") to the sale date; in both, strictly after the anniversary (OD-2) | `03` §7, §8; D-036 |
| realised, financialYear | the economic gain (sale value minus actual cost; this field was `gain` before D-036) and the financial year of the sale; a non-taxable transfer's gain is left out of the year's realised total unless its successor lots are `successor-reset` (design §4) | `03` §7; D-036 |
| taxableGain, ruleId | sale value minus cost for tax, and the id of the rate row of the dated table that applied (L4) | D-036 |
| taxClass, listed, subType | the scheme's tax facts for the year of sale (L4): `taxClass` (`equity-oriented`, `specified-mf`, `other-non-equity`), `listed` (`Value<boolean>`: the analyst's flag, else true for an ETF by name that is not a fund of funds, else false; missing for a close-ended non-equity scheme without the analyst's flag), `subType` (`none`, `elss`, `etf-fof-90-90`); with the purchase and sale dates they are the rule key | D-036 |
| lotClass | `non-taxable-transfer`, `taxable-transfer`, `grandfathered`, `indexed-cost-shown`, `standard`, `other` (design §5) | D-036 |
| duplicateOf | the first row of a group of exact repeats (design §6) | D-036 |
| statement | the stated Realized G/L, LTCG, STCG, acquisition date and price, holding days, principal repayment, interest and tax columns, as read | D-036 |
| source | `statement` or `derived from transactions`, named in every output; when both exist they are reconciled per scheme and financial year, and a difference beyond tolerance raises a High validation result | `03` §6.7 |

Types (`app/src/model/tax.ts`, contract I-37): money is in rupees, unrounded. A figure that can be missing (units,
sale and purchase values and prices, the realised and taxable gain, the cost for tax, the purchase date, `taxClass`,
`listed` and `term`) is a `Value`, missing with its status when it cannot be read or computed; money uses the unit
`inr`, prices `inr-per-unit`, units `units`. The sale date is a `DayNumber`; ids are the typed ids of §4; the other
flags are booleans; enumerations as listed. `statement` holds the reader's cells as read: the model types it as
unknown because the cells type belongs to the reader (`ingest/capital-gains.ts`), where each cell is a `Value` that is
missing when the cell is blank.
The field names follow the design ([new-build/capital-gains-upload.md](new-build/capital-gains-upload.md) §4, §5).

### 5.6 `Client`, `Account`, `Folio`, `Ownership`, `Distributor` (L2)

| Entity | Meaning | Phase 0 source |
|---|---|---|
| `Client` | a person or entity in the family, shown by an analyst-set label (Q-68); the investor of record for the row | `03` §6.8 |
| `Account` | client + distributor + plan (Regular or Direct); the unit of the client-level and advisor-level scopes | `03` §6.8 |
| `Folio` | folio number within an AMC, belonging to one account | `03` §6.8 |
| `Ownership` | the folio's holders in order (first, second, third; guardian for a minor), the mode of holding (single, joint, anyone or survivor) and an optional share per holder. Default when the file has no holder columns: the client is the sole first holder with share 100% and joint holders are NOT AVAILABLE IN SUPPLIED DATA | `03` §6.8 (Q-79) |
| `Distributor` | the distributor label of the base file or IRR file | `03` §6.1, §6.5 |

Ownership data is client data: it is shown on screen and in the workbook's "Holdings (as loaded)" sheet, never on
slides, and never in browser storage (`03` §6.8, §17 item 6).

**Types as built in M1.3** (`app/src/model/ownership.ts`, `app/src/engine/ownership.ts`): `Family { id, label }`;
`Client { id, label, displayLabel }` (the label first seen; the analyst's display label, null until set);
`Distributor { id, label }`; `Account { id, clientId, distributorId, plan }` (plan `Regular` or `Direct`, null until
M2); `Folio { id, number, amcLabel, accountId }`; `Holder { role: 'first' | 'second' | 'third' | 'guardian',
clientId, share: Value<number> (pct) }`; `Ownership { folioId, firstHolder, jointHolders: Value<Holder[]>, mode:
Value<'single' | 'joint' | 'anyone-or-survivor'>, source: 'holder-columns' | 'default-sole-holder' }`.
A holding is attributed to the first holder of its folio, the row's client (`attributedClient`). Without holder
columns: the first holder's share is 100 and joint holders and mode are NOT AVAILABLE IN SUPPLIED DATA. With holder
columns: joint holders become clients the analyst can label; with any joint holder every share is NOT AVAILABLE
(never split); a row whose holder cells are blank is a sole holding (share 100, mode single).

**Optional holder columns (proposal, Q-79; no base file has them today).** Read by header, case-insensitive:
"Second Holder" (also "2nd Holder", "Joint Holder", "Joint Holder 1", "Holder 2", with an optional "Name"),
"Third Holder" (also "3rd Holder", "Joint Holder 2", "Holder 3"), "Guardian" or "Guardian Name", and
"Mode of Holding" or "Holding Mode" (Single, Sole, SI; Joint, Jointly, JO, JT; Anyone or Survivor, Either or
Survivor, AS, ES; anything else is INVALID SOURCE DATA with a Warning).

### 5.7 `LookThrough` (L4 input, one per holding)

| Field | Meaning | Phase 0 source |
|---|---|---|
| holdingId | the holding | `03` §9 |
| provider | exactly one of `equity-vendor`, `hybrid-vendor`, `debt-vendor`, `soa-upload`, `bonds-upload`, `direct-equity`, `fof`, `index-proxy`, `none` | `03` §9 |
| asOf, coverage | the data date and the share of the holding's CMV explained | `03` §9 |
| equity | stocks, market-cap mix and sector mix, weights as % of the holding | `03` §9 |
| debt | issuers, rating mix and sector mix | `03` §9 |
| other | gold, REITs and InvITs, cash, derivatives | `03` §9 |
| via | the wrapper chain (for example FoF to underlying fund) | `03` §9 |
| status, reason | a missing-data status when there is no look-through | `03` §9 |

Types (M4a, contract I-33, `app/src/model/lookthrough.ts` `HoldingLookthrough`): `asOf` is `asOn`; `coverage` is
`resolvedPct`, the percent of the holding's value the look-through explains; `other` has no field of its own, because gold,
REITs and InvITs, cash and derivatives are rating lines of the debt sleeve; `status, reason` are `exclusions`, one code per
sleeve the holding adds nothing to.

Every chart and table series built from look-through declares one `dimension` and one `basis` (equity exposure, debt
exposure, MF book or total CMV) and never mixes two (`03` §9 rule 8; PRD R-AN-9).

**An arbitrage fund counts by two parts (CR-0076, the owner's rule of 30 Dec 2026; both dashboards since 1 Jan 2027).** Its record keeps
the shares as held; the blocks of a scope (`ScopeLookthrough`) read the parts, which `engine/lookthrough/arbitrage.ts` works out
and nothing else does. Percent of the fund, adding up to 100:

| Part | Definition | Where it counts |
|---|---|---|
| debt | the debt and cash of the record less its lines of the rating group "Cash & Equivalents": debt papers and units of debt funds | the debt block (ratings, issuer types, issuers) |
| cash | 100 less the debt part: the shares held and the fund's cash, net of the short futures the source lists | the equity block, as one line "Cash & Equivalents" (key `beside:cash`) in the market caps and in the sectors; no stock position, no company, no top 10; in the allocation it is inside debt and cash (`allocation.arbitrageCash`) |

It has no net equity, and it is in no overlap. `ScopeLookthrough.arbitrage` names each fund's two parts, the funds whose record
cannot be split (they count as held, with the reason) and the two blocks as held, which the average yield, the average duration
and the IPS cash row still read. The CIO pages read each fund by its two parts too (`views/cio-pages-vm.ts`). Any other hybrid
fund counts as before.

**Of the shares held.** `ScopeLookthrough.arbitrage.sharesAlone` is the equity block without that cash: each share is the printed one
/ (100 less the cash line), the block of the same holdings without the arbitrage funds. Every judgment on a size, a sector or a company
reads it, through `sharesOf` (`engine/lookthrough/block.ts`), and says "of the shares held": the insight engine's facts, the
Observations, the Snapshot, the glance, the SWOT and the IPS rows on market caps, the largest sector and the largest stock. Where the
arbitrage funds hold the scope's only shares it has no exposure (NOT APPLICABLE), and nothing is said.

### 5.8 `ValidationResult` (L3)

| Field | Meaning | Phase 0 source |
|---|---|---|
| ruleId, scope, message | which check, where, what | `03` §16 |
| severity | Blocking (no client export until resolved), High (export after the analyst acknowledges it), Warning (footnoted), Information (logged) | `03` §16 |
| blocksPublication | whether it blocks export | `03` §16 |
| resolution | `auto-resolved`, `analyst-decision` or `none` | `03` §16 |
| status | the result's status (its values are fixed with the type) | `03` §16 |

Types (M1.3, `app/src/model/validation.ts`): `id` (`ruleId:n`), `ruleId` (for example
`base-file.no-market-value`), `scope` (`file`, `sheet`, `column`, `rows` with their `RowRef`s, or `holdings` with
their ids), `message` (a plain sentence, no en or em dash), `severity: 'Blocking' | 'High' | 'Warning' |
'Information'`, `blocksPublication` (true exactly for Blocking), `resolution: 'auto-resolved' | 'analyst-decision' |
'none'`, `status: 'open' | 'acknowledged' | 'resolved'`, optional `decision` (the OD, KI or D id the rule implements)
and `count`.

**Analyst question** (`AnalystQuestion`): `{ id, kind: 'xirr-unit', field: 'xirr' | 'bmXirr', sheet, column,
options: ['percent', 'fraction'], prompt, evidence: { values, maxAbs }, decision: 'OD-3' }`. While it is open, a
High result (`analyst-decision`, `open`) stands and the column's values are missing; the answer is passed back to the
reader, which records an Information result (`resolved`) and a `validation-decision` audit entry.

Base-file results in M1.3: Blocking `no-header`, `no-holdings`, `no-market-value-column`; High
`xirr-unit-question`; Warning `no-market-value` (OD-8), `blank-asset` and `unrecognised-asset` (OD-7),
`blank-client`, `total-like-name`, `invalid-cells`, `holders-conflict`, `mode-unrecognised`, and
`skipped-no-instrument-name` when such a row carries an amount; Information `sheet-used`, `xirr-percent-format`,
`xirr-unit-answered`, `asset-synonym`, `product-defaulted`, `merged-folios`, `merge-incomplete` and the other
skipped-row reports.

Added in M1.4 (D-039): the base-file Warnings `money-invalid` (a money cell that is not an amount, scoped to the
holdings, naming the column and the rows; KI-147) and `money-disagree` (a Crore amount and a Lakh or rupee amount
more than 0.005 Cr apart), and the Information `money-column-used` (a blank or placeholder Crore cell, the column
used named). The review's own results (`app/src/engine/validate/gate.ts`, `reconcile.ts`): Blocking
`review.as-on-missing` (KI-087: never a fallback date) and `review.no-included-holdings` (OD-8); High
`review.total-like-holding` (KI-142, scoped to the holdings of `base-file.total-like-name`; exports wait until the
analyst acknowledges it); Blocking `reconcile.products-to-class`, `reconcile.classes-to-total`, `reconcile.pct-sum`,
`reconcile.invested-to-total`, `reconcile.liquidity-to-total`, `reconcile.entity-columns` and
`reconcile.entity-cells` (BR-13.1, tolerance 1e-9 relative plus 1e-12 absolute); Information `reconcile.passed`
(count = the checks passed, out of 7) and `reconcile.file-gain-differs` (OD-18: the file's gain differs from CMV
minus invested by more than 0.005 Cr). Review results are numbered `ruleId:n` after the reader's, the gate's
results first, so the id of the total-like result, which an acknowledgement names, stays the same when the as-on
date changes.

Added in the M1.4 fix round (D-039 points 1(e) and 3): the base-file Warning `entity-case-variant` (client or
distributor labels that differ only in letter case; one result per level, listing the sets of labels, scoped to
their holdings, count = the number of sets, decision D-039; listed in the validation panel and the Audit Log, no
note); and two severities for `money-invalid` and `money-disagree`: Warning for the market and invested values,
Information (auto-resolved, resolved) for the file's own gain or loss, whose message ends "no figure uses the file's
gain or loss (OD-18)" and which never becomes a note.

Added in the M1.4 second fix round (D-039 points 16 to 19): the base-file Warning `total-row-skipped` (rows named
"Total" or "Grand Total" in the Instrument Name column, scoped to the rows, decision KI-142; those rows are not
counted again in `skipped-total-row`, which stays for blank-name total rows) and `negative-market-value` (the
holdings with a market value below 0, read as written, decision D-039); the Information `merge-days-blank` (merged
holdings whose folios' holding days do not count to one date, decision D-041) and `holder-case-variant` (a
joint-holder label that differs from a keyed client only in letter case, not linked to it, decision D-039).
`entity-case-variant` now considers only the labels that key a holding's client or distributor. None of these four
makes a note.

Added with the base file template (28 Nov 2026): the base-file Information result `merged-accounts` (auto-resolved,
resolved): merged folios under more than one Account Name stay one holding, with every account name kept. Scoped to
those holdings; no note. And `account-pan-removed` (Information, auto-resolved, resolved): the number of Account Name
cells that held a PAN or text shaped like one, removed from what is read (account names, results and skipped-row
labels).

Added with CR-0078 (2 Jan 2027): the Information results `name-pan-removed` of the base file (Client Name and Instrument Name cells) and
`irr-file.pan-removed` (client, account and instrument cells and skipped-row labels of the transactions file): the number of cells that held a
PAN or text shaped like one, removed at read. No note. `shared-names` (both files, Information): the number of clients that share a name
and are told apart by a number (D557). `mixed-names` (both files, Warning): the number of client names read
as one client from rows with a PAN and rows without one.

Added in M2.1 sprint 2a (CHAT-008's S3-1): the base-file Warning `isin-disagree` (auto-resolved, resolved): a merged
holding whose rows carry different ISINs keeps no ISIN (never guessed, rule 3; its name decides the match). Scoped to
those holdings; no note. The overview's fixed notes gain `pie-left-out` ("Asset classes with a market value of 0 or less are
left out of the pie: ...", while the total CMV is above 0) and `liquidity-left-out` ("Liquidity lines with a market
value of 0 or less are left out: ..."), after `unknown`, carried by the pies' share figures.

### 5.9 `Review` (L4) and `Scope`

`Review` is the session object for one family. It holds L1 to L10, and every metric in it is a `Value<T>` with lineage
(inputs, method, vintage). Loading another base file replaces it as a whole (KI-001, D-015); a same-family as-on change
keeps the scenario and slide picks (OD-24). Its metrics are the paths of section 6. (`03` §6.1, §6.6)

`Scope` is `family`, `client` (ids) or `advisor` (distributor ids). Every calculated view is computed on the rows of the
scope, with weights re-based within it and totals reconciled to the family; the same mechanism serves analytics,
overlap, AMC, cost and returns. (`03` §6.5)

**Fields as built in M1.4** (`app/src/model/review.ts`, computed by `computeReview` in `app/src/engine/review.ts`
from a `ReviewRequest`: the loaded base file, the as-on date, the labels, the acknowledged result ids and the XIRR
answers): `schemaVersion`, `fingerprint` (SHA-256 of the request), `asOn` (`Value<DayNumber>`, NOT AVAILABLE IN
SUPPLIED DATA until the analyst sets it), `labels` (family and client labels), `displayUnit` (Crore; Lakh for a
Lakh book; a rupee book in Crore from 1 Cr, else Lakh), `build` (build id, channel, libraries with their SHA-256),
`sources`, `base` (the reader's import record), `holdings`, `holdingMetrics` (per holding id, excluded holdings
included: asset key, liquidity, gain, `cmvPct`), `clients`, `distributors`, `ownership`, `totals`, `assets` (asset
and product lines in the D-039 order), `liquidity`, `byClient` and `byDistributor` (matrices with the "not given"
columns), `issues` (the reader's results, then the review's), `questions`, `gate` (`blocking`, `highOpen`,
`canExport`, `reasons`) and `audit`.

### 5.10 `Assumptions` (L5)

Analyst inputs, from the UI or a re-uploaded workbook: review mode, scope, IPS profile, plan switch (Regular or
Direct), expected returns (including returns for products without history), inflation, expense-ratio overrides,
thresholds version, labels. (`03` §6.1, §14 sheet 4)

### 5.11 `RebalancingScenario` (L6)

Actions (five: the legacy plan's), amounts or percentages (interlinked), units by date, destinations (with product class
and asset constraints), and the post-scenario `Review` computed by the same engine. A scenario is **valid** when the
amounts reconcile, every released amount has a destination or an explicit "cash" line, and the post-scenario review has
no Blocking result; only a valid scenario enables the "Review with Rebalancing" mode. (`03` §6.1, §11, §20; PRD R-RB-1)

### 5.12 `Evidence` and `ObservationRecord` (L7)

`Evidence`: `metric` (a metric path, section 6), `value` (unrounded number or label), `unit` (section 3), `source`
(source register ids or `engine`), `asOf`, optional `coverage` (0 to 1 of the relevant CMV).

`ObservationRecord`:

| Field | Meaning |
|---|---|
| id | `${ruleId}@${ruleVersion}:${scopeKey}:${evidenceFingerprint}` |
| ruleId, ruleVersion | the rule that fired |
| mode | `RO`, `RB` or `both` |
| section | `construction`, `allocation`, `concentration`, `debt`, `performance`, `timing`, `data-quality`, `working`, `rebalancing`, `synthesis` |
| severity | `positive`, `watch`, `attention`, `action` |
| driver | `risk`, `return`, `both` or `none`: which root question it answers |
| swot, pointers | SWOT quadrants it feeds (primary first) and one short pointer per quadrant |
| materiality | 0 to 100 |
| evidence | `Evidence[]` |
| dataQuality | `OK`, `PARTIAL COVERAGE`, `STALE DATA`, `INSUFFICIENT EVIDENCE` or `NOT AVAILABLE IN SUPPLIED DATA`, with notes |
| parts | evidence, diagnosis, implication, optional action |
| textGenerated, textEdited, editedAt, editStale | generated text, the analyst's edit (never changes evidence), and a flag when the evidence changed after the edit |
| suppressedReason, houseViews | why it was suppressed (duplicate, below materiality, gate failed); attached house views |

Rule definitions and their fields are in the rule bank (§1).

### 5.13 `PresentationManifest` (L8) and `WorkbookSpec` (L9)

`PresentationManifest`: which components, in which order, for which mode; inclusion conditions (data present, mode,
scope) and the divider rule; one manifest drives the full deck, the slide picker and the per-section downloads.
(`03` §6.1, §15)

`WorkbookSpec`: sheets, named inputs, formulas (from the typed builder only), styles and the hidden `_manifest` sheet
(schema version, build id, review fingerprint, map of named inputs and editable ranges, fingerprint of every formula
cell). The sheet list is `03` §14. (`03` §6.1, §14)

**Sheets as built in M1.4** (`app/src/exports/xlsx/`, D-039 point 5); `(L)` replaces `(Cr.)` on a Lakh book:
- **Read Me and Controls**: Item | Detail | Status. Rows in order: the preview marker (preview builds only); Purpose,
  Review id, Family label, Scope, Mode, As-on date (a date, or blank with NOT AVAILABLE IN SUPPLIED DATA), Money
  unit; Base file, Base file SHA-256, Reference data, MF Screener, Build id, Build channel; one row per library; How
  to edit and re-upload, Colour key, Key columns, Sheets in this workbook; Sheet left out (one row per sheet left
  out, OD-21); one row per note.
- **Source Register**: Role | File Name | Data Date | Data Date Status | SHA-256 | Class | Stage | Parser | Size (bytes).
- **Holdings (as loaded)**, 43 columns A to AQ: Instrument Name, Client, Client Key, Joint Holders, Joint Holders
  Status, Mode of Holding, Distributor, Distributor Key, Folio No, Product, Product Key, Category, AMC, Asset Name (as
  given), Asset Class, Liquidity, Liquidity Key, Purchase Date, Purchase Date Status, Units, Units Status, Invested
  (Cr.), Invested Status, Current Market Value (Cr.), Current Market Value Status, Unrealised Gain/Loss (Cr.),
  Unrealised Gain/Loss Status, File Gain/Loss (Cr.), File Gain/Loss Status, Allocation (% CMV), Allocation Status,
  XIRR (%), XIRR Status, BMXIRR (%), BMXIRR Status, Avg. Holding Days, Avg. Holding Days Status, Included, Exclusion
  Reason, Invested Present, Merge Gaps, Holding Id, Base File Rows. The Exclusion Reason follows the market value's
  status, as the import report words it (`views/import-report.ts` `exclusionReason`): "Market value not a number
  (invalid source data, OD-8)" or "No market value (OD-8)" (M1.4 fix round). When the base file gave an Account Name for
  any holding, a 44th column **Account Name** (AR) follows, the names as given joined by "; "; without one the sheet
  keeps its 43 columns.
- **Portfolio Overview**: Block | Asset Class | Product | Liquidity | Key | Investment Amount (Cr.) | Current Market
  Value (Cr.) | % CMV | Unrealised Gain/Loss (Cr.) | Absolute Return (%) | Invested Coverage (% of CMV) | Status.
  Row blocks: "Asset and product", "Total" (Grand Total, key ALL), "Liquidity".
- **Client Allocation** and **Distributor Allocation** (only when the screen shows the matrix, OD-21): Asset Class |
  Product | Key | `<label> (Cr.)` for each entity in view-model order | Grand Total (Cr.) | Status. The last row is
  "Share of family (%)", one blank row below the Grand Total (the blank row is written as no row at all), outside the
  autoFilter, its `_xlnm._FilterDatabase` name and the negative red (`SheetSpec.tableRows` set to the Grand Total
  row; M1.4 fix rounds; the blank row from the second, N7, since Excel extends a filter to a row that touches it).
- **Number formats** (`app/src/exports/xlsx/styles.ts`): money in Indian grouping,
  `[>=9999999.995]##\,##\,##\,##0.00;[>=99999.995]##\,##\,##0.00;##,##0.00`, each condition at the rounding edge of
  its section, so 99,999.995 reads "1,00,000.00" (M1.4 second fix round, N8); units the same with three decimals and
  the conditions at `.9995`; percent `#,##0.00"%"` ("1,900.00%", the screen's text below 1,00,000%, N9); dates
  `d mmm yyyy`. Known limits (D-039 point 5): Excel allows two conditions, so amounts at or below -1,00,000 (money
  and units) take the system locale's grouping; from 1,00,000% a percent reads "100,000.00%" where the screen reads
  "1,00,000.00%"; from 1,00,00,00,000 in the display unit the leftmost placeholder takes the extra digits.
- **Source Register** Stage of an accepted base file: `review`.
- **Audit Log**: Seq | Time (UTC) | Kind | Rule | Severity | Status | Decision | Count | Summary | Detail | Source
  SHA-256. Audit entries come first, then the validation results with Kind "validation" and no message text.
- **_manifest** (hidden, protected without a password): Key | Value. schemaVersion, workbookSchema
  (`overview-workbook@1`), buildId, channel, reviewFingerprint, sourceSha256, namedInputs and editableRanges (none
  in this version), formulaCount, one `formula <sheet>!<cell>` row per formula with the SHA-256 of its text, and one
  `figure <key>` row per view-model figure with the `<sheet>!<cell>` it is written to (the cross-output join).

### 5.14 `AuditEntry` (L10)

One entry per: import (file hash, rows read, rows excluded by reason), validation decision, mode or scope switch,
analyst edit (before and after), re-upload (each changed input), export (file name, SHA-256 of the produced file,
manifest), and the build manifest (commit, data vintages, library hashes). Exported in the workbook's Audit Log sheet;
never sent anywhere. (`03` §16)

Types (M1.3, `app/src/model/audit.ts`): `{ id, at (ISO 8601 from an injected clock), kind: 'import' |
'validation-decision' | 'mode-switch' | 'scope-switch' | 'edit' | 'reupload' | 'export' | 'build', summary,
detail: Record<string, string | number | boolean | null>, sourceId? }`. Entries carry counts, hashes and
decisions only: never client names, folio numbers, amounts or sheet names.

### 5.15 Monthly and product-bank records

| Record | Fields | Phase 0 source |
|---|---|---|
| `monthly_updates/YYYY-MM/MANIFEST.json`, one entry per file seen | role, original name, size, SHA-256, as-on, class, storage, counts, issues; for the Screener pack only its fingerprint, contract version, cycle and counts | `09` §1, §5; `03` §13 |
| `product_bank/products/<product_id>.json` | names (each spelling with its source), external ids, product type, Centricity section, structure, terms, fees, house flags, benchmark name, managers; every field carries its source file (SHA-256), location, as-on and extraction method | `03` §12 |
| `product_bank/performance/<product_id>/<as_on>.json` | returns by period with `period_basis` (absolute under 1Y, else annualised) and `return_basis` (gross, net, TWRR, pre-tax); never compared across bases | `03` §12 |
| `product_bank/snapshots/<product_id>/<as_on>.json` | top holdings, sectors, market cap, ratings, countries, unlisted companies; always PARTIAL COVERAGE | `03` §12 |
| `product_bank/source_register/<YYYY-MM>.json` | every source file used: class, role, records added and updated | `03` §12 |

### 5.16 Stored MF Screener data pack (browser, D-026)

The pack the owner uploads into section 1's "MF Screener data pack" slot, kept in the browser's IndexedDB (database
`prd.next.v1.screener`) until a newer cycle is loaded. Never embedded in a build, never committed, never in
`localStorage` or logs. (`03` §6.9)

| Field | Meaning | Source |
|---|---|---|
| cycle | the pack's cycle date, from its `manifest.json`; shown in the masthead (D-037) | `03` §6.9 |
| sha256 | fingerprint of the zip; loading the same value again changes nothing | `03` §6.9, §7 |
| contractVersion | `pr-datapack-v1` | `03` §7 |
| counts | record counts per file, as checked against the manifest | `03` §7 |
| loadedAt | when the pack passed the Review stage | `03` §6.9, §13.1 |
| validated | whether its SHA-256 matches the published `MANIFEST.json` ("validated pack") | `03` §4, §6.9 |
| role | `current` (the newest cycle; a newer cycle replaces it) or `history` (the month-end holdings of replaced packs and of the backfill, kept for historical analytics) | `03` §6.9 |
| holdingsMonthEnds | the month-end dates whose fund holdings are stored | `03` §6.9 (Q-27) |

### 5.17 Capital-gains statement (D-032 as amended by D-036; built in M7)

The capital-gains slot accepts the wealth platform's "Capital Gain Report" export **as produced**, and the app's blank
template, which has the same headers and a Read Me sheet, for statements from other sources; one reader serves both
(`ingest/capital-gains.ts`). Columns are found by header name after normalising (trim, inner spaces collapsed, letter
case ignored, `(₹)`, `(Rs)`, `(Rs.)`, `(INR)` or no unit treated alike), in any order; extra columns are ignored and
listed; a file without the required columns is refused, naming them. **One row per purchase lot consumed by a sale**
(FIFO as the issuer matched it). Money in rupees (kept in rupees by the tax engine, converted to Crore for display,
§3), units with every decimal given,
dates as Excel dates. The full design (footer, PAN removal, lot classes, repeated rows, reconciliation, tax) is
[new-build/capital-gains-upload.md](new-build/capital-gains-upload.md). Fixed by D-036 (23 Oct 2026); the M7 code
follows it.

| # | Header (trimmed) | Required | Type and unit | Becomes |
|---|---|---|---|---|
| 1 | Sale Date | yes | date | `saleDate`; a row is a lot row when this cell is a date |
| 2 | Account Name | one of 2, 4 | text; the `[PAN: ...]` tag removed at read | `accountLabel`, `accountNote` |
| 3 | Family Name | no | text | not kept |
| 4 | Client Name | one of 2, 4 | text | `clientId` (by normalised label, as the base file) |
| 5 | Instrument Name | yes | text with the tag `[Folio No: <folio> \|\| Asset: <Equity or Debt>]` | `schemeLabel`, `folio`, `tagAsset` |
| 6 | Category Name | one of 6, 7 | text (SEBI category) | `category` |
| 7 | Asset Name | one of 6, 7 | text: Equity or Debt | `statementAsset` |
| 8 | Distributor Name | no | text | `distributorId`, `accountId` |
| 9 | Purchase Date | yes | date | `purchaseDate` |
| 10 | Purchase Price (₹) | no | rupees per unit | `purchasePrice` (blank: derived, labelled) |
| 11 | Sale Price (₹) | no | rupees per unit | `salePrice` (blank: derived, labelled) |
| 12 | Sale Unit | yes | number above 0 | `units` |
| 13 | Sell Amount (₹) | yes | rupees | `saleValue` |
| 14 | Principal Repayment (₹) | no | rupees | `statement.principalRepayment` |
| 15 | Invested Value (₹) | yes | rupees | `purchaseValue` (actual cost) |
| 16 | Realized G/L (₹) | no | rupees | `statement.realised` |
| 17 | LTCG G/L (₹) | no | rupees | `statement.ltcg` |
| 18 | STCG G/L (₹) | no | rupees | `statement.stcg` |
| 19 | Acquisition Date | no | date | `statement.acquisitionDate` |
| 20 | Acquisition Price (₹) | no | rupees per unit | `statement.acquisitionPrice` |
| 21 | Holding Terms | no | whole days | `statement.holdingDays` |
| 22 | Interest Earned (₹) | no | rupees | `statement.interest` |
| 23 | XIRR (%) | no | percent number | not kept |
| 24 to 29 | Pre Tax G/L (₹), Tax Amount (₹), Surcharge (₹), Cess (₹), Total Tax (₹), Post Tax G/L (₹) | no | rupees | `statement.tax.*`, shown beside the app's estimate, never used in its place |
| (extra) | Folio Number | no | text | `folio`, ahead of the tag |

The aliases of each header are listed in the design (§2.3). Each lot row becomes a `RealisedGain` (section 5.5) with
source `statement`; a PAN never reaches the model (removed from every text cell at read time). A statement covers the
client's realised history: every tax figure is per financial year, and the reconciliation with gains derived from
the IRR file runs per scheme and financial year (`03` §6.7).

### 5.18 Section 1 upload state (browser, M1.4)

`AppState.upload` (`app/src/ui/store.ts`; the type `UploadState` is in `app/src/ui/upload-slot.ts`): `stage`
(`upload`, `validate`, `review` or null; the store's own values), `fileName`, `size`, `loaded` (the reader's result)
and `error: UploadError | null`, where `UploadError = LoadError | { kind: 'review-failed'; message: string }`: a
reader refusal (`too-large`, `too-many-sheets`, `too-many-cells`, `unreadable`) or an exception of the reader or the
engine, never shown as "unreadable" (D-039 point 14). The stage the strip and the source register show is derived
by `shownStage`: Preview for a file read and waiting for Accept, Validate for a file refused (no holding, or an open
Blocking reader result, `baseFileRefusal`) or failed, Review once accepted. Nothing of this state is stored in the
browser.

## 6. Metric paths

The contract between `engine/` and `observations/`, the view-models and the cross-output consistency check. Every
path is a `Value<T>` in the `Review` (rule bank §2; `03` §11, §16).

| Path | Meaning |
|---|---|
| `totals.cmv`, `totals.invested`, `totals.gain` | portfolio totals (Crore, unrounded; gain = CMV minus invested, OD-18) |
| `totals.absReturnPct`, `totals.investedCoveragePct` | gain / invested x 100 over the holdings with an invested value (NOT APPLICABLE when invested is 0); the share of CMV those holdings cover (M1.4, D-039 point 2) |
| `totals.counts.{included,excluded,withoutInvested,invalidInvested,clients,withoutClient,distributors,withoutDistributor}` | holding and entity counts of the review (M1.4) |
| `alloc.asset[k].pct`, `alloc.product[k].pct` | labelled allocation shares |
| `alloc.asset[k].{cmv,invested,gain,absReturnPct,investedCoveragePct}`, `alloc.product[k].*` | the same figures per asset class and per product (M1.4) |
| `alloc.liquidity[l].{cmv,pct}` | liquidity lines; lines with a CMV of 0 or less are left out (M1.4). In the overview view-model (`views/overview-vm.ts` `AllocationRow`) a row's `product` and `liquidity` (added in the M1.4 fix round) are the engine's labels as read, the join key of the figure keys, the workbook's product and liquidity keys and the liquidity colours; `label` is the text shown, passed through `plainText`, so two labels that print alike keep their own keys (D-039 point 3) |
| `distributors[d].{cmv,sharePct,assetMix}`, `clients[c].cmv` | the distributor matrix, and the client CMV (M1.4) |
| `holdings[i].{gain,cmvPct}` | per holding (`holdingMetrics`; `cmvPct` NOT APPLICABLE for an excluded holding, M1.4) |
| `alloc.effectiveEquity.gross`, `.netOfHedges` | look-through equity share of the book (E-134, Q-50); an arbitrage fund adds to neither (CR-0076) |
| `alloc.classesPresent[]` | classes at or above `class_present_pct` among equity, debt, gold and commodities, international, alternatives |
| `holdings[i]` | holding: `id`, `label`, `category` (canonical), `assetClass`, `productClass`, `amcKey`, `clientId`, `distributorId`, `cmvPct`, `xirr`, `bmXirr`, `ageMonths`, `isPassive`, `isFoF`, `liquidity` |
| `schemes[j]` | holdings merged per scheme across plans and accounts (`cmvPct`, `accounts`, `categories`) |
| `lookthrough.equity.positions.total`, `.unique`, `.coverage` | stock positions and distinct companies |
| `lookthrough.equity.mcap.{large,mid,small,others}` | market-cap split of equity; the shares and cash of arbitrage funds are a line of their own, "Cash & Equivalents" (CR-0076) |
| `lookthrough.equity.sectors[]`, `.top10Pct`, `.tailUnder1Pct` | sectors, top-10 stock share, count of stocks under 1% |
| `lookthrough.equity.byFund[f].mcap` | per-fund equity-sleeve market cap |
| `lookthrough.debt.buckets`, `.detail`, `.ytm`, `.modDur`, `.lowYieldPct`, `.creditRiskPct` | debt look-through |
| `overlap.matrix`, `overlap.pairs[]`, `overlap.meanPair`, `overlap.hub` | pairwise overlap and statistics |
| `index.overlap[indexId]`, `index.activeShare[fundOrSleeve]`, `index.proxy[indexId]` | index comparisons via proxies (E-131) |
| `amc.rows[]`, `amc.top2Pct`, `amc.breaches[]` | AMC shares of the MF book |
| `amc.quality[k]` | per house: value-weighted score of its held funds with coverage, share of its value behind benchmark on two tenors |
| `clients[c].sharePct`, `.assetMix`, `.largestHolding` | entity structure (labels set by the analyst) |
| `irr.portfolio.{fund,bench,firstFlow}`, `irr.sleeve[s]`, `irr.product[p]` | transaction XIRR (when an IRR file is loaded) |
| `contrib.rows[]`, `contrib.total`, `contrib.drags[]` | contributions (allocation x XIRR) |
| `perf.byFund[f].{r1y,r3y,r5y,bm1y,bm3y,bm5y}` | trailing returns against the category benchmark |
| `perf.portfolio.{r3y,r5y}`, `.coverage`, `.source` | MF portfolio 3Y and 5Y returns: weighted average return of current holdings (section 7) |
| `perf.atOrAboveBench.share`, `.coverage` | share of the CMV with return data held in funds at or ahead of their benchmark XIRR |
| `de.cagr[stock].{r1y,r3y,r5y}`, `de.portfolio.{r1y,r3y,r5y}`, `.coverage` | direct-equity CAGR per stock and the allocation-weighted figure (section 7) |
| `drawdown.index[id].{maxDd,peak,trough,recoveryMonths}`, `drawdown.blend.*` | drawdowns on index data, per index and for a blend at current asset-class weights (section 7) |
| `risk.byFund[f].{alpha,sharpe,sortino,dc,sd}`, `risk.peer[cat]` | ratios and the peer basis (median, Q-51) |
| `quants.score.weighted`, `.coverage` | Portfolio Quants roll-up (E-132) |
| `mf.passivePct` | index funds and ETFs as a share of the MF book |
| `equity.thematicPct` | thematic and sectoral funds as a share of equity |
| `flows.recentPct`, `flows.firstByHolding[i]`, `flows.lastRebalance` | timing of inflows and the date of the last switch, redemption or transfer out (IRR file) |
| `ips.rows[]` | IPS bands and actuals for the selected profile |
| `tax.unrealised.{st,lt}`, `tax.realisedFY.{st,lt,source}`, `tax.harvestableLoss[p]`, `tax.exemptionUsed[p]` | tax position (realised gains from the statement or derived, section 5.5). With a capital-gains statement these are read from the per-person paths below: `tax.realisedFY.{st,lt}` is the as-on financial year's `tax.fy[y].familySum` realised gain split by the app's term, with its `source`; `tax.exemptionUsed[p]` and `tax.harvestableLoss[p]` are per person (`tax.exemptionUsed[p]` = `tax.fy[as-on FY].person[p].exemption.applied`); a family figure is only their sum, labelled "sum of separate computations", and is never compared with a per-person limit. The rule bank's `tax.exemptionUsed` and `tax.harvestableLoss` (its §2 and TAX-01) are these per-person paths, and TAX-01 is evaluated per person |
| `tax.fy[y].person[p].{realised,exempt,nonTaxable}`, `tax.fy[y].person[p].exemption.{limit,applied}`, `tax.fy[y].person[p].unabsorbed.{st,lt}`, `tax.fy[y].person[p].buckets[ruleId].{gain,setOff,taxable}`, `tax.fy[y].person[p].estimate.{tax,surcharge,cess,total}`, `tax.fy[y].person[p].alternatives.{anniversaryLongTerm,fy2425OtherOrder,oldLawYearTotal}`, `tax.fy[y].person[p].statementSplit.{lt,st}`, `tax.fy[y].familySum.*`, `tax.fy[y].rulesVersion` | per financial year `y` and person `p` (the `clientId`, section 5.5) from a capital-gains statement (D-036), in rupees: the economic gain and the exempt and non-taxable lines (a non-taxable transfer's gain is in `nonTaxable` only and is left out of `realised` and of the IRR reconciliation, unless its successor lots are `successor-reset`); the annual exemption's limit and the part applied; the losses left after set-off, by term (reported, not carried forward); each rate bucket before and after set-off; the indicative tax (slab buckets missing until the slab rate is entered; totals "before surcharge" until the surcharge rate is entered, and from FY 2023-24 while the regime is not entered and the entry is above 25%; the rates and the regime are the analyst's inputs per person and year); the alternatives (the anniversary-day lots as long term; in FY 2024-25 the exemption's other order; in a year with NE-LT-1 lots, `oldLawYearTotal`: the year's tax computed twice, set-off (TR-10) included, once with every NE-LT-1 lot on its 20% leg and once with every one on its 10% leg, the lower shown as the year's-total figure); the statement's own split. Lots without a computable taxable gain (no valid key, tax class not set, listed flag missing, rule to be confirmed, cost input missing, Sell Amount missing, outside the rule table) enter no bucket: the person-year's set-off, exemption and tax are then computed over the other lots and are PARTIAL COVERAGE (§2), the footnote naming the count of lots left out and their economic gain; the total tax is also PARTIAL while the slab rate is not set, unless the set-off makes the figures the dash. `familySum` holds the same lines added over the review's clients, labelled "sum of separate computations", never re-run on pooled lots, and is PARTIAL when any person's figure is; a client not in the review is its own person and is never added to it; `rulesVersion` is the rule-table version used |
| `scenario.valid`, `scenario.post.*`, `scenario.exits[]`, `scenario.tradeoffs` | Review with Rebalancing only |

The mandatory facts F1 to F11 of the Review Only Snapshot map to these paths in [ARCHITECTURE.md](ARCHITECTURE.md) §11 (from `03-architecture.md` §11).

## 7. Calculation definitions

The PRD (§6) summarises these; this table is the full definition. Each was decided by the owner or recommended in
Phase 0 (authority column). A change to any of them is a financial change (`CLAUDE.md` rule 7).

| Item | Definition | Authority |
|---|---|---|
| Weights | on current market value; per-client sheets re-based to the client; scopes re-based to the scope | [PO §3.3] |
| Unrealised gain/loss | CMV minus invested, everywhere | OD-18 |
| Realised gain/loss | from the capital-gains statement (the platform export or the blank template, D-036; section 5.17; the source of record for a financial year), else derived from IRR-file redemptions by FIFO; source named; reconciled per scheme and financial year when both exist; a non-taxable transfer's gain is left out of the realised total (section 5.5) | Q-49; D-032; D-036 |
| Absolute return | gain / invested x 100 | the previous owner's [decisions log](previous-owner/knowledge/DECISIONS_LOG.md), 15 Jun |
| XIRR | actual/365, bisection to a bracket width below 1e-12, Newton fallback (the legacy solver, ported as is) | [IE E-26] |
| Benchmark XIRR | the client's cash flows invested in each fund's own benchmark | [IE E-27] |
| Subtotal fund vs benchmark | averaged over the holdings that have both values; a fund-only average carries its coverage | OD-26 |
| IRR reconciliation | redeemed instruments and IRR-only clients per OD-4; an invalid benchmark is excluded on both sides; a scope whose flows do not reconcile to its holdings shows INSUFFICIENT EVIDENCE | OD-4 |
| Long-term holding | more than 12 months to the review's as-on date | OD-2 |
| Financial year of a realised lot | 1 April to 31 March, from the sale date | D-036 |
| Tax rules for a realised lot | the rate row of the dated tax-rule table for the lot's rule key: tax class, listed flag, sub-type (none, ELSS, equity ETF fund of funds 90/90), purchase date and sale date (exactly one row per valid key, except a key with the listed flag missing, possible only for a close-ended non-equity scheme, whose rule depends on the flag: no row, the dash; ELSS only with the equity-oriented class, the 90/90 sub-type equity-oriented from 2018-04-01 and other non-equity before, any other combination refused at input); a fund of funds is never equity-oriented on the statement's Equity label, and the analyst's equity-oriented class on a fund of funds is accepted only for sales from 2018-04-01, where it gives the 90/90 sub-type to that scheme's sales in that financial year only, without setting the per-scheme 90/90 flag; long term when the sale date is strictly after the anniversary of the rule's holding period (OD-2); cost for tax as the rule's basis says, the lot class only supplying inputs: actual; grandfathered, only under EQ-LT-2, EQ-LT-4, EQ-LT-6 and EQ-LT-8 (the higher of actual cost and the lower of the 31 Jan 2018 value and the sale price, per unit; without the value, actual cost, labelled "gain may be overstated"); or indexed: actual cost x CII of the sale year / CII of the later of the year first held and the series' base year (FY 1981-82 or FY 2001-02), in the series the law used for the sale year; the FMV on the base date (an option of the assessee) is not supplied, so the actual cost is used and the lot is labelled. Table and decisions in [new-build/capital-gains-upload.md](new-build/capital-gains-upload.md) §10, to become `data/owner/tax-rules.json` | D-036; OD-2; OD-17 |
| Indicative tax for a financial year | per person (the `clientId`, never pooled across the family; a client not in the review is its own person) and per rate bucket of the year, in rupees: gains less losses, long-term losses set off first, only against long-term gains, highest rate first, then short-term losses against the remaining gains of either term, highest-taxed first (slab gains included, at the person's slab rate; section 112A or Sec 198 gains inside the unused exemption ranked at 0% and last; among equal rates, non-exempt gains first; with no slab rate and a short-term loss beside slab gains, the person's figures after set-off show the dash), the order giving the lowest tax for the year for the rate buckets as formed (NE-LT-1 legs chosen per lot) and leaving any unabsorbed loss short term where possible; less the annual exemption on section 112A (Sec 198) gains (FY 2024-25: first against the 12.5% gains, the other order in a note), times the rate (slab buckets at the person's slab rate, no default; NE-LT-1 the lower of its two figures per lot (on equal positive figures, the 20% leg), on signed amounts, before set-off, as the per-asset reading; the year's-total figure is shown beside it; which is lower depends on the year's losses); lots without a computable taxable gain left out of the buckets, the person-year then PARTIAL COVERAGE with the count and economic gain of those lots named, the total tax PARTIAL while the slab rate is not set, and a family sum PARTIAL when any person's figure is; plus surcharge at the person's rate for the year (no default: "before surcharge" until entered; limited to the year's maximum for the regime entered, and capped for capital gains; from FY 2023-24, while the regime is not entered, an entry above 25% is held and the totals stay "before surcharge (regime not set)"); plus cess at the year's rate. Labelled "Indicative, not tax advice; resident individual assumed" with the table's date | D-036 |
| AMC cap | 20% of the mutual-fund book; breach strictly above 20.00%; the same basis everywhere, including the AI Analyst; group PMS, AIF and stocks outside the cap; a blank AMC is "AMC not given" | OD-1, OD-33, OD-34 |
| Blank asset | unknown, with a notice (not Equity); "Fixed Income" and "Debt Funds" are Debt | OD-7 |
| Missing CMV | the holding is excluded and listed | OD-8 |
| Missing base expense ratio | blank with a footnote; no estimates | OD-9 |
| Benchmarks | one table; arbitrage to Nifty 50 Arbitrage; BAF, multi-asset, equity savings, gold, silver and global have "no benchmark" until named | OD-7 |
| Overlap | sum over common stocks of min(weight in A, weight in B); the diagonal is 100; at least 99.5 is shown as 100; arbitrage funds are left out (CR-0076) | [IE E-40] |
| Index overlap and active share | as overlap, against index constituents from the Screener pack when supplied, else a named index-fund proxy at a named date; active share = 100 minus index overlap | Q-30 |
| Look-through blocks | each block normalised over its exposure base (equity CMV, debt CMV) and summing to 100.00%; truncated lists get an "Others" remainder that reconciles | [PO §3.3]; `03` §9 |
| Credit ratings | an explicit mapping table over every label present; three buckets plus "Derivatives and hedges" and "Non-credit holdings" lines beside them; the seven-group detail kept | brief 6.4; Q-46 |
| Debt "Others" | components under 2% of the debt exposure folded into "Others" on charts (full detail in tables, a note below the chart), within one dimension only, named ("Other issuers under 2%"); never applied to equity sectors | brief 6.3; Q-47 |
| Effective equity | gross, with a separate figure excluding hedged arbitrage equity; on the new dashboard the hedged shares of an arbitrage fund are in neither figure, and Current vs Sample counts all of such a fund as debt (CR-0076) | OD-30a; Q-50 |
| Performance order | Index, Large, Diversified (with ELSS, Dividend Yield, Contra, Value), Mid, Small, Thematic and Sectoral, Global, FoF; hybrid low to high risk; debt overnight to long duration; no 2Y column for Debt MF | brief 7.3; Q-45 |
| Portfolio Quants | value-weighted over the funds that have the metric; coverage reported ("x% of value scored"); missing never zero; score, rank and ratios from the stored Screener pack (section 5.16), else the MF Monitor and the in-house risk workbook for the ratios; score and rank have no other source and show the dash with a footnote when no pack is stored; source and date per metric group | [DA §4 slide 5]; Q-20; D-026 |
| Portfolio 3Y and 5Y return (mutual funds) | sum over funds with a return of (weight x return) divided by the sum of their weights, where weight = the fund's share of the MF value. A fund without a 3Y or 5Y return is left out of the weights, never counted as 0%, and the coverage is footnoted ("3Y covers x% of MF value; n funds without a 3Y return excluded"). Source order: the MF Monitor the analyst uploads for the review; else the latest monthly MF Monitor in the embedded vintage; else the MF Screener data pack. One figure uses one primary source; a fund missing there is filled from the next source only when that source has the same as-on date, otherwise it is excluded and counted in the footnote. Label: "weighted average return of current holdings", never the portfolio's realised return. M3b rules (MOD-04, 26 Nov 2026, after ARC-03's Gate B): a fund is its plan and scheme name (Regular and Direct are separate tables with their own dates; a plan the uploaded monitor lacks is read from the next source, both dates shown); only a fund absent from its primary table is filled (an explicit "no 3Y" means the fund lacks the history and is never overridden); the figure carries its primary source and that source's date (I-31), lists each (source, as-on) part with its share of the weights used when there is more than one (I-31 `parts`, contracts-3), and its dates are month-end labels with the true price day, when a source knows it, in the notes only (PD-57, PD-58; an uploaded monitor records none, because the date it states may be the month's label); an unknown plan is excluded and counted; a fund whose return is only in a table of another date is excluded and footnoted as "not in the primary table", not as "without a return" (L3); the coverage share is printed with one decimal ("63.0%") | D-023 point 3; KI-006 |
| Direct-equity returns | per stock, CAGR(n) = (P(as-on) / P(as-on minus n years))^(1/n) minus 1 for n = 1, 3, 5, on split- and bonus-adjusted month-end prices (the Screener pack's `stock_prices_month_end.json`, 72 months), else the analyst's price file. Dates follow the no-look-ahead rule (Moderator decision of 26 Nov 2026 under PD-67): a price dated after the review as-on is never used. On a month-end source (the MF Screener data pack's month-end prices; a source is month-end or daily by its kind, not by the shape of a series) the rule compares month labels, not calendar days (the owner's answer of 27 Nov 2026, "As month labels"): under rule c2 (MOD-05 under the owner's delegation PD-68, 28 Nov 2026) the review month's point counts when its own date is on or before the review date, or when the review date is on or after the month's last weekday (no weekday of the month falls after it; no holiday calendar); otherwise the point of the month before (a 30 Oct 2026 review, the month's last weekday, and a 31 Oct review use the point labelled 31 Oct; 29, 25 and 15 Oct use September), the start the point of the month of that point's anniversary; the figure is dated by the month-end label, the footnote marks the label on that source's clause, and the true price day is kept in the notes; on a daily source (the analyst's price file by default) the end price is the latest within 7 calendar days on or before the as-on and the start the price at the exact anniversary of the review's as-on (29 Feb mapping to 28 Feb) or up to 7 days before it; otherwise that tenor is missing for the stock. The figure carries the latest end day among the primary source's stocks; every other end day used is listed in the footnote in ascending order with its count. Portfolio figure = allocation-weighted over the stocks that have the tenor; stocks without enough history are excluded and footnoted with the coverage (the calculator workbook's IFERROR-to-0% is not copied). A series too short for the tenor is filled by a later source only when that source has the same as-on date, otherwise the stock's figure is missing. Every coverage footnote counts each exclusion reason apart (M3b, 26-27 Nov 2026) | D-023 point 4 |
| Drawdown comparison | on index data only (the five Index TRI files the owner supplies monthly, D-023 and its addendum): per index and for a blend of indices at the review's current asset-class weights, the maximum peak-to-trough fall, the peak and trough dates and the months from trough back to the previous peak (or "not yet recovered"). The owner confirmed on 25 Nov 2026 (M12a): month-end points, measured from the level on the period's first day; one common period for every index and the blend, with its dates shown; the blend rebalanced monthly to today's weights; recovery months counted from the trough, as month-end steps on month-end points. Months with no point are listed per index and for the blend and the result is flagged (owner question open: flag and show, the default, or the dash); Which index stands for each asset class, and whether the classes without an index are left out with the rest scaled to 100%, is still open with the owner: until then the caller passes the weights (`engine/drawdown.ts` `compareDrawdowns`); labelled "index data; the blend uses today's weights and is not the portfolio's own history" | D-023 point 2; Q-69 |
| Pre/post projection | pre and post 3Y and 5Y returns = the portfolio 3Y and 5Y return above over the pre and post fund sets (historical, with coverage); products without history use the analyst's expected return (illustrative); illustrative value(n) = current value x (1 + r)^n, with the rupee difference; every figure labelled "illustrative, not a guarantee" | D-023 point 3; brief Phase 9; Q-36 |
| Reference NAV for unit plans | CMV / units at the as-on date ("implied NAV, base file"), or a dated NAV where supplied | `03` §8 (design choice) |
| Rounding | unrounded maths; rounding only for display; two decimals | brief Phase 13 |

## 8. Open in v0

- **Types and enumerations** of the entities not yet built (from M2 onward, with the module that produces them).
- **Percent representation: decided in M1.3.** A `pct` value is a percent number (8.79 means 8.79 %), as the rule
  bank's thresholds and the workbook's percent format (`#,##0.00"%"`) already assume;
  fractions appear only inside a calculation.
  The base-file reader converts on the way in (OD-3).
- **Merged folios' purchase date and holding days: decided by D-041 point 2 for both builds (M1.4 second fix round,
  D-039 point 17, KI-148).** The earliest purchase date of the folios, whatever the row order, and the holding days
  counted to the date the file counts to, blank when the folios do not count to one date (§5.3). The owner's question
  1 of D-041 stays open for both builds: the oldest folio's age (as built), a unit-weighted average of the folios'
  holding days, or the first row's figure. The member rows are kept (`rows`), so the engine can compute another rule
  if the owner chooses one.
- **Total rows: decided by D-041 point 3 for both builds (M1.4 second fix round, D-039 point 16, KI-148).** A row
  named "Total" or "Grand Total" in the Instrument Name column is skipped with a Warning, never read as a holding.
- **Blank Product Name (M1.3, open).** Read as "Mutual Funds", as the legacy does, flagged on the holding and noted;
  no decision covers it.
- **Unrecognised Asset Names (M1.3, open; question for the owner, D-035).** OD-7 decided the blank case (unknown, never
  Equity) and two synonyms. The reader also leaves any other label unknown, kept as given, with a Warning, because
  reading it as a class would be a guess; that extends OD-7 beyond the blank case. The legacy kept such a label as
  the asset: its own Asset Allocation row after the five ordered classes (07_engine.js:1147-1159), and for a mutual
  fund the Equity MF performance and benchmark bucket unless its name or category marks a commodity fund
  (07_engine.js:1599-1609). Parity entry BF-19 ("Gold"). Question: should labels such as Gold, Equity Funds, Hybrid
  Funds, Alternatives, Cash, Real Estate or International stay unknown, or map to a class (which)? REITs/InvITs is
  not in question: it is the fifth class of the legacy allocation order and is read as labelled.
- **Letter case and spacing of Asset Names (M1.3 re-review, open; the owner confirms BF-26).** The reader reads an
  Asset Name without regard to letter case or spacing: "  EQUITY  " is Equity, "REITs / InvITs" is REITs/InvITs.
  OD-7 decided only the blank case and two synonyms, so folding letter case goes beyond it. The legacy kept the label
  as written (spaces collapsed): "EQUITY" became an Asset Allocation row beside "Equity", and the IPS took only the
  last of such rows (KNOWN_ISSUES KI-145 and KI-146). Parity entry BF-26. Questions for the owner: confirm the
  folding; and measure, privately, how common variant labels (letter case, spacing, synonyms) are in the real base
  files, which sizes KI-145 and KI-146 on the live page.
  Since fix batch 4 the live page folds the letter case of Asset Names
  too (D-041 point 6), so BF-26 is no longer a difference from the live page; the owner's question stays open for
  both builds (M1.4 second fix round, N16).
- **Letter case of client and distributor labels (M1.4 fix round, open; question for the owner, beside BF-26).** The
  reader keys clients and distributors on the label as the file spells it (spaces collapsed, letter case kept), as
  the legacy keys its matrices, so the numbers match the legacy: "Sample Client A" and "SAMPLE CLIENT A" are two
  matrix columns and count as two clients, with the Warning `base-file.entity-case-variant` listing the pair (D-039
  point 3; fixtures `syn-case-variants` and `family-a-case-variants`, no difference in the parity ledger). The same
  holds for the joint-holder columns: a joint-holder label that differs from a client only in letter case is not
  linked to that client, with the Information `holder-case-variant` (D-039 point 19, N11). Question: fold letter case
  for client and distributor labels, joint-holder columns included?
- **Display rounding against the live page (M1.4, D-039 point 13; durable record, K2).** The new app shows every
  figure rounded half up on the 15-significant-digit decimal, as Excel shows a cell; the live page rounds the binary
  double. A half-way value can therefore differ from the live page in the last digit: family-a's Hybrid absolute
  return (0.5427 - 0.4) / 0.4 x 100 shows 35.67% on the live page and 35.68% in the new app. This is a classified
  difference outside the parity ledgers, which compare unrounded figures. The owner accepted it for the new app on
  2 Nov 2026 (PD-48: 35.675% shows 35.68% in the new app, 35.67% on the live page).
- **A Crore cell that is not a number beside a Lakh or rupee amount: decided (D-039 point 1).** Text that is not an
  amount in the column the reader would use is INVALID SOURCE DATA and no later column is read in its place (the
  owner's answer of 24 Oct 2026, "no fallback"). For the market value, the holding is then excluded and listed
  (OD-8). For the invested value, the holding stays included and is not listed: its invested value is invalid source
  data, and the invested coverage says so. For the file's own gain or loss, the result is Information only (OD-18).
  A blank or placeholder Crore cell takes the next column with a notice (the lead's decision; the owner confirmed on
  2 Nov 2026, PD-09, that "NA", "N/A", "-" and "nil" count as an empty cell, then Lakh, then rupees, and that any
  other text makes the value invalid; the owner confirmed on 9 Nov 2026, PD-51, that the reader's other placeholders,
  "n.a.", "n.a", "none", "not available", "--" and a lone en or em dash, count the same way, as built), and amounts more than 0.005 Cr apart are warned (the lead's
  decision). §5.3 and §5.8 state the rule;
  KNOWN_ISSUES KI-147 is fixed in the new app.
- **Units of merged folios and the tax base (M1.3; BF-17 (KI-113) and BF-18 (KI-113 extended to units) accepted by the lead, D-035).** Base-file units are
  the base the legacy tax split reconciles each holding against (07_engine.js:393-405); when a holding has no units,
  that split switches to the rupee ledger (`amtMode`), which suits products priced in rupees (PMS, unlisted AIF). The
  legacy summed the units the merged folios had, so a fund with one folio lacking units was reconciled against too
  few units. The reader leaves merged units missing instead (KI-113 extended to units, BF-18) and names the gap in
  `Holding.mergeGaps`. **Requirement for M7:** a unit-priced holding with a merge gap in units is never reconciled by
  amount; the tax engine tells the gap from a product without units by `mergeGaps`, never by the reason text. How
  such a holding is reconciled instead (on the folios whose units are known, or not split, with its status) is
  decided in M7. The merged file gain left missing (BF-17) is shown nowhere: the gain shown is CMV minus invested
  (OD-18).
- **A market value of 0 (OD-8 question, open; question for the owner).** OD-8 excludes and lists a holding with no
  market value and never shows it at zero. A market value of 0, written as a number, is read today as a real zero and
  the holding is included, as in the legacy (the legacy skipped only a row with no number in any market value
  column); `tests/unit/ingest/base-file.test.ts` pins this. Question: is a market value of 0 "no market value" under
  OD-8 (excluded and listed), or a real zero (included)?
- **Rule bank tax paths keyed by person (follow-up for the rule bank's owner).** The rule bank (its §2 inputs row and
  TAX-01, trigger (c)) names `tax.exemptionUsed` and `tax.harvestableLoss` without a person key. This dictionary
  reads them as the per-person paths of §6 and TAX-01 is evaluated per person; the rule bank, a dated Phase 0 record,
  is to be keyed by person by its owner (like DS-C8; capital-gains design §15).
- **Cross-output registry name:** `03-architecture.md` §16 lists `xirr.portfolio` among the figures checked across
  outputs; the rule bank's path for the same figure is `irr.portfolio.fund`. This dictionary uses the rule bank's
  form; the registry is aligned when it is built (M13).
- **Thresholds** used by metric paths (for example `class_present_pct`) are values in the threshold table, not
  definitions. The owner approved the table on 22 Oct 2026 (D-030); a fund pair counts as overlapping from 35%.
- **Capital-gains columns: decided (D-036, 23 Oct 2026).** The platform's export is accepted as produced and the
  blank template has its headers (section 5.17). Their field types are fixed in M7 with `ingest/capital-gains.ts`.
  The design's open owner items ([new-build/capital-gains-upload.md](new-build/capital-gains-upload.md) §15) touch
  this dictionary: whether realised lots, and later unrealised ones, follow the dated rule table instead of the single
  12-month test of "Long-term holding" (section 7, OD-2, OD-17); anniversary-day sales; and grouping persons by a
  per-file PAN number held in memory only. The dated tax-rule table was approved by the financial-domain reviewer on 27 Oct 2026.

## Change log

| Version | Date | Change |
|---|---|---|
| v0 | 22 Oct 2026 | Created at M1.1 from the Phase 0 architecture (§6, §8, §9, §12, §16) and the observation rule bank (§1, §2) |
| v0.1 | 22 Oct 2026 | The owner's answers: the dash as the missing-value marker, never in sentences (§2, D-029); the stored MF Screener data pack (§5.16, D-026); the capital-gains template, proposed for M7 (§5.17, §5.5, D-032); thresholds approved (§8, D-030); the Index TRI files as the drawdown index data (§7) |
| v0.1 (links) | 22 Oct 2026 | Links only (M1.1): the legacy architecture moved to `legacy/ARCHITECTURE.md`; `ARCHITECTURE.md` is now the new application's, and the F1 to F11 mapping of §6 points there; definitions unchanged |
| v0.2 | 22 Oct 2026 | Milestone M1.3: types of `Value<T>`, units and dates (§2, §3), identifiers (§4), `SourceFile` and the base-file import record (§5.1), `Holding` with the reader's rules and the folio merge (§5.3), ownership and the proposed holder columns (§5.6), validation results and analyst questions (§5.8), audit entries (§5.14); percent numbers decided (§3, §8); two open items (§8) |
| v0.3 | 23 Oct 2026 | M1.3 financial review: REITs/InvITs is the fifth asset class, as in the legacy allocation order (§5.3); `Holding.mergeGaps` tells a merge gap from a value no folio has, and units are named as the tax reconciliation base (§5.3); a market value that is not a number counts as none, and 0 is a real zero (§5.3); three open questions for the owner: unrecognised Asset Names, merged units and the M7 requirement, a market value of 0 (§8) |
| v0.3 (re-review) | 23 Oct 2026 | Open items only, definitions unchanged (M1.3 re-review): folding the letter case of Asset Names goes beyond OD-7 and waits for the owner (§5.3, §8, BF-26); a Crore cell that is not a number beside a Lakh or rupee amount, decided in M1.4 (§8, KI-147) |
| v0.3 (D-035) | 23 Oct 2026 | Status only (§8): BF-17 (KI-113) and BF-18 (KI-113 extended to units) accepted by the lead (D-035); BF-19 and BF-26 wait for the owner |
| v0.4 | 23 Oct 2026 | D-036, the capital-gains upload: §5.17 is the platform export's 29 columns (and the blank template with the same headers), replacing the proposal; §5.5 gains the statement lot fields and the realised-lot term; §6 the per-year tax paths; §7 the financial year, the tax rules for a realised lot and the indicative tax; §8 records the decision |
| v0.4 (review) | 27 Oct 2026 | The review of the capital-gains design (its §10.11): §3 realised lots and their tax held in rupees; §5.5 aligned with the design (`purchaseValue` and `realised` replace `cost` and `gain`; the client, account, scheme, category, price, flag and tax-fact fields; `taxable-transfer`; types); §6 the tax paths keyed by person and year, with the exemption, unabsorbed-loss and alternative lines and the family sum; §7 the realised row's source wording, the rule key with the listed flag and sub-type, the indexation base year, and the per-person tax with its set-off ranking, exemption order and rates per person and year; §8 the design's owner items |
| v0.4 (re-review) | 27 Oct 2026 | The re-reviews of the capital-gains design (its §10.11, LD-24 to LD-32): §4 a statement lot's folio keyed by account, scheme label and folio number until its scheme is matched; §5.5 `scheme` null until matched, `costBasis` gains `none` (an NE-LT-1 lot records its chosen leg's basis), `listed` becomes `Value<boolean>`, missing for a close-ended scheme without the analyst's flag; §6 `tax.realisedFY`, `tax.exemptionUsed[p]` and `tax.harvestableLoss[p]` defined from the per-person paths (a family figure only their sum, never compared with a per-person limit), the old-law year-total alternative, and `familySum` over the review's clients only; §7 the valid rule keys and funds of funds, long-term losses set off before short-term losses, unmatched clients as their own person, and the surcharge held while the regime is not entered |
| v0.4 (approval review) | 27 Oct 2026 | The approval reviews of the capital-gains design (its §10.11, LD-33 to LD-39): §5.5 `costBasis` `none` only for a lot without a computable taxable gain, and `listed` missing only for a close-ended non-equity scheme; §6 `oldLawYearTotal` computed with set-off on each leg, PARTIAL COVERAGE for a person-year with lots not computed or the slab rate not set and for the family sum, and the rule bank's `tax.exemptionUsed` and `tax.harvestableLoss` read per person; §7 the listed-flag-missing key, the analyst's class on a fund of funds, the set-off order's "lowest tax for the rate buckets as formed", NE-LT-1 chosen before set-off, and the PARTIAL figures; §8 the rule bank follow-up |
| v0.4 (second approval review) | 27 Oct 2026 | The second approval reviews of the capital-gains design (its §10.11, LD-40 to LD-42): §7 NE-LT-1 per lot without the claim that it gives a tax lower than or equal to the year's-total figure (which is lower depends on the year's losses), and the 20% leg on equal positive figures; the analyst's equity-oriented class on a fund of funds gives the 90/90 sub-type to that scheme's sales in that financial year only, without setting the per-scheme 90/90 flag |
| v0.5 (tax round 7c) | 4 Dec 2026 | §7 NE-LT-1: the lower tax picked per lot by the dashboard (the owner's ruling of 3 Dec 2026), a lot whose lower is not defined (a loss on one figure, a loss on both, equal taxes) not computed with Warning `old-law-lower-undefined`, `legs.chosen` may be null; NE-LT-2: the FY 2016-17 index 1125 (the owner's confirmation of 3 Dec 2026), its source kept in `valueSources`; KA-20 now Rs 1,500.00 PARTIAL (PR #122) |
| v0.5 | 27 Oct 2026 | Milestone M1.4 (D-039): the KI-147 money-column rule (§5.3, §8); the base-file and review results, reconciliation and the export gate (§5.8); the `Review` fields (§5.9); the columns of the M1.4 workbook sheets (§5.13); totals, allocation, liquidity and entity metric paths (§6). The fix round the same day: the display rounding rule, half up on the 15-significant-digit decimal (§3, D-039 point 13); client and distributor ids keyed on the label as spelt (§4, §5.3); `BaseFileImport.moneyFindings` (§5.1); the Review stage of an accepted file's source (§5.1); the rule `base-file.entity-case-variant` and the Information severity of `money-invalid` and `money-disagree` for the file's gain or loss (§5.3, §5.8); the money number format, `SheetSpec.tableRows` and the Exclusion Reason texts (§5.13); the section 1 upload state with `UploadError` (§5.18); `AllocationRow.product` and `.liquidity` as raw labels (§6); the owner question on folding letter case for client and distributor labels beside BF-26 (§8). Extended 2 Nov 2026 (the second fix round, integrated): total rows skipped and merged purchase dates and holding days as D-041 points 2 and 3, the stale "as the legacy" wording removed (§5.3, §8, KI-148); the results `total-row-skipped`, `negative-market-value`, `merge-days-blank` and `holder-case-variant` and the notes `pie-left-out` and `liquidity-left-out` (§5.8); the money, units and percent formats at the rounding edge and their limits, and the blank row before the share row (§5.13); BF-26 now folded on the live page too, and the letter-case question widened to joint-holder columns (§8); display rounding against the live page recorded as a classified difference outside the ledgers (§3, §8) |
