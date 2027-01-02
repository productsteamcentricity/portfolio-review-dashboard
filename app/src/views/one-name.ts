// W-340 (CR-0088): one name for one fund. The CIO pages' view-model shortens a name by fundName, which takes one ending off
// ("X Large Cap Fund Growth"); the sentences and C-54 say schemeName ("X Large Cap"). The view-model is in the current
// dashboard's bundle, so the new dashboard renames what it shows, here. Shown text only: no key, join or figure is read.
import { fundName } from '../insights/language/format.ts';
import { schemeName } from '../engine/match/scheme-key.ts';
import type { PortfolioFacts } from '../insights/facts.ts';
import type { CioEvidenceVM, CioPage1VM, CioPage2VM } from './cio-pages-vm.ts';

/** The names as the view-model prints them, and what is read instead. Names that differ today and would read the same
 * (a Regular and a Direct plan) stay as they are. */
function renames(facts: PortfolioFacts): Map<string, string> {
  const by = new Map<string, Set<string>>();
  for (const label of [...facts.funds.map((f) => f.label), ...facts.holdings.map((h) => h.name)]) {
    const s = schemeName(label);
    (by.get(s) ?? by.set(s, new Set()).get(s)!).add(fundName(label));
  }
  return new Map([...by].flatMap(([s, olds]) => { const [old] = olds; return olds.size === 1 && old !== s ? [[old!, s] as const] : []; }));
}

/** Every old name inside a text, the longest first. */
const inText = (m: ReadonlyMap<string, string>): ((t: string) => string) => {
  const longest = [...m].sort((a, b) => b[0].length - a[0].length);
  return (t) => longest.reduce((x, [old, s]) => x.replaceAll(old, () => s), t);
};

function evidenceNamed(m: ReadonlyMap<string, string>, ev: CioEvidenceVM): CioEvidenceVM {
  const one = (s: string): string => m.get(s) ?? s;
  const longest = [...m].sort((a, b) => b[0].length - a[0].length);
  const say = inText(m), within = <T extends { label: string }>(r: T): T => ({ ...r, label: say(r.label) });
  const route = (t: string): string => { const hit = longest.find(([old]) => t.startsWith(`${old} Rs `)); return hit ? `${hit[1]}${t.slice(hit[0].length)}` : t; };
  return {
    ...ev,
    funds: ev.funds.map((r) => ({ ...r, label: one(r.label) })),
    pairs: ev.pairs.map((r) => ({ ...r, a: one(r.a), b: one(r.b) })),
    companies: ev.companies.map((r) => ({ ...r, routes: r.routes.split('; ').map(route).join('; ') })),
    contributions: ev.contributions.map((r) => ({ ...r, fund: one(r.fund) })),
    fundCells: ev.fundCells.map((r) => ({ ...r, label: one(r.label) })),
    figures: ev.figures.map(within),
    cells: ev.cells.map(within),
  };
}
/** Page 1 (section 3): each item's evidence, still built only when it is read. */
export function oneNamePage1(facts: PortfolioFacts, vm: CioPage1VM | null): CioPage1VM | null {
  const m = vm ? renames(facts) : null;
  if (!vm || !m || m.size === 0) return vm;
  return { ...vm, sections: vm.sections.map((s) => ({ ...s, items: s.items.map((it) => {
    let ev: CioEvidenceVM | null = null;
    return Object.defineProperty({ ...it, evidence: undefined as unknown as CioEvidenceVM }, 'evidence', { enumerable: true, get: () => (ev ??= evidenceNamed(m, it.evidence)) });
  }) })) };
}
/** Page 2: section 4 (its opening and lines too, which are the engine's and take no edit) and C-45. The quality page and the
 * discussion points are not renamed: their sentences and tables keep the shorter form, so their evidence keeps it too. */
export function oneNamePage2(facts: PortfolioFacts, vm: CioPage2VM | null): CioPage2VM | null {
  if (!vm || vm.mode !== 'page') return vm;
  const m = renames(facts), one = (s: string): string => m.get(s) ?? s, say = inText(m);
  return { ...vm, opening: say(vm.opening), lines: vm.lines.map((l) => ({ ...l, text: say(l.text) })), funds: vm.funds.map((f) => ({ ...f, label: one(f.label) })), pairs: vm.pairs.map((p) => ({ ...p, a: one(p.a), b: one(p.b) })) };
}
