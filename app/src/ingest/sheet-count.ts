// The sheet count of a workbook, learned BEFORE the full parse (W-65, W-65b). The workbook readers (workbook.ts,
// load-monitor.ts, client-workbook.ts) used to parse every sheet and only then compare the number of sheets with their
// limit, so a file of 10,000 sheets held the page for half a minute before it was refused.
//
// How: SheetJS's names-only pass (`bookSheets`) on a COPY of the zip that holds only the parts that pass reads. SheetJS
// inflates every entry of a zip it is given, so the names-only pass on the whole file still inflated every sheet
// (10,000 compressed sheets: about 4.9 s). The copy is made from the zip's central directory without inflating
// anything: the kept entries' compressed bytes are copied as they are.
//
// Why the count is exact (SheetJS 0.20.2, its OOXML zip reader with bookSheets): it reads "[Content_Types].xml", the
// workbook part (as declared there, else "xl/workbook.xml", else "xl/workbook.bin"), the external-link parts (inside a
// try whose result is dropped), and the core and extended properties ("docProps/core.xml", "docProps/app.xml"); then it
// returns SheetNames from the workbook part's sheet list (from app.xml only when the workbook part has no sheet list,
// a file the full parse cannot read either). It reads no sheet part. So the copy, which keeps those parts byte for byte,
// gives the same SheetNames as the whole file; a part the copy lacks because the file puts it elsewhere makes the pass
// throw, and a throw gives null. A sheet file that workbook.xml does not declare never counts, on either side.
//
// Only an early refusal: the readers keep their after-parse checks as the authority, and use this count only to refuse
// with the same reason and words as those checks. Null (today's single full parse, unchanged) for: input that is not a
// zip (.xls, text); a zip whose directory does not name "[Content_Types].xml" (.ods, Numbers and other zips: SheetJS
// ignores bookSheets for those and would parse them in full twice); and any irregularity in the zip (keptEntries lists
// them: the copy is an optimisation for plain workbooks only), or an inflate or parse error in the names pass.
//
// The cell limits have no such pre-check: no count of bytes in the zip proves a number of cells (a sheet's XML may hold
// any number of bytes that are not cells, such as long text or whitespace), and the count itself needs the sheet parsed.
// Pure: SheetJS is passed in; no inflate of its own.

/** The part of SheetJS this module uses. */
export type NamesOnlyReader = { read(data: Uint8Array, opts: Record<string, unknown>): { SheetNames?: unknown } };

/** True when the bytes start as a zip (local file header "PK\x03\x04"): .xlsx, .xlsm, .xlsb, .ods are zips. */
export function isZip(bytes: Uint8Array): boolean {
  return bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
}

/** The entries the names-only pass can read; every other entry (sheets, shared strings, styles, media) is left out. */
const KEEP = new Set(['[Content_Types].xml', '_rels/.rels', 'xl/workbook.xml', 'xl/workbook.bin', 'xl/_rels/workbook.xml.rels', 'xl/_rels/workbook.bin.rels', 'docProps/core.xml', 'docProps/app.xml']);

type Kept = { name: Uint8Array; flags: number; method: number; time: number; date: number; crc: number; csize: number; usize: number; data: Uint8Array };

const u16 = (b: Uint8Array, o: number): number => b[o]! | (b[o + 1]! << 8);
const u32 = (b: Uint8Array, o: number): number => (b[o]! | (b[o + 1]! << 8) | (b[o + 2]! << 16) | (b[o + 3]! << 24)) >>> 0;
const latin1 = (b: Uint8Array): string => { let s = ''; for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]!); return s; };

/**
 * W-65d: a WHITE-LIST over every entry name, so that no name can be one that SheetJS's lookup resolves to another (it
 * lowercases, reads a backslash as "/" and drops a leading "Root Entry/"; other variants may exist). Deliberately
 * narrow: an unusual but legitimate workbook only loses the speed-up (null: today's single parse). A name passes only
 * when it uses A-Z, a-z, 0-9, "_", "-", ".", "[", "]", " " and "/"; has no empty path segment (so no leading "/" and no
 * "//"), no "." or ".." segment, and no trailing "/" except on a directory entry of zero length; and does not start
 * with "root entry/" in any case. Uniqueness ignoring case and the kept parts' exact names are checked in keptEntries.
 */
const NAME_CHARS = /^[A-Za-z0-9_.\[\] \/-]+$/;
function plainName(name: string, emptyEntry: boolean): boolean {
  if (!NAME_CHARS.test(name) || name.toLowerCase().startsWith('root entry/')) return false;
  const segs = (emptyEntry && name.endsWith('/') ? name.slice(0, -1) : name).split('/');
  return segs.every((g) => g !== '' && g !== '.' && g !== '..');
}
const KEEP_LOWER = new Set([...KEEP].map((n) => n.toLowerCase()));
const EOCD_SIG = 0x06054b50;

/** True when an extra field (APPNOTE 4.5) is malformed or carries a zip64 block (id 1), whose sizes SheetJS would use. */
function badExtra(b: Uint8Array, at: number, len: number): boolean {
  let q = at;
  while (q < at + len) {
    if (q + 4 > at + len) return true;
    const id = u16(b, q), size = u16(b, q + 2);
    if (id === 0x0001 || q + 4 + size > at + len) return true;
    q += 4 + size;
  }
  return false;
}

/**
 * The zip's entries named in KEEP, read from its central directory (APPNOTE 4.3.12, 4.3.16), or null when the zip is
 * not an OOXML package or ANYTHING about it is irregular (W-65c: the copy is for plain workbooks only; when in doubt,
 * null). Null unless all of:
 *   - the end record's comment ends exactly at the end of the file, and no other end-record signature lies after it
 *     (SheetJS scans back from the last 4 bytes and would take that one); one disk; no zip64 locator or 0xFFFF/0xFFFFFFFF
 *     fields; the directory parses completely, holds exactly the declared number of entries and ends where the end
 *     record starts;
 *   - for EVERY entry: its local header (which SheetJS reads) has the directory's name, method, flags, CRC and sizes; no
 *     encryption (bit 0), data descriptor (bit 3) or masked header (bit 13); method STORE or DEFLATE; a stored entry's
 *     sizes are equal and a deflated entry's uncompressed size is at most what DEFLATE can produce (1032 bytes per
 *     compressed byte, plus 1 KB), so nothing inflates to a size it cannot have; no zip64 extra field; the entries'
 *     header-and-data ranges do not overlap each other or the directory;
 *   - every name is on the white-list (plainName above), no two names are equal ignoring case, and a kept part appears
 *     only under its exact expected name.
 */
function keptEntries(b: Uint8Array): Kept[] | null {
  if (b.length < 22) return null;
  let eocd = -1;
  for (let o = b.length - 22, stop = Math.max(0, b.length - 22 - 0xffff); o >= stop; o--) {
    if (u32(b, o) === EOCD_SIG && o + 22 + u16(b, o + 20) === b.length) { eocd = o; break; }
  }
  if (eocd < 0) return null;
  for (let o = b.length - 4; o > eocd; o--) if (u32(b, o) === EOCD_SIG) return null;
  if (eocd >= 20 && u32(b, eocd - 20) === 0x07064b50) return null; // zip64 locator
  const disk = u16(b, eocd + 4), cdDisk = u16(b, eocd + 6), onDisk = u16(b, eocd + 8), total = u16(b, eocd + 10);
  const cdSize = u32(b, eocd + 12), cdOff = u32(b, eocd + 16);
  if (disk !== 0 || cdDisk !== 0 || onDisk !== total || total === 0xffff || cdSize === 0xffffffff || cdOff === 0xffffffff) return null;
  if (cdOff + cdSize !== eocd) return null;
  const kept: Kept[] = [];
  const names = new Set<string>();
  const ranges: Array<[number, number]> = [];
  let contentTypes = false;
  let p = cdOff;
  for (let i = 0; i < total; i++) {
    if (p + 46 > eocd || u32(b, p) !== 0x02014b50) return null;
    const flags = u16(b, p + 8), method = u16(b, p + 10), time = u16(b, p + 12), date = u16(b, p + 14);
    const crc = u32(b, p + 16), csize = u32(b, p + 20), usize = u32(b, p + 24);
    const nlen = u16(b, p + 28), xlen = u16(b, p + 30), clen = u16(b, p + 32), local = u32(b, p + 42);
    if (p + 46 + nlen + xlen + clen > eocd || badExtra(b, p + 46 + nlen, xlen)) return null;
    const nameBytes = b.subarray(p + 46, p + 46 + nlen);
    const name = latin1(nameBytes);
    p += 46 + nlen + xlen + clen;
    // every entry, kept or not
    if ((flags & 0x2009) !== 0 || (method !== 0 && method !== 8)) return null;
    if (csize === 0xffffffff || usize === 0xffffffff || local === 0xffffffff) return null;
    if (method === 0 ? usize !== csize : usize > csize * 1032 + 1024) return null;
    if (local + 30 > cdOff || u32(b, local) !== 0x04034b50) return null;
    if (u16(b, local + 6) !== flags || u16(b, local + 8) !== method || u32(b, local + 14) !== crc ||
        u32(b, local + 18) !== csize || u32(b, local + 22) !== usize || u16(b, local + 26) !== nlen) return null;
    const lx = u16(b, local + 28);
    if (local + 30 + nlen + lx > cdOff || badExtra(b, local + 30 + nlen, lx)) return null;
    for (let k = 0; k < nlen; k++) if (b[local + 30 + k] !== nameBytes[k]) return null;
    const start = local + 30 + nlen + lx;
    if (start + csize > cdOff) return null;
    ranges.push([local, start + csize]);
    if (!plainName(name, csize === 0 && usize === 0)) return null;
    const lower = name.toLowerCase();
    if (names.has(lower)) return null;
    names.add(lower);
    if (KEEP_LOWER.has(lower) && !KEEP.has(name)) return null;
    if (name === '[Content_Types].xml') contentTypes = true;
    if (KEEP.has(name)) kept.push({ name: nameBytes, flags, method, time, date, crc, csize, usize, data: b.subarray(start, start + csize) });
  }
  if (p !== eocd) return null;
  ranges.sort((x, y) => x[0] - y[0]);
  for (let i = 1; i < ranges.length; i++) if (ranges[i]![0] < ranges[i - 1]![1]) return null;
  return contentTypes ? kept : null;
}

/** A zip of the kept entries, their compressed bytes copied unchanged, no data descriptors, no extra fields. */
function zipOf(entries: Kept[]): Uint8Array {
  let size = 22;
  for (const e of entries) size += 30 + e.name.length + e.data.length + 46 + e.name.length;
  const out = new Uint8Array(size);
  const dv = new DataView(out.buffer);
  let o = 0;
  const offsets: number[] = [];
  const header = (at: number, e: Kept): void => {
    dv.setUint16(at, e.flags, true); dv.setUint16(at + 2, e.method, true); dv.setUint16(at + 4, e.time, true);
    dv.setUint16(at + 6, e.date, true); dv.setUint32(at + 8, e.crc, true); dv.setUint32(at + 12, e.csize, true);
    dv.setUint32(at + 16, e.usize, true); dv.setUint16(at + 20, e.name.length, true);
  };
  for (const e of entries) {
    offsets.push(o);
    dv.setUint32(o, 0x04034b50, true); dv.setUint16(o + 4, 20, true); header(o + 6, e);
    out.set(e.name, o + 30); out.set(e.data, o + 30 + e.name.length);
    o += 30 + e.name.length + e.data.length;
  }
  const cd = o;
  entries.forEach((e, i) => {
    dv.setUint32(o, 0x02014b50, true); dv.setUint16(o + 4, 20, true); dv.setUint16(o + 6, 20, true); header(o + 8, e);
    dv.setUint32(o + 42, offsets[i]!, true); out.set(e.name, o + 46);
    o += 46 + e.name.length;
  });
  dv.setUint32(o, 0x06054b50, true); dv.setUint16(o + 8, entries.length, true); dv.setUint16(o + 10, entries.length, true);
  dv.setUint32(o + 12, o - cd, true); dv.setUint32(o + 16, cd, true);
  return out;
}

/** The number of sheets the workbook declares, without inflating or parsing any sheet; null keeps today's path. */
export function sheetCountBeforeParse(xlsx: NamesOnlyReader, bytes: Uint8Array): number | null {
  if (!isZip(bytes)) return null;
  const kept = keptEntries(bytes);
  if (kept === null) return null;
  try {
    const wb = xlsx.read(zipOf(kept), { type: 'array', bookSheets: true });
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
