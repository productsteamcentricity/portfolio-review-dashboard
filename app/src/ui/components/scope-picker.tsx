// The scope picker at the top of section 4 (plan M4b, piece V3; parity rows U-25, U-58, R-AN-5): the family, each client and
// each adviser of the base file, in the engine's order (engine/lookthrough/review-lookthrough.ts). The look-through and the
// returns below follow the same pick. Labels only: the words are the returns view's ("Family", "Client: ...", "Adviser: ...").

import type { ReviewLookthrough } from '../../model/lookthrough.ts';
import type { Client } from '../../model/ownership.ts';
import type { ReturnsVM } from '../../views/returns-vm.ts';
import { plainText } from '../../views/format.ts';
import { Group } from './group.tsx';

export type ScopeOption = { key: string; label: string };

/** The options of the picker: the look-through's scopes (they need only the base file), else the returns' scopes. W-29b (review
 * F6): two options never read alike. A client relabelled like another is told apart by its name in the base file (Client.label,
 * the spelling first seen in the file); options still alike after that are numbered "(1 of 2)", "(2 of 2)" in the engine's order. */
export function scopeOptions(lt: ReviewLookthrough | null, returns: ReturnsVM | null, clients: readonly Client[] = []): ScopeOption[] {
  const out = lt && lt.scopes.length > 0
    ? lt.scopes.map((s) => ({
      key: s.basis.key,
      label: s.basis.scope.kind === 'family' ? 'Family' : `${s.basis.scope.kind === 'client' ? 'Client' : 'Adviser'}: ${plainText(s.basis.label)}`,
      fileName: s.basis.scope.kind === 'client' ? s.basis.scope.clientIds.map((id) => clients.find((c) => c.id === id)?.label ?? null) : [],
    }))
    : (returns?.scopes ?? []).map((s) => ({ key: s.key, label: s.pickerLabel, fileName: [] as (string | null)[] }));
  const alike = (xs: readonly { label: string }[], label: string): number => xs.filter((x) => x.label === label).length;
  const named = out.map((o) => {
    const file = o.fileName.filter((n): n is string => n !== null).map(plainText).join(', ');
    return { key: o.key, label: alike(out, o.label) > 1 && file !== '' ? `${o.label} (in the base file: ${file})` : o.label };
  });
  return named.map((o) => {
    const same = named.filter((x) => x.label === o.label);
    return same.length > 1 ? { key: o.key, label: `${o.label} (${same.indexOf(o) + 1} of ${same.length})` } : o;
  });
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
