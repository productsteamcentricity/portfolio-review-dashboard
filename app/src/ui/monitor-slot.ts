// Section 1's monitor upload slots (U-08 MF Monitor Regular, U-09 MF Monitor Direct, U-10 SIF Monitor; test build 1):
// one line of state each. Selection and labelling only. Sentences never contain an en or em dash (D-029).
// Every sentence names the slot first and gives a date in one form ("2 Nov 2026"); a date that cannot be read as a date is
// quoted as written and said to be unreadable, never replaced by a guess.

import type { MonitorUploadKind } from '../ingest/load-monitor.ts';
import type { MonitorSlot } from './store.ts';
import type { ChipTone } from './components/group.tsx';
import { formatDay, parseDayText } from '../engine/dates.ts';
import { plainText, plural } from '../views/format.ts';
import { periodWords } from '../ingest/pa-performance.ts';

export const MONITOR_KINDS: readonly MonitorUploadKind[] = ['mf-regular', 'mf-direct', 'sif', 'pms-aif'];

export const MONITOR_TITLE: Readonly<Record<MonitorUploadKind, string>> = {
  'mf-regular': 'MF Monitor, Regular plans',
  'mf-direct': 'MF Monitor, Direct plans',
  sif: 'SIF Monitor',
  'pms-aif': 'PMS/AIF performance',
};

/**
 * Whether a file dated the SAME day as the embedded data is "not newer" is not in the documents (OD-11 says "warning when
 * not newer"): the default is that it is, awaiting the owner. The sentence says so when it applies.
 */
export const SAME_DATE_IS_NOT_NEWER = true;

export type MonitorSlotVM = { kind: MonitorUploadKind; title: string; chip: string; tone: ChipTone; status: string; canRemove: boolean };

/** The sentence about the file's data date against the embedded as-on, or null when no warning is due. */
function dateWarning(fileDate: string, embeddedAsOn: string | null): { chip: string; text: string } | null {
  const emb = embeddedAsOn ? parseDayText(embeddedAsOn) : null;
  if (embeddedAsOn === null || emb === null) return null;
  const embText = formatDay(emb);
  if (fileDate === '') return { chip: 'Date not found', text: `No data date was found in the file, so it cannot be compared with the embedded data (as on ${embText}). It is still in use.` };
  const day = parseDayText(fileDate);
  if (day === null) return { chip: 'Date unreadable', text: `The file's data date "${plainText(fileDate)}" is not a date this page can read, so it cannot be compared with the embedded data (as on ${embText}). It is still in use.` };
  const same = day === emb;
  if (day > emb || (same && !SAME_DATE_IS_NOT_NEWER)) return null;
  const tail = same ? ' (the same date counts as not newer)' : '';
  return { chip: 'Not newer', text: `The file's data date, ${formatDay(day)}, is not later than the embedded data's as-on date, ${embText}${tail}. The file is still in use.` };
}

/** `embeddedAsOn`: the embedded block's as-on text (or null when the page has none). */
export function monitorSlotView(kind: MonitorUploadKind, slot: MonitorSlot | undefined, embeddedAsOn: string | null): MonitorSlotVM {
  const title = MONITOR_TITLE[kind];
  const embedded = embeddedAsOn ? `the month's embedded data (as on ${embeddedAsOn}) is used` : 'the page carries no embedded data for it';
  if (!slot) return { kind, title, chip: 'Embedded data', tone: 'idle', status: `${title}: no file, ${embedded}.`, canRemove: false };
  if (slot.error) {
    const msg = plainText(slot.error.message);
    const end = /[.?!]$/.test(msg) ? '' : '.';
    return { kind, title, chip: 'Refused', tone: 'crit', status: `${title}: ${plainText(slot.fileName)} refused: ${msg}${end} ${embedded[0]!.toUpperCase()}${embedded.slice(1)}.`, canRemove: true };
  }
  const m = slot.loaded!;
  if (kind === 'pms-aif') return paSlotView(title, m);
  const bench = m.benchmarks > 0 ? `, ${plural(m.benchmarks, 'benchmark', 'benchmarks')}` : '';
  const day = m.date ? parseDayText(m.date) : null;
  const date = m.date === '' ? ', no data date' : day === null ? `, data date "${plainText(m.date)}" (not read as a date)` : `, data date ${formatDay(day)}`;
  const warn = dateWarning(m.date, embeddedAsOn);
  const base = `${title}: ${plainText(m.fileName)}, ${plural(m.schemes, 'scheme', 'schemes')}${bench}${date}.`;
  if (warn) return { kind, title, chip: warn.chip, tone: 'warn', status: `${base} ${warn.text}`, canRemove: true };
  return { kind, title, chip: 'In use', tone: 'ok', status: `${base} It stands in for the embedded data in this browser.`, canRemove: true };
}

/** W-190 (D221 items 1 and 3): the PMS/AIF performance workbook. It states no data date (CR-0018), so no date is compared and
 * the tables say the as-on date is not given; a sheet absent leaves its table the embedded one. */
function paSlotView(title: string, m: NonNullable<MonitorSlot['loaded']>): MonitorSlotVM {
  const pa = m.pa ?? { pms: 0, aif: 0, reports: [] };
  const part = (n: number, has: boolean, what: string): string => (has ? plural(n, `${what} strategy`, `${what} strategies`) : `no ${what} sheet, so the embedded ${what} table stays in use`);
  // D226 F1: the unit read and the largest figure of each sheet, always said
  const pct = (v: number): string => `${v.toFixed(1)}%`;
  const units = pa.reports.map((r) => {
    const how = r.returns === 'fraction' ? 'read as fractions and shown as percent (0.153 shown as 15.3%)' : 'read as percent as typed';
    const fmt = r.formatted > 0 ? `; ${plural(r.formatted, 'cell', 'cells')} formatted as percent read as ${r.formatted > 1 ? 'fractions' : 'a fraction'}` : '';
    const big = r.largest ? `; the largest is ${pct(r.largest.value)}, ${plainText(r.largest.name)}, ${periodWords(r.largest.period)}` : '';
    const small = r.allSmall ? '. Every return is at most 1.5%: if the file holds fractions, they are read 100 times too small' : '';
    return ` ${r.sheet} returns ${how}${fmt}${big}${small}.`;
  }).join('');
  const aum = pa.reports.filter((r) => r.aumRupees).map((r) => ` ${r.sheet}: AUM in rupees, shown in crore.`).join('');
  const mc = pa.reports.flatMap((r) => r.mcapLeftOut.map((x) => `${plainText(x.name)} (${r.sheet}, ${pct(x.total)})`));
  const mcText = mc.length ? ` Market-cap shares not adding to about 100%, so left empty: ${mc.join(', ')}.` : '';
  const kept = pa.reports.flatMap((r) => r.categoryKept.map((x) => `${plainText(x)} (${r.sheet})`));
  const keptText = kept.length ? ` No category in the file, the embedded category kept: ${kept.join(', ')}.` : '';
  const none = pa.reports.flatMap((r) => r.categoryNone.map(plainText));
  const noneText = none.length ? ` No category in the file or the embedded data: ${none.join(', ')}; the taxation section takes ${none.length > 1 ? 'them' : 'it'} as Category I or II unless the base file says Category III.` : '';
  const fr = `${units}${aum}${mcText}${keptText}${noneText}`;
  const absent = pa.reports.filter((r) => r.absent.length > 0).map((r) => `${r.sheet}: no ${r.absent.join(', ')} column, left empty`);
  const ab = absent.length ? ` ${absent.join('; ')}.` : '';
  const twice = pa.reports.flatMap((r) => r.duplicates.map((d) => `${plainText(d)} (${r.sheet})`));
  const tw = twice.length ? ` Named twice, the first row with returns kept: ${twice.join(', ')}.` : '';
  const status = `${title}: ${plainText(m.fileName)}, ${part(pa.pms, m.blocks.PMS_PERF !== undefined, 'PMS')}, ${part(pa.aif, m.blocks.AIF_PERF !== undefined, 'AIF')}. The file states no data date, so the tables say the as-on date is not given in the data.${fr}${ab}${tw} It stands in for the embedded data in this browser.`;
  return { kind: 'pms-aif', title, chip: 'In use', tone: 'ok', status, canRemove: true };
}
