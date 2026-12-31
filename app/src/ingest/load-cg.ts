// Loading a capital-gains statement (round 5 N-4, NB-03; contracts-4 C4-2, CHAT-012's Gate B of contracts-4 condition
// N-4): the source register id is the SHA-256 of the file's bytes, so a re-exported or reordered statement is a new
// file id and a saved person-year entry bound to the old id ("person:n", personSource) is never applied to it (the
// roll-up raises tax.person-inputs-stale). The workbook is read within the upload limits, then the reader
// (ingest/capital-gains.ts parseCapitalGains) and the source register record, as load-irr.ts and load-base.ts do.
// The page reads the report of section 1's slot with it (CR-0069; ui/cg-state.ts). Pure: SheetJS and the clock are passed in.

import type { SheetJSLike } from './workbook.ts';
import type { SourceFileId } from '../model/ids.ts';
import type { SourceFile } from '../model/source.ts';
import type { LoadError } from '../model/review.ts';
import type { CgImport, CgOptions } from './capital-gains.ts';
import { readWorkbook, WorkbookReadError } from './workbook.ts';
import { CG_PARSER_VERSION, cleanFileName, parseCapitalGains } from './capital-gains.ts';
import { BASE_FILE_LIMITS } from './load-base.ts';
import { sha256Hex } from '../services/sha256.ts';
import { missing } from '../engine/value.ts';
import { STATUS } from '../model/status.ts';

/** A capital-gains statement read: its source register record and the reader's import. */
export type LoadedCgFile = { source: SourceFile; cg: CgImport };

/** Upload limits for a statement: the base file's (20 MB, 40 sheets, 400,000 cells on a sheet), as the IRR file's. */
export const CG_FILE_LIMITS = BASE_FILE_LIMITS;

const isReadError = (e: unknown): e is WorkbookReadError =>
  e instanceof WorkbookReadError || (e instanceof Error && e.name === 'WorkbookReadError' && 'reason' in e);

/**
 * Reads a capital-gains statement. Its file id is the content hash, never passed in. A file that cannot be read, or
 * breaks a limit, gives a LoadError with the reason.
 */
export function loadCgFile(bytes: Uint8Array, fileName: string, xlsx: SheetJSLike,
  opts: Omit<CgOptions, 'sourceId' | 'now'> & { now: () => string }): LoadedCgFile | LoadError {
  const sourceId = sha256Hex(bytes) as SourceFileId;
  let wb;
  try {
    wb = readWorkbook(xlsx, bytes, CG_FILE_LIMITS);
  } catch (e) {
    if (isReadError(e)) return { kind: e.reason, message: e.message };
    throw e;
  }
  const cg = parseCapitalGains(wb, { ...opts, sourceId });
  const source: SourceFile = {
    id: sourceId,
    fileName: cleanFileName(fileName), // a PAN in the file's own name is never kept (design §3)
    role: 'capital-gains',
    class: 'N',
    asOn: missing(STATUS.NOT_AVAILABLE, 'the data date of a capital-gains statement is not read'),
    parserVersion: CG_PARSER_VERSION,
    stage: 'validate',
    bytes: bytes.length,
  };
  return { source, cg };
}

/** True for a loaded statement, false for a LoadError. */
export function isLoadedCg(x: LoadedCgFile | LoadError): x is LoadedCgFile {
  return 'cg' in x;
}
