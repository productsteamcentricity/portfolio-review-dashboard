# Side-by-side kit (test build 1)

The same book runs through the live page's engine (`index.html`, through `tools/engine-host.js`) and through the new
build (`app/src`). The kit compares the two field by field and lists every difference with its row in the
[feature parity matrix](../../docs/new-build/05-feature-parity-matrix.md). Owner: EX-03 (MOD-04, 26 Nov 2026; phase 2 MOD-05, 27 Nov 2026). It only
reads and calls `app/**`, `tests/helpers`, `tests/fixtures` and `tools/`, and changes nothing outside this folder.

## Run it

```bash
node tests/side-by-side/run.ts                       # the synthetic books
node --test tests/side-by-side/side-by-side.test.ts  # the same, as a test (part of npm test)
```

On a real file, **on this PC only**:

```bash
node tests/side-by-side/run.ts --base "<base file.xlsx>" --irr "<IRR file.xlsx>" --as-on "31 Oct 2026" --out "C:/Temp/sbs-report"
```

With `--base`, both `--out` and `--as-on` are required: the command refuses to guess.

- Give `--out` a folder outside OneDrive and outside the repository. With `--base` the command refuses a folder inside any
  working tree of the repository, the main checkout or a worktree (except under its git-ignored `test-data/`), and any
  path through OneDrive. Links and junctions are resolved first. The synthetic run writes to
  `test-data/side-by-side/<time>/`, which is git-ignored.
- Known limit: the guard knows only the kit's own repository and its worktrees. Run from an independent clone that sits
  inside another checkout's folder, it does not refuse that enclosing checkout. Choose `--out` with care there.
- The console output and the report name the base file. Keep them local too.
- With a real file, the report holds client data and carries a red "LOCAL ONLY" banner. Never commit, attach or send it.
- The kit reads the files and makes no network request.

## What it compares

| Section | Rows | Fields | Matrix rows |
|---|---|---|---|
| holdings | each included holding, keyed by client, instrument name, folio, product and distributor; a key twice on one side is a `duplicate-key` difference | the route (MF, PMS, AIF, SIF, STOCK, or `other (<class>)` for a non-MF class), the matched reference entry and its universe (a STOCK_RET key for a listed share), the market value, the holding's XIRR and BMXIRR; the new build's method is shown, not compared | E-15 (route), E-13, E-14 (match), E-21, E-25 or E-28 (XIRR) |
| performance | the Regular and the Direct list: each fund row (by the name shown) and each benchmark row (one per bucket) of every bucket | each tenor of the bucket's columns ("r 1Y"), and the group: a fund's, and for a benchmark every group it sits under, joined by " + " (phase 2 (c)) | E-31 (Regular funds), E-32 (Direct funds), E-30 (benchmarks) |
| scopes | the family, each client and each adviser, with an IRR file | XIRR and benchmark XIRR | E-27, E-142 |
| contributions | the contributors, laggards and drags lists | rank, market value, contribution | E-29 |

How the kit reads each side:
- **XIRRs are fractions.** With an IRR file, a holding's XIRR is the transaction XIRR of its own flows (its client and
  instrument), or its base-file XIRR when it has no flows. That is the live page's rule and the new build's (D11).
  Without an IRR file, no scope XIRR is compared: the live page's client total is then a weighted average, not an XIRR.
- **Routing and matching are the real thing (phase 2, 27 Nov 2026).** The new side runs the wired resolver that `/next/`
  runs (`resolveHoldings` with `committedMatchContext()`: the shipped blocks and `data/owner/fund-aliases.json`), so
  routing (E-15), ISIN first, the owner's aliases (PD-36) and the stricter regime (OD-5 option B) are all compared. The
  legacy side reads its route from the engine's own `directEquity` and product class, and a listed share's key from
  `h.stockRet` (found by identity in `STOCK_RET`, never recomputed). Both sides write the same route strings, so a
  `route` difference is a real routing difference. The new build's method and confidence (`isin (exact)`,
  `alias-pin (pinned)`, `name-match (exact)`, `none (unmatched)`) are shown in the report only.
- **Fund matching summary.** The report has a "Fund matching" section per case: how many holdings match alike, the count
  per class, and one line per holding that differs ("The live page matched A; the new build matched B by <method>. Why:
  <class>, <reference>"). On the synthetic books it can be quoted in the owner's test sheet; on a real file it stays
  on this PC like the rest of the report.
- **Client XIRRs.** A client XIRR is compared only when both sides have one from the IRR file. The live page's Grand Total
  for a client it cannot resolve is a weighted average and is skipped (listed in the notes). So is a new-build client with
  no flows. For a client joined by its exact name the kit also stops if that Grand Total is not the Fund IRR sheet's
  client row (CR-0028).
- **The adviser XIRR** has no reference in the live page (`SB-02`). The kit shows it but cannot check it.
- **Units in the report:** XIRRs as percentages with the difference in basis points; market value in Crore; contributions
  in percentage points. "Not compared" counts the rows one engine cannot give yet.
- **Performance (phase 2 (b), since M3b, PR #59).** The new side runs `computePerformance` on the resolved holdings with
  the sources `/next/` reads (`performanceSourcesFrom`, no uploaded monitor); the legacy side reads the page's
  `regularList` and, when it has one, `directList`. Each tenor is compared on its own with the kit's tolerance; a tenor
  missing from one side's bucket reads as null. SB-01 (not built) is retired. A fund row whose figures differ because
  its holding matched differently carries `follows` (the matching entry it follows, with that entry's class), and the
  test checks every such Regular-list figure against the record each side matched.
- **Tolerance.** Numbers agree within 1e-9 relative plus 1e-12 absolute.

## The ledger (`sbs-ledger.json`)

Every difference must match an entry, or the test fails ("unclassified"). The fields are those of the parity ledgers
([../parity/README.md](../parity/README.md)), plus:
- `section`: holdings, performance, scopes, contributions or `*`;
- `kind`: field, only-legacy, only-new, not-built or `*`;
- the `legacy` and `new` patterns may be `{ "byField": { "<field>": <value> } }`: an entry over several fields then pins
  each field's own value (SB-13 to SB-17), so a different answer on either side is unclassified.

The class is `correction`, `improvement`, `not-built`, `accepted-difference`, `known-gap` or `regression`; a regression
is never merged. `known-gap`: the live page is right and the new build is not, under a decided regime, with the owner's
ruling still open; it passes, and its entry must say "not yet ruled on by the owner" (MOD-05, 27 Nov 2026). `accepted-difference` is an owner-accepted difference; reviewed at M15: the builds differ by an owner's decision,
and neither side is a defect (MOD-04, 26 Nov 2026). An entry that no case uses fails the test too, and so does a class
outside this list.

| Entry | Difference |
|---|---|
| SB-02 | the adviser XIRR exists only in the new build (E-142, D15) |
| SB-08 to SB-17 | case `matching-probe` (fund matching, phase 2): public scheme names from `tests/parity/matching-corrections-ledger.json`, each with its known answer there. **Corrections** (the live page matches another fund, the new build the right one): SB-08 the normaliser follow-up (Multi-Cap), SB-09 and SB-10 KI-036 (an IDCW plan matched to the Growth plan), SB-11 the normaliser (an AMFI "Exchange Traded Fund" name), SB-12 KI-050 with the owner's alias PD-36 line 1. Corrections also SB-13 and SB-14 are retired (CR-0021, 21 Dec 2026): a Gold fund of funds written without the word "Fund" (a synthetic spelling) that the live page matched to its sibling Gold ETF and the new build left blank as an ambiguous name; an ETF record is now taken only by a name that says ETF, so both builds match the Gold fund itself (parity rows of the probe; under the real spellings both builds already did). SB-11 is retired (CR-0021, 18 Dec 2026): both builds read "Exchange Traded Fund" as "ETF" and match the Tata Nifty 50 ETF, a parity row of the probe. SB-15 and SB-16 are retired: they were known gaps, two of the 4 official names the stricter regime left unmatched; the owner approved an alias for each of the four on 28 Nov 2026 (`data/owner/fund-aliases.json` lines 18 to 22), so both builds now match the same fund and the two rows are parity rows of the probe. **Improvement** SB-17: a listed share found only by its ISIN (E-13; KI-184, the live page never reads the ISIN column) |
| SB-18 to SB-29 | the performance tables' decisions, each a correction already recorded in `tests/parity/performance-ledger.json`: the Thematic and Sectoral group renamed (SB-18, PF-03); no 2Y column for Debt MF (SB-19, PF-02); an unmatched PMS in its own bucket, with its equity index there because its holding is Equity (SB-20 to SB-22, PF-04, KI-024); each held diversified category with its own index only (SB-23, PF-15); no all-dash benchmark row where the live page shows a series the data does not carry (SB-24 hybrid composite, SB-25 gold price, SB-42 Nifty 50 Arbitrage; KI-073); no equity index for a PMS group not all Equity (SB-43, KI-024); an ELSS fund under Diversified Funds (SB-44, brief 7.3; the group order follows the Q-45 default, not yet confirmed by the owner); no benchmark for a multi-asset fund by the decision OD-7 (SB-45, accepted difference, the one of these with live-page figures); the group of other-class holdings leaving with its index (SB-26, PF-14); other classes (a fixed deposit, an NCD, a REIT, an unlisted share) out of the tables (SB-27, PF-04); the Direct list keeping an unmatched fund (SB-28, PF-11) and an ETF's own figures (SB-29, PF-06; retired by CR-0021: the live page's Direct list now shows the ETF's own figures too) |
| SB-30 to SB-39 | case `matching-probe`: each fund row's figures follow its holding's match (SB-08 to SB-17) in both lists, with the same class: corrections SB-30 to SB-32 and SB-34 (SB-35 and SB-36, which followed SB-13 and SB-14 in the Regular list, are retired with them), improvement SB-39 (SB-37 and SB-38, which followed SB-15 and SB-16, are retired with them; SB-33, which followed SB-11, is retired with it). The Gold holdings' Direct rows (SB-40, SB-41, accepted differences under KI-036) are retired with SB-13 and SB-14: both builds now show each Gold fund's own Direct plan. The test checks every followed figure, in both lists, against the record its row came from (each row carries that record's key, `ref`, shown and never compared) |
| SB-46 to SB-58 | phase 2 (c): case `performance-probe` (five AIFs, two SIFs, Dividend Yield, Contra and Value funds beside a Flexi Cap fund) and the benchmark groups now compared. Dividend Yield, Contra and Value under Diversified Funds (SB-46 to SB-48; brief 7.3, the Q-45 default not yet confirmed by the owner); no equity index for an AIF group not all Equity: a hybrid long-short one (SB-49) and an Equity and a Hybrid AIF sharing a category (SB-58), KI-024; the equity Mid Cap AIF takes Nifty Midcap 150 and a generic-category Equity AIF Nifty 500 on both sides; a fund with no Direct plan of its scheme kept blank in the Direct list (SB-50, KI-054); the groups Nifty 500 sits under, following those decisions and SB-18, SB-27, SB-44 (SB-51 to SB-57). The SIF bucket shows the same rows on both sides, with no benchmark |
| SB-59 to SB-61 | the since-inception return (KI-302, KI-322). SB-59 and SB-60, case `matching-probe`: a mutual fund under one year old (the owner's answer of 28 Nov 2026, "Absolute, and say so") shows the absolute return worked from the data's annualised figure over the days from its inception to the day its block is priced to, in each list from its own block (Regular, priced to 2 Nov 2026: 1.38% over 76 days for 6.80% annualised; Direct, priced to 30 Oct 2026: 1.20% over 73 days for 6.14%); the live page shows the annualised figure with no flag. SB-61, cases `performance-probe`, `sample-with-irr` and `sample-base-only`: a SIF shows a dash with its reason at every age in the new build, because the SIF data does not state whether its figure is annualised; that dash is the Moderator's interim default of 28 Nov 2026, not the owner's ruling (KI-322) |
| SB-62 | case `sample-with-irr`: a fund held by two clients contributes at the one XIRR its line prints, where the live page adds the holdings up (CR-0072); both return 14.00%, and the figures differ in the ninth decimal |
| SB-04 to SB-07 | cases `syn-standard-irr-variant` and `covered-irr-variant` (the holdings with transactions hold over 90% of the value, so the totals have an XIRR; SB-06 only there): the IRR file writes a client with a salutation. The live page joins it as a name variant (KI-032 fix), and the new build keys clients by their exact label (D9, kept by MOD-04 on 26 Nov 2026). So that client's holding XIRRs (SB-04), its client XIRR (SB-05), the family XIRR (SB-06; the new build leaves the IRR-only label out, OD-4) and the contributions (SB-07) differ. Class `accepted-difference` (owner-accepted difference; reviewed at M15): the owner decided on 26 Nov 2026 that the new build joins on exact names only, with a transactions template that carries them |

SB-03 (a client without flows borrowing another client's flows through the old fuzzy name join) was retired with the
KI-032 fix: the live page no longer joins Sample Client C to another Sample Client, and the probe book agrees.

## Expected on a real file (decided differences that no synthetic case covers yet)

On a real book, these show up as differences and may be unclassified until a fixture and a narrow `SB-nn` entry are added.
They are decided behaviour, not defects:
- **IRR-only clients:** in the IRR file but not the base file. The live page counts them in the family XIRR; the new build
  leaves them out and lists them (OD-4).
- **Invalid benchmark:** an instrument whose benchmark gives no rate leaves both the fund and benchmark sides in the new
  build, and stays in the live page (D14). **Kit limitation, not a new-build defect:** when such a holding's
  contribution line joins other holdings, the kit cannot read the holding's own XIRR (the new build does compute it,
  scope.ts step 6) and shows it as missing on the new side.
- **Benchmark-only series:** the live page's family and client benchmark XIRRs use every benchmark row (KI-048).
- **Client names:** the live page joins an IRR client by its exact name or by an unambiguous variant (a salutation,
  initials, a middle name: KI-032); the new build uses the exact label only (D9). The synthetic case is SB-04 to SB-07;
  on a real file such a client shows the same differences, unclassified until a narrow entry names that fixture.
- **Matching differences** beyond the probe book's ten (the matching-corrections ledger measures thousands): each needs a
  narrow entry with its class, as SB-08 to SB-17. Fund ISINs match only once `data/identifiers/amfi-isin.json` arrives
  (December refresh); until then only listed shares match by ISIN.
- **The all-negative guard of contributors** (E-29).

Read the matrix row and the ledger reference of each difference before calling it a defect.

## Files

| File | What it does |
|---|---|
| `shape.ts` | The common shape both sides are projected into. |
| `legacy.ts` | The live page's engine. |
| `next.ts` | The new build's modules (the wired matcher `resolveHoldings`). |
| `compare.ts` | The comparison, the matrix tags and the ledger match. |
| `report.ts` | Writes report.json and report.html. |
| `run.ts` | The command, the synthetic cases, the probe book (two distributors, a share, an FD, an NCD, a client without flows), the matching probe book (fund names with a known answer, an owner alias, two shares, one with an ISIN column, a REIT, an unlisted share and three performance probes), the performance probe book (AIF, SIF, Dividend Yield, Contra, Value) and the client-name variant case. |
| `side-by-side.test.ts` | The test. |
