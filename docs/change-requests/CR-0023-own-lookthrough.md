# CR-0023: a holding's look-through is a holdings list of its own scheme

- **Asked:** 18 Dec 2026, the owner, on fund-name matching: check every fund and section, so that each fund's figures are its
  own. This change covers the look-through on the current dashboard; CR-0021 covered performance, Direct plans, risk, expense
  ratios and managers.
- **Status:** built on `fix/cr0023-own-lookthrough`, on top of CR-0021; goes live only on the owner's "publish".
- **Review:** one independent review (code and finance together).

## The rule (current dashboard; the new dashboard already reads it so)

A mutual fund's equity, debt or hybrid look-through is a record of its own scheme, or none:

1. a record the analyst uploaded in the session is tried first, by name, as before;
2. a pinned name, or a record whose normalised name is the holding's (also with the word "Fund" left out);
3. a record of the scheme of the holding's performance record (its row in the Performance Sheet): the same normalised name, or
   the record the new dashboard joins to that performance record;
4. if the name matches no record at all: the record joined to the holding's performance record, if there is one;
5. otherwise none. The holding is listed under its sleeve as "No MF analytics data for this scheme" and is not counted in the
   sleeve's exposure, market-cap, sector, company and overlap figures, as for any fund without data.

One scheme is one normalised name: the plan and option words (Regular, Direct, Growth, IDCW) are not part of it, so all plans
and options of a scheme share one portfolio and one list. A different scheme has a different name. PMS and AIF look-throughs are
unchanged.

## Measured both ways (CLAUDE.md rule 4)

Over the union measurement of CR-0021 (`tools/cr0021-union/`, 72,317 spellings; `lookthrough.js` for the look-through rows), the
page's record on CR-0021's page against now, by block:

- Spellings that read their own scheme's list read it now: equity 35,297 of 35,297; debt 11,456 of 11,469; hybrid 6,168 of 6,174.
  The 19 that do not are spellings with a word other than "Fund" left out or doubled, for schemes whose performance row reads
  another scheme or none; the new dashboard reads none for each of them too.
- Spellings that read another scheme's list read none now: equity 594, debt 190, hybrid 961.
- Spellings that read another scheme's list before and after (the record is the same): equity 401, debt 99, hybrid 33. In 141 of
  them the list is of the same scheme under another spelling or option. In the others the holding's performance row itself
  reads that scheme (names that leave out the word ETF or Index Fund, sub-plans, former names; the rules of CR-0021 decide the
  performance row), and the look-through follows the performance row.
- The other records of the union (performance, Direct, SIF, risk, expense ratio, managers) do not change.

## Patch script and tests

`tools/patches/2026-12-21-cr0023-own-lookthrough.js` (applied to the page of CR-0021 it gives the page of this change byte for
byte). `tools/regression/CR-0023-own-lookthrough.js`.
