// The MF Screener data pack slot of section 1 (M10, D-026, architecture §6.9): pick a pack (.zip), its Upload, Validate,
// Preview and Review stages, the reader's progress, the result (cycle, kind, provisional, month-ends, files, warnings,
// what it replaced, skipped month-ends) or the refusal (reason, the file at fault, details), what this browser holds,
// and Remove (the current pack only; the history stays). Every word comes from views/screener-slot.ts: no arithmetic
// here, and never a score, rank or other pack figure.

import { useEffect, useRef } from 'preact/hooks';
import type { AppState, Store } from '../store.ts';
import type { Ref } from 'preact';
import type { Line, ScreenerSlotVM } from '../../views/screener-slot.ts';
import { screenerSlotView } from '../../views/screener-slot.ts';
import { Chip } from './group.tsx';
import { UploadStages } from './upload-stages.tsx';
import { focusFirst } from '../focus.ts';

const PACK_ACCEPT = '.zip,application/zip,application/x-zip-compressed';

function Lines({ lines, label }: { lines: readonly Line[]; label: string }) {
  return (
    <dl class="screener-lines" aria-label={label}>
      {lines.map((l) => (
        <div key={l.label} class="screener-line">
          <dt>{l.label}</dt>
          <dd>{l.text}</dd>
        </div>
      ))}
    </dl>
  );
}

export function ScreenerSlot({ state, store, text }: { state: AppState; store: Store; text: string }) {
  const sc = state.screener;
  const vm = screenerSlotView(sc);
  const input = useRef<HTMLInputElement>(null);
  // A pick remounts the input (a new key, so the same pack can be picked again, KI-089); the focus goes to the new input.
  const seenKey = useRef(sc.inputKey);
  useEffect(() => {
    if (seenKey.current === sc.inputKey) return;
    seenKey.current = sc.inputKey;
    focusFirst([input.current]);
  }, [sc.inputKey]);
  const onPick = async (el: HTMLInputElement) => {
    const file = el.files?.[0];
    if (!file) return;
    // the size is known without reading the file: a file over the reader's limit is refused before it is read into memory
    if (store.screenerTooLarge(file.name, file.size)) return;
    let bytes: Uint8Array;
    try {
      bytes = new Uint8Array(await file.arrayBuffer());
    } catch {
      store.screenerUnreadable(file.name);
      return;
    }
    await store.screenerPick(file.name, bytes);
  };
  return <ScreenerSlotBody vm={vm} text={text} inputKey={sc.inputKey} inputRef={input} onPick={(el) => { void onPick(el); }} onRemove={() => { void store.screenerRemove(); }} />;
}

/** The slot's markup, without hooks: every string is a text child (escaped), never markup. */
export function ScreenerSlotBody({ vm, text, inputKey, inputRef, onPick, onRemove }: {
  vm: ScreenerSlotVM; text: string; inputKey: number; inputRef: Ref<HTMLInputElement> | undefined;
  onPick: (el: HTMLInputElement) => void; onRemove: () => void;
}) {
  return (
    <div class={vm.cls} id="screener-pack-slot">
      <p class="field-help">{text}</p>
      <div class="upload-row">
        <label class="field-label" for="screener-pack-input">{'MF Screener data pack (pr-datapack_<cycle>.zip)'}</label>
        <Chip tone={vm.tone}>{vm.chip}</Chip>
      </div>
      <input key={inputKey} ref={inputRef} id="screener-pack-input" class="file-input" type="file" accept={PACK_ACCEPT}
        aria-describedby="screener-pack-status"
        onChange={(e) => { onPick(e.currentTarget as HTMLInputElement); }} />
      <p id="screener-pack-status" role="status">
        {vm.progress ? <span>{vm.progress}</span> : null}
        {vm.busy ? <span class="problem"> {vm.busy}</span> : null}
        {vm.skipped ? <span class="problem"> {vm.skipped}</span> : null}
        {vm.failure ? <span class="problem"> {vm.failure}</span> : null}
      </p>
      <UploadStages stage={vm.stage} label="Stages of the MF Screener data pack" />
      {vm.absence ? <p class="screener-absence">{vm.absence}</p> : null}
      {vm.refusal ? (
        <div class="screener-refusal">
          <p class="problem">{vm.refusal.heading} {vm.refusal.reason}</p>
          {vm.refusal.file ? <p>File at fault: <strong>{vm.refusal.file}</strong></p> : null}
          {vm.refusal.details.length ? <ul class="plain-list">{vm.refusal.details.map((d, i) => <li key={`d${i}`}>{d}</li>)}</ul> : null}
          <p class="muted">{vm.refusal.kept}</p>
        </div>
      ) : null}
      {vm.result ? (
        <div class="screener-result">
          <p>{vm.result.heading}</p>
          <Lines lines={vm.result.lines} label="The pack just read" />
          {vm.result.warnings.length ? (
            <>
              <p class="muted">Warnings from the reader (not refusals):</p>
              <ul class="plain-list">{vm.result.warnings.map((w, i) => <li key={`w${i}`}>{w}</li>)}</ul>
            </>
          ) : null}
        </div>
      ) : null}
      {vm.stored ? (
        <div class="screener-stored">
          <p class="muted">Kept in this browser:</p>
          <Lines lines={vm.stored} label="The pack kept in this browser" />
          {vm.stale ? <p class="muted">{vm.stale}</p> : null}
        </div>
      ) : null}
      {vm.history ? <p class="muted">{vm.history}</p> : null}
      {vm.problems.length ? <ul class="plain-list problem">{vm.problems.map((p, i) => <li key={`p${i}`}>{p}</li>)}</ul> : null}
      <div class="actions">
        {/* aria-disabled, not disabled: the button keeps the focus after Remove (L13). */}
        <button type="button" id="screener-pack-remove" class="btn" aria-disabled={vm.canRemove ? undefined : 'true'}
          aria-describedby="screener-pack-remove-reason" onClick={() => { if (vm.canRemove) onRemove(); }}>
          Remove the stored pack
        </button>
        <span class="gate-reason" id="screener-pack-remove-reason">{vm.removeReason}</span>
      </div>
    </div>
  );
}
