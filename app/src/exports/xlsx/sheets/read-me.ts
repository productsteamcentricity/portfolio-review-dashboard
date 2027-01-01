// Read Me and Controls (architecture §14 sheet 1): A Item | B Detail | C Status. The preview marker is the first data
// row of a preview build (D-024, D-039 point 7). No sentence holds an en or em dash (D-029).

import { CIO_STAGE2_READ_ME } from './cio-stage2.ts'; // W-211
import { CIO_STAGE3_READ_ME } from './cio-stage3.ts'; // W-232
import type { BuildContext } from '../overview-workbook.ts';
import type { CellSpec, SheetSpec } from '../spec.ts';
import { numCell, strCell } from '../spec.ts';
import { SHEETS } from '../sheet-names.ts';
import { STATUS } from '../../../model/status.ts';
import { dayToExcelSerial } from '../../../engine/dates.ts';
import { packNotes, RETURNS_NOTE } from '../../../views/performance.ts';
import { MODE_LABEL } from '../../../views/observations-vm.ts';
import { ADVISER_SCOPE_NOTE } from './equity-analytics.ts';
import { noteWords } from '../../../views/note-mark.ts';
import { TAX_TRANSACTIONS_READ_ME } from './tax-transactions.ts'; // CR-0069

export const READ_ME_PURPOSE = 'Portfolio overview of one family: the holdings as loaded, the allocation by asset class, '
  + 'product and liquidity, and the client and distributor allocations. Every allocation cell is a formula over the '
  + 'holdings sheet, so a change there recalculates the overview.';

/** CR-0020 (W-205 round 3): the Read Me line of the two CIO pages sheets. Default awaiting the owner. */
export const CIO_PAGES_READ_ME = 'Portfolio Observations and Funds Doing the Same Job: the two CIO pages for the scope picked on screen, as the screen '
  + 'and slides C-44 and C-45 print them (an analyst\'s edit in place of the engine\'s text, the engine\'s text beside it, and whether '
  + 'the item is in the deck). Under each item of page 1, the figures it rests on, one number a cell with its base; page 2 lists its tables.';
/** W-89: the Read Me line of the Observations sheet. Default awaiting the owner. W-126, D47 (b) (the Moderator's decision under the
 * owner's delegation of 10 Dec 2026; he can overturn it): its last sentence "The scope picked on screen does not change this
 * sheet." is dropped (untrue since the workbook follows the scope, D19). */
export const OBSERVATIONS_READ_ME = 'The observations of section 3 for the family scope, with the text slide C-13 prints for that scope '
  + "(an analyst's edit in place of the generated text, a stale edit set aside, a withheld part marked), and the rules that "
  + 'could not be evaluated.';

/** W-126, D47 (c) (the Moderator's decision under the owner's delegation of 10 Dec 2026; he can overturn it): the Purpose row of a
 * workbook made at a client or adviser scope. */
export const READ_ME_PURPOSE_PICKED = 'Portfolio review of the scope picked on screen, named in the Scope row; the sheets drawn for the '
  + 'whole family are left out, each named below.';

/** W-186 (D213): the Read Me line on each holding's XIRR and BMXIRR with an IRR file accepted. */
export const IRR_XIRR_READ_ME = "A holding matched to transactions of the IRR file shows their XIRR and BMXIRR on every sheet "
  + "but Holdings (as loaded), which keeps the base file's figures as given; a holding not matched shows the base file's.";

/** W-114: the Read Me line of the Fund Houses sheet, modelled word for word on the three look-through lines (D8). */
export const FUND_HOUSES_READ_ME = 'The fund houses of section 2 for the family scope, named in its first row.';

/** W-118b2 (D19; D36's words "the scope picked on screen", the Moderator's decision under the owner's delegation of 10 Dec 2026, he
 * can overturn it): the lines above at a client or adviser scope, "the family scope" read as the scope picked on screen. */
export const PICKED_SCOPE_WORDS = 'the scope picked on screen';
export function pickedScopeLine(familyLine: string): string {
  const out = familyLine.replace('the family scope', PICKED_SCOPE_WORDS);
  if (out === familyLine) throw new Error('read-me: a Read Me line has no family scope to replace');
  return out;
}

export function readMeSheet(ctx: BuildContext): SheetSpec {
  const { vm, build, sources } = ctx.input;
  const rows: CellSpec[][] = [];
  const add = (item: string, detail: string | null, status: string | null = null, detailCell?: CellSpec): void => {
    rows.push([strCell(item), detailCell ?? (detail === null || detail === '' ? null : strCell(detail)), status === null ? null : strCell(status)]);
  };
  // W-118b2 (D19, D24 revised): at a client or adviser scope the rows that describe the sheets drawn for the whole family (the
  // key columns of the formulas, the overview's notes) are not printed. W-126, D47 (c): the Purpose row there has its own words.
  const scoped = ctx.scope !== null;
  const lt = (line: string): string => (scoped ? pickedScopeLine(line) : line);
  if (vm.meta.previewMarker !== null) {
    add(vm.meta.previewMarker, 'This workbook comes from a preview build of the new application. Do not send it to a client.');
  }
  add('Purpose', scoped ? READ_ME_PURPOSE_PICKED : READ_ME_PURPOSE);
  add('Review id', vm.meta.reviewFingerprint);
  add('Family label', vm.meta.familyLabel);
  add('Scope', ctx.scope?.label ?? 'Family'); // W-118b2: the picker's words for the scope (deckScopeOf), as the deck's
  // W-126 fix 1, D51 (the Moderator's decision under the owner's delegation of 10 Dec 2026; he can overturn it): at an adviser
  // scope only, what the scope holds, in the Detail column of the row under the Scope row (no item label: no new words)
  if (ctx.scope?.kind === 'advisor') rows.push([null, strCell(ADVISER_SCOPE_NOTE), null]);
  // W-106 (KI-422): the review mode's label as the screen's mode selector prints it (MODE_LABEL); no mode given: blank,
  // NOT AVAILABLE (never a default label). The milestone text this row held before is dropped (the Moderator's default).
  const mode = ctx.input.mode;
  if (mode !== undefined) add('Mode', MODE_LABEL[mode]);
  else add('Mode', null, STATUS.NOT_AVAILABLE);
  if (vm.meta.asOnDay !== null) add('As-on date', null, null, numCell(dayToExcelSerial(vm.meta.asOnDay), { fmt: 'date', align: 'left' }));
  else add('As-on date', null, STATUS.NOT_AVAILABLE);
  add('Money unit', vm.meta.unit === 'lakh' ? 'Lakh: amounts headed (L) are in rupees Lakh.' : 'Crore: amounts headed (Cr.) are in rupees Crore.');
  for (const s of sources.filter((x) => x.role === 'base-file')) {
    add('Base file', s.fileName);
    add('Base file SHA-256', s.id);
  }
  // M3a returns (NB-03): the transactions (IRR) file, as the base file; no row when none is accepted (bytes as before).
  for (const s of sources.filter((x) => x.role === 'irr-file')) {
    add('Transactions (IRR) file', s.fileName);
    add('Transactions (IRR) file SHA-256', s.id);
  }
  // CR-0069: the capital gains report, as the two files above; no row when none is accepted
  for (const s of sources.filter((x) => x.role === 'capital-gains')) {
    add('Capital gains report', s.fileName);
    add('Capital gains report SHA-256', s.id);
  }
  // W-186 (D213): where a holding's XIRR and BMXIRR come from, once an IRR file is accepted (no row without one: bytes as before)
  if (sources.some((x) => x.role === 'irr-file')) add('XIRR and BMXIRR', IRR_XIRR_READ_ME);
  add('Reference data', 'Not used in this version.');
  // W-79: with a pack in the performance result, the screen's own head line for it (packNotes, never reworded; default awaiting
  // the owner); without one, as before. A loaded pack always gives a note; the gap is only that when the performance calculation itself fails there is no result, so this row still reads "Not loaded." while a pack is loaded, and no pack figure is on any sheet.
  const pack = ctx.input.performance?.pack;
  add('MF Screener', pack ? packNotes(pack)[0]! : 'Not loaded.');
  add('Build id', build.buildId);
  add('Build channel', build.channel);
  for (const l of build.libraries) add(`Library ${l.name} ${l.version}`, l.sha256 === null ? 'npm package, bundled' : `SHA-256 ${l.sha256}`);
  add('How to edit and re-upload', 'Re-uploading an edited workbook arrives in M6. Edits made here are not read back into the review.');
  add('Colour key', 'Asset rows: bold on grey. Grand Total: white bold on black. Negative amounts: red. Missing values: a blank cell with its status in the Status column.');
  if (!scoped) add('Key columns', 'Client Key, Distributor Key, Product Key and Liquidity Key join the formulas to the holdings: '
    + 'C01, D01, P01 and L01 onwards by first appearance in the base file; C00 and D00 when not given.');
  if (ctx.clientSheets.length > 0) {
    add('Client holdings sheets', 'One sheet per client, named after the client: asset classes, products and holdings with their subtotals and '
      + 'Grand Total. A missing value is a blank cell with its status beside it; PARTIAL COVERAGE on a subtotal means it '
      + 'counts only the holdings that have that value, and the notes under the table give the counts.');
  }
  if (ctx.input.performance && !scoped) {
    add('Performance sheet', 'The performance tables of section 5: the Regular list, then the Direct list for the mutual-fund buckets, every row '
      + 'labelled with its plan and the as-on date of its data. Every fund is listed, with or without returns in the data.');
    add('Returns', `${RETURNS_NOTE} The since-inception return of a mutual fund under one year old is shown as an absolute return, `
      + 'and its row\'s Note says so; where the data does not allow that, or does not state how the figure is worked (a SIF), '
      + 'the cell is blank with the reason in the Note.');
  }
  if (ctx.input.observations) {
    // W-89 (E-86): default awaiting the owner (the wording; ticket check W-89 amendment 11).
    add('Observations sheet', lt(OBSERVATIONS_READ_ME));
  }
  if (ctx.input.cioPages) {
    // CR-0020 (W-205 round 3): default awaiting the owner (the wording)
    add('CIO pages sheets', CIO_PAGES_READ_ME);
    if (ctx.input.cioPages.stage2 !== undefined) add('CIO supporting pages sheets', CIO_STAGE2_READ_ME); // W-211: default awaiting the owner (the wording)
    if (ctx.input.cioPages.stage3 !== undefined) add('CIO stage 3 pages sheets', CIO_STAGE3_READ_ME); // W-232: default awaiting the owner (the wording)
  }
  if (ctx.input.lookthrough) {
    // A31: one line per look-through sheet (architecture §14 sheets 7, 8, 9), as the sheets above are described.
    add('Equity Analytics sheet', lt('The equity look-through of section 4 for the family scope, named in its first row.'));
    add('Debt Analytics sheet', lt('The debt look-through of section 4 for the family scope, named in its first row.'));
    add('Overlap sheet', lt('The fund overlap of section 4 for the family scope, named in its first row.'));
    // W-114: the wording of D8, the Moderator's decision under the owner's delegation of 10 Dec 2026 (he can overturn it)
    add('Fund Houses sheet', lt(FUND_HOUSES_READ_ME));
  }
  if (ctx.input.taxTransactions && !('leftOut' in ctx.input.taxTransactions)) add('Tax and Transactions sheet', TAX_TRANSACTIONS_READ_ME(ctx.input.taxTransactions.check.period)); // CR-0069
  add('Sheets in this workbook', ctx.sheets.filter((s) => s !== SHEETS.manifest).join(', '));
  for (const l of ctx.leftOut) add('Sheet left out', `${l.sheet}: ${l.reason}.`);
  if (!scoped) for (const n of vm.notes) add('Note', noteWords(n.text));
  return {
    name: SHEETS.readMe,
    columns: [{ header: 'Item', key: 'item', width: 30 }, { header: 'Detail', key: 'detail', width: 90, style: { wrap: true } },
      { header: 'Status', key: 'status', width: 32 }],
    rows,
    freeze: { rows: 1, cols: 0 },
    filter: true,
  };
}
