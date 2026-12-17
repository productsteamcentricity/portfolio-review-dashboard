// W-178: the AI Analyst's reference data from the page's blocks (or the committed files, in Node), an uploaded MF Monitor
// standing in for MF_PERF, and the Centricity ranks of the MF Screener data pack the analyst loaded, joined by the exact
// AMFI code (D-026: never embedded). The data dates the methodology names come from VINTAGE.

import type { AcceptedPack } from '../ingest/screener-pack/types.ts';
import type { MonitorBlocks } from '../ingest/load-monitor.ts';
import type { AiaRefs } from '../engine/ai-analyst/types.ts';
import { aiaRanksFromPack, aiaRefsOf } from '../engine/ai-analyst/inputs.ts';
import { asOnOf, blockOf, domBlockText, readBlock, type BlockText } from './refdata.ts';
import { packCodesByName } from './performance-sources.ts';
import { formatDay } from '../engine/dates.ts';
import { cycleText } from '../views/screener-slot.ts';
import { mfaSources } from './mfa-sources.ts';

export function aiAnalystRefsFrom(overrides: MonitorBlocks | undefined, pack: AcceptedPack | null, text: BlockText = domBlockText): AiaRefs {
  const date = (n: 'MF_PERF' | 'EQUITY_ANALYTICS' | 'FUND_MGR'): string => { const v = asOnOf(n, text); return v.kind === 'value' ? formatDay(v.v) : ''; };
  const read = pack ? aiaRanksFromPack(pack, packCodesByName(text).codesByName) : null;
  const ranks = read && pack ? { ...read, cycle: pack.summary.cycle } : null;
  return aiaRefsOf({
    MF_PERF: overrides?.MF_PERF ?? blockOf('MF_PERF', undefined, text), MF_RISK: readBlock('MF_RISK', text),
    FUND_MGR: readBlock('FUND_MGR', text), FUND_MGR_META: readBlock('FUND_MGR_META', text),
  }, ranks, { ranks: ranks ? cycleText(ranks.cycle) : '', fmgr: date('FUND_MGR'), performance: date('MF_PERF'), analytics: date('EQUITY_ANALYTICS'),
    risk: mfaSources('', text).riskDate }); // F2: section 5's risk date
}
