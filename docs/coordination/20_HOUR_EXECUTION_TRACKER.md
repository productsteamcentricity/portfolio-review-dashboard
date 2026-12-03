# 20-hour execution tracker (directive of 2 Dec 2026, PD-70)

Prepared on 3 Dec 2026 (records round 12) from the Moderator's window report and question list of 2 Dec 2026. The window
opened about 17:20 IST on 2 Dec; work stopped at 21:25 IST. State after the window is marked "3 Dec".

## Workstreams

| Workstream | Owner | Current task | Status | Dependencies | Output | Test status |
|---|---|---|---|---|---|---|
| Moderation and merges | MOD-06, then MOD-07 (3 Dec) | gates, merges, owner questions | active | - | five merges | CI on each merged tree |
| Tax engine | NB-03 | round 5 | merged, not wired | tax wiring conditions; owner tax questions | PR #87 | full suite IST and UTC (CI) |
| Uploaded monitor's price day | NB-06 | stated date not a price day | merged | - | PR #88 | same |
| Screener-content guard | NB-06 | D-026 guard | merged | follow-ups below | PR #90 | same |
| M4a look-through | NB-08 | contract I-33 and engines | merged, not wired | owner questions on hybrid weights and gold bonds | PR #91 | same |
| KI-325 matching fix | NB-05 | alias fallback | merged, on `/next/` | - | PR #89 | same |
| M4 piece 3 | NB-09 (3 Dec) | overlap, fund houses, scopes | being built | main `57216a7` | not yet | not yet |
| Page lane | NB-07 (3 Dec) | plan for M4's screens, then the Screener pack on screen | plan first | owner questions on hybrid weights and gold bonds | not yet | not yet |
| Reviews | ARC-05, ARC-06 (3 Dec) | next Gate B | ready | a Gate A | - | - |
| Records | REC-01 (3 Dec) | records round 12 | this record | - | docs | docs checks |

## Record

- **Modules completed in the window:** tax round 5; the look-through contract and engines; the price-day rule; the
  Screener-content guard; KI-325.
- **Modules in progress (3 Dec):** M4 piece 3.
- **New workstreams started:** M4 engines (NB-08) in the window; ARC-05, ARC-06, NB-09, MOD-07, NB-07 and REC-01 on
  3 Dec.
- **Modules integrated:** PRs #87, #88, #90, #91, #89. One changes what a user sees on `/next/` (#89).
- **Tests completed:** for each merge the full suite in IST and UTC in CI, the build's SHA-256 predicted by the reviewer
  and matched by CI, and both pages read three times.
- **Outstanding defects:** KI-342 to KI-348 (six are live-page defects, KI-343 to KI-348); KI-325's residuals; KI-324
  (P2, a note for the owner to word).
- **Blocked or waiting:** M4's totals on screen (hybrid weights), one exclusion line (gold bond), tax on screen.
- **Critical-path progress:** M4 pieces 1 and 2 of 3 done; M4 screens, M5, M6, M7 on screen, M10 on screen and M12 not
  started in the window.
- **User decisions pending:** [PENDING_USER_INPUT.md](PENDING_USER_INPUT.md).
- **Chat branches investigated:** [CHAT_BRANCH_DIAGNOSTIC.md](CHAT_BRANCH_DIAGNOSTIC.md).
- **Context-compaction events in the window:** not verified (not recounted).
- **Chats replaced:** [CHAT_SUCCESSION_REGISTER.md](CHAT_SUCCESSION_REGISTER.md).
- **Token-efficiency changes:** [RESOURCE_EFFICIENCY_LOG.md](RESOURCE_EFFICIENCY_LOG.md).

## Next executable tasks

1. M4 piece 3 (NB-09), reviewed by ARC-06.
2. M4's screens on contract I-33, then the Screener pack on screen (NB-07), as the owner questions allow.
3. Then, in parallel as the coding map allows: the observations framework (M5a) and the Excel model (M6).
4. Before tax is wired: the five older issues in the tax engine.
5. Screener guard follow-ups: measure the real packs again at main (counts only); the reviewer's notes on container
   kinds and Office files.
6. Not ruled: two existing behaviours around alias line 17.
7. Page lane notes: a stale comment in the performance sources file; the caption and footnote can show different dates
   for one uploaded monitor.
