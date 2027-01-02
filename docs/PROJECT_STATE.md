# Project state

**Last updated:** 30 Dec 2026 (PRs #284 to #310, main `88af98b7`; before them 23 Dec 2026, PRs #267 to #283; the rest as at
16 Dec 2026, records round 27, registers-27; PRs #265, #266 and #261).

- **Merged on 28 to 30 Dec 2026 (times IST):** the client-ready deck of the new dashboard, CR-0048 to CR-0059 and CR-0062, and one
  change of both dashboards, CR-0056.

  | PR | Merged | Main | What | Current page (`index.html`) |
  |---|---|---|---|---|
  | #304 | 28 Dec 19:02 | `992e97d8` | CR-0048: the four CIO detail slides drawn again (C-46 to C-49) | unchanged |
  | #305 | 28 Dec 22:26 | `81f38afe` | CR-0049, CR-0053: text pages that use their page; where the money of an exit goes | unchanged |
  | #307 | 29 Dec 05:20 | `f3f1cc31` | CR-0057: the owner's deck points of 28 Dec joined into one deck, with CR-0050, CR-0051, CR-0052, CR-0054 and CR-0055 | unchanged |
  | #306 | 29 Dec 12:28 | `1d081ed2` | CR-0056: the XIRR of every fund when only the base file is uploaded, both dashboards | 15,964,843 bytes, MD5 `6e3f2d2e4b9bb6835962e9817fbc9051` |
  | #308 | 29 Dec 15:04 | `c3c359fe` | CR-0058: follow-ups to the joined deck | unchanged |
  | #309 | 30 Dec 00:54 | `1e78da04` | CR-0059: what the deck says after a plan | unchanged |
  | #310 | 30 Dec 05:30 | `88af98b7` | CR-0062: a logo page, the logo on the section pages, and tables that share a slide | unchanged |

- **Merged on 24 to 28 Dec 2026 (times IST; details in CHANGELOG):** 24 Dec: #284 records to 23 Dec (15:25, `460275e1`), #285 the test suite
  in CI as six jobs (18:42, `352eabec`). 25 Dec: #286 CR-0028 (02:34, `39657d02`), #287 the cost ceiling rule, KI-555 (04:08, `9892c9cf`), #288 CR-0033 (19:30,
  `28ecd9a7`). 26 Dec: #289 CR-0034 (03:13, `63b723c7`), #290 CR-0035 (15:03, `7dd01c71`), #291 CR-0037 (18:49, `9a90ecfa`), #292 CR-0038 (21:32,
  `feb5b168`). 27 Dec: #293 CR-0036 (04:54, `c2a2d665`), #294 CR-0039 (06:44, `2a0e2939`), #295 CR-0042 (08:33, `5ffadab0`), #296 CR-0040 (18:14,
  `d95c44eb`), #297 CR-0041 (21:54, `ff544ad5`). 28 Dec: #298 CR-0044 (00:57, `f6eef73a`), #299 CR-0043 (03:18, `2afa1139`), #300 and #301 CR-0045
  (06:03, `1aa6687d`; 08:00, `be8f9a49`), #302 CR-0046 (12:48, `5360630e`), #303 CR-0047 (15:16, `f78edef7`). The current page changed with #286 to #289, #293,
  #296, #298 and #302; after #302 it was 15,950,370 bytes, MD5 `389d4a2554f9d9e2939e98193bb07fb1`.
- **Published on 23 Dec 2026, on the owner's word for each (times IST):**

  | PR | Merged | Main | What | Current page (`index.html`) | `/next/` |
  |---|---|---|---|---|---|
  | #281 | 11:52 | `6234b7c` | CR-0020 stages 2 and 3 (eight further CIO pages, new dashboard) and part B (CIO pages 1 and 2 on the current dashboard); CR-0022 (the logos, both); CR-0025 (three IPS model profiles, new dashboard); CR-0027 (the IPS allocation rows on market value, with the owner's arbitrage rulings of 22 Dec 2026, both) | 15,865,107 bytes, MD5 `F4B66A0563DCA6E83C375FE050C5431F` | 16,980,738 bytes, SHA-256 `53d11311ac7bfcf10aaab89167334b4b15247c17622b9f01cca067d3b958b9f2` |
  | #282 | 12:39 | `ca3efe9` | CR-0020 follow-ups (W-247: amounts beside a limit, KI-539; the Single Scheme row's subject, KI-544) and the current deck's package health (W-248, KI-150) | 15,870,478 bytes, MD5 `E1F31C84F471B01997191C73D1AF38F3` | 16,985,835 bytes, SHA-256 `485853088d798e72899cb05e052eff959b015987ecc5235128e1f8800945b124` |
  | #283 | 19:16 | `0d8bef7` | CR-0029 (the IPS cost row against its ceiling, one rule on both, KI-546) | 15,872,275 bytes, MD5 `DF9D2CEC6ED46AAC0A7534B31C10438A` | 16,987,010 bytes, SHA-256 `9d018631ccf62bebffe69125a507acb9c83f8fbeb4b95fb492fbc88afafe321d` |

  After each merge both pages were read back equal to the tested files. Open follow-ups: KI-541, KI-542, KI-554, KI-561, KI-563,
  KI-564; KI-555 (W-256) and KI-550 (W-257, CR-0033) are fixed and merged, 25 Dec 2026 (PR #287, PR #288); KI-545 and KI-562
  (W-258, CR-0034) are fixed and merged, 26 Dec 2026 (PR #289). CR-0036, the figure corrections of the owner's brief of 26 Dec
  2026 (W-260), is merged (PR #293): KI-353 closes with it; the state of KI-565 to KI-574 is in KNOWN_ISSUES.
  CR-0040, the debt look-through's ratings and issuers on both dashboards (W-264), is merged (PR #296): KI-129, KI-542 and KI-576 close
  with it, KI-577 and KI-578 by the owner's rulings of 27 Dec 2026.
  CR-0044, the owner's two rulings of 27 Dec 2026 on index funds (W-268), is merged (PR #298): KI-575 closes with it.
  CR-0046, the follow-ups on debt on both dashboards (W-270), is merged (PR #302): KI-585 and KI-587 to KI-589 close with it.
  CR-0056, the XIRR of a fund on several base-file rows on both dashboards (W-282), is merged (PR #306): KI-005 closes in part.
  CR-0080, each holding's XIRR from its own transactions on the current dashboard (W-310), is in review: KI-593 and KI-595 close with it, KI-594
  there; KI-596 is open. Its part on the new dashboard (W-326) is in review: KI-594 closes with it.
  CR-0089, the XIRR of one distributor's view on the new dashboard (W-341), is in review: a calculation, for the financial review; KI-600 closes with it.
  CR-0087, five sentences and notes of the new dashboard (W-328), is in review; no figure moves.
  CR-0074, the units of a purchase without a price on the new dashboard (W-331), is in review: a calculation, for the financial review and the owner's yes; KI-601 is open.
- **Published on 21 Dec 2026:** PR #278 (`feat/live-batch-3`, main `3904cfe`): CR-0023 (the current dashboard's look-through
  from a record of the holding's own scheme) and CR-0024 (the IPS single-scheme row, both dashboards); the page's MD5
  `CAE808D0191324B7988F5A180114E5A4`. PR #279 (`fix/cr0026-direct-own-name`, main `8b79d4c`): CR-0026, the new dashboard's
  Direct row of the holding's own name; the page unchanged. PR #280 (`release/cio-pages-r7`, main `c5875a1`): CR-0020, CIO
  observation pages 1 and 2 on the new dashboard; the page unchanged.
- **Published on 21 Dec 2026, earlier the same day:** PR #277 (main `4843b0b`): CR-0021 (fund names and index numbers, both
  dashboards); the page's MD5 `915A9B7A94DC684942D9D2D8BF1FDA9A`. Open follow-ups of CR-0023: KI-533 and KI-536.
- **Merged 16 to 18 Dec 2026 (times IST; pull request titles in short, details in CHANGELOG):** 16 Dec: #267 records round 27 (13:20,
  `39b91d0`), #268 the refresh skill and the benchmark collation tool (13:21, `44d2230`), #269 mutual fund labels and the approved
  disclaimer on the deck (15:22, `e5904ba`), #270 a name that gives no plan never takes the Direct plan's flows, KI-519 (15:55,
  `275c91c`). 17 Dec: #271 CR-0017, current page (12:48, `4c4b6b8`), #272 Market updates, the Portfolio Quants slide and the debt
  averages, new dashboard (13:41, `22b4857`), #273 the performance refresh of 15 Dec 2026 and CR-0018 (15:34, `4478443`), #274 the
  IPS, MF Analysis, Rebalancing, Current vs Sample, AI Analyst, Taxation and Cost sections of the new dashboard (19:26, `d683658`).
  18 Dec: #275 the same figures, slides and inputs as the current page, new dashboard (11:15, `2c2da94`), #276 CR-0019, both
  dashboards (17:33, `6d0d97d`; the page 14,811,562 bytes, MD5 `C622D5973E3AD2152FD555CEEBF28CD8`).

- **November 2026 data refresh (15 Dec 2026):** live with PR #257 (merged 15 Dec 16:42, main `6bcf80b`): performance, SIF, look-through, risk ratios and expense
  ratios as on 30 Nov 2026 on the live page and on `/next/`. The expense ratios on base terms for both plans are live with
  PR #258 (merged 15 Dec 17:39, main `d72117c`). The updated SIF file (regular plans) is live with PR #259 (merged 15 Dec 19:19, main `7c4e30c`);
  the live page is then 16,578,116 bytes, MD5 `60d7130f7075f16a8f4ea72473633c7c`, and `/next/` 12,763,007 bytes, SHA-256
  `76c6ad59ab028b6078c6b5c1e6d686f7690af2d0c75fe75202b26d9988741d8f`. The SIF Direct plans (CR-0016) are live with PR #261
  (merged 16 Dec 11:15 on the owner's "publish", main `4c0646a`): the live page is 16,591,426 bytes, MD5 `aebf54d39db4c43cf293559eee676bb7`,
  SHA-256 `0c5dfbdedeecc06720ad3172bb20be68aee5692645d631ff595e2688c098e9cf`, and `/next/` 12,790,561 bytes, SHA-256
  `7fa7f2a331f913bb6db22ae416769af548e4f7426c7faab008e05dd23ecf723f`, both read back after the merge. Log: docs/refresh-log/2026-11.md, sections 8 to 12.

- **Records (16 Dec 2026, registers-27, docs only):** PRs #265, #266 and #261 below, and the Moderator's decisions D192 to D194 under the delegation of 10 Dec 2026 (D193 corrects part of D189). The live page changed only with PR #261.

  | PR | Merged (IST) | Merge | What | Live page | `/next/` |
  |---|---|---|---|---|---|
  | #265 | 15 Dec 23:54 | `9e71f7a` | records round 26 (documents only) | unchanged | unchanged: 12,766,710 bytes |
  | #266 | 16 Dec 02:16 | `f5b6406` | deck: plainer words on the client slides | unchanged | changed: 12,777,655 bytes |
  | #261 | 16 Dec 11:15 | `4c0646a` | CR-0016: SIF Direct plans in the Direct view | changed: 16,591,426 bytes | changed: 12,790,561 bytes |

- **Next (16 Dec 2026):** the monthly-refresh runbook's November lessons, KI-519 (decide before the release), the Portfolio Quants slide, the proofs still to do; the release stays the owner's (question 86).

- **Records (15 Dec 2026, registers-26, docs only):** PRs #260, #262, #263 and #264 below (15 Dec 2026), the Moderator's decisions D178 to D191 under the delegation of 10 Dec 2026 (D183 overturns parts of D179 and D181; D185 replaces D178 and part of D182), and the owner's row on the updated SIF files (the Direct file now has its place in CR-0016, in review as PR #261). Main at the time of the last of these pull requests `85ac478`; `/next/` after it 12,766,710 bytes, SHA-256 `0b5af8b63897711af6ffa6c000740cb667480ce2137d7e7348d4283c4e364519` (it was 12,763,007 bytes at registers-25). The live page is unchanged by all four: 16,578,116 bytes. Merge times are those of the merge commits (IST).

  | PR | Merged (IST) | Merge | What | `/next/` |
  |---|---|---|---|---|
  | #260 | 15 Dec 20:32 | `56bce6c` | records round 25 (documents only) | unchanged: 12,763,007 bytes |
  | #262 | 15 Dec 21:26 | `38d00aa` | returns: the contribution clause prints only where a contribution exists | changed: 12,763,461 bytes |
  | #263 | 15 Dec 21:51 | `b9e9609` | deck and returns: three sentences that name their cause or their count | changed: 12,765,781 bytes |
  | #264 | 15 Dec 23:15 | `85ac478` | totals: no percent of a market value at or below zero in the last places | changed: 12,766,710 bytes |

- **Not merged at registers-26, merged since:** CR-0016 (PR #261) and the plainer slide words (D189, D191; PR #266).
- **Release blockers:** KI-487 (engine text on client slides) is CLOSED on a reading of 73 invented books (189 decks, about 2,000 slides, none breaking D102), with three exemptions named in its row; the disclaimer text is still to come from the owner (Q-07) before any client deck. KI-507 is CLOSED by PR #264 (a pie slice above 100% beside a negative class stays open as a new row, KI-517). OPEN: the reading of the mutual fund book's product labels (KI-513), the Portfolio Quants slide (KI-374), and a new P2 row, KI-519: a holding whose name gives no plan takes the Direct plan's flows when no other plan of that scheme is in the files (decide before the release). KI-512 is lowered to P3 (D190).
- **Closed or noted:** KI-487 and KI-507 closed; KI-500 (the C-09 and C-10 part built) and KI-516 (PRs #262 and #263) updated; KI-512 lowered; new rows KI-517 to KI-520.

- **Records (15 Dec 2026, registers-25, docs only):** PRs #237 to #256 below (13 Dec 2026), the Moderator's decisions D133 to D177 under the delegation of 10 Dec 2026 (D165 is recorded privately), and the owner's instructions of 14 and 15 Dec 2026 for the November refresh as they stand in the refresh log. Main at the time of the last of these pull requests `5ee20b1`; `/next/` after it 12,733,055 bytes, SHA-256
  `b73c64baa93c89bfd6f9035b1c047dfc0c1060219beb5d42c792d56abab5fef9` (it was 12,658,880 bytes at registers-24); these pull requests changed no data and not `index.html`, so the live page was unchanged by them (16,545,749 bytes, MD5 `4ec2ad593398926d30ef18ef73f03afc`, before the data refresh above). On the preview now, plus: the worksheet's second screen, where redeemed money goes and a fund picker for a New Addition (PR #238); one mutual fund book for the fund-house figures and the return coverage (PR #240); the SWOT slide without engine text (PR #241); one date for the return data everywhere (PR #242); a guard so that two different funds never share one set of transactions, with an exactly equal name always joining and a true note for a holding whose flows are under a similar name (PRs #243, #247, #252); no percent, contribution or role of a total at or below zero, and a total whose parts cancel exactly read as zero (PRs #244, #248, #256); a Direct-plan holding read at, and shown on its own row at, its own plan's figures, and two plans of one scheme never a pair (PRs #246, #249, #251); no working mark, owner or decision reference, no pointer to the review screen and one voice on the client slides (PRs #245, #250, #254); the Portfolio Quants block on the analyst's screen (PR #255; the slide is not built). Merge times are those of the merge commits (IST).

  | PR | Merged (IST) | Merge | What | `/next/` |
  |---|---|---|---|---|
  | #237 | 13 Dec 01:16 | `ae3da17` | records round 24, second part (documents only) | unchanged: 12,658,880 bytes |
  | #238 | 13 Dec 02:07 | `ab22118` | worksheet: the screen, part 2 (where redeemed money goes, the New Addition row, the fund picker) | changed: 12,685,493 bytes |
  | #239 | 13 Dec 02:32 | `c4b088b` | tests: the fund-list memoisation test no longer depends on a 1 ms limit (tests only) | unchanged: 12,685,493 bytes |
  | #240 | 13 Dec 03:01 | `7fe7f68` | returns: one mutual fund book for the fund-house figures and the return coverage | changed: 12,686,130 bytes |
  | #241 | 13 Dec 07:06 | `f91a132` | client deck: the SWOT slide no longer prints the engine's own text | changed: 12,688,185 bytes |
  | #242 | 13 Dec 07:27 | `7d12985` | returns: one date for the return data on every screen, slide and sheet | changed: 12,687,518 bytes |
  | #243 | 13 Dec 07:49 | `239351b` | returns: two different funds never share one set of transactions (the guarded join) | changed: 12,692,777 bytes |
  | #244 | 13 Dec 08:09 | `91ebbc4` | allocation: no percent of a total below zero | changed: 12,693,889 bytes |
  | #245 | 13 Dec 08:28 | `5a04a48` | client deck: no working mark, owner or decision reference on a slide or its notes | changed: 12,698,553 bytes |
  | #246 | 13 Dec 08:47 | `9301dd6` | returns: a Direct-plan holding is read at its own plan's figures | changed: 12,701,413 bytes |
  | #247 | 13 Dec 09:03 | `9f3e1b0` | returns: an exactly equal name always joins | changed: 12,701,330 bytes |
  | #248 | 13 Dec 09:58 | `168ada7` | returns: no share, contribution or role of a total at or below zero | changed: 12,702,760 bytes |
  | #249 | 13 Dec 10:38 | `cb04820` | performance: a Direct-plan holding on its own row at its own plan's figures | changed: 12,705,139 bytes |
  | #250 | 13 Dec 13:06 | `18f6e59` | deck: no pointer to the review screen on a client slide | changed: 12,709,693 bytes |
  | #251 | 13 Dec 13:39 | `fc000ac` | fund quality: two plans of one scheme are never a pair | changed: 12,710,500 bytes |
  | #252 | 13 Dec 14:04 | `5701d7f` | returns: a true note for a holding whose flows are under a similar name | changed: 12,718,229 bytes |
  | #253 | 13 Dec 14:24 | `d705f35` | tests: the overlap slide's timing test no longer depends on machine load (tests only) | unchanged: 12,718,229 bytes |
  | #254 | 13 Dec 15:32 | `3e654a3` | deck: one voice on the client slides | changed: 12,719,844 bytes |
  | #255 | 13 Dec 15:54 | `ebe7ec2` | screen: the Portfolio Quants block in section 5 | changed: 12,730,471 bytes |
  | #256 | 13 Dec 16:41 | `5ee20b1` | totals: a total whose parts cancel exactly is zero | changed: 12,733,055 bytes |

- **The owner's instructions of 14 and 15 Dec 2026** for the November refresh (eleven rows, in his own words, in the decision log section 2.4; the refresh log, section 0, holds them in the same words): the November analytics and risk-ratio files, the three monitors, the 40 funds carried at 31 Oct, the collated benchmark files, the expense-ratio files (twice), the Direct SIF file, the updated SIF files, and his three "publish" (PRs #257, #258 and #259).
- **The Moderator's decisions under the delegation** (decision log section 2.6; the owner can overturn each): D133 to D177, each with its built status (D165 is recorded privately). The row of D175 records the owner's own instruction, not a decision of the Moderator; D174 was overturned by it.
- **Release blockers:** KI-504 (the join of IRR flows to holdings: the guard is built for the new build, PR #243, with PRs #247 and #252), KI-505 (the book check, PR #240) and KI-506 (the Direct-plan reading, PRs #246, #249 and #251) are CLOSED; OPEN: engine text on client slides (KI-487: the Review Snapshot, the Observations slide, the system sentences, the SWOT slide, the working marks, the pointers to the screen and the one voice are built, PRs #233, #236, #241, #245, #250 and #254; three decided sentences and a scan extension are queued), the reading of the mutual fund book's product labels (KI-513), the same-fund spellings the guard refuses (KI-512) and the Portfolio Quants slide (KI-374: the screen block is built, the slide is not).
- **Closed or noted:** KI-448 closed by PR #253; KI-504, KI-505 and KI-506 closed; KI-507 built in part; notes on KI-374, KI-458, KI-487, KI-495, KI-499, KI-500 and KI-512; new rows KI-513 to KI-516. The parity matrix rows U-35, U-70, E-56, E-71, E-114 and E-132 carry a note; no status moves.
- **Next:** the contribution clause and the three decided sentences (queued), the Portfolio Quants slide (part two, after the screen's follow-ups), the same-fund spellings the guard refuses (KI-512), the worksheet's remaining "as live" pieces and its views after the plan, the proofs still to do; the release stays the owner's (question 86).

- **Records (13 Dec 2026, registers-24, docs only):** PRs #233 to #236 below, the owner's rulings 33 and 34, the Moderator's decisions D122 to D132 under the delegation of 10 Dec 2026, and the change to the live page's join of IRR-file transactions to holdings being prepared (CR-0015, TA-28; prepared, NOT published). Main `f095281`; `/next/` 12,658,880 bytes, SHA-256
  `24e5038463530033a03f298307faa8c2776ab06efbc920a85cb09883589c8a30` (it was 12,648,643 bytes at registers-23); the live page is unchanged (16,545,749 bytes, MD5 `4ec2ad593398926d30ef18ef73f03afc`). On the preview now, plus: the Review Snapshot and the Observations slide print no engine key, no status in capitals, no rule id and no composer reason (PR #233); plain sentences on the Performance, Overlap and Contributors slides, with the reconcile note and the zero-flows line off the deck (PR #236); proof tests that client and adviser scopes add up to the family (PR #235; tests only). Merge times are those of the merge commits (IST).

  | PR | Merged (IST) | Merge | What | `/next/` |
  |---|---|---|---|---|
  | #233 | 12 Dec 23:29 | `0786118` | client deck: no engine text on the Review Snapshot and Observations slides | changed: 12,657,800 bytes |
  | #234 | 12 Dec 23:43 | `e343bf2` | records round 23 (documents only) | unchanged: 12,657,800 bytes |
  | #235 | 13 Dec 00:11 | `8752ee9` | tests: client and adviser scopes add up to the family; titles and file names carry the scope (tests only) | unchanged: 12,657,800 bytes |
  | #236 | 13 Dec 00:48 | `f095281` | client deck: plain sentences on the Performance, Overlap and Contributors slides | changed: 12,658,880 bytes |

- **The owner's rulings:** 33 (12 Dec 2026: "Yes, prepare it", preparing a fix for the live dashboard's XIRR join only) and 34 (13 Dec 2026: "Build reduced slide", the Portfolio Quants slide in the first release in a reduced form), each as an owner row in his own words in the decision log (section 2.4).
- **The Moderator's decisions under the delegation** (decision log section 2.6; the owner can overturn each): D122 to D132 (eleven), each with its built status.
- **Release blockers:** OPEN: engine text on client slides (KI-487: first piece merged, PR #233; the system sentences are built, PR #236; the SWOT slide, the working marks and the wording points are queued or in build), the join of IRR flows to holdings (KI-504; the guarded join for the new build is built and under review, not merged: no pull request for it is open at this base) and the two books of the mutual fund book (KI-505) and the Direct-plan reading (KI-506).
- **New rows** KI-505 to KI-512; notes on KI-487, KI-495, KI-499, KI-500, KI-374, KI-386; KI-504 updated.
- **Next:** the guarded join in the new build (KI-504) and the prepared change to the live page's join (CR-0015), the book check, the Direct-plan reading, no percent of a negative total (KI-507), the wording pieces, the worksheet's second screen, the reduced Portfolio Quants slide (ruling 34, D131), the proofs still to do; the release stays the owner's (question 86).

- **Records (12 Dec 2026, registers-23, docs only):** PRs #214 to #232 below, the owner's rulings 29 to 32 (11 and 12 Dec 2026) and his instructions of 12 Dec 2026, and the
  Moderator's decisions D60 to D121 under the owner's delegation of 10 Dec 2026. Main `0ada4a9`; `/next/` 12,648,643 bytes, SHA-256
  `935f8c20c1349404b50926921099abe6b6fd25c0435973cb27f5752f7920f3be` (it was 12,550,031 bytes at registers-22); the live page is unchanged by these PRs
  (16,545,749 bytes, MD5 `4ec2ad593398926d30ef18ef73f03afc`). On the preview now, as before, plus: the Review Snapshot's shortened list giving the other rows their room back
  (PR #214), a title slide that says the scope (PR #215), allocation slides that never refuse a deck (PR #218), performance slides with no lone benchmark row, no
  table of headers only and the notes in the body of a table-less slide (PRs #219, #223, #232), neutral lines for silent families and the share of the 10 largest
  companies on the Review Snapshot (PRs #221, #229), a Contributors slide whose note no longer takes the table's room and keeps its caveat (PRs #224, #227, #230),
  and the first screen of the manual worksheet, section 6 (PR #231; its calculation, store and fund list are in PRs #220, #222, #225, #228 and are reached through that
  screen). Three pieces add tests only or a workflow line (PRs #216, #217, #226; #216 is the CI limit). Merge times are those of the merge commits (IST).

  | PR | Merged (IST) | Merge | What | `/next/` |
  |---|---|---|---|---|
  | #214 | 11 Dec 15:36 | `d7870a2` | Review Snapshot: a shortened fund list no longer costs another finding its sentences | changed: 12,550,520 bytes |
  | #215 | 11 Dec 16:43 | `5b2fa12` | deck: the title slide and the file's title say the scope | changed: 12,553,784 bytes |
  | #216 | 12 Dec 13:43 | `38da594` | CI: the test job gets 30 minutes instead of 15 | unchanged: 12,553,784 bytes |
  | #217 | 12 Dec 14:23 | `ec37016` | tests: privacy scan of decks made for one client or one adviser (tests only) | unchanged: 12,553,784 bytes |
  | #218 | 12 Dec 15:13 | `35ad4cf` | allocation slides: no refused deck, a count when names cannot fit, C-10 under AC-20 | changed: 12,555,181 bytes |
  | #219 | 12 Dec 16:04 | `63e0430` | performance: a group with no fund to show still footnotes its benchmark reasons | changed (same size): 12,555,181 bytes |
  | #220 | 12 Dec 16:36 | `0a6a5b0` | worksheet: the plan model and the pure engine that applies it | unchanged: 12,555,181 bytes |
  | #221 | 12 Dec 16:51 | `31c8e0b` | Review Snapshot: overlap share and neutral lines for silent families | changed: 12,558,411 bytes |
  | #222 | 12 Dec 17:46 | `ed37d39` | worksheet: the plan in the store | changed: 12,564,650 bytes |
  | #223 | 12 Dec 18:23 | `5a4da0f` | performance: no lone benchmark row, no empty table | changed: 12,564,842 bytes |
  | #224 | 12 Dec 18:50 | `55b4bf6` | Contributors slide: the base-file XIRR note no longer takes the table's room | changed: 12,566,589 bytes |
  | #225 | 12 Dec 19:08 | `9612ff1` | worksheet: the list of funds that can be added | unchanged: 12,566,589 bytes |
  | #226 | 12 Dec 20:00 | `85b08d4` | deck acceptance: recognised funds join the AC-20 family (tests only) | unchanged: 12,566,589 bytes |
  | #227 | 12 Dec 20:36 | `d4295f6` | Contributors slide: the caveat stays on the slide; largest holdings named first | changed: 12,568,755 bytes |
  | #228 | 12 Dec 21:07 | `513092b` | worksheet: corrections to the calculation and the store | changed: 12,603,736 bytes |
  | #229 | 12 Dec 21:26 | `7a449f2` | Review Snapshot: the share of the 10 largest companies | changed: 12,604,914 bytes |
  | #230 | 12 Dec 21:43 | `b8a2036` | Contributors slide: the note gives the count when a name does not fit | changed: 12,605,100 bytes |
  | #231 | 12 Dec 22:02 | `9f06b7e` | worksheet: the screen, part 1 (section 6) | changed: 12,646,766 bytes |
  | #232 | 12 Dec 22:56 | `0ada4a9` | Performance slide: a page with no table says why in its body | changed: 12,648,643 bytes |

- **The owner's rulings:** 29 and 30 (11 Dec 2026) and 31 and 32 (12 Dec 2026), each as an owner row in his own words in the decision log (section 2.4); and two
  instructions of 12 Dec 2026 ("Keep coding; ...", "Yes, raise it"). None changes what an existing screen, slide or sheet shows.
- **The Moderator's decisions under the delegation** (decision log section 2.6; the owner can overturn each): D60 to D121 (sixty-two), each with its built status.
- **Release blockers** (known issues KI-487 to KI-492 and KI-504): closed on the preview by PRs #223, #224, #227, #230 and #232; OPEN: engine text on client slides (KI-487;
  its first piece is in build, not merged) and the join of IRR flows to holdings (KI-504; D121: a guarded join, under an independent ticket check).
- **Closed or narrowed by these PRs:** KI-480 (PR #219) closed; notes on KI-384, KI-386, KI-442, KI-453 to KI-455, KI-458, KI-474 to KI-476. New rows KI-487 to KI-504.
- **Matrix and regression plan:** 14 matrix rows and two rows of the regression plan (AC-11, AC-20) brought up to date after a check of the code and the test headers (the performance, Contributors, title and allocation rows, AC-11 and AC-20; the row U-35, the worksheet, moves to "in progress"); none at parity. The worksheet's after-plan rows stay "not started" because no test header names them.
- **Next on the new build (after PR #232):** engine text off the client slides (KI-487: the Review Snapshot and the Observations helpers first, then the SWOT slide,
  then the working marks, the analytics notes and the remaining wording points); the worksheet's second screen (where redeemed money goes, the fund picker for a
  New Addition), a small store follow-up, a warning under section 1's file slot, the "as live" parity piece, the views after the plan, the slides, the sheet and the
  mode piece (ruling 32); the guarded join of IRR flows to holdings (KI-504, D121); the allocation follow-up for a negative total on the screen (KI-500); the remaining Review Only pieces and proofs; a PowerPoint and Excel
  check of the synthetic decks and workbook (question 85); the release itself stays the owner's (question 86).

- **Records (11 Dec 2026, registers-22, docs only):** PRs #205 to #212 below and the Moderator's decisions D50 to D59 under the owner's delegation of
  10 Dec 2026; no new owner ruling. Main `5061a7c`; `/next/` 12,550,031 bytes, SHA-256
  `15ccfecfbabd6401ca1ff7ba75a927d860982fc6e5db28178534f22b6d27fde1` (it was 12,520,232 bytes at registers-21); the live page is unchanged by these PRs
  (16,545,749 bytes, MD5 `4ec2ad593398926d30ef18ef73f03afc`). On the preview now, as before, plus: the Client Allocation and Distributor Allocation
  slides, family scope only (PRs #206, #208); the Review Snapshot's shortened fund list (PR #207, the owner's ruling 23); a client's or adviser's
  workbook with a scoped Portfolio Overview and true scope wordings (PR #209); the deck's file properties naming the review mode (PR #212). Two
  proof pieces add tests only (PRs #210, #211). Merge times are those of the merge commits (IST).

  | PR | Merged (IST) | Merge | What | `/next/` |
  |---|---|---|---|---|
  | #205 | 11 Dec 10:40 | `d5e82f3` | records round 21 (registers-21) | unchanged: 12,520,232 bytes |
  | #206 | 11 Dec 11:00 | `b82368b` | deck: the Client Allocation slide (family scope only) | changed: 12,537,839 bytes |
  | #207 | 11 Dec 12:35 | `523c445` | Review Snapshot: a long lagging-funds list prints as many names as fit, then the count of the others | changed: 12,542,525 bytes |
  | #208 | 11 Dec 13:22 | `fb8173d` | deck: the Distributor Allocation slide (family scope only) | changed: 12,544,843 bytes |
  | #209 | 11 Dec 13:39 | `ea539b4` | workbook: scope wordings made true; a Portfolio Overview for a client's or adviser's workbook | changed: 12,548,933 bytes |
  | #210 | 11 Dec 13:58 | `5bbbd3e` | proof: the page's sections and navigation (tests only) | unchanged: 12,548,933 bytes |
  | #211 | 11 Dec 14:16 | `b1dec16` | proof: missing benchmarks, the monitor upload and the Screener data pack (tests only; seven gaps pinned) | unchanged: 12,548,933 bytes |
  | #212 | 11 Dec 14:34 | `5061a7c` | deck: the file's properties name the review mode (nothing visible changes) | changed: 12,550,031 bytes |

- **The owner's rulings:** none new on 11 Dec 2026. His ruling 23 of 10 Dec 2026, "Shorten the list (Recommended)", is now built (PR #207).
- **The Moderator's decisions under the delegation** (decision log section 2.6; the owner can overturn each): D50 and D51 built by PR #209; D52 and
  D57 (the room a shortened list takes) in build, not merged; D53 (the allocation slides' "Chart not drawn." box) queued; D54, D55 and D58 (the
  deck's title property and the title slide at a scope) in build, not merged; D56 and D59 queued with the wording piece. D7, D11, D12, D20 to D22,
  D36 and D47 to D49 now name the PR that built them.
- **Closed or narrowed by these PRs:** KI-423 (PR #212), KI-440 (PR #207), KI-467 and KI-468 (PR #209) closed; notes on KI-384, KI-386, KI-449,
  KI-457, KI-458 and KI-471. New rows KI-474 to KI-486 (KI-480 to KI-486 are the seven gaps PR #211 pins). Open questions: 87 added (which funds a
  shortened list names first); 83 (an adviser's deck too) and 85 (both allocation slides; no repair prompt with the mode property) updated.
- **Matrix:** 14 rows moved to "in progress" after a check of the code and of the test headers (the allocation slides, the Review Snapshot, the
  mode, the navigation and the Screener link, AC-11, AC-15, AC-16, E-139); none at parity. The sections proven only by a local browser script stay
  "not started". The observation rules, SWOT and the fund-house sheet stay
  "not started" in the matrix because no test header names their rows (the document's traceability rule).
- **Next on the new build (11 Dec 2026, after PR #212):** the shortened list's room correction (D52, D57; KI-474); the title slide's scope line and
  the deck's title property (D54, D55, D58; KI-455); the allocation follow-ups (D53; KI-475); the working marks and one wording for "section 3"
  and the scope (D56, D59; KI-442, KI-453); the deck following the scope (KI-386); a PowerPoint check of the allocation slides before their
  release (question 85); the release itself stays the owner's (question 86).

- **Records (11 Dec 2026, registers-21, docs only):** PRs #188 to #204 below, the owner's rulings 22 to 28 of 10 Dec 2026, his delegation of the same
  evening and the Moderator's decisions under it; main `50fcb7e`; `/next/` 12,520,232 bytes, SHA-256
  `d5a0292be2b532f61492145ded34375d574e24b5cad1501736b0b45a76a1a440` (it was 12,476,466 bytes at registers-20); the live page is unchanged by these PRs
  (16,545,749 bytes, as recorded below). On the preview now, as before, plus: Review Only without DIV-03's consolidating sentence and PERF-07's
  smaller-cheques clause and "comfortably" (PR #189); the workbook's mode row, dated equity rows and no "null" (PR #193), a Fund Houses sheet (PR #196)
  and sheets that follow the scope and the overlap choice (PRs #200, #203); the Review Snapshot cut only at whole parts, DIV-03's figures first and no
  working mark in its own text (PR #195); declared deck sizes and budgets (PR #197); PERF-07's evidence and PERF-06's "in line" band (PR #198); the
  Observations slide continuing long findings and edits (PRs #199, #204); a title slide after the cover (PR #201); a native bar chart no slide uses yet
  (PR #202). The monthly refresh now builds and checks the new dashboard too (PR #190). Merge times are those of the merge commits (IST).

  | PR | Merged (IST) | Merge | What | `/next/` |
  |---|---|---|---|---|
  | #188 | 10 Dec 20:00 | `788440a` | records round 20 (registers-20) | unchanged: 12,476,466 bytes |
  | #189 | 10 Dec 20:34 | `81ac4e5` | Review Only drops DIV-03's consolidating sentence and PERF-07's smaller-cheques clause and "comfortably" | changed: 12,476,410 bytes |
  | #190 | 10 Dec 20:48 | `a448021` | the monthly refresh covers the new dashboard (coverage check and procedure) | unchanged: 12,476,410 bytes |
  | #191 | 10 Dec 21:04 | `0c66762` | comments, test titles and tests after the week's reviews | changed (one comment): 12,476,459 bytes |
  | #192 | 10 Dec 21:22 | `3785422` | proof: AC-21, nothing private reaches the public repository (four gaps pinned) | unchanged: 12,476,459 bytes |
  | #193 | 10 Dec 22:05 | `ebf2da9` | workbook: the mode "Portfolio Review Only", "As On" dates, no "null" | changed: 12,477,344 bytes |
  | #194 | 10 Dec 22:19 | `6f2bd5c` | proof: hand-worked known answers for six engine rows (one gap pinned) | unchanged: 12,477,344 bytes |
  | #195 | 10 Dec 23:11 | `415107b` | Review Snapshot: a row cut only at whole parts and sentences; DIV-03 figures first; no working mark | changed: 12,481,295 bytes |
  | #196 | 10 Dec 23:57 | `7278189` | workbook: a Fund Houses sheet; Equity Analytics dates tied to their note | changed: 12,488,066 bytes |
  | #197 | 11 Dec 00:12 | `8475e60` | deck: declared text sizes and text-box budgets, no visual change | changed: 12,490,995 bytes |
  | #198 | 11 Dec 00:49 | `1bb1af3` | PERF-07 prints its evidence and uses PERF-06's "in line" band | changed: 12,492,398 bytes |
  | #199 | 11 Dec 01:04 | `6e0c5f4` | Observations slide: a long finding continues over slides | changed: 12,497,566 bytes |
  | #200 | 11 Dec 01:48 | `c1f1841` | workbook: a scope or overlap change makes a built workbook stale | changed: 12,497,873 bytes |
  | #201 | 11 Dec 02:04 | `82b094f` | deck: the title slide | changed: 12,501,913 bytes |
  | #202 | 11 Dec 03:08 | `18ac62d` | deck: a native 100% stacked bar chart (no slide uses it yet) | changed: 12,506,465 bytes |
  | #203 | 11 Dec 03:50 | `00b5c6f` | workbook: sheets, Read Me and file name follow the scope on screen | changed: 12,514,587 bytes |
  | #204 | 11 Dec 04:19 | `50fcb7e` | Observations slide: edited long text continues; a left-out finding is pointed to truthfully | changed: 12,520,232 bytes |

- **Owner's rulings 22 to 28 of 10 Dec 2026** (decision log section 2.4, his option labels exactly; the text shown with an option is the option's text):
  PERF-07 in Review Only, "Drop "comfortably" too (Recommended)" (PR #189); the long fund list on the Review Snapshot, "Shorten the list (Recommended)"
  (**not built yet**, in build); the working mark on deck rows, "Remove them now (Recommended)" (built for the Review Snapshot by PR #195; the rest of the
  deck queued); DIV-03, "Figures first for DIV-03 (Recommended)" (PR #195; his exception to ruling 21 (B)); the statement-date nudge, "Leave as is" (no
  work); the refresh, "Publish live anyway (Recommended)" and "Live only (Recommended)" (written into the procedure by PR #190).
- **His delegation of 10 Dec 2026** (his words: "the questions you asked right now are related to what should show on the screen you can take a call
  yourself as moderator we are trying to do what is possible and right for the client"). The Moderator's reading, not his words: what a screen, slide
  or sheet shows is decided by the Moderator and listed for him to overturn; the live page, the release, publishing a refresh, tax law and anything
  that sends data or spends money stay his. The decisions D1 to D49 are in the decision log, section 2.6 (D29, PERF-07's band, is a rule threshold:
  question 82; D23 was withdrawn because it would have changed his ruling on item 50 of 7 Dec 2026).
- **Closed or narrowed by these PRs:** KI-421, KI-422, KI-425 and KI-436 (PR #193), KI-424 (PR #196), KI-426 to KI-430 (PR #197), KI-437 (PR #190),
  KI-441 (PR #195), KI-447 (PR #189) closed; KI-423, KI-440 and KI-442 narrowed; notes on KI-386 (the workbook follows the scope; the deck does not
  yet), KI-404 and KI-448. New rows KI-449 to KI-473; new open questions 82 to 86.
- **Next on the new build (11 Dec 2026, after PR #204):** the shortened fund list (ruling 23, KI-440); the rest of ruling 24 and the internal reasons on
  the Review Snapshot (KI-442, KI-466, D37); the title slide's label and scope and the cover artwork (KI-455, question 17); the deck following the scope
  (KI-386); the allocation slides with a PowerPoint check first (KI-457, question 85); the workbook wordings and the scoped overview (D47, D48; KI-467,
  KI-468); the Review Snapshot tiles (D1 to D5); the gaps the proof pieces pin (KI-415 to KI-420, KI-459 to KI-463); the release itself stays the
  owner's (question 86).

- **Records (10 Dec 2026, registers-20, docs only):** PRs #179 to #187 below and the owner's rulings 13 to 17 and 19 to 21 of 10 Dec 2026; main
  `60eb4b0`; `/next/` 12,476,466 bytes, SHA-256 `fd6bb25d0ade8a661e1b2dcaca8a74fb902b4a693476c50be1a6969119df27ac` (it was 12,458,696
  bytes at registers-19); the live page is unchanged by these PRs (16,545,749 bytes, MD5 `4ec2ad593398926d30ef18ef73f03afc`, as recorded below). On
  the preview now, as before, plus: a Downloads button in the top bar with a Downloads panel on every section (PR #180); one sentence on how a
  hybrid fund is measured for overlap (PR #181); the refused-statement line in section 4 names the schemes (PR #182) and says "rows" (PR #185); PERF-06
  by the owner's rules, first with adjacent readings (PR #183), then behind on any two readings is a switch review, cards show ahead and level
  readings, and the Review Snapshot slide prints the sentence before the figures (PR #187); Review Only no longer prints CON-01's action sentence
  (PR #184); an undated client statement takes the base file's latest Valuation Date (PR #186). Merge times are those of the merge commits
  (IST); the table is in the order of merging.

  | PR | Merged (IST) | Merge | What | `/next/` |
  |---|---|---|---|---|
  | #179 | 10 Dec 15:59 | `e4d7fe8` | records round 19 (registers-19) | unchanged: 12,458,696 bytes |
  | #180 | 10 Dec 16:45 | `d341a1d` | the downloads and the deck picker move to a Downloads panel in the top bar | changed: 12,465,408 bytes |
  | #181 | 10 Dec 17:29 | `b70f9a8` | one merged sentence on how a hybrid fund is measured for overlap | changed: 12,465,263 bytes |
  | #182 | 10 Dec 17:43 | `d2ee876` | the refused-statement line in section 4 names the schemes | changed: 12,465,599 bytes |
  | #183 | 10 Dec 17:57 | `81f98b6` | PERF-06 by the owner's rule of 8 Dec (adjacent readings, monitoring, in line under 0.10 points) | changed: 12,467,902 bytes |
  | #184 | 10 Dec 18:16 | `7dc4e10` | Review Only drops CON-01's action sentence | changed: 12,468,158 bytes |
  | #185 | 10 Dec 18:29 | `dc5f2a0` | the refused line says "rows" | changed: 12,468,179 bytes |
  | #186 | 10 Dec 19:04 | `57687db` | an undated client statement takes the base file's latest Valuation Date | changed: 12,475,914 bytes |
  | #187 | 10 Dec 19:33 | `60eb4b0` | PERF-06: behind on any two readings is a switch review; cards show ahead and level readings; the snapshot slide prints the sentence first | changed: 12,476,466 bytes |

- **Owner's rulings 13 to 17 and 19 to 21 of 10 Dec 2026** (decision log section 2.4, his option labels exactly; a sentence shown with an option is the
  option's text and a description or reading is the Moderator's, labelled so): the undated statement's date, "Latest Valuation Date (Recommended)"
  (built by PR #186); PERF-06 in line on every reading, "No card (Recommended)" (PR #183, kept by PR #187); PERF-06 on all three readings, "Name all
  three (Recommended)" (PR #187); PERF-06 on 1Y and 5Y, "Switch review", which **overturns the Moderator's earlier reading** that 1Y and 5Y are "far
  apart" (PR #183 built the earlier reading, PR #187 replaced it); the refused line, "Say rows (Recommended)" (PR #185; the plural is the Moderator's
  default); four advice-like sentences in Review Only, "Keep 2 and 3, drop 1 and 4" (**not built yet**, KI-447); which rows set the latest Valuation
  Date, "Whole base file" (as built); and the two design choices of PR #187, "Accept both (Recommended)" (cards also show readings where the fund is
  ahead or level; the snapshot slide prints every finding's sentence first), which are now his rulings and no longer defaults.
- **Closed or narrowed by these PRs (10 Dec 2026):** KI-394 closed (PR #180); KI-432, KI-433, KI-434, KI-435 and KI-438 closed (PRs #184, #187 after
  #183, #182 and #185, #186, #181); notes on KI-383, KI-387, KI-390, KI-402, KI-406, KI-410, KI-412 and KI-414. New rows KI-439 to KI-448 (defaults awaiting
  the owner and follow-ups of PRs #180 to #187, and ruling 19 not built). New open questions 75 to 81. One follow-up is to be fixed before the live
  page: when one finding names very many funds the snapshot slide cuts its approved sentence (KI-440).
- **Next on the new build (10 Dec 2026, after PR #187):** ruling 19 (KI-447); the snapshot slide's long fund lists (KI-440) and the DIV-03 row (KI-441);
  the wording and test follow-ups (KI-439, KI-443 to KI-446, KI-448); the monthly refresh of the new dashboard's data (KI-437); the preview mark off
  released parts (A2) and the Stage 1 bar (A3) before the first release; the other open build changes of the owner's rulings (KI-395, KI-396, KI-398,
  KI-403 to KI-405); the gaps the proof pieces pin (KI-415 to KI-430, KI-436); the tax wiring (KI-366); the reader limits that need a Web Worker
  (KI-372); the C-20 slide (KI-374).

- **Records (10 Dec 2026, registers-19, docs only):** PRs #174 to #178 below and the owner's rulings of 8, 9 and 10 Dec 2026; main
  `5367b65`; `/next/` 12,458,696 bytes, SHA-256 `3cb8a03bb20563022f128e30f5fb09fd696687e91c22f0e9a3777141c488588e` (it was 12,451,259
  bytes at registers-18; 12,476,466 bytes at registers-20); the live page changed by PR #178 (below). On the preview now, as before, plus: the workbook's Observations
  sheet (PR #176). Three proof pieces are on main (acceptance cases AC-19, AC-03 and AC-20, PRs #174, #175 and #177; tests only) and pin
  their gaps as EXPECTED GAP (KI-415 to KI-430, KI-436). Merge times are those of the merge commits (IST); the table is in the order of
  merging.

  | PR | Merged (IST) | Merge | What | `/next/` |
  |---|---|---|---|---|
  | #174 | 07 Dec 22:23 | `0079f02` | proof AC-19: extreme values and hostile strings (tests only) | unchanged: 12,451,259 bytes |
  | #175 | 07 Dec 23:00 | `0930dd8` | proof AC-03: Review Only, eleven gaps pinned (tests only) | unchanged: 12,451,259 bytes |
  | #176 | 07 Dec 23:35 | `1c02ab9` | the workbook's Observations sheet | changed: 12,458,696 bytes |
  | #177 | 08 Dec 00:20 | `d38d82c` | proof AC-20: deck editability, five gaps pinned (tests only) | unchanged: 12,458,696 bytes |
  | #178 | 10 Dec 15:34 | `5367b65` | the Market Update slides for Dec 2026 on the live page (CR-0014) | unchanged: 12,458,696 bytes |

- **Live page (10 Dec 2026, CR-0014, PR #178, merge `5367b65`): LIVE.** The six Market Update slides are the owner's Dec 2026 pagers
  (November data), labelled "Dec 2026" (6); nothing else changed (no REFDATA, `data/refdata` or `/next/` change). The page as served
  after the merge is 16,545,749 bytes, MD5 `4ec2ad593398926d30ef18ef73f03afc` (it was 16,416,337 bytes, MD5 `04079a77...`); read back
  by fetching it. His words: "Update the monthly outlook pager attached in the current live review dashboard, do it quickly and
  replace the old ones without changing anything else."; on the gold-price and US-dollar figures: "Yes, as they are (Recommended)".
  Log: refresh log 2026-10, section 4c.
- **Owner's rulings of 8, 9 and 10 Dec 2026** (decision log section 2.4, his exact words): the first release is the whole Review Only set
  together ("Confirm as stated (Recommended)"; market update pages and drawdown later; this replaces the 7 Dec note that he had not seen
  the set); the new dashboard's built-in data is refreshed with the live page's on the same day ("Same refresh, same day (Recommended)";
  build pending, KI-437); PERF-06 singular for one fund and when a fund counts as lagging (typed; build pending, KI-433); the "scaled
  to 100" note stays unprinted ("Keep it unprinted"); the refused-statement line names the schemes (build pending, KI-434); a statement
  with no typed date takes the base file's valuation date (typed; build pending, KI-435); CON-01's action sentence is dropped in Review
  Only (build pending, KI-432); the Observations sheet's columns and a set-aside edit are as built; the two hybrid sentences become one
  (build pending, KI-438). The top-bar downloads (KI-394) are in build, not merged. Where a row reads his typed words, the reading is the
  Moderator's and is labelled so.
- **Next on the new build (10 Dec 2026, after PR #178):** the pending pieces above (KI-432 to KI-435, KI-437, KI-438, the top bar
  KI-394); the gaps the proof pieces pin (KI-415 to KI-430, KI-436); the preview mark off released parts (A2) and the Stage 1 bar (A3)
  before the first release; the other open build changes of the owner's rulings (KI-395, KI-396, KI-398, KI-403 to KI-405); the tax
  wiring (KI-366); the reader limits that need a Web Worker (KI-372); the C-20 slide (KI-374).

- **Records (7 Dec 2026, registers-18, docs only):** PRs #167 to #172 below; main `90cf564`; `/next/` 12,451,259 bytes, SHA-256
  `fc078d6c...051c` (it was 12,446,527 bytes at registers-17; 12,458,696 bytes at registers-19); the live page unchanged (MD5 `04079A77...`; since 10 Dec 2026 `4ec2ad59...`). On the preview now, as
  before, plus: PERF-06 prints the rule bank's sentence, the owner's approved exception to the no-advice check (PR #168); an index
  list adding to slightly over 100 is scaled to 100 (PR #169); section 4 says when the uploaded client statement, or a scheme of it, was
  refused (PR #170); the overlap colour bands cut at 15 / 35 / 50 on the screen, the slide and the sheet, and a note says that overlap is
  measured on the whole fund when a hybrid fund is shown (PR #172; the note is the Moderator's reading of the owner's typed words). A
  workflow test for switching families is on main (PR #171, W-9). Merge times are those of the merge commits (IST); the table is in the
  order of merging.

  | PR | Merged (IST) | Merge | What | `/next/` |
  |---|---|---|---|---|
  | #167 | 07 Dec 20:34 | `3c10075` | records round 17 (registers-17) | unchanged |
  | #168 | 07 Dec 20:48 | `8d93e29` | PERF-06 prints the rule bank's sentence (the owner's approved exception) | changed: 12,447,562 bytes |
  | #169 | 07 Dec 21:04 | `0cd4af0` | an index list adding to slightly over 100 is scaled to 100 | changed: 12,448,080 bytes |
  | #170 | 07 Dec 21:20 | `ac30631` | section 4 says when the uploaded statement, or a scheme of it, was refused | changed: 12,448,998 bytes |
  | #171 | 07 Dec 21:36 | `834ae01` | workflow test W-9: switching families leaves nothing of the first (tests only) | unchanged: 12,448,998 bytes |
  | #172 | 07 Dec 21:49 | `90cf564` | overlap colour bands at 15 / 35 / 50 everywhere; the whole-fund note for hybrid funds | changed: 12,451,259 bytes |

- **Rulings built:** of the owner's rulings of 7 Dec 2026 (decision log section 2.4), item 23 is built by PR #168, item 36 by PR #169 and
  item 40 by PR #172; item 41 (his typed words) is built by PR #172 as the Moderator's reading, which he has not confirmed. There is no
  new ruling of the owner in this range. Items 13, 18, 21, 27 and 47 and the exports of B2 are not yet built (KI-394 to KI-396, KI-398,
  KI-403, KI-404).
- **Closed or narrowed by these PRs (7 Dec 2026):** KI-397, KI-399 and KI-401 closed; KI-402 built as the Moderator's reading; the colour-band
  difference between the screen, slide and sheet (KI-352, KI-380, KI-384) closed; two follow-ups of KI-408 closed by PR #168. New rows:
  KI-410 to KI-414 (the defaults awaiting the owner and the follow-ups of PRs #168 to #172). New open questions 71 to 74; question 70
  (printing the scaling note) stays open.
- **Next on the new build (7 Dec 2026, after PR #172):** the preview mark off released parts (A2) and the Stage 1 bar (A3) before the
  first release; the open build changes of the owner's rulings (KI-394 to KI-396, KI-398, KI-403 to KI-405); the follow-ups of PRs #168
  to #172 (KI-410 to KI-414); the tax wiring (KI-366); the reader limits that need a Web Worker (KI-372); the C-20 slide (KI-374).

- **Records (7 Dec 2026, registers-17, docs only):** PRs #162 to #166 below and the owner's rulings of 7 Dec 2026; main `5499d17`;
  `/next/` 12,446,527 bytes, SHA-256 `5ccd0c6a...5bea` (it was 12,436,868 bytes at registers-16); the live page unchanged (MD5
  `04079A77...`). On the preview now, as before, plus: the analyst types the date of an uploaded client statement and it is printed
  with the holdings read from it on section 4, in the workbook and in the decks (PR #166); the workbook's Read Me and Performance
  sheet say what the Screener pack filled (PR #165); an analyst's edit of a high-overlap-pair observation goes out of date when a
  fund's weight or passive flag changes (PR #164). A workflow test for the workbook export is on main (PR #163, W-8). Merge times
  are those of the merge commits (IST); the table is in the order of merging.

  | PR | Merged (IST) | Merge | What | `/next/` |
  |---|---|---|---|---|
  | #162 | 07 Dec 08:58 | `05b38c0` | records round 16 (registers-16) | unchanged |
  | #163 | 07 Dec 12:48 | `b9f8117` | workflow test W-8: export the workbook, end to end (tests only) | unchanged: 12,436,868 bytes |
  | #164 | 07 Dec 13:37 | `375cca5` | the edit fingerprint of DIV-03 covers each fund's weight and passive flag | bytes changed: 12,437,835 (rule code; no sentence) |
  | #165 | 07 Dec 18:44 | `008e8b5` | the workbook's Read Me and Performance sheet say what the Screener pack filled | bytes changed: 12,438,057 (workbook code; no screen) |
  | #166 | 07 Dec 20:04 | `5499d17` | the analyst types the date of the uploaded client statement | changed: 12,446,527 bytes |

- **The owner's rulings of 7 Dec 2026** are rows of `docs/project-control/DECISION_LOG.md` section 2.4, in his option labels and typed
  words. The release decision (A1 to A4) amends D-024: the current dashboard stays in use until the whole platform is built, tested
  for a couple of months and the analysts are comfortable; capabilities go live on the new build as they are built; the exports
  of a released part lose the preview mark (A2); a part must pass the plan's Stage 1 bar (A3); IT's check of the Excel library is
  needed only before the full switch-over (A4). Which parts go live and when is delegated to the Moderator, whose own choice, the
  Review Only set first, is recorded as the Moderator's and not the owner's. The go-live aim is "In stages, Review Only first
  (Recommended)"; the weekly usage ceiling rule is 95%. He confirmed as built the items listed in KI-393 and ruled for a change items
  13, 18, 21, 23, 27, 36, 40, 41 and 47 and the exports of B2 (KI-394 to KI-405). Items 1 and the later-date rule are built by
  PR #166; items 23 and 36 were being built by other workers when this was written. Nothing of the other change items is built.
- **Closed or narrowed by these PRs and rulings (7 Dec 2026):** the workbook saying the Read Me "Not loaded." with a pack loaded and
  the pack lines missing from the workbook (KI-388, KI-392, PR #165); the default "date not stated" now only for an empty date box
  (KI-383, PR #166); the "default awaiting the owner" marks of the confirmed items (KI-393); open owner questions 30, 31, 37 to 39,
  41 to 44, 49, 51 to 56, 62 to 65 answered and others reduced; new questions 68 to 70. New rows: KI-393 to KI-409. Release blocker
  KI-369: needed only before the live page is replaced (A4).
- **Next on the new build (7 Dec 2026, after PR #166):** the preview mark off released parts (A2) and the Stage 1 bar (A3) before the
  first release; the open build changes of the owner's rulings (KI-394 to KI-404); the follow-ups of PRs #163 to #166 (KI-406 to
  KI-409); the tax wiring (KI-366); the reader limits that need a Web Worker (KI-372); the C-20 slide (KI-374).

- **Records (7 Dec 2026, registers-16, docs only):** PRs #153 to #161 below; main `f6643e8`; `/next/` 12,436,868 bytes,
  SHA-256 `b93f6e12...21d4` (it was 12,330,409 bytes at registers-15); the live page unchanged (MD5 `04079A77...`). On the
  preview now, as before, plus: the Review Snapshot (Review Only), the observations narrative and SWOT in the screen's deck; the
  Screener data pack as the last source of fund returns on the performance section, with its lines on screen; DIV-03 (the
  high-overlap pair) evaluated on section 3 and the snapshot; section 3 sentences that agree with their printed figures and
  with the fund-house table; the client statement reader refusing an impossible total and the slot saying "In use" only for a
  scheme a holding uses; and the marks for holdings read from an uploaded statement in the workbook and the decks. A deck, the
  section 2 slide or the workbook is saved only if everything it is made from reads the same at the save as at the click, and
  the readers refuse a workbook over the sheet limit before parsing it. There is no new ruling of the owner in this range, so
  the decision log has no new row. Merge times are those of the merge commits (IST); the table is in the order of merging.

  | PR | Merged (IST) | Merge | What | `/next/` |
  |---|---|---|---|---|
  | #153 | 07 Dec 04:36 | `6edfba4` | records round 15 (registers-15) | unchanged |
  | #154 | 07 Dec 04:51 | `bb5d905` | A35 slides C-07 (Review Only), C-13 observations and C-14 SWOT in the screen's deck | changed: 12,381,833 bytes |
  | #155 | 07 Dec 05:02 | `4333649` | the Screener data pack as the last source of fund returns on the performance section | changed: 12,398,124 bytes |
  | #156 | 07 Dec 05:15 | `76722e1` | the sheet limit checked before a workbook is parsed | bytes changed: 12,405,554 (reader code; no screen) |
  | #157 | 07 Dec 06:32 | `4a99989` | a deck, slide or workbook is saved only if its inputs are unchanged since the click | bytes changed: 12,409,351 (store code; no screen) |
  | #158 | 07 Dec 06:46 | `6ae406c` | the high-overlap pair rule DIV-03 evaluated on section 3 and the snapshot slide | changed: 12,416,022 bytes |
  | #159 | 07 Dec 06:57 | `b8171a6` | a client statement with an impossible total is refused; the slot's "In use" | changed: 12,420,499 bytes |
  | #160 | 07 Dec 08:21 | `40b2699` | section 3 sentences agree with their figures and with the fund-house table | changed: 12,422,737 bytes |
  | #161 | 07 Dec 08:40 | `f6643e8` | the workbook and the decks mark figures read from an uploaded statement | changed: 12,436,868 bytes |

- **Closed or narrowed by these PRs (7 Dec 2026):** the workbook and decks not marking uploaded holdings (KI-370, PR #161;
  the Source Register and the observation slides' rule are still open, KI-392); a deck's identity not covering the pack, the
  monitors or observation edits (KI-371, PR #157); a workbook with many sheets parsed before it is refused (KI-372, PR #156; the
  millions-of-cells freeze remains and needs a Web Worker); a statement with an absurd total accepted (KI-373, PR #159); the
  snapshot slide printing an overlap figure beside "not evaluated" (PR #158, KI-390); "-0.00%", the CON-01 cap sentence and the
  CON-02 "more than a third" band (PR #160, KI-391). New rows: KI-387 to KI-392; owner questions 61 to 67 in
  `docs/coordination/PENDING_USER_INPUT.md`. Release blocker unchanged: KI-369. Still not built: the Portfolio Quants slide (KI-374).
- **Next on the new build (7 Dec 2026, after PR #161):** the tax wiring must give the scheme facts the merger rule needs
  (KI-366); the reader limits that need a Web Worker (KI-372); direct bonds into the debt look-through (the provider's route);
  the Screener pack in the workbook and its stock prices (KI-388, KI-381); the SWOT wording and a verdict rule for the snapshot
  (KI-387); DIV-04 and its suppression of DIV-03 (KI-390); the C-20 Portfolio Quants slide (KI-374); the owner's answers to the
  defaults of KI-387 to KI-392.

- **Records (7 Dec 2026, registers-15, docs only):** PRs #131 to #152 below; main `2555efb`; `/next/` 12,330,409 bytes,
  SHA-256 `63b38b5c...759c` (it was 11,812,393 bytes at registers-14); the live page unchanged (MD5 `04079A77...`). On the
  preview now: the monitor and Screener slots, section 3 with the observation editor and the registered rules per scope
  (as the engines allow), error cards with the validation catalogue part 1 and the export gate, the deck picker
  with the slides C-11, C-15, C-16, C-17, C-21, C-22 and C-24, the could-not-be-classified notice and the client statement
  and bonds slots. The tax round 8b, the plain-fraction reading, the pack as a source of returns and prices, and index overlap
  through proxies are engines that no screen reads. Merge times are those of the merge commits (IST); the table is in the
  order of merging.

  | PR | Merged (IST) | Merge | What | `/next/` |
  |---|---|---|---|---|
  | #131 | 04 Dec 16:36 | `672ffb8` | records round 14 (registers-14) | unchanged |
  | #132 | 04 Dec 16:59 | `6a8432e` | M2.3 monitor upload slots: wrong slot refused, not-newer warning, workflow test W-4 | changed: 11,815,045 bytes (words in section 1; no figure) |
  | #133 | 04 Dec 17:26 | `200119a` | M10 Screener data pack slot, status line and absence messages | changed: 11,893,259 bytes (pack reader and store bundled; no pack figure shown) |
  | #134 | 04 Dec 18:34 | `a2474f4` | M7a tax round 8b: three more rulings of the owner on merger or switch; engine, not wired | unchanged |
  | #135 | 04 Dec 18:44 | `04a8f36` | M2.3 client readers 1b: plain fractions near 100% read as fractions; engine, not wired | unchanged |
  | #136 | 04 Dec 18:58 | `f6a0d94` | M5 section 3: review mode, observations of a scope, the observation editor | changed: 11,972,025 bytes |
  | #137 | 04 Dec 19:13 | `8332465` | M4b look-through wording after two rulings (arbitrage recognition, lines never ranked) | changed: 11,972,342 bytes (strings only) |
  | #138 | 04 Dec 19:36 | `38c93e4` | M2.3 client readers 2: uploaded statements into the look-through sources, issuer top-30 coverage; not wired | bytes changed: 11,974,281; no screen |
  | #140 | 04 Dec 20:31 | `e10d492` | M5b rules PERF-06, PERF-07, PERF-10 and Portfolio Quants, fed on section 3 | changed: 12,011,137 bytes |
  | #139 | 04 Dec 20:44 | `d6d0360` | M4c workbook sheets Equity Analytics, Debt Analytics, Overlap | bytes changed: 12,032,380; no screen |
  | #141 | 04 Dec 21:07 | `b3bc336` | M13 error cards, validation catalogue part 1 and the export gate, with two owner rulings | changed: 12,071,478 bytes |
  | #142 | 06 Dec 22:24 | `127fc93` | the Screener data pack as a source of fund returns and stock prices; engine, not wired | unchanged |
  | #143 | 06 Dec 23:18 | `18207f0` | index overlap and active share through index-fund proxies; engine and adapter | bytes changed: 12,075,088; no screen |
  | #144 | 06 Dec 23:29 | `5507437` | workflow test W-5 for the controls that exist; tests only | unchanged |
  | #145 | 06 Dec 23:44 | `c907658` | M9a the deck picker and PowerPoint downloads on section 2 (C-21, C-22, C-24; workflow test W-7) | changed: 12,169,737 bytes |
  | #146 | 07 Dec 00:46 | `3b303cc` | the "could not be classified" notice on section 2 | changed: 12,195,799 bytes |
  | #147 | 07 Dec 01:34 | `fd7c70d` | M5b active-share observations DIV-08 and DIV-09 on section 3 | changed: 12,234,306 bytes |
  | #148 | 07 Dec 02:09 | `5ba8f3e` | M4c deck slides C-11, C-15, C-16, C-17 | changed: 12,270,908 bytes |
  | #149 | 07 Dec 02:56 | `67e2a97` | observations follow-up: bounded not-compared note, true "not applicable" status | changed: 12,277,267 bytes |
  | #150 | 07 Dec 03:15 | `93b4183` | M2.3 client PMS/AIF statement and direct-bonds slots on section 1; look-through uses the statement | changed: 12,330,409 bytes |
  | #151 | 07 Dec 03:45 | `6bb8d52` | narrowed export pin; tests only | unchanged |
  | #152 | 07 Dec 04:01 | `2555efb` | workflow test W-3, client uploads end to end; tests only | unchanged |

- **The owner's rulings of 4 Dec 2026 at 17:44 and 17:47 IST** are eight more rows of `docs/project-control/DECISION_LOG.md`
  section 2.4: validation F2 ("Analyst acknowledges (Recommended)") and F5 ("Only the dashboard (Recommended)"), built in PR
  #141; the many-fund kinds ("Add solution-oriented too"), a plan change with a scheme change ("Treat it as a switch
  (Recommended)") and an analyst's answer against the rule ("The analyst's answer wins"), built in PR #134; plain fractions in
  the PMS and AIF reader ("Read as fractions near 100% (Recommended)"), built in PR #135; which schemes count as arbitrage
  ("Category or name (Recommended)") and the lines never ranked ("Yes, never rank those either (Recommended)"), built in PR
  #137. Choices the Moderator made without a ruling stay marked "default awaiting the owner" (KNOWN_ISSUES KI-366, KI-367,
  KI-370 to KI-386; PENDING_USER_INPUT questions 37 to 60).
- **Open gaps that cut across pieces (7 Dec 2026):** the workbook and decks do not mark holdings read from an uploaded
  statement (KI-370); a deck's identity does not cover the pack, the monitors or observation edits (KI-371); a workbook with
  millions of cells freezes the page before the reader refuses it, a fix in progress and not merged (KI-372); a statement
  with an absurd total is accepted by the reader (KI-373); the Portfolio Quants slide is not built (KI-374). Release
  blocker unchanged: KI-369.
- **Next on the new build (7 Dec 2026, after PR #152):** the tax wiring must give the scheme facts the merger rule needs
  (KI-366); the upload mark in the workbook and the decks (KI-370); the reader limits (KI-372, KI-373); direct bonds into the
  debt look-through (the provider's route); the Screener pack wired to the page (KI-376, KI-381); the SWOT and the snapshot
  strip (KI-377); the C-20 Portfolio Quants slide (KI-374).

- **Records (4 Dec 2026, registers-14, docs only):** PRs #126 to #130 below; main `2d5af4c`; `/next/` 11,812,393 bytes,
  SHA-256 `91d31971...78a7` (it was 11,806,776 bytes at registers-13); the live page unchanged (MD5 `04079A77...`). On the
  preview now, as before, plus the notes of the two owner rulings on section 4; the merger-or-switch rule, the two client
  readers and the three slide renderers are engines and exporters that no screen imports. Merge times are those of the
  merge commits (IST).

  | PR | Merged (IST) | Merge | What | `/next/` |
  |---|---|---|---|---|
  | #126 | 04 Dec 02:28 | `0cd7ad5` | records round 13 (registers-13) | unchanged |
  | #127 | 04 Dec 15:32 | `1d84712` | M7a tax round 8a: the owner's merger-or-switch rule; engine, not wired | unchanged |
  | #128 | 04 Dec 15:43 | `3c7d4bf` | M2.3 client readers part 1: PMS and AIF statement look-through, direct bonds; engine, not wired | unchanged |
  | #129 | 04 Dec 16:00 | `4903cfb` | M4b: the owner's rulings on the arbitrage floor and the catch-all sector line, review follow-ups | changed: 11,811,296 bytes (notes, labels and marks; no figure) |
  | #130 | 04 Dec 16:09 | `2d5af4c` | M3b A34: slide renderers C-21 holdings, C-22 performance, C-24 contributors and laggards; not wired | bytes changed: 11,812,393; no screen |

- **The owner's rulings of 4 Dec 2026** are rows of `docs/project-control/DECISION_LOG.md` section 2.4: the merger-or-switch
  rule and its four clarifications (built in PR #127), the Excel library file ("IT confirms before go-live (Recommended)":
  a release blocker, KI-369), the arbitrage floor and the catch-all sector line (built in PR #129). The choices the
  Moderator made without a ruling stay marked "default awaiting the owner" (KNOWN_ISSUES KI-366 to KI-368, PENDING_USER_INPUT).
- **Next on the new build (4 Dec 2026, after PR #130):** the deck picker must come first for the slides (a renderer for every
  slide it offers, C-21 only with a client, C-24 only with IRR data and a chosen scope, the as-on date and the IRR hook
  passed in, a test of the default picker); the tax wiring must give the scheme facts the merger rule needs (KI-366); the
  client-upload screen part (U-11, U-12) must show the readers' reports (KI-367).

- **Records (4 Dec 2026, registers-13, docs only):** PRs #92 to #125 below; main `5f7b6b5`; `/next/` 11,806,776 bytes,
  SHA-256 `c20ea0b2...da97` (it was 5,174,210 bytes at registers-12); the live page unchanged (MD5 `04079A77...`). No pull
  request was open when this record was cut. On the preview now: section 4 opens with the base file, a scope picker, the
  equity look-through, the debt look-through and the fund overlap; section 2 shows the fund houses. Every other piece
  merged in this range is an engine, a view-model or a data reader that no screen imports. Merge times are those of the
  merge commits (IST).

  | PR | Merged (IST) | Merge | What | `/next/` |
  |---|---|---|---|---|
  | #92 | 03 Dec 12:33 | `31aa75d` | records round 12 (registers-12) | unchanged |
  | #93 | 03 Dec 13:01 | `6bfb0c1` | M4 piece 3: overlap, fund-house concentration and scopes; engine, not wired | unchanged |
  | #94 | 03 Dec 14:19 | `f1a7998` | M4: the owner's rulings of 3 Dec in the look-through, overlap and fund-house engines; contract I-33; not wired | unchanged |
  | #95 | 03 Dec 16:54 | `4872b28` | M4: hybrid funds and the vendor's negative rows kept as codes (new app only); look-through (KI-342) | unchanged |
  | #96 | 03 Dec 17:47 | `2035186` | M4b V2: overlap and fund-house view-models; no screen | unchanged |
  | #97 | 03 Dec 18:05 | `f38159b` | M5a: observations framework and threshold table; no screen | unchanged |
  | #98 | 03 Dec 18:15 | `20ce83a` | M7a tax round 6: three older issues; engine only | unchanged |
  | #99 | 03 Dec 18:24 | `38e0422` | M12a: drawdown index map and index-file readers; not wired | unchanged |
  | #100 | 03 Dec 18:49 | `9458f37` | M4b V1: look-through equity and debt view-models, scope allocation; no screen | unchanged |
  | #101 | 03 Dec 19:20 | `95fbf5c` | AC-22: a check that the history of main only moved forward (tooling, CI job `history`) | unchanged |
  | #102 | 03 Dec 19:38 | `3286cce` | M9a deck frame part 1; not wired | unchanged |
  | #103 | 03 Dec 19:47 | `143a181` | M13 validation catalogue part 1: five data checks; not wired | unchanged |
  | #104 | 03 Dec 19:56 | `49d09e6` | M5a: composition, lint, snapshot slots and framework fixes; not wired | unchanged |
  | #105 | 03 Dec 20:08 | `3a72ea6` | M2.2 classifier for holdings that are not mutual funds, benchmark table; not wired | unchanged |
  | #106 | 03 Dec 20:18 | `faf569c` | M7a tax round 7a: older issues and review points; not wired | unchanged |
  | #107 | 03 Dec 20:31 | `d4a1882` | M4b: the owner's rulings on arbitrage and hybrid funds in the views, view fixes; not wired | unchanged |
  | #108 | 03 Dec 20:40 | `4483494` | SheetJS CE 0.20.2 vendored in the new app (Q-12) | changed: 5,238,061 bytes |
  | #109 | 03 Dec 20:51 | `6feb1dd` | M12a drawdown: review fixes, the owner's rulings, the index series set; not wired | unchanged |
  | #110 | 03 Dec 21:01 | `9f567f2` | M13 validation part 2: review fixes, severity gate, outlier checks; not wired | unchanged |
  | #111 | 03 Dec 21:10 | `f21b029` | M2.2 classifier part 2: review fixes; not wired | unchanged |
  | #112 | 03 Dec 21:19 | `88f3082` | M9a deck frame part 2: disclaimer, closing, section decks; not wired | unchanged |
  | #113 | 03 Dec 21:28 | `b3e2417` | M5b observation rules batch 1 and composition fixes; not wired | unchanged |
  | #114 | 03 Dec 21:38 | `b8cc0f9` | M7a tax round 7b: late sales, merger answers, same-day chains; not wired | unchanged |
  | #115 | 03 Dec 22:08 | `83eedad` | M5b observations: metric adapter, review fixes, five more rules unregistered; not wired | unchanged |
  | #116 | 03 Dec 22:18 | `1d37dd9` | M2.2 classifier part 3: conflict rule narrowed, commodity flag; not wired | unchanged |
  | #117 | 03 Dec 22:30 | `bb0312a` | M4b first screen: scope picker and equity look-through on section 4 | changed: 11,731,497 bytes |
  | #118 | 03 Dec 23:12 | `bd1c7de` | M4b debt look-through screen and first-screen follow-ups | changed: 11,749,832 bytes |
  | #119 | 04 Dec 00:01 | `054467b` | M4b overlap screen and debt-screen follow-ups | changed: 11,781,274 bytes |
  | #120 | 04 Dec 00:11 | `c584127` | M13 validation part 3: route-based exclusion, fingerprint, guards; not wired | unchanged |
  | #121 | 04 Dec 00:20 | `b8f2d35` | M12a drawdown map part 3: defaults marked, date and name fixes; not wired | unchanged |
  | #122 | 04 Dec 00:29 | `e81a750` | M7a tax round 7c: the FY 2016-17 index, the lower-of rule per lot; tax not wired | bytes changed: 11,782,105; no figure on screen |
  | #123 | 04 Dec 00:45 | `8278d72` | M4b fund houses on section 2 and overlap follow-ups | changed: 11,799,595 bytes |
  | #124 | 04 Dec 01:29 | `aad18b6` | M5b engine figures for the observation rules | bytes changed: 11,803,608; no screen figure |
  | #125 | 04 Dec 02:05 | `5f7b6b5` | M4b screen follow-ups: sector ranking default, fund-house notes, tests | changed: 11,806,776 bytes |

- **The owner's rulings of 3 Dec 2026** are rows of `docs/project-control/DECISION_LOG.md` section 2.4. The choices the
  Moderator made without a ruling stay marked "default awaiting the owner" (KNOWN_ISSUES, PENDING_USER_INPUT). Plan A
  (the core review on the preview by 17 Dec 2026, the rest in January, the full switch-over not before February) is the
  work list; the owner's goal is to start using the new dashboard in the first week of January 2027.
- **Next on the new build (4 Dec 2026):** screen pieces that need only a ticket written from the blueprint (the Screener pack
  slot, the monitor upload buttons, section 3 observations, the deck picker, the error cards); pieces that wait for owner
  answers (the classifier notice, the tax wiring, the validation gate). Open owner questions:
  `docs/coordination/PENDING_USER_INPUT.md`.

- **Records (3 Dec 2026, registers-12, docs only):** PRs #82 to #91 below; main `57216a7`; `/next/` 5,174,210 bytes,
  SHA-256 `766e5c53...2970`; the live page unchanged (MD5 `04079A77...`). No pull request was open when this record was cut.

  | PR | Merged (IST) | Merge | What | `/next/` |
  |---|---|---|---|---|
  | #82 | 29 Nov 00:03 | `35e2430` | records, registers-11 | unchanged |
  | #83 | 29 Nov 00:42 | `95bb144` | the returns note; a new fund's since-inception return shown as absolute (KI-302) | changed |
  | #84 | 29 Nov 00:56 | `ad8f1fe` | tax round 4: holding-period gate (KI-341), PAN removal for spaced forms (KI-323); tax not wired | changed |
  | #85 | 29 Nov 01:40 | `cd705cb` | contracts-4: the tax data contract and the engine's switch to it; not wired | unchanged |
  | #86 | 2 Dec 17:21 | `eb9b2cf` | AMFI's long-form income-option fund names match (KI-321) | changed |
  | #87 | 2 Dec 18:51 | `001bfeb` | tax round 5 (contract I-37 delta S-2); tax not wired | changed (PAN removal count only) |
  | #88 | 2 Dec 19:25 | `50147eb` | an uploaded monitor's stated date is not recorded as a price day (E-147) | bytes changed; nothing visible |
  | #90 | 2 Dec 20:54 | `8556e8b` | guard: no MF Screener pack content in any tracked file (D-026); tooling | unchanged |
  | #91 | 2 Dec 21:04 | `43e36fd` | M4a: contract I-33 and the look-through engines; not wired | unchanged |
  | #89 | 2 Dec 21:20 | `57216a7` | an old scheme name written with a spaced hyphen reaches its owner's alias line (KI-325) | changed |

- **Schedule note (29 Nov to 3 Dec 2026).** The account's weekly usage limit stopped every chat from about 02:15 IST on
  29 Nov to 2 Dec. A 20-hour window (PD-70) ran on 2 Dec from about 17:20 and was stopped at 21:25 for usage and chat
  size (`docs/coordination/20_HOUR_EXECUTION_REPORT.md`).
- **Next on the new build (3 Dec 2026):** M4 piece 3 (overlap, fund houses, scopes: NB-09); M4's screens, then the
  Screener pack on screen (page lane, NB-07). Open owner questions: `docs/coordination/PENDING_USER_INPUT.md`.
- **Records (28 Nov 2026, registers-11, docs only):** PRs #77 to #81 below; the Moderator's decisions of 28 Nov 2026
  with a financial meaning (DECISION_LOG section 2.5; defaults pending the owner where marked); the tax engine's
  conditions before wiring met in PR #78 except the contract fields and the owner questions, and the tax finding W-1 added
  (CRITICAL_PATH); the base-file template's files on main, and the model files changed for Account Name
  (FILE_OWNERSHIP_MAP); CHAT-011 (NB-04) at its third compaction, successor pending the owner; compactions recounted.
- **Records (28 Nov 2026, registers-10, docs only):** PRs #73 to #76 below; the conditions before the tax engine is wired
  (CRITICAL_PATH); a schedule note on the PC's sleeps of 28 Nov; compactions recounted.
- **Schedule note (28 Nov 2026).** The PC slept three times: 04:28 to 12:00 IST (loss of mains power), and 12:14 to
  13:02 and 14:24 to 20:22 IST (Windows' idle timer). Work resumed each time with nothing lost; long jobs run in the
  foreground of a turn or as tracked background jobs, and every chat writes its state at each step.
- **Records (28 Nov 2026, registers-9, docs only):** PRs #71 and #72 below; the decisions MOD-05 took under PD-68; the
  base-file template's files assigned to NB-05; compactions recounted (no change).
- **Records (28 Nov 2026, registers-8, docs only):** PRs #65 to #67 below; the direct-equity CAGR described by the rule on
  main (no look-ahead) wherever the older "exact anniversaries" sentence stood; PD-68 (the owner's delegation of 28 Nov)
  in the decision log; compactions recounted.
- **Records (27 Nov 2026, registers-6, docs only):** test build 1 complete on `/next/` (below); PRs #59 to #63 in the
  coordination docs; the decision log's stricter-matching row corrected to the measured result (4 correct names unmatched,
  a known gap, owner asked); the Moderator's decisions of 27 Nov with a financial meaning (decision log 2.5); the
  financial review required in Gate A and checked at Gate B intake; KI-302 and KI-303 filed; compactions recounted.
- **Records (26 Nov 2026, registers-4, docs only):** the decision log carries the owner's answers of 17 to 26 Nov
  (PD-01, PD-04, PD-44 accepted; PD-16 answered except item 4; PD-36 for the renamed-scheme list; PD-54 confirmed;
  PD-56 changed; PD-57 to PD-66; and the decisions without a PD number: the D-7 labels, the "ISIN" column for the new
  build only, the D-028 exception for matching corrections, the standing `/next/` rule, the M12a defaults, Q-12,
  matching option B). The chat registers show CHAT-013 MOD-04 as the Moderator since 25 Nov 2026 (CHAT-006 MOD-03
  handed over under PD-65); the next free chat number is CHAT-014. The coding map and interface contracts show what
  merged in PRs #28 to #40. KI-184 stays filed with no live fix planned (TA-06, LP-03 dropped).
- **Model contracts-1 (PR #29, 25 Nov 2026; types only, `/next/` build byte-identical):** I-31 `model/returns.ts`,
  I-32 `model/transactions.ts` (with the free-text date rule of KI-186), I-44 `model/index-series.ts`, I-45
  `model/scope.ts`, and decision C-01 (`BaseFileImport`, `MoneyFinding` and `MoneyUnit` moved into `model/`, the old
  places re-export them). This entry was missing when the PR merged and is added by registers-4.
- The full audit is done: 67 issues, see [`audits/`](audits/).
- Fixes are shipping in batches (CR-0005): batches 1a and 1b (the audit's whole batch 1) are done. Fix batch 2a
  (KI-124, OD-32 renamed fund houses, OD-34 "AMC not given", CR-0007) is merged (PR #9; `index.html` MD5
  `911A04659CB34383E478416B54E9C306`); its browser acceptance passed on 22 Oct 2026, and the QA found KI-127 and
  KI-128 (both also on main before the batch).
- **Fix batch 4, base-file reading (CR-0009, D-041), is accepted and merged** (PR #16; 27 Oct 2026: financial review, browser
  acceptance and security gate passed; branch `fix/legacy-batch-4-basefile-r2`): KI-140 to KI-146, the
  reading defects the new build's parity work found, fixed on the live page (merged units and purchase dates, total
  rows, text in number cells, impossible dates, Asset Name variants, and the P1 IPS actuals), each with a known-answer
  regression test; the review added the skip of a repeated header row (no false warning); `index.html` MD5
  `12B5E5727FCA01EF2EA162C59913F01D` on `main`. A private census of the 32 real base files on the laptop found none
  of these cases except merged folios: 18 merged holdings take an earlier purchase date and 6 lose their "Avg.
  Holding Days". Open for the owner: question 1 of D-041 (holding days of merged folios) and the other choices in
  CR-0009 (total rows skipped, letter case folded); KI-066 (the IPS hybrid remainder, which KI-146's sums make larger
  on books with split labels). For the new build: KI-148 (M1.4: fixture cases for D-041 points 2 and 3; align
  `DATA_DICTIONARY.md` §5.3 and §8, whose "as the legacy" wording is stale once this merges).
- **Tax batch (CR-0008, 27 Oct 2026):** the owner's TY 2026-27 Tax Reckoner is the source of record for the live
  page's taxation. The review found 23 discrepancies (KI-160 to KI-182); the lead's defaults are D-040, each open to the
  owner's confirmation. Part T1 (classification and the TAX_RULES rows: KI-162 to KI-165, KI-170, KI-172 to KI-174,
  KI-178 to KI-180) is committed on `fix/legacy-batch-3-tax` (`index.html` MD5 `5717A796…`, not pushed). Part T2
  (holding periods and lots: KI-160, KI-161, KI-176 and the disclosure step of KI-177) is committed on
  `fix/legacy-batch-3-tax-p2`, on top of T1 (`index.html` MD5 `AE70F78B…`, not pushed). Part T3 (the harvest per
  client, the Rs 1.25 lakh Sec 198 exemption with the analyst's "already used" input, the set-off order with the
  analyst's slab rate, AIF Category III at fund level, AIF Category I and II and PMS not split, the carry-forward
  wording and the crypto source: KI-166 to KI-169, KI-171, KI-175, KI-181, KI-182, with KI-130) and part T4 (the
  financial re-review of T3: crypto kept out of set-off until the owner rules, CR-0008 question 18 (answered 2 Nov 2026:
  keep no set-off, D-043); two figures in the records corrected) are committed on `fix/legacy-batch-3-tax-p3-r2`, on top
  of T2 (`index.html` MD5 `61FC0FB2…`).
  The branch then merged `main` with fix batch 4 (PR #16) and its page was rebuilt from main's page with the four
  tax patches, two anchors of part T2 revised where the batches meet (CR-0008, "Rebased on fix batch 4"; `index.html` MD5
  `0713C6BE…`). Part T5 (2 Nov 2026: the follow-ups to T1 to T4, the owner's answers to questions 17, 18 and 24, and the
  corrections from an independent review; D-043) is committed on `fix/legacy-batch-3-tax-cr-0008`, the branch that
  carries the whole batch (`index.html` MD5 `32CE9C58…`): the usual bucket of aggressive hybrid, arbitrage and equity
  savings funds applies only from 1 Apr 2026 (KI-170), a Listed AIF is Category III with a safe note (question 17; since
  the owner's answer to question 24 on 9 Nov 2026, only for a fund of the performance entry's own name), crypto
  stays out of set-off (question 18), an IRR date with an explicit zone is the day written (KI-186), the harvest inputs
  read digit grouping and currency marks, and KI-184 to KI-186 and KI-200 to KI-214 are filed. 22 of the 23 findings
  are fixed and KI-177 in part; KI-177's step-up waits for the owner's rulings. The five-reviewer review of the
  committed head (62 findings, 2 Nov 2026) is answered in CR-0008: the corrections were in the records and the tests
  only (page `391E722F…`); on 9 Nov 2026 the owner answered question 24 ("Restrict it (Recommended)") and stage S10
  changed the page for it; stage S11 (ARC-01's pre-check of stage S10) then applied the same name equality to the
  performance entry's stated category (`32CE9C58…`). The regression suite is 47 files and 1,649 checks. Open for the owner:
  question 23 (IRR dates); for the tax adviser: questions 25 and 26. The final head's check results go into the pull
  request. The batch merges as one pull request after the gate reviews and the browser acceptance (with
  `family-isolation.js`'s assumption-reset check); the slide geometry for a table of 13 or more classes in PowerPoint
  has not been run.
  **25 Nov 2026:**
  - Stage S12 (ARC-02's Gate B points T1 to T3, foreign bonds and offshore shares; ARC-02 GO on 153ccb2) is done.
  - The owner signed off the batch: PD-01, PD-04, PD-44 and PD-54 accepted; "Publish when green". The tax-adviser
    questions are 2, 3, 13, 14, 15 and 27 (D-043, CR-0008).
  - The branch took main 9c43e4f, with LP-16 and A5 live: `index.html` MD5 `08CAC338E0F4468FDC82D032DACA7B5D`.
  - MOD-04 publishes on a green Step 8 and ARC-02's delta GO.
- **New build (CR-0006):** the owner's brief of 21 Oct 2026 asks for a clean new application with feature parity.
  - **Phase 0 is done.** The record is in [`new-build/`](new-build/README.md) (audit, capability inventory,
    architecture, reuse plan, parity matrix, data sources, roadmap, test plan, repository structure, rule bank, deck
    design system, open questions), and the living PRD is [`PRD.md`](PRD.md). **The owner answered ND-1 to ND-10 on
    22 Oct 2026** ([`new-build/owner-decisions-new-build.md`](new-build/owner-decisions-new-build.md)), recorded as
    D-024 to D-033, and gave Claude full charge of GitHub and the dashboard (D-033). In short: Screener scores and
    ranks never in a public page, the pack uploaded by the owner each cycle and kept in the browser (D-026); missing
    values keep the dash, sentences never use one (D-029); a fund pair overlaps from 35% (D-030); capital-gains
    statements as the wealth platform's own export, accepted as produced, with a blank template of the same headers
    for other sources (D-032 as amended by D-036, 23 Oct 2026; design in
    [`new-build/capital-gains-upload.md`](new-build/capital-gains-upload.md), revised 27 Oct 2026 after three
    reviews, two re-reviews, two approval reviews and two second approval reviews, the design and its tax-rule table approved by the financial-domain reviewer on 27 Oct 2026); no branch ruleset (D-033). Data and return conventions are in D-023; the
    Index TRI files are its index data.
  - **Milestones M1.1, M1.2 and M1.3 are merged** (PRs #10 to #13, the last at `517becf`): the safety tooling and the
    Phase 0 records (M1.1), the pinned toolchain, the one-file offline build with a hash CSP, `check-next.mjs`, the
    nine-section shell and the `/next/` preview (M1.2, D-034), and the shared model, the base-file reader with its
    parity ledger and `data/refdata/` (M1.3, D-035).
  - **Layout (D-037, the owner's request of 24 Oct 2026):** the nine section tabs run across the top in the look of
    the owner's design reference, the MF Screener link sits in the masthead and each section uses the full width
    (PR #14, `c9ec1cc`).
  - **M1.4, the portfolio overview, is integrated** on `feat/m1-4-overview` (D-038, D-039). On
    `/next/`, section 1 reads a base file through Upload, Validate, Preview and Review, with the import report, the
    as-on date, the family and client labels, the logo, a basic validation panel and the source register; section 2
    shows the headline figures, the asset and product table, the asset class and liquidity pies and the client and
    distributor allocation, with notes; the overview deck (slide C-08) and the overview workbook download once the
    export gate is clear. Every figure comes from one view-model, and a test proves screen, slide and sheet show the
    same text. The four legacy libraries are vendored byte for byte (D-038). KI-147 follows the owner's answer of
    24 Oct 2026 (no fallback, D-039 point 1). Spike gate R1 passed in Excel. The browser QA and the financial,
    Office and security reviews ran on 27 Oct 2026, and the lead's fix round (D-039 points 1 to 15) is merged on the
    branch: display rounding as Excel, the KI-147 notes by holding, raw labels as join keys, client and distributor
    letter case kept with a Warning, Indian money format, the review bar, the screen and slide pies, focus, refusal
    sentences, and the M1.4 cross-unit tests (L26): upload, as-on-change, W-1 and AC-01 (38 tests), with the browser
    check `tests/browser/overview.cdp.mjs`. `npm run accept:office --full` passed on the numbers fixer's branch on
    27 Oct 2026 (6 workbooks, 6 decks), before the owner's Office rule. **The second fix round is integrated** on
    `feat/m1-4-overview` (2 Nov 2026; D-039 points 16 to 20): the reader skips total rows and dates merged folios as
    the live page does (D-041 points 2 and 3; KI-148 fixed in the new app); negative market values are warned and noted;
    joint-holder letter case is reported; the parity is re-run against the live page after fix batch 4 (AG-01, AG-02,
    AG-05, AG-06 and AG-08 retired); the KI-151 guard is pinned by a 7 by 5 grid; the workbook formats sit at the
    rounding edge and a blank row keeps the share row out of the filter; sections 1 and 2 word the matrices, the
    empty liquidity table and a refused file; the C-08 pie clears a two-row legend; and the Office acceptance follows
    the owner's rule of 2 Nov 2026 (attach only; never start, quit or kill Office; NOT RUN with the file paths when
    Office is not running; after a TIMEOUT no further case of that application starts; the edit check runs only
    while Excel is in manual calculation). On the integrated head the suite passes 1,012 of 1,012 tests under IST and
    under UTC (948 of 948 without node_modules, the "(needs npm ci)" suites skipped); the spike 149 of 149;
    overview.cdp 124 of 124.
    **Round 3 is under way** (2 Nov 2026): QA passed `5a4d4c0`, and the financial-domain reviewer approved it,
    naming D-039 point 13 (the owner accepted the half-way rounding for the new app, PD-48). Fixed after it on the
    branch: the security gate's F-1 (the Office runner starts each script through a PowerShell wrapper, so the run's
    exit never ends a script that still holds a file open) and QA's D1 (a file the browser cannot read is refused
    and clears the previous review). KI-190 to KI-192 are filed for a follow-up. The Office acceptance was NOT RUN
    for all 18 cases on 2 Nov 2026 (Office was not running, and the session's execution policy refuses scripts; the
    runner never overrides it): the owner to choose between accepting NOT RUN, opening Office and allowing scripts
    for one run, or opening some of the files by hand. Then the security re-review, ARC-01 at Gate B and the pull
    request. **M2 is next** (instrument matching).
- The owner answered the 28 audit decisions: all accepted except OD-11 (keep the monitor uploads, fixed), D-021.
- The previous owner's second export is expected this week (CR-0004).
- The October 2026 data refresh is due when the files arrive, around 13–17 Nov 2026.

## Current state
- **Live product.** https://productsteamcentricity.github.io/portfolio-review-dashboard/ is the permanent review
  link.
  - It serves `index.html` on `main`. After PR #36 (TA-03, 26 Nov 2026): MD5 `08CAC338E0F4468FDC82D032DACA7B5D`,
    16,408,172 bytes, with the October 2026 refresh, CR-0010, LP-16, A5 and the tax batch. (After PR #16 it was
    `12B5E5727FCA01EF2EA162C59913F01D`.) New-build merges leave `index.html` unchanged.
  - KI-032, the IRR client join (CR-0011): merged in PR #47 (26 Nov 2026, the owner's "Publish now"); page
    `9C973F615E6601B08277F6F8227DB569`, 16,413,720 bytes.
  - KI-301 (IRR-SI), the cashflow file's since-inception sheets (CR-0013): merged in PR #53 (27 Nov 2026, the owner's
    "Publish KI-301"); page `6896AFEC8626BEB22357A258AB69508D`, 16,414,518 bytes.
  - LP-16b, the platform's Product Name values (CR-0012): merged in PR #50 (27 Nov 2026, the owner's "Publish when
    green"); page `04079A77756282B284016FBFB02212C0`, 16,416,337 bytes: **the live page since 27 Nov 2026**.
  - After every deploy the live page is downloaded and its MD5 compared with `main` (batch 1a verified 19 Oct
    2026).
  - Data vintage: 31 Oct 2026 (October refresh: analytics, performance and risk), except ranks (15 Aug), fund managers
    (31 Aug), PMS returns (31 Jul) and AIF (30 Jun).
- **Test build 1** (target Thu 10 Dec 2026 on `/next/`): **complete on `/next/` since 27 Nov 2026** (main `66742e7`,
  PR #59): the returns view (PR #51, M3a wiring), matched holdings with the import report and the monitor uploads
  (PR #54, M2.1 wiring), the blank transactions (IRR) file template (PR #57), and the holdings and performance views
  (PR #59, M3b). The M3b data engines (weighted 3Y and 5Y returns E-147, direct-equity CAGR E-148) merged in PR #61,
  not yet wired. The owner's acceptance (Gate E) is pending. The side-by-side kit compares the live page and the new
  build on fund matching and every performance bucket (PRs #60, #62, #63). Since then (27 Nov 2026): the M3b follow-up
  merged (PR #65, main `04bf700`: the IRR file's XIRRs in the holdings tables and the client sheets, the weighted 3Y
  and 5Y display) and the M7a tax engine round 2 (PR #67, main `0d38184`, not wired); then PR #68 (28 Nov 2026, main `2e63bed`: the review conditions of PR #61 for the direct-equity CAGR; `/next/` changed only by the footnote wording "holding(s) not matched to a fund"); and PR #69 (28 Nov 2026, main `83647ce`: the M10 store browser test, tests and docs only); PR #71 (28 Nov 2026, main `f648f10`: the build ignores where `node_modules` really lives; `/next/` unchanged); PR #72 (28 Nov 2026, about 12:00 IST, main `b42eaae`: M7a tax round 2c, not wired; one open limit, KI-340, binding before the tax engine is wired), merged under the standing `/next/` rule (the owner's decision of 25 Nov 2026). Merged on the new-build reviewer's GO for 4b2499c with CI green, the build unchanged and the expected merge tree, before the new-build reviewer's separate pre-merge line was sent; the reviewer confirmed afterwards that every Gate D figure was green before the merge, and its post-merge check matches (Moderator's routine decision, PD-65). Then PR #73 (28 Nov 2026, main `4d21678`: the M3b footnote round, E-147 naming other-date funds, one share format, E-148 month labels); PR #74 (28 Nov 2026, main `1155e63`: the M3b follow-up round 2, the IRR file's lines and the shares and dates in the notes); PR #75 (registers-9); PR #76 (28 Nov 2026, main `3d9f0af`: the M7b tax seam, not wired; KI-340 fixed in it); PR #77 (registers-10); PR #78 (28 Nov 2026, main `4817105`: M7a tax round 3, the conditions of the M7b seam's review, not wired); PR #79 (28 Nov 2026, main `8a67f30`: the owner-approved alias lines 18 to 22; `/next/` changed; the kit's rows for the four names retired in it); PR #80 (28 Nov 2026, main `d8e811e`: the M10 intake service, imported by no page module, not wired); PR #81 (28 Nov 2026, main `2639bb0`: the base-file template download, the Templates group in section 1 and the base file's Account Name; `/next/` changed). Next on the new build: the returns note and the new-fund return (in review; defaults pending the owner: under 30 days a dash, a SIF a dash at every age), KI-321, tax round 4 (the tax finding W-1, KI-323, contracts-4), two more tests for the M10 intake service (being added); then look-through and overlap (M4). Still open before the direct-equity CAGR is wired: dates compared as month labels, as the owner answered on 28 Nov 2026; a price source; a parity ledger (the review conditions of PR #61 were met in PR #68). Not
  in test build 1: a price-file reader (built after it, once the owner supplies the file layout).
- **Repository.** `C:\dev\portfolio-review`; `origin` =
  https://github.com/productsteamcentricity/portfolio-review-dashboard (**public**, D-008).
  - Commits use Products Team Centricity with the GitHub no-reply address. Since 19 Oct this laptop's global git
    identity is the no-reply address too.
  - Merges are made locally with that identity, because GitHub's merge button records the account e-mail
    (KI-098).
- **Monthly refresh.** `buildtools/` was proved byte-identical on September (CR-0003). The process is in
  docs/MONTHLY_REFRESH.md, brought up to the October run by LP-19 on 26 Nov 2026.
  - October 2026 is published and was archived on 26 Nov 2026 (`02 Archive\2026-10`; refresh log 2026-10 §8).
  - The inbox `01 Monthly Updates\2026-11` is ready for the December refresh (data as on 30 Nov 2026).
  - The PDF slide scripts are reviewed by ARC-02 (render-pdf 958b095e GO on conditions; shrink 530357e6 GO after its
    one-line fix).
  - The month-parameterised risk scripts (item 6) are reviewed by ARC-02 and installed (26 Nov 2026); the step 4 chain
    of docs/MONTHLY_REFRESH.md names them, with ARC-02's conditions (27 Nov 2026). Nothing toolchain-side is left
    before the December window (13 to 19 Dec).
- **OneDrive project folder:** `…\Desktop\Claude Code-Portfolio Review Dashboard` (D-018).
- **Local preview:** `Open Dashboard.cmd` (OneDrive) or `tools/open-dashboard.cmd` opens http://127.0.0.1:8099.
  The server serves only the dashboard and `test-data/`. With M1.2, `npm run serve` (preview configuration `next`)
  serves the dashboard at http://127.0.0.1:8100/ and the new app's build at `/next/`.
- **Previous owner's site:** stays live until the new build has been fully tested (owner, 15 Oct 2026).

## Blockers
| Blocker | Needed from | Unblocks |
|---|---|---|
| The second export: risk toolchain, sources of record, real-format test fixtures, answers | Previous owner (prompt sent via Teams, CR-0004) | Monthly MF_RISK refresh; testing fixes against real file formats; several owner questions |
| The first MF Screener data pack and its holdings backfill | Screener owner (prompt in OneDrive `05 Data Requests`) | Real data for M10 (Screener metrics) and M12 (historical analytics, FoF look-through) |
| IT confirms the Excel library file (SheetJS 0.20.2) before the new dashboard replaces the live one (the owner's ruling of 4 Dec 2026, "IT confirms before go-live (Recommended)"; KI-369) | IT, through the owner | The switch-over (a release blocker; nothing before it) |

## Next steps
1. **Claude:** ship the audit's remaining "fix now" batches (CR-0005), one PR each, with known-answer tests.
   Batch 1 (engine numbers) is done: 1a is PR #4, 1b is PR #6.
2. **Claude:** implement the owner's decisions (D-021), the register's group (b), in batches alongside the "fix
   now" list. This includes OD-11 (keep the monitor uploads and make them match the monthly refresh) and OD-14
   (a degraded Exit falls back to Retain).
3. **Owner:**
   - send your own list of issues;
   - confirm the tax defaults of D-040 and answer CR-0008's questions (ELSS unlock day, the 29 Feb clamp, the marker
     of foreign shares in real base files, the 90/90 status of equity ETF FoFs, the AMC year-end classifications, the
     Valuation Date column of real base files, how the IRR sheet records a scheme merger, and the rulings the 31 Jan
     2018 grandfathering needs; from part T3: whether a base-file client is one assessee, the default slab rate and
     exemption already used; questions 17 ("Listed AIF" is Category III) and 18 (crypto stays out of set-off) were
     answered on 2 Nov 2026, D-043, and questions 21 (the AI Analyst keeps following the class, PD-50) and 22 (the
     fund's own AIF category wins, PD-47) the same day, and question 24 (the Listed AIF ruling counts only for the fund
     of the performance entry's own name: "Restrict it (Recommended)", D-043) on 9 Nov 2026; from part T5 one is open
     for the owner: whether real IRR exports name a zone in their dates (question 23), and two are for the tax adviser:
     whether the Income-tax Act 2025 keeps the four rules the page applies to virtual digital assets (30 percent, no
     set-off of a loss against a gain on them, no set-off or carry-forward of their loss, no netting of one asset's gain
     against another's loss; question 25), and whether the Category III AIF sentence should carry the reckoner's clause
     on determinate trusts (question 26));
     OD-28 is answered by the reckoner (Sec. 76, old 50AA);
   - answer M1.3's questions in [`DATA_DICTIONARY.md`](DATA_DICTIONARY.md) §8: unrecognised Asset Names such as
     "Gold" (BF-19), letter case of Asset Names (BF-26) and a market value of 0 (M1.4 runs on the M1.3 defaults;
     KI-147 was answered on 24 Oct 2026, D-039), and, from M1.4, whether to fold letter case for client and
     distributor labels, joint-holder columns included (kept as spelt today, as in the legacy), and question 1 of
     D-041 (the holding days of merged folios, for both builds);
   - count, privately, how often the real base files carry variant asset labels (letter case, spacing, synonyms):
     it sizes KI-145 and KI-146 on the live page;
   - ask the wealth platform's support whether its capital-gains export repeats lot rows by design (D-036; the
     sample repeated whole sales, and its own totals include the repeats);
   - answer the other owner items of the capital-gains design
     ([`new-build/capital-gains-upload.md`](new-build/capital-gains-upload.md) §15): the dated rule table in place of
     OD-17's bands and OD-2's single 12-month test; anniversary-day sales; numbering PANs in memory to group persons;
     for the tax adviser, the FY 2016-17 index and the old-law 10% or 20% choice; and confirming the lead's two
     defaults (the FY 2024-25 exemption order, and the reckoner's usual bucket from tax year 2026-27).
   ND-1 to ND-10 were answered on 22 Oct 2026 (D-024 to D-033).
   OD-29 to OD-36 were accepted on 21 Oct 2026 (D-022); OD-32 (renamed fund houses) and OD-34 ("AMC not given")
   are built in fix batch 2a (PR #9, merged), with KI-124 (empty Home slide export).
4. **Claude: M1.4** (`feat/m1-4-overview`): the browser QA, the financial, Office and security reviews, the lead's
   fix round (27 Oct 2026) and its second fix round (integrated on `feat/m1-4-overview`, 2 Nov 2026) are done; in
   round 3, QA passed and the financial-domain reviewer approved `5a4d4c0` (D-039 point 13 by name), and F-1 and D1
   are fixed after it. Left: the owner's choice for the Office acceptance (NOT RUN for all 18 cases on 2 Nov 2026:
   accept NOT RUN, allow scripts for one run with Office open, or open some files by hand), the security re-review,
   ARC-01 at Gate B; then CI, the release-check report, the pull request (body drafted:
   the SheetJS CE 0.18.5 risk carried, CVE-2023-30533 and CVE-2024-22363, Q-12, TB-26; the corrections that change
   client numbers; KI-148 done; the rollback; what stays open), the merge after MOD-02's go and ARC-01's GO, and
   the Pages check (`/` byte-identical to `index.html`, `/next/` the overview). Recorded as built (D-039): labels of
   adjacent small pie slices may sit close together; the Warnings that make no note; Excel's money format limit at or
   below -1,00,000 and a possible -0.00. Open for the lead: the validation panel files those Warnings under
   "Footnoted"; `base-file.total-like-name` still makes a fund named "Total Return ..." High; the C-08 plot layout
   starts at 5 categories (a long 4-label legend or a one-row legend is not covered).
5. **Claude: M2**, instrument matching ([roadmap](new-build/07-implementation-roadmap.md)). Sprint 1 of M2.1 (identifiers and
   the matcher at parity, no output change) merged in PR #30 and was accepted on 25 Nov 2026. Sprint 3a (the vendor files
   read by header name: MF Monitor, its all-in expense ratio, SIF Monitor, PMS performance, the analytics files; and the
   base file's ISIN column, read only) merged in PR #31 and was accepted on 25 Nov 2026; the upload buttons wait for the
   SheetJS 0.20.2 upgrade (Q-12, approved by the owner on 26 Nov 2026). Sprint 2a (matcher corrections, under the owner's
   "new build first" exception to D-028 of 25 Nov 2026) merged in PR #46, with the name normaliser in PR #48: the owner's 16 fund aliases
   (PD-36; lines 18 to 22, approved by the owner on 28 Nov 2026 for the four official names the stricter regime and its normaliser
   follow-up left unmatched, are on `data/owner-aliases-18-22`), no answer decided by candidate order (KI-036), fund-house words never distinctive (KI-101), the re-key of ranks
   and risk ratios (KI-052, OD-23), the same-scheme Direct twin (KI-054), the fund ISIN map and code join, merged rows with
   different ISINs (S3-1), and the stricter regime (option B) the owner chose on 26 Nov 2026 (`NEW_BUILD_MATCHING`); all
   opt-in at the engine, measured both ways (`tests/parity/matching-corrections-ledger.json`), and wired into the page
   by PR #54. Sprint 2b (the product-class table, after the live page's LP-16, now merged) follows. For test build 1 (MOD-04's plan, 26 Nov 2026)
   the matcher is wired into section 1 (PR #54, merged 27 Nov 2026, after NB-04's refdata blocks, PR #49): holdings
   matched when the base file loads, the import report's matching section (E-19), and the monitor uploads (U-08, U-09,
   U-10).
   M3b for test build 1 (section 5) merged in PR #59 (27 Nov 2026, main `66742e7`, after its financial review): the holding sheets
   (E-25) and their tables with column chips (U-23), the client holdings sheets of the workbook (E-80), the performance
   tables with one benchmark table and the Direct list by the same scheme only (E-31, E-32, E-30), their section 5 view
   with one Regular/Direct switch (U-41) and the Performance sheet (E-84). The weighted 3Y and 5Y returns engine
   (E-147, NB-04, PR #61) is on main but not yet shown; that display, the IRR hook and the slides C-21 and C-22 follow.
   The returns note and the absolute since-inception return of a fund under one year old (KI-302; the owner's answers of
   28 Nov 2026) merged in PR #83 (29 Nov 2026, main `95bb144`).
   The M3b follow-up merged in PR #65 (27 Nov 2026, main `04bf700`):
   - the IRR file's subtotals in section 5 and the client sheets;
   - the weighted 3Y and 5Y returns (E-147) shown with their coverage footnotes;
   - the financial review's notes (N2, N3, N5, N8, N9, N11).
   Its Gate B's condition and notes are on `fix/m3b-followup-round2`: a line whose holdings have flows in the IRR file
   no longer shows the base file's figure beside rows from that file (M1), and the notes' shares and dates (L1, L2,
   L5; N2 of the M3b Gate B).
   The templates PR merged in PR #81 (28 Nov 2026, main `2639bb0`): the blank 17-column base file template with its Read Me
   (U-06), a Templates group in section 1, and the base file's Account Name read, kept and shown only (no figure uses it;
   the Moderator's default, not yet ruled on by the owner);
   "Valuation Date" is in the template; since PR #186 (10 Dec 2026) it is read only to date an uploaded client statement that has no typed date,
   and no value or figure of the review is taken as of it and no stale-row warning exists (KI-320 stays open).
   Beside M2, the data-platform items (NB-04): M10, the MF Screener data pack reader and browser store, merged in
   PR #37 and accepted on 26 Nov 2026 (not wired); M11a, the monthly update engine core, merged in
   PR #41; M12a, the drawdown engine on index data, merged in PR #38, owner Gate E pending (the
   owner's answers of 25 Nov 2026 are its defaults;
   which index stands for each asset class, the part-month recovery rule, flagging missing months and the tie rule
   wait for the owner).

   **Claude: M3a**, the returns core (XIRR, the IRR file reader, the IRR tree, contributors and laggards, returns per
   family, client and advisor scope), is merged (PR #34), accepted by the owner (Gate E) and wired into the page (PR #51, below). Open before it reaches
   the page: the reconcile tolerance (D13), how an instrument split between distributors is shared, and the owner
   questions in its Gate A report. The IRR parity ledger waits for a real export (TA-03, KI-186).

   **Claude: M7a**, the capital-gains statement reader (PAN removed at read time, repeated lots reported, blank cells
   reported) and the blank template, is merged (PR #35) and accepted by the owner (Gate E), not wired into the page yet. The
   owner answered PD-16 on 26 Nov 2026 (item 4 stays with the tax adviser). **The M7a tax engine:** round 1 (the
   statement lots: the dated rules, lot classes, per-lot tax and the tax per person and year) is merged (PR #52); round 2
   (the holdings: classification, FIFO lots, harvesting and the IRR reconciliation) is merged (PR #67, 27 Nov 2026),
   and round 2c (PR #72, 28 Nov 2026); the M7b tax seam (PR #76, 28 Nov 2026) fixed KI-340 and is not wired; round 3 (PR #78, 28 Nov 2026) is merged, not wired. Before the tax engine is wired: the conditions of the new-build reviewer's Gate B of the M7b seam (28 Nov 2026) were met in PR #78 (a not-worked client reads "not known", never 0, in the family harvest figures; the harvest uses the tax rates of the as-on date, or says "not available" before the rate table takes effect; the 16-source search limit, the family coverage mark, the unreconciled label naming its kind, round 2c's L1 and L2, one more test), apart from the contract fields (nullable tax positions and harvest results, the merger answer in the tax inputs), which come in contracts-4 (tax round 4), and the owner questions still open on tax (Q-52 with a part year, statement sales after the as-on date, an ambiguous one-into-one switch, Q-T5 with round 2c's L3, B1d); and the tax finding W-1, binding before wiring and tax round 4's first item: for Commodity ETF, International ETFs, Commodity MF and Global Funds bought from 1 Apr 2023, the new holding periods apply only to sales from 1 Apr 2025, with a gate date per class (the Moderator's decision of 28 Nov 2026, DECISION_LOG section 2.5). Neither is
   wired into the page yet.
   Model contracts-1 (PR #29, types only): I-31, I-32, I-44, I-45 and decision C-01. Model contracts-2 (PR #40, types
   only): contract I-37 (`app/src/model/tax.ts`) and the analyst question as a union on its kind.

   **Claude: M3a wiring** (test build 1, merged in PR #51): the transactions (IRR) upload in section 1 and the returns
   view in section 4 (family, client and adviser scopes; fund and benchmark XIRR; the IRR tree; contributors and
   laggards) with a Fund IRR sheet, without a model change (PLAN-04 option B); I-41 follows test build 1. The blank transactions (IRR) file template, with
   client names that match the base file exactly (the owner, 26 Nov 2026), followed in PR #57.
6. **When the second export arrives:**
   - Claude verifies and files it;
   - restores the risk toolchain into the repository;
   - re-tests the fixes against the real-format fixtures.
7. **Around 13–17 Nov:** the October data refresh (docs/MONTHLY_REFRESH.md), followed by the first monthly PRD
   ([`monthly-prds/`](monthly-prds/README.md)) and a refresh of HANDOVER.md, both checked by
   `scripts/validation/monthly-prd-check.mjs`. From M1.3 the runbook's Step 8 regenerates `data/refdata/` from the
   spliced page in the same change, or CI fails (D-035).
8. **Owner:** after full testing of the new build, schedule retiring the previous owner's site.
   (No ruleset will protect `main`: D-033.)

## Backlog
The prioritised backlog is the audit register's fix order (`audits/2026-10-19-full-audit.md`, end of the file):
- **(a) fix now:** clear-cut issues that survive the redesign, in 7 batches;
- **(b) owner-decided (answered 19 Oct 2026, D-021):** see the decisions file;
- **(c) in the redesign:** presentation-only items.

Other items:
| Priority | Item | Type |
|---|---|---|
| P1 | Risk-ratio computation in this repository (from the previous owner's toolchain) | operations |
| P2 | Expense-ratio sanity checks as a script (today a manual runbook step) | operations |
| P3 | KI-029: AI Analyst signal weights sign-off | product decision |
| P1 | The legacy page's base-file reading defects found by M1.3: KI-146 (the IPS takes only the last allocation row of a class) and KI-140 to KI-145 (partial merged units, first-folio dates, total rows read as holdings, text read by `parseFloat`, impossible dates rolled, variant asset labels split into rows); live-page data fixes under D-028, measured on the real base files first. Fixed in fix batch 4 (CR-0009, D-041), merged in PR #16 (`6443826`) | legacy fix batch |
| P3 | The legacy page's PptxGenJS pie colours (KI-150), found by M1.4 and avoided in the new app; and the live page's prototype-label defect, KI-183 (Workstream A; labels such as "constructor" break the review), whose new-app guard KI-151 is pinned by the 7 by 5 grid | legacy fix batch |
| P1 | The legacy `FUND_RANKS` block (fund ranks issued 15 Aug 2026) is an open item: whether the legacy page removes it now (a data change under D-028, which would also remove what uses it, such as the AI Analyst's rank signal) or keeps it until switch-over is to be decided by the lead under D-033 and recorded | decision, then a legacy data change |

## Records
- What the owner asked for: `docs/change-requests/`.
- Every monthly refresh: `docs/refresh-log/`.
- Every audit: `docs/audits/`.
- What changed: `CHANGELOG.md` and `git log`.
