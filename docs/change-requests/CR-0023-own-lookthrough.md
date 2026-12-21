# CR-0023: a holding's look-through is a holdings list of its own scheme

- **Asked:** 18 Dec 2026, the owner, on fund-name matching: check every fund and section, so that each fund's figures are its
  own. This change covers the look-through on the current dashboard; CR-0021 covers performance, Direct plans, risk, expense
  ratios and managers.
- **Status:** published on 21 Dec 2026 (PR #278); built on `fix/cr0023-own-lookthrough`, on top of CR-0021; joined with CR-0021 and CR-0024 on `feat/live-batch-3`
  (21 Dec 2026); goes live only on the owner's "publish".
- **Review:** one independent review (code and finance together), and a short recheck of round 2: go, with the follow-ups below.
- **Open follow-ups:** [KI-533](../KNOWN_ISSUES.md) (a scheme name with no record of its own follows its performance match, as on
  main) and [KI-536](../KNOWN_ISSUES.md) (retirement, pension and children's plans with no name match and no performance record).

## The rule (current dashboard)

A mutual fund's equity, debt or hybrid look-through is taken from the record its name matches in the block only when that
record is of its own scheme; otherwise none:

1. a record the analyst uploaded in the session is tried first, by name, as before;
2. a pinned name, or a record whose normalised name is the holding's: the word "Fund" aside, and, when both names are of one
   fund house, that house's own words aside ("Zerodha Life Cycle Fund 2031" is "Zerodha CASE Life Cycle Fund 2031");
3. a record of the scheme of the holding's performance record (its row in the Performance Sheet): the same normalised name, or
   the record joined to that performance record as the new dashboard joins them;
4. if the name matches no record at all: the record joined to the holding's performance record, if there is one;
5. a retirement, pension or children's fund takes only a record of the same kind, house and plan words (Equity, Hybrid,
   Conservative, Moderate, Progressive, Aggressive, the age band and the like), whatever its performance row: "HDFC Retirement
   Savings Fund - Hybrid Equity Plan" reads "HDFC Retirement Fund-Hybrid-Equity Plan", "Tata Retirement Savings Fund - Moderate
   Plan" its Moderate plan; a fund of another kind never takes such a record;
6. otherwise none. The holding is listed under its sleeve as "No MF analytics data for this scheme" and is not counted in the
   sleeve's exposure, market-cap, sector, company and overlap figures, as for any fund without data. The sleeve's list of
   holdings states the market value looked through beside the count: "1 of 2 holdings included in the Equity analysis
   (CMV 10.00 of 20.00 Cr)".

One scheme is one normalised name: the plan and option words (Regular, Direct, Growth, IDCW) are not part of it, so all plans
and options of a scheme share one portfolio and one list. PMS and AIF look-throughs are unchanged.

## What the rule does not decide

The rule takes the holding's performance record as given. Where a name's own scheme has no record in the performance table
and its performance match is the record of a scheme with a longer name (a "Savings Fund" beside the house's "Equity Savings
Fund", one segregated portfolio beside another), steps 3 and 4 read that record's list. That match is CR-0021's; a stricter
fuzzy step for it was measured in this change and is left for the owner's decision.

## Measured both ways (CLAUDE.md rule 4)

Over the union measurement of CR-0021 (`tools/cr0021-union/`, 72,317 spellings; `lookthrough.js` for the look-through rows) and
the review's own sets, the page's record on CR-0021's page against now, by block: spellings that read their own scheme's list
read it now, except a short list of spellings with a word other than "Fund" left out or doubled for schemes without a
performance record of their own (listed in the measurement); every other change is from a list to none. The other records of
the union (performance, Direct, SIF, risk, expense ratio, managers) do not change.

## Patch script and tests

`tools/patches/2026-12-21-cr0023-own-lookthrough.js` (applied to the page of CR-0021 it gives the page of this change byte for
byte). `tools/regression/CR-0023-own-lookthrough.js`.
