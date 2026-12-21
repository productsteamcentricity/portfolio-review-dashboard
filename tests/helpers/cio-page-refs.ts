// The CIO pages' reference data under Node, as the built page embeds it (ticket W218, review V-199 item 4). The store reads
// the Expense Ratio file, the fund managers and the stock returns from the page's embedded blocks once per process
// (ui/store.ts pageCioRefs memoises them). Under Node there is no page: a test that wants them must serve the blocks AND
// make the store read them at once, before anything else can (tools/engine-host.js sets a document whose getElementById
// returns null, and the first read would then memoise "no Expense Ratio file" for the whole process, whatever the test
// order). This helper does both and fails at once when the expense-ratio table is not there.

import assert from 'node:assert/strict';
import { refdataBlock } from './legacy-engine.ts';
import type { CioRefs } from '../../app/src/views/cio-pages-vm.ts';

/** The blocks the CIO pages read (data/refdata, as the build embeds them). */
export const CIO_REF_BLOCKS: ReadonlySet<string> = new Set(['MF_ER_TABLE', 'FUND_MGR', 'FUND_MGR_META', 'STOCK_RET']);

/** Serves the page's CIO blocks and loads them into the store's memo now; asserts the expense-ratio table is present. */
export async function loadPageCioRefs(): Promise<CioRefs> {
  (globalThis as { document?: unknown }).document = {
    getElementById(id: string) {
      const name = id.replace(/^refdata-/, '');
      return CIO_REF_BLOCKS.has(name) ? { textContent: JSON.stringify(refdataBlock(name)) } : null;
    },
  };
  const { pageCioRefs } = await import('../../app/src/ui/store.ts');
  const refs = pageCioRefs();
  assert.ok(refs.erTable !== null, 'the store read the page\'s reference data before the blocks were served: no Expense Ratio file');
  assert.ok(refs.fundManagers !== null, 'no fund manager history among the page\'s reference data');
  return refs;
}
