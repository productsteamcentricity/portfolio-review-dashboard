// A31 (plan M9a, workflow W-7; U-45, U-46, U-47, U-68): the deck picker and the deck downloads of section 2. It prints
// what views/deck-picker-vm.ts gives and computes nothing: the sections with their slides and each slide's state, a
// section tick (indeterminate when partly picked), "n slides selected", then the full deck, the selected slides and one
// download per section that has a slide to produce. Every download follows the same export gate as section 2's other
// downloads (exportGateOf) and shows its reasons; a download with nothing to put in a deck says why and gives no file;
// what a deck leaves out, and why, is listed under it. While a deck is prepared every button is busy (L13).

import { useMemo, useState } from 'preact/hooks';
import { deckInputsOf, exportGateOf, type AppState, type DeckDownload, type Store } from '../store.ts';
import { REASON_NOT_BUILT } from '../../exports/pptx/deck-picker.ts';
import { deckPickerScreen, deckPlanOf, NO_TRANSACTIONS_NOTE, type DeckDownloadVM, type PickerSectionVM } from '../../views/deck-picker-vm.ts';
import { withTaxNote } from '../../exports/pptx/screen-deck.ts'; // CR-0066

function downloadOf(d: DeckDownloadVM): DeckDownload {
  return d.id === 'full' ? { kind: 'full' } : d.id === 'picked' ? { kind: 'picked' } : { kind: 'section', sectionId: d.id.slice('section:'.length) };
}
const domId = (id: string): string => id.replace(/[^A-Za-z0-9]+/g, '-');

function SectionPicks({ section, onPick, onSection }: { section: PickerSectionVM; onPick: (id: string, on: boolean) => void; onSection: (on: boolean) => void }) {
  return (
    <li class="deck-section">
      {section.tick === 'none'
        ? <span class="deck-section-title">{section.title}</span>
        : (
          <label class="deck-section-title">
            <input type="checkbox" id={`deck-section-${domId(section.sectionId)}`} checked={section.tick === 'on'}
              aria-label={section.tickLabel}
              ref={(el) => { if (el) el.indeterminate = section.tick === 'mixed'; }}
              onChange={(e) => onSection((e.currentTarget as HTMLInputElement).checked)} />
            {' '}{section.title}
          </label>
        )}
      <ul class="deck-slides">
        {section.rows.filter((r) => !r.stateText.endsWith(REASON_NOT_BUILT)).map((r) => (
          <li key={r.id} class={`deck-slide deck-${r.state}`}>
            <label>
              <input type="checkbox" id={`deck-pick-${domId(r.id)}`} checked={r.checked} disabled={r.disabled}
                onChange={(e) => onPick(r.id, (e.currentTarget as HTMLInputElement).checked)} />
              {' '}{r.title}
            </label>
            {r.state === 'selectable' || (r.state === 'automatic' && r.checked) ? null : <span class="deck-state">{r.stateText}</span>}
            {r.note ? <span class="deck-note">{r.note}</span> : null}
          </li>
        ))}
      </ul>
    </li>
  );
}

export function DeckPicker({ store, state, open = true }: { store: Store; state: AppState; /** CR-0020: the panel is open (the CIO pages' first run is made then). */ open?: boolean }) {
  // W-56b C4: a message belongs to the picks, the scope and the review it was given for; any change of them clears it.
  const [message, setMessage] = useState<{ error: boolean; text: string; picks: unknown; scope: string; review: unknown } | null>(null);
  const inputs = deckInputsOf(state, open ? 'compute' : 'peek');
  const plan = useMemo(() => (inputs ? withTaxNote(deckPlanOf(inputs), inputs) : null), // CR-0066: with the line on the plan's tax, where a deck would not print it
    [inputs?.cio?.run ?? null, state.review, state.vm, state.performance, state.irr.vm, state.irr.returns, state.lookthrough.result, state.scopeKey, state.observations.mode, state.overlap, state.observations, state.ipsProfile, state.deckNames, state.lookthrough.error, state.market, state.cost, state.tax, state.irr.loaded, state.irr.stage, state.irr.error, state.fundScores ?? null, state.logo !== null,
      // CR-0066 (V-259): the plan, what follows from it and the AI Analyst's draft (the store's scenarioOfFile): without them the rows of the
      // With Rebalancing slides, and the line under Cost and Tax Impact, stayed those of the plan before an edit
      inputs?.scenario?.fingerprint ?? null, state.afterPlan, state.aiAnalyst, state.cg]); // W-176: taxOfDeck; CR-0052: fundScores; CR-0062: the logo page; CR-0069: cg, the exemption and the losses of the capital gains report
  if (!plan || !state.vm) return null;
  const gate = exportGateOf(state);
  const vm = deckPickerScreen(plan, { overview: state.vm, picks: state.deckPicks, gate });
  const run = (d: DeckDownloadVM) => {
    if (!gate.canExport || state.busy !== null || d.emptyText !== null || vm.blocked !== null) return;
    setMessage(null);
    const at = { picks: state.deckPicks, scope: state.scopeKey, review: state.review };
    store.exportFrameDeck(downloadOf(d))
      .then((out) => setMessage(out.kind === 'deck' ? { error: false, text: [`Saved ${out.result.fileName}.`, ...(out.notices ?? [])].join(' '), ...at } : { error: true, text: out.reason, ...at }))
      .catch((err: unknown) => setMessage({ error: true, text: err instanceof Error ? err.message : String(err), ...at }));
  };
  const off = (d: DeckDownloadVM): boolean => !gate.canExport || state.busy !== null || d.emptyText !== null || vm.blocked !== null;
  const button = (d: DeckDownloadVM) => (
    <button type="button" key={d.id} id={`deck-download-${domId(d.id)}`} class={d.id === 'full' ? 'btn btn-primary' : 'btn'}
      aria-disabled={off(d) ? 'true' : undefined} aria-busy={state.deckBusy === d.id ? 'true' : undefined}
      aria-describedby="deck-gate" onClick={() => run(d)}>
      {state.deckBusy === d.id ? d.busyLabel : d.label}
    </button>
  );
  const detail = (d: DeckDownloadVM) => (
    <li key={d.id} id={`deck-detail-${domId(d.id)}`}>
      <span class="deck-download-name">{d.label}</span>
      {d.emptyText !== null
        ? <p class="gate-reason">{d.emptyText}.</p>
        : (
          <>
            <p class="gate-reason">File: {d.fileName}</p>
            <p class="gate-reason">Slides: {d.slidesText}.</p>
          </>
        )}
      {d.missingRequired.length > 0 ? (
        <ul class="gate-reasons">{d.missingRequired.map((m) => <li key={m}>{m}</li>)}</ul>
      ) : null}
      {d.left.length > 0 ? (
        <details class="deck-left">
          <summary>Not in this deck ({d.left.length})</summary>
          <ul class="gate-reasons">{d.left.map((l, i) => <li key={`${i}:${l}`}>{l}</li>)}</ul>
        </details>
      ) : null}
    </li>
  );
  const main = vm.downloads.filter((d) => d.id === 'full' || d.id === 'picked');
  const perSection = vm.downloads.filter((d) => d.id !== 'full' && d.id !== 'picked');
  return (
    <div class="deck-picker" id="deck-picker">
      <p id="deck-scope">{vm.scopeText}</p>
      {vm.markerText ? <p class="muted" id="deck-marker">{vm.markerText}</p> : null}
      {state.irr.returns ? null : <p class="muted" id="deck-no-transactions">{NO_TRANSACTIONS_NOTE}</p>}
      <div class="actions">{main.map(button)}</div>
      <div id="deck-gate">
        {vm.blocked !== null ? <p class="gate-reason">{vm.blocked}.</p> : null}
        {gate.canExport ? null : (
          <>
            <p class="gate-reason">Exports are blocked until these are resolved:</p>
            <ul class="gate-reasons">
              {gate.reasons.map((r, i) => <li key={`${i}:${r}`}>{r}</li>)}
            </ul>
          </>
        )}
      </div>
      <p id="deck-selected" aria-live="polite">{vm.selectedText}</p>
      <details class="deck-left" id="deck-choose">
        <summary>Choose slides</summary>
      <ul class="deck-sections" aria-label="Slides of the deck">
        {vm.sections.map((s) => (
          <SectionPicks key={s.sectionId} section={s}
            onPick={(id, on) => store.dispatch({ type: 'deck-pick', id, on })}
            onSection={(on) => store.dispatch({ type: 'deck-pick-section', sectionId: s.sectionId, on })} />
        ))}
      </ul>
      </details>
      {vm.scopeGaps.length > 0 ? (
        <ul class="gate-reasons" id="deck-scope-gaps">{vm.scopeGaps.map((g) => <li key={g}>{g}</li>)}</ul>
      ) : null}
      {perSection.length > 0 ? (
        <details class="deck-left" id="deck-by-section">
          <summary>Download one section only</summary>
          <div class="actions">{perSection.map(button)}</div>
        </details>
      ) : null}
      <details class="deck-left" id="deck-details">
        <summary>File names and the slides of each download</summary>
        <ul class="deck-downloads">{vm.downloads.map(detail)}</ul>
      </details>
      {message && message.picks === state.deckPicks && message.scope === state.scopeKey && message.review === state.review ? <p class={message.error ? 'field-error' : 'gate-reason'} role={message.error ? 'alert' : 'status'}>{message.text}</p> : null}
    </div>
  );
}
