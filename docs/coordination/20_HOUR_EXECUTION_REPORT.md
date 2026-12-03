# 20-hour window: execution report

Written by the Moderator (CHAT-019, MOD-06) on 2 Dec 2026 at 21:30 IST; this repository copy was prepared on 3 Dec 2026
(records round 12). The window opened about 17:20 IST and work stopped at 21:25 IST, about four hours in, for the
reasons in section G. Five pull requests were merged to the new app's preview. The live page was not touched.

## A. Overall progress

- **Start (17:26 IST):** main `eb9b2cf`, no open pull request, `/next/` 5,171,226 bytes, live page MD5
  `04079A77756282B284016FBFB02212C0`.
- **End (21:23 IST, three reads of each page):** main `57216a7800763e0329dffaf0db4ab78a7bf6f5a4`, no open pull request,
  `/next/` 5,174,210 bytes, SHA-256 `766e5c53ebee5c376cf8913075644e845059fd793c2576fce99c7b5bf3072970`; live page
  16,416,337 bytes, MD5 unchanged.

| PR | What | Visible on `/next/`? |
|---|---|---|
| #87 | tax engine round 5, the last fixes before tax can be connected | no (tax not on screen) |
| #88 | an uploaded monitor's stated date is no longer a price day | no visible change on the test book |
| #90 | a guard that refuses MF Screener pack content in the repository | no (tooling) |
| #91 | M4: the look-through contract and engines | no (not connected) |
| #89 | KI-325: an old scheme name written "Multi - Cap" no longer takes another fund | **yes** |

- **Outstanding modules:** M4's third piece (overlap, fund-house concentration, scopes) and its screens; observations
  (M5); the Excel model (M6); tax on screen (M7, waits on owner answers); the Screener pack on screen (M10); history
  (M12). None was started in the window.

## B. Parallel execution

- One new chat (CHAT-020, M4 engines): contract and look-through engines in about an hour, then stopped for size.
- Both reviewer chats were over their size limit before reviewing. Every review was then done by a fresh independent
  review agent, one per piece, on the strongest model and not told the expected result. **This was the Moderator's
  default, pending the owner**, not an owner's ruling.
- Nine reviews and re-checks, four fix rounds and two financial re-checks ran this way, up to five at once.
- Three chats waited as cards (page-code reviewer, engines reviewer, M4 overlap builder). Since: started on 3 Dec.

## C. Full-stack development

- Engine side: tax round 5; the look-through contract and engines; the price-day rule; the alias fallback (KI-325).
- Screen side: nothing new; the page lane's chat retired after KI-325. Since: a successor opened on 3 Dec.
- The Moderator made five merges with their checks, four change-log merge steps and the rulings; no feature code.

## D. The "20 branches" diagnostic

See [CHAT_BRANCH_DIAGNOSTIC.md](CHAT_BRANCH_DIAGNOSTIC.md). The number 20 was not reproduced and the symbol beside the
Moderator chat could not be inspected (screenshot requested).

## E. Code and repository

- Main `57216a7`, the last stable preview. No uncommitted work of the Moderator's; no open pull request.
- Local-only branches of the five pieces hold nothing beyond what is merged.
- Known issues added: KI-342 to KI-348 (found by the look-through comparison; six are defects of the live page).
- Records not then updated (contracts register, chat register, these coordination files): done in records round 12.

## F. Testing

- Each merge: the full test suite in both time zones on the merged code (CI), the build's fingerprint predicted by the
  reviewer and matched by CI, then both pages read three times.
- Found in review before merge and fixed before it: a zipped pack under another name passed the Screener guard; the
  look-through contract could not record a partly resolved fund of funds; the record of differences from the live page
  was incomplete; KI-325's fallback could send a name with nested or crossed brackets to another fund.
- Not verified: the Screener guard has not been measured again against the real packs in its final form.

## G. Resource efficiency

See [RESOURCE_EFFICIENCY_LOG.md](RESOURCE_EFFICIENCY_LOG.md). Weekly usage went from 1% to 23% (29% on the strongest
model) in about four hours, mainly through very large restarted chats; work stopped there rather than spend the week's
allowance. Compaction events in the window were not recounted. Successions:
[CHAT_SUCCESSION_REGISTER.md](CHAT_SUCCESSION_REGISTER.md).

## H. Waiting for the owner's review

- The preview as it stands (test build 1 plus the day's merges); the owner's test sheet has a line for KI-325.
- The Moderator's rulings made in the owner's absence, each marked as the Moderator's:
  [PENDING_USER_INPUT.md](PENDING_USER_INPUT.md) and `docs/project-control/DECISION_LOG.md`.

## I. Next tasks, in order (as written on 2 Dec)

1. Start the two reviewer chats and the M4 overlap chat. Since: done on 3 Dec.
2. A successor for the page lane: M4's screens, then the Screener pack on screen. Since: opened on 3 Dec.
3. A records round. Since: this one.
4. A successor Moderator. Since: CHAT-024 took over on 3 Dec.
5. Then, in parallel as the coding map allows: the observations framework (M5a) and the Excel model (M6).
