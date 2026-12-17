// The dates of the committed reference data, read from data/refdata/VINTAGE.json, for tests whose known answer is "the
// embedded table's own date": they then follow a monthly refresh without an edit.

import fs from 'node:fs';
import path from 'node:path';
import { formatDay, parseDayText } from '../../app/src/engine/dates.ts';
import { REPO } from './sheetjs.ts';

const VINTAGE = JSON.parse(fs.readFileSync(path.join(REPO, 'data', 'refdata', 'VINTAGE.json'), 'utf8')) as {
  blocks: Record<string, { asOn: string | null }>; legacyDataDates: Record<string, string>;
};

/** A block's as-on date as VINTAGE gives it ("2026-12-15"). */
export function embeddedDay(block: string): string {
  const day = VINTAGE.blocks[block]?.asOn;
  if (!day) throw new Error(`${block} has no as-on date in VINTAGE.json`);
  return day;
}

const shown = (text: string): string => formatDay(parseDayText(text)!);

/** The same date as the screen prints it ("15 Dec 2026"). */
export const embeddedDayText = (block: string): string => shown(embeddedDay(block));

/** CR-0018: the date of the PMS or AIF table ("30 Nov 2026"). */
export const tableDayText = (key: 'pms' | 'aif'): string => shown(VINTAGE.legacyDataDates[key]!);
