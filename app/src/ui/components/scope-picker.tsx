// The scope picker at the top of section 4 (plan M4b, piece V3; parity rows U-25, U-58, R-AN-5): the family, each client and
// each adviser of the base file, in the engine's order (engine/lookthrough/review-lookthrough.ts). The look-through and the
// returns below follow the same pick. Labels only: the words are the returns view's ("Family", "Client: ...", "Adviser: ...").

import type { ReviewLookthrough } from '../../model/lookthrough.ts';
import type { ReturnsVM } from '../../views/returns-vm.ts';
import { plainText } from '../../views/format.ts';
import { Group } from './group.tsx';

export type ScopeOption = { key: string; label: string };

/** The options of the picker: the look-through's scopes (they need only the base file), else the returns' scopes. */
export function scopeOptions(lt: ReviewLookthrough | null, returns: ReturnsVM | null): ScopeOption[] {
  if (lt && lt.scopes.length > 0) {
    return lt.scopes.map((s) => ({
      key: s.basis.key,
      label: s.basis.scope.kind === 'family' ? 'Family' : `${s.basis.scope.kind === 'client' ? 'Client' : 'Adviser'}: ${plainText(s.basis.label)}`,
    }));
  }
  return (returns?.scopes ?? []).map((s) => ({ key: s.key, label: s.pickerLabel }));
}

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
