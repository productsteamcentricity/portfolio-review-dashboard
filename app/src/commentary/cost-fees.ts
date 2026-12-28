// CR-0055: whether a scope has a fee to show on the Cost Efficiency slide (C-47). Its own file, with types only: the slide picker reads it,
// and the picker is part of the current page's insight bundle, which the rest of the slide's code must stay out of.

import type { PortfolioFacts, Stage2CostFacts, Stage2CostLine } from '../insights/facts.ts';

export const costOf = (f: PortfolioFacts): Stage2CostFacts | null => { const c = f.stage2?.cost; return c && c.kind === 'value' ? c.v : null; };
export const isFee = (l: Stage2CostLine): boolean => (l.er ?? 0) > 0 && l.cr !== 0;
/** Whether a scope has a fee to show: without one there is no slide. */
export const hasFees = (f: PortfolioFacts): boolean => costOf(f)?.lines.some((l) => isFee(l) && l.cr > 0) ?? false;
