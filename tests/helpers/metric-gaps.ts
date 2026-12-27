// EXPECTED_GAP (CR-0036): the statements of one figure that still differ between two slides, sheets or screens, each with its
// reason and the batch of the deck programme that closes it. `places` is exact: a gap closed is taken out here, a new
// disagreement fails. Never add one to make a change pass.
import type { MetricId } from '../../app/src/metrics/metrics.ts';

export type Gap = { id: string; metric: MetricId | 'fundReturn'; text: RegExp; places: number; why: string; closes: string; test: string };
export const EXPECTED_GAP: readonly Gap[] = [
  { id: 'MG-1', metric: 'equityShare', text: /The portfolio holds [\d.]+% in equity|Equity is [\d.]+% of the portfolio/, places: 8, closes: 'B6 (commentary) closed it on the new dashboard (7 of the 15 places); the 8 left are the current dashboard\'s, whose sentences stand until the switch-over',
    test: 'tests/parity/metric-consistency.test.ts',
    why: 'page 1 states equity with the hybrids looked through, against the profile\'s band; the allocation sentence states the asset class: two bases, only the item\'s third sentence names the first' },
  { id: 'MG-2', metric: 'fundReturn', text: /(1Y|3Y|5Y): (-?[0-9.]+%)/, places: 4, closes: 'B6 (commentary) put Portfolio Observations on the Regular plan (D293); the 4 left are the evidence lines of PERF-06 on the Observations slide, an analyst toggle: on the Regular plan the rule would fire on other funds, so each line says that it reads the Direct plan',
    test: 'tests/integration/direct-holding-one-figure.test.ts',
    why: 'item 10 puts the Performance sheet on the Regular plan for every fund; the fund-quality findings and Portfolio Quants read a Direct holding at its own plan, under its Direct name' },
];
