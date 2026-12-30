// CR-0069 (W-297; U-71): the capital gains report's slot of section 1, beside the transactions (IRR) file's and built like it
// (irr-slot.tsx): pick, validate, preview, accept, replace, remove; disabled with the reason until a base file is accepted;
// the blank template at every stage; and what the read found in plain words, with the question about repeated rows of a
// sale. Words and state come from views/cg-slot.ts; the report stays in this browser's memory (ui/cg-state.ts).

import { useEffect, useMemo, useRef } from 'preact/hooks';
import { baseAccepted, type AppState, type Store } from '../store.ts';
import { acceptedCg } from '../cg-state.ts';
import { Chip } from './group.tsx';
import { UploadStages } from './upload-stages.tsx';
import { failureDetail, refusalSentence, sizeText } from '../upload-slot.ts';
import { focusFirst, useKeepFocus } from '../focus.ts';
import { buildCgImportVM, CG_SLOT_HELP, CG_SLOT_TITLE, cgSlotView, type CgImportVM } from '../../views/cg-slot.ts';
import { taxAsOnOf } from '../../views/tax-vm.ts';
import { repeatEvidence } from '../../engine/tax/repeat-evidence.ts';
import type { CgRepeatAnswer } from '../../ingest/capital-gains.ts';

const CG_FILE_ACCEPT = '.xlsx,.xlsm,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel';

export function CgSlot({ state, store }: { state: AppState; store: Store }) {
  const u = state.cg;
  const slot = cgSlotView(u, baseAccepted(state));
  const irr = state.irr.stage === 'review' && state.irr.error === null ? state.irr.loaded?.irr ?? null : null;
  const valuationDay = state.upload.loaded?.base.latestValuationDate?.day ?? null;
  const found = useMemo(() => {
    if (!u.loaded || u.error !== null || slot.refusal !== null || !state.review) return null;
    const asOn = taxAsOnOf(state.review, valuationDay, irr && irr.asOn.kind === 'value' ? irr.asOn.v : null);
    const evidence = u.loaded.cg.events.length && asOn ? repeatEvidence(u.loaded.cg, irr, state.review.holdings, asOn.day) : [];
    return buildCgImportVM(u.loaded, { asOnDay: asOn?.day ?? null, evidence });
  }, [u.loaded, u.error, slot.refusal, state.review, valuationDay, irr]);
  const problem = u.error ? refusalSentence(u.error, u.size) : slot.refusal;
  const detail = u.error ? failureDetail(u.error) : null;
  const input = useRef<HTMLInputElement>(null);
  // A pick and Remove replace the input (a new key, KI-089); the focus goes to the new input, not the body (L13).
  const seenKey = useRef(u.inputKey);
  useEffect(() => {
    if (seenKey.current === u.inputKey) return;
    seenKey.current = u.inputKey;
    focusFirst([input.current]);
  }, [u.inputKey]);
  const answered = useKeepFocus(() => [document.querySelector<HTMLElement>('#cg-import-notes .question button')]);
  const onPick = async (el: HTMLInputElement) => {
    const file = el.files?.[0];
    if (!file) return;
    let bytes: Uint8Array;
    try {
      bytes = new Uint8Array(await file.arrayBuffer());
    } catch {
      store.dispatch({ type: 'cg-unreadable', fileName: file.name, size: file.size });
      return;
    }
    store.dispatch({ type: 'cg-picked', fileName: file.name, bytes });
  };
  const cls = slot.tone === 'crit' ? 'upload-slot is-error' : u.loaded ? 'upload-slot is-loaded' : 'upload-slot';
  return (
    <div class={cls}>
      <div class="upload-row">
        <label class="field-label" for="cg-file-input">{CG_SLOT_TITLE}</label>
        <Chip tone={slot.tone}>{slot.chip}</Chip>
      </div>
      <p class="field-help">{CG_SLOT_HELP}</p>
      {/* The blank template, at every stage (no base file needed); its Read Me holds the columns and the rules. */}
      <div class="actions">
        <button type="button" id="download-cg-template" class="btn" onClick={() => store.downloadCgTemplate()}>
          Download the blank template
        </button>
      </div>
      {slot.disabledReason ? <p class="muted" id="cg-file-disabled">{slot.disabledReason}</p> : null}
      <input key={`${state.inputKey}:${u.inputKey}`} ref={input} id="cg-file-input" class="file-input" type="file" accept={CG_FILE_ACCEPT}
        disabled={slot.disabled} aria-describedby={slot.disabledReason ? 'cg-file-disabled cg-file-status' : 'cg-file-status'}
        onChange={(e) => { void onPick(e.currentTarget as HTMLInputElement); }} />
      <p id="cg-file-status" role="status">
        {u.fileName ? `${u.fileName}, ${sizeText(u.size)}.` : null}
        {problem ? <span class="problem"> {problem}</span> : null}
        {detail ? <span class="muted"> {detail}</span> : null}
      </p>
      <UploadStages stage={slot.stage} label="Stages of the capital gains report" />
      <div class="actions">
        <button type="button" id="accept-cg-file" class="btn btn-primary" aria-disabled={slot.canAccept ? undefined : 'true'}
          aria-describedby="accept-cg-reason" onClick={() => { if (slot.canAccept) store.dispatch({ type: 'cg-accept' }); }}>
          Accept the capital gains report
        </button>
        <button type="button" id="remove-cg-file" class="btn" disabled={u.fileName === null} onClick={() => store.dispatch({ type: 'cg-remove' })}>
          Remove
        </button>
        <span class="gate-reason" id="accept-cg-reason">{slot.acceptReason}</span>
        {acceptedCg(state) ? <a id="cg-to-tax" href="#taxation">Go to section 7 (Taxation)</a> : null}
      </div>
      {found ? <CgFound found={found} onAnswer={(eventId, answer) => { answered(); store.dispatch({ type: 'cg-repeat', eventId, answer }); }} /> : null}
    </div>
  );
}

const ANSWERS: ReadonlyArray<{ answer: CgRepeatAnswer; one: string; all: string }> = [
  { answer: 'as-stated', one: 'Every row as stated', all: 'Every row as stated, in every sale' },
  { answer: 'once', one: 'Each repeated row once', all: 'Each repeated row once, in every sale' },
];

/** What the read found. Hook-free, so a test renders it with any view-model and presses its buttons. */
export function CgFound({ found, onAnswer }: { found: CgImportVM; onAnswer: (eventId: string | null, answer: CgRepeatAnswer) => void }) {
  return (
    <div id="cg-import-notes">
      <p class="lead">{found.lead}</p>
      <p class={found.totals.tone === 'warn' ? 'problem' : undefined} id="cg-totals">{found.totals.text}</p>
      <div class="group-cols">
        <div>
          <h4>Investors</h4>
          <ul class="plain-list">{found.investors.map((t) => <li key={t}>{t}</li>)}</ul>
          <h4>Financial years covered</h4>
          <ul class="plain-list">{found.years.map((t) => <li key={t}>{t}</li>)}</ul>
          {found.later ? <p class="muted">{found.later}</p> : null}
        </div>
        <div>
          <h4>Left out, and why</h4>
          {found.leftOut.length === 0 ? <p class="muted">Nothing was left out.</p>
            : <ul class="plain-list">{found.leftOut.map((t) => <li key={t}>{t}</li>)}</ul>}
        </div>
      </div>
      {found.questions.length > 0 ? (
        <>
          <h4>Repeated rows</h4>
          {found.open > 0 ? <p class="problem">Answer {found.open === 1 ? 'the sale' : `the ${found.open} sales`} below without an answer: until then section 7 gives no realised total for {found.open === 1 ? 'its' : 'their'} year.</p> : null}
          {found.questions.length > 1 ? (
            <div class="actions" role="group" aria-label="One answer for every sale with repeated rows">
              {ANSWERS.map((a) => <button type="button" key={a.answer} class="btn" onClick={() => onAnswer(null, a.answer)}>{a.all}</button>)}
            </div>
          ) : null}
          {found.questions.map((q) => (
            <div class="upload-slot question" key={q.eventId} role="group" aria-label={`Repeated rows: ${q.title}`}>
              <p><strong>{q.title}</strong>. {q.text}</p>
              {q.evidence ? <p class="field-help">{q.evidence}</p> : null}
              <div class="actions">
                {ANSWERS.map((a) => (
                  <button type="button" key={a.answer} class={q.answer === a.answer ? 'btn btn-primary' : 'btn'} aria-pressed={q.answer === a.answer ? 'true' : 'false'}
                    onClick={() => onAnswer(q.eventId, a.answer)}>{a.one}</button>
                ))}
              </div>
            </div>
          ))}
        </>
      ) : null}
      {found.issues.length > 0 ? (
        <ul class="issue-list">
          {found.issues.map((i) => (
            <li key={i.id} class="issue">
              <span class="issue-text">{i.message}</span>
              <span class="issue-meta">{i.severity}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
