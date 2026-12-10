# CR-0014: Market Update slides for Dec 2026 (slides only)

- **Requested:** 10 Dec 2026 by the owner: "Update the monthly outlook pager attached in the current live review dashboard,
  do it quickly and replace the old ones without changing anything else."
- **Built:** 10 Dec 2026 on branch `data/2026-11-outlook-dec` from `main` `d38d82c`, by the slides-only route of
  `docs/MONTHLY_REFRESH.md` Step 3 (no Office, no COM).
- **Status:** live on 10 Dec 2026 (PR #178, merge `5367b65`). The page as served after the merge is 16,545,749 bytes, MD5 `4ec2ad593398926d30ef18ef73f03afc`
  (read back by fetching the live page); `/next/` is unchanged at 12,458,696 bytes, SHA-256
  `3cb8a03bb20563022f128e30f5fb09fd696687e91c22f0e9a3777141c488588e`.

## Scope

- The six embedded Market Update slides (`MARKET_UPDATE_IMAGES` in `index.html`, deck slides 2 to 7 of the PowerPoint
  export) are replaced by the six pages of the owner's PDF "Monthly Outlook Pagers- Dec 2026.pdf" (November 2026 data),
  in the PDF's order: equity, institutional activity, debt, gold, Brent crude, overall market.
- The Market Update caption changes from "Embedded default · Nov 2026 (6)" to "Embedded default · Dec 2026 (6)", and its
  × reset from "Embedded default · Nov 2026" to "Embedded default · Dec 2026".
- **Non-goals:** nothing else. No REFDATA block, `DATA_DATES`, `MF_ER_TABLE`, code, `data/refdata/` or `/next/` change.

## Decisions

- The owner, 10 Dec 2026, on the slides' gold prices and US-dollar figures (slides 3, 4 and 5): "Yes, as they are
  (Recommended)". The slides are shipped as supplied; nothing on them is corrected.
- The record goes in the 2026-10 refresh log as section 4c, on the model of section 4b (the moderator), not in a new
  2026-11 log.

## Changes

- `index.html`, written only by `buildtools/build_refresh.js` (an empty `--src`, `--slides`) and
  `buildtools/splice_refresh.js --data-only --label "Dec 2026"`: MD5 `04079A77756282B284016FBFB02212C0` →
  `4EC2AD593398926D30EF18EF73F03AFC`, 16,416,337 → 16,545,749 bytes.
- Records: `docs/refresh-log/2026-10.md` section 4c, `CHANGELOG.md`, `docs/PROJECT_STATE.md`, this record and its row in
  the README.

## Verification

Section 4c of the refresh log: the source and image hashes, the rehearsal (the live six slides rebuilt and spliced gave
a byte-identical `index.html`), a byte comparison of the old and new page outside the image array (only the two caption
labels differ), the six embedded images equal to the staged files in order, and the checks in IST and UTC.

## Records

`CHANGELOG.md`, `docs/PROJECT_STATE.md`, `docs/refresh-log/2026-10.md` (section 4c), this record.
