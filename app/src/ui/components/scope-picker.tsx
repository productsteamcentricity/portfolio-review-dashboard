// The scope picker at the top of section 4 (plan M4b, piece V3; parity rows U-25, U-58, R-AN-5): the family, each client and
// each adviser of the base file. The look-through and the returns below follow the same pick. Its options, their labels and
// their "(i of n)" numbering come from the view-model views/scope-options.ts (W-32); this component prints them.

import type { ScopeOption } from '../../views/scope-options.ts';
import { Group } from './group.tsx';

export { scopeOptions, type ScopeOption } from '../../views/scope-options.ts';

export function ScopePicker({ options, value, note, onPick }: { options: readonly ScopeOption[]; value: string; note?: string | null; onPick: (key: string) => void }) {
  return (
    <Group id="group-scope" title="Scope" note={note ?? undefined}>
      <label class="field-label" for="analytics-scope">Show the analytics of</label>
      <select id="analytics-scope" value={value} onChange={(e) => onPick((e.currentTarget as HTMLSelectElement).value)}>
        {options.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
      </select>
    </Group>
  );
}
