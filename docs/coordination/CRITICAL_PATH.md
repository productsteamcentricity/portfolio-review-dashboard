# Critical path

DRAFT, 24 Nov 2026, MOD-03 (CHAT-006); revised after the independent review. Labels: [V] verified, [I] inferred,
[U] unknown.

**Phase approval [V OWNER_DECISIONS_MOD-03.md:35, :47].** Only M1.4 (P03-S01, complete) and M2 (P03-S02) are approved.
Steps 3 onward start only after the owner answers whether PD-65 lets MOD-03 start milestones beyond M2 without a
per-phase approval (owner card), or approves the phase.

## 1. New build to switch-over

**Status, 7 Dec 2026 (registers-17):** main is `5499d17` (PR #166). Since registers-16: the W-8 workbook test (PR #163), the DIV-03 edit fingerprint (PR #164), the Screener pack lines in the workbook (PR #165) and the analyst-typed statement date (PR #166). The owner's release decision of 7 Dec 2026 (A1 to A4, `docs/project-control/DECISION_LOG.md` section 2.4) amends D-024: the new build goes live in stages, the Review Only set first as the Moderator's choice, each released part without the preview mark (not built, KI-405) once it has passed the Stage 1 bar of A3; the full M15 gate and IT's check of the Excel library (A4, KI-369) apply when the live page is replaced, which waits for the whole platform, a couple of months of testing and the analysts' comfort. The preview is 12,446,527 bytes, SHA-256 `5ccd0c6a...5bea`.

**Status, 7 Dec 2026 (registers-15):** main is `2555efb` (PR #152). Since registers-14 (PRs #131 to #152): on the preview, the monitor slots with the wrong-slot refusal and the not-newer warning (PR #132), the Screener data pack slot with its status line (PR #133), section 3 with the observation editor (PR #136), the owner's rulings on arbitrage recognition and the lines never ranked as wording (PR #137), fund-quality rules PERF-06, PERF-07 and PERF-10 (PR #140), error cards, the validation catalogue part 1 and the export gate with the owner's two validation rulings (PR #141), the deck picker with C-21, C-22 and C-24 (PR #145), the could-not-be-classified notice (PR #146), DIV-08 and DIV-09 (PRs #147, #149), the slides C-11, C-15, C-16 and C-17 (PR #148) and the client PMS/AIF statement and direct-bonds slots (PR #150). Built and not on a screen: the owner's three further tax rulings (PR #134), the plain-fraction reading in the PMS and AIF reader (PR #135), the client-upload look-through merge and the issuer coverage (PR #138), the three analytics sheets (PR #139, written on the download since PR #145), the Screener pack as a source of returns and prices (PR #142) and index overlap through proxies (PR #143). Four workflow tests are on main: W-3, W-4, W-5 and W-7. The preview is 12,330,409 bytes, SHA-256 `63b38b5c...759c`. **Still open before a client review can rely on these screens:** the workbook and decks do not mark holdings read from an uploaded statement (KI-370); a deck's identity does not cover the pack, the monitors or observation edits (KI-371); the reader that freezes the page on a workbook with millions of cells is a fix in progress, not merged (KI-372); a statement with an absurd total is accepted (KI-373); the Portfolio Quants slide is not built (KI-374); direct bonds are read but not used. **The tax wiring must still guarantee** the facts of KI-366. **Release blocker (unchanged):** KI-369. The owner's eight rulings of 4 Dec 2026 at 17:44 and 17:47 IST are rows of `docs/project-control/DECISION_LOG.md` section 2.4.

**Status, 4 Dec 2026 (registers-14):** main is `2d5af4c` (PR #130). Since registers-13: the owner's merger-or-switch rule is built in the tax engine (PR #127, not wired), two client readers (PMS and AIF statement look-through, direct bonds; PR #128, not wired), the owner's rulings on the arbitrage floor and the catch-all sector line on section 4 (PR #129, on the preview) and three slide renderers, C-21, C-22 and C-24 (PR #130, not wired). The preview is 11,812,393 bytes. **The deck-picker piece had to do first (done in PR #145):** supply a renderer for every slide it offers (C-21 is "always"), offer C-21 only when a client is chosen and C-24 only with IRR data and a chosen scope, pass the as-on text and the IRR hook, repeat C-21 subtotals on continuation pages marked or without figures, keep the notes that explain the "p", "a" and dagger markers on the slide, and test the default picker (KI-368). **The tax wiring must guarantee** one scheme identity across a scheme's plans and options and across fund houses, one fund-house key through renames, one category vocabulary, and `manyFund` for every scheme or null (KI-366). **Release blocker (the owner's ruling of 4 Dec 2026):** IT confirms the Excel library file (SheetJS 0.20.2) before the new dashboard replaces the live one (KI-369).

**Status, 4 Dec 2026 (registers-13):** main is `5f7b6b5` (PR #125). The owner chose plan A, "A: core first" (3 Dec 2026): the core
review on the preview by 17 Dec 2026, cost, IPS, Current vs Sample and MF Analysis in the week of 16 Dec, rebalancing about
mid-January, Review Only use by analysts in early January, the full switch-over not before February; the owner's goal is to
start using the new dashboard in the first week of January 2027. On the preview: section 4 (scope picker, equity and debt
look-through, fund overlap) and the fund houses on section 2. Built and not on a screen: the tax engine (round 7c), the
observation framework, composition and ten rules, the classifier, the validation catalogue (three parts), the drawdown map,
the deck frame (two parts). Dates the Moderator asked of the owner: the tax questions by 7 Dec, acceptance of test build 1 by
8 Dec, the drawdown index choices by 9 Dec, a real Screener pack by 10 Dec, the release decision (D-024) by 20 Dec.

The roadmap's chain (07-implementation-roadmap.md §4) is a plan order [V]. The code dependencies are looser [I]:

```
M2.1a S1 merge -> M3b performance -> M4b scopes and overlap -> M5b rules and snapshot -> M8 rebalancing -> M9b deck -> M15
        ^ M3a returns core (B), M4a look-through maths, M5a framework run in parallel before it
M3a -> M7a engine; M7a and M7b cost/IPS/CVS/MFA feed M8; M6, M10, M11, M12, M13, M14 run off the path
```

**Status, 27 Nov 2026 (registers-6) [V git log --first-parent origin/main]:** test build 1 is complete on `/next/`: M2.1
(wired, PR #54), M3a (wired, PR #51) and M3b (views PR #59; data engines PR #61, not wired) are merged, and the side-by-side
kit compares the two builds on fund matching and every performance bucket (PRs #60, #62, #63). The owner's acceptance
(Gate E) is pending. Since then the M3b follow-up (PR #65) and M7a round 2 (tax, PR #67, not wired) merged on 27 Nov 2026, and the direct-equity CAGR's review conditions of PR #61 (PR #68), the build fix (PR #71) and M7a round 2c (tax, PR #72, not wired) on 28 Nov 2026; then the M3b footnote round (PR #73), the M3b follow-up round 2 (PR #74) and the M7b tax seam (PR #76, not wired; KI-340 fixed in it); then M7a tax round 3 (PR #78, not wired), the owner-approved alias lines 18 to 22 (PR #79), the M10 intake service (PR #80, not wired) and the base-file template download with Account Name (PR #81). Before the tax engine is wired: the conditions of the new-build reviewer's Gate B of the M7b seam (28 Nov 2026) were met in PR #78 (a not-worked client reads "not known", never 0, in the family harvest figures; the harvest uses the tax rates of the as-on date, or says "not available" before the rate table takes effect; the 16-source search limit, the family coverage mark, the unreconciled label naming its kind, round 2c's L1 and L2, one more test), apart from the contract fields (nullable tax positions and harvest results, the merger answer in the tax inputs), which come in contracts-4 (tax round 4), and the owner questions still open on tax (Q-52 with a part year, statement sales after the as-on date, an ambiguous one-into-one switch, Q-T5 with round 2c's L3, B1d); and the tax finding W-1, binding before wiring and tax round 4's first item: for Commodity ETF, International ETFs, Commodity MF and Global Funds bought from 1 Apr 2023, the new holding periods apply only to sales from 1 Apr 2025, with a gate date per class (the Moderator's decision of 28 Nov 2026, DECISION_LOG section 2.5). Next on this path: the returns note and the new-fund return (in review; defaults pending the owner: under 30 days a dash, a SIF a dash at every age), KI-321, tax round 4 (the tax finding W-1, KI-323, contracts-4), two more tests for the M10 intake service (being added); then look-through and overlap (M4). Still open before the direct-equity CAGR is wired: dates compared as month labels, as the owner answered on 28 Nov 2026; a price source; a parity ledger (the review conditions of PR #61 were met in PR #68). The table below is
the draft's of 24 Nov.

**Update, 3 Dec 2026 (registers-12).** Since the paragraph above: the returns note and new-fund return (PR #83), KI-321
(PR #86), tax round 4 with contracts-4 (PRs #84, #85) and tax round 5 (PR #87) are merged. Tax stays off screen: five
older issues in the engine are to be fixed before it is wired (the first: a harvest saving can show as complete when a
lot is not computed), with the owner's tax questions. M4a (contract I-33 and the look-through engines, PR #91) is
merged and not wired; M4 piece 3 is being built. Conditions for the gate that puts M4 on screen: hybrid funds whose
stored equity and debt weights exceed 100 (owner question open), the rounding of printed totals, and the three open
notes of the look-through's last financial delta.

| Step | Gate to pass | Owner | Earliest | Blocked by |
|---|---|---|---|---|
| 1. M2.1 S1 merged | Gate B GO bound to `aa9c943` [V ARC-02-state.md:187-189]; Gates C, D next; owner demo and "publish" (Gate E) before the merge | NB-02, ARC-02, MOD-03, owner | target Fri 11 Dec [I from the M2 sprint plan] | OPS-01 merge identity; owner "publish" |
| 2. I-28 row ("types frozen, semantics versioned"), I-29 widening decision, I-30 with C-01, I-41, I-42, I-43 on main | contract PRs; byte-identical `/next/` for C-01; independent Gate C | MOD-03 | week of 30 Nov [I] | none for the M2-tied contracts; I-31, I-32, I-33, I-35, I-45 wait on phase approval |
| 3. M3a returns core | Gates A-E, financial review | NB-03 PROPOSED | after phase approval, the chat opening, and the I-31, I-32, I-45 type files | phase approval; chat opening (owner action if needed); the KI-186 acceptance part waits on LP-01 merging [V roadmap:210] |
| 4. M3b performance | Gates A-E | NB-02 | after step 1, M2.3 and M3a | M2.3 merge; phase approval |
| 5. M4a/M4b | Gates A-E | NB-02 | after step 4 | phase approval; Q-24 for real PMS/AIF data only |
| 6. M5b | Gates A-E | NB-03 or MOD-03 | after steps 4-5 | phase approval (D-030 approved) |
| 7. M7a/M7b | Gates A-E, financial review | NB-03 | M7a reader after phase approval; M7a engine after M3a (I-32) | **M7a:** PD-16 items 1 to 7 (1, 2, 6, 7 calculation logic; 3 privacy; 4, 5 outside answers) [V DECISION_LOG.md:548-560]; LP-01 merged so I-21 is stable [V project-control/INTERFACE_CONTRACTS.md:57]. **M7b:** M2.1b and its owner blockers (correction-order question, PD-36, S2-Q3), PD-05, PD-10 |
| 8. M8 | Gates A-E | to be assigned | after 6, 7 | PD-37 (default yes); phase approval. No M11 dependency: the roadmap's M8 scope names none [V roadmap:300-322] |
| 9. M9b, M15 | AC-20; all 24 AC; owner sign-off | MOD-03 | last | REQ-021 sign-off, PD-26, PD-32, and the release blocker KI-369: IT confirms the Excel library file (SheetJS 0.20.2) before the new dashboard replaces the live one (the owner's ruling of 4 Dec 2026) |

**Biggest risks on this path:**
1. **M2.1 S2a (matcher corrections) sits behind the live page's queue.** Under D-028 a calculation correction goes to the
   live page first [V DECISIONS.md:268-272; M2-PLAN-v2:185-189]; new-build first needs an owner exception, and PD-28 as
   written covers only C2-C6 [V DECISION_LOG.md:668-680]. The live queue is LP-01 then LP-02. Mitigation: M3b and M4
   build on S1 (parity matcher); S2a is recorded in I-28 as a scheduled breaking change, and consumers re-baseline their
   known answers in the S2a PR; the owner card asks the correction-order question separately from PD-28.
2. **0 of 385 parity rows are at "parity"** [V]. Mitigation: each milestone moves its rows when its ledger proves them
   (NB-FU), so M15 is not one large audit.
3. **Review throughput.** One Guardian and one heavy test process at a time limit merges [I]. Mitigation: ARC-03
   PROPOSED for the new build (not the rule-10 Guardian); one heavy run at a time.
4. **Planned inputs not in git:** `data/owner/*`, the KA known-answer file [V]. (Unzip is not a risk: the vendored JSZip
   is decided [V roadmap:334].)
5. **Phase approval.** Without the owner's answer, nothing beyond M2 starts [V OWNER_DECISIONS_MOD-03.md:35].

## 2. Live page through the December window

**The owner's ruling of 3 Dec 2026, "Pause one day only", replaces the window rule below** (the Moderator's note; the owner's
words are in DECISION_LOG section 2.4): new-app work keeps merging to the preview through 13 to 19 Dec; merges stop only on the
day the refresh itself is merged and published, and every open branch takes main after it. The rule that follows is kept as the
draft's record.

**Status, 27 Nov 2026 (registers-5) [V git log --first-parent origin/main]:** steps 1 to 5 are done: LP-01 (TA-03)
merged in PR #36 and registers-4 in PR #42. Since then KI-032 (PR #47), KI-301 (PR #53) and LP-16b (PR #50) went live
on the owner's word (live page `04079A77`), and the runbook's risk chain merged (PR #56), so step 6's preparation is
done: the refresh waits for the owner's files (about 13 to 17 Dec). Step 7 stays after the window. The table below is
the draft's of 24 Nov.

| Step | Owner | When | Blocked by |
|---|---|---|---|
| 1. LP-01 take-main: done, committed as `d7683a0` (merge of `8cb775e` and `0e483b6`, 24 Nov 23:16; 86 commits ahead of origin, unpushed) [V git] | EX-02 | done | none |
| 2. LP-01 Gate A with a from-scratch replay of `tools/patches/*` in file-name order (the tax patches dated 2026-10-27 now sort before three patches from 22-23 Nov that also edit block 07 [V names; I risk]); the replay moves the I-43 parity bases | EX-02 | this week | none |
| 3. LP-01 Gates B, C, D | ARC-02, MOD-03 | before 13 Dec if possible | OPS-01 |
| 4. LP-01 Gate E and publish | owner | before 13 Dec, otherwise after the window | PD-01, PD-04, PD-44; the owner's "publish" |
| 5. OPS-02 registers-4 merged (sanitised; names ARC-02 as ARC-01's rule-10 successor) | MOD-03 | right after LP-01 | step 4 |
| 6. December refresh (LP-21): runbook updated (LP-19, merged before about 13 Dec), October archived, November inbox open | EX-02 (MOD-03 or EX-03 PROPOSED for the runbook before the window) | prep now; files due about 13-17 Dec [I] | owner files; "publish" |
| 7. LP-02 TA-05, then LP-06 batches | EX-02 | after the window | step 4 |

**Window rule [V owner M2 approval: sprints "pause for the monthly refresh windows", OWNER_DECISIONS_MOD-03.md:47; dates I]:**
no code merges during the refresh window (about 13-19 Dec); every open branch takes main after the refresh merges.
M2.1 S1 aims to merge before it. AC-22 (CI change) is scheduled outside the window: before 13 Dec or after the
refresh merges.
