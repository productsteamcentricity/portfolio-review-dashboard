// The shared insight engine's one public entry (W-201): facts -> findings -> selection -> pages (data) -> text. Every CIO
// test of parts 1 and 2 runs through run-all's path (runAllInsights); the language layer then writes page 1 and page 2 as
// the screen and the slide print them. Nothing here is wired to a screen or a deck yet. Pure, no network, no clock: the
// same facts give the same output, byte for byte (decision 9a).

import type { PortfolioFacts } from './facts.ts';
import { runAllInsights, type InsightRunAll } from './run-all.ts';
import { pageTexts, type PageText } from './language/pages-text.ts';

export const INSIGHTS_VERSION = 'insights@4';

export type InsightRun = Omit<InsightRunAll, 'version'> & { version: typeof INSIGHTS_VERSION; text: { page1: PageText | null; page2: PageText | null } };

/** The engine on one portfolio scope: every test, the selection, page 1, page 2 and the basis page as data, and the text of
 * page 1 and page 2. */
export function runInsights(facts: PortfolioFacts): InsightRun {
  const core = runAllInsights(facts);
  return { ...core, version: INSIGHTS_VERSION, text: pageTexts(core, facts) };
}

/** The complete text of page 1 ("Portfolio observations") of a run, as the screen and the slide print it. */
export const page1Text = (run: Pick<InsightRun, 'text'>): PageText | null => run.text.page1;
/** The complete text of page 2 ("Mutual funds: how many funds do the same job") of a run. */
export const page2Text = (run: Pick<InsightRun, 'text'>): PageText | null => run.text.page2;

export { printPage, type PageText, type PageSection, type PageItem } from './language/pages-text.ts';
export type { InsightRunAll } from './run-all.ts';
