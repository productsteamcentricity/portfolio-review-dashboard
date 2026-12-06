// The sheet count of a workbook, learned BEFORE the full parse (W-65). The workbook readers (workbook.ts,
// load-monitor.ts, client-workbook.ts) used to parse every sheet and only then compare the number of sheets with their
// limit, so a file of 10,000 empty sheets held the page for half a minute before it was refused. SheetJS's names-only
// pass (`bookSheets`) reads the workbook part alone (measured in Node: 10,000 sheets in about 0.2 s against about 21 s
// for the full parse), and its SheetNames come from the same workbook part as the full parse's.
//
// Only an early refusal: the readers keep their after-parse checks as the authority, and use this count only to refuse
// with the same reason and words as those checks. Inputs that are not zips (an old .xls, text) and zips the names-only
// pass cannot read return null, so they keep today's path and outcome exactly.
//
// The cell limits have no such pre-check: no count of bytes in the zip proves a number of cells (a sheet's XML may hold
// any number of bytes that are not cells, such as long text or whitespace), and the count itself needs the sheet parsed.
// Pure: SheetJS is passed in.

/** The part of SheetJS this module uses. */
export type NamesOnlyReader = { read(data: Uint8Array, opts: Record<string, unknown>): { SheetNames?: unknown } };

/** True when the bytes start as a zip (local file header "PK\x03\x04"): .xlsx, .xlsm and .xlsb are zips. */
export function isZip(bytes: Uint8Array): boolean {
  return bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
}

/** The number of sheets the workbook declares, without parsing any sheet; null when not a zip or not readable this way. */
export function sheetCountBeforeParse(xlsx: NamesOnlyReader, bytes: Uint8Array): number | null {
  if (!isZip(bytes)) return null;
  try {
    const wb = xlsx.read(bytes, { type: 'array', bookSheets: true });
    return wb && Array.isArray(wb.SheetNames) ? wb.SheetNames.length : null;
  } catch {
    return null;
  }
}

/** The words of every reader's sheet-limit refusal (one text, before and after the parse). */
export function sheetLimitMessage(count: number, maxSheets: number): string {
  return `the workbook has ${count} sheets, above the limit of ${maxSheets}`;
}

/** True when the names-only pass shows more sheets than `maxSheets` (so the full parse would be refused for it). */
export function overSheetLimit(count: number | null, maxSheets: number | undefined): count is number {
  return count !== null && maxSheets !== undefined && count > maxSheets;
}
