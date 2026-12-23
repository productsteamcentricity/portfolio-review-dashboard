// W-208 round 5: the stage-2 facts of both dashboards on one parity book, headless, for the parity test of the current
// page's stage-2 adapter (app/src/insights/legacy-stage2-adapter.ts). The current page is run whole (tests/parity/both-live.ts:
// its engine through tools/engine-host.js and its own UI script); its stage-1 facts are made by the current page's adapter of
// the branch feat/cio-live (W-206), carried here as a fixture pinned by content (W-217, review V-198 finding 5:
// tests/fixtures/cio-live-legacy-adapter.ts, a copy of feat/cio-live 6c20bd5e; no branch, no git, no file outside the
// repository), never merged; the new dashboard's facts are the store's (tests/helpers/stage2-books.ts). Test code only.

import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { REPO } from '../helpers/sheetjs.ts';
import { bookById } from './both-books.ts';
import { runLive, type BookInput } from './both-live.ts';
import { refdataBlock } from '../helpers/legacy-engine.ts';
import { buildStockIndex } from '../../app/src/engine/lookthrough/company.ts';
import { withLegacyStage2 } from '../../app/src/insights/legacy-stage2-adapter.ts';
import type { PortfolioFacts } from '../../app/src/insights/facts.ts';
import { benchRetOf } from '../helpers/stage2-books.ts';
import { legacyFactsOf as cioLiveFactsOf } from '../fixtures/cio-live-legacy-adapter.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any -- the live page is untyped JavaScript

/** The commit of feat/cio-live the fixture copies, and the sha256 of that commit's app/src/insights/legacy-adapter.ts. */
export const LEGACY_ADAPTER_COMMIT = '6c20bd5e';
export const LEGACY_ADAPTER_SHA256 = 'e8d9ff8370ce3b88a4853cbc95d07771dd7bed3ecac3b431a204e0a7b465a153';

/** The fixture's copy with its imports pointed back, and its sha256 (equal to the pin when the copy is whole). */
export function fixtureSha256(): string {
  const text = fs.readFileSync(path.join(REPO, 'tests', 'fixtures', 'cio-live-legacy-adapter.ts'), 'utf8');
  const marker = '// ---- copy of feat/cio-live 6c20bd5e app/src/insights/legacy-adapter.ts below ----\n';
  const body = text.slice(text.indexOf(marker) + marker.length)
    .replace(/from '\.\.\/\.\.\/app\/src\/insights\/([^']+)'/g, (_m, p: string) => `from './${p}'`)
    .replace(/from '\.\.\/\.\.\/app\/src\/([^']+)'/g, (_m, p: string) => `from '../${p}'`);
  return createHash('sha256').update(body, 'utf8').digest('hex');
}

/** feat/cio-live's legacy adapter (the pinned fixture). */
export async function cioLiveAdapter(): Promise<{ legacyFactsOf: (i: Any) => PortfolioFacts; sha: string }> {
  return { legacyFactsOf: cioLiveFactsOf as (i: Any) => PortfolioFacts, sha: LEGACY_ADAPTER_COMMIT };
}

/** The current page's stage-1 and stage-2 facts of a book's family scope. */
export async function liveStage2(id: string, legacyFactsOf: (i: Any) => PortfolioFacts): Promise<{ facts: PortfolioFacts; withS2: PortfolioFacts; model: Any }> {
  const b = bookById(id as never) as BookInput;
  const live = await runLive({ ...b, plan: [] });
  const g = globalThis as Any;
  const iso = (d: number): string => new Date(d * 86400000).toISOString().slice(0, 10);
  const cost = g.__COST_DATA ? { ...g.__COST_DATA, fullWtdSum: g.__PORT_COST_FULL ?? null, overrides: { ...(g.COST_OVERRIDES ?? {}) } } : null;
  const ips = g.getIPSData(live.model);
  const ref = g.REFDATA;
  const facts = legacyFactsOf({
    model: live.model, scopeKey: 'family', asOf: iso(b.asOn.day), ref, stocks: buildStockIndex(refdataBlock('STOCK_RET') as never), erTable: g.MF_ER_TABLE ?? null,
    ips: { profileIdx: 2, profs: ips.profs, rows: ips.rows, actuals: ips.actuals, schemeLine: ips.snSchemeOf ?? null }, cost,
  });
  const withS2 = withLegacyStage2({ model: live.model, facts, ref, asOnText: b.asOn.text, benchAsOf: benchRetOf().asOf, erTable: g.MF_ER_TABLE ?? null });
  return { facts, withS2, model: live.model };
}
