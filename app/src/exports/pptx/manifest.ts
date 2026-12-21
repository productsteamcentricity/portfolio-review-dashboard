// The presentation manifest (architecture §15; deck-design-system.md §6): sections, their components and each
// component's inclusion rule. The same manifest drives the deck and the per-section downloads, so a download exists
// only where at least one slide would be produced (the KI-124 class). M1.4 listed one component, C-08; M3b (A34) adds
// the renderers of C-21 holdings, C-22 performance and C-24 contributors and laggards, which read their own
// view-models and are not drawn by the overview deck (deck.ts) until A31 wires them. A33 (M4c) adds C-11 AMC allocation,
// C-15 equity analytics, C-16 debt analytics and C-17 overlap matrix (the current variants), drawn by the screen's deck.
// A35 (M5) adds C-13 observations, C-14 SWOT and C-07 Review snapshot (the Review Only variant), drawn by the screen's deck.
// W-117a adds C-09 Client Allocation (the family only), drawn by the screen's deck; W-117b C-10 Distributor Allocation.
// W-171 adds C-04 Market update (the month's slides of section 8), drawn by the screen's deck.
// C-20b adds C-20 Portfolio quants (the current variant; section 5's block), drawn by the screen's deck.
// W-175 adds C-25 Portfolio cost analysis (section 9's), drawn by the screen's deck.
// W-179 adds C-26 Current vs Sample (section 6's block; Rebalancing section, With Rebalancing only), drawn by the screen's deck.
// W-180 adds C-12 IPS profile compliance (section 2's), drawn by the screen's deck.
// W-181 adds C-18 and C-19, section 5's MF Analysis, drawn by the screen's deck.

import manifestJson from '../../config/slide-manifest.json' with { type: 'json' };
import type { OverviewVM } from '../../views/overview-vm.ts';

/**
 * Inclusion rules known so far: 'always', or 'data' (present only when the review has the component's data, as the
 * deck plan's facts state it: a performance bucket with holdings, IRR data). Later milestones add mode and scope rules.
 */
export type InclusionRule = 'always' | 'data';
export type ComponentStatus = 'not started' | 'in progress' | 'parity';

export type ManifestComponent = { id: string; name: string; include: InclusionRule; variants: string[]; status: ComponentStatus };
export type ManifestSection = { n: number; id: string; title: string; components: ManifestComponent[] };
export type SlideManifest = { version: number; sections: ManifestSection[] };

/** Components with a renderer in this build. */
// W-177 adds C-23, C-27, C-28 and C-29 (the With Rebalancing slides) and the post variants of C-15, C-16 and C-17.
// W-178 adds C-40 (the AI Analyst's draft), With Rebalancing only.
// CR-0020 (W-202) adds C-44 Portfolio Observations and C-45 how many funds do the same job, drawn by the screen's deck.
export const RENDERED_COMPONENTS: readonly string[] = ['C-04', 'C-07', 'C-08', 'C-09', 'C-10', 'C-11', 'C-12', 'C-13', 'C-14', 'C-15', 'C-16', 'C-17', 'C-18', 'C-19', 'C-20', 'C-21', 'C-22', 'C-23', 'C-24', 'C-25', 'C-26', 'C-27', 'C-28', 'C-29', 'C-34', 'C-35', 'C-36', 'C-37', 'C-38', 'C-40', 'C-44', 'C-45', 'C-46', 'C-47', 'C-48', 'C-49', 'C-50', 'C-51', 'C-52', 'C-53'];
// W-211 adds C-46 to C-49, the four supporting CIO pages (Fund quality and risk, Cost efficiency, Debt portfolio, PMS and AIF).
// W-232 adds C-50 to C-53, the four stage-3 CIO pages (Economic look-through, Liquidity and cash flow, Discussion points, Data
// and methodology).

/**
 * Slides of a rendered component that its renderer does not draw: not built, so the picker never offers them. The
 * Fund IRR tree page (C-24:tree, Annexure, Q-48) is not built; the C-24 renderer refuses it. A33 (M4c): the
 * post-rebalancing variants of C-15, C-16 and C-17 (Rebalancing section, RB mode) are not built; their renderers refuse them.
 * C-20b: C-20:proposed (Rebalancing section) is not built; the C-20 renderer refuses it.
 */
export const NOT_BUILT_SLIDES: readonly string[] = ['C-24:tree', 'C-20:proposed'];

/**
 * The components the overview deck (deck.ts) draws from the overview view-model. The other renderers read the
 * holdings, performance and returns view-models and reach a deck through the frame builder (A31).
 */
export const OVERVIEW_COMPONENTS: readonly string[] = ['C-08'];

const RULES: readonly string[] = ['always', 'data'];
const STATUSES: readonly string[] = ['not started', 'in progress', 'parity'];

/** Problems with a manifest's shape; empty when it is valid. */
export function checkManifest(m: unknown): string[] {
  const problems: string[] = [];
  const obj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
  if (!obj(m)) return ['the manifest is not an object'];
  if (m.version !== 1) problems.push(`unknown manifest version ${String(m.version)}`);
  if (!Array.isArray(m.sections) || m.sections.length === 0) return [...problems, 'the manifest has no sections'];
  const ids = new Set<string>();
  for (const s of m.sections as unknown[]) {
    if (!obj(s) || typeof s.id !== 'string' || typeof s.title !== 'string' || typeof s.n !== 'number' || !Array.isArray(s.components)) {
      problems.push(`a section is malformed: ${JSON.stringify(s)}`);
      continue;
    }
    for (const c of s.components as unknown[]) {
      if (!obj(c) || typeof c.id !== 'string' || !/^C-\d{2}$/.test(c.id) || typeof c.name !== 'string') {
        problems.push(`a component of ${s.id} is malformed: ${JSON.stringify(c)}`);
        continue;
      }
      if (ids.has(c.id)) problems.push(`${c.id} appears twice`);
      ids.add(c.id);
      if (!RULES.includes(String(c.include))) problems.push(`${c.id} has an unknown inclusion rule ${String(c.include)}`);
      if (!STATUSES.includes(String(c.status))) problems.push(`${c.id} has an unknown status ${String(c.status)}`);
      if (!Array.isArray(c.variants) || c.variants.some((v) => typeof v !== 'string')) problems.push(`${c.id} has malformed variants`);
    }
  }
  return problems;
}

function load(m: unknown): SlideManifest {
  const problems = checkManifest(m);
  if (problems.length) throw new Error(`slide-manifest.json: ${problems.join('; ')}`);
  return m as SlideManifest;
}

export const SLIDE_MANIFEST: SlideManifest = load(manifestJson);

/** Whether a component's inclusion rule holds for this view-model ('data': the overview view-model does not state it). */
export function isIncluded(c: ManifestComponent, _vm: OverviewVM): boolean {
  return c.include === 'always';
}

export type PlannedComponent = { section: ManifestSection; component: ManifestComponent };

/** The components of the overview deck that produce slides for this view-model, in manifest order. */
export function plannedComponents(m: SlideManifest, vm: OverviewVM): PlannedComponent[] {
  const out: PlannedComponent[] = [];
  for (const section of m.sections) {
    for (const component of section.components) {
      if (RENDERED_COMPONENTS.includes(component.id) && OVERVIEW_COMPONENTS.includes(component.id) && isIncluded(component, vm)) out.push({ section, component });
    }
  }
  return out;
}

/** The per-section downloads: only sections with at least one slide to produce. */
export function sectionDownloads(m: SlideManifest, vm: OverviewVM): Array<{ id: string; title: string; components: string[] }> {
  const planned = plannedComponents(m, vm);
  return m.sections
    .map((s) => ({ id: s.id, title: s.title, components: planned.filter((p) => p.section === s).map((p) => p.component.id) }))
    .filter((d) => d.components.length > 0);
}
