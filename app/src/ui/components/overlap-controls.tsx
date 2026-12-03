// The controls of the overlap screen (plan M4b, piece V5; parity rows U-26, E-40): the "pairs at or above x%" slider, the
// quick-select chips (asset class, product, category, client, distributor; the funds of the chips on are joined, a union),
// a checkbox for each fund, and the counts. Every label and number comes from the view-model (views/overlap.ts
// buildOverlapVM); the choices live in the store (ui/store.ts `overlap`), so this component keeps no state and computes nothing:
// a chip's funds are joined by the view's chipUnion. Fund labels print as text, never as markup.

import type { OverlapChoice } from '../store.ts';
import type { ChipDimension, OverlapChipVM, OverlapVM } from '../../views/overlap-vm.ts';
import { chipDimensionTitle, chipUnion, overlapCountSentence } from '../../views/overlap.ts';
import { unitName } from '../../views/format.ts';
import { FigureText } from './figure-text.tsx';

/** What the controls can ask of the store (the store's overlap actions). */
export type OverlapDispatch = (a:
  | { type: 'overlap-fund'; index: number; on: boolean }
  | { type: 'overlap-funds'; selected: number[] | null }
  | { type: 'overlap-threshold'; pct: number }
  | { type: 'overlap-chips'; chips: string[]; selected: number[] | null }) => void;

/** The chips on after one is pressed: the chip added, or taken off when it was on. */
export function toggleChip(on: readonly string[], id: string): string[] {
  return on.includes(id) ? on.filter((x) => x !== id) : [...on, id];
}

/** The counts above the matrix: the view-model's sentence, or why there is no pair, never "0 of 0 pairs". */
export function overlapCountText(vm: OverlapVM): string {
  if (vm.unavailable) return vm.unavailable.text;
  if (vm.counts.selected < 2) return `Tick at least two funds to see their overlap (${vm.counts.selected} of ${vm.counts.funds} ticked).`;
  return `${overlapCountSentence(vm)}.`;
}

function ChipGroup({ dimension, chips, on, vm, dispatch }: { dimension: ChipDimension; chips: readonly OverlapChipVM[]; on: readonly string[]; vm: OverlapVM; dispatch: OverlapDispatch }) {
  if (chips.length === 0) return null;
  const id = `overlap-chips-${dimension}`;
  return (
    <div class="overlap-chip-group" role="group" aria-labelledby={`${id}-title`}>
      <span class="field-label" id={`${id}-title`}>{chipDimensionTitle(dimension)}</span>
      <span class="chips" id={id}>
        {chips.map((c) => {
          const pressed = on.includes(c.id);
          return (
            <button
              key={c.id} type="button" class={pressed ? 'chip-toggle on' : 'chip-toggle'} aria-pressed={pressed ? 'true' : 'false'} data-chip={c.id}
              onClick={() => {
                const next = toggleChip(on, c.id);
                dispatch({ type: 'overlap-chips', chips: next, selected: next.length > 0 ? chipUnion(vm.chips, next) : null });
              }}
            >
              {c.label} ({c.selectedCount} of {c.fundIndexes.length})
            </button>
          );
        })}
      </span>
    </div>
  );
}

const DIMENSIONS: readonly ChipDimension[] = ['assetClass', 'product', 'category', 'client', 'distributor'];

export function OverlapControls({ vm, choice, dispatch }: { vm: OverlapVM; choice: OverlapChoice; dispatch: OverlapDispatch }) {
  /* W-37 (review V-27 F4): the threshold prints as the view-model gives it, the same everywhere */
  const t = vm.meta.thresholdPct;
  return (
    <div class="overlap-controls">
      <p class="overlap-threshold">
        <label for="overlap-threshold">Pairs at or above <strong id="overlap-threshold-value">{vm.meta.thresholdText}</strong></label>{' '}
        <input
          type="range" id="overlap-threshold" min="0" max="100" step="1" value={String(t)}
          aria-valuetext={vm.meta.thresholdText}
          onChange={(e) => dispatch({ type: 'overlap-threshold', pct: Number((e.currentTarget as HTMLInputElement).value) })}
        />
      </p>
      <p class="lt-coverage" id="overlap-counts">{overlapCountText(vm)}</p>
      {vm.chips.length > 0
        ? (
          <div class="overlap-chips" id="overlap-chips">
            <p class="muted">Quick select: the funds of every chip that is on are ticked together (a fund held by any of them).</p>
            {DIMENSIONS.map((d) => <ChipGroup key={d} dimension={d} chips={vm.chips.filter((c) => c.dimension === d)} on={choice.chips} vm={vm} dispatch={dispatch} />)}
            {choice.chips.length > 0
              ? <button type="button" class="chip-toggle" id="overlap-chips-clear" onClick={() => dispatch({ type: 'overlap-chips', chips: [], selected: null })}>Clear the chips</button>
              : null}
          </div>
        )
        : null}
      {vm.funds.length > 0
        ? (
          <fieldset class="overlap-funds">
            <legend>Funds in the matrix ({vm.counts.selected} of {vm.counts.funds} ticked)</legend>
            <p class="overlap-funds-actions">
              <button type="button" class="chip-toggle" id="overlap-all" onClick={() => dispatch({ type: 'overlap-funds', selected: null })}>Tick every fund</button>{' '}
              <button type="button" class="chip-toggle" id="overlap-none" onClick={() => dispatch({ type: 'overlap-funds', selected: [] })}>Untick every fund</button>
            </p>
            <ul class="overlap-fund-list" id="overlap-fund-list">
              {vm.funds.map((f) => (
                <li key={f.index}>
                  <label>
                    <input type="checkbox" data-fund={String(f.index)} checked={f.selected} onChange={(e) => dispatch({ type: 'overlap-fund', index: f.index, on: (e.currentTarget as HTMLInputElement).checked })} />
                    {' '}{f.number}. <span class="overlap-fund-label">{f.label}</span>
                    <span class="muted">
                      {' '}(<FigureText figure={f.cmv} /> {unitName(vm.meta.unit)}; {f.companiesText}, <FigureText figure={f.listedPct} /> of the fund in named companies{f.listedInPart ? ', marked' : ''})
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>
        )
        : null}
    </div>
  );
}
