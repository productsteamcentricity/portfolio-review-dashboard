// Section 6, the worksheet's totals strip (W-138; the live strip, index.html :10238-10242): Total Portfolio CMV (the review's
// own figure, shown also when the plan is refused, D101), Amount Being Rebalanced, % of Portfolio Rebalanced, Proposed for
// Redeployment and the signed Unallocated Balance; under it D69 W3 and SET 32 W8, then exactly one line on the balance (D69
// W4 and the live notes :10674-10675 with the unit's name), and the one cash tick (D68 M5). Hookless.

import type { StripItem } from '../../views/worksheet-vm.ts';
import { WS } from '../../views/worksheet-vm.ts';

export function WorksheetStrip({ items, line, cash, onCash }: { items: readonly StripItem[]; line: string | null; cash: boolean; onCash: (on: boolean) => void }) {
  return (
    <>
      <dl class="ws-strip">
        {items.map((it) => (
          <div key={it.id} class="ws-strip-item">
            <dt>{it.label}</dt>
            <dd id={it.id} class={it.negative ? 'neg' : undefined}>{it.text}</dd>
          </div>
        ))}
      </dl>
      <p class="field-help" id="ws-w3">{WS.w3}</p>
      <p class="field-help" id="ws-w8">{WS.w8}</p>
      {line !== null ? <p class="ws-line" id="ws-line">{line}</p> : null}
      <div class="choice ws-cash">
        <input type="checkbox" id="ws-cash" checked={cash} onChange={(ev) => onCash((ev.currentTarget as HTMLInputElement).checked)} />
        <label for="ws-cash">{WS.cash}</label>
      </div>
    </>
  );
}
