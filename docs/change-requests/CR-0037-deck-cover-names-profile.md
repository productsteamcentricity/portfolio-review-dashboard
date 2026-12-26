# CR-0037: the client-ready deck of the new dashboard, batch 3: cover, names, risk profile, dividers, market and closing slides

- **Asked:** the owner's brief of 26 Dec 2026 (the record of batch 1 is [CR-0035](CR-0035-client-ready-deck.md)).
- **Status:** in review (W-261).
- **Scope:** the new dashboard only. No figure is changed. The current dashboard's page and its data are not touched.

## The deck

| Slide | Rule |
| --- | --- |
| Cover C-01 | Redrawn as shapes to the client deck's measured geometry, the logo in its black form at the upper right. One text box: "PORTFOLIO REVIEW" 44 pt, the chosen name in capitals 28 pt, the as-on date 16 pt ("5 March, 2031"). No name chosen: no name line. No date: no date line |
| Title C-02 | A toggle, off by default: the cover carries the name and the date. What it alone prints: the family label, and at a client's or a distributor's scope that scope's name |
| Dividers C-03 | Redrawn as shapes, the title as editable text (53 pt; the two long titles 40 pt), the logo on its black plate. The disc, the ring and the title are the slide's; the band, the thin line, the plate and the logo are the layout's |
| Market Update C-04 | Charts, tables and texts at the measured places and sizes; the months of Institutional Activity at the top; no footnote (it replaces D201). Data and static artwork as they were |
| Disclaimer C-05 | The measured frame, the approved text at 14 pt with an empty line after its first paragraph |
| Closing C-06 | Thin bands, the photograph at the left, "THANK YOU" 70 pt, the logo in its black form under it |
| Holdings C-21 | Only its title: "Portfolio Holdings: <name>"; without a name, or with one too long for the title's line, "Portfolio Holdings" |

An en or em dash of the market texts and of the disclaimer is drawn as a hyphen (CR-0035's rule); the texts themselves are unchanged.

## The name

Section 1 lists the names the base file holds once it is read (its clients, then its account names, each once, with no type: the file
gives none). The analyst ticks one or more, or types a name, which is then printed in place of the ticks. Several are joined
"A, B & C"; more than 120 characters together print nothing, and the screen says so. The choice is this family's: a new base file and
Remove clear it, and it is never kept in the browser. The file's title property carries the name, else a family label the analyst
typed; it no longer starts with the default "Family".

## The risk profile

The profile starts on none (it started on Balanced). Section 1 asks for it beside the file; section 2's IPS table shows and changes the
same value. The sentences that worded a profile from the equity share (85, 60, 40%) no longer do so.

| Place | None chosen | One chosen |
| --- | --- | --- |
| Section 2, IPS | the choice and one line; no band, actual or verdict | the table, as before |
| Section 2 and slides C-07, C-08: the Asset Allocation sentence | "The portfolio holds ..." | "The portfolio is reviewed against the <name> risk profile, with ..." |
| Section 3, "Portfolio at a glance" | "The overall portfolio holds ..." | "The overall portfolio is reviewed against the <name> risk profile, with ..." |
| The CIO pages | the tests that need a profile are not run, the others use the framework's own limits, named as limits and not as a profile's | as before |
| Slide C-12 | unavailable, with its reason | a toggle, as before |

## The logo

The browser's stored choice has a new name (`prd.next.v1.logo-2`). A choice stored under the former name is removed at the first read and
not used, so the page starts once on the Invictus logo. A logo chosen afterwards is kept as before.

## Artwork

No picture was added. The logos and the closing photograph are the repository's own.

## The current dashboard

Its insights bundle is unchanged (`scripts/build-insights-legacy.mjs --check`): the colours and type sizes of these slides are in
`config/deck-tokens.json` and the C-02 toggle in `client-plan.ts`, as CR-0035 keeps them. The chosen name and the chosen profile are not
in the bundle.

## Tests

`tests/unit/views/profile-none.test.ts`, `tests/unit/views/deck-names.test.ts`, `tests/unit/ui/review-choices.test.ts`, and the measured
places in `tests/exports/pptx/deck-frame.test.ts`. The gaps C-04 and C-05 (a dash) are closed in `tests/acceptance/deck-client-ready.test.ts`.
The object ceilings of C-01 (4 to 7) and C-03 (6 to 7) rise: the measured artwork has more shapes than the placeholders had.
