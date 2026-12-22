# CR-0025: three IPS model profiles the analyst chooses between and can adjust (new dashboard)

- **Asked:** 21 Dec 2026, the owner: "I will share the model portfolios and you can store the category allocation for the three
  profiles same and give the analyst an option to choose between balanced, conservative and growth and post that analyst can
  still choose and enter their own numbers."
- **Status:** in review, in one combined release, `release/batch-4` (CR-0020 stages 2 and 3 and the current dashboard's pages 1 and 2, CR-0022, CR-0025 and CR-0027 together), until the Moderator marks it published (branch `feat/cr0025-model-profiles`, merged with
  main of 21 Dec 2026, which carries the CIO observation pages, CR-0020). The owner confirmed on 22 Dec 2026: three profiles,
  Growth at 80% to 100% equity (the Aggressive bands under the name Growth), the two middle profiles dropped. The owner's model portfolios have not arrived: the mechanism is
  built so that only the data file changes when they do. `index.html` is unchanged; the current dashboard follows only on the
  Moderator's word.

## What changes on the new dashboard (section 2, IPS Profile Compliance)

1. **Three profiles:** Conservative, Balanced (a new family starts on it, as before) and Growth. Before this change the table had
   five profiles (Conservative, Moderately Conservative, Balanced, Moderately Aggressive, Aggressive). The three carry the
   Conservative, Balanced and Aggressive bands; the Aggressive bands are carried under the name Growth, **which the owner
   confirms**. The two middle profiles are no longer offered.
2. **One data file:** `data/owner/model-portfolios.json` holds, per profile, the band of each of the 28 IPS rows and a category
   allocation table (a target percent and an optional min and max per category). Every category row is "not set" today: a named
   gap, never a number. `app/src/engine/ips-profiles.ts` reads and checks the file; a bad file is refused whole (targets that do
   not add to 100, a min above its max or its target, an unknown category or limit, a band that does not read, a partly set
   allocation).
3. **Adjust:** a fold below the profile choice where the analyst overwrites any band and any category target for this family.
   A value typed is marked "analyst's own" with the profile's value beside it and a "Reset to profile" control; "Reset everything
   to the profile" clears them all. A value that cannot be taken changes nothing and the box says why: a min above the max, a
   percent above 100, a modified duration above 50 years (the longest government bond issued in India runs 50 years), a cost
   ceiling that is not whole basis points or is outside 1 to 1000 bps a year. The data file is checked against the same limits.
   A change of profile resets every value of the analyst's (D261): one line beside the profile choice says what was reset
   (each row and its former value), and the Audit Log records it. A new base file and Remove start again from the profile
   (KI-001).
4. **Every reader follows the one resolved profile** (`resolveIps`: the profile with the analyst's values on top): the IPS table
   and its status, slide C-12, the Portfolio Cost row's ceiling and the category allocation table, and the two CIO observation
   pages (below).
5. **The deck and the workbook say it:** when anything is changed, slide C-12's title reads "<profile> profile, adjusted by the
   analyst", each band the analyst changed carries a superscript "a" in its cell, and its footnote explains the mark and lists
   each change; the workbook's Audit Log (and the deck's audit) carries one entry with the same
   words and the list of changes.
6. **Category allocation against the model:** actual percent by category against the target and range, the difference in basis
   points and in money, and a status where a range is given. Shown only when a target is set (the profile's model, or the
   analyst's own targets); otherwise one line: "Model allocation not loaded for the Balanced profile: the owner's model portfolio
   has not been entered yet." The rows are the categories the dashboard already uses: the Performance tables' groups for equity and
   debt funds (`app/src/config/performance.json`), shares and debt held directly, Hybrid, Gold and commodities, REITs and InvITs,
   PMS, AIF, SIF and Cash. A holding in no row is counted apart with its reason, never guessed into one. Cash has no class in the
   base file, so its actual is a dash with that reason. The table is on the screen only, not on a slide.

## Decisions (the worker's, for the Moderator to confirm or overturn)

- The Aggressive bands become Growth (the ticket's rule); the two middle profiles are dropped.
- A change of profile resets the analyst's values (D261, the Moderator's decision, listed for the owner to overturn): a value
  set against one profile's band is never carried to another.
- A debt fund whose category matches only the Performance table's catch-all line is in no row (not guessed into "medium to long").

## The CIO observation pages (W-241)

Pages 1 and 2 (section 3 and section 4, slides C-44 and C-45, their workbook sheets) read their IPS limits and bands from the
same `resolveIps` as section 2: `app/src/insights/next-adapter.ts` `profileFrom` and `ipsFrom` take the chosen profile and the
analyst's values (`state.ipsAdjust.overrides`, passed by the store's `cioRunOfState` through `views/cio-pages-vm.ts`). On every
scope a sentence that names a band, a limit or the cost ceiling prints the IPS row's figure, with the row's verdict. Once the
analyst has changed a value, the pages name the profile "<name> (adjusted by the analyst)" (for example "the Balanced (adjusted
by the analyst) profile's ceiling of 200 basis points"), so a band of the analyst's is never given as the house profile's;
unchanged, the name alone, as before. With the default profile and nothing changed the pages print what they printed before
this change: texts, slides and workbook, byte for byte on both parity books.

The representative CIO books (`tests/fixtures/cio-representative-books.ts`) were written for five profiles: a book for
Aggressive is on Growth (the same bands), one for Balanced on Balanced; the books for Moderately Conservative and Moderately
Aggressive are on Balanced with the analyst's own values on each row where those bands differed, so their figures and
verdicts stay; only the profile's name in two pinned findings changes.

A value equal to the former profile's band is cleared by a change of profile but not listed in the reset line: it was never
shown as the analyst's own (no mark, not on slide C-12, not in the Audit Log), so listing it would name a change nobody saw.

## Tests

`tests/unit/insights/cio-ips-profiles.test.ts` (W-241: the CIO pages against the IPS section on both parity books, every scope
and profile; an analyst's band and a reset; the default against main, then on `release/batch-4` (W-243) the ten CIO pages against
the batch's step 2, `tests/parity/cio-batch4-step2-pins.json`);
`tests/unit/views/ips-model-profiles.test.ts`; `tests/parity/ips.parity.test.ts` (the three profiles' bands against the live
table, row for row); `tests/unit/views/ips-controls.test.ts`, `tests/exports/pptx/c12-ips.test.ts`,
`tests/unit/ui/deck-picker-memo.test.ts` updated for three profiles.

## What the owner sends

One table: for each category row and each profile, a target (0 where the profile holds none; the targets of a profile add to 100) and, if he wishes, a min and a max. The note that lists the rows
is kept outside the repository with this change's report.
