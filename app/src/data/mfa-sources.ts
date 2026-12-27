// W-181: the page's blocks section 5's MF Analysis and slides C-18 and C-19 read (engine/mf-analysis.ts MfaInput, less the
// holdings): MF_RISK, MF_BENCHMARKS, MF_PERF's inception dates and the risk ratios' date as the live page writes it
// (DATA_DATES.risk, else .performance, kept in VINTAGE as legacyDataDates; else the review's as-on).

import { formerNamesOf, type MfaInput } from '../engine/mf-analysis.ts';
import { domBlockText, readBlock, type BlockText } from './refdata.ts';

export function mfaSources(asOnText: string, text: BlockText = domBlockText): Omit<MfaInput, 'holdings'> {
  const dd = readBlock('VINTAGE', text)?.legacyDataDates ?? {};
  return {
    risk: readBlock('MF_RISK', text), benchmarks: readBlock('MF_BENCHMARKS', text), inception: readBlock('MF_PERF', text), benchRet: readBlock('BENCH_RET', text),
    riskDate: dd.risk || dd.performance || asOnText,
    // D233: the owner's renamed-scheme list, read the other way round
    formerNames: formerNamesOf(readBlock('OWNER_FUND_ALIASES', text)),
  };
}
